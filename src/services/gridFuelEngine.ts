import { FactoryEnvironment, MachineAsset, WeatherScenarioState } from "../types/industrial";

export type BangladeshUtilityZone =
  | "REB_PBS_GAZIPUR"
  | "REB_PBS_ASHULIA_SAVAR"
  | "DESCO_DHAKA_NORTH"
  | "DPDC_NARAYANGANJ"
  | "BPDB_CHATTOGRAM_EPZ"
  | "WZPDCL_KHULNA";

export interface GridZoneProfile {
  id: BangladeshUtilityZone;
  label: string;
  utilityProvider: string;
  baseSheddingProbPct: number;
  typicalOutageHrsPerDay: number;
  typicalCycleMinutes: number;
  feederPriority: "Standard 11kV Industrial" | "Semi-Express Feeder" | "Dedicated 33kV EPZ";
  peakWindowText: string;
}

export const BANGLADESH_GRID_ZONES: GridZoneProfile[] = [
  {
    id: "REB_PBS_GAZIPUR",
    label: "Gazipur / Sreepur / Konabari (REB PBS)",
    utilityProvider: "BREB / Gazipur PBS-1 & PBS-2",
    baseSheddingProbPct: 68,
    typicalOutageHrsPerDay: 3.5,
    typicalCycleMinutes: 90,
    feederPriority: "Standard 11kV Industrial",
    peakWindowText: "13:30–15:30 & 18:00–22:30",
  },
  {
    id: "REB_PBS_ASHULIA_SAVAR",
    label: "Savar / Ashulia / DEPZ Belt (REB PBS)",
    utilityProvider: "Dhaka PBS-1 (REB)",
    baseSheddingProbPct: 64,
    typicalOutageHrsPerDay: 3.0,
    typicalCycleMinutes: 85,
    feederPriority: "Semi-Express Feeder",
    peakWindowText: "14:00–16:00 & 18:30–22:00",
  },
  {
    id: "DPDC_NARAYANGANJ",
    label: "Narayanganj / Fatullah / BSCIC (DPDC)",
    utilityProvider: "DPDC Narayanganj Circle",
    baseSheddingProbPct: 54,
    typicalOutageHrsPerDay: 2.2,
    typicalCycleMinutes: 75,
    feederPriority: "Semi-Express Feeder",
    peakWindowText: "17:30–21:30",
  },
  {
    id: "DESCO_DHAKA_NORTH",
    label: "Dhaka Metro / Tongi / Uttara (DESCO)",
    utilityProvider: "DESCO North Grid",
    baseSheddingProbPct: 38,
    typicalOutageHrsPerDay: 1.5,
    typicalCycleMinutes: 60,
    feederPriority: "Semi-Express Feeder",
    peakWindowText: "19:00–21:30",
  },
  {
    id: "BPDB_CHATTOGRAM_EPZ",
    label: "Chattogram Port / CEPZ / Kalurghat (BPDB)",
    utilityProvider: "BPDB Southern Division",
    baseSheddingProbPct: 46,
    typicalOutageHrsPerDay: 2.0,
    typicalCycleMinutes: 70,
    feederPriority: "Dedicated 33kV EPZ",
    peakWindowText: "18:00–22:00",
  },
  {
    id: "WZPDCL_KHULNA",
    label: "Khulna / Jessore Industrial Belt (WZPDCL)",
    utilityProvider: "WZPDCL South-West Grid",
    baseSheddingProbPct: 62,
    typicalOutageHrsPerDay: 3.2,
    typicalCycleMinutes: 90,
    feederPriority: "Standard 11kV Industrial",
    peakWindowText: "13:00–15:30 & 18:00–22:30",
  },
];

export function detectZoneFromLocation(location: string): BangladeshUtilityZone {
  const l = location.toLowerCase();
  if (l.includes("gazipur") || l.includes("konabari") || l.includes("sreepur")) return "REB_PBS_GAZIPUR";
  if (l.includes("savar") || l.includes("ashulia")) return "REB_PBS_ASHULIA_SAVAR";
  if (l.includes("narayanganj") || l.includes("fatullah")) return "DPDC_NARAYANGANJ";
  if (l.includes("chattogram") || l.includes("chittagong") || l.includes("epz")) return "BPDB_CHATTOGRAM_EPZ";
  if (l.includes("khulna") || l.includes("jessore")) return "WZPDCL_KHULNA";
  return "DESCO_DHAKA_NORTH";
}

export interface GridPredictionInputs {
  zoneId: BangladeshUtilityZone;
  pgcbNationalDeficitMw: number; // e.g., 0 - 2400 MW national deficit
  gasSupplyConstraint: boolean; // low gas pressure reduces thermal plant generation
  feederType: "standard_11kv" | "express_33kv";
  simulatedGridOutage: boolean; // live current off test switch
  plannedWorkHoursToday: number; // e.g., 16 hrs
  availableFuelLiters: number; // e.g., 100 L
  dieselPriceBdtPerLiter: number; // e.g., 109 BDT/L
  generatorCapacityKw: number; // e.g., 220 kW (275 kVA)
  manualMachineModeOverrides: Record<string, "keep" | "shed">;
}

export interface GridLoadSheddingForecast {
  zone: GridZoneProfile;
  outageProbabilityPct: number;
  riskLevel: "Low" | "Moderate" | "High" | "Critical";
  willOutageHappenToday: boolean;
  predictedOutageHoursToday: number;
  gridStatusNow: "GRID LIVE" | "LOAD-SHEDDING ACTIVE";
  nextOutageWindow: string;
  estimatedGridReturnTime: string;
  expectedReturnMinutes: number;
  predictionSignals: Array<{
    factor: string;
    currentReading: string;
    impact: string;
    weightPct: number;
  }>;
}

export interface MachineFuelAllocationItem {
  machineId: string;
  name: string;
  zone: string;
  status: MachineAsset["status"];
  healthScore: number;
  powerKw: number;
  wasteKw: number;
  fuelLitersPerHour: number;
  recommendedAction: "KEEP ON (Essential)" | "TURN OFF (Save Jalani)" | "SAFETY HALTED";
  reason: string;
  isKeptOn: boolean;
}

export interface GeneratorFuelForecast {
  availableFuelLiters: number;
  outageHoursToCover: number;
  // Scenario A: All active machines running
  allLoadKw: number;
  allLitersPerHour: number;
  allFuelNeededLiters: number;
  allRuntimeHoursWithStock: number;
  allWorkCompletionPct: number;
  // Scenario B: Smart Jalani-Saver (Essential only, unnecessary turned OFF)
  essentialLoadKw: number;
  essentialLitersPerHour: number;
  essentialFuelNeededLiters: number;
  essentialRuntimeHoursWithStock: number;
  essentialWorkCompletionPct: number;
  // Savings & Deficit
  fuelSavedPerHourLiters: number;
  extraRuntimeHoursGained: number;
  shortfallOrSurplusLiters: number;
  additionalFuelNeededBdt: number;
  machineAllocations: MachineFuelAllocationItem[];
}

// Typical industrial diesel genset fuel curve:
// Base no-load consumption ~3.2 L/hr + 0.275 L per kWh generated
const SPECIFIC_DIESEL_L_PER_KWH = 0.275;
const GENSET_NO_LOAD_L_PER_HR = 3.2;

export function estimateDieselLitersPerHour(loadKw: number): number {
  if (loadKw <= 0) return 0;
  return Number((GENSET_NO_LOAD_L_PER_HR + loadKw * SPECIFIC_DIESEL_L_PER_KWH).toFixed(2));
}

export function predictBangladeshGridOutage(
  inputs: GridPredictionInputs,
  weather: WeatherScenarioState
): GridLoadSheddingForecast {
  const zone =
    BANGLADESH_GRID_ZONES.find((z) => z.id === inputs.zoneId) || BANGLADESH_GRID_ZONES[0];

  const tempC = weather.liveData?.current.temperatureC ?? 32;
  const rainMm = weather.liveData?.current.rainMm ?? 0;
  const windKmh = weather.liveData?.current.windKmh ?? 12;
  const hazard = weather.simulatedHazard;
  const hourNow = new Date().getHours();
  const isEveningPeak = hourNow >= 17 && hourNow <= 23;
  const isAfternoonPeak = hourNow >= 12 && hourNow < 17;

  // Compute probability from 6 grounded physical & grid factors
  let prob = zone.baseSheddingProbPct;

  // 1. Ambient temperature drives cooling/AC grid load across Bangladesh
  const tempImpact = tempC >= 36 ? 18 : tempC >= 33 ? 12 : tempC >= 29 ? 5 : -8;
  prob += tempImpact;

  // 2. PGCB national generation-vs-demand deficit (MW)
  const deficitImpact = Math.round((inputs.pgcbNationalDeficitMw / 2400) * 24 - 6);
  prob += deficitImpact;

  // 3. Weather / storm feeder trip probability
  const stormTripRisk =
    hazard === "Flood Scenario" || hazard === "Heavy Rainfall"
      ? 16
      : rainMm >= 8 || windKmh >= 35
      ? 12
      : 0;
  prob += stormTripRisk;

  // 4. Time-of-day evening peak load + gas pressure constraint
  if (inputs.gasSupplyConstraint) prob += 9;
  if (isEveningPeak) prob += 8;
  else if (isAfternoonPeak) prob += 4;

  // 5. Express 33kV industrial feeder protection reduces scheduled load-shedding substantially
  if (inputs.feederType === "express_33kv") prob -= 28;

  const outageProbabilityPct = Math.max(8, Math.min(97, Math.round(prob)));
  const riskLevel: GridLoadSheddingForecast["riskLevel"] =
    outageProbabilityPct >= 78
      ? "Critical"
      : outageProbabilityPct >= 58
      ? "High"
      : outageProbabilityPct >= 35
      ? "Moderate"
      : "Low";

  const willOutageHappenToday = inputs.simulatedGridOutage || outageProbabilityPct >= 50;

  const predictedOutageHoursToday = Number(
    (
      (inputs.feederType === "express_33kv"
        ? zone.typicalOutageHrsPerDay * 0.45
        : zone.typicalOutageHrsPerDay) *
        (0.65 + outageProbabilityPct / 130) +
      (stormTripRisk > 0 ? 1.0 : 0)
    ).toFixed(1)
  );

  // Estimate expected restoration time based on cycle duration & severity
  const expectedReturnMinutes = inputs.simulatedGridOutage
    ? Math.round(zone.typicalCycleMinutes * (stormTripRisk > 0 ? 1.35 : 0.95))
    : zone.typicalCycleMinutes;

  const returnDate = new Date(Date.now() + expectedReturnMinutes * 60_000);
  const estimatedGridReturnTime = returnDate.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const nextOutageWindow = inputs.simulatedGridOutage
    ? `Active Now · Est. Grid Restore ~${estimatedGridReturnTime} (~${(
        expectedReturnMinutes / 60
      ).toFixed(1)} hrs left)`
    : willOutageHappenToday
    ? `${zone.peakWindowText} (~${zone.typicalCycleMinutes} min per rotation)`
    : "Low chance today (Standby only during 19:00–21:00 peak)";

  const predictionSignals = [
    {
      factor: "1. Utility & Feeder Tier",
      currentReading: `${zone.utilityProvider} (${
        inputs.feederType === "express_33kv" ? "33kV Express" : "11kV Standard"
      })`,
      impact:
        inputs.feederType === "express_33kv"
          ? "-28% lower forced shedding"
          : `+${zone.baseSheddingProbPct}% base zone rotation`,
      weightPct: 26,
    },
    {
      factor: "2. PGCB National Demand–Supply Gap",
      currentReading: `${inputs.pgcbNationalDeficitMw.toLocaleString()} MW deficit`,
      impact:
        inputs.pgcbNationalDeficitMw >= 1200
          ? "Severe feeder rotation expected"
          : inputs.pgcbNationalDeficitMw >= 600
          ? "Moderate evening rationing"
          : "Grid reserve margin adequate",
      weightPct: 24,
    },
    {
      factor: "3. Open-Meteo Temperature & Cooling Surge",
      currentReading: `${tempC.toFixed(1)}°C (${weather.liveData?.location || "Plant Zone"})`,
      impact:
        tempC >= 33
          ? "High heat drives national AC & cooling spike"
          : "Moderate thermal grid demand",
      weightPct: 18,
    },
    {
      factor: "4. Storm / Rain Feeder Trip Risk",
      currentReading:
        hazard !== "None"
          ? hazard
          : `${rainMm.toFixed(1)} mm rain · ${windKmh.toFixed(0)} km/h wind`,
      impact:
        stormTripRisk > 0
          ? "High risk of overhead line fault & repair delay"
          : "Overhead distribution lines stable",
      weightPct: 14,
    },
    {
      factor: "5. Gas Pressure & Evening Peak (17:00–23:00)",
      currentReading: `${inputs.gasSupplyConstraint ? "Low gas pressure" : "Normal gas"} · ${
        isEveningPeak ? "Evening Peak Active" : isAfternoonPeak ? "Afternoon Peak" : "Off-Peak"
      }`,
      impact: inputs.gasSupplyConstraint
        ? "+9% shedding probability due to derated gas turbines"
        : "Standard peak cycle weighting",
      weightPct: 18,
    },
  ];

  return {
    zone,
    outageProbabilityPct,
    riskLevel,
    willOutageHappenToday,
    predictedOutageHoursToday,
    gridStatusNow: inputs.simulatedGridOutage ? "LOAD-SHEDDING ACTIVE" : "GRID LIVE",
    nextOutageWindow,
    estimatedGridReturnTime,
    expectedReturnMinutes,
    predictionSignals,
  };
}

function classifyMachineForFuelSaver(
  machine: MachineAsset,
  allMachines: MachineAsset[]
): { recommendKeepOn: boolean; reason: string } {
  if (machine.status === "Safety Halted" || machine.safetyInterlock?.tripped) {
    return {
      recommendKeepOn: false,
      reason: "Safety Interlock halted (0 kW) — keep OFF until physical clearance.",
    };
  }

  // Non-essential / deferrable load categories when running on backup diesel fuel:
  // 1) Packaging & Logistics conveyors can buffer semi-finished batches until grid returns
  if (machine.zone === "Packaging & Logistics" || machine.visualKind === "conveyor") {
    return {
      recommendKeepOn: false,
      reason: "Deferrable packaging/conveyor stage — pause & buffer goods to save diesel.",
    };
  }

  // 2) Secondary / high-waste warning/critical motors that burn excess friction kW while a healthy peer exists
  const overloadRatio = machine.powerKw / Math.max(1, machine.thresholds.powerNominal);
  const isCriticalDegraded = machine.status === "Critical" && allMachines.length > 3;
  if (isCriticalDegraded) {
    return {
      recommendKeepOn: false,
      reason: `High friction waste (${machine.powerKw.toFixed(1)} kW, Critical health ${machine.prediction.healthScore}%) — pause on genset to save fuel & prevent burnout.`,
    };
  }

  if (machine.zone === "Utilities" && overloadRatio > 1.15) {
    return {
      recommendKeepOn: false,
      reason: "Heavy auxiliary utility load (>115% nominal) — throttle or shed on backup power.",
    };
  }

  if (machine.visualKind === "generator") {
    return {
      recommendKeepOn: false,
      reason: "Standby power unit itself (supplying backup bus, not consuming line load).",
    };
  }

  // Keep core Production Floor & essential thermal/utility process drives running
  return {
    recommendKeepOn: true,
    reason:
      machine.zone === "Production Floor"
        ? "Core revenue production line — keep running so factory output never stops."
        : "Essential process support (boiler/chiller/pressure) needed for active line.",
  };
}

export function calculateGeneratorFuelPlan(
  factory: FactoryEnvironment,
  inputs: GridPredictionInputs,
  gridForecast: GridLoadSheddingForecast
): GeneratorFuelForecast {
  const outageHoursToCover = inputs.simulatedGridOutage
    ? Math.max(gridForecast.predictedOutageHoursToday, Number((gridForecast.expectedReturnMinutes / 60).toFixed(1)))
    : Math.max(0.5, gridForecast.predictedOutageHoursToday);

  const machineAllocations: MachineFuelAllocationItem[] = factory.machines.map((m) => {
    const isHalted = m.status === "Safety Halted" || Boolean(m.safetyInterlock?.tripped);
    const activeKw = isHalted ? 0 : Math.max(0, Number(m.powerKw.toFixed(1)));
    const wasteKw = isHalted
      ? 0
      : Number(Math.max(0, m.powerKw - m.thresholds.powerNominal).toFixed(1));
    const { recommendKeepOn, reason } = classifyMachineForFuelSaver(m, factory.machines);

    const override = inputs.manualMachineModeOverrides[m.id];
    const isKeptOn = isHalted
      ? false
      : override
      ? override === "keep"
      : recommendKeepOn;

    const recommendedAction: MachineFuelAllocationItem["recommendedAction"] = isHalted
      ? "SAFETY HALTED"
      : recommendKeepOn
      ? "KEEP ON (Essential)"
      : "TURN OFF (Save Jalani)";

    const perMachineFuelShare = Number((activeKw * SPECIFIC_DIESEL_L_PER_KWH).toFixed(2));

    return {
      machineId: m.id,
      name: m.name,
      zone: m.zone,
      status: m.status,
      healthScore: m.prediction.healthScore,
      powerKw: activeKw,
      wasteKw,
      fuelLitersPerHour: perMachineFuelShare,
      recommendedAction,
      reason,
      isKeptOn,
    };
  });

  const allLoadKw = Number(
    machineAllocations
      .filter((m) => m.status !== "Safety Halted")
      .reduce((s, m) => s + m.powerKw, 0)
      .toFixed(1)
  );
  const essentialLoadKw = Number(
    machineAllocations
      .filter((m) => m.isKeptOn)
      .reduce((s, m) => s + m.powerKw, 0)
      .toFixed(1)
  );

  const allLitersPerHour = estimateDieselLitersPerHour(allLoadKw);
  const essentialLitersPerHour = estimateDieselLitersPerHour(essentialLoadKw);

  const allFuelNeededLiters = Number((allLitersPerHour * outageHoursToCover).toFixed(1));
  const essentialFuelNeededLiters = Number((essentialLitersPerHour * outageHoursToCover).toFixed(1));

  const avail = Math.max(0, inputs.availableFuelLiters);
  const allRuntimeHoursWithStock =
    allLitersPerHour > 0 ? Number((avail / allLitersPerHour).toFixed(2)) : 0;
  const essentialRuntimeHoursWithStock =
    essentialLitersPerHour > 0 ? Number((avail / essentialLitersPerHour).toFixed(2)) : outageHoursToCover;

  // Estimate percentage of today's planned production work completed during outage
  const gridAvailableHours = Math.max(0, inputs.plannedWorkHoursToday - outageHoursToCover);
  const allOutageCoveredHrs = Math.min(outageHoursToCover, allRuntimeHoursWithStock);
  const essentialOutageCoveredHrs = Math.min(outageHoursToCover, essentialRuntimeHoursWithStock);

  // Essential mode runs core revenue machines (~88% throughput of core output while saving fuel)
  const essentialThroughputFactor = allLoadKw > 0 ? Math.min(0.95, 0.48 + (essentialLoadKw / allLoadKw) * 0.52) : 1;

  const allWorkCompletionPct = Math.min(
    100,
    Math.round(((gridAvailableHours + allOutageCoveredHrs) / Math.max(1, inputs.plannedWorkHoursToday)) * 100)
  );
  const essentialWorkCompletionPct = Math.min(
    100,
    Math.round(
      ((gridAvailableHours + essentialOutageCoveredHrs * essentialThroughputFactor) /
        Math.max(1, inputs.plannedWorkHoursToday)) *
        100
    )
  );

  const fuelSavedPerHourLiters = Number(Math.max(0, allLitersPerHour - essentialLitersPerHour).toFixed(2));
  const extraRuntimeHoursGained = Number(
    Math.max(0, essentialRuntimeHoursWithStock - allRuntimeHoursWithStock).toFixed(2)
  );
  const shortfallOrSurplusLiters = Number((avail - essentialFuelNeededLiters).toFixed(1));
  const additionalFuelNeededBdt =
    shortfallOrSurplusLiters < 0
      ? Math.round(Math.abs(shortfallOrSurplusLiters) * inputs.dieselPriceBdtPerLiter)
      : 0;

  return {
    availableFuelLiters: avail,
    outageHoursToCover,
    allLoadKw,
    allLitersPerHour,
    allFuelNeededLiters,
    allRuntimeHoursWithStock,
    allWorkCompletionPct,
    essentialLoadKw,
    essentialLitersPerHour,
    essentialFuelNeededLiters,
    essentialRuntimeHoursWithStock,
    essentialWorkCompletionPct,
    fuelSavedPerHourLiters,
    extraRuntimeHoursGained,
    shortfallOrSurplusLiters,
    additionalFuelNeededBdt,
    machineAllocations,
  };
}
