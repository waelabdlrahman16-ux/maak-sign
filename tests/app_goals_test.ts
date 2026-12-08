// Run: tests/run_agent_tests.sh (copies app/index.html here as app_index.html, next to the server code).
// Contract test (gate 9 Dec, blocker 1): every goal string the app can send must be at most 120 characters, and the real
// maak-agent handler (fake model, fake database) must take each one without refusing it. Plan goals for the app's fixed
// tiles and visits must be cached (CACHE_GOALS). The goals are read from app/index.html itself, so a new or longer goal
// fails here before it reaches the live server.
let handler: any;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
Deno.env.set("ANTHROPIC_API_KEY", "test"); Deno.env.set("SUPABASE_URL", "http://sb"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key-for-test-only-000000");
Deno.env.delete("MAAK_DEBUG_SECRET");

const results: string[] = [];
const check = (name: string, ok: boolean, extra = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`);

// ---------- 1. extract every goal the app can send ----------
const src = await Deno.readTextFile(new URL("./app_index.html", import.meta.url));
type Goal = { text: string; where: string; line: number };
const goals: Goal[] = [];
const problems: string[] = [];
// which part of the app a position is in (the read, the plan, the visit table, or elsewhere)
const regions: [string, RegExp][] = [["read", /async function readFile\(/], ["plan", /async function makePlan\(/], ["visit", /const VISIT = \{/], ["next", /async function sendStaff\(/], ["visitplan", /async function makeVisit\(/]];
const starts = regions.map(([n, re]) => [n, src.search(re)] as [string, number]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]);
const regionOf = (pos: number) => { let r = "other"; for (const [n, i] of starts) if (i <= pos) r = n; return r; };
const lineOf = (pos: number) => src.slice(0, pos).split("\n").length;
// A goal is `goal: <expr>` (object field) or `goal = <expr>` (variable). The expression ends at a top-level , ; ) ] or }.
// Its string literals in value position (start, after ? or after the : of a ternary) are the goals; literals after ===
// or !== are comparisons. A + or a ${…} in a goal expression is refused: such a goal can't be checked here.
for (const m of src.matchAll(/(?<![\w.$'"])goal\s*(:|=(?!=))\s*/g)) {
  let i = m.index! + m[0].length, depth = 0, prev = "start";
  const lits: string[] = [];
  let concat = false;
  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"' || c === "`") {
      let j = i + 1, s = "";
      while (j < src.length && src[j] !== c) { if (src[j] === "\\") { s += src[j + 1]; j += 2; continue; } s += src[j]; j++; }
      if (c === "`" && s.includes("${")) concat = true;
      if (depth === 0 && ["start", "?", ":"].includes(prev)) lits.push(s);
      prev = "lit"; i = j + 1; continue;
    }
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) { if (depth === 0) break; depth--; }
    else if ((c === "," || c === ";") && depth === 0) break;
    if (depth === 0 && c === "+") concat = true;
    if (depth === 0) {
      if (src.startsWith("===", i) || src.startsWith("!==", i)) { prev = "cmp"; i += 3; continue; }
      if (c === "?" || c === ":") prev = c;
      else if (!/\s/.test(c)) prev = prev === "cmp" ? "cmp" : "x";
    }
    i++;
  }
  const expr = src.slice(m.index!, i).replace(/\s+/g, " ").slice(0, 80);
  if (concat) problems.push(`line ${lineOf(m.index!)}: goal built with + or \${} (${expr})`);
  for (const t of lits) goals.push({ text: t, where: regionOf(m.index!), line: lineOf(m.index!) });
}
const uniq = [...new Map(goals.map((g) => [g.text, g])).values()];
const by = (w: string) => uniq.filter((g) => g.where === w);
console.log(`app goals found: ${uniq.length} (read ${by("read").length}, plan ${by("plan").length}, visit ${by("visit").length}, other ${uniq.length - by("read").length - by("plan").length - by("visit").length})`);
for (const g of uniq) console.log(`  ${String(g.text.length).padStart(3)}  ${g.where.padEnd(5)} L${g.line}  ${g.text}`);
check("extractor: no goal built from pieces", problems.length === 0, problems.join("; "));
check("extractor: found the 4 read goals", by("read").length === 4, String(by("read").length));
check("extractor: found the 3 plan goals (lost, old, damaged)", by("plan").length === 3, String(by("plan").length));
check("extractor: found the 3 visit goals (general, registry, police)", by("visit").length === 3, String(by("visit").length));
check("extractor: every goal is in a known place", uniq.every((g) => ["read", "plan", "visit"].includes(g.where)), uniq.filter((g) => !["read", "plan", "visit"].includes(g.where)).map((g) => "L" + g.line).join(","));
for (const g of uniq) check(`length <= 120: ${g.text.slice(0, 48)}…`, g.text.length >= 1 && g.text.length <= 120, `(${g.text.length})`);
check("app sends read_for with every read", /agent\('read', \{goal, read_for: what,/.test(src));

// ---------- 2. run them through the real handler with a fake model ----------
const seen: any[] = [];
const cacheWrites: string[] = [];
globalThis.fetch = async (url: any, init: any) => {
  const u = String(url);
  if (u.includes("anthropic")) {
    const body = JSON.parse(init.body); seen.push(body);
    const props = body.tools?.find((t: any) => t.name === "answer")?.input_schema?.properties || {};
    const ans = (input: any) => new Response(JSON.stringify({ content: [{ type: "tool_use", id: "a", name: "answer", input }], stop_reason: "tool_use", usage: {} }));
    if (props.bring) return ans({ title: "ID", steps: [{ text: "Open Digital Egypt", icon: "description", ask: "", from: "" }, { text: "Ask for home delivery", icon: "home", ask: "", from: "" }], bring: [], fee: { text: "", from: "" }, warn: "", words: [], status: "ok", question: "" });
    if (props.progress) return ans({ progress: [], facts: [], ask_staff: "", tell_customer: "Bring a photo", replies: ["OK"], replies_ar: ["تمام"], words: [], cards: [{ icon: "photo_camera", text: "صورة", word: "" }], finished: false });
    return ans({ kind: "service", title: "Digital Egypt", facts: [{ icon: "description", label: "Picked", value: "lost" }, { icon: "description", label: "Kind", value: "service" }], next: "", words: [], unclear: false });
  }
  if (u.includes("rate_hit")) return new Response("true", { status: 200 });
  if (u.includes("plan_cache") && init?.method === "POST") { cacheWrites.push(JSON.parse(init.body).key); return new Response("", { status: 201 }); }
  return new Response("[]", { status: 200 }); // plan cache read: empty
};
await import("./index.ts");
const call = async (task: string, payload: any) => {
  const r = await handler(new Request("http://x/", { method: "POST", headers: { origin: "https://maaksign.com", "content-type": "application/json" }, body: JSON.stringify({ task, payload }) }));
  return { status: r.status, j: await r.json() };
};
// a 1200x800 JPEG header (what the app's shrink() sends at most is 1600 px); the fake model never looks at it
const jpeg = (w: number, h: number, pad = 400) => btoa(String.fromCharCode(...[0xff, 0xd8, 0xff, 0xe0, 0, 16, ...new Array(14).fill(0), 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, ...new Array(pad).fill(0)]));
const IMG = jpeg(1200, 800);
const ok = (r: any) => r.status === 200 && !r.j.error && !r.j.fallback;
const isCached = (r: any) => r.j.cached === true;

for (const lang of ["en", "ar"]) {
  for (const g of by("read")) {
    const what = /^Back of/.test(g.text) ? "card" : /request number and status/.test(g.text) ? "request" : /payment result/.test(g.text) ? "receipt" : "pick";
    seen.length = 0;
    const r = await call("read", { goal: g.text, read_for: what, image: IMG, media_type: "image/jpeg", lang });
    check(`read ${lang} ${what}: accepted`, ok(r), `${r.status} ${JSON.stringify(r.j).slice(0, 80)}`);
    const sys = String(seen[0]?.system || "");
    if (what === "pick") check(`read ${lang} pick: server asks for the Picked and Kind facts`, sys.includes("labelled Picked") && sys.includes("labelled Kind"));
    if (what === "request" || what === "receipt") check(`read ${lang} ${what}: server asks for the Kind fact`, sys.includes("labelled Kind") && !sys.includes("labelled Picked"));
    if (what === "card") check(`read ${lang} card: no extra fact asked`, !sys.includes("labelled Kind"));
  }
  const planGoals = [...by("plan"), ...by("visit").filter((g) => !/^Deaf customer/.test(g.text))];
  for (const g of planGoals) {
    cacheWrites.length = 0;
    const r = await call("plan", { goal: g.text, place: "civil_registry", lang });
    check(`plan ${lang} accepted: ${g.text.slice(0, 40)}…`, ok(r) && Array.isArray(r.j.steps) && r.j.steps.length > 0, `${r.status} ${JSON.stringify(r.j).slice(0, 80)}`);
    check(`plan ${lang} cached (CACHE_GOALS): ${g.text.slice(0, 40)}…`, cacheWrites.length === 1 || isCached(r));
  }
  // the visit goals also drive the counter loop (next); every visit goal, general included
  for (const g of by("visit")) {
    const r = await call("next", { goal: g.text, place: "civil_registry", lang, steps: [{ id: "s1", text: "Go to the office", status: "open" }], turns: [{ who: "staff", text: "هات صورة شخصية حديثة" }] });
    check(`next ${lang} accepted: ${g.text.slice(0, 40)}…`, ok(r), `${r.status} ${JSON.stringify(r.j).slice(0, 80)}`);
  }
}
// the server limit itself is unchanged: 121 characters is still refused, and so is an unknown read id
const long = "x".repeat(121);
check("server still refuses a 121-character plan goal", (await call("plan", { goal: long, place: "civil_registry" })).status === 400);
check("server still refuses a 121-character read goal", (await call("read", { goal: long, image: IMG, media_type: "image/jpeg" })).status === 400);
check("server refuses an unknown read_for", (await call("read", { goal: "Read this.", read_for: "constructor", image: IMG, media_type: "image/jpeg" })).status === 400);
// an "old or expired" goal names the card's kind: the planner's "damaged or lost?" question is dropped
const oldGoal = by("plan").find((g) => /^Old or expired/.test(g.text));
if (oldGoal) {
  const f = globalThis.fetch;
  globalThis.fetch = async (url: any, init: any) => String(url).includes("anthropic")
    ? new Response(JSON.stringify({ content: [{ type: "tool_use", id: "a", name: "answer", input: { title: "ID", steps: [{ text: "Photo the back of your card", icon: "description", ask: "", from: "" }], bring: [], fee: { text: "", from: "" }, warn: "", words: [], status: "missing_info", question: "Is your card damaged or lost?" } }], stop_reason: "tool_use", usage: {} }))
    : f(url, init);
  const r = await call("plan", { goal: oldGoal.text, place: "civil_registry", lang: "en", card_year: 2015 });
  check("old/expired goal: no 'damaged or lost?' question", r.j.status === "ok" && !r.j.question, JSON.stringify({ s: r.j.status, q: r.j.question }));
  globalThis.fetch = f;
}
console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`app goals contract: ${results.length - fails}/${results.length} pass`);
if (fails) Deno.exit(1);
