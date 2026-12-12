import React, { useId, useState } from 'react';
import { AsianLeagueId, Club, Language, SponsorDeal } from '../types/game';
import { SPONSOR_SLOT_META } from '../engine/clubSystemsEngine';

interface CommercialJerseyPreviewProps {
  club: Club;
  lang: Language;
  compact?: boolean;
}

type KitVariant = 'HOME' | 'AWAY' | 'THIRD';
type JerseyPattern = 'STRIPES' | 'HOOPS' | 'SASH' | 'CHEVRON' | 'CLASSIC';

const JERSEY_SILHOUETTE_PATH =
  'M 74 20 L 42 36 L 14 78 L 42 98 L 58 75 L 58 194 Q 110 202 162 194 L 162 75 L 178 98 L 206 78 L 178 36 L 146 20 Q 110 38 74 20 Z';

function pickJerseyPattern(clubId: string): JerseyPattern {
  let hash = 0;
  for (let i = 0; i < clubId.length; i++) {
    hash = (hash * 33 + clubId.charCodeAt(i)) >>> 0;
  }
  const patterns: JerseyPattern[] = ['STRIPES', 'CLASSIC', 'HOOPS', 'SASH', 'CHEVRON'];
  return patterns[hash % patterns.length];
}

function getSlotDeal(
  club: Club,
  slot: 'FRONT_OF_SHIRT' | 'KIT_APPAREL' | 'SLEEVE' | 'TRAINING_BACK' | 'STADIUM_PARTNER',
): SponsorDeal | undefined {
  return (club.finances.sponsors ?? []).find((s) => s.slot === slot);
}

function getLeagueSleeveBadge(club: Club): { code: string; sub: string; accent: string; bg: string } {
  if (club.worldLeagueId) {
    const [nat, div] = club.worldLeagueId.split('_');
    const isEuro = club.confederation === 'EUROPE';
    return {
      code: `${nat}${div ?? '1'}`,
      sub: nat ?? 'GLB',
      accent: isEuro ? '#38BDF8' : '#10B981',
      bg: isEuro ? '#08182A' : '#061B14',
    };
  }
  if (club.region === 'ASIA' && club.asianLeagueId) {
    const map: Record<AsianLeagueId, { code: string; sub: string; accent: string; bg: string }> = {
      J1_LEAGUE: { code: 'J1', sub: 'JPN', accent: '#EF4444', bg: '#1A0A0D' },
      K_LEAGUE_1: { code: 'KL1', sub: 'KOR', accent: '#38BDF8', bg: '#08182A' },
      THAI_LEAGUE_1: { code: 'TL1', sub: 'THA', accent: '#F59E0B', bg: '#1C1408' },
      MALAYSIA_SUPER: { code: 'MSL', sub: 'MAS', accent: '#FACC15', bg: '#1A1708' },
      SAUDI_PRO: { code: 'SPL', sub: 'KSA', accent: '#10B981', bg: '#071A12' },
      A_LEAGUE: { code: 'AL', sub: 'AUS', accent: '#F97316', bg: '#1C1007' },
      V_LEAGUE_1: { code: 'VL1', sub: 'VIE', accent: '#F43F5E', bg: '#1D0A10' },
      SINGAPORE_PL: { code: 'SPL', sub: 'SGP', accent: '#E11D48', bg: '#1A080E' },
      CHINESE_SUPER: { code: 'CSL', sub: 'CHN', accent: '#DC2626', bg: '#1B0A0A' },
      QATAR_STARS: { code: 'QSL', sub: 'QAT', accent: '#991B1B', bg: '#19080C' },
    };
    return map[club.asianLeagueId];
  }
  if (club.tier === 'LIGA_1') {
    return { code: 'D1', sub: 'GLB', accent: '#10B981', bg: '#061B14' };
  }
  if (club.tier === 'LIGA_2') {
    return { code: 'D2', sub: 'GLB', accent: '#38BDF8', bg: '#071728' };
  }
  return { code: 'GL', sub: 'PRO', accent: '#F59E0B', bg: '#1B1407' };
}

function formatSleeveBrand(name: string): { text: string; fontSize: number } {
  const clean = name.trim().toUpperCase();
  if (clean.length <= 6) return { text: clean, fontSize: 5.5 };
  if (clean.length <= 9) return { text: clean, fontSize: 4.7 };
  if (clean.length <= 12) return { text: clean, fontSize: 4.1 };
  const firstWord = clean.split(/\s+/)[0] ?? clean;
  if (firstWord.length >= 4 && firstWord.length <= 10) {
    return { text: firstWord, fontSize: firstWord.length > 7 ? 4.4 : 5.0 };
  }
  return { text: `${clean.slice(0, 10)}…`, fontSize: 4.1 };
}

export const CommercialJerseyPreview: React.FC<CommercialJerseyPreviewProps> = ({
  club,
  lang,
  compact = false,
}) => {
  const [kitVariant, setKitVariant] = useState<KitVariant>('HOME');
  const uid = useId().replace(/:/g, '');

  const frontDeal = getSlotDeal(club, 'FRONT_OF_SHIRT');
  const apparelDeal = getSlotDeal(club, 'KIT_APPAREL');
  const sleeveDeal = getSlotDeal(club, 'SLEEVE');

  const clubPrimary = club.primaryColor || '#10B981';
  const clubSecondary = club.secondaryColor || '#F8FAFC';

  // Derive realistic Home / Away / Third kit palettes from club's official colors
  const palette =
    kitVariant === 'HOME'
      ? { base: clubPrimary, trim: clubSecondary, patternOpacity: 0.2 }
      : kitVariant === 'AWAY'
      ? { base: clubSecondary === '#000000' || clubSecondary === '#0F172A' ? '#E2E8F0' : clubSecondary, trim: clubPrimary, patternOpacity: 0.24 }
      : { base: '#111827', trim: clubPrimary, patternOpacity: 0.28 };

  const pattern: JerseyPattern =
    kitVariant === 'HOME'
      ? pickJerseyPattern(club.id)
      : kitVariant === 'AWAY'
      ? 'SASH'
      : 'CHEVRON';

  const frontName = frontDeal?.brandName ?? (lang === 'id' ? 'SLOT TERBUKA' : 'OPEN SLOT');
  const apparelName = apparelDeal?.brandName ?? 'APPAREL';
  const sleeveName = sleeveDeal?.brandName ?? '';
  const sleeveFormatted = sleeveName ? formatSleeveBrand(sleeveName) : null;
  const leagueBadge = getLeagueSleeveBadge(club);

  const frontFontSize = frontName.length > 12 ? 10.5 : frontName.length > 8 ? 12.5 : 14.5;
  const clipId = `jerseyClip_${uid}`;
  const gradId = `jerseyGrad_${uid}`;
  const shadeId = `jerseyShade_${uid}`;

  const kitLabels: Array<{ id: KitVariant; labelId: string; labelEn: string }> = [
    { id: 'HOME', labelId: 'Kandang', labelEn: 'Home' },
    { id: 'AWAY', labelId: 'Tandang', labelEn: 'Away' },
    { id: 'THIRD', labelId: 'Ketiga', labelEn: 'Third' },
  ];

  return (
    <div className="flex flex-col items-center">
      {/* Interactive Home / Away / Third Template Selector */}
      <div className="mb-2 inline-flex items-center gap-0.5 rounded-lg border border-slate-800 bg-[#070D1A] p-0.5">
        {kitLabels.map((k) => {
          const active = kitVariant === k.id;
          return (
            <button
              key={k.id}
              type="button"
              onClick={() => setKitVariant(k.id)}
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#152238] text-[#10B981]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {lang === 'id' ? k.labelId : k.labelEn}
            </button>
          );
        })}
      </div>

      <div
        className={`relative flex items-center justify-center rounded-xl border border-slate-800 bg-[#070D1A] ${
          compact ? 'h-[146px] w-[148px] p-2' : 'h-[218px] w-[224px] p-3'
        }`}
      >
        <svg
          viewBox="0 0 220 215"
          className="h-full w-full drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)]"
          role="img"
          aria-label={`${club.name} ${kitVariant} Commercial Jersey`}
        >
          <defs>
            <clipPath id={clipId}>
              <path d={JERSEY_SILHOUETTE_PATH} />
            </clipPath>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.base} stopOpacity="1" />
              <stop offset="100%" stopColor={palette.base} stopOpacity="0.84" />
            </linearGradient>
            <linearGradient id={shadeId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#000000" stopOpacity="0.22" />
              <stop offset="22%" stopColor="#000000" stopOpacity="0" />
              <stop offset="78%" stopColor="#000000" stopOpacity="0" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.26" />
            </linearGradient>
          </defs>

          {/* Main Jersey Base Silhouette */}
          <path d={JERSEY_SILHOUETTE_PATH} fill={`url(#${gradId})`} />

          {/* Clipped Fabric Patterns, Cuffs & Sleeve Patches */}
          <g clipPath={`url(#${clipId})`}>
            {/* Kit Template Pattern (Stripes / Hoops / Sash / Chevron / Classic) */}
            {pattern === 'STRIPES' && (
              <>
                <rect x="66" y="18" width="14" height="184" fill={palette.trim} fillOpacity={palette.patternOpacity} />
                <rect x="103" y="18" width="14" height="184" fill={palette.trim} fillOpacity={palette.patternOpacity} />
                <rect x="140" y="18" width="14" height="184" fill={palette.trim} fillOpacity={palette.patternOpacity} />
              </>
            )}
            {pattern === 'HOOPS' && (
              <>
                <rect x="46" y="48" width="128" height="18" fill={palette.trim} fillOpacity={palette.patternOpacity} />
                <rect x="46" y="88" width="128" height="18" fill={palette.trim} fillOpacity={palette.patternOpacity} />
                <rect x="46" y="128" width="128" height="18" fill={palette.trim} fillOpacity={palette.patternOpacity} />
                <rect x="46" y="168" width="128" height="18" fill={palette.trim} fillOpacity={palette.patternOpacity} />
              </>
            )}
            {pattern === 'SASH' && (
              <path
                d="M 54 20 L 82 20 L 172 198 L 144 198 Z"
                fill={palette.trim}
                fillOpacity={palette.patternOpacity}
              />
            )}
            {pattern === 'CHEVRON' && (
              <path
                d="M 52 72 L 110 108 L 168 72 L 168 94 L 110 130 L 52 94 Z"
                fill={palette.trim}
                fillOpacity={palette.patternOpacity}
              />
            )}
            {pattern === 'CLASSIC' && (
              <>
                <line x1="64" y1="54" x2="64" y2="195" stroke={palette.trim} strokeOpacity="0.16" strokeWidth="7" />
                <line x1="156" y1="54" x2="156" y2="195" stroke={palette.trim} strokeOpacity="0.16" strokeWidth="7" />
              </>
            )}

            {/* Subtle Side Panels & Shading */}
            <path d={JERSEY_SILHOUETTE_PATH} fill={`url(#${shadeId})`} />

            {/* Subtle Shoulder Raglan Seams */}
            <path
              d="M 58 75 L 74 20 M 162 75 L 146 20"
              stroke="#000000"
              strokeOpacity="0.18"
              strokeWidth="1.2"
              fill="none"
            />

            {/* Sleeve Cuffs */}
            <path d="M 14 78 L 42 98 L 47 91 L 19 71 Z" fill={palette.trim} fillOpacity="0.92" />
            <path d="M 206 78 L 178 98 L 173 91 L 201 71 Z" fill={palette.trim} fillOpacity="0.92" />

            {/* Right Sleeve Competition Patch */}
            <g transform="translate(41, 62) rotate(35)">
              <path
                d="M -9.5 -9.5 L 9.5 -9.5 L 9.5 1.5 Q 9.5 9.2 0 11.8 Q -9.5 9.2 -9.5 1.5 Z"
                fill={leagueBadge.bg}
                fillOpacity="0.92"
                stroke={leagueBadge.accent}
                strokeWidth="1.15"
              />
              <text
                x="0"
                y="0.5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={leagueBadge.code.length > 2 ? '5.4' : '6.4'}
                fontWeight="800"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.2"
              >
                {leagueBadge.code}
              </text>
              <text
                x="0"
                y="6.4"
                textAnchor="middle"
                fill={leagueBadge.accent}
                fontSize="3.6"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.4"
              >
                {leagueBadge.sub}
              </text>
            </g>

            {/* Left Sleeve Sponsor Patch */}
            {sleeveFormatted && (
              <g transform="translate(179, 63) rotate(-35)">
                <rect
                  x="-17"
                  y="-7.5"
                  width="34"
                  height="15"
                  rx="3"
                  fill="#070D1A"
                  fillOpacity="0.86"
                  stroke={sleeveDeal?.accentColor ?? '#38BDF8'}
                  strokeOpacity="0.9"
                  strokeWidth="1.05"
                />
                <line
                  x1="-12"
                  y1="-4.6"
                  x2="12"
                  y2="-4.6"
                  stroke={sleeveDeal?.accentColor ?? '#38BDF8'}
                  strokeOpacity="0.45"
                  strokeWidth="0.6"
                />
                <text
                  x="0"
                  y="2.4"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={sleeveFormatted.fontSize}
                  fontWeight="800"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  letterSpacing="0.25"
                >
                  {sleeveFormatted.text}
                </text>
              </g>
            )}
          </g>

          {/* Crisp Outer Jersey Border Stroke */}
          <path
            d={JERSEY_SILHOUETTE_PATH}
            fill="none"
            stroke={palette.trim}
            strokeOpacity="0.52"
            strokeWidth="2"
          />

          {/* Collar Trim */}
          <path
            d="M 74 20 Q 110 42 146 20 Q 137 14 131 15 Q 110 30 89 15 Q 83 14 74 20 Z"
            fill={palette.trim}
          />
          <path d="M 88 15 Q 110 29 132 15 Q 110 22 88 15 Z" fill="#0A1222" />

          {/* Apparel Mark */}
          <g transform="translate(77, 63)">
            <rect
              x="-14"
              y="-9"
              width="34"
              height="16"
              rx="3"
              fill="#070D1A"
              fillOpacity="0.64"
              stroke={palette.trim}
              strokeOpacity="0.45"
              strokeWidth="0.8"
            />
            <text
              x="3"
              y="2.2"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="6.6"
              fontWeight="800"
              fontFamily="Plus Jakarta Sans, sans-serif"
              letterSpacing="0.4"
            >
              {apparelName.slice(0, 7).toUpperCase()}
            </text>
          </g>

          {/* Club Crest */}
          <g transform="translate(141, 63)">
            <path
              d="M -10 -11 L 10 -11 L 10 1 Q 10 10 0 14 Q -10 10 -10 1 Z"
              fill={clubSecondary}
              stroke="#070D1A"
              strokeWidth="1.2"
            />
            <path
              d="M -7.5 -8.5 L 7.5 -8.5 L 7.5 0.5 Q 7.5 7.5 0 10.5 Q -7.5 7.5 -7.5 0.5 Z"
              fill={clubPrimary}
            />
            <text
              x="0"
              y="3"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="6.2"
              fontWeight="800"
              fontFamily="JetBrains Mono, monospace"
            >
              {club.shortName.slice(0, 3)}
            </text>
          </g>

          {/* Front-of-Shirt Main Sponsor Plate */}
          <g transform="translate(110, 114)">
            <rect
              x="-46"
              y="-18"
              width="92"
              height="34"
              rx="5"
              fill="#070D1A"
              fillOpacity="0.76"
              stroke={frontDeal?.accentColor ?? palette.trim}
              strokeOpacity="0.68"
              strokeWidth="1.2"
            />
            <text
              x="0"
              y="3"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={frontFontSize}
              fontWeight="800"
              fontFamily="Plus Jakarta Sans, sans-serif"
              letterSpacing="0.3"
            >
              {frontName.length > 15 ? `${frontName.slice(0, 14)}…` : frontName}
            </text>
            <text
              x="0"
              y="12.5"
              textAnchor="middle"
              fill={frontDeal?.accentColor ?? '#94A3B8'}
              fontSize="5.4"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              letterSpacing="0.8"
            >
              {frontDeal ? (lang === 'id' ? 'SPONSOR UTAMA' : 'MAIN PARTNER') : 'AVAILABLE'}
            </text>
          </g>

          {/* Bottom Hem Authentic Tag */}
          <rect x="65" y="182" width="16" height="5" rx="1.5" fill={palette.trim} fillOpacity="0.58" />
        </svg>
      </div>

      {!compact && (
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
          <span>
            {SPONSOR_SLOT_META.FRONT_OF_SHIRT[lang === 'id' ? 'shortId' : 'shortEn']}:{' '}
            <strong className="text-slate-100">{frontDeal?.brandName ?? '—'}</strong>
          </span>
          <span>·</span>
          <span>
            {SPONSOR_SLOT_META.KIT_APPAREL[lang === 'id' ? 'shortId' : 'shortEn']}:{' '}
            <strong className="text-slate-100">{apparelDeal?.brandName ?? '—'}</strong>
          </span>
          <span>·</span>
          <span>
            {SPONSOR_SLOT_META.SLEEVE[lang === 'id' ? 'shortId' : 'shortEn']}:{' '}
            <strong className="text-slate-100">{sleeveDeal?.brandName ?? '—'}</strong>
          </span>
        </div>
      )}
    </div>
  );
};
