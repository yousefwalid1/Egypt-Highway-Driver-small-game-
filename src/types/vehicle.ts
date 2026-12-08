export type VehicleCategory =
  | 'Economy'
  | 'Sedan'
  | 'Sports'
  | 'Luxury'
  | 'SUV'
  | 'Commercial';

export type PaintFinish = 'metallic' | 'gloss' | 'matte';

export type UpgradeCategory = 'engine' | 'brakes' | 'handling' | 'turbo';

export type WheelStyle = 'sport' | 'classic' | 'utility';

export type PlateGovernorate = 'cairo' | 'giza' | 'alex' | 'luxor' | 'diplomatic';

export interface CustomPlateConfig {
  letters: string;
  digits: string;
  governorate: PlateGovernorate;
}

export type VehicleBodyShape =
  | 'luxury-sedan'
  | 'sedan'
  | 'compact'
  | 'coupe'
  | 'suv'
  | 'microbus';

export interface VehicleUpgrades {
  engine: number; // 0..3
  brakes: number; // 0..3
  handling: number; // 0..3
  turbo: number; // 0..3
}

export interface VehicleCustomization {
  colorHex: string;
  finish: PaintFinish;
  wheelStyle: WheelStyle;
  windowTint: number; // 0.15 .. 0.95
  stanceMm: number; // -45 .. +20
  plate: CustomPlateConfig;
}

export interface VehicleSpec {
  id: string;
  name: string;
  arabicName: string;
  category: VehicleCategory;
  bodyShape: VehicleBodyShape;
  tagline: string;
  priceEgp: number;
  defaultColor: string;
  defaultWheelStyle: WheelStyle;
  // Dimensions in meters
  width: number;
  height: number;
  length: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelBase: number;
  trackWidth: number;
  groundClearance: number;
  // Physics tuning
  maxSpeedKmh: number;
  engineForce: number;
  massKg: number;
  brakeForce: number;
  steerSensitivity: number;
  suspensionStiffness: number;
  suspensionDamping: number;
  fuelCapacityL: number;
  fuelConsumptionRate: number; // L per 100 km baseline
  driveType: 'FWD' | 'RWD' | 'AWD';
  hasTurbo: boolean;
}
