"""Deterministic statistical engine for OquPulse (0% LLM in all calculations)."""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats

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
    ToleranceSensitivityResponse,
    ToleranceSensitivityRow,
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


def _compute_pairs_and_winner(
    g_df: pd.DataFrame,
    class_metrics: list[ClassComparisonMetric],
    baseline_tol: float,
) -> tuple[list[FairMatchPair], str | None, set[str]]:
    ed1_classes = [m for m in class_metrics if m.textbook_edition == "Edition_1"]
    ed2_classes = [m for m in class_metrics if m.textbook_edition == "Edition_2"]

    pairs: list[FairMatchPair] = []
    matched_names: set[str] = set()

    for c1 in ed1_classes:
        for c2 in ed2_classes:
            if c1.language != c2.language:
                continue
            baseline_diff = abs(c1.mean_pre - c2.mean_pre)
            if baseline_diff > baseline_tol:
                continue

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
                winner = "Edition_2" if diff_gain > 0 else "Edition_1"

            eff_diff = round(c2.efficiency_per_hour - c1.efficiency_per_hour, 2)
            p_str = "p < 0.001" if p_val_clean < 0.001 else f"p = {p_val_clean:.4f}"
            explanation_ru = (
                f"Сопоставимая пара ({c1.language}): {c1.class_name} (Издание 1, вход {c1.mean_pre}, Δ={c1.mean_gain:+.1f}) "
                f"и {c2.class_name} (Издание 2, вход {c2.mean_pre}, Δ={c2.mean_gain:+.1f}). "
                f"Разница прироста: {diff_gain:+.2f} б. [95% ДИ: {ci_low:+.2f} .. {ci_high:+.2f}], {p_str}."
            )
            explanation_kz = (
                f"Салыстырмалы жұп ({c1.language}): {c1.class_name} (1-басылым, кіріс {c1.mean_pre}, Δ={c1.mean_gain:+.1f}) "
                f"және {c2.class_name} (2-басылым, кіріс {c2.mean_pre}, Δ={c2.mean_gain:+.1f}). "
                f"Өсім айырмасы: {diff_gain:+.2f} балл [95% СА: {ci_low:+.2f} .. {ci_high:+.2f}], {p_str}."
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

    if not pairs:
        overall_winner = None
    else:
        valid_winners = [p.winner_edition for p in pairs if p.winner_edition in ("Edition_1", "Edition_2")]
        if not valid_winners:
            overall_winner = "Inconclusive"
        elif len(set(valid_winners)) == 1:
            overall_winner = valid_winners[0]
        else:
            avg_diff = float(np.mean([p.diff_gain for p in pairs]))
            overall_winner = "Edition_2" if avg_diff > 0 else "Edition_1"

    return pairs, overall_winner, matched_names


def compute_edition_comparison(
    df: pd.DataFrame,
    meta: dict,
    goal_code: str = "5.1.2.16",
    baseline_tol: float = DEFAULT_BASELINE_TOLERANCE,
    threshold: float = DEFAULT_MASTERY_THRESHOLD,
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

    naive_best = max(naive_rows, key=lambda r: r.mean_post)
    naive_winner = naive_best.textbook_edition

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

    # 2. FairMatch pairs
    pairs, fair_winner, matched_names = _compute_pairs_and_winner(g_df, class_metrics, baseline_tol)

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
            s_ru = f"Страта {lang_val}: высокая статистическая надёжность (сопоставимая пара, n={total_n})."
            s_kz = f"{lang_val} стратасы: жоғары статистикалық сенімділік (салыстырмалы жұп бар, n={total_n})."
        elif lang_pairs:
            t_light = "yellow"
            s_ru = f"Страта {lang_val}: ограниченное доверие (проверьте часы/выборку)."
            s_kz = f"{lang_val} стратасы: шектеулі сенімділік (сағат/таңдаманы тексеріңіз)."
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

    simpson_reversal = (
        fair_winner in ("Edition_1", "Edition_2")
        and naive_winner in ("Edition_1", "Edition_2")
        and fair_winner != naive_winner
    )

    # 5. Leave-One-Class-Out (LOCO) Stress Test
    loco_rows: list[LocoStressRow] = []
    for m in class_metrics:
        sub_df = g_df[g_df["class_name"] != m.class_name]
        sub_metrics = _build_class_metrics(sub_df, threshold=threshold)
        sub_naive = (
            sub_df.groupby("textbook_edition")["post_score"].mean().idxmax()
            if not sub_df.empty
            else "N/A"
        )
        sub_pairs, sub_fair_winner, _ = _compute_pairs_and_winner(sub_df, sub_metrics, baseline_tol)
        if sub_pairs:
            main_p = sub_pairs[0]
            diff_g = main_p.diff_gain
            c_low = main_p.diff_gain_ci_low
            c_high = main_p.diff_gain_ci_high
        else:
            diff_g = None
            c_low = None
            c_high = None

        stable = (sub_fair_winner == fair_winner) if sub_pairs else False
        winner_ru = "Издание 2" if fair_winner == "Edition_2" else ("Издание 1" if fair_winner == "Edition_1" else str(fair_winner))
        winner_kz = "2-басылым" if fair_winner == "Edition_2" else ("1-басылым" if fair_winner == "Edition_1" else str(fair_winner))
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
        naive_warnings_ru=naive_warnings_ru,
        naive_warnings_kz=naive_warnings_kz,
        class_metrics=class_metrics,
        fair_match_pairs=pairs,
        fair_match_winner=fair_winner,
        simpson_reversal_detected=simpson_reversal,
        isolated_classes=isolated_classes,
        language_strata=language_strata,
        overall_traffic_light=overall_light,
        loco_stress_test=loco_rows,
    )


SENSITIVITY_TOLERANCES: tuple[float, ...] = (2.0, 3.0, 5.0, 8.0, 10.0, 15.0, 20.0, 30.0)


def compute_tolerance_sensitivity(
    df: pd.DataFrame,
    goal_code: str = "5.1.2.16",
    default_tol: float = DEFAULT_BASELINE_TOLERANCE,
    threshold: float = DEFAULT_MASTERY_THRESHOLD,
) -> ToleranceSensitivityResponse:
    """Does the FairMatch verdict survive a change of the baseline tolerance? (deterministic)"""
    g_df = df[df["goal_code"] == goal_code]
    if g_df.empty:
        raise ValueError(f"No diagnostic records found for goal '{goal_code}'.")

    class_metrics = _build_class_metrics(g_df, threshold=threshold)
    rows: list[ToleranceSensitivityRow] = []
    for tol in SENSITIVITY_TOLERANCES:
        pairs, winner, _ = _compute_pairs_and_winner(g_df, class_metrics, tol)
        rows.append(
            ToleranceSensitivityRow(
                baseline_tol=tol,
                pairs_count=len(pairs),
                mean_diff_gain=round(float(np.mean([p.diff_gain for p in pairs])), 2) if pairs else None,
                winner_edition=winner,
                pair_ids=[p.pair_id for p in pairs],
            )
        )

    verdicts = {r.winner_edition for r in rows if r.pairs_count > 0}
    stable = next(iter(verdicts)) if len(verdicts) == 1 else None
    with_pairs = [r for r in rows if r.pairs_count > 0]
    if stable in ("Edition_1", "Edition_2"):
        note_ru = (
            f"Вывод устойчив: при всех допусках, где есть сопоставимые пары "
            f"({with_pairs[0].baseline_tol:.0f}..{with_pairs[-1].baseline_tol:.0f} б.), лидирует {stable.replace('_', ' ')}."
        )
        note_kz = (
            f"Қорытынды тұрақты: салыстырмалы жұптар табылатын барлық шектерде "
            f"({with_pairs[0].baseline_tol:.0f}..{with_pairs[-1].baseline_tol:.0f} балл) {stable.replace('_', ' ')} көш бастайды."
        )
    elif not with_pairs:
        note_ru = "Ни при одном допуске не найдено сопоставимых пар: вывод о изданиях сделать нельзя."
        note_kz = "Бірде-бір шекте салыстырмалы жұп табылмады: басылымдар туралы қорытынды жасауға болмайды."
    else:
        note_ru = "Вывод зависит от допуска: считать его надёжным нельзя, нужны дополнительные классы."
        note_kz = "Қорытынды шекке тәуелді: оны сенімді деп санауға болмайды, қосымша сыныптар қажет."

    return ToleranceSensitivityResponse(
        goal_code=goal_code,
        default_tol=default_tol,
        rows=rows,
        stable_winner=stable,
        note_ru=note_ru,
        note_kz=note_kz,
    )
