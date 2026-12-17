import { useEffect, useState } from "react";
import { Download, FileSpreadsheet, RotateCcw, Upload, X } from "lucide-react";
import {
  fetchDatasetPreview,
  getDatasetDownloadUrl,
  resetDatasetCsv,
  uploadDatasetCsv,
} from "../api/client";
import type { DatasetPreviewResponse, LangCode } from "../types/api";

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
  const [busy, setBusy] = useState(false);

  async function loadPreview(cFilter = classFilter, gFilter = goalFilter) {
    try {
      const res = await fetchDatasetPreview({
        class_name: cFilter || undefined,
        goal_code: gFilter || undefined,
        limit: 80,
      });
      setPreview(res);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load CSV preview");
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

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <h3 className="text-base font-extrabold text-ink">
                {isKz
                  ? "Диагностика деректерінің CSV-инспекторы"
                  : "Live CSV Инспектор и загрузка данных"}
              </h3>
              <p className="num-tabular text-xs text-slate-500">
                {preview
                  ? isKz
                    ? `${preview.source_name} • ${preview.quality.rows} ішінен ${preview.total_matching_rows} жол • ${preview.quality.students} оқушы`
                    : `${preview.source_name} • показано ${preview.total_matching_rows} из ${preview.quality.rows} строк • ${preview.quality.students} учеников`
                  : "..."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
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
              <option value="">{isKz ? "Барлық мақсаттар" : "Все цели"}</option>
              {preview?.quality.goals.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getDatasetDownloadUrl()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-4 w-4 shrink-0" />
              {isKz ? "CSV жүктеу" : "Скачать CSV"}
            </a>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-800">
              <Upload className="h-4 w-4 shrink-0" />
              {busy ? "..." : isKz ? "Өз CSV жүктеу" : "Загрузить свой CSV"}
              <input
                type="file"
                accept=".csv,text/csv"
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

        <div className="border-b border-slate-100 bg-brand-50/40 px-6 py-2 text-xs font-medium text-slate-600">
          {isKz
            ? "Құпиялылық: тек дербес дерексіз оқушы ID-лерін (мысалы, S001) жүктеңіз — ТАӘ, ЖСН және басқа жеке деректерсіз."
            : "Конфиденциальность: загружайте только обезличенные ID учеников (например, S001) — без ФИО, ИИН и персональных данных."}
        </div>

        {errorMsg && (
          <div className="mx-6 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Table */}
        <div className="flex-1 overflow-auto p-6">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead className="sticky top-0 bg-slate-100 text-xs font-semibold text-slate-700">
              <tr>
                <th className="px-3 py-2.5">
                  <div>{isKz ? "Оқушы" : "Ученик"}</div>
                  <div className="font-normal text-slate-400">student_id</div>
                </th>
                <th className="px-3 py-2.5">
                  <div>{isKz ? "Сынып" : "Класс"}</div>
                  <div className="font-normal text-slate-400">class_name</div>
                </th>
                <th className="px-3 py-2.5">
                  <div>{isKz ? "Тіл" : "Язык"}</div>
                  <div className="font-normal text-slate-400">language</div>
                </th>
                <th className="px-3 py-2.5">
                  <div>{isKz ? "ҮОБ коды" : "Код ТУП"}</div>
                  <div className="font-normal text-slate-400">goal_code</div>
                </th>
                <th className="px-3 py-2.5">
                  <div>{isKz ? "Басылым" : "Издание"}</div>
                  <div className="font-normal text-slate-400">textbook_edition</div>
                </th>
                <th className="px-3 py-2.5">
                  <div>{isKz ? "Нақты сағ." : "Факт. ч"}</div>
                  <div className="font-normal text-slate-400">actual_hours</div>
                </th>
                <th className="px-3 py-2.5">
                  <div>{isKz ? "Қайт. сағ." : "План повт."}</div>
                  <div className="font-normal text-slate-400">review_hours_plan</div>
                </th>
                <th className="px-3 py-2.5">
                  <div>{isKz ? "Кіріс" : "Вход"}</div>
                  <div className="font-normal text-slate-400">pre_score</div>
                </th>
                <th className="px-3 py-2.5">
                  <div>{isKz ? "Қорытынды" : "Итог"}</div>
                  <div className="font-normal text-slate-400">post_score</div>
                </th>
              </tr>
            </thead>
            <tbody className="num-tabular divide-y divide-slate-100">
              {preview?.rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50">
                  <td className="px-3 py-2">{r.student_id}</td>
                  <td className="px-3 py-2 font-semibold">{r.class_name}</td>
                  <td className="px-3 py-2">{r.language}</td>
                  <td className="code-chip px-3 py-2 font-bold text-brand-800">{r.goal_code}</td>
                  <td className="px-3 py-2">{r.textbook_edition}</td>
                  <td className="px-3 py-2">{r.actual_hours}</td>
                  <td className="px-3 py-2">{r.review_hours_plan}</td>
                  <td className="px-3 py-2">{r.pre_score}</td>
                  <td className="px-3 py-2 font-bold">{r.post_score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
