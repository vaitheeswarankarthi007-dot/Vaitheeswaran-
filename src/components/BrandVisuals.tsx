import React from 'react';

export function SmartByteCrest({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
      <circle cx="40" cy="40" r="36" fill="url(#sbCrestBg)" stroke="#E0E7FF" strokeWidth="2" />
      {/* Gold laurel branches */}
      <path
        d="M21 52C15 44 15 31 23 23M59 52C65 44 65 31 57 23"
        stroke="#F59E0B"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M20 42L14 39M19 34L14 31M60 42L66 39M61 34L66 31"
        stroke="#FBBF24"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Open book */}
      <path
        d="M24 38C29 35 35 36 40 39C45 36 51 35 56 38V53C51 50 45 51 40 54C35 51 29 50 24 53V38Z"
        fill="#FFFFFF"
        stroke="#1E4FD8"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M40 39V54" stroke="#1E4FD8" strokeWidth="2" />
      {/* Mortarboard */}
      <path d="M40 16L58 24L40 32L22 24L40 16Z" fill="#1E3A8A" stroke="#FFFFFF" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M30 28V33C30 35 34.5 37 40 37C45.5 37 50 35 50 33V28" fill="#1D4ED8" />
      <path d="M55 25V34" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
      <defs>
        <linearGradient id="sbCrestBg" x1="8" y1="8" x2="72" y2="72" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EEF2FF" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function CampusBannerIllustration({ className = 'w-full h-24' }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 96" className={className} fill="none" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
      <rect width="360" height="96" fill="url(#skyGrad)" />
      {/* Soft clouds */}
      <ellipse cx="64" cy="24" rx="28" ry="10" fill="#FFFFFF" fillOpacity="0.65" />
      <ellipse cx="292" cy="20" rx="34" ry="11" fill="#FFFFFF" fillOpacity="0.65" />
      {/* Distant hills */}
      <path d="M0 78Q90 58 180 74T360 70V96H0V78Z" fill="#BBF7D0" />
      {/* Side wings */}
      <rect x="62" y="48" width="66" height="36" rx="2" fill="#F8FAFC" stroke="#CBD5E1" />
      <rect x="232" y="48" width="66" height="36" rx="2" fill="#F8FAFC" stroke="#CBD5E1" />
      <rect x="62" y="44" width="66" height="5" fill="#EA580C" />
      <rect x="232" y="44" width="66" height="5" fill="#EA580C" />
      {/* Windows on wings */}
      {[72, 90, 108, 242, 260, 278].map((x) => (
        <React.Fragment key={x}>
          <rect x={x} y="55" width="9" height="10" rx="1.5" fill="#93C5FD" />
          <rect x={x} y="70" width="9" height="10" rx="1.5" fill="#93C5FD" />
        </React.Fragment>
      ))}
      {/* Main campus building */}
      <rect x="126" y="34" width="108" height="50" rx="2" fill="#FFFFFF" stroke="#CBD5E1" />
      {/* Pediment & roof */}
      <path d="M120 35L180 14L240 35H120Z" fill="#C2410C" />
      <path d="M132 34L180 18L228 34H132Z" fill="#F8FAFC" />
      <circle cx="180" cy="27" r="3.5" fill="#1E4FD8" />
      {/* Pillars & arches */}
      {[140, 158, 200, 218].map((x) => (
        <rect key={x} x={x} y="40" width="5" height="44" fill="#E2E8F0" />
      ))}
      <path d="M168 84V62C168 56 173 51 180 51C187 51 192 56 192 62V84H168Z" fill="#1E4FD8" />
      {/* Foliage & lawn */}
      <circle cx="42" cy="70" r="14" fill="#16A34A" />
      <circle cx="318" cy="70" r="15" fill="#15803D" />
      <rect x="0" y="84" width="360" height="12" fill="#22C55E" />
      <path d="M165 84H195L206 96H154L165 84Z" fill="#E2E8F0" />
      <defs>
        <linearGradient id="skyGrad" x1="180" y1="0" x2="180" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="#DBEAFE" />
          <stop offset="1" stopColor="#EFF6FF" />
        </linearGradient>
      </defs>
    </svg>
  );
}
