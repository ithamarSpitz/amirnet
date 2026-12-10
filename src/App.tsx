import { t } from "./i18n/index.ts";

export function App() {
  return (
    <main dir="rtl" lang="he">
      <h1>{t("app.title")}</h1>
      <p>{t("app.tagline")}</p>
      <nav>
        <a href="#today">{t("nav.today")}</a>
        <a href="#journal">{t("nav.journal")}</a>
      </nav>
      <p lang="en" dir="ltr">
        The journal is waiting for you.
      </p>
    </main>
  );
}

export default App;
