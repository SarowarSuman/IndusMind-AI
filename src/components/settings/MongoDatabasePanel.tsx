import React, { useState } from "react";
import { Cloud, Database, RefreshCw, ShieldCheck } from "lucide-react";
import { useIndustry } from "../../context/IndustryContext";

export const MongoDatabasePanel: React.FC = () => {
  const {
    mongoStatus,
    lastMongoSyncAt,
    refreshMongoStatus,
    syncWorkspaceToMongo,
    isOnline,
  } = useIndustry();

  const [checking, setChecking] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleCheck = async () => {
    setChecking(true);
    setFeedback(null);
    const status = await refreshMongoStatus();
    setChecking(false);
    if (status?.connected) {
      setFeedback(
        `Connected to MongoDB Atlas (${status.databaseName}). All devices sync automatically.`
      );
    } else if (status?.configured) {
      setFeedback(status.error || "Unable to reach MongoDB cluster right now.");
    } else {
      setFeedback(
        "MONGODB_URI is not configured on the server yet. Add it in Vercel Environment Variables or Settings > Secrets."
      );
    }
  };

  const handleSyncNow = async () => {
    setSyncingNow(true);
    setFeedback(null);
    const ok = await syncWorkspaceToMongo();
    await refreshMongoStatus();
    setSyncingNow(false);
    setFeedback(
      ok
        ? "Plant facilities, maintenance tasks, alerts, and generator fuel settings saved to MongoDB Atlas."
        : "Cloud sync skipped (server MONGODB_URI missing or offline)."
    );
  };

  const isConnected = Boolean(mongoStatus?.connected);

  return (
    <div className="rounded-xl bg-[#0D1422] border border-emerald-500/30 p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-400" />
            MongoDB Atlas Cloud Database (Free M0 Tier)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Multi-device cloud storage for telemetry events (30-day TTL), Shift Handover &amp; LOTO logs, maintenance records, and facility workspaces.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheck()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111C2D] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`} />
            Test Connection
          </button>
          <button
            type="button"
            disabled={!isOnline || !isConnected || syncingNow}
            onClick={() => void handleSyncNow()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Cloud className="w-3.5 h-3.5" />
            {syncingNow ? "Saving..." : "Save Workspace to MongoDB"}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs ${
            isConnected
              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-200"
              : "bg-amber-500/15 border-amber-500/30 text-amber-200"
          }`}
        >
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="rounded-lg bg-[#111C2D] border border-[#1E293B] p-3 space-y-1">
          <div className="text-slate-400">Cluster Status</div>
          <div
            className={`font-mono text-sm font-bold ${
              isConnected ? "text-emerald-400" : "text-amber-300"
            }`}
          >
            {isConnected ? "MONGODB CONNECTED" : mongoStatus?.configured ? "CONNECT ERROR" : "AWAITING URI"}
          </div>
          <div className="text-[11px] text-slate-500">
            DB: {mongoStatus?.databaseName || "indusmind"}
          </div>
        </div>

        <div className="rounded-lg bg-[#111C2D] border border-[#1E293B] p-3 space-y-1">
          <div className="text-slate-400">Free Plan Tier</div>
          <div className="font-mono text-sm font-bold text-cyan-300">
            M0 Sandbox (Free)
          </div>
          <div className="text-[11px] text-slate-500">512 MB · No credit card</div>
        </div>

        <div className="rounded-lg bg-[#111C2D] border border-[#1E293B] p-3 space-y-1">
          <div className="text-slate-400">Stored Cloud Records</div>
          <div className="font-mono text-sm font-bold text-slate-100 tabular-nums">
            {mongoStatus?.collections
              ? `${
                  mongoStatus.collections.telemetryEvents +
                  mongoStatus.collections.shiftHandovers +
                  mongoStatus.collections.workspaces
                } docs`
              : "Local Cache Mode"}
          </div>
          <div className="text-[11px] text-slate-500">
            {mongoStatus?.collections
              ? `${mongoStatus.collections.telemetryEvents} telemetry · ${mongoStatus.collections.shiftHandovers} shifts`
              : "Auto-syncs once URI is set"}
          </div>
        </div>

        <div className="rounded-lg bg-[#111C2D] border border-[#1E293B] p-3 space-y-1">
          <div className="text-slate-400">Last Cloud Sync</div>
          <div className="font-mono text-sm font-bold text-slate-100 tabular-nums">
            {lastMongoSyncAt ? new Date(lastMongoSyncAt).toLocaleTimeString() : "Standby"}
          </div>
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            Server-side secret only
          </div>
        </div>
      </div>

      {!isConnected && (
        <div className="rounded-lg bg-[#070B14] border border-[#1E293B] p-3.5 text-xs text-slate-300 space-y-1.5">
          <div className="font-semibold text-cyan-300">
            Free MongoDB Atlas M0 Connection Setup (3 Steps):
          </div>
          <ol className="list-decimal list-inside space-y-1 text-slate-400">
            <li>
              Create a free <span className="text-slate-200">M0 Sandbox</span> cluster at{" "}
              <span className="font-mono text-slate-200">cloud.mongodb.com</span> (no credit card required).
            </li>
            <li>
              In MongoDB Atlas <span className="text-slate-200">Network Access</span>, allow{" "}
              <span className="font-mono text-slate-200">0.0.0.0/0</span> so Vercel serverless functions can connect.
            </li>
            <li>
              Copy your <span className="font-mono text-slate-200">mongodb+srv://...</span> connection string into{" "}
              <span className="text-slate-200">Vercel Environment Variables</span> (or AI Studio{" "}
              <span className="text-slate-200">Settings &rarr; Secrets</span>) as{" "}
              <span className="font-mono text-emerald-300">MONGODB_URI</span>.
            </li>
          </ol>
        </div>
      )}
    </div>
  );
};
