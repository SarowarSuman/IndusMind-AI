export interface MongoDbStatus {
  configured: boolean;
  connected: boolean;
  provider: string;
  storageTier: string;
  databaseName: string;
  fallbackActive: boolean;
  message?: string;
  error?: string;
  checkedAt?: string;
  collections?: {
    telemetryEvents: number;
    shiftHandovers: number;
    workspaces: number;
    securityLogs: number;
  };
}

export interface ShiftHandoverDbEntry {
  id: string;
  facilityId?: string;
  facilityName?: string;
  timestamp: string;
  shift: string;
  outgoingLead: string;
  incomingLead: string;
  checklistCount: number;
  flaggedMachines: string[];
  notes: string;
}

export async function fetchMongoStatus(): Promise<MongoDbStatus | null> {
  try {
    const res = await fetch("/api/db/status");
    if (!res.ok) return null;
    return (await res.json()) as MongoDbStatus;
  } catch {
    return null;
  }
}

export async function fetchWorkspaceSnapshot(workspaceKey = "default"): Promise<{
  connected: boolean;
  workspace: Record<string, unknown> | null;
}> {
  try {
    const res = await fetch(
      `/api/db/workspace?workspaceKey=${encodeURIComponent(workspaceKey)}`
    );
    if (!res.ok) return { connected: false, workspace: null };
    const data = (await res.json()) as {
      connected?: boolean;
      workspace?: Record<string, unknown> | null;
    };
    return {
      connected: Boolean(data.connected),
      workspace: data.workspace ?? null,
    };
  } catch {
    return { connected: false, workspace: null };
  }
}

export async function saveWorkspaceSnapshot(payload: {
  workspaceKey?: string;
  activeFacilityId: string;
  updatedBy: string;
  facilities: unknown[];
  customIndustries?: unknown[];
  gridFuelInputs: unknown;
  securityAuditLog?: unknown[];
}): Promise<{ ok: boolean; persistedToMongo: boolean; updatedAt?: string }> {
  try {
    const res = await fetch("/api/db/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { ok: false, persistedToMongo: false };
    const data = (await res.json()) as {
      ok?: boolean;
      persistedToMongo?: boolean;
      updatedAt?: string;
    };
    return {
      ok: Boolean(data.ok),
      persistedToMongo: Boolean(data.persistedToMongo),
      updatedAt: data.updatedAt,
    };
  } catch {
    return { ok: false, persistedToMongo: false };
  }
}

export async function fetchShiftHandoversFromDb(facilityId: string): Promise<{
  connected: boolean;
  entries: ShiftHandoverDbEntry[];
}> {
  try {
    const res = await fetch(
      `/api/db/shift-handovers?facilityId=${encodeURIComponent(facilityId)}`
    );
    if (!res.ok) return { connected: false, entries: [] };
    const data = (await res.json()) as {
      connected?: boolean;
      entries?: ShiftHandoverDbEntry[];
    };
    return {
      connected: Boolean(data.connected),
      entries: Array.isArray(data.entries) ? data.entries : [],
    };
  } catch {
    return { connected: false, entries: [] };
  }
}

export async function saveShiftHandoverToDb(
  facilityId: string,
  facilityName: string,
  entry: ShiftHandoverDbEntry
): Promise<{ ok: boolean; persistedToMongo: boolean }> {
  try {
    const res = await fetch("/api/db/shift-handovers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...entry,
        facilityId,
        facilityName,
      }),
    });
    if (!res.ok) return { ok: false, persistedToMongo: false };
    const data = (await res.json()) as { ok?: boolean; persistedToMongo?: boolean };
    return {
      ok: Boolean(data.ok),
      persistedToMongo: Boolean(data.persistedToMongo),
    };
  } catch {
    return { ok: false, persistedToMongo: false };
  }
}
