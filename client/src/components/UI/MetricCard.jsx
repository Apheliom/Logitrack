import React from 'react';

export const MetricCard = ({
  title,
  label,
  value,
  subtitle,
  sublabel,
  icon: Icon,
  trend,
  variant,
  color
}) => {
  const displayTitle = title || label;
  const displaySubtitle = subtitle || sublabel;
  const displayVariant = variant || color || 'default';

  const accentClasses = {
    default: 'text-orange-600 bg-orange-50 border-orange-100',
    blue: 'text-orange-600 bg-orange-50 border-orange-100',
    orange: 'text-orange-600 bg-orange-50 border-orange-100',
    indigo: 'text-slate-800 bg-slate-100 border-slate-200',
    emerald: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    amber: 'text-amber-600 bg-amber-50 border-amber-100',
    sky: 'text-orange-600 bg-orange-50 border-orange-100',
    rose: 'text-rose-600 bg-rose-50 border-rose-100',
  };

  const topBorderClasses = {
    default: 'border-t-orange-600',
    blue: 'border-t-orange-600',
    orange: 'border-t-orange-600',
    indigo: 'border-t-slate-900',
    emerald: 'border-t-emerald-500',
    amber: 'border-t-amber-500',
    sky: 'border-t-orange-500',
    rose: 'border-t-rose-500',
  };

  const selectedAccent = accentClasses[displayVariant] || accentClasses.default;
  const selectedTopBorder = topBorderClasses[displayVariant] || topBorderClasses.default;

  return (
    <div className={`bg-white border border-slate-200/80 border-t-4 ${selectedTopBorder} rounded-2xl p-4 sm:p-5 shadow-card hover:shadow-elevated transition-all`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider leading-tight">{displayTitle}</span>
        {Icon ? (
          <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center shrink-0 ${selectedAccent}`}>
            <Icon className="w-4 h-4" />
          </div>
        ) : null}
      </div>
      <div className="mt-2.5 sm:mt-3 flex items-baseline gap-2">
        <span className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight tabular-nums">{value}</span>
        {trend ? (
          <span className="text-xs font-semibold text-emerald-600 flex items-center">
            {trend}
          </span>
        ) : null}
      </div>
      {displaySubtitle ? (
        <p className="mt-1 text-[11px] sm:text-xs text-slate-500 truncate">{displaySubtitle}</p>
      ) : null}
    </div>
  );
};
