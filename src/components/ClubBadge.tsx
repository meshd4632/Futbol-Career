import React, { useId } from 'react';
import type { Club } from '../types/game';

interface ClubBadgeProps {
  club?: Club;
  size?: 'sm' | 'md' | 'lg';
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const SHIELD_PATHS = [
  // Classic pointed heater shield
  'M 50 5 L 88 15 V 50 C 88 73 69 89 50 96 C 31 89 12 73 12 50 V 15 Z',
  // Curved top shield
  'M 50 6 C 68 6 86 14 88 18 V 52 C 88 74 70 89 50 96 C 30 89 12 74 12 52 V 18 C 14 14 32 6 50 6 Z',
  // Classic roundel / crest circle
  'M 50 6 A 44 44 0 1 1 49.99 6 Z',
  // Broad notched shield
  'M 14 10 H 86 V 48 C 86 73 69 88 50 96 C 31 88 14 73 14 48 Z',
];

export const ClubBadge: React.FC<ClubBadgeProps> = ({ club, size = 'md' }) => {
  const uid = useId().replace(/:/g, '');
  const dims = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';

  if (!club) {
    return (
      <div
        className={`${dims} rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-[10px] text-slate-400 shrink-0`}
      >
        FC
      </div>
    );
  }

  const hash = hashString(`${club.id}:${club.name}`);
  const shapePath = SHIELD_PATHS[hash % SHIELD_PATHS.length];
  const pattern = (hash >> 3) % 6; // 0: halves, 1: stripes, 2: sash, 3: hoops, 4: quarters, 5: chevron
  const clipId = `crest-clip-${uid}`;
  const starCount = club.reputation >= 88 ? 2 : club.reputation >= 80 ? 1 : 0;

  return (
    <div className={`${dims} relative shrink-0 select-none`} title={club.name}>
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md">
        <defs>
          <clipPath id={clipId}>
            <path d={shapePath} />
          </clipPath>
        </defs>

        {/* Base & Pattern */}
        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="0" width="100" height="100" fill={club.primaryColor} />

          {pattern === 0 && (
            <rect x="50" y="0" width="50" height="100" fill={club.secondaryColor} />
          )}

          {pattern === 1 && (
            <>
              <rect x="16" y="0" width="14" height="100" fill={club.secondaryColor} />
              <rect x="43" y="0" width="14" height="100" fill={club.secondaryColor} />
              <rect x="70" y="0" width="14" height="100" fill={club.secondaryColor} />
            </>
          )}

          {pattern === 2 && (
            <polygon points="-10,85 85,-10 110,15 15,110" fill={club.secondaryColor} />
          )}

          {pattern === 3 && (
            <>
              <rect x="0" y="20" width="100" height="14" fill={club.secondaryColor} />
              <rect x="0" y="50" width="100" height="14" fill={club.secondaryColor} />
              <rect x="0" y="78" width="100" height="14" fill={club.secondaryColor} />
            </>
          )}

          {pattern === 4 && (
            <>
              <rect x="50" y="0" width="50" height="50" fill={club.secondaryColor} />
              <rect x="0" y="50" width="50" height="50" fill={club.secondaryColor} />
            </>
          )}

          {pattern === 5 && (
            <polygon points="0,34 50,62 100,34 100,52 50,80 0,52" fill={club.secondaryColor} />
          )}

          {/* Subtle glossy top highlight */}
          <path d="M 0 0 H 100 V 42 Q 50 56 0 42 Z" fill="white" opacity="0.10" />

          {/* Center banner for club shortName */}
          <rect x="8" y="38" width="84" height="24" rx="4" fill="#090d16" fillOpacity="0.86" />
          <rect
            x="8"
            y="38"
            width="84"
            height="24"
            rx="4"
            fill="none"
            stroke="white"
            strokeOpacity="0.28"
            strokeWidth="1.5"
          />
        </g>

        {/* Outer metallic shield border */}
        <path d={shapePath} fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="4" />
        <path d={shapePath} fill="none" stroke="rgba(15,23,42,0.75)" strokeWidth="1.5" />

        {/* Reputation stars */}
        {starCount === 1 && (
          <text x="50" y="27" textAnchor="middle" fill="#facc15" fontSize="13" fontWeight="900">
            ★
          </text>
        )}
        {starCount === 2 && (
          <>
            <text x="41" y="27" textAnchor="middle" fill="#facc15" fontSize="12" fontWeight="900">
              ★
            </text>
            <text x="59" y="27" textAnchor="middle" fill="#facc15" fontSize="12" fontWeight="900">
              ★
            </text>
          </>
        )}

        {/* Club Short Name */}
        <text
          x="50"
          y="55.5"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="16"
          fontWeight="900"
          letterSpacing="0.5"
          fontFamily="system-ui, sans-serif"
        >
          {club.shortName}
        </text>
      </svg>
    </div>
  );
};
