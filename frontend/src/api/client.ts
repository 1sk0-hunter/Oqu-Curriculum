import type {
  CompareEditionsResponse,
  DataQualityReport,
  DatasetPreviewResponse,
  LangCode,
  MethodologistPackResponse,
  OverviewResponse,
  RebalanceResponse,
  TaskItem,
  TaskMapResponse,
  TeachingGroupsResponse,
} from "../types/api";

const BASE = "/api/v1";

async function requestJson<T>(url: string, init?: RequestInit, retries = 2): Promise<T> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${BASE}${url}`, init);
      if (!res.ok) {
        // Retry transient 500/502/503 proxy hiccups on Windows ephemeral ports
        if (res.status >= 500 && attempt < retries) {
          await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
          continue;
        }
        let detail = `HTTP ${res.status}`;
        try {
          const errBody = await res.json();
          if (errBody?.detail) detail = String(errBody.detail);
        } catch {
          // ignore non-json error bodies
        }
        throw new Error(detail);
      }
      return (await res.json()) as Promise<T>;
    } catch (err) {
      lastErr = err;
      const isNetworkErr = err instanceof TypeError || (err instanceof Error && err.message === "Failed to fetch");
      if (isNetworkErr && attempt < retries) {
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Network error");
}

export function fetchOverview(threshold = 60): Promise<OverviewResponse> {
  return requestJson<OverviewResponse>(`/overview?threshold=${threshold}`);
}

export function fetchCompareEditions(
  goalCode = "5.1.2.16",
  baselineTol = 5.0,
  threshold = 60,
  editionA?: string,
  editionB?: string
): Promise<CompareEditionsResponse> {
  const qs = new URLSearchParams({
    goal_code: goalCode,
    baseline_tol: String(baselineTol),
    threshold: String(threshold),
  });
  if (editionA && editionB && editionA !== editionB) {
    qs.set("edition_a", editionA);
    qs.set("edition_b", editionB);
  }
  return requestJson<CompareEditionsResponse>(`/compare-editions?${qs.toString()}`);
}

export function postRebalance(params: {
  donor_goal?: string;
  target_goal?: string;
  hours_delta?: number;
  custom_allocations?: Record<string, number>;
  threshold?: number;
}): Promise<RebalanceResponse> {
  return requestJson<RebalanceResponse>("/rebalance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export function fetchSampleTasks(): Promise<TaskItem[]> {
  return requestJson<TaskItem[]>("/tasks");
}

export function mapTaskText(taskText: string, lang: LangCode): Promise<TaskMapResponse> {
  return requestJson<TaskMapResponse>("/ai/map-task", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task_text: taskText, lang }),
  });
}

export function generateMethodologistPack(params: {
  lang: LangCode;
  donor_goal?: string;
  target_goal?: string;
  hours_delta?: number;
  custom_allocations?: Record<string, number>;
  threshold?: number;
  baseline_tol?: number;
}): Promise<MethodologistPackResponse> {
  return requestJson<MethodologistPackResponse>("/ai/methodologist-pack", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export async function downloadMethodologistPackDocx(
  pack: MethodologistPackResponse
): Promise<void> {
  const res = await fetch(`${BASE}/ai/methodologist-pack/docx`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pack),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `oqupulse_memo_${pack.lang}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function fetchDatasetPreview(params?: {
  class_name?: string;
  goal_code?: string;
  limit?: number;
}): Promise<DatasetPreviewResponse> {
  const qs = new URLSearchParams();
  if (params?.class_name) qs.set("class_name", params.class_name);
  if (params?.goal_code) qs.set("goal_code", params.goal_code);
  if (params?.limit) qs.set("limit", String(params.limit));
  const query = qs.toString();
  return requestJson<DatasetPreviewResponse>(`/dataset/preview${query ? `?${query}` : ""}`);
}

export async function uploadDatasetCsv(file: File): Promise<DataQualityReport> {
  const form = new FormData();
  form.append("file", file);
  return requestJson<DataQualityReport>("/dataset/upload", {
    method: "POST",
    body: form,
  });
}

export function resetDatasetCsv(): Promise<DataQualityReport> {
  return requestJson<DataQualityReport>("/dataset/reset", {
    method: "POST",
  });
}

export function getDatasetDownloadUrl(): string {
  return `${BASE}/dataset/download`;
}

export function getDatasetDownloadXlsxUrl(): string {
  return `${BASE}/dataset/download-xlsx`;
}

export function getDatasetTemplateXlsxUrl(lang: LangCode): string {
  return `${BASE}/dataset/template-xlsx?lang=${lang}`;
}

export function updateDatasetRow(params: {
  student_id: string;
  goal_code: string;
  pre_score: number;
  post_score: number;
}): Promise<{ status: string; row: Record<string, string | number> }> {
  return requestJson("/dataset/row", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export function fetchTeachingGroups(
  goalCode = "5.1.2.16",
  threshold = 60,
  className?: string
): Promise<TeachingGroupsResponse> {
  const qs = new URLSearchParams({
    goal_code: goalCode,
    threshold: String(threshold),
  });
  if (className) qs.set("class_name", className);
  return requestJson<TeachingGroupsResponse>(`/teaching-groups?${qs.toString()}`);
}
