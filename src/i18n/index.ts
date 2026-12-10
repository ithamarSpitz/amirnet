import messages from "../locales/he/common.json";

export type MessageKey = keyof typeof messages;

export function t(key: string): string {
  if (Object.hasOwn(messages, key)) {
    return (messages as Record<string, string>)[key] ?? `[[${key}]]`;
  }
  return `[[${key}]]`;
}
