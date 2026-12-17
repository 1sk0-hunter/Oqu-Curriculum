import type { LangCode, TaskItem, TeachingGroupsResponse } from "../types/api";
import { formatShortGoalName } from "../utils/format";
import { displayStudentLabel, type LocalNameMap } from "../utils/localNames";

export type PrintMode = "memo" | "lesson-sheet" | "student-cards";

export function triggerScopedPrint(mode: PrintMode): void {
  document.body.setAttribute("data-print-mode", mode);
  const cleanup = () => {
    document.body.removeAttribute("data-print-mode");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
}

interface PrintableLessonPackProps {
  data: TeachingGroupsResponse;
  tasks: TaskItem[];
  uiLang: LangCode;
  localNames: LocalNameMap;
}

export function PrintableLessonPack({
  data,
  tasks,
  uiLang,
  localNames,
}: PrintableLessonPackProps) {
  const isKz = uiLang === "kz";
  const classLabel = data.selected_class
    ? `${isKz ? "Сынып" : "Класс"} ${data.selected_class}`
    : isKz
    ? `Барлық сыныптар (${data.available_classes.join(", ")})`
    : `Все классы (${data.available_classes.join(", ")})`;

  const goalTasks = tasks.filter((t) => t.goal_code === data.goal_code).slice(0, 4);

  return (
    <>
      {/* 1. TEACHER A4 LESSON SHEET (1 page: 3 groups with names + tasks with answers + 45-min plan) */}
      <div className="print-only-card print-target-sheet hidden print:block bg-white text-black">
        <div className="border-b-2 border-slate-800 pb-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">
            {isKz
              ? "OquPulse • Сабақ парағы (мұғалімге) • ҚР ОАМ №399 бұйрығы"
              : "OquPulse • Лист на урок (для учителя) • Приказ МП РК №399"}
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <h1 className="text-lg font-extrabold text-black">
              {formatShortGoalName(data.goal_code, uiLang, data.goal_title_ru)} ({data.goal_code})
            </h1>
            <span className="text-xs font-bold text-slate-700">
              {classLabel} • {data.total_students} {isKz ? "оқушы" : "уч."}
            </span>
          </div>
        </div>

        {/* 45-minute plan (3 steps) */}
        <div className="mt-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
            {isKz ? "1. 45 минуттық сабақ барысы" : "1. План урока (45 минут)"}
          </h2>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {data.steps.map((st) => (
              <div key={st.step_num} className="rounded border border-slate-300 p-2 text-[11px]">
                <div className="font-bold text-black">
                  {st.step_num}. {isKz ? st.title_kz : st.title_ru}
                </div>
                <div className="mt-0.5 text-slate-700 leading-snug">
                  {isKz ? st.desc_kz : st.desc_ru}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3 Groups with student names + tasks + answers */}
        <div className="mt-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
            {isKz
              ? "2. Сыныптағы 3 топ, тапсырмалар және жауаптар"
              : "2. 3 группы учеников, задания и готовые ответы"}
          </h2>
          <div className="mt-1.5 space-y-2">
            {data.groups.map((grp) => (
              <div
                key={grp.group_key}
                className="print-break-inside-avoid rounded border border-slate-300 p-2.5 text-[11px]"
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                  <span className="font-extrabold text-black">
                    {isKz ? grp.label_kz : grp.label_ru} ({grp.range_label} {isKz ? "б." : "б."})
                  </span>
                  <span className="font-bold text-slate-700">
                    {grp.count} {isKz ? "оқушы" : "уч."} ({grp.share_pct}%)
                  </span>
                </div>
                <div className="mt-1 text-slate-700">
                  <b>{isKz ? "Оқушылар:" : "Ученики:"}</b>{" "}
                  {grp.students.length > 0
                    ? grp.students
                        .map(
                          (s) =>
                            `${displayStudentLabel(s.student_id, localNames)} (${s.post_score})`
                        )
                        .join(", ")
                    : "—"}
                </div>
                <div className="mt-1 text-black">
                  <b>{isKz ? "Тапсырма:" : "Задание:"}</b>{" "}
                  {isKz ? grp.sample_task_kz : grp.sample_task_ru}
                </div>
                <div className="mt-0.5 text-slate-800">
                  <b>{isKz ? "Жауабы:" : "Ответ:"}</b>{" "}
                  {isKz ? grp.sample_answer_kz : grp.sample_answer_ru}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Extra bank tasks (A/B/C) */}
        {goalTasks.length > 0 && (
          <div className="mt-3 print-break-inside-avoid">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              {isKz
                ? "3. Қосымша бекіту тапсырмалары (A/B/C)"
                : "3. Дополнительные задания для закрепления (уровни A/B/C)"}
            </h2>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-800">
              {goalTasks.map((t) => (
                <li key={t.id}>
                  <b>[{t.modo_level}]</b> {isKz ? t.task_text_kz : t.task_text_ru}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* 2. STUDENT GROUP CARDS (cuttable cards, NO answers!) */}
      <div className="print-only-card print-target-cards hidden print:block bg-white text-black">
        <div className="mb-3 border-b border-slate-400 pb-1.5 text-xs text-slate-600">
          {isKz
            ? `Оқушыларға тарату карточкалары (жауапсыз) • ${formatShortGoalName(data.goal_code, uiLang)} (${data.goal_code}) • ${classLabel}`
            : `Раздаточные карточки для учеников (без ответов) • ${formatShortGoalName(data.goal_code, uiLang)} (${data.goal_code}) • ${classLabel}`}
        </div>

        <div className="space-y-4">
          {data.groups.map((grp, idx) => {
            const levelLabel =
              grp.group_key === "foundation"
                ? isKz
                  ? "А тобы (Базалық деңгей)"
                  : "Карточка А (Базовый уровень)"
                : grp.group_key === "borderline"
                ? isKz
                  ? "В тобы (Негізгі деңгей)"
                  : "Карточка В (Основной уровень)"
                : isKz
                ? "С тобы (Қолданбалы деңгей)"
                : "Карточка С (Прикладной уровень)";
            const extraTask = goalTasks[idx];

            return (
              <div
                key={grp.group_key}
                className="print-break-inside-avoid rounded-lg border-2 border-dashed border-slate-500 p-4"
              >
                <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                  <div className="text-sm font-extrabold text-black">{levelLabel}</div>
                  <div className="text-xs text-slate-600">
                    {isKz ? "Аты-жөні: ______________________" : "Имя, фамилия: ______________________"}
                  </div>
                </div>

                <div className="mt-2.5 text-xs text-slate-700">
                  <b>{isKz ? "Мақсат:" : "Тема:"}</b>{" "}
                  {formatShortGoalName(data.goal_code, uiLang, data.goal_title_ru)} ({data.goal_code})
                </div>

                <div className="mt-2.5 rounded border border-slate-300 bg-slate-50 p-3 text-sm font-medium text-black">
                  <b>{isKz ? "1-тапсырма." : "Задание 1."}</b>{" "}
                  {isKz ? grp.sample_task_kz : grp.sample_task_ru}
                </div>

                {extraTask && (
                  <div className="mt-2 rounded border border-slate-300 p-3 text-sm text-black">
                    <b>{isKz ? "2-тапсырма." : "Задание 2."}</b>{" "}
                    {isKz ? extraTask.task_text_kz : extraTask.task_text_ru}
                  </div>
                )}

                <div className="mt-4 space-y-3">
                  <div className="border-b border-slate-300 pt-2 text-[10px] text-slate-400">
                    {isKz ? "Шешуі:" : "Решение:"}
                  </div>
                  <div className="border-b border-slate-300 pt-4" />
                  <div className="border-b border-slate-300 pt-4" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
