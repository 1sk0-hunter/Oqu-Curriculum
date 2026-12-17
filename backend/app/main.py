"""FastAPI entrypoint for OquPulse — Data-Driven Curriculum Copilot."""

from __future__ import annotations

from typing import Optional
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from app.config import (
    ALLOWED_ORIGINS,
    DEFAULT_BASELINE_TOLERANCE,
    DEFAULT_MASTERY_THRESHOLD,
    FALLBACK_MODE,
    GEMINI_MODEL,
)
from app.schemas import (
    CompareEditionsResponse,
    DataQualityReport,
    DatasetPreviewResponse,
    MethodologistPackRequest,
    MethodologistPackResponse,
    OverviewResponse,
    RebalanceRequest,
    RebalanceResponse,
    RowUpdateRequest,
    TaskItem,
    TaskMapRequest,
    TaskMapResponse,
    TeachingGroup,
    TeachingGroupStudent,
    TeachingGroupsResponse,
    TeachingStep,
)
from app.services.ai_copilot import generate_methodologist_pack, map_task_to_tup
from app.services.data_guard import DataValidationError, DatasetStore
from app.services.rebalancer import compute_rebalance
from app.services.stats_engine import compute_edition_comparison, compute_overview


app = FastAPI(
    title="OquPulse Curriculum Copilot API",
    version="0.1.0",
    description="Deterministic MODO/SOR statistical engine + AI methodologist copilot for Kazakhstan schools.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type"],
)

store = DatasetStore()


@app.get("/api/v1/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": "oqupulse-backend",
        "dataset_source": store.active_source_name,
        "rows": int(len(store.active_df)),
        "students": int(store.active_df["student_id"].nunique()),
        "gemini_model": GEMINI_MODEL,
        "fallback_mode": FALLBACK_MODE,
    }


@app.get("/api/v1/overview", response_model=OverviewResponse)
def get_overview(
    threshold: float = Query(default=DEFAULT_MASTERY_THRESHOLD, ge=40.0, le=85.0),
) -> OverviewResponse:
    return compute_overview(
        df=store.active_df,
        meta=store.tup_meta,
        source_name=store.active_source_name,
        threshold=threshold,
    )


@app.get("/api/v1/compare-editions", response_model=CompareEditionsResponse)
def get_compare_editions(
    goal_code: str = Query(default="5.1.2.16"),
    baseline_tol: float = Query(default=DEFAULT_BASELINE_TOLERANCE, ge=1.0, le=20.0),
    threshold: float = Query(default=DEFAULT_MASTERY_THRESHOLD, ge=40.0, le=85.0),
    edition_a: Optional[str] = Query(default=None),
    edition_b: Optional[str] = Query(default=None),
) -> CompareEditionsResponse:
    try:
        return compute_edition_comparison(
            df=store.active_df,
            meta=store.tup_meta,
            goal_code=goal_code,
            baseline_tol=baseline_tol,
            threshold=threshold,
            edition_a=edition_a,
            edition_b=edition_b,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/rebalance", response_model=RebalanceResponse)
def post_rebalance(req: RebalanceRequest) -> RebalanceResponse:
    try:
        return compute_rebalance(
            df=store.active_df,
            meta=store.tup_meta,
            donor_goal=req.donor_goal,
            target_goal=req.target_goal,
            hours_delta=req.hours_delta,
            custom_allocations=req.custom_allocations,
            threshold=req.threshold,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/v1/tasks", response_model=list[TaskItem])
def get_sample_tasks() -> list[TaskItem]:
    return [TaskItem(**item) for item in store.sample_tasks]


@app.post("/api/v1/ai/map-task", response_model=TaskMapResponse)
async def post_map_task(req: TaskMapRequest) -> TaskMapResponse:
    return await map_task_to_tup(
        task_text=req.task_text,
        lang=req.lang,
        goals_meta=store.tup_meta,
    )


@app.post("/api/v1/ai/methodologist-pack", response_model=MethodologistPackResponse)
async def post_methodologist_pack(req: MethodologistPackRequest) -> MethodologistPackResponse:
    try:
        overview = compute_overview(
            df=store.active_df,
            meta=store.tup_meta,
            source_name=store.active_source_name,
            threshold=req.threshold,
        )
        comparison = compute_edition_comparison(
            df=store.active_df,
            meta=store.tup_meta,
            goal_code=req.target_goal,
            baseline_tol=req.baseline_tol,
            threshold=req.threshold,
        )
        rebalance = compute_rebalance(
            df=store.active_df,
            meta=store.tup_meta,
            donor_goal=req.donor_goal,
            target_goal=req.target_goal,
            hours_delta=req.hours_delta,
            custom_allocations=req.custom_allocations,
            threshold=req.threshold,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return await generate_methodologist_pack(
        lang=req.lang,
        overview=overview,
        comparison=comparison,
        rebalance=rebalance,
    )


@app.get("/api/v1/dataset/preview", response_model=DatasetPreviewResponse)
def get_dataset_preview(
    class_name: Optional[str] = Query(default=None),
    goal_code: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=10, le=500),
) -> DatasetPreviewResponse:
    df = store.active_df
    if class_name:
        df = df[df["class_name"] == class_name]
    if goal_code:
        df = df[df["goal_code"] == goal_code]

    records = df.head(limit).to_dict(orient="records")
    return DatasetPreviewResponse(
        source_name=store.active_source_name,
        quality=store.active_quality,
        total_matching_rows=int(len(df)),
        rows=records,
    )


@app.get("/api/v1/dataset/download")
def download_dataset() -> Response:
    csv_bytes = store.to_csv_bytes()
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{store.active_source_name}"'},
    )


@app.get("/api/v1/dataset/download-xlsx")
def download_dataset_xlsx() -> Response:
    xlsx_bytes = store.to_xlsx_bytes()
    base_name = store.active_source_name.rsplit(".", 1)[0]
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{base_name}.xlsx"'},
    )


@app.patch("/api/v1/dataset/row")
def patch_dataset_row(req: RowUpdateRequest) -> dict:
    try:
        updated = store.update_row_scores(
            student_id=req.student_id,
            goal_code=req.goal_code,
            pre_score=req.pre_score,
            post_score=req.post_score,
        )
        return {"status": "updated", "row": updated}
    except DataValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/v1/teaching-groups", response_model=TeachingGroupsResponse)
def get_teaching_groups(
    goal_code: str = Query(default="5.1.2.16"),
    threshold: float = Query(default=DEFAULT_MASTERY_THRESHOLD, ge=40.0, le=85.0),
    class_name: Optional[str] = Query(default=None),
) -> TeachingGroupsResponse:
    g_df = store.active_df[store.active_df["goal_code"] == goal_code]
    if class_name:
        g_df = g_df[g_df["class_name"] == class_name]
    if g_df.empty:
        raise HTTPException(status_code=400, detail=f"No records found for goal '{goal_code}'.")

    goals_by_code = {g["code"]: g for g in store.tup_meta.get("goals", [])}
    g_info = goals_by_code.get(
        goal_code,
        {"title_ru": f"Тема {goal_code}", "title_kz": f"{goal_code} тақырыбы"},
    )

    border_low = max(0.0, threshold - 10.0)
    total_n = int(len(g_df))

    def _to_students(sub) -> list[TeachingGroupStudent]:
        return [
            TeachingGroupStudent(
                student_id=str(r["student_id"]),
                class_name=str(r["class_name"]),
                language=str(r["language"]),
                pre_score=round(float(r["pre_score"]), 1),
                post_score=round(float(r["post_score"]), 1),
            )
            for _, r in sub.sort_values(["post_score", "student_id"]).iterrows()
        ]

    found_df = g_df[g_df["post_score"] < border_low]
    border_df = g_df[(g_df["post_score"] >= border_low) & (g_df["post_score"] < threshold)]
    mast_df = g_df[g_df["post_score"] >= threshold]

    def _fmt_num(val: float) -> str:
        return str(int(val)) if float(val).is_integer() else f"{val:.1f}"

    border_low_str = _fmt_num(border_low)
    threshold_str = _fmt_num(threshold)

    groups = [
        TeachingGroup(
            group_key="foundation",
            label_ru="Нужна опора и база",
            label_kz="Негізгі тірек қажет",
            range_label=f"< {border_low_str}",
            count=int(len(found_df)),
            share_pct=round(len(found_df) / total_n * 100.0, 1),
            action_ru="Индивидуальная карточка с визуальными полосками долей и пошаговым алгоритмом НОЗ.",
            action_kz="Үлестердің көрнекі сызбасы және ЕКОБ қадамдық алгоритмі бар жеке карточка.",
            sample_task_ru="Сравните 3/7 и 5/8: сначала найдите общий знаменатель (56), затем сравните числители.",
            sample_task_kz="3/7 және 5/8 бөлшектерін салыстырыңыз: алдымен ортақ бөлімді (56) табыңыз.",
            students=_to_students(found_df),
        ),
        TeachingGroup(
            group_key="borderline",
            label_ru="Пограничная зона (приоритет +1 ч)",
            label_kz="Шекаралық аймақ (+1 сағ басымдық)",
            range_label=f"{border_low_str}–<{threshold_str}",
            count=int(len(border_df)),
            share_pct=round(len(border_df) / total_n * 100.0, 1),
            action_ru="Парная отработка 3-шагового алгоритма и сравнение смешанных чисел — высокий шанс закрыть пробел за 1 урок.",
            action_kz="3 қадамдық алгоритмді жұппен пысықтау және аралас сандарды салыстыру — 1 сабақта олқылықты жабу мүмкіндігі жоғары.",
            sample_task_ru="Сравните смешанные числа 2 3/4 и 2 5/6, приведя дробные части к общему знаменателю 12.",
            sample_task_kz="2 3/4 және 2 5/6 аралас сандарын бөлшек бөліктерін 12 ортақ бөліміне келтіріп салыстырыңыз.",
            students=_to_students(border_df),
        ),
        TeachingGroup(
            group_key="mastered",
            label_ru="Уверенно освоили",
            label_kz="Сенімді меңгерді",
            range_label=f"≥ {threshold_str}",
            count=int(len(mast_df)),
            share_pct=round(len(mast_df) / total_n * 100.0, 1),
            action_ru="Прикладные текстовые задачи на сравнение долей и роль наставника в паре.",
            action_kz="Үлестерді салыстыруға арналған мәтіндік қолданбалы есептер және жұптағы тәлімгер рөлі.",
            sample_task_ru="Первый мастер выполнил 7/12 заказа, второй — 5/8. Кто выполнил большую часть и на сколько?",
            sample_task_kz="Бірінші шебер тапсырыстың 7/12 бөлігін, екіншісі 5/8 бөлігін орындады. Кім артық орындады?",
            students=_to_students(mast_df),
        ),
    ]

    steps = [
        TeachingStep(
            step_num=1,
            title_ru="Снять главную ошибку (0–10 мин)",
            title_kz="Басты қатені жою (0–10 мин)",
            desc_ru="Показать на полоске, почему 3/7 < 5/8 и нельзя сравнивать дроби просто «у кого знаменатель больше».",
            desc_kz="Неліктен бөлшектерді тек бөліміне қарап салыстыруға болмайтынын көрнекі жолақта көрсету (3/7 < 5/8).",
        ),
        TeachingStep(
            step_num=2,
            title_ru="Отработать 3-шаговый алгоритм (10–25 мин)",
            title_kz="3 қадамдық алгоритмді пысықтау (10–25 мин)",
            desc_ru="Шаг 1: найти общий знаменатель → Шаг 2: домножить числители → Шаг 3: сравнить готовые дроби и смешанные числа.",
            desc_kz="1-қадам: ортақ бөлім табу → 2-қадам: алымдарды көбейту → 3-қадам: бөлшектер мен аралас сандарды салыстыру.",
        ),
        TeachingStep(
            step_num=3,
            title_ru="Закрепить на 3 группах и коротком срезе (25–45 мин)",
            title_kz="3 топта бекіту және шағын тексеру (25–45 мин)",
            desc_ru="Раздать дифференцированные карточки по 3 группам выше и в конце урока провести мини-проверку из 3 примеров.",
            desc_kz="Жоғарыдағы 3 топқа сараланған тапсырмалар беріп, сабақ соңында 3 мысалдан тұратын шағын тексеру өткізу.",
        ),
    ]

    return TeachingGroupsResponse(
        goal_code=goal_code,
        goal_title_ru=g_info["title_ru"],
        goal_title_kz=g_info["title_kz"],
        threshold=threshold,
        total_students=total_n,
        groups=groups,
        steps=steps,
    )


@app.post("/api/v1/dataset/upload", response_model=DataQualityReport)
async def upload_dataset(file: UploadFile = File(...)) -> DataQualityReport:
    content = await file.read()
    try:
        return store.load_uploaded_csv(content, filename=file.filename or "uploaded.csv")
    except DataValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/dataset/reset", response_model=DataQualityReport)
def reset_dataset() -> DataQualityReport:
    return store.reset_to_default()
