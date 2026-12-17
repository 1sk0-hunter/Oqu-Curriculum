"""Deterministic statistical engine for OquPulse (0% LLM in all calculations)."""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats
from scipy.optimize import linear_sum_assignment

from app.config import (
    BOOTSTRAP_ITERATIONS,
    BOOTSTRAP_SEED,
    DEFAULT_BASELINE_TOLERANCE,
    DEFAULT_MASTERY_THRESHOLD,
    SMALL_SAMPLE_THRESHOLD,
)
from app.schemas import (
    ClassComparisonMetric,
    ClassGoalMetric,
    CompareEditionsResponse,
    FairMatchPair,
    GoalSummary,
    IsolatedClass,
    LanguageStratumTrust,
    LocoStressRow,
    NaiveEditionSummary,
    NormativeSources,
    OverviewResponse,
    StatusColor,
    TrafficLight,
)


def _bootstrap_mean_ci(
    values: np.ndarray,
    b_iters: int = BOOTSTRAP_ITERATIONS,
    seed: int = BOOTSTRAP_SEED,
    scale: float = 1.0,
) -> tuple[float, float]:
    if len(values) == 0:
        return 0.0, 0.0
    if len(values) == 1:
        val = float(values[0] * scale)
        return round(val, 1), round(val, 1)
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(values), size=(b_iters, len(values)))
    means = values[idx].mean(axis=1) * scale
    return round(float(np.percentile(means, 2.5)), 1), round(float(np.percentile(means, 97.5)), 1)


def _bootstrap_diff_ci(
    values_b: np.ndarray,
    values_a: np.ndarray,
    b_iters: int = BOOTSTRAP_ITERATIONS,
    seed: int = BOOTSTRAP_SEED,
) -> tuple[float, float]:
    if len(values_b) == 0 or len(values_a) == 0:
        return 0.0, 0.0
    rng = np.random.default_rng(seed)
    idx_b = rng.integers(0, len(values_b), size=(b_iters, len(values_b)))
    idx_a = rng.integers(0, len(values_a), size=(b_iters, len(values_a)))
    diffs = values_b[idx_b].mean(axis=1) - values_a[idx_a].mean(axis=1)
    return round(float(np.percentile(diffs, 2.5)), 2), round(float(np.percentile(diffs, 97.5)), 2)


def classify_mastery_status(mastery_rate: float) -> StatusColor:
    if mastery_rate < 55.0:
        return "critical"
    if mastery_rate < 75.0:
        return "warning"
    return "strong"


def _goal_lookup(meta: dict) -> dict[str, dict]:
    return {g["code"]: g for g in meta.get("goals", [])}


def compute_overview(
    df: pd.DataFrame,
    meta: dict,
    source_name: str,
    threshold: float = DEFAULT_MASTERY_THRESHOLD,
) -> OverviewResponse:
    goals_meta = meta.get("goals", [])
    goals_by_code = _goal_lookup(meta)
    ordered_codes = [g["code"] for g in goals_meta]
    for code in sorted(df["goal_code"].unique()):
        if code not in goals_by_code:
            ordered_codes.append(code)

    raw_summaries: dict[str, GoalSummary] = {}
    total_review_hours = 0

    for code in ordered_codes:
        g_df = df[df["goal_code"] == code]
        if g_df.empty:
            continue
        g_info = goals_by_code.get(
            code,
            {
                "code": code,
                "title_ru": f"Цель {code}",
                "title_kz": f"{code} мақсаты",
                "review_hours_default": int(g_df["review_hours_plan"].iloc[0]),
                "prerequisites": [],
                "unlocks": [],
            },
        )
        passed = (g_df["post_score"].to_numpy() >= threshold).astype(float)
        mastery_rate = round(float(passed.mean() * 100.0), 1)
        ci_low, ci_high = _bootstrap_mean_ci(passed, scale=100.0)
        mastered_count = int(passed.sum())
        sample_size = int(len(g_df))
        mean_pre = round(float(g_df["pre_score"].mean()), 1)
        mean_post = round(float(g_df["post_score"].mean()), 1)
        mean_gain = round(float((g_df["post_score"] - g_df["pre_score"]).mean()), 1)
        rev_hours = int(g_df["review_hours_plan"].iloc[0])
        total_review_hours += rev_hours

        class_breakdown: list[ClassGoalMetric] = []
        for cls_name, c_df in g_df.groupby("class_name", sort=False):
            c_passed = c_df["post_score"].to_numpy() >= threshold
            c_n = int(len(c_df))
            class_breakdown.append(
                ClassGoalMetric(
                    class_name=str(cls_name),
                    language=str(c_df["language"].iloc[0]),
                    textbook_edition=str(c_df["textbook_edition"].iloc[0]),
                    n=c_n,
                    actual_hours=int(c_df["actual_hours"].iloc[0]),
                    mean_pre=round(float(c_df["pre_score"].mean()), 1),
                    mean_post=round(float(c_df["post_score"].mean()), 1),
                    mean_gain=round(float((c_df["post_score"] - c_df["pre_score"]).mean()), 1),
                    mastery_rate=round(float(c_passed.mean() * 100.0), 1),
                    mastered_count=int(c_passed.sum()),
                    is_small_sample=c_n < SMALL_SAMPLE_THRESHOLD,
                )
            )

        raw_summaries[code] = GoalSummary(
            goal_code=code,
            title_ru=g_info["title_ru"],
            title_kz=g_info["title_kz"],
            mastery_rate=mastery_rate,
            ci_low=ci_low,
            ci_high=ci_high,
            mastered_count=mastered_count,
            sample_size=sample_size,
            mean_pre=mean_pre,
            mean_post=mean_post,
            mean_gain=mean_gain,
            review_hours_plan=rev_hours,
            status=classify_mastery_status(mastery_rate),
            is_defense_focus=bool(g_info.get("is_defense_focus", False)),
            is_donor_candidate=bool(g_info.get("is_donor_candidate", False)),
            prerequisites=list(g_info.get("prerequisites", [])),
            unlocks=list(g_info.get("unlocks", [])),
            at_risk_due_to_prereq=False,
            class_breakdown=class_breakdown,
        )

    # Mark goals whose prerequisite is in critical zone ("domino effect")
    goals_list: list[GoalSummary] = []
    for code in ordered_codes:
        if code not in raw_summaries:
            continue
        summary = raw_summaries[code]
        has_critical_prereq = any(
            raw_summaries.get(p_code) is not None and raw_summaries[p_code].status == "critical"
            for p_code in summary.prerequisites
        )
        summary.at_risk_due_to_prereq = has_critical_prereq
        goals_list.append(summary)

    # Data-driven selection of target (lowest mastery) and donor (highest mastery with hour reserve)
    rec_target = min(goals_list, key=lambda g: (g.mastery_rate, g.goal_code)).goal_code if goals_list else ""
    donor_candidates = [g for g in goals_list if g.goal_code != rec_target and g.review_hours_plan >= 2 and g.mastery_rate >= 75.0]
    if not donor_candidates:
        donor_candidates = [g for g in goals_list if g.goal_code != rec_target and g.review_hours_plan >= 1]
    rec_donor = (
        max(donor_candidates, key=lambda g: (g.mastery_rate, g.review_hours_plan)).goal_code
        if donor_candidates
        else rec_target
    )
    for g in goals_list:
        g.is_donor_candidate = g.goal_code == rec_donor

    classes_summary: list[dict] = []
    for cls_name, c_df in df.groupby("class_name", sort=False):
        n_students = int(c_df["student_id"].nunique())
        classes_summary.append(
            {
                "class_name": str(cls_name),
                "language": str(c_df["language"].iloc[0]),
                "textbook_edition": str(c_df["textbook_edition"].iloc[0]),
                "n": n_students,
                "is_small_sample": n_students < SMALL_SAMPLE_THRESHOLD,
            }
        )

    return OverviewResponse(
        dataset_source=source_name,
        total_students=int(df["student_id"].nunique()),
        total_rows=int(len(df)),
        total_classes=len(classes_summary),
        classes_summary=classes_summary,
        threshold=threshold,
        total_review_hours=total_review_hours,
        subject_ru=meta["subject_ru"],
        subject_kz=meta["subject_kz"],
        weekly_hours_grade5=int(meta["weekly_hours_grade5"]),
        annual_hours_grade5=int(meta["annual_hours_grade5"]),
        recommended_target_goal=rec_target,
        recommended_donor_goal=rec_donor,
        normative_sources=NormativeSources(**meta["normative_sources"]),
        goals=goals_list,
    )


def _build_class_metrics(g_df: pd.DataFrame, threshold: float) -> list[ClassComparisonMetric]:
    metrics: list[ClassComparisonMetric] = []
    for cls_name, c_df in g_df.groupby("class_name", sort=False):
        gains = (c_df["post_score"] - c_df["pre_score"]).to_numpy()
        gain_ci_low, gain_ci_high = _bootstrap_mean_ci(gains)
        n = int(len(c_df))
        actual_hours = int(c_df["actual_hours"].iloc[0])
        mean_gain = float(gains.mean())
        metrics.append(
            ClassComparisonMetric(
                class_name=str(cls_name),
                language=str(c_df["language"].iloc[0]),
                textbook_edition=str(c_df["textbook_edition"].iloc[0]),
                n=n,
                actual_hours=actual_hours,
                mean_pre=round(float(c_df["pre_score"].mean()), 1),
                mean_post=round(float(c_df["post_score"].mean()), 1),
                mean_gain=round(mean_gain, 2),
                gain_ci_low=gain_ci_low,
                gain_ci_high=gain_ci_high,
                efficiency_per_hour=round(mean_gain / max(actual_hours, 1), 2),
                mastery_rate=round(float((c_df["post_score"] >= threshold).mean() * 100.0), 1),
                is_small_sample=n < SMALL_SAMPLE_THRESHOLD,
            )
        )
    return metrics


def _display_edition(edition: str | None, lang: str) -> str:
    if edition == "Edition_1":
        return "1-басылым" if lang == "kz" else "Издание 1"
    if edition == "Edition_2":
        return "2-басылым" if lang == "kz" else "Издание 2"
    return str(edition or "—")


def _compute_pairs_and_winner(
    g_df: pd.DataFrame,
    class_metrics: list[ClassComparisonMetric],
    baseline_tol: float,
    edition_a: str | None = None,
    edition_b: str | None = None,
    strict_editions: bool = True,
) -> tuple[list[FairMatchPair], str | None, str | None, set[str], list[str], list[str]]:
    editions = sorted({m.textbook_edition for m in class_metrics})
    if len(editions) < 2:
        return [], None, None, set(), [], editions

    if edition_a and edition_b and edition_a != edition_b:
        if edition_a not in editions or edition_b not in editions:
            if strict_editions:
                raise ValueError(
                    f"Selected editions ({edition_a}, {edition_b}) must exist in dataset editions: {', '.join(editions)}."
                )
            return [], None, None, set(), [], [edition_a, edition_b]
        ed_a, ed_b = edition_a, edition_b
    else:
        ed_a, ed_b = editions[0], editions[1]

    selected_editions = [ed_a, ed_b]
    extra_editions = [e for e in editions if e not in (ed_a, ed_b)]
    ed1_all = [m for m in class_metrics if m.textbook_edition == ed_a]
    ed2_all = [m for m in class_metrics if m.textbook_edition == ed_b]

    # Optimal 1-to-1 matching via Hungarian Algorithm (scipy.optimize.linear_sum_assignment)
    # performed independently within each language stratum to minimize total baseline_diff.
    selected_class_pairs: list[tuple[ClassComparisonMetric, ClassComparisonMetric, float]] = []
    languages = sorted({m.language for m in class_metrics})
    infeasible = 1e6

    for lang_val in languages:
        ed1_lang = sorted([m for m in ed1_all if m.language == lang_val], key=lambda x: x.class_name)
        ed2_lang = sorted([m for m in ed2_all if m.language == lang_val], key=lambda x: x.class_name)
        if not ed1_lang or not ed2_lang:
            continue

        cost = np.full((len(ed1_lang), len(ed2_lang)), infeasible, dtype=float)
        for i, c1 in enumerate(ed1_lang):
            for j, c2 in enumerate(ed2_lang):
                b_diff = abs(c1.mean_pre - c2.mean_pre)
                if b_diff <= baseline_tol:
                    # Prefer smaller baseline_diff, tie-break by equal actual_hours
                    cost[i, j] = b_diff + 0.01 * abs(c1.actual_hours - c2.actual_hours)

        row_ind, col_ind = linear_sum_assignment(cost)
        for r, c in zip(row_ind, col_ind):
            if cost[r, c] < infeasible / 2:
                c1 = ed1_lang[r]
                c2 = ed2_lang[c]
                selected_class_pairs.append((c1, c2, abs(c1.mean_pre - c2.mean_pre)))

    pairs: list[FairMatchPair] = []
    matched_names: set[str] = set()

    for c1, c2, baseline_diff in selected_class_pairs:
        g1 = (g_df[g_df["class_name"] == c1.class_name]["post_score"] - g_df[g_df["class_name"] == c1.class_name]["pre_score"]).to_numpy()
        g2 = (g_df[g_df["class_name"] == c2.class_name]["post_score"] - g_df[g_df["class_name"] == c2.class_name]["pre_score"]).to_numpy()

        diff_gain = round(float(g2.mean() - g1.mean()), 2)
        ci_low, ci_high = _bootstrap_diff_ci(g2, g1)
        _, p_val = stats.ttest_ind(g2, g1, equal_var=False)
        p_val_clean = round(float(p_val), 6) if np.isfinite(p_val) else 1.0

        hours_equal = c1.actual_hours == c2.actual_hours
        small_flag = c1.is_small_sample or c2.is_small_sample
        ci_crosses_zero = ci_low <= 0.0 <= ci_high

        if ci_crosses_zero and (c1.n + c2.n < 20):
            light: TrafficLight = "red"
        elif small_flag or not hours_equal or ci_crosses_zero:
            light = "yellow"
        else:
            light = "green"

        if ci_crosses_zero:
            winner = "Inconclusive"
        else:
            winner = ed_b if diff_gain > 0 else ed_a

        eff_diff = round(c2.efficiency_per_hour - c1.efficiency_per_hour, 2)
        p_str = "p < 0.001" if p_val_clean < 0.001 else f"p = {p_val_clean:.4f}"
        ed_a_ru, ed_b_ru = _display_edition(ed_a, "ru"), _display_edition(ed_b, "ru")
        ed_a_kz, ed_b_kz = _display_edition(ed_a, "kz"), _display_edition(ed_b, "kz")
        explanation_ru = (
            f"Оптимальная пара 1-к-1 ({c1.language}): {c1.class_name} ({ed_a_ru}, вход {c1.mean_pre}, Δ={c1.mean_gain:+.1f}) "
            f"и {c2.class_name} ({ed_b_ru}, вход {c2.mean_pre}, Δ={c2.mean_gain:+.1f}). "
            f"Разница прироста ({ed_b_ru} − {ed_a_ru}): {diff_gain:+.2f} б. [95% ДИ: {ci_low:+.2f} .. {ci_high:+.2f}], {p_str}."
        )
        explanation_kz = (
            f"Оңтайлы 1-ге-1 жұп ({c1.language}): {c1.class_name} ({ed_a_kz}, кіріс {c1.mean_pre}, Δ={c1.mean_gain:+.1f}) "
            f"және {c2.class_name} ({ed_b_kz}, кіріс {c2.mean_pre}, Δ={c2.mean_gain:+.1f}). "
            f"Өсім айырмасы ({ed_b_kz} − {ed_a_kz}): {diff_gain:+.2f} балл [95% СА: {ci_low:+.2f} .. {ci_high:+.2f}], {p_str}."
        )

        pairs.append(
            FairMatchPair(
                pair_id=f"{c1.class_name}_vs_{c2.class_name}",
                language=c1.language,
                edition_1_class=c1,
                edition_2_class=c2,
                baseline_diff=round(baseline_diff, 1),
                diff_gain=diff_gain,
                diff_gain_ci_low=ci_low,
                diff_gain_ci_high=ci_high,
                p_value=p_val_clean,
                efficiency_diff=eff_diff,
                hours_equal=hours_equal,
                small_sample_flag=small_flag,
                winner_edition=winner,
                traffic_light=light,
                explanation_ru=explanation_ru,
                explanation_kz=explanation_kz,
            )
        )
        matched_names.add(c1.class_name)
        matched_names.add(c2.class_name)

    # Causal honesty: with only 1 class per edition, textbook effect cannot be separated
    # from teacher/class effect -> downgrade "green" to "yellow" with an explicit caveat.
    unique_ed1_matched = {p.edition_1_class.class_name for p in pairs}
    unique_ed2_matched = {p.edition_2_class.class_name for p in pairs}
    if pairs and (len(unique_ed1_matched) < 2 or len(unique_ed2_matched) < 2):
        for p in pairs:
            if p.traffic_light == "green":
                p.traffic_light = "yellow"
            p.explanation_ru += (
                " Осторожно: 1 класс на издание — статистически значимо в паре, "
                "но эффект учителя/класса не исключён (нужно ≥ 2 параллелей)."
            )
            p.explanation_kz += (
                " Ескерту: бір басылымға 1 сынып — жұпта статистикалық маңызды, "
                "бірақ мұғалім/сынып әсері жоққа шығарылмайды (≥ 2 параллель қажет)."
            )

    if not pairs:
        overall_winner = None
        fair_post_winner = None
    else:
        valid_winners = [p.winner_edition for p in pairs if p.winner_edition in (ed_a, ed_b)]
        if not valid_winners:
            overall_winner = "Inconclusive"
        elif len(set(valid_winners)) == 1:
            overall_winner = valid_winners[0]
        else:
            avg_diff = float(np.mean([p.diff_gain for p in pairs]))
            overall_winner = ed_b if avg_diff > 0 else ed_a

        ed1_post_avg = float(np.mean([p.edition_1_class.mean_post for p in pairs]))
        ed2_post_avg = float(np.mean([p.edition_2_class.mean_post for p in pairs]))
        if abs(ed2_post_avg - ed1_post_avg) < 1e-6:
            fair_post_winner = "Inconclusive"
        else:
            fair_post_winner = ed_b if ed2_post_avg > ed1_post_avg else ed_a

    return pairs, overall_winner, fair_post_winner, matched_names, extra_editions, selected_editions


def compute_edition_comparison(
    df: pd.DataFrame,
    meta: dict,
    goal_code: str = "5.1.2.16",
    baseline_tol: float = DEFAULT_BASELINE_TOLERANCE,
    threshold: float = DEFAULT_MASTERY_THRESHOLD,
    edition_a: str | None = None,
    edition_b: str | None = None,
) -> CompareEditionsResponse:
    g_df = df[df["goal_code"] == goal_code]
    if g_df.empty:
        raise ValueError(f"No diagnostic records found for goal '{goal_code}'.")

    goals_by_code = _goal_lookup(meta)
    g_info = goals_by_code.get(
        goal_code,
        {"title_ru": f"Цель {goal_code}", "title_kz": f"{goal_code} мақсаты"},
    )

    # 1. Naive comparison (intentionally ignores language, baseline, hours, sample size)
    naive_rows: list[NaiveEditionSummary] = []
    for edition_name in sorted(g_df["textbook_edition"].unique()):
        e_df = g_df[g_df["textbook_edition"] == edition_name]
        hrs = sorted(e_df["actual_hours"].unique().tolist())
        hrs_str = f"{hrs[0]} ч" if len(hrs) == 1 else f"{min(hrs)}–{max(hrs)} ч"
        naive_rows.append(
            NaiveEditionSummary(
                textbook_edition=str(edition_name),
                n=int(len(e_df)),
                classes_included=sorted(e_df["class_name"].unique().tolist()),
                languages_included=sorted(e_df["language"].unique().tolist()),
                mean_pre=round(float(e_df["pre_score"].mean()), 1),
                mean_post=round(float(e_df["post_score"].mean()), 1),
                mean_gain=round(float((e_df["post_score"] - e_df["pre_score"]).mean()), 2),
                mastery_rate=round(float((e_df["post_score"] >= threshold).mean() * 100.0), 1),
                actual_hours_range=hrs_str,
            )
        )

    # Unified primary metric: mean_gain for both Naive and FairMatch.
    # Also track mean_post separately for same-metric Simpson's paradox check.
    naive_best_gain = max(naive_rows, key=lambda r: r.mean_gain)
    naive_winner = naive_best_gain.textbook_edition
    naive_best_post = max(naive_rows, key=lambda r: r.mean_post)
    naive_post_winner = naive_best_post.textbook_edition

    naive_warnings_ru: list[str] = []
    naive_warnings_kz: list[str] = []
    if g_df["language"].nunique() > 1:
        naive_warnings_ru.append("Смешаны разные языки обучения (RU и KZ) без стратификации.")
        naive_warnings_kz.append("Оқыту тілдері (RU және KZ) стратификациясыз араластырылған.")

    class_metrics = _build_class_metrics(g_df, threshold=threshold)
    pre_spread = max(m.mean_pre for m in class_metrics) - min(m.mean_pre for m in class_metrics)
    if pre_spread > baseline_tol:
        naive_warnings_ru.append(
            f"Несопоставимый входной уровень классов (разброс до {pre_spread:.1f} б. при допуске ±{baseline_tol:.0f} б.)."
        )
        naive_warnings_kz.append(
            f"Сыныптардың бастапқы деңгейі салыстыруға келмейді (айырмашылық {pre_spread:.1f} балл, рұқсат ±{baseline_tol:.0f} балл)."
        )

    if any(m.is_small_sample for m in class_metrics):
        small_names = ", ".join(f"{m.class_name} (n={m.n})" for m in class_metrics if m.is_small_sample)
        naive_warnings_ru.append(f"Включены классы с малой выборкой (<{SMALL_SAMPLE_THRESHOLD}): {small_names}.")
        naive_warnings_kz.append(f"Аз таңдамалы (<{SMALL_SAMPLE_THRESHOLD}) сыныптар қосылған: {small_names}.")

    if len({m.actual_hours for m in class_metrics}) > 1:
        naive_warnings_ru.append("У классов различается количество фактически проведённых часов по теме.")
        naive_warnings_kz.append("Сыныптарда тақырып бойынша өткізілген нақты сағат саны әртүрлі.")

    # 2. FairMatch pairs (optimal 1-to-1 Hungarian matching)
    available_editions = sorted(g_df["textbook_edition"].unique().tolist())
    pairs, fair_winner, fair_post_winner, matched_names, extra_editions, selected_editions = _compute_pairs_and_winner(
        g_df,
        class_metrics,
        baseline_tol,
        edition_a=edition_a,
        edition_b=edition_b,
    )

    editions_warning_ru: str | None = None
    editions_warning_kz: str | None = None
    if extra_editions:
        compared_str = f"{selected_editions[0]} vs {selected_editions[1]}"
        skipped_str = ", ".join(extra_editions)
        editions_warning_ru = (
            f"Обнаружено {len(available_editions)} издания(ий): парный FairMatch сравнивает выбранную пару ({compared_str}); "
            f"не включены в текущее парное сравнение: {skipped_str} (можно выбрать любую пару)."
        )
        editions_warning_kz = (
            f"{len(available_editions)} басылым табылды: жұптық FairMatch таңдалған жұпты ({compared_str}) салыстырады; "
            f"ағымдағы салыстыруға кірмегендер: {skipped_str} (кез келген жұпты таңдауға болады)."
        )

    if len(pairs) >= 2:
        analysis_unit_ru = (
            f"Кластерный уровень: {len(pairs)} независимых пар классов ({len(matched_names)} классов, алгоритм Венгерского 1-к-1)."
        )
        analysis_unit_kz = (
            f"Кластерлік деңгей: {len(pairs)} тәуелсіз сынып жұбы ({len(matched_names)} сынып, 1-ге-1 Венгр алгоритмі)."
        )
    elif len(pairs) == 1:
        analysis_unit_ru = (
            "Внутриклассовый уровень (ученики внутри 1 пары классов): 95% ДИ отражает разброс учеников; "
            "кластерный bootstrap требует ≥ 2 пар классов."
        )
        analysis_unit_kz = (
            "Сыныпішілік деңгей (1 жұп ішіндегі оқушылар): 95% СА оқушылар арасындағы шашырауды көрсетеді; "
            "кластерлік bootstrap үшін ≥ 2 сынып жұбы қажет."
        )
    else:
        analysis_unit_ru = "Сопоставимая пара классов не найдена — статистический вывод невозможен."
        analysis_unit_kz = "Салыстырмалы сынып жұбы табылмады — статистикалық қорытынды жасалмайды."

    # 3. Isolated classes with explicit methodological reasons
    isolated_classes: list[IsolatedClass] = []
    for m in class_metrics:
        if m.class_name in matched_names:
            continue
        reasons: list[str] = []
        ru_parts: list[str] = []
        kz_parts: list[str] = []

        same_lang_other_ed = [
            o for o in class_metrics
            if o.language == m.language and o.textbook_edition != m.textbook_edition
        ]
        if not same_lang_other_ed:
            reasons.append("isolated_language")
            ru_parts.append(f"Нет контрольного класса с другим изданием на языке {m.language}")
            kz_parts.append(f"{m.language} тілінде басқа басылыммен оқитын балама сынып жоқ")
        else:
            reasons.append("no_baseline_pair")
            ru_parts.append(
                f"Высокий/нетипичный старт ({m.mean_pre} б.): нет пары в пределах ±{baseline_tol:.0f} б."
            )
            kz_parts.append(
                f"Бастапқы балл алшақ ({m.mean_pre} б.): ±{baseline_tol:.0f} балл шегінде жұп табылмады"
            )

        if m.is_small_sample:
            reasons.append("small_sample")
            ru_parts.append(f"Малая выборка (n={m.n} < {SMALL_SAMPLE_THRESHOLD})")
            kz_parts.append(f"Аз таңдама (n={m.n} < {SMALL_SAMPLE_THRESHOLD})")

        modal_hours = int(g_df["actual_hours"].mode().iloc[0])
        if m.actual_hours != modal_hours:
            reasons.append("unequal_hours")
            ru_parts.append(f"Меньше факт. часов ({m.actual_hours} ч вместо {modal_hours} ч)")
            kz_parts.append(f"Нақты сағат саны өзгеше ({modal_hours} сағ орнына {m.actual_hours} сағ)")

        isolated_classes.append(
            IsolatedClass(
                class_name=m.class_name,
                language=m.language,
                textbook_edition=m.textbook_edition,
                n=m.n,
                actual_hours=m.actual_hours,
                mean_pre=m.mean_pre,
                mean_post=m.mean_post,
                mean_gain=m.mean_gain,
                reason_codes=reasons,
                reason_ru=" • ".join(ru_parts),
                reason_kz=" • ".join(kz_parts),
                is_small_sample=m.is_small_sample,
            )
        )

    # 4. Language strata trust summary
    language_strata: list[LanguageStratumTrust] = []
    for lang_val in sorted(g_df["language"].unique()):
        lang_classes = [m for m in class_metrics if m.language == lang_val]
        lang_pairs = [p for p in pairs if p.language == lang_val]
        has_small = any(m.is_small_sample for m in lang_classes)
        total_n = sum(m.n for m in lang_classes)
        editions = sorted({m.textbook_edition for m in lang_classes})

        if lang_pairs and all(p.traffic_light == "green" for p in lang_pairs):
            t_light: TrafficLight = "green"
            s_ru = f"Страта {lang_val}: высокая статистическая надёжность ({len(lang_pairs)} сопоставимые пары, n={total_n})."
            s_kz = f"{lang_val} стратасы: жоғары статистикалық сенімділік ({len(lang_pairs)} салыстырмалы жұп, n={total_n})."
        elif lang_pairs:
            t_light = "yellow"
            s_ru = (
                f"Страта {lang_val}: ограниченное доверие — 1 класс на издание "
                f"(разница в паре значима, но эффект учителя/класса не исключён, n={total_n})."
            )
            s_kz = (
                f"{lang_val} стратасы: шектеулі сенім — бір басылымға 1 сынып "
                f"(жұптағы айырма маңызды, бірақ мұғалім/сынып әсері жоққа шығарылмайды, n={total_n})."
            )
        else:
            t_light = "yellow" if has_small or len(editions) < 2 else "red"
            s_ru = (
                f"Страта {lang_val}: недостаточно данных для сравнения изданий "
                f"(нет сопоставимой пары, n={total_n}{' < 15' if has_small else ''})."
            )
            s_kz = (
                f"{lang_val} стратасы: басылымдарды салыстыруға дерек жеткіліксіз "
                f"(салыстырмалы жұп жоқ, n={total_n}{' < 15' if has_small else ''})."
            )

        language_strata.append(
            LanguageStratumTrust(
                language=str(lang_val),
                classes=[m.class_name for m in lang_classes],
                total_n=total_n,
                editions_present=editions,
                has_matched_pair=bool(lang_pairs),
                has_small_sample=has_small,
                traffic_light=t_light,
                summary_ru=s_ru,
                summary_kz=s_kz,
            )
        )

    if any(p.traffic_light == "green" for p in pairs):
        overall_light: TrafficLight = "green"
    elif pairs:
        overall_light = "yellow"
    else:
        overall_light = "red"

    all_editions = set(g_df["textbook_edition"].unique().tolist())
    post_score_reversal = (
        fair_post_winner in all_editions
        and naive_post_winner in all_editions
        and fair_post_winner != naive_post_winner
    )
    gain_reversal = (
        fair_winner in all_editions
        and naive_winner in all_editions
        and fair_winner != naive_winner
    )
    simpson_reversal = post_score_reversal or gain_reversal

    # 5. Leave-One-Class-Out (LOCO) Stress Test
    loco_rows: list[LocoStressRow] = []
    for m in class_metrics:
        sub_df = g_df[g_df["class_name"] != m.class_name]
        sub_metrics = _build_class_metrics(sub_df, threshold=threshold)
        if not sub_df.empty:
            sub_gains = (sub_df["post_score"] - sub_df["pre_score"]).groupby(sub_df["textbook_edition"]).mean()
            sub_naive = sub_gains.idxmax()
        else:
            sub_naive = "N/A"
        sub_pairs, sub_fair_winner, _, _, _, _ = _compute_pairs_and_winner(
            sub_df,
            sub_metrics,
            baseline_tol,
            edition_a=selected_editions[0] if len(selected_editions) == 2 else None,
            edition_b=selected_editions[1] if len(selected_editions) == 2 else None,
            strict_editions=False,
        )
        if len(sub_pairs) == 1:
            main_p = sub_pairs[0]
            diff_g = main_p.diff_gain
            c_low = main_p.diff_gain_ci_low
            c_high = main_p.diff_gain_ci_high
        elif len(sub_pairs) >= 2:
            # Aggregate across ALL remaining pairs (weighted by pair sample size) + pooled bootstrap CI
            weights = np.array([p.edition_1_class.n + p.edition_2_class.n for p in sub_pairs], dtype=float)
            diffs_arr = np.array([p.diff_gain for p in sub_pairs], dtype=float)
            diff_g = round(float(np.average(diffs_arr, weights=weights)), 2)
            ed1_names = {p.edition_1_class.class_name for p in sub_pairs}
            ed2_names = {p.edition_2_class.class_name for p in sub_pairs}
            g1_all = (sub_df[sub_df["class_name"].isin(ed1_names)]["post_score"] - sub_df[sub_df["class_name"].isin(ed1_names)]["pre_score"]).to_numpy()
            g2_all = (sub_df[sub_df["class_name"].isin(ed2_names)]["post_score"] - sub_df[sub_df["class_name"].isin(ed2_names)]["pre_score"]).to_numpy()
            c_low, c_high = _bootstrap_diff_ci(g2_all, g1_all)
        else:
            diff_g = None
            c_low = None
            c_high = None

        stable = (sub_fair_winner == fair_winner) if sub_pairs else False
        winner_ru = _display_edition(fair_winner, "ru")
        winner_kz = _display_edition(fair_winner, "kz")
        if not sub_pairs:
            note_ru = f"При исключении {m.class_name} исчезает сопоставимая пара FairMatch."
            note_kz = f"{m.class_name} алынып тасталса, FairMatch жұбы жоғалады."
        elif stable:
            note_ru = f"Вывод «{winner_ru}» полностью сохраняется (Δ={diff_g:+.2f} б., ДИ > 0)."
            note_kz = f"«{winner_kz}» қорытындысы толық сақталады (Δ={diff_g:+.2f} б., СА > 0)."
        else:
            note_ru = f"Вердикт изменился при исключении {m.class_name}."
            note_kz = f"{m.class_name} алынып тасталғанда қорытынды өзгерді."

        loco_rows.append(
            LocoStressRow(
                dropped_class=m.class_name,
                remaining_n=int(len(sub_df)),
                naive_winner=str(sub_naive),
                fair_match_pairs_count=len(sub_pairs),
                fair_match_winner=sub_fair_winner,
                diff_gain=diff_g,
                ci_low=c_low,
                ci_high=c_high,
                verdict_stable=stable,
                note_ru=note_ru,
                note_kz=note_kz,
            )
        )

    return CompareEditionsResponse(
        goal_code=goal_code,
        goal_title_ru=g_info["title_ru"],
        goal_title_kz=g_info["title_kz"],
        baseline_tolerance=baseline_tol,
        threshold=threshold,
        naive_comparison=naive_rows,
        naive_winner=naive_winner,
        naive_post_winner=naive_post_winner,
        naive_warnings_ru=naive_warnings_ru,
        naive_warnings_kz=naive_warnings_kz,
        class_metrics=class_metrics,
        fair_match_pairs=pairs,
        fair_match_winner=fair_winner,
        fair_match_post_winner=fair_post_winner,
        post_score_reversal_detected=post_score_reversal,
        simpson_reversal_detected=simpson_reversal,
        independent_classes_count=len(matched_names),
        available_editions=available_editions,
        selected_editions=selected_editions,
        matching_method="hungarian_1to1",
        analysis_unit_ru=analysis_unit_ru,
        analysis_unit_kz=analysis_unit_kz,
        editions_warning_ru=editions_warning_ru,
        editions_warning_kz=editions_warning_kz,
        isolated_classes=isolated_classes,
        language_strata=language_strata,
        overall_traffic_light=overall_light,
        loco_stress_test=loco_rows,
    )
