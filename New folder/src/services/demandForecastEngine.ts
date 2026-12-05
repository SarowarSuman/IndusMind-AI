import { IndustryPreset, RawMaterial } from "../types/industrial";

export interface MonthlySalesRecord {
  monthIndex: number; // 0..11
  monthLabel: string;
  year: number;
  unitsSold: number;
  isForecast?: boolean;
  lowerBound?: number;
  upperBound?: number;
  seasonalFactor: number;
  seasonTag: string;
}

export interface BacktestMonthRow {
  monthLabel: string;
  actualUnits: number;
  predictedUnits: number;
  errorPct: number;
}

export interface BacktestResult {
  accuracyPct: number;
  mapePct: number;
  sampleMonths: number;
  rows: BacktestMonthRow[];
}

export interface ProcurementPlanItem {
  materialId: string;
  materialName: string;
  unit: string;
  currentStock: number;
  incomingStock: number;
  requiredForSeason: number;
  safetyBufferQty: number;
  optimalPurchaseQty: number;
  status: "Optimal" | "Order Now" | "Overstocked";
  estimatedCostBdt: number;
}

export interface OverbuyEvaluation {
  expectedProductSales: number;
  plannedPartsOrder: number;
  partsPerProduct: number;
  unitPartCostBdt: number;
  optimalPartsOrder: number;
  excessPartsQty: number;
  capitalLockedBdt: number;
  estimatedHoldingLossBdt: number;
  verdict: "Safe" | "Moderate Overstock" | "High Deadstock Loss Risk";
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// Market-researched 12-month seasonal multipliers (Jan..Dec) across all 20 industrial sectors
export function getIndustrySeasonalMultipliers(industryId: string): {
  multipliers: number[];
  tags: string[];
  driverNote: string;
} {
  switch (industryId) {
    case "garments":
      return {
        multipliers: [0.9, 0.96, 1.14, 1.08, 0.88, 0.84, 1.08, 1.18, 1.24, 1.34, 1.32, 1.04],
        tags: [
          "Post-Holiday Calm",
          "Spring Dispatch",
          "Pre-Eid Rush",
          "Spring/Summer Close",
          "Mid-Year Slowdown",
          "Post-Eid Factory Gap",
          "US Autumn Ramp",
          "EU/US Winter Build",
          "Autumn Peak Build",
          "Peak Export Crunch",
          "Peak Winter Ship",
          "Year-End Close",
        ],
        driverNote:
          "Domestic Eid clothes are manufactured 1–2 months BEFORE Eid (Feb–Mar peak); June is an off-peak factory gap between Spring & Winter export buyers plus Eid factory closures, while Oct–Nov is peak EU/US Winter export.",
      };

    case "textiles":
      return {
        multipliers: [0.92, 1.02, 1.12, 1.04, 0.86, 0.94, 1.16, 1.26, 1.32, 1.24, 1.1, 0.98],
        tags: [
          "Winter Loom Run",
          "Spring Yarn Prep",
          "Eid Fabric Surge",
          "Summer Weave",
          "Monsoon Prep Dip",
          "Autumn Dye Ramp",
          "US Fabric Lead",
          "Peak Dyeing Load",
          "Peak Knit & Weave",
          "Late Export Batch",
          "Winter Taper",
          "Year-End Stock",
        ],
        driverNote:
          "Upstream fabric & dyeing demand leads RMG assembly by ~4–6 weeks, peaking Aug–Oct ahead of Autumn/Winter garment exports.",
      };

    case "pharma":
      return {
        multipliers: [1.14, 0.98, 0.92, 0.86, 0.88, 1.02, 1.16, 1.26, 1.32, 1.24, 1.1, 1.18],
        tags: [
          "Winter Flu Wave",
          "Late Winter",
          "Spring Baseline",
          "Dry Off-Peak",
          "Pre-Monsoon Low",
          "Monsoon Onset",
          "Waterborne Rise",
          "Dengue Surge",
          "Peak Epidemic Load",
          "Post-Monsoon High",
          "Cold Transition",
          "Respiratory Peak",
        ],
        driverNote:
          "Driven by dual epidemiological peaks: Monsoon Dengue & waterborne illness surge (Aug–Oct) and Winter respiratory wave (Dec–Jan), with lowest demand in Apr–May.",
      };

    case "food":
      return {
        multipliers: [0.84, 0.92, 1.16, 1.28, 1.32, 1.14, 0.98, 0.96, 1.02, 1.08, 1.04, 0.9],
        tags: [
          "Winter Baseline",
          "Pre-Festival Stock",
          "Festival & Heat",
          "Summer Beverage Peak",
          "Peak Heat Demand",
          "Monsoon Slow",
          "Mid-Monsoon",
          "Steady Retail",
          "Autumn Retail",
          "Festive Snacks",
          "Cool Transition",
          "Winter Dip",
        ],
        driverNote:
          "Packaged beverages, dairy, and snacks surge 25–32% during hot summer months (Apr–May) and pre-festival retail stocking.",
      };

    case "cement":
      return {
        multipliers: [1.3, 1.28, 1.22, 1.05, 0.88, 0.72, 0.66, 0.72, 0.86, 1.04, 1.18, 1.26],
        tags: [
          "Dry Casting Peak",
          "Peak Infra Build",
          "Pre-Rain Pour",
          "Warm Taper",
          "Storm Slowdown",
          "Monsoon Pause",
          "Monsoon Trough",
          "Flood Slowdown",
          "Post-Rain Resume",
          "ADP Fund Release",
          "Dry Ramp-Up",
          "Year-End ADP Peak",
        ],
        driverNote:
          "Construction & Govt ADP projects drive peak cement pouring in dry winter months (Dec–Mar); heavy monsoon rains drop outdoor casting 30–35% in Jun–Aug.",
      };

    case "steel":
      return {
        multipliers: [1.26, 1.3, 1.24, 1.06, 0.9, 0.74, 0.68, 0.74, 0.88, 1.08, 1.2, 1.24],
        tags: [
          "Winter Rebar Peak",
          "Peak Infra Steel",
          "Dry Construction",
          "Pre-Storm Taper",
          "Early Rain Dip",
          "Monsoon Slowdown",
          "Monsoon Trough",
          "Barge Delay Dip",
          "Post-Rain Recovery",
          "Q4 Project Push",
          "Dry Season Surge",
          "ADP Execution Peak",
        ],
        driverNote:
          "Rebar & billet demand tracks dry-season civil construction and ADP disbursements (Jan–Mar), softening sharply during Jun–Aug monsoon.",
      };

    case "mining":
      return {
        multipliers: [1.28, 1.32, 1.22, 1.02, 0.82, 0.64, 0.6, 0.68, 0.84, 1.06, 1.2, 1.26],
        tags: [
          "Dry Quarry Peak",
          "Peak Extraction",
          "Pre-Monsoon Haul",
          "Heat Taper",
          "Storm Risk",
          "Pit Flooding Dip",
          "Monsoon Shutdown",
          "Waterlogged Low",
          "Dewatering Resume",
          "Dry Recovery",
          "Crusher Peak",
          "Winter Extraction",
        ],
        driverNote:
          "Open-pit stone/aggregate extraction peaks in dry months (Jan–Feb) and drops steeply during Jun–Aug pit flooding and river haulage halts.",
      };

    case "automotive":
      return {
        multipliers: [0.96, 1.02, 1.18, 1.12, 0.94, 0.86, 0.84, 0.9, 1.04, 1.16, 1.22, 1.26],
        tags: [
          "New Year Fleet",
          "Q1 Commercial",
          "Pre-Eid Mobility",
          "Spring Delivery",
          "Mid-Year Calm",
          "Monsoon Slow",
          "Monsoon Off-Peak",
          "Post-Rain Prep",
          "Q3 Fleet Orders",
          "Festive Auto Surge",
          "Year-End Promo",
          "Peak Registration",
        ],
        driverNote:
          "Commercial & two-wheeler assembly peaks during pre-Eid mobility demand (Mar–Apr) and Q4 fleet/year-end registrations (Nov–Dec).",
      };

    case "electronics":
      return {
        multipliers: [0.9, 0.94, 1.1, 1.18, 1.16, 0.92, 0.86, 0.9, 1.06, 1.22, 1.28, 1.18],
        tags: [
          "Post-Holiday Calm",
          "Spring Stock",
          "AC/Fan Summer Prep",
          "Peak Cooling Tech",
          "Hot Appliance Run",
          "Monsoon Retail Dip",
          "Off-Peak Lull",
          "Pre-Festive Build",
          "Autumn Launches",
          "Festive Tech Peak",
          "Peak Q4 Electronics",
          "Year-End Clearance",
        ],
        driverNote:
          "Consumer appliances (AC/refrigerators) surge Mar–May while overall electronics/PCB assembly peaks Oct–Nov for festive & Q4 demand.",
      };

    case "plastics":
      return {
        multipliers: [0.9, 0.98, 1.18, 1.24, 1.16, 0.92, 0.86, 0.94, 1.1, 1.22, 1.2, 1.02],
        tags: [
          "Winter Baseline",
          "Crate Prep",
          "Harvest Packaging",
          "Peak Beverage/Crate",
          "Boro Sack Peak",
          "Monsoon Dip",
          "Off-Peak Low",
          "RMG Poly Ramp",
          "Export Pack Build",
          "Peak Export Cartons",
          "Winter Pack High",
          "Year-End Close",
        ],
        driverNote:
          "Dual peaks: Mar–May agro/potato crates & beverage bottles, plus Sep–Nov RMG export polybags and master cartons.",
      };

    case "chemicals":
      return {
        multipliers: [1.08, 1.04, 1.02, 0.96, 0.88, 0.92, 1.12, 1.22, 1.26, 1.2, 1.1, 1.04],
        tags: [
          "Boro Fertilizer",
          "Late Rabi Chem",
          "Spring Process",
          "Dry Baseline",
          "Pre-Monsoon Dip",
          "Early Dye Ramp",
          "Textile Chem Rise",
          "Peak Dye Auxiliaries",
          "Peak Industrial Chem",
          "Autumn Processing",
          "Aman/Winter Chem",
          "Year-End Steady",
        ],
        driverNote:
          "Industrial chemical demand tracks textile wet-processing surges (Jul–Oct) alongside winter/Boro agro-chemical replenishment.",
      };

    case "power":
      return {
        multipliers: [0.8, 0.86, 1.04, 1.22, 1.32, 1.28, 1.2, 1.22, 1.16, 1.0, 0.86, 0.82],
        tags: [
          "Winter Grid Low",
          "Cool Transition",
          "Irrigation Start",
          "Summer Grid Surge",
          "Peak Cooling & Boro",
          "Peak Heat Load",
          "Humid Monsoon Load",
          "Late Summer High",
          "Humid Industrial",
          "Autumn Relief",
          "Mild Grid",
          "Winter Trough",
        ],
        driverNote:
          "Bangladesh grid & captive power demand spikes 30%+ in Apr–Aug due to summer cooling loads and Boro irrigation pumping, dipping in Dec–Jan.",
      };

    case "agriculture":
      return {
        multipliers: [1.06, 1.02, 1.1, 1.26, 1.3, 0.9, 0.8, 0.86, 0.96, 1.08, 1.24, 1.22],
        tags: [
          "Winter Rabi",
          "Potato Harvest",
          "Pre-Boro Prep",
          "Boro Harvest Surge",
          "Peak Boro Milling",
          "Monsoon Pause",
          "Flood Trough",
          "Aman Planting",
          "Pre-Harvest Calm",
          "Early Aman",
          "Peak Aman Harvest",
          "Aman Milling High",
        ],
        driverNote:
          "Aligned with Bangladesh's two major crop harvests: Boro rice/agro surge (Apr–May) and Aman harvest (Nov–Dec), with monsoon flood trough in Jul.",
      };

    case "cold-storage":
      return {
        multipliers: [0.8, 0.88, 1.14, 1.2, 1.12, 1.06, 1.08, 1.18, 1.26, 1.28, 1.14, 0.86],
        tags: [
          "Post-Clearance Low",
          "Early Potato In",
          "Cold Intake Surge",
          "Full Chamber Load",
          "Peak Heat Cooling",
          "Mid-Storage Hold",
          "Humid Compressor",
          "Lean Release Start",
          "Peak Release Cycle",
          "Peak Lean Demand",
          "Clearance Rush",
          "Chamber Defrost",
        ],
        driverNote:
          "Chambers load heavily post-potato harvest (Mar–Apr) and earn peak release turnover during lean market months (Aug–Oct) before Dec–Jan clearance.",
      };

    case "logistics":
      return {
        multipliers: [0.94, 0.98, 1.12, 1.08, 0.92, 0.84, 0.88, 1.04, 1.2, 1.3, 1.28, 1.08],
        tags: [
          "Post-Peak Calm",
          "Q1 Freight",
          "Pre-Eid Freight",
          "Spring Port",
          "Storm Caution",
          "Monsoon Slowdown",
          "Flood Routing",
          "Export Freight Ramp",
          "Port Peak Build",
          "Peak Port & Fleet",
          "Holiday Dispatch",
          "Year-End Freight",
        ],
        driverNote:
          "Freight & port container throughput mirrors RMG export crunch (Sep–Nov) and pre-Eid domestic distribution, slowed by Jun–Jul monsoon weather.",
      };

    case "shipbuilding":
      return {
        multipliers: [1.24, 1.28, 1.2, 1.04, 0.86, 0.72, 0.68, 0.74, 0.9, 1.08, 1.2, 1.26],
        tags: [
          "Calm River Drydock",
          "Peak Hull Launch",
          "Pre-Squall Finish",
          "Kalboishakhi Caution",
          "Storm Delay",
          "Monsoon River Swell",
          "Monsoon Off-Peak",
          "Tidal Slowdown",
          "Post-Monsoon Dock",
          "Dry Welding Ramp",
          "Winter Slipway Peak",
          "Dry Dock Peak",
        ],
        driverNote:
          "Drydock hull welding, painting, and river sea-trials peak in calm dry winter rivers (Dec–Mar) and slow during Jun–Aug monsoon swells.",
      };

    case "paper":
      return {
        multipliers: [1.22, 1.06, 0.98, 0.94, 0.88, 0.8, 0.82, 0.92, 1.04, 1.16, 1.28, 1.32],
        tags: [
          "Textbook Delivery",
          "Q1 Commercial",
          "Office Stationary",
          "Spring Print",
          "Mid-Year Calm",
          "Humidity Slowdown",
          "Monsoon Off-Peak",
          "Packaging Paper",
          "Q3 Corrugated",
          "Pre-Textbook Mill",
          "Peak NCTB/Book Run",
          "Peak Academic Print",
        ],
        driverNote:
          "Academic textbook/notebook printing surges Nov–Jan ahead of January school openings, alongside Q4 corrugated packaging demand.",
      };

    case "water":
      return {
        multipliers: [0.92, 1.02, 1.2, 1.3, 1.28, 1.08, 0.88, 0.84, 0.9, 0.98, 0.96, 0.9],
        tags: [
          "Cool Baseline",
          "Dry Salinity Rise",
          "Peak Pre-Monsoon",
          "Peak Dry Treatment",
          "Heatwave Supply",
          "Monsoon Dilution",
          "Surface Recharge",
          "Monsoon Off-Peak",
          "Post-Flood Filter",
          "Autumn Utility",
          "Steady Municipal",
          "Winter Low",
        ],
        driverNote:
          "Industrial RO/utility & cooling makeup water demand peaks in hot dry months (Mar–May) when groundwater salinity rises.",
      };

    case "light-eng":
      return {
        multipliers: [1.18, 1.24, 1.16, 1.04, 0.9, 0.78, 0.76, 0.86, 0.98, 1.1, 1.2, 1.22],
        tags: [
          "Agro-Spare Peak",
          "Peak CNC/Foundry",
          "Pre-Boro Parts",
          "Pump Repair Run",
          "Heat Slowdown",
          "Monsoon Workshop Dip",
          "Off-Peak Trough",
          "Autumn Tooling",
          "Factory Overhaul",
          "Q4 Spares",
          "Dry Mill Overhaul",
          "Winter Fabrication",
        ],
        driverNote:
          "Dholaikhal/Bogra SME foundries and spare-parts workshops peak Nov–Feb for dry-season irrigation pumps, transport, and factory overhauls.",
      };

    default:
      return {
        multipliers: [0.96, 1.04, 1.14, 1.12, 0.98, 0.86, 0.84, 0.92, 1.08, 1.2, 1.22, 1.08],
        tags: [
          "Q1 Baseline",
          "Spring Ramp",
          "Festival Demand",
          "Spring Peak",
          "Mid-Season",
          "Monsoon Dip",
          "Monsoon Trough",
          "Recovery",
          "Autumn Ramp",
          "Q4 Peak",
          "Peak Fulfillment",
          "Year-End Close",
        ],
        driverNote:
          "Balanced industrial seasonality factoring spring festival orders, Jul monsoon logistics dip, and Oct–Nov Q4 peak fulfillment.",
      };
  }
}

export function getSectorGuardrailPreset(industry: IndustryPreset): {
  expectedSales: number;
  plannedParts: number;
  partsPerUnit: number;
  unitCostBdt: number;
} {
  const batchUnits = Math.max(100, Math.round(industry.dailyTarget * 0.25));
  const costMap: Record<string, { partsPerUnit: number; unitCostBdt: number; overbuyFactor: number }> = {
    garments: { partsPerUnit: 2, unitCostBdt: 380, overbuyFactor: 1.85 },
    textiles: { partsPerUnit: 1, unitCostBdt: 620, overbuyFactor: 1.65 },
    pharma: { partsPerUnit: 4, unitCostBdt: 145, overbuyFactor: 1.55 },
    food: { partsPerUnit: 2, unitCostBdt: 210, overbuyFactor: 1.75 },
    cement: { partsPerUnit: 1, unitCostBdt: 520, overbuyFactor: 1.9 },
    steel: { partsPerUnit: 1, unitCostBdt: 1250, overbuyFactor: 1.7 },
    automotive: { partsPerUnit: 6, unitCostBdt: 890, overbuyFactor: 2.1 },
    electronics: { partsPerUnit: 5, unitCostBdt: 460, overbuyFactor: 2.0 },
    plastics: { partsPerUnit: 1, unitCostBdt: 290, overbuyFactor: 1.6 },
    chemicals: { partsPerUnit: 2, unitCostBdt: 740, overbuyFactor: 1.5 },
    power: { partsPerUnit: 1, unitCostBdt: 1650, overbuyFactor: 1.45 },
    agriculture: { partsPerUnit: 1, unitCostBdt: 195, overbuyFactor: 1.8 },
    "cold-storage": { partsPerUnit: 1, unitCostBdt: 480, overbuyFactor: 1.65 },
    logistics: { partsPerUnit: 2, unitCostBdt: 340, overbuyFactor: 1.55 },
    shipbuilding: { partsPerUnit: 8, unitCostBdt: 1850, overbuyFactor: 1.75 },
    paper: { partsPerUnit: 1, unitCostBdt: 410, overbuyFactor: 1.7 },
    water: { partsPerUnit: 2, unitCostBdt: 530, overbuyFactor: 1.4 },
    "light-eng": { partsPerUnit: 3, unitCostBdt: 450, overbuyFactor: 1.95 },
  };
  const cfg = costMap[industry.id] ?? { partsPerUnit: 2, unitCostBdt: 450, overbuyFactor: 1.75 };
  const plannedParts = Math.round(batchUnits * cfg.partsPerUnit * cfg.overbuyFactor);
  return {
    expectedSales: batchUnits,
    plannedParts,
    partsPerUnit: cfg.partsPerUnit,
    unitCostBdt: cfg.unitCostBdt,
  };
}

export function generateBaselineSalesHistory(
  industry: IndustryPreset,
  years = 2
): MonthlySalesRecord[] {
  const { multipliers, tags } = getIndustrySeasonalMultipliers(industry.id);
  const monthlyBase = Math.max(100, industry.dailyTarget * 24);
  const currentYear = new Date().getFullYear();
  const records: MonthlySalesRecord[] = [];

  for (let yOffset = years; yOffset >= 1; yOffset--) {
    const year = currentYear - yOffset;
    const growthBias = yOffset === 2 ? 0.91 : 0.97;
    for (let m = 0; m < 12; m++) {
      const wave = 1 + Math.sin((m + yOffset * 5) * 1.3) * 0.04;
      const units = Math.round(monthlyBase * growthBias * multipliers[m] * wave);
      records.push({
        monthIndex: m,
        monthLabel: `${MONTH_NAMES[m]} ${String(year).slice(-2)}`,
        year,
        unitsSold: units,
        isForecast: false,
        seasonalFactor: multipliers[m],
        seasonTag: tags[m],
      });
    }
  }
  return records;
}

export function parseSalesCsv(csvText: string): {
  records: MonthlySalesRecord[];
  error?: string;
} {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 4) {
    return {
      records: [],
      error: "CSV must include a header plus at least 3 monthly sales rows (e.g., 2025-01,185000).",
    };
  }

  const parsed: MonthlySalesRecord[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    if (i === 0 && isNaN(Number(cols[1]))) {
      continue; // skip header row
    }
    const period = cols[0] || "";
    const units = Number(cols[1]);
    if (!period || Number.isNaN(units) || units < 0) continue;

    let monthIndex = (parsed.length) % 12;
    let year = new Date().getFullYear() - 1;

    const ymMatch = period.match(/^(\d{4})[-/](\d{1,2})/);
    if (ymMatch) {
      year = Number(ymMatch[1]);
      monthIndex = Math.max(0, Math.min(11, Number(ymMatch[2]) - 1));
    } else {
      const mIdx = MONTH_NAMES.findIndex((m) =>
        period.toLowerCase().includes(m.toLowerCase())
      );
      if (mIdx >= 0) monthIndex = mIdx;
      const yMatch = period.match(/20\d{2}/);
      if (yMatch) year = Number(yMatch[0]);
    }

    parsed.push({
      monthIndex,
      monthLabel: `${MONTH_NAMES[monthIndex]} ${String(year).slice(-2)}`,
      year,
      unitsSold: Math.round(units),
      isForecast: false,
      seasonalFactor: 1,
      seasonTag: "Historical CSV",
    });
  }

  if (parsed.length < 3) {
    return {
      records: [],
      error: "Could not read at least 3 valid numeric rows. Expected columns: month,units_sold",
    };
  }

  // Normalize seasonal factors relative to mean
  const mean = parsed.reduce((s, r) => s + r.unitsSold, 0) / Math.max(1, parsed.length);
  return {
    records: parsed.map((r) => ({
      ...r,
      seasonalFactor: Number((r.unitsSold / Math.max(1, mean)).toFixed(2)),
    })),
  };
}

export function computeSeasonalForecast(
  history: MonthlySalesRecord[],
  industry: IndustryPreset,
  options: {
    horizonMonths: 3 | 6 | 12;
    marketShiftPct: number; // -30..+40% manual demand pulse / campaign / festival boost
    safetyBufferPct: number; // 5..30%
  }
): {
  forecastSeries: MonthlySalesRecord[];
  peakMonth: MonthlySalesRecord;
  lowMonth: MonthlySalesRecord;
  totalExpectedUnits: number;
  avgMonthlyUnits: number;
  yoyGrowthPct: number;
} {
  const { multipliers, tags } = getIndustrySeasonalMultipliers(industry.id);
  const recent12 = history.slice(-12);
  const earlier12 = history.length >= 24 ? history.slice(-24, -12) : recent12;

  const recentAvg =
    recent12.reduce((s, r) => s + r.unitsSold, 0) / Math.max(1, recent12.length);
  const earlierAvg =
    earlier12.reduce((s, r) => s + r.unitsSold, 0) / Math.max(1, earlier12.length);
  const rawGrowth = history.length >= 18 ? (recentAvg - earlierAvg) / Math.max(1, earlierAvg) : 0.05;
  const boundedGrowth = Math.max(-0.15, Math.min(0.25, rawGrowth));

  // Derive empirical month index when CSV has >= 12 points, blended with industry seasonality
  const monthBuckets: number[][] = Array.from({ length: 12 }, () => []);
  history.forEach((h) => monthBuckets[h.monthIndex].push(h.unitsSold));
  const overallMean =
    history.reduce((s, r) => s + r.unitsSold, 0) / Math.max(1, history.length);

  const now = new Date();
  const startMonth = now.getMonth();
  const startYear = now.getFullYear();

  const forecastSeries: MonthlySalesRecord[] = [];
  for (let i = 0; i < options.horizonMonths; i++) {
    const m = (startMonth + i) % 12;
    const yr = startYear + Math.floor((startMonth + i) / 12);

    const bucket = monthBuckets[m];
    const empiricalFactor =
      bucket.length > 0
        ? bucket.reduce((s, v) => s + v, 0) / bucket.length / Math.max(1, overallMean)
        : multipliers[m];

    const blendedFactor =
      bucket.length > 0 ? empiricalFactor * 0.7 + multipliers[m] * 0.3 : multipliers[m];

    const campaignMultiplier = 1 + options.marketShiftPct / 100;
    const expected = Math.max(
      10,
      Math.round(recentAvg * (1 + boundedGrowth * 0.65) * blendedFactor * campaignMultiplier)
    );
    const bandSpread = 0.08 + options.safetyBufferPct / 200;

    forecastSeries.push({
      monthIndex: m,
      monthLabel: `${MONTH_NAMES[m]} ${String(yr).slice(-2)}`,
      year: yr,
      unitsSold: expected,
      isForecast: true,
      lowerBound: Math.round(expected * (1 - bandSpread)),
      upperBound: Math.round(expected * (1 + bandSpread)),
      seasonalFactor: Number(blendedFactor.toFixed(2)),
      seasonTag: tags[m],
    });
  }

  const totalExpectedUnits = forecastSeries.reduce((s, f) => s + f.unitsSold, 0);
  const avgMonthlyUnits = Math.round(totalExpectedUnits / Math.max(1, forecastSeries.length));
  const sorted = [...forecastSeries].sort((a, b) => b.unitsSold - a.unitsSold);

  return {
    forecastSeries,
    peakMonth: sorted[0],
    lowMonth: sorted[sorted.length - 1],
    totalExpectedUnits,
    avgMonthlyUnits,
    yoyGrowthPct: Number((boundedGrowth * 100).toFixed(1)),
  };
}

export function buildMaterialProcurementPlan(
  materials: RawMaterial[],
  horizonMonths: number,
  avgSeasonalMultiplier: number,
  safetyBufferPct: number
): ProcurementPlanItem[] {
  const days = horizonMonths * 26;
  return materials.map((mat, idx) => {
    const requiredForSeason = Math.round(mat.dailyConsumption * days * avgSeasonalMultiplier);
    const safetyBufferQty = Math.round(requiredForSeason * (safetyBufferPct / 100));
    const available = mat.currentInventory + mat.incomingStock;
    const optimalPurchaseQty = Math.max(0, requiredForSeason + safetyBufferQty - available);
    const estUnitCostBdt = [420, 185, 650, 310][idx % 4];

    let status: ProcurementPlanItem["status"] = "Optimal";
    if (optimalPurchaseQty > 0) status = "Order Now";
    else if (available > (requiredForSeason + safetyBufferQty) * 1.35) status = "Overstocked";

    return {
      materialId: mat.id,
      materialName: mat.name,
      unit: mat.unit,
      currentStock: mat.currentInventory,
      incomingStock: mat.incomingStock,
      requiredForSeason,
      safetyBufferQty,
      optimalPurchaseQty,
      status,
      estimatedCostBdt: Math.round(optimalPurchaseQty * estUnitCostBdt),
    };
  });
}

export function evaluateOverbuyScenario(params: {
  expectedProductSales: number;
  plannedPartsOrder: number;
  partsPerProduct: number;
  unitPartCostBdt: number;
  safetyBufferPct: number;
}): OverbuyEvaluation {
  const expected = Math.max(1, Math.round(params.expectedProductSales));
  const perUnit = Math.max(0.1, params.partsPerProduct);
  const unitCost = Math.max(1, params.unitPartCostBdt);
  const optimalPartsOrder = Math.ceil(
    expected * perUnit * (1 + Math.max(0, params.safetyBufferPct) / 100)
  );
  const planned = Math.max(0, Math.round(params.plannedPartsOrder));
  const excessPartsQty = Math.max(0, planned - optimalPartsOrder);
  const capitalLockedBdt = Math.round(excessPartsQty * unitCost);
  // Estimated ~18% seasonal carrying, obsolescence, & storage holding drag
  const estimatedHoldingLossBdt = Math.round(capitalLockedBdt * 0.18);

  let verdict: OverbuyEvaluation["verdict"] = "Safe";
  if (excessPartsQty > optimalPartsOrder * 0.5) verdict = "High Deadstock Loss Risk";
  else if (excessPartsQty > 0) verdict = "Moderate Overstock";

  return {
    expectedProductSales: expected,
    plannedPartsOrder: planned,
    partsPerProduct: perUnit,
    unitPartCostBdt: unitCost,
    optimalPartsOrder,
    excessPartsQty,
    capitalLockedBdt,
    estimatedHoldingLossBdt,
    verdict,
  };
}

export function getSectorSparePartsAndConsumables(industryId: string): RawMaterial[] {
  const catalog: Record<string, Array<{ name: string; unit: string; stock: number; min: number; daily: number; incoming: number }>> = {
    garments: [
      { name: "Fusing Interlining Rolls", unit: "rolls", stock: 420, min: 180, daily: 14, incoming: 150 },
      { name: "YKK Zippers & Brass Buttons", unit: "boxes", stock: 680, min: 250, daily: 22, incoming: 200 },
      { name: "Servo Belts & High-Speed Needles", unit: "packs", stock: 310, min: 120, daily: 9, incoming: 100 },
    ],
    textiles: [
      { name: "Reactive Dye Auxiliaries", unit: "drums", stock: 95, min: 40, daily: 4, incoming: 30 },
      { name: "Loom Reed & Shuttle Spares", unit: "sets", stock: 54, min: 20, daily: 2, incoming: 15 },
      { name: "Jet Pump Mechanical Seals", unit: "units", stock: 28, min: 12, daily: 1, incoming: 10 },
    ],
    pharma: [
      { name: "Alu-PVC Blister Foil", unit: "rolls", stock: 540, min: 200, daily: 16, incoming: 180 },
      { name: "Type-I Borosilicate Vials", unit: "cases", stock: 1200, min: 450, daily: 38, incoming: 400 },
      { name: "HEPA Cleanroom Filter Cells", unit: "units", stock: 46, min: 18, daily: 1, incoming: 12 },
    ],
    cement: [
      { name: "High-Chrome Grinding Steel Balls", unit: "tons", stock: 85, min: 35, daily: 3, incoming: 25 },
      { name: "Kiln Magnesia Refractory Bricks", unit: "pallets", stock: 110, min: 45, daily: 2, incoming: 30 },
      { name: "Baghouse Dust Filter Sleeves", unit: "units", stock: 920, min: 350, daily: 12, incoming: 250 },
    ],
    steel: [
      { name: "EAF UHP Graphite Electrodes", unit: "units", stock: 44, min: 18, daily: 2, incoming: 16 },
      { name: "Rolling Mill Stand Bearings", unit: "sets", stock: 32, min: 14, daily: 1, incoming: 12 },
      { name: "Tundish Slide-Gate Refractories", unit: "units", stock: 260, min: 100, daily: 8, incoming: 90 },
    ],
    food: [
      { name: "Food-Grade BOPP Film Rolls", unit: "rolls", stock: 490, min: 180, daily: 18, incoming: 160 },
      { name: "PET Preforms & Tamper Caps", unit: "cartons", stock: 1400, min: 550, daily: 48, incoming: 500 },
      { name: "CIP Sanitary Valve Gaskets", unit: "kits", stock: 140, min: 50, daily: 3, incoming: 40 },
    ],
    "cold-storage": [
      { name: "R-717 Anhydrous Ammonia Cylinders", unit: "cyl", stock: 36, min: 14, daily: 1, incoming: 12 },
      { name: "Compressor Crankshaft Seals", unit: "kits", stock: 24, min: 10, daily: 1, incoming: 8 },
      { name: "Insulated Door Gasket Strips", unit: "meters", stock: 380, min: 140, daily: 4, incoming: 100 },
    ],
    power: [
      { name: "Gas Engine Spark Plugs & Filters", unit: "sets", stock: 68, min: 25, daily: 2, incoming: 20 },
      { name: "Synthetic Turbine Lube Oil", unit: "drums", stock: 115, min: 45, daily: 4, incoming: 35 },
      { name: "HV Transformer Silica Gel Breathers", unit: "units", stock: 48, min: 20, daily: 1, incoming: 15 },
    ],
  };

  const fallback = [
    { name: "Drive Bearing & Alignment Kit", unit: "sets", stock: 64, min: 25, daily: 2, incoming: 20 },
    { name: "Industrial V-Belts & Coupling Pads", unit: "units", stock: 180, min: 70, daily: 5, incoming: 60 },
    { name: "Hydraulic Oil & Filter Cartridges", unit: "drums", stock: 92, min: 35, daily: 3, incoming: 30 },
  ];

  const items = catalog[industryId] ?? fallback;
  return items.map((item, idx) => ({
    id: `SP-${industryId}-${idx + 1}`,
    name: item.name,
    unit: item.unit,
    currentInventory: item.stock,
    minStockLevel: item.min,
    reorderThreshold: Math.round(item.min * 1.3),
    dailyConsumption: item.daily,
    incomingStock: item.incoming,
    incomingEtaDays: 5 + idx * 2,
  }));
}

export function computeForecastBacktest(
  history: MonthlySalesRecord[],
  industry: IndustryPreset
): BacktestResult {
  if (history.length < 6) {
    return { accuracyPct: 0, mapePct: 0, sampleMonths: 0, rows: [] };
  }
  const holdoutCount = Math.min(3, Math.floor(history.length / 3));
  const train = history.slice(0, history.length - holdoutCount);
  const actualHoldout = history.slice(-holdoutCount);

  const { multipliers } = getIndustrySeasonalMultipliers(industry.id);
  const trainMean = train.reduce((s, r) => s + r.unitsSold, 0) / Math.max(1, train.length);
  const monthBuckets: number[][] = Array.from({ length: 12 }, () => []);
  train.forEach((h) => monthBuckets[h.monthIndex].push(h.unitsSold));

  const recentHalf = train.slice(-Math.min(6, train.length));
  const earlyHalf = train.slice(0, Math.min(6, train.length));
  const recentAvg = recentHalf.reduce((s, r) => s + r.unitsSold, 0) / Math.max(1, recentHalf.length);
  const earlyAvg = earlyHalf.reduce((s, r) => s + r.unitsSold, 0) / Math.max(1, earlyHalf.length);
  const trendRatio = Math.max(0.9, Math.min(1.15, recentAvg / Math.max(1, earlyAvg)));

  const rows: BacktestMonthRow[] = actualHoldout.map((actual) => {
    const bucket = monthBuckets[actual.monthIndex];
    const empirical =
      bucket.length > 0
        ? bucket.reduce((s, v) => s + v, 0) / bucket.length / Math.max(1, trainMean)
        : multipliers[actual.monthIndex];
    const blended = bucket.length > 0 ? empirical * 0.7 + multipliers[actual.monthIndex] * 0.3 : multipliers[actual.monthIndex];
    const predictedUnits = Math.max(1, Math.round(trainMean * trendRatio * blended));
    const errorPct = Number(
      ((Math.abs(actual.unitsSold - predictedUnits) / Math.max(1, actual.unitsSold)) * 100).toFixed(1)
    );
    return {
      monthLabel: actual.monthLabel,
      actualUnits: actual.unitsSold,
      predictedUnits,
      errorPct,
    };
  });

  const mapePct = Number((rows.reduce((s, r) => s + r.errorPct, 0) / Math.max(1, rows.length)).toFixed(1));
  const accuracyPct = Number(Math.max(0, Math.min(99.5, 100 - mapePct)).toFixed(1));

  return {
    accuracyPct,
    mapePct,
    sampleMonths: rows.length,
    rows,
  };
}

export function buildSampleSalesCsv(industry: IndustryPreset): string {
  const rows = generateBaselineSalesHistory(industry, 2);
  const header = "month,units_sold,season_note";
  const body = rows.map(
    (r) => `${r.year}-${String(r.monthIndex + 1).padStart(2, "0")},${r.unitsSold},"${r.seasonTag}"`
  );
  return [header, ...body].join("\n");
}
