import React, { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { GameEngine } from './engine/GameEngine';
import { useGameStore } from './store/useGameStore';
import { getHighwayById } from './data/highways';
import { getVehicleById } from './data/vehicles';
import { HUD } from './ui/HUD';
import { GarageModal } from './ui/GarageModal';
import { MapAndModeMenu } from './ui/MapAndModeMenu';
import { PauseMenu } from './ui/PauseMenu';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [engineReady, setEngineReady] = useState(false);

  const gameState = useGameStore((s) => s.gameState);
  const garageOpen = useGameStore((s) => s.garageOpen);
  const mapMenuOpen = useGameStore((s) => s.mapMenuOpen);
  const photoMode = useGameStore((s) => s.photoMode);
  const selectedHighwayId = useGameStore((s) => s.selectedHighwayId);
  const selectedVehicleId = useGameStore((s) => s.selectedVehicleId);
  const cashEgp = useGameStore((s) => s.cashEgp);

  const hydrateFromSave = useGameStore((s) => s.hydrateFromSave);
  const setGameState = useGameStore((s) => s.setGameState);
  const setGarageOpen = useGameStore((s) => s.setGarageOpen);
  const setMapMenuOpen = useGameStore((s) => s.setMapMenuOpen);
  const setPhotoMode = useGameStore((s) => s.setPhotoMode);

  useEffect(() => {
    let cancelled = false;

    const boot = async () => {
      await hydrateFromSave();
      if (cancelled || !mountRef.current) return;

      const params = new URLSearchParams(window.location.search);
      const autostart = params.get('autostart') === '1';

      const engine = new GameEngine(mountRef.current);
      engineRef.current = engine;
      await engine.init();

      if (cancelled) {
        engine.dispose();
        return;
      }

      setEngineReady(true);
      setGameState(autostart ? 'playing' : 'title');
    };

    void boot();

    return () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [hydrateFromSave, setGameState]);

  const handleStart = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setGameState('playing');
  };

  // Enter / Space on title screen starts gameplay immediately
  useEffect(() => {
    if (gameState !== 'title' || garageOpen || mapMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const highway = getHighwayById(selectedHighwayId);
  const vehicle = getVehicleById(selectedVehicleId);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#18202c]">
      {/* Dedicated WebGL Mount Container (never re-created on HUD updates) */}
      <div
        ref={mountRef}
        data-testid="game-canvas-container"
        className="absolute inset-0 h-full w-full"
      />

      {/* Loading Backdrop before Rapier + Three.js initialize */}
      {!engineReady && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 text-white"
          style={{ backgroundColor: '#131b28' }}
        >
          <div className="font-display text-2xl font-bold tracking-wider">
            Egypt Highway Driver
          </div>
          <p className="text-sm text-slate-300">
            Preparing Cairo–Alexandria Desert Road...
          </p>
        </div>
      )}

      {/* Title Screen Overlay */}
      {engineReady && gameState === 'title' && !garageOpen && !mapMenuOpen && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
          <div className="flex flex-col items-start gap-4 max-w-xl">
            <div className="flex items-center gap-3">
              <svg
                viewBox="0 0 64 64"
                className="h-14 w-14 drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="shieldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0e7490" />
                    <stop offset="100%" stopColor="#0f172a" />
                  </linearGradient>
                </defs>
                <path
                  d="M32 4 L56 14 V32 C56 46 44 56 32 60 C20 56 8 46 8 32 V14 Z"
                  fill="url(#shieldGrad)"
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                />
                <path d="M18 46 L29 22 H35 L46 46 Z" fill="#334155" />
                <path
                  d="M32 24 V44"
                  stroke="#facc15"
                  strokeWidth="2.5"
                  strokeDasharray="4 3"
                />
                <circle cx="32" cy="17" r="4.5" fill="#fbbf24" />
              </svg>

              <div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(15,23,42,0.75)] sm:text-5xl text-balance">
                  Egypt Highway Driver
                </h1>
                <div className="font-arabic text-base font-bold text-amber-200 drop-shadow-[0_1px_6px_rgba(15,23,42,0.85)]">
                  طريق مصر السريع · {highway.name}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 text-sm font-medium text-slate-100 drop-shadow-[0_1px_6px_rgba(15,23,42,0.85)]">
              <span>{vehicle.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-amber-300">
                {cashEgp.toLocaleString()} EGP
              </span>
            </div>

            <div className="pointer-events-auto mt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className="rounded-xl bg-cyan-400 px-7 py-3 font-display text-base font-bold tracking-wide text-slate-950 shadow-lg hover:bg-cyan-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                Drive Now
              </button>
              <button
                type="button"
                onClick={() => setGarageOpen(true)}
                className="rounded-xl border border-white/30 px-5 py-3 font-display text-sm font-semibold text-white hover:bg-slate-800/80 cursor-pointer whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'rgba(15, 23, 42, 0.72)' }}
              >
                Garage
              </button>
              <button
                type="button"
                onClick={() => setMapMenuOpen(true)}
                className="rounded-xl border border-white/30 px-5 py-3 font-display text-sm font-semibold text-white hover:bg-slate-800/80 cursor-pointer whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'rgba(15, 23, 42, 0.72)' }}
              >
                Highways & Modes
              </button>
            </div>
          </div>

          <div className="flex justify-center">
            <p
              className="rounded-lg px-4 py-1.5 text-center text-xs font-medium text-slate-100"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.62)' }}
            >
              WASD / Arrows Drive · Shift Nitro · Space Handbrake · C Camera · L Lights/Duel · M Radio · P Photo · Esc Pause
            </p>
          </div>
        </div>
      )}

      {/* Active Driving HUD (hidden during Showroom or Photo Mode) */}
      {engineReady && gameState === 'playing' && !garageOpen && !photoMode && (
        <HUD inputManager={engineRef.current?.input ?? null} />
      )}

      {/* Photo Mode Minimal Camera Overlay */}
      {engineReady && gameState === 'playing' && photoMode && !garageOpen && !mapMenuOpen && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-end items-center p-5">
          <div
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-cyan-400/40 px-4 py-2.5 text-slate-100 shadow-2xl"
            style={{ backgroundColor: 'rgba(9, 16, 28, 0.80)' }}
          >
            <span className="text-xs font-medium text-slate-300">
              Photo Mode · Drag to Orbit · Scroll to Zoom
            </span>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('ehd:capture-photo'))}
              className="flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 font-display text-xs font-bold text-slate-950 hover:bg-cyan-300 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Take Snapshot (PNG)</span>
            </button>
            <button
              type="button"
              onClick={() => setPhotoMode(false)}
              className="flex items-center gap-1 rounded-xl border border-white/20 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Exit [P]</span>
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <PauseMenu />
      <GarageModal />
      <MapAndModeMenu />
    </main>
  );
}
