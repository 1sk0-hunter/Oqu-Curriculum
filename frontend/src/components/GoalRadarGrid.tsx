import { useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Flame, Layers, ShieldAlert, Users } from "lucide-react";
import type { GoalSummary, LangCode, OverviewResponse, TaskItem } from "../types/api";
import { formatEditionShort, formatHours, formatLanguageLabel, formatShortGoalName } from "../utils/format";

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
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 ring-1 ring-rose-200">
        <Flame className="h-3.5 w-3.5 shrink-0" />
        {isKz ? "Сыни (<55%)" : "Критическая (<55%)"}
      </span>
    );
  }
  if (goal.status === "warning") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        {isKz ? "Назар (55–75%)" : "Внимание (55–75%)"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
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
  const [showDetails, setShowDetails] = useState(false);
  const isKz = uiLang === "kz";
  const byCode = Object.fromEntries(overview.goals.map((g) => [g.goal_code, g]));

  const lowestGoal =
    byCode[overview.recommended_target_goal] ??
    [...overview.goals].sort((a, b) => a.mastery_rate - b.mastery_rate)[0] ??
    overview.goals[0];
  const donorGoal =
    byCode[overview.recommended_donor_goal] ??
    [...overview.goals].sort((a, b) => b.mastery_rate - a.mastery_rate)[0];

  const lowestCardClasses =
    lowestGoal.status === "critical"
      ? "border-rose-200 bg-rose-50/50 text-rose-800"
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
  const activeGoal = byCode[selectedGoal] ?? lowestGoal;

  const renderNode = (code: string, subtitle: string, extraTag?: string) => {
    const g = byCode[code];
    if (!g) return null;
    const isSelected = selectedGoal === code;
    const colorClasses =
      g.status === "critical"
        ? "border-rose-300 bg-rose-50/80 text-rose-950"
        : g.status === "warning"
        ? "border-amber-300 bg-amber-50/70 text-amber-950"
        : "border-emerald-300 bg-emerald-50/70 text-emerald-950";

    const criticalPrereqs = g.prerequisites.filter((p) => byCode[p]?.status === "critical");

    const barClasses =
      g.status === "critical"
        ? "bg-rose-500"
        : g.status === "warning"
        ? "bg-amber-500"
        : "bg-emerald-600";

    return (
      <button
        type="button"
        onClick={() => onSelectGoal(code)}
        className={`flex min-h-[124px] min-w-[168px] flex-1 flex-col justify-between rounded-2xl border p-4 text-left shadow-sm transition ${colorClasses} ${
          isSelected ? "ring-2 ring-brand-700 ring-offset-2" : "hover:-translate-y-0.5 hover:shadow-md"
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <span className="text-sm font-extrabold leading-snug">{subtitle}</span>
            <span className="num-tabular shrink-0 rounded-lg bg-white/95 px-2 py-0.5 text-base font-extrabold shadow-sm">
              {g.mastery_rate}%
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/80">
            <div
              className={`h-full rounded-full ${barClasses}`}
              style={{ width: `${Math.min(g.mastery_rate, 100)}%` }}
            />
          </div>
        </div>
        <div className="mt-2.5 flex min-h-[22px] items-center justify-between gap-1.5">
          <span className="code-chip text-xs opacity-70">{g.goal_code}</span>
          {criticalPrereqs.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-200/90 px-2 py-0.5 text-xs font-bold text-amber-950">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              {isKz ? "Тәуекел" : "Под угрозой"}
            </span>
          ) : extraTag ? (
            <span className="inline-flex items-center rounded-md bg-white/90 px-2 py-0.5 text-xs font-bold text-emerald-800">
              {extraTag}
            </span>
          ) : null}
        </div>
      </button>
    );
  };

  return (
    <section id="step-1" className="scroll-mt-32 space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>{isKz ? "Диагностика көлемі" : "Охват диагностики"}</span>
            <Users className="h-4 w-4 shrink-0 text-brand-700" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="num-tabular text-3xl font-extrabold text-ink">
              {overview.total_students}
            </span>
            <span className="text-sm font-medium text-slate-600">
              {isKz
                ? `оқушы • ${overview.total_classes} сынып`
                : `учеников • ${overview.total_classes} класса`}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {overview.classes_summary.map((c) => (
              <span
                key={c.class_name}
                className="num-tabular whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700"
              >
                {c.class_name} ({c.language}, {c.n})
              </span>
            ))}
          </div>
        </div>

        <div className={`rounded-2xl border p-5 shadow-sm ${lowestCardClasses}`}>
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide">
            <span>
              {lowestGoal.status === "critical"
                ? isKz
                  ? "Негізгі сыни мақсат"
                  : "Главная критическая цель"
                : isKz
                ? "Ең төмен нәтижелі мақсат"
                : "Минимальное освоение"}
            </span>
            {lowestGoal.status === "critical" ? (
              <Flame className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-xl font-extrabold">
              {formatShortGoalName(lowestGoal.goal_code, uiLang)}
            </span>
            <span className={`num-tabular rounded-md px-2 py-0.5 text-base font-extrabold ${lowestBadgeClasses}`}>
              {lowestGoal.mastery_rate}%
            </span>
          </div>
          <p className="mt-1.5 text-xs opacity-80">
            <span className="code-chip font-semibold">{lowestGoal.goal_code}</span> •{" "}
            {isKz
              ? `${lowestGoal.mastered_count} / ${lowestGoal.sample_size} оқушы шектен өтті`
              : `${lowestGoal.mastered_count} из ${lowestGoal.sample_size} учеников прошли порог`}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-emerald-800">
            <span>{isKz ? "Донор тақырып (резерв)" : "Тема-донор (резерв КТП)"}</span>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-xl font-extrabold text-emerald-900">
              {formatShortGoalName(donorGoal.goal_code, uiLang)}
            </span>
            <span className="num-tabular rounded-md bg-emerald-100 px-2 py-0.5 text-base font-extrabold text-emerald-900">
              {donorGoal.mastery_rate}%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-emerald-900/85">
            <span className="code-chip font-semibold">{donorGoal.goal_code}</span> •{" "}
            {isKz
              ? `Қайталау: ${formatHours(donorGoal.review_hours_plan, uiLang)} (1 сағ беруге болады)`
              : `Заложено ${formatHours(donorGoal.review_hours_plan, uiLang)} — можно перенести 1 ч`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {isKz ? "Қайталау бюджеті (ҮОБ)" : "Бюджет повторения (ТУП РК)"}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="num-tabular text-3xl font-extrabold text-ink">
              {formatHours(overview.total_review_hours, uiLang)}
            </span>
            <span className="num-tabular text-sm font-medium text-slate-500">
              / {overview.annual_hours_grade5} {isKz ? "жылдық" : "ч в год"}
            </span>
          </div>
          <p className="mt-2 text-sm leading-snug text-slate-600">
            {isKz
              ? "Бөлімнің жалпы сағат саны қатаң бекітілген"
              : "Общий бюджет часов жёстко фиксирован ГОСО"}
          </p>
        </div>
      </div>

      {/* Prerequisite Domino Graph + Inline Tasks Preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-brand-700">
              {isKz ? "1-қадам • Қай тақырыптарда қиындық бар" : "Шаг 1 • Карта тем по дробям"}
            </span>
            <h2 className="mt-0.5 text-xl font-extrabold text-ink">
              {isKz
                ? "Қай тақырыптар меңгерілді, ал қайсысында олқылық бар"
                : "Как темы связаны между собой и где главный пробел"}
            </h2>
          </div>
          <p className="text-sm text-slate-500">
            {isKz
              ? "Кез келген тақырыпты басып, 4 сыныптың нәтижесін және тапсырмаларын көріңіз"
              : "Нажмите на любую тему, чтобы увидеть результаты по классам и примеры заданий"}
          </p>
        </div>

        {/* Two-branch Domino Diagram */}
        <div className="space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            {renderNode("5.1.2.14", isKz ? "Бөлшектерді қысқарту" : "Сокращение дробей")}
            <ArrowRight className="hidden h-5 w-5 shrink-0 text-slate-400 lg:block" />
            {renderNode("5.1.2.15", isKz ? "Жаңа бөлімге келтіру" : "Приведение к НОЗ")}
            <ArrowRight className="hidden h-5 w-5 shrink-0 text-rose-500 lg:block" />
            {renderNode("5.1.2.16", isKz ? "Бөлшектерді салыстыру (Фокус)" : "Сравнение дробей (Фокус)")}
            <ArrowRight className="hidden h-5 w-5 shrink-0 text-amber-500 lg:block" />
            {renderNode("5.1.2.18", isKz ? "Әртүрлі бөліммен қосу" : "Сложение с разными знам.")}
          </div>

          <div className="flex flex-col items-stretch gap-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5 text-sm font-medium text-emerald-950">
              <span className="rounded-md bg-emerald-700 px-2.5 py-0.5 text-xs font-bold uppercase text-white">
                {isKz ? "Донор тармағы" : "Ветка-донор"}
              </span>
              <span>
                {isKz
                  ? "Бірдей бөліммен қосуды оқушылар жақсы біледі — 1 сағатты бөлшектерді салыстыруға ауыстыруға болады"
                  : "Сложение с одинаковым знаменателем дети уже знают отлично — отсюда можно без потерь взять 1 урок на сравнение дробей"}
              </span>
            </div>
            <div className="sm:w-80">
              {renderNode(
                "5.1.2.17",
                isKz ? "Бірдей бөліммен қосу/азайту" : "Сложение с одинак. знам.",
                isKz ? "+1 сағ → 5.1.2.16" : "Резерв: +1 ч → 5.1.2.16"
              )}
            </div>
          </div>
        </div>

        {/* Live Selected Topic Inspector (4 Classes + Sample Tasks) */}
        {activeGoal && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-ink">
                    {formatShortGoalName(activeGoal.goal_code, uiLang)}
                  </span>
                  <span className="code-chip rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                    {activeGoal.goal_code}
                  </span>
                  {statusPill(activeGoal, isKz)}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {isKz ? activeGoal.title_kz : activeGoal.title_ru}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onJumpToCompare(activeGoal.goal_code)}
                className="whitespace-nowrap rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-800"
              >
                {isKz ? "Осы тақырып бойынша оқулықтарды салыстыру →" : "Сравнить учебники по этой теме →"}
              </button>
            </div>

            {/* 4 Classes Breakdown for Selected Topic */}
            {activeGoal.class_breakdown.length > 0 && (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {activeGoal.class_breakdown.map((cb) => {
                  const barCls =
                    cb.mastery_rate < 55
                      ? "bg-rose-500"
                      : cb.mastery_rate < 75
                      ? "bg-amber-500"
                      : "bg-emerald-600";
                  return (
                    <div
                      key={cb.class_name}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-sm font-extrabold text-ink">{cb.class_name}</span>
                        <span className="text-xs font-medium text-slate-500">
                          {formatEditionShort(cb.textbook_edition, uiLang)} • {formatLanguageLabel(cb.language, uiLang)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="num-tabular text-xl font-extrabold text-ink">
                          {cb.mastery_rate}%
                        </span>
                        <span className="num-tabular text-xs text-slate-500">
                          {isKz
                            ? `${cb.mastered_count}/${cb.n} оқушы`
                            : `${cb.mastered_count} из ${cb.n} уч.`}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${barCls}`}
                          style={{ width: `${Math.min(cb.mastery_rate, 100)}%` }}
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500">
                        <span className="num-tabular">
                          {isKz ? "Балл:" : "Балл:"} {cb.mean_pre} → <b className="text-ink">{cb.mean_post}</b>
                        </span>
                        <span>
                          {formatHours(cb.actual_hours, uiLang)}
                          {cb.is_small_sample ? (isKz ? " • аз топ" : " • малая гр.") : ""}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Inline Sample Tasks for Selected Topic */}
            {linkedTasks.length > 0 && (
              <div className="mt-4 border-t border-slate-200/80 pt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
                    <Layers className="h-3.5 w-3.5 text-brand-700" />
                    {isKz
                      ? "Осы тақырыптағы бақылау тапсырмаларының үлгісі:"
                      : "Примеры заданий из диагностики по этой теме:"}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenTasks}
                    className="text-xs font-semibold text-brand-700 hover:underline"
                  >
                    {isKz ? "Барлық 10 тапсырма және өз есебіңді тексеру →" : "Все 10 заданий / проверить своё →"}
                  </button>
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {linkedTasks.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-700"
                    >
                      <span className="mr-2 inline-block rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900">
                        {isKz ? `${t.modo_level} деңгейі` : `Уровень ${t.modo_level}`}
                      </span>
                      {isKz ? t.task_text_kz : t.task_text_ru}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Collapsible Expert Table Toggle */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setShowDetails((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            {showDetails ? (
              <ChevronUp className="h-4 w-4 text-brand-700" />
            ) : (
              <ChevronDown className="h-4 w-4 text-brand-700" />
            )}
            {showDetails
              ? isKz
                ? "Сарапшылар мен қазыларға арналған кестені жасыру"
                : "Скрыть блок для экспертов и жюри"
              : isKz
              ? "Сарапшылар мен қазыларға: барлық 5 мақсат бойынша 95% СА жиынтық кестесі"
              : "Для экспертов и жюри: сводная таблица с 95% ДИ по всем 5 целям"}
          </button>
        </div>

        {/* Full Diagnostic Table */}
        {showDetails && (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="whitespace-nowrap py-3 pr-4">{isKz ? "ҮОБ коды" : "Код ТУП"}</th>
                <th className="py-3 pr-4">{isKz ? "Оқу мақсаты" : "Учебная цель"}</th>
                <th className="whitespace-nowrap py-3 pr-4">
                  {isKz ? "Меңгеру (95% СА)" : "Освоение (95% ДИ)"}
                </th>
                <th className="whitespace-nowrap py-3 pr-4">{isKz ? "Іріктеме n" : "Выборка n"}</th>
                <th className="whitespace-nowrap py-3 pr-4">{isKz ? "Қайталау" : "Повт. ч"}</th>
                <th className="whitespace-nowrap py-3 pr-4">{isKz ? "Мәртебе" : "Статус"}</th>
                <th className="whitespace-nowrap py-3 text-right">{isKz ? "Талдау" : "Действие"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.goals.map((g) => {
                const isSelected = selectedGoal === g.goal_code;
                const barColor =
                  g.status === "critical"
                    ? "bg-rose-600"
                    : g.status === "warning"
                    ? "bg-amber-500"
                    : "bg-emerald-600";
                const criticalPrereqs = g.prerequisites.filter(
                  (p) => byCode[p]?.status === "critical"
                );
                return (
                  <tr
                    key={g.goal_code}
                    className={`transition ${
                      isSelected ? "bg-brand-50/50" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="code-chip whitespace-nowrap py-3.5 pr-4 font-bold text-ink">
                      {g.goal_code}
                    </td>
                    <td className="max-w-md py-3.5 pr-4">
                      <div className="font-medium leading-snug text-ink">
                        {isKz ? g.title_kz : g.title_ru}
                      </div>
                      {criticalPrereqs.length > 0 && (
                        <div className="mt-1 text-xs font-semibold text-amber-800">
                          {isKz
                            ? `⚠️ Тәуелді мақсат: ${criticalPrereqs.join(", ")} олқылығы кедергі келтіреді`
                            : `⚠️ Зависимая цель: под угрозой срыва из-за провала ${criticalPrereqs.join(", ")}`}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${Math.min(g.mastery_rate, 100)}%` }}
                          />
                        </div>
                        <span className="num-tabular font-bold text-ink">
                          {g.mastery_rate}%
                        </span>
                      </div>
                      <div className="num-tabular mt-0.5 text-xs text-slate-500">
                        [{g.ci_low}% .. {g.ci_high}%] ({g.mastered_count}/{g.sample_size})
                      </div>
                    </td>
                    <td className="num-tabular whitespace-nowrap py-3.5 pr-4 font-semibold text-slate-700">
                      {g.sample_size}
                    </td>
                    <td className="num-tabular whitespace-nowrap py-3.5 pr-4 font-semibold text-slate-700">
                      {formatHours(g.review_hours_plan, uiLang)}
                    </td>
                    <td className="py-3.5 pr-4">{statusPill(g, isKz)}</td>
                    <td className="py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onJumpToCompare(g.goal_code)}
                        className="whitespace-nowrap rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 transition hover:bg-brand-100"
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
        )}
      </div>
    </section>
  );
}
