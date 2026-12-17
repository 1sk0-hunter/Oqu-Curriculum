import { ArrowRightLeft, CheckCircle2, Info, RotateCcw, Sparkles } from "lucide-react";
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
import { formatEditionShort, formatHours, formatHoursWord } from "../utils/format";

interface KtpRebalancerProps {
  rebalance: RebalanceResponse;
  uiLang: LangCode;
  isOptimized: boolean;
  onAutoOptimize: () => void;
  onReset: () => void;
  onAdjustHour: (goalCode: string, delta: number) => void;
  loading: boolean;
}

export function KtpRebalancer({
  rebalance,
  uiLang,
  isOptimized,
  onAutoOptimize,
  onReset,
  onAdjustHour,
  loading,
}: KtpRebalancerProps) {
  const isKz = uiLang === "kz";
  const targetRow =
    rebalance.goals_plan.find((g) => g.goal_code === rebalance.target_goal) ??
    rebalance.goals_plan[0];

  const chartData = rebalance.goals_plan.map((g) => ({
    code: g.goal_code,
    before: g.mastery_before,
    after: g.mastery_after,
  }));

  const transferredHours = targetRow ? Math.abs(targetRow.hours_diff) : 0;
  const targetRoleLabel =
    targetRow?.status_before === "critical"
      ? isKz
        ? "сыни мақсат"
        : "критическая цель"
      : isKz
      ? "таңдалған мақсат"
      : "выбранная цель";

  return (
    <section id="step-3" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            {isKz
              ? "3-қадам • КТЖ (КТП) қайталау сағаттарын қайта бөлу"
              : "Шаг 3 • Симулятор переноса часов повторения КТП"}
          </span>
          <h2 className="mt-0.5 text-lg font-extrabold text-slate-900">
            {isKz
              ? "Сағаттар балансы «Дейін ↔ Кейін»"
              : "План повторения «До ↔ После» при жёстком бюджете ГОСО"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ring-1 ${
              rebalance.budget_invariant_ok
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "bg-rose-50 text-rose-700 ring-rose-200"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span className="font-mono-num">
              {formatHours(rebalance.total_hours_before, uiLang)} ={" "}
              {formatHours(rebalance.total_hours_after, uiLang)}
            </span>
            • {isKz ? "МЖМБС сақталды" : "ГОСО соблюдён"}
          </span>

          <button
            type="button"
            disabled={loading}
            onClick={onAutoOptimize}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isKz
              ? "Авто-оңтайландыру (+1 сағ 5.1.2.16-ға)"
              : "Авто-оптимизация (+1 ч на 5.1.2.16)"}
          </button>

          {isOptimized && (
            <button
              type="button"
              disabled={loading}
              onClick={onReset}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {isKz ? "«Дейін» қалпына қайтару" : "Сбросить к «До»"}
            </button>
          )}
        </div>
      </div>

      {/* Impact Summary Banner */}
      {targetRow && targetRow.hours_diff > 0 && (
        <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ArrowRightLeft className="h-5 w-5 shrink-0 text-indigo-600" />
              <div className="text-xs sm:text-sm">
                <span className="font-bold text-indigo-950">
                  {isKz
                    ? `${rebalance.donor_goal} (донор) тақырыбынан ${formatHoursWord(transferredHours, uiLang)} → ${rebalance.target_goal} (${targetRoleLabel}) мақсатына берілді.`
                    : `Перенесено: ${formatHoursWord(transferredHours, uiLang)} повторения с ${rebalance.donor_goal} (донор) → ${rebalance.target_goal} (${targetRoleLabel}).`}
                </span>
                <p className="mt-0.5 text-xs text-indigo-800">
                  {isKz
                    ? `${targetRow.goal_code} бойынша болжамды меңгеру: ${targetRow.mastery_before}% → ${targetRow.mastery_after}% (+${targetRow.students_gained} оқушы ${rebalance.threshold}% шегінен асады).`
                    : `Прогноз освоения ${targetRow.goal_code}: ${targetRow.mastery_before}% → ${targetRow.mastery_after}% (+${targetRow.students_gained} учеников перешагивают порог ${rebalance.threshold}%).`}
                </p>
              </div>
            </div>
            <div className="font-mono-num rounded-lg bg-white px-3 py-1.5 text-sm font-extrabold text-emerald-700 ring-1 ring-emerald-200">
              {targetRow.mastery_diff > 0 ? `+${targetRow.mastery_diff}%` : `${targetRow.mastery_diff}%`}
            </div>
          </div>
        </div>
      )}

      {/* Table + Chart Grid */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="overflow-x-auto lg:col-span-7">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                <th className="whitespace-nowrap py-2.5 pr-3">{isKz ? "Мақсат" : "Цель"}</th>
                <th className="whitespace-nowrap py-2.5 pr-3">{isKz ? "Дейін" : "Часы ДО"}</th>
                <th className="whitespace-nowrap py-2.5 pr-3">{isKz ? "Кейін" : "Часы ПОСЛЕ"}</th>
                <th className="whitespace-nowrap py-2.5 pr-3">
                  {isKz ? "Меңгеру (Дейін → Кейін)" : "Освоение (До → После)"}
                </th>
                <th className="whitespace-nowrap py-2.5 text-right">{isKz ? "Оқушы" : "Эффект"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rebalance.goals_plan.map((g) => {
                const isTarget = g.goal_code === "5.1.2.16";
                const isDonor = g.goal_code === "5.1.2.17";
                return (
                  <tr
                    key={g.goal_code}
                    className={
                      g.hours_diff > 0
                        ? "bg-emerald-50/40"
                        : g.hours_diff < 0
                        ? "bg-amber-50/40"
                        : ""
                    }
                  >
                    <td className="whitespace-nowrap py-3 pr-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-num font-bold text-slate-900">{g.goal_code}</span>
                        {isTarget && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                            ФОКУС
                          </span>
                        )}
                        {isDonor && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            ДОНОР
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="font-mono-num whitespace-nowrap py-3 pr-3 text-slate-600">
                      {formatHours(g.hours_before, uiLang)}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-3">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={loading || g.hours_after <= 0}
                          onClick={() => onAdjustHour(g.goal_code, -1)}
                          className="h-6 w-6 rounded border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          title={isKz ? "Сағатты азайту" : "Уменьшить на 1 ч"}
                        >
                          -
                        </button>
                        <span className="font-mono-num w-8 text-center font-extrabold text-slate-900">
                          {g.hours_after}
                        </span>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => onAdjustHour(g.goal_code, +1)}
                          className="h-6 w-6 rounded border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          title={isKz ? "Сағат қосу" : "Добавить 1 ч"}
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="font-mono-num whitespace-nowrap py-3 pr-3">
                      <span className="text-slate-500">{g.mastery_before}%</span>{" "}
                      <span className="text-slate-400">→</span>{" "}
                      <span
                        className={`font-extrabold ${
                          g.mastery_diff > 0
                            ? "text-emerald-700"
                            : g.mastery_diff < 0
                            ? "text-amber-700"
                            : "text-slate-800"
                        }`}
                      >
                        {g.mastery_after}%
                      </span>
                    </td>
                    <td className="font-mono-num whitespace-nowrap py-3 text-right font-bold">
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

          <div className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{isKz ? rebalance.disclaimer_kz : rebalance.disclaimer_ru}</span>
          </div>
        </div>

        {/* Before / After Chart */}
        <div className="h-72 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
          <div className="mb-2 text-xs font-bold text-slate-700">
            {isKz ? "Меңгеру үлесі (%) Дейін ↔ Кейін" : "Сравнение освоения (%) До ↔ После переноса"}
          </div>
          <ResponsiveContainer width="100%" height="88%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="code" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
              <Tooltip
                formatter={(value: number, name: string) => [`${value}%`, name]}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar
                dataKey="before"
                name={isKz ? "Дейін (%)" : "До (%)"}
                fill="#cbd5e1"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="after"
                name={isKz ? "Кейін (%)" : "После (%)"}
                fill="#4f46e5"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Per-class projection breakdown for target goal */}
      {rebalance.target_class_projections.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isKz
                ? `${rebalance.target_goal} мақсаты бойынша сыныптық болжам (сағат ПӘК ескеріп)`
                : `Разбивка эффекта по классам для цели ${rebalance.target_goal} (с учётом КПД часа)`}
            </h3>
            <span className="text-[11px] text-slate-500">
              {isKz
                ? `Алынған балл өсімі: α=${rebalance.alpha_diminishing}`
                : `Коэффициент убывающей отдачи: α=${rebalance.alpha_diminishing}`}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {rebalance.target_class_projections.map((cp) => (
              <div
                key={cp.class_name}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-extrabold text-slate-900">
                    {cp.class_name} • {formatEditionShort(cp.textbook_edition, uiLang)}
                  </span>
                  <span className="font-mono-num rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 ring-1 ring-slate-200">
                    {isKz ? "ПӘК" : "КПД"} +{cp.efficiency_per_hour}
                  </span>
                </div>
                <div className="font-mono-num mt-2 flex items-baseline justify-between">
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
                <div className="mt-1 text-[11px] text-slate-500">
                  {isKz ? "Орташа балл:" : "Средний балл:"}{" "}
                  <span className="font-mono-num font-semibold text-slate-700">
                    {cp.mean_post_before} → {cp.mean_post_after}
                  </span>{" "}
                  (n={cp.n})
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
