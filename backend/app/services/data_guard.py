"""CSV validation, quality guardrails, and in-memory dataset store."""

from __future__ import annotations

import io
import json
from pathlib import Path
import re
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

COLUMN_ALIASES: dict[str, str] = {
    # student_id
    "student_id": "student_id",
    "ученик (id)": "student_id",
    "ученик": "student_id",
    "код ученика": "student_id",
    "номер ученика": "student_id",
    "оқушы (id)": "student_id",
    "оқушы": "student_id",
    "оқушы коды": "student_id",
    # class_name
    "class_name": "class_name",
    "класс": "class_name",
    "сынып": "class_name",
    # language
    "language": "language",
    "язык": "language",
    "язык обучения": "language",
    "тіл": "language",
    "оқыту тілі": "language",
    # goal_code
    "goal_code": "goal_code",
    "код темы": "goal_code",
    "тема": "goal_code",
    "код цели": "goal_code",
    "тақырып коды": "goal_code",
    "мақсат коды": "goal_code",
    # textbook_edition
    "textbook_edition": "textbook_edition",
    "учебник": "textbook_edition",
    "издание": "textbook_edition",
    "оқулық": "textbook_edition",
    "басылым": "textbook_edition",
    # actual_hours
    "actual_hours": "actual_hours",
    "уроков проведено": "actual_hours",
    "уроков": "actual_hours",
    "проведено часов": "actual_hours",
    "өткізілген сағат": "actual_hours",
    "өтілген сабақ": "actual_hours",
    # review_hours_plan
    "review_hours_plan": "review_hours_plan",
    "часов на повторение": "review_hours_plan",
    "повторение (ч)": "review_hours_plan",
    "қайталау сағаты": "review_hours_plan",
    "қайталау (сағ)": "review_hours_plan",
    # pre_score
    "pre_score": "pre_score",
    "входной балл": "pre_score",
    "вход (0-100)": "pre_score",
    "кіріс балл": "pre_score",
    "кіріс (0-100)": "pre_score",
    # post_score
    "post_score": "post_score",
    "итоговый балл": "post_score",
    "итог (0-100)": "post_score",
    "қорытынды балл": "post_score",
    "қорытынды (0-100)": "post_score",
}


def _normalize_headers(df: pd.DataFrame) -> pd.DataFrame:
    rename_map: dict[str, str] = {}
    for col in df.columns:
        key = str(col).strip().lower()
        if key in COLUMN_ALIASES:
            rename_map[col] = COLUMN_ALIASES[key]
    if rename_map:
        df = df.rename(columns=rename_map)
    return df


def _normalize_language(val: str) -> str:
    low = val.strip().lower()
    if low in ("ru", "рус", "рус.", "русский", "рус. яз.", "орыс", "орыс тілі"):
        return "RU"
    if low in ("kz", "каз", "каз.", "казахский", "каз. яз.", "қаз", "қазақ", "қазақ тілі", "қаз. тілі"):
        return "KZ"
    return val.strip()


def build_teacher_template_xlsx(lang: str = "ru") -> bytes:
    """Create a friendly, human-readable Excel (.xlsx) template with examples & instructions."""
    import openpyxl
    from openpyxl.styles import Alignment, Font, PatternFill

    is_kz = lang == "kz"
    wb = openpyxl.Workbook()

    # Sheet 1: Ready-to-fill journal
    ws = wb.active
    ws.title = "Журнал (толтыру)" if is_kz else "Журнал (заполнить)"

    headers = (
        [
            "Оқушы (ID)",
            "Сынып",
            "Оқыту тілі",
            "Тақырып коды",
            "Оқулық",
            "Өткізілген сағат",
            "Қайталау сағаты",
            "Кіріс балл",
            "Қорытынды балл",
        ]
        if is_kz
        else [
            "Ученик (ID)",
            "Класс",
            "Язык обучения",
            "Код темы",
            "Учебник",
            "Уроков проведено",
            "Часов на повторение",
            "Входной балл",
            "Итоговый балл",
        ]
    )
    ws.append(headers)

    header_fill = PatternFill(start_color="0F766E", end_color="0F766E", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=11)
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    sample_rows = [
        ["Уч-01" if not is_kz else "Оқ-01", "5Б", "Русский" if not is_kz else "Орыс", "5.1.2.16", "Издание 1" if not is_kz else "1-басылым", 4, 1, 48, 56],
        ["Уч-02" if not is_kz else "Оқ-02", "5Б", "Русский" if not is_kz else "Орыс", "5.1.2.16", "Издание 1" if not is_kz else "1-басылым", 4, 1, 52, 64],
        ["Уч-01" if not is_kz else "Оқ-01", "5Б", "Русский" if not is_kz else "Орыс", "5.1.2.17", "Издание 1" if not is_kz else "1-басылым", 3, 3, 75, 92],
        ["Уч-02" if not is_kz else "Оқ-02", "5Б", "Русский" if not is_kz else "Орыс", "5.1.2.17", "Издание 1" if not is_kz else "1-басылым", 3, 3, 80, 95],
        ["Уч-03" if not is_kz else "Оқ-03", "5В", "Русский" if not is_kz else "Орыс", "5.1.2.16", "Издание 2" if not is_kz else "2-басылым", 4, 1, 47, 68],
    ]
    for r in sample_rows:
        ws.append(r)

    widths = [15, 10, 16, 15, 16, 18, 21, 15, 16]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[openpyxl.utils.get_column_letter(i)].width = w

    # Sheet 2: Simple plain-language guide
    ws2 = wb.create_sheet("Нұсқаулық" if is_kz else "Инструкция")
    ws2.append(
        ["Баған атауы", "Не жазу керек?", "Мысал"]
        if is_kz
        else ["Название колонки", "Что сюда писать?", "Пример"]
    )
    for col_idx in range(1, 4):
        c = ws2.cell(row=1, column=col_idx)
        c.fill = header_fill
        c.font = header_font

    guide_rows = (
        [
            ["Оқушы (ID)", "Оқушының аты-жөнінсіз шартты нөмірі (дербес дерексіз).", "Оқ-01, Оқ-02"],
            ["Сынып", "Сыныптың атауы.", "5А, 5Б, 5Ә"],
            ["Оқыту тілі", "«Қазақ» (немесе KZ) / «Орыс» (немесе RU).", "Қазақ / Орыс"],
            ["Тақырып коды", "ҮОБ бойынша оқу мақсатының коды (5-сынып бөлшектер: 5.1.2.14 – 5.1.2.18).", "5.1.2.16"],
            ["Оқулық", "Сынып оқитын оқулықтың атауы немесе басылымы.", "1-басылым / Атамұра"],
            ["Өткізілген сағат", "Осы тақырыпқа сыныпта өтілген сабақ саны (бүтін сан).", "4"],
            ["Қайталау сағаты", "КТЖ жоспары бойынша қайталауға бөлінген сағат (бүтін сан).", "1"],
            ["Кіріс балл", "Тақырып басындағы диагностика нәтижесі (0-ден 100-ге дейін).", "48"],
            ["Қорытынды балл", "БЖБ / бақылау нәтижесі (0-ден 100-ге дейін).", "64"],
        ]
        if is_kz
        else [
            ["Ученик (ID)", "Условный номер ученика без ФИО и ИИН (имена можно подключить потом локально).", "Уч-01, Уч-02"],
            ["Класс", "Название класса.", "5А, 5Б, 5В"],
            ["Язык обучения", "Пишите «Русский» (или RU) / «Казахский» (или KZ).", "Русский"],
            ["Код темы", "Код цели из программы 5 класса (дроби: 5.1.2.14 – 5.1.2.18).", "5.1.2.16"],
            ["Учебник", "Название или издание учебника, по которому учится класс.", "Издание 1 / Атамұра"],
            ["Уроков проведено", "Сколько уроков фактически провели по теме в классе (целое число).", "4"],
            ["Часов на повторение", "Сколько часов заложено на повторение этой темы в КТП (целое число).", "1"],
            ["Входной балл", "Результат входной проверки до изучения темы (от 0 до 100).", "48"],
            ["Итоговый балл", "Результат СОР или итоговой работы по теме (от 0 до 100).", "64"],
        ]
    )
    for r in guide_rows:
        ws2.append(r)

    ws2.column_dimensions["A"].width = 22
    ws2.column_dimensions["B"].width = 64
    ws2.column_dimensions["C"].width = 24

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


class DataValidationError(ValueError):
    """Raised when uploaded CSV fails schema or domain validation."""


def validate_and_parse_csv(content_bytes: bytes, filename: str = "upload.csv") -> tuple[pd.DataFrame, DataQualityReport]:
    """Validate uploaded CSV or Excel (.xlsx) bytes and return clean DataFrame + quality report."""
    if not content_bytes:
        raise DataValidationError("Uploaded file is empty.")

    lower_name = filename.lower()
    if lower_name.endswith(".xls"):
        raise DataValidationError(
            "Legacy .xls format is not supported. Please save the file as .xlsx or .csv."
        )

    if lower_name.endswith(".xlsx"):
        try:
            df = pd.read_excel(
                io.BytesIO(content_bytes),
                engine="openpyxl",
                dtype=str,
            )
        except Exception as exc:
            raise DataValidationError(f"Malformed Excel file ({filename}): {exc}") from exc
    else:
        try:
            text = content_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            try:
                text = content_bytes.decode("cp1251")
            except UnicodeDecodeError as exc:
                raise DataValidationError("Unable to decode CSV as UTF-8 or Windows-1251.") from exc

        try:
            df = pd.read_csv(io.StringIO(text), dtype=str)
        except Exception as exc:
            raise DataValidationError(f"Malformed CSV ({filename}): {exc}") from exc

    df = _normalize_headers(df)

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

    df["language"] = df["language"].map(_normalize_language)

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
    if ((df["actual_hours"] % 1) != 0).any():
        raise DataValidationError("'actual_hours' must be whole integers (fractional hours are not allowed).")
    if (df["review_hours_plan"] < 0).any():
        raise DataValidationError("'review_hours_plan' must be >= 0 for all rows.")
    if ((df["review_hours_plan"] % 1) != 0).any():
        raise DataValidationError("'review_hours_plan' must be whole integers (fractional hours are not allowed).")

    df["actual_hours"] = df["actual_hours"].astype(int)
    df["review_hours_plan"] = df["review_hours_plan"].astype(int)
    df["pre_score"] = df["pre_score"].astype(float)
    df["post_score"] = df["post_score"].astype(float)

    # Cross-row consistency checks
    student_inconsistent = df.groupby("student_id")[["class_name", "language", "textbook_edition"]].nunique()
    bad_students = student_inconsistent[(student_inconsistent > 1).any(axis=1)].index.tolist()
    if bad_students:
        sample_ids = ", ".join(bad_students[:5])
        raise DataValidationError(
            f"Inconsistent class/language/edition across rows for student_id(s): {sample_ids}. "
            "Each student must belong to a single class, language, and textbook edition."
        )

    class_inconsistent = df.groupby("class_name")[["language", "textbook_edition"]].nunique()
    bad_classes = class_inconsistent[(class_inconsistent > 1).any(axis=1)].index.tolist()
    if bad_classes:
        sample_cls = ", ".join(bad_classes[:5])
        raise DataValidationError(
            f"Inconsistent language or textbook_edition within class(es): {sample_cls}. "
            "Each class must have a single language and textbook edition."
        )

    cls_goal_hours = df.groupby(["class_name", "goal_code"])["actual_hours"].nunique()
    bad_cls_goals = cls_goal_hours[cls_goal_hours > 1].index.tolist()
    if bad_cls_goals:
        sample_cg = ", ".join(f"{c}/{g}" for c, g in bad_cls_goals[:5])
        raise DataValidationError(
            f"Inconsistent 'actual_hours' within (class_name, goal_code): {sample_cg}. "
            "All students in the same class and goal must share the same actual_hours."
        )

    goal_plan_hours = df.groupby("goal_code")["review_hours_plan"].nunique()
    bad_plan_goals = goal_plan_hours[goal_plan_hours > 1].index.tolist()
    if bad_plan_goals:
        sample_pg = ", ".join(bad_plan_goals[:5])
        raise DataValidationError(
            f"Inconsistent 'review_hours_plan' within goal_code(s): {sample_pg}. "
            "Each goal must have a single review_hours_plan across all rows."
        )

    warnings: list[str] = []
    class_counts = df.groupby("class_name")["student_id"].nunique()
    for cls_name, cnt in class_counts.items():
        if cnt < SMALL_SAMPLE_THRESHOLD:
            warnings.append(f"Класс {cls_name}: малая выборка (n={int(cnt)} < {SMALL_SAMPLE_THRESHOLD}).")

    non_std_langs = sorted(set(df["language"].unique()) - {"RU", "KZ"})
    if non_std_langs:
        warnings.append(f"Нестандартные коды языка обучения: {', '.join(non_std_langs)} (ожидаются RU/KZ).")

    goal_code_pattern = re.compile(r"^\d+\.\d+\.\d+\.\d+$")
    non_std_goals = [g for g in sorted(df["goal_code"].unique()) if not goal_code_pattern.match(g)]
    if non_std_goals:
        warnings.append(f"Коды целей вне формата ТУП (X.X.X.X): {', '.join(non_std_goals[:5])}.")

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
        self.session_csv_path = csv_path.parent / ".active_session.csv"
        self.session_meta_path = csv_path.parent / ".active_session.meta.json"

        if self.session_csv_path.exists():
            try:
                saved_name = self.default_source_name
                if self.session_meta_path.exists():
                    saved_name = json.loads(self.session_meta_path.read_text(encoding="utf-8")).get(
                        "source_name", self.default_source_name
                    )
                self.active_df, self.active_quality = validate_and_parse_csv(
                    self.session_csv_path.read_bytes(),
                    filename=saved_name,
                )
                self.active_source_name = saved_name
                return
            except Exception:
                # Fall back to default dataset if local session snapshot is corrupted
                self.session_csv_path.unlink(missing_ok=True)
                self.session_meta_path.unlink(missing_ok=True)

        self.active_source_name = csv_path.name
        self.active_df, self.active_quality = validate_and_parse_csv(
            csv_path.read_bytes(),
            filename=csv_path.name,
        )

    def _persist_session(self) -> None:
        self.session_csv_path.write_bytes(self.to_csv_bytes())
        self.session_meta_path.write_text(
            json.dumps({"source_name": self.active_source_name}, ensure_ascii=False),
            encoding="utf-8",
        )

    def reset_to_default(self) -> DataQualityReport:
        self.session_csv_path.unlink(missing_ok=True)
        self.session_meta_path.unlink(missing_ok=True)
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
        self._persist_session()
        return report

    def to_csv_bytes(self) -> bytes:
        return self.active_df.to_csv(index=False).encode("utf-8-sig")

    def to_xlsx_bytes(self) -> bytes:
        buf = io.BytesIO()
        with pd.ExcelWriter(buf, engine="openpyxl") as writer:
            self.active_df.to_excel(writer, index=False, sheet_name="Diagnostic")
        return buf.getvalue()

    def update_row_scores(
        self,
        student_id: str,
        goal_code: str,
        pre_score: float,
        post_score: float,
    ) -> dict:
        mask = (self.active_df["student_id"] == student_id) & (self.active_df["goal_code"] == goal_code)
        if not mask.any():
            raise DataValidationError(f"Row not found for student_id='{student_id}', goal_code='{goal_code}'.")
        if not (0.0 <= pre_score <= 100.0) or not (0.0 <= post_score <= 100.0):
            raise DataValidationError("Scores must be in range [0, 100].")
        self.active_df.loc[mask, "pre_score"] = round(float(pre_score), 1)
        self.active_df.loc[mask, "post_score"] = round(float(post_score), 1)
        self._persist_session()
        return self.active_df.loc[mask].iloc[0].to_dict()
