import React from 'react';
import {
  Camera,
  Fuel,
  Image as ImageIcon,
  Map as MapIcon,
  Pause,
  Radio,
  ShieldAlert,
  Sun,
  Swords,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { getHighwayById } from '../data/highways';
import { getChallengeById } from '../data/challenges';
import { InputManager } from '../engine/InputManager';
import { TopActionBar } from './TopActionBar';
import { SpeedometerCluster } from './SpeedometerCluster';
import { NotificationToast } from './NotificationToast';
import { RadioStationId } from '../types/game';

interface HUDProps {
  inputManager: InputManager | null;
}

const RADIO_LABELS: Record<RadioStationId, string> = {
  'cairo-synth': 'Cairo Synth',
  'nile-lofi': 'Nile Lo-Fi',
  'desert-rock': 'Desert Rock',
  off: 'Radio Off',
};

export const HUD: React.FC<HUDProps> = ({ inputManager }) => {
  const telemetry = useGameStore((s) => s.telemetry);
  const challenge = useGameStore((s) => s.challenge);
  const contracts = useGameStore((s) => s.contracts);
  const selectedHighwayId = useGameStore((s) => s.selectedHighwayId);
  const audioMuted = useGameStore((s) => s.settings.audioMuted);
  const timeOfDayMode = useGameStore((s) => s.timeOfDayMode);

  const setMapMenuOpen = useGameStore((s) => s.setMapMenuOpen);
  const setGameState = useGameStore((s) => s.setGameState);
  const setPhotoMode = useGameStore((s) => s.setPhotoMode);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const cycleCamera = useGameStore((s) => s.cycleCamera);
  const cycleTimeOfDayMode = useGameStore((s) => s.cycleTimeOfDayMode);
  const cycleRadioStation = useGameStore((s) => s.cycleRadioStation);
  const triggerRefuel = useGameStore((s) => s.triggerRefuel);
  const triggerRecoverVehicle = useGameStore((s) => s.triggerRecoverVehicle);
  const triggerRepair = useGameStore((s) => s.triggerRepair);

  const highway = getHighwayById(selectedHighwayId);
  const challengeDef = getChallengeById(challenge.modeId);

  const healthPct = Math.round(telemetry.healthRatio * 100);
  const healthColor =
    healthPct > 60
      ? 'bg-emerald-400'
      : healthPct > 30
        ? 'bg-amber-400'
        : 'bg-rose-500';

  const setTouch = (
    key: 'throttle' | 'brake' | 'left' | 'right' | 'nitro',
    pressed: boolean,
  ) => {
    if (!inputManager) return;
    inputManager.touchState[key] = pressed;
  };

  const needsRecovery =
    telemetry.fuelRatio <= 0.02 ||
    telemetry.healthRatio <= 0.15 ||
    telemetry.engineTempC >= 120;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-5">
      {/* Top Row: Left Economy/Contracts | Center REPAIR & Select car | Right Utilities */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left Compact Economy, Contracts & Active Event Banners */}
        <div className="flex flex-col gap-1.5">
          <div
            className="pointer-events-auto flex max-w-[210px] sm:max-w-[270px] flex-col gap-1 sm:gap-1.5 rounded-xl border border-white/15 px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 text-slate-100 shadow-md"
            style={{ backgroundColor: 'rgba(11, 19, 32, 0.76)' }}
          >
            <div className="flex items-baseline justify-between gap-2 sm:gap-3">
              <span
                className="font-mono-num text-sm sm:text-lg font-bold tracking-tight text-amber-300 whitespace-nowrap"
                aria-label="Cash balance"
              >
                {telemetry.cashEgp.toLocaleString()} EGP
              </span>
              <span className="text-[11px] sm:text-xs text-slate-300 tabular-nums whitespace-nowrap">
                {telemetry.distanceKm.toFixed(1)} km
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-300">
              <span className="font-medium text-white truncate max-w-[115px] sm:max-w-[175px]">
                {highway.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums whitespace-nowrap shrink-0">
                {highway.speedLimitKmh}
              </span>
            </div>

            {/* Chassis Integrity Bar */}
            <div className="mt-0.5 flex items-center gap-1.5 sm:gap-2">
              <span className="text-[10px] sm:text-[11px] font-medium text-slate-300">
                Body
              </span>
              <div className="h-1.5 w-16 sm:w-24 overflow-hidden rounded-full bg-slate-700/80">
                <div
                  className={`h-full transition-all duration-150 ${healthColor}`}
                  style={{ width: `${healthPct}%` }}
                />
              </div>
              <span className="font-mono-num text-[10px] sm:text-[11px] text-slate-200">
                {healthPct}%
              </span>
            </div>

            {/* Active Challenge or Combo */}
            {challenge.modeId !== 'free-roam' ? (
              <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-1 text-[11px] sm:text-xs">
                <span className="font-semibold text-cyan-300 truncate">
                  {challengeDef.name}
                </span>
                <span className="font-mono-num text-white whitespace-nowrap shrink-0">
                  {challenge.progress}/{challenge.target} ·{' '}
                  {Math.ceil(challenge.timeRemainingSec)}s
                </span>
              </div>
            ) : (
              challenge.nearMissCombo > 0 && (
                <div className="mt-1 border-t border-white/10 pt-1 text-[11px] sm:text-xs font-semibold text-amber-300">
                  تعدية على الشعرة · ×{challenge.nearMissCombo}
                </div>
              )
            )}

            {/* Rotating Highway Contracts (Desktop / Tablet) */}
            <div className="hidden sm:flex flex-col gap-1 border-t border-white/10 pt-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                Highway Contracts
              </div>
              {contracts.map((c) => {
                const pct = Math.min(100, Math.round((c.progress / c.target) * 100));
                const progStr =
                  c.target % 1 === 0 && c.metric !== 'wrong_way_km' && c.metric !== 'distance_km'
                    ? `${Math.floor(c.progress)}/${c.target}`
                    : `${c.progress.toFixed(1)}/${c.target}`;
                return (
                  <div key={c.id} className="flex flex-col gap-0.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-200">{c.title}</span>
                      <span className="font-mono-num text-[10px] text-amber-300 whitespace-nowrap">
                        {progStr} · +{c.rewardEgp}
                      </span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-cyan-400 transition-all duration-150"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dynamic Event Status Pills (Pursuit, Duel, Sandstorm, Wrong-Way) */}
          {telemetry.policePursuitActive && (
            <div
              className="flex items-center gap-2 rounded-lg border border-rose-400/70 px-3 py-1.5 text-xs font-bold text-rose-100 shadow-lg"
              style={{ backgroundColor: 'rgba(127, 29, 29, 0.86)' }}
            >
              <ShieldAlert className="h-4 w-4 text-rose-300" aria-hidden="true" />
              <span>Police Pursuit · Survive {telemetry.policeTimeRemainingSec}s (+4,000 EGP)</span>
            </div>
          )}

          {telemetry.duel.active && (
            <div
              className="flex items-center gap-2 rounded-lg border border-amber-400/70 px-3 py-1.5 text-xs font-bold text-amber-100 shadow-lg"
              style={{ backgroundColor: 'rgba(120, 53, 15, 0.86)' }}
            >
              <Swords className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>
                Duel vs {telemetry.duel.rivalName} · {telemetry.duel.distanceRemainingM}m ·{' '}
                {telemetry.duel.leadMeters >= 0
                  ? `+${telemetry.duel.leadMeters}m Ahead`
                  : `${telemetry.duel.leadMeters}m`}
              </span>
            </div>
          )}

          {telemetry.wrongWay && (
            <div
              className="flex items-center gap-1.5 rounded-lg border border-amber-400/70 px-2.5 py-1 text-xs font-bold text-amber-200"
              style={{ backgroundColor: 'rgba(120, 53, 15, 0.82)' }}
            >
              <span>عكس الاتجاه · Wrong-Way 2× EGP</span>
            </div>
          )}

          {telemetry.sandstormActive && (
            <div
              className="flex items-center gap-1.5 rounded-lg border border-orange-300/70 px-2.5 py-1 text-xs font-bold text-orange-100"
              style={{ backgroundColor: 'rgba(124, 45, 18, 0.82)' }}
            >
              <Wind className="h-3.5 w-3.5 text-orange-300" aria-hidden="true" />
              <span>Khamasin Storm · 2× EGP</span>
            </div>
          )}
        </div>

        {/* Top-Center Reference Quick Action Pills */}
        <div className="hidden md:flex">
          <TopActionBar />
        </div>

        {/* Top-Right Compact Utility Cluster (Time of Day, Radio, Photo Mode, Highways, Camera, Mute, Pause) */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 shrink-0 max-w-[175px] sm:max-w-none">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              cycleTimeOfDayMode();
            }}
            aria-label="Cycle time of day"
            title={`Time: ${telemetry.timeOfDayLabel} (${timeOfDayMode})`}
            className="flex h-8 sm:h-10 items-center gap-1 rounded-lg border border-white/20 px-2 sm:px-2.5 text-[11px] font-semibold text-slate-100 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(11, 19, 32, 0.76)' }}
          >
            <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span className="hidden lg:inline">
              {timeOfDayMode === 'auto' ? `Auto (${telemetry.timeOfDayLabel})` : telemetry.timeOfDayLabel}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              cycleRadioStation();
            }}
            aria-label="Cycle in-car radio"
            title="In-Car Radio [M]"
            className="flex h-8 sm:h-10 items-center gap-1 rounded-lg border border-white/20 px-2 sm:px-2.5 text-[11px] font-semibold text-slate-100 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(11, 19, 32, 0.76)' }}
          >
            <Radio
              className={`h-3.5 w-3.5 ${
                telemetry.radioStation === 'off' ? 'text-slate-400' : 'text-cyan-300'
              }`}
              aria-hidden="true"
            />
            <span className="hidden xl:inline">
              {RADIO_LABELS[telemetry.radioStation]}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setPhotoMode(true);
            }}
            aria-label="Enter Photo Mode"
            title="Photo Mode [P]"
            className="hidden sm:flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 text-slate-100 hover:bg-slate-800 cursor-pointer shrink-0"
            style={{ backgroundColor: 'rgba(11, 19, 32, 0.76)' }}
          >
            <ImageIcon className="h-4 w-4 text-cyan-300" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setMapMenuOpen(true);
            }}
            aria-label="Open highways and modes"
            className="flex h-8 w-8 sm:h-10 sm:w-auto items-center justify-center sm:gap-1.5 rounded-lg border border-white/20 sm:px-3 text-xs font-semibold text-slate-100 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'rgba(11, 19, 32, 0.76)' }}
          >
            <MapIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-cyan-300" aria-hidden="true" />
            <span className="hidden sm:inline">Highways</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              cycleCamera();
            }}
            aria-label="Cycle camera view"
            title={`Camera: ${telemetry.cameraMode} [C]`}
            className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/20 text-slate-100 hover:bg-slate-800 cursor-pointer shrink-0"
            style={{ backgroundColor: 'rgba(11, 19, 32, 0.76)' }}
          >
            <Camera className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              toggleMute();
            }}
            aria-label={audioMuted ? 'Unmute audio' : 'Mute audio'}
            title="Toggle Audio"
            className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/20 text-slate-100 hover:bg-slate-800 cursor-pointer shrink-0"
            style={{ backgroundColor: 'rgba(11, 19, 32, 0.76)' }}
          >
            {audioMuted ? (
              <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-rose-300" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setGameState('paused');
            }}
            aria-label="Pause game"
            title="Pause [Esc]"
            className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-white/20 text-slate-100 hover:bg-slate-800 cursor-pointer shrink-0"
            style={{ backgroundColor: 'rgba(11, 19, 32, 0.76)' }}
          >
            <Pause className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mobile Top-Center REPAIR & Select car */}
      <div className="mt-2 flex justify-center md:hidden">
        <TopActionBar />
      </div>

      {/* Center Contextual Prompts (Refuel Pad / Instant Recovery / Rival Duel Flash) */}
      <div className="my-auto flex flex-col items-center gap-2">
        {telemetry.rivalAhead && !telemetry.duel.active && (
          <div
            className="rounded-xl border border-amber-400/75 px-4 py-1.5 text-xs sm:text-sm font-bold text-amber-100 shadow-lg"
            style={{ backgroundColor: 'rgba(120, 53, 15, 0.86)' }}
          >
            Rival Ahead · Press <span className="text-amber-300">L</span> to Flash High-Beams (رعاش) · 5,000 EGP Duel!
          </div>
        )}

        {telemetry.nearFuelPad && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              triggerRefuel();
            }}
            className="pointer-events-auto flex items-center gap-2 rounded-xl border border-emerald-400/70 px-4 py-2 text-sm font-semibold text-emerald-100 shadow-lg cursor-pointer"
            style={{ backgroundColor: 'rgba(6, 78, 59, 0.88)' }}
          >
            <Fuel className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            <span>
              {telemetry.isRefueling
                ? 'Refueling at Misr Fuel...'
                : 'Misr Fuel Pad · Press F or Click to Refuel'}
            </span>
          </button>
        )}

        {needsRecovery && (
          <div
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border border-rose-400/75 px-4 py-2 text-xs sm:text-sm font-semibold text-rose-100 shadow-xl"
            style={{ backgroundColor: 'rgba(127, 29, 29, 0.90)' }}
          >
            <span>
              {telemetry.fuelRatio <= 0.02
                ? 'Tank Empty!'
                : telemetry.engineTempC >= 120
                  ? 'Engine Overheated!'
                  : 'Critical Damage!'}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                triggerRecoverVehicle();
              }}
              className="rounded-lg bg-amber-400 px-3 py-1 font-display text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
            >
              REFUEL / TOW
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                triggerRepair();
              }}
              className="flex items-center gap-1 rounded-lg bg-cyan-400 px-3 py-1 font-display text-xs font-bold text-slate-950 hover:bg-cyan-300 cursor-pointer"
            >
              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
              <span>REPAIR</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Row: Controls Hint / Touch Controls + Toasts + Speedometer Cluster */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        <div className="flex flex-col gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 md:hidden">
            <button
              type="button"
              aria-label="Steer Left"
              onPointerDown={() => setTouch('left', true)}
              onPointerUp={() => setTouch('left', false)}
              onPointerLeave={() => setTouch('left', false)}
              className="flex h-11 w-9 sm:h-12 sm:w-11 items-center justify-center rounded-xl border border-white/25 text-base font-bold text-white"
              style={{ backgroundColor: 'rgba(11, 19, 32, 0.72)' }}
            >
              ◀
            </button>
            <button
              type="button"
              aria-label="Steer Right"
              onPointerDown={() => setTouch('right', true)}
              onPointerUp={() => setTouch('right', false)}
              onPointerLeave={() => setTouch('right', false)}
              className="flex h-11 w-9 sm:h-12 sm:w-11 items-center justify-center rounded-xl border border-white/25 text-base font-bold text-white"
              style={{ backgroundColor: 'rgba(11, 19, 32, 0.72)' }}
            >
              ▶
            </button>
            <button
              type="button"
              aria-label="Nitro"
              onPointerDown={() => setTouch('nitro', true)}
              onPointerUp={() => setTouch('nitro', false)}
              onPointerLeave={() => setTouch('nitro', false)}
              className="flex h-11 px-2 sm:h-12 sm:px-3 items-center justify-center rounded-xl border border-amber-400/50 text-xs font-bold text-amber-200"
              style={{ backgroundColor: 'rgba(120, 53, 15, 0.76)' }}
            >
              NOS
            </button>
            <button
              type="button"
              aria-label="Brake"
              onPointerDown={() => setTouch('brake', true)}
              onPointerUp={() => setTouch('brake', false)}
              onPointerLeave={() => setTouch('brake', false)}
              className="flex h-11 px-2.5 sm:h-12 sm:px-3.5 items-center justify-center rounded-xl border border-rose-400/40 text-xs font-bold text-rose-200"
              style={{ backgroundColor: 'rgba(127, 29, 29, 0.72)' }}
            >
              BRK
            </button>
            <button
              type="button"
              aria-label="Gas"
              onPointerDown={() => setTouch('throttle', true)}
              onPointerUp={() => setTouch('throttle', false)}
              onPointerLeave={() => setTouch('throttle', false)}
              className="flex h-11 px-2.5 sm:h-12 sm:px-3.5 items-center justify-center rounded-xl border border-emerald-400/40 text-xs font-bold text-emerald-200"
              style={{ backgroundColor: 'rgba(6, 78, 59, 0.72)' }}
            >
              GAS
            </button>
          </div>

          <div
            className="hidden md:flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[11px] text-slate-200"
            style={{ backgroundColor: 'rgba(11, 19, 32, 0.62)' }}
          >
            <span>WASD / Arrows Drive</span>
            <span aria-hidden="true">·</span>
            <span>Shift Nitro</span>
            <span aria-hidden="true">·</span>
            <span>C Cam ({telemetry.cameraMode})</span>
            <span aria-hidden="true">·</span>
            <span>L Lights / Flash Duel</span>
            <span aria-hidden="true">·</span>
            <span>M Radio</span>
            <span aria-hidden="true">·</span>
            <span>P Photo</span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-2 shrink-0">
          <NotificationToast />
          <SpeedometerCluster />
        </div>
      </div>
    </div>
  );
};
