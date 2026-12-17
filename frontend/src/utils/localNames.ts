const STORAGE_KEY = "oqupulse_local_names_v1";

export type LocalNameMap = Record<string, string>;

export function loadLocalNames(): LocalNameMap {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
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
      window.sessionStorage.removeItem(STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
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
    const match = line.match(/^([^\s,;—–-]+(?:\s*[-_]\s*[^\s,;—–-]+)*?)\s*(?:[,\t;]|—|–|\s-\s)\s*(.+)$/);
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
    const suffix = idx >= SAMPLE_KZ_NAMES.length ? ` (${Math.floor(idx / SAMPLE_KZ_NAMES.length) + 1})` : "";
    result[id] = `${baseName}${suffix}`;
  });
  return result;
}

export function displayStudentLabel(studentId: string, localNames: LocalNameMap): string {
  return localNames[studentId] ? `${localNames[studentId]}` : studentId;
}
