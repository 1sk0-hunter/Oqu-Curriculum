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
