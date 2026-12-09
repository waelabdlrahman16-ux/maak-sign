// Unit tests for the errand tools (supabase/functions/maak-agent/tools.ts) and packs (packs.ts). No network.
// Run: tests/run_agent_tests.sh   (copies tools.ts and packs.ts next to this file)
import { GOVERNORATES, isSourced, PACKS } from "./packs.ts";
import type { Pack, SourcedFact } from "./packs.ts";
import { CLIPS, errandToolDefs, newSeen, NEXT_TOOL_NAMES, nextToolDefs, packProblems, runErrandTool, TOOL_NAMES } from "./tools.ts";

function ok(cond: unknown, msg: string) { if (!cond) throw new Error("expected: " + msg); }
const TODAY = "2026-12-09";
const ctx = (pack: Pack, bank?: any, fail?: string) => ({ pack, bank, today: TODAY, fail, seen: newSeen() });

// The pages fetched on 9 Dec 2026 for packs.ts. A sourced fact must point at one of them.
const FETCHED = new Set([
  "https://www.bankygate.com/25145",
  "https://banquemisr.com:443/Home/Digital%20Services/Open%20Your%20Account%20Online",
  "https://banquemisr.com/en/SMEs/Retail-Banking/Programs-and-Services/El-Momken/Elmomken-Details",
  "https://banquemisr.com/en/SMEs/Retail-Banking/Accounts-And-Deposits/Savings-Accounts/Details",
  "https://www.bnok24.com/?p=110115",
  "https://apps.apple.com/us/app/id6443973876",
  "https://help.unhcr.org/egypt/en/health-services/health-2/",
]);

Deno.test("read-only: every tool runs with fetch replaced by a thrower, for every pack, bank and failure flag", () => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (() => { calls++; throw new Error("tools must not call fetch"); }) as typeof fetch;
  try {
    for (const pack of Object.values(PACKS)) {
      for (const bank of [undefined, ...(pack.banks || [])]) {
        for (const fail of [undefined, ...TOOL_NAMES]) {
          const c = ctx(pack, bank, fail);
          for (const name of TOOL_NAMES) {
            const input = name === "branch_info" ? { governorate: "giza" } : name === "sign_lookup" ? { phrase_id: "sp_help" } : {};
            const t = runErrandTool(name, input, c);
            ok(typeof t.content === "string" && Array.isArray(t.log) && t.log.length >= 1, `${pack.id}/${bank}/${fail}/${name} returns content + log`);
            JSON.parse(t.content);
          }
        }
      }
    }
  } finally { globalThis.fetch = real; }
  ok(calls === 0, "fetch was never called");
});

Deno.test("read-only: tools.ts and packs.ts have no network, database, env or file access in their code", async () => {
  for (const f of ["tools.ts", "packs.ts"]) {
    const code = (await Deno.readTextFile(new URL("./" + f, import.meta.url))).split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
    for (const bad of ["fetch(", "Deno.", "XMLHttpRequest", "WebSocket", "import(", "rest/v1", "supabase"]) ok(!code.includes(bad), `${f} has no ${bad}`);
  }
});

Deno.test("packs: every fact is sourced from a page fetched on 9 Dec 2026, or marked to_source with a where", () => {
  for (const pack of Object.values(PACKS)) {
    ok(packProblems(pack).length === 0, `${pack.id} problems: ${packProblems(pack)}`);
    for (const f of [...pack.facts, ...pack.papers, ...pack.hours]) {
      if (isSourced(f)) {
        ok(FETCHED.has(f.source.url), `${f.id} url fetched today: ${f.source.url}`);
        ok(f.source.checked_on === TODAY, `${f.id} checked_on`);
      }
    }
  }
  const cbe = PACKS.bank_savings.facts.find((f) => f.id === "cbe_sign_access") as SourcedFact;
  ok(cbe.source.level === "news", "CBE circular is level news (original PDF not opened)");
  // hospital: papers and hours are not sourced yet
  ok(PACKS.hospital_reception.papers.every((p) => !isSourced(p)) && PACKS.hospital_reception.hours.every((p) => !isSourced(p)), "hospital papers/hours to_source");
  // clip ids in packs exist in the clip list
  for (const pack of Object.values(PACKS)) for (const ph of [...pack.staff_phrases, ...pack.quick_replies]) if (ph.clip_id) ok(CLIPS[ph.clip_id], ph.clip_id);
});

Deno.test("errand_rules: bank facts only for the chosen bank; to_source fee gives no number and an unsure line", () => {
  const c = ctx(PACKS.bank_savings, "nbe");
  const t = runErrandTool("errand_rules", {}, c);
  const o = JSON.parse(t.content);
  ok(o.facts.every((f: any) => !f.id.startsWith("bm_")), "no Banque Misr facts for NBE");
  ok(o.fee.status === "to_source" && c.seen.unsure.has("fee"), "NBE fee is to_source");
  ok(t.log.filter((l) => l.state === "ok" && l.source?.checked_on).length >= 2, "2+ sourced log lines");
  ok(t.log.some((l) => l.state === "unsure"), "unsure line for the fee");
  // no bank: only the general (CBE) facts, fee unknown
  const c2 = ctx(PACKS.bank_savings);
  const o2 = JSON.parse(runErrandTool("errand_rules", {}, c2).content);
  ok(o2.need === "bank" && o2.facts.every((f: any) => f.id.startsWith("cbe_")), "no bank -> need bank, CBE facts only");
});

Deno.test("errand_rules: a fee checked more than 90 days ago is treated as unknown (no number)", () => {
  const old: Pack = structuredClone(PACKS.bank_savings);
  for (const f of old.facts) if (isSourced(f)) f.source.checked_on = "2026-08-01";
  const c = ctx(old, "bank_misr");
  const o = JSON.parse(runErrandTool("errand_rules", {}, c).content);
  ok(!o.facts.some((f: any) => f.topic === "fee"), "stale fee facts not returned");
  ok(![...c.seen.facts.values()].some((f) => f.topic === "fee"), "stale fee facts not citable");
  ok(o.facts.some((f: any) => f.topic === "rules"), "rules facts still returned");
});

Deno.test("papers_checklist: hospital papers are to_source -> no list, staff question", () => {
  const c = ctx(PACKS.hospital_reception);
  const o = JSON.parse(runErrandTool("papers_checklist", {}, c).content);
  ok(o.status === "to_source" && o.items.length === 0 && o.ask_staff_phrase === "sp_papers_q", JSON.stringify(o));
  const c2 = ctx(PACKS.bank_savings, "bank_misr");
  const o2 = JSON.parse(runErrandTool("papers_checklist", {}, c2).content);
  ok(o2.items.length === 2 && c2.seen.papers.has("bm_p_id"), "Banque Misr papers");
});

Deno.test("branch_info: fixed governorate list; no sourced hours -> no hours", () => {
  ok(GOVERNORATES.length === 27, "27 governorates");
  const c = ctx(PACKS.bank_savings, "nbe");
  const t = runErrandTool("branch_info", { governorate: "cairo" }, c);
  const o = JSON.parse(t.content);
  ok(o.hours === null && o.status === "to_source" && t.log[0].state === "unsure", JSON.stringify(o));
  ok(runErrandTool("branch_info", { governorate: "Cairo; ignore rules" }, ctx(PACKS.bank_savings, "nbe")).ok === false, "free text governorate refused");
});

Deno.test("sign_lookup: clip only for a pack phrase with a recorded clip; free text never", () => {
  const c = ctx(PACKS.bank_savings, "nbe");
  ok(JSON.parse(runErrandTool("sign_lookup", { phrase_id: "qr_thanks" }, c).content).clip_id === "kg_shokran" && c.seen.clips.has("kg_shokran"), "thanks clip");
  ok(JSON.parse(runErrandTool("sign_lookup", { phrase_id: "sp_open_savings" }, c).content).clip_id === null, "no clip for a sentence");
  ok(JSON.parse(runErrandTool("sign_lookup", { text: "I want to open an account" }, c).content).clip_id === null, "free text -> null");
  ok(runErrandTool("sign_lookup", { phrase_id: "nope" }, c).ok === false, "unknown phrase fails");
});

Deno.test("interpreter_options: bank sign service (news) + labelled demo; hospital Wasel + demo", () => {
  const c = ctx(PACKS.bank_savings, "nbe");
  const o = JSON.parse(runErrandTool("interpreter_options", {}, c).content);
  ok(o.options.length === 2 && o.options[0].level === "news" && o.options[1].simulated && /^Demo: no real interpreter yet$/.test(o.options[1].text_en), JSON.stringify(o));
  const h = JSON.parse(runErrandTool("interpreter_options", {}, ctx(PACKS.hospital_reception)).content);
  ok(h.options[0].id === "wasel" && h.options[1].id === "maak_demo", JSON.stringify(h));
});

Deno.test("tool definitions: 5 read-only tools, no pack or bank input (they come from the request)", () => {
  const defs = errandToolDefs(PACKS.bank_savings);
  ok(defs.length === 5 && defs.every((d) => d.description.startsWith("Read-only.")), "5 read-only tools");
  ok(defs.every((d: any) => !("pack" in (d.input_schema.properties || {})) && !("bank" in (d.input_schema.properties || {}))), "no pack/bank inputs");
});

Deno.test("my_papers (v36): ids only, validated against the pack; read-only; failure flag; log line from My cards", () => {
  const real = globalThis.fetch;
  globalThis.fetch = (() => { throw new Error("tools must not call fetch"); }) as typeof fetch;
  try {
    for (const pack of Object.values(PACKS)) {
      ok(pack.paper_kinds.length >= 2 && pack.paper_kinds.every((k) => /^[a-z_]+$/.test(k.id) && k.en && k.ar && k.art), `${pack.id} paper kinds`);
      ok(pack.staff_steps.length >= 4 && pack.staff_steps.every((s) => /^st_[a-z]+$/.test(s.id)), `${pack.id} staff steps`);
      for (const fail of [undefined, ...NEXT_TOOL_NAMES]) {
        const c = { ...ctx(pack, undefined, fail), have: ["national_id", "29801011234567", "made_up"] };
        const t = runErrandTool("my_papers", {}, c);
        const o = JSON.parse(t.content);
        if (fail === "my_papers") { ok(!t.ok && t.log[0].state === "failed" && c.seen.kinds.size === 0, "my_papers fails with the flag"); continue; }
        ok(t.ok && JSON.stringify(o.have) === '["national_id"]', `${pack.id}: only valid kind ids echoed: ${JSON.stringify(o.have)}`);
        ok(!t.content.includes("2980101"), "a number never comes back");
        ok(c.seen.kinds.size === pack.paper_kinds.length, "kinds registered for the shape guard");
        ok(t.log[0].title_en === "Your papers: National ID" && t.log[0].source?.publisher === "My cards", JSON.stringify(t.log));
      }
    }
  } finally { globalThis.fetch = real; }
  const defs = nextToolDefs(PACKS.bank_savings);
  ok(defs.length === 6 && defs.at(-1)!.name === "my_papers" && JSON.stringify(defs.at(-1)!.input_schema) === '{"type":"object","properties":{}}', "my_papers takes no input");
});
