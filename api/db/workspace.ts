import {
  formatSafeMongoError,
  getMongoDb,
  parseJsonBody,
  sanitizeId,
  sanitizeText,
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

function stripMongoOperators(value: unknown, depth = 0): unknown {
  if (depth > 8) return null;
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 250).map((item) => stripMongoOperators(item, depth + 1));
  }
  if (typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith("$") || k.includes(".")) continue;
      clean[k] = stripMongoOperators(v, depth + 1);
    }
    return clean;
  }
  return null;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  res.setHeader?.("Cache-Control", "no-store");

  if (req.method === "GET") {
    const rawKey = Array.isArray(req.query?.workspaceKey)
      ? req.query?.workspaceKey[0]
      : req.query?.workspaceKey;
    const workspaceKey = sanitizeId(rawKey, "default");

    try {
      const db = await getMongoDb();
      if (!db) {
        return res.status(200).json({ ok: true, connected: false, workspace: null });
      }

      const doc = await db
        .collection("plant_workspaces")
        .findOne({ workspaceKey }, { projection: { _id: 0 } });

      return res.status(200).json({
        ok: true,
        connected: true,
        workspace: doc || null,
      });
    } catch (err) {
      return res.status(200).json({
        ok: false,
        connected: false,
        workspace: null,
        error: formatSafeMongoError(err),
      });
    }
  }

  if (req.method === "POST") {
    const body = parseJsonBody(req.body);
    if (!body) {
      return res.status(400).json({ error: "INVALID_JSON", message: "Invalid JSON payload." });
    }

    const workspaceKey = sanitizeId(body.workspaceKey, "default");
    const activeFacilityId = sanitizeId(body.activeFacilityId, "factory-a");
    const updatedBy = sanitizeText(body.updatedBy, 80) || "Operator";

    const cleanSnapshot = {
      workspaceKey,
      activeFacilityId,
      updatedBy,
      facilities: Array.isArray(body.facilities)
        ? (stripMongoOperators(body.facilities.slice(0, 12)) as unknown[])
        : undefined,
      customIndustries: Array.isArray(body.customIndustries)
        ? (stripMongoOperators(body.customIndustries.slice(0, 20)) as unknown[])
        : undefined,
      gridFuelInputs:
        body.gridFuelInputs && typeof body.gridFuelInputs === "object"
          ? stripMongoOperators(body.gridFuelInputs)
          : undefined,
      securityAuditLog: Array.isArray(body.securityAuditLog)
        ? (stripMongoOperators(body.securityAuditLog.slice(0, 25)) as unknown[])
        : undefined,
      updatedAt: new Date().toISOString(),
    };

    try {
      const db = await getMongoDb();
      if (!db) {
        return res.status(200).json({ ok: true, persistedToMongo: false });
      }

      const setPayload: Record<string, unknown> = {
        workspaceKey: cleanSnapshot.workspaceKey,
        activeFacilityId: cleanSnapshot.activeFacilityId,
        updatedBy: cleanSnapshot.updatedBy,
        updatedAt: cleanSnapshot.updatedAt,
      };
      if (cleanSnapshot.facilities) setPayload.facilities = cleanSnapshot.facilities;
      if (cleanSnapshot.customIndustries) setPayload.customIndustries = cleanSnapshot.customIndustries;
      if (cleanSnapshot.gridFuelInputs) setPayload.gridFuelInputs = cleanSnapshot.gridFuelInputs;
      if (cleanSnapshot.securityAuditLog) setPayload.securityAuditLog = cleanSnapshot.securityAuditLog;

      await db.collection("plant_workspaces").updateOne(
        { workspaceKey },
        { $set: setPayload },
        { upsert: true }
      );

      return res.status(200).json({
        ok: true,
        persistedToMongo: true,
        updatedAt: cleanSnapshot.updatedAt,
      });
    } catch (err) {
      return res.status(200).json({
        ok: true,
        persistedToMongo: false,
        error: formatSafeMongoError(err),
      });
    }
  }

  return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
}
