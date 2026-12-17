"""Generative synthetic dataset builder for OquPulse (5th grade MODO/SOR format).

Generates data/synthetic_modo_5grade.csv (92 students x 5 TUP goals = 460 rows)
from an explicit latent-ability generative process:
    pre_score  = class_baseline + goal_pre_offset + ability_weight * student_ability + eps_pre
    gain       = (base_gain_per_hour + edition_bonus_per_hour) * actual_hours + ability_gain * student_ability + eps_gain
    post_score = clip(pre_score + gain, 0, 100)

No hand-placed borderline clusters: student scores follow natural bell-shaped distributions
across foundation (<50), borderline (50-59), and mastered (>=60) bands.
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

    # 4 classes with distinct baseline ability profiles and textbook editions
    classes = [
        {"class_name": "5А", "prefix": "STU_5A", "language": "RU", "edition": "Edition_1", "n": 28, "base_pre": 67.5},
        {"class_name": "5Б", "prefix": "STU_5B", "language": "RU", "edition": "Edition_1", "n": 26, "base_pre": 47.0},
        {"class_name": "5В", "prefix": "STU_5V", "language": "RU", "edition": "Edition_2", "n": 27, "base_pre": 46.5},
        {"class_name": "5Ә", "prefix": "STU_5AE", "language": "KZ", "edition": "Edition_2", "n": 11, "base_pre": 40.5},
    ]

    # Generative parameters per TUP goal:
    # (review_hours_plan, actual_hours_by_lang, pre_offset, base_gain_per_h, ed2_bonus_per_h)
    goals_spec = {
        "5.1.2.14": {
            "review_hours": 2,
            "hours_ru": 3,
            "hours_kz": 3,
            "pre_offset": +6.5,
            "base_gain_per_h": 4.2,
            "ed2_bonus_per_h": 0.9,
        },
        "5.1.2.15": {
            "review_hours": 2,
            "hours_ru": 3,
            "hours_kz": 3,
            "pre_offset": +2.0,
            "base_gain_per_h": 3.6,
            "ed2_bonus_per_h": 0.8,
        },
        "5.1.2.16": {
            "review_hours": 1,
            "hours_ru": 4,
            "hours_kz": 3,
            "pre_offset": -7.5,
            "base_gain_per_h": 2.0,
            "ed2_bonus_per_h": 2.3,
        },
        "5.1.2.17": {
            "review_hours": 3,
            "hours_ru": 3,
            "hours_kz": 3,
            "pre_offset": +14.0,
            "base_gain_per_h": 4.0,
            "ed2_bonus_per_h": 0.5,
        },
        "5.1.2.18": {
            "review_hours": 2,
            "hours_ru": 4,
            "hours_kz": 3,
            "pre_offset": -2.5,
            "base_gain_per_h": 2.6,
            "ed2_bonus_per_h": 1.1,
        },
    }

    rows: list[dict] = []
    goal_order = ["5.1.2.14", "5.1.2.15", "5.1.2.16", "5.1.2.17", "5.1.2.18"]

    for cls in classes:
        cls_name = cls["class_name"]
        n = cls["n"]
        student_ids = [f"{cls['prefix']}_{idx:02d}" for idx in range(1, n + 1)]
        # Shared latent student ability across all 5 goals (natural within-student correlation)
        ability = rng.normal(0.0, 1.0, size=n)

        for goal_code in goal_order:
            spec = goals_spec[goal_code]
            actual_hours = spec["hours_kz"] if cls["language"] == "KZ" else spec["hours_ru"]
            ed_bonus = spec["ed2_bonus_per_h"] if cls["edition"] == "Edition_2" else 0.0

            pre_raw = (
                cls["base_pre"]
                + spec["pre_offset"]
                + 8.5 * ability
                + rng.normal(0.0, 4.0, size=n)
            )
            gain_raw = (
                (spec["base_gain_per_h"] + ed_bonus) * actual_hours
                + 1.2 * ability
                + rng.normal(0.0, 3.8, size=n)
            )
            pre_arr = _clip_round(pre_raw)
            post_arr = _clip_round(pre_arr + gain_raw)

            for i, sid in enumerate(student_ids):
                rows.append(
                    {
                        "student_id": sid,
                        "class_name": cls_name,
                        "language": cls["language"],
                        "goal_code": goal_code,
                        "textbook_edition": cls["edition"],
                        "actual_hours": int(actual_hours),
                        "review_hours_plan": int(spec["review_hours"]),
                        "pre_score": float(pre_arr[i]),
                        "post_score": float(post_arr[i]),
                    }
                )

    return pd.DataFrame(rows)


def verify_dataset_invariants(df: pd.DataFrame) -> None:
    assert len(df) == 460, f"Expected 460 rows, got {len(df)}"
    assert df["student_id"].nunique() == 92, f"Expected 92 students, got {df['student_id'].nunique()}"
    assert not df.isna().any().any(), "Unexpected NaNs in dataset"

    g16 = df[df["goal_code"] == "5.1.2.16"].copy()
    g16["gain"] = g16["post_score"] - g16["pre_score"]
    mastery_16 = (g16["post_score"] >= 60.0).mean() * 100.0
    below_50 = int((g16["post_score"] < 50.0).sum())
    border_50_60 = int(((g16["post_score"] >= 50.0) & (g16["post_score"] < 60.0)).sum())
    mastered_60 = int((g16["post_score"] >= 60.0).sum())

    assert 38.0 <= mastery_16 <= 52.0, f"5.1.2.16 mastery {mastery_16:.2f}% outside [38, 52]"
    assert below_50 >= 15, f"Expected realistic foundation group (<50) >= 15 students, got {below_50}"
    assert border_50_60 >= 12, f"Expected realistic borderline group (50-59) >= 12 students, got {border_50_60}"

    ed1_naive = g16[g16["textbook_edition"] == "Edition_1"]
    ed2_naive = g16[g16["textbook_edition"] == "Edition_2"]
    assert ed1_naive["post_score"].mean() > ed2_naive["post_score"].mean(), "Naive Edition_1 post must exceed Edition_2"

    c5b = g16[g16["class_name"] == "5Б"]
    c5v = g16[g16["class_name"] == "5В"]
    c5a = g16[g16["class_name"] == "5А"]
    c5ae = g16[g16["class_name"] == "5Ә"]

    assert abs(c5b["pre_score"].mean() - c5v["pre_score"].mean()) <= 5.0
    diff_gain = c5v["gain"].mean() - c5b["gain"].mean()
    ci_low, ci_high = _bootstrap_diff_ci(c5v["gain"].to_numpy(), c5b["gain"].to_numpy())
    _, p_val = stats.ttest_ind(c5v["gain"], c5b["gain"], equal_var=False)
    assert diff_gain > 6.5, f"Expected diff_gain > 6.5, got {diff_gain:.2f}"
    assert ci_low > 0.0, f"Bootstrap 95% CI must stay strictly > 0, got [{ci_low:.2f}, {ci_high:.2f}]"
    assert p_val < 0.001, f"Expected p < 0.001, got {p_val}"

    # Check rebalance projection +1h to 5.1.2.16
    post_hat_list = []
    for _, cls_df in g16.groupby("class_name"):
        eff = max(cls_df["gain"].mean() / cls_df["actual_hours"].iloc[0], 0.5)
        p = cls_df["post_score"].to_numpy()
        p_hat = np.clip(p + 1.0 * 0.75 * eff * (1.0 - p / 115.0), 0.0, 100.0)
        post_hat_list.append(p_hat)
    projected_16 = (np.concatenate(post_hat_list) >= 60.0).mean() * 100.0
    lift = projected_16 - mastery_16
    assert lift >= 2.0, f"Expected positive rebalance lift >= 2pp, got {lift:.2f}pp"

    # Check 5.1.2.17 donor retention (-1h)
    g17 = df[df["goal_code"] == "5.1.2.17"].copy()
    g17["gain"] = g17["post_score"] - g17["pre_score"]
    mastery_17 = (g17["post_score"] >= 60.0).mean() * 100.0
    assert mastery_17 >= 85.0, f"Expected 5.1.2.17 mastery >= 85%, got {mastery_17:.2f}%"

    total_review = df.groupby("goal_code")["review_hours_plan"].first().sum()
    assert total_review == 10, f"Expected total review hours == 10, got {total_review}"

    print("=== OquPulse Generative Synthetic Dataset Summary ===")
    for g_code, g_df in df.groupby("goal_code"):
        m = (g_df["post_score"] >= 60.0).mean() * 100.0
        rev_h = g_df["review_hours_plan"].iloc[0]
        print(f"Goal {g_code}: mastery={m:.1f}% (n={len(g_df)}), pre={g_df['pre_score'].mean():.1f}, post={g_df['post_score'].mean():.1f}, review_h={rev_h}")
    print(f"5.1.2.16 bands: <50={below_50}, 50-59={border_50_60}, >=60={mastered_60}")
    print(f"Naive Ed1 post={ed1_naive['post_score'].mean():.2f} vs Ed2 post={ed2_naive['post_score'].mean():.2f}")
    print(f"5A: pre={c5a['pre_score'].mean():.1f}, post={c5a['post_score'].mean():.1f}, gain={c5a['gain'].mean():.1f}")
    print(f"5B: pre={c5b['pre_score'].mean():.1f}, post={c5b['post_score'].mean():.1f}, gain={c5b['gain'].mean():.1f}")
    print(f"5V: pre={c5v['pre_score'].mean():.1f}, post={c5v['post_score'].mean():.1f}, gain={c5v['gain'].mean():.1f}")
    print(f"5AE: pre={c5ae['pre_score'].mean():.1f}, post={c5ae['post_score'].mean():.1f}, gain={c5ae['gain'].mean():.1f}, n={len(c5ae)}")
    print(f"FairMatch (5V - 5B): diff_gain=+{diff_gain:.2f}, 95% CI=[+{ci_low:.2f}, +{ci_high:.2f}], p={p_val:.6f}")
    print(f"Rebalance +1h on 5.1.2.16: {mastery_16:.1f}% -> {projected_16:.1f}% (+{lift:.1f}pp)")
    print("ALL ASSERTIONS PASSED!")


def main() -> None:
    df = build_dataset(seed=11)
    verify_dataset_invariants(df)
    OUTPUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUTPUT_CSV, index=False, encoding="utf-8")
    print(f"Saved dataset to {OUTPUT_CSV}")


if __name__ == "__main__":
    main()
