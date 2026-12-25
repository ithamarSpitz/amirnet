// One chunk per country: its batches, Hebrew files, story and grammar (see countryPackLoader.ts).
import type { CountryContentFiles } from "../countryPack.ts";

const files: CountryContentFiles = {
  batches: import.meta.glob("../../../content/countries/switzerland/batches/*.json", {
    eager: true,
    import: "default",
  }),
  hebrew: import.meta.glob("../../../content/countries/switzerland/he/*.json", {
    eager: true,
    import: "default",
  }),
  stories: import.meta.glob("../../../content/countries/switzerland/story.json", {
    eager: true,
    import: "default",
  }),
  grammar: import.meta.glob("../../../content/countries/switzerland/grammar/*.json", {
    eager: true,
    import: "default",
  }),
};

export default files;
