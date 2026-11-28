import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { t } from "../../i18n";
import { logoutAll } from "../../lib/auth";
import { getDensity, setDensity, type Density, type Theme } from "../../lib/theme";
import { clearCachedMe } from "../../lib/useMe";
import { addHoliday, removeHoliday, useOrgHolidays } from "../../mocks/holidays";
import { Providers } from "../Providers";
import { AppShell } from "../shell/AppShell";
import { PageHeader } from "../shell/PageHeader";
import { useThemePreference } from "../shell/useSession";
import { formatDateLong } from "../../lib/format";
import { Button, Field, IconButton, Input, MockNotice, SegmentedControl } from "../ui";

export default function SettingsPage() {
  return (
    <Providers>
      <AppShell width="form">
        <SettingsContent />
      </AppShell>
    </Providers>
  );
}

function SettingsContent() {
  return (
    <div className="res-page">
      <PageHeader title={t("settings.title")} description={t("settings.description")} />
      <Appearance />
      <Holidays />
      <Sessions />
    </div>
  );
}

function Appearance() {
  const [theme, setTheme] = useThemePreference();
  const [density, setCurrentDensity] = useState<Density>("comfortable");
  useEffect(() => setCurrentDensity(getDensity()), []);

  return (
    <section className="res-section">
      <h2 className="t-h2">{t("settings.appearance")}</h2>
      <div>
        <div className="res-settings-row">
          <span>{t("settings.theme")}</span>
          <SegmentedControl<Theme>
            label={t("settings.theme")}
            value={theme}
            onValueChange={setTheme}
            options={[
              { value: "light", label: t("theme.light") },
              { value: "dark", label: t("theme.dark") },
              { value: "system", label: t("theme.system") },
            ]}
          />
        </div>
        <div className="res-settings-row">
          <span>{t("settings.density")}</span>
          <SegmentedControl<Density>
            label={t("settings.density")}
            value={density}
            onValueChange={(next) => {
              setDensity(next);
              setCurrentDensity(next);
            }}
            options={[
              { value: "comfortable", label: t("density.comfortable") },
              { value: "compact", label: t("density.compact") },
            ]}
          />
        </div>
      </div>
    </section>
  );
}

function Holidays() {
  const holidays = useOrgHolidays();
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<{ date?: string; name?: string }>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const next: typeof errors = {};
    if (!date) next.date = t("settings.holidays.errorDate");
    if (!name.trim()) next.name = t("settings.holidays.errorName");
    setErrors(next);
    if (next.date || next.name) return;
    addHoliday({ date, name: name.trim() });
    setDate("");
    setName("");
  }

  return (
    <section className="res-section">
      <h2 className="t-h2">{t("settings.holidays.title")}</h2>
      <p className="ink-2">{t("settings.holidays.description")}</p>
      <div>
        {holidays.length === 0 && <p className="ink-3">{t("settings.holidays.empty")}</p>}
        {holidays.map((holiday) => (
          <div key={holiday.date} className="res-holiday-row">
            <span>
              <span className="num">{formatDateLong(holiday.date)}</span>
              <span className="ink-3"> {holiday.name}</span>
            </span>
            <IconButton icon={X} size="compact" label={t("settings.holidays.remove", { name: holiday.name })} onClick={() => removeHoliday(holiday.date)} />
          </div>
        ))}
      </div>
      <form className="res-holiday-form" noValidate onSubmit={submit}>
        <Field label={t("settings.holidays.date")} required error={errors.date}>
          {(control) => <Input {...control} type="date" value={date} onChange={(event) => setDate(event.target.value)} />}
        </Field>
        <Field label={t("settings.holidays.name")} required error={errors.name}>
          {(control) => <Input {...control} value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />}
        </Field>
        <Button type="submit">{t("settings.holidays.add")}</Button>
      </form>
      <MockNotice />
    </section>
  );
}

function Sessions() {
  const client = useQueryClient();
  const [pending, setPending] = useState(false);

  async function closeAll() {
    setPending(true);
    try {
      await logoutAll();
    } finally {
      clearCachedMe();
      client.clear();
      window.location.assign("/entrar");
    }
  }

  return (
    <section className="res-section">
      <h2 className="t-h2">{t("settings.sessions.title")}</h2>
      <p className="ink-2">{t("settings.sessions.description")}</p>
      <div>
        <Button variant="danger" loading={pending} onClick={() => void closeAll()}>
          {t("settings.sessions.logoutAll")}
        </Button>
      </div>
    </section>
  );
}
