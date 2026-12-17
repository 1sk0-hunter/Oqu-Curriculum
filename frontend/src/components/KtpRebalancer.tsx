import { useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Info,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { LangCode, RebalanceResponse } from "../types/api";
import { formatEditionShort, formatHours, formatHoursWord, formatShortGoalName } from "../utils/format";

interface KtpRebalancerProps {
  rebalance: RebalanceResponse;
  uiLang: LangCode;
  isOptimized: boolean;
  hasCustomAllocations?: boolean;
  onAutoOptimize: () => void;
  onReset: () => void;
  onAdjustHour: (goalCode: string, delta: number) => void;
  loading: boolean;
}

export function KtpRebalancer({
  rebalance,
  uiLang,
  isOptimized,
  hasCustomAllocations = false,
  onAutoOptimize,
  onReset,
  onAdjustHour,
  loading,
}: KtpRebalancerProps) {
  const [showVisualDetails, setShowVisualDetails] = useState(false);
  const [showBorderline, setShowBorderline] = useState(false);
  const isKz = uiLang === "kz";

  function handleExportKtpCsv() {
    const header = [
      "goal_code",
      "title",
      "hours_before",
      "hours_after",
      "hours_diff",
      "mastery_before_pct",
      "mastery_after_pct",
      "students_gained",
    ];
    const lines = [
      header.join(","),
      ...rebalance.goals_plan.map((g) => {
        const title = (isKz ? g.title_kz : g.title_ru).replace(/"/g, '""');
        return [
          g.goal_code,
          `"${title}"`,
          g.hours_before,
          g.hours_after,
          g.hours_diff,
          g.mastery_before,
          g.mastery_after,
          g.students_gained,
        ].join(",");
      }),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "oqupulse_hours_transfer_summary.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  const targetRow =
    rebalance.goals_plan.find((g) => g.goal_code === rebalance.target_goal) ??
    rebalance.goals_plan[0];

  const chartData = rebalance.goals_plan.map((g) => ({
    code: g.goal_code,
    before: g.mastery_before,
    after: g.mastery_after,
  }));

  const transferredHours = targetRow ? Math.abs(targetRow.hours_diff) : 0;
  const donorShort = formatShortGoalName(rebalance.donor_goal, uiLang);
  const targetShort = formatShortGoalName(rebalance.target_goal, uiLang);
  const showRecommendBtn = !isOptimized || hasCustomAllocations;

  return (
    <section id="step-3" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-brand-700">
            {isKz
              ? "3-қадам • Сағаттарды қайта бөлу және сабақ құрылымы"
              : "Шаг 3 • Распределение часов и план работы с классом"}
          </span>
          <h2 className="mt-0.5 text-xl font-extrabold text-ink">
            {isKz
              ? "Қосымша сағатты қайдан аламыз? (МЖМБС сақталады)"
              : "Откуда взять 1 час повторения без перегрузки учеников"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${
              rebalance.budget_invariant_ok
                ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                : "bg-rose-50 text-rose-800 ring-rose-200"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="num-tabular">
              {formatHours(rebalance.total_hours_before, uiLang)} ={" "}
              {formatHours(rebalance.total_hours_after, uiLang)}
            </span>
            • {isKz ? "МЖМБС сақталды" : "ГОСО соблюдён"}
          </span>

          {showRecommendBtn && (
            <button
              type="button"
              disabled={loading}
              onClick={onAutoOptimize}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-800 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              {isKz
                ? "Ұсынылған сценарийді қосу (+1 сағ)"
                : "Вернуть рекомендуемый план (+1 ч)"}
            </button>
          )}

          {isOptimized && (
            <button
              type="button"
              disabled={loading}
              onClick={onReset}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              {isKz ? "Бастапқы жоспар («Дейін»)" : "Исходный план («До»)"}
            </button>
          )}

          <button
            type="button"
            onClick={handleExportKtpCsv}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-4 w-4 shrink-0" />
            {isKz ? "Кестені жүктеу (CSV)" : "Скачать таблицу (CSV)"}
          </button>
        </div>
      </div>

      {/* Impact Summary Banner */}
      {targetRow && targetRow.hours_diff > 0 && (
        <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ArrowRightLeft className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
              <div className="text-sm">
                <span className="font-bold text-ink">
                  {isKz
                    ? `«${donorShort}» тақырыбынан ${formatHoursWord(transferredHours, uiLang)} → «${targetShort}» тақырыбына ауыстырылды.`
                    : `Перенесли ${formatHoursWord(transferredHours, uiLang)} повторения с темы «${donorShort}» на тему «${targetShort}».`}
                </span>
                <p className="mt-0.5 text-sm text-slate-700">
                  {isKz
                    ? `Сценарий (нақты нәтиже кепілдігі емес): есептік меңгеру ${targetRow.mastery_before}% → ~${targetRow.mastery_after}% (модель бойынша шектен қосымша +${targetRow.students_gained} оқушы өтуі ықтимал).`
                    : `Сценарий, не гарантированный результат: расчётная доля освоивших меняется с ${targetRow.mastery_before}% до ~${targetRow.mastery_after}% (по оценке модели, порог пройдут дополнительно +${targetRow.students_gained} уч.).`}
                </p>
                {rebalance.sensitivity && (
                  <p className="num-tabular mt-1 text-xs font-medium text-slate-600">
                    {isKz
                      ? `Есептік ауқым: сақ бағалауда ${rebalance.sensitivity.mastery_low}% (+${rebalance.sensitivity.students_low} оқ.) — қолайлы жағдайда ${rebalance.sensitivity.mastery_high}% (+${rebalance.sensitivity.students_high} оқ.).`
                      : `Вилка расчёта: от ${rebalance.sensitivity.mastery_low}% (+${rebalance.sensitivity.students_low} уч.) при осторожной оценке до ${rebalance.sensitivity.mastery_high}% (+${rebalance.sensitivity.students_high} уч.) при оптимистичной.`}
                  </p>
                )}
              </div>
            </div>
            <div className="num-tabular rounded-lg bg-white px-3.5 py-1.5 text-base font-extrabold text-emerald-700 ring-1 ring-emerald-200">
              {targetRow.mastery_diff > 0 ? `+${targetRow.mastery_diff}%` : `${targetRow.mastery_diff}%`}
            </div>
          </div>
        </div>
      )}

      {/* Clean Primary Hours Table */}
      <div className="mt-5">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="whitespace-nowrap py-3 pr-3">{isKz ? "Мақсат" : "Цель"}</th>
                <th className="whitespace-nowrap py-3 pr-3">{isKz ? "Дейін" : "Часы ДО"}</th>
                <th className="whitespace-nowrap py-3 pr-3">{isKz ? "Кейін" : "Часы ПОСЛЕ"}</th>
                <th className="whitespace-nowrap py-3 pr-3">
                  {isKz ? "Меңгеру (Дейін → Кейін)" : "Освоение (До → После)"}
                </th>
                <th className="whitespace-nowrap py-3 text-right">{isKz ? "Оқушы" : "Эффект"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rebalance.goals_plan.map((g) => {
                const isReceiver = g.hours_diff > 0;
                const isGiver = g.hours_diff < 0;
                const isFocusDefault = !isOptimized && g.goal_code === "5.1.2.16";
                return (
                  <tr
                    key={g.goal_code}
                    className={
                      isReceiver
                        ? "bg-emerald-50/40"
                        : isGiver
                        ? "bg-amber-50/40"
                        : ""
                    }
                  >
                    <td className="py-3.5 pr-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-ink">
                          {formatShortGoalName(g.goal_code, uiLang)}
                        </span>
                        <span className="code-chip text-xs text-slate-400">{g.goal_code}</span>
                        {isReceiver && (
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                            +{g.hours_diff} {isKz ? "сағ" : "ч"}
                          </span>
                        )}
                        {isGiver && (
                          <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                            {g.hours_diff} {isKz ? "сағ (донор)" : "ч (донор)"}
                          </span>
                        )}
                        {isFocusDefault && (
                          <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-800">
                            {isKz ? "Қиын тақырып" : "Сложная тема"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="num-tabular whitespace-nowrap py-3.5 pr-3 text-slate-600">
                      {formatHours(g.hours_before, uiLang)}
                    </td>
                    <td className="whitespace-nowrap py-3.5 pr-3">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={loading || g.hours_after <= 0}
                          onClick={() => onAdjustHour(g.goal_code, -1)}
                          className="h-7 w-7 rounded-md border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          title={isKz ? "Сағатты азайту" : "Уменьшить на 1 ч"}
                        >
                          -
                        </button>
                        <span className="num-tabular w-7 text-center font-extrabold text-ink">
                          {g.hours_after}
                        </span>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => onAdjustHour(g.goal_code, +1)}
                          className="h-7 w-7 rounded-md border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          title={isKz ? "Сағат қосу" : "Добавить 1 ч"}
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="num-tabular whitespace-nowrap py-3.5 pr-3">
                      <span className="text-slate-500">{g.mastery_before}%</span>{" "}
                      <span className="text-slate-400">→</span>{" "}
                      <span
                        className={`font-extrabold ${
                          g.mastery_diff > 0
                            ? "text-emerald-700"
                            : g.mastery_diff < 0
                            ? "text-amber-700"
                            : "text-ink"
                        }`}
                      >
                        {g.mastery_after}%
                      </span>
                    </td>
                    <td className="num-tabular whitespace-nowrap py-3.5 text-right font-bold">
                      {g.students_gained > 0 ? (
                        <span className="text-emerald-700">
                          +{g.students_gained} {isKz ? "оқ." : "уч."}
                        </span>
                      ) : g.students_gained < 0 ? (
                        <span className="text-amber-700">
                          {g.students_gained} {isKz ? "оқ." : "уч."}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
            <span>
              {isKz
                ? "Кеңес: «−» және «+» батырмаларымен сағаттарды қолмен өзгертуге болады — жалпы сағат саны (10 сағ) автоматты түрде сақталады."
                : "Подсказка: кнопками «−» и «+» вы можете вручную перераспределить часы по-своему — общая сумма часов (10 ч) сохранится автоматически, и записка на Шаге 4 учтёт ваш выбор."}
            </span>
          </div>
        </div>
      </div>

      {/* Collapsible Visuals & Class Breakdown Toggle */}
      <div className="mt-5 border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={() => setShowVisualDetails((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          {showVisualDetails ? (
            <ChevronUp className="h-4 w-4 text-brand-700" />
          ) : (
            <ChevronDown className="h-4 w-4 text-brand-700" />
          )}
          {showVisualDetails
            ? isKz
              ? "Сарапшылар мен қазыларға арналған бөлімді жасыру"
              : "Скрыть блок для экспертов и жюри"
            : isKz
            ? "Сарапшылар мен қазыларға: график, α=0.50..1.00 моделі және сыныптар бойынша бөлініс"
            : "Для экспертов и жюри: график, модель α=0.50..1.00 и разбивка по классам"}
        </button>
      </div>

      {showVisualDetails && (
      <div className="mt-4 space-y-5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs leading-relaxed text-slate-600">
          {isKz ? rebalance.disclaimer_kz : rebalance.disclaimer_ru}
        </div>
        {/* Before / After Chart */}
        <div className="h-72 rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 text-sm font-bold text-ink">
            {isKz ? "Меңгеру үлесі (%) Дейін ↔ Кейін" : "Сравнение освоения (%) До ↔ После переноса"}
          </div>
          <ResponsiveContainer width="100%" height="88%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="code" tick={{ fontSize: 12, fill: "#475569" }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: "#475569" }} />
              <Tooltip
                contentStyle={{
                  borderRadius: "10px",
                  borderColor: "#cbd5e1",
                  fontSize: "13px",
                }}
                formatter={(value: number, name: string) => [`${value}%`, name]}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                dataKey="before"
                name={isKz ? "Дейін (%)" : "До (%)"}
                fill="#cbd5e1"
                isAnimationActive={false}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="after"
                name={isKz ? "Кейін (%)" : "После (%)"}
                fill="#0f766e"
                isAnimationActive={false}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

      {/* Per-class projection breakdown for target goal */}
      {rebalance.target_class_projections.length > 0 && (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKz
                ? `${rebalance.target_goal} мақсаты бойынша сыныптық болжам (сағат ПӘК ескеріп)`
                : `Разбивка эффекта по классам для цели ${rebalance.target_goal} (с учётом КПД часа)`}
            </h3>
            <span className="num-tabular text-xs text-slate-500">
              {isKz
                ? `Кему коэффициенті: α=${rebalance.alpha_diminishing}`
                : `Коэффициент убывающей отдачи: α=${rebalance.alpha_diminishing}`}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {rebalance.target_class_projections.map((cp) => (
              <div
                key={cp.class_name}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-extrabold text-ink">
                    {cp.class_name} • {formatEditionShort(cp.textbook_edition, uiLang)}
                  </span>
                  <span className="num-tabular rounded-md bg-white px-2 py-0.5 text-xs font-bold text-brand-700 ring-1 ring-slate-200">
                    {isKz ? "ПӘК" : "КПД"} +{cp.efficiency_per_hour}
                  </span>
                </div>
                <div className="num-tabular mt-2.5 flex items-baseline justify-between">
                  <span className="text-slate-600">
                    {cp.mastery_before}% →{" "}
                    <b className="text-emerald-700">{cp.mastery_after}%</b>
                  </span>
                  <span
                    className={`font-bold ${
                      cp.students_gained > 0 ? "text-emerald-700" : "text-slate-400"
                    }`}
                  >
                    {cp.students_gained > 0
                      ? `+${cp.students_gained} ${isKz ? "оқ." : "уч."}`
                      : "0"}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {isKz ? "Орташа балл:" : "Средний балл:"}{" "}
                  <span className="num-tabular font-semibold text-slate-700">
                    {cp.mean_post_before} → {cp.mean_post_after}
                  </span>{" "}
                  (n={cp.n})
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Borderline Students Actionable List */}
      {rebalance.borderline_students.length > 0 && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Users className="h-4 w-4 shrink-0 text-brand-700" />
              <span>
                {isKz
                  ? `Сценарийлік модель (дербес дерексіз ID, α=${rebalance.alpha_diminishing}): шекаралық аймақта ${rebalance.borderline_students.length} оқушы (${rebalance.deep_gap_count} оқушыға жеке консультация қажет)`
                  : `Сценарная модель (обезличенные ID из пограничной зоны, α=${rebalance.alpha_diminishing}): до ${rebalance.borderline_students.length} уч. (ещё ${rebalance.deep_gap_count} — на индивидуальную работу)`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowBorderline((v) => !v)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-slate-50"
            >
              {showBorderline
                ? isKz
                  ? "Тізімді жасыру"
                  : "Скрыть список"
                : isKz
                ? "Оқушылар тізімін ашу"
                : "Показать список учеников"}
              {showBorderline ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          </div>
          {showBorderline && (
            <div className="mt-3 flex flex-wrap gap-2">
              {rebalance.borderline_students.map((st) => (
                <span
                  key={st.student_id}
                  className="num-tabular inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-medium text-ink"
                >
                  <b className="text-brand-800">{st.student_id}</b>
                  <span className="text-slate-500">({st.class_name})</span>
                  <span>
                    {st.post_before} → <b className="text-emerald-700">{st.post_after}</b>
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      </div>
      )}
    </section>
  );
}
