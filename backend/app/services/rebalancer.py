"""Deterministic KTP (KTZh) review-hours rebalancer with strict budget invariant."""

from __future__ import annotations

import numpy as np
import pandas as pd

from app.config import DEFAULT_MASTERY_THRESHOLD, REBALANCE_DIMINISHING_ALPHA
from app.schemas import (
    BorderlineStudent,
    ClassProjectionRow,
    GoalRebalanceRow,
    RebalanceResponse,
    ScenarioSensitivity,
)
from app.services.stats_engine import classify_mastery_status


def _simulate_target_for_alpha(
    g_df: pd.DataFrame,
    delta_h: int,
    alpha: float,
    threshold: float,
) -> tuple[float, int]:
    post_before_all: list[np.ndarray] = []
    post_after_all: list[np.ndarray] = []
    for _, c_df in g_df.groupby("class_name", sort=False):
        pre = c_df["pre_score"].to_numpy()
        post = c_df["post_score"].to_numpy()
        act_h = int(c_df["actual_hours"].iloc[0])
        mean_gain = float((post - pre).mean())
        eff = max(mean_gain / max(act_h, 1), 0.5)
        if delta_h == 0:
            post_hat = post.copy()
        else:
            post_hat = np.clip(
                post + delta_h * alpha * eff * (1.0 - post / 115.0),
                0.0,
                100.0,
            )
        post_before_all.append(post)
        post_after_all.append(post_hat)
    all_before = np.concatenate(post_before_all)
    all_after = np.concatenate(post_after_all)
    mastery_after = round(float((all_after >= threshold).mean() * 100.0), 1)
    gained = int((all_after >= threshold).sum() - (all_before >= threshold).sum())
    return mastery_after, gained


def _pick_data_driven_pair(
    df: pd.DataFrame,
    ordered_codes: list[str],
    before_hours: dict[str, int],
    threshold: float,
) -> tuple[str, str]:
    mastery_by_code: dict[str, float] = {}
    for code in ordered_codes:
        g_df = df[df["goal_code"] == code]
        mastery_by_code[code] = float((g_df["post_score"] >= threshold).mean() * 100.0) if not g_df.empty else 0.0

    rec_target = min(ordered_codes, key=lambda c: (mastery_by_code[c], c))
    donor_pool = [c for c in ordered_codes if c != rec_target and before_hours[c] >= 2 and mastery_by_code[c] >= 75.0]
    if not donor_pool:
        donor_pool = [c for c in ordered_codes if c != rec_target and before_hours[c] >= 1]
    rec_donor = (
        max(donor_pool, key=lambda c: (mastery_by_code[c], before_hours[c]))
        if donor_pool
        else rec_target
    )
    return rec_donor, rec_target


def compute_rebalance(
    df: pd.DataFrame,
    meta: dict,
    donor_goal: str | None = None,
    target_goal: str | None = None,
    hours_delta: int = 1,
    custom_allocations: dict[str, int] | None = None,
    threshold: float = DEFAULT_MASTERY_THRESHOLD,
) -> RebalanceResponse:
    goals_meta = {g["code"]: g for g in meta.get("goals", [])}
    ordered_codes = [g["code"] for g in meta.get("goals", []) if g["code"] in set(df["goal_code"].unique())]
    for code in sorted(df["goal_code"].unique()):
        if code not in ordered_codes:
            ordered_codes.append(code)

    before_hours: dict[str, int] = {}
    for code in ordered_codes:
        g_df = df[df["goal_code"] == code]
        before_hours[code] = int(g_df["review_hours_plan"].iloc[0])

    auto_donor, auto_target = _pick_data_driven_pair(df, ordered_codes, before_hours, threshold)
    donor_goal = donor_goal or auto_donor
    target_goal = target_goal or auto_target

    total_before = sum(before_hours.values())

    if custom_allocations is not None:
        after_hours = {}
        for code in ordered_codes:
            if code not in custom_allocations:
                raise ValueError(f"Missing goal '{code}' in custom_allocations.")
            val = int(custom_allocations[code])
            if val < 0:
                raise ValueError(f"Allocated review hours cannot be negative ({code}: {val}).")
            after_hours[code] = val
    else:
        after_hours = dict(before_hours)
        if hours_delta > 0:
            if not donor_goal or donor_goal not in after_hours:
                raise ValueError(f"Unknown donor_goal: {donor_goal}")
            if not target_goal or target_goal not in after_hours:
                raise ValueError(f"Unknown target_goal: {target_goal}")
            if donor_goal == target_goal:
                raise ValueError("donor_goal and target_goal must be different.")
            if after_hours[donor_goal] - hours_delta < 0:
                raise ValueError(
                    f"Insufficient review hours in donor goal {donor_goal} "
                    f"(has {after_hours[donor_goal]}, requested -{hours_delta})."
                )
            after_hours[donor_goal] -= hours_delta
            after_hours[target_goal] += hours_delta

    total_after = sum(after_hours.values())
    if total_after != total_before:
        raise ValueError(
            f"ГОСО budget invariant violated: total hours before ({total_before}) != total hours after ({total_after})."
        )

    effective_target = target_goal if target_goal in ordered_codes else ordered_codes[0]
    effective_donor = donor_goal if donor_goal in ordered_codes else ordered_codes[0]
    if custom_allocations is not None:
        diffs = {c: after_hours[c] - before_hours[c] for c in ordered_codes}
        pos_goals = [c for c, d in diffs.items() if d > 0]
        neg_goals = [c for c, d in diffs.items() if d < 0]
        if pos_goals:
            effective_target = max(pos_goals, key=lambda c: diffs[c])
        if neg_goals:
            effective_donor = min(neg_goals, key=lambda c: diffs[c])

    goals_plan: list[GoalRebalanceRow] = []
    target_class_projections: list[ClassProjectionRow] = []
    borderline_students: list[BorderlineStudent] = []
    deep_gap_count = 0

    for code in ordered_codes:
        g_df = df[df["goal_code"] == code]
        g_info = goals_meta.get(code, {"title_ru": f"Цель {code}", "title_kz": f"{code} мақсаты"})
        delta_h = after_hours[code] - before_hours[code]

        post_before_all: list[np.ndarray] = []
        post_after_all: list[np.ndarray] = []

        for cls_name, c_df in g_df.groupby("class_name", sort=False):
            pre = c_df["pre_score"].to_numpy()
            post = c_df["post_score"].to_numpy()
            act_h = int(c_df["actual_hours"].iloc[0])
            mean_gain = float((post - pre).mean())
            eff = max(mean_gain / max(act_h, 1), 0.5)

            if delta_h == 0:
                post_hat = post.copy()
            else:
                post_hat = np.clip(
                    post + delta_h * REBALANCE_DIMINISHING_ALPHA * eff * (1.0 - post / 115.0),
                    0.0,
                    100.0,
                )

            post_before_all.append(post)
            post_after_all.append(post_hat)

            if code == effective_target:
                m_before_c = round(float((post >= threshold).mean() * 100.0), 1)
                m_after_c = round(float((post_hat >= threshold).mean() * 100.0), 1)
                gained_c = int((post_hat >= threshold).sum() - (post >= threshold).sum())
                target_class_projections.append(
                    ClassProjectionRow(
                        class_name=str(cls_name),
                        language=str(c_df["language"].iloc[0]),
                        textbook_edition=str(c_df["textbook_edition"].iloc[0]),
                        n=int(len(c_df)),
                        actual_hours=act_h,
                        efficiency_per_hour=round(eff, 2),
                        mastery_before=m_before_c,
                        mastery_after=m_after_c,
                        mean_post_before=round(float(post.mean()), 1),
                        mean_post_after=round(float(post_hat.mean()), 1),
                        students_gained=gained_c,
                    )
                )
                s_ids = c_df["student_id"].tolist()
                lang_str = str(c_df["language"].iloc[0])
                for sid, p_old, p_new in zip(s_ids, post, post_hat):
                    if p_old < threshold <= p_new:
                        borderline_students.append(
                            BorderlineStudent(
                                student_id=str(sid),
                                class_name=str(cls_name),
                                language=lang_str,
                                post_before=round(float(p_old), 1),
                                post_after=round(float(p_new), 1),
                            )
                        )
                    elif p_new < threshold:
                        deep_gap_count += 1

        all_before = np.concatenate(post_before_all)
        all_after = np.concatenate(post_after_all)
        m_before = round(float((all_before >= threshold).mean() * 100.0), 1)
        m_after = round(float((all_after >= threshold).mean() * 100.0), 1)
        gained = int((all_after >= threshold).sum() - (all_before >= threshold).sum())

        goals_plan.append(
            GoalRebalanceRow(
                goal_code=code,
                title_ru=g_info["title_ru"],
                title_kz=g_info["title_kz"],
                hours_before=before_hours[code],
                hours_after=after_hours[code],
                hours_diff=delta_h,
                mastery_before=m_before,
                mastery_after=m_after,
                mastery_diff=round(m_after - m_before, 1),
                mean_post_before=round(float(all_before.mean()), 1),
                mean_post_after=round(float(all_after.mean()), 1),
                students_gained=gained,
                status_before=classify_mastery_status(m_before),
                status_after=classify_mastery_status(m_after),
            )
        )

    borderline_students.sort(key=lambda s: (s.class_name, s.student_id))

    target_df = df[df["goal_code"] == effective_target]
    target_delta_h = after_hours[effective_target] - before_hours[effective_target]
    m_low, s_low = _simulate_target_for_alpha(target_df, target_delta_h, 0.5, threshold)
    m_base, s_base = _simulate_target_for_alpha(target_df, target_delta_h, REBALANCE_DIMINISHING_ALPHA, threshold)
    m_high, s_high = _simulate_target_for_alpha(target_df, target_delta_h, 1.0, threshold)
    sensitivity = ScenarioSensitivity(
        alpha_low=0.5,
        mastery_low=m_low,
        students_low=s_low,
        alpha_base=REBALANCE_DIMINISHING_ALPHA,
        mastery_base=m_base,
        students_base=s_base,
        alpha_high=1.0,
        mastery_high=m_high,
        students_high=s_high,
    )

    return RebalanceResponse(
        total_hours_before=total_before,
        total_hours_after=total_after,
        budget_invariant_ok=(total_before == total_after),
        threshold=threshold,
        alpha_diminishing=REBALANCE_DIMINISHING_ALPHA,
        target_goal=effective_target,
        donor_goal=effective_donor,
        goals_plan=goals_plan,
        target_class_projections=target_class_projections,
        borderline_students=borderline_students,
        deep_gap_count=deep_gap_count,
        sensitivity=sensitivity,
        disclaimer_ru=(
            f"Сценарная оценка модели на основе фактического КПД часа по классам "
            f"(базовый α={REBALANCE_DIMINISHING_ALPHA}, диапазон чувствительности α=0.50..1.00: "
            f"{m_low}%..{m_high}%, +{s_low}..+{s_high} уч.). Это ориентир планирования, а не гарантия результата."
        ),
        disclaimer_kz=(
            f"Сыныптар бойынша нақты сағат тиімділігіне негізделген сценарийлік модель бағасы "
            f"(базалық α={REBALANCE_DIMINISHING_ALPHA}, сезімталдық ауқымы α=0.50..1.00: "
            f"{m_low}%..{m_high}%, +{s_low}..+{s_high} оқушы). Бұл кепілдік емес, жоспарлау бағдары."
        ),
    )
