import auth from "../locales/he/auth.json";
import common from "../locales/he/common.json";

const messages: Record<string, string> = { ...common, ...auth };

export type MessageKey = keyof typeof common | keyof typeof auth;

export function t(key: string): string {
  if (Object.hasOwn(messages, key)) {
    return messages[key] ?? `[[${key}]]`;
  }
  return `[[${key}]]`;
}
