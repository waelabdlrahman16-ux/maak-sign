// Maak case copy. The phone encrypts the customer's open cases with a key made from a code only
// the customer holds (AES-GCM, PBKDF2). This function only stores and returns the locked bytes:
// it never sees the code, the key or anything readable. Copies older than 180 days are deleted (on each save, and
// nightly by the maak-case-prune job in migration 20261208120000).
// v2: only the Maak website may call (no Origin = refused); saves are capped per caller and in total per Cairo day.
// v3 (8 Dec, not deployed): caller address and allowed origins use the same code as maak-agent/guard.ts.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const PUT_PER_CALLER = 30;
const PUT_TOTAL = 300;

// v34: same code as maak-agent/guard.ts (tests/guard_test.ts checks the copies match)
// BEGIN callerAddress
/**
 * The caller's address for rate limits. Never the first X-Forwarded-For entry: a client can write it.
 * Order: cf-connecting-ip (set by the platform's Cloudflare edge), then the LAST X-Forwarded-For entry
 * (the one the platform's own proxy appends), else "unknown". IPv6 is cut to its /64 so one home network
 * can't rotate addresses to get fresh buckets.
 */
function callerAddress(req: Request): string {
  const cf = (req.headers.get("cf-connecting-ip") || "").trim();
  const xff = (req.headers.get("x-forwarded-for") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const ip = cf || xff[xff.length - 1] || "unknown";
  if (ip.includes(":")) {
    const parts = ip.split("%")[0].split(":");
    const gap = parts.indexOf("");
    const full = gap === -1 ? parts : [...parts.slice(0, gap), ...Array(8 - parts.filter(Boolean).length).fill("0"), ...parts.slice(gap).filter(Boolean)];
    return full.slice(0, 4).map((h) => (h || "0").toLowerCase().replace(/^0+(?=.)/, "")).join(":") + "::/64";
  }
  return ip;
}
// END callerAddress
// BEGIN originAllowed
/** Production origins only; localhost and the github.io preview are allowed only when MAAK_ALLOW_DEV_ORIGINS=1. */
function allowedOrigins(env: (k: string) => string | undefined): string[] {
  const prod = ["https://maaksign.com", "https://www.maaksign.com"];
  return env("MAAK_ALLOW_DEV_ORIGINS") === "1" ? [...prod, "https://waelabdlrahman16-ux.github.io", "http://localhost:8790"] : prod;
}
// END originAllowed
const ALLOWED = allowedOrigins((k) => Deno.env.get(k));
const cors = (o: string | null) => ({
  "Access-Control-Allow-Origin": o && ALLOWED.includes(o) ? o : ALLOWED[0],
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  "Vary": "Origin",
});
const json = (b: unknown, s: number, h: Record<string, string>) => new Response(JSON.stringify(b), { status: s, headers: { ...h, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

// Daily limits. The caller's address is hashed with a server secret; the raw address is never stored.
async function underLimit(req: Request, bucket: string, perCaller: number, total: number): Promise<boolean> {
  const ip = callerAddress(req);
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!.slice(-24) + "|" + ip));
  const who = btoa(String.fromCharCode(...new Uint8Array(d))).replace(/[^A-Za-z0-9]/g, "").slice(0, 22);
  const hit = async (key: string, limit: number) => {
    const { data, error } = await db.rpc("rate_hit", { p_key: key, p_limit: limit });
    return !error && data === true;
  };
  return (await hit(bucket + ":" + who, perCaller)) && (await hit(bucket + ":all", total));
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const h = cors(origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return json({ error: "method" }, 405, h);
  if (!origin || !ALLOWED.includes(origin)) return json({ error: "origin" }, 403, h);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "json" }, 400, h); }
  const id = String(b?.id || "");
  if (!/^[0-9a-f]{32}$/.test(id)) return json({ error: "id" }, 400, h);
  if (b.op === "put") {
    const iv = String(b.iv || ""), data = String(b.data || "");
    if (!/^[A-Za-z0-9_-]{16}$/.test(iv) || !/^[A-Za-z0-9_-]{20,300000}$/.test(data)) return json({ error: "data" }, 400, h);
    if (!(await underLimit(req, "case_put", PUT_PER_CALLER, PUT_TOTAL))) return json({ error: "limit" }, 429, h);
    const { error } = await db.from("case_backups").upsert({ id, iv, data, updated_at: new Date().toISOString() });
    if (error) return json({ error: "store" }, 500, h);
    await db.from("case_backups").delete().lt("updated_at", new Date(Date.now() - 180 * 864e5).toISOString());
    return json({ ok: true }, 200, h);
  }
  if (b.op === "get") {
    const { data, error } = await db.from("case_backups").select("iv,data,updated_at").eq("id", id).maybeSingle();
    if (error) return json({ error: "store" }, 500, h);
    if (!data) return json({ found: false }, 200, h);
    return json({ found: true, ...data }, 200, h);
  }
  if (b.op === "del") {
    await db.from("case_backups").delete().eq("id", id);
    return json({ ok: true }, 200, h);
  }
  return json({ error: "op" }, 400, h);
});
