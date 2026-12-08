export type HighwayId =
  | 'cairo-alex'
  | 'cairo-ring'
  | 'cairo-sokhna'
  | 'cairo-ismailia'
  | 'alex-corniche';

export type LandmarkTheme =
  | 'desert'
  | 'urban-ring'
  | 'red-sea'
  | 'canal'
  | 'coastal';

export interface SignDestination {
  arabicPrimary: string;
  englishPrimary: string;
  arabicSecondary: string;
  englishSecondary: string;
  distanceKm: number;
}

export interface HighwayDefinition {
  id: HighwayId;
  name: string;
  arabicName: string;
  description: string;
  lanesPerDirection: number;
  laneWidth: number;
  medianWidth: number;
  shoulderWidth: number;
  speedLimitKmh: number;
  tollFeeEgp: number;
  tollIntervalChunks: number;
  fuelIntervalChunks: number;
  skyTopColor: string;
  skyHorizonColor: string;
  fogColor: string;
  fogDensity: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunColor: string;
  sandColor: string;
  asphaltColor: string;
  theme: LandmarkTheme;
  trafficDensity: number; // 0.5..1.5 multiplier
  signDestinations: SignDestination[];
}

export type ChunkType =
  | 'standard'
  | 'fuel-station'
  | 'toll-gate'
  | 'overpass'
  | 'construction';

export interface InteractiveZone {
  id: string;
  type: 'fuel-pad' | 'toll-gate' | 'speed-trap';
  zStart: number;
  zEnd: number;
  xMin: number;
  xMax: number;
  feeEgp?: number;
  targetSpeedKmh?: number;
  triggered: boolean;
}
