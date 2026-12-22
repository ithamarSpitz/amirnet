import { Fragment } from "react";

export type TextRun = { text: string; latin: boolean };

// A Latin run starts with a letter (or an opening bracket before one) and ends with a
// letter, digit, apostrophe or closing bracket. Spaces and inner punctuation between Latin
// words stay inside the run. A final `.`, `?` or `!` joins the run only when the run is an
// English phrase of three or more words (an example sentence); after a single English word
// it ends the Hebrew sentence and stays outside.
const LATIN_RUN = /\(?[A-Za-z][A-Za-z0-9\s'’.,:;!?\-/()+]*[A-Za-z0-9'’)]|\(?[A-Za-z]/g;

function balance(run: string): string {
  let out = run;
  if (out.endsWith(")") && !out.includes("(")) out = out.slice(0, -1);
  if (out.startsWith("(") && !out.includes(")")) out = out.slice(1);
  return out;
}

/** Split Hebrew text into Hebrew and Latin runs so English keeps its own order inside RTL. */
export function splitLatinRuns(text: string): TextRun[] {
  const runs: TextRun[] = [];
  let last = 0;
  for (const match of text.matchAll(LATIN_RUN)) {
    const raw = match[0];
    const run = balance(raw);
    const start = (match.index ?? 0) + raw.indexOf(run);
    let end = start + run.length;
    let latin = run;
    if (/[.?!]/.test(text.charAt(end)) && run.trim().split(/\s+/).length >= 3) {
      latin = text.slice(start, end + 1);
      end += 1;
    }
    if (start > last) runs.push({ text: text.slice(last, start), latin: false });
    runs.push({ text: latin, latin: true });
    last = end;
  }
  if (last < text.length) runs.push({ text: text.slice(last), latin: false });
  return runs;
}

/** Hebrew text with every English run isolated left-to-right (`<bdi dir="ltr">`). */
export function MixedText({ text }: { text: string }) {
  return (
    <>
      {splitLatinRuns(text).map((run, index) =>
        run.latin ? (
          <bdi key={index} dir="ltr">
            {run.text}
          </bdi>
        ) : (
          <Fragment key={index}>{run.text}</Fragment>
        ),
      )}
    </>
  );
}
