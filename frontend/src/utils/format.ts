import type { LangCode } from "../types/api";

export function formatEdition(edition: string | null | undefined, lang: LangCode): string {
  if (edition === "Edition_1") {
    return lang === "kz" ? "1-басылым" : "Издание 1";
  }
  if (edition === "Edition_2") {
    return lang === "kz" ? "2-басылым" : "Издание 2";
  }
  return edition ?? "—";
}

export function formatEditionShort(edition: string | null | undefined, lang: LangCode): string {
  if (edition === "Edition_1") {
    return lang === "kz" ? "1-бас." : "Изд. 1";
  }
  if (edition === "Edition_2") {
    return lang === "kz" ? "2-бас." : "Изд. 2";
  }
  return edition ?? "—";
}

export function formatHours(hours: number, lang: LangCode): string {
  return lang === "kz" ? `${hours} сағ` : `${hours} ч`;
}

export function formatHoursWord(hours: number, lang: LangCode): string {
  if (lang === "kz") {
    return `${hours} сағат`;
  }
  const abs = Math.abs(hours);
  if (abs % 10 === 1 && abs % 100 !== 11) return `${hours} час`;
  if (abs % 10 >= 2 && abs % 10 <= 4 && (abs % 100 < 12 || abs % 100 > 14)) return `${hours} часа`;
  return `${hours} часов`;
}

export function formatPValue(p: number): string {
  if (p < 0.001) return "p < 0.001";
  return `p = ${p.toFixed(4)}`;
}

const SHORT_GOAL_RU: Record<string, string> = {
  "5.1.2.14": "Сокращение дробей",
  "5.1.2.15": "Общий знаменатель",
  "5.1.2.16": "Сравнение дробей",
  "5.1.2.17": "Сложение (один знаменатель)",
  "5.1.2.18": "Сложение (разные знаменатели)",
};

const SHORT_GOAL_KZ: Record<string, string> = {
  "5.1.2.14": "Бөлшектерді қысқарту",
  "5.1.2.15": "Жаңа бөлімге келтіру",
  "5.1.2.16": "Бөлшектерді салыстыру",
  "5.1.2.17": "Бірдей бөліммен қосу",
  "5.1.2.18": "Әртүрлі бөліммен қосу",
};

export function formatShortGoalName(code: string, lang: LangCode, fallback?: string): string {
  const map = lang === "kz" ? SHORT_GOAL_KZ : SHORT_GOAL_RU;
  return map[code] ?? fallback ?? code;
}

export function formatLanguageLabel(code: string, uiLang: LangCode): string {
  if (code === "RU") return uiLang === "kz" ? "орыс тілі" : "рус. яз.";
  if (code === "KZ") return uiLang === "kz" ? "қаз. тілі" : "каз. яз.";
  return code;
}
