import {
  ChallengeState,
  ContractMetric,
  DailyContract,
  GameModeId,
} from '../types/game';
import { UpgradeCategory, VehicleSpec, VehicleUpgrades } from '../types/vehicle';

export const DEFAULT_UPGRADES: VehicleUpgrades = {
  engine: 0,
  brakes: 0,
  handling: 0,
  turbo: 0,
};

export interface EffectiveVehicleStats {
  maxSpeedKmh: number;
  engineForce: number;
  brakeForce: number;
  steerSensitivity: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  hasTurbo: boolean;
}

export function computeEffectiveVehicleStats(
  spec: VehicleSpec,
  upgrades?: Partial<VehicleUpgrades>,
): EffectiveVehicleStats {
  const u = {
    engine: upgrades?.engine ?? 0,
    brakes: upgrades?.brakes ?? 0,
    handling: upgrades?.handling ?? 0,
    turbo: upgrades?.turbo ?? 0,
  };

  const maxSpeedKmh = Math.round(
    spec.maxSpeedKmh * (1 + u.engine * 0.065 + u.turbo * 0.055),
  );
  const engineForce = Math.round(
    spec.engineForce * (1 + u.engine * 0.12 + u.turbo * 0.1),
  );
  const brakeForce = Math.round(spec.brakeForce * (1 + u.brakes * 0.16));
  const steerSensitivity = Number(
    (spec.steerSensitivity * (1 + u.handling * 0.08)).toFixed(3),
  );
  const suspensionStiffness = Number(
    (spec.suspensionStiffness * (1 + u.handling * 0.09)).toFixed(2),
  );
  const suspensionDamping = Number(
    (spec.suspensionDamping * (1 + u.handling * 0.07)).toFixed(2),
  );

  return {
    maxSpeedKmh,
    engineForce,
    brakeForce,
    steerSensitivity,
    suspensionStiffness,
    suspensionDamping,
    hasTurbo: spec.hasTurbo || u.turbo > 0,
  };
}

/**
 * Accessible Tier-1 upgrades (700–1,500 EGP) so players progress within 2 minutes.
 */
export function getUpgradeCostEgp(
  category: UpgradeCategory,
  currentTier: number,
): number {
  if (currentTier >= 3) return 0;
  const tier1Cost: Record<UpgradeCategory, number> = {
    brakes: 700,
    handling: 900,
    engine: 1200,
    turbo: 1500,
  };
  const tierMultipliers = [1, 2.4, 4.2];
  return Math.round(tier1Cost[category] * tierMultipliers[currentTier]);
}

export function computeRepairCostEgp(
  healthRatio: number,
  engineTempC: number,
): number {
  const damage = Math.max(0, 1 - healthRatio);
  const overheatPenalty = Math.max(0, engineTempC - 102) * 12;
  if (damage < 0.02 && overheatPenalty < 10) return 0;
  return Math.max(150, Math.round(damage * 2400 + overheatPenalty));
}

export function computeGearAndRpm(
  speedKmh: number,
  maxSpeedKmh: number,
  throttle: number,
  isReversing: boolean,
): { gear: number; rpm: number } {
  if (isReversing) {
    const revRpm = Math.min(5800, 950 + Math.abs(speedKmh) * 90);
    return { gear: -1, rpm: Math.round(revRpm) };
  }
  const absSpeed = Math.abs(speedKmh);
  if (absSpeed < 2 && throttle < 0.05) {
    return { gear: 1, rpm: 850 };
  }

  const ratio = Math.min(1.05, absSpeed / Math.max(100, maxSpeedKmh));
  const gearThresholds = [0, 0.16, 0.32, 0.5, 0.7, 0.86, 1.2];
  let gear = 1;
  for (let i = 1; i <= 6; i++) {
    if (ratio >= gearThresholds[i - 1]) {
      gear = i;
    }
  }
  const low = gearThresholds[gear - 1];
  const high = gearThresholds[gear];
  const inGearRatio = Math.max(0, Math.min(1, (ratio - low) / (high - low)));
  const baseRpm = 1800 + inGearRatio * 4800 + throttle * 550;
  return {
    gear,
    rpm: Math.round(Math.max(850, Math.min(7600, baseRpm))),
  };
}

export function stepFuelAndTemp(params: {
  fuelLiters: number;
  fuelCapacityL: number;
  consumptionRatePer100Km: number;
  engineTempC: number;
  healthRatio: number;
  speedKmh: number;
  throttle: number;
  nitroActive?: boolean;
  dt: number;
}): { fuelLiters: number; engineTempC: number } {
  const {
    fuelLiters,
    fuelCapacityL,
    consumptionRatePer100Km,
    engineTempC,
    healthRatio,
    speedKmh,
    throttle,
    nitroActive = false,
    dt,
  } = params;

  // Scaled highway consumption so fuel visibly drains over ~15-25 km of fast driving
  // (8-12+ minutes of continuous highway cruising) and Misr Fuel stations remain useful.
  const distKmStep = (Math.abs(speedKmh) / 3600) * dt;
  const loadMultiplier =
    0.75 +
    throttle * 0.95 +
    (speedKmh > 160 ? 0.35 : 0) +
    (nitroActive ? 1.25 : 0);
  const idleBurn = (0.002 + throttle * 0.012) * dt;
  const highwayBurn = (distKmStep * consumptionRatePer100Km * 6.5 * loadMultiplier) / 100;
  const burned = highwayBurn + idleBurn;
  const nextFuel = Math.max(0, Math.min(fuelCapacityL, fuelLiters - burned));

  // Normal operating temp 88-92C; rises if damaged & pushing hard or using Nitro
  const damageHeat = (1 - healthRatio) * 28;
  const loadHeat = throttle * 7 + (speedKmh > 170 ? 6 : 0) + (nitroActive ? 8 : 0);
  const cooling = Math.min(10, Math.abs(speedKmh) * 0.045);
  const targetTemp = Math.min(
    130,
    Math.max(84, 88 + damageHeat + loadHeat - cooling * 0.35),
  );
  const nextTemp =
    engineTempC + (targetTemp - engineTempC) * Math.min(1, dt * 0.65);

  return {
    fuelLiters: nextFuel,
    engineTempC: Number(nextTemp.toFixed(2)),
  };
}

export function stepNitroState(params: {
  nitroRatio: number;
  drafting: boolean;
  firing: boolean;
  speedKmh: number;
  dt: number;
}): { nitroRatio: number; nitroActive: boolean } {
  const { nitroRatio, drafting, firing, speedKmh, dt } = params;
  const canFire = firing && nitroRatio > 0.04 && speedKmh > 20;
  if (canFire) {
    const next = Math.max(0, nitroRatio - dt * 0.28);
    return { nitroRatio: next, nitroActive: next > 0.005 };
  }
  const passiveCharge = speedKmh > 100 ? dt * 0.015 : 0;
  const draftCharge = drafting ? dt * 0.24 : 0;
  return {
    nitroRatio: Math.min(1, nitroRatio + passiveCharge + draftCharge),
    nitroActive: false,
  };
}

/**
 * Rebalanced 5x EGP payouts for Near-Misses ("تعدية على الشعرة"), scaling up to 10x combo!
 */
export function computeNearMissReward(
  speedKmh: number,
  comboCount: number,
): number {
  if (speedKmh < 85) return 0;
  const speedBonus = Math.round((speedKmh - 80) * 14);
  const clampedCombo = Math.min(10, Math.max(1, comboCount));
  const comboMultiplier = speedKmh >= 110 ? clampedCombo : Math.min(4, 1 + clampedCombo * 0.35);
  return Math.round((360 + speedBonus) * comboMultiplier);
}

const CONTRACT_POOL: Omit<DailyContract, 'progress'>[] = [
  {
    id: 'c_speed200',
    title: 'Hit 200 km/h for 5s',
    arabicTitle: 'سرعة ٢٠٠ كم/س لمدة ٥ ثوانٍ',
    metric: 'speed200_sec',
    target: 5,
    rewardEgp: 2500,
  },
  {
    id: 'c_nearmiss8',
    title: '8 Near-Misses',
    arabicTitle: '٨ تعديات على الشعرة',
    metric: 'near_miss',
    target: 8,
    rewardEgp: 3500,
  },
  {
    id: 'c_tolls2',
    title: 'Pass 2 Toll Gates',
    arabicTitle: 'عبور ٢ بوابة كارتة',
    metric: 'tolls',
    target: 2,
    rewardEgp: 1500,
  },
  {
    id: 'c_wrongway',
    title: 'Wrong-Way Run 1.0 km',
    arabicTitle: 'عكس الاتجاه ١.٠ كم',
    metric: 'wrong_way_km',
    target: 1.0,
    rewardEgp: 3000,
  },
  {
    id: 'c_duel1',
    title: 'Win 1 Rival Duel',
    arabicTitle: 'اكسب سباق طريق واحد',
    metric: 'duel_win',
    target: 1,
    rewardEgp: 5000,
  },
  {
    id: 'c_dist4',
    title: 'Cruise 4.0 km',
    arabicTitle: 'اقطع مسافة ٤.٠ كم',
    metric: 'distance_km',
    target: 4.0,
    rewardEgp: 2200,
  },
];

export function createInitialContracts(): DailyContract[] {
  return CONTRACT_POOL.slice(0, 3).map((c) => ({ ...c, progress: 0 }));
}

export function advanceContracts(
  contracts: DailyContract[],
  metric: ContractMetric,
  delta: number,
): {
  nextContracts: DailyContract[];
  completedContracts: DailyContract[];
  totalRewardEgp: number;
} {
  if (delta <= 0) {
    return { nextContracts: contracts, completedContracts: [], totalRewardEgp: 0 };
  }

  let changed = false;
  const completedContracts: DailyContract[] = [];
  let totalRewardEgp = 0;
  const activeIds = new Set(contracts.map((c) => c.id));

  const nextContracts = contracts.map((c) => {
    if (c.metric !== metric) return c;
    changed = true;
    const nextProg = c.progress + delta;
    if (nextProg >= c.target) {
      completedContracts.push({ ...c, progress: c.target });
      totalRewardEgp += c.rewardEgp;
      // Rotate in a fresh contract from pool not currently active
      const poolIdx = CONTRACT_POOL.findIndex((p) => p.id === c.id);
      let replacement = CONTRACT_POOL[(poolIdx + 3) % CONTRACT_POOL.length];
      for (let i = 1; i <= CONTRACT_POOL.length; i++) {
        const cand = CONTRACT_POOL[(poolIdx + i) % CONTRACT_POOL.length];
        if (!activeIds.has(cand.id)) {
          replacement = cand;
          break;
        }
      }
      activeIds.delete(c.id);
      activeIds.add(replacement.id);
      return { ...replacement, progress: 0 };
    }
    return { ...c, progress: Number(nextProg.toFixed(3)) };
  });

  return {
    nextContracts: changed ? nextContracts : contracts,
    completedContracts,
    totalRewardEgp,
  };
}

export function createInitialChallengeState(
  modeId: GameModeId,
): ChallengeState {
  if (modeId === 'near-miss-rush') {
    return {
      modeId,
      active: true,
      completed: false,
      failed: false,
      progress: 0,
      target: 10,
      timeRemainingSec: 90,
      elapsedSec: 0,
      nearMissCombo: 0,
      maxCombo: 0,
      speedTrapHits: 0,
      rewardEarnedEgp: 0,
    };
  }
  if (modeId === 'speed-trap-sprint') {
    return {
      modeId,
      active: true,
      completed: false,
      failed: false,
      progress: 0,
      target: 5,
      timeRemainingSec: 110,
      elapsedSec: 0,
      nearMissCombo: 0,
      maxCombo: 0,
      speedTrapHits: 0,
      rewardEarnedEgp: 0,
    };
  }
  return {
    modeId: 'free-roam',
    active: true,
    completed: false,
    failed: false,
    progress: 0,
    target: 0,
    timeRemainingSec: 0,
    elapsedSec: 0,
    nearMissCombo: 0,
    maxCombo: 0,
    speedTrapHits: 0,
    rewardEarnedEgp: 0,
  };
}

export function advanceChallengeTimer(
  state: ChallengeState,
  dt: number,
): ChallengeState {
  if (!state.active || state.completed || state.failed) return state;
  const elapsedSec = state.elapsedSec + dt;
  if (state.modeId === 'free-roam') {
    return { ...state, elapsedSec };
  }
  const timeRemainingSec = Math.max(0, state.timeRemainingSec - dt);
  if (timeRemainingSec <= 0 && state.progress < state.target) {
    return {
      ...state,
      elapsedSec,
      timeRemainingSec: 0,
      active: false,
      failed: true,
      endReason: 'Time expired before reaching the target.',
    };
  }
  return {
    ...state,
    elapsedSec,
    timeRemainingSec,
  };
}
