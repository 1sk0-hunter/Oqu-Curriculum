import { useEffect, useRef, useState } from "react";
import { FileSpreadsheet, ShieldCheck, Sparkles, Trash2, UserCheck, X } from "lucide-react";
import type { LangCode } from "../types/api";
import {
  buildDemoLocalNames,
  extractNamesFromFile,
  formatLocalNamesText,
  parseLocalNamesText,
  type LocalNameMap,
} from "../utils/localNames";

interface LocalNamesModalProps {
  open: boolean;
  onClose: () => void;
  uiLang: LangCode;
  localNames: LocalNameMap;
  knownStudentIds: string[];
  onSave: (map: LocalNameMap) => void;
}

export function LocalNamesModal({
  open,
  onClose,
  uiLang,
  localNames,
  knownStudentIds,
  onSave,
}: LocalNamesModalProps) {
  const isKz = uiLang === "kz";
  const [rawText, setRawText] = useState("");
  const [importNote, setImportNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setRawText(formatLocalNamesText(localNames));
      setImportNote(null);
    }
  }, [open, localNames]);

  if (!open) return null;

  const parsedPreview = parseLocalNamesText(rawText);
  const parsedCount = Object.keys(parsedPreview).length;

  async function handleFileUpload(file: File) {
    try {
      const extracted = await extractNamesFromFile(file);
      const count = Object.keys(extracted).length;
      if (count === 0) {
        setImportNote(
          isKz
            ? "Файлдан «student_id» және «ФИО» (немесе «Аты-жөні») бағандары табылмады."
            : "В файле не найдены колонки «student_id» и «ФИО» (или «Имя»)."
        );
        return;
      }
      setRawText(formatLocalNamesText(extracted));
      setImportNote(
        isKz
          ? `Браузерде ${count} есім оқылды (серверге жіберілген жоқ).`
          : `Прочитано ${count} имён локально в браузере (на сервер не отправлено).`
      );
    } catch {
      setImportNote(
        isKz
          ? "Файлды оқу мүмкін болмады. .xlsx немесе .csv форматын тексеріңіз."
          : "Не удалось прочитать файл. Проверьте формат .xlsx или .csv."
      );
    }
  }

  function handleApplyDemo() {
    const sample = buildDemoLocalNames(knownStudentIds);
    setRawText(formatLocalNamesText(sample));
  }

  function handleSave() {
    onSave(parsedPreview);
    onClose();
  }

  function handleClear() {
    setRawText("");
    onSave({});
    onClose();
  }

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-brand-700" />
              <h3 className="text-base font-extrabold text-ink">
                {isKz
                  ? "Оқушылардың аты-жөнін локалды қосу"
                  : "Локальная подстановка фамилий учеников"}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {isKz
                ? "Журналдағы ID кодтарын (мысалы, STU_5B_04) нақты аты-жөнімен сәйкестендіріңіз."
                : "Сопоставьте обезличенные ID из таблицы (например, STU_5B_04) с реальными именами учеников."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              {isKz
                ? "Дербес деректер қорғалған: аты-жөндер тек сіздің браузеріңізде (localStorage) сақталады және ешқашан серверге жіберілмейді."
                : "Персональные данные не покидают ваш компьютер: фамилии хранятся только в браузере (localStorage) и никогда не отправляются на сервер."}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700">
              {isKz
                ? "Excel-ден «ФИО» бағанын жүктеу немесе қолмен енгізу:"
                : "Загрузите колонку «ФИО» из Excel или вставьте список:"}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.csv,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFileUpload(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-brand-700" />
                {isKz ? "Excel / CSV-ден оқу" : "Загрузить из Excel"}
              </button>
              <button
                type="button"
                onClick={handleApplyDemo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isKz ? "Демо-есімдер" : "Демо-имена"}
              </button>
            </div>
          </div>

          {importNote && (
            <div className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
              {importNote}
            </div>
          )}

          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={8}
            placeholder={
              isKz
                ? "STU_5B_01 — Алибек К.\nSTU_5B_02 — Айгерим С.\nSTU_5V_03 — Данияр М."
                : "STU_5B_01 — Алибек К.\nSTU_5B_02 — Айгерим С.\nSTU_5V_03 — Данияр М."
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 font-mono text-xs text-ink outline-none focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100"
          />

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              {isKz ? "Танылған сәйкестіктер:" : "Распознано соответствий:"}{" "}
              <b className="num-tabular text-ink">{parsedCount}</b>
            </span>
            {Object.keys(localNames).length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isKz ? "Тазалау (ID қайтару)" : "Очистить (вернуть ID)"}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 rounded-b-2xl">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {isKz ? "Бас тарту" : "Отмена"}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-800"
          >
            {isKz ? "Браузерде қолдану" : "Применить в браузере"}
          </button>
        </div>
      </div>
    </div>
  );
}
