"""Comprehensive pytest suite for OquPulse deterministic engine and FastAPI endpoints."""

from __future__ import annotations

from fastapi.testclient import TestClient
import pytest

from app.main import app


@pytest.fixture(autouse=True)
def reset_store_after_test():
    with TestClient(app) as client:
        client.post("/api/v1/dataset/reset")
        yield client
        client.post("/api/v1/dataset/reset")


def test_health_and_overview(reset_store_after_test: TestClient) -> None:
    client = reset_store_after_test
    h = client.get("/api/v1/health")
    assert h.status_code == 200
    h_data = h.json()
    assert h_data["status"] == "ok"
    assert h_data["students"] == 92
    assert h_data["rows"] == 460

    ov = client.get("/api/v1/overview?threshold=60")
    assert ov.status_code == 200
    data = ov.json()
    assert data["total_students"] == 92
    assert data["total_classes"] == 4
    assert data["total_review_hours"] == 10
    assert len(data["goals"]) == 5

    by_code = {g["goal_code"]: g for g in data["goals"]}
    assert by_code["5.1.2.16"]["status"] == "critical"
    assert 41.0 <= by_code["5.1.2.16"]["mastery_rate"] <= 47.0
    assert by_code["5.1.2.16"]["sample_size"] == 92
    assert by_code["5.1.2.17"]["status"] == "strong"
    assert by_code["5.1.2.17"]["mastery_rate"] >= 90.0
    assert by_code["5.1.2.18"]["at_risk_due_to_prereq"] is True


def test_compare_editions_simpson_and_fairmatch(reset_store_after_test: TestClient) -> None:
    client = reset_store_after_test
    res = client.get("/api/v1/compare-editions?goal_code=5.1.2.16&baseline_tol=5.0&threshold=60")
    assert res.status_code == 200
    data = res.json()

    assert data["naive_winner"] == "Edition_1"
    assert data["fair_match_winner"] == "Edition_2"
    assert data["simpson_reversal_detected"] is True
    assert len(data["fair_match_pairs"]) == 1

    pair = data["fair_match_pairs"][0]
    assert pair["pair_id"] == "5Б_vs_5В"
    assert pair["language"] == "RU"
    assert pair["hours_equal"] is True
    assert pair["diff_gain"] > 5.0
    assert pair["diff_gain_ci_low"] > 0.0
    assert pair["p_value"] < 0.001
    assert "p < 0.001" in pair["explanation_ru"]
    assert "p=0.0000" not in pair["explanation_ru"]
    assert pair["traffic_light"] == "green"

    isolated = {c["class_name"]: c for c in data["isolated_classes"]}
    assert "5А" in isolated
    assert "no_baseline_pair" in isolated["5А"]["reason_codes"]
    assert "5Ә" in isolated
    assert isolated["5Ә"]["is_small_sample"] is True
    assert isolated["5Ә"]["n"] == 11
    assert isolated["5Ә"]["actual_hours"] == 3
    assert "small_sample" in isolated["5Ә"]["reason_codes"]

    assert len(data["loco_stress_test"]) == 4
    loco_by_drop = {r["dropped_class"]: r for r in data["loco_stress_test"]}
    assert loco_by_drop["5А"]["verdict_stable"] is True
    assert loco_by_drop["5Ә"]["verdict_stable"] is True


def test_rebalance_invariant_and_projection(reset_store_after_test: TestClient) -> None:
    client = reset_store_after_test
    res = client.post(
        "/api/v1/rebalance",
        json={"donor_goal": "5.1.2.17", "target_goal": "5.1.2.16", "hours_delta": 1, "threshold": 60},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["total_hours_before"] == 10
    assert data["total_hours_after"] == 10
    assert data["budget_invariant_ok"] is True

    by_code = {g["goal_code"]: g for g in data["goals_plan"]}
    assert by_code["5.1.2.16"]["hours_before"] == 1
    assert by_code["5.1.2.16"]["hours_after"] == 2
    assert by_code["5.1.2.16"]["mastery_diff"] >= 15.0
    assert by_code["5.1.2.16"]["students_gained"] >= 14
    assert by_code["5.1.2.17"]["hours_before"] == 3
    assert by_code["5.1.2.17"]["hours_after"] == 2
    assert by_code["5.1.2.17"]["mastery_after"] >= 85.0
    assert len(data["borderline_students"]) == by_code["5.1.2.16"]["students_gained"]
    assert data["deep_gap_count"] > 0
    proj_by_cls = {c["class_name"]: c for c in data["target_class_projections"]}
    assert proj_by_cls["5В"]["mastery_after"] < 95.0

    # Budget violation must be rejected with HTTP 400
    bad = client.post(
        "/api/v1/rebalance",
        json={
            "custom_allocations": {
                "5.1.2.14": 2,
                "5.1.2.15": 2,
                "5.1.2.16": 3,
                "5.1.2.17": 3,
                "5.1.2.18": 2,
            },
            "threshold": 60,
        },
    )
    assert bad.status_code == 400


def test_ai_task_mapping_and_bilingual_pack(reset_store_after_test: TestClient) -> None:
    client = reset_store_after_test
    tasks = client.get("/api/v1/tasks")
    assert tasks.status_code == 200
    assert len(tasks.json()) == 10

    mapped = client.post(
        "/api/v1/ai/map-task",
        json={
            "task_text": "Сравните 7/12 и 5/8, предварительно приведя к НОЗ, а также смешанные числа 2 3/4 и 2 5/6.",
            "lang": "ru",
        },
    )
    assert mapped.status_code == 200
    m_data = mapped.json()
    assert m_data["goal_code"] == "5.1.2.16"
    assert m_data["modo_level"] in ("B", "C")

    # Regression: bare "и" must not match inside "вида"
    basic_reduce = client.post(
        "/api/v1/ai/map-task",
        json={"task_text": "Сократите дробь 12/18 до несократимого вида.", "lang": "ru"},
    )
    assert basic_reduce.status_code == 200
    assert basic_reduce.json()["goal_code"] == "5.1.2.14"
    assert basic_reduce.json()["modo_level"] == "A"

    for lang in ("ru", "kz"):
        pack = client.post(
            "/api/v1/ai/methodologist-pack",
            json={"lang": lang, "donor_goal": "5.1.2.17", "target_goal": "5.1.2.16", "hours_delta": 1},
        )
        assert pack.status_code == 200
        p_data = pack.json()
        assert p_data["lang"] == lang
        assert "399" in p_data["normative_header"]
        assert ("МОДО" in p_data["normative_header"]) or ("ББЖМ" in p_data["normative_header"])
        assert "5.1.2.16" in p_data["memo_summary"]
        assert len(p_data["lesson_stages"]) == 4
        assert p_data["verified_numbers"]["total_hours_after"] == 10
        if lang == "kz":
            assert all("Уровень" not in st["modo_level"] for st in p_data["lesson_stages"])


def test_dataset_preview_upload_and_reset(reset_store_after_test: TestClient) -> None:
    client = reset_store_after_test
    prev = client.get("/api/v1/dataset/preview?class_name=5Ә&goal_code=5.1.2.16")
    assert prev.status_code == 200
    assert prev.json()["total_matching_rows"] == 11

    dl = client.get("/api/v1/dataset/download")
    assert dl.status_code == 200
    assert "student_id,class_name" in dl.text

    # Reject malformed CSV
    bad_csv = b"col1,col2\n1,2\n"
    bad_up = client.post("/api/v1/dataset/upload", files={"file": ("bad.csv", bad_csv, "text/csv")})
    assert bad_up.status_code == 400

    # Upload modified valid CSV and verify recalculation
    valid_csv = dl.content.decode("utf-8-sig")
    up = client.post(
        "/api/v1/dataset/upload",
        files={"file": ("custom_modo.csv", valid_csv.encode("utf-8"), "text/csv")},
    )
    assert up.status_code == 200
    assert up.json()["rows"] == 460

    rst = client.post("/api/v1/dataset/reset")
    assert rst.status_code == 200
    assert client.get("/api/v1/health").json()["dataset_source"] == "synthetic_modo_5grade.csv"


def test_tolerance_sensitivity_verdict_is_stable(reset_store_after_test: TestClient) -> None:
    client = reset_store_after_test
    r = client.get("/api/v1/compare-editions/sensitivity?goal_code=5.1.2.16")
    assert r.status_code == 200
    data = r.json()
    by_tol = {row["baseline_tol"]: row for row in data["rows"]}
    assert by_tol[5.0]["pair_ids"] == ["5Б_vs_5В"]
    assert by_tol[2.0]["pairs_count"] == 1
    assert by_tol[30.0]["pairs_count"] == 2
    assert data["stable_winner"] == "Edition_2"
    assert client.get("/api/v1/compare-editions/sensitivity?goal_code=nope").status_code == 400


def test_rebalance_forecast_range_brackets_point_estimate(reset_store_after_test: TestClient) -> None:
    client = reset_store_after_test
    r = client.post(
        "/api/v1/rebalance",
        json={"donor_goal": "5.1.2.17", "target_goal": "5.1.2.16", "hours_delta": 1},
    ).json()
    target = next(g for g in r["goals_plan"] if g["goal_code"] == "5.1.2.16")
    assert r["target_mastery_after_low"] <= target["mastery_after"] <= r["target_mastery_after_high"]
    assert r["target_mastery_after_low"] < r["target_mastery_after_high"]
    assert r["total_hours_before"] == r["total_hours_after"] == 10
