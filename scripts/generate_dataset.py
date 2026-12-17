"""Deterministic synthetic dataset generator for OquPulse (5th grade MODO/SOR format).

Generates data/synthetic_modo_5grade.csv (92 students x 5 TUP goals = 460 rows)
with calibrated Simpson's paradox reversal between Edition_1 and Edition_2 on goal 5.1.2.16.
"""

from __future__ import annotations

from pathlib import Path
import numpy as np
import pandas as pd
from scipy import stats


REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_CSV = REPO_ROOT / "data" / "synthetic_modo_5grade.csv"


def _clip_round(arr: np.ndarray, low: float = 0.0, high: float = 100.0) -> np.ndarray:
    return np.round(np.clip(arr, low, high), 1)


def _calibrate_pair(
    rng: np.random.Generator,
    n: int,
    pre_mean: float,
    pre_sd: float,
    gain_mean: float,
    gain_sd: float,
) -> tuple[np.ndarray, np.ndarray]:
    pre = rng.normal(pre_mean, pre_sd, size=n)
    pre = pre - np.mean(pre) + pre_mean
    gain = rng.normal(gain_mean, gain_sd, size=n)
    gain = gain - np.mean(gain) + gain_mean
    post = pre + gain
    return _clip_round(pre), _clip_round(post)


def _bootstrap_diff_ci(
    gain_b: np.ndarray,
    gain_a: np.ndarray,
    b_iters: int = 2000,
    seed: int = 42,
) -> tuple[float, float]:
    rng = np.random.default_rng(seed)
    idx_b = rng.integers(0, len(gain_b), size=(b_iters, len(gain_b)))
    idx_a = rng.integers(0, len(gain_a), size=(b_iters, len(gain_a)))
    diffs = gain_b[idx_b].mean(axis=1) - gain_a[idx_a].mean(axis=1)
    return float(np.percentile(diffs, 2.5)), float(np.percentile(diffs, 97.5))


def build_dataset(seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    classes = [
        {"class_name": "5А", "prefix": "STU_5A", "language": "RU", "edition": "Edition_1", "n": 28},
        {"class_name": "5Б", "prefix": "STU_5B", "language": "RU", "edition": "Edition_1", "n": 26},
        {"class_name": "5В", "prefix": "STU_5V", "language": "RU", "edition": "Edition_2", "n": 27},
        {"class_name": "5Ә", "prefix": "STU_5AE", "language": "KZ", "edition": "Edition_2", "n": 11},
    ]

    # Pre-built post distributions for goal 5.1.2.16 so that:
    # - 5А (RU, Ed1, 4h): mean_pre ~68.4, mean_post ~76.0, 21/28 >= 60
    # - 5Б (RU, Ed1, 4h): mean_pre ~48.1, mean_post ~57.3 (delta +9.2), 5/26 >= 60
    # - 5В (RU, Ed2, 4h): mean_pre ~47.4, mean_post ~65.5 (delta +18.1), 13/27 >= 60 (14 borderline 58.4..59.8)
    # - 5Ә (KZ, Ed2, 3h): mean_pre ~39.5, mean_post ~54.2 (delta +14.7), 1/11 >= 60 (2 borderline 58.3..59.6)
    # Total 5.1.2.16 mastery = (21 + 5 + 13 + 1) / 92 = 40 / 92 = 43.48% (critical < 55%)
    def build_5_1_2_16_scores(cls_name: str, n: int) -> tuple[np.ndarray, np.ndarray, int]:
        if cls_name == "5А":
            # 21 passing, 3 borderline (58.9..59.8), 4 lower (54..57.5)
            passing = np.linspace(69.0, 94.0, 21) + rng.normal(0, 1.2, size=21)
            borderline = np.array([58.9, 59.3, 59.7])
            lower = np.array([54.5, 55.6, 56.4, 57.3])
            post = np.concatenate([passing, borderline, lower])
            rng.shuffle(post)
            post = _clip_round(post)
            pre = post - rng.normal(8.4, 3.2, size=n)
            pre = pre - np.mean(pre) + 68.4
            return _clip_round(pre), _clip_round(post), 4

        if cls_name == "5Б":
            # 5 passing (60.8..66.5), 4 borderline (58.7..59.8), 17 lower (50.5..58.0)
            passing = np.array([61.2, 62.4, 63.8, 65.1, 66.5])
            borderline = np.array([58.8, 59.1, 59.5, 59.8])
            lower = np.linspace(51.0, 57.8, 17) + rng.normal(0, 0.4, size=17)
            lower = np.clip(lower, 49.0, 58.2)
            post = np.concatenate([passing, borderline, lower])
            rng.shuffle(post)
            post = _clip_round(post)
            pre = post - rng.normal(9.2, 3.5, size=n)
            pre = pre - np.mean(pre) + 48.1
            return _clip_round(pre), _clip_round(post), 4

        if cls_name == "5В":
            # 13 passing (67.2..82.0), 9 borderline (58.4..59.8), 5 deep-gap (51.2..55.6)
            # Mean post ~65.5, mean pre ~47.4 -> delta ~ +18.1!
            borderline = np.linspace(58.4, 59.8, 9)
            deep_gap = np.array([51.2, 52.6, 53.8, 54.7, 55.6])
            passing = np.linspace(67.2, 82.0, 13)
            post = np.concatenate([borderline, deep_gap, passing])
            rng.shuffle(post)
            post = _clip_round(post)
            pre = post - rng.normal(18.1, 4.2, size=n)
            pre = pre - np.mean(pre) + 47.4
            return _clip_round(pre), _clip_round(post), 4

        # 5Ә (KZ, Edition_2, n=11, actual_hours=3)
        # 1 passing (64.2), 2 borderline (58.4, 59.4), 8 lower (48.0..55.8)
        post = np.array([64.2, 58.4, 59.4, 48.2, 49.8, 51.0, 52.1, 53.0, 54.0, 54.9, 55.8])
        rng.shuffle(post)
        post = _clip_round(post)
        pre = post - rng.normal(14.7, 3.0, size=n)
        pre = pre - np.mean(pre) + 39.5
        return _clip_round(pre), _clip_round(post), 3

    other_goals_config = {
        "5.1.2.14": {
            "review_hours": 2,
            "classes": {
                "5А": (3, 70.0, 7.5, 12.0, 3.5),
                "5Б": (3, 54.0, 8.0, 13.0, 4.0),
                "5В": (3, 53.5, 7.5, 15.5, 4.0),
                "5Ә": (3, 49.0, 7.0, 14.5, 4.0),
            },
        },
        "5.1.2.15": {
            "review_hours": 2,
            "classes": {
                "5А": (3, 64.0, 8.0, 10.5, 4.0),
                "5Б": (3, 51.0, 7.5, 10.5, 4.0),
                "5В": (3, 50.5, 7.5, 13.0, 4.0),
                "5Ә": (3, 45.0, 7.0, 12.5, 3.5),
            },
        },
        "5.1.2.17": {
            "review_hours": 3,
            "classes": {
                "5А": (3, 73.0, 7.0, 13.5, 3.5),
                "5Б": (3, 60.5, 6.5, 11.0, 3.5),
                "5В": (3, 60.0, 6.5, 12.5, 3.5),
                "5Ә": (3, 56.0, 6.0, 11.5, 3.5),
            },
        },
        "5.1.2.18": {
            "review_hours": 2,
            "classes": {
                "5А": (4, 60.5, 8.0, 8.5, 4.0),
                "5Б": (4, 48.0, 7.5, 9.5, 4.0),
                "5В": (4, 47.5, 7.5, 13.5, 4.0),
                "5Ә": (3, 41.0, 7.0, 12.5, 3.5),
            },
        },
    }

    rows: list[dict] = []
    goal_order = ["5.1.2.14", "5.1.2.15", "5.1.2.16", "5.1.2.17", "5.1.2.18"]

    for cls in classes:
        cls_name = cls["class_name"]
        n = cls["n"]
        student_ids = [f"{cls['prefix']}_{idx:02d}" for idx in range(1, n + 1)]

        for goal_code in goal_order:
            if goal_code == "5.1.2.16":
                pre_arr, post_arr, actual_hours = build_5_1_2_16_scores(cls_name, n)
                review_hours = 1
            else:
                cfg = other_goals_config[goal_code]
                review_hours = cfg["review_hours"]
                actual_hours, pre_m, pre_sd, gain_m, gain_sd = cfg["classes"][cls_name]
                pre_arr, post_arr = _calibrate_pair(rng, n, pre_m, pre_sd, gain_m, gain_sd)

            for i, sid in enumerate(student_ids):
                rows.append(
                    {
                        "student_id": sid,
                        "class_name": cls_name,
                        "language": cls["language"],
                        "goal_code": goal_code,
                        "textbook_edition": cls["edition"],
                        "actual_hours": int(actual_hours),
                        "review_hours_plan": int(review_hours),
                        "pre_score": float(pre_arr[i]),
                        "post_score": float(post_arr[i]),
                    }
                )

    df = pd.DataFrame(rows)
    return df


def verify_dataset_invariants(df: pd.DataFrame) -> None:
    assert len(df) == 460, f"Expected 460 rows, got {len(df)}"
    assert df["student_id"].nunique() == 92, f"Expected 92 students, got {df['student_id'].nunique()}"
    assert not df.isna().any().any(), "Unexpected NaNs in dataset"

    # Check 5.1.2.16 invariants
    g16 = df[df["goal_code"] == "5.1.2.16"].copy()
    g16["gain"] = g16["post_score"] - g16["pre_score"]
    mastery_16 = (g16["post_score"] >= 60.0).mean() * 100.0
    assert 41.0 <= mastery_16 <= 47.0, f"5.1.2.16 mastery {mastery_16:.2f}% outside [41, 47]"

    ed1_naive = g16[g16["textbook_edition"] == "Edition_1"]
    ed2_naive = g16[g16["textbook_edition"] == "Edition_2"]
    assert ed1_naive["post_score"].mean() > ed2_naive["post_score"].mean(), "Naive Edition_1 post must exceed Edition_2"
    assert (ed1_naive["post_score"] >= 60.0).mean() > (ed2_naive["post_score"] >= 60.0).mean(), (
        "Naive Edition_1 mastery must exceed Edition_2"
    )

    c5b = g16[g16["class_name"] == "5Б"]
    c5v = g16[g16["class_name"] == "5В"]
    c5a = g16[g16["class_name"] == "5А"]
    c5ae = g16[g16["class_name"] == "5Ә"]

    assert abs(c5b["pre_score"].mean() - c5v["pre_score"].mean()) <= 5.0
    diff_gain = c5v["gain"].mean() - c5b["gain"].mean()
    ci_low, ci_high = _bootstrap_diff_ci(c5v["gain"].to_numpy(), c5b["gain"].to_numpy())
    _, p_val = stats.ttest_ind(c5v["gain"], c5b["gain"], equal_var=False)
    assert diff_gain > 7.5, f"Expected diff_gain > 7.5, got {diff_gain:.2f}"
    assert ci_low > 0.0, f"Bootstrap 95% CI must stay strictly > 0, got [{ci_low:.2f}, {ci_high:.2f}]"
    assert p_val < 0.001, f"Expected p < 0.001, got {p_val}"

    # Check rebalance projection +1h to 5.1.2.16
    post_hat_list = []
    projected_5v = 0.0
    for cls_name, cls_df in g16.groupby("class_name"):
        eff = max(cls_df["gain"].mean() / cls_df["actual_hours"].iloc[0], 0.5)
        p = cls_df["post_score"].to_numpy()
        p_hat = np.clip(p + 1.0 * 0.75 * eff * (1.0 - p / 115.0), 0.0, 100.0)
        if cls_name == "5В":
            projected_5v = float((p_hat >= 60.0).mean() * 100.0)
        post_hat_list.append(p_hat)
    assert projected_5v < 95.0, f"Expected realistic 5В projected mastery < 95%, got {projected_5v:.1f}%"
    projected_16 = (np.concatenate(post_hat_list) >= 60.0).mean() * 100.0
    lift = projected_16 - mastery_16
    assert lift >= 15.0, f"Expected rebalance mastery lift >= 15pp, got {lift:.2f}pp ({mastery_16:.1f}% -> {projected_16:.1f}%)"

    # Check 5.1.2.17 donor retention (-1h)
    g17 = df[df["goal_code"] == "5.1.2.17"].copy()
    g17["gain"] = g17["post_score"] - g17["pre_score"]
    mastery_17 = (g17["post_score"] >= 60.0).mean() * 100.0
    assert mastery_17 >= 89.0, f"Expected 5.1.2.17 mastery >= 89%, got {mastery_17:.2f}%"

    post_hat_17 = []
    for _, cls_df in g17.groupby("class_name"):
        eff = max(cls_df["gain"].mean() / cls_df["actual_hours"].iloc[0], 0.5)
        p = cls_df["post_score"].to_numpy()
        p_hat = np.clip(p - 1.0 * 0.75 * eff * (1.0 - p / 115.0), 0.0, 100.0)
        post_hat_17.append(p_hat)
    projected_17 = (np.concatenate(post_hat_17) >= 60.0).mean() * 100.0
    assert projected_17 >= 85.0, f"Expected 5.1.2.17 after -1h >= 85%, got {projected_17:.2f}%"

    # Check total review hours budget == 10
    total_review = df.groupby("goal_code")["review_hours_plan"].first().sum()
    assert total_review == 10, f"Expected total review hours == 10, got {total_review}"

    # Print summary for verification
    print("=== OquPulse Synthetic Dataset Summary ===")
    for g_code, g_df in df.groupby("goal_code"):
        m = (g_df["post_score"] >= 60.0).mean() * 100.0
        rev_h = g_df["review_hours_plan"].iloc[0]
        print(f"Goal {g_code}: mastery={m:.1f}% (n={len(g_df)}), pre={g_df['pre_score'].mean():.1f}, post={g_df['post_score'].mean():.1f}, review_h={rev_h}")
    print(f"--- 5.1.2.16 Simpson Check ---")
    print(f"Naive Ed1 post={ed1_naive['post_score'].mean():.2f} (mastery={(ed1_naive['post_score']>=60).mean()*100:.1f}%) vs Ed2 post={ed2_naive['post_score'].mean():.2f} (mastery={(ed2_naive['post_score']>=60).mean()*100:.1f}%)")
    print(f"5A: pre={c5a['pre_score'].mean():.1f}, post={c5a['post_score'].mean():.1f}, gain={c5a['gain'].mean():.1f}")
    print(f"5B: pre={c5b['pre_score'].mean():.1f}, post={c5b['post_score'].mean():.1f}, gain={c5b['gain'].mean():.1f}")
    print(f"5V: pre={c5v['pre_score'].mean():.1f}, post={c5v['post_score'].mean():.1f}, gain={c5v['gain'].mean():.1f}")
    print(f"5AE: pre={c5ae['pre_score'].mean():.1f}, post={c5ae['post_score'].mean():.1f}, gain={c5ae['gain'].mean():.1f}, n={len(c5ae)}")
    print(f"FairMatch (5V - 5B): diff_gain=+{diff_gain:.2f}, 95% CI=[+{ci_low:.2f}, +{ci_high:.2f}], p={p_val:.6f}")
    print(f"Rebalance +1h on 5.1.2.16: {mastery_16:.1f}% -> {projected_16:.1f}% (+{lift:.1f}pp)")
    print(f"Rebalance -1h on 5.1.2.17: {mastery_17:.1f}% -> {projected_17:.1f}%")
    print("ALL ASSERTIONS PASSED!")


def main() -> None:
    df = build_dataset(seed=42)
    verify_dataset_invariants(df)
    OUTPUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUTPUT_CSV, index=False, encoding="utf-8")
    print(f"Saved dataset to {OUTPUT_CSV}")


if __name__ == "__main__":
    main()
