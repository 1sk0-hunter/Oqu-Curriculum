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
from app.docx_export import build_memo_docx
from app.services.ai_copilot import generate_methodologist_pack, map_task_to_tup
from app.services.data_guard import (
    DataValidationError,
    DatasetStore,
    build_teacher_template_xlsx,
)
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
        eff_target = req.target_goal or overview.recommended_target_goal
        eff_donor = req.donor_goal or overview.recommended_donor_goal
        comparison = compute_edition_comparison(
            df=store.active_df,
            meta=store.tup_meta,
            goal_code=eff_target,
            baseline_tol=req.baseline_tol,
            threshold=req.threshold,
        )
        rebalance = compute_rebalance(
            df=store.active_df,
            meta=store.tup_meta,
            donor_goal=eff_donor,
            target_goal=eff_target,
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


@app.post("/api/v1/ai/methodologist-pack/docx")
def export_methodologist_pack_docx(pack: MethodologistPackResponse) -> Response:
    content = build_memo_docx(pack)
    filename = f"oqupulse_memo_{pack.lang}.docx"
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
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


@app.get("/api/v1/dataset/template-xlsx")
def download_teacher_template_xlsx(lang: str = Query(default="ru")) -> Response:
    safe_lang = "kz" if lang == "kz" else "ru"
    xlsx_bytes = build_teacher_template_xlsx(safe_lang)
    filename = f"oqupulse_shablon_{safe_lang}.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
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


_GOAL_TEACHING_CONTENT: dict[str, dict] = {
    "5.1.2.14": {
        "steps": [
            (
                "Снять главную ошибку (0–10 мин)",
                "Басты қатені жою (0–10 мин)",
                "Показать на прямоугольнике 12/18 = 2/3: при делении числителя и знаменателя на одно и то же число величина дроби не меняется.",
                "12/18 = 2/3 мысалында алымы мен бөлімін бірдей санға бөлгенде бөлшектің мәні өзгермейтінін көрсету.",
            ),
            (
                "Алгоритм сокращения через НОД (10–25 мин)",
                "ЕҮОБ арқылы қысқарту алгоритмі (10–25 мин)",
                "Шаг 1: найти общий делитель (НОД) → Шаг 2: разделить числитель и знаменатель → Шаг 3: проверить, что дробь стала несократимой.",
                "1-қадам: ЕҮОБ табу → 2-қадам: алымы мен бөлімін бөлу → 3-қадам: қысқартылмайтын бөлшек шыққанын тексеру.",
            ),
            (
                "Практика в 3 группах и мини-проверка (25–45 мин)",
                "3 топта бекіту және шағын тексеру (25–45 мин)",
                "Раздать карточки по 3 группам ниже и в последние 5 минут проверить 3 коротких примера с самопроверкой по ответам.",
                "Төмендегі 3 топқа карточкалар таратып, соңғы 5 минутта жауаптарымен 3 қысқа мысалды тексеру.",
            ),
        ],
        "foundation": {
            "action_ru": "Таблица делимости на 2, 3, 5 и пошаговое сокращение в два приёма.",
            "action_kz": "2, 3, 5-ке бөлінгіштік кестесі және бөлшекті кезең-кезеңімен қысқарту.",
            "task_ru": "Сократите дроби 6/9 и 12/18 до несократимого вида.",
            "task_kz": "6/9 және 12/18 бөлшектерін қысқартылмайтын түрге келтіріңіз.",
            "ans_ru": "6/9 = 2/3 (делим на 3); 12/18 = 2/3 (делим на 6).",
            "ans_kz": "6/9 = 2/3 (3-ке бөлеміз); 12/18 = 2/3 (6-ға бөлеміз).",
        },
        "borderline": {
            "action_ru": "Поиск наибольшего общего делителя (НОД), чтобы сокращать за один шаг без остатка.",
            "action_kz": "Бір қадаммен толық қысқарту үшін ЕҮОБ табуды пысықтау.",
            "task_ru": "Какие из дробей 18/27, 14/21, 16/28 равны дроби 2/3?",
            "task_kz": "18/27, 14/21, 16/28 бөлшектерінің қайсысы 2/3 бөлшегіне тең?",
            "ans_ru": "18/27 = 2/3 и 14/21 = 2/3 (а 16/28 = 4/7 — не равна).",
            "ans_kz": "18/27 = 2/3 және 14/21 = 2/3 (ал 16/28 = 4/7 — тең емес).",
        },
        "mastered": {
            "action_ru": "Прикладные задачи на запись части величины в виде несократимой дроби.",
            "action_kz": "Шаманың бөлігін қысқартылмайтын бөлшек түрінде жазуға арналған мәтіндік есептер.",
            "task_ru": "Из 36 учеников класса 24 занимаются спортом. Какую часть класса они составляют?",
            "task_kz": "Сыныптағы 36 оқушының 24-і спортпен айналысады. Олар сыныптың қандай бөлігін құрайды?",
            "ans_ru": "24/36 = 2/3 класса (НОД = 12).",
            "ans_kz": "24/36 = 2/3 бөлігі (ЕҮОБ = 12).",
        },
    },
    "5.1.2.15": {
        "steps": [
            (
                "Снять главную ошибку (0–10 мин)",
                "Басты қатені жою (0–10 мин)",
                "Разобрать, почему при приведении к новому знаменателю нужно умножать и знаменатель, и числитель на дополнительный множитель.",
                "Жаңа бөлімге келтіргенде бөлімін де, алымын да толықтауыш көбейткішке көбейту керектігін талдау.",
            ),
            (
                "Алгоритм НОК и дополнительного множителя (10–25 мин)",
                "ЕКОЕ және толықтауыш көбейткіш алгоритмі (10–25 мин)",
                "Шаг 1: найти НОК знаменателей → Шаг 2: подписать дополнительные множители → Шаг 3: записать дроби с общим знаменателем.",
                "1-қадам: ЕКОЕ табу → 2-қадам: толықтауыш көбейткішті жазу → 3-қадам: ортақ бөлімді бөлшектерді алу.",
            ),
            (
                "Практика в 3 группах и мини-проверка (25–45 мин)",
                "3 топта бекіту және шағын тексеру (25–45 мин)",
                "Отработать карточки по группам и провести быстрый выходной срез на 3 пары дробей.",
                "Топтық карточкалармен жұмыс жасап, 3 жұп бөлшекке шағын тексеру өткізу.",
            ),
        ],
        "foundation": {
            "action_ru": "Нахождение общего знаменателя, когда один знаменатель делится на другой.",
            "action_kz": "Бір бөлімі екіншісіне бөлінетін жағдайда ортақ бөлімге келтіру.",
            "task_ru": "Приведите дроби 3/4 и 5/12 к наименьшему общему знаменателю.",
            "task_kz": "3/4 және 5/12 бөлшектерін ең кіші ортақ бөлімге келтіріңіз.",
            "ans_ru": "НОЗ = 12: 3/4 = 9/12 и 5/12.",
            "ans_kz": "ЕКОБ = 12: 3/4 = 9/12 және 5/12.",
        },
        "borderline": {
            "action_ru": "Поиск НОЗ для взаимно не кратных знаменателей (4 и 6, 8 и 12) с записью множителей.",
            "action_kz": "Өзара еселік емес бөлімдер (4 пен 6, 8 бен 12) үшін ЕКОБ және көбейткіштерді табу.",
            "task_ru": "Приведите дроби 5/8 и 7/12 к наименьшему общему знаменателю.",
            "task_kz": "5/8 және 7/12 бөлшектерін ең кіші ортақ бөлімге келтіріңіз.",
            "ans_ru": "НОЗ = 24: 5/8 = 15/24 (множитель 3), 7/12 = 14/24 (множитель 2).",
            "ans_kz": "ЕКОБ = 24: 5/8 = 15/24 (көбейткіш 3), 7/12 = 14/24 (көбейткіш 2).",
        },
        "mastered": {
            "action_ru": "Приведение трёх дробей и перевод долей часа в минуты (знаменатель 60).",
            "action_kz": "Үш бөлшекті ортақ бөлімге келтіру және сағат үлестерін минутқа (бөлімі 60) ауыстыру.",
            "task_ru": "Выразите 3/5 часа и 7/12 часа в шестидесятых долях часа (в минутах).",
            "task_kz": "Сағаттың 3/5 және 7/12 бөліктерін бөлімі 60 болатын бөлшекпен (минутпен) өрнектеңіз.",
            "ans_ru": "3/5 ч = 36/60 ч (36 мин); 7/12 ч = 35/60 ч (35 мин).",
            "ans_kz": "3/5 сағ = 36/60 сағ (36 мин); 7/12 сағ = 35/60 сағ (35 мин).",
        },
    },
    "5.1.2.16": {
        "steps": [
            (
                "Снять главную ошибку (0–10 мин)",
                "Басты қатені жою (0–10 мин)",
                "Показать на полоске, почему 3/7 < 5/8 и нельзя сравнивать дроби по правилу «у кого знаменатель больше, та и больше».",
                "Неліктен бөлшектерді тек бөліміне қарап салыстыруға болмайтынын көрнекі жолақта көрсету (3/7 < 5/8).",
            ),
            (
                "Отработать 3-шаговый алгоритм (10–25 мин)",
                "3 қадамдық алгоритмді пысықтау (10–25 мин)",
                "Шаг 1: найти общий знаменатель → Шаг 2: домножить числители → Шаг 3: сравнить числители (и целые части у смешанных чисел).",
                "1-қадам: ортақ бөлім табу → 2-қадам: алымдарды көбейту → 3-қадам: алымдарды (аралас сандарда бүтін бөлігін) салыстыру.",
            ),
            (
                "Закрепить в 3 группах и коротком срезе (25–45 мин)",
                "3 топта бекіту және шағын тексеру (25–45 мин)",
                "Раздать дифференцированные карточки по 3 группам ниже и в конце урока провести мини-проверку из 3 примеров.",
                "Төмендегі 3 топқа сараланған тапсырмалар беріп, сабақ соңында 3 мысалдан тұратын шағын тексеру өткізу.",
            ),
        ],
        "foundation": {
            "action_ru": "Индивидуальная карточка с визуальными полосками долей и пошаговым приведением к НОЗ.",
            "action_kz": "Үлестердің көрнекі сызбасы және ЕКОБ қадамдық алгоритмі бар жеке карточка.",
            "task_ru": "Сравните дроби 3/7 и 5/8, приведя их к общему знаменателю 56.",
            "task_kz": "3/7 және 5/8 бөлшектерін 56 ортақ бөліміне келтіріп салыстырыңыз.",
            "ans_ru": "3/7 = 24/56, 5/8 = 35/56 → 24/56 < 35/56, значит 3/7 < 5/8.",
            "ans_kz": "3/7 = 24/56, 5/8 = 35/56 → 24/56 < 35/56, яғни 3/7 < 5/8.",
        },
        "borderline": {
            "action_ru": "Парная отработка сравнения дробей и смешанных чисел с одинаковой целой частью (приоритет +1 урока).",
            "action_kz": "Бүтін бөліктері бірдей аралас сандар мен бөлшектерді жұппен салыстыру (+1 сабақ басымдығы).",
            "task_ru": "Сравните смешанные числа 2 3/4 и 2 5/6.",
            "task_kz": "2 3/4 және 2 5/6 аралас сандарын салыстырыңыз.",
            "ans_ru": "Целые части равны (2 = 2); НОЗ = 12: 3/4 = 9/12, 5/6 = 10/12 → 2 3/4 < 2 5/6.",
            "ans_kz": "Бүтін бөліктері тең (2 = 2); ЕКОБ = 12: 3/4 = 9/12, 5/6 = 10/12 → 2 3/4 < 2 5/6.",
        },
        "mastered": {
            "action_ru": "Прикладные текстовые задачи на сравнение производительности и расположение 3 дробей по возрастанию.",
            "action_kz": "Өнімділікті салыстыруға арналған мәтіндік есептер және 3 бөлшекті өсу ретімен орналастыру.",
            "task_ru": "Первый мастер выполнил 7/12 заказа, второй — 5/8. Кто выполнил большую часть заказа?",
            "task_kz": "Бірінші шебер тапсырыстың 7/12 бөлігін, екіншісі 5/8 бөлігін орындады. Кім артық орындады?",
            "ans_ru": "НОЗ = 24: 7/12 = 14/24, 5/8 = 15/24 → второй мастер выполнил больше (на 1/24).",
            "ans_kz": "ЕКОБ = 24: 7/12 = 14/24, 5/8 = 15/24 → екінші шебер артық орындады (1/24-ке).",
        },
    },
    "5.1.2.17": {
        "steps": [
            (
                "Быстрая проверка правила (0–10 мин)",
                "Ережені жылдам тексеру (0–10 мин)",
                "Напомнить: при одинаковом знаменателе складываются и вычитаются только числители, знаменатель остаётся прежним.",
                "Бөлімдері бірдей болғанда тек алымдары қосылып/азайтылады, ал бөлімі өзгеріссіз қалады.",
            ),
            (
                "Сокращение ответа и выделение целой части (10–25 мин)",
                "Жауапты қысқарту және бүтін бөлікті шығару (10–25 мин)",
                "Отработать доведение ответа до несократимой дроби или смешанного числа.",
                "Нәтижені қысқартылмайтын бөлшекке немесе аралас санға дейін жеткізу.",
            ),
            (
                "Самостоятельный срез по группам (25–45 мин)",
                "Топтар бойынша өзіндік жұмыс (25–45 мин)",
                "Тема освоена уверенно — основное время уделить прикладным задачам и проверке оформления ответа.",
                "Тақырып жақсы меңгерілген — негізгі уақытты мәтіндік есептер мен жауапты дұрыс жазуға бөлу.",
            ),
        ],
        "foundation": {
            "action_ru": "Базовые примеры в одно действие с опорой на схему долей.",
            "action_kz": "Үлестер сызбасына сүйеніп бір амалды есептер шығару.",
            "task_ru": "Вычислите: 4/15 + 7/15 − 2/15 и сократите ответ.",
            "task_kz": "Есептеңіз: 4/15 + 7/15 − 2/15 және жауабын қысқартыңыз.",
            "ans_ru": "(4 + 7 − 2)/15 = 9/15 = 3/5.",
            "ans_kz": "(4 + 7 − 2)/15 = 9/15 = 3/5.",
        },
        "borderline": {
            "action_ru": "Примеры, где в ответе получается неправильная дробь и нужно выделить целую часть.",
            "action_kz": "Жауабында бұрыс бөлшек шығып, бүтін бөлігін айыру керек есептер.",
            "task_ru": "Вычислите: 9/14 + 11/14 и запишите ответ в виде смешанного числа.",
            "task_kz": "Есептеңіз: 9/14 + 11/14 және жауабын аралас сан түрінде жазыңыз.",
            "ans_ru": "20/14 = 10/7 = 1 3/7.",
            "ans_kz": "20/14 = 10/7 = 1 3/7.",
        },
        "mastered": {
            "action_ru": "Текстовые задачи на части целого и вычитание дроби из единицы.",
            "action_kz": "Бүтіннің бөліктеріне және бірліктен бөлшекті азайтуға арналған мәтіндік есептер.",
            "task_ru": "За два дня прочитали 5/12 и 4/12 книги. Какая часть книги осталась непрочитанной?",
            "task_kz": "Екі күнде кітаптың 5/12 және 4/12 бөлігі оқылды. Кітаптың қандай бөлігі қалды?",
            "ans_ru": "1 − (5/12 + 4/12) = 12/12 − 9/12 = 3/12 = 1/4 книги.",
            "ans_kz": "1 − (5/12 + 4/12) = 12/12 − 9/12 = 3/12 = 1/4 бөлігі.",
        },
    },
    "5.1.2.18": {
        "steps": [
            (
                "Повторить поиск НОЗ (0–10 мин)",
                "ЕКОБ табуды қайталау (0–10 мин)",
                "Проверить главный навык: нельзя складывать числители, пока знаменатели разные!",
                "Бөлімдері әртүрлі болғанда алымдарды бірден қосуға болмайтынын еске түсіру!",
            ),
            (
                "Цепочка из 4 шагов (10–25 мин)",
                "4 қадамдық тізбек (10–25 мин)",
                "НОЗ → дополнительные множители → сложение/вычитание числителей → сокращение результата.",
                "ЕКОБ → толықтауыш көбейткіштер → алымдарды қосу/азайту → нәтижені қысқарту.",
            ),
            (
                "Закрепление в 3 группах (25–45 мин)",
                "3 топта бекіту (25–45 мин)",
                "Отработать карточки по уровню готовности и проверить 2 примера + 1 задачу.",
                "Дайындық деңгейі бойынша карточкаларды орындап, 2 мысал + 1 есепті тексеру.",
            ),
        ],
        "foundation": {
            "action_ru": "Сложение и вычитание, когда один знаменатель кратен другому (3 и 9, 4 и 8).",
            "action_kz": "Бір бөлімі екіншісіне еселік болатын бөлшектерді қосу және азайту.",
            "task_ru": "Вычислите: 1/3 + 4/9.",
            "task_kz": "Есептеңіз: 1/3 + 4/9.",
            "ans_ru": "НОЗ = 9: 3/9 + 4/9 = 7/9.",
            "ans_kz": "ЕКОБ = 9: 3/9 + 4/9 = 7/9.",
        },
        "borderline": {
            "action_ru": "Сложение и вычитание с взаимно не кратными знаменателями (6 и 8, 10 и 15) и сокращением.",
            "action_kz": "Бөлімдері әртүрлі (6 мен 8, 10 мен 15) бөлшектерге амалдар қолдану және қысқарту.",
            "task_ru": "Вычислите: 7/10 − 2/15.",
            "task_kz": "Есептеңіз: 7/10 − 2/15.",
            "ans_ru": "НОЗ = 30: 21/30 − 4/30 = 17/30.",
            "ans_kz": "ЕКОБ = 30: 21/30 − 4/30 = 17/30.",
        },
        "mastered": {
            "action_ru": "Текстовые задачи в два действия на нахождение оставшейся части пути или работы.",
            "action_kz": "Жолдың немесе жұмыстың қалған бөлігін табуға арналған 2 амалды мәтіндік есептер.",
            "task_ru": "Турист прошёл 2/5 маршрута в первый день и 3/8 во второй. Какая часть маршрута осталась?",
            "task_kz": "Турист бірінші күні жолдың 2/5 бөлігін, екінші күні 3/8 бөлігін жүрді. Жолдың қандай бөлігі қалды?",
            "ans_ru": "НОЗ = 40: 1 − (16/40 + 15/40) = 1 − 31/40 = 9/40 маршрута.",
            "ans_kz": "ЕКОБ = 40: 1 − (16/40 + 15/40) = 1 − 31/40 = 9/40 бөлігі.",
        },
    },
}


@app.get("/api/v1/teaching-groups", response_model=TeachingGroupsResponse)
def get_teaching_groups(
    goal_code: str = Query(default="5.1.2.16"),
    threshold: float = Query(default=DEFAULT_MASTERY_THRESHOLD, ge=40.0, le=85.0),
    class_name: Optional[str] = Query(default=None),
) -> TeachingGroupsResponse:
    all_goal_df = store.active_df[store.active_df["goal_code"] == goal_code]
    if all_goal_df.empty:
        raise HTTPException(status_code=400, detail=f"No records found for goal '{goal_code}'.")

    available_classes = sorted(all_goal_df["class_name"].unique().tolist())
    g_df = all_goal_df[all_goal_df["class_name"] == class_name] if class_name else all_goal_df
    if g_df.empty:
        raise HTTPException(status_code=400, detail=f"No records found for class '{class_name}' on goal '{goal_code}'.")

    goals_by_code = {g["code"]: g for g in store.tup_meta.get("goals", [])}
    g_info = goals_by_code.get(
        goal_code,
        {"title_ru": f"Тема {goal_code}", "title_kz": f"{goal_code} тақырыбы"},
    )
    tpl = _GOAL_TEACHING_CONTENT.get(goal_code, _GOAL_TEACHING_CONTENT["5.1.2.16"])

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
            label_ru="Повторить базу",
            label_kz="Базаны қайталау",
            range_label=f"< {border_low_str}",
            count=int(len(found_df)),
            share_pct=round(len(found_df) / total_n * 100.0, 1),
            action_ru=tpl["foundation"]["action_ru"],
            action_kz=tpl["foundation"]["action_kz"],
            sample_task_ru=tpl["foundation"]["task_ru"],
            sample_task_kz=tpl["foundation"]["task_kz"],
            sample_answer_ru=tpl["foundation"]["ans_ru"],
            sample_answer_kz=tpl["foundation"]["ans_kz"],
            students=_to_students(found_df),
        ),
        TeachingGroup(
            group_key="borderline",
            label_ru="Пограничная зона (приоритет +1 ч)",
            label_kz="Шекаралық аймақ (+1 сағ басымдық)",
            range_label=f"{border_low_str}–<{threshold_str}",
            count=int(len(border_df)),
            share_pct=round(len(border_df) / total_n * 100.0, 1),
            action_ru=tpl["borderline"]["action_ru"],
            action_kz=tpl["borderline"]["action_kz"],
            sample_task_ru=tpl["borderline"]["task_ru"],
            sample_task_kz=tpl["borderline"]["task_kz"],
            sample_answer_ru=tpl["borderline"]["ans_ru"],
            sample_answer_kz=tpl["borderline"]["ans_kz"],
            students=_to_students(border_df),
        ),
        TeachingGroup(
            group_key="mastered",
            label_ru="Уверенно освоили",
            label_kz="Сенімді меңгерді",
            range_label=f"≥ {threshold_str}",
            count=int(len(mast_df)),
            share_pct=round(len(mast_df) / total_n * 100.0, 1),
            action_ru=tpl["mastered"]["action_ru"],
            action_kz=tpl["mastered"]["action_kz"],
            sample_task_ru=tpl["mastered"]["task_ru"],
            sample_task_kz=tpl["mastered"]["task_kz"],
            sample_answer_ru=tpl["mastered"]["ans_ru"],
            sample_answer_kz=tpl["mastered"]["ans_kz"],
            students=_to_students(mast_df),
        ),
    ]

    steps = [
        TeachingStep(
            step_num=idx + 1,
            title_ru=s[0],
            title_kz=s[1],
            desc_ru=s[2],
            desc_kz=s[3],
        )
        for idx, s in enumerate(tpl["steps"])
    ]

    return TeachingGroupsResponse(
        goal_code=goal_code,
        goal_title_ru=g_info["title_ru"],
        goal_title_kz=g_info["title_kz"],
        selected_class=class_name,
        available_classes=available_classes,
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
