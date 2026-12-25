import { isSetTask } from "../learning/taskExercises.ts";

/** The fix page: the list, the new-report form, or one thread (`#fixes/<id>`). */
export type FixView = { kind: "list" } | { kind: "new" } | { kind: "thread"; id: string };

export type Route =
  | { name: "today" }
  | { name: "journal" }
  | { name: "progress" }
  | { name: "dictionary"; query: string }
  | { name: "notebook" }
  | { name: "settings" }
  | { name: "fixes"; view: FixView }
  | { name: "diagnosis" }
  | { name: "writing" }
  | { name: "play"; taskId: string }
  | { name: "set" }
  | { name: "assessment" }
  | { name: "practice" }
  | { name: "report"; seq: number | null }
  | { name: "simulation" }
  | { name: "readiness" }
  | { name: "signup" };

const TODAY: Route = { name: "today" };

function parse(hash: string): Route {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const qIndex = raw.indexOf("?");
  const path = qIndex === -1 ? raw : raw.slice(0, qIndex);
  const search = qIndex === -1 ? "" : raw.slice(qIndex + 1);
  switch (path) {
    case "journal":
    case "progress":
    case "notebook":
    case "settings":
    case "diagnosis":
    case "writing":
    case "simulation":
    case "readiness":
    case "signup":
    case "assessment":
    case "practice":
    case "set":
      return { name: path };
    case "fixes":
      return { name: "fixes", view: { kind: "list" } };
    case "report":
      return { name: "report", seq: null };
    case "dictionary": {
      const m = /(?:^|&)q=([^&]*)/.exec(search);
      return { name: "dictionary", query: m?.[1] === undefined ? "" : decodeURIComponent(m[1]) };
    }
    default:
      break;
  }
  if (path.startsWith("fixes/")) {
    const id = decodeURIComponent(path.slice("fixes/".length));
    if (id === "new") return { name: "fixes", view: { kind: "new" } };
    return /^[A-Za-z0-9-]{1,64}$/.test(id)
      ? { name: "fixes", view: { kind: "thread", id } }
      : { name: "fixes", view: { kind: "list" } };
  }
  if (path.startsWith("report/")) {
    const raw = path.slice("report/".length);
    const seq = /^[1-9][0-9]{0,8}$/.test(raw) ? Number(raw) : null;
    return seq === null ? TODAY : { name: "report", seq };
  }
  if (path.startsWith("play/")) {
    const taskId = decodeURIComponent(path.slice("play/".length));
    // The day's assessment is not a Play task; its own screen takes over.
    if (taskId === "assess") return { name: "assessment" };
    if (taskId === "") return TODAY;
    // Old task links for learn, check, recall and spelling tasks open the current set.
    return isSetTask(taskId) ? { name: "set" } : { name: "play", taskId };
  }
  return TODAY;
}

export function parseHash(hash: string): Route {
  try {
    return parse(hash);
  } catch {
    return TODAY;
  }
}

export function routeToHash(r: Route): string {
  switch (r.name) {
    case "today":
      return "#";
    case "dictionary":
      return r.query === "" ? "#dictionary" : `#dictionary?q=${encodeURIComponent(r.query)}`;
    case "play":
      return `#play/${encodeURIComponent(r.taskId)}`;
    case "fixes":
      return r.view.kind === "list"
        ? "#fixes"
        : r.view.kind === "new"
          ? "#fixes/new"
          : `#fixes/${encodeURIComponent(r.view.id)}`;
    case "report":
      return r.seq === null ? "#report" : `#report/${r.seq}`;
    default:
      return `#${r.name}`;
  }
}
