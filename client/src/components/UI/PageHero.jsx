import React from 'react';

export const PageHero = ({
  icon: Icon,
  eyebrow,
  title,
  subtitle,
  meta,
  actions
}) => {
  return (
    <div className="relative overflow-hidden bg-slate-950 text-white rounded-3xl p-6 sm:p-8 shadow-elevated border border-slate-800">
      <div
        className="absolute inset-0 opacity-25 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 85% 20%, rgba(249,115,22,0.52), transparent 52%), radial-gradient(circle at 12% 85%, rgba(234,88,12,0.28), transparent 45%)'
        }}
      />
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          {(Icon || eyebrow) && (
            <div className="inline-flex items-center gap-2">
              {Icon && (
                <span className="w-7 h-7 rounded-xl bg-orange-500/15 border border-orange-400/25 text-orange-400 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </span>
              )}
              {eyebrow && (
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-orange-300">
                  {eyebrow}
                </span>
              )}
            </div>
          )}

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {title}
          </h1>

          {subtitle && (
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {subtitle}
            </p>
          )}

          {meta && <div className="pt-1">{meta}</div>}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
};
