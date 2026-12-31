import {
  CoachPortraitId,
  ManagerBackgroundId,
  ManagerLeadershipStyle,
  PhilosophyCategory,
  PlayerTrait,
  SquadRole,
} from '../types/game';

import hubNightStadiumImg from '../assets/images/hub_night_stadium_1795222016952.webp';
import heroStadiumNightImg from '../assets/images/hero_stadium_night_1795130596839.webp';
import tacticsBoardPitchImg from '../assets/images/tactics_board_pitch_1795222017608.webp';
import scoutingWarRoomImg from '../assets/images/scouting_war_room_1795222016794.webp';
import careerArenaTunnelImg from '../assets/images/career_arena_tunnel_1795222017060.webp';
import titleScreenStadiumImg from '../assets/images/garuda_title_stadium_1795253428475.webp';
import fmTurfGrassTextureImg from '../assets/images/fm_turf_grass_texture_1795429736514.webp';
import galaCeremonyStageImg from '../assets/images/gala_ceremony_stage_1795429735974.webp';
import fmPressConferenceImg from '../assets/images/fm_press_conference_1795181263319.webp';
import fmTransferBoardroomImg from '../assets/images/fm_transfer_boardroom_1795181263610.webp';
import fmLockerRoomTalkImg from '../assets/images/fm_locker_room_talk_1795181263446.webp';
import fmAsianStadiumNightImg from '../assets/images/fm_asian_stadium_night_1795181265169.webp';

import bannerTacticsPossessionImg from '../assets/images/banner_tactics_possession_1795152263366.webp';
import bannerTacticsPressingImg from '../assets/images/banner_tactics_pressing_1795152262805.webp';
import bannerTacticsCounterImg from '../assets/images/banner_tactics_counter_1795152263109.webp';
import bannerTacticsNusantaraImg from '../assets/images/banner_tactics_nusantara_1795152263417.webp';

import coachPortraitTacticianImg from '../assets/images/coach_portrait_tactician_1795152262611.webp';
import coachPortraitLegendImg from '../assets/images/coach_portrait_legend_1795152262730.webp';
import coachPortraitYouthImg from '../assets/images/coach_portrait_youth_1795152263486.webp';
import coachPortraitVeteranImg from '../assets/images/coach_portrait_veteran_1795152263201.webp';

export const STUDIO_OVERLAY_GRADIENT =
  'linear-gradient(to bottom, rgba(11,17,32,0.72), rgba(11,17,32,0.96))';

export const PHILOSOPHY_BANNERS: Record<PhilosophyCategory, string> = {
  Possession: bannerTacticsPossessionImg,
  Pressing: bannerTacticsPressingImg,
  Transition: bannerTacticsCounterImg,
  Modern: bannerTacticsNusantaraImg,
};

export const FM_MATCHDAY_ASSETS = {
  turfGrassTexture: fmTurfGrassTextureImg,
  galaCeremonyStage: galaCeremonyStageImg,
} as const;

export const FM_ATMOSPHERE_BANNERS = {
  pressConference: fmPressConferenceImg,
  transferBoardroom: fmTransferBoardroomImg,
  lockerRoom: fmLockerRoomTalkImg,
  asianStadium: fmAsianStadiumNightImg,
  heroStadium: heroStadiumNightImg,
  hubStadium: hubNightStadiumImg,
  tacticsPitch: tacticsBoardPitchImg,
  scoutingRoom: scoutingWarRoomImg,
  careerTunnel: careerArenaTunnelImg,
  titleStadium: titleScreenStadiumImg,
  galaStage: galaCeremonyStageImg,
} as const;

export const PLAYER_TRAIT_META: Record<
  PlayerTrait,
  { id: string; en: string; descId: string; descEn: string }
> = {
  CutsInside: {
    id: 'Suka Memotong ke Dalam',
    en: 'Cuts Inside From Flank',
    descId: 'Sering menusuk dari sayap ke kotak penalti untuk menembak.',
    descEn: 'Frequently drives infield from wide areas to shoot.',
  },
  KillerThroughBalls: {
    id: 'Umpan Terobosan Mematikan',
    en: 'Tries Killer Balls Often',
    descId: 'Gemar melepas umpan terobosan membelah garis bek lawan.',
    descEn: 'Looks for line-breaking through passes into space.',
  },
  CurlsBall: {
    id: 'Tembakan Lengkung',
    en: 'Curls Ball',
    descId: 'Menambah efek lengkung (Magnus) pada tembakan & bola mati.',
    descEn: 'Adds extra curve spin on shots and direct free kicks.',
  },
  DictatesTempo: {
    id: 'Penjaga Tempo Laga',
    en: 'Dictates Tempo',
    descId: 'Mengatur ritme umpan lini tengah dengan ketenangan tinggi.',
    descEn: 'Controls midfield passing rhythm with high composure.',
  },
  LongRangeShots: {
    id: 'Tembakan Jarak Jauh',
    en: 'Shoots From Distance',
    descId: 'Berani melepas tembakan keras dari luar kotak penalti.',
    descEn: 'Willing to strike powerful efforts from outside the box.',
  },
  RunsWithBallOften: {
    id: 'Dribel Agresif',
    en: 'Runs With Ball Often',
    descId: 'Sering membawa bola melewati penjaga lawan 1-lawan-1.',
    descEn: 'Frequently carries the ball past markers in 1v1 duels.',
  },
  MarksTightly: {
    id: 'Penjaga Ketat Lawan',
    en: 'Marks Opponent Tightly',
    descId: 'Menempel ketat penyerang lawan dan memotong jalur umpan.',
    descEn: 'Sticks close to opposing attackers and disrupts lanes.',
  },
  ArrivesLateInBox: {
    id: 'Muncul dari Lini Kedua',
    en: 'Arrives Late in Opponent Area',
    descId: 'Sering melakukan lari mengejutkan ke kotak penalti saat umpan silang.',
    descEn: 'Makes late ghosting runs into the box for cutbacks.',
  },
};

export const SQUAD_ROLE_META: Record<SquadRole, { id: string; en: string; prestige: number }> = {
  StarPlayer: { id: 'Pemain Bintang', en: 'Star Player', prestige: 6 },
  ImportantPlayer: { id: 'Pemain Kunci', en: 'Important Player', prestige: 5 },
  RegularStarter: { id: 'Inti Reguler', en: 'Regular Starter', prestige: 4 },
  SquadPlayer: { id: 'Rotasi Skuad', en: 'Squad Player', prestige: 3 },
  ImpactSub: { id: 'Super Sub', en: 'Impact Sub', prestige: 2 },
  Prospect: { id: 'Prospek Muda', en: 'Breakthrough Prospect', prestige: 1 },
};

export interface CoachPortraitMeta {
  id: CoachPortraitId;
  src: string;
  labelId: string;
  labelEn: string;
  styleNoteId: string;
  styleNoteEn: string;
}

export const COACH_PORTRAITS: CoachPortraitMeta[] = [
  {
    id: 'tactician',
    src: coachPortraitTacticianImg,
    labelId: 'Pelatih Modern',
    labelEn: 'Modern Tactician',
    styleNoteId: 'Jas rapi, fokus strategi & data',
    styleNoteEn: 'Sharp blazer, strategy & analytics',
  },
  {
    id: 'legend',
    src: coachPortraitLegendImg,
    labelId: 'Mantan Bintang',
    labelEn: 'Former Star',
    styleNoteId: 'Jaket latihan, karisma ruang ganti',
    styleNoteEn: 'Track jacket, dressing-room authority',
  },
  {
    id: 'youth',
    src: coachPortraitYouthImg,
    labelId: 'Pembina Muda',
    labelEn: 'Academy Coach',
    styleNoteId: 'Enerjik di pinggir lapangan latihan',
    styleNoteEn: 'Energetic on the training pitch',
  },
  {
    id: 'veteran',
    src: coachPortraitVeteranImg,
    labelId: 'Pelatih Senior',
    labelEn: 'Veteran Boss',
    styleNoteId: 'Berpengalaman, tenang & berwibawa',
    styleNoteEn: 'Experienced, composed & authoritative',
  },
];

export function getCoachPortraitSrc(id?: CoachPortraitId): string {
  return COACH_PORTRAITS.find((p) => p.id === id)?.src ?? COACH_PORTRAITS[0].src;
}

export interface ManagerBackgroundMeta {
  id: ManagerBackgroundId;
  titleId: string;
  titleEn: string;
  subtitleId: string;
  subtitleEn: string;
  perkSummaryId: string;
  perkSummaryEn: string;
  defaultPortrait: CoachPortraitId;
  moraleStartBonus: number;
  familiarityStartBonus: number;
  trainingMultBonus: number;
  youthPaBonus: number;
  staminaDrainBonus: number;
  fitnessRecoveryBonus: number;
  tacticalRatingBonus: number;
}

export const MANAGER_BACKGROUNDS: ManagerBackgroundMeta[] = [
  {
    id: 'NationalLegend',
    titleId: 'Mantan Pemain Timnas',
    titleEn: 'Former National Player',
    subtitleId: 'Dihormati pemain sejak hari pertama di ruang ganti.',
    subtitleEn: 'Commands instant dressing-room respect from day one.',
    perkSummaryId: '+8 Moral Awal Skuad · +5% Pertumbuhan Latihan',
    perkSummaryEn: '+8 Starting Squad Morale · +5% Training Growth',
    defaultPortrait: 'legend',
    moraleStartBonus: 8,
    familiarityStartBonus: 3,
    trainingMultBonus: 0.05,
    youthPaBonus: 0,
    staminaDrainBonus: 0,
    fitnessRecoveryBonus: 0,
    tacticalRatingBonus: 2,
  },
  {
    id: 'TacticalAnalyst',
    titleId: 'Analis Taktik Modern',
    titleEn: 'Modern Tactical Analyst',
    subtitleId: 'Pemain cepat memahami formasi dan instruksi pertandingan.',
    subtitleEn: 'Players absorb formations and match instructions rapidly.',
    perkSummaryId: '+10% Pemahaman Taktik Awal · +6 Ketajaman Saran Laga',
    perkSummaryEn: '+10% Starting Familiarity · +6 Match Advice Sharpness',
    defaultPortrait: 'tactician',
    moraleStartBonus: 2,
    familiarityStartBonus: 10,
    trainingMultBonus: 0.04,
    youthPaBonus: 0,
    staminaDrainBonus: 0,
    fitnessRecoveryBonus: 0,
    tacticalRatingBonus: 6,
  },
  {
    id: 'YouthDeveloper',
    titleId: 'Pelatih Akademi Muda',
    titleEn: 'Youth Academy Specialist',
    subtitleId: 'Ahli mengorbitkan bintang muda lokal ke tim utama.',
    subtitleEn: 'Specialist in turning local youth prospects into stars.',
    perkSummaryId: '+3 Potensi Pemain U-19 · +10% Kecepatan Latihan',
    perkSummaryEn: '+3 U-19 Youth PA Bonus · +10% Training Growth',
    defaultPortrait: 'youth',
    moraleStartBonus: 3,
    familiarityStartBonus: 4,
    trainingMultBonus: 0.1,
    youthPaBonus: 3,
    staminaDrainBonus: 0,
    fitnessRecoveryBonus: 0,
    tacticalRatingBonus: 1,
  },
  {
    id: 'FitnessDisciplinarian',
    titleId: 'Pelatih Fisik & Disiplin',
    titleEn: 'Fitness & Discipline Coach',
    subtitleId: 'Tim tampil bugar penuh tenaga hingga menit akhir laga.',
    subtitleEn: 'Builds tireless squads that stay fresh until minute 90.',
    perkSummaryId: '+6% Hemat Stamina Laga 2D · +3 Pulih Kebugaran/Pekan',
    perkSummaryEn: '+6% 2D Match Stamina Save · +3 Weekly Fitness Recovery',
    defaultPortrait: 'veteran',
    moraleStartBonus: 2,
    familiarityStartBonus: 4,
    trainingMultBonus: 0.03,
    youthPaBonus: 0,
    staminaDrainBonus: -0.06,
    fitnessRecoveryBonus: 3,
    tacticalRatingBonus: 1,
  },
];

export function getManagerBackgroundMeta(id?: ManagerBackgroundId): ManagerBackgroundMeta {
  return MANAGER_BACKGROUNDS.find((b) => b.id === id) ?? MANAGER_BACKGROUNDS[1];
}

export const LEADERSHIP_STYLES: Array<{
  id: ManagerLeadershipStyle;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
}> = [
  {
    id: 'Motivator',
    labelId: 'Motivator Ruang Ganti',
    labelEn: 'Dressing Room Motivator',
    descId: 'Menjaga semangat juang & mental bangkit saat tertinggal.',
    descEn: 'Keeps spirits high and drives comebacks under pressure.',
  },
  {
    id: 'Tactician',
    labelId: 'Disiplin Taktis',
    labelEn: 'Tactical Perfectionist',
    descId: 'Menuntut posisi rapi & kepatuhan pada rencana permainan.',
    descEn: 'Demands positional discipline and strict plan execution.',
  },
  {
    id: 'Developer',
    labelId: 'Pembina Bakat',
    labelEn: 'Talent Developer',
    descId: 'Memberi kepercayaan penuh kepada talenta muda berkembang.',
    descEn: 'Trusts young players and accelerates long-term growth.',
  },
  {
    id: 'Pragmatist',
    labelId: 'Pragmatis Hasil',
    labelEn: 'Result Pragmatist',
    descId: 'Fleksibel menyesuaikan taktik demi mengamankan 3 poin.',
    descEn: 'Adapts ruthlessly to whatever secures all three points.',
  },
];

export const STAFF_SPECIAL_FOCUS_OPTIONS: Array<{ id: string; labelId: string; labelEn: string }> = [
  { id: 'balanced', labelId: 'Program Seimbang', labelEn: 'Balanced Program' },
  { id: 'finishing', labelId: 'Penyelesaian Akhir & Gol', labelEn: 'Finishing & Shot Quality' },
  { id: 'setpieces', labelId: 'Bola Mati & Umpan Silang', labelEn: 'Set Pieces & Crossing' },
  { id: 'pressing', labelId: 'Stamina & Tekanan Tinggi', labelEn: 'Stamina & High Pressing' },
  { id: 'build_up', labelId: 'Umpan Pendek dari Belakang', labelEn: 'Build-Up From The Back' },
  { id: 'recovery', labelId: 'Pemulihan Cepat & Pencegahan Cedera', labelEn: 'Rapid Rehab & Injury Prevention' },
];
