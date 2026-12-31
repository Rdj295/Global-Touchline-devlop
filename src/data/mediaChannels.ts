import posterTransferRumorImg from '../assets/images/poster_transfer_rumor_1798535283130.webp';
import posterTransferSigningImg from '../assets/images/poster_transfer_signing.webp';
import posterTransferMedicalImg from '../assets/images/poster_transfer_medical.webp';
import posterBigMatchImg from '../assets/images/poster_big_match_1798535282004.webp';
import posterBigMatchTunnelImg from '../assets/images/poster_big_match_tunnel.webp';
import posterDerbyFireworksImg from '../assets/images/poster_derby_fireworks.webp';
import posterMatchTacticsImg from '../assets/images/poster_match_tactics_1798535284688.webp';
import posterTacticsAnalystImg from '../assets/images/poster_tactics_analyst.webp';
import posterTacticsTrainingImg from '../assets/images/poster_tactics_training.webp';
import posterPressQuoteImg from '../assets/images/poster_press_quote_1798535284763.webp';
import posterPressMixedzoneImg from '../assets/images/poster_press_mixedzone.webp';
import posterPressDugoutImg from '../assets/images/poster_press_dugout.webp';
import posterLeagueHeadlineImg from '../assets/images/poster_league_headline_1798535283595.webp';
import posterLeagueTrophyImg from '../assets/images/poster_league_trophy.webp';
import posterLeagueTitleLiftImg from '../assets/images/poster_league_title_lift.webp';
import posterAsianIndonesiaImg from '../assets/images/poster_asian_indonesia_1798535283858.webp';
import posterGarudaChoreoImg from '../assets/images/poster_garuda_choreo.webp';
import posterGarudaJakartaImg from '../assets/images/poster_garuda_jakarta.webp';
import posterAsiaEastImg from '../assets/images/poster_asia_east.webp';
import posterAsiaGulfImg from '../assets/images/poster_asia_gulf.webp';
import posterFifaLineupImg from '../assets/images/poster_fifa_lineup.webp';
import posterFifaFlaglightsImg from '../assets/images/poster_fifa_flaglights.webp';
import posterDisciplineMedicalImg from '../assets/images/poster_discipline_medical.webp';
import posterDisciplineRefereeImg from '../assets/images/poster_discipline_referee.webp';

import type { CareerState, Language, NewsArticle, NewsCategory } from '../types/game';

export type MediaRegion = 'GLOBAL' | 'EUROPE' | 'INDONESIA' | 'ASIA';
export type MediaSpecialty = 'TRANSFER' | 'TACTICS' | 'BREAKING' | 'GENERAL';

export interface MediaChannelProfile {
  id: string;
  name: string;
  monogram: string;
  handle: string;
  region: MediaRegion;
  specialty: MediaSpecialty;
  credibilityTier: 1 | 2 | 3;
  accentHex: string;
  journalists: string[];
  signatureLineId?: string;
  signatureLineEn?: string;
  isInsider?: boolean;
}

export interface FanComment {
  id: string;
  handle: string;
  textId: string;
  textEn: string;
  tone: 'POS' | 'NEU' | 'NEG';
}

export interface EnrichedMediaStory {
  id: string;
  article: NewsArticle;
  channel: MediaChannelProfile;
  journalist: string;
  posterSrc: string;
  posterAltId: string;
  posterAltEn: string;
  posterObjectClass: string;
  posterFallbackGradient: string;
  categoryLabelId: string;
  categoryLabelEn: string;
  rumorTagId?: string;
  rumorTagEn?: string;
  fanComments: FanComment[];
  isSynthesized?: boolean;
}

export interface PosterAsset {
  src: string;
  altId: string;
  altEn: string;
  objectClass?: string;
}

export const MEDIA_POSTERS = {
  // Original 6 (keys preserved for backward compatibility)
  transfer: posterTransferRumorImg,
  bigMatch: posterBigMatchImg,
  tactics: posterMatchTacticsImg,
  press: posterPressQuoteImg,
  league: posterLeagueHeadlineImg,
  asia: posterAsianIndonesiaImg,
  // 18 New cinematic dark WebP posters (24 total)
  transferSigning: posterTransferSigningImg,
  transferMedical: posterTransferMedicalImg,
  bigMatchTunnel: posterBigMatchTunnelImg,
  derbyFireworks: posterDerbyFireworksImg,
  tacticsAnalyst: posterTacticsAnalystImg,
  tacticsTraining: posterTacticsTrainingImg,
  pressMixedzone: posterPressMixedzoneImg,
  pressDugout: posterPressDugoutImg,
  leagueTrophy: posterLeagueTrophyImg,
  leagueTitleLift: posterLeagueTitleLiftImg,
  garudaChoreo: posterGarudaChoreoImg,
  garudaJakarta: posterGarudaJakartaImg,
  asiaEast: posterAsiaEastImg,
  asiaGulf: posterAsiaGulfImg,
  fifaLineup: posterFifaLineupImg,
  fifaFlaglights: posterFifaFlaglightsImg,
  disciplineMedical: posterDisciplineMedicalImg,
  disciplineReferee: posterDisciplineRefereeImg,
} as const;

export const MEDIA_POSTER_POOLS: Record<NewsCategory, PosterAsset[]> = {
  TRANSFER_RUMOR: [
    {
      src: posterTransferRumorImg,
      altId: 'Ruang negosiasi transfer malam hari di atas stadion',
      altEn: 'Transfer negotiation boardroom overlooking a night stadium',
    },
    {
      src: posterTransferSigningImg,
      altId: 'Pena dan map kontrak di meja direksi menghadap stadion malam',
      altEn: 'Contract signing folder and fountain pen overlooking a night stadium',
    },
    {
      src: posterTransferMedicalImg,
      altId: 'Jet pribadi dan mobil eksekutif tiba malam hari jelang tes medis',
      altEn: 'Private jet arrival on a rainy night tarmac ahead of a club deal',
    },
  ],
  BIG_MATCH: [
    {
      src: posterBigMatchImg,
      altId: 'Atmosfer stadion malam menjelang laga besar',
      altEn: 'Packed night stadium atmosphere ahead of a big fixture',
    },
    {
      src: posterBigMatchTunnelImg,
      altId: 'Pemain bersiap keluar dari lorong stadion menuju lapangan malam',
      altEn: 'Players lined up inside a glowing stadium tunnel before walkout',
    },
    {
      src: posterDerbyFireworksImg,
      altId: 'Kepulan asap dan suar rivalitas derby di stadion malam',
      altEn: 'Dramatic derby flares and smoke glowing over a packed night arena',
    },
  ],
  MATCH_TACTICS: [
    {
      src: posterMatchTacticsImg,
      altId: 'Ilustrasi jalur umpan taktik di lapangan hijau malam',
      altEn: 'Overhead football pitch with tactical passing lanes at night',
    },
    {
      src: posterTacticsAnalystImg,
      altId: 'Ruang analisis video taktik gelap menghadap stadion',
      altEn: 'Tactical video analysis room overlooking a floodlit pitch',
    },
    {
      src: posterTacticsTrainingImg,
      altId: 'Sesi latihan taktik malam di bawah guyuran hujan dan lampu sorot',
      altEn: 'Evening rain training drill under floodlights with agility cones',
    },
  ],
  PRESS_QUOTE: [
    {
      src: posterPressQuoteImg,
      altId: 'Suasana konferensi pers dengan mikrofon dan kamera',
      altEn: 'Post-match press conference microphones and camera flashes',
      objectClass: 'object-right',
    },
    {
      src: posterPressMixedzoneImg,
      altId: 'Koridor mixed zone dengan barisan mikrofon dan kamera siaran',
      altEn: 'Mixed zone broadcast microphones and camera lenses at night',
    },
    {
      src: posterPressDugoutImg,
      altId: 'Siluet pelatih di pinggir lapangan saat hujan malam',
      altEn: 'Coach silhouette standing in a rain-drenched dugout technical area',
    },
  ],
  LEAGUE_HEADLINE: [
    {
      src: posterLeagueHeadlineImg,
      altId: 'Trofi kejuaraan di bawah sorot lampu stadion',
      altEn: 'Championship trophy under stadium floodlights and confetti',
    },
    {
      src: posterLeagueTrophyImg,
      altId: 'Trofi liga berkilau di atas podium gelap tersorot lampu panggung',
      altEn: 'Silver and gold championship trophy under a dramatic spotlight',
    },
    {
      src: posterLeagueTitleLiftImg,
      altId: 'Hujan konfeti emas di atas lapangan stadion penuh penonton',
      altEn: 'Golden confetti raining over a glowing night pitch after a title win',
    },
  ],
  GARUDA_2026: [
    {
      src: posterAsianIndonesiaImg,
      altId: 'Stadion malam merah putih penuh suporter',
      altEn: 'Packed Southeast Asian night stadium lit in red and white',
    },
    {
      src: posterGarudaChoreoImg,
      altId: 'Koreografi mozaik merah putih megah di tribun stadion malam',
      altEn: 'Massive red-and-white stadium mosaic choreography under mist',
    },
    {
      src: posterGarudaJakartaImg,
      altId: 'Stadion kubah bercahaya merah putih di tengah langit malam kota',
      altEn: 'Domed Southeast Asian stadium lit red-white in a night skyline',
    },
  ],
  ASIAN_MARKET: [
    {
      src: posterAsiaEastImg,
      altId: 'Stadion megah Asia Timur bercahaya biru cyan di malam hari',
      altEn: 'Futuristic East Asian mega stadium glowing cyan at night',
    },
    {
      src: posterAsiaGulfImg,
      altId: 'Stadion gurun modern bercahaya emas dan indigo saat senja',
      altEn: 'Sculpted golden desert football arena glowing at dusk',
    },
    {
      src: posterGarudaJakartaImg,
      altId: 'Atmosfer sepakbola malam Asia Tenggara',
      altEn: 'Illuminated Southeast Asian stadium surrounded by city lights',
    },
  ],
  FIFA_BREAK: [
    {
      src: posterFifaLineupImg,
      altId: 'Barisan tim nasional bersiap di bawah lampu sorot berkabut',
      altEn: 'National team players lined up shoulder to shoulder under mist',
    },
    {
      src: posterFifaFlaglightsImg,
      altId: 'Bola resmi di titik tengah lapangan tersorot dua lampu stadion',
      altEn: 'Match ball on the wet center spot lit by twin floodlight beams',
    },
    {
      src: posterBigMatchTunnelImg,
      altId: 'Lorong stadion menjelang kick-off laga internasional',
      altEn: 'Stadium tunnel anticipation ahead of an international fixture',
    },
  ],
  DISCIPLINE: [
    {
      src: posterDisciplineMedicalImg,
      altId: 'Ruang pemulihan medis modern menghadap lapangan hujan',
      altEn: 'Dark sports recovery clinic overlooking a rain-misted pitch',
    },
    {
      src: posterDisciplineRefereeImg,
      altId: 'Peluit wasit dan kartu merah di atas rumput basah stadion malam',
      altEn: 'Referee whistle and crimson card on wet night stadium turf',
    },
  ],
};

export const MEDIA_CHANNELS: MediaChannelProfile[] = [
  // Renowned Transfer Insiders
  {
    id: 'fabrizio-romano',
    name: 'Fabrizio Romano',
    monogram: 'FR',
    handle: '@FabrizioRomano',
    region: 'GLOBAL',
    specialty: 'TRANSFER',
    credibilityTier: 1,
    accentHex: '#38BDF8',
    journalists: ['Fabrizio Romano'],
    signatureLineId: 'Here We Go!',
    signatureLineEn: 'Here We Go!',
    isInsider: true,
  },
  {
    id: 'the-athletic',
    name: 'The Athletic',
    monogram: 'TA',
    handle: '@TheAthleticFC',
    region: 'GLOBAL',
    specialty: 'TRANSFER',
    credibilityTier: 1,
    accentHex: '#E2E8F0',
    journalists: ['David Ornstein', 'Michael Cox', 'Oliver Kay'],
    signatureLineId: 'Laporan Eksklusif',
    signatureLineEn: 'Exclusive Report',
    isInsider: true,
  },
  {
    id: 'sky-sport-de',
    name: 'Sky Sport DE',
    monogram: 'SS',
    handle: '@Plettigoal',
    region: 'EUROPE',
    specialty: 'TRANSFER',
    credibilityTier: 1,
    accentHex: '#0EA5E9',
    journalists: ['Florian Plettenberg', 'Patrick Berger'],
    signatureLineId: 'Pembaruan Transfer',
    signatureLineEn: 'Transfer Update',
    isInsider: true,
  },
  {
    id: 'relevo-marca',
    name: 'Relevo · Marca',
    monogram: 'RM',
    handle: '@MatteMoretto',
    region: 'EUROPE',
    specialty: 'TRANSFER',
    credibilityTier: 1,
    accentHex: '#F59E0B',
    journalists: ['Matteo Moretto', 'José Félix Díaz'],
    signatureLineId: 'Info Pasar Spanyol',
    signatureLineEn: 'Market Exclusive',
    isInsider: true,
  },
  // Global Broadcast & Editorial Channels
  {
    id: 'sky-sports',
    name: 'Sky Sports News',
    monogram: 'SN',
    handle: '@SkySportsNews',
    region: 'EUROPE',
    specialty: 'BREAKING',
    credibilityTier: 1,
    accentHex: '#EF4444',
    journalists: ['Dharmesh Sheth', 'Kaveh Solhekol', 'Melissa Reddy'],
  },
  {
    id: 'espn-fc',
    name: 'ESPN FC',
    monogram: 'EF',
    handle: '@ESPNFC',
    region: 'GLOBAL',
    specialty: 'GENERAL',
    credibilityTier: 2,
    accentHex: '#F87171',
    journalists: ['Julien Laurens', 'Mark Ogden', 'Gabriele Marcotti'],
  },
  {
    id: 'bbc-sport',
    name: 'BBC Sport',
    monogram: 'BB',
    handle: '@BBCSport',
    region: 'EUROPE',
    specialty: 'GENERAL',
    credibilityTier: 1,
    accentHex: '#FACC15',
    journalists: ['Simon Stone', 'Phil McNulty', 'Alex Howell'],
  },
  {
    id: 'opta-analyst',
    name: 'Opta Analyst',
    monogram: 'OA',
    handle: '@OptaAnalyst',
    region: 'GLOBAL',
    specialty: 'TACTICS',
    credibilityTier: 1,
    accentHex: '#10B981',
    journalists: ['Jon Mackenzie', 'David Sumpter', 'Ali Tweedale'],
  },
  {
    id: 'transfermarkt',
    name: 'Transfermarkt',
    monogram: 'TM',
    handle: '@Transfermarkt',
    region: 'GLOBAL',
    specialty: 'TRANSFER',
    credibilityTier: 2,
    accentHex: '#2563EB',
    journalists: ['Redaksi Pasar Transfer', 'Manuel Veth'],
  },
  {
    id: 'goal-global',
    name: 'GOAL',
    monogram: 'GL',
    handle: '@GOAL',
    region: 'GLOBAL',
    specialty: 'BREAKING',
    credibilityTier: 2,
    accentHex: '#22C55E',
    journalists: ['Nizaar Kinsella', 'Charles Watts', 'Mark Doyle'],
  },
  {
    id: 'gazzetta',
    name: 'La Gazzetta',
    monogram: 'GZ',
    handle: '@Gazzetta_it',
    region: 'EUROPE',
    specialty: 'BREAKING',
    credibilityTier: 2,
    accentHex: '#FB7185',
    journalists: ['Gianluca Di Marzio Desk', 'Fabiana Della Valle'],
  },
  {
    id: 'lequipe',
    name: "L'Équipe",
    monogram: 'LQ',
    handle: '@lequipe',
    region: 'EUROPE',
    specialty: 'GENERAL',
    credibilityTier: 1,
    accentHex: '#E11D48',
    journalists: ['Loïc Tanzi', 'Hugo Delom'],
  },
  // Indonesian & Asian Football Media
  {
    id: 'bolasport',
    name: 'BolaSport',
    monogram: 'BS',
    handle: '@BolaSportcom',
    region: 'INDONESIA',
    specialty: 'BREAKING',
    credibilityTier: 2,
    accentHex: '#10B981',
    journalists: ['Sasongko Dwi', 'Bagaztara Putra', 'Raka Nugraha'],
  },
  {
    id: 'kompas-bola',
    name: 'Kompas Bola',
    monogram: 'KB',
    handle: '@kompascom',
    region: 'INDONESIA',
    specialty: 'GENERAL',
    credibilityTier: 1,
    accentHex: '#38BDF8',
    journalists: ['Ferril Dennys', 'Celvin Moniaga Sipahutar', 'Eris Eka Jaya'],
  },
  {
    id: 'detiksport',
    name: 'detikSport',
    monogram: 'DS',
    handle: '@detiksport',
    region: 'INDONESIA',
    specialty: 'BREAKING',
    credibilityTier: 2,
    accentHex: '#60A5FA',
    journalists: ['Amalia Dwi Septi', 'M. Adiyaksa', 'Rifqi Ardita'],
  },
  {
    id: 'antara-sport',
    name: 'Antara Sport',
    monogram: 'AN',
    handle: '@antaranews',
    region: 'INDONESIA',
    specialty: 'GENERAL',
    credibilityTier: 1,
    accentHex: '#F43F5E',
    journalists: ['Redaksi Olahraga Antara', 'M. Razi Rahman'],
  },
  {
    id: 'afc-official',
    name: 'AFC Hub',
    monogram: 'AF',
    handle: '@theafcdotcom',
    region: 'ASIA',
    specialty: 'GENERAL',
    credibilityTier: 1,
    accentHex: '#FBBF24',
    journalists: ['Asian Football Desk', 'Kenji Sato'],
  },
];

const CHANNEL_BY_ID = new Map(MEDIA_CHANNELS.map((c) => [c.id, c]));

const CATEGORY_META: Record<
  NewsCategory,
  {
    labelId: string;
    labelEn: string;
    posterSrc: string;
    posterAltId: string;
    posterAltEn: string;
    objectClass: string;
    fallbackGradient: string;
    preferredChannelIds: string[];
  }
> = {
  TRANSFER_RUMOR: {
    labelId: 'Rumor Transfer',
    labelEn: 'Transfer Rumor',
    posterSrc: MEDIA_POSTERS.transfer,
    posterAltId: 'Ruang negosiasi transfer malam hari di atas stadion',
    posterAltEn: 'Transfer negotiation boardroom overlooking a night stadium',
    objectClass: 'object-center',
    fallbackGradient: 'from-sky-950 via-slate-900 to-amber-950/60',
    preferredChannelIds: ['fabrizio-romano', 'the-athletic', 'sky-sport-de', 'relevo-marca', 'transfermarkt'],
  },
  BIG_MATCH: {
    labelId: 'Big Match',
    labelEn: 'Big Match',
    posterSrc: MEDIA_POSTERS.bigMatch,
    posterAltId: 'Atmosfer stadion malam menjelang laga besar',
    posterAltEn: 'Packed night stadium atmosphere ahead of a big fixture',
    objectClass: 'object-center',
    fallbackGradient: 'from-rose-950/70 via-slate-900 to-slate-950',
    preferredChannelIds: ['sky-sports', 'espn-fc', 'bbc-sport', 'kompas-bola'],
  },
  MATCH_TACTICS: {
    labelId: 'Analisis Taktik',
    labelEn: 'Tactical Analysis',
    posterSrc: MEDIA_POSTERS.tactics,
    posterAltId: 'Ilustrasi jalur umpan taktik di lapangan hijau malam',
    posterAltEn: 'Overhead football pitch with tactical passing lanes at night',
    objectClass: 'object-center',
    fallbackGradient: 'from-emerald-950/80 via-slate-900 to-slate-950',
    preferredChannelIds: ['opta-analyst', 'the-athletic', 'bbc-sport', 'lequipe'],
  },
  PRESS_QUOTE: {
    labelId: 'Konferensi Pers',
    labelEn: 'Press Briefing',
    posterSrc: MEDIA_POSTERS.press,
    posterAltId: 'Suasana konferensi pers dengan mikrofon dan kamera',
    posterAltEn: 'Post-match press conference microphones and camera flashes',
    objectClass: 'object-right',
    fallbackGradient: 'from-slate-900 via-[#0E172A] to-sky-950/70',
    preferredChannelIds: ['sky-sports', 'detiksport', 'bbc-sport', 'goal-global'],
  },
  LEAGUE_HEADLINE: {
    labelId: 'Liga & Klasemen',
    labelEn: 'League Headline',
    posterSrc: MEDIA_POSTERS.league,
    posterAltId: 'Trofi kejuaraan di bawah sorot lampu stadion',
    posterAltEn: 'Championship trophy under stadium floodlights and confetti',
    objectClass: 'object-center',
    fallbackGradient: 'from-amber-950/60 via-slate-900 to-emerald-950/50',
    preferredChannelIds: ['bbc-sport', 'espn-fc', 'kompas-bola', 'gazzetta'],
  },
  GARUDA_2026: {
    labelId: 'Garuda & Nasional',
    labelEn: 'Garuda Watch',
    posterSrc: MEDIA_POSTERS.asia,
    posterAltId: 'Stadion malam merah putih penuh suporter',
    posterAltEn: 'Packed Southeast Asian night stadium lit in red and white',
    objectClass: 'object-center',
    fallbackGradient: 'from-rose-950/75 via-slate-900 to-slate-950',
    preferredChannelIds: ['bolasport', 'kompas-bola', 'detiksport', 'antara-sport'],
  },
  ASIAN_MARKET: {
    labelId: 'Asia & Regional',
    labelEn: 'Asian Football',
    posterSrc: MEDIA_POSTERS.asia,
    posterAltId: 'Atmosfer sepakbola malam Asia',
    posterAltEn: 'Vibrant Asian night football stadium atmosphere',
    objectClass: 'object-center',
    fallbackGradient: 'from-amber-950/55 via-slate-900 to-rose-950/55',
    preferredChannelIds: ['afc-official', 'bolasport', 'transfermarkt', 'goal-global'],
  },
  FIFA_BREAK: {
    labelId: 'Jeda Internasional',
    labelEn: 'International Break',
    posterSrc: MEDIA_POSTERS.bigMatch,
    posterAltId: 'Sorotan lampu stadion laga internasional',
    posterAltEn: 'International fixture night stadium floodlights',
    objectClass: 'object-center',
    fallbackGradient: 'from-sky-950/70 via-slate-900 to-slate-950',
    preferredChannelIds: ['antara-sport', 'afc-official', 'espn-fc', 'bbc-sport'],
  },
  DISCIPLINE: {
    labelId: 'Disiplin & Cedera',
    labelEn: 'Team News',
    posterSrc: MEDIA_POSTERS.tactics,
    posterAltId: 'Lapangan stadion malam sehabis pertandingan',
    posterAltEn: 'Rain-kissed football pitch under floodlights after the match',
    objectClass: 'object-center',
    fallbackGradient: 'from-slate-900 via-amber-950/40 to-slate-950',
    preferredChannelIds: ['detiksport', 'sky-sports', 'bolasport', 'opta-analyst'],
  },
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deterministic real outlet & journalist lookup for press conferences & new headlines.
 */
export function getRealJournalistPair(
  seedKey: string,
  specialty?: MediaSpecialty,
): { name: string; outlet: string; channel: MediaChannelProfile } {
  const pool = specialty
    ? MEDIA_CHANNELS.filter((c) => c.specialty === specialty)
    : MEDIA_CHANNELS;
  const list = pool.length > 0 ? pool : MEDIA_CHANNELS;
  const h = hashSeed(seedKey);
  const channel = list[h % list.length];
  const name = channel.journalists[(h >> 3) % channel.journalists.length];
  return { name, outlet: channel.name, channel };
}

/**
 * Returns a deterministic region-appropriate cinematic banner for DashboardHub & CompetitionsView.
 */
export function getRegionLeagueBanner(nationId?: string, worldLeagueId?: string): PosterAsset {
  const key = (worldLeagueId ?? nationId ?? '').toUpperCase();
  if (key.startsWith('IDN')) {
    return hashSeed(key) % 2 === 0
      ? MEDIA_POSTER_POOLS.GARUDA_2026[2]
      : MEDIA_POSTER_POOLS.GARUDA_2026[1];
  }
  if (key.startsWith('KSA') || key.startsWith('QAT') || key.startsWith('UAE')) {
    return MEDIA_POSTER_POOLS.ASIAN_MARKET[1];
  }
  if (key.startsWith('JPN') || key.startsWith('KOR') || key.startsWith('CHN') || key.startsWith('AUS')) {
    return MEDIA_POSTER_POOLS.ASIAN_MARKET[0];
  }
  if (key.startsWith('BRA') || key.startsWith('ARG')) {
    return MEDIA_POSTER_POOLS.BIG_MATCH[2];
  }
  const euPool = [
    MEDIA_POSTER_POOLS.LEAGUE_HEADLINE[1],
    MEDIA_POSTER_POOLS.BIG_MATCH[1],
    MEDIA_POSTER_POOLS.LEAGUE_HEADLINE[2],
    MEDIA_POSTER_POOLS.BIG_MATCH[0],
  ];
  return euPool[hashSeed(key || 'EU') % euPool.length];
}

/**
 * Returns real media poster for a category, optionally rotating deterministically via seedKey.
 */
export function getPosterForCategory(
  category: NewsCategory,
  seedKey?: string,
): {
  posterSrc: string;
  objectClass: string;
  fallbackGradient: string;
} {
  const meta = CATEGORY_META[category] ?? CATEGORY_META.LEAGUE_HEADLINE;
  const pool = MEDIA_POSTER_POOLS[category] ?? MEDIA_POSTER_POOLS.LEAGUE_HEADLINE;
  const picked = seedKey ? pool[hashSeed(seedKey) % pool.length] : pool[0];
  return {
    posterSrc: picked?.src ?? meta.posterSrc,
    objectClass: picked?.objectClass ?? meta.objectClass,
    fallbackGradient: meta.fallbackGradient,
  };
}

/**
 * Selects a deterministic, context-aware poster for any news article using keyword cues
 * (derby, academy/youth, medical/injury, card/suspension, awards/trophy) plus pool rotation.
 */
export function resolvePosterForArticle(article: NewsArticle): PosterAsset {
  const text = `${article.titleId ?? ''} ${article.titleEn ?? ''} ${article.summaryId ?? ''} ${article.summaryEn ?? ''}`.toLowerCase();
  const seed = article.id || article.titleEn || article.date || 'default';
  const h = hashSeed(seed);

  if (/(akademi|academy|u-19|u19|youth|wonderkid|prospek muda|bintang muda)/.test(text)) {
    return MEDIA_POSTER_POOLS.MATCH_TACTICS[2];
  }
  if (/(derby|klasik|rival|panas|big match)/.test(text) && article.category !== 'TRANSFER_RUMOR') {
    return h % 2 === 0 ? MEDIA_POSTER_POOLS.BIG_MATCH[2] : MEDIA_POSTER_POOLS.BIG_MATCH[1];
  }
  if (/(ballon|gala|award|penghargaan|trofi|trophy|juara|champion)/.test(text)) {
    return h % 2 === 0
      ? MEDIA_POSTER_POOLS.LEAGUE_HEADLINE[1]
      : MEDIA_POSTER_POOLS.LEAGUE_HEADLINE[2];
  }
  if (/(cedera|injury|rehab|medis|hamstring|pemulihan)/.test(text)) {
    return MEDIA_POSTER_POOLS.DISCIPLINE[0];
  }
  if (/(kartu merah|red card|skors|suspend|larangan|wasit|referee)/.test(text)) {
    return MEDIA_POSTER_POOLS.DISCIPLINE[1];
  }

  const pool = MEDIA_POSTER_POOLS[article.category] ?? MEDIA_POSTER_POOLS.LEAGUE_HEADLINE;
  return pool[h % pool.length];
}

/**
 * Matches an existing source string (including legacy fictional names from older saves)
 * to a real media channel profile so old careers instantly upgrade seamlessly.
 */
export function resolveMediaChannelForArticle(article: NewsArticle): {
  channel: MediaChannelProfile;
  journalist: string;
} {
  const rawSource = (article.source ?? '').toLowerCase();
  const h = hashSeed(article.id || article.titleEn || article.date);

  // Direct real-channel name match
  if (rawSource) {
    const matched = MEDIA_CHANNELS.find(
      (c) =>
        rawSource.includes(c.name.toLowerCase()) ||
        rawSource.includes(c.id.replace('-', ' ')) ||
        c.journalists.some((j) => rawSource.includes(j.toLowerCase())),
    );
    if (matched) {
      const matchedJourno =
        matched.journalists.find((j) => rawSource.includes(j.toLowerCase())) ??
        matched.journalists[h % matched.journalists.length];
      return { channel: matched, journalist: matchedJourno };
    }
  }

  // Legacy fictional outlet mapping -> authentic channel
  if (rawSource.includes('analytics') || rawSource.includes('tactical')) {
    const ch = CHANNEL_BY_ID.get('opta-analyst')!;
    return { channel: ch, journalist: ch.journalists[h % ch.journalists.length] };
  }
  if (rawSource.includes('broadcast') || rawSource.includes('matchday live')) {
    const ch = CHANNEL_BY_ID.get('sky-sports')!;
    return { channel: ch, journalist: ch.journalists[h % ch.journalists.length] };
  }
  if (rawSource.includes('continental') || rawSource.includes('asian')) {
    const ch = CHANNEL_BY_ID.get('afc-official')!;
    return { channel: ch, journalist: ch.journalists[h % ch.journalists.length] };
  }
  if (rawSource.includes('global football')) {
    const ch = CHANNEL_BY_ID.get('espn-fc')!;
    return { channel: ch, journalist: ch.journalists[h % ch.journalists.length] };
  }

  const meta = CATEGORY_META[article.category] ?? CATEGORY_META.LEAGUE_HEADLINE;
  const preferredId = meta.preferredChannelIds[h % meta.preferredChannelIds.length];
  const channel = CHANNEL_BY_ID.get(preferredId) ?? MEDIA_CHANNELS[h % MEDIA_CHANNELS.length];
  const journalist = channel.journalists[(h >> 2) % channel.journalists.length];
  return { channel, journalist };
}

function buildFanCommentsForArticle(
  article: NewsArticle,
  channel: MediaChannelProfile,
  userClubName: string,
): FanComment[] {
  const h = hashSeed(article.id);
  const slug = userClubName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 11) || 'club';

  if (article.category === 'TRANSFER_RUMOR') {
    return [
      {
        id: `${article.id}-fc1`,
        handle: `@${slug}_daily`,
        textId:
          channel.credibilityTier === 1
            ? `Kalau ${channel.name} sudah turun tangan, ini bukan gosip kosong. Pantau terus!`
            : 'Menarik buat kedalaman skuad, semoga harganya tetap masuk akal.',
        textEn:
          channel.credibilityTier === 1
            ? `When ${channel.name} reports it, there is real smoke. Keep watching this one!`
            : 'Interesting option for squad depth — hope the fee stays sensible.',
        tone: 'POS',
      },
      {
        id: `${article.id}-fc2`,
        handle: `@tribun_${slug}`,
        textId: 'Jangan terlalu lama negosiasi, bursa keburu ditutup!',
        textEn: 'Do not drag negotiations out too long before the window closes!',
        tone: 'NEU',
      },
    ];
  }

  if (article.category === 'MATCH_TACTICS') {
    return [
      {
        id: `${article.id}-fc1`,
        handle: `@analis_${slug}`,
        textId: 'Terlihat jelas perubahan transisi dan pressing kita makin rapi.',
        textEn: 'The improvement in transitions and pressing structure is crystal clear.',
        tone: 'POS',
      },
      {
        id: `${article.id}-fc2`,
        handle: `@kopi_bola${(h % 9) + 1}`,
        textId: 'Data bicara jujur — tinggal pertahankan konsistensi di laga tandang.',
        textEn: 'Numbers tell the story — now keep that consistency away from home.',
        tone: 'NEU',
      },
    ];
  }

  if (article.category === 'PRESS_QUOTE') {
    return [
      {
        id: `${article.id}-fc1`,
        handle: `@suara_${slug}`,
        textId: 'Sikap pelatih tegas di ruang media, ruang ganti pasti ikut panas semangat.',
        textEn: 'Strong tone in front of the cameras — the dressing room will feed off that.',
        tone: 'POS',
      },
      {
        id: `${article.id}-fc2`,
        handle: `@pundit_tribun`,
        textId: 'Pernyataan berani seperti ini selalu bikin laga berikutnya makin seru.',
        textEn: 'Bold lines like this always crank up the tension for the next match.',
        tone: 'NEU',
      },
    ];
  }

  return [
    {
      id: `${article.id}-fc1`,
      handle: `@${slug}_ultras`,
      textId: 'Musim ini penuh drama, kami terus kawal sampai peluit akhir!',
      textEn: 'What a season already — backing the boys until the final whistle!',
      tone: 'POS',
    },
    {
      id: `${article.id}-fc2`,
      handle: `@zona_liga`,
      textId: `Liputan tajam dari ${channel.name}, persaingan papan atas makin rapat.`,
      textEn: `Sharp coverage from ${channel.name} — the table is tightening fast.`,
      tone: 'NEU',
    },
  ];
}

export function resolveRumorTag(
  article: NewsArticle,
  channel: MediaChannelProfile,
): { id?: string; en?: string } {
  if (article.category !== 'TRANSFER_RUMOR') return {};
  const titleLower = `${article.titleId} ${article.titleEn}`.toLowerCase();
  if (
    titleLower.includes('sepakat') ||
    titleLower.includes('resmi') ||
    titleLower.includes('done') ||
    titleLower.includes('agreed') ||
    titleLower.includes('sign')
  ) {
    return channel.id === 'fabrizio-romano'
      ? { id: 'Here We Go', en: 'Here We Go' }
      : { id: 'Kesepakatan Dekat', en: 'Deal Close' };
  }
  if (channel.credibilityTier === 1) {
    return { id: 'Tier 1 Eksklusif', en: 'Tier 1 Exclusive' };
  }
  return { id: 'Rumor Hangat', en: 'Hot Rumor' };
}

/**
 * Generates contextual news stories from live career state when the news feed is thin
 * (e.g., brand-new career Day 1) so the media hub always looks vibrant and authentic.
 */
function buildDynamicCareerPulseArticles(career: CareerState): NewsArticle[] {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return [];
  const items: NewsArticle[] = [];

  // 1. Live incoming offer rumor
  const pendingBid = (career.incomingOffers ?? []).find((o) => o.status === 'PENDING');
  if (pendingBid) {
    const player = career.players[pendingBid.playerId];
    const fromClub = career.clubs[pendingBid.buyingClubId];
    if (player && fromClub) {
      items.push({
        id: `pulse-bid-${pendingBid.id}`,
        date: career.currentDate,
        category: 'TRANSFER_RUMOR',
        importance: 'major',
        source: 'Fabrizio Romano',
        readMinutes: 2,
        titleId: `${fromClub.name} dekati ${player.name}, negosiasi masuk tahap serius`,
        titleEn: `${fromClub.name} push for ${player.name} as talks enter key stage`,
        summaryId: `Sumber transfer melaporkan ${fromClub.shortName} tengah mencoba membujuk ${userClub.name} melepas ${player.name}.`,
        summaryEn: `Transfer insiders report ${fromClub.shortName} are testing ${userClub.name}'s resolve over ${player.name}.`,
        bodyId: `Ketertarikan ${fromClub.name} terhadap ${player.name} kini menjadi sorotan utama di meja redaksi bursa transfer. Dengan usia ${player.age} tahun dan reputasi yang terus menanjak, pihak ${userClub.name} memiliki posisi tawar kuat untuk menentukan apakah tawaran ini layak diterima atau langsung ditolak demi menjaga ambisi musim ${career.season}.`,
        bodyEn: `${fromClub.name}'s pursuit of ${player.name} has moved to the top of the transfer wire. At age ${player.age} with rising stock across the division, ${userClub.name} hold strong leverage over whether to cash in or stand firm for season ${career.season}.`,
        punditQuoteId: 'Here We Go belum final, namun kontak antar klub sudah aktif.',
        punditQuoteEn: 'Not quite Here We Go yet, but active club-to-club talks are underway.',
        punditName: 'Fabrizio Romano',
        relatedClubIds: [userClub.id, fromClub.id],
        relatedPlayerIds: [player.id],
      });
    }
  }

  // 2. Next fixture spotlight
  const nextFix = career.fixtures.find(
    (f) => !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
  );
  if (nextFix) {
    const oppId = nextFix.homeClubId === userClub.id ? nextFix.awayClubId : nextFix.homeClubId;
    const oppClub = career.clubs[oppId];
    if (oppClub) {
      items.push({
        id: `pulse-preview-${nextFix.id}`,
        date: career.currentDate,
        category: 'BIG_MATCH',
        importance: 'major',
        source: userClub.nationId === 'IDN' ? 'Kompas Bola' : 'Sky Sports News',
        readMinutes: 3,
        titleId: `Sorotan Laga: ${userClub.name} bersiap hadapi ujian taktik kontra ${oppClub.name}`,
        titleEn: `Matchday Focus: ${userClub.name} brace for tactical test against ${oppClub.name}`,
        summaryId: `Kedua pelatih menyiapkan kejutan formasi (${userClub.tactics.formation} vs ${oppClub.tactics.formation}) menjelang kick-off.`,
        summaryEn: `Both managers weigh tactical tweaks (${userClub.tactics.formation} vs ${oppClub.tactics.formation}) ahead of kick-off.`,
        bodyId: `Atmosfer menuju pertemuan ${userClub.name} melawan ${oppClub.name} terus memanas. Statistik pra-laga memperlihatkan adu kontrol lini tengah akan menjadi penentu ritme pertandingan. Para pengamat menantikan apakah formasi ${userClub.tactics.formation} mampu meredam agresivitas ${oppClub.shortName}.`,
        bodyEn: `Build-up is intensifying ahead of ${userClub.name} vs ${oppClub.name}. Pre-match indicators point to the midfield duel as the decisive battleground, with pundits eager to see how the ${userClub.tactics.formation} handles ${oppClub.shortName}'s shape.`,
        punditQuoteId: 'Laga seperti ini biasanya dimenangkan tim yang paling rapi saat transisi.',
        punditQuoteEn: 'Fixtures like this are usually settled by the sharper team in transition.',
        punditName: userClub.nationId === 'IDN' ? 'Ferril Dennys' : 'Gary Neville Desk',
        relatedClubIds: [userClub.id, oppClub.id],
        relatedPlayerIds: [],
      });
    }
  }

  // 3. Squad star tactical profile
  const topStar = Object.values(career.players)
    .filter((p) => p.clubId === userClub.id)
    .sort((a, b) => b.ca - a.ca)[0];
  if (topStar) {
    items.push({
      id: `pulse-tactics-${userClub.id}-${career.season}`,
      date: career.currentDate,
      category: 'MATCH_TACTICS',
      importance: 'standard',
      source: 'Opta Analyst',
      readMinutes: 4,
      titleId: `Bedah Taktik: Peran sentral ${topStar.name} dalam skema ${userClub.tactics.formation} ${userClub.shortName}`,
      titleEn: `Tactical Breakdown: Why ${topStar.name} anchors ${userClub.shortName}'s ${userClub.tactics.formation}`,
      summaryId: `Data skuad menunjukkan kontribusi ${topStar.name} (${topStar.position}) jadi poros utama keseimbangan tim.`,
      summaryEn: `Squad telemetry highlights ${topStar.name} (${topStar.position}) as the structural heartbeat of the side.`,
      bodyId: `Di bawah formasi ${userClub.tactics.formation}, ${userClub.name} memaksimalkan kualitas ${topStar.name} untuk menjaga alur progresi bola dan tempo permainan. Kombinasi disiplin posisi serta kualitas individu membuatnya jadi pemain yang wajib diwaspadai setiap lawan musim ini.`,
      bodyEn: `Operating within a ${userClub.tactics.formation}, ${userClub.name} lean heavily on ${topStar.name} to drive progression and tempo. His positional discipline and individual edge make him the key focal point opponents must try to shut down this campaign.`,
      punditQuoteId: `Bila ${topStar.name} diberi ruang setengah detik saja, arah laga bisa langsung berubah.`,
      punditQuoteEn: `Give ${topStar.name} half a yard of space and the entire match rhythm shifts.`,
      punditName: 'Jon Mackenzie',
      relatedClubIds: [userClub.id],
      relatedPlayerIds: [topStar.id],
    });
  }

  // 4. League / Garuda spotlight
  const hotTarget = Object.values(career.players)
    .filter((p) => p.clubId && p.clubId !== userClub.id && p.age <= 22 && p.dynamicPa >= 80)
    .sort((a, b) => b.dynamicPa - a.dynamicPa)[0];
  if (hotTarget) {
    const targetClub = hotTarget.clubId ? career.clubs[hotTarget.clubId] : undefined;
    items.push({
      id: `pulse-wonderkid-${hotTarget.id}-${career.season}`,
      date: career.currentDate,
      category: userClub.nationId === 'IDN' ? 'GARUDA_2026' : 'TRANSFER_RUMOR',
      importance: 'standard',
      source: userClub.nationId === 'IDN' ? 'BolaSport' : 'The Athletic',
      readMinutes: 3,
      titleId: `Radar Bakat: ${hotTarget.name} (${targetClub?.shortName ?? 'Klub'}) mencuri perhatian pemandu bakat`,
      titleEn: `Wonderkid Watch: ${hotTarget.name} (${targetClub?.shortName ?? 'Club'}) draws top scouts`,
      summaryId: `Pemain berusia ${hotTarget.age} tahun itu masuk daftar pantauan klub-klub besar menjelang jendela transfer berikutnya.`,
      summaryEn: `The ${hotTarget.age}-year-old has entered scouting shortlists across the league ahead of the next window.`,
      bodyId: `Perkembangan pesat ${hotTarget.name} sepanjang awal musim membuat departemen rekrutmen banyak klub mulai memantau situasinya. Dengan potensi besar di posisi ${hotTarget.position}, nilai pasarnya diprediksi terus melonjak jika mendapat menit bermain reguler.`,
      bodyEn: `${hotTarget.name}'s rapid rise has put recruitment departments on alert. With high ceiling in the ${hotTarget.position} role, his market value is tipped to climb sharply with regular minutes.`,
      punditQuoteId: 'Pemain muda dengan profil lengkap seperti ini jarang bertahan lama di luar radar klub top.',
      punditQuoteEn: 'Young profiles with this blend of composure rarely stay under the radar for long.',
      punditName: userClub.nationId === 'IDN' ? 'Sasongko Dwi' : 'David Ornstein',
      relatedClubIds: targetClub ? [targetClub.id] : [],
      relatedPlayerIds: [hotTarget.id],
    });
  }

  return items;
}

export function buildEnrichedMediaFeed(
  career: CareerState,
  _lang: Language,
): EnrichedMediaStory[] {
  const userClubName = career.clubs[career.userClubId]?.name ?? 'Club';
  const realArticles = [...(career.newsFeed ?? [])];

  // Ensure the newsroom feels rich and active even at the start of a new career
  const existingIds = new Set(realArticles.map((a) => a.id));
  const synthesizedIds = new Set<string>();
  if (realArticles.length < 6) {
    const pulse = buildDynamicCareerPulseArticles(career);
    for (const p of pulse) {
      if (!existingIds.has(p.id)) {
        realArticles.push(p);
        synthesizedIds.add(p.id);
      }
    }
  }

  return realArticles.map((article) => {
    const { channel, journalist } = resolveMediaChannelForArticle(article);
    const meta = CATEGORY_META[article.category] ?? CATEGORY_META.LEAGUE_HEADLINE;
    const poster = resolvePosterForArticle(article);
    const rumorTag = resolveRumorTag(article, channel);
    return {
      id: article.id,
      article,
      channel,
      journalist,
      posterSrc: poster.src,
      posterAltId: poster.altId,
      posterAltEn: poster.altEn,
      posterObjectClass: poster.objectClass ?? meta.objectClass,
      posterFallbackGradient: meta.fallbackGradient,
      categoryLabelId: meta.labelId,
      categoryLabelEn: meta.labelEn,
      rumorTagId: rumorTag.id,
      rumorTagEn: rumorTag.en,
      fanComments: buildFanCommentsForArticle(article, channel, userClubName),
      isSynthesized: synthesizedIds.has(article.id),
    };
  });
}
