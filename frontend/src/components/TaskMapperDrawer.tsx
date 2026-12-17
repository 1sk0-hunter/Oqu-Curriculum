import { useEffect, useState } from "react";
import { Layers, Sparkles, X } from "lucide-react";
import { fetchSampleTasks, mapTaskText } from "../api/client";
import type { LangCode, TaskItem, TaskMapResponse } from "../types/api";

interface TaskMapperDrawerProps {
  open: boolean;
  onClose: () => void;
  uiLang: LangCode;
}

export function TaskMapperDrawer({ open, onClose, uiLang }: TaskMapperDrawerProps) {
  const isKz = uiLang === "kz";
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [customText, setCustomText] = useState(
    "Сравните 7/12 и 5/8, предварительно приведя к НОЗ, а также смешанные числа 2 3/4 и 2 5/6."
  );
  const [mapped, setMapped] = useState<TaskMapResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && tasks.length === 0) {
      fetchSampleTasks().then(setTasks).catch(() => {});
    }
  }, [open, tasks.length]);

  if (!open) return null;

  async function handleClassify() {
    if (!customText.trim()) return;
    setLoading(true);
    try {
      const res = await mapTaskText(customText, uiLang);
      setMapped(res);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 shrink-0 text-brand-700" />
            <div>
              <h3 className="text-base font-extrabold text-ink">
                {isKz
                  ? "Тапсырмаларды ҮОБ РК-ға байлау (10 үлгі)"
                  : "Привязка заданий СОР/МОДО к кодам ТУП РК"}
              </h3>
              <p className="text-xs text-slate-500">
                {isKz
                  ? "ББЖМ-2024 деңгейлері: A (25% базалық) • B (50% қолдану) • C (25% модельдеу)"
                  : "Уровни сложности МОДО-2024: A (25% базовый) • B (50% применение) • C (25% моделирование)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Interactive Task Classifier */}
          <div className="rounded-xl border border-brand-200 bg-brand-50/50 p-4">
            <label className="block text-sm font-bold text-ink">
              {isKz
                ? "Өз тапсырмаңызды тексеріңіз (ИИ-маппинг):"
                : "Проверить своё задание (авто-маппинг к ТУП):"}
            </label>
            <textarea
              rows={2}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-ink outline-none focus:border-brand-700"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={handleClassify}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-800 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                {loading
                  ? isKz
                    ? "Анықталуда..."
                    : "Определяется..."
                  : isKz
                  ? "Кодты және деңгейді анықтау"
                  : "Определить код ТУП и уровень МОДО"}
              </button>
              {mapped && (
                <div className="flex flex-wrap items-center gap-2">
                  {mapped.goal_code === "OUT_OF_SCOPE" ? (
                    <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-300">
                      {isKz ? "Бөлімнен тыс (5.1.2.14–5.1.2.18)" : "Вне раздела (5.1.2.14–5.1.2.18)"}
                    </span>
                  ) : (
                    <>
                      <span className="code-chip rounded-md bg-brand-700 px-2.5 py-1 text-xs font-bold text-white">
                        {mapped.goal_code}
                      </span>
                      <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                        {isKz ? "Деңгей" : "Уровень"} {mapped.modo_level}
                      </span>
                      <span className="num-tabular text-xs font-semibold text-slate-600">
                        {Math.round(mapped.confidence * 100)}%
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
            {mapped && (
              <p className="mt-3 rounded-lg bg-white p-3 text-sm leading-relaxed text-slate-700 ring-1 ring-slate-200">
                {mapped.rationale}
              </p>
            )}
          </div>

          {/* 10 Pre-mapped Tasks */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKz
                ? "5-сынып диагностикасының 10 тапсырмасы"
                : "Банк из 10 диагностических заданий (5 класс)"}
            </h4>
            {tasks.map((t) => (
              <div
                key={t.id}
                className={`rounded-xl border p-4 ${
                  t.goal_code === "5.1.2.16"
                    ? "border-rose-200 bg-rose-50/40"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="num-tabular text-xs font-bold text-slate-500">{t.id}</span>
                    <span className="code-chip rounded-md bg-brand-50 px-2 py-0.5 text-xs font-bold text-brand-800 ring-1 ring-brand-200">
                      {t.goal_code}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800">
                      {isKz ? "Деңгей" : "Уровень"} {t.modo_level}
                    </span>
                  </div>
                  <span className="num-tabular text-xs font-semibold text-emerald-700">
                    {Math.round(t.confidence * 100)}%
                  </span>
                </div>
                <p className="mt-2 text-sm font-semibold leading-snug text-ink">
                  {isKz ? t.task_text_kz : t.task_text_ru}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {isKz ? t.rationale_kz : t.rationale_ru}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
