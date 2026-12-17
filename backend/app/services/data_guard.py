"""CSV validation, quality guardrails, and in-memory dataset store."""

from __future__ import annotations

import io
import json
from pathlib import Path
import pandas as pd

from app.config import (
    DEFAULT_CSV_PATH,
    SAMPLE_TASKS_PATH,
    SMALL_SAMPLE_THRESHOLD,
    TUP_GOALS_PATH,
)
from app.schemas import DataQualityReport


REQUIRED_COLUMNS = [
    "student_id",
    "class_name",
    "language",
    "goal_code",
    "textbook_edition",
    "actual_hours",
    "review_hours_plan",
    "pre_score",
    "post_score",
]


class DataValidationError(ValueError):
    """Raised when uploaded CSV fails schema or domain validation."""


def validate_and_parse_csv(content_bytes: bytes, filename: str = "upload.csv") -> tuple[pd.DataFrame, DataQualityReport]:
    """Validate uploaded CSV bytes and return clean DataFrame + quality report."""
    if not content_bytes:
        raise DataValidationError("Uploaded CSV file is empty.")

    try:
        text = content_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = content_bytes.decode("cp1251")
        except UnicodeDecodeError as exc:
            raise DataValidationError("Unable to decode CSV as UTF-8 or Windows-1251.") from exc

    try:
        df = pd.read_csv(io.StringIO(text), dtype={"goal_code": str, "student_id": str, "class_name": str})
    except Exception as exc:
        raise DataValidationError(f"Malformed CSV ({filename}): {exc}") from exc

    missing = [col for col in REQUIRED_COLUMNS if col not in df.columns]
    if missing:
        raise DataValidationError(f"Missing required columns: {', '.join(missing)}")

    if df.empty:
        raise DataValidationError("CSV contains headers only and no data rows.")

    df = df[REQUIRED_COLUMNS].copy()
    if df.isna().any().any():
        null_cols = [col for col in REQUIRED_COLUMNS if df[col].isna().any()]
        raise DataValidationError(f"Null or missing values found in columns: {', '.join(null_cols)}")

    for col in ("student_id", "class_name", "language", "goal_code", "textbook_edition"):
        df[col] = df[col].astype(str).str.strip()
        if (df[col] == "").any():
            raise DataValidationError(f"Empty string values found in column '{col}'.")

    dup_count = int(df.duplicated(subset=["student_id", "goal_code"]).sum())
    if dup_count > 0:
        raise DataValidationError(
            f"Duplicate (student_id, goal_code) rows detected ({dup_count} duplicate row(s)). "
            "Each student must have at most one record per goal."
        )

    for num_col in ("pre_score", "post_score", "actual_hours", "review_hours_plan"):
        df[num_col] = pd.to_numeric(df[num_col], errors="coerce")
        if df[num_col].isna().any():
            raise DataValidationError(f"Non-numeric values found in column '{num_col}'.")

    if ((df["pre_score"] < 0) | (df["pre_score"] > 100)).any():
        raise DataValidationError("All 'pre_score' values must be in range [0, 100].")
    if ((df["post_score"] < 0) | (df["post_score"] > 100)).any():
        raise DataValidationError("All 'post_score' values must be in range [0, 100].")

    if (df["actual_hours"] < 1).any():
        raise DataValidationError("'actual_hours' must be >= 1 for all rows.")
    if (df["review_hours_plan"] < 0).any():
        raise DataValidationError("'review_hours_plan' must be >= 0 for all rows.")

    df["actual_hours"] = df["actual_hours"].round().astype(int)
    df["review_hours_plan"] = df["review_hours_plan"].round().astype(int)
    df["pre_score"] = df["pre_score"].astype(float)
    df["post_score"] = df["post_score"].astype(float)

    warnings: list[str] = []
    class_counts = df.groupby("class_name")["student_id"].nunique()
    for cls_name, cnt in class_counts.items():
        if cnt < SMALL_SAMPLE_THRESHOLD:
            warnings.append(f"Класс {cls_name}: малая выборка (n={int(cnt)} < {SMALL_SAMPLE_THRESHOLD}).")

    report = DataQualityReport(
        valid=True,
        rows=int(len(df)),
        students=int(df["student_id"].nunique()),
        classes=sorted(df["class_name"].unique().tolist()),
        goals=sorted(df["goal_code"].unique().tolist()),
        warnings=warnings,
    )
    return df, report


class DatasetStore:
    """In-memory store holding normative TUP metadata, sample tasks, and active diagnostic DataFrame."""

    def __init__(
        self,
        tup_path: Path = TUP_GOALS_PATH,
        csv_path: Path = DEFAULT_CSV_PATH,
        tasks_path: Path = SAMPLE_TASKS_PATH,
    ) -> None:
        with tup_path.open("r", encoding="utf-8") as f:
            self.tup_meta: dict = json.load(f)
        with tasks_path.open("r", encoding="utf-8") as f:
            self.sample_tasks: list[dict] = json.load(f)

        self.default_csv_path = csv_path
        self.default_source_name = csv_path.name
        self.active_source_name = csv_path.name
        self.active_df, self.active_quality = validate_and_parse_csv(
            csv_path.read_bytes(),
            filename=csv_path.name,
        )

    def reset_to_default(self) -> DataQualityReport:
        self.active_df, self.active_quality = validate_and_parse_csv(
            self.default_csv_path.read_bytes(),
            filename=self.default_source_name,
        )
        self.active_source_name = self.default_source_name
        return self.active_quality

    def load_uploaded_csv(self, content_bytes: bytes, filename: str) -> DataQualityReport:
        df, report = validate_and_parse_csv(content_bytes, filename=filename)
        self.active_df = df
        self.active_quality = report
        self.active_source_name = filename or "uploaded.csv"
        return report

    def to_csv_bytes(self) -> bytes:
        return self.active_df.to_csv(index=False).encode("utf-8-sig")
