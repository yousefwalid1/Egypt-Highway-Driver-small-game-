import React, { useState } from 'react';
import { Flag, MapPin, X } from 'lucide-react';
import { HIGHWAYS } from '../data/highways';
import { CHALLENGES } from '../data/challenges';
import { useGameStore } from '../store/useGameStore';
import { HighwayId } from '../types/world';
import { GameModeId } from '../types/game';

export const MapAndModeMenu: React.FC = () => {
  const mapMenuOpen = useGameStore((s) => s.mapMenuOpen);
  const setMapMenuOpen = useGameStore((s) => s.setMapMenuOpen);
  const selectedHighwayId = useGameStore((s) => s.selectedHighwayId);
  const selectedModeId = useGameStore((s) => s.selectedModeId);
  const bestScores = useGameStore((s) => s.bestScores);
  const selectHighwayAndMode = useGameStore((s) => s.selectHighwayAndMode);
  const setGameState = useGameStore((s) => s.setGameState);

  const [highwayId, setHighwayId] = useState<HighwayId>(selectedHighwayId);
  const [modeId, setModeId] = useState<GameModeId>(selectedModeId);

  if (!mapMenuOpen) return null;

  const handleLaunch = () => {
    selectHighwayAndMode(highwayId, modeId);
    setGameState('playing');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 22, 0.82)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Egyptian Highways and Challenge Modes"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-cyan-400/30 text-slate-100 shadow-2xl"
        style={{ backgroundColor: 'rgba(13, 21, 35, 0.98)' }}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Highways & Challenge Modes
            </h2>
            <p className="text-xs text-slate-400">
              Choose an Egyptian corridor and driving objective
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMapMenuOpen(false)}
            aria-label="Close highways menu"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-12">
          {/* Highways List */}
          <div className="flex flex-col gap-2.5 md:col-span-7">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-cyan-300">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>Select Egyptian Highway</span>
            </div>
            {HIGHWAYS.map((h) => {
              const active = highwayId === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setHighwayId(h.id)}
                  className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-cyan-400 bg-cyan-950/45'
                      : 'border-white/10 bg-slate-900/55 hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-sm font-bold text-white">
                      {h.name}
                    </span>
                    <span className="font-arabic text-xs font-semibold text-amber-300">
                      {h.arabicName}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{h.description}</p>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400">
                    <span>{h.lanesPerDirection * 2} Lanes</span>
                    <span aria-hidden="true">·</span>
                    <span>Limit {h.speedLimitKmh} km/h</span>
                    <span aria-hidden="true">·</span>
                    <span>Toll {h.tollFeeEgp} EGP</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Challenge Modes */}
          <div className="flex flex-col justify-between gap-4 md:col-span-5">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-amber-300">
                <Flag className="h-4 w-4" aria-hidden="true" />
                <span>Select Mode</span>
              </div>
              {CHALLENGES.map((c) => {
                const active = modeId === c.id;
                const best = bestScores[`${c.id}_${highwayId}`];
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setModeId(c.id)}
                    className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-950/35'
                        : 'border-white/10 bg-slate-900/55 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="font-display text-sm font-bold text-white">
                        {c.name}
                      </span>
                      <span className="font-arabic text-xs text-slate-300">
                        {c.arabicName}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      {c.description}
                    </p>
                    {c.rewardEgp > 0 && (
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="font-mono-num font-bold text-emerald-400">
                          Reward: +{c.rewardEgp.toLocaleString()} EGP
                        </span>
                        {best !== undefined && (
                          <span className="font-mono-num text-slate-300">
                            Best: {best}s left
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleLaunch}
              className="w-full rounded-xl bg-cyan-500 py-3 font-display text-base font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
            >
              Launch Highway Run
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
