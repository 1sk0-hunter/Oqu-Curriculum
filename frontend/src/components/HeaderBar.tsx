import { BookOpenCheck, Database, FileSpreadsheet, Layers, SlidersHorizontal } from "lucide-react";
import type { LangCode } from "../types/api";

interface HeaderBarProps {
  uiLang: LangCode;
  onLangChange: (lang: LangCode) => void;
  threshold: number;
  onThresholdChange: (value: number) => void;
  datasetSource: string;
  totalStudents: number;
  onOpenTasks: () => void;
  onOpenCsv: () => void;
  activeStep: 1 | 2 | 3;
  onJumpStep: (step: 1 | 2 | 3) => void;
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
  activeStep,
  onJumpStep,
}: HeaderBarProps) {
  const isKz = uiLang === "kz";

  const steps: Array<{ id: 1 | 2 | 3; label: string }> = [
    { id: 1, label: isKz ? "1. Мақсаттар рентгені" : "1. Рентген целей" },
    { id: 2, label: isKz ? "2. Оқулықтар (FairMatch)" : "2. Сравнение учебников" },
    { id: 3, label: isKz ? "3. КТЖ және Құжат" : "3. Перенос часов КТП" },
  ];

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Normative Anchor */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">OquPulse</h1>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
                  {isKz ? "5-сынып • Жай бөлшектер" : "5 класс • Обыкновенные дроби"}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {isKz
                  ? "ҚР ОАМ 16.09.2022 №399 бұйрығы (ҮОБ, 170 сағ/жыл) • ББЖМ-2024 талдау есебі"
                  : "Приказ МП РК № 399 от 16.09.2022 (ТУП, 170 ч/год) • Аналитический отчёт МОДО-2024"}
              </p>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
              <span className="text-slate-600">{isKz ? "Шек:" : "Порог:"}</span>
              <input
                type="range"
                min={50}
                max={75}
                step={5}
                value={threshold}
                onChange={(e) => onThresholdChange(Number(e.target.value))}
                className="h-1.5 w-16 cursor-pointer accent-indigo-600"
              />
              <span className="font-mono-num font-bold text-slate-800">{threshold}%</span>
            </div>

            <button
              type="button"
              onClick={onOpenTasks}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <Layers className="h-3.5 w-3.5 text-indigo-600" />
              {isKz ? "Тапсырма маппингі (10)" : "Маппинг заданий (10)"}
            </button>

            <button
              type="button"
              onClick={onOpenCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden sm:inline">{datasetSource}</span>
              <span className="font-mono-num rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                n={totalStudents}
              </span>
            </button>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => onLangChange("ru")}
                className={`rounded-md px-2.5 py-1 transition ${
                  uiLang === "ru" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                РУС
              </button>
              <button
                type="button"
                onClick={() => onLangChange("kz")}
                className={`rounded-md px-2.5 py-1 transition ${
                  uiLang === "kz" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                ҚАЗ
              </button>
            </div>
          </div>
        </div>

        {/* Stepper Navigation */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <nav className="flex flex-wrap items-center gap-1.5">
            {steps.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onJumpStep(s.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeStep === s.id
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {s.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <Database className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              {isKz
                ? "0% LLM есептеуде • Барлық статистика Python-ядрода есептеледі"
                : "0% LLM в расчётах • Вся статистика и ДИ считаются детерминированным Python-ядром"}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
