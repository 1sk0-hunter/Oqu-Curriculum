import { useEffect, useState } from "react";
import { fetchToleranceSensitivity } from "../api/client";
import type { LangCode, ToleranceSensitivityResponse } from "../types/api";
import { formatEditionShort } from "../utils/format";

interface Props {
  goalCode: string;
  uiLang: LangCode;
}

export function ToleranceSensitivity({ goalCode, uiLang }: Props) {
  const isKz = uiLang === "kz";
  const [data, setData] = useState<ToleranceSensitivityResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchToleranceSensitivity(goalCode)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      });
    return () => {
      cancelled = true;
    };
  }, [goalCode]);

  if (!data) return null;

  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
      <h4 className="text-sm font-bold text-ink">
        {isKz ? "Қорытынды шекке тәуелді ме? (сезімталдық талдауы)" : "Зависит ли вывод от допуска? (анализ чувствительности)"}
      </h4>
      <div className="mt-3 overflow-x-auto">
        <table className="num-tabular w-full text-left text-xs">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1 pr-3">{isKz ? "Шек, ±балл" : "Допуск, ±б."}</th>
              <th className="py-1 pr-3">{isKz ? "Жұптар" : "Пар"}</th>
              <th className="py-1 pr-3">{isKz ? "Өсім айырмасы" : "Разница прироста"}</th>
              <th className="py-1">{isKz ? "Көшбасшы" : "Лидер"}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.baseline_tol} className={r.baseline_tol === data.default_tol ? "bg-emerald-50 font-bold" : ""}>
                <td className="py-1 pr-3">±{r.baseline_tol}</td>
                <td className="py-1 pr-3">{r.pairs_count > 0 ? r.pair_ids.join(", ").replace(/_vs_/g, " ↔ ") : "—"}</td>
                <td className="py-1 pr-3">{r.mean_diff_gain === null ? "—" : `${r.mean_diff_gain > 0 ? "+" : ""}${r.mean_diff_gain}`}</td>
                <td className="py-1">{r.winner_edition ? formatEditionShort(r.winner_edition, uiLang) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-600">{isKz ? data.note_kz : data.note_ru}</p>
    </div>
  );
}
