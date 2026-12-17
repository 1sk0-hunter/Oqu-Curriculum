import { useState } from "react";
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, FileText, Printer, UserCheck, Users } from "lucide-react";
import type { LangCode, TaskItem, TeachingGroupsResponse } from "../types/api";
import { formatShortGoalName } from "../utils/format";
import { displayStudentLabel, type LocalNameMap } from "../utils/localNames";
import { PrintableLessonPack, triggerScopedPrint } from "./PrintableLessonPack";

interface TeachingGroupsCardProps {
  data: TeachingGroupsResponse;
  tasks?: TaskItem[];
  uiLang: LangCode;
  selectedClass: string;
  onSelectClass: (cls: string) => void;
  localNames?: LocalNameMap;
  onOpenLocalNames?: () => void;
}

export function TeachingGroupsCard({
  data,
  tasks = [],
  uiLang,
  selectedClass,
  onSelectClass,
  localNames = {},
  onOpenLocalNames,
}: TeachingGroupsCardProps) {
  const isKz = uiLang === "kz";
  const [openGroup, setOpenGroup] = useState<string | null>("borderline");

  const styleByKey = {
    foundation: {
      card: "border-rose-200 bg-rose-50/50",
      badge: "bg-rose-100 text-rose-800",
      bar: "bg-rose-500",
    },
    borderline: {
      card: "border-amber-200 bg-amber-50/50",
      badge: "bg-amber-100 text-amber-900",
      bar: "bg-amber-500",
    },
    mastered: {
      card: "border-emerald-200 bg-emerald-50/50",
      badge: "bg-emerald-100 text-emerald-900",
      bar: "bg-emerald-600",
    },
  } as const;

  return (
    <div id="teaching-groups-card" className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-700">
            <BookOpen className="h-4 w-4" />
            {isKz ? "Күрделі тақырыпты қалай түсіндіру керек" : "Как провести урок по сложной теме"}
          </span>
          <h3 className="mt-1 text-lg font-extrabold text-ink">
            {formatShortGoalName(data.goal_code, uiLang)}{" "}
            <span className="code-chip ml-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
              {data.goal_code}
            </span>
          </h3>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => triggerScopedPrint("lesson-sheet")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-800"
          >
            <Printer className="h-3.5 w-3.5" />
            {isKz ? "Баспа: сабақ парағы (A4)" : "Печать: лист на урок (A4)"}
          </button>
          <button
            type="button"
            onClick={() => triggerScopedPrint("student-cards")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-800 shadow-sm transition hover:bg-brand-100"
          >
            <FileText className="h-3.5 w-3.5" />
            {isKz ? "Оқушы карточкалары (A4)" : "Карточки ученикам (A4)"}
          </button>
        </div>
      </div>

      {/* Class Filter Row */}
      <div className="no-print mt-3 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectClass("")}
          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
            selectedClass === ""
              ? "bg-brand-700 text-white shadow-sm"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          {isKz ? "Барлық сыныптар" : "Все классы"}
        </button>
        {data.available_classes.map((cls) => (
          <button
            key={cls}
            type="button"
            onClick={() => onSelectClass(cls)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              selectedClass === cls
                ? "bg-brand-700 text-white shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {cls}
          </button>
        ))}
        <span className="num-tabular ml-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
          {data.total_students} {isKz ? "оқ." : "уч."}
        </span>
      </div>

      {/* 3 Simple Teaching Steps */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {data.steps.map((st) => (
          <div
            key={st.step_num}
            className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
          >
            <div className="flex items-center gap-2">
              <span className="num-tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-extrabold text-white">
                {st.step_num}
              </span>
              <span className="text-sm font-bold text-ink">
                {isKz ? st.title_kz : st.title_ru}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {isKz ? st.desc_kz : st.desc_ru}
            </p>
          </div>
        ))}
      </div>

      {/* 3 Student Groups */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {data.groups.map((grp) => {
          const st = styleByKey[grp.group_key];
          const isOpen = openGroup === grp.group_key;
          return (
            <div
              key={grp.group_key}
              className={`flex flex-col justify-between rounded-2xl border p-4 shadow-sm ${st.card}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-ink">
                    {isKz ? grp.label_kz : grp.label_ru}
                  </span>
                  <span className={`num-tabular rounded-full px-2.5 py-0.5 text-xs font-bold ${st.badge}`}>
                    {grp.range_label} {isKz ? "б." : "б."}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline gap-2">
                  <span className="num-tabular text-3xl font-extrabold text-ink">{grp.count}</span>
                  <span className="num-tabular text-sm font-semibold text-slate-600">
                    {isKz ? `оқушы (${grp.share_pct}%)` : `уч. (${grp.share_pct}%)`}
                  </span>
                </div>

                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/80">
                  <div
                    className={`h-full rounded-full ${st.bar}`}
                    style={{ width: `${Math.min(grp.share_pct, 100)}%` }}
                  />
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-700">
                  {isKz ? grp.action_kz : grp.action_ru}
                </p>

                <div className="mt-3 rounded-lg bg-white/95 p-2.5 text-xs text-slate-700 ring-1 ring-slate-200/70">
                  <div className="font-bold text-slate-500">
                    {isKz ? "Сабаққа тапсырма:" : "Задание для группы:"}
                  </div>
                  <div className="mt-1 font-medium leading-relaxed text-ink">
                    {isKz ? grp.sample_task_kz : grp.sample_task_ru}
                  </div>
                  {(grp.sample_answer_ru || grp.sample_answer_kz) && (
                    <div className="mt-2 flex items-start gap-1.5 border-t border-slate-100 pt-1.5 text-xs text-emerald-900">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>
                        <b>{isKz ? "Жауабы:" : "Ответ:"}</b>{" "}
                        {isKz ? grp.sample_answer_kz : grp.sample_answer_ru}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {grp.students.length > 0 && (
                <div className="mt-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setOpenGroup(isOpen ? null : grp.group_key)}
                    className="inline-flex w-full items-center justify-between rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-brand-700" />
                      {Object.keys(localNames).length > 0
                        ? isKz
                          ? "Оқушылар тізімі (локалды есімдер)"
                          : "Список учеников (локальные имена)"
                        : isKz
                        ? "Оқушылар тізімі (ID)"
                        : "Список учеников (ID)"}
                    </span>
                    {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                  {isOpen && (
                    <div className="mt-2 space-y-2 pt-1">
                      {onOpenLocalNames && (
                        <button
                          type="button"
                          onClick={onOpenLocalNames}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline"
                        >
                          <UserCheck className="h-3 w-3" />
                          {Object.keys(localNames).length > 0
                            ? isKz
                              ? "Аты-жөнін өзгерту (тек браузерде)"
                              : "Изменить фамилии (только в браузере)"
                            : isKz
                            ? "Аты-жөнін локалды қосу"
                            : "Подставить фамилии локально"}
                        </button>
                      )}
                      <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                        {grp.students.map((s) => (
                          <span
                            key={s.student_id}
                            className="num-tabular whitespace-nowrap rounded-md bg-white px-2 py-0.5 text-xs font-medium text-ink ring-1 ring-slate-200"
                            title={s.student_id}
                          >
                            <b>{displayStudentLabel(s.student_id, localNames)}</b> ({s.class_name}) ·{" "}
                            {s.post_score}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <PrintableLessonPack
        data={data}
        tasks={tasks}
        uiLang={uiLang}
        localNames={localNames}
      />
    </div>
  );
}
