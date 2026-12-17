import { useCallback, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import {
  fetchCompareEditions,
  fetchOverview,
  generateMethodologistPack,
  postRebalance,
} from "./api/client";
import { CsvInspectorModal } from "./components/CsvInspectorModal";
import { FairMatchArena } from "./components/FairMatchArena";
import { GoalRadarGrid } from "./components/GoalRadarGrid";
import { HeaderBar } from "./components/HeaderBar";
import { KtpRebalancer } from "./components/KtpRebalancer";
import { MethodologistMemo } from "./components/MethodologistMemo";
import { TaskMapperDrawer } from "./components/TaskMapperDrawer";
import type {
  CompareEditionsResponse,
  LangCode,
  MethodologistPackResponse,
  OverviewResponse,
  RebalanceResponse,
} from "./types/api";

export function App() {
  const [uiLang, setUiLang] = useState<LangCode>("ru");
  const [threshold, setThreshold] = useState<number>(60);
  const [selectedGoal, setSelectedGoal] = useState<string>("5.1.2.16");
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [datasetVersion, setDatasetVersion] = useState<number>(0);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [comparison, setComparison] = useState<CompareEditionsResponse | null>(null);
  const [rebalance, setRebalance] = useState<RebalanceResponse | null>(null);
  const [isOptimized, setIsOptimized] = useState<boolean>(false);
  const [memoPack, setMemoPack] = useState<MethodologistPackResponse | null>(null);

  const [tasksOpen, setTasksOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [rebalanceLoading, setRebalanceLoading] = useState(false);
  const [memoLoading, setMemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMainData = useCallback(async () => {
    try {
      setError(null);
      const [ov, cmp, reb] = await Promise.all([
        fetchOverview(threshold),
        fetchCompareEditions(selectedGoal, 5.0, threshold),
        postRebalance({
          donor_goal: "5.1.2.17",
          target_goal: "5.1.2.16",
          hours_delta: isOptimized ? 1 : 0,
          threshold,
        }),
      ]);
      setOverview(ov);
      setComparison(cmp);
      setRebalance(reb);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки данных с сервера FastAPI");
    }
  }, [threshold, selectedGoal, isOptimized, datasetVersion]);

  useEffect(() => {
    loadMainData();
  }, [loadMainData]);

  function handleJumpStep(step: 1 | 2 | 3) {
    setActiveStep(step);
    const el = document.getElementById(`step-${step}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleJumpToCompare(code: string) {
    setSelectedGoal(code);
    handleJumpStep(2);
  }

  async function handleAutoOptimize() {
    setRebalanceLoading(true);
    try {
      const reb = await postRebalance({
        donor_goal: "5.1.2.17",
        target_goal: "5.1.2.16",
        hours_delta: 1,
        threshold,
      });
      setRebalance(reb);
      setIsOptimized(true);
      setMemoPack(null);
    } finally {
      setRebalanceLoading(false);
    }
  }

  async function handleResetRebalance() {
    setRebalanceLoading(true);
    try {
      const reb = await postRebalance({
        donor_goal: "5.1.2.17",
        target_goal: "5.1.2.16",
        hours_delta: 0,
        threshold,
      });
      setRebalance(reb);
      setIsOptimized(false);
      setMemoPack(null);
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
      // Borrow 1 hour from donor (prefer 5.1.2.17, otherwise highest available non-target goal)
      const candidates = rebalance.goals_plan
        .filter((g) => g.goal_code !== goalCode && g.hours_after > 0)
        .sort((a, b) => (a.goal_code === "5.1.2.17" ? -1 : b.hours_after - a.hours_after));
      if (candidates.length === 0) return;
      allocations[goalCode] += 1;
      allocations[candidates[0].goal_code] -= 1;
    } else {
      if (allocations[goalCode] <= 0) return;
      // Return 1 hour to focus goal 5.1.2.16 (or next lowest-mastery goal)
      const receiver =
        goalCode !== "5.1.2.16" && allocations["5.1.2.16"] !== undefined
          ? "5.1.2.16"
          : rebalance.goals_plan.find((g) => g.goal_code !== goalCode)?.goal_code;
      if (!receiver) return;
      allocations[goalCode] -= 1;
      allocations[receiver] += 1;
    }

    setRebalanceLoading(true);
    try {
      const reb = await postRebalance({
        custom_allocations: allocations,
        threshold,
      });
      setRebalance(reb);
      setIsOptimized(
        reb.goals_plan.some((g) => g.hours_diff !== 0)
      );
      setMemoPack(null);
    } finally {
      setRebalanceLoading(false);
    }
  }

  async function handleGenerateMemo(lang: LangCode) {
    setUiLang(lang);
    setMemoLoading(true);
    try {
      const pack = await generateMethodologistPack({
        lang,
        donor_goal: rebalance?.donor_goal ?? "5.1.2.17",
        target_goal: rebalance?.target_goal ?? "5.1.2.16",
        hours_delta: 1,
        threshold,
        baseline_tol: 5.0,
      });
      setMemoPack(pack);
    } finally {
      setMemoLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <HeaderBar
        uiLang={uiLang}
        onLangChange={setUiLang}
        threshold={threshold}
        onThresholdChange={setThreshold}
        datasetSource={overview?.dataset_source ?? "synthetic_modo_5grade.csv"}
        totalStudents={overview?.total_students ?? 92}
        onOpenTasks={() => setTasksOpen(true)}
        onOpenCsv={() => setCsvOpen(true)}
        activeStep={activeStep}
        onJumpStep={handleJumpStep}
      />

      <main className="mx-auto mt-6 max-w-7xl space-y-6 px-4 sm:px-6">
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

        {overview && (
          <GoalRadarGrid
            overview={overview}
            uiLang={uiLang}
            selectedGoal={selectedGoal}
            onSelectGoal={setSelectedGoal}
            onJumpToCompare={handleJumpToCompare}
          />
        )}

        {overview && comparison && (
          <FairMatchArena
            comparison={comparison}
            goals={overview.goals}
            selectedGoal={selectedGoal}
            onSelectGoal={setSelectedGoal}
            uiLang={uiLang}
          />
        )}

        {rebalance && (
          <KtpRebalancer
            rebalance={rebalance}
            uiLang={uiLang}
            isOptimized={isOptimized}
            onAutoOptimize={handleAutoOptimize}
            onReset={handleResetRebalance}
            onAdjustHour={handleAdjustHour}
            loading={rebalanceLoading}
          />
        )}

        <MethodologistMemo
          pack={memoPack}
          lang={uiLang}
          loading={memoLoading}
          onGenerate={handleGenerateMemo}
        />
      </main>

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
          setDatasetVersion((v) => v + 1);
        }}
      />
    </div>
  );
}

export default App;
