import React from 'react';
import { useGameStore } from '../store/useGameStore';

export const NotificationToast: React.FC = () => {
  const toasts = useGameStore((s) => s.toasts);

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none flex flex-col items-end gap-2"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const borderTone =
          t.tone === 'reward'
            ? 'border-emerald-400/60 text-emerald-100'
            : t.tone === 'warning'
              ? 'border-amber-400/60 text-amber-100'
              : t.tone === 'danger'
                ? 'border-rose-400/60 text-rose-100'
                : 'border-cyan-400/50 text-slate-100';

        return (
          <div
            key={t.id}
            className={`max-w-[195px] sm:max-w-xs rounded-lg border px-2.5 py-1.5 sm:px-3.5 sm:py-2 shadow-lg ${borderTone}`}
            style={{ backgroundColor: 'rgba(11, 20, 34, 0.84)' }}
          >
            <div className="flex items-center justify-between gap-2 sm:gap-4">
              <span className="font-display text-xs sm:text-sm font-semibold tracking-wide">
                {t.title}
              </span>
              {typeof t.amountEgp === 'number' && t.amountEgp !== 0 && (
                <span
                  className={`font-mono-num text-xs font-bold ${
                    t.amountEgp > 0 ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {t.amountEgp > 0 ? `+${t.amountEgp}` : t.amountEgp} EGP
                </span>
              )}
            </div>
            {t.subtitle && (
              <p className="mt-0.5 text-xs text-slate-300">{t.subtitle}</p>
            )}
          </div>
        );
      })}
    </div>
  );
};
