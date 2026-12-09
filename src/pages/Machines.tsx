import React, { useEffect, useRef, useState } from "react";
import { Activity, Download, Plus, Power, Search, ShieldAlert, ShieldCheck, Upload, Webhook, Wrench } from "lucide-react";
import { useIndustry } from "../context/IndustryContext";
import { MachineAsset, MachineVisualKind } from "../types/industrial";

export const Machines: React.FC = () => {
  const {
    activeFacility,
    activeIndustry,
    selectedMachineId,
    setSelectedMachineId,
    selectedMachine,
    addCustomMachine,
    updateMachineSensors,
    triggerMachineSafetyTrip,
    manualResetMachineSafety,
    navigate,
  } = useIndustry();

  const telemetryCsvRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState<string>("All");
  const [showAddForm, setShowAddForm] = useState(false);
  const [showWebhookPanel, setShowWebhookPanel] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [clearanceChecked, setClearanceChecked] = useState(false);

  useEffect(() => {
    setClearanceChecked(false);
  }, [selectedMachineId, selectedMachine.safetyInterlock?.tripped]);

  const [newName, setNewName] = useState("");
  const [newId, setNewId] = useState("");
  const [newCategory, setNewCategory] = useState(activeIndustry.machineCategories[0] || "Drive Motors");
  const [newKind, setNewKind] = useState<MachineVisualKind>("motor");
  const [newZone, setNewZone] = useState<MachineAsset["zone"]>("Production Floor");
  const [newTemp, setNewTemp] = useState("58");
  const [newVib, setNewVib] = useState("1.9");
  const [newPower, setNewPower] = useState("24");
  const [newRpm, setNewRpm] = useState("1450");

  const filtered = activeFacility.machines.filter((m) => {
    const matchesQuery =
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.id.toLowerCase().includes(search.toLowerCase()) ||
      m.category.toLowerCase().includes(search.toLowerCase());
    const matchesRisk = riskFilter === "All" || m.prediction.riskLevel === riskFilter;
    return matchesQuery && matchesRisk;
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addCustomMachine({
      name: newName.trim(),
      id: newId.trim() || `AST-${activeFacility.machines.length + 1}`,
      category: newCategory,
      visualKind: newKind,
      zone: newZone,
      tempNominal: Number(newTemp) || 55,
      vibrationNominal: Number(newVib) || 1.8,
      powerNominal: Number(newPower) || 22,
      rpmNominal: Number(newRpm) || 1450,
    });
    setNewName("");
    setNewId("");
    setShowAddForm(false);
  };

  const handleTelemetryCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      let updated = 0;
      let created = 0;
      for (let i = 0; i < lines.length; i++) {
        const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
        if (i === 0 && isNaN(Number(cols[1]))) continue;
        const machineId = cols[0];
        const temperature = Number(cols[1]);
        const vibration = Number(cols[2]);
        const powerKw = Number(cols[3]);
        const rpm = Number(cols[4]);
        if (!machineId || Number.isNaN(temperature) || Number.isNaN(vibration)) continue;

        const existing = activeFacility.machines.find(
          (m) => m.id.toLowerCase() === machineId.toLowerCase()
        );
        if (existing) {
          updateMachineSensors(existing.id, {
            temperature,
            vibration,
            ...(Number.isFinite(powerKw) && powerKw > 0 ? { powerKw } : {}),
            ...(Number.isFinite(rpm) && rpm > 0 ? { rpm } : {}),
          });
          updated++;
        } else {
          addCustomMachine({
            name: `Imported Asset ${machineId}`,
            id: machineId,
            category: activeIndustry.machineCategories[0] || "Drive Motors",
            visualKind: "motor",
            zone: "Production Floor",
            tempNominal: temperature,
            vibrationNominal: vibration,
            powerNominal: Number.isFinite(powerKw) && powerKw > 0 ? powerKw : 24,
            rpmNominal: Number.isFinite(rpm) && rpm > 0 ? rpm : 1450,
          });
          created++;
        }
      }
      if (updated + created === 0) {
        setImportStatus("No valid sensor rows found. Expected CSV: machine_id,temperature_c,vibration_mms,power_kw,rpm");
      } else {
        setImportStatus(`Imported ${updated + created} sensor rows from ${file.name} (${updated} updated, ${created} created).`);
      }
    };
    reader.readAsText(file);
  };

  const downloadSampleTelemetryCsv = () => {
    const header = "machine_id,temperature_c,vibration_mms,power_kw,rpm";
    const rows = activeFacility.machines.map(
      (m, idx) =>
        `${m.id},${(m.temperature + (idx === 0 ? 11 : 0)).toFixed(1)},${(
          m.vibration + (idx === 0 ? 1.8 : 0)
        ).toFixed(2)},${m.powerKw.toFixed(1)},${Math.round(m.rpm)}`
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeFacility.id}-sensor-telemetry.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-50">
            Machine & Asset Intelligence Directory
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {activeFacility.name} · {activeFacility.machines.length} configured industrial assets
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={telemetryCsvRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleTelemetryCsv}
            className="hidden"
          />
          <button
            onClick={() => telemetryCsvRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Sensor CSV
          </button>
          <button
            onClick={downloadSampleTelemetryCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111C2D] px-3 py-2 text-xs text-slate-200 hover:border-slate-500"
          >
            <Download className="h-3.5 w-3.5" />
            Sample CSV
          </button>
          <button
            onClick={() => setShowWebhookPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111C2D] px-3 py-2 text-xs text-slate-200 hover:border-slate-500"
          >
            <Webhook className="h-3.5 w-3.5 text-[#22C55E]" />
            IoT Webhook
          </button>
          <button
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#070B14] hover:bg-[#33ECFF]"
          >
            <Plus className="h-4 w-4" />
            Add Custom Machine
          </button>
        </div>
      </div>

      {importStatus && (
        <div className="rounded-xl border border-[#00E5FF]/30 bg-[#0D1422] px-4 py-3 text-xs text-[#00E5FF]">
          {importStatus}
        </div>
      )}

      {showWebhookPanel && (
        <div className="rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-2 text-xs">
          <div className="font-semibold text-slate-100">
            Live Read-Only IoT / PLC Telemetry Webhook (POST /api/telemetry/ingest)
          </div>
          <p className="text-slate-400">
            External edge gateways (OPC UA, MQTT bridge, Node-RED, or Python) can push live sensor
            packets here for instant ML risk scoring—with zero PLC write-back:
          </p>
          <pre className="rounded-lg border border-slate-800 bg-[#0D1422] p-3 font-mono text-[11px] text-slate-200 overflow-x-auto">
{`POST /api/telemetry/ingest
Content-Type: application/json
{ "machineId": "${selectedMachine.id}", "temperatureC": ${selectedMachine.temperature.toFixed(1)}, "vibrationMmS": ${selectedMachine.vibration.toFixed(2)}, "powerKw": ${selectedMachine.powerKw.toFixed(1)}, "rpm": ${Math.round(selectedMachine.rpm)} }`}
          </pre>
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-[#00E5FF]/40 bg-[#111C2D] p-5 space-y-4"
        >
          <div className="text-sm font-semibold text-slate-100">
            Register New Custom Asset ({activeIndustry.name})
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Machine Name (e.g., Extruder Drive-04)"
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
            <input
              type="text"
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              placeholder="Asset ID (e.g., M-04)"
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs text-slate-100"
            >
              {activeIndustry.machineCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as MachineVisualKind)}
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs text-slate-100"
            >
              <option value="motor">3D Model: Industrial Motor</option>
              <option value="pump">3D Model: Pump / Compressor</option>
              <option value="robot">3D Model: Robotic / CNC Cell</option>
              <option value="conveyor">3D Model: Conveyor System</option>
              <option value="boiler">3D Model: Boiler / Kiln</option>
              <option value="generator">3D Model: Generator / Power</option>
            </select>
            <select
              value={newZone}
              onChange={(e) => setNewZone(e.target.value as MachineAsset["zone"])}
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs text-slate-100"
            >
              <option value="Production Floor">Production Floor</option>
              <option value="Utilities">Utilities</option>
              <option value="Packaging & Logistics">Packaging & Logistics</option>
              <option value="Thermal & Power">Thermal & Power</option>
            </select>
            <input
              type="number"
              value={newTemp}
              onChange={(e) => setNewTemp(e.target.value)}
              placeholder="Nominal Temp (°C)"
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs text-slate-100"
            />
            <input
              type="number"
              step="0.1"
              value={newVib}
              onChange={(e) => setNewVib(e.target.value)}
              placeholder="Nominal Vib (mm/s)"
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs text-slate-100"
            />
            <input
              type="number"
              value={newPower}
              onChange={(e) => setNewPower(e.target.value)}
              placeholder="Nominal Power (kW)"
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs text-slate-100"
            />
            <input
              type="number"
              value={newRpm}
              onChange={(e) => setNewRpm(e.target.value)}
              placeholder="Nominal RPM"
              className="rounded-lg border border-slate-700 bg-[#0D1422] px-3 py-2 text-xs text-slate-100"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[#00E5FF] px-3 py-2 text-xs font-semibold text-[#070B14]"
              >
                Save Asset
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, machine name, or category..."
            className="w-full rounded-lg border border-slate-700 bg-[#111C2D] pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-[#00E5FF] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["All", "Low Risk", "Moderate Risk", "High Risk", "Critical Risk"].map((r) => (
            <button
              key={r}
              onClick={() => setRiskFilter(r)}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                riskFilter === r
                  ? "bg-[#00E5FF] text-[#070B14] font-semibold"
                  : "border border-slate-700 bg-[#111C2D] text-slate-300 hover:border-slate-500"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#111C2D] overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No machines match your current search/filter criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-[#0D1422] text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">ID</th>
                    <th className="px-4 py-3 font-medium">Machine</th>
                    <th className="px-4 py-3 font-medium text-right">Health</th>
                    <th className="px-4 py-3 font-medium text-right">Temp</th>
                    <th className="px-4 py-3 font-medium text-right">Vib</th>
                    <th className="px-4 py-3 font-medium">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filtered.map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => setSelectedMachineId(m.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedMachineId === m.id ? "bg-[#00E5FF]/10" : "hover:bg-[#0D1422]/60"
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-[#00E5FF]">{m.id}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-100">{m.name}</div>
                        <div className="text-[11px] text-slate-400">{m.category}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        {m.prediction.healthScore}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {m.temperature.toFixed(1)}°C
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {m.vibration.toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-medium ${
                            m.status === "Safety Halted"
                              ? "text-[#EF4444] font-semibold"
                              : m.prediction.riskLevel === "Critical Risk"
                              ? "text-[#EF4444]"
                              : m.prediction.riskLevel === "Low Risk"
                              ? "text-[#22C55E]"
                              : "text-[#F59E0B]"
                          }`}
                        >
                          {m.status === "Safety Halted" ? "Safety Halted (0 RPM)" : m.prediction.riskLevel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#111C2D] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-[#00E5FF]">{selectedMachine.id}</span>
            <span className="text-xs text-slate-400">{selectedMachine.zone}</span>
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-50">{selectedMachine.name}</h2>
            <p className="text-xs text-slate-400">
              {selectedMachine.manufacturer} · Model {selectedMachine.model} · Installed{" "}
              {selectedMachine.installationDate}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
            <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-2.5">
              <div className="text-slate-400">Operating Hours</div>
              <div className="text-slate-100 font-semibold mt-0.5">
                {selectedMachine.operatingHours.toLocaleString()} hrs
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-2.5">
              <div className="text-slate-400">Power / RPM</div>
              <div className="text-slate-100 font-semibold mt-0.5">
                {selectedMachine.powerKw.toFixed(1)} kW · {Math.round(selectedMachine.rpm)} RPM
              </div>
            </div>
            {selectedMachine.thresholds.hasPressure && (
              <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-2.5">
                <div className="text-slate-400">Pressure</div>
                <div className="text-slate-100 font-semibold mt-0.5">
                  {selectedMachine.pressureBar?.toFixed(1)} bar
                </div>
              </div>
            )}
            {selectedMachine.thresholds.hasTorque && (
              <div className="rounded-lg border border-slate-800 bg-[#0D1422] p-2.5">
                <div className="text-slate-400">Shaft Torque</div>
                <div className="text-slate-100 font-semibold mt-0.5">
                  {selectedMachine.torqueNm?.toFixed(1)} Nm
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 text-slate-400" />
              Maintenance History
            </div>
            {selectedMachine.maintenanceHistory.length === 0 ? (
              <p className="text-xs text-slate-500">No historical PM logs recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-36 overflow-y-auto">
                {selectedMachine.maintenanceHistory.map((mh) => (
                  <div
                    key={mh.id}
                    className="rounded-lg border border-slate-800 bg-[#0D1422] p-2.5 text-xs"
                  >
                    <div className="flex justify-between text-slate-400 font-mono text-[11px]">
                      <span>{mh.date}</span>
                      <span>{mh.technician}</span>
                    </div>
                    <div className="text-slate-200 font-medium mt-0.5">{mh.action}</div>
                    <div className="text-slate-400 mt-0.5">{mh.outcome}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Local Physical Safety Interlock (Hand / Orna / Jam Auto-Cutoff) */}
          <div
            className={`rounded-lg border p-3.5 space-y-3 text-xs ${
              selectedMachine.safetyInterlock?.tripped
                ? "border-[#EF4444]/60 bg-[#EF4444]/10"
                : "border-slate-800 bg-[#0D1422]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                {selectedMachine.safetyInterlock?.tripped ? (
                  <ShieldAlert className="h-4 w-4 text-[#EF4444] shrink-0" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-[#22C55E] shrink-0" />
                )}
                <span>Machine Safety Interlock (Hand / Orna / Jam Guard)</span>
              </div>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  selectedMachine.safetyInterlock?.tripped ? "text-[#EF4444]" : "text-[#22C55E]"
                }`}
              >
                {selectedMachine.safetyInterlock?.tripped ? "AUTO-OFF LOCKED" : "ARMED"}
              </span>
            </div>

            {selectedMachine.safetyInterlock?.tripped ? (
              <div className="space-y-2.5">
                <p className="text-slate-200 leading-relaxed">
                  <strong>Auto-Cutoff Active ({selectedMachine.safetyInterlock.responseMs}ms):</strong>{" "}
                  {selectedMachine.safetyInterlock.reason} detected via{" "}
                  <span className="text-slate-300">{selectedMachine.safetyInterlock.sensorType}</span>.
                  Power cut to 0 RPM &amp; 0 kW. Remote or automatic restart is locked out.
                </p>
                <label className="flex items-start gap-2 rounded border border-slate-700 bg-[#070B14] p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clearanceChecked}
                    onChange={(e) => setClearanceChecked(e.target.checked)}
                    className="mt-0.5 accent-[#22C55E]"
                  />
                  <span className="text-slate-200">
                    I confirm trapped hand / orna / fabric / object is removed and the safety zone is clear.
                  </span>
                </label>
                <button
                  type="button"
                  disabled={!clearanceChecked}
                  onClick={() => manualResetMachineSafety(selectedMachine.id)}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-bold transition-colors ${
                    clearanceChecked
                      ? "bg-[#22C55E] text-[#070B14] hover:brightness-105"
                      : "bg-slate-800 text-slate-500 cursor-not-allowed"
                  }`}
                >
                  <Power className="h-4 w-4" />
                  Manual Safety Switch: Turn {selectedMachine.id} ON
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-slate-400 leading-relaxed">
                  Local optical curtain &amp; torque-jam relay cuts power to only{" "}
                  <strong className="text-slate-200">{selectedMachine.id}</strong> in &lt;40ms if hand,
                  orna/loose garment, or foreign object enters the hazard zone. Requires manual switch ON
                  after extraction.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      triggerMachineSafetyTrip(selectedMachine.id, "Hand / Light-Curtain Breach")
                    }
                    className="rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#EF4444] hover:bg-[#EF4444]/20"
                  >
                    Simulate Hand Breach
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerMachineSafetyTrip(
                        selectedMachine.id,
                        "Orna / Loose Garment Entanglement"
                      )
                    }
                    className="rounded-md border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/20"
                  >
                    Simulate Orna / Cloth Trap
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerMachineSafetyTrip(selectedMachine.id, "Foreign Object / Torque Jam")
                    }
                    className="rounded-md border border-slate-700 bg-[#111C2D] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-slate-500"
                  >
                    Simulate Jam Cutoff
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => navigate("predictive")}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#00E5FF] px-4 py-2.5 text-xs font-semibold text-[#070B14] hover:bg-[#33ECFF]"
          >
            <Activity className="h-4 w-4" />
            Open Predictive Diagnostics
          </button>
        </div>
      </div>
    </div>
  );
};
