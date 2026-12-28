import React, { useId, useState } from 'react';
import { useMedia } from '../context/MediaContext';
import { resolveIso2FromNationOrNationality } from '../data/officialLeagueMappings';
import type { NationId, WorldLeagueId } from '../types/game';

/* -------------------------------------------------------------------------- */
/*                                 NationFlag                                 */
/* -------------------------------------------------------------------------- */

interface NationFlagProps {
  nationId?: NationId | string;
  nationality?: string;
  flagUrl?: string;
  size?: number; // height in px (width is 1.5x)
  className?: string;
}

const BuiltInFlagSvg: React.FC<{ iso2?: string; label: string; height: number }> = ({
  iso2,
  label,
  height,
}) => {
  const width = Math.round(height * 1.45);
  const code = (iso2 ?? '').toLowerCase();

  const renderGraphic = () => {
    switch (code) {
      case 'gb-eng':
        return (
          <>
            <rect width="30" height="20" fill="#FFFFFF" />
            <rect x="13" width="4" height="20" fill="#CE1124" />
            <rect y="8" width="30" height="4" fill="#CE1124" />
          </>
        );
      case 'gb-sct':
        return (
          <>
            <rect width="30" height="20" fill="#0065BF" />
            <path d="M0 0L30 20M30 0L0 20" stroke="#FFFFFF" strokeWidth="3.2" />
          </>
        );
      case 'gb-wls':
        return (
          <>
            <rect width="30" height="10" fill="#FFFFFF" />
            <rect y="10" width="30" height="10" fill="#00AB39" />
            <circle cx="15" cy="10" r="4" fill="#D30731" />
          </>
        );
      case 'es':
        return (
          <>
            <rect width="30" height="5" fill="#AA151B" />
            <rect y="5" width="30" height="10" fill="#F1BF00" />
            <rect y="15" width="30" height="5" fill="#AA151B" />
            <rect x="6" y="8" width="3" height="4" rx="1" fill="#AA151B" opacity="0.7" />
          </>
        );
      case 'it':
        return (
          <>
            <rect width="10" height="20" fill="#009246" />
            <rect x="10" width="10" height="20" fill="#FFFFFF" />
            <rect x="20" width="10" height="20" fill="#CE2B37" />
          </>
        );
      case 'de':
        return (
          <>
            <rect width="30" height="6.7" fill="#111111" />
            <rect y="6.7" width="30" height="6.7" fill="#DD0000" />
            <rect y="13.4" width="30" height="6.6" fill="#FFCE00" />
          </>
        );
      case 'fr':
        return (
          <>
            <rect width="10" height="20" fill="#0055A4" />
            <rect x="10" width="10" height="20" fill="#FFFFFF" />
            <rect x="20" width="10" height="20" fill="#EF4135" />
          </>
        );
      case 'nl':
        return (
          <>
            <rect width="30" height="6.7" fill="#AE1C28" />
            <rect y="6.7" width="30" height="6.7" fill="#FFFFFF" />
            <rect y="13.4" width="30" height="6.6" fill="#21468B" />
          </>
        );
      case 'pt':
        return (
          <>
            <rect width="11.5" height="20" fill="#006600" />
            <rect x="11.5" width="18.5" height="20" fill="#FF0000" />
            <circle cx="11.5" cy="10" r="3.4" fill="#FFCC00" />
            <circle cx="11.5" cy="10" r="2.2" fill="#FFFFFF" />
          </>
        );
      case 'jp':
        return (
          <>
            <rect width="30" height="20" fill="#FFFFFF" />
            <circle cx="15" cy="10" r="5.5" fill="#BC002D" />
          </>
        );
      case 'kr':
        return (
          <>
            <rect width="30" height="20" fill="#FFFFFF" />
            <circle cx="15" cy="10" r="4.8" fill="#CD2E3A" />
            <path d="M10.2 10A4.8 4.8 0 0 0 19.8 10Z" fill="#0047A0" />
            <rect x="5" y="4" width="3" height="1" fill="#111" transform="rotate(-35 6.5 4.5)" />
            <rect x="22" y="4" width="3" height="1" fill="#111" transform="rotate(35 23.5 4.5)" />
            <rect x="5" y="15" width="3" height="1" fill="#111" transform="rotate(35 6.5 15.5)" />
            <rect x="22" y="15" width="3" height="1" fill="#111" transform="rotate(-35 23.5 15.5)" />
          </>
        );
      case 'sa':
        return (
          <>
            <rect width="30" height="20" fill="#006C35" />
            <rect x="7" y="7" width="16" height="2.4" rx="1" fill="#FFFFFF" opacity="0.9" />
            <rect x="8" y="12.5" width="14" height="1.4" rx="0.7" fill="#FFFFFF" />
          </>
        );
      case 'cn':
        return (
          <>
            <rect width="30" height="20" fill="#DE2910" />
            <circle cx="7" cy="6.5" r="2.3" fill="#FFDE00" />
            <circle cx="11.5" cy="4" r="0.8" fill="#FFDE00" />
            <circle cx="13" cy="6.5" r="0.8" fill="#FFDE00" />
            <circle cx="12.5" cy="9.2" r="0.8" fill="#FFDE00" />
          </>
        );
      case 'qa':
        return (
          <>
            <rect width="30" height="20" fill="#8A1538" />
            <polygon
              points="0,0 8.5,0 11,1.6 8.5,3.3 11,5 8.5,6.6 11,8.3 8.5,10 11,11.6 8.5,13.3 11,15 8.5,16.6 11,18.3 8.5,20 0,20"
              fill="#FFFFFF"
            />
          </>
        );
      case 'au':
        return (
          <>
            <rect width="30" height="20" fill="#00008B" />
            <rect width="14" height="10" fill="#012169" />
            <rect x="5.8" width="2.4" height="10" fill="#FFFFFF" />
            <rect y="3.8" width="14" height="2.4" fill="#FFFFFF" />
            <rect x="6.3" width="1.4" height="10" fill="#C8102E" />
            <rect y="4.3" width="14" height="1.4" fill="#C8102E" />
            <circle cx="22" cy="6" r="1.2" fill="#FFFFFF" />
            <circle cx="24" cy="11" r="1" fill="#FFFFFF" />
            <circle cx="20" cy="14" r="1.2" fill="#FFFFFF" />
            <circle cx="7" cy="15" r="1.6" fill="#FFFFFF" />
          </>
        );
      case 'th':
        return (
          <>
            <rect width="30" height="3.3" fill="#A51931" />
            <rect y="3.3" width="30" height="3.3" fill="#FFFFFF" />
            <rect y="6.6" width="30" height="6.8" fill="#2D2A4A" />
            <rect y="13.4" width="30" height="3.3" fill="#FFFFFF" />
            <rect y="16.7" width="30" height="3.3" fill="#A51931" />
          </>
        );
      case 'my':
        return (
          <>
            <rect width="30" height="20" fill="#FFFFFF" />
            {[0, 4, 8, 12, 16].map((y) => (
              <rect key={y} y={y} width="30" height="2" fill="#CC0001" />
            ))}
            <rect width="15" height="11" fill="#010066" />
            <circle cx="6.2" cy="5.5" r="3" fill="#FFCC00" />
            <circle cx="7.4" cy="5.5" r="2.4" fill="#010066" />
            <circle cx="9.8" cy="5.5" r="1.5" fill="#FFCC00" />
          </>
        );
      case 'vn':
        return (
          <>
            <rect width="30" height="20" fill="#DA251D" />
            <polygon
              points="15,4.2 16.4,8.6 21,8.6 17.3,11.2 18.7,15.6 15,12.9 11.3,15.6 12.7,11.2 9,8.6 13.6,8.6"
              fill="#FFFF00"
            />
          </>
        );
      case 'sg':
        return (
          <>
            <rect width="30" height="10" fill="#EF3340" />
            <rect y="10" width="30" height="10" fill="#FFFFFF" />
            <circle cx="6.8" cy="5" r="2.9" fill="#FFFFFF" />
            <circle cx="8" cy="5" r="2.4" fill="#EF3340" />
            <circle cx="9.8" cy="3.6" r="0.6" fill="#FFFFFF" />
            <circle cx="11.2" cy="5" r="0.6" fill="#FFFFFF" />
            <circle cx="9.8" cy="6.4" r="0.6" fill="#FFFFFF" />
          </>
        );
      case 'id':
        return (
          <>
            <rect width="30" height="10" fill="#CE1126" />
            <rect y="10" width="30" height="10" fill="#FFFFFF" />
          </>
        );
      case 'br':
        return (
          <>
            <rect width="30" height="20" fill="#009C3B" />
            <polygon points="15,2.5 27,10 15,17.5 3,10" fill="#FFDF00" />
            <circle cx="15" cy="10" r="4.2" fill="#002776" />
          </>
        );
      case 'us':
        return (
          <>
            <rect width="30" height="20" fill="#FFFFFF" />
            {[0, 3.2, 6.4, 9.6, 12.8, 16, 19.2].map((y) => (
              <rect key={y} y={y} width="30" height="1.6" fill="#B22234" />
            ))}
            <rect width="13.5" height="10.8" fill="#3C3B6E" />
            <circle cx="3.2" cy="2.8" r="0.7" fill="#FFFFFF" />
            <circle cx="6.8" cy="2.8" r="0.7" fill="#FFFFFF" />
            <circle cx="10.2" cy="2.8" r="0.7" fill="#FFFFFF" />
            <circle cx="5" cy="5.5" r="0.7" fill="#FFFFFF" />
            <circle cx="8.6" cy="5.5" r="0.7" fill="#FFFFFF" />
            <circle cx="3.2" cy="8.2" r="0.7" fill="#FFFFFF" />
            <circle cx="6.8" cy="8.2" r="0.7" fill="#FFFFFF" />
            <circle cx="10.2" cy="8.2" r="0.7" fill="#FFFFFF" />
          </>
        );
      case 'ar':
        return (
          <>
            <rect width="30" height="6.7" fill="#74ACDF" />
            <rect y="6.7" width="30" height="6.6" fill="#FFFFFF" />
            <rect y="13.3" width="30" height="6.7" fill="#74ACDF" />
            <circle cx="15" cy="10" r="2.2" fill="#F6B40E" />
          </>
        );
      case 'be':
        return (
          <>
            <rect width="10" height="20" fill="#111111" />
            <rect x="10" width="10" height="20" fill="#FDDA24" />
            <rect x="20" width="10" height="20" fill="#EF3340" />
          </>
        );
      case 'hr':
        return (
          <>
            <rect width="30" height="6.7" fill="#FF0000" />
            <rect y="6.7" width="30" height="6.6" fill="#FFFFFF" />
            <rect y="13.3" width="30" height="6.7" fill="#171796" />
            <rect x="12.5" y="7" width="5" height="5" fill="#FF0000" />
          </>
        );
      case 'uy':
        return (
          <>
            <rect width="30" height="20" fill="#FFFFFF" />
            {[2.8, 7.6, 12.4, 17.2].map((y) => (
              <rect key={y} y={y} width="30" height="2" fill="#0038A8" />
            ))}
            <rect width="11" height="10" fill="#FFFFFF" />
            <circle cx="5.5" cy="5" r="2.6" fill="#FCD116" />
          </>
        );
      case 'co':
        return (
          <>
            <rect width="30" height="10" fill="#FCD116" />
            <rect y="10" width="30" height="5" fill="#003893" />
            <rect y="15" width="30" height="5" fill="#CE1126" />
          </>
        );
      case 'ng':
        return (
          <>
            <rect width="10" height="20" fill="#008751" />
            <rect x="10" width="10" height="20" fill="#FFFFFF" />
            <rect x="20" width="10" height="20" fill="#008751" />
          </>
        );
      case 'sn':
        return (
          <>
            <rect width="10" height="20" fill="#00853F" />
            <rect x="10" width="10" height="20" fill="#FDEF42" />
            <rect x="20" width="10" height="20" fill="#E31B23" />
            <circle cx="15" cy="10" r="1.8" fill="#00853F" />
          </>
        );
      case 'ma':
        return (
          <>
            <rect width="30" height="20" fill="#C1272D" />
            <circle cx="15" cy="10" r="4" fill="none" stroke="#006233" strokeWidth="1.6" />
          </>
        );
      case 'eg':
        return (
          <>
            <rect width="30" height="6.7" fill="#CE1126" />
            <rect y="6.7" width="30" height="6.6" fill="#FFFFFF" />
            <rect y="13.3" width="30" height="6.7" fill="#111111" />
            <circle cx="15" cy="10" r="1.8" fill="#C09300" />
          </>
        );
      case 'dk':
        return (
          <>
            <rect width="30" height="20" fill="#C60C30" />
            <rect x="9" width="3.5" height="20" fill="#FFFFFF" />
            <rect y="8.2" width="30" height="3.6" fill="#FFFFFF" />
          </>
        );
      case 'se':
        return (
          <>
            <rect width="30" height="20" fill="#006AA7" />
            <rect x="9" width="3.5" height="20" fill="#FECC00" />
            <rect y="8.2" width="30" height="3.6" fill="#FECC00" />
          </>
        );
      case 'no':
        return (
          <>
            <rect width="30" height="20" fill="#BA0C2F" />
            <rect x="8.5" width="4.5" height="20" fill="#FFFFFF" />
            <rect y="7.8" width="30" height="4.4" fill="#FFFFFF" />
            <rect x="9.8" width="2" height="20" fill="#00205B" />
            <rect y="9" width="30" height="2" fill="#00205B" />
          </>
        );
      case 'ch':
        return (
          <>
            <rect width="30" height="20" fill="#D52B1E" />
            <rect x="13" y="4.5" width="4" height="11" fill="#FFFFFF" />
            <rect x="9.5" y="8" width="11" height="4" fill="#FFFFFF" />
          </>
        );
      case 'pl':
        return (
          <>
            <rect width="30" height="10" fill="#FFFFFF" />
            <rect y="10" width="30" height="10" fill="#DC143C" />
          </>
        );
      case 'ie':
        return (
          <>
            <rect width="10" height="20" fill="#169B62" />
            <rect x="10" width="10" height="20" fill="#FFFFFF" />
            <rect x="20" width="10" height="20" fill="#FF883E" />
          </>
        );
      case 'tr':
        return (
          <>
            <rect width="30" height="20" fill="#E30A17" />
            <circle cx="12" cy="10" r="4.5" fill="#FFFFFF" />
            <circle cx="13.5" cy="10" r="3.6" fill="#E30A17" />
            <circle cx="17.8" cy="10" r="1.4" fill="#FFFFFF" />
          </>
        );
      case 'mx':
        return (
          <>
            <rect width="10" height="20" fill="#006847" />
            <rect x="10" width="10" height="20" fill="#FFFFFF" />
            <rect x="20" width="10" height="20" fill="#CE1126" />
            <circle cx="15" cy="10" r="2.2" fill="#8B5A2B" />
          </>
        );
      default:
        return (
          <>
            <rect width="30" height="20" fill="#1E293B" />
            <text
              x="15"
              y="13.3"
              textAnchor="middle"
              fill="#CBD5E1"
              fontFamily="JetBrains Mono, monospace"
              fontSize="8.2"
              fontWeight="700"
            >
              {label.slice(0, 3).toUpperCase()}
            </text>
          </>
        );
    }
  };

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 30 20"
      className="block shrink-0 rounded-[2px] border border-white/15"
      aria-label={label}
    >
      {renderGraphic()}
    </svg>
  );
};

export const NationFlag: React.FC<NationFlagProps> = ({
  nationId,
  nationality,
  flagUrl,
  size = 14,
  className = '',
}) => {
  const { resolveMediaUrl, markUrlFailed, mediaVersion } = useMedia();
  const [localErrUrl, setLocalErrUrl] = useState<string | null>(null);
  void mediaVersion;

  const resolvedUrl = resolveMediaUrl('nation', nationId, nationality, flagUrl);
  const iso2 = resolveIso2FromNationOrNationality(nationId, nationality);
  const label = nationality ?? String(nationId ?? 'INT');
  const width = Math.round(size * 1.45);

  if (resolvedUrl && resolvedUrl !== localErrUrl) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[2px] border border-white/15 bg-slate-900 ${className}`}
        style={{ width, height: size }}
      >
        <img
          src={resolvedUrl}
          alt={label}
          width={width}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={() => {
            setLocalErrUrl(resolvedUrl);
            markUrlFailed(resolvedUrl);
          }}
        />
      </span>
    );
  }

  return (
    <span className={`inline-flex shrink-0 items-center ${className}`} title={label}>
      <BuiltInFlagSvg iso2={iso2} label={label} height={size} />
    </span>
  );
};

/* -------------------------------------------------------------------------- */
/*                                 LeagueLogo                                 */
/* -------------------------------------------------------------------------- */

interface LeagueLogoProps {
  leagueId?: WorldLeagueId | string;
  shortName: string;
  division?: 1 | 2;
  logoUrl?: string;
  size?: number;
  className?: string;
}

export const LeagueLogo: React.FC<LeagueLogoProps> = ({
  leagueId,
  shortName,
  division = 1,
  logoUrl,
  size = 28,
  className = '',
}) => {
  const { resolveMediaUrl, markUrlFailed, mediaVersion } = useMedia();
  const [localErrUrl, setLocalErrUrl] = useState<string | null>(null);
  void mediaVersion;

  const resolvedUrl = resolveMediaUrl('league', leagueId, shortName, logoUrl);
  if (resolvedUrl && resolvedUrl !== localErrUrl) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src={resolvedUrl}
          alt={shortName}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
          onError={() => {
            setLocalErrUrl(resolvedUrl);
            markUrlFailed(resolvedUrl);
          }}
        />
      </span>
    );
  }

  const accent = division === 1 ? '#10B981' : '#38BDF8';
  const code = shortName
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-label={shortName}
    >
      <rect x="2" y="2" width="32" height="32" rx="7" fill="#0B1324" stroke={accent} strokeWidth="2" />
      <path d="M2 10C10 6 26 6 34 10" stroke={accent} strokeOpacity="0.45" strokeWidth="1.2" />
      <circle cx="18" cy="11.5" r="2.2" fill={accent} fillOpacity="0.9" />
      <text
        x="18"
        y="24.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="JetBrains Mono, monospace"
        fontSize="9.5"
        fontWeight="700"
        letterSpacing="0.04em"
      >
        {code}
      </text>
    </svg>
  );
};

/* -------------------------------------------------------------------------- */
/*                                PlayerAvatar                                */
/* -------------------------------------------------------------------------- */

interface PlayerAvatarProps {
  playerId?: string;
  playerName: string;
  photoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  shirtNumber?: number;
  size?: number;
  rounded?: 'full' | 'lg';
  className?: string;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  playerId,
  playerName,
  photoUrl,
  primaryColor = '#1E293B',
  secondaryColor = '#10B981',
  shirtNumber,
  size = 36,
  rounded = 'lg',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const { resolveMediaUrl, markUrlFailed, mediaVersion } = useMedia();
  const [localErrUrl, setLocalErrUrl] = useState<string | null>(null);
  void mediaVersion;

  const resolvedUrl = resolveMediaUrl('player', playerId, playerName, photoUrl);
  const radiusClass = rounded === 'full' ? 'rounded-full' : 'rounded-lg';

  if (resolvedUrl && resolvedUrl !== localErrUrl) {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-slate-700/80 bg-[#0B1324] ${radiusClass} ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src={resolvedUrl}
          alt={playerName}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-top"
          onError={() => {
            setLocalErrUrl(resolvedUrl);
            markUrlFailed(resolvedUrl);
          }}
        />
      </span>
    );
  }

  // Deterministic skin-tone silhouette palette for tasteful uniform avatar fallback
  const skinTones = ['#E8BEAC', '#D8A48F', '#C6866A', '#9E6B52', '#704B3A'];
  let hash = 0;
  for (let i = 0; i < playerName.length; i++) hash = (hash * 31 + playerName.charCodeAt(i)) >>> 0;
  const skin = skinTones[hash % skinTones.length];
  const bgGradId = `pav_bg_${uid}`;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-slate-700/80 ${radiusClass} ${className}`}
      style={{ width: size, height: size }}
      title={playerName}
    >
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={bgGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#162238" />
            <stop offset="100%" stopColor="#080E1C" />
          </linearGradient>
        </defs>
        <rect width="48" height="48" fill={`url(#${bgGradId})`} />
        {/* Shoulders / Jersey */}
        <path
          d="M6 48C6 36.5 14 31 24 31C34 31 42 36.5 42 48H6Z"
          fill={primaryColor}
        />
        {/* Collar trim */}
        <path
          d="M17.5 31.8C19.5 35.5 28.5 35.5 30.5 31.8"
          stroke={secondaryColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Neck */}
        <rect x="20.2" y="25.5" width="7.6" height="7" rx="2" fill={skin} />
        {/* Head */}
        <ellipse cx="24" cy="18.2" rx="8.4" ry="9.4" fill={skin} />
        {/* Hair cap */}
        <path
          d="M15.6 17.5C15.6 11.2 19.2 8.2 24 8.2C28.8 8.2 32.4 11.2 32.4 17.5C30.8 14.3 27.6 13.4 24 13.4C20.4 13.4 17.2 14.3 15.6 17.5Z"
          fill="#1B1F27"
        />
        {/* Subtle shirt number badge on larger avatars */}
        {shirtNumber !== undefined && size >= 34 && (
          <text
            x="24"
            y="43.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fillOpacity="0.9"
            fontFamily="JetBrains Mono, monospace"
            fontSize="8.5"
            fontWeight="700"
            style={{ paintOrder: 'stroke', stroke: 'rgba(7,13,26,0.85)', strokeWidth: '2px' }}
          >
            {shirtNumber}
          </text>
        )}
      </svg>
    </span>
  );
};
