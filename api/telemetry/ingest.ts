import {
  formatSafeMongoError,
  getMongoDb,
  parseJsonBody,
  sanitizeId,
  sanitizeText,
  toFiniteNumber,
} from "../_lib/mongo.js";

interface VercelReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
  end?: () => void;
}

interface TelemetryPayload {
  id?: string;
  facilityId?: string;
  facilityName?: string;
  machineId?: string;
  machineName?: string;
  eventType?: string;
  temperatureC?: number;
  vibrationMmS?: number;
  powerKw?: number;
  rpm?: number;
  healthScore?: number;
  status?: string;
  queuedAt?: string;
  nominalTempC?: number;
  nominalVibrationMmS?: number;
}

function scoreReading(item: TelemetryPayload) {
  const id = sanitizeId(item.machineId, "EXT-01");
  const facilityId = sanitizeId(item.facilityId, "factory-a");
  const facilityName = sanitizeText(item.facilityName, 120) || facilityId;
  const machineName = sanitizeText(item.machineName, 120) || id;
  const eventType = sanitizeText(item.eventType, 40) || "telemetry_tick";
  const status = sanitizeText(item.status, 40) || "Operational";
  const queuedAt = sanitizeText(item.queuedAt, 64) || new Date().toISOString();

  const temp = toFiniteNumber(item.temperatureC, 60, -50, 500);
  const vib = toFiniteNumber(item.vibrationMmS, 2.0, 0, 100);
  const power = toFiniteNumber(item.powerKw, 22, 0, 50000);
  const rpm = Math.round(toFiniteNumber(item.rpm, 1450, 0, 50000));

  const nomTemp = toFiniteNumber(item.nominalTempC, 62, 10, 400);
  const nomVib = toFiniteNumber(item.nominalVibrationMmS, 2.2, 0.2, 50);

  const tempRatio = Math.max(0, (temp - nomTemp) / Math.max(8, nomTemp * 0.45));
  const vibRatio = Math.max(0, (vib - nomVib) / Math.max(0.5, nomVib * 1.6));
  const powerRatio = Math.max(0, (power - 24) / 14);
  const rpmDev = Math.abs(rpm - 1450) / 220;

  const rawRisk = vibRatio * 38 + tempRatio * 28 + powerRatio * 20 + rpmDev * 14;
  const riskScore = Math.max(4, Math.min(98, Math.round(rawRisk * 55 + 10)));
  const computedHealth = Math.max(5, Math.min(99, Math.round(100 - riskScore * 0.92)));
  const healthScore =
    typeof item.healthScore === "number" && Number.isFinite(item.healthScore)
      ? Math.max(0, Math.min(100, Math.round(item.healthScore)))
      : computedHealth;
  const riskLevel =
    riskScore >= 72
      ? "Critical Risk"
      : riskScore >= 50
      ? "High Risk"
      : riskScore >= 28
      ? "Moderate Risk"
      : "Low Risk";

  return {
    facilityId,
    facilityName,
    machineId: id,
    machineName,
    eventType,
    status,
    queuedAt,
    telemetry: { temperatureC: temp, vibrationMmS: vib, powerKw: power, rpm },
    healthScore,
    riskScore,
    riskLevel,
    plcWriteAllowed: false,
    recommendedAction:
      riskScore >= 50
        ? "Schedule immediate LOTO inspection on bearings, cooling airflow, and shaft alignment."
        : "Continue read-only telemetry monitoring.",
    ingestedAt: new Date().toISOString(),
  };
}

export default async function handler(req: VercelReq, res: VercelRes) {
  res.setHeader?.("Access-Control-Allow-Origin", "*");
  res.setHeader?.("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader?.("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(204);
    if (res.end) res.end();
    else res.json({});
    return;
  }

  if (req.method === "GET") {
    const rawHistory = Array.isArray(req.query?.history) ? req.query?.history[0] : req.query?.history;
    if (rawHistory === "1" || rawHistory === "true") {
      const rawFac = Array.isArray(req.query?.facilityId)
        ? req.query?.facilityId[0]
        : req.query?.facilityId;
      const facilityId = sanitizeId(rawFac, "factory-a");
      const rawLimit = Array.isArray(req.query?.limit) ? req.query?.limit[0] : req.query?.limit;
      const limit = Math.round(toFiniteNumber(rawLimit, 30, 1, 100));

      try {
        const db = await getMongoDb();
        if (!db) {
          return res.status(200).json({ ok: true, connected: false, records: [] });
        }
        const docs = await db
          .collection("telemetry_events")
          .find({ facilityId }, { projection: { _id: 0 } })
          .sort({ createdAt: -1 })
          .limit(limit)
          .toArray();
        return res.status(200).json({ ok: true, connected: true, records: docs });
      } catch (err) {
        return res.status(200).json({
          ok: false,
          connected: false,
          records: [],
          error: formatSafeMongoError(err),
        });
      }
    }

    return res.status(200).json({
      endpoint: "/api/telemetry/ingest",
      mode: "Read-Only Telemetry Scoring & MongoDB Storage Webhook (Zero PLC Write-Back)",
      expectedPayload: {
        facilityId: "factory-a",
        machineId: "M-03",
        temperatureC: 79.4,
        vibrationMmS: 4.8,
        powerKw: 29.5,
        rpm: 1410,
      },
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "METHOD_NOT_ALLOWED", message: "Use POST JSON telemetry." });
  }

  const body = parseJsonBody(req.body);
  if (!body) {
    return res.status(400).json({ error: "INVALID_JSON", message: "Malformed JSON body." });
  }

  const list = Array.isArray(body.readings)
    ? (body.readings as TelemetryPayload[])
    : [body as TelemetryPayload];

  const evaluated = list.slice(0, 50).map(scoreReading);

  let persistedToMongo = false;
  let persistedCount = 0;
  let mongoError: string | undefined;

  try {
    const db = await getMongoDb();
    if (db && evaluated.length > 0) {
      const now = new Date();
      const docs = evaluated.map((ev) => ({
        facilityId: ev.facilityId,
        facilityName: ev.facilityName,
        machineId: ev.machineId,
        machineName: ev.machineName,
        eventType: ev.eventType,
        status: ev.status,
        temperatureC: ev.telemetry.temperatureC,
        vibrationMmS: ev.telemetry.vibrationMmS,
        powerKw: ev.telemetry.powerKw,
        rpm: ev.telemetry.rpm,
        healthScore: ev.healthScore,
        riskScore: ev.riskScore,
        riskLevel: ev.riskLevel,
        queuedAt: ev.queuedAt,
        ingestedAt: ev.ingestedAt,
        createdAt: now,
      }));
      const insertRes = await db.collection("telemetry_events").insertMany(docs, { ordered: false });
      persistedToMongo = true;
      persistedCount = insertRes.insertedCount;
    }
  } catch (err) {
    mongoError = formatSafeMongoError(err);
  }

  return res.status(200).json({
    ok: true,
    processedCount: evaluated.length,
    persistedToMongo,
    persistedCount,
    ...(mongoError ? { mongoError } : {}),
    plcWriteAllowed: false,
    results: evaluated,
  });
}
