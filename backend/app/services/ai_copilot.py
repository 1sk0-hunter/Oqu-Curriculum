"""AI Copilot service with Gemini 2.5 Flash Structured Outputs and Offline Demo Shield."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import json
import re
from typing import Literal

from pydantic import BaseModel, Field

from app.config import FALLBACK_MODE, GEMINI_API_KEY, GEMINI_MODEL, LLM_TIMEOUT_SEC
from app.schemas import (
    CompareEditionsResponse,
    LangCode,
    LessonStage,
    MethodologistPackResponse,
    ModoLevel,
    OverviewResponse,
    RebalanceResponse,
    TaskMapResponse,
)


class _LlmTaskClassification(BaseModel):
    goal_code: Literal["5.1.2.14", "5.1.2.15", "5.1.2.16", "5.1.2.17", "5.1.2.18"]
    modo_level: Literal["A", "B", "C"]
    confidence: float = Field(ge=0.5, le=1.0)
    rationale: str


class _LlmLessonStage(BaseModel):
    time_range: str
    title: str
    modo_level: str
    activity: str


class _LlmMethodologistPack(BaseModel):
    memo_title: str
    memo_summary: str
    key_findings: list[str]
    fairmatch_verdict: str
    ktp_decision: str
    lesson_title: str
    lesson_goal: str
    lesson_stages: list[_LlmLessonStage]


def _has_live_gemini() -> bool:
    if FALLBACK_MODE == "always_offline":
        return False
    if not GEMINI_API_KEY or GEMINI_API_KEY == "your_gemini_api_key_here":
        return False
    return True


def _offline_classify_task(task_text: str, lang: LangCode, goals_meta: dict) -> TaskMapResponse:
    txt = task_text.lower()
    goals_by_code = {g["code"]: g for g in goals_meta.get("goals", [])}

    # Heuristic classification aligned with RK TUP 5.1.2.14 - 5.1.2.18 & MODO A/B/C
    if any(k in txt for k in ("сравн", "салыстыр", "<", ">", "больше", "меньше", "смешан", "аралас", "кто быстрее", "қайсысы")):
        goal_code = "5.1.2.16"
        conf = 0.96
    elif any(k in txt for k in ("одинаков", "бірдей")):
        goal_code = "5.1.2.17"
        conf = 0.95
    elif any(k in txt for k in ("слож", "вычит", "сумм", "разност", "қосу", "азайту", "қосынды", "айырма", "+", "-")):
        if any(k in txt for k in ("разн", "әртүрлі", "осталось", "қалды", "маршрут", "пути", "жол")):
            goal_code = "5.1.2.18"
            conf = 0.94
        else:
            goal_code = "5.1.2.18" if "/" in txt and len(set(re.findall(r"/(\d+)", txt))) > 1 else "5.1.2.17"
            conf = 0.92
    elif any(k in txt for k in ("сократ", "қысқарт", "основное свойство", "негізгі қасиет", "равна дроби", "тең")):
        goal_code = "5.1.2.14"
        conf = 0.95
    elif any(k in txt for k in ("ноз", "нок", "общ", "знаменател", "ортақ бөлім", "жаңа", "екоб")):
        goal_code = "5.1.2.15"
        conf = 0.93
    else:
        goal_code = "5.1.2.16"
        conf = 0.87

    # MODO level A/B/C heuristic
    word_count = len(txt.split())
    if any(k in txt for k in ("токар", "турист", "мастер", "шебер", "детал", "маршрут", "задач", "есеп", "осталось", "қалды")) or word_count >= 18:
        modo_level: ModoLevel = "C"
    elif any(
        k in txt
        for k in (
            "предварительно",
            "алдымен",
            "объясните",
            "түсіндір",
            "смешан",
            "аралас",
            "минут",
            "несколько",
            "а также",
            "және",
            "сондай-ақ",
        )
    ):
        modo_level = "B"
    else:
        modo_level = "A"

    g_info = goals_by_code.get(goal_code, {"title_ru": goal_code, "title_kz": goal_code})
    if lang == "kz":
        rationale = (
            f"Мәтін талдауы бойынша тапсырма {goal_code} мақсатына («{g_info['title_kz']}») "
            f"және ББЖМ-2024 ерекшелігінің {modo_level} күрделілік деңгейіне сәйкес келеді."
        )
    else:
        rationale = (
            f"По содержанию и математическим операциям задание соответствует цели {goal_code} "
            f"(«{g_info['title_ru']}») и уровню сложности {modo_level} спецификации МОДО-2024."
        )

    return TaskMapResponse(
        goal_code=goal_code,
        goal_title_ru=g_info["title_ru"],
        goal_title_kz=g_info["title_kz"],
        modo_level=modo_level,
        confidence=conf,
        rationale=rationale,
        source="offline_shield",
    )


async def map_task_to_tup(task_text: str, lang: LangCode, goals_meta: dict) -> TaskMapResponse:
    goals_by_code = {g["code"]: g for g in goals_meta.get("goals", [])}
    if not _has_live_gemini():
        return _offline_classify_task(task_text, lang, goals_meta)

    goals_catalog = "\n".join(
        f"- {g['code']}: {g['title_ru']} / {g['title_kz']}"
        for g in goals_meta.get("goals", [])
    )
    prompt = (
        f"Classify this 5th grade math diagnostic task into one official Kazakhstan TUP goal code "
        f"and MODO-2024 difficulty level (A=basic algorithm, B=standard application, C=contextual word problem).\n"
        f"Response language for rationale: {'Kazakh' if lang == 'kz' else 'Russian'}.\n"
        f"Goals:\n{goals_catalog}\n\n"
        f"Task text:\n{task_text}"
    )

    def _call_sync() -> _LlmTaskClassification:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=GEMINI_API_KEY)
        resp = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_LlmTaskClassification,
                temperature=0.1,
            ),
        )
        return _LlmTaskClassification.model_validate_json(resp.text)

    try:
        parsed = await asyncio.wait_for(asyncio.to_thread(_call_sync), timeout=LLM_TIMEOUT_SEC)
        g_info = goals_by_code[parsed.goal_code]
        return TaskMapResponse(
            goal_code=parsed.goal_code,
            goal_title_ru=g_info["title_ru"],
            goal_title_kz=g_info["title_kz"],
            modo_level=parsed.modo_level,
            confidence=round(float(parsed.confidence), 2),
            rationale=parsed.rationale,
            source="gemini",
        )
    except Exception:
        return _offline_classify_task(task_text, lang, goals_meta)


def _extract_verified_numbers(
    overview: OverviewResponse,
    comparison: CompareEditionsResponse,
    rebalance: RebalanceResponse,
) -> dict:
    target_row = next(
        (g for g in rebalance.goals_plan if g.goal_code == rebalance.target_goal),
        rebalance.goals_plan[0],
    )
    donor_row = next(
        (g for g in rebalance.goals_plan if g.goal_code == rebalance.donor_goal),
        rebalance.goals_plan[0],
    )
    pair = comparison.fair_match_pairs[0] if comparison.fair_match_pairs else None
    small_classes = [c for c in comparison.isolated_classes if c.is_small_sample]

    return {
        "total_students": overview.total_students,
        "total_classes": overview.total_classes,
        "threshold": overview.threshold,
        "target_goal": target_row.goal_code,
        "target_title_ru": target_row.title_ru,
        "target_title_kz": target_row.title_kz,
        "target_mastery_before": target_row.mastery_before,
        "target_mastery_after": target_row.mastery_after,
        "target_hours_before": target_row.hours_before,
        "target_hours_after": target_row.hours_after,
        "target_students_gained": target_row.students_gained,
        "donor_goal": donor_row.goal_code,
        "donor_title_ru": donor_row.title_ru,
        "donor_title_kz": donor_row.title_kz,
        "donor_mastery_before": donor_row.mastery_before,
        "donor_mastery_after": donor_row.mastery_after,
        "donor_hours_before": donor_row.hours_before,
        "donor_hours_after": donor_row.hours_after,
        "total_hours_before": rebalance.total_hours_before,
        "total_hours_after": rebalance.total_hours_after,
        "naive_winner": comparison.naive_winner,
        "fair_match_winner": comparison.fair_match_winner,
        "simpson_reversal": comparison.simpson_reversal_detected,
        "pair_id": pair.pair_id if pair else None,
        "pair_ed1_class": pair.edition_1_class.class_name if pair else None,
        "pair_ed1_gain": pair.edition_1_class.mean_gain if pair else None,
        "pair_ed2_class": pair.edition_2_class.class_name if pair else None,
        "pair_ed2_gain": pair.edition_2_class.mean_gain if pair else None,
        "pair_diff_gain": pair.diff_gain if pair else None,
        "pair_ci_low": pair.diff_gain_ci_low if pair else None,
        "pair_ci_high": pair.diff_gain_ci_high if pair else None,
        "small_sample_classes": [{"class_name": c.class_name, "n": c.n, "hours": c.actual_hours} for c in small_classes],
    }


def _format_edition(edition: str | None, lang: LangCode) -> str:
    if edition == "Edition_1":
        return "1-басылым" if lang == "kz" else "Издание 1"
    if edition == "Edition_2":
        return "2-басылым" if lang == "kz" else "Издание 2"
    return str(edition or "—")


def _format_hours_ru(hours: int) -> str:
    if hours % 10 == 1 and hours % 100 != 11:
        return f"{hours} час"
    if hours % 10 in (2, 3, 4) and hours % 100 not in (12, 13, 14):
        return f"{hours} часа"
    return f"{hours} часов"


def _offline_methodologist_pack(
    lang: LangCode,
    v: dict,
    generated_at: str,
) -> MethodologistPackResponse:
    delta_h = abs(int(v["target_hours_after"]) - int(v["target_hours_before"])) or 1
    naive_label = _format_edition(v.get("naive_winner"), lang)
    fair_label = _format_edition(v.get("fair_match_winner"), lang)

    small_note_ru = (
        f"Класс {v['small_sample_classes'][0]['class_name']} (ҚАЗ, n={v['small_sample_classes'][0]['n']} < 15, "
        f"{v['small_sample_classes'][0]['hours']} ч) выделен в отдельную страту с жёлтым светофором доверия."
        if v["small_sample_classes"]
        else "Все классы имеют достаточный размер выборки (n >= 15)."
    )
    small_note_kz = (
        f"{v['small_sample_classes'][0]['class_name']} сыныбы (ҚАЗ, n={v['small_sample_classes'][0]['n']} < 15, "
        f"{v['small_sample_classes'][0]['hours']} сағ) сары сенім бағдаршамымен бөлек стратаға шығарылды."
        if v["small_sample_classes"]
        else "Барлық сыныптарда таңдама көлемі жеткілікті (n >= 15)."
    )

    if lang == "kz":
        fairmatch_text = (
            f"Шикі орташа бойынша {naive_label} алда көрінгенімен (Симпсон парадоксы), "
            f"FairMatch салыстыруында ({v['pair_ed1_class']} vs {v['pair_ed2_class']}, РУС, бірдей кіріс деңгейі және 4 сағат) "
            f"{fair_label} +{v['pair_diff_gain']} балл артық өсім көрсетті "
            f"(+{v['pair_ed2_gain']} қарсы +{v['pair_ed1_gain']}, 95% СА: [{v['pair_ci_low']} .. {v['pair_ci_high']}]). {small_note_kz}"
            if v["pair_id"]
            else f"Салыстырмалы жұп табылмады. {small_note_kz}"
        )
        return MethodologistPackResponse(
            lang="kz",
            source="offline_shield",
            generated_at=generated_at,
            normative_header=(
                "ҚР Оқу-ағарту министрінің 16.09.2022 ж. № 399 бұйрығы (тіркеу № 29767, 52-қосымша — 5-сынып математика ҮОБ, "
                "аптасына 5 сағ / жылына 170 сағ) және «Орта білім беру ұйымдары білім алушыларының білім жетістіктерін "
                "мониторингілеу (ББЖМ) нәтижелерін кешенді талдау» 2024 ж. талдамалық есебі негізінде"
            ),
            memo_title=f"Педкеңеске арналған талдамалық жазба: {v['target_goal']} мақсаты бойынша КТЖ түзету",
            memo_summary=(
                f"5-сыныптардағы (n={v['total_students']} оқушы, {v['total_classes']} сынып) диагностика қорытындысы бойынша "
                f"{v['target_goal']} («{v['target_title_kz']}») мақсатын меңгеру үлесі небәрі {v['target_mastery_before']}% құрады "
                f"(шекті мән ≥ {v['threshold']} балл). Бұл мақсат келесі 5.1.2.18 мақсаты үшін шешуші пререквизит болғандықтан, "
                f"жалпы сағат бюджетін бұзбай ({v['total_hours_before']} сағ = {v['total_hours_after']} сағ) {delta_h} қайталау сағатын қайта бөлу ұсынылады."
            ),
            key_findings=[
                f"Сыни аймақ: {v['target_goal']} мақсатын меңгеру — {v['target_mastery_before']}% (n={v['total_students']}), 5.1.2.18 тақырыбына домино әсері бар.",
                f"Оқулықтарды әділ салыстыру (FairMatch): {fairmatch_text}",
                f"Қор көзі (донор): {v['donor_goal']} («{v['donor_title_kz']}») мақсаты {v['donor_mastery_before']}% деңгейінде тұрақты меңгерілген ({v['donor_hours_before']} сағ қайталау).",
            ],
            fairmatch_verdict=fairmatch_text,
            ktp_decision=(
                f"Шешім (МЖМБС сақталған): {v['donor_goal']} тақырыбынан {delta_h} сағат ({v['donor_hours_before']} → {v['donor_hours_after']} сағ; "
                f"болжамды сақталу {v['donor_mastery_after']}%) {v['target_goal']} мақсатына берілсін ({v['target_hours_before']} → {v['target_hours_after']} сағ). "
                f"Жалпы бөлім бюджеті өзгеріссіз: {v['total_hours_before']} сағ = {v['total_hours_after']} сағ. "
                f"{v['target_goal']} бойынша болжамды меңгеру: {v['target_mastery_before']}% → {v['target_mastery_after']}% (+{v['target_students_gained']} оқушы)."
            ),
            lesson_title=f"45 минуттық қайталау сабағының жоспары ({v['target_goal']})",
            lesson_goal=f"{v['target_title_kz']} (ББЖМ-2024: A → B → C деңгейлері және оқу сауаттылығымен байланыс)",
            lesson_stages=[
                LessonStage(
                    time_range="0–10 мин",
                    title="Типтік қателерді экспресс-диагностикалау",
                    modo_level="A деңгейі (ББЖМ)",
                    activity="Ортақ бөлімге келтірмей тек бөлімдеріне қарап салыстыру қатесін анықтау (3/7 және 5/8 мысалдары арқылы).",
                ),
                LessonStage(
                    time_range="10–30 мин",
                    title="ЕКОБ алгоритмі және визуалды модельдеу (2-басылым әдістемесі)",
                    modo_level="B деңгейі (ББЖМ)",
                    activity="Жай бөлшектерді ортақ бөлімге келтірудің 3 қадамдық алгоритмін және 2 3/4 пен 2 5/6 аралас сандарын салыстыруды пысықтау.",
                ),
                LessonStage(
                    time_range="30–40 мин",
                    title="Мәтіндік қолданбалы есеп (оқу сауаттылығы фокус)",
                    modo_level="C деңгейі (ББЖМ)",
                    activity="Шартын талдау арқылы практикалық есепті шешу (екі шебердің өнімділігін бөлшектер арқылы салыстыру, ББЖМ-2024 ұсынымы).",
                ),
                LessonStage(
                    time_range="40–45 мин",
                    title="Шығыс микро-кесінді (қалыптастырушы бағалау)",
                    modo_level="Бақылау (A/B)",
                    activity=f"{v['target_goal']} мақсатын жабуға арналған 3 тапсырмадан тұратын жедел тексеру және рефлексия.",
                ),
            ],
            verified_numbers=v,
        )

    # Russian official template
    fairmatch_text_ru = (
        f"Хотя на сырых средних лидирует {naive_label} (эффект парадокса Симпсона), в режиме FairMatch "
        f"(сопоставимая пара {v['pair_ed1_class']} vs {v['pair_ed2_class']}, язык РУС, равный вход ~47–48 б. и 4 ч) "
        f"побеждает {fair_label}: прирост +{v['pair_ed2_gain']} против +{v['pair_ed1_gain']} б. "
        f"(разница +{v['pair_diff_gain']} б., 95% ДИ [{v['pair_ci_low']} .. {v['pair_ci_high']}]). {small_note_ru}"
        if v["pair_id"]
        else f"Сопоставимая пара классов не сформирована. {small_note_ru}"
    )
    return MethodologistPackResponse(
        lang="ru",
        source="offline_shield",
        generated_at=generated_at,
        normative_header=(
            "На основании Приказа Министра просвещения РК от 16.09.2022 № 399 (рег. № 29767, Приложение 52 — ТУП по математике "
            "для 5–6 классов, 5 ч/нед, 170 ч/год) и Аналитического отчёта «Комплексный анализ результатов МОДО организаций "
            "среднего образования», 2024 г. (ППЗ, уровни A/B/C, разрез ҚАЗ/РУС)"
        ),
        memo_title=f"Аналитическая записка методиста к педсовету: корректировка КТП по цели {v['target_goal']}",
        memo_summary=(
            f"По результатам внутришкольной диагностики в формате МОДО в 5-х классах (n={v['total_students']} учеников, "
            f"{v['total_classes']} класса) выявлен критический дефицит по цели {v['target_goal']} («{v['target_title_ru']}»): "
            f"порога освоения ≥ {v['threshold']} баллов достигли лишь {v['target_mastery_before']}% обучающихся. "
            f"Поскольку {v['target_goal']} является блокирующим пререквизитом для цели 5.1.2.18, необходимо адресное усиление повторения "
            f"без нарушения общего бюджета часов ТУП ({v['total_hours_before']} ч = {v['total_hours_after']} ч)."
        ),
        key_findings=[
            f"Критическая цель: {v['target_goal']} — освоение {v['target_mastery_before']}% (n={v['total_students']}), под угрозой зависимая цель 5.1.2.18.",
            f"Сравнение изданий (FairMatch): {fairmatch_text_ru}",
            f"Тема-донор: {v['donor_goal']} («{v['donor_title_ru']}») устойчиво освоена на уровне {v['donor_mastery_before']}% при {v['donor_hours_before']} ч повторения.",
        ],
        fairmatch_verdict=fairmatch_text_ru,
        ktp_decision=(
            f"Управленческое решение (баланс ГОСО сохранён): перенести {_format_hours_ru(delta_h)} повторения с освоенной темы-донора {v['donor_goal']} "
            f"({v['donor_hours_before']} ч → {v['donor_hours_after']} ч; прогноз удержания {v['donor_mastery_after']}%) на критическую цель "
            f"{v['target_goal']} ({v['target_hours_before']} ч → {v['target_hours_after']} ч). Суммарный бюджет часов повторения неизменен: "
            f"{v['total_hours_before']} ч = {v['total_hours_after']} ч. Прогноз освоения {v['target_goal']}: "
            f"{v['target_mastery_before']}% → {v['target_mastery_after']}% (+{v['target_students_gained']} уч.)."
        ),
        lesson_title=f"Поминутный план перенесённого 45-минутного урока повторения ({v['target_goal']})",
        lesson_goal=f"{v['target_title_ru']} (переход Уровень A → B → C по МОДО-2024 и связка с читательской грамотностью)",
        lesson_stages=[
            LessonStage(
                time_range="0–10 мин",
                title="Экспресс-диагностика типичной ошибки",
                modo_level="Уровень A (МОДО)",
                activity="Разбор когнитивной ловушки: почему нельзя сравнивать дроби по большему знаменателю без приведения к НОЗ (3/7 vs 5/8).",
            ),
            LessonStage(
                time_range="10–30 мин",
                title="Алгоритм НОЗ и визуальные модели (по методике Издания 2)",
                modo_level="Уровень B (МОДО)",
                activity="Отработка 3-шагового алгоритма НОК знаменателей и сравнения смешанных чисел (2 3/4 vs 2 5/6) в парах.",
            ),
            LessonStage(
                time_range="30–40 мин",
                title="Прикладная текстовая задача (фокус на читательской грамотности)",
                modo_level="Уровень C (МОДО)",
                activity="Смысловое чтение условия и математическое моделирование (сравнение производительности мастеров, рекомендация МОДО-2024).",
            ),
            LessonStage(
                time_range="40–45 мин",
                title="Выходной микро-срез из 3 заданий",
                modo_level="Контроль (A/B)",
                activity=f"Быстрая самопроверка закрытия цели {v['target_goal']} и фиксация индивидуального прогресса класса.",
            ),
        ],
        verified_numbers=v,
    )


def _passes_numeric_guard(pack: _LlmMethodologistPack, v: dict) -> bool:
    """Verify key deterministic numbers appear accurately in LLM-generated text."""
    combined = " ".join(
        [
            pack.memo_title,
            pack.memo_summary,
            *pack.key_findings,
            pack.fairmatch_verdict,
            pack.ktp_decision,
        ]
    )
    required_tokens = [
        str(v["target_goal"]),
        str(v["donor_goal"]),
        str(v["total_students"]),
        f"{v['target_mastery_before']}",
        f"{v['target_mastery_after']}",
    ]
    return all(tok in combined for tok in required_tokens) and len(pack.lesson_stages) >= 3


async def generate_methodologist_pack(
    lang: LangCode,
    overview: OverviewResponse,
    comparison: CompareEditionsResponse,
    rebalance: RebalanceResponse,
) -> MethodologistPackResponse:
    verified = _extract_verified_numbers(overview, comparison, rebalance)
    kz_tz = timezone(timedelta(hours=5))
    generated_at = datetime.now(kz_tz).strftime("%d.%m.%Y %H:%M (UTC+5)")

    if not _has_live_gemini():
        return _offline_methodologist_pack(lang, verified, generated_at)

    lang_name = "Kazakh (official pedagogical terminology: ББЖМ, Үлгілік оқу бағдарламасы, КТЖ, МЖМБС)" if lang == "kz" else "Russian (official Kazakhstan school methodologist style)"
    prompt = (
        f"You are an expert Kazakhstan school methodologist assistant.\n"
        f"Write an official analytical memo for the pedagogical council and a 4-stage 45-minute remedial lesson plan "
        f"STRICTLY in {lang_name}.\n"
        f"CRITICAL RULE: Do NOT invent or alter ANY number. Use ONLY the exact verified JSON numbers below, "
        f"including exact decimals for mastery rates, sample sizes, confidence intervals, and hour totals.\n"
        f"Cite RK Order #399 (16.09.2022, reg #29767, Appendix 52, 5h/week, 170h/year) and MODO-2024 Analytical Report (levels A/B/C).\n\n"
        f"Verified JSON:\n{json.dumps(verified, ensure_ascii=False)}"
    )

    def _call_sync() -> _LlmMethodologistPack:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=GEMINI_API_KEY)
        resp = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_LlmMethodologistPack,
                temperature=0.2,
            ),
        )
        return _LlmMethodologistPack.model_validate_json(resp.text)

    try:
        parsed = await asyncio.wait_for(asyncio.to_thread(_call_sync), timeout=LLM_TIMEOUT_SEC + 0.3)
        if not _passes_numeric_guard(parsed, verified):
            return _offline_methodologist_pack(lang, verified, generated_at)
        offline_ref = _offline_methodologist_pack(lang, verified, generated_at)
        return MethodologistPackResponse(
            lang=lang,
            source="gemini",
            generated_at=generated_at,
            normative_header=offline_ref.normative_header,
            memo_title=parsed.memo_title,
            memo_summary=parsed.memo_summary,
            key_findings=parsed.key_findings,
            fairmatch_verdict=parsed.fairmatch_verdict,
            ktp_decision=parsed.ktp_decision,
            lesson_title=parsed.lesson_title,
            lesson_goal=parsed.lesson_goal,
            lesson_stages=[
                LessonStage(
                    time_range=s.time_range,
                    title=s.title,
                    modo_level=s.modo_level,
                    activity=s.activity,
                )
                for s in parsed.lesson_stages
            ],
            verified_numbers=verified,
        )
    except Exception:
        return _offline_methodologist_pack(lang, verified, generated_at)
