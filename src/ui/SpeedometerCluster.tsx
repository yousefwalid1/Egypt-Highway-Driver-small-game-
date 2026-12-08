import React from 'react';
import { Flame } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const SpeedometerCluster: React.FC = () => {
  const speedKmh = useGameStore((s) => s.telemetry.speedKmh);
  const fuelRatio = useGameStore((s) => s.telemetry.fuelRatio);
  const engineTempC = useGameStore((s) => s.telemetry.engineTempC);
  const gear = useGameStore((s) => s.telemetry.gear);
  const nitroRatio = useGameStore((s) => s.telemetry.nitroRatio);
  const nitroActive = useGameStore((s) => s.telemetry.nitroActive);
  const drafting = useGameStore((s) => s.telemetry.drafting);

  // Main speedometer sweep: -130deg (0 km/h) to +130deg (240 km/h)
  const maxDialSpeed = 240;
  const clampedSpeed = Math.min(maxDialSpeed, Math.max(0, speedKmh));
  const speedAngle = -130 + (clampedSpeed / maxDialSpeed) * 260;

  // Fuel gauge sweep: -110deg (E) to +110deg (F)
  const fuelAngle = -110 + Math.max(0, Math.min(1, fuelRatio)) * 220;
  const lowFuel = fuelRatio < 0.2;

  // Temp gauge sweep: 70C (-110deg) to 130C (+110deg)
  const tempNorm = Math.max(0, Math.min(1, (engineTempC - 70) / 60));
  const tempAngle = -110 + tempNorm * 220;
  const hotTemp = engineTempC >= 108;

  const gearLabel = gear === -1 ? 'R' : gear === 0 ? 'N' : `D${gear}`;
  const nitroPct = Math.round(nitroRatio * 100);

  const majorTicks = [];
  for (let v = 0; v <= 240; v += 20) {
    const deg = -130 + (v / 240) * 260;
    const rad = ((deg - 90) * Math.PI) / 180;
    const rOuter = 82;
    const rInner = 71;
    const rLabel = 58;
    majorTicks.push({
      v,
      x1: 100 + Math.cos(rad) * rInner,
      y1: 100 + Math.sin(rad) * rInner,
      x2: 100 + Math.cos(rad) * rOuter,
      y2: 100 + Math.sin(rad) * rOuter,
      lx: 100 + Math.cos(rad) * rLabel,
      ly: 100 + Math.sin(rad) * rLabel,
    });
  }

  const minorTicks = [];
  for (let v = 10; v < 240; v += 20) {
    const deg = -130 + (v / 240) * 260;
    const rad = ((deg - 90) * Math.PI) / 180;
    minorTicks.push({
      v,
      x1: 100 + Math.cos(rad) * 76,
      y1: 100 + Math.sin(rad) * 76,
      x2: 100 + Math.cos(rad) * 82,
      y2: 100 + Math.sin(rad) * 82,
    });
  }

  return (
    <div
      className="pointer-events-none relative flex h-[138px] w-[156px] sm:h-auto sm:w-auto items-end justify-end select-none"
      aria-label="Vehicle Instrument Cluster"
    >
      <div className="flex items-end origin-bottom-right scale-[0.66] sm:scale-100">
        {/* Satellite Fuel, Engine Temp & Slipstream Nitro Column */}
        <div className="relative mr-[-18px] mb-[14px] flex flex-col items-end gap-2">
          {/* Fuel Gauge */}
          <div className="relative h-[68px] w-[68px]">
            <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-[0_2px_10px_rgba(6,182,212,0.45)]">
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="rgba(8, 17, 30, 0.72)"
                stroke={lowFuel ? '#f59e0b' : '#22d3ee'}
                strokeWidth="4.5"
              />
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="rgba(34, 211, 238, 0.25)"
                strokeWidth="1.5"
              />
              <text
                x="22"
                y="76"
                fill={lowFuel ? '#fbbf24' : '#e0f2fe'}
                fontSize="14"
                fontWeight="700"
                fontFamily="Chakra Petch, sans-serif"
              >
                E
              </text>
              <text
                x="71"
                y="76"
                fill="#e0f2fe"
                fontSize="14"
                fontWeight="700"
                fontFamily="Chakra Petch, sans-serif"
              >
                F
              </text>
              <path
                d="M42 26h11v15H42z M53 29l4 3v9a2 2 0 0 1-4 0 M44 29h7v4h-7z"
                fill="none"
                stroke={lowFuel ? '#fbbf24' : '#38bdf8'}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <g transform={`rotate(${fuelAngle} 50 54)`}>
                <line
                  x1="50"
                  y1="54"
                  x2="50"
                  y2="20"
                  stroke={lowFuel ? '#fbbf24' : '#e0f2fe'}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <circle cx="50" cy="54" r="5" fill="#22d3ee" />
              </g>
            </svg>
          </div>

          {/* Coolant Temperature Gauge */}
          <div className="relative h-[68px] w-[68px]">
            <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-[0_2px_10px_rgba(6,182,212,0.45)]">
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="rgba(8, 17, 30, 0.72)"
                stroke={hotTemp ? '#ef4444' : '#22d3ee'}
                strokeWidth="4.5"
              />
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="rgba(34, 211, 238, 0.25)"
                strokeWidth="1.5"
              />
              <path
                d="M50 22v14m-4 4a5 5 0 1 0 8 0c0-2-1.5-3.2-1.5-4.5V22a2.5 2.5 0 0 0-5 0v13.5c0 1.3-1.5 2.5-1.5 4.5z"
                fill="none"
                stroke={hotTemp ? '#f87171' : '#38bdf8'}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <text
                x="21"
                y="76"
                fill="#7dd3fc"
                fontSize="12"
                fontWeight="700"
                fontFamily="Chakra Petch, sans-serif"
              >
                C
              </text>
              <text
                x="71"
                y="76"
                fill="#fca5a5"
                fontSize="12"
                fontWeight="700"
                fontFamily="Chakra Petch, sans-serif"
              >
                H
              </text>
              <g transform={`rotate(${tempAngle} 50 54)`}>
                <line
                  x1="50"
                  y1="54"
                  x2="50"
                  y2="20"
                  stroke={hotTemp ? '#f87171' : '#e0f2fe'}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <circle cx="50" cy="54" r="5" fill="#22d3ee" />
              </g>
            </svg>
          </div>

          {/* Slipstream Nitro Bar (Shift) - hidden on narrow mobile since touch NOS button is visible */}
          <div
            className="mr-5 hidden sm:flex w-[84px] flex-col gap-1 rounded-lg border border-cyan-400/35 px-2 py-1"
            style={{ backgroundColor: 'rgba(8, 17, 30, 0.80)' }}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-0.5 text-cyan-300">
                <Flame className="h-3 w-3 text-amber-400" aria-hidden="true" />
                NOS
              </span>
              <span className="font-mono-num text-white">{nitroPct}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all duration-100 ${
                  nitroActive
                    ? 'bg-amber-400'
                    : drafting
                      ? 'bg-emerald-400'
                      : 'bg-cyan-400'
                }`}
                style={{ width: `${nitroPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Primary Circular Cyan-Blue Analog Speedometer */}
        <div className="relative h-[186px] w-[186px] sm:h-[208px] sm:w-[208px]">
          <svg
            viewBox="0 0 200 200"
            className="h-full w-full drop-shadow-[0_4px_18px_rgba(8,145,178,0.55)]"
          >
            <defs>
              <radialGradient id="dialBg" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(12, 27, 46, 0.86)" />
                <stop offset="82%" stopColor="rgba(7, 17, 30, 0.90)" />
                <stop offset="100%" stopColor="rgba(14, 116, 144, 0.65)" />
              </radialGradient>
            </defs>

            <circle
              cx="100"
              cy="100"
              r="93"
              fill="url(#dialBg)"
              stroke={nitroActive ? '#f59e0b' : '#38bdf8'}
              strokeWidth="5"
            />
            <circle
              cx="100"
              cy="100"
              r="86"
              fill="none"
              stroke="rgba(125, 211, 252, 0.35)"
              strokeWidth="1.5"
            />

            {minorTicks.map((t) => (
              <line
                key={t.v}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke="rgba(186, 230, 253, 0.55)"
                strokeWidth="1.6"
              />
            ))}

            {majorTicks.map((t) => (
              <g key={t.v}>
                <line
                  x1={t.x1}
                  y1={t.y1}
                  x2={t.x2}
                  y2={t.y2}
                  stroke={t.v >= 180 ? '#fb7185' : '#e0f2fe'}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
                <text
                  x={t.lx}
                  y={t.ly + 4}
                  textAnchor="middle"
                  fill={t.v >= 180 ? '#fda4af' : '#bae6fd'}
                  fontSize="10.5"
                  fontWeight="700"
                  fontFamily="Chakra Petch, sans-serif"
                >
                  {t.v}
                </text>
              </g>
            ))}

            <g transform={`rotate(${speedAngle} 100 100)`}>
              <polygon points="98,108 102,108 100.8,24 99.2,24" fill="#38bdf8" />
              <polygon points="99,104 101,104 100.4,28 99.6,28" fill="#f8fafc" />
            </g>
            <circle cx="100" cy="100" r="8.5" fill="#0e7490" stroke="#7dd3fc" strokeWidth="2" />

            <text
              x="100"
              y="142"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="36"
              fontWeight="700"
              fontFamily="Chakra Petch, sans-serif"
              className="tabular-nums"
            >
              {Math.round(speedKmh)}
            </text>
            <text
              x="100"
              y="164"
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="15"
              fontWeight="700"
              fontFamily="Cairo, sans-serif"
            >
              كم/س
            </text>
            <text
              x="100"
              y="181"
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="11"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {gearLabel}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
};
