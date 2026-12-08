import { create } from 'zustand';
import {
  CameraMode,
  ChallengeState,
  ContractMetric,
  DailyContract,
  GameModeId,
  GameSettings,
  GameStateMode,
  RadioStationId,
  SaveData,
  TelemetrySnapshot,
  TimeOfDayMode,
  ToastMessage,
} from '../types/game';
import {
  PaintFinish,
  UpgradeCategory,
  VehicleCustomization,
  VehicleUpgrades,
  WheelStyle,
} from '../types/vehicle';
import { HighwayId } from '../types/world';
import { getVehicleById } from '../data/vehicles';
import {
  advanceContracts,
  createInitialChallengeState,
  DEFAULT_UPGRADES,
  getUpgradeCostEgp,
} from '../gameplay/rules';
import {
  createDefaultCustomization,
  createDefaultSaveData,
  loadSaveData,
  persistSaveData,
} from '../persistence/saveManager';

interface GameStoreState {
  initialized: boolean;
  gameState: GameStateMode;
  garageOpen: boolean;
  garageInspectId: string;
  mapMenuOpen: boolean;
  photoMode: boolean;

  // Persistent profile
  cashEgp: number;
  ownedVehicleIds: string[];
  selectedVehicleId: string;
  customizations: Record<string, VehicleCustomization>;
  upgrades: Record<string, VehicleUpgrades>;
  selectedHighwayId: HighwayId;
  selectedModeId: GameModeId;
  bestScores: Record<string, number>;
  totalDistanceKm: number;
  settings: GameSettings;
  timeOfDayMode: TimeOfDayMode;
  radioStation: RadioStationId;
  contracts: DailyContract[];

  // Live run state
  telemetry: TelemetrySnapshot;
  challenge: ChallengeState;
  toasts: ToastMessage[];

  // Engine callbacks registered on mount
  onRepairRequested?: () => void;
  onVehicleChanged?: () => void;
  onWorldResetRequested?: () => void;
  onCameraCycleRequested?: () => void;
  onRefuelRequested?: () => void;
  onRecoverRequested?: () => void;

  // Actions
  hydrateFromSave: () => Promise<void>;
  setEngineHooks: (hooks: {
    onRepairRequested: () => void;
    onVehicleChanged: () => void;
    onWorldResetRequested: () => void;
    onCameraCycleRequested: () => void;
    onRefuelRequested: () => void;
    onRecoverRequested: () => void;
  }) => void;
  setGameState: (state: GameStateMode) => void;
  setGarageOpen: (open: boolean) => void;
  setGarageInspectId: (vehicleId: string) => void;
  setMapMenuOpen: (open: boolean) => void;
  setPhotoMode: (active: boolean) => void;
  updateTelemetry: (partial: Partial<TelemetrySnapshot>) => void;
  setChallengeState: (challenge: ChallengeState) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: number) => void;
  addCash: (amount: number) => void;
  spendCash: (amount: number) => boolean;
  buyVehicle: (vehicleId: string) => boolean;
  selectVehicle: (vehicleId: string) => void;
  setVehiclePaint: (
    vehicleId: string,
    colorHex: string,
    finish?: PaintFinish,
    wheelStyle?: WheelStyle,
  ) => void;
  setVehicleCustomization: (
    vehicleId: string,
    partial: Partial<VehicleCustomization>,
  ) => void;
  buyUpgrade: (vehicleId: string, category: UpgradeCategory) => boolean;
  selectHighwayAndMode: (highwayId: HighwayId, modeId: GameModeId) => void;
  recordBestScore: (key: string, score: number) => void;
  toggleMute: () => void;
  setMasterVolume: (vol: number) => void;
  setTimeOfDayMode: (mode: TimeOfDayMode) => void;
  cycleTimeOfDayMode: () => void;
  cycleRadioStation: () => void;
  applyContractProgress: (metric: ContractMetric, delta: number) => void;
  triggerRepair: () => void;
  triggerRefuel: () => void;
  triggerRecoverVehicle: () => void;
  triggerRestart: () => void;
  cycleCamera: () => void;
}

const initialSave = createDefaultSaveData();
let nextToastId = 1;

const RADIO_ORDER: RadioStationId[] = [
  'cairo-synth',
  'nile-lofi',
  'desert-rock',
  'off',
];

const TIME_ORDER: TimeOfDayMode[] = ['auto', 'day', 'sunset', 'night'];

function extractSaveData(s: GameStoreState): SaveData {
  return {
    version: 2,
    cashEgp: s.cashEgp,
    ownedVehicleIds: s.ownedVehicleIds,
    selectedVehicleId: s.selectedVehicleId,
    customizations: s.customizations,
    upgrades: s.upgrades,
    selectedHighwayId: s.selectedHighwayId,
    selectedModeId: s.selectedModeId,
    bestScores: s.bestScores,
    totalDistanceKm: s.totalDistanceKm,
    settings: s.settings,
    timeOfDayMode: s.timeOfDayMode,
    radioStation: s.radioStation,
    contracts: s.contracts,
  };
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  initialized: false,
  gameState: 'title',
  garageOpen: false,
  garageInspectId: initialSave.selectedVehicleId,
  mapMenuOpen: false,
  photoMode: false,

  cashEgp: initialSave.cashEgp,
  ownedVehicleIds: initialSave.ownedVehicleIds,
  selectedVehicleId: initialSave.selectedVehicleId,
  customizations: initialSave.customizations,
  upgrades: initialSave.upgrades,
  selectedHighwayId: initialSave.selectedHighwayId,
  selectedModeId: initialSave.selectedModeId,
  bestScores: initialSave.bestScores,
  totalDistanceKm: initialSave.totalDistanceKm,
  settings: initialSave.settings,
  timeOfDayMode: initialSave.timeOfDayMode,
  radioStation: initialSave.radioStation,
  contracts: initialSave.contracts,

  telemetry: {
    speedKmh: 0,
    rpm: 850,
    gear: 1,
    fuelRatio: 1,
    fuelLiters: getVehicleById(initialSave.selectedVehicleId).fuelCapacityL,
    engineTempC: 88,
    healthRatio: 1,
    distanceKm: 0,
    cashEgp: initialSave.cashEgp,
    headlightsOn: true,
    leftSignal: false,
    rightSignal: false,
    cameraMode: 'chase',
    nearFuelPad: false,
    isRefueling: false,
    currentZoneLabel: 'Cairo–Alexandria Desert Road',
    activeSpeedLimitKmh: 120,
    nitroRatio: 0.35,
    nitroActive: false,
    drafting: false,
    wrongWay: false,
    wrongWayMultiplier: 1,
    sandstormActive: false,
    policePursuitActive: false,
    policeTimeRemainingSec: 0,
    duel: {
      active: false,
      rivalName: '',
      distanceRemainingM: 0,
      leadMeters: 0,
      wagerEgp: 5000,
    },
    timeOfDayLabel: 'Day',
    radioStation: initialSave.radioStation,
    rivalAhead: false,
  },

  challenge: createInitialChallengeState(initialSave.selectedModeId),
  toasts: [],

  hydrateFromSave: async () => {
    const loaded = await loadSaveData();
    set((state) => ({
      initialized: true,
      cashEgp: loaded.cashEgp,
      ownedVehicleIds: loaded.ownedVehicleIds,
      selectedVehicleId: loaded.selectedVehicleId,
      garageInspectId: loaded.selectedVehicleId,
      customizations: loaded.customizations,
      upgrades: loaded.upgrades,
      selectedHighwayId: loaded.selectedHighwayId,
      selectedModeId: loaded.selectedModeId,
      bestScores: loaded.bestScores,
      totalDistanceKm: loaded.totalDistanceKm,
      settings: loaded.settings,
      timeOfDayMode: loaded.timeOfDayMode,
      radioStation: loaded.radioStation,
      contracts: loaded.contracts,
      challenge: createInitialChallengeState(loaded.selectedModeId),
      telemetry: {
        ...state.telemetry,
        cashEgp: loaded.cashEgp,
        fuelLiters: getVehicleById(loaded.selectedVehicleId).fuelCapacityL,
        radioStation: loaded.radioStation,
      },
    }));
  },

  setEngineHooks: (hooks) => set(hooks),

  setGameState: (gameState) => {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = gameState;
    }
    set({ gameState, photoMode: false });
  },

  setGarageOpen: (garageOpen) =>
    set((s) => ({
      garageOpen,
      photoMode: false,
      garageInspectId: garageOpen ? s.selectedVehicleId : s.garageInspectId,
    })),

  setGarageInspectId: (garageInspectId) => set({ garageInspectId }),

  setMapMenuOpen: (mapMenuOpen) => set({ mapMenuOpen, photoMode: false }),

  setPhotoMode: (photoMode) => set({ photoMode }),

  updateTelemetry: (partial) =>
    set((state) => ({
      telemetry: { ...state.telemetry, ...partial },
    })),

  setChallengeState: (challenge) => set({ challenge }),

  pushToast: (toast) => {
    const id = nextToastId++;
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { ...toast, id }],
    }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, 3200);
    }
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  addCash: (amount) => {
    if (amount <= 0) return;
    set((state) => {
      const cashEgp = Math.round(state.cashEgp + amount);
      const next = {
        ...state,
        cashEgp,
        telemetry: { ...state.telemetry, cashEgp },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
  },

  spendCash: (amount) => {
    const current = get().cashEgp;
    if (current < amount) return false;
    set((state) => {
      const cashEgp = Math.round(state.cashEgp - amount);
      const next = {
        ...state,
        cashEgp,
        telemetry: { ...state.telemetry, cashEgp },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
    return true;
  },

  buyVehicle: (vehicleId) => {
    const spec = getVehicleById(vehicleId);
    const state = get();
    if (state.ownedVehicleIds.includes(vehicleId)) {
      get().selectVehicle(vehicleId);
      return true;
    }
    if (state.cashEgp < spec.priceEgp) {
      get().pushToast({
        title: 'Insufficient EGP',
        subtitle: `Need ${spec.priceEgp.toLocaleString()} EGP for ${spec.name}`,
        tone: 'warning',
      });
      return false;
    }
    set((s) => {
      const cashEgp = s.cashEgp - spec.priceEgp;
      const ownedVehicleIds = [...s.ownedVehicleIds, vehicleId];
      const next = {
        ...s,
        cashEgp,
        ownedVehicleIds,
        selectedVehicleId: vehicleId,
        garageInspectId: vehicleId,
        telemetry: {
          ...s.telemetry,
          cashEgp,
          fuelLiters: spec.fuelCapacityL,
          fuelRatio: 1,
          healthRatio: 1,
          engineTempC: 88,
        },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
    get().onVehicleChanged?.();
    get().pushToast({
      title: `Purchased ${spec.name}`,
      subtitle: 'Equipped and ready on the highway',
      tone: 'reward',
    });
    return true;
  },

  selectVehicle: (vehicleId) => {
    const state = get();
    if (!state.ownedVehicleIds.includes(vehicleId)) return;
    const spec = getVehicleById(vehicleId);
    set((s) => {
      const next = {
        ...s,
        selectedVehicleId: vehicleId,
        garageInspectId: vehicleId,
        telemetry: {
          ...s.telemetry,
          fuelLiters: spec.fuelCapacityL,
          fuelRatio: 1,
          healthRatio: 1,
          engineTempC: 88,
        },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
    get().onVehicleChanged?.();
  },

  setVehiclePaint: (vehicleId, colorHex, finish, wheelStyle) => {
    get().setVehicleCustomization(vehicleId, {
      colorHex,
      ...(finish ? { finish } : {}),
      ...(wheelStyle ? { wheelStyle } : {}),
    });
  },

  setVehicleCustomization: (vehicleId, partial) => {
    set((s) => {
      const prev =
        s.customizations[vehicleId] ?? createDefaultCustomization(vehicleId);
      const updated: VehicleCustomization = {
        ...prev,
        ...partial,
        plate: {
          ...prev.plate,
          ...(partial.plate ?? {}),
        },
      };
      const next = {
        ...s,
        customizations: {
          ...s.customizations,
          [vehicleId]: updated,
        },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
  },

  buyUpgrade: (vehicleId, category) => {
    const state = get();
    const currentUpgrades = state.upgrades[vehicleId] ?? { ...DEFAULT_UPGRADES };
    const tier = currentUpgrades[category];
    if (tier >= 3) return false;
    const cost = getUpgradeCostEgp(category, tier);
    if (state.cashEgp < cost) {
      get().pushToast({
        title: 'Not enough EGP',
        subtitle: `Upgrade costs ${cost.toLocaleString()} EGP`,
        tone: 'warning',
      });
      return false;
    }

    set((s) => {
      const cashEgp = s.cashEgp - cost;
      const updated: VehicleUpgrades = {
        ...(s.upgrades[vehicleId] ?? { ...DEFAULT_UPGRADES }),
        [category]: tier + 1,
      };
      const next = {
        ...s,
        cashEgp,
        upgrades: {
          ...s.upgrades,
          [vehicleId]: updated,
        },
        telemetry: { ...s.telemetry, cashEgp },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
    get().pushToast({
      title: `${category.toUpperCase()} Tier ${tier + 1} Installed`,
      tone: 'reward',
    });
    return true;
  },

  selectHighwayAndMode: (highwayId, modeId) => {
    set((s) => {
      const next = {
        ...s,
        selectedHighwayId: highwayId,
        selectedModeId: modeId,
        challenge: createInitialChallengeState(modeId),
        mapMenuOpen: false,
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
    get().onWorldResetRequested?.();
  },

  recordBestScore: (key, score) => {
    set((s) => {
      const prev = s.bestScores[key] ?? 0;
      if (score <= prev) return s;
      const next = {
        ...s,
        bestScores: { ...s.bestScores, [key]: score },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
  },

  toggleMute: () => {
    set((s) => {
      const next = {
        ...s,
        settings: { ...s.settings, audioMuted: !s.settings.audioMuted },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
  },

  setMasterVolume: (masterVolume) => {
    set((s) => {
      const next = {
        ...s,
        settings: { ...s.settings, masterVolume },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
  },

  setTimeOfDayMode: (timeOfDayMode) => {
    set((s) => {
      const next = { ...s, timeOfDayMode };
      void persistSaveData(extractSaveData(next));
      return next;
    });
  },

  cycleTimeOfDayMode: () => {
    const cur = get().timeOfDayMode;
    const nextMode = TIME_ORDER[(TIME_ORDER.indexOf(cur) + 1) % TIME_ORDER.length];
    get().setTimeOfDayMode(nextMode);
  },

  cycleRadioStation: () => {
    const cur = get().radioStation;
    const nextStation =
      RADIO_ORDER[(RADIO_ORDER.indexOf(cur) + 1) % RADIO_ORDER.length];
    set((s) => {
      const next = {
        ...s,
        radioStation: nextStation,
        telemetry: { ...s.telemetry, radioStation: nextStation },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });
  },

  applyContractProgress: (metric, delta) => {
    if (delta <= 0) return;
    const state = get();
    const res = advanceContracts(state.contracts, metric, delta);
    if (res.nextContracts === state.contracts) return;

    set((s) => {
      const cashEgp = Math.round(s.cashEgp + res.totalRewardEgp);
      const next = {
        ...s,
        cashEgp,
        contracts: res.nextContracts,
        telemetry: { ...s.telemetry, cashEgp },
      };
      void persistSaveData(extractSaveData(next));
      return next;
    });

    for (const c of res.completedContracts) {
      get().pushToast({
        title: `Contract Complete: ${c.title}`,
        subtitle: 'New highway contract assigned',
        amountEgp: c.rewardEgp,
        tone: 'reward',
      });
    }
  },

  triggerRepair: () => {
    get().onRepairRequested?.();
  },

  triggerRefuel: () => {
    get().onRefuelRequested?.();
  },

  triggerRecoverVehicle: () => {
    get().onRecoverRequested?.();
  },

  triggerRestart: () => {
    const modeId = get().selectedModeId;
    set({
      challenge: createInitialChallengeState(modeId),
    });
    get().onWorldResetRequested?.();
  },

  cycleCamera: () => {
    get().onCameraCycleRequested?.();
  },
}));

export type { CameraMode };
