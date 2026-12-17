export type Route =
  | { name: "today" }
  | { name: "journal" }
  | { name: "dictionary"; query: string }
  | { name: "notebook" }
  | { name: "settings" }
  | { name: "diagnosis" }
  | { name: "writing" }
  | { name: "play"; taskId: string }
  | { name: "assessment" }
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
    case "notebook":
    case "settings":
    case "diagnosis":
    case "writing":
    case "simulation":
    case "readiness":
    case "signup":
    case "assessment":
      return { name: path };
    case "dictionary": {
      const m = /(?:^|&)q=([^&]*)/.exec(search);
      return { name: "dictionary", query: m?.[1] === undefined ? "" : decodeURIComponent(m[1]) };
    }
    default:
      break;
  }
  if (path.startsWith("play/")) {
    const taskId = decodeURIComponent(path.slice("play/".length));
    // The day's assessment is not a Play task; its own screen takes over.
    if (taskId === "assess") return { name: "assessment" };
    return taskId === "" ? TODAY : { name: "play", taskId };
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
    default:
      return `#${r.name}`;
  }
}
