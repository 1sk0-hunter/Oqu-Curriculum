import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight } from "lucide-react";
import {
  fetchCompareEditions,
  fetchOverview,
  fetchSampleTasks,
  fetchTeachingGroups,
  generateMethodologistPack,
  postRebalance,
} from "./api/client";
import { CsvInspectorModal } from "./components/CsvInspectorModal";
import { FairMatchArena } from "./components/FairMatchArena";
import { GoalRadarGrid } from "./components/GoalRadarGrid";
import { HeaderBar } from "./components/HeaderBar";
import { KtpRebalancer } from "./components/KtpRebalancer";
import { LocalNamesModal } from "./components/LocalNamesModal";
import { MethodologistMemo } from "./components/MethodologistMemo";
import { MondayDecisionHub, type AppView } from "./components/MondayDecisionHub";
import { DashboardSkeleton } from "./components/Skeletons";
import { TaskMapperDrawer } from "./components/TaskMapperDrawer";
import { TeachingGroupsCard } from "./components/TeachingGroupsCard";
import {
  loadLocalNames,
  saveLocalNames,
  type LocalNameMap,
} from "./utils/localNames";
import type {
  CompareEditionsResponse,
  LangCode,
  MethodologistPackResponse,
  OverviewResponse,
  RebalanceResponse,
  TaskItem,
  TeachingGroupsResponse,
} from "./types/api";

export function App() {
  const [uiLang, setUiLang] = useState<LangCode>("ru");
  const [memoLang, setMemoLang] = useState<LangCode>("ru");
  const [threshold, setThreshold] = useState<number>(60);
  const [debouncedThreshold, setDebouncedThreshold] = useState<number>(60);
  const [selectedGoal, setSelectedGoal] = useState<string>("5.1.2.16");
  const [editionPair, setEditionPair] = useState<[string, string] | null>(null);
  const [customAllocations, setCustomAllocations] = useState<Record<string, number> | null>(null);
  const [teachingClassFilter, setTeachingClassFilter] = useState<string>("");
  const [activeView, setActiveView] = useState<AppView>("home");
  const [datasetVersion, setDatasetVersion] = useState<number>(0);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [comparison, setComparison] = useState<CompareEditionsResponse | null>(null);
  const [rebalance, setRebalance] = useState<RebalanceResponse | null>(null);
  const [teachingGroups, setTeachingGroups] = useState<TeachingGroupsResponse | null>(null);
  const [isOptimized, setIsOptimized] = useState<boolean>(true);
  const [memoPack, setMemoPack] = useState<MethodologistPackResponse | null>(null);

  const [tasksOpen, setTasksOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [localNamesOpen, setLocalNamesOpen] = useState(false);
  const [localNames, setLocalNames] = useState<LocalNameMap>(() => loadLocalNames());
  const [rebalanceLoading, setRebalanceLoading] = useState(false);
  const [memoLoading, setMemoLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedThreshold(threshold), 180);
    return () => clearTimeout(timer);
  }, [threshold]);

  useEffect(() => {
    fetchSampleTasks().then(setTasks).catch(() => {});
  }, []);

  const loadMainData = useCallback(async () => {
    setDataLoading(true);
    try {
      setError(null);
      const ov = await fetchOverview(debouncedThreshold);
      const rebalancePayload = customAllocations
        ? { custom_allocations: customAllocations, threshold: debouncedThreshold }
        : {
            donor_goal: ov.recommended_donor_goal,
            target_goal: ov.recommended_target_goal,
            hours_delta: isOptimized ? 1 : 0,
            threshold: debouncedThreshold,
          };
      const cmp = await fetchCompareEditions(
        selectedGoal,
        5.0,
        debouncedThreshold,
        editionPair?.[0],
        editionPair?.[1]
      );
      const reb = await postRebalance(rebalancePayload);
      const lessonGoal = reb.target_goal || selectedGoal;
      const tg = await fetchTeachingGroups(
        lessonGoal,
        debouncedThreshold,
        teachingClassFilter || undefined
      );
      setOverview(ov);
      setComparison(cmp);
      setRebalance(reb);
      setTeachingGroups(tg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки данных с сервера FastAPI");
    } finally {
      setDataLoading(false);
    }
  }, [
    debouncedThreshold,
    selectedGoal,
    editionPair,
    customAllocations,
    teachingClassFilter,
    isOptimized,
    datasetVersion,
  ]);

  useEffect(() => {
    loadMainData();
  }, [loadMainData]);

  function handleNavigate(view: AppView) {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (view === "memo" && !memoPack && !memoLoading) {
      void handleGenerateMemo(memoLang);
    }
  }

  function handleOpenLessonForClass(cls: string) {
    setTeachingClassFilter(cls);
    setActiveView("plan");
    window.setTimeout(() => {
      const el = document.getElementById("teaching-groups-card");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 120);
  }

  function handleJumpToCompare(code: string) {
    setSelectedGoal(code);
    handleNavigate("textbooks");
  }

  async function handleAutoOptimize() {
    setRebalanceLoading(true);
    try {
      setCustomAllocations(null);
      setMemoPack(null);
      const reb = await postRebalance({
        donor_goal: overview?.recommended_donor_goal,
        target_goal: overview?.recommended_target_goal,
        hours_delta: 1,
        threshold: debouncedThreshold,
      });
      setRebalance(reb);
      setIsOptimized(true);
    } finally {
      setRebalanceLoading(false);
    }
  }

  async function handleResetRebalance() {
    setRebalanceLoading(true);
    try {
      setCustomAllocations(null);
      setMemoPack(null);
      const reb = await postRebalance({
        donor_goal: overview?.recommended_donor_goal,
        target_goal: overview?.recommended_target_goal,
        hours_delta: 0,
        threshold: debouncedThreshold,
      });
      setRebalance(reb);
      setIsOptimized(false);
    } finally {
      setRebalanceLoading(false);
    }
  }

  async function handleAdjustHour(goalCode: string, delta: number) {
    if (!rebalance) return;
    const allocations: Record<string, number> = {};
    for (const g of rebalance.goals_plan) {
      allocations[g.goal_code] = g.hours_after;
    }

    if (delta > 0) {
      const recDonor = overview?.recommended_donor_goal ?? rebalance.donor_goal;
      const candidates = rebalance.goals_plan
        .filter((g) => g.goal_code !== goalCode && g.hours_after > 0)
        .sort((a, b) => (a.goal_code === recDonor ? -1 : b.hours_after - a.hours_after));
      if (candidates.length === 0) return;
      allocations[goalCode] += 1;
      allocations[candidates[0].goal_code] -= 1;
    } else {
      if (allocations[goalCode] <= 0) return;
      const recTarget = overview?.recommended_target_goal ?? rebalance.target_goal;
      const receiver =
        goalCode !== recTarget && allocations[recTarget] !== undefined
          ? recTarget
          : rebalance.goals_plan.find((g) => g.goal_code !== goalCode)?.goal_code;
      if (!receiver) return;
      allocations[goalCode] -= 1;
      allocations[receiver] += 1;
    }

    setRebalanceLoading(true);
    try {
      setCustomAllocations(allocations);
      setMemoPack(null);
      const reb = await postRebalance({
        custom_allocations: allocations,
        threshold: debouncedThreshold,
      });
      setRebalance(reb);
      setIsOptimized(reb.goals_plan.some((g) => g.hours_diff !== 0));
    } finally {
      setRebalanceLoading(false);
    }
  }

  async function handleGenerateMemo(lang: LangCode) {
    setMemoLang(lang);
    setMemoLoading(true);
    try {
      const targetCode = rebalance?.target_goal ?? "5.1.2.16";
      const targetRow = rebalance?.goals_plan.find((g) => g.goal_code === targetCode);
      const activeDelta = Math.max(targetRow?.hours_diff ?? 1, 1);
      const pack = await generateMethodologistPack({
        lang,
        donor_goal: rebalance?.donor_goal ?? "5.1.2.17",
        target_goal: targetCode,
        hours_delta: activeDelta,
        custom_allocations: customAllocations ?? undefined,
        threshold: debouncedThreshold,
        baseline_tol: 5.0,
      });
      setMemoPack(pack);
    } finally {
      setMemoLoading(false);
    }
  }

  function handleMemoLangChange(lang: LangCode) {
    setMemoLang(lang);
    if (memoPack) {
      handleGenerateMemo(lang);
    }
  }

  return (
    <div className="min-h-screen bg-canvas pb-20">
      <HeaderBar
        uiLang={uiLang}
        onLangChange={setUiLang}
        threshold={threshold}
        onThresholdChange={setThreshold}
        datasetSource={overview?.dataset_source ?? "synthetic_modo_5grade.csv"}
        totalStudents={overview?.total_students ?? 92}
        onOpenTasks={() => setTasksOpen(true)}
        onOpenCsv={() => setCsvOpen(true)}
        activeView={activeView}
        onNavigate={handleNavigate}
      />

      <main className="mx-auto mt-6 max-w-6xl space-y-6 px-4 sm:px-6">
        {error && (
          <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <div>{error}</div>
              <div className="text-xs text-rose-600">
                Убедитесь, что FastAPI-бэкенд запущен на порту 8000.
              </div>
            </div>
          </div>
        )}

        {activeView !== "home" && (
          <div className="no-print">
            <button
              type="button"
              onClick={() => handleNavigate("home")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-brand-700" />
              {uiLang === "kz"
                ? "Дүйсенбіге арналған шешімге оралу"
                : "К решению на понедельник"}
            </button>
          </div>
        )}

        {!overview && !error && <DashboardSkeleton />}

        <div className={`space-y-6 transition-opacity duration-200 ${dataLoading && overview ? "opacity-75" : "opacity-100"}`}>
        {activeView === "home" && overview && (
          <MondayDecisionHub
            overview={overview}
            comparison={comparison}
            rebalance={rebalance}
            teachingGroups={teachingGroups}
            uiLang={uiLang}
            localNames={localNames}
            selectedClassFilter={teachingClassFilter}
            onClearClassFilter={() => setTeachingClassFilter("")}
            onNavigate={handleNavigate}
            onOpenCsv={() => setCsvOpen(true)}
            onOpenLocalNames={() => setLocalNamesOpen(true)}
            onSelectClassForLesson={handleOpenLessonForClass}
          />
        )}

        {activeView === "gaps" && overview && (
          <GoalRadarGrid
            overview={overview}
            tasks={tasks}
            uiLang={uiLang}
            selectedGoal={selectedGoal}
            onSelectGoal={setSelectedGoal}
            onJumpToCompare={handleJumpToCompare}
            onOpenTasks={() => setTasksOpen(true)}
          />
        )}

        {activeView === "textbooks" && overview && comparison && (
          <FairMatchArena
            comparison={comparison}
            goals={overview.goals}
            selectedGoal={selectedGoal}
            onSelectGoal={setSelectedGoal}
            onSelectEditions={(edA, edB) => setEditionPair([edA, edB])}
            uiLang={uiLang}
          />
        )}

        {activeView === "plan" && rebalance && (
          <>
            <KtpRebalancer
              rebalance={rebalance}
              uiLang={uiLang}
              isOptimized={isOptimized}
              hasCustomAllocations={Boolean(customAllocations)}
              onAutoOptimize={handleAutoOptimize}
              onReset={handleResetRebalance}
              onAdjustHour={handleAdjustHour}
              loading={rebalanceLoading}
            />
            {teachingGroups && (
              <TeachingGroupsCard
                data={teachingGroups}
                tasks={tasks}
                uiLang={uiLang}
                selectedClass={teachingClassFilter}
                onSelectClass={setTeachingClassFilter}
                localNames={localNames}
                onOpenLocalNames={() => setLocalNamesOpen(true)}
              />
            )}
          </>
        )}

        {activeView === "memo" && (
          <MethodologistMemo
            pack={memoPack}
            uiLang={uiLang}
            memoLang={memoLang}
            loading={memoLoading}
            onMemoLangChange={handleMemoLangChange}
            onGenerate={handleGenerateMemo}
          />
        )}
        </div>

        {/* Secondary View Bottom Navigation */}
        {activeView !== "home" && (
          <div className="no-print flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => handleNavigate("home")}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              {uiLang === "kz" ? "Басты бетке" : "К решению на понедельник"}
            </button>

            {activeView !== "memo" && (
              <button
                type="button"
                onClick={() =>
                  handleNavigate(
                    activeView === "gaps"
                      ? "textbooks"
                      : activeView === "textbooks"
                      ? "plan"
                      : "memo"
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-800"
              >
                {activeView === "gaps"
                  ? uiLang === "kz"
                    ? "Келесі: Оқулықтарды салыстыру"
                    : "Далее: Сравнить учебники"
                  : activeView === "textbooks"
                  ? uiLang === "kz"
                    ? "Келесі: Сағаттар мен сабақ"
                    : "Далее: Часы КТП и урок"
                  : uiLang === "kz"
                  ? "Келесі: Педкеңес жазбасы"
                  : "Далее: Записка для педсовета"}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </main>

      <footer className="no-print mx-auto mt-10 max-w-6xl border-t border-slate-200 px-4 pt-5 text-xs text-slate-500 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {uiLang === "kz"
              ? "Дереккөздер: "
              : "Нормативные источники: "}
            <a
              href="https://adilet.zan.kz/rus/docs/V2200029767"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-brand-700 underline-offset-2 hover:underline"
            >
              {uiLang === "kz"
                ? "ҚР ОАМ № 399 бұйрығы (Әділет)"
                : "Приказ МП РК № 399 (ИПС «Әділет»)"}
            </a>
            {" • "}
            <span>
              {uiLang === "kz"
                ? "ББЖМ-2024 талдамалық есебі (ҚР ОАМ / А. Байтұрсынұлы атындағы «Талдау» ҰБТЗО, «Математикалық сауаттылық» бөлімі)"
                : "Аналитический отчёт МОДО-2024 (МП РК / НЦОИ «Талдау» им. А. Байтурсынова, разд. «Математическая грамотность»)"}
            </span>
          </span>
          <span className="font-medium text-slate-400">OquPulse • EdTech Case 02</span>
        </div>
      </footer>

      <TaskMapperDrawer
        open={tasksOpen}
        onClose={() => setTasksOpen(false)}
        uiLang={uiLang}
      />

      <CsvInspectorModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        uiLang={uiLang}
        onDatasetChanged={() => {
          setMemoPack(null);
          setEditionPair(null);
          setCustomAllocations(null);
          setTeachingClassFilter("");
          setDatasetVersion((v) => v + 1);
        }}
      />

      <LocalNamesModal
        open={localNamesOpen}
        onClose={() => setLocalNamesOpen(false)}
        uiLang={uiLang}
        localNames={localNames}
        knownStudentIds={
          teachingGroups
            ? teachingGroups.groups.flatMap((g) => g.students.map((s) => s.student_id))
            : []
        }
        onSave={(map) => {
          setLocalNames(map);
          saveLocalNames(map);
        }}
      />
    </div>
  );
}

export default App;
