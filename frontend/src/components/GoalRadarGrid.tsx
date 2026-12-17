import { AlertTriangle, ArrowRight, CheckCircle2, Flame, Layers, ShieldAlert, Users } from "lucide-react";
import type { GoalSummary, LangCode, OverviewResponse, TaskItem } from "../types/api";
import { formatHours } from "../utils/format";

interface GoalRadarGridProps {
  overview: OverviewResponse;
  tasks: TaskItem[];
  uiLang: LangCode;
  selectedGoal: string;
  onSelectGoal: (code: string) => void;
  onJumpToCompare: (code: string) => void;
  onOpenTasks: () => void;
}

function statusPill(goal: GoalSummary, isKz: boolean) {
  if (goal.status === "critical") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
        <Flame className="h-3.5 w-3.5 shrink-0" />
        {isKz ? "Сыни (<55%)" : "Критическая (<55%)"}
      </span>
    );
  }
  if (goal.status === "warning") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        {isKz ? "Назар (55–75%)" : "Внимание (55–75%)"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      {isKz ? "Тұрақты (>75%)" : "Устойчиво (>75%)"}
    </span>
  );
}

export function GoalRadarGrid({
  overview,
  tasks,
  uiLang,
  selectedGoal,
  onSelectGoal,
  onJumpToCompare,
  onOpenTasks,
}: GoalRadarGridProps) {
  const isKz = uiLang === "kz";
  const byCode = Object.fromEntries(overview.goals.map((g) => [g.goal_code, g]));

  // Dynamically pick the lowest-mastery goal for KPI card #2 (no hardcoded red styling!)
  const lowestGoal =
    [...overview.goals].sort((a, b) => a.mastery_rate - b.mastery_rate)[0] ?? overview.goals[0];
  const donorGoal =
    byCode["5.1.2.17"] ??
    [...overview.goals].sort((a, b) => b.mastery_rate - a.mastery_rate)[0];

  const lowestCardClasses =
    lowestGoal.status === "critical"
      ? "border-rose-200 bg-rose-50/50 text-rose-700"
      : lowestGoal.status === "warning"
      ? "border-amber-200 bg-amber-50/50 text-amber-800"
      : "border-emerald-200 bg-emerald-50/50 text-emerald-800";

  const lowestBadgeClasses =
    lowestGoal.status === "critical"
      ? "bg-rose-100 text-rose-800"
      : lowestGoal.status === "warning"
      ? "bg-amber-100 text-amber-800"
      : "bg-emerald-100 text-emerald-800";

  const linkedTasks = tasks.filter((t) => t.goal_code === selectedGoal);

  const renderNode = (code: string, subtitle: string, extraTag?: string) => {
    const g = byCode[code];
    if (!g) return null;
    const isSelected = selectedGoal === code;
    const colorClasses =
      g.status === "critical"
        ? "border-rose-300 bg-rose-50/80 text-rose-900"
        : g.status === "warning"
        ? "border-amber-300 bg-amber-50/70 text-amber-900"
        : "border-emerald-300 bg-emerald-50/70 text-emerald-900";

    const criticalPrereqs = g.prerequisites.filter((p) => byCode[p]?.status === "critical");

    return (
      <button
        type="button"
        onClick={() => onSelectGoal(code)}
        className={`flex min-h-[96px] min-w-[160px] flex-1 flex-col justify-between rounded-xl border p-3 text-left transition ${colorClasses} ${
          isSelected ? "ring-2 ring-indigo-600 ring-offset-2" : "hover:shadow-md"
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-num text-xs font-bold">{g.goal_code}</span>
            <span className="font-mono-num rounded bg-white/85 px-1.5 py-0.5 text-xs font-extrabold">
              {g.mastery_rate}%
            </span>
          </div>
          <div className="mt-1 text-[11px] font-medium leading-snug opacity-90">{subtitle}</div>
        </div>
        <div className="mt-1.5 min-h-[18px]">
          {criticalPrereqs.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded bg-amber-200/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
              <ShieldAlert className="h-3 w-3 shrink-0" />
              {isKz ? "Домино қаупі!" : "Риск обвала!"}
            </span>
          ) : extraTag ? (
            <span className="inline-flex items-center rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
              {extraTag}
            </span>
          ) : null}
        </div>
      </button>
    );
  };

  return (
    <section id="step-1" className="scroll-mt-32 space-y-5">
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
              {isKz
                ? `оқушы • ${overview.total_classes} сынып`
                : `учеников • ${overview.total_classes} класса`}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {overview.classes_summary.map((c) => (
              <span
                key={c.class_name}
                className="font-mono-num whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
              >
                {c.class_name} ({c.language}, n={c.n})
              </span>
            ))}
          </div>
        </div>

        <div className={`rounded-2xl border p-4 shadow-sm ${lowestCardClasses}`}>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>
              {lowestGoal.status === "critical"
                ? isKz
                  ? "Негізгі сыни мақсат"
                  : "Главная критическая цель"
                : isKz
                ? "Ең төмен нәтижелі мақсат"
                : "Цель с минимальным освоением"}
            </span>
            {lowestGoal.status === "critical" ? (
              <Flame className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-extrabold">{lowestGoal.goal_code}</span>
            <span className={`font-mono-num rounded px-2 py-0.5 text-sm font-bold ${lowestBadgeClasses}`}>
              {lowestGoal.mastery_rate}%
            </span>
          </div>
          <p
            className="mt-1 line-clamp-2 text-[11px] leading-snug opacity-85"
            title={isKz ? lowestGoal.title_kz : lowestGoal.title_ru}
          >
            {isKz ? lowestGoal.title_kz : lowestGoal.title_ru}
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
          <p className="mt-1 text-[11px] leading-snug text-emerald-800/85">
            {isKz
              ? `Қайталау жоспары: ${formatHours(donorGoal.review_hours_plan, uiLang)} (1 сағ беруге болады)`
              : `План повторения: ${formatHours(donorGoal.review_hours_plan, uiLang)} (можно перенести 1 ч)`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">
            {isKz ? "Қайталау бюджеті (ҮОБ)" : "Бюджет повторения (ТУП РК)"}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-2xl font-extrabold text-slate-900">
              {formatHours(overview.total_review_hours, uiLang)}
            </span>
            <span className="text-xs font-medium text-slate-500">
              / {overview.annual_hours_grade5} {isKz ? "жылдық" : "ч в год"}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-slate-500">
            {isKz
              ? "Бөлімнің жалпы сағат саны қатаң бекітілген"
              : "Общий бюджет часов жёстко фиксирован ГОСО"}
          </p>
        </div>
      </div>

      {/* Prerequisite Domino Graph + Inline Tasks Preview */}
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
              ? "Екі тармақ (5.1.2.16 және донор 5.1.2.17) → 5.1.2.18 мақсатына апарады"
              : "Обе ветки (фокус 5.1.2.16 и донор 5.1.2.17) сходятся в цели 5.1.2.18"}
          </p>
        </div>

        {/* Two-branch Domino Diagram */}
        <div className="space-y-3">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            {renderNode("5.1.2.14", isKz ? "Бөлшектерді қысқарту" : "Сокращение дробей")}
            <ArrowRight className="hidden h-4 w-4 shrink-0 text-slate-400 lg:block" />
            {renderNode("5.1.2.15", isKz ? "Жаңа бөлімге келтіру" : "Приведение к НОЗ")}
            <ArrowRight className="hidden h-4 w-4 shrink-0 text-rose-500 lg:block" />
            {renderNode("5.1.2.16", isKz ? "Бөлшектерді салыстыру (Фокус)" : "Сравнение дробей (Фокус)")}
            <ArrowRight className="hidden h-4 w-4 shrink-0 text-amber-500 lg:block" />
            {renderNode("5.1.2.18", isKz ? "Әртүрлі бөліммен қосу" : "Сложение с разными знам.")}
          </div>

          <div className="flex flex-col items-stretch gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
              <span className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                {isKz ? "Донор тармағы" : "Ветка-донор"}
              </span>
              <span>
                {isKz
                  ? "5.1.2.17 мақсаты меңгерілген — 1 сағатты 5.1.2.16-ға беруге болады"
                  : "Тема 5.1.2.17 освоена с запасом → можно перенести +1 ч на 5.1.2.16 (обе ведут к 5.1.2.18)"}
              </span>
            </div>
            <div className="sm:w-72">
              {renderNode(
                "5.1.2.17",
                isKz ? "Бірдей бөліммен қосу/азайту" : "Сложение с одинак. знам.",
                isKz ? "+1 сағ → 5.1.2.16" : "Резерв: +1 ч → 5.1.2.16"
              )}
            </div>
          </div>
        </div>

        {/* Inline Linked Tasks Preview Strip (Brief Item 1) */}
        {linkedTasks.length > 0 && (
          <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
                <Layers className="h-4 w-4 text-indigo-600" />
                <span>
                  {isKz
                    ? `${selectedGoal} мақсатына байланған диагностикалық тапсырмалар:`
                    : `Привязанные задания диагностики к цели ${selectedGoal} (уровни МОДО A / B / C):`}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenTasks}
                className="whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200 transition hover:bg-indigo-50"
              >
                {isKz ? "Барлық 10 тапсырма / Тексеру →" : "Все 10 заданий / Проверить своё →"}
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-3">
              {linkedTasks.map((t) => (
                <div
                  key={t.id}
                  className="rounded-lg border border-indigo-100 bg-white px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num font-bold text-indigo-700">{t.goal_code}</span>
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                      {isKz ? `${t.modo_level} деңгейі` : `Уровень ${t.modo_level}`}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-700">
                    {isKz ? t.task_text_kz : t.task_text_ru}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Full Diagnostic Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="whitespace-nowrap py-2.5 pr-3">{isKz ? "ҮОБ коды" : "Код ТУП"}</th>
                <th className="py-2.5 pr-4">{isKz ? "Оқу мақсаты" : "Учебная цель"}</th>
                <th className="whitespace-nowrap py-2.5 pr-4">
                  {isKz ? "Меңгеру (95% СА)" : "Освоение (95% ДИ)"}
                </th>
                <th className="whitespace-nowrap py-2.5 pr-3">{isKz ? "Іріктеме n" : "Выборка n"}</th>
                <th className="whitespace-nowrap py-2.5 pr-3">{isKz ? "Қайталау" : "Повт. ч"}</th>
                <th className="whitespace-nowrap py-2.5 pr-3">{isKz ? "Мәртебе" : "Статус"}</th>
                <th className="whitespace-nowrap py-2.5 text-right">{isKz ? "Талдау" : "Действие"}</th>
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
                const criticalPrereqs = g.prerequisites.filter(
                  (p) => byCode[p]?.status === "critical"
                );
                return (
                  <tr
                    key={g.goal_code}
                    className={`transition ${
                      isSelected ? "bg-indigo-50/50" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="font-mono-num whitespace-nowrap py-3 pr-3 font-bold text-slate-900">
                      {g.goal_code}
                    </td>
                    <td className="max-w-md py-3 pr-4">
                      <div className="font-medium text-slate-800">
                        {isKz ? g.title_kz : g.title_ru}
                      </div>
                      {criticalPrereqs.length > 0 && (
                        <div className="mt-0.5 text-[11px] font-semibold text-amber-700">
                          {isKz
                            ? `⚠️ Тәуелді мақсат: ${criticalPrereqs.join(", ")} олқылығы кедергі келтіреді`
                            : `⚠️ Зависимая цель: под угрозой срыва из-за провала ${criticalPrereqs.join(", ")}`}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4">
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
                    <td className="font-mono-num whitespace-nowrap py-3 pr-3 font-semibold text-slate-700">
                      {g.sample_size}
                    </td>
                    <td className="font-mono-num whitespace-nowrap py-3 pr-3 font-semibold text-slate-700">
                      {formatHours(g.review_hours_plan, uiLang)}
                    </td>
                    <td className="py-3 pr-3">{statusPill(g, isKz)}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onJumpToCompare(g.goal_code)}
                        className="whitespace-nowrap rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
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
