import type {
  InteractionTone,
  PlayerTalkTopic,
  SquadRole,
  TrainingFocus,
} from '../../types/game';

export type PlayerProfileTab = 'OVERVIEW' | 'STATS' | 'TACTICS' | 'CONTRACT' | 'MEDICAL_TALK';

export const TRAINING_OPTIONS: TrainingFocus[] = [
  'Balanced',
  'Finishing & Composure',
  'Playmaking & Vision',
  'Defensive Positioning',
  'Pace & Stamina',
  'Ball Control & Dribbling',
  'Goalkeeping Reflexes',
];

export const SQUAD_ROLE_OPTIONS: SquadRole[] = [
  'StarPlayer',
  'ImportantPlayer',
  'RegularStarter',
  'SquadPlayer',
  'ImpactSub',
  'Prospect',
];

export const TALK_TOPICS: Array<{ id: PlayerTalkTopic; labelId: string; labelEn: string }> = [
  { id: 'PRAISE_FORM', labelId: 'Puji Performa Laga Terakhir', labelEn: 'Praise Recent Form' },
  { id: 'PRAISE_TRAINING', labelId: 'Puji Komitmen Latihan', labelEn: 'Praise Training Attitude' },
  { id: 'CRITICIZE_FORM', labelId: 'Peringatkan Penurunan Performa', labelEn: 'Warn About Poor Form' },
  { id: 'DISCUSS_PLAYTIME', labelId: 'Bahas Peran & Menit Bermain', labelEn: 'Discuss Playing Time' },
  { id: 'WARN_CONDUCT', labelId: 'Tegur Disiplin Kartu', labelEn: 'Address Card Discipline' },
  { id: 'DISCUSS_TRANSFER', labelId: 'Bahas Masa Depan & Transfer', labelEn: 'Discuss Transfer & Future' },
];

export const TALK_TONES: Array<{ id: InteractionTone; labelId: string; labelEn: string }> = [
  { id: 'Calm', labelId: 'Tenang', labelEn: 'Calm' },
  { id: 'Passionate', labelId: 'Berapi-api', labelEn: 'Passionate' },
  { id: 'Assertive', labelId: 'Tegas', labelEn: 'Assertive' },
  { id: 'Cautious', labelId: 'Hati-hati', labelEn: 'Cautious' },
];

export function attrTone(v: number): string {
  if (v >= 16) return 'text-[#10B981] font-semibold';
  if (v >= 13) return 'text-[#38BDF8] font-medium';
  if (v >= 9) return 'text-[#E2E8F0]';
  return 'text-slate-400';
}

export function buildSparklinePath(values: number[], width: number, height: number, pad = 6): string {
  if (values.length === 0) return '';
  if (values.length === 1) {
    const y = (height / 2).toFixed(1);
    return `M ${pad},${y} L ${(width - pad).toFixed(1)},${y}`;
  }
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const span = Math.max(1, maxV - minV);
  return values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (width - pad * 2);
      const y = height - pad - ((v - minV) / span) * (height - pad * 2);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}
