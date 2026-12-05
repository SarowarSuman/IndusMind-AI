import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Calendar,
  CheckCircle2,
  Download,
  PackageCheck,
  Plus,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  Upload,
} from "lucide-react";
import {
  Area,
  AreaChart,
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
import {
  buildMaterialProcurementPlan,
  buildSampleSalesCsv,
  computeForecastBacktest,
  computeSeasonalForecast,
  evaluateOverbuyScenario,
  generateBaselineSalesHistory,
  getIndustrySeasonalMultipliers,
  getSectorGuardrailPreset,
  getSectorSparePartsAndConsumables,
  MonthlySalesRecord,
  parseSalesCsv,
} from "../services/demandForecastEngine";
import { RawMaterial } from "../types/industrial";

export const DemandForecast: React.FC = () => {
  const { activeFacility, activeIndustry, askCopilot } = useIndustry();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [horizonMonths, setHorizonMonths] = useState<3 | 6 | 12>(12);
  const [marketShiftPct, setMarketShiftPct] = useState<number>(0);
  const [safetyBufferPct, setSafetyBufferPct] = useState<number>(12);

  // Optional uploaded CSV history per user session
  const [uploadedCsvRecords, setUploadedCsvRecords] = useState<MonthlySalesRecord[] | null>(null);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);

  // Over-Procurement Loss Guardrail Simulator synced dynamically to selected industry/facility
  const initialPreset = getSectorGuardrailPreset(activeIndustry);
  const [expectedSalesInput, setExpectedSalesInput] = useState<number>(initialPreset.expectedSales);
  const [plannedPartsInput, setPlannedPartsInput] = useState<number>(initialPreset.plannedParts);
  const [partsPerUnit, setPartsPerUnit] = useState<number>(initialPreset.partsPerUnit);
  const [unitPartCostBdt, setUnitPartCostBdt] = useState<number>(initialPreset.unitCostBdt);

  // Additional user-entered materials/parts for procurement planning
  const [customMaterials, setCustomMaterials] = useState<RawMaterial[]>([]);
  const [showAddMat, setShowAddMat] = useState(false);
  const [newMatName, setNewMatName] = useState("");
  const [newMatUnit, setNewMatUnit] = useState("units");
  const [newMatStock, setNewMatStock] = useState("500");
  const [newMatDaily, setNewMatDaily] = useState("25");

  React.useEffect(() => {
    const preset = getSectorGuardrailPreset(activeIndustry);
    setExpectedSalesInput(preset.expectedSales);
    setPlannedPartsInput(preset.plannedParts);
    setPartsPerUnit(preset.partsPerUnit);
    setUnitPartCostBdt(preset.unitCostBdt);
    setCustomMaterials([]);
  }, [activeFacility.id, activeIndustry]);

  const seasonalInfo = useMemo(
    () => getIndustrySeasonalMultipliers(activeIndustry.id),
    [activeIndustry.id]
  );

  const activeHistory = useMemo(
    () =>
      uploadedCsvRecords && uploadedCsvRecords.length > 0
        ? uploadedCsvRecords
        : generateBaselineSalesHistory(activeIndustry, 2),
    [uploadedCsvRecords, activeIndustry]
  );

  const forecastResult = useMemo(
    () =>
      computeSeasonalForecast(activeHistory, activeIndustry, {
        horizonMonths,
        marketShiftPct,
        safetyBufferPct,
      }),
    [activeHistory, activeIndustry, horizonMonths, marketShiftPct, safetyBufferPct]
  );

  const avgSeasonalMultiplier = useMemo(() => {
    const sum = forecastResult.forecastSeries.reduce((s, r) => s + r.seasonalFactor, 0);
    return Number((sum / Math.max(1, forecastResult.forecastSeries.length)).toFixed(2));
  }, [forecastResult.forecastSeries]);

  const allFacilityMaterials = useMemo(
    () => [
      ...activeFacility.materials,
      ...getSectorSparePartsAndConsumables(activeIndustry.id),
      ...customMaterials,
    ],
    [activeFacility.materials, activeIndustry.id, customMaterials]
  );

  const materialPlan = useMemo(
    () =>
      buildMaterialProcurementPlan(
        allFacilityMaterials,
        horizonMonths,
        avgSeasonalMultiplier,
        safetyBufferPct
      ),
    [allFacilityMaterials, horizonMonths, avgSeasonalMultiplier, safetyBufferPct]
  );

  const backtest = useMemo(
    () => computeForecastBacktest(activeHistory, activeIndustry),
    [activeHistory, activeIndustry]
  );

  const overbuyEval = useMemo(
    () =>
      evaluateOverbuyScenario({
        expectedProductSales: expectedSalesInput,
        plannedPartsOrder: plannedPartsInput,
        partsPerProduct: partsPerUnit,
        unitPartCostBdt,
        safetyBufferPct,
      }),
    [expectedSalesInput, plannedPartsInput, partsPerUnit, unitPartCostBdt, safetyBufferPct]
  );

  const combinedChartData = useMemo(() => {
    const recentHist = activeHistory.slice(-12).map((r) => ({
      period: r.monthLabel,
      historicalSales: r.unitsSold,
      forecastSales: null as number | null,
      upperBand: null as number | null,
      lowerBand: null as number | null,
      seasonTag: r.seasonTag,
    }));
    const futureRows = forecastResult.forecastSeries.map((f) => ({
      period: f.monthLabel,
      historicalSales: null as number | null,
      forecastSales: f.unitsSold,
      upperBand: f.upperBound ?? f.unitsSold,
      lowerBand: f.lowerBound ?? f.unitsSold,
      seasonTag: f.seasonTag,
    }));
    return [...recentHist, ...futureRows];
  }, [activeHistory, forecastResult.forecastSeries]);

  const materialChartData = useMemo(
    () =>
      materialPlan.map((m) => ({
        name: m.materialName.length > 18 ? `${m.materialName.slice(0, 18)}…` : m.materialName,
        Available: m.currentStock + m.incomingStock,
        SeasonalNeed: m.requiredForSeason + m.safetyBufferQty,
        RecommendedBuy: m.optimalPurchaseQty,
      })),
    [materialPlan]
  );

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const parsed = parseSalesCsv(text);
      if (parsed.error) {
        setCsvError(parsed.error);
      } else {
        setCsvError(null);
        setUploadedCsvRecords(parsed.records);
        setCsvFileName(file.name);
      }
    };
    reader.readAsText(file);
  };

  const downloadSampleCsv = () => {
    const csv = buildSampleSalesCsv(activeIndustry);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeIndustry.id}-sales-history-sample.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const totalProcurementBdt = materialPlan.reduce((s, m) => s + m.estimatedCostBdt, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50">
            Seasonal Demand & Smart Parts Procurement
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {activeFacility.name} · {activeIndustry.name} ·{" "}
            {csvFileName
              ? `Custom Sales CSV (${csvFileName})`
              : "Market-Calibrated Sector Baseline (Upload CSV for exact plant history)"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3.5 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Sales CSV
          </button>
          <button
            onClick={downloadSampleCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111C2D] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Sample CSV
          </button>
          {uploadedCsvRecords && (
            <button
              onClick={() => {
                setUploadedCsvRecords(null);
                setCsvFileName(null);
                setCsvError(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111C2D] px-3 py-2 text-xs text-slate-300 hover:text-white whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Sector Baseline
            </button>
          )}
          <button
            onClick={() =>
              askCopilot(
                `Analyze our ${horizonMonths}-month seasonal demand forecast (${forecastResult.totalExpectedUnits.toLocaleString()} ${activeIndustry.productionUnit}) and procurement risk. Right now, if we expect ${expectedSalesInput} sales but plan to buy ${plannedPartsInput} parts, excess stock locks ৳${overbuyEval.capitalLockedBdt.toLocaleString("en-IN")}. Recommend an optimal purchasing schedule.`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3.5 py-2 text-xs font-semibold text-[#070B14] hover:bg-[#33ECFF] transition-colors whitespace-nowrap shrink-0"
          >
            <Bot className="h-3.5 w-3.5" />
            Ask AI Procurement Plan
          </button>
        </div>
      </div>

      {csvError && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-4 text-xs text-[#FCA5A5] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#EF4444]" />
          <span>{csvError}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
          <div className="text-xs text-slate-400">Projected {horizonMonths}-Month Sales</div>
          <div className="font-mono text-xl font-bold text-[#00E5FF] tabular-nums">
            {forecastResult.totalExpectedUnits.toLocaleString()} {activeIndustry.productionUnit}
          </div>
          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
            Avg {forecastResult.avgMonthlyUnits.toLocaleString()}/mo · YoY{" "}
            {forecastResult.yoyGrowthPct >= 0 ? `+${forecastResult.yoyGrowthPct}%` : `${forecastResult.yoyGrowthPct}%`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
          <div className="text-xs text-slate-400">Peak Season Month</div>
          <div className="font-mono text-xl font-bold text-[#22C55E] tabular-nums">
            {forecastResult.peakMonth.monthLabel}
          </div>
          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
            {forecastResult.peakMonth.unitsSold.toLocaleString()} units ({forecastResult.peakMonth.seasonTag})
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
          <div className="text-xs text-slate-400">Off-Peak / Caution Month</div>
          <div className="font-mono text-xl font-bold text-[#F59E0B] tabular-nums">
            {forecastResult.lowMonth.monthLabel}
          </div>
          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
            {forecastResult.lowMonth.unitsSold.toLocaleString()} units ({forecastResult.lowMonth.seasonTag})
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-4 space-y-1">
          <div className="text-xs text-slate-400">Recommended Parts Budget</div>
          <div className="font-mono text-xl font-bold text-slate-100 tabular-nums">
            ৳{totalProcurementBdt.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-slate-400">
            Includes {safetyBufferPct}% safety buffer · Zero deadstock target
          </div>
        </div>
      </div>

      {/* Seasonal Horizon Controls + Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Historical Sales vs. Seasonal Demand Forecast
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">{seasonalInfo.driverNote}</p>
            </div>
            <div className="inline-flex rounded-lg bg-[#0D1422] border border-slate-800 p-1">
              {([3, 6, 12] as const).map((h) => (
                <button
                  key={h}
                  onClick={() => setHorizonMonths(h)}
                  className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition-colors whitespace-nowrap ${
                    horizonMonths === h
                      ? "bg-[#00E5FF]/15 text-[#00E5FF]"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {h}M
                </button>
              ))}
            </div>
          </div>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={combinedChartData}>
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                <XAxis dataKey="period" stroke="#94A3B8" fontSize={11} />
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
                <Area
                  type="monotone"
                  dataKey="historicalSales"
                  name="Past Sales"
                  stroke="#3B82F6"
                  fill="#3B82F6"
                  fillOpacity={0.18}
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="upperBand"
                  name="Upper Band"
                  stroke="#334155"
                  fill="#00E5FF"
                  fillOpacity={0.08}
                  strokeDasharray="3 3"
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="forecastSales"
                  name="AI Forecast"
                  stroke="#00E5FF"
                  fill="#00E5FF"
                  fillOpacity={0.22}
                  strokeWidth={2}
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Model Calibration Sliders */}
        <div className="lg:col-span-4 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#00E5FF]" />
            <h2 className="font-display text-base font-semibold text-slate-100">
              Seasonality & Buffer Controls
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3.5 space-y-2">
              <div className="flex justify-between font-mono">
                <span className="text-slate-300">Campaign / Festival Surge</span>
                <span className="text-[#00E5FF] font-semibold tabular-nums">
                  {marketShiftPct > 0 ? `+${marketShiftPct}%` : `${marketShiftPct}%`}
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={40}
                step={5}
                value={marketShiftPct}
                onChange={(e) => setMarketShiftPct(Number(e.target.value))}
                className="w-full accent-[#00E5FF]"
              />
              <p className="text-[11px] text-slate-400">
                Simulate Eid/export demand spikes or buyer order cuts.
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3.5 space-y-2">
              <div className="flex justify-between font-mono">
                <span className="text-slate-300">Safety Stock Buffer</span>
                <span className="text-[#22C55E] font-semibold tabular-nums">
                  +{safetyBufferPct}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={30}
                step={1}
                value={safetyBufferPct}
                onChange={(e) => setSafetyBufferPct(Number(e.target.value))}
                className="w-full accent-[#22C55E]"
              />
              <p className="text-[11px] text-slate-400">
                Extra spare parts kept to absorb transit lag without overbuying.
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-3.5 space-y-2">
              <div className="font-semibold text-slate-200">Upcoming 3 Months Snapshot</div>
              <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
                {forecastResult.forecastSeries.slice(0, 3).map((m) => (
                  <div key={m.monthLabel} className="flex items-center justify-between">
                    <span className="text-slate-300">
                      {m.monthLabel} ({m.seasonTag})
                    </span>
                    <span className="text-[#00E5FF] font-semibold">
                      {m.unitsSold.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Model Accuracy Proof (Holdout Backtest vs Actual) */}
      {backtest.rows.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Model Accuracy Proof (Holdout Backtest vs. Actual Sales)
              </h2>
              <p className="text-xs text-slate-400">
                Trained strictly on earlier months to test how accurately the model predicted the last{" "}
                {backtest.sampleMonths} historical months—helping plant owners verify trust before buying.
              </p>
            </div>
            <div className="font-mono text-xs tabular-nums shrink-0">
              <span className="text-slate-400">Verified Accuracy: </span>
              <span className="text-base font-bold text-[#22C55E]">{backtest.accuracyPct}%</span>
              <span className="text-slate-500"> (MAPE {backtest.mapePct}%)</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 font-mono tabular-nums text-xs">
            {backtest.rows.map((row) => (
              <div
                key={row.monthLabel}
                className="rounded-lg border border-slate-800 bg-[#0D1422] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">{row.monthLabel}</span>
                  <span className="text-[#22C55E] font-semibold">
                    {(100 - row.errorPct).toFixed(1)}% match
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Actual Sales</span>
                  <span className="text-slate-100">{row.actualUnits.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>AI Backtest</span>
                  <span className="text-[#00E5FF]">{row.predictedUnits.toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Smart Over-Procurement Loss Guardrail (100 sold vs 1000 bought case) */}
      <div className="rounded-xl border border-[#00E5FF]/30 bg-[#111C2D] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-50">
              Over-Procurement Loss Guardrail ({activeIndustry.name})
            </h2>
            <p className="text-xs text-slate-400">
              Prevent deadstock losses: test your planned parts purchase against realistic seasonal sales
              before placing supplier POs.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => {
                const preset = getSectorGuardrailPreset(activeIndustry);
                setExpectedSalesInput(preset.expectedSales);
                setPlannedPartsInput(preset.plannedParts);
                setPartsPerUnit(preset.partsPerUnit);
                setUnitPartCostBdt(preset.unitCostBdt);
              }}
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-slate-500"
            >
              Reset Overbuy Test
            </button>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold ${
                overbuyEval.verdict === "High Deadstock Loss Risk"
                  ? "text-[#EF4444]"
                  : overbuyEval.verdict === "Moderate Overstock"
                  ? "text-[#F59E0B]"
                  : "text-[#22C55E]"
              }`}
            >
              {overbuyEval.verdict === "Safe" ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )}
              {overbuyEval.verdict}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Expected Seasonal Product Sales
            </label>
            <input
              type="number"
              min={1}
              value={expectedSalesInput}
              onChange={(e) => setExpectedSalesInput(Math.max(1, Number(e.target.value)))}
              className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs font-mono text-slate-100 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Planned Parts / Components to Buy
            </label>
            <input
              type="number"
              min={0}
              value={plannedPartsInput}
              onChange={(e) => setPlannedPartsInput(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs font-mono text-slate-100 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Parts Needed per Product</label>
            <input
              type="number"
              min={0.1}
              step={0.5}
              value={partsPerUnit}
              onChange={(e) => setPartsPerUnit(Math.max(0.1, Number(e.target.value)))}
              className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs font-mono text-slate-100 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Part Unit Cost (৳ BDT)</label>
            <input
              type="number"
              min={1}
              value={unitPartCostBdt}
              onChange={(e) => setUnitPartCostBdt(Math.max(1, Number(e.target.value)))}
              className="w-full rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs font-mono text-slate-100 tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4 font-mono tabular-nums">
          <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-4">
            <div className="text-xs text-slate-400">Safe Optimal Purchase</div>
            <div className="text-xl font-bold text-[#22C55E] mt-1">
              {overbuyEval.optimalPartsOrder.toLocaleString()} parts
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Includes +{safetyBufferPct}% buffer
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-4">
            <div className="text-xs text-slate-400">Excess / Unsold Parts</div>
            <div
              className={`text-xl font-bold mt-1 ${
                overbuyEval.excessPartsQty > 0 ? "text-[#EF4444]" : "text-[#22C55E]"
              }`}
            >
              {overbuyEval.excessPartsQty.toLocaleString()} parts
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Above seasonal demand</div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-4">
            <div className="text-xs text-slate-400">Idle Cash Locked Up</div>
            <div className="text-xl font-bold text-[#F59E0B] mt-1">
              ৳{overbuyEval.capitalLockedBdt.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Frozen working capital</div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-4">
            <div className="text-xs text-slate-400">Est. Carrying / Waste Loss</div>
            <div className="text-xl font-bold text-[#EF4444] mt-1">
              ৳{overbuyEval.estimatedHoldingLossBdt.toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Storage & obsolescence drag</div>
          </div>
        </div>

        {overbuyEval.excessPartsQty > 0 && (
          <div className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-200">
              <TrendingUp className="h-4 w-4 text-[#F59E0B] shrink-0" />
              <span>
                Buying <strong>{plannedPartsInput.toLocaleString()}</strong> parts when seasonal
                demand is <strong>{expectedSalesInput.toLocaleString()}</strong> units leaves{" "}
                <strong>{overbuyEval.excessPartsQty.toLocaleString()}</strong> idle parts. Cap PO at{" "}
                <strong>{overbuyEval.optimalPartsOrder.toLocaleString()} parts</strong> to protect ৳
                {overbuyEval.capitalLockedBdt.toLocaleString("en-IN")}.
              </span>
            </div>
            <button
              onClick={() => setPlannedPartsInput(overbuyEval.optimalPartsOrder)}
              className="rounded-lg bg-[#00E5FF] px-3.5 py-2 text-xs font-semibold text-[#070B14] hover:bg-[#33ECFF] whitespace-nowrap shrink-0"
            >
              Apply Safe Limit ({overbuyEval.optimalPartsOrder.toLocaleString()})
            </button>
          </div>
        )}
      </div>

      {/* Facility Materials Procurement Table + Chart */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-[#00E5FF]" />
              <h2 className="font-display text-base font-semibold text-slate-100">
                Facility Materials &amp; Spare Parts Plan ({horizonMonths} Months)
              </h2>
            </div>
            <button
              onClick={() => setShowAddMat((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0D1422] px-2.5 py-1.5 text-[11px] font-medium text-[#00E5FF] hover:border-[#00E5FF]/50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Material / Part
            </button>
          </div>

          {showAddMat && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newMatName.trim()) return;
                const stock = Math.max(0, Number(newMatStock) || 0);
                const daily = Math.max(1, Number(newMatDaily) || 1);
                setCustomMaterials((prev) => [
                  ...prev,
                  {
                    id: `CUST-${Date.now()}`,
                    name: newMatName.trim(),
                    unit: newMatUnit.trim() || "units",
                    currentInventory: stock,
                    minStockLevel: Math.round(daily * 5),
                    reorderThreshold: Math.round(daily * 7),
                    dailyConsumption: daily,
                    incomingStock: 0,
                    incomingEtaDays: 5,
                  },
                ]);
                setNewMatName("");
                setShowAddMat(false);
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2 rounded-lg border border-[#00E5FF]/30 bg-[#0D1422] p-3 text-xs"
            >
              <input
                type="text"
                required
                placeholder="Material / Part name"
                value={newMatName}
                onChange={(e) => setNewMatName(e.target.value)}
                className="sm:col-span-2 rounded border border-slate-700 bg-[#111C2D] px-2.5 py-1.5 text-slate-100"
              />
              <input
                type="text"
                placeholder="Unit (kg, pcs)"
                value={newMatUnit}
                onChange={(e) => setNewMatUnit(e.target.value)}
                className="rounded border border-slate-700 bg-[#111C2D] px-2.5 py-1.5 text-slate-100"
              />
              <input
                type="number"
                min={0}
                placeholder="Stock"
                value={newMatStock}
                onChange={(e) => setNewMatStock(e.target.value)}
                className="rounded border border-slate-700 bg-[#111C2D] px-2.5 py-1.5 font-mono text-slate-100"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  placeholder="Daily use"
                  value={newMatDaily}
                  onChange={(e) => setNewMatDaily(e.target.value)}
                  className="w-full rounded border border-slate-700 bg-[#111C2D] px-2 py-1.5 font-mono text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded bg-[#00E5FF] px-3 py-1.5 font-semibold text-[#070B14] shrink-0"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Material / Part</th>
                  <th className="py-2 px-2 text-right font-medium">On Hand + In</th>
                  <th className="py-2 px-2 text-right font-medium">Season Need</th>
                  <th className="py-2 px-2 text-right font-medium">Safe Order</th>
                  <th className="py-2 pl-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {materialPlan.map((item) => (
                  <tr key={item.materialId} className="hover:bg-[#0D1422]/60">
                    <td className="py-2.5 pr-3 font-sans text-slate-100 font-medium">
                      {item.materialName}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-300">
                      {(item.currentStock + item.incomingStock).toLocaleString()} {item.unit}
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-300">
                      {(item.requiredForSeason + item.safetyBufferQty).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-[#00E5FF]">
                      {item.optimalPurchaseQty.toLocaleString()} {item.unit}
                    </td>
                    <td
                      className={`py-2.5 pl-2 text-right font-semibold ${
                        item.status === "Order Now"
                          ? "text-[#F59E0B]"
                          : item.status === "Overstocked"
                          ? "text-[#EF4444]"
                          : "text-[#22C55E]"
                      }`}
                    >
                      {item.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Stock vs. Seasonal Requirement
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={materialChartData}>
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={10} />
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
                <Bar dataKey="Available" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="SeasonalNeed" fill="#00E5FF" radius={[4, 4, 0, 0]} />
                <Bar dataKey="RecommendedBuy" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
