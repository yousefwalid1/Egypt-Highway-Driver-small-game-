import React from 'react';
import { Wrench, CarFront } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { computeRepairCostEgp } from '../gameplay/rules';

export const TopActionBar: React.FC = () => {
  const healthRatio = useGameStore((s) => s.telemetry.healthRatio);
  const engineTempC = useGameStore((s) => s.telemetry.engineTempC);
  const triggerRepair = useGameStore((s) => s.triggerRepair);
  const setGarageOpen = useGameStore((s) => s.setGarageOpen);

  const repairCost = computeRepairCostEgp(healthRatio, engineTempC);
  const needsRepair = repairCost > 0;

  return (
    <div className="pointer-events-auto flex items-center justify-center gap-3 sm:gap-4">
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          triggerRepair();
        }}
        className="hud-pill-btn flex min-h-[42px] items-center gap-2 rounded-xl px-5 py-2 font-display text-sm font-bold tracking-wider whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400"
        title={needsRepair ? `Repair vehicle (${repairCost} EGP)` : 'Vehicle healthy'}
      >
        <Wrench className="h-4 w-4 text-slate-800" aria-hidden="true" />
        <span>REPAIR</span>
        {needsRepair && (
          <span className="font-mono-num text-xs font-semibold text-amber-900">
            · {repairCost}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          setGarageOpen(true);
        }}
        className="hud-pill-btn flex min-h-[42px] items-center gap-2 rounded-xl px-5 py-2 font-display text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400"
      >
        <CarFront className="h-4 w-4 text-slate-800" aria-hidden="true" />
        <span>Select car</span>
      </button>
    </div>
  );
};
