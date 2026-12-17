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
    <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-indigo-600" />
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {isKz ? "Тапсырмаларды ҮОБ РК-ға байлау (10 үлгі)" : "Привязка заданий СОР/МОДО к кодам ТУП РК"}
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
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Interactive Task Classifier */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
            <label className="block text-xs font-bold text-indigo-950">
              {isKz ? "Өз тапсырмаңызды тексеріңіз (ИИ-маппинг):" : "Проверить своё задание (авто-маппинг к ТУП):"}
            </label>
            <textarea
              rows={2}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              className="mt-2 w-full rounded-lg border border-indigo-200 bg-white p-2.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={handleClassify}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {loading
                  ? isKz
                    ? "Анықталуда..."
                    : "Определяется..."
                  : isKz
                  ? "Кодты және деңгейді анықтау"
                  : "Определить код ТУП и уровень МОДО"}
              </button>
              {mapped && (
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num rounded bg-indigo-700 px-2 py-0.5 text-xs font-bold text-white">
                    {mapped.goal_code}
                  </span>
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                    {isKz ? "Деңгей" : "Уровень"} {mapped.modo_level}
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-slate-600">
                    {Math.round(mapped.confidence * 100)}%
                  </span>
                </div>
              )}
            </div>
            {mapped && (
              <p className="mt-2 rounded-lg bg-white p-2.5 text-xs text-slate-700 ring-1 ring-indigo-100">
                {mapped.rationale}
              </p>
            )}
          </div>

          {/* 10 Pre-mapped Tasks */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKz ? "5-сынып диагностикасының 10 тапсырмасы" : "Банк из 10 диагностических заданий (5 класс)"}
            </h4>
            {tasks.map((t) => (
              <div
                key={t.id}
                className={`rounded-xl border p-3.5 ${
                  t.goal_code === "5.1.2.16"
                    ? "border-rose-200 bg-rose-50/40"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-slate-500">{t.id}</span>
                    <span className="font-mono-num rounded bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-800">
                      {t.goal_code}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800">
                      {isKz ? "Деңгей" : "Уровень"} {t.modo_level}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] font-semibold text-emerald-700">
                    conf: {Math.round(t.confidence * 100)}%
                  </span>
                </div>
                <p className="mt-2 text-xs font-semibold text-slate-900">
                  {isKz ? t.task_text_kz : t.task_text_ru}
                </p>
                <p className="mt-1 text-[11px] text-slate-600">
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
