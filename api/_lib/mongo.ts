import { Db, MongoClient } from "mongodb";

declare global {
  var __indusmindMongoClientPromise: Promise<MongoClient> | undefined;
  var __indusmindMongoIndexesReady: boolean | undefined;
}

export function getMongoUri(): string {
  return String(process.env.MONGODB_URI || "").trim();
}

export function getMongoDbName(): string {
  const raw = String(process.env.MONGODB_DB_NAME || "indusmind").trim();
  return /^[a-zA-Z0-9_-]{1,48}$/.test(raw) ? raw : "indusmind";
}

export function isMongoConfigured(): boolean {
  const uri = getMongoUri();
  return /^mongodb(\+srv)?:\/\/.+/.test(uri);
}

export async function getMongoDb(): Promise<Db | null> {
  if (!isMongoConfigured()) {
    return null;
  }

  const uri = getMongoUri();
  if (!globalThis.__indusmindMongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    globalThis.__indusmindMongoClientPromise = client.connect().catch((err) => {
      globalThis.__indusmindMongoClientPromise = undefined;
      throw err;
    });
  }

  const client = await globalThis.__indusmindMongoClientPromise;
  const db = client.db(getMongoDbName());

  if (!globalThis.__indusmindMongoIndexesReady) {
    globalThis.__indusmindMongoIndexesReady = true;
    void ensureIndexes(db).catch(() => {
      globalThis.__indusmindMongoIndexesReady = false;
    });
  }

  return db;
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("telemetry_events").createIndex({ facilityId: 1, createdAt: -1 }),
    db.collection("telemetry_events").createIndex({ machineId: 1, createdAt: -1 }),
    // Keep free 512MB MongoDB Atlas M0 tier clean with automatic 30-day telemetry retention
    db
      .collection("telemetry_events")
      .createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 }),
    db.collection("shift_handovers").createIndex({ facilityId: 1, createdAt: -1 }),
    db.collection("plant_workspaces").createIndex({ workspaceKey: 1 }, { unique: true }),
    db.collection("security_audit_logs").createIndex({ facilityId: 1, createdAt: -1 }),
  ]);
}

export function sanitizeId(val: unknown, fallback = "factory-a"): string {
  const raw = String(val ?? "").trim();
  if (/^[a-zA-Z0-9_-]{1,64}$/.test(raw)) {
    return raw;
  }
  return fallback;
}

export function sanitizeText(val: unknown, maxLen = 240): string {
  return String(val ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function toFiniteNumber(val: unknown, fallback: number, min = -1e6, max = 1e6): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function parseJsonBody(body: unknown): Record<string, unknown> | null {
  if (!body) return {};
  if (typeof body === "string") {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof body === "object" && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  return null;
}

export function formatSafeMongoError(err: unknown): string {
  const msg = err instanceof Error ? err.message : "Database connection unavailable";
  // Redact any connection URI credentials if present in driver error strings
  return msg.replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, "mongodb://[redacted]");
}
