import { readSheet } from "read-excel-file/browser";

const STORAGE_KEY = "oqupulse_local_names_v1";

export type LocalNameMap = Record<string, string>;

export function loadLocalNames(): LocalNameMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed as LocalNameMap;
    }
  } catch {
    // Ignore storage errors in restricted browser contexts
  }
  return {};
}

export function saveLocalNames(map: LocalNameMap): void {
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage errors
  }
}

export function parseLocalNamesText(text: string): LocalNameMap {
  const result: LocalNameMap = {};
  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    // Support: "ID — Name", "ID - Name", "ID\tName", "ID;Name", "ID,Name"
    const match = line.match(
      /^([^\s,;—–-]+(?:\s*[-_]\s*[^\s,;—–-]+)*?)\s*(?:[,\t;]|—|–|\s-\s)\s*(.+)$/
    );
    if (match) {
      const id = match[1].trim();
      const name = match[2].trim();
      if (id && name && id.toLowerCase() !== "student_id") {
        result[id] = name;
      }
    }
  }
  return result;
}

export function formatLocalNamesText(map: LocalNameMap): string {
  return Object.entries(map)
    .map(([id, name]) => `${id} — ${name}`)
    .join("\n");
}

const ID_HEADER_CANDIDATES = ["student_id", "id", "код", "код ученика", "оқушы id"];
const NAME_HEADER_CANDIDATES = [
  "фио",
  "ф.и.о.",
  "ф.и.о",
  "имя",
  "фамилия",
  "student_name",
  "name",
  "аты-жөні",
  "оқушы",
];

/**
 * Reads student_id -> ФИО directly from an Excel (.xlsx) or CSV file
 * 100% locally in the browser — names are NEVER uploaded to the server.
 */
export async function extractNamesFromFile(file: File): Promise<LocalNameMap> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    const rows = await readSheet(file);
    if (rows.length < 2) return {};
    const headers = rows[0].map((cell) => String(cell ?? "").trim().toLowerCase());
    const idIdx = headers.findIndex((h) => ID_HEADER_CANDIDATES.includes(h));
    const nameIdx = headers.findIndex((h) => NAME_HEADER_CANDIDATES.includes(h));
    if (idIdx === -1 || nameIdx === -1) return {};
    const map: LocalNameMap = {};
    for (let i = 1; i < rows.length; i += 1) {
      const idVal = String(rows[i][idIdx] ?? "").trim();
      const nameVal = String(rows[i][nameIdx] ?? "").trim();
      if (idVal && nameVal) {
        map[idVal] = nameVal;
      }
    }
    return map;
  }

  // Fallback for CSV/TXT
  const text = await file.text();
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return parseLocalNamesText(text);
  const sep = lines[0].includes(";") ? ";" : lines[0].includes("\t") ? "\t" : ",";
  const headers = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, "").toLowerCase());
  const idIdx = headers.findIndex((h) => ID_HEADER_CANDIDATES.includes(h));
  const nameIdx = headers.findIndex((h) => NAME_HEADER_CANDIDATES.includes(h));
  if (idIdx === -1 || nameIdx === -1) {
    return parseLocalNamesText(text);
  }
  const map: LocalNameMap = {};
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
    const idVal = cols[idIdx] ?? "";
    const nameVal = cols[nameIdx] ?? "";
    if (idVal && nameVal) {
      map[idVal] = nameVal;
    }
  }
  return map;
}

const SAMPLE_KZ_NAMES = [
  "Алибек К.",
  "Айгерим С.",
  "Данияр М.",
  "Аружан Т.",
  "Нурсултан Б.",
  "Мадина Е.",
  "Тимур А.",
  "Амина Ж.",
  "Санжар Н.",
  "Диана Р.",
  "Ерасыл О.",
  "Алина В.",
  "Бекзат Д.",
  "София П.",
  "Ислам К.",
  "Жанель У.",
  "Арман С.",
  "Камила Л.",
  "Мирас Г.",
  "Аяулым Х.",
  "Кирилл И.",
  "Томирис Ф.",
  "Рамазан Ш.",
  "Ева Ч.",
  "Нурислам З.",
  "Асель Я.",
  "Максим Ю.",
  "Мерей Э.",
  "Богдан Ц.",
  "Инжу Щ.",
];

export function buildDemoLocalNames(studentIds: string[]): LocalNameMap {
  const result: LocalNameMap = {};
  studentIds.forEach((id, idx) => {
    const baseName = SAMPLE_KZ_NAMES[idx % SAMPLE_KZ_NAMES.length];
    const suffix =
      idx >= SAMPLE_KZ_NAMES.length
        ? ` (${Math.floor(idx / SAMPLE_KZ_NAMES.length) + 1})`
        : "";
    result[id] = `${baseName}${suffix}`;
  });
  return result;
}

export function displayStudentLabel(studentId: string, localNames: LocalNameMap): string {
  return localNames[studentId] ? `${localNames[studentId]}` : studentId;
}
