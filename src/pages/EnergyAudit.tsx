import React, { useEffect, useMemo, useState } from "react";
import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Flame,
  Printer,
  ShieldAlert,
  Zap,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useIndustry } from "../context/IndustryContext";
import { GridGeneratorPlanner } from "../components/energy/GridGeneratorPlanner";
import {
  fetchShiftHandoversFromDb,
  saveShiftHandoverToDb,
} from "../services/mongoSyncService";

interface ShiftHandoverEntry {
  id: string;
  timestamp: string;
  shift: string;
  outgoingLead: string;
  incomingLead: string;
  checklistCount: number;
  flaggedMachines: string[];
  notes: string;
}

const DEFAULT_CHECKS = [
  "Lock-Out / Tag-Out (LOTO) padlocks verified on Warning/Critical assets",
  "Main boiler/compressor pressure & relief valves inspected",
  "Emergency stop (E-Stop) & floor aisle clearance confirmed",
  "One-Way Read-Only PLC Diode telemetry active (zero remote write-back)",
];

export const EnergyAudit: React.FC = () => {
  const { activeFacility, activeIndustry, userName, askCopilot } = useIndustry();

  // Energy & Power Waste Controls (Bangladesh industrial tariff defaults)
  const [gridTariffBdt, setGridTariffBdt] = useState<number>(10.5);
  const [dieselPeakTariffBdt, setDieselPeakTariffBdt] = useState<number>(24.0);
  const [operatingHoursDay, setOperatingHoursDay] = useState<number>(16);
  const [idleWastePct, setIdleWastePct] = useState<number>(14);
  const [peakSharePct, setPeakSharePct] = useState<number>(22);

  // Shift Handover & Daily LOTO Safety Log state
  const [shiftName, setShiftName] = useState("Morning Shift A (06:00–14:00)");
  const [outgoingLead, setOutgoingLead] = useState(userName || "Eng. Tanvir Ahmed");
  const [incomingLead, setIncomingLead] = useState("Eng. Mahbubur Rahman");
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({
    0: true,
    1: true,
    2: false,
    3: true,
  });
  const [handoverNotes, setHandoverNotes] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "energy" | "grid" | "shift">("all");

  const storageKey = `indusmind_handover_${activeFacility.id}`;
  const [handoverLog, setHandoverLog] = useState<ShiftHandoverEntry[]>([]);

  useEffect(() => {
    let active = true;
    let localEntries: ShiftHandoverEntry[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      localEntries = raw ? (JSON.parse(raw) as ShiftHandoverEntry[]) : [];
      setHandoverLog(localEntries);
    } catch {
      setHandoverLog([]);
    }

    void fetchShiftHandoversFromDb(activeFacility.id).then((res) => {
      if (!active || !res.connected || res.entries.length === 0) return;
      const seen = new Set<string>();
      const merged: ShiftHandoverEntry[] = [];
      for (const item of [...res.entries, ...localEntries]) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
      const capped = merged.slice(0, 20);
      setHandoverLog(capped);
      try {
        localStorage.setItem(storageKey, JSON.stringify(capped));
      } catch {
        // ignore storage quota
      }
    });

    return () => {
      active = false;
    };
  }, [storageKey, activeFacility.id]);

  const energyMetrics = useMemo(() => {
    const daysMonth = 26;
    const blendedTariff =
      gridTariffBdt * (1 - peakSharePct / 100) + dieselPeakTariffBdt * (peakSharePct / 100);

    const perMachine = activeFacility.machines.map((m) => {
      const nominalKw = Math.max(1, m.thresholds.powerNominal);
      const actualKw = Math.max(0.5, m.powerKw);
      const excessFrictionKw = Math.max(0, Number((actualKw - nominalKw).toFixed(2)));
      const idleWasteKw = Number(((actualKw * idleWastePct) / 100).toFixed(2));
      const totalWasteKw = excessFrictionKw + idleWasteKw;
      const monthlyKwh = Math.round(actualKw * operatingHoursDay * daysMonth);
      const monthlyWasteBdt = Math.round(totalWasteKw * operatingHoursDay * daysMonth * blendedTariff);
      const monthlyCostBdt = Math.round(monthlyKwh * blendedTariff);
      return {
        id: m.id,
        name: m.name,
        nominalKw,
        actualKw: Number(actualKw.toFixed(1)),
        wasteKw: Number(totalWasteKw.toFixed(1)),
        monthlyKwh,
        monthlyCostBdt,
        monthlyWasteBdt,
      };
    });

    const totalActualKw = perMachine.reduce((s, x) => s + x.actualKw, 0);
    const totalMonthlyKwh = perMachine.reduce((s, x) => s + x.monthlyKwh, 0);
    const totalMonthlyCostBdt = perMachine.reduce((s, x) => s + x.monthlyCostBdt, 0);
    const totalRecoverableWasteBdt = perMachine.reduce((s, x) => s + x.monthlyWasteBdt, 0);
    const peakShiftSavingBdt = Math.round(
      totalMonthlyKwh * (peakSharePct / 100) * 0.4 * Math.max(0, dieselPeakTariffBdt - gridTariffBdt)
    );

    return {
      blendedTariff: Number(blendedTariff.toFixed(2)),
      perMachine,
      totalActualKw: Number(totalActualKw.toFixed(1)),
      totalMonthlyKwh,
      totalMonthlyCostBdt,
      totalRecoverableWasteBdt,
      peakShiftSavingBdt,
      combinedSavingsBdt: totalRecoverableWasteBdt + peakShiftSavingBdt,
    };
  }, [activeFacility.machines, gridTariffBdt, dieselPeakTariffBdt, operatingHoursDay, idleWastePct, peakSharePct]);

  const flaggedMachines = useMemo(
    () => activeFacility.machines.filter((m) => m.status !== "Operational"),
    [activeFacility.machines]
  );

  const handleSaveHandover = (e: React.FormEvent) => {
    e.preventDefault();
    const completedCount = Object.values(checkedItems).filter(Boolean).length;
    const entry: ShiftHandoverEntry = {
      id: `SH-${Date.now().toString().slice(-5)}`,
      timestamp: new Date().toLocaleString(),
      shift: shiftName,
      outgoingLead: outgoingLead.trim() || "Outgoing Lead",
      incomingLead: incomingLead.trim() || "Incoming Lead",
      checklistCount: completedCount,
      flaggedMachines: flaggedMachines.map(
        (m) => `${m.id} (${m.status}, ${m.temperature.toFixed(1)}°C, ${m.vibration.toFixed(2)} mm/s)`
      ),
      notes:
        handoverNotes.trim() ||
        (flaggedMachines.length > 0
          ? `Monitor ${flaggedMachines.map((m) => m.id).join(", ")} closely during shift startup.`
          : "All floor assets nominal at shift change."),
    };
    const next = [entry, ...handoverLog].slice(0, 12);
    setHandoverLog(next);
    setHandoverNotes("");
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
    void saveShiftHandoverToDb(activeFacility.id, activeFacility.name, entry);
  };

  const copyBrief = async (entry: ShiftHandoverEntry) => {
    const text = [
      `INDUSMINDAI SHIFT HANDOVER BRIEF (${entry.id})`,
      `Facility: ${activeFacility.name} (${activeIndustry.name})`,
      `Shift: ${entry.shift} · Time: ${entry.timestamp}`,
      `Outgoing: ${entry.outgoingLead} -> Incoming: ${entry.incomingLead}`,
      `Safety Checks Passed: ${entry.checklistCount}/${DEFAULT_CHECKS.length}`,
      `Flagged Assets: ${entry.flaggedMachines.length > 0 ? entry.flaggedMachines.join(" | ") : "None (All Nominal)"}`,
      `Supervisor Notes: ${entry.notes}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 print:hidden">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50">
            Energy Cost Optimizer &amp; Shift Safety Audit
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {activeFacility.name} · {activeIndustry.name} · Electricity bill &amp; power waste savings (৳ BDT), BD grid &amp; generator fuel, and LOTO shift log
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111C2D] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Shift Log
          </button>
          <button
            onClick={() =>
              askCopilot(
                `Audit our energy waste for ${activeFacility.name}: total draw ${energyMetrics.totalActualKw} kW, estimated monthly bill ৳${energyMetrics.totalMonthlyCostBdt.toLocaleString(
                  "en-IN"
                )}, recoverable waste ৳${energyMetrics.combinedSavingsBdt.toLocaleString(
                  "en-IN"
                )}/mo (idle waste ${idleWastePct}%, peak diesel/grid share ${peakSharePct}%). Flagged machines: ${
                  flaggedMachines.map((m) => m.id).join(", ") || "None"
                }. Give top 3 BDT-saving actions.`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3.5 py-2 text-xs font-semibold text-[#070B14] hover:bg-[#33ECFF]"
          >
            <Bot className="h-3.5 w-3.5" />
            Ask AI Energy Audit
          </button>
        </div>
      </div>

      {/* Section Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0D1422] p-1.5 print:hidden">
        {[
          { id: "all", label: "All Audit Modules (3)" },
          { id: "energy", label: "1. Monthly Electricity Bill & Waste Optimizer" },
          { id: "grid", label: "2. BD Load-Shedding & Generator Fuel" },
          { id: "shift", label: "3. Shift Handover & LOTO Audit" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as "all" | "energy" | "grid" | "shift")}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === t.id
                ? "bg-[#00E5FF] text-[#070B14]"
                : "text-slate-300 hover:bg-[#111C2D] hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* PART 1: ENERGY & POWER WASTE OPTIMIZER */}
      {(activeTab === "all" || activeTab === "energy") && (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-50 flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#00E5FF]" />
              Energy Cost Optimizer &amp; Electricity Bill Savings (৳ BDT)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Tracks live monthly electricity cost, idle/friction waste loss, and actionable off-peak savings across every machine.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
            <div className="text-xs text-slate-400">Live Connected Load</div>
            <div className="font-mono text-xl font-bold text-[#00E5FF] tabular-nums">
              {energyMetrics.totalActualKw} kW
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              {energyMetrics.totalMonthlyKwh.toLocaleString()} kWh / month
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
            <div className="text-xs text-slate-400">Est. Monthly Power Bill</div>
            <div className="font-mono text-xl font-bold text-slate-100 tabular-nums">
              ৳{energyMetrics.totalMonthlyCostBdt.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              Blended tariff ৳{energyMetrics.blendedTariff}/kWh
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
            <div className="text-xs text-slate-400">Idle &amp; Friction Waste Loss</div>
            <div className="font-mono text-xl font-bold text-[#F59E0B] tabular-nums">
              ৳{energyMetrics.totalRecoverableWasteBdt.toLocaleString("en-IN")}/mo
            </div>
            <div className="text-[11px] text-slate-400">Overload draw + unloaded motor idle</div>
          </div>

          <div className="rounded-xl border border-[#22C55E]/40 bg-[#111C2D] p-4 space-y-1">
            <div className="text-xs text-slate-400">Total Recoverable Savings</div>
            <div className="font-mono text-xl font-bold text-[#22C55E] tabular-nums">
              ৳{energyMetrics.combinedSavingsBdt.toLocaleString("en-IN")}/mo
            </div>
            <div className="text-[11px] text-slate-400">
              Includes ৳{energyMetrics.peakShiftSavingBdt.toLocaleString("en-IN")} off-peak shifting
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Tariff & Idle Controls */}
          <div className="lg:col-span-4 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#00E5FF]" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Bangladesh Tariff &amp; Waste Controls
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">REB/DESCO Grid (৳/kWh)</label>
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  value={gridTariffBdt}
                  onChange={(e) => setGridTariffBdt(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-2.5 py-2 font-mono text-slate-100 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Diesel/Peak Rate (৳/kWh)</label>
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  value={dieselPeakTariffBdt}
                  onChange={(e) => setDieselPeakTariffBdt(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-2.5 py-2 font-mono text-slate-100 tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3 space-y-1.5">
              <div className="flex justify-between font-mono">
                <span className="text-slate-300">Daily Plant Runtime</span>
                <span className="text-[#00E5FF] font-semibold">{operatingHoursDay} hrs/day</span>
              </div>
              <input
                type="range"
                min={8}
                max={24}
                step={1}
                value={operatingHoursDay}
                onChange={(e) => setOperatingHoursDay(Number(e.target.value))}
                className="w-full accent-[#00E5FF]"
              />
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3 space-y-1.5">
              <div className="flex justify-between font-mono">
                <span className="text-slate-300">Idle / No-Load Motor Time</span>
                <span className="text-[#F59E0B] font-semibold">{idleWastePct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={35}
                step={1}
                value={idleWastePct}
                onChange={(e) => setIdleWastePct(Number(e.target.value))}
                className="w-full accent-[#F59E0B]"
              />
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3 space-y-1.5">
              <div className="flex justify-between font-mono">
                <span className="text-slate-300">Peak / Captive Diesel Share</span>
                <span className="text-[#EF4444] font-semibold">{peakSharePct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={2}
                value={peakSharePct}
                onChange={(e) => setPeakSharePct(Number(e.target.value))}
                className="w-full accent-[#EF4444]"
              />
            </div>
          </div>

          {/* Per-Machine Load vs Waste Chart */}
          <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-[#F59E0B]" />
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Machine Power Draw vs. Recoverable Waste (kW)
                </h2>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Nominal vs Actual + Idle Drag
              </span>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={energyMetrics.perMachine}>
                  <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                  <XAxis dataKey="id" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0D1422",
                      borderColor: "#334155",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="nominalKw" name="Nominal kW" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="actualKw" name="Actual kW" fill="#00E5FF" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="wasteKw" name="Recoverable Waste kW" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* PART 2: BD LOAD-SHEDDING PREDICTOR & GENERATOR FUEL PLANNER */}
      {(activeTab === "all" || activeTab === "grid") && <GridGeneratorPlanner />}

      {/* PART 3: SHIFT HANDOVER & DAILY LOTO SAFETY AUDIT LOG */}
      {(activeTab === "all" || activeTab === "shift") && (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleSaveHandover}
          className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#22C55E]" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Daily Shift Handover &amp; LOTO Safety Log
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              {flaggedMachines.length} flagged assets
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-slate-300 mb-1">Active Shift</label>
              <select
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-2.5 py-2 text-slate-100"
              >
                <option>Morning Shift A (06:00–14:00)</option>
                <option>Evening Shift B (14:00–22:00)</option>
                <option>Night Shift C (22:00–06:00)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Outgoing Supervisor</label>
              <input
                type="text"
                value={outgoingLead}
                onChange={(e) => setOutgoingLead(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-2.5 py-2 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Incoming Supervisor</label>
              <input
                type="text"
                value={incomingLead}
                onChange={(e) => setIncomingLead(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-2.5 py-2 text-slate-100"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-slate-200">Mandatory Pre-Shift Safety Sign-Off</div>
            {DEFAULT_CHECKS.map((label, idx) => (
              <label
                key={label}
                className="flex items-start gap-2.5 rounded-lg border border-slate-800 bg-[#0D1422] p-2.5 cursor-pointer hover:border-slate-700"
              >
                <input
                  type="checkbox"
                  checked={Boolean(checkedItems[idx])}
                  onChange={(e) =>
                    setCheckedItems((prev) => ({ ...prev, [idx]: e.target.checked }))
                  }
                  className="mt-0.5 accent-[#22C55E]"
                />
                <span className="text-slate-200">{label}</span>
              </label>
            ))}
          </div>

          <div>
            <label className="block text-slate-300 mb-1">Shift Notes / LOTO Lockout Remarks</label>
            <textarea
              rows={2}
              value={handoverNotes}
              onChange={(e) => setHandoverNotes(e.target.value)}
              placeholder="e.g., M-03 vibration logged at 5.2 mm/s; breaker locked for evening inspection..."
              className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-slate-100 placeholder-slate-500"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#22C55E] px-4 py-2.5 text-xs font-bold text-[#070B14] hover:brightness-105"
          >
            <CheckCircle2 className="h-4 w-4" />
            Sign &amp; Save Shift Handover Entry
          </button>
        </form>

        {/* Saved Handover History */}
        <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Recorded Shift Audit Trail
            </h2>
            <span className="font-mono text-[11px] text-slate-400">
              Auto-includes live Warning/Critical machines
            </span>
          </div>

          {flaggedMachines.length > 0 && (
            <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-[#F59E0B]">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Active Assets Requiring Next-Shift Attention</span>
              </div>
              <div className="font-mono text-[11px] text-slate-200">
                {flaggedMachines
                  .map((m) => `${m.id} (${m.status}, ${m.temperature.toFixed(1)}°C)`)
                  .join(" · ")}
              </div>
            </div>
          )}

          {handoverLog.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 bg-[#0D1422] p-8 text-center text-slate-400">
              No shift handover signed yet for {activeFacility.name}. Complete the checklist on the
              left and save your first verified shift record.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {handoverLog.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-lg border border-slate-800 bg-[#0D1422] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">
                      {entry.id} · {entry.shift}
                    </span>
                    <button
                      onClick={() => void copyBrief(entry)}
                      className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[11px] text-[#00E5FF] hover:border-[#00E5FF]"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedId === entry.id ? "Copied" : "Copy Brief"}
                    </button>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400">
                    {entry.outgoingLead} → {entry.incomingLead} · {entry.timestamp} · Checks{" "}
                    {entry.checklistCount}/{DEFAULT_CHECKS.length}
                  </div>
                  <p className="text-slate-300">{entry.notes}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
