import React from 'react';
import { useGameStore } from '../store/useGameStore';
import { getChallengeById } from '../data/challenges';

export const PauseMenu: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const garageOpen = useGameStore((s) => s.garageOpen);
  const mapMenuOpen = useGameStore((s) => s.mapMenuOpen);
  const challenge = useGameStore((s) => s.challenge);
  const telemetry = useGameStore((s) => s.telemetry);
  const audioMuted = useGameStore((s) => s.settings.audioMuted);

  const setGameState = useGameStore((s) => s.setGameState);
  const setGarageOpen = useGameStore((s) => s.setGarageOpen);
  const setMapMenuOpen = useGameStore((s) => s.setMapMenuOpen);
  const triggerRestart = useGameStore((s) => s.triggerRestart);
  const toggleMute = useGameStore((s) => s.toggleMute);

  if (
    (gameState !== 'paused' && gameState !== 'gameover') ||
    garageOpen ||
    mapMenuOpen
  ) {
    return null;
  }

  const isGameOver = gameState === 'gameover';
  const def = getChallengeById(challenge.modeId);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 22, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label={isGameOver ? 'Run Summary' : 'Game Paused'}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/15 p-6 text-slate-100 shadow-2xl"
        style={{ backgroundColor: 'rgba(13, 21, 35, 0.96)' }}
      >
        <div className="text-xs font-semibold text-cyan-300">
          {isGameOver ? def.name : 'Simulation Paused'}
        </div>
        <h2 className="mt-1 font-display text-2xl font-bold text-white">
          {isGameOver
            ? challenge.completed
              ? 'Challenge Cleared!'
              : 'Run Ended'
            : 'Highway Pause'}
        </h2>
        {isGameOver && challenge.endReason && (
          <p className="mt-1 text-sm text-slate-300">{challenge.endReason}</p>
        )}

        {/* 3 Compact Stat Tiles */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 text-center">
            <div className="text-[11px] text-slate-400">Distance</div>
            <div className="font-mono-num text-base font-bold text-white">
              {telemetry.distanceKm.toFixed(1)} km
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 text-center">
            <div className="text-[11px] text-slate-400">Max Combo</div>
            <div className="font-mono-num text-base font-bold text-amber-300">
              ×{challenge.maxCombo}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3 text-center">
            <div className="text-[11px] text-slate-400">Balance</div>
            <div className="font-mono-num text-base font-bold text-emerald-400">
              {telemetry.cashEgp.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {!isGameOver && (
            <button
              type="button"
              onClick={() => setGameState('playing')}
              className="w-full rounded-xl bg-cyan-500 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
            >
              Resume Driving
            </button>
          )}

          <button
            type="button"
            data-start={isGameOver ? 'true' : undefined}
            onClick={() => {
              triggerRestart();
              setGameState('playing');
            }}
            className={`w-full rounded-xl py-2.5 font-display text-sm font-bold cursor-pointer ${
              isGameOver
                ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                : 'border border-white/15 bg-slate-800 text-white hover:bg-slate-700'
            }`}
          >
            {isGameOver ? 'Drive Again' : 'Restart Run'}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setGarageOpen(true)}
              className="rounded-xl border border-white/15 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
            >
              Garage
            </button>
            <button
              type="button"
              onClick={() => setMapMenuOpen(true)}
              className="rounded-xl border border-white/15 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
            >
              Highways & Modes
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={toggleMute}
              className="rounded-xl border border-white/15 bg-slate-900 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              Audio: {audioMuted ? 'Muted' : 'On'}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerRestart();
                setGameState('title');
              }}
              className="rounded-xl border border-white/15 bg-slate-900 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              Main Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
