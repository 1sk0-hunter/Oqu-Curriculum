import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Clock,
  FileSpreadsheet,
  FileText,
  Printer,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import type {
  CompareEditionsResponse,
  LangCode,
  OverviewResponse,
  RebalanceResponse,
  TeachingGroupsResponse,
} from "../types/api";
import {
  formatEdition,
  formatHours,
  formatHoursWord,
  formatShortGoalName,
} from "../utils/format";
import { displayStudentLabel, type LocalNameMap } from "../utils/localNames";

export type AppView = "home" | "gaps" | "textbooks" | "plan" | "memo";

interface MondayDecisionHubProps {
  overview: OverviewResponse;
  comparison: CompareEditionsResponse | null;
  rebalance: RebalanceResponse | null;
  teachingGroups: TeachingGroupsResponse | null;
  uiLang: LangCode;
  localNames: LocalNameMap;
  selectedClassFilter: string;
  onClearClassFilter: () => void;
  onNavigate: (view: AppView) => void;
  onOpenCsv: () => void;
  onOpenLocalNames: () => void;
  onSelectClassForLesson: (className: string) => void;
}

type ReliabilityTone = "reliable" | "estimate" | "low";

function ReliabilityBadge({
  tone,
  label,
}: {
  tone: ReliabilityTone;
  label: string;
}) {
  const styles: Record<ReliabilityTone, string> = {
    reliable: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    estimate: "bg-amber-50 text-amber-800 ring-amber-200",
    low: "bg-rose-50 text-rose-800 ring-rose-200",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${styles[tone]}`}
    >
      {tone === "reliable" ? (
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
      ) : (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      )}
      {label}
    </span>
  );
}

export function MondayDecisionHub({
  overview,
  comparison,
  rebalance,
  teachingGroups,
  uiLang,
  localNames,
  selectedClassFilter,
  onClearClassFilter,
  onNavigate,
  onOpenCsv,
  onOpenLocalNames,
  onSelectClassForLesson,
}: MondayDecisionHubProps) {
  const isKz = uiLang === "kz";
  const isDemo = overview.dataset_source === "synthetic_modo_5grade.csv";
  const [rosterTab, setRosterTab] = useState<"borderline" | "foundation">("borderline");

  const targetCode = rebalance?.target_goal || overview.recommended_target_goal;
  const donorCode = rebalance?.donor_goal || overview.recommended_donor_goal;

  const targetGoal =
    overview.goals.find((g) => g.goal_code === targetCode) ?? overview.goals[0];
  const donorGoal =
    overview.goals.find((g) => g.goal_code === donorCode) ?? overview.goals[0];

  const unlockedGoals = (targetGoal?.unlocks ?? [])
    .map((code) => overview.goals.find((g) => g.goal_code === code))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));

  const smallSampleClasses = overview.classes_summary.filter(
    (c) => c.is_small_sample
  );

  const targetRebRow = rebalance?.goals_plan.find(
    (g) => g.goal_code === targetCode
  );
  const donorRebRow = rebalance?.goals_plan.find(
    (g) => g.goal_code === donorCode
  );
  const movedHours = Math.max(targetRebRow?.hours_diff ?? 0, 0);

  const foundationGroup = teachingGroups?.groups.find(
    (g) => g.group_key === "foundation"
  );
  const borderlineGroup = teachingGroups?.groups.find(
    (g) => g.group_key === "borderline"
  );
  const masteredGroup = teachingGroups?.groups.find(
    (g) => g.group_key === "mastered"
  );

  const notMasteredCount = targetGoal
    ? targetGoal.sample_size - targetGoal.mastered_count
    : 0;

  const activeGroup =
    rosterTab === "borderline" ? borderlineGroup : foundationGroup;

  // Group selected roster by class, sorted closest to threshold first
  const activeByClass = new Map<
    string,
    Array<{ student_id: string; post_score: number; gap: number }>
  >();
  if (activeGroup) {
    for (const st of activeGroup.students) {
      const gap = Math.max(
        0,
        Math.round((overview.threshold - st.post_score) * 10) / 10
      );
      const list = activeByClass.get(st.class_name) ?? [];
      list.push({ student_id: st.student_id, post_score: st.post_score, gap });
      activeByClass.set(st.class_name, list);
    }
    for (const [, list] of activeByClass) {
      list.sort((a, b) => a.gap - b.gap);
    }
  }

  const classMetaByName = new Map(
    overview.classes_summary.map((c) => [c.class_name, c])
  );

  const firstPair = comparison?.fair_match_pairs[0];
  const pairReliableTone: ReliabilityTone = !firstPair
    ? "low"
    : comparison.independent_classes_count <= 2
    ? "estimate"
    : "reliable";

  const gapReliableTone: ReliabilityTone =
    (targetGoal?.sample_size ?? 0) >= 15 ? "reliable" : "low";

  const mappedNamesCount = Object.keys(localNames).length;

  return (
    <div className="space-y-5">
      {/* Compact Hero Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-700">
                {isKz ? "ДҮЙСЕНБІГЕ АРНАЛҒАН ШЕШІМ" : "РЕШЕНИЕ НА ПОНЕДЕЛЬНИК"}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-xs font-medium text-slate-500">
                {isDemo
                  ? isKz
                    ? `Модельдік деректер (${overview.total_students} оқушы, ${overview.total_classes} сынып)`
                    : `Модельные данные (${overview.total_students} учеников, ${overview.total_classes} класса)`
                  : `${overview.dataset_source} (${overview.total_students} ${
                      isKz ? "оқушы" : "уч."
                    }, ${overview.total_classes} ${isKz ? "сынып" : "кл."})`}
              </span>
              {selectedClassFilter && (
                <button
                  type="button"
                  onClick={onClearClassFilter}
                  className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-bold text-brand-900 ring-1 ring-brand-300 transition hover:bg-brand-200"
                >
                  {isKz
                    ? `Көрсетілген сынып: ${selectedClassFilter} ✕`
                    : `Показан класс ${selectedClassFilter} ✕`}
                </button>
              )}
            </div>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink sm:text-[26px]">
              {isKz
                ? "Журналды жүктеңіз — дүйсенбіге дайын сабақ шешімін алыңыз"
                : "Загрузили журнал — получили готовый план на понедельник"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {isKz
                ? "Басты назар — тақырыпты меңгермеген оқушылар мен оларға арналған 3 деңгейлі тапсырма. Сағат ауыстыру және оқулықтар — қосымша сценарий ретінде."
                : "В центре — ученики с пробелами и готовые задания по 3 группам на ближайший урок. Перенос часов КТП и сравнение учебников — как дополнительные сценарии."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenCsv}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-brand-700" />
              {isKz ? "Өз Excel жүктеу" : "Загрузить свой Excel"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("memo")}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-800"
            >
              <Printer className="h-4 w-4" />
              {isKz ? "Педкеңеске жазба (Баспа)" : "Записка для педсовета"}
            </button>
          </div>
        </div>
      </section>

      {/* 3 Core Decision Rows */}
      <div className="space-y-4">
        {/* ROW 1: WHERE IS THE GAP + 3 GROUPS OVERVIEW */}
        {targetGoal && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition hover:border-slate-300 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-sm font-extrabold text-rose-700 ring-1 ring-rose-200">
                  1
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-rose-700">
                      {isKz ? "ҚАЙДА ОЛҚЫЛЫҚ БАР" : "ГДЕ ПРОВАЛ"}
                    </span>
                    <ReliabilityBadge
                      tone={gapReliableTone}
                      label={
                        gapReliableTone === "reliable"
                          ? isKz
                            ? `Сенімді (n=${targetGoal.sample_size})`
                            : `Надёжно (n=${targetGoal.sample_size})`
                          : isKz
                          ? `Дерек аз (n=${targetGoal.sample_size})`
                          : `Мало данных (n=${targetGoal.sample_size})`
                      }
                    />
                  </div>

                  <h3 className="mt-1.5 text-lg font-extrabold text-ink sm:text-xl">
                    <span className="num-tabular text-rose-700">
                      {isKz
                        ? `${targetGoal.sample_size} оқушының ${notMasteredCount}-і`
                        : `${notMasteredCount} из ${targetGoal.sample_size} учеников`}
                    </span>{" "}
                    {isKz ? "тақырыпты меңгермеді:" : "не освоили тему:"}{" "}
                    {formatShortGoalName(targetGoal.goal_code, uiLang, targetGoal.title_ru)}{" "}
                    <span className="font-mono text-sm font-semibold text-slate-500">
                      ({targetGoal.goal_code})
                    </span>
                  </h3>

                  <p className="mt-1 text-sm text-slate-600">
                    {isKz
                      ? `Жалпы меңгеру — ${targetGoal.mastery_rate}% (${targetGoal.mastered_count} оқушы). `
                      : `Освоение — ${targetGoal.mastery_rate}% (${targetGoal.mastered_count} уч.). `}
                    {unlockedGoals.length > 0 && (
                      <>
                        {isKz
                          ? `Бұл келесі тақырыпты тежейді: ${unlockedGoals
                              .map(
                                (u) =>
                                  `${formatShortGoalName(u.goal_code, uiLang)} (${u.goal_code} — ${u.mastery_rate}%)`
                              )
                              .join(", ")}.`
                          : `Это тормозит следующую тему: ${unlockedGoals
                              .map(
                                (u) =>
                                  `${formatShortGoalName(u.goal_code, uiLang)} (${u.goal_code} — ${u.mastery_rate}%)`
                              )
                              .join(", ")}.`}
                      </>
                    )}
                    {smallSampleClasses.length > 0 && (
                      <span className="text-slate-500">
                        {" "}
                        {isKz
                          ? `${smallSampleClasses
                              .map((c) => `${c.class_name} (n=${c.n})`)
                              .join(", ")} — таңдама шағын, тек бағдар.`
                          : `${smallSampleClasses
                              .map((c) => `${c.class_name} (n=${c.n})`)
                              .join(", ")} — малая выборка, только как ориентир.`}
                      </span>
                    )}
                  </p>

                  {/* 3 Group Summary Pills */}
                  {foundationGroup && borderlineGroup && masteredGroup && (
                    <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={() => setRosterTab("foundation")}
                        className={`rounded-xl border p-3 text-left transition ${
                          rosterTab === "foundation"
                            ? "border-rose-300 bg-rose-50/80 ring-1 ring-rose-200"
                            : "border-slate-200 bg-slate-50/60 hover:border-rose-200"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-rose-800">
                          <span>{isKz ? "Базаны қайталау" : "Повторить базу"}</span>
                          <span className="num-tabular whitespace-nowrap">{foundationGroup.range_label}</span>
                        </div>
                        <div className="num-tabular mt-1 text-xl font-extrabold text-ink">
                          {foundationGroup.count}{" "}
                          <span className="text-xs font-semibold text-slate-500">
                            {isKz ? "оқушы" : "уч."}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600">
                          {isKz
                            ? "Негізгі қадамды қайта түсіндіру"
                            : "Пошаговый разбор базы на опоре"}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRosterTab("borderline")}
                        className={`rounded-xl border p-3 text-left transition ${
                          rosterTab === "borderline"
                            ? "border-amber-300 bg-amber-50/80 ring-1 ring-amber-200"
                            : "border-slate-200 bg-slate-50/60 hover:border-amber-200"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                          <span>{isKz ? "Шекке сәл жетпеді" : "На грани порога"}</span>
                          <span className="num-tabular">{borderlineGroup.range_label}</span>
                        </div>
                        <div className="num-tabular mt-1 text-xl font-extrabold text-ink">
                          {borderlineGroup.count}{" "}
                          <span className="text-xs font-semibold text-slate-500">
                            {isKz ? "оқушы" : "уч."}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600">
                          {isKz
                            ? "Бір сабақ жетпей тұр — жылдам өсім"
                            : "Не хватает 1 урока до порога"}
                        </div>
                      </button>

                      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 text-left">
                        <div className="flex items-center justify-between text-xs font-bold text-emerald-800">
                          <span>{isKz ? "Меңгерді" : "Освоили"}</span>
                          <span className="num-tabular">{masteredGroup.range_label}</span>
                        </div>
                        <div className="num-tabular mt-1 text-xl font-extrabold text-ink">
                          {masteredGroup.count}{" "}
                          <span className="text-xs font-semibold text-slate-500">
                            {isKz ? "оқушы" : "уч."}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600">
                          {isKz
                            ? "Өздік қолданбалы тапсырма беру"
                            : "Самостоятельная задача (C-уровень)"}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate("gaps")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  {isKz ? "Барлық 5 тақырып" : "Все 5 тем"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ROW 2 (PRIMARY ACTION): WHO TO HELP ON MONDAY + LOCAL NAMES */}
        {activeGroup && (
          <section className="rounded-2xl border border-brand-200/80 bg-white p-5 shadow-card transition hover:border-brand-300 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-sm font-extrabold text-white shadow-sm">
                  2
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-brand-700">
                      {isKz
                        ? "ДҮЙСЕНБІДЕГІ БАСТЫ ҚАДАМ • СЫНЫПТАР БОЙЫНША ТІЗІМ"
                        : "ГЛАВНОЕ ДЕЙСТВИЕ НА ПОНЕДЕЛЬНИК • СПИСОК ПО КЛАССАМ"}
                    </span>
                    <ReliabilityBadge
                      tone="reliable"
                      label={
                        isKz ? "Сенімді · журнал тізімі" : "Надёжно · список из журнала"
                      }
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setRosterTab("borderline")}
                        className={`rounded-lg px-3 py-1.5 transition ${
                          rosterTab === "borderline"
                            ? "bg-white text-amber-900 shadow-sm"
                            : "text-slate-600 hover:text-ink"
                        }`}
                      >
                        {isKz
                          ? `Шекке сәл жетпеді (${borderlineGroup?.count ?? 0})`
                          : `На грани порога (${borderlineGroup?.count ?? 0})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRosterTab("foundation")}
                        className={`rounded-lg px-3 py-1.5 transition ${
                          rosterTab === "foundation"
                            ? "bg-white text-rose-800 shadow-sm"
                            : "text-slate-600 hover:text-ink"
                        }`}
                      >
                        {isKz
                          ? `Базаны қайталау (${foundationGroup?.count ?? 0})`
                          : `Повторить базу (${foundationGroup?.count ?? 0})`}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenLocalNames}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        mappedNamesCount > 0
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {mappedNamesCount > 0
                        ? isKz
                          ? `Аты-жөні қосылды (${mappedNamesCount}) • тек браузерде`
                          : `Фамилии подключены (${mappedNamesCount}) • только в браузере`
                        : isKz
                        ? "Аты-жөнін локалды қосу"
                        : "Подставить фамилии (локально)"}
                    </button>
                  </div>

                  {/* Students grouped by class */}
                  {activeByClass.size > 0 ? (
                    <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                      {Array.from(activeByClass.entries()).map(
                        ([clsName, students]) => {
                          const meta = classMetaByName.get(clsName);
                          return (
                            <div
                              key={clsName}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-extrabold text-ink">
                                    {clsName}
                                  </span>
                                  <span
                                    className={`num-tabular rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                      rosterTab === "borderline"
                                        ? "bg-amber-100 text-amber-900"
                                        : "bg-rose-100 text-rose-800"
                                    }`}
                                  >
                                    {students.length} {isKz ? "оқ." : "чел."}
                                  </span>
                                  {meta?.is_small_sample && (
                                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                      {isKz ? `n=${meta.n} (аз)` : `n=${meta.n} (мало)`}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onSelectClassForLesson(clsName)}
                                  className="text-xs font-semibold text-brand-700 hover:underline"
                                >
                                  {isKz ? "Сабақ жоспары →" : "Карточка урока →"}
                                </button>
                              </div>

                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {students.map((st) => {
                                  const label = displayStudentLabel(
                                    st.student_id,
                                    localNames
                                  );
                                  const isMapped = Boolean(localNames[st.student_id]);
                                  return (
                                    <span
                                      key={st.student_id}
                                      className="num-tabular inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700"
                                      title={`${st.student_id} • ${
                                        isKz
                                          ? `Шекке дейін −${st.gap} б.`
                                          : `До порога −${st.gap} б.`
                                      }`}
                                    >
                                      <span
                                        className={`font-semibold text-ink ${
                                          isMapped ? "" : "font-mono"
                                        }`}
                                      >
                                        {label}
                                      </span>
                                      <span className="text-slate-400">·</span>
                                      <span
                                        className={`whitespace-nowrap font-bold ${
                                          rosterTab === "borderline"
                                            ? "text-amber-800"
                                            : "text-rose-700"
                                        }`}
                                      >
                                        {st.post_score} {isKz ? "б." : "б."}
                                      </span>
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                      {isKz
                        ? "Бұл топта оқушы жоқ."
                        : "В этой группе при текущем пороге учеников нет."}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => onSelectClassForLesson("")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-800"
                >
                  <Users className="h-3.5 w-3.5" />
                  {isKz ? "Тапсырмалар мен сабақ жоспары" : "Задания с ответами и план урока"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ROW 3 (OPTIONAL SCENARIO): KTP HOURS REBALANCE */}
        {rebalance && targetGoal && donorGoal && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card transition hover:border-slate-300 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sm font-extrabold text-slate-700 ring-1 ring-slate-200">
                  3
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      {isKz
                        ? "ҚОСЫМША СЦЕНАРИЙ • КТЖ САҒАТТАРЫ"
                        : "ДОПОЛНИТЕЛЬНЫЙ СЦЕНАРИЙ • ЧАСЫ КТП"}
                    </span>
                    <ReliabilityBadge
                      tone="estimate"
                      label={
                        isKz
                          ? "Бағдар · міндетті емес"
                          : "Ориентир · опционально"
                      }
                    />
                  </div>

                  <h3 className="mt-1.5 text-base font-extrabold text-ink sm:text-lg">
                    {movedHours > 0 ? (
                      isKz ? (
                        <>
                          Қосымша сағат қажет болса: {donorCode} → {targetCode} (
                          {formatHoursWord(movedHours, uiLang)}), бюджет{" "}
                          {formatHours(rebalance.total_hours_after, uiLang)} өзгермейді
                        </>
                      ) : (
                        <>
                          Если нужен доп. час без роста бюджета ({formatHours(rebalance.total_hours_after, uiLang)}):{" "}
                          перенос {formatHoursWord(movedHours, uiLang)} с {donorCode} на {targetCode}
                        </>
                      )
                    ) : isKz ? (
                      `КТЖ жоспары өзгеріссіз (${formatHours(rebalance.total_hours_after, uiLang)}). Қауіпсіз донор — ${donorCode} (${donorGoal.mastery_rate}%).`
                    ) : (
                      `План КТП без изменений (${formatHours(rebalance.total_hours_after, uiLang)}). Безопасный донор — ${donorCode} (${donorGoal.mastery_rate}%).`
                    )}
                  </h3>

                  <p className="mt-1 text-sm text-slate-600">
                    {isKz ? (
                      <>
                        Донор «{formatShortGoalName(donorGoal.goal_code, uiLang)}» (
                        {donorGoal.mastery_rate}%, {donorRebRow?.hours_before ?? donorGoal.review_hours_plan} сағ →{" "}
                        {donorRebRow?.hours_after ?? donorGoal.review_hours_plan} сағ).
                        {rebalance.sensitivity && movedHours > 0 && (
                          <>
                            {" "}
                            Есептік дәліз:{" "}
                            <span className="num-tabular font-bold text-ink">
                              {rebalance.sensitivity.mastery_low}%–{rebalance.sensitivity.mastery_high}%
                            </span>{" "}
                            (тек шекке жақын оқушылар үшін; тірек тобына жеке базалық жұмыс қажет).
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        Донор «{formatShortGoalName(donorGoal.goal_code, uiLang)}» (
                        {donorGoal.mastery_rate}%, {donorRebRow?.hours_before ?? donorGoal.review_hours_plan} ч →{" "}
                        {donorRebRow?.hours_after ?? donorGoal.review_hours_plan} ч).
                        {rebalance.sensitivity && movedHours > 0 && (
                          <>
                            {" "}
                            Расчётная вилка:{" "}
                            <span className="num-tabular font-bold text-ink">
                              {rebalance.sensitivity.mastery_low}%–{rebalance.sensitivity.mastery_high}%
                            </span>{" "}
                            (ориентир для пограничной группы; {foundationGroup?.count ?? 0} уч. из группы опоры нужна отдельная работа по базе).
                          </>
                        )}
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => onNavigate("plan")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  <Clock className="h-3.5 w-3.5 text-brand-700" />
                  {isKz ? "Сағаттарды қолмен баптау" : "Настроить часы КТП"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Secondary Quick-Jump Strip: Textbooks & Print Memo */}
      <section className="grid gap-4 md:grid-cols-2">
        {/* Textbook Comparison Summary */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <BookOpen className="h-4 w-4 text-brand-700" />
                {isKz ? "ОҚУЛЫҚТАРДЫ САЛЫСТЫРУ" : "СРАВНЕНИЕ УЧЕБНИКОВ"}
              </div>
              <ReliabilityBadge
                tone={pairReliableTone}
                label={
                  !firstPair
                    ? isKz
                      ? "Дерек аз"
                      : "Мало данных"
                    : comparison && comparison.independent_classes_count <= 2
                    ? isKz
                      ? "Бағдар · 1 сынып / басылым"
                      : "Ориентир · 1 класс на издание"
                    : isKz
                    ? "Сенімді"
                    : "Надёжно"
                }
              />
            </div>

            <p className="mt-2.5 text-sm font-medium text-slate-700">
              {firstPair ? (
                isKz ? (
                  <>
                    Бастапқы деңгейі тең сыныптарда ({firstPair.edition_1_class.class_name} vs{" "}
                    {firstPair.edition_2_class.class_name}){" "}
                    <span className="font-bold text-ink">
                      {formatEdition(firstPair.winner_edition, uiLang)}
                    </span>{" "}
                    жоғары өсім берді (
                    <span className="num-tabular font-bold text-brand-700">
                      {firstPair.diff_gain >= 0 ? "+" : ""}
                      {firstPair.diff_gain.toFixed(1)} б.
                    </span>
                    ). Салыстыру бірлігі — сынып: оқулықты ауыстыру үшін кемінде 2 сынып қажет.
                  </>
                ) : (
                  <>
                    В равных по старту классах ({firstPair.edition_1_class.class_name} vs{" "}
                    {firstPair.edition_2_class.class_name}) выше прирост у{" "}
                    <span className="font-bold text-ink">
                      {formatEdition(firstPair.winner_edition, uiLang)}
                    </span>{" "}
                    (
                    <span className="num-tabular font-bold text-brand-700">
                      {firstPair.diff_gain >= 0 ? "+" : ""}
                      {firstPair.diff_gain.toFixed(1)} б.
                    </span>
                    ). Единица сравнения — класс: это сигнал, но не основание менять учебник без параллели.
                  </>
                )
              ) : isKz ? (
                "Бастапқы деңгейі тең сыныптар жұбы табылмады."
              ) : (
                "Сопоставимых по старту пар классов не найдено."
              )}
            </p>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={() => onNavigate("textbooks")}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:text-brand-800 hover:underline"
            >
              {isKz ? "Оқулықтар талдауын ашу" : "Открыть проверку учебников"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Printable Document Summary */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <FileText className="h-4 w-4 text-brand-700" />
                {isKz ? "ҚОЛҒА АЛАТЫН ҚҰЖАТ" : "ДОКУМЕНТ ДЛЯ ПЕДСОВЕТА"}
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                {isKz ? "РУС + ҚАЗ • Баспа" : "РУС + ҚАЗ • Печать"}
              </span>
            </div>

            <p className="mt-2.5 text-sm font-medium text-slate-700">
              {isKz
                ? "ҚР ОАМ №399 бұйрығына сілтемесі, сағат сценарийі және 45 минуттық сабақ жоспары бар дайын жазба."
                : "Готовая записка со ссылкой на приказ МП РК №399, сценарием часов и поминутным планом урока 45 мин."}
            </p>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={() => onNavigate("memo")}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:text-brand-800 hover:underline"
            >
              {isKz ? "Жазбаны ашу және басып шығару" : "Открыть и распечатать записку"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
