import { AlertTriangle, ArrowRight, CheckCircle2, Flame, ShieldAlert, Users } from "lucide-react";
import type { GoalSummary, LangCode, OverviewResponse } from "../types/api";

interface GoalRadarGridProps {
  overview: OverviewResponse;
  uiLang: LangCode;
  selectedGoal: string;
  onSelectGoal: (code: string) => void;
  onJumpToCompare: (code: string) => void;
}

function statusPill(goal: GoalSummary, isKz: boolean) {
  if (goal.status === "critical") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
        <Flame className="h-3.5 w-3.5" />
        {isKz ? "Сыни аймақ (<55%)" : "Критическая зона (<55%)"}
      </span>
    );
  }
  if (goal.status === "warning") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
        <AlertTriangle className="h-3.5 w-3.5" />
        {isKz ? "Назар аудару (55–75%)" : "Требует внимания (55–75%)"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
      <CheckCircle2 className="h-3.5 w-3.5" />
      {isKz ? "Тұрақты меңгеру (>75%)" : "Устойчивое освоение (>75%)"}
    </span>
  );
}

export function GoalRadarGrid({
  overview,
  uiLang,
  selectedGoal,
  onSelectGoal,
  onJumpToCompare,
}: GoalRadarGridProps) {
  const isKz = uiLang === "kz";
  const byCode = Object.fromEntries(overview.goals.map((g) => [g.goal_code, g]));
  const focusGoal = byCode["5.1.2.16"] ?? overview.goals[0];
  const donorGoal = byCode["5.1.2.17"] ?? overview.goals[overview.goals.length - 1];

  const renderNode = (code: string, subtitle: string) => {
    const g = byCode[code];
    if (!g) return null;
    const isSelected = selectedGoal === code;
    const colorClasses =
      g.status === "critical"
        ? "border-rose-300 bg-rose-50/80 text-rose-900"
        : g.status === "warning"
        ? "border-amber-300 bg-amber-50/70 text-amber-900"
        : "border-emerald-300 bg-emerald-50/70 text-emerald-900";

    return (
      <button
        type="button"
        onClick={() => onSelectGoal(code)}
        className={`flex min-w-[165px] flex-col rounded-xl border p-3 text-left transition ${colorClasses} ${
          isSelected ? "ring-2 ring-indigo-600 ring-offset-2" : "hover:shadow-md"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-num text-xs font-bold">{g.goal_code}</span>
          <span className="font-mono-num rounded bg-white/80 px-1.5 py-0.5 text-xs font-extrabold">
            {g.mastery_rate}%
          </span>
        </div>
        <span className="mt-1 text-[11px] font-medium opacity-85">{subtitle}</span>
        {g.at_risk_due_to_prereq && (
          <span className="mt-1.5 inline-flex items-center gap-1 rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
            <ShieldAlert className="h-3 w-3" />
            {isKz ? "Домино қаупі!" : "Риск обвала!"}
          </span>
        )}
      </button>
    );
  };

  return (
    <section id="step-1" className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{isKz ? "Диагностика көлемі" : "Охват диагностики"}</span>
            <Users className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-extrabold text-slate-900">
              {overview.total_students}
            </span>
            <span className="text-xs font-medium text-slate-500">
              {isKz ? `оқушы • ${overview.total_classes} сынып` : `учеников • ${overview.total_classes} класса`}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {overview.classes_summary.map((c) => `${c.class_name} (${c.language}, n=${c.n})`).join(" • ")}
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
            <span>{isKz ? "Негізгі сыни мақсат" : "Главная критическая цель"}</span>
            <Flame className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-extrabold text-rose-700">
              {focusGoal.goal_code}
            </span>
            <span className="font-mono-num rounded bg-rose-100 px-2 py-0.5 text-sm font-bold text-rose-800">
              {focusGoal.mastery_rate}%
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-[11px] text-rose-800/80">
            {isKz ? focusGoal.title_kz : focusGoal.title_ru}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
            <span>{isKz ? "Донор тақырып (резерв)" : "Тема-донор (резерв КТП)"}</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-extrabold text-emerald-700">
              {donorGoal.goal_code}
            </span>
            <span className="font-mono-num rounded bg-emerald-100 px-2 py-0.5 text-sm font-bold text-emerald-800">
              {donorGoal.mastery_rate}%
            </span>
          </div>
          <p className="mt-1 text-[11px] text-emerald-800/80">
            {isKz
              ? `Қайталау жоспары: ${donorGoal.review_hours_plan} сағ (1 сағат беруге болады)`
              : `План повторения: ${donorGoal.review_hours_plan} ч (можно перенести 1 ч)`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">
            {isKz ? "Қайталау бюджеті (ҮОБ)" : "Бюджет повторения (ТУП РК)"}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-extrabold text-slate-900">
              {overview.total_review_hours} {isKz ? "сағ" : "ч"}
            </span>
            <span className="text-xs font-medium text-slate-500">
              / {overview.annual_hours_grade5} {isKz ? "жылдық" : "ч в год"}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {isKz
              ? "Бөлімнің жалпы сағат саны қатаң бекітілген"
              : "Общий бюджет часов жёстко фиксирован ГОСО"}
          </p>
        </div>
      </div>

      {/* Prerequisite Domino Graph */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              {isKz ? "1-қадам • Мақсаттар рентгені" : "Шаг 1 • Рентген целей МОДО"}
            </span>
            <h2 className="text-base font-bold text-slate-900">
              {isKz
                ? "ҮОБ РК «Домино әсері» пререквизиттер графы"
                : "Граф пререквизитов ТУП РК («Эффект домино»)"}
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            {isKz
              ? "5.1.2.16 сәтсіздігі келесі 5.1.2.18 мақсатын бұғаттайды"
              : "Провал цели 5.1.2.16 напрямую блокирует следующую цель 5.1.2.18"}
          </p>
        </div>

        <div className="flex flex-col gap-3 overflow-x-auto pb-2 lg:flex-row lg:items-center">
          {renderNode("5.1.2.14", isKz ? "Бөлшектерді қысқарту" : "Сокращение дробей")}
          <ArrowRight className="hidden h-5 w-5 shrink-0 text-slate-400 lg:block" />
          {renderNode("5.1.2.15", isKz ? "Жаңа бөлімге келтіру" : "Приведение к НОЗ")}
          <ArrowRight className="hidden h-5 w-5 shrink-0 text-rose-500 lg:block" />
          {renderNode("5.1.2.16", isKz ? "Бөлшектерді салыстыру" : "Сравнение дробей (Фокус)")}
          <ArrowRight className="hidden h-5 w-5 shrink-0 text-amber-500 lg:block" />
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            {renderNode("5.1.2.18", isKz ? "Әртүрлі бөліммен қосу" : "Сложение с разными знам.")}
          </div>
          <div className="hidden h-10 w-px bg-slate-200 lg:block" />
          {renderNode("5.1.2.17", isKz ? "Бірдей бөліммен қосу (Донор)" : "Одинак. знам. (Донор)")}
        </div>

        {/* Full Diagnostic Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-2.5 pr-3">{isKz ? "ҮОБ коды" : "Код ТУП"}</th>
                <th className="py-2.5 pr-4">{isKz ? "Оқу мақсаты" : "Учебная цель"}</th>
                <th className="py-2.5 pr-4">{isKz ? "Меңгеру (95% СА)" : "Освоение (95% ДИ)"}</th>
                <th className="py-2.5 pr-3">{isKz ? "Іріктеме" : "Выборка n"}</th>
                <th className="py-2.5 pr-3">{isKz ? "Қайталау" : "Повт. ч"}</th>
                <th className="py-2.5 pr-3">{isKz ? "Мәртебе" : "Статус"}</th>
                <th className="py-2.5 text-right">{isKz ? "Талдау" : "Действие"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.goals.map((g) => {
                const isSelected = selectedGoal === g.goal_code;
                const barColor =
                  g.status === "critical"
                    ? "bg-rose-500"
                    : g.status === "warning"
                    ? "bg-amber-500"
                    : "bg-emerald-500";
                return (
                  <tr
                    key={g.goal_code}
                    className={`transition ${
                      isSelected ? "bg-indigo-50/50" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="py-3 pr-3 font-mono-num font-bold text-slate-900">
                      {g.goal_code}
                    </td>
                    <td className="max-w-md py-3 pr-4">
                      <div className="font-medium text-slate-800">
                        {isKz ? g.title_kz : g.title_ru}
                      </div>
                      {g.at_risk_due_to_prereq && (
                        <div className="mt-0.5 text-[11px] font-semibold text-amber-700">
                          {isKz
                            ? "⚠️ Тәуелді мақсат: 5.1.2.16 олқылығы кедергі келтіреді"
                            : "⚠️ Зависимая цель: под угрозой срыва из-за провала 5.1.2.16"}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${Math.min(g.mastery_rate, 100)}%` }}
                          />
                        </div>
                        <span className="font-mono-num font-bold text-slate-900">
                          {g.mastery_rate}%
                        </span>
                      </div>
                      <div className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                        [{g.ci_low}% .. {g.ci_high}%] ({g.mastered_count}/{g.sample_size})
                      </div>
                    </td>
                    <td className="font-mono-num py-3 pr-3 font-semibold text-slate-700">
                      {g.sample_size}
                    </td>
                    <td className="font-mono-num py-3 pr-3 font-semibold text-slate-700">
                      {g.review_hours_plan} {isKz ? "сағ" : "ч"}
                    </td>
                    <td className="py-3 pr-3">{statusPill(g, isKz)}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onJumpToCompare(g.goal_code)}
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        {isKz ? "Оқулықтарды салыстыру →" : "Сравнить издания →"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
