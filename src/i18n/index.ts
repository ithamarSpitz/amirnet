const files = import.meta.glob<Record<string, string>>("../locales/he/*.json", {
  eager: true,
  import: "default",
});

export function findDuplicateKeys(files: Record<string, Record<string, string>>): string[] {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const table of Object.values(files)) {
    for (const key of Object.keys(table)) {
      if (seen.has(key)) dups.add(key);
      seen.add(key);
    }
  }
  return [...dups];
}

function load(all: Record<string, Record<string, string>>): Record<string, string> {
  const dups = findDuplicateKeys(all);
  if (dups.length > 0) {
    throw new Error(`Duplicate locale key: ${dups.join(", ")}`);
  }
  return Object.assign({}, ...Object.values(all)) as Record<string, string>;
}

const messages = load(files);

export type MessageKey = string;

export function t(key: string): string {
  if (Object.hasOwn(messages, key)) {
    return messages[key] ?? `[[${key}]]`;
  }
  return `[[${key}]]`;
}
