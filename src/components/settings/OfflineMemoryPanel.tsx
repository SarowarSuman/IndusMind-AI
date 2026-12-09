import React from "react";
import { CloudUpload, Database, RefreshCw, Trash2, Wifi, WifiOff } from "lucide-react";
import { useIndustry } from "../../context/IndustryContext";
import { estimateLocalMemoryBytes } from "../../services/offlineSyncEngine";

export const OfflineMemoryPanel: React.FC = () => {
  const {
    isOnline,
    isBrowserOnline,
    simulatedOffline,
    toggleSimulatedOffline,
    offlineQueue,
    syncLog,
    lastSyncedAt,
    isSyncing,
    flushOfflineBuffer,
    clearOfflineBuffer,
    isSimulating,
    setIsSimulating,
  } = useIndustry();

  const bytesUsed = estimateLocalMemoryBytes(offlineQueue);
  const kbUsed = (bytesUsed / 1024).toFixed(1);

  return (
    <div className="rounded-xl bg-[#0D1422] border border-cyan-500/30 p-5 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            {isOnline ? (
              <Wifi className="w-4 h-4 text-emerald-400" />
            ) : (
              <WifiOff className="w-4 h-4 text-amber-400" />
            )}
            Offline Edge &ldquo;Local Memory&rdquo; Store-and-Forward Telemetry Buffer
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            If factory internet drops, all sensor readings, safety auto-cutoff events, and shift telemetry write directly to Local Memory and transfer automatically when connection returns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleSimulatedOffline}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              simulatedOffline
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                : "border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
            }`}
          >
            {simulatedOffline ? (
              <>
                <Wifi className="w-3.5 h-3.5" />
                Restore Internet &amp; Auto-Transfer
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5" />
                Simulate Internet Cut (Test Local Memory)
              </>
            )}
          </button>

          {!isSimulating && (
            <button
              type="button"
              onClick={() => setIsSimulating(true)}
              className="rounded-lg border border-slate-700 bg-[#111C2D] px-3 py-2 text-xs font-medium text-cyan-300 hover:border-cyan-400 whitespace-nowrap shrink-0"
            >
              Start Live Stream
            </button>
          )}
        </div>
      </div>

      {/* Status Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="rounded-lg bg-[#111C2D] border border-[#1E293B] p-3 space-y-1">
          <div className="text-slate-400">Connection State</div>
          <div
            className={`font-mono text-sm font-bold ${
              isOnline ? "text-emerald-400" : "text-amber-400"
            }`}
          >
            {isOnline ? "ONLINE · CLOUD DIRECT" : "OFFLINE · LOCAL MEMORY"}
          </div>
          <div className="text-[11px] text-slate-500">
            Browser link: {isBrowserOnline ? "Up" : "Down"}
          </div>
        </div>

        <div className="rounded-lg bg-[#111C2D] border border-[#1E293B] p-3 space-y-1">
          <div className="text-slate-400">Buffered in Local Memory</div>
          <div className="font-mono text-sm font-bold text-cyan-300 tabular-nums">
            {offlineQueue.length} packets ({kbUsed} KB)
          </div>
          <div className="text-[11px] text-slate-500">Ring buffer capacity: 250 records</div>
        </div>

        <div className="rounded-lg bg-[#111C2D] border border-[#1E293B] p-3 space-y-1">
          <div className="text-slate-400">Last Cloud Transfer</div>
          <div className="font-mono text-sm font-bold text-slate-100 tabular-nums">
            {lastSyncedAt ? new Date(lastSyncedAt).toLocaleTimeString() : "Awaiting batch"}
          </div>
          <div className="text-[11px] text-slate-500">Target: /api/telemetry/ingest</div>
        </div>

        <div className="rounded-lg bg-[#111C2D] border border-[#1E293B] p-3 flex flex-col justify-between gap-2">
          <div className="text-slate-400">Manual Buffer Control</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isOnline || offlineQueue.length === 0 || isSyncing}
              onClick={() => void flushOfflineBuffer("manual_flush")}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-cyan-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isSyncing ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <CloudUpload className="w-3 h-3" />
              )}
              Transfer Now
            </button>
            <button
              type="button"
              disabled={offlineQueue.length === 0}
              onClick={clearOfflineBuffer}
              aria-label="Clear local memory queue"
              className="rounded border border-slate-700 p-1.5 text-slate-400 hover:text-rose-300 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Buffered Records & Auto-Transfer Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-slate-200 font-semibold">
            <span className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-cyan-400" />
              Pending Records in Local Memory ({offlineQueue.length})
            </span>
            <span className="text-[11px] font-mono text-slate-400">Persists across refresh</span>
          </div>
          {offlineQueue.length === 0 ? (
            <div className="rounded-lg bg-[#070B14] border border-dashed border-[#1E293B] p-5 text-center text-slate-400">
              Local Memory queue is empty—all telemetry synced to cloud. Click &ldquo;Simulate Internet Cut&rdquo; and run Live Stream or Safety Trip to verify local buffering.
            </div>
          ) : (
            <div className="rounded-lg bg-[#070B14] border border-[#1E293B] divide-y divide-[#1E293B] max-h-48 overflow-y-auto">
              {offlineQueue.slice(0, 12).map((item) => (
                <div
                  key={item.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 font-mono text-[11px]"
                >
                  <div className="truncate text-slate-200">
                    <span className="text-amber-300">{item.machineId}</span> · {item.eventType} ·{" "}
                    {item.temperatureC}°C · {item.vibrationMmS} mm/s
                  </div>
                  <span className="text-slate-500 shrink-0 tabular-nums">
                    {new Date(item.queuedAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="text-slate-200 font-semibold">
            Store-and-Forward Cloud Sync History ({syncLog.length})
          </div>
          {syncLog.length === 0 ? (
            <div className="rounded-lg bg-[#070B14] border border-dashed border-[#1E293B] p-5 text-center text-slate-400">
              Sync history will appear here once offline buffered packets transfer back online.
            </div>
          ) : (
            <div className="rounded-lg bg-[#070B14] border border-[#1E293B] divide-y divide-[#1E293B] max-h-48 overflow-y-auto">
              {syncLog.slice(0, 10).map((ev) => (
                <div
                  key={ev.id}
                  className="px-3 py-2 flex items-start justify-between gap-2 text-[11px]"
                >
                  <span
                    className={
                      ev.status === "synced" ? "text-emerald-300" : "text-amber-300"
                    }
                  >
                    {ev.summary}
                  </span>
                  <span className="font-mono text-slate-500 shrink-0 tabular-nums">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
