type AnalyticsAttempt =
  | { state: "rejected"; code: number }
  | { state: "pending" | "sending" | "accepted" | "networkError" | "cancelled" | "localError" | "acceptedStorageError" };

export interface TelemetryDebugStatus {
  eventName: string;
  attempt: AnalyticsAttempt;
  sentToday: boolean;
  lastAcceptedAt: string | null;
}

export interface TelemetryStatus {
  enabled: boolean;
  machineCode: string | null;
  analyticsAvailable: boolean;
  storageAvailable: boolean;
  event: { name: string; osName: string; appVersion: string; sdkVersion: string; isDebug: boolean } | null;
  hardware: { manufacturer: string; model: string; processor: string } | null;
  analyticsDevice: {
    windowsMajor: string;
    architecture: string;
    cpuVendor: string;
    logicalCores: string;
    memoryGiBRange: string;
  } | null;
  debug: TelemetryDebugStatus | null;
}
