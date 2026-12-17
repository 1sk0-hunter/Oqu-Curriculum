import { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronUp, Download, FileSpreadsheet, RotateCcw, Upload, X } from "lucide-react";
import {
  fetchDatasetPreview,
  getDatasetDownloadUrl,
  getDatasetDownloadXlsxUrl,
  getDatasetTemplateXlsxUrl,
  resetDatasetCsv,
  updateDatasetRow,
  uploadDatasetCsv,
} from "../api/client";
import type { DatasetPreviewResponse, LangCode } from "../types/api";
import { formatEditionShort, formatLanguageLabel, formatShortGoalName } from "../utils/format";
import { TableSkeletonRows } from "./Skeletons";

interface CsvInspectorModalProps {
  open: boolean;
  onClose: () => void;
  uiLang: LangCode;
  onDatasetChanged: () => void;
}

export function CsvInspectorModal({
  open,
  onClose,
  uiLang,
  onDatasetChanged,
}: CsvInspectorModalProps) {
  const isKz = uiLang === "kz";
  const [preview, setPreview] = useState<DatasetPreviewResponse | null>(null);
  const [classFilter, setClassFilter] = useState("");
  const [goalFilter, setGoalFilter] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showSchemaHelp, setShowSchemaHelp] = useState(false);
  const [edits, setEdits] = useState<Record<string, { pre: string; post: string }>>({});
  const [busy, setBusy] = useState(false);
  const [tableLoading, setTableLoading] = useState(false);

  async function loadPreview(cFilter = classFilter, gFilter = goalFilter) {
    setTableLoading(true);
    try {
      const res = await fetchDatasetPreview({
        class_name: cFilter || undefined,
        goal_code: gFilter || undefined,
        limit: 500,
      });
      setPreview(res);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load CSV preview");
    } finally {
      setTableLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      loadPreview();
    }
  }, [open, classFilter, goalFilter]);

  if (!open) return null;

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await uploadDatasetCsv(file);
      await loadPreview();
      onDatasetChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  async function handleReset() {
    setBusy(true);
    setErrorMsg(null);
    try {
      await resetDatasetCsv();
      await loadPreview("", "");
      setClassFilter("");
      setGoalFilter("");
      onDatasetChanged();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveRow(row: Record<string, string | number>) {
    const key = `${row.student_id}__${row.goal_code}`;
    const draft = edits[key];
    if (!draft) return;
    const preVal = Number(draft.pre);
    const postVal = Number(draft.post);
    if (Number.isNaN(preVal) || Number.isNaN(postVal) || preVal < 0 || preVal > 100 || postVal < 0 || postVal > 100) {
      setErrorMsg(isKz ? "Балл 0 мен 100 аралығында болуы керек." : "Баллы должны быть от 0 до 100.");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await updateDatasetRow({
        student_id: String(row.student_id),
        goal_code: String(row.goal_code),
        pre_score: preVal,
        post_score: postVal,
      });
      setEdits((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setSavedNotice(
        isKz
          ? `${row.student_id} (${row.class_name}) жаңартылды — барлық есеп қайта есептелді!`
          : `Баллы ${row.student_id} (${row.class_name}) обновлены — все показатели пересчитаны!`
      );
      await loadPreview();
      onDatasetChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save score");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <h3 className="text-base font-extrabold text-ink">
                {isKz
                  ? "Сынып журналы және Excel / CSV жүктеу"
                  : "Живой журнал оценок и загрузка Excel / CSV"}
              </h3>
              <p className="num-tabular text-xs text-slate-500">
                {preview
                  ? isKz
                    ? `${preview.source_name} • ${preview.total_matching_rows} ішінен ${preview.rows.length} жол көрсетілді • ${preview.quality.students} оқушы`
                    : `${preview.source_name} • показано ${preview.rows.length} из ${preview.total_matching_rows} строк • ${preview.quality.students} учеников`
                  : "..."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isKz ? "Терезені жабу" : "Закрыть окно"}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-6 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="">{isKz ? "Барлық сыныптар" : "Все классы"}</option>
              {preview?.quality.classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={goalFilter}
              onChange={(e) => setGoalFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="">{isKz ? "Барлық тақырыптар" : "Все темы"}</option>
              {preview?.quality.goals.map((g) => (
                <option key={g} value={g}>
                  {formatShortGoalName(g, uiLang)} ({g})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getDatasetDownloadXlsxUrl()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              <Download className="h-4 w-4 shrink-0" />
              {isKz ? "Excel (.xlsx)" : "Скачать Excel (.xlsx)"}
            </a>

            <a
              href={getDatasetDownloadUrl()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-4 w-4 shrink-0" />
              CSV
            </a>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-800">
              <Upload className="h-4 w-4 shrink-0" />
              {busy ? "..." : isKz ? "Excel / CSV жүктеу" : "Загрузить Excel / CSV"}
              <input
                type="file"
                accept=".xlsx,.csv,text/csv"
                className="hidden"
                disabled={busy}
                onChange={handleUpload}
              />
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              {isKz ? "Демоға қайтару" : "Сбросить к демо"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-brand-50/40 px-6 py-2 text-xs font-medium text-slate-600">
          <span>
            {isKz
              ? "Кеңес: бағаны өзгертіп Enter немесе «Сақтау» басыңыз — барлық бет қайта есептеледі. Тек дербес дерексіз ID жүктеңіз."
              : "Совет: измените балл ученика и нажмите Enter или «Сохранить» — весь сайт сразу пересчитается. Загружайте только обезличенные ID (без ФИО и ИИН)."}
          </span>
          <button
            type="button"
            onClick={() => setShowSchemaHelp((v) => !v)}
            className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
          >
            {isKz ? "Excel бағандарына қойылатын талаптар" : "Какие колонки нужны в Excel?"}
            {showSchemaHelp ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {showSchemaHelp && (
          <div className="border-b border-slate-200 bg-slate-50 px-6 py-3.5 text-xs text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-ink">
                {isKz
                  ? "Excel кестесінің үлгісі (түсінікті қазақша/орысша бағандармен жүктеуге болады):"
                  : "Образец таблицы Excel (можно заполнять с понятными русскими или казахскими заголовками):"}
              </div>
              <a
                href={getDatasetTemplateXlsxUrl(uiLang)}
                download
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-brand-800"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                {isKz
                  ? "Бос үлгі + нұсқаулық (.xlsx)"
                  : "Скачать шаблон-образец с инструкцией (.xlsx)"}
              </a>
            </div>

            <div className="mt-2.5 overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead className="bg-brand-50/80 text-brand-900">
                  <tr>
                    <th className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-bold">
                      {isKz ? "Оқушы (ID)" : "Ученик (ID)"}
                    </th>
                    <th className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-bold">
                      {isKz ? "Сынып" : "Класс"}
                    </th>
                    <th className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-bold">
                      {isKz ? "Оқыту тілі" : "Язык обучения"}
                    </th>
                    <th className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-bold">
                      {isKz ? "Тақырып коды" : "Код темы"}
                    </th>
                    <th className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-bold">
                      {isKz ? "Оқулық" : "Учебник"}
                    </th>
                    <th className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-bold">
                      {isKz ? "Өткізілген сағат" : "Уроков проведено"}
                    </th>
                    <th className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-bold">
                      {isKz ? "Қайталау сағаты" : "Часов на повторение"}
                    </th>
                    <th className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-bold">
                      {isKz ? "Кіріс балл" : "Входной балл"}
                    </th>
                    <th className="whitespace-nowrap border-b border-slate-200 px-2.5 py-1.5 font-bold">
                      {isKz ? "Қорытынды балл" : "Итоговый балл"}
                    </th>
                  </tr>
                </thead>
                <tbody className="num-tabular divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="whitespace-nowrap px-2.5 py-1.5 font-semibold text-ink">
                      {isKz ? "Оқ-01" : "Уч-01"}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-1.5">5Б</td>
                    <td className="whitespace-nowrap px-2.5 py-1.5">
                      {isKz ? "Орыс" : "Русский"}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-1.5 font-mono">5.1.2.16</td>
                    <td className="whitespace-nowrap px-2.5 py-1.5">
                      {isKz ? "1-басылым" : "Издание 1"}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-1.5">4</td>
                    <td className="whitespace-nowrap px-2.5 py-1.5">1</td>
                    <td className="whitespace-nowrap px-2.5 py-1.5">48</td>
                    <td className="whitespace-nowrap px-2.5 py-1.5 font-bold text-ink">62</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="mt-2 text-[11px] text-slate-500">
              {isKz
                ? "Қарапайым ереже: аты-жөнінсіз шартты нөмір (Оқ-01), балдар 0-ден 100-ге дейін, сағаттар бүтін санмен. Жоғарыдағы батырмамен дайын бос үлгіні жүктеп алып, өз сыныбыңызды толтыра салсаңыз жеткілікті."
                : "Простое правило: номер ученика без ФИО (Уч-01), баллы от 0 до 100, часы — целые числа. Проще всего скачать готовый шаблон по зелёной кнопке справа: там уже есть понятные колонки, пример и лист «Инструкция»."}
            </div>
          </div>
        )}

        {savedNotice && (
          <div className="mx-6 mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
            {savedNotice}
          </div>
        )}

        {errorMsg && (
          <div className="mx-6 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Table */}
        <div className="flex-1 overflow-auto px-4 pb-4 pt-0 sm:px-5 sm:pb-5 sm:pt-0">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 text-xs font-semibold text-slate-700 shadow-[inset_0_-1px_0_0_#e2e8f0]">
              <tr>
                <th className="whitespace-nowrap px-2.5 py-2">{isKz ? "Оқушы (ID)" : "Ученик (ID)"}</th>
                <th className="whitespace-nowrap px-2 py-2">{isKz ? "Сынып" : "Класс"}</th>
                <th className="whitespace-nowrap px-2 py-2">{isKz ? "Тіл" : "Язык"}</th>
                <th className="px-2.5 py-2">{isKz ? "Тақырып" : "Тема"}</th>
                <th className="whitespace-nowrap px-2 py-2">{isKz ? "Оқулық" : "Учебник"}</th>
                <th className="whitespace-nowrap px-2 py-2">{isKz ? "Сағ." : "Ур."}</th>
                <th className="whitespace-nowrap px-2 py-2">{isKz ? "Қайт." : "Повт."}</th>
                <th className="whitespace-nowrap px-2 py-2">{isKz ? "Кіріс" : "Вход"}</th>
                <th className="whitespace-nowrap px-2 py-2">{isKz ? "Қорытынды" : "Итог"}</th>
                <th className="whitespace-nowrap px-2.5 py-2 text-right">{isKz ? "Әрекет" : "Действие"}</th>
              </tr>
            </thead>
            <tbody className="num-tabular divide-y divide-slate-100">
              {tableLoading && !preview ? (
                <TableSkeletonRows rows={8} />
              ) : (
              preview?.rows.map((r, i) => {
                const key = `${r.student_id}__${r.goal_code}`;
                const draft = edits[key];
                const isDirty = Boolean(draft);
                return (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-2.5 py-2 font-mono font-medium">{r.student_id}</td>
                  <td className="whitespace-nowrap px-2 py-2 font-semibold">{r.class_name}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs text-slate-600">
                    {formatLanguageLabel(String(r.language), uiLang)}
                  </td>
                  <td className="px-2.5 py-2">
                    <div className="font-semibold text-ink">
                      {formatShortGoalName(String(r.goal_code), uiLang)}
                    </div>
                    <div className="code-chip text-[11px] text-slate-400">{r.goal_code}</div>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-xs font-medium text-slate-700">
                    {formatEditionShort(String(r.textbook_edition), uiLang)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2">{r.actual_hours}</td>
                  <td className="whitespace-nowrap px-2 py-2">{r.review_hours_plan}</td>
                  <td className="whitespace-nowrap px-2 py-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={draft ? draft.pre : String(r.pre_score)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleSaveRow(r);
                      }}
                      onChange={(e) =>
                        setEdits((prev) => ({
                          ...prev,
                          [key]: { pre: e.target.value, post: prev[key]?.post ?? String(r.post_score) },
                        }))
                      }
                      className="num-tabular w-16 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-ink focus:border-brand-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={draft ? draft.post : String(r.post_score)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleSaveRow(r);
                      }}
                      onChange={(e) =>
                        setEdits((prev) => ({
                          ...prev,
                          [key]: { pre: prev[key]?.pre ?? String(r.pre_score), post: e.target.value },
                        }))
                      }
                      className="num-tabular w-16 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-ink focus:border-brand-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    {isDirty && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveRow(r)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-brand-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-brand-800"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {isKz ? "Сақтау" : "Сохранить"}
                      </button>
                    )}
                  </td>
                </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
