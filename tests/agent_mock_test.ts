// Run: tests/run_agent_tests.sh (copies index.ts, knowledge.ts, guard.ts next to this file without the jsr: import line).
// Mock test: fake Anthropic replies, real Maak handler code.
let handler: any;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
Deno.env.set("MAAK_DEBUG_SECRET", "test-debug-secret"); Deno.env.set("ANTHROPIC_API_KEY", "test"); Deno.env.set("SUPABASE_URL", "http://sb"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key-for-test-only-000000");
const script: any[] = []; const seen: any[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url: any, init: any) => {
  const u = String(url);
  if (u.includes("anthropic")) { const body = JSON.parse(init.body); seen.push(body); const next = script.shift(); const o = next(body); return new Response(JSON.stringify(o), { status: o.__status || 200 }); }
  if (u.includes("rate_hit")) return new Response("true", { status: 200 });
  return new Response("[]", { status: 200 }); // plan cache: empty
};
await import("./index.ts");
const call = async (payload: any) => {
  // the debug_fail_tool hook works only with the secret header (v34)
  const r = await handler(new Request("http://x/", { method: "POST", headers: { origin: "https://maaksign.com", "content-type": "application/json", "x-maak-debug": "test-debug-secret" }, body: JSON.stringify({ task: "plan", payload }) }));
  return await r.json();
};
const tu = (name: string, input: any, id = name) => ({ type: "tool_use", id, name, input });
const ans = (o: any) => ({ content: [tu("answer", o)], stop_reason: "tool_use", usage: {} });
const good = { title: "ID", steps: [{ text: "Open Digital Egypt", icon: "description", ask: "", from: "" }, { text: "Ask for delivery", icon: "home", ask: "", from: "" }], bring: [], fee: { text: "500 EGP", from: "" }, warn: "", words: [], status: "ok", question: "" };
const results: string[] = [];
const check = (name: string, ok: boolean, extra = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`);

// 1. normal: model calls two tools, then answers; fee 500 has no fact -> removed
script.push(() => ({ content: [tu("lookup_facts", { place: "civil_registry" }, "a"), tu("check_card_age", { issue_year: 2021 }, "b")], stop_reason: "tool_use", usage: {} }));
script.push((b: any) => { const tr = b.messages[2].content; check("tool results sent back", tr.length === 2 && tr[0].type === "tool_result"); return ans(good); });
let o = await call({ goal: "Damaged ID #1", place: "civil_registry", lang: "en", card_year: 2021 });
check("normal: log has 2 lines", o.log?.length === 2, JSON.stringify(o.log));
check("normal: made-up fee removed", !o.fee?.text);
check("normal: facts not pasted in prompt", String(seen[0].messages[0].content).includes("call lookup_facts"));
check("normal: 2 model calls", o._u?.length === 2);

// 2. tool failure
seen.length = 0;
script.push(() => ({ content: [tu("lookup_facts", { place: "civil_registry" })], stop_reason: "tool_use", usage: {} }));
script.push((b: any) => { check("fail: tool_result is_error", b.messages[2].content[0].is_error === true); return ans(good); });
o = await call({ goal: "Damaged ID #2", place: "civil_registry", lang: "en", debug_fail_tool: "lookup_facts" });
check("fail: log shows failure", o.log?.[0]?.ok === false, JSON.stringify(o.log));

// 3. loop limit: model keeps calling tools -> stops at 5, backup answers (forced fast model)
seen.length = 0;
for (let i = 0; i < 5; i++) script.push(() => ({ content: [tu("list_places", {}, "x" + i)], stop_reason: "tool_use", usage: {} }));
script.push((b: any) => { check("limit: backup is the fast model with forced answer", b.tool_choice?.type === "tool" && b.model.includes("haiku")); check("limit: backup gets the facts", JSON.stringify(b.messages[0].content).includes("f1")); return ans(good); });
o = await call({ goal: "Damaged ID #3", place: "civil_registry", lang: "en" });
check("limit: exactly 5 loop calls + 1 backup", seen.length === 6, String(seen.length));
check("limit: answer marked backup + logged", o.backup === true && o.log?.at(-1)?.tool === "backup");

// 4. out of scope: no steps allowed
script.push(() => ({ content: [tu("list_places", {})], stop_reason: "tool_use", usage: {} }));
script.push(() => ans({ ...good, steps: [{ text: "Book flight", icon: "description", ask: "", from: "" }], status: "out_of_scope", question: "Maak helps with banks, ID, pension and hospital." }));
o = await call({ goal: "Book a flight #4", place: "civil_registry", lang: "en" });
check("scope: status out_of_scope, no steps", o.status === "out_of_scope" && o.steps.length === 0, JSON.stringify(o).slice(0, 160));

// 5. bad inputs refused
const bad1 = await handler(new Request("http://x/", { method: "POST", headers: { origin: "https://maaksign.com" }, body: JSON.stringify({ task: "plan", payload: { goal: "x", place: "civil_registry", card_year: 3000 } }) }));
check("validate: card_year 3000 refused", bad1.status === 400);
const bad2 = await handler(new Request("http://x/", { method: "POST", headers: { origin: "https://evil.example" }, body: "{}" }));
check("origin check still on", bad2.status === 403);
// 7. goal says damaged, model asks damaged/lost -> server sets ok
script.push(() => ({ content: [tu("lookup_facts", { place: "civil_registry" })], stop_reason: "tool_use", usage: {} }));
script.push(() => ans({ ...good, status: "missing_info", question: "Is your card damaged or lost?" }));
o = await call({ goal: "Damaged ID card #7", place: "civil_registry", lang: "en" });
check("kind guard: damaged goal -> no damaged/lost question", o.status === "ok" && o.question === "", JSON.stringify({s: o.status, q: o.question}));
script.push(() => ({ content: [tu("lookup_facts", { place: "civil_registry" })], stop_reason: "tool_use", usage: {} }));
script.push(() => ans({ ...good, status: "missing_info", question: "Is your card damaged or lost?" }));
o = await call({ goal: "Replace my ID card #8", place: "civil_registry", lang: "en" });
check("kind guard: vague goal keeps the question", o.status === "missing_info" && !!o.question);
// 6. planner model error -> backup still answers, log says so
seen.length = 0;
script.push(() => ({ __status: 500, error: { message: "boom" } }));
script.push(() => ans(good));
o = await call({ goal: "Damaged ID #6", place: "civil_registry", lang: "ar" });
check("upstream error: backup answered", o.backup === true && o.steps?.length === 2, JSON.stringify(o.log));
check("upstream error: log has model + backup", o.log?.[0]?.tool === "model" && o.log?.at(-1)?.tool === "backup");
// 8. v33: next returns the one-tap replies in Arabic too, same order (the staff screen shows them)
const callNext = async (payload: any) => (await handler(new Request("http://x/", { method: "POST", headers: { origin: "https://maaksign.com", "content-type": "application/json" }, body: JSON.stringify({ task: "next", payload }) }))).json();
const nextBase = { goal: "Renew my ID at the Civil Registry", place: "civil_registry", lang: "en", steps: [{ id: "s1", text: "Go to the office", status: "open" }], turns: [{ who: "staff", text: "هات صورة شخصية حديثة" }] };
const nextOut = { progress: [], facts: [], ask_staff: "", tell_customer: "Bring a photo", words: [], cards: [], finished: false };
script.push(() => ans({ ...nextOut, replies: ["I have a photo", "How much is the fee?"], replies_ar: ["معايا صورة", "الرسوم كام؟"] }));
o = await callNext(nextBase);
check("next: replies_ar kept, same order", o.replies?.[0] === "I have a photo" && o.replies_ar?.[0] === "معايا صورة" && o.replies_ar?.length === 2, JSON.stringify({ r: o.replies, a: o.replies_ar }));
script.push(() => ans({ ...nextOut, replies: ["I have a photo", "How much is the fee?"], replies_ar: ["معايا صورة"] }));
o = await callNext({ ...nextBase, goal: "Renew my ID at the Civil Registry #9" });
check("next: one Arabic missing -> replies_ar empty (app falls back)", o.replies?.length === 2 && o.replies_ar?.length === 0, JSON.stringify(o.replies_ar));
console.log(results.join("\n"));
