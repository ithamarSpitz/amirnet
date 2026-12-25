import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const TEXT_EXT = new Set([".html", ".js", ".css", ".json", ".map", ".webmanifest"]);
const JWT = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

/**
 * The entry chunk (the module script index.html loads) must stay small: country content,
 * screens and the simulation bank are separate chunks. Measured when the bundle was split
 * (S22-T1): 391,379 bytes in a build without Supabase settings, and 611,151 bytes in the
 * production build, where VITE_SUPABASE_* is set and the Supabase client (needed for
 * sign-in on the first screen) is bundled. The limit is the production size plus about 20 %.
 */
export const ENTRY_LIMIT_BYTES = 735_000;

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function isServiceRoleJwt(token: string): boolean {
  const payload = token.split(".")[1] ?? "";
  try {
    const text = Buffer.from(payload, "base64url").toString("utf8");
    const data: unknown = JSON.parse(text);
    return (
      typeof data === "object" &&
      data !== null &&
      (data as { role?: unknown }).role === "service_role"
    );
  } catch {
    return false;
  }
}

export function checkDist(
  distDir: string,
  base: string,
  entryLimit: number = ENTRY_LIMIT_BYTES,
): string[] {
  const problems: string[] = [];
  if (!existsSync(distDir)) return [`${distDir} missing`];

  const indexPath = join(distDir, "index.html");
  if (!existsSync(indexPath)) {
    problems.push("index.html missing");
  } else {
    const html = readFileSync(indexPath, "utf8");
    for (const m of html.matchAll(
      /\b(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi,
    )) {
      const url = m[1] ?? m[2] ?? m[3] ?? "";
      if (/^(https?:|data:)/i.test(url)) continue;
      if (!url.startsWith(base)) {
        problems.push(`index.html: "${url}" does not start with ${base}`);
        continue;
      }
      const encoded = url.slice(base.length).split(/[?#]/)[0] ?? "";
      if (encoded === "") continue;
      let local: string;
      try {
        local = decodeURIComponent(encoded);
      } catch {
        problems.push(`index.html: "${url}" is not a valid URL path`);
        continue;
      }
      const root = realpathSync(resolve(distDir));
      const lexical = resolve(root, local);
      if (!existsSync(lexical)) {
        problems.push(`index.html: referenced file "${local}" does not exist`);
        continue;
      }
      // Follow symlinks before the containment check.
      const target = realpathSync(lexical);
      if (!target.startsWith(root + sep)) {
        problems.push(`index.html: "${url}" points outside dist`);
      } else if (!statSync(target).isFile()) {
        problems.push(`index.html: referenced file "${local}" does not exist`);
      } else if (extname(target).toLowerCase() === ".js") {
        const size = statSync(target).size;
        if (size > entryLimit) {
          problems.push(
            `index.html: entry chunk "${local}" is ${size} bytes, over the limit of ${entryLimit}`,
          );
        }
      }
    }
  }

  for (const file of walk(distDir)) {
    const rel = relative(distDir, file).split("\\").join("/");
    const name = rel.split("/").pop() ?? "";
    if (name === ".env" || name.startsWith(".env.")) {
      problems.push(`${rel}: env file in dist`);
    }
    if (!TEXT_EXT.has(extname(name).toLowerCase())) continue;
    const content = readFileSync(file, "utf8");
    if (content.includes("service_role")) {
      problems.push(`${rel}: contains service_role`);
    }
    // Supabase's newer secret API keys must never ship; publishable keys (sb_publishable_) may.
    if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(content)) {
      problems.push(`${rel}: contains a Supabase secret key (sb_secret_)`);
    }
    // The local end-to-end hook (build mode e2e) must never ship.
    if (content.includes("__amirnetE2E")) {
      problems.push(`${rel}: contains the e2e test hook (__amirnetE2E)`);
    }
    for (const token of content.match(JWT) ?? []) {
      if (isServiceRoleJwt(token)) {
        problems.push(`${rel}: contains a service_role JWT`);
        break;
      }
    }
  }
  return problems;
}

function main(): void {
  const problems = checkDist("dist", "/amirnet/");
  if (problems.length > 0) {
    for (const p of problems) console.log(p);
    process.exit(1);
  }
  console.log("check:dist OK");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
