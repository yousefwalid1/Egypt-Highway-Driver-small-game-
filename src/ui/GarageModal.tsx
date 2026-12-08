import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Lock,
  Palette,
  RectangleHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { PAINT_SWATCHES, VEHICLES } from '../data/vehicles';
import { useGameStore } from '../store/useGameStore';
import {
  computeEffectiveVehicleStats,
  DEFAULT_UPGRADES,
  getUpgradeCostEgp,
} from '../gameplay/rules';
import { createDefaultCustomization } from '../persistence/saveManager';
import {
  PaintFinish,
  PlateGovernorate,
  UpgradeCategory,
  VehicleCategory,
  WheelStyle,
} from '../types/vehicle';

const CATEGORIES: ('All' | VehicleCategory)[] = [
  'All',
  'Luxury',
  'Economy',
  'Sedan',
  'Sports',
  'SUV',
  'Commercial',
];

const GOVERNORATES: { id: PlateGovernorate; label: string; color: string }[] = [
  { id: 'cairo', label: 'Cairo', color: '#1d5fa7' },
  { id: 'giza', label: 'Giza', color: '#ea580c' },
  { id: 'alex', label: 'Alex', color: '#0d9488' },
  { id: 'luxor', label: 'Luxor', color: '#7c3aed' },
  { id: 'diplomatic', label: 'Diplomat', color: '#15803d' },
];

const LETTER_PRESETS = ['س ج أ', 'م ص ر', 'ق هـ ن', 'أ ج ه', 'س ي ن'];

type DrawerTab = 'performance' | 'paint' | 'plate';

export const GarageModal: React.FC = () => {
  const garageOpen = useGameStore((s) => s.garageOpen);
  const setGarageOpen = useGameStore((s) => s.setGarageOpen);
  const garageInspectId = useGameStore((s) => s.garageInspectId);
  const setGarageInspectId = useGameStore((s) => s.setGarageInspectId);
  const cashEgp = useGameStore((s) => s.cashEgp);
  const ownedVehicleIds = useGameStore((s) => s.ownedVehicleIds);
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const customizations = useGameStore((s) => s.customizations);
  const upgrades = useGameStore((s) => s.upgrades);

  const buyVehicle = useGameStore((s) => s.buyVehicle);
  const selectVehicle = useGameStore((s) => s.selectVehicle);
  const setVehicleCustomization = useGameStore((s) => s.setVehicleCustomization);
  const buyUpgrade = useGameStore((s) => s.buyUpgrade);

  const [filterCat, setFilterCat] = useState<'All' | VehicleCategory>('All');
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('paint');
  const [hoveredCarId, setHoveredCarId] = useState<string | null>(null);
  const [hoveredUpgrade, setHoveredUpgrade] = useState<UpgradeCategory | null>(null);

  const filtered = useMemo(
    () =>
      filterCat === 'All'
        ? VEHICLES
        : VEHICLES.filter((v) => v.category === filterCat),
    [filterCat],
  );

  if (!garageOpen) return null;

  const activeSpec =
    VEHICLES.find((v) => v.id === garageInspectId) ??
    filtered[0] ??
    VEHICLES.find((v) => v.id === selectedVehicleId) ??
    VEHICLES[0];

  const isOwned = ownedVehicleIds.includes(activeSpec.id);
  const isEquipped = selectedVehicleId === activeSpec.id;
  const activeCustom =
    customizations[activeSpec.id] ?? createDefaultCustomization(activeSpec.id);
  const activeUpgrades = upgrades[activeSpec.id] ?? DEFAULT_UPGRADES;
  const effective = computeEffectiveVehicleStats(activeSpec, activeUpgrades);

  // Compute comparison target stats when hovering another car OR hovering an upgrade button
  const compareStats = (() => {
    if (hoveredCarId && hoveredCarId !== activeSpec.id) {
      const hSpec = VEHICLES.find((v) => v.id === hoveredCarId);
      if (hSpec) {
        return computeEffectiveVehicleStats(
          hSpec,
          upgrades[hSpec.id] ?? DEFAULT_UPGRADES,
        );
      }
    }
    if (hoveredUpgrade && (activeUpgrades[hoveredUpgrade] ?? 0) < 3) {
      return computeEffectiveVehicleStats(activeSpec, {
        ...activeUpgrades,
        [hoveredUpgrade]: (activeUpgrades[hoveredUpgrade] ?? 0) + 1,
      });
    }
    return effective;
  })();

  const statRows = [
    {
      label: 'Top Speed',
      valueText: `${compareStats.maxSpeedKmh} km/h`,
      basePct: Math.min(100, Math.round((effective.maxSpeedKmh / 295) * 100)),
      cmpPct: Math.min(100, Math.round((compareStats.maxSpeedKmh / 295) * 100)),
      delta: compareStats.maxSpeedKmh - effective.maxSpeedKmh,
      unit: 'km/h',
    },
    {
      label: 'Power',
      valueText: `${Math.round(compareStats.engineForce / 10)} N`,
      basePct: Math.min(100, Math.round((effective.engineForce / 7400) * 100)),
      cmpPct: Math.min(100, Math.round((compareStats.engineForce / 7400) * 100)),
      delta: Math.round((compareStats.engineForce - effective.engineForce) / 10),
      unit: 'N',
    },
    {
      label: 'Braking',
      valueText: `${compareStats.brakeForce}`,
      basePct: Math.min(100, Math.round((effective.brakeForce / 220) * 100)),
      cmpPct: Math.min(100, Math.round((compareStats.brakeForce / 220) * 100)),
      delta: compareStats.brakeForce - effective.brakeForce,
      unit: '',
    },
    {
      label: 'Handling',
      valueText: `${compareStats.steerSensitivity.toFixed(2)}×`,
      basePct: Math.min(100, Math.round((effective.steerSensitivity / 1.4) * 100)),
      cmpPct: Math.min(100, Math.round((compareStats.steerSensitivity / 1.4) * 100)),
      delta: Number((compareStats.steerSensitivity - effective.steerSensitivity).toFixed(2)),
      unit: '×',
    },
  ];

  const upgradeCategories: { key: UpgradeCategory; label: string }[] = [
    { key: 'engine', label: 'Engine' },
    { key: 'brakes', label: 'Brakes' },
    { key: 'handling', label: 'Suspension' },
    { key: 'turbo', label: 'Turbo' },
  ];

  const handleCategorySelect = (cat: 'All' | VehicleCategory) => {
    setFilterCat(cat);
    const list =
      cat === 'All' ? VEHICLES : VEHICLES.filter((v) => v.category === cat);
    if (list.length > 0) {
      setGarageInspectId(list[0].id);
    }
  };

  const plateBand =
    GOVERNORATES.find((g) => g.id === activeCustom.plate.governorate) ??
    GOVERNORATES[0];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cairo 3D Showroom and Garage"
    >
      {/* Top Showroom Header + Category Filter Tabs */}
      <div
        className="pointer-events-auto flex flex-col gap-2 rounded-2xl border border-white/15 px-3.5 py-2.5 sm:px-5 sm:py-3 text-slate-100 shadow-2xl"
        style={{ backgroundColor: 'rgba(9, 16, 28, 0.80)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide text-white">
              Cairo 3D Showroom & Garage
            </h2>
            <p className="text-[11px] text-slate-300">
              Drag center car to rotate 360° · Scroll to zoom · Live paint & stance preview
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-sm sm:text-base font-bold text-amber-300">
              {cashEgp.toLocaleString()} EGP
            </span>
            <button
              type="button"
              onClick={() => setGarageOpen(false)}
              aria-label="Close garage"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 text-slate-200 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategorySelect(cat)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterCat === cat
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-slate-800/80 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Middle Row: Open 3D Car Viewport on Left/Center + Compact Inspector Drawer on Right */}
      <div className="my-auto flex flex-1 items-center justify-end py-2 overflow-hidden">
        <div
          className="pointer-events-auto flex w-full md:w-[368px] max-h-[52vh] md:max-h-[60vh] flex-col gap-3 overflow-y-auto rounded-2xl border border-cyan-400/30 p-4 text-slate-100 shadow-2xl"
          style={{ backgroundColor: 'rgba(9, 16, 28, 0.80)' }}
        >
          {/* Vehicle Identity + Primary CTA */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-cyan-300">
                {activeSpec.category} · {activeSpec.arabicName}
              </div>
              <h3 className="font-display text-lg font-bold text-white leading-tight">
                {activeSpec.name}
              </h3>
              <p className="mt-1 text-xs text-slate-300 leading-snug">
                {activeSpec.tagline}
              </p>
            </div>
          </div>

          <div>
            {isEquipped ? (
              <button
                type="button"
                onClick={() => setGarageOpen(false)}
                className="w-full rounded-xl bg-cyan-400 py-2 font-display text-sm font-bold text-slate-950 hover:bg-cyan-300 cursor-pointer"
              >
                Resume Driving
              </button>
            ) : isOwned ? (
              <button
                type="button"
                onClick={() => selectVehicle(activeSpec.id)}
                className="w-full rounded-xl bg-emerald-400 py-2 font-display text-sm font-bold text-slate-950 hover:bg-emerald-300 cursor-pointer"
              >
                Equip & Drive
              </button>
            ) : (
              <button
                type="button"
                onClick={() => buyVehicle(activeSpec.id)}
                className="w-full rounded-xl bg-amber-400 py-2 font-display text-sm font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
              >
                Buy for {activeSpec.priceEgp.toLocaleString()} EGP
              </button>
            )}
          </div>

          {/* Stat Comparison Bars with Green +Δ Preview */}
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-slate-950/60 p-3">
            {statRows.map((s) => {
              const positive = s.delta > 0;
              const negative = s.delta < 0;
              return (
                <div key={s.label}>
                  <div className="flex items-baseline justify-between gap-1 text-[11px]">
                    <span className="text-slate-400">{s.label}</span>
                    <span className="font-mono-num font-semibold text-white">
                      {s.valueText}
                      {positive && (
                        <span className="ml-1 text-emerald-400">
                          +{s.delta}
                        </span>
                      )}
                      {negative && (
                        <span className="ml-1 text-rose-400">
                          {s.delta}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="relative mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                    {s.cmpPct > s.basePct && (
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-emerald-400"
                        style={{ width: `${s.cmpPct}%` }}
                      />
                    )}
                    <div
                      className="relative h-full rounded-full bg-cyan-400"
                      style={{ width: `${Math.min(s.basePct, s.cmpPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Drawer Sub-Tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-slate-950/60 p-1">
            <button
              type="button"
              onClick={() => setDrawerTab('paint')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer ${
                drawerTab === 'paint'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Paint & Stance</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('performance')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer ${
                drawerTab === 'performance'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upgrades</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('plate')}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer ${
                drawerTab === 'plate'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <RectangleHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Plate Studio</span>
            </button>
          </div>

          {/* Sub-Tab Content */}
          {drawerTab === 'paint' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {PAINT_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    aria-label={`Paint ${sw.name}`}
                    title={sw.name}
                    onClick={() =>
                      setVehicleCustomization(activeSpec.id, { colorHex: sw.hex })
                    }
                    className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                      activeCustom.colorHex.toLowerCase() === sw.hex.toLowerCase()
                        ? 'scale-110 border-cyan-300'
                        : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(['metallic', 'gloss', 'matte'] as PaintFinish[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() =>
                        setVehicleCustomization(activeSpec.id, { finish: f })
                      }
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                        activeCustom.finish === f
                          ? 'bg-cyan-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  {(['sport', 'classic', 'utility'] as WheelStyle[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() =>
                        setVehicleCustomization(activeSpec.id, { wheelStyle: w })
                      }
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                        activeCustom.wheelStyle === w
                          ? 'bg-cyan-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  <span className="flex justify-between">
                    <span>Window Tint</span>
                    <span className="font-mono-num text-cyan-300">
                      {Math.round(activeCustom.windowTint * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0.15}
                    max={0.95}
                    step={0.05}
                    value={activeCustom.windowTint}
                    onChange={(e) =>
                      setVehicleCustomization(activeSpec.id, {
                        windowTint: Number(e.target.value),
                      })
                    }
                    className="accent-cyan-400 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  <span className="flex justify-between">
                    <span>Stance</span>
                    <span className="font-mono-num text-cyan-300">
                      {activeCustom.stanceMm > 0 ? `+${activeCustom.stanceMm}` : activeCustom.stanceMm}mm
                    </span>
                  </span>
                  <input
                    type="range"
                    min={-35}
                    max={30}
                    step={5}
                    value={activeCustom.stanceMm}
                    onChange={(e) =>
                      setVehicleCustomization(activeSpec.id, {
                        stanceMm: Number(e.target.value),
                      })
                    }
                    className="accent-cyan-400 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {drawerTab === 'performance' && (
            <div className="grid grid-cols-1 gap-2">
              {upgradeCategories.map(({ key, label }) => {
                const tier = activeUpgrades[key] ?? 0;
                const cost = getUpgradeCostEgp(key, tier);
                const maxed = tier >= 3;

                return (
                  <div
                    key={key}
                    onMouseEnter={() => setHoveredUpgrade(key)}
                    onMouseLeave={() => setHoveredUpgrade(null)}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">
                        {label} · Tier {tier}/3
                      </div>
                      <div className="mt-1 flex gap-1">
                        {[0, 1, 2].map((idx) => (
                          <span
                            key={idx}
                            className={`h-1.5 w-6 rounded-full ${
                              idx < tier ? 'bg-cyan-400' : 'bg-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!isOwned || maxed}
                      onClick={() => buyUpgrade(activeSpec.id, key)}
                      className={`rounded-lg px-3 py-1.5 font-mono-num text-xs font-bold cursor-pointer ${
                        maxed
                          ? 'bg-slate-800 text-emerald-400 cursor-default'
                          : !isOwned
                            ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      }`}
                    >
                      {maxed ? 'MAX' : `${cost.toLocaleString()} EGP`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {drawerTab === 'plate' && (
            <div className="flex flex-col gap-2.5">
              {/* Live Mini Egyptian License Plate Preview */}
              <div className="mx-auto w-56 overflow-hidden rounded-lg border-2 border-slate-900 bg-slate-50 text-slate-950 shadow-md">
                <div
                  className="flex items-center justify-between px-2.5 py-1 text-[10px] font-bold text-white"
                  style={{ backgroundColor: plateBand.color }}
                >
                  <span>EGYPT</span>
                  <span>مصر · {plateBand.label}</span>
                </div>
                <div
                  dir="rtl"
                  className="flex items-center justify-center gap-3 py-1.5 font-arabic text-base font-extrabold tracking-wide"
                >
                  <span>{activeCustom.plate.digits || '٤٧٢٩'}</span>
                  <span className="h-4 w-px bg-slate-300" />
                  <span>{activeCustom.plate.letters || 'س ج أ'}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  <span>Arabic Letters</span>
                  <input
                    type="text"
                    maxLength={8}
                    value={activeCustom.plate.letters}
                    onChange={(e) =>
                      setVehicleCustomization(activeSpec.id, {
                        plate: {
                          ...activeCustom.plate,
                          letters: e.target.value,
                        },
                      })
                    }
                    className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-center font-arabic text-sm font-bold text-white"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-slate-300">
                  <span>Digits (4)</span>
                  <input
                    type="text"
                    maxLength={6}
                    value={activeCustom.plate.digits}
                    onChange={(e) =>
                      setVehicleCustomization(activeSpec.id, {
                        plate: {
                          ...activeCustom.plate,
                          digits: e.target.value,
                        },
                      })
                    }
                    className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-center font-arabic text-sm font-bold text-white"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-1">
                {LETTER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setVehicleCustomization(activeSpec.id, {
                        plate: { ...activeCustom.plate, letters: preset },
                      })
                    }
                    className="rounded-md bg-slate-800 px-2 py-1 font-arabic text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {GOVERNORATES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      setVehicleCustomization(activeSpec.id, {
                        plate: { ...activeCustom.plate, governorate: g.id },
                      })
                    }
                    className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      activeCustom.plate.governorate === g.id
                        ? 'ring-2 ring-cyan-400 bg-slate-800 text-white'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: g.color }}
                    />
                    <span>{g.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Horizontal Car Carousel */}
      <div
        className="pointer-events-auto flex items-center gap-2.5 overflow-x-auto rounded-2xl border border-white/15 p-2.5 shadow-2xl"
        style={{ backgroundColor: 'rgba(9, 16, 28, 0.80)' }}
      >
        {filtered.map((v) => {
          const owned = ownedVehicleIds.includes(v.id);
          const equipped = selectedVehicleId === v.id;
          const selected = activeSpec.id === v.id;
          const vColor = customizations[v.id]?.colorHex ?? v.defaultColor;

          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setGarageInspectId(v.id)}
              onMouseEnter={() => setHoveredCarId(v.id)}
              onMouseLeave={() => setHoveredCarId(null)}
              className={`flex min-w-[188px] max-w-[210px] shrink-0 flex-col justify-between gap-1.5 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                selected
                  ? 'border-cyan-400 bg-cyan-950/60'
                  : 'border-white/10 bg-slate-900/75 hover:bg-slate-800/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                  style={{ backgroundColor: vColor }}
                />
                {equipped ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300 whitespace-nowrap">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Equipped
                  </span>
                ) : owned ? (
                  <span className="text-[11px] font-semibold text-emerald-400 whitespace-nowrap">
                    Owned
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    {v.priceEgp.toLocaleString()}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <div className="truncate font-display text-xs font-bold text-white">
                  {v.name}
                </div>
                <div className="truncate text-[10px] text-slate-400">
                  {v.category} · {v.driveType} · {v.maxSpeedKmh} km/h
                </div>
              </div>
            </button>
          );
        })}

        <div className="hidden xl:flex shrink-0 items-center gap-1.5 px-2 text-[11px] text-slate-400">
          <Camera className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
          <span>360° Turntable</span>
        </div>
      </div>
    </div>
  );
};
