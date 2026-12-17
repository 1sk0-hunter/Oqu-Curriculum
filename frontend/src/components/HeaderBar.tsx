import { BookOpenCheck, FileSpreadsheet, Layers, SlidersHorizontal, Sparkles } from "lucide-react";
import type { LangCode } from "../types/api";
import type { AppView } from "./MondayDecisionHub";

interface HeaderBarProps {
  uiLang: LangCode;
  onLangChange: (lang: LangCode) => void;
  threshold: number;
  onThresholdChange: (value: number) => void;
  datasetSource: string;
  totalStudents: number;
  onOpenTasks: () => void;
  onOpenCsv: () => void;
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

export function HeaderBar({
  uiLang,
  onLangChange,
  threshold,
  onThresholdChange,
  datasetSource,
  totalStudents,
  onOpenTasks,
  onOpenCsv,
  activeView,
  onNavigate,
}: HeaderBarProps) {
  const isKz = uiLang === "kz";

  const detailViews: Array<{ id: Exclude<AppView, "home">; label: string }> = [
    { id: "gaps", label: isKz ? "Барлық тақырып" : "Все темы" },
    { id: "textbooks", label: isKz ? "Оқулықтар" : "Учебники" },
    { id: "plan", label: isKz ? "Сағат және сабақ" : "Часы и урок" },
    { id: "memo", label: isKz ? "Педкеңес жазбасы" : "Записка" },
  ];

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 py-2.5 sm:px-6">
        {/* Row 1: Brand + Global Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 lg:flex-nowrap">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("home")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm transition hover:bg-brand-800"
              title={isKz ? "Басты бетке оралу" : "На главный экран"}
            >
              <BookOpenCheck className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("home")}
                className="text-lg font-extrabold tracking-tight text-ink hover:text-brand-800"
              >
                OquPulse
              </button>
              <span className="whitespace-nowrap rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200">
                {isKz ? "5-сынып • Жай бөлшектер" : "5 класс • Обыкновенные дроби"}
              </span>
              <span className="hidden whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 xl:inline-block">
                {isKz ? "ҮОБ №399 • ББЖМ-2024" : "ТУП №399 • МОДО-2024"}
              </span>
              <span
                className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
                  datasetSource === "synthetic_modo_5grade.csv"
                    ? "bg-amber-50 text-amber-800 ring-amber-200"
                    : "bg-emerald-50 text-emerald-800 ring-emerald-200"
                }`}
              >
                {datasetSource === "synthetic_modo_5grade.csv"
                  ? isKz
                    ? "Демо (синтетика)"
                    : "Демо-данные"
                  : isKz
                  ? "Өз CSV"
                  : "Свои данные"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <div
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
              title={
                isKz
                  ? "Тақырыпты меңгерді деп есептелетін ең төменгі балл (әдепкі: 60%)"
                  : "Проходной балл, с которого тема считается освоенной (по умолчанию 60%)"
              }
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="whitespace-nowrap font-medium text-slate-600">
                {isKz ? "Өту балы:" : "Проходной балл:"}
              </span>
              <input
                type="range"
                min={50}
                max={75}
                step={5}
                value={threshold}
                onChange={(e) => onThresholdChange(Number(e.target.value))}
                className="h-1.5 w-14 cursor-pointer accent-brand-700"
                aria-label={isKz ? "Меңгеру шегі" : "Порог освоения"}
              />
              <span className="num-tabular w-9 text-right font-bold text-ink">{threshold}%</span>
            </div>

            <button
              type="button"
              onClick={onOpenTasks}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <Layers className="h-4 w-4 shrink-0 text-brand-700" />
              {isKz ? "Тапсырма (10)" : "Задания (10)"}
            </button>

            <button
              type="button"
              onClick={onOpenCsv}
              title={datasetSource}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-brand-200 bg-brand-50/70 px-3 py-1.5 text-xs font-semibold text-brand-900 shadow-sm transition hover:bg-brand-100"
            >
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-brand-700" />
              <span>{isKz ? "Сынып журналы / Excel" : "Журнал / Excel"}</span>
              <span className="num-tabular rounded bg-white px-1.5 py-0.5 text-xs font-bold text-brand-800">
                {totalStudents}
              </span>
            </button>

            <div className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => onLangChange("ru")}
                className={`rounded-md px-2.5 py-1 transition ${
                  uiLang === "ru" ? "bg-white text-brand-800 shadow-sm" : "text-slate-600 hover:text-ink"
                }`}
              >
                РУС
              </button>
              <button
                type="button"
                onClick={() => onLangChange("kz")}
                className={`rounded-md px-2.5 py-1 transition ${
                  uiLang === "kz" ? "bg-white text-brand-800 shadow-sm" : "text-slate-600 hover:text-ink"
                }`}
              >
                ҚАЗ
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Home Decision Hub + Secondary Drill-downs */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
          <nav className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onNavigate("home")}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1 text-xs font-bold transition ${
                activeView === "home"
                  ? "bg-brand-700 text-white shadow-sm"
                  : "bg-brand-50 text-brand-800 ring-1 ring-brand-200 hover:bg-brand-100"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isKz ? "Дүйсенбіге шешім" : "Решение на понедельник"}
            </button>

            <span className="mx-1 hidden h-4 w-px bg-slate-200 sm:inline-block" aria-hidden="true" />

            {detailViews.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onNavigate(v.id)}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  activeView === v.id
                    ? "bg-slate-800 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-ink"
                }`}
              >
                {v.label}
              </button>
            ))}
          </nav>

          <div className="hidden items-center gap-1.5 text-xs font-medium text-slate-500 md:flex">
            <span className="whitespace-nowrap">
              {datasetSource === "synthetic_modo_5grade.csv"
                ? isKz
                  ? "Модельдік деректер (демо-сценарий)"
                  : "Модельные данные (демо-сценарий)"
                : isKz
                ? "Жүктелген мектеп деректері"
                : "Загруженные данные школы"}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
