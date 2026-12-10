import {
  formatSafeMongoError,
  getMongoDb,
  getMongoDbName,
  isMongoConfigured,
} from "../_lib/mongo.js";

interface VercelReq {
  method?: string;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
  end?: () => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  res.setHeader?.("Cache-Control", "no-store");

  if (req.method !== "GET") {
    return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  }

  const configured = isMongoConfigured();
  const databaseName = getMongoDbName();

  if (!configured) {
    return res.status(200).json({
      configured: false,
      connected: false,
      provider: "MongoDB Atlas (Free M0 Tier)",
      storageTier: "512 MB M0 Sandbox (Free)",
      databaseName,
      fallbackActive: true,
      message:
        "MONGODB_URI is not set yet. Running seamlessly on Browser Local Memory + Offline Sync Queue until MONGODB_URI is added.",
    });
  }

  try {
    const db = await getMongoDb();
    if (!db) {
      return res.status(200).json({
        configured: false,
        connected: false,
        provider: "MongoDB Atlas (Free M0 Tier)",
        storageTier: "512 MB M0 Sandbox (Free)",
        databaseName,
        fallbackActive: true,
      });
    }

    await db.command({ ping: 1 });

    const [telemetryEvents, shiftHandovers, workspaces, securityLogs] = await Promise.all([
      db.collection("telemetry_events").estimatedDocumentCount(),
      db.collection("shift_handovers").estimatedDocumentCount(),
      db.collection("plant_workspaces").estimatedDocumentCount(),
      db.collection("security_audit_logs").estimatedDocumentCount(),
    ]);

    return res.status(200).json({
      configured: true,
      connected: true,
      provider: "MongoDB Atlas (Free M0 Tier)",
      storageTier: "512 MB M0 Sandbox (Free)",
      databaseName,
      fallbackActive: false,
      collections: {
        telemetryEvents,
        shiftHandovers,
        workspaces,
        securityLogs,
      },
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(200).json({
      configured: true,
      connected: false,
      provider: "MongoDB Atlas (Free M0 Tier)",
      storageTier: "512 MB M0 Sandbox (Free)",
      databaseName,
      fallbackActive: true,
      error: formatSafeMongoError(err),
    });
  }
}
