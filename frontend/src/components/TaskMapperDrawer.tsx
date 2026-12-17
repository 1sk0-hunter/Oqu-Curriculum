import { useEffect, useState } from "react";
import { Layers, Sparkles, X } from "lucide-react";
import { fetchSampleTasks, mapTaskText } from "../api/client";
import type { LangCode, ModoLevel, TaskItem, TaskMapResponse } from "../types/api";
import { formatShortGoalName } from "../utils/format";

function formatLevelBadge(level: ModoLevel | "N/A", isKz: boolean): string {
  if (level === "A") return isKz ? "A деңгейі (базалық)" : "Уровень A (базовый)";
  if (level === "B") return isKz ? "B деңгейі (қолдану)" : "Уровень B (применение)";
  if (level === "C") return isKz ? "C деңгейі (мәтіндік есеп)" : "Уровень C (текстовая задача)";
  return "N/A";
}

interface TaskMapperDrawerProps {
  open: boolean;
  onClose: () => void;
  uiLang: LangCode;
}

export function TaskMapperDrawer({ open, onClose, uiLang }: TaskMapperDrawerProps) {
  const isKz = uiLang === "kz";
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [goalFilter, setGoalFilter] = useState<string>("");
  const [customText, setCustomText] = useState(
    "Сравните 7/12 и 5/8, предварительно приведя к общему знаменателю, а также смешанные числа 2 3/4 и 2 5/6."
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
                  ? "Бақылау тапсырмалары және өз есебіңді тексеру"
                  : "Задания диагностики и подбор темы для своей задачи"}
              </h3>
              <p className="text-xs text-slate-500">
                {isKz
                  ? "ББЖМ-2024 күрделілігі: A (базалық) • B (қолдану) • C (мәтіндік есеп)"
                  : "Сложность по МОДО-2024: A (базовый) • B (применение) • C (текстовая задача)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isKz ? "Терезені жабу" : "Закрыть окно"}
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
                ? "Өз тапсырмаңызды жазып, қай оқу мақсатына жататынын біліңіз:"
                : "Вставьте текст своего задания — определим тему программы и сложность:"}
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
                    : "Определяем..."
                  : isKz
                  ? "Тақырып пен деңгейді анықтау"
                  : "Определить тему и сложность"}
              </button>
              {mapped && (
                <div className="flex flex-wrap items-center gap-2">
                  {mapped.goal_code === "OUT_OF_SCOPE" ? (
                    <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-300">
                      {isKz ? "Бөлшектер тақырыбына жатпайды" : "Не относится к теме «Обыкновенные дроби»"}
                    </span>
                  ) : (
                    <>
                      <span className="rounded-md bg-brand-700 px-2.5 py-1 text-xs font-bold text-white">
                        {formatShortGoalName(mapped.goal_code, uiLang)} ({mapped.goal_code})
                      </span>
                      <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                        {formatLevelBadge(mapped.modo_level, isKz)}
                      </span>
                      {mapped.source === "offline_shield" ? (
                        <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                          {isKz ? "Ережелер режимі (ЖИ-сіз)" : "Режим правил (без ИИ)"}
                        </span>
                      ) : (
                        <span className="num-tabular text-xs font-medium text-emerald-700">
                          Gemini AI • {Math.round(mapped.confidence * 100)}%
                        </span>
                      )}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isKz
                  ? "5-сынып диагностикасының 10 тапсырмасы"
                  : "Готовый банк из 10 заданий диагностики"}
              </h4>
              <select
                value={goalFilter}
                onChange={(e) => setGoalFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
              >
                <option value="">{isKz ? "Барлық тақырыптар (10)" : "Все темы (10)"}</option>
                {Array.from(new Set(tasks.map((t) => t.goal_code))).map((code) => (
                  <option key={code} value={code}>
                    {formatShortGoalName(code, uiLang)} ({code})
                  </option>
                ))}
              </select>
            </div>

            {tasks
              .filter((t) => !goalFilter || t.goal_code === goalFilter)
              .map((t) => (
              <div
                key={t.id}
                className={`rounded-xl border p-4 ${
                  t.goal_code === "5.1.2.16"
                    ? "border-rose-200 bg-rose-50/40"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-ink">
                      {formatShortGoalName(t.goal_code, uiLang)}
                    </span>
                    <span className="code-chip rounded-md bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200">
                      {t.goal_code}
                    </span>
                  </div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                    {formatLevelBadge(t.modo_level, isKz)}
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
