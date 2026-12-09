// Run: tests/run_agent_tests.sh (copies app/app.js here as app_app.js and deep/meta.json as deep_meta.json).
// Contract test for the v2 app (9 Dec 2026; replaces the ID-card app goals test): every errand payload the app can send
// must be accepted by the real maak-agent handler (fake model, fake database), and the app must never send a goal the
// server would refuse. The app sends: pack ids and goal ids from its PACKS / READ_MAP tables, a sign-reader phrase as
// free text (deep/meta.json, at most 120 characters), the interpreter goal, a read {confidence, guesses}, unsure_turns,
// and act {token} only. Read from app/app.js itself, so a new pack, goal or longer text fails here first.
let handler: any;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
Deno.env.set("ANTHROPIC_API_KEY", "test"); Deno.env.set("SUPABASE_URL", "http://sb"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key-for-test-only-000000");
Deno.env.delete("MAAK_DEBUG_SECRET"); Deno.env.delete("MAAK_ACT_SECRET");

const results: string[] = [];
const check = (name: string, ok: boolean, extra = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`);
const src = await Deno.readTextFile(new URL("./app_app.js", import.meta.url));
const meta = JSON.parse(await Deno.readTextFile(new URL("./deep_meta.json", import.meta.url)));
const { PACKS } = await import("./packs.ts");

// ---------- 1. what the app can send ----------
const packIds = [...src.matchAll(/\bid:'(bank_savings|hospital_reception|[a-z_]+_[a-z_]+)', goal:'([a-z_]+)'/g)].map((m) => ({ pack: m[1], goal: m[2] }));
check("app: found the 2 packs (bank, hospital)", packIds.length === 2, JSON.stringify(packIds));
for (const p of packIds) {
  check(`app pack ${p.pack} exists on the server`, Object.hasOwn(PACKS, p.pack));
  check(`app goal ${p.goal} is a goal of ${p.pack}`, !!PACKS[p.pack]?.goals.some((g: any) => g.id === p.goal));
}
const mapGoals = [...src.matchAll(/\{pack:'(bank|hospital)', goal:'([a-z_]+)'\}/g)].map((m) => ({ pack: m[1] === "bank" ? "bank_savings" : "hospital_reception", goal: m[2] }));
check("app: READ_MAP / picture goals found", mapGoals.length >= 2, String(mapGoals.length));
for (const g of mapGoals) check(`app goal ${g.goal} is a goal of ${g.pack}`, !!PACKS[g.pack]?.goals.some((x: any) => x.id === g.goal));
const help = /const HELP_GOAL = '([^']+)'/.exec(src)?.[1] || "";
check("app: interpreter goal found and <= 120 chars", help.length > 0 && help.length <= 120, `(${help.length})`);
const phrases: string[] = [...new Set((meta.phrases || []).map((p: any) => String(p.en)))] as string[];
const longest = phrases.reduce((a, b) => (b.length > a.length ? b : a), "");
check("sign reader phrases (free-text goals) are all <= 120 chars", phrases.length > 50 && longest.length <= 120, `${phrases.length} phrases, longest ${longest.length}`);
check("app clips the free-text goal to 120 characters", /String\(top\.en\)\.slice\(0, 120\)/.test(src) && /String\(text\)\.slice\(0, 120\)/.test(src));
check("app calls act only with {token}", /agent\('act', \{token:a\.token\}\)/.test(src) && (src.match(/agent\('act'/g) || []).length === 1);
check("app never sends a bank (the demo names no bank)", !/\bbank:\s*'(nbe|bank_misr)'/.test(src));
check("app sends errand only through runErrand", (src.match(/agent\('errand'/g) || []).length === 1);

// ---------- 2. through the real handler with a fake model ----------
let modelCalls = 0;
globalThis.fetch = async (url: any, init: any) => {
  const u = String(url);
  if (u.includes("anthropic")) {
    modelCalls++;
    const body = JSON.parse(init.body);
    const pack = body.messages?.[0]?.content?.includes("hospital_reception") ? "hospital_reception" : "bank_savings";
    const input = { status: "ok", question_en: "", question_ar: "", tiles: [], staff_phrase_id: pack === "bank_savings" ? "sp_open_savings" : "sp_register", reply_ids: ["qr_yes", "qr_no"], proposed_action: { kind: "none" } };
    return new Response(JSON.stringify({ content: [{ type: "tool_use", id: "a", name: "answer", input }], stop_reason: "tool_use", usage: {} }));
  }
  if (u.includes("rate_hit")) return new Response("true", { status: 200 });
  return new Response("[]", { status: 200 });
};
await import("./index.ts");
const call = async (task: string, payload: any) => {
  const r = await handler(new Request("http://x/", { method: "POST", headers: { origin: "https://maaksign.com", "content-type": "application/json" }, body: JSON.stringify({ task, payload }) }));
  return { status: r.status, j: await r.json() };
};
const read = (c: number, ids: string[]) => ({ confidence: c, guesses: ids.map((id, i) => ({ id, score: i ? 0.01 : c })) });
for (const p of packIds) {
  let r = await call("errand", { lang: "en", pack: p.pack, goal_id: p.goal, read: read(0.97, [p.goal, "other", "other"]) });
  check(`errand ${p.pack}/${p.goal} with a sure read: accepted`, r.status === 200 && !r.j.error && typeof r.j.status === "string", `${r.status} ${JSON.stringify(r.j).slice(0, 100)}`);
  check(`errand ${p.pack}: staff sentence returned (Arabic + English)`, !!r.j.staff?.ar && !!r.j.staff?.en);
  r = await call("errand", { lang: "en", pack: p.pack, goal_id: p.goal, unsure_turns: 1 });
  check(`errand ${p.pack}/${p.goal} picked from pictures: accepted`, r.status === 200 && !r.j.error);
  const n0 = modelCalls;
  r = await call("errand", { lang: "en", pack: p.pack, goal: longest, read: read(0.4, ["other", "other", "other"]) });
  check(`errand ${p.pack} unsure read: status unsure, 3 choices, no model call`, r.j.status === "unsure" && r.j.choices?.length === 3 && modelCalls === n0, JSON.stringify(r.j).slice(0, 100));
  r = await call("errand", { lang: "en", pack: p.pack, goal: help, unsure_turns: 0 });
  check(`errand ${p.pack} interpreter goal: accepted`, r.status === 200 && !r.j.error);
}
const actNoSecret = await call("act", { token: "x".repeat(30) });
check("act without the server secret is refused (nothing happens)", actNoSecret.status === 503 && actNoSecret.j.ok === false);
check("server refuses a 121-character errand goal", (await call("errand", { pack: "bank_savings", goal: "x".repeat(121) })).status === 400);

// ---------- 3. v36 next_step: every payload the app can send passes validate() through the real handler ----------
// (a) built from app/app.js itself: each pack's reply ids, step ids (a number for the ones that need one), its paper ids,
//     the 300-character talk limit, "No, I don't", 10 turns of every kind, rephrase counts 0..2;
// (b) replayed: the payloads the app really sent in the headless walk-through (tools/qa/next_step_ui.js).
const appPacks = [...src.matchAll(/\b(bank|hospital): \{id:'([a-z_]+)', goal:'([a-z_]+)'[\s\S]*?papers:\[([^\]]*)\][\s\S]*?replies:\[([^\]]*)\],\s*steps:\[([\s\S]*?)\]\}/g)]
  .map((m) => ({ key: m[1], pack: m[2], goal: m[3], papers: [...m[4].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]), replies: [...m[5].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]),
    steps: m[6].split("\n").map((l) => /\{id:'(st_[a-z]+)'/.exec(l) && { id: /\{id:'(st_[a-z]+)'/.exec(l)![1], num: /\bnum:'/.test(l) }).filter(Boolean) as { id: string; num: boolean }[] }));
check("next_step: found both packs' papers, replies and steps in app.js", appPacks.length === 2 && appPacks.every((p) => p.papers.length >= 2 && p.replies.length >= 4 && p.steps.length >= 4), JSON.stringify(appPacks.map((p) => [p.pack, p.papers.length, p.replies.length, p.steps.length])));
check("next_step: app sends next_step only from nextStep(), with exactly these fields", (src.match(/agent\('next_step'/g) || []).length === 1 &&
  /const payload = \{pack:p\.id, goal_id:p\.goal, staff, have:\[\.\.\.new Set\(S\.have\)\]\.filter\(id => p\.papers\.includes\(id\)\)\.slice\(0, 8\), turns:S\.turns\.slice\(-10\), rephrase_count:Math\.min\(S\.rephrase, 5\)\};/.test(src));
check("next_step: talk box and text turns capped at 300 characters", /maxlength="300"/.test(src) && /f\.t\.value\.trim\(\)\.slice\(0, 300\)/.test(src));
for (const ap of appPacks) {
  const sp = PACKS[ap.pack];
  check(`next_step ${ap.pack}: every app paper id is a server paper kind`, ap.papers.every((id) => sp.paper_kinds.some((k: any) => k.id === id)), JSON.stringify(ap.papers));
  check(`next_step ${ap.pack}: every app step is a server staff step (same number rule)`, ap.steps.every((s) => sp.staff_steps.some((x: any) => x.id === s.id && !!x.num === s.num)), JSON.stringify(ap.steps));
}
const sent: any[] = [];
for (const ap of appPacks) {
  const base = { lang: "en", pack: ap.pack, goal_id: ap.goal, have: ap.papers.slice(0, 8), rephrase_count: 0 };
  const turns = [{ who: "customer", id: "sp_deaf" }, { who: "staff", id: ap.replies[0] }, { who: "staff", text: "ح".repeat(300) }, { who: "customer", id: ap.papers[0] }, { who: "customer", id: "none" },
    { who: "customer", text: "I want to open an account" }, { who: "staff", text: "اتفضل البطاقة، روح شباك ٣" }, { who: "customer", id: "qr_thanks" }, { who: "staff", id: "qr_repeat" }, { who: "customer", id: ap.papers[1] }];
  for (const id of ap.replies) sent.push({ ...base, staff: { kind: "reply", id }, turns: [] });
  sent.push({ ...base, staff: { kind: "steps", ids: ap.steps.slice(0, 5).map((s) => s.num ? s.id + ":9" : s.id) }, turns });
  for (const s of ap.steps) sent.push({ ...base, staff: { kind: "steps", ids: [s.num ? s.id + ":1" : s.id] }, turns: turns.slice(0, 3) });
  sent.push({ ...base, staff: { kind: "text", text_ar: "ح".repeat(300) }, turns, rephrase_count: 2 });
  for (const id of [...ap.papers, "none"]) sent.push({ ...base, staff: { kind: "customer_pick", id }, turns, rephrase_count: 1 });
}
let recorded: any[] = [];
try { recorded = JSON.parse(await Deno.readTextFile(new URL("./app_next_payloads.json", import.meta.url))); } catch { /* not copied */ }
check("next_step: payloads recorded from the app walk-through found", recorded.length >= 8, String(recorded.length));
let bad = 0;
for (const pl of [...sent, ...recorded.map((x) => ({ lang: "en", ...x }))]) {
  const r = await call("next_step", pl);
  if (r.status !== 200 || r.j.error || !(r.j.kind || r.j.fallback)) { bad++; check(`next_step payload accepted: ${JSON.stringify(pl.staff)}`, false, `${r.status} ${JSON.stringify(r.j).slice(0, 120)}`); }
}
check(`next_step: all ${sent.length} built + ${recorded.length} recorded app payloads accepted by the real handler`, bad === 0, `${bad} refused`);
check("next_step: server refuses an ID number in have", (await call("next_step", { pack: "bank_savings", goal_id: "open_savings", staff: { kind: "reply", id: "qr_yes" }, have: ["29801011234567"], turns: [], rephrase_count: 0 })).status === 400);

console.log(results.join("\n"));
const fails = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`app errand contract: ${results.length - fails}/${results.length} pass`);
if (fails) Deno.exit(1);
