import React, { useId, useState } from 'react';
import { useMedia } from '../context/MediaContext';

interface ClubBadgeProps {
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  size?: number;
  className?: string;
  /** Optional GT club ID to resolve uploaded/API custom club logo automatically. */
  clubId?: string;
  /** Optional club full name to help match uploaded logos named after the club. */
  clubName?: string;
  /** Optional direct logo URL override. */
  logoUrl?: string;
}

type CrestPattern = 'HALVES' | 'STRIPES' | 'HOOPS' | 'SASH' | 'CHEVRON';

function pickCrestPattern(shortName: string): CrestPattern {
  let hash = 0;
  for (let i = 0; i < shortName.length; i++) {
    hash = (hash * 31 + shortName.charCodeAt(i)) >>> 0;
  }
  const patterns: CrestPattern[] = ['STRIPES', 'HALVES', 'SASH', 'HOOPS', 'CHEVRON'];
  return patterns[hash % patterns.length];
}

export const ClubBadge: React.FC<ClubBadgeProps> = ({
  shortName,
  primaryColor,
  secondaryColor,
  size = 32,
  className = '',
  clubId,
  clubName,
  logoUrl,
}) => {
  const uid = useId().replace(/:/g, '');
  const clipId = `crest_clip_${uid}`;
  const pattern = pickCrestPattern(shortName);
  const fontSize = size < 26 ? 9 : size < 38 ? 10.5 : 13;
  const { resolveMediaUrl, markUrlFailed, mediaVersion } = useMedia();
  const [localErrUrl, setLocalErrUrl] = useState<string | null>(null);

  const resolvedUrl = resolveMediaUrl('club', clubId, clubName ?? shortName, logoUrl);
  // mediaVersion ensures immediate re-render when an asset is uploaded/deleted
  void mediaVersion;

  if (resolvedUrl && resolvedUrl !== localErrUrl) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src={resolvedUrl}
          alt={clubName ?? shortName}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
          onError={() => {
            setLocalErrUrl(resolvedUrl);
            markUrlFailed(resolvedUrl);
          }}
        />
      </span>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M20 3.2L34.8 8.3V21.5C34.8 31 28.4 37.6 20 40.5C11.6 37.6 5.2 31 5.2 21.5V8.3L20 3.2Z" />
        </clipPath>
      </defs>

      {/* Outer Shield Base */}
      <path
        d="M20 2L36 7.5V21.5C36 31.8 29.1 38.9 20 42C10.9 38.9 4 31.8 4 21.5V7.5L20 2Z"
        fill={primaryColor}
        stroke={secondaryColor}
        strokeWidth="2.1"
      />

      {/* Clipped Vector Pattern */}
      <g clipPath={`url(#${clipId})`}>
        {pattern === 'STRIPES' && (
          <>
            <rect x="10.5" y="2" width="4.5" height="40" fill={secondaryColor} fillOpacity="0.28" />
            <rect x="25" y="2" width="4.5" height="40" fill={secondaryColor} fillOpacity="0.28" />
          </>
        )}
        {pattern === 'HOOPS' && (
          <>
            <rect x="4" y="11" width="32" height="5" fill={secondaryColor} fillOpacity="0.28" />
            <rect x="4" y="22" width="32" height="5" fill={secondaryColor} fillOpacity="0.28" />
            <rect x="4" y="33" width="32" height="5" fill={secondaryColor} fillOpacity="0.24" />
          </>
        )}
        {pattern === 'SASH' && (
          <path
            d="M3 10L11 3L37 32L29 39L3 10Z"
            fill={secondaryColor}
            fillOpacity="0.3"
          />
        )}
        {pattern === 'HALVES' && (
          <rect x="20" y="2" width="16" height="40" fill={secondaryColor} fillOpacity="0.24" />
        )}
        {pattern === 'CHEVRON' && (
          <path
            d="M4 13L20 22L36 13V19L20 28L4 19V13Z"
            fill={secondaryColor}
            fillOpacity="0.3"
          />
        )}

        {/* Top Crest Specular Gloss */}
        <path
          d="M4 2H36V16C28 11 12 11 4 16V2Z"
          fill="#FFFFFF"
          fillOpacity="0.1"
        />
      </g>

      {/* Inner Hairline Shield Trim */}
      <path
        d="M20 4.2L33.8 9V21.3C33.8 30.2 27.8 36.4 20 39.2C12.2 36.4 6.2 30.2 6.2 21.3V9L20 4.2Z"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="0.7"
      />

      {/* Club 3-Letter Monogram */}
      <text
        x="20"
        y="24.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="800"
        fontSize={fontSize}
        letterSpacing="0.03em"
        style={{ paintOrder: 'stroke', stroke: 'rgba(7, 13, 26, 0.82)', strokeWidth: '2.6px' }}
      >
        {shortName.slice(0, 3)}
      </text>
    </svg>
  );
};
