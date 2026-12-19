import React from 'react';

export const LogiTrackLogo = ({ size = 'md', variant = 'full', dark = false, className = '' }) => {
  const iconSizes = {
    sm: 'w-7 h-7',
    md: 'w-9 h-9',
    lg: 'w-11 h-11',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-2xl',
  };

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {/* Isotipo vectorial ShopTracker (ST): Bolsa Express + Pin GPS Naranja Express */}
      <div className={`${iconSizes[size] || iconSizes.md} rounded-xl bg-gradient-to-tr from-orange-600 via-orange-500 to-amber-500 p-0.5 shadow-sm shadow-orange-500/30 flex items-center justify-center shrink-0`}>
        <div className={`w-full h-full ${dark ? 'bg-slate-950' : 'bg-white'} rounded-[10px] flex items-center justify-center relative`}>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="w-4/5 h-4/5"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Asa de bolsa */}
            <path
              d="M9 7V6a3 3 0 0 1 6 0v1"
              stroke="#ea580c"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Cuerpo de bolsa / escudo */}
            <path
              d="M5.5 7.5h13l1 11.5a2 2 0 0 1-2 2.2H6.5a2 2 0 0 1-2-2.2l1-11.5Z"
              className="fill-orange-600"
            />
            {/* Pin de rastreo integrado */}
            <path
              d="M12 10.2a2.6 2.6 0 0 0-2.6 2.6c0 1.9 2.6 4.7 2.6 4.7s2.6-2.8 2.6-4.7a2.6 2.6 0 0 0-2.6-2.6Z"
              className={dark ? 'fill-slate-950' : 'fill-white'}
            />
            <circle cx="12" cy="12.8" r="1" className="fill-amber-400" />
          </svg>
        </div>
      </div>

      {variant === 'full' && (
        <div className="flex flex-col leading-none">
          <div className="flex items-center">
            <span className={`font-extrabold ${textSizes[size] || textSizes.md} ${dark ? 'text-white' : 'text-slate-900'} tracking-tight`}>
              Shop
            </span>
            <span className={`font-extrabold ${textSizes[size] || textSizes.md} text-orange-500 tracking-tight`}>
              Tracker
            </span>
            <span className={`ml-1.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded-md border tracking-wider ${
              dark
                ? 'text-orange-300 bg-orange-500/15 border-orange-500/30'
                : 'text-orange-700 bg-orange-50 border-orange-200/80'
            }`}>
              ST
            </span>
          </div>
          <span className={`text-[10px] font-medium tracking-wide mt-0.5 ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            Commerce &amp; Fleet
          </span>
        </div>
      )}
    </div>
  );
};
