import { useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Scale,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ErrorBar,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CompareEditionsResponse, GoalSummary, LangCode, TrafficLight } from "../types/api";
import { formatEdition, formatEditionShort, formatHours } from "../utils/format";

interface FairMatchArenaProps {
  comparison: CompareEditionsResponse;
  goals: GoalSummary[];
  selectedGoal: string;
  onSelectGoal: (code: string) => void;
  uiLang: LangCode;
}

function trafficBadge(light: TrafficLight, isKz: boolean) {
  if (light === "green") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
        {isKz ? "Сенімділік жоғары" : "Высокая надёжность"}
      </span>
    );
  }
  if (light === "yellow") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-amber-300">
        <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
        {isKz ? "Шектеулі сенім" : "Ограниченное доверие"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
      <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
      {isKz ? "Дерек жеткіліксіз" : "Данных недостаточно"}
    </span>
  );
}

export function FairMatchArena({
  comparison,
  goals,
  selectedGoal,
  onSelectGoal,
  uiLang,
}: FairMatchArenaProps) {
  const [mode, setMode] = useState<"naive" | "fair">("fair");
  const [showLoco, setShowLoco] = useState(false);
  const isKz = uiLang === "kz";

  const naiveChartData = comparison.naive_comparison.map((n) => ({
    name: `${formatEdition(n.textbook_edition, uiLang)}`,
    mean_post: n.mean_post,
    mastery_rate: n.mastery_rate,
    edition: n.textbook_edition,
  }));

  const fairChartData = comparison.class_metrics.map((c) => {
    const errMinus = Number((c.mean_gain - c.gain_ci_low).toFixed(2));
    const errPlus = Number((c.gain_ci_high - c.mean_gain).toFixed(2));
    return {
      name: `${c.class_name} (${formatEditionShort(c.textbook_edition, uiLang)})`,
      mean_gain: c.mean_gain,
      errorY: [Math.max(0, errMinus), Math.max(0, errPlus)],
      edition: c.textbook_edition,
      isSmall: c.is_small_sample,
      class_name: c.class_name,
    };
  });

  const mainPair = comparison.fair_match_pairs[0];
  const naiveWinnerLabel = formatEdition(comparison.naive_winner, uiLang);
  const fairWinnerLabel = formatEdition(comparison.fair_match_winner, uiLang);

  return (
    <section id="step-2" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            {isKz ? "2-қадам • Симпсон парадоксынан қорғаныс" : "Шаг 2 • Честное сравнение изданий учебников"}
          </span>
          <h2 className="mt-0.5 text-lg font-extrabold text-slate-900">
            {isKz
              ? "Оқулық басылымдары: Шикі орташа ↔ FairMatch"
              : "Арена сравнения: Наивный Excel ↔ FairMatch"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {comparison.goal_code}: {isKz ? comparison.goal_title_kz : comparison.goal_title_ru}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedGoal}
            onChange={(e) => onSelectGoal(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
          >
            {goals.map((g) => (
              <option key={g.goal_code} value={g.goal_code}>
                {g.goal_code} ({g.mastery_rate}%)
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setMode("naive")}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition ${
                mode === "naive"
                  ? "bg-rose-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {isKz ? "Шикі салыстыру (қате)" : "Наивное сравнение (ошибка)"}
            </button>
            <button
              type="button"
              onClick={() => setMode("fair")}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 transition ${
                mode === "fair"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {isKz ? "FairMatch (әділ)" : "Сопоставимые классы (FairMatch)"}
            </button>
          </div>
        </div>
      </div>

      {mode === "naive" ? (
        <div className="mt-5 space-y-4">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
            <div className="flex items-start gap-3">
              <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <h3 className="text-sm font-bold">
                  {isKz
                    ? `Әдіснамалық қате: шикі орташа бойынша ${naiveWinnerLabel} алда көрінеді!`
                    : `Методологическая ловушка: по сырому среднему кажется, что ${naiveWinnerLabel} лучше!`}
                </h3>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-rose-800">
                  {(isKz ? comparison.naive_warnings_kz : comparison.naive_warnings_ru).map(
                    (w, idx) => (
                      <li key={idx}>{w}</li>
                    )
                  )}
                </ul>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {comparison.naive_comparison.map((ed) => (
              <div
                key={ed.textbook_edition}
                className={`rounded-xl border p-4 ${
                  ed.textbook_edition === comparison.naive_winner
                    ? "border-indigo-200 bg-indigo-50/40"
                    : "border-slate-200 bg-slate-50/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {formatEdition(ed.textbook_edition, uiLang)}
                  </span>
                  <span className="font-mono-num whitespace-nowrap rounded bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                    n={ed.n} ({ed.classes_included.join(", ")})
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70">
                    <div className="text-[11px] text-slate-500">
                      {isKz ? "Қорытынды" : "Средний итог"}
                    </div>
                    <div className="font-mono-num mt-0.5 text-base font-extrabold text-slate-900">
                      {ed.mean_post}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70">
                    <div className="text-[11px] text-slate-500">
                      {isKz ? "Өсім (Δ)" : "Прирост (Δ)"}
                    </div>
                    <div className="font-mono-num mt-0.5 text-base font-extrabold text-indigo-700">
                      +{ed.mean_gain}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200/70">
                    <div className="text-[11px] text-slate-500">
                      {isKz ? "Меңгеру" : "Освоение"}
                    </div>
                    <div className="font-mono-num mt-0.5 text-base font-extrabold text-slate-900">
                      {ed.mastery_rate}%
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 text-[11px] text-slate-600">
                  {isKz ? "Тілдер:" : "Языки:"} <b>{ed.languages_included.join(" + ")}</b> •{" "}
                  {isKz ? "Кіріс:" : "Вход:"} <b className="font-mono-num">{ed.mean_pre}</b> •{" "}
                  {isKz ? "Сағат:" : "Часы:"}{" "}
                  <b>{isKz ? ed.actual_hours_range.replace(" ч", " сағ") : ed.actual_hours_range}</b>
                </div>
              </div>
            ))}

            <div className="h-56 rounded-xl border border-slate-200 bg-white p-3">
              <div className="mb-1 text-xs font-semibold text-slate-600">
                {isKz
                  ? "Шикі орташа балл (5А есебінен бұрмаланған)"
                  : "Сырой итоговый балл (искажено классом 5А)"}
              </div>
              <ResponsiveContainer width="100%" height="88%">
                <BarChart data={naiveChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(value: number) => [
                      `${value} ${isKz ? "балл" : "б."}`,
                      isKz ? "Шикі орташа" : "Средний итог",
                    ]}
                  />
                  <Bar dataKey="mean_post" radius={[6, 6, 0, 0]}>
                    {naiveChartData.map((entry) => (
                      <Cell
                        key={entry.edition}
                        fill={entry.edition === "Edition_1" ? "#6366f1" : "#94a3b8"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Simpson Reversal Banner */}
          {comparison.simpson_reversal_detected && mainPair && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <h3 className="text-sm font-extrabold text-emerald-950">
                      {isKz
                        ? `Қорытынды кері бұрылды (Симпсон парадоксы): FairMatch-те ${fairWinnerLabel} жеңді!`
                        : `Переворот вывода (Парадокс Симпсона): в FairMatch побеждает ${fairWinnerLabel}!`}
                    </h3>
                    <p className="mt-0.5 text-xs text-emerald-800">
                      {isKz ? mainPair.explanation_kz : mainPair.explanation_ru}
                    </p>
                  </div>
                </div>
                {trafficBadge(comparison.overall_traffic_light, isKz)}
              </div>
            </div>
          )}

          {/* FairMatch Pair + Chart */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              {mainPair ? (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Scale className="h-4 w-4 text-indigo-600" />
                      <span className="text-sm font-bold text-slate-900">
                        {isKz ? "Салыстырмалы жұп:" : "Сопоставимая пара:"}{" "}
                        <span className="font-mono-num text-indigo-700">
                          {mainPair.edition_1_class.class_name} vs {mainPair.edition_2_class.class_name}
                        </span>
                      </span>
                    </div>
                    {trafficBadge(mainPair.traffic_light, isKz)}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[mainPair.edition_1_class, mainPair.edition_2_class].map((cls) => {
                      const isWinner = cls.textbook_edition === mainPair.winner_edition;
                      return (
                        <div
                          key={cls.class_name}
                          className={`rounded-xl border p-3 ${
                            isWinner
                              ? "border-emerald-300 bg-white shadow-sm ring-1 ring-emerald-200"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-extrabold text-slate-900">
                              {cls.class_name} • {formatEdition(cls.textbook_edition, uiLang)}
                            </span>
                            {isWinner && (
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                {isKz ? "ЖЕҢІМПАЗ" : "ЛИДЕР"}
                              </span>
                            )}
                          </div>
                          <div className="mt-2 space-y-1 text-xs text-slate-600">
                            <div className="flex justify-between">
                              <span>{isKz ? "Тіл / Сағат / n:" : "Язык / Часы / n:"}</span>
                              <span className="font-mono-num font-semibold text-slate-900">
                                {cls.language} • {formatHours(cls.actual_hours, uiLang)} • n={cls.n}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>{isKz ? "Кіріс → Қорытынды:" : "Вход → Итог:"}</span>
                              <span className="font-mono-num font-semibold text-slate-900">
                                {cls.mean_pre} → {cls.mean_post}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>{isKz ? "Орташа өсім:" : "Прирост (Δ):"}</span>
                              <span className="font-mono-num font-bold text-indigo-700">
                                +{cls.mean_gain} [{cls.gain_ci_low}..{cls.gain_ci_high}]
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>{isKz ? "Сағат ПӘК:" : "КПД часа (Δ/ч):"}</span>
                              <span className="font-mono-num font-bold text-emerald-700">
                                +{cls.efficiency_per_hour} {isKz ? "б./сағ" : "б./ч"}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-slate-200">
                    <span className="text-slate-600">
                      {isKz ? "Бутстрап 95% СА (B=2000):" : "Bootstrap 95% ДИ разницы (B=2000):"}
                    </span>
                    <span className="font-mono-num font-bold text-emerald-700">
                      +{mainPair.diff_gain} {isKz ? "балл" : "б."} [+{mainPair.diff_gain_ci_low} .. +{mainPair.diff_gain_ci_high}] • p={mainPair.p_value.toFixed(4)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  {isKz
                    ? "Бұл мақсат бойынша бір тілде және жақын кіріс баллда жұп табылмады."
                    : "По выбранному допуску сопоставимая пара классов не найдена."}
                </div>
              )}

              {/* Isolated Classes */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {isKz
                    ? "Оқшауланған сыныптар (неге араластыруға болмайды)"
                    : "Изолированные классы (почему нельзя смешивать)"}
                </h4>
                {comparison.isolated_classes.map((iso) => (
                  <div
                    key={iso.class_name}
                    className={`rounded-xl border p-3 ${
                      iso.is_small_sample
                        ? "border-amber-300 bg-amber-50/70"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-sm font-extrabold text-slate-900">
                          {iso.class_name}
                        </span>
                        <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                          {iso.language} • {formatEdition(iso.textbook_edition, uiLang)}
                        </span>
                        {iso.is_small_sample && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-950">
                            <AlertTriangle className="h-3 w-3" />
                            {isKz ? `Аз таңдама (n=${iso.n} < 15)` : `Малая выборка (n=${iso.n} < 15)`}
                          </span>
                        )}
                        {iso.reason_codes.includes("unequal_hours") && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                            <Clock className="h-3 w-3" />
                            {formatHours(iso.actual_hours, uiLang)}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-slate-700">
                        {iso.mean_pre} → {iso.mean_post} (Δ={iso.mean_gain > 0 ? `+${iso.mean_gain}` : iso.mean_gain})
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700">
                      {isKz ? iso.reason_kz : iso.reason_ru}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: ErrorBar Chart & Language Strata Trust */}
            <div className="space-y-4 lg:col-span-6">
              <div className="h-72 rounded-xl border border-slate-200 bg-white p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    {isKz
                      ? "Сыныптар бойынша өсім (Δ) және 95% сенім аралығы"
                      : "Прирост по классам (Δ балла) с 95% Bootstrap ДИ"}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {isKz ? "Қызғылт сары = аз таңдама" : "Янтарный = малая выборка"}
                  </span>
                </div>
                <ResponsiveContainer width="100%" height="88%">
                  <BarChart data={fairChartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(value: number) => [
                        `+${value} ${isKz ? "балл" : "б."}`,
                        isKz ? "Орташа өсім (Δ)" : "Средний прирост (Δ)",
                      ]}
                    />
                    <Bar dataKey="mean_gain" radius={[6, 6, 0, 0]}>
                      <ErrorBar dataKey="errorY" width={5} strokeWidth={2} stroke="#0f172a" />
                      {fairChartData.map((entry) => (
                        <Cell
                          key={entry.class_name}
                          fill={
                            entry.isSmall
                              ? "#f59e0b"
                              : entry.edition === "Edition_2"
                              ? "#10b981"
                              : "#6366f1"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Language Strata Traffic Lights */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {comparison.language_strata.map((st) => (
                  <div key={st.language} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-extrabold text-slate-800">
                        {isKz ? `${st.language} тілдік стратасы` : `Языковая страта ${st.language}`}
                      </span>
                      {trafficBadge(st.traffic_light, isKz)}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600">
                      {isKz ? st.summary_kz : st.summary_ru}
                    </p>
                  </div>
                ))}
              </div>

              {/* Stress-test Toggle */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowLoco((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  {showLoco
                    ? isKz
                      ? "Leave-One-Class-Out стресс-тестін жасыру"
                      : "Скрыть стресс-тест вывода (Leave-One-Class-Out)"
                    : isKz
                    ? "Қорытындының тұрақтылығын тексеру (Leave-One-Class-Out)"
                    : "Стресс-тест вывода (Leave-One-Class-Out)"}
                </button>

                {showLoco && (
                  <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-3 py-2">{isKz ? "Алынған сынып" : "Исключён класс"}</th>
                          <th className="px-3 py-2">FairMatch</th>
                          <th className="px-3 py-2">{isKz ? "Δ (95% СА)" : "Δ (95% ДИ)"}</th>
                          <th className="px-3 py-2">{isKz ? "Тұрақтылық" : "Устойчивость"}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {comparison.loco_stress_test.map((row) => (
                          <tr key={row.dropped_class}>
                            <td className="font-mono-num whitespace-nowrap px-3 py-2 font-bold text-slate-800">
                              -{row.dropped_class} (n={row.remaining_n})
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 font-semibold">
                              {row.fair_match_winner ? formatEdition(row.fair_match_winner, uiLang) : "—"}
                            </td>
                            <td className="font-mono-num whitespace-nowrap px-3 py-2">
                              {row.diff_gain !== null
                                ? `${row.diff_gain > 0 ? "+" : ""}${row.diff_gain} [${row.ci_low}..${row.ci_high}]`
                                : "—"}
                            </td>
                            <td className="px-3 py-2">
                              {row.verdict_stable ? (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  {isKz ? "Тұрақты" : "Устойчив"}
                                </span>
                              ) : (
                                <span className="text-slate-500">
                                  {isKz ? row.note_kz : row.note_ru}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
