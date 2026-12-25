// Operator CLI for the fix page. Runs locally with the service key; never part of dist/.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { basename, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

export const STATUSES = ["new", "explained", "proposed", "approved", "in_progress", "done"] as const;
export type Status = (typeof STATUSES)[number];

export interface Report {
  id: string;
  owner: string;
  kind: string;
  body: string;
  screenshot_path: string | null;
  status: Status;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  seq: number;
  report_id: string;
  author: "learner" | "team";
  kind: string;
  body: string;
  image_path: string | null;
  created_at: string;
}

/** The narrow slice of Supabase this tool uses. Tests inject a fake. */
export interface OperatorClient {
  listReports(): Promise<Report[]>;
  getReport(id: string): Promise<Report | null>;
  listMessages(reportId?: string): Promise<Message[]>;
  uploadImage(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  downloadImage(path: string): Promise<Uint8Array>;
  postMessage(args: {
    reportId: string;
    kind: "reply" | "proposal" | "status";
    body: string;
    imagePath: string | null;
    newStatus: Status | null;
  }): Promise<string>;
}

export interface Io {
  out(line: string): void;
  err(line: string): void;
}

export interface Deps {
  io: Io;
  env: Record<string, string | undefined>;
  makeClient(url: string, key: string): OperatorClient;
  cwd: string;
}

export class UsageError extends Error {}

const BUCKET = "fix-reports";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const USAGE = `Usage: node scripts/fix-reports.ts <command>
  list [--status new|explained|proposed|approved|in_progress|done|all]
  show <id>
  download <id> [--out dir]
  message <id> --text "..." [--image path.png]
  reply <id> --text "..." [--status explained]
  propose <id> --text "..." --image path.png
  status <id> <new|explained|proposed|approved|in_progress|done> [--text "..."]`;

export function parseDotenv(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let value = (m[2] ?? "").trim();
    if (
      value.length >= 2 &&
      (value[0] === '"' || value[0] === "'") &&
      value[value.length - 1] === value[0]
    ) {
      value = value.slice(1, -1);
    }
    result[m[1] as string] = value;
  }
  return result;
}

export function isStatus(value: string): value is Status {
  return (STATUSES as readonly string[]).includes(value);
}

function sortMessages(messages: Message[]): Message[] {
  return [...messages].sort((a, b) =>
    a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.seq - b.seq,
  );
}

/** A learner message newer than the last team message (or any learner message and no team one). */
export function unreadByTeam(messages: Message[]): boolean {
  const sorted = sortMessages(messages);
  let lastLearner = -1;
  let lastTeam = -1;
  sorted.forEach((m, i) => {
    if (m.author === "learner") lastLearner = i;
    else lastTeam = i;
  });
  return lastLearner > lastTeam;
}

export function selectReports(
  reports: Report[],
  messages: Message[],
  status: string | undefined,
): { report: Report; unread: boolean }[] {
  const byReport = new Map<string, Message[]>();
  for (const m of messages) {
    const list = byReport.get(m.report_id) ?? [];
    list.push(m);
    byReport.set(m.report_id, list);
  }
  const rows = reports.map((report) => ({
    report,
    unread: unreadByTeam(byReport.get(report.id) ?? []),
  }));
  const picked = rows.filter(({ report, unread }) => {
    if (status === undefined) return report.status === "new" || unread;
    if (status === "all") return true;
    return report.status === status;
  });
  return picked.sort((a, b) => (a.report.created_at < b.report.created_at ? 1 : -1));
}

function preview(text: string, max = 50): string {
  const one = text.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}

function requireId(positionals: string[]): string {
  const id = positionals[0];
  if (!id) throw new UsageError("Missing report id.");
  if (!UUID.test(id)) throw new UsageError(`Not a report id: ${id}`);
  return id;
}

function requireText(value: string | undefined): string {
  if (value === undefined || value.trim() === "") throw new UsageError("Missing --text.");
  if (value.length > 4000) throw new UsageError("--text is longer than 4000 characters.");
  return value;
}

function readImage(path: string): { bytes: Uint8Array; contentType: string; ext: string } {
  const ext = extname(path).toLowerCase();
  const contentType = IMAGE_TYPES[ext];
  if (!contentType) throw new UsageError("Image must be .png, .jpg, .jpeg or .webp.");
  if (!existsSync(path) || !statSync(path).isFile()) {
    throw new UsageError(`Image not found: ${path}`);
  }
  if (statSync(path).size > MAX_IMAGE_BYTES) throw new UsageError("Image is larger than 5 MB.");
  return { bytes: readFileSync(path), contentType, ext: ext === ".jpeg" ? ".jpg" : ext };
}

async function loadReport(client: OperatorClient, id: string): Promise<Report> {
  const report = await client.getReport(id);
  if (!report) throw new UsageError(`No report with id ${id}.`);
  return report;
}

/** Upload first, so a failed upload never leaves a message that points at nothing. */
async function uploadTeamImage(
  client: OperatorClient,
  report: Report,
  imagePath: string,
): Promise<string> {
  const { bytes, contentType, ext } = readImage(imagePath);
  const path = `${report.owner}/${report.id}/team/${randomUUID()}${ext}`;
  await client.uploadImage(path, bytes, contentType);
  return path;
}

function formatThread(report: Report, messages: Message[]): string[] {
  const lines = [
    `Report ${report.id}`,
    `Kind: ${report.kind}   Status: ${report.status}`,
    `Created: ${report.created_at}   Updated: ${report.updated_at}`,
    `Screenshot: ${report.screenshot_path ?? "none"}`,
    "",
    report.body,
    "",
    "--- thread ---",
  ];
  const sorted = sortMessages(messages);
  if (sorted.length === 0) lines.push("(no messages)");
  for (const m of sorted) {
    lines.push(`[${m.created_at}] ${m.author}/${m.kind}${m.image_path ? ` (image: ${m.image_path})` : ""}`);
    if (m.body) lines.push(m.body);
    lines.push("");
  }
  return lines;
}

export async function run(argv: string[], deps: Deps): Promise<number> {
  const { io } = deps;
  try {
    const [command, ...rest] = argv;
    if (!command || command === "help" || command === "--help") {
      io.out(USAGE);
      return command ? 0 : 1;
    }
    const known = ["list", "show", "download", "message", "reply", "propose", "status"];
    if (!known.includes(command)) throw new UsageError(`Unknown command: ${command}`);

    let parsed;
    try {
      parsed = parseArgs({
        args: rest,
        allowPositionals: true,
        options: {
          status: { type: "string" },
          out: { type: "string" },
          text: { type: "string" },
          image: { type: "string" },
        },
      });
    } catch (e) {
      throw new UsageError(e instanceof Error ? e.message : "Bad arguments.");
    }
    const { values, positionals } = parsed;
    const allowed: Record<string, string[]> = {
      list: ["status"],
      show: [],
      download: ["out"],
      message: ["text", "image"],
      reply: ["text", "status"],
      propose: ["text", "image"],
      status: ["text"],
    };
    for (const name of Object.keys(values)) {
      if (!(allowed[command] ?? []).includes(name)) {
        throw new UsageError(`--${name} is not valid for ${command}.`);
      }
    }

    // Validate everything that needs no network before reading credentials.
    let id = "";
    let newStatus: Status | null = null;
    if (command === "list") {
      const s = values.status;
      if (s !== undefined && s !== "all" && !isStatus(s)) {
        throw new UsageError(`Unknown status: ${s}`);
      }
    } else {
      id = requireId(positionals);
    }
    if (command === "reply" && values.status !== undefined) {
      if (!isStatus(values.status)) throw new UsageError(`Unknown status: ${values.status}`);
      newStatus = values.status;
    }
    if (command === "status") {
      const s = positionals[1];
      if (!s) throw new UsageError("Missing new status.");
      if (!isStatus(s)) throw new UsageError(`Unknown status: ${s}`);
      newStatus = s;
    }
    const extra = command === "list" ? 0 : command === "status" ? 2 : 1;
    if (positionals.length > extra) throw new UsageError("Too many arguments.");
    let text = values.text;
    if (command === "message" || command === "reply" || command === "propose") {
      text = requireText(text);
    } else if (command === "status" && text !== undefined) {
      text = requireText(text);
    }
    if (command === "propose" && !values.image) throw new UsageError("propose needs --image.");
    if (values.image) readImage(values.image); // fail early on a bad file

    const env = { ...deps.env };
    const file = join(deps.cwd, ".env.operator");
    if (existsSync(file)) {
      const fromFile = parseDotenv(readFileSync(file, "utf8"));
      for (const name of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
        if (!env[name] && fromFile[name]) env[name] = fromFile[name];
      }
    }
    const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((n) => !env[n]);
    if (missing.length > 0) {
      io.err(
        `Missing ${missing.join(" and ")}. Set it in the environment or in .env.operator.`,
      );
      return 1;
    }
    const client = deps.makeClient(env.SUPABASE_URL as string, env.SUPABASE_SERVICE_ROLE_KEY as string);

    switch (command) {
      case "list": {
        const [reports, messages] = await Promise.all([client.listReports(), client.listMessages()]);
        const rows = selectReports(reports, messages, values.status);
        if (rows.length === 0) {
          io.out("No reports.");
          break;
        }
        io.out(["id", "created", "kind", "status", "unread", "preview"].join("\t"));
        for (const { report, unread } of rows) {
          io.out(
            [
              report.id,
              report.created_at.slice(0, 16).replace("T", " "),
              report.kind,
              report.status,
              unread ? "yes" : "",
              preview(report.body),
            ].join("\t"),
          );
        }
        break;
      }
      case "show": {
        const report = await loadReport(client, id);
        for (const line of formatThread(report, await client.listMessages(id))) io.out(line);
        break;
      }
      case "download": {
        const report = await loadReport(client, id);
        const messages = sortMessages(await client.listMessages(id));
        const dir = resolve(deps.cwd, values.out ?? join("fix-downloads", id));
        mkdirSync(dir, { recursive: true });
        const targets: { remote: string; local: string }[] = [];
        if (report.screenshot_path) {
          targets.push({
            remote: report.screenshot_path,
            local: `screenshot${extname(report.screenshot_path)}`,
          });
        }
        messages.forEach((m, i) => {
          if (m.image_path) {
            const safe = basename(m.image_path).replace(/[^A-Za-z0-9._-]/g, "_");
            targets.push({
              remote: m.image_path,
              local: `${String(i + 1).padStart(2, "0")}-${m.author}-${safe}`,
            });
          }
        });
        if (targets.length === 0) io.out("No images.");
        for (const t of targets) {
          const bytes = await client.downloadImage(t.remote);
          const dest = join(dir, t.local);
          writeFileSync(dest, bytes);
          io.out(dest);
        }
        break;
      }
      case "message":
      case "reply":
      case "propose": {
        const report = await loadReport(client, id);
        const imagePath = values.image ? await uploadTeamImage(client, report, values.image) : null;
        // The table only lets the team author reply/proposal/status, so a plain chat
        // message is a `reply` that leaves the status alone.
        const kind = command === "propose" ? "proposal" : "reply";
        const status = command === "propose" ? "proposed" : newStatus;
        await client.postMessage({
          reportId: id,
          kind,
          body: text as string,
          imagePath,
          newStatus: status,
        });
        io.out(status ? `Posted ${kind}; status is now ${status}.` : `Posted ${kind}.`);
        break;
      }
      case "status": {
        await loadReport(client, id);
        await client.postMessage({
          reportId: id,
          kind: "status",
          body: text ?? "",
          imagePath: null,
          newStatus,
        });
        io.out(`Status is now ${newStatus}.`);
        break;
      }
    }
    return 0;
  } catch (e) {
    if (e instanceof UsageError) {
      io.err(e.message);
      io.err(USAGE);
      return 2;
    }
    // Only the message: never the whole error, which may carry request details.
    io.err(`Failed: ${e instanceof Error ? e.message : "unknown error"}`);
    return 1;
  }
}

function failure(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`);
}

export function makeSupabaseClient(url: string, key: string): OperatorClient {
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    async listReports() {
      const { data, error } = await sb.from("fix_reports").select("*").order("created_at");
      failure("list reports", error);
      return (data ?? []) as Report[];
    },
    async getReport(id) {
      const { data, error } = await sb.from("fix_reports").select("*").eq("id", id).maybeSingle();
      failure("read report", error);
      return (data as Report | null) ?? null;
    },
    async listMessages(reportId) {
      let q = sb.from("fix_messages").select("*");
      if (reportId) q = q.eq("report_id", reportId);
      const { data, error } = await q.order("created_at").order("seq");
      failure("list messages", error);
      return (data ?? []) as Message[];
    },
    async uploadImage(path, bytes, contentType) {
      const { error } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType });
      failure("upload image", error);
    },
    async downloadImage(path) {
      const { data, error } = await sb.storage.from(BUCKET).download(path);
      failure("download image", error);
      return new Uint8Array(await (data as Blob).arrayBuffer());
    },
    async postMessage(a) {
      const { data, error } = await sb.rpc("team_post_fix_message", {
        p_report_id: a.reportId,
        p_kind: a.kind,
        p_body: a.body,
        p_image_path: a.imagePath,
        p_new_status: a.newStatus,
      });
      failure("post message", error);
      return data as string;
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const code = await run(process.argv.slice(2), {
    io: { out: (l) => console.log(l), err: (l) => console.error(l) },
    env: process.env,
    makeClient: makeSupabaseClient,
    cwd: process.cwd(),
  });
  process.exitCode = code;
}
