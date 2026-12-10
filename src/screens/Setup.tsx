import { useState, type FormEvent } from "react";
import {
  StoreError,
  type LearningStore,
  type Settings,
} from "../data/learningStore.ts";
import { t } from "../i18n/index.ts";

type Props = {
  store: LearningStore;
  onDone(): void;
  initial?: Settings;
};

export function Setup({ store, onDone, initial }: Props) {
  const [examDate, setExamDate] = useState(initial?.examDate ?? "");
  const [weekday, setWeekday] = useState(
    initial ? String(initial.simulationWeekday) : "",
  );
  const [time, setTime] = useState(initial?.reminderTime ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending || weekday === "" || time === "") return;
    setPending(true);
    setError(false);
    try {
      await store.saveSettings({
        examDate: examDate === "" ? null : examDate,
        simulationWeekday: Number(weekday),
        reminderTime: time,
      });
    } catch (err) {
      if (err instanceof StoreError) {
        setError(true);
        setPending(false);
        return;
      }
      throw err;
    }
    setPending(false);
    onDone();
  }

  return (
    <form onSubmit={onSubmit}>
      <h1>{t("setup.title")}</h1>
      <label htmlFor="setup-exam">{t("setup.examDate")}</label>
      <input
        id="setup-exam"
        type="date"
        dir="ltr"
        value={examDate}
        onChange={(e) => setExamDate(e.target.value)}
      />
      <label htmlFor="setup-weekday">{t("setup.weekday")}</label>
      <select
        id="setup-weekday"
        value={weekday}
        onChange={(e) => setWeekday(e.target.value)}
      >
        <option value="">{t("setup.weekday.placeholder")}</option>
        {[0, 1, 2, 3, 4, 5, 6].map((d) => (
          <option key={d} value={String(d)}>
            {t(`setup.weekday.${d}`)}
          </option>
        ))}
      </select>
      <label htmlFor="setup-time">{t("setup.reminder")}</label>
      <input
        id="setup-time"
        type="time"
        dir="ltr"
        value={time}
        onChange={(e) => setTime(e.target.value)}
      />
      <button type="submit" disabled={pending || weekday === "" || time === ""}>
        {t("setup.save")}
      </button>
      {error && <p role="alert">{t("setup.error")}</p>}
    </form>
  );
}

export default Setup;
