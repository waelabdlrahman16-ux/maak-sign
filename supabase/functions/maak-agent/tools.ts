// Maak errand tools (errand task). READ-ONLY by construction: every tool is a pure function over packs.ts and the
// clip list below. No fetch, no database, no environment, no clock (today comes in through ctx).
// tests/errand_tools_test.ts runs every tool with fetch replaced by a function that throws.
// The pack and the bank come from the validated request, never from the model, so the model cannot switch banks.
import { GOVERNORATES, isSourced, OFFICIAL_SIGN_DICTIONARY } from "./packs.ts";
import type { BankId, Fact, Pack, Paper, PaperKind, Phrase, SourcedFact, Topic } from "./packs.ts";

// Recorded sign clips on main (clips/*.mp4) that the app may show as video (app CLIP list: openly licensed only).
// kg_esmak exists in clips/ but is not in the app's CLIP list, so it is not offered here.
export const CLIPS: Record<string, { ar: string; en: string }> = {
  kg_shokran: { ar: "شكراً", en: "thank you" },
  kg_fein: { ar: "فين", en: "where" },
  kg_mo7tag: { ar: "محتاج", en: "I need" },
  kg_mosa3da: { ar: "مساعدة", en: "help" },
  kg_asef: { ar: "آسف", en: "sorry" },
  kg_kwayes: { ar: "كويس", en: "good" },
  kg_3amel_eh: { ar: "عامل إيه", en: "how are you" },
};

/** A fee fact checked longer ago than this is treated as unknown: no number, the fee becomes a question for staff. */
export const FEE_MAX_AGE_DAYS = 90;

export type LogLine = {
  state: "ok" | "unsure" | "failed";
  title_en: string; title_ar: string;
  source: { publisher: string; checked_on: string } | null;
  topic_icon: string;
};
export type InterpreterOption = {
  id: string; kind: "ask_staff" | "app" | "simulated"; text_en: string; text_ar: string;
  from?: string; level?: string; simulated: boolean; ask_staff_phrase?: string;
};
/** What this request's tools returned. The shape guard lets the answer use only ids found here. */
export type Seen = {
  facts: Map<string, SourcedFact>;
  papers: Map<string, SourcedFact & Paper>;
  clips: Set<string>;
  unsure: Set<Topic>;
  interpreter: InterpreterOption[] | null;
  results: Record<string, string>;
  /** v36: paper kinds returned by my_papers in this request (the only paper ids next_step may show as choices). */
  kinds: Map<string, PaperKind>;
};
export const newSeen = (): Seen => ({ facts: new Map(), papers: new Map(), clips: new Set(), unsure: new Set(), interpreter: null, results: {}, kinds: new Map() });
/** have (v36, next_step only): paper KIND ids the person said she carries, already validated against the pack. Never numbers. */
export type Ctx = { pack: Pack; bank?: BankId; today: string; fail?: string; seen: Seen; have?: string[] };
export type ToolOut = { name: string; ok: boolean; content: string; log: LogLine[] };

export const TOOL_NAMES = ["errand_rules", "papers_checklist", "branch_info", "sign_lookup", "interpreter_options"] as const;
/** v36 next_step: the errand tools plus my_papers. All read-only. */
export const NEXT_TOOL_NAMES = [...TOOL_NAMES, "my_papers"] as const;

const TOPIC_TITLE: Record<Topic, [string, string]> = {
  rules: ["How it works", "الخطوات"],
  fee: ["Fee and minimum balance", "الرسوم وأقل رصيد"], // bank wording; hospital wording in topicTitle()
  papers: ["Papers to bring", "الورق المطلوب"],
  hours: ["Opening hours", "مواعيد الفتح"],
  access: ["Sign-language help", "مساعدة بلغة الإشارة"],
};
export function topicTitle(topic: Topic, pack: Pack): [string, string] {
  if (topic === "fee" && pack.place_kind !== "bank") return ["Visit fee", "سعر الكشف"];
  return TOPIC_TITLE[topic];
}
export function topicIcon(topic: Topic, pack: Pack): string {
  return { rules: pack.place_kind === "bank" ? "account_balance" : "local_hospital", fee: "payments", papers: "description", hours: "schedule", access: "sign_language" }[topic];
}
const src = (f: SourcedFact) => ({ publisher: f.source.publisher, checked_on: f.source.checked_on });
const forBank = (f: { bank?: BankId }, bank?: BankId) => !f.bank || f.bank === bank;
function ageDays(checked: string, today: string): number {
  const a = Date.parse(checked + "T00:00:00Z"), b = Date.parse(today + "T00:00:00Z");
  return Number.isFinite(a) && Number.isFinite(b) ? Math.floor((b - a) / 86400000) : Infinity;
}
const phraseFor = (pack: Pack, topic: Topic) => pack.staff_phrases.find((s) => s.topic === topic)?.id ?? null;
const factOut = (f: SourcedFact) => ({ id: f.id, topic: f.topic, text_en: f.text_en, text_ar: f.text_ar, level: f.source.level, publisher: f.source.publisher, checked_on: f.source.checked_on,
  ...(f.scope === "emergency" ? { scope: "emergency", use: "emergency care only, not this errand: never make it a tile" } : {}) });
const failed = (name: string, ctx: Ctx, topic: Topic, en: string, ar: string): ToolOut =>
  ({ name, ok: false, content: JSON.stringify({ error: "unavailable" }), log: [{ state: "failed", title_en: en, title_ar: ar, source: null, topic_icon: topicIcon(topic, ctx.pack) }] });

/** errand_rules: the pack's rules, access and fee facts for this bank. A fee that is to_source or stale gives no number. */
function errandRules(ctx: Ctx): ToolOut {
  const { pack, bank, seen } = ctx;
  if (ctx.fail === "errand_rules") {
    seen.unsure.add("fee");
    return failed("errand_rules", ctx, "rules", "Could not check the rules now", "معاك ماقدرش يراجع القواعد دلوقتي");
  }
  const facts: ReturnType<typeof factOut>[] = [];
  const toSource: { id: string; topic: Topic; status: "to_source"; ask_staff_phrase: string | null }[] = [];
  for (const f of pack.facts) {
    if (!forBank(f, bank) || f.topic === "papers" || f.topic === "hours") continue;
    const stale = isSourced(f) && f.topic === "fee" && ageDays(f.source.checked_on, ctx.today) > FEE_MAX_AGE_DAYS;
    if (isSourced(f) && !stale) { facts.push(factOut(f)); seen.facts.set(f.id, f); }
    else toSource.push({ id: f.id, topic: f.topic, status: "to_source", ask_staff_phrase: phraseFor(pack, f.topic) });
  }
  // a bank pack without a bank: the bank's own fee is unknown
  const needBank = pack.place_kind === "bank" && !bank;
  const errandFacts = facts.filter((f) => !f.scope);   // emergency-only facts never confirm this errand's fee or rules
  const feeUnsure = needBank || toSource.some((t) => t.topic === "fee") || !errandFacts.some((f) => f.topic === "fee");
  if (feeUnsure) seen.unsure.add("fee");
  const log: LogLine[] = [];
  for (const topic of ["access", "rules", "fee"] as Topic[]) {
    const fs = errandFacts.filter((f) => f.topic === topic);
    if (!fs.length) continue;
    const first = pack.facts.find((x) => x.id === fs[0].id) as SourcedFact;
    log.push({ state: "ok", title_en: `Checked: ${topicTitle(topic, pack)[0]}`, title_ar: `راجع: ${topicTitle(topic, pack)[1]}`, source: src(first), topic_icon: topicIcon(topic, pack) });
  }
  // emergency-only facts stay visible in the log under their own name (never as "Visit fee" or a tile)
  const em = facts.find((f) => f.scope);
  if (em) log.push({ state: "ok", title_en: "Checked: emergency care (not this visit)", title_ar: "راجع: الطوارئ (مش للزيارة دي)", source: src(pack.facts.find((x) => x.id === em.id) as SourcedFact), topic_icon: "local_hospital" });
  if (feeUnsure) log.push({ state: "unsure", title_en: "Fee not confirmed: Maak will ask the staff", title_ar: "الرسوم مش مؤكدة: معاك هيسأل الموظف", source: null, topic_icon: "payments" });
  return {
    name: "errand_rules", ok: true, log,
    content: JSON.stringify({
      pack: pack.id, bank: bank ?? null, ...(needBank ? { need: "bank" } : {}), facts, to_source: toSource,
      fee: feeUnsure ? { status: "to_source", ask_staff_phrase: phraseFor(pack, "fee") } : { status: "ok" },
      note: "level news = reported, not confirmed: show it as usual practice and ask the staff to confirm.",
    }),
  };
}

/** papers_checklist: what to bring, only from sourced paper facts for this bank. Otherwise no list. */
function papersChecklist(ctx: Ctx): ToolOut {
  const { pack, bank, seen } = ctx;
  if (ctx.fail === "papers_checklist") { seen.unsure.add("papers"); return failed("papers_checklist", ctx, "papers", "Could not check the papers now", "معاك ماقدرش يراجع الورق دلوقتي"); }
  const items = [];
  for (const p of pack.papers) {
    if (!forBank(p, bank) || !isSourced(p)) continue;
    const sp = p as SourcedFact & Paper;
    seen.papers.set(sp.id, sp);
    items.push({ id: sp.id, icon: sp.icon, art: sp.art, text_en: sp.text_en, text_ar: sp.text_ar, required: sp.required, level: sp.source.level, publisher: sp.source.publisher, checked_on: sp.source.checked_on });
  }
  if (!items.length) {
    seen.unsure.add("papers");
    return { name: "papers_checklist", ok: true, content: JSON.stringify({ status: "to_source", items: [], ask_staff_phrase: phraseFor(pack, "papers") }),
      log: [{ state: "unsure", title_en: "Papers not confirmed: Maak will ask the staff", title_ar: "الورق مش مؤكد: معاك هيسأل الموظف", source: null, topic_icon: "description" }] };
  }
  const first = items[0];
  return { name: "papers_checklist", ok: true, content: JSON.stringify({ status: "ok", items }),
    log: [{ state: "ok", title_en: `Checked: ${TOPIC_TITLE.papers[0]} (${items.length})`, title_ar: `راجع: ${TOPIC_TITLE.papers[1]} (${items.length})`, source: { publisher: first.publisher, checked_on: first.checked_on }, topic_icon: "description" }] };
}

/** branch_info: hours for a bank in a governorate from the fixed list. No sourced hours: no hours given. */
function branchInfo(input: any, ctx: Ctx): ToolOut {
  const { pack, bank, seen } = ctx;
  const gov = String(input?.governorate || "");
  if (ctx.fail === "branch_info" || !GOVERNORATES.includes(gov)) { seen.unsure.add("hours"); return failed("branch_info", ctx, "hours", "Could not check the branch", "معاك ماقدرش يراجع الفرع"); }
  const hours = pack.hours.filter((f) => forBank(f, bank) && isSourced(f)) as SourcedFact[];
  if (!hours.length) {
    seen.unsure.add("hours");
    return { name: "branch_info", ok: true,
      content: JSON.stringify({ governorate: gov, status: "to_source", hours: null, locator_url: null, ask_staff_phrase: phraseFor(pack, "hours"), advice_en: "Ask the staff or check the bank's branch locator." }),
      log: [{ state: "unsure", title_en: "Branch hours not confirmed: ask the staff", title_ar: "مواعيد الفرع مش مؤكدة: اسأل الموظف", source: null, topic_icon: "location_on" }] };
  }
  for (const f of hours) seen.facts.set(f.id, f);
  return { name: "branch_info", ok: true, content: JSON.stringify({ governorate: gov, status: "ok", hours: hours.map(factOut) }),
    log: [{ state: "ok", title_en: `Checked: ${TOPIC_TITLE.hours[0]}`, title_ar: `راجع: ${TOPIC_TITLE.hours[1]}`, source: src(hours[0]), topic_icon: "schedule" }] };
}

/** sign_lookup: a recorded clip for a pack phrase, if one exists. Free text can never be signed. */
function signLookup(input: any, ctx: Ctx): ToolOut {
  const { pack, seen } = ctx;
  if (ctx.fail === "sign_lookup") return failed("sign_lookup", ctx, "access", "Could not check the sign videos", "معاك ماقدرش يراجع فيديوهات الإشارة");
  const unsure = (why: string, en: string, ar: string): ToolOut => ({ name: "sign_lookup", ok: true,
    content: JSON.stringify({ clip_id: null, reason: why, dictionary: OFFICIAL_SIGN_DICTIONARY }),
    log: [{ state: "unsure", title_en: en, title_ar: ar, source: null, topic_icon: "sign_language" }] });
  const pid = typeof input?.phrase_id === "string" ? input.phrase_id : "";
  if (!pid) return unsure("free text cannot be signed: show text and pictures only", "No sign video for free text: words and pictures", "مفيش فيديو إشارة للكلام الحر: كلام وصور");
  const ph: Phrase | undefined = [...pack.staff_phrases, ...pack.quick_replies].find((x) => x.id === pid);
  if (!ph) return failed("sign_lookup", ctx, "access", "Unknown sentence", "جملة مش معروفة");
  if (ph.clip_id && CLIPS[ph.clip_id]) {
    seen.clips.add(ph.clip_id);
    return { name: "sign_lookup", ok: true, content: JSON.stringify({ phrase_id: pid, clip_id: ph.clip_id }),
      log: [{ state: "ok", title_en: "Found a sign video", title_ar: "لقى فيديو بالإشارة", source: null, topic_icon: "sign_language" }] };
  }
  return unsure("no recorded clip for this sentence; the official dictionary is not named yet", "No sign video for this sentence yet", "مفيش فيديو إشارة للجملة دي لسه");
}

const DEMO: InterpreterOption = { id: "maak_demo", kind: "simulated", text_en: "Demo: no real interpreter yet", text_ar: "تجربة: مفيش مترجم حقيقي لسه", simulated: true };

/** interpreter_options: human help. The pack's sourced access fact (bank sign service / Wasel) plus Maak's labelled demo. */
function interpreterOptions(ctx: Ctx): ToolOut {
  const { pack, seen } = ctx;
  if (ctx.fail === "interpreter_options") { seen.interpreter = [DEMO]; return failed("interpreter_options", ctx, "access", "Could not check interpreter options", "معاك ماقدرش يراجع المترجمين"); }
  const opts: InterpreterOption[] = [];
  let line: LogLine | null = null;
  const access = pack.facts.find((f) => f.topic === "access" && isSourced(f) && (f.id === "cbe_sign_access" || f.id === "h_wasel")) as SourcedFact | undefined;
  if (access) {
    seen.facts.set(access.id, access);
    opts.push(pack.place_kind === "bank"
      ? { id: "bank_sign_service", kind: "ask_staff", text_en: "Ask the bank for its sign-language help (trained staff or a video link)", text_ar: "اسأل البنك عن مساعدة بلغة الإشارة (موظف مدرّب أو فيديو)", from: access.id, level: access.source.level, simulated: false, ask_staff_phrase: phraseFor(pack, "access") ?? undefined }
      : { id: "wasel", kind: "app", text_en: "Wasel app: video call with a sign-language interpreter", text_ar: "تطبيق واصل: مكالمة فيديو مع مترجم إشارة", from: access.id, level: access.source.level, simulated: false });
    line = { state: "ok", title_en: "Checked: human interpreter options", title_ar: "راجع: مترجم بشري", source: src(access), topic_icon: "support_agent" };
  }
  opts.push(DEMO);
  seen.interpreter = opts;
  return { name: "interpreter_options", ok: true, content: JSON.stringify({ options: opts }),
    log: [line ?? { state: "unsure", title_en: "Only the demo interpreter is available", title_ar: "متاح بس مترجم التجربة", source: null, topic_icon: "support_agent" }] };
}

/** my_papers (v36): the paper KINDS the person said she has with her (picked in this visit or saved on the phone), plus
 *  the pack's list of kinds she can be asked about. Ids and pack labels only: no number, name or free text ever. */
function myPapers(ctx: Ctx): ToolOut {
  const { pack, seen } = ctx;
  if (ctx.fail === "my_papers") return failed("my_papers", ctx, "papers", "Could not read your papers", "معاك ماقدرش يقرا ورقك");
  const byId = new Map(pack.paper_kinds.map((k) => [k.id, k]));
  const have = [...new Set((ctx.have || []).filter((id) => byId.has(id)))];
  for (const k of pack.paper_kinds) seen.kinds.set(k.id, k);
  const names = have.map((id) => byId.get(id)!);
  return {
    name: "my_papers", ok: true,
    content: JSON.stringify({ have, kinds: pack.paper_kinds.map((k) => ({ id: k.id, en: k.en, ar: k.ar })), note: "have = paper kinds she said she carries (ids only). Ask her before assuming she has any other kind." }),
    log: [{ state: "ok", title_en: names.length ? `Your papers: ${names.map((k) => k.en).join(", ")}` : "Your papers: none saved yet",
      title_ar: names.length ? `ورقك: ${names.map((k) => k.ar).join("، ")}` : "ورقك: مفيش ورق متسجل لسه", source: { publisher: "My cards", checked_on: ctx.today }, topic_icon: "description" }],
  };
}

/** Run one tool by name. Unknown names fail. Results are kept in ctx.seen.results for the backup call. */
export function runErrandTool(name: string, input: unknown, ctx: Ctx): ToolOut {
  const out = name === "errand_rules" ? errandRules(ctx)
    : name === "papers_checklist" ? papersChecklist(ctx)
    : name === "branch_info" ? branchInfo(input, ctx)
    : name === "sign_lookup" ? signLookup(input, ctx)
    : name === "interpreter_options" ? interpreterOptions(ctx)
    : name === "my_papers" ? myPapers(ctx)
    : { name, ok: false, content: JSON.stringify({ error: "unknown tool" }), log: [{ state: "failed", title_en: "Unknown tool", title_ar: "أداة مش معروفة", source: null, topic_icon: "help" } as LogLine] };
  if (out.ok && name !== "sign_lookup" && name !== "branch_info") ctx.seen.results[name] = out.content;
  return out;
}

/** Tool definitions for the model (Anthropic tool format). Every tool is read-only. */
export function errandToolDefs(pack: Pack) {
  const phraseIds = [...pack.staff_phrases, ...pack.quick_replies].map((p) => p.id);
  const none = { type: "object", properties: {} };
  return [
    { name: "errand_rules", description: "Read-only. The errand's sourced rules, access and fee facts for this pack and bank (from the request). A fee with status to_source has no number: ask the staff.", input_schema: none },
    { name: "papers_checklist", description: "Read-only. The papers to bring, only sourced ones. status to_source = no list: ask the staff.", input_schema: none },
    { name: "branch_info", description: "Read-only. Branch hours for the bank in a governorate (fixed list). No sourced hours = none given.", input_schema: { type: "object", properties: { governorate: { type: "string", enum: GOVERNORATES } }, required: ["governorate"] } },
    { name: "sign_lookup", description: "Read-only. A recorded sign clip for one pack sentence (phrase_id). Free text cannot be signed.", input_schema: { type: "object", properties: { phrase_id: { type: "string", enum: phraseIds } } } },
    { name: "interpreter_options", description: "Read-only. Human interpreter options for this pack; Maak's own interpreter is a labelled demo.", input_schema: none },
  ];
}

/** v36 next_step tools: the errand tools plus my_papers (all read-only). */
export function nextToolDefs(pack: Pack) {
  return [
    ...errandToolDefs(pack),
    { name: "my_papers", description: "Read-only. The paper KINDS the person said she has with her (ids only), and the pack's paper kinds you may ask her about. Never numbers.", input_schema: { type: "object", properties: {} } },
  ];
}

/** Every fact in a pack is sourced (publisher, https url, level, YYYY-MM-DD) or marked to_source with a where. */
export function packProblems(pack: Pack): string[] {
  const bad: string[] = [];
  for (const f of [...pack.facts, ...pack.papers, ...pack.hours] as Fact[]) {
    if (isSourced(f)) {
      const s = f.source;
      if (!s.publisher || !/^https:\/\//.test(s.url) || !["official", "news"].includes(s.level) || !/^\d{4}-\d{2}-\d{2}$/.test(s.checked_on) || !f.text_en || !f.text_ar) bad.push(f.id);
    } else if (!("status" in f) || f.status !== "to_source" || !(f as { where?: string }).where) bad.push(f.id);
  }
  return bad;
}
