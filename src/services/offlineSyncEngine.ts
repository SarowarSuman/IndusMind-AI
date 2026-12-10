export interface BufferedTelemetryRecord {
  id: string;
  queuedAt: string;
  facilityId: string;
  facilityName: string;
  machineId: string;
  machineName: string;
  eventType: "telemetry_tick" | "safety_trip" | "manual_reset" | "sensor_update" | "anomaly_event";
  temperatureC: number;
  vibrationMmS: number;
  powerKw: number;
  rpm: number;
  healthScore: number;
  status: string;
}

export interface SyncTransferEvent {
  id: string;
  timestamp: string;
  count: number;
  mode: "auto_reconnect" | "manual_flush" | "live_stream";
  status: "synced" | "fallback_buffered";
  summary: string;
}

const QUEUE_STORAGE_KEY = "indusmind_local_memory_queue_v1";
const SYNC_LOG_STORAGE_KEY = "indusmind_local_sync_log_v1";
const MAX_LOCAL_MEMORY_RECORDS = 250;

export function readLocalMemoryQueue(): BufferedTelemetryRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BufferedTelemetryRecord[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalMemoryQueue(records: BufferedTelemetryRecord[]): BufferedTelemetryRecord[] {
  const trimmed = records.slice(0, MAX_LOCAL_MEMORY_RECORDS);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota overflow gracefully
    }
  }
  return trimmed;
}

export function appendToLocalMemory(record: BufferedTelemetryRecord): BufferedTelemetryRecord[] {
  const current = readLocalMemoryQueue();
  return writeLocalMemoryQueue([record, ...current]);
}

export function clearLocalMemoryQueue(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(QUEUE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function readSyncLog(): SyncTransferEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SYNC_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SyncTransferEvent[]) : [];
  } catch {
    return [];
  }
}

export function appendSyncLog(event: SyncTransferEvent): SyncTransferEvent[] {
  const current = readSyncLog();
  const next = [event, ...current].slice(0, 20);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(SYNC_LOG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function estimateLocalMemoryBytes(records: BufferedTelemetryRecord[]): number {
  try {
    return new Blob([JSON.stringify(records)]).size;
  } catch {
    return records.length * 240;
  }
}

export async function flushTelemetryBatchToCloud(
  records: BufferedTelemetryRecord[]
): Promise<{
  ok: boolean;
  processedCount: number;
  persistedToMongo?: boolean;
  persistedCount?: number;
  error?: string;
}> {
  if (records.length === 0) {
    return { ok: true, processedCount: 0, persistedToMongo: false, persistedCount: 0 };
  }

  const readings = records.slice(0, 50).map((r) => ({
    id: r.id,
    facilityId: r.facilityId,
    facilityName: r.facilityName,
    machineId: r.machineId,
    machineName: r.machineName,
    eventType: r.eventType,
    temperatureC: r.temperatureC,
    vibrationMmS: r.vibrationMmS,
    powerKw: r.powerKw,
    rpm: r.rpm,
    healthScore: r.healthScore,
    status: r.status,
    queuedAt: r.queuedAt,
  }));

  try {
    const res = await fetch("/api/telemetry/ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ readings }),
    });
    if (!res.ok) {
      return { ok: false, processedCount: 0, error: `HTTP ${res.status}` };
    }
    const json = (await res.json()) as {
      ok?: boolean;
      processedCount?: number;
      persistedToMongo?: boolean;
      persistedCount?: number;
    };
    return {
      ok: Boolean(json.ok ?? true),
      processedCount: Number(json.processedCount ?? readings.length),
      persistedToMongo: Boolean(json.persistedToMongo),
      persistedCount: Number(json.persistedCount ?? 0),
    };
  } catch (err) {
    return {
      ok: false,
      processedCount: 0,
      error: err instanceof Error ? err.message : "Network unreachable",
    };
  }
}
