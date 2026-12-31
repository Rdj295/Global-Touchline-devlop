import type { Language, MatchEvent, Mentality } from '../../types/game';
import type { ShoutType } from '../../engine/match2DEngine';

export const SHOUT_OPTIONS: Array<{ id: ShoutType; labelId: string; labelEn: string }> = [
  { id: 'Encourage', labelId: 'Semangati', labelEn: 'Encourage' },
  { id: 'DemandMore', labelId: 'Tuntut Lebih', labelEn: 'Demand More' },
  { id: 'Focus', labelId: 'Konsentrasi', labelEn: 'Concentrate' },
  { id: 'CalmDown', labelId: 'Tenangkan', labelEn: 'Calm Down' },
  { id: 'PushForward', labelId: 'Dorong Maju', labelEn: 'Push Forward' },
];

export const MENTALITY_OPTIONS: Array<{ id: Mentality; shortId: string; shortEn: string }> = [
  { id: 'Very Defensive', shortId: 'Sangat Bertahan', shortEn: 'Very Def' },
  { id: 'Defensive', shortId: 'Bertahan', shortEn: 'Defensive' },
  { id: 'Balanced', shortId: 'Seimbang', shortEn: 'Balanced' },
  { id: 'Positive', shortId: 'Positif', shortEn: 'Positive' },
  { id: 'Attacking', shortId: 'Menyerang', shortEn: 'Attacking' },
];

export const KEY_TIMELINE_TYPES = new Set<MatchEvent['type']>([
  'KickOff',
  'HalfTime',
  'FullTime',
  'Goal',
  'Penalty',
  'YellowCard',
  'RedCard',
  'Injury',
  'Sub',
  'VAR',
  'Save',
  'Chance',
  'Offside',
]);

export function eventLabel(ev: MatchEvent, lang: Language): { tag: string; tone: string } {
  switch (ev.type) {
    case 'Goal':
      return { tag: lang === 'id' ? 'GOL' : 'GOAL', tone: 'text-emerald-400 font-semibold' };
    case 'Penalty':
      return { tag: lang === 'id' ? 'PENALTI' : 'PENALTY', tone: 'text-emerald-300 font-semibold' };
    case 'RedCard':
      return { tag: lang === 'id' ? 'KARTU MERAH' : 'RED CARD', tone: 'text-rose-400 font-semibold' };
    case 'YellowCard':
      return { tag: lang === 'id' ? 'KARTU KUNING' : 'BOOKING', tone: 'text-amber-300 font-semibold' };
    case 'Injury':
      return { tag: lang === 'id' ? 'CEDERA' : 'INJURY', tone: 'text-rose-300 font-semibold' };
    case 'Sub':
      return { tag: lang === 'id' ? 'GANTI PEMAIN' : 'SUB', tone: 'text-sky-300 font-medium' };
    case 'VAR':
      return { tag: 'VAR', tone: 'text-amber-300 font-semibold' };
    case 'Save':
      return { tag: lang === 'id' ? 'PENYELAMATAN' : 'SAVE', tone: 'text-sky-300 font-medium' };
    case 'Chance':
      return { tag: lang === 'id' ? 'PELUANG' : 'CHANCE', tone: 'text-slate-200 font-medium' };
    case 'Offside':
      return { tag: 'OFFSIDE', tone: 'text-amber-200 font-medium' };
    case 'KickOff':
      return { tag: 'KICK-OFF', tone: 'text-emerald-300 font-medium' };
    case 'HalfTime':
      return { tag: lang === 'id' ? 'TURUN MINUM' : 'HALF-TIME', tone: 'text-amber-300 font-medium' };
    case 'FullTime':
      return { tag: lang === 'id' ? 'PENUH WAKTU' : 'FULL-TIME', tone: 'text-emerald-300 font-semibold' };
    default:
      return { tag: lang === 'id' ? 'LAGA' : 'MATCH', tone: 'text-slate-400' };
  }
}
