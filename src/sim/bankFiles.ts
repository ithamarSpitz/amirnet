// The simulation bank and its Hebrew partner files: their own chunk, loaded only when a
// screen needs them (see bankLoader.ts).
import type { SimBankFiles } from "./bank.ts";

const files: SimBankFiles = {
  banks: import.meta.glob("../../content/simulations/*.json", {
    eager: true,
    import: "default",
  }),
  hebrew: import.meta.glob("../../content/simulations/he/*.json", {
    eager: true,
    import: "default",
  }),
};

export default files;
