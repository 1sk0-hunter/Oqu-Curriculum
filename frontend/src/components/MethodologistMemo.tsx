import { Clock, FileText, Printer, ShieldCheck, Sparkles } from "lucide-react";
import type { LangCode, MethodologistPackResponse } from "../types/api";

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

  return (
    <section className="print-only-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            {isUiKz
              ? "Әдіскер папкасы • ИИ + Ресми норматив"
              : "Пакет методиста • ИИ-генерация по проверенным числам"}
          </span>
          <h2 className="mt-0.5 text-lg font-extrabold text-slate-900">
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
              className={`whitespace-nowrap rounded-md px-2.5 py-1 transition ${
                memoLang === "ru" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
              }`}
            >
              Записка (РУС)
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => onMemoLangChange("kz")}
              className={`whitespace-nowrap rounded-md px-2.5 py-1 transition ${
                memoLang === "kz" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
              }`}
            >
              Жазба (ҚАЗ)
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => onGenerate(memoLang)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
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
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {isUiKz ? "Басып шығару / PDF" : "Печать / PDF"}
            </button>
          )}
        </div>
      </div>

      {!pack ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-8 text-center">
          <FileText className="h-8 w-8 text-indigo-400" />
          <p className="mt-2 max-w-md text-xs text-slate-600">
            {isUiKz
              ? "Түймені бассаңыз, жүйе ҚР ОАМ №399 бұйрығы мен ББЖМ-2024 есебіне сілтеме жасай отырып, тексерілген сандар негізінде ресми жазба мен сабақ жоспарын дайындайды."
              : "Нажмите кнопку выше, чтобы мгновенно сформировать официальную служебную записку для педсовета (со ссылками на Приказ МП РК № 399 и отчёт МОДО-2024) и план перенесённого 45-минутного урока."}
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Official Memo */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                {pack.source === "gemini"
                  ? "Gemini 2.5 Flash • Numeric Guard Verified"
                  : "Offline Verified Shield • 0% Hallucinations"}
              </span>
              <span className="font-mono-num text-[11px] text-slate-400">{pack.generated_at}</span>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] font-medium text-slate-600">
              {pack.normative_header}
            </div>

            <h3 className="text-base font-extrabold text-slate-900">{pack.memo_title}</h3>
            <p className="text-xs leading-relaxed text-slate-700">{pack.memo_summary}</p>

            <div className="space-y-1.5">
              {pack.key_findings.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-lg bg-white px-3 py-2 text-xs text-slate-700 ring-1 ring-slate-200/70"
                >
                  {item}
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-3 text-xs font-medium text-indigo-950">
              {pack.ktp_decision}
            </div>
          </div>

          {/* 45-Minute Remedial Lesson Plan */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-6">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-indigo-600" />
              <h3 className="text-base font-extrabold text-slate-900">{pack.lesson_title}</h3>
            </div>
            <p className="text-xs font-medium text-slate-600">{pack.lesson_goal}</p>

            <div className="space-y-2.5">
              {pack.lesson_stages.map((st, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="font-mono-num shrink-0 whitespace-nowrap rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white">
                        {st.time_range}
                      </span>
                      <span className="text-xs font-bold leading-snug text-slate-900">{st.title}</span>
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200">
                      {st.modo_level}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{st.activity}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
