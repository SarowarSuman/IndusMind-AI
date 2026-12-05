interface VercelReq {
  method?: string;
  body?: unknown;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
  end?: () => void;
}

interface TelemetryPayload {
  machineId?: string;
  temperatureC?: number;
  vibrationMmS?: number;
  powerKw?: number;
  rpm?: number;
  nominalTempC?: number;
  nominalVibrationMmS?: number;
}

function scoreReading(item: TelemetryPayload) {
  const id = String(item.machineId || "EXT-01").slice(0, 32);
  const temp = Number(item.temperatureC ?? 60);
  const vib = Number(item.vibrationMmS ?? 2.0);
  const power = Number(item.powerKw ?? 22);
  const rpm = Number(item.rpm ?? 1450);

  const nomTemp = Number(item.nominalTempC ?? 62);
  const nomVib = Number(item.nominalVibrationMmS ?? 2.2);

  const tempRatio = Math.max(0, (temp - nomTemp) / Math.max(8, nomTemp * 0.45));
  const vibRatio = Math.max(0, (vib - nomVib) / Math.max(0.5, nomVib * 1.6));
  const powerRatio = Math.max(0, (power - 24) / 14);
  const rpmDev = Math.abs(rpm - 1450) / 220;

  const rawRisk = vibRatio * 38 + tempRatio * 28 + powerRatio * 20 + rpmDev * 14;
  const riskScore = Math.max(4, Math.min(98, Math.round(rawRisk * 55 + 10)));
  const healthScore = Math.max(5, Math.min(99, Math.round(100 - riskScore * 0.92)));
  const riskLevel =
    riskScore >= 72
      ? "Critical Risk"
      : riskScore >= 50
      ? "High Risk"
      : riskScore >= 28
      ? "Moderate Risk"
      : "Low Risk";

  return {
    machineId: id,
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
    return res.status(200).json({
      endpoint: "/api/telemetry/ingest",
      mode: "Read-Only Telemetry Scoring Webhook (Zero PLC Write-Back)",
      expectedPayload: {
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

  let body: Record<string, unknown> = {};
  if (typeof req.body === "string") {
    try {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return res.status(400).json({ error: "INVALID_JSON", message: "Malformed JSON body." });
    }
  } else if (req.body && typeof req.body === "object") {
    body = req.body as Record<string, unknown>;
  }

  const list = Array.isArray(body.readings)
    ? (body.readings as TelemetryPayload[])
    : [body as TelemetryPayload];

  const evaluated = list.slice(0, 50).map(scoreReading);
  return res.status(200).json({
    ok: true,
    processedCount: evaluated.length,
    plcWriteAllowed: false,
    results: evaluated,
  });
}
