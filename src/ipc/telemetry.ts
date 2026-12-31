import type { TelemetryStatus } from "@/types/telemetry";
import { call } from "./client";

export const loadTelemetry = () => call<TelemetryStatus>("telemetry_status");
export const setTelemetryPreferences = (enabled: boolean) =>
  call<TelemetryStatus>("telemetry_set_preferences", { enabled });
