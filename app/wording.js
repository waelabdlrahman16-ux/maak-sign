/* Maak wording on the phone (v2.1, 14 Dec 2026). Her gender preference never leaves the phone: the server writes the
   words, and this file turns masculine imperatives into feminine ones here, only when she chose "As a woman".
   The same list is used by tests/eval (require) so the evaluation matches what she sees. */
(function (root) {
  const PAIRS = [["اسأل", "اسألي"], ["روح", "روحي"], ["اقعد", "اقعدي"], ["استنى", "استني"], ["هات", "هاتي"], ["وقّع", "وقّعي"], ["وقع", "وقعي"],
    ["خد", "خدي"], ["اكتب", "اكتبي"], ["ادفع", "ادفعي"], ["قدّم", "قدّمي"], ["ارجع", "ارجعي"], ["تعالى", "تعالي"], ["امضِ", "امضي"], ["اطلب", "اطلبي"],
    ["اختار", "اختاري"], ["استلم", "استلمي"], ["افتح", "افتحي"], ["ادخل", "ادخلي"], ["اطلع", "اطلعي"], ["انزل", "انزلي"], ["اسحب", "اسحبي"], ["اتفضل", "اتفضلي"]];
  // «معاك» is NOT converted: it is also the product name (Maak). Fixed app strings choose their own form.
  const RULES = PAIRS.map(([m, f]) => [new RegExp("(^|[\\s«(])" + m + "(?=$|[\\s،.؟!»)])", "g"), "$1" + f]);
  // «معاك …؟» / «عندك …؟» at the start of a question = 'do you have …?' (possession), not the brand name Maak
  const POSSESS = [[/^(\s*)معاك(?=\s[^؟?]*[؟?]\s*$)/, "$1معاكي"], [/^(\s*)عندك(?=\s[^؟?]*[؟?]\s*$)/, "$1عندكي"], [/(^|[\s«(])معاك(?=[؟?]\s*$)/, "$1معاكي"],
    // «… معاك» after a verb («هيتواصل معاك») = with you; the brand only starts a sentence («معاك ما فهمش»)
    [/([^\s.،؟!:]\s+)معاك(?=$|[\s.،؟!])/g, "$1معاكي"]];
  function feminine(ar) { let t = String(ar || ""); for (const [re, f] of RULES) t = t.replace(re, f); for (const [re, f] of POSSESS) t = t.replace(re, f); return t; }
  // v2.7.3: HER OWN words to the staff (first person): «عايز أفتح» -> «عايزة أفتح» when she chose "As a woman".
  // Only used on sentences she sends; the staff's words about a third person («الموظف محتاج») never pass through it.
  const MINE = [["عايز", "عايزة"], ["محتاج", "محتاجة"], ["مش فاهم", "مش فاهمة"], ["متأكد", "متأكدة"], ["جاهز", "جاهزة"], ["موافق", "موافقة"], ["أصم", "صمّاء"]]   // v2.7.9: «أنا أصم» -> «أنا صمّاء» when she chose "As a woman"
    .map(([m, f]) => [new RegExp("(^|[\\s«(])" + m + "(?=$|[\\s،.؟!»)])", "g"), "$1" + f]);
  function speaker(ar) { let t = String(ar || ""); for (const [re, f] of MINE) t = t.replace(re, f); return t; }
  // v2.7.3 (M5): one mark where two meet («.،» «،.» «..» «؟.»), no space before a mark
  function tidy(t) { return String(t || "").replace(/\s+([،.؟?!:])/g, "$1").replace(/([.،؟?!])(?:\s*[.،])+/g, "$1").replace(/\s{2,}/g, " ").trim(); }
  const api = { feminine, speaker, tidy };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MaakWording = api;
})(typeof window !== "undefined" ? window : globalThis);
