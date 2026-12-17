import { useEffect, useState } from "react";
import { Check, CheckSquare, Clock, Copy, Download, FileText, Printer, ShieldCheck, Sparkles } from "lucide-react";
import { downloadMethodologistPackDocx } from "../api/client";
import type { LangCode, MethodologistPackResponse } from "../types/api";
import { triggerScopedPrint } from "./PrintableLessonPack";
import { MemoSkeleton } from "./Skeletons";

interface MethodologistMemoProps {
  pack: MethodologistPackResponse | null;
  uiLang: LangCode;
  memoLang: LangCode;
  loading: boolean;
  onMemoLangChange: (lang: LangCode) => void;
  onGenerate: (lang: LangCode) => void;
}

export function MethodologistMemo({
  pack,
  uiLang,
  memoLang,
  loading,
  onMemoLangChange,
  onGenerate,
}: MethodologistMemoProps) {
  const isUiKz = uiLang === "kz";
  const [approvedByMethodologist, setApprovedByMethodologist] = useState(false);
  const [copied, setCopied] = useState(false);
  const [docxBusy, setDocxBusy] = useState(false);

  useEffect(() => {
    setApprovedByMethodologist(false);
    setCopied(false);
  }, [pack?.generated_at, pack?.lang]);

  async function handleDownloadDocx() {
    if (!pack || !approvedByMethodologist) return;
    setDocxBusy(true);
    try {
      await downloadMethodologistPackDocx(pack);
    } finally {
      setDocxBusy(false);
    }
  }

  async function handleCopyText() {
    if (!pack) return;
    const stagesText = pack.lesson_stages
      .map((s) => `• ${s.time_range} — ${s.title} (${s.modo_level}): ${s.activity}`)
      .join("\n");
    const fullText = [
      pack.normative_header,
      "",
      pack.memo_title,
      "",
      pack.memo_summary,
      "",
      ...pack.key_findings.map((f) => `- ${f}`),
      "",
      pack.ktp_decision,
      "",
      pack.lesson_title,
      pack.lesson_goal,
      stagesText,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <section className="print-only-card print-target-memo rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-brand-700">
            {isUiKz
              ? "4-қадам • Педкеңеске дайын құжат"
              : "Шаг 4 • Готовый документ для педсовета"}
          </span>
          <h2 className="mt-0.5 text-xl font-extrabold text-ink">
            {isUiKz
              ? "Педкеңеске арналған жазба және 45-минуттық сабақ жоспары"
              : "Аналитическая записка для педсовета и план 45-минутного урока"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
            <button
              type="button"
              disabled={loading}
              onClick={() => onMemoLangChange("ru")}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 transition ${
                memoLang === "ru" ? "bg-white text-brand-800 shadow-sm" : "text-slate-600"
              }`}
            >
              Записка (РУС)
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => onMemoLangChange("kz")}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 transition ${
                memoLang === "kz" ? "bg-white text-brand-800 shadow-sm" : "text-slate-600"
              }`}
            >
              Жазба (ҚАЗ)
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => onGenerate(memoLang)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-800 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            {loading
              ? isUiKz
                ? "Құрастырылуда..."
                : "Генерируется..."
              : pack
              ? isUiKz
                ? "Құжатты жаңарту"
                : "Обновить документ"
              : isUiKz
              ? "Педкеңеске негіздеме жасау"
              : "Сформировать обоснование для педсовета"}
          </button>

          {pack && (
            <>
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                {copied ? (
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4 shrink-0" />
                )}
                {copied
                  ? isUiKz
                    ? "Көшірілді!"
                    : "Скопировано!"
                  : isUiKz
                  ? "Мәтінді көшіру"
                  : "Скопировать текст"}
              </button>

              <button
                type="button"
                disabled={!approvedByMethodologist || docxBusy}
                title={
                  !approvedByMethodologist
                    ? isUiKz
                      ? "Алдымен төменде «Әдіскер бақылауы» белгісін қойыңыз"
                      : "Сначала отметьте «Контроль методиста» ниже"
                    : undefined
                }
                onClick={() => void handleDownloadDocx()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800 transition hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4 shrink-0" />
                {docxBusy
                  ? isUiKz
                    ? "Жүктелуде..."
                    : "Сохранение..."
                  : isUiKz
                  ? "Word (.docx)"
                  : "Скачать .docx (Word)"}
              </button>

              <button
                type="button"
                disabled={!approvedByMethodologist}
                title={
                  !approvedByMethodologist
                    ? isUiKz
                      ? "Алдымен төменде «Әдіскер бақылауы» белгісін қойыңыз"
                      : "Сначала отметьте «Контроль методиста» ниже"
                    : undefined
                }
                onClick={() => triggerScopedPrint("memo")}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Printer className="h-4 w-4 shrink-0" />
                {isUiKz ? "Басып шығару / PDF" : "Печать / PDF"}
              </button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <MemoSkeleton />
      ) : !pack ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
          <FileText className="h-8 w-8 text-brand-600" />
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-600">
            {isUiKz
              ? "Түймені бассаңыз, жүйе ҚР ОАМ № 399 бұйрығының реквизиттері мен ББЖМ-2024 есебіне библиографиялық сілтемесі бар ресми жазба мен сабақ жоспарын дайындайды."
              : "Нажмите кнопку выше, чтобы сформировать аналитическую записку для педсовета (с реквизитами Приказа МП РК № 399 и библиографической ссылкой на отчёт МОДО-2024) и план перенесённого 45-минутного урока."}
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Official Memo */}
          <div className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/60 p-5 lg:col-span-6">
            <div className="no-print flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${
                  pack.verified_numbers?.is_synthetic_demo
                    ? "bg-amber-50 text-amber-900 ring-amber-200"
                    : "bg-emerald-50 text-emerald-800 ring-emerald-200"
                }`}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                {pack.verified_numbers?.is_synthetic_demo
                  ? isUiKz
                    ? "Демо-кесте бойынша есеп (синтетикалық деректер)"
                    : "Расчёт по демо-таблице (синтетические данные)"
                  : isUiKz
                  ? "Жүктелген файл бойынша есеп"
                  : "Расчёт по загруженному файлу"}
              </span>
              <span className="num-tabular text-xs text-slate-500">{pack.generated_at}</span>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs font-medium leading-relaxed text-slate-600">
              {pack.normative_header}
            </div>

            <h3 className="text-base font-extrabold leading-snug text-ink">{pack.memo_title}</h3>
            <p className="text-sm leading-relaxed text-slate-700">{pack.memo_summary}</p>

            <div className="space-y-2">
              {pack.key_findings.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-lg bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-700 ring-1 ring-slate-200/80"
                >
                  {item}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-3.5 text-sm font-medium leading-relaxed text-ink">
              {pack.ktp_decision}
            </div>

            {/* Human-in-the-loop Methodologist Approval */}
            <label className="no-print flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={approvedByMethodologist}
                onChange={(e) => setApprovedByMethodologist(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-brand-700"
              />
              <span>
                {isUiKz
                  ? "Әдіскер тексеруі: сандар мен сценарийлік ұсыныс тексерілді, педкеңеске ұсынуға болады."
                  : "Контроль методиста: цифры и сценарная рекомендация сверены, документ готов к вынесению на педсовет."}
              </span>
            </label>

            {approvedByMethodologist && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
                <CheckSquare className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  {isUiKz
                    ? `Әдіскер мақұлдады • ${pack.generated_at}`
                    : `Согласовано методистом • ${pack.generated_at}`}
                </span>
              </div>
            )}
          </div>

          {/* 45-Minute Remedial Lesson Plan */}
          <div className="space-y-3.5 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 shrink-0 text-brand-700" />
              <h3 className="text-base font-extrabold leading-snug text-ink">{pack.lesson_title}</h3>
            </div>
            <p className="text-sm font-medium leading-relaxed text-slate-600">{pack.lesson_goal}</p>

            <div className="space-y-3">
              {pack.lesson_stages.map((st, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="num-tabular shrink-0 whitespace-nowrap rounded-md bg-brand-700 px-2.5 py-0.5 text-xs font-bold text-white">
                        {st.time_range}
                      </span>
                      <span className="text-sm font-bold leading-snug text-ink">{st.title}</span>
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                      {st.modo_level}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{st.activity}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
