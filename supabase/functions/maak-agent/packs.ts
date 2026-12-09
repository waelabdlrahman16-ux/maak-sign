// Maak errand packs (errand task). Data only: no network, no database.
// Every fee / papers / hours / rules / access fact either carries its source { publisher, url, level, checked_on }
// from a page fetched on checked_on, or is marked { status: "to_source", where } and is never shown as a fact:
// Maak turns it into a question for the staff. level "official" = the provider's own page; level "news" = a report
// about it (present as "usually", ask the staff to confirm). Sources checked 9 Dec 2026 (WebFetch).
// Change a fact here, bump the pack version: the version is part of the errand cache key.
// .2 (9 Dec): goal sentences marked (goal: true); emergency-only hospital facts marked scope "emergency" (log only, never a tile).
// v36 (10 Dec): paper_kinds (the kinds of paper a person may carry; NOT facts about what is required, so they need no
// source) and staff_steps (the staff's one-tap step picks, same ids as app/app.js) for the next_step task. Kinds are ids
// only: a paper's number never reaches the server. Not part of the errand cache key (errand never reads them).

export type Level = "official" | "news";
export type Source = { publisher: string; url: string; level: Level; checked_on: string };
export type Topic = "rules" | "fee" | "papers" | "hours" | "access";
export type BankId = "nbe" | "bank_misr";
type Base = { id: string; topic: Topic; bank?: BankId; scope?: "emergency" };
// scope "emergency": the fact is about emergency / ambulance care, not this errand. Tools still return it (it can show in
// the log), but the shape guard never turns it into a picture tile (9 Dec: a clinic registration showed "Usual: basic emergency cheap").
export type SourcedFact = Base & { text_en: string; text_ar: string; source: Source };
export type ToSource = Base & { status: "to_source"; where: string };
export type Fact = SourcedFact | ToSource;
export type Paper = Fact & { icon: string; art: string; required: boolean };
export type Step = { id: string; topic: Topic | "goal" | "next"; icon: string; art: string; title_en: string; title_ar: string; ask_staff_ar: string };
export type Phrase = { id: string; ar: string; en: string; clip_id?: string; bank?: BankId; topic?: Topic; goal?: true };
// goal: the pack's goal sentence. With status ok it is always the first sentence the staff see (9 Dec, approved).
/** A kind of paper the person may have with her (for "Do you have one of these?"). art = the app's art key. */
export type PaperKind = { id: string; en: string; ar: string; art: string };
/** A step the staff can pick on the staff screen. {n} = a number the staff tapped (window, floor). */
export type StaffStep = { id: string; en: string; ar: string; art: string; num?: true };
export type Pack = {
  id: string; version: string; place_kind: "bank" | "hospital"; banks?: BankId[];
  paper_kinds: PaperKind[]; staff_steps: StaffStep[];
  goals: { id: string; en: string; ar: string }[];
  steps: Step[]; facts: Fact[]; papers: Paper[]; hours: Fact[];
  staff_phrases: Phrase[]; quick_replies: Phrase[];
  missing_info: { field: "bank" | "hospital"; question_en: string; question_ar: string }[];
  out_of_scope_en: string; out_of_scope_ar: string;
};

export const isSourced = (f: Fact): f is SourcedFact => !("status" in f) && !!(f as SourcedFact).source;

const CHECKED = "2026-12-09";
const SRC = {
  cbe_news: { publisher: "Bankygate (clause summary of the CBE circular of 30 Sep 2021; the original PDF could not be opened)", url: "https://www.bankygate.com/25145", level: "news", checked_on: CHECKED },
  bm_open: { publisher: "Banque Misr: Open Your Account Online", url: "https://banquemisr.com:443/Home/Digital%20Services/Open%20Your%20Account%20Online", level: "official", checked_on: CHECKED },
  bm_momken: { publisher: "Banque Misr: Al-Momken program details", url: "https://banquemisr.com/en/SMEs/Retail-Banking/Programs-and-Services/El-Momken/Elmomken-Details", level: "official", checked_on: CHECKED },
  bm_savings: { publisher: "Banque Misr: Savings accounts", url: "https://banquemisr.com/en/SMEs/Retail-Banking/Accounts-And-Deposits/Savings-Accounts/Details", level: "official", checked_on: CHECKED },
  nbe_news: { publisher: "Bnok24 (news, 10 Jul 2023): NBE online account request", url: "https://www.bnok24.com/?p=110115", level: "news", checked_on: CHECKED },
  wasel: { publisher: "MCIT (Wasel app listing, App Store; seller: Ministry of Communications and Information Technology)", url: "https://apps.apple.com/us/app/id6443973876", level: "official", checked_on: CHECKED },
  unhcr: { publisher: "UNHCR Egypt Help: health services", url: "https://help.unhcr.org/egypt/en/health-services/health-2/", level: "news", checked_on: CHECKED },
} satisfies Record<string, Source>;

// ---------- Bank: first savings account (default pack) ----------
const BANK_SAVINGS: Pack = {
  id: "bank_savings",
  version: "2026-12-09.2",
  place_kind: "bank",
  banks: ["nbe", "bank_misr"],
  paper_kinds: [
    { id: "national_id", en: "National ID", ar: "البطاقة", art: "national_id" },
    { id: "proof_of_address", en: "Proof of address", ar: "إثبات سكن", art: "proof_of_address" },
    { id: "proof_of_income", en: "Proof of income", ar: "إثبات دخل", art: "proof_of_income" },
    { id: "medical_report", en: "Medical or social card", ar: "تقرير طبي أو كارت التضامن", art: "medical_report" },
  ],
  staff_steps: [
    { id: "st_id", ar: "اتفضل البطاقة", en: "Your ID, please", art: "id" },
    { id: "st_form", ar: "املا الاستمارة دي", en: "Fill in this form", art: "form" },
    { id: "st_window", ar: "روح شباك {n}", en: "Go to window {n}", art: "roomsign", num: true },
    { id: "st_receipt", ar: "خلي الإيصال معاك", en: "Keep this receipt", art: "receipt" },
    { id: "st_back", ar: "تعالى تاني بكرة", en: "Come back tomorrow", art: "calendar" },
  ],
  goals: [{ id: "open_savings", en: "Open my first savings account", ar: "عايز أفتح أول حساب توفير" }],
  steps: [
    { id: "s1", topic: "access", icon: "support_agent", art: "counter_customer_service", title_en: "Ask for customer service", title_ar: "اطلب خدمة العملاء", ask_staff_ar: "لو سمحت، خدمة العملاء فين؟" },
    { id: "s2", topic: "goal", icon: "account_balance", art: "open_account", title_en: "Say: open a savings account", title_ar: "قول: عايز أفتح حساب توفير", ask_staff_ar: "عايز أفتح حساب توفير." },
    { id: "s3", topic: "papers", icon: "badge", art: "hand_over_papers", title_en: "Hand over your papers", title_ar: "سلّم الورق", ask_staff_ar: "محتاج أجيب ورق إيه؟" },
    { id: "s4", topic: "rules", icon: "edit_document", art: "sign_form", title_en: "Fill or sign the form", title_ar: "املا أو امضي الاستمارة", ask_staff_ar: "ممكن توريني أمضي فين؟" },
    { id: "s5", topic: "next", icon: "event", art: "what_next", title_en: "Ask what happens next", title_ar: "اسأل إيه اللي بعد كده", ask_staff_ar: "إمتى الحساب يبقى جاهز؟" },
  ],
  facts: [
    { id: "cbe_sign_access", topic: "access", source: SRC.cbe_news,
      text_en: "A Central Bank of Egypt circular (30 Sep 2021, as reported) asks banks to train at least 2 staff per branch, for example in sign language, or to offer a central audio-video sign-language link through the branch. Your branch may not have this: ask the staff.",
      text_ar: "تعليمات البنك المركزي (30 سبتمبر 2021، حسب الأخبار): البنك يدرّب 2 موظفين على الأقل في كل فرع، زي لغة الإشارة، أو يوفر تواصل بلغة الإشارة بالصوت والصورة من خلال الفرع. ممكن فرعك مايكونش فيه ده: اسأل الموظف." },
    { id: "cbe_chat", topic: "access", source: SRC.cbe_news,
      text_en: "The same circular (as reported) asks banks to offer written chat with customer service (chat banking).",
      text_ar: "نفس التعليمات (حسب الأخبار): البنك يوفر محادثة مكتوبة مع خدمة العملاء." },
    { id: "bm_steps", topic: "rules", bank: "bank_misr", source: SRC.bm_open,
      text_en: "Banque Misr: fill the account form online, choose a branch and a visit date, then visit the branch, show your national ID and sign to get your account number.",
      text_ar: "بنك مصر: املا طلب الحساب أونلاين واختار الفرع ويوم الزيارة، وبعدين روح الفرع ووري بطاقتك وامضي عشان تاخد رقم الحساب." },
    { id: "bm_eligible", topic: "rules", bank: "bank_misr", source: SRC.bm_open,
      text_en: "Banque Misr online account opening: Egyptians aged 16 or older, living in Egypt, with a valid national ID and no account at the bank yet. Not through a power of attorney.",
      text_ar: "فتح الحساب أونلاين في بنك مصر: للمصريين من سن 16 سنة، ساكنين في مصر، معاهم بطاقة سارية ومالهمش حساب في البنك. مش بتوكيل." },
    { id: "bm_momken_fee", topic: "fee", bank: "bank_misr", source: SRC.bm_momken,
      text_en: "Banque Misr Al-Momken savings account (for people with disabilities): opening the account is free of charge.",
      text_ar: "حساب الممكن للتوفير في بنك مصر (لذوي الإعاقة): فتح الحساب ببلاش." },
    { id: "bm_momken_min", topic: "fee", bank: "bank_misr", source: SRC.bm_momken,
      text_en: "Banque Misr Al-Momken savings account: minimum balance EGP 500.",
      text_ar: "حساب الممكن في بنك مصر: أقل رصيد 500 جنيه." },
    { id: "bm_saving_min", topic: "fee", bank: "bank_misr", source: SRC.bm_savings,
      text_en: "Banque Misr Egyptian-pound savings account: minimum balance for opening is EGP 3000. The same page says minimum balances changed on 1 July 2026, so ask the staff to confirm.",
      text_ar: "حساب التوفير بالجنيه في بنك مصر: أقل رصيد للفتح 3000 جنيه. نفس الصفحة بتقول إن الحد الأدنى اتغير من 1 يوليو 2026، فاسأل الموظف." },
    { id: "bm_fee_regular", topic: "fee", bank: "bank_misr", status: "to_source",
      where: "Banque Misr Schedule of Charges for individual accounts (banquemisr.com/-/media/Schedule-of-Charges-Individual-Accounts-EN.pdf): the copy fetched 9 Dec 2026 is dated April 2024 and its table did not read cleanly" },
    { id: "nbe_steps", topic: "rules", bank: "nbe", source: SRC.nbe_news,
      text_en: "National Bank of Egypt (news, 2023): you can start the account request on the bank's website, then visit a branch to sign and finish the papers (a bank employee visit is offered only for some people and areas).",
      text_ar: "البنك الأهلي (أخبار 2023): ممكن تبدأ طلب الحساب على موقع البنك، وبعدين تروح الفرع تمضي وتكمّل الورق (زيارة موظف البنك متاحة لبعض الناس والأماكن بس)." },
    { id: "nbe_fee", topic: "fee", bank: "nbe", status: "to_source",
      where: "National Bank of Egypt tariff / savings account terms on nbe.com.eg (opening fee and minimum balance); not found on a fetched NBE page on 9 Dec 2026" },
  ],
  papers: [
    { id: "bm_p_id", topic: "papers", bank: "bank_misr", icon: "id_card", art: "national_id", required: true, source: SRC.bm_open,
      text_en: "Valid national ID card", text_ar: "بطاقة رقم قومي سارية" },
    { id: "bm_p_medical", topic: "papers", bank: "bank_misr", icon: "description", art: "medical_report", required: false, source: SRC.bm_momken,
      text_en: "For the Al-Momken account: the medical report or the social solidarity card", text_ar: "لحساب الممكن: التقرير الطبي أو كارت التضامن" },
    { id: "nbe_p_id", topic: "papers", bank: "nbe", icon: "id_card", art: "national_id", required: true, source: SRC.nbe_news,
      text_en: "Valid national ID card (or an Egyptian passport showing the national ID number)", text_ar: "بطاقة رقم قومي سارية (أو باسبور مصري عليه الرقم القومي)" },
    { id: "nbe_p_address", topic: "papers", bank: "nbe", icon: "home", art: "proof_of_address", required: false, source: SRC.nbe_news,
      text_en: "Proof of address, if it is not the address on your ID", text_ar: "إثبات سكن، لو العنوان مش زي البطاقة" },
    { id: "nbe_p_income", topic: "papers", bank: "nbe", icon: "description", art: "proof_of_income", required: false, source: SRC.nbe_news,
      text_en: "Proof of employer and income, if not shown on your ID", text_ar: "إثبات جهة العمل والدخل، لو مش مكتوب في البطاقة" },
  ],
  hours: [
    { id: "bm_hours", topic: "hours", bank: "bank_misr", status: "to_source", where: "Banque Misr branch locator on banquemisr.com (not fetched)" },
    { id: "nbe_hours", topic: "hours", bank: "nbe", status: "to_source", where: "National Bank of Egypt branch locator on nbe.com.eg (not fetched)" },
  ],
  staff_phrases: [
    { id: "sp_deaf", ar: "أنا أصم. ممكن تكتب لي؟", en: "I am deaf. Can you write to me?" },
    { id: "sp_open_savings", ar: "عايز أفتح حساب توفير.", en: "I want to open a savings account.", goal: true },
    { id: "sp_momken", ar: "عندكم حساب الممكن لذوي الإعاقة؟", en: "Do you have the Al-Momken account for people with disabilities?", bank: "bank_misr" },
    { id: "sp_papers_q", ar: "محتاج أجيب ورق إيه؟", en: "What papers do I need?", topic: "papers" },
    { id: "sp_fee_q", ar: "فتح الحساب بكام؟ وأقل رصيد كام؟", en: "How much does opening the account cost, and what is the minimum balance?", topic: "fee" },
    { id: "sp_hours_q", ar: "الفرع بيفتح لحد إمتى؟", en: "Until what time is the branch open?", topic: "hours" },
    { id: "sp_sign_q", ar: "فيه موظف بيعرف لغة الإشارة، أو مكالمة فيديو بلغة الإشارة؟", en: "Is there a staff member who knows sign language, or a sign-language video call?", topic: "access" },
    { id: "sp_help", ar: "مساعدة", en: "Help", clip_id: "kg_mosa3da" },
    { id: "sp_where", ar: "فين؟", en: "Where?", clip_id: "kg_fein" },
  ],
  quick_replies: [
    { id: "qr_yes", ar: "أيوه", en: "Yes" },
    { id: "qr_no", ar: "لأ", en: "No" },
    { id: "qr_write", ar: "اكتبها لي لو سمحت", en: "Please write it" },
    { id: "qr_repeat", ar: "ممكن تعيد تاني؟", en: "Can you repeat?" },
    { id: "qr_sorry", ar: "آسف", en: "Sorry", clip_id: "kg_asef" },
    { id: "qr_thanks", ar: "شكراً", en: "Thank you", clip_id: "kg_shokran" },
  ],
  missing_info: [{ field: "bank", question_en: "Which bank?", question_ar: "أنهي بنك؟" }],
  out_of_scope_en: "Maak helps at bank and hospital counters in Egypt.",
  out_of_scope_ar: "معاك بيساعدك في البنك والمستشفى في مصر.",
};

// ---------- Hospital reception ----------
const HOSPITAL_RECEPTION: Pack = {
  id: "hospital_reception",
  version: "2026-12-09.2",
  place_kind: "hospital",
  paper_kinds: [
    { id: "national_id", en: "National ID", ar: "البطاقة", art: "national_id" },
    { id: "medical_report", en: "Medical or insurance card", ar: "كارت التأمين أو التقرير الطبي", art: "medical_report" },
  ],
  staff_steps: [
    { id: "st_id", ar: "اتفضل البطاقة", en: "Your ID, please", art: "id" },
    { id: "st_wait", ar: "استنى لما ننده رقمك", en: "Wait for your number", art: "chair" },
    { id: "st_floor", ar: "العيادة في الدور {n}", en: "The clinic is on floor {n}", art: "stairs", num: true },
    { id: "st_receipt", ar: "خلي الإيصال معاك", en: "Keep this receipt", art: "receipt" },
    { id: "st_back", ar: "تعالى تاني بكرة", en: "Come back tomorrow", art: "calendar" },
  ],
  goals: [{ id: "register_visit", en: "Register at hospital reception", ar: "عايز أسجل في استقبال المستشفى" }],
  steps: [
    { id: "s1", topic: "goal", icon: "person", art: "who_is_patient", title_en: "Say who the patient is", title_ar: "قول مين العيان", ask_staff_ar: "أنا العيان. أنا أصم، ممكن تكتب لي؟" },
    { id: "s2", topic: "papers", icon: "description", art: "registration_paper", title_en: "Get the registration paper", title_ar: "خد ورقة التسجيل", ask_staff_ar: "محتاج ورق إيه عشان أسجل؟" },
    { id: "s3", topic: "rules", icon: "local_hospital", art: "which_clinic", title_en: "Ask which clinic or desk", title_ar: "اسأل أنهي عيادة أو شباك", ask_staff_ar: "أروح أنهي عيادة أو شباك؟" },
    { id: "s4", topic: "fee", icon: "hourglass_top", art: "wait_or_pay", title_en: "Wait or pay", title_ar: "استنى أو ادفع", ask_staff_ar: "أدفع حاجة؟ وأستنى فين؟" },
    { id: "s5", topic: "next", icon: "event", art: "what_next", title_en: "Ask what happens next", title_ar: "اسأل إيه اللي بعد كده", ask_staff_ar: "إيه اللي بعد كده؟" },
  ],
  facts: [
    { id: "h_wasel", topic: "access", source: SRC.wasel,
      text_en: "Wasel (واصل) is an app from Egypt's Ministry of Communications for deaf and hard-of-hearing people: free video calls with sign-language interpreters to reach services such as emergency, ambulance and firefighting. Check it still works before relying on it.",
      text_ar: "واصل تطبيق من وزارة الاتصالات للصم وضعاف السمع: مكالمة فيديو ببلاش مع مترجم لغة إشارة عشان توصل لخدمات زي الطوارئ والإسعاف والمطافي. اتأكد إنه شغال قبل ما تعتمد عليه." },
    { id: "h_er_cost", topic: "fee", scope: "emergency", source: SRC.unhcr,
      text_en: "Public (Ministry of Health) hospitals give basic life-saving emergency care free or at an affordable cost; more advanced care or a stay over 24 hours is paid.",
      text_ar: "مستشفيات وزارة الصحة بتقدم الطوارئ الأساسية ببلاش أو بسعر بسيط؛ العلاج الأكبر أو الإقامة أكتر من 24 ساعة بفلوس." },
    { id: "h_123", topic: "access", scope: "emergency", source: SRC.unhcr,
      text_en: "Phone 123 to ask for an ambulance to the nearest Ministry of Health hospital.",
      text_ar: "رقم 123 بيطلب إسعاف لأقرب مستشفى تبع وزارة الصحة." },
    { id: "h_fee_clinic", topic: "fee", status: "to_source", where: "the hospital's own page or the Ministry of Health and Population (mohp.gov.eg) page on outpatient clinic fees" },
  ],
  papers: [
    { id: "h_papers", topic: "papers", status: "to_source", icon: "description", art: "registration_paper", required: true, where: "the hospital's own page or the Ministry of Health and Population (mohp.gov.eg) page on registration papers" },
  ],
  hours: [{ id: "h_hours", topic: "hours", status: "to_source", where: "the hospital's own page (opening hours of reception and clinics)" }],
  staff_phrases: [
    { id: "sp_deaf", ar: "أنا أصم. ممكن تكتب لي؟", en: "I am deaf. Can you write to me?" },
    { id: "sp_register", ar: "عايز أسجل عشان أكشف.", en: "I want to register to see a doctor.", goal: true },
    { id: "sp_papers_q", ar: "محتاج ورق إيه عشان أسجل؟", en: "What papers do I need to register?", topic: "papers" },
    { id: "sp_fee_q", ar: "الكشف بكام؟", en: "How much is the visit?", topic: "fee" },
    { id: "sp_hours_q", ar: "العيادة شغالة لحد إمتى؟", en: "Until what time is the clinic open?", topic: "hours" },
    { id: "sp_sign_q", ar: "فيه حد بيعرف لغة الإشارة هنا؟", en: "Is there someone here who knows sign language?", topic: "access" },
    { id: "sp_help", ar: "مساعدة", en: "Help", clip_id: "kg_mosa3da" },
    { id: "sp_where", ar: "فين؟", en: "Where?", clip_id: "kg_fein" },
  ],
  quick_replies: [
    { id: "qr_yes", ar: "أيوه", en: "Yes" },
    { id: "qr_no", ar: "لأ", en: "No" },
    { id: "qr_write", ar: "اكتبها لي لو سمحت", en: "Please write it" },
    { id: "qr_repeat", ar: "ممكن تعيد تاني؟", en: "Can you repeat?" },
    { id: "qr_thanks", ar: "شكراً", en: "Thank you", clip_id: "kg_shokran" },
  ],
  missing_info: [{ field: "hospital", question_en: "Which hospital?", question_ar: "أنهي مستشفى؟" }],
  out_of_scope_en: "Maak helps at bank and hospital counters in Egypt.",
  out_of_scope_ar: "معاك بيساعدك في البنك والمستشفى في مصر.",
};

export const PACKS: Record<string, Pack> = { bank_savings: BANK_SAVINGS, hospital_reception: HOSPITAL_RECEPTION };
export const DEFAULT_PACK = "bank_savings";

// Fixed list for branch_info (no free text). Egypt's 27 governorates.
export const GOVERNORATES = [
  "cairo", "giza", "alexandria", "qalyubia", "sharqia", "dakahlia", "beheira", "kafr_el_sheikh", "gharbia", "monufia",
  "damietta", "port_said", "ismailia", "suez", "faiyum", "beni_suef", "minya", "asyut", "sohag", "qena", "luxor", "aswan",
  "red_sea", "new_valley", "matrouh", "north_sinai", "south_sinai",
];

// The official Egyptian Sign Language dictionary is not named yet: sign_lookup uses only Maak's recorded clips.
export const OFFICIAL_SIGN_DICTIONARY = { status: "to_source", where: "an official Egyptian Sign Language dictionary (not yet named)" } as const;
