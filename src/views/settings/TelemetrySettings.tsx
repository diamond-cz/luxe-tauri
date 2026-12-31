import { useEffect, useId, useRef, useState } from "react";
import { Button, Card, Switch, Text } from "@fluentui/react-components";
import { useTranslation } from "react-i18next";

import { SectionTitle } from "@/components/settings/SectionTitle";
import { openUrl } from "@/ipc/shell";
import { loadTelemetry, setTelemetryPreferences } from "@/ipc/telemetry";
import type { TelemetryDebugStatus, TelemetryStatus } from "@/types/telemetry";

const APTABASE_DASHBOARD = "https://us.aptabase.com/";
const divider = { borderColor: "var(--colorNeutralStroke2)" };
const secondaryText = { color: "var(--colorNeutralForeground2)" };
type TelemetryRow = [field: string, value: string | undefined];

function debugState(debug: TelemetryDebugStatus) {
  if (debug.attempt.state === "pending" && debug.sentToday) return "alreadySent";
  return debug.attempt.state;
}

function TelemetryDebugPanel({ debug, busy, refresh }: {
  debug: TelemetryDebugStatus;
  busy: boolean;
  refresh: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [feedback, setFeedback] = useState("");
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const openDashboard = () => {
    setFeedback("");
    void openUrl(APTABASE_DASHBOARD).catch(() => { if (mounted.current) setFeedback("telemetry.debug.open_failed"); });
  };

  const code = debug.attempt.state === "rejected" ? debug.attempt.code : undefined;
  const timestamp = debug.lastAcceptedAt ? Date.parse(debug.lastAcceptedAt) : NaN;
  const acceptedAt = Number.isFinite(timestamp) ? new Intl.DateTimeFormat(i18n.language.replace("_", "-"), {
    dateStyle: "medium", timeStyle: "medium",
  }).format(timestamp) : null;

  return <div className="flex flex-col gap-2 border-0 border-t border-solid pt-3" style={divider}>
    <Text as="h3" weight="semibold" className="m-0">{t("telemetry.debug.title")}</Text>
    <Text size={200} role="status">
      <code>{debug.eventName}</code> · {t("telemetry.debug.state." + debugState(debug), { code })}
    </Text>
    {acceptedAt && <Text size={200} style={secondaryText}>{t("telemetry.debug.last_accepted", { time: acceptedAt })}</Text>}
    <div className="flex flex-wrap gap-2">
      <Button size="small" disabled={busy} onClick={refresh}>{t("telemetry.debug.refresh")}</Button>
      <Button size="small" onClick={openDashboard}>{t("telemetry.debug.dashboard")}</Button>
    </div>
    {feedback && <Text role="status" size={200}>{t(feedback)}</Text>}
  </div>;
}

export function TelemetrySettings() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<TelemetryStatus | null>(null);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const detailsId = useId();
  const tableTitleId = useId();

  useEffect(() => {
    const ticket = ++revision.current;
    void loadTelemetry().then(next => {
      if (ticket !== revision.current) return;
      setStatus(next);
    }).catch(() => {
      if (ticket === revision.current) setFeedback("telemetry.error.storage_unavailable");
    });
    return () => { revision.current++; };
  }, []);

  const run = async (action: () => Promise<TelemetryStatus>) => {
    const ticket = ++revision.current;
    setBusy(true);
    setFeedback("");
    try {
      const next = await action();
      if (ticket !== revision.current) return;
      setStatus(next);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const next = await loadTelemetry().catch(() => null);
      if (ticket !== revision.current) return;
      if (next) setStatus(next);
      setFeedback(/^[a-z_]+$/.test(message) ? "telemetry.error." + message : "telemetry.error.network_error");
    } finally {
      if (ticket === revision.current) setBusy(false);
    }
  };

  const hardware = status?.hardware;
  const device = status?.analyticsDevice;
  const event = status?.event;
  const rows: TelemetryRow[] = [
    ["event", event?.name],
    ["app_version", event?.appVersion],
    ["build", event ? (event.isDebug ? "Debug" : "Release") : undefined],
    ["sdk", event?.sdkVersion],
    ["timestamp", t("telemetry.fields.on_send")],
    ["session", t("telemetry.fields.random_on_send")],
    ["windows", [event?.osName, device?.windowsMajor].filter(Boolean).join(" ")],
    ["architecture", device?.architecture],
    ["cpu_vendor", device?.cpuVendor],
    ["logical_cores", device?.logicalCores],
    ["memory", device?.memoryGiBRange],
    ["manufacturer", hardware?.manufacturer],
    ["device_model", hardware?.model],
    ["processor", hardware?.processor],
    ["machine_code", status?.machineCode ?? undefined],
  ];
  const renderRow = ([key, value]: TelemetryRow) => <tr key={key} className="border-0 border-t border-solid" style={divider}>
    <th scope="row" className="px-3 py-1.5 text-left font-normal [overflow-wrap:anywhere]" style={secondaryText}>{t("telemetry.fields." + key)}</th>
    <td className="select-text px-3 py-1.5 [overflow-wrap:anywhere]">{value || "—"}</td>
  </tr>;

  return <section className="flex flex-col gap-3">
    <SectionTitle title={t("telemetry.title")} />
    <Card appearance="outline" style={{ ...divider, gap: 0, padding: 0, background: "var(--colorNeutralBackground2)" }}>
      <div className="flex items-start justify-between gap-4 px-5 py-4">
        <div className="flex min-w-0 flex-col gap-1">
          <Text weight="semibold">{t("telemetry.enable")}</Text>
          <Text id={detailsId} size={200} style={secondaryText}>{t("telemetry.enable_details")}</Text>
          {status && !status.storageAvailable && !feedback && <Text size={200}>{t("telemetry.error.storage_unavailable")}</Text>}
          {feedback && <Text role="status" size={200}>{t(feedback, { defaultValue: t("telemetry.error.network_error") })}</Text>}
        </div>
        <Switch className="shrink-0" checked={status?.enabled ?? false} disabled={!status?.storageAvailable || busy}
          aria-label={t("telemetry.enable")} aria-describedby={detailsId}
          onChange={(_, data) => void run(() => setTelemetryPreferences(data.checked))} />
      </div>

      {status?.enabled && <div className="flex flex-col gap-4 border-0 border-t border-solid px-5 py-4" style={divider}>
        <div className="flex flex-col gap-2">
          <Text id={tableTitleId} as="h3" weight="semibold" className="m-0">{t("telemetry.fields.title")}</Text>
          {!status.analyticsAvailable && <Text size={200}>{t("telemetry.error.analytics_unavailable")}</Text>}
          <table aria-labelledby={tableTitleId} className="w-full table-fixed border-collapse text-left text-sm">
            <thead style={{ background: "var(--colorNeutralBackground3)" }}>
              <tr>
                <th scope="col" className="w-2/5 px-3 py-2 font-semibold">{t("telemetry.fields.item")}</th>
                <th scope="col" className="px-3 py-2 font-semibold">{t("telemetry.fields.value")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(renderRow)}
            </tbody>
          </table>
        </div>
        {status.analyticsAvailable && status.debug && <TelemetryDebugPanel debug={status.debug} busy={busy} refresh={() => void run(loadTelemetry)} />}
      </div>}
    </Card>
  </section>;
}
