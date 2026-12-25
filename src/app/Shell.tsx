import { useEffect, useState, type ReactNode } from "react";
import { t } from "../i18n/index.ts";
import { themeCountry, type ThemeCountry } from "./theme.ts";

export type ShellItem = { name: string; key: string; href: string; badge?: number };

const GROUPS: { label: string; names: string[] }[] = [
  { label: "nav.section.daily", names: ["today", "journal"] },
  { label: "nav.section.learning", names: ["diagnosis", "writing"] },
  { label: "nav.section.library", names: ["dictionary", "notebook", "fixes", "settings"] },
  { label: "nav.section.measure", names: ["progress", "simulation", "readiness"] },
];

const BOTTOM = ["today", "journal", "progress", "dictionary"];

const ICONS: Record<string, string> = {
  today: "☀",
  journal: "📖",
  progress: "📈",
  dictionary: "🔤",
  notebook: "📝",
  diagnosis: "🧭",
  writing: "✍",
  simulation: "⏱",
  readiness: "🎯",
  settings: "⚙",
  fixes: "🛠",
  more: "⋯",
};

function Flag({ country }: { country: ThemeCountry }) {
  const common = { width: 22, height: 16, viewBox: "0 0 22 16", "aria-hidden": true, focusable: false } as const;
  const frame = <rect x=".5" y=".5" width="21" height="15" rx="2" fill="none" stroke="#0003" />;
  switch (country) {
    case "england":
      return (
        <svg {...common}>
          <rect width="22" height="16" rx="2" fill="#fff" />
          <rect x="9" width="4" height="16" fill="#c8102e" />
          <rect y="6" width="22" height="4" fill="#c8102e" />
          {frame}
        </svg>
      );
    case "italy":
      return (
        <svg {...common}>
          <rect width="7.4" height="16" fill="#2e8b4a" />
          <rect x="7.3" width="7.4" height="16" fill="#fff" />
          <rect x="14.6" width="7.4" height="16" fill="#cd2a3e" />
          {frame}
        </svg>
      );
    case "japan":
      return (
        <svg {...common}>
          <rect width="22" height="16" rx="2" fill="#fff" />
          <circle cx="11" cy="8" r="4.4" fill="#bc002d" />
          {frame}
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect width="22" height="16" rx="2" fill="#d52b1e" />
          <rect x="9.5" y="3" width="3" height="10" fill="#fff" />
          <rect x="6" y="6.5" width="10" height="3" fill="#fff" />
          {frame}
        </svg>
      );
  }
}

export function Shell({
  items,
  current,
  countryId,
  onSignOut,
  children,
}: {
  items: ShellItem[];
  /** Name of the nav destination to highlight. */
  current: string;
  countryId: string;
  onSignOut?: () => void;
  children: ReactNode;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => {
    if (!moreOpen) return;
    const close = () => setMoreOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("hashchange", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("hashchange", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  const byName = new Map(items.map((i) => [i.name, i]));
  const country = themeCountry(countryId);
  const currentItem = byName.get(current);
  const bottom = BOTTOM.map((n) => byName.get(n)).filter((i): i is ShellItem => i !== undefined);
  const rest = items.filter((i) => !BOTTOM.includes(i.name));
  const moreActive = rest.some((i) => i.name === current);

  const link = (item: ShellItem, className: string, onClick?: () => void, label?: string) => (
    <a
      key={item.name}
      href={item.href}
      className={className}
      aria-current={item.name === current ? "page" : undefined}
      aria-label={label}
      onClick={onClick}
    >
      <i aria-hidden="true">{ICONS[item.name] ?? "•"}</i>
      <span>{t(item.key)}</span>
      {item.badge !== undefined && item.badge > 0 && (
        <b className="nav-badge" role="img" aria-label={`${t("fixes.badge")}: ${item.badge}`}>
          {item.badge}
        </b>
      )}
    </a>
  );

  return (
    <div className="shell" dir="rtl" lang="he">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          // The app is a hash router: following the anchor would change the route.
          e.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        {t("nav.skip")}
      </a>
      <aside className="sidebar">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            ✈
          </span>
          <div>
            <h1>{t("app.title")}</h1>
            <small>{t("app.tagline")}</small>
          </div>
        </div>
        <nav className="nav" aria-label={t("app.nav")}>
          {GROUPS.map((g) => {
            const group = g.names
              .map((n) => byName.get(n))
              .filter((i): i is ShellItem => i !== undefined);
            if (group.length === 0) return null;
            return (
              <div className="nav-group" key={g.label}>
                <p className="nav-label">{t(g.label)}</p>
                {group.map((i) => link(i, "nav-item"))}
              </div>
            );
          })}
        </nav>
        <div className="sidefoot">
          {onSignOut && (
            <button type="button" className="signout" onClick={onSignOut}>
              {t("auth.signOut")}
            </button>
          )}
          <p>{t("nav.version")}</p>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <span className="mobiletop">{t("app.title")}</span>
          <span className="crumb">
            {t("app.title")} / {currentItem ? t(currentItem.key) : ""}
          </span>
          <span className="tag country-tag">
            <Flag country={country} />
            {t(`journal.country.${country}`)}
          </span>
        </header>
        <main id="main-content" tabIndex={-1} className="wrap" dir="rtl" lang="he">
          {children}
        </main>
      </div>
      {moreOpen && (
        <div className="more-sheet" id="more-menu">
          {rest.map((i) => link(i, "more-item", () => setMoreOpen(false)))}
          {onSignOut && (
            <button type="button" className="signout" onClick={onSignOut}>
              {t("auth.signOut")}
            </button>
          )}
        </div>
      )}
      <nav className="smallnav" aria-label={t("nav.bottom")}>
        {bottom.map((i) => link(i, "small-item", undefined, `${t(i.key)}, ${t("nav.bottom")}`))}
        <button
          type="button"
          className={`small-item more-toggle${moreActive ? " active" : ""}`}
          aria-expanded={moreOpen}
          aria-controls="more-menu"
          onClick={() => setMoreOpen((o) => !o)}
        >
          <i aria-hidden="true">{ICONS.more}</i>
          <span>{t("nav.more")}</span>
          {rest.some((i) => (i.badge ?? 0) > 0) && (
            <b className="nav-badge" role="img" aria-label={t("fixes.badge")}>
              •
            </b>
          )}
        </button>
      </nav>
    </div>
  );
}
