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

export default async function handler(req: VercelReq, res: VercelRes) {
  res.setHeader?.("Cache-Control", "no-store");

  if (req.method === "GET") {
    const rawFac = Array.isArray(req.query?.facilityId)
      ? req.query?.facilityId[0]
      : req.query?.facilityId;
    const facilityId = sanitizeId(rawFac, "factory-a");

    try {
      const db = await getMongoDb();
      if (!db) {
        return res.status(200).json({ ok: true, connected: false, entries: [] });
      }

      const docs = await db
        .collection("shift_handovers")
        .find({ facilityId }, { projection: { _id: 0 } })
        .sort({ createdAt: -1 })
        .limit(25)
        .toArray();

      return res.status(200).json({ ok: true, connected: true, entries: docs });
    } catch (err) {
      return res.status(200).json({
        ok: false,
        connected: false,
        entries: [],
        error: formatSafeMongoError(err),
      });
    }
  }

  if (req.method === "POST") {
    const body = parseJsonBody(req.body);
    if (!body) {
      return res.status(400).json({ error: "INVALID_JSON", message: "Invalid JSON payload." });
    }

    const facilityId = sanitizeId(body.facilityId, "factory-a");
    const entry = {
      id: sanitizeId(body.id, `SH-${Date.now().toString().slice(-5)}`),
      facilityId,
      facilityName: sanitizeText(body.facilityName, 120),
      timestamp: sanitizeText(body.timestamp, 80) || new Date().toLocaleString(),
      shift: sanitizeText(body.shift, 80) || "Morning Shift A",
      outgoingLead: sanitizeText(body.outgoingLead, 80) || "Outgoing Lead",
      incomingLead: sanitizeText(body.incomingLead, 80) || "Incoming Lead",
      checklistCount: Math.round(toFiniteNumber(body.checklistCount, 0, 0, 20)),
      flaggedMachines: Array.isArray(body.flaggedMachines)
        ? body.flaggedMachines.slice(0, 20).map((item) => sanitizeText(item, 140))
        : [],
      notes: sanitizeText(body.notes, 600),
      createdAt: new Date(),
    };

    try {
      const db = await getMongoDb();
      if (!db) {
        return res.status(200).json({ ok: true, persistedToMongo: false, entry });
      }

      await db.collection("shift_handovers").insertOne(entry);
      return res.status(200).json({ ok: true, persistedToMongo: true, entry });
    } catch (err) {
      return res.status(200).json({
        ok: true,
        persistedToMongo: false,
        entry,
        error: formatSafeMongoError(err),
      });
    }
  }

  return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
}
