import { HighwayId } from './world';
import { VehicleCustomization, VehicleUpgrades } from './vehicle';

export type GameStateMode = 'title' | 'playing' | 'paused' | 'gameover';

export type GameModeId = 'free-roam' | 'near-miss-rush' | 'speed-trap-sprint';

export type CameraMode = 'chase' | 'hood' | 'bumper' | 'orbit' | 'showroom' | 'photo';

export type TimeOfDayMode = 'auto' | 'day' | 'sunset' | 'night';

export type RadioStationId = 'off' | 'cairo-synth' | 'nile-lofi' | 'desert-rock';

export interface ChallengeDefinition {
  id: GameModeId;
  name: string;
  arabicName: string;
  description: string;
  targetValue: number;
  timeLimitSec: number; // 0 = endless
  rewardEgp: number;
  unitLabel: string;
}

export interface ChallengeState {
  modeId: GameModeId;
  active: boolean;
  completed: boolean;
  failed: boolean;
  progress: number;
  target: number;
  timeRemainingSec: number;
  elapsedSec: number;
  nearMissCombo: number;
  maxCombo: number;
  speedTrapHits: number;
  rewardEarnedEgp: number;
  endReason?: string;
}

export type ContractMetric =
  | 'speed200_sec'
  | 'near_miss'
  | 'tolls'
  | 'wrong_way_km'
  | 'duel_win'
  | 'distance_km';

export interface DailyContract {
  id: string;
  title: string;
  arabicTitle: string;
  metric: ContractMetric;
  progress: number;
  target: number;
  rewardEgp: number;
}

export interface RivalDuelState {
  active: boolean;
  rivalName: string;
  distanceRemainingM: number;
  leadMeters: number; // positive = player ahead, negative = rival ahead
  wagerEgp: number;
}

export interface ToastMessage {
  id: number;
  title: string;
  subtitle?: string;
  amountEgp?: number;
  tone: 'info' | 'reward' | 'warning' | 'danger';
}

export interface TelemetrySnapshot {
  speedKmh: number;
  rpm: number; // 800..7600
  gear: number; // -1 = R, 0 = N, 1..6 = forward
  fuelRatio: number; // 0..1
  fuelLiters: number;
  engineTempC: number; // 75..130
  healthRatio: number; // 0..1
  distanceKm: number;
  cashEgp: number;
  headlightsOn: boolean;
  leftSignal: boolean;
  rightSignal: boolean;
  cameraMode: CameraMode;
  nearFuelPad: boolean;
  isRefueling: boolean;
  currentZoneLabel: string;
  activeSpeedLimitKmh: number;
  nitroRatio: number;
  nitroActive: boolean;
  drafting: boolean;
  wrongWay: boolean;
  wrongWayMultiplier: number;
  sandstormActive: boolean;
  policePursuitActive: boolean;
  policeTimeRemainingSec: number;
  duel: RivalDuelState;
  timeOfDayLabel: 'Day' | 'Sunset' | 'Night';
  radioStation: RadioStationId;
  rivalAhead: boolean;
}

export interface GameSettings {
  audioMuted: boolean;
  masterVolume: number;
}

export interface SaveData {
  version: number;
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
}
