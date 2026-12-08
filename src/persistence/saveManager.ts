import { openDB, IDBPDatabase } from 'idb';
import { SaveData } from '../types/game';
import { VehicleCustomization } from '../types/vehicle';
import { VEHICLES } from '../data/vehicles';
import { createInitialContracts, DEFAULT_UPGRADES } from '../gameplay/rules';

const DB_NAME = 'egypt_highway_driver_db';
const DB_VERSION = 1;
const STORE_NAME = 'save_state';
const SAVE_KEY = 'player_profile';

export function createDefaultCustomization(vehicleId: string): VehicleCustomization {
  const v = VEHICLES.find((item) => item.id === vehicleId) ?? VEHICLES[0];
  return {
    colorHex: v.defaultColor,
    finish: v.id === 'egypt-microbus' ? 'gloss' : 'metallic',
    wheelStyle: v.defaultWheelStyle,
    windowTint: 0.72,
    stanceMm: 0,
    plate: {
      letters: v.id === 'egypt-microbus' ? 'أ ج ه' : 'س ج أ',
      digits: v.id === 'egypt-microbus' ? '٨١٤٢' : '٤٧٢٩',
      governorate: v.id === 'egypt-microbus' ? 'giza' : 'cairo',
    },
  };
}

export function createDefaultSaveData(): SaveData {
  const customizations: SaveData['customizations'] = {};
  const upgrades: SaveData['upgrades'] = {};
  for (const v of VEHICLES) {
    customizations[v.id] = createDefaultCustomization(v.id);
    upgrades[v.id] = { ...DEFAULT_UPGRADES };
  }

  return {
    version: 2,
    cashEgp: 45000,
    ownedVehicleIds: ['luxury-sedan', 'toyota-corolla'],
    selectedVehicleId: 'luxury-sedan',
    customizations,
    upgrades,
    selectedHighwayId: 'cairo-alex',
    selectedModeId: 'free-roam',
    bestScores: {},
    totalDistanceKm: 0,
    settings: {
      audioMuted: false,
      masterVolume: 0.75,
    },
    timeOfDayMode: 'auto',
    radioStation: 'cairo-synth',
    contracts: createInitialContracts(),
  };
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    });
  }
  return dbPromise;
}

export async function loadSaveData(): Promise<SaveData> {
  const defaults = createDefaultSaveData();
  try {
    if (typeof indexedDB === 'undefined') return defaults;
    const db = await getDb();
    const raw = (await db.get(STORE_NAME, SAVE_KEY)) as Partial<SaveData> | undefined;
    if (!raw) return defaults;

    const mergedCustomizations: Record<string, VehicleCustomization> = {
      ...defaults.customizations,
    };
    if (raw.customizations) {
      for (const [id, partial] of Object.entries(raw.customizations)) {
        const base = defaults.customizations[id] ?? createDefaultCustomization(id);
        mergedCustomizations[id] = {
          ...base,
          ...partial,
          plate: {
            ...base.plate,
            ...(partial?.plate ?? {}),
          },
        };
      }
    }

    return {
      ...defaults,
      ...raw,
      customizations: mergedCustomizations,
      upgrades: {
        ...defaults.upgrades,
        ...(raw.upgrades ?? {}),
      },
      bestScores: {
        ...defaults.bestScores,
        ...(raw.bestScores ?? {}),
      },
      settings: {
        ...defaults.settings,
        ...(raw.settings ?? {}),
      },
      contracts:
        Array.isArray(raw.contracts) && raw.contracts.length === 3
          ? raw.contracts
          : defaults.contracts,
      timeOfDayMode: raw.timeOfDayMode ?? defaults.timeOfDayMode,
      radioStation: raw.radioStation ?? defaults.radioStation,
    };
  } catch {
    return defaults;
  }
}

export async function persistSaveData(data: SaveData): Promise<void> {
  try {
    if (typeof indexedDB === 'undefined') return;
    const db = await getDb();
    await db.put(STORE_NAME, data, SAVE_KEY);
  } catch {
    // Graceful no-op if storage quota or private mode restricts IndexedDB
  }
}
