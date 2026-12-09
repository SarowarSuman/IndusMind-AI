import React from "react";
import {
  BatteryCharging,
  Clock,
  Fuel,
  Gauge,
  Power,
  PowerOff,
  RotateCcw,
  Zap,
  ZapOff,
} from "lucide-react";
import { useIndustry } from "../../context/IndustryContext";
import { BANGLADESH_GRID_ZONES, BangladeshUtilityZone } from "../../services/gridFuelEngine";

export const GridGeneratorPlanner: React.FC = () => {
  const {
    activeFacility,
    gridFuelInputs,
    updateGridFuelInputs,
    toggleMachineFuelOverride,
    clearMachineFuelOverrides,
    gridForecast,
    generatorFuelPlan,
    askCopilot,
  } = useIndustry();

  const hasOverrides = Object.keys(gridFuelInputs.manualMachineModeOverrides).length > 0;

  return (
    <section className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-50 flex items-center gap-2">
            <Fuel className="h-4 w-4 text-[#00E5FF]" />
            Bangladesh Grid Load-Shedding Predictor &amp; Generator Fuel (&ldquo;Jalani&rdquo;) Planner
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Predicts whether grid power will hold today in your factory zone, estimates restoration time, and rations diesel to essential production machines so work never halts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              updateGridFuelInputs({ simulatedGridOutage: !gridFuelInputs.simulatedGridOutage })
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              gridFuelInputs.simulatedGridOutage
                ? "border-[#EF4444]/60 bg-[#EF4444]/15 text-[#EF4444]"
                : "border-slate-700 bg-[#111C2D] text-slate-200 hover:border-[#F59E0B]"
            }`}
          >
            {gridFuelInputs.simulatedGridOutage ? (
              <>
                <Zap className="h-3.5 w-3.5" />
                Restore Grid Power (End Test Outage)
              </>
            ) : (
              <>
                <ZapOff className="h-3.5 w-3.5 text-[#F59E0B]" />
                Simulate Current Gone (Test Generator Plan)
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              askCopilot(
                `Grid load-shedding probability today is ${gridForecast.outageProbabilityPct}% (${gridForecast.predictedOutageHoursToday}h expected outage, grid return ~${gridForecast.estimatedGridReturnTime}). We have ${gridFuelInputs.availableFuelLiters}L diesel. Compare All-ON (${generatorFuelPlan.allLitersPerHour} L/hr, ${generatorFuelPlan.allRuntimeHoursWithStock}h) vs Smart Essential-Only (${generatorFuelPlan.essentialLitersPerHour} L/hr, ${generatorFuelPlan.essentialRuntimeHoursWithStock}h) and advise what to turn OFF.`
              )
            }
            className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs font-medium text-[#00E5FF] hover:border-[#00E5FF] whitespace-nowrap shrink-0"
          >
            Ask AI Fuel Plan
          </button>
        </div>
      </div>

      {/* Top 4 Quantitative Telemetry KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Today&apos;s Load-Shedding Risk</span>
            <Gauge className="h-4 w-4 text-slate-500" />
          </div>
          <div
            className={`font-mono text-2xl font-bold tabular-nums ${
              gridForecast.riskLevel === "Critical" || gridForecast.riskLevel === "High"
                ? "text-[#EF4444]"
                : gridForecast.riskLevel === "Moderate"
                ? "text-[#F59E0B]"
                : "text-[#22C55E]"
            }`}
          >
            {gridForecast.outageProbabilityPct}% · {gridForecast.riskLevel}
          </div>
          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
            {gridForecast.willOutageHappenToday
              ? `Expected outage ~${gridForecast.predictedOutageHoursToday} hrs today`
              : "Grid likely stable today"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Grid Status &amp; Expected Return</span>
            <Clock className="h-4 w-4 text-slate-500" />
          </div>
          <div
            className={`font-mono text-lg font-bold tabular-nums ${
              gridForecast.gridStatusNow === "LOAD-SHEDDING ACTIVE"
                ? "text-[#EF4444]"
                : "text-[#22C55E]"
            }`}
          >
            {gridForecast.gridStatusNow}
          </div>
          <div className="text-[11px] text-slate-300 font-mono tabular-nums">
            {gridForecast.nextOutageWindow}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              Runtime with {generatorFuelPlan.availableFuelLiters}L Fuel (Smart Mode)
            </span>
            <BatteryCharging className="h-4 w-4 text-[#00E5FF]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#00E5FF] tabular-nums">
            {generatorFuelPlan.essentialRuntimeHoursWithStock} hrs
          </div>
          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
            All-ON lasts only {generatorFuelPlan.allRuntimeHoursWithStock} hrs (+
            {generatorFuelPlan.extraRuntimeHoursGained}h gained)
          </div>
        </div>

        <div
          className={`rounded-xl border p-4 space-y-1 bg-[#111C2D] ${
            generatorFuelPlan.shortfallOrSurplusLiters >= 0
              ? "border-[#22C55E]/40"
              : "border-[#F59E0B]/50"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Today&apos;s Work &amp; Fuel Balance</span>
            <Fuel className="h-4 w-4 text-slate-500" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-50 tabular-nums">
            {generatorFuelPlan.essentialWorkCompletionPct}% Target Safe
          </div>
          <div
            className={`text-[11px] font-mono tabular-nums ${
              generatorFuelPlan.shortfallOrSurplusLiters >= 0 ? "text-[#22C55E]" : "text-[#F59E0B]"
            }`}
          >
            {generatorFuelPlan.shortfallOrSurplusLiters >= 0
              ? `Surplus +${generatorFuelPlan.shortfallOrSurplusLiters}L after ${generatorFuelPlan.outageHoursToCover}h outage`
              : `Need +${Math.abs(generatorFuelPlan.shortfallOrSurplusLiters)}L (৳${generatorFuelPlan.additionalFuelNeededBdt.toLocaleString("en-IN")})`}
          </div>
        </div>
      </div>

      {/* Controls + Prediction Signals Row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Grid & Fuel Stock Inputs */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-4 text-xs">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Factory Area Grid &amp; Generator Tank Setup
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-slate-300 mb-1">Bangladesh Industrial Utility Zone</label>
              <select
                value={gridFuelInputs.zoneId}
                onChange={(e) =>
                  updateGridFuelInputs({ zoneId: e.target.value as BangladeshUtilityZone })
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-slate-100"
              >
                {BANGLADESH_GRID_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">
                  Available Diesel Fuel (Liters)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20000}
                  step={5}
                  value={gridFuelInputs.availableFuelLiters}
                  onChange={(e) =>
                    updateGridFuelInputs({
                      availableFuelLiters: Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 font-mono text-slate-100 tabular-nums"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Diesel Price (৳ / Liter)</label>
                <input
                  type="number"
                  min={50}
                  max={300}
                  step={1}
                  value={gridFuelInputs.dieselPriceBdtPerLiter}
                  onChange={(e) =>
                    updateGridFuelInputs({
                      dieselPriceBdtPerLiter: Math.max(1, Number(e.target.value)),
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 font-mono text-slate-100 tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">Feeder Priority Type</label>
                <select
                  value={gridFuelInputs.feederType}
                  onChange={(e) =>
                    updateGridFuelInputs({
                      feederType: e.target.value as "standard_11kv" | "express_33kv",
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-2.5 py-2 text-slate-100"
                >
                  <option value="standard_11kv">11kV Standard Feeder</option>
                  <option value="express_33kv">33kV Express Industrial</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Today&apos;s Planned Shift (hrs)</label>
                <input
                  type="number"
                  min={4}
                  max={24}
                  step={1}
                  value={gridFuelInputs.plannedWorkHoursToday}
                  onChange={(e) =>
                    updateGridFuelInputs({
                      plannedWorkHoursToday: Math.max(4, Math.min(24, Number(e.target.value))),
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 font-mono text-slate-100 tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between font-mono">
                <span className="text-slate-300">National PGCB Deficit Signal</span>
                <span className="text-[#F59E0B] font-semibold tabular-nums">
                  {gridFuelInputs.pgcbNationalDeficitMw.toLocaleString()} MW
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2400}
                step={50}
                value={gridFuelInputs.pgcbNationalDeficitMw}
                onChange={(e) =>
                  updateGridFuelInputs({ pgcbNationalDeficitMw: Number(e.target.value) })
                }
                className="w-full accent-[#F59E0B]"
              />
            </div>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0D1422] px-3 py-2 cursor-pointer">
              <span className="text-slate-300">
                National Gas Pressure Low (Thermal Generation Derated)
              </span>
              <input
                type="checkbox"
                checked={gridFuelInputs.gasSupplyConstraint}
                onChange={(e) =>
                  updateGridFuelInputs({ gasSupplyConstraint: e.target.checked })
                }
                className="accent-[#F59E0B]"
              />
            </label>
          </div>
        </div>

        {/* Right: What Data Predicts Load-Shedding + Fuel Burn Comparison */}
        <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              How Load-Shedding Is Predicted (5 Live Grid Signals)
            </h3>
            <span className="font-mono text-[11px] text-slate-400">
              {activeFacility.location} · Open-Meteo + Grid Telemetry
            </span>
          </div>

          <div className="divide-y divide-slate-800/80 border-y border-slate-800/80">
            {gridForecast.predictionSignals.map((sig) => (
              <div
                key={sig.factor}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
              >
                <div>
                  <div className="font-semibold text-slate-200">{sig.factor}</div>
                  <div className="text-slate-400">{sig.impact}</div>
                </div>
                <div className="font-mono text-slate-200 sm:text-right shrink-0 tabular-nums">
                  <div>{sig.currentReading}</div>
                  <div className="text-[11px] text-slate-500">Weight {sig.weightPct}%</div>
                </div>
              </div>
            ))}
          </div>

          {/* Side-by-Side Comparison: Unfiltered All ON vs Smart Essential Fuel-Saver */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3.5 space-y-1.5">
              <div className="text-slate-400 font-semibold">
                If All Machines Run Unfiltered
              </div>
              <div className="font-mono text-base font-bold text-[#F59E0B] tabular-nums">
                {generatorFuelPlan.allLitersPerHour} L/hr · {generatorFuelPlan.allLoadKw} kW
              </div>
              <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                Outage Need: {generatorFuelPlan.allFuelNeededLiters}L ·{" "}
                {generatorFuelPlan.availableFuelLiters}L covers{" "}
                {generatorFuelPlan.allRuntimeHoursWithStock} hrs ({generatorFuelPlan.allWorkCompletionPct}% work)
              </div>
            </div>

            <div className="rounded-lg border border-[#22C55E]/40 bg-[#0D1422] p-3.5 space-y-1.5">
              <div className="text-[#22C55E] font-semibold">
                Smart Jalani-Saver (Essential Machines Only)
              </div>
              <div className="font-mono text-base font-bold text-[#22C55E] tabular-nums">
                {generatorFuelPlan.essentialLitersPerHour} L/hr · {generatorFuelPlan.essentialLoadKw} kW
              </div>
              <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                Saves {generatorFuelPlan.fuelSavedPerHourLiters} L/hr ·{" "}
                {generatorFuelPlan.availableFuelLiters}L covers{" "}
                {generatorFuelPlan.essentialRuntimeHoursWithStock} hrs ({generatorFuelPlan.essentialWorkCompletionPct}% work)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Per-Machine Load Prioritization Table (Where to Spend Jalani vs What to Turn OFF) */}
      <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Generator Load Priority Plan — Keep Essential ON &amp; Shed Non-Essential to Save Diesel
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Automatically isolates non-essential conveyors &amp; wasteful fault-prone drives during outage. Click any machine toggle to override manually.
            </p>
          </div>
          {hasOverrides && (
            <button
              type="button"
              onClick={clearMachineFuelOverrides}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Auto-Priorities
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-medium">
                <th className="py-2.5 pr-3">Machine</th>
                <th className="py-2.5 px-3">Zone</th>
                <th className="py-2.5 px-3 text-right">Power</th>
                <th className="py-2.5 px-3 text-right">Diesel Share</th>
                <th className="py-2.5 px-3">AI Recommendation &amp; Reason</th>
                <th className="py-2.5 pl-3 text-right">Backup Bus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {generatorFuelPlan.machineAllocations.map((row) => (
                <tr key={row.machineId} className="hover:bg-[#0D1422]/60">
                  <td className="py-2.5 pr-3">
                    <div className="font-mono font-semibold text-slate-100">{row.machineId}</div>
                    <div className="text-slate-400 truncate max-w-[180px]">{row.name}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{row.zone}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                    {row.powerKw.toFixed(1)} kW
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-[#F59E0B] tabular-nums whitespace-nowrap">
                    {row.fuelLitersPerHour.toFixed(2)} L/hr
                  </td>
                  <td className="py-2.5 px-3">
                    <div
                      className={`font-semibold ${
                        row.recommendedAction === "KEEP ON (Essential)"
                          ? "text-[#22C55E]"
                          : row.recommendedAction === "SAFETY HALTED"
                          ? "text-[#EF4444]"
                          : "text-[#F59E0B]"
                      }`}
                    >
                      {row.recommendedAction}
                    </div>
                    <div className="text-[11px] text-slate-400">{row.reason}</div>
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                    {row.status === "Safety Halted" ? (
                      <span className="font-mono text-[11px] font-semibold text-[#EF4444]">
                        LOCKED OFF
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleMachineFuelOverride(row.machineId)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          row.isKeptOn
                            ? "border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]"
                            : "border-slate-700 bg-[#0D1422] text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {row.isKeptOn ? (
                          <>
                            <Power className="h-3 w-3" />
                            Running on Genset
                          </>
                        ) : (
                          <>
                            <PowerOff className="h-3 w-3" />
                            Shed / OFF
                          </>
                        )}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
