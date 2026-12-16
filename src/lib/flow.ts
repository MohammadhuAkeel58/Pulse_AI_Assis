import type { Prisma, PrismaClient } from "@prisma/client";

// Pre-built questions: every new customer first picks a language, then answers
// the business's questions. At the end we thank them, save a Lead, and hand the
// chat to staff. Everything here is fixed text: no AI is used.

export const LANGS = ["en", "si", "ta"] as const;
export type Lang = (typeof LANGS)[number];
export type Texts = Partial<Record<Lang, string>>;

export const LANG_NAMES: Record<Lang, string> = { en: "English", si: "සිංහල", ta: "தமிழ்" };

export const LANGUAGE_MENU =
  "Please choose your language / කරුණාකර ඔබේ භාෂාව තෝරන්න / உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்:\n\n" +
  "1. English\n2. සිංහල (Sinhala)\n3. தமிழ் (Tamil)";

const NUMBER_HINT: Record<Lang, string> = {
  en: "Reply with a number.",
  si: "අංකයක් යවන්න.",
  ta: "ஒரு எண்ணை அனுப்பவும்.",
};

export const DEFAULT_THANK_YOU: Record<Lang, string> = {
  en: "Thank you! Someone from our team will contact you soon.",
  si: "ස්තූතියි! අපගේ කණ්ඩායමේ කෙනෙකු ඉක්මනින් ඔබව සම්බන්ධ කර ගනීවි.",
  ta: "நன்றி! எங்கள் குழுவைச் சேர்ந்த ஒருவர் விரைவில் உங்களைத் தொடர்புகொள்வார்.",
};

export const DEFAULT_QUESTIONS: { text: Texts; options: Texts[] }[] = [
  { text: { en: "What is your name?", si: "ඔබේ නම කුමක්ද?", ta: "உங்கள் பெயர் என்ன?" }, options: [] },
  {
    text: {
      en: "Which service are you interested in?",
      si: "ඔබ උනන්දු වන්නේ කුමන සේවාවටද?",
      ta: "நீங்கள் எந்த சேவையில் ஆர்வமாக உள்ளீர்கள்?",
    },
    options: [
      { en: "AI support agent" },
      { en: "Workflow automation" },
      { en: "Custom AI agent" },
      { en: "Website or app" },
      { en: "Digital marketing" },
      { en: "Other", si: "වෙනත්", ta: "மற்றவை" },
    ],
  },
  {
    text: {
      en: "What is the best phone number to contact you?",
      si: "ඔබව සම්බන්ධ කර ගැනීමට හොඳම දුරකථන අංකය කුමක්ද?",
      ta: "உங்களைத் தொடர்புகொள்ள சிறந்த தொலைபேசி எண் எது?",
    },
    options: [],
  },
  {
    text: {
      en: "When is the best time to contact you?",
      si: "ඔබව සම්බන්ධ කර ගැනීමට හොඳම වේලාව කුමක්ද?",
      ta: "உங்களைத் தொடர்புகொள்ள சிறந்த நேரம் எது?",
    },
    options: [
      { en: "Morning", si: "උදේ", ta: "காலை" },
      { en: "Afternoon", si: "දවල්", ta: "மதியம்" },
      { en: "Evening", si: "හවස", ta: "மாலை" },
    ],
  },
];

// Text in the chosen language, falling back to English.
export function pick(t: unknown, lang: Lang): string {
  const o = (t ?? {}) as Texts;
  return (o[lang] || o.en || "").trim();
}

export function parseLanguage(input: string): Lang | null {
  const s = input.trim().toLowerCase();
  if (/^(1|1\.|one|en|eng|english|ඉංග්‍රීසි|ஆங்கிலம்)$/.test(s)) return "en";
  if (/^(2|2\.|two|si|sin|sinhala|sinhalese|සිංහල|සිංහලෙන්|சிங்களம்)$/.test(s)) return "si";
  if (/^(3|3\.|three|ta|tam|tamil|demala|දෙමළ|தமிழ்)$/.test(s)) return "ta";
  return null;
}

export function formatQuestion(q: { text: unknown; options: unknown }, lang: Lang): string {
  const options = (q.options as Texts[]) ?? [];
  if (options.length === 0) return pick(q.text, lang);
  const list = options.map((o, i) => `${i + 1}. ${pick(o, lang)}`).join("\n");
  return `${pick(q.text, lang)}\n\n${list}\n\n${NUMBER_HINT[lang]}`;
}

// Turns "2" (or the option's text in any language) into the English option.
export function matchOption(answer: string, options: Texts[]): string {
  const s = answer.trim();
  const n = Number(s.replace(/[.)]$/, ""));
  if (Number.isInteger(n) && n >= 1 && n <= options.length) return options[n - 1].en ?? s;
  const lower = s.toLowerCase();
  const hit = options.find((o) => LANGS.some((l) => o[l] && o[l]!.toLowerCase() === lower));
  return hit?.en ?? s; // not an option: keep exactly what the customer wrote
}

export async function ensureDefaultQuestions(db: PrismaClient, businessId: string) {
  const b = await db.business.findFirst({ where: { id: businessId }, select: { flowSeeded: true } });
  if (!b || b.flowSeeded) return;
  await db.$transaction(async (tx) => {
    const claimed = await tx.business.updateMany({ where: { id: businessId, flowSeeded: false }, data: { flowSeeded: true } });
    if (claimed.count === 0) return; // someone else seeded at the same moment
    await tx.flowQuestion.createMany({
      data: DEFAULT_QUESTIONS.map((q, i) => ({
        businessId,
        position: i,
        text: q.text as Prisma.InputJsonValue,
        options: q.options as Prisma.InputJsonValue,
      })),
    });
  });
}

export type FlowResult =
  | { handled: false } // flow finished or off: let the AI answer
  | { handled: true; reply: string; finished: boolean };

type Answer = { question: string; answer: string };

// Moves the customer one step through the questions. Call it after saving
// the customer's message, only when the chat is AI_ACTIVE.
export async function runFlow(
  db: PrismaClient,
  businessId: string,
  conversationId: string,
  text: string,
): Promise<FlowResult> {
  const business = await db.business.findFirst({ where: { id: businessId } });
  const conv = await db.conversation.findFirst({ where: { id: conversationId, businessId } });
  if (!business || !conv || !business.flowEnabled || conv.flowStage === "DONE") return { handled: false };

  const save = (data: Prisma.ConversationUpdateManyMutationInput) =>
    db.conversation.updateMany({ where: { id: conv.id, businessId }, data });

  if (conv.flowStage === "NOT_STARTED") {
    await save({ flowStage: "LANGUAGE" });
    return { handled: true, reply: LANGUAGE_MENU, finished: false };
  }

  await ensureDefaultQuestions(db, businessId);
  const questions = await db.flowQuestion.findMany({ where: { businessId }, orderBy: { position: "asc" } });

  if (conv.flowStage === "LANGUAGE") {
    const lang = parseLanguage(text);
    if (!lang) return { handled: true, reply: LANGUAGE_MENU, finished: false };
    if (questions.length === 0) return finish(db, business, conv, lang, []);
    await save({ language: lang, flowStage: "QUESTIONS", flowIndex: 0, flowAnswers: [] });
    return { handled: true, reply: formatQuestion(questions[0], lang), finished: false };
  }

  // QUESTIONS: store the answer to the current question, then ask the next one.
  const lang = (conv.language as Lang) || "en";
  const answers = [...((conv.flowAnswers as Answer[]) ?? [])];
  const current = questions[conv.flowIndex];
  if (current) {
    answers.push({
      question: pick(current.text, "en"),
      answer: matchOption(text, (current.options as Texts[]) ?? []).slice(0, 1000),
    });
  }
  const next = conv.flowIndex + 1;
  if (next < questions.length) {
    await save({ flowIndex: next, flowAnswers: answers });
    return { handled: true, reply: formatQuestion(questions[next], lang), finished: false };
  }
  return finish(db, business, conv, lang, answers);
}

async function finish(
  db: PrismaClient,
  business: { id: string; flowThankYou: unknown },
  conv: { id: string; channel: Prisma.LeadCreateManyInput["channel"]; customerId: string },
  lang: Lang,
  answers: Answer[],
): Promise<FlowResult> {
  const summary = answers.map((a) => `${a.question} ${a.answer}`).join(" | ");
  await db.$transaction([
    db.lead.create({
      data: {
        businessId: business.id,
        conversationId: conv.id,
        channel: conv.channel,
        customerId: conv.customerId,
        language: lang,
        answers: answers as Prisma.InputJsonValue,
      },
    }),
    db.conversation.updateMany({
      where: { id: conv.id, businessId: business.id },
      data: {
        language: lang,
        flowStage: "DONE",
        flowAnswers: answers as Prisma.InputJsonValue,
        state: "HUMAN_PENDING",
        handoverReason: `New lead: ${summary}`.slice(0, 300),
      },
    }),
  ]);
  const reply = pick(business.flowThankYou, lang) || DEFAULT_THANK_YOU[lang];
  return { handled: true, reply, finished: true };
}
