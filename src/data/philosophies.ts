import {
  FormationId,
  PhilosophyCategory,
  Player,
  PlayerAttributes,
  PlayerDuty,
  PlayerInstructions,
  PlayerRole,
  PlayerTacticalSlot,
  TeamInstructions,
} from '../types/game';
import { DEFAULT_PLAYER_INSTRUCTIONS, FORMATIONS, getPositionSuitability } from './formations';

export interface RoleSimpleLabel {
  id: string;
  en: string;
  shortId: string;
}

export const ROLE_SIMPLE_LABELS: Record<PlayerRole, RoleSimpleLabel> = {
  Goalkeeper: { id: 'Kiper Penjaga Garis', en: 'Goalkeeper', shortId: 'Kiper Murni' },
  'Sweeper Keeper': { id: 'Kiper Penyapu & Pengumpan', en: 'Sweeper Keeper', shortId: 'Kiper Penyapu' },
  'Central Defender': { id: 'Bek Tengah Murni', en: 'Central Defender', shortId: 'Bek Tengah' },
  'Ball-Playing Defender': { id: 'Bek Pengumpan Bola', en: 'Ball-Playing Defender', shortId: 'Bek Pengumpan' },
  Libero: { id: 'Bek Penyapu Naik Tengah', en: 'Libero', shortId: 'Bek Penyapu' },
  'Wide Centre-Back': { id: 'Bek Tengah Melebar', en: 'Wide Centre-Back', shortId: 'Bek Melebar' },
  'No-Nonsense Centre-Back': { id: 'Bek Sapu Bersih', en: 'No-Nonsense Centre-Back', shortId: 'Bek Sapu Bersih' },
  'Full-Back': { id: 'Bek Sayap Seimbang', en: 'Full-Back', shortId: 'Bek Sayap' },
  'Inverted Full-Back': { id: 'Bek Sayap Jadi Bek ke-3', en: 'Inverted Full-Back', shortId: 'Bek ke-3' },
  'Wing-Back': { id: 'Bek Sayap Menyerang', en: 'Wing-Back', shortId: 'Bek Sayap Naik' },
  'Inverted Wing-Back': { id: 'Bek Sayap Masuk Tengah', en: 'Inverted Wing-Back', shortId: 'Bek Masuk Tengah' },
  'Complete Wing-Back': { id: 'Bek Sayap Penjelajah Penuh', en: 'Complete Wing-Back', shortId: 'Bek Sayap Bebas' },
  'Anchor Man': { id: 'Gelandang Jangkar Bertahan', en: 'Anchor Man', shortId: 'Jangkar' },
  'Deep-Lying Playmaker': { id: 'Pengatur Serangan Bawah', en: 'Deep-Lying Playmaker', shortId: 'Pengatur Bawah' },
  'Ball-Winning Midfielder': { id: 'Gelandang Perebut Bola', en: 'Ball-Winning Midfielder', shortId: 'Perebut Bola' },
  Regista: { id: 'Pengatur Tempo Kreatif', en: 'Regista', shortId: 'Pengatur Tempo' },
  'Segundo Volante': { id: 'Gelandang Bertahan Menusuk', en: 'Segundo Volante', shortId: 'DM Menusuk' },
  'Half-Back': { id: 'Gelandang Turun Jadi Bek', en: 'Half-Back', shortId: 'Gelandang Bek' },
  'Central Midfielder': { id: 'Gelandang Tengah Serbabisa', en: 'Central Midfielder', shortId: 'Gelandang' },
  'Box-to-Box Midfielder': { id: 'Gelandang Jelajah 2 Kotak', en: 'Box-to-Box Midfielder', shortId: 'Jelajah' },
  Mezzala: { id: 'Gelandang Menusuk Sisi', en: 'Mezzala', shortId: 'Gelandang Sisi' },
  Carrilero: { id: 'Gelandang Penutup Sayap', en: 'Carrilero', shortId: 'Penutup Sayap' },
  'Advanced Playmaker': { id: 'Pengatur Serangan Depan', en: 'Advanced Playmaker', shortId: 'Playmaker' },
  'Shadow Striker': { id: 'Penyerang Bayangan', en: 'Shadow Striker', shortId: 'Bayangan' },
  Enganche: { id: 'Kreator Umpan Statis', en: 'Enganche', shortId: 'Kreator Tengah' },
  Trequartista: { id: 'Kreator Bebas Cari Ruang', en: 'Trequartista', shortId: 'Kreator Bebas' },
  Winger: { id: 'Sayap Murni Pengumpan', en: 'Winger', shortId: 'Sayap Murni' },
  'Inside Forward': { id: 'Sayap Tusuk ke Gawang', en: 'Inside Forward', shortId: 'Sayap Tusuk' },
  'Inverted Winger': { id: 'Sayap Potong & Umpan', en: 'Inverted Winger', shortId: 'Sayap Potong' },
  'Wide Playmaker': { id: 'Playmaker Sayap', en: 'Wide Playmaker', shortId: 'Playmaker Sayap' },
  Raumdeuter: { id: 'Pemburu Ruang Kosong', en: 'Raumdeuter', shortId: 'Pemburu Ruang' },
  'Wide Target Forward': { id: 'Target Duel Udara Sayap', en: 'Wide Target Forward', shortId: 'Target Sayap' },
  'Advanced Forward': { id: 'Penyerang Ujung Tombak', en: 'Advanced Forward', shortId: 'Ujung Tombak' },
  'Pressing Forward': { id: 'Penyerang Pemburu Bek', en: 'Pressing Forward', shortId: 'Striker Tekan' },
  'Deep-Lying Forward': { id: 'Penyerang Penghubung', en: 'Deep-Lying Forward', shortId: 'Penghubung' },
  'Target Forward': { id: 'Penyerang Target Bola Tinggi', en: 'Target Forward', shortId: 'Target Man' },
  'Complete Forward': { id: 'Penyerang Serba Lengkap', en: 'Complete Forward', shortId: 'Striker Lengkap' },
  'False Nine': { id: 'Penyerang Turun Jemput Bola', en: 'False Nine', shortId: 'False Nine' },
  'Last Shoulder': { id: 'Penyerang Bahu Bek Terakhir', en: 'Last Shoulder', shortId: 'Last Shoulder' },
  Poacher: { id: 'Pemburu Gol Kotak Penalti', en: 'Poacher', shortId: 'Pemburu Gol' },
};

export interface PhilosophySlotBlueprint {
  role: PlayerRole;
  duty: PlayerDuty;
  instructions?: Partial<PlayerInstructions>;
}

export interface PhilosophyArrow {
  fromX: number; // 0..100 pitch width
  fromY: number; // 0..100 pitch length (0 = own goal, 100 = opponent goal)
  toX: number;
  toY: number;
  kind: 'run' | 'pass' | 'press';
}

export interface TacticalPhilosophy {
  id: string;
  category: PhilosophyCategory;
  nameId: string;
  classicTerm: string;
  nameEn: string;
  taglineId: string;
  taglineEn: string;
  recommendedFormation: FormationId;
  roleBlueprint: PhilosophySlotBlueprint[]; // 11 slots matching FORMATIONS[recommendedFormation]
  instructions: TeamInstructions;
  dna: {
    possession: number; // 0..100
    pressing: number; // 0..100
    transition: number; // 0..100
    solidity: number; // 0..100
    creativity: number; // 0..100
  };
  arrows: PhilosophyArrow[];
  strengthsId: string[];
  strengthsEn: string[];
  risksId: string[];
  risksEn: string[];
  squadWeights: Array<{ attr: keyof PlayerAttributes; weight: number }>;
}

export const PHILOSOPHY_CATEGORIES: Array<{
  id: 'ALL' | PhilosophyCategory;
  labelId: string;
  labelEn: string;
}> = [
  { id: 'ALL', labelId: 'Semua (20)', labelEn: 'All (20)' },
  { id: 'Possession', labelId: 'Penguasaan Bola', labelEn: 'Possession' },
  { id: 'Pressing', labelId: 'Tekanan Tinggi', labelEn: 'High Press' },
  { id: 'Transition', labelId: 'Serangan Balik', labelEn: 'Counter & Solid' },
  { id: 'Modern', labelId: 'Taktik Modern', labelEn: 'Modern Systems' },
];

export const TACTICAL_PHILOSOPHIES: TacticalPhilosophy[] = [
  // ===================== 1. PENGUASAAN BOLA =====================
  {
    id: 'tiki_taka',
    category: 'Possession',
    nameId: 'Umpan Pendek Sabar',
    classicTerm: 'Tiki-Taka Klasik',
    nameEn: 'Patient Short Passing',
    taglineId: 'Menguasai bola lewat umpan pendek rapat, striker turun menjemput bola, lalu menembus kotak penalti.',
    taglineEn: 'Dominate possession with short passing triangles, a False Nine dropping deep, and patient box entries.',
    recommendedFormation: '4-3-3',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Support' },
      { role: 'Wing-Back', duty: 'Support' },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Support' },
      { role: 'Deep-Lying Playmaker', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Central Midfielder', duty: 'Support' },
      { role: 'Mezzala', duty: 'Attack', instructions: { getFurtherForward: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { cutInside: true } },
      { role: 'Inverted Winger', duty: 'Support', instructions: { cutInside: true } },
      { role: 'False Nine', duty: 'Support', instructions: { roamFromPosition: true } },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Lower',
      directness: 'Shorter',
      width: 'Narrow',
      playOutFromBack: true,
      workBallIntoBox: true,
      attackFocus: 'Center',
      crossingStyle: 'Low',
      overlapFlanks: false,
      underlapFlanks: true,
      beMoreExpressive: true,
      counterPress: true,
      regroup: false,
      counterAttack: false,
      gkDistribution: 'ShortToDefenders',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'High',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 95, pressing: 78, transition: 48, solidity: 68, creativity: 90 },
    arrows: [
      { fromX: 50, fromY: 84, toX: 50, toY: 66, kind: 'run' },
      { fromX: 18, fromY: 75, toX: 38, toY: 87, kind: 'run' },
      { fromX: 82, fromY: 75, toX: 64, toY: 87, kind: 'run' },
      { fromX: 50, fromY: 40, toX: 68, toY: 56, kind: 'pass' },
      { fromX: 37, fromY: 22, toX: 50, toY: 40, kind: 'pass' },
    ],
    strengthsId: ['Penguasaan bola dominan meredam ancaman lawan', 'Banyak peluang bersih dari jarak dekat kotak penalti'],
    strengthsEn: ['Dominant possession suffocates opponent attacks', 'High-quality close-range chances inside the box'],
    risksId: ['Rawan serangan balik cepat jika kehilangan bola di tengah', 'Butuh pemain dengan kontrol bola & umpan rapi'],
    risksEn: ['Vulnerable to fast breaks when losing midfield duels', 'Requires technically clean passers across the XI'],
    squadWeights: [
      { attr: 'passing', weight: 0.28 },
      { attr: 'firstTouch', weight: 0.22 },
      { attr: 'vision', weight: 0.2 },
      { attr: 'decisions', weight: 0.16 },
      { attr: 'composure', weight: 0.14 },
    ],
  },
  {
    id: 'positional_play',
    category: 'Possession',
    nameId: 'Dominasi Ruang Tengah',
    classicTerm: 'Juego de Posición',
    nameEn: 'Positional Play',
    taglineId: 'Bek sayap masuk membantu lini tengah agar tim selalu unggul jumlah pemain di setiap zona lapangan.',
    taglineEn: 'Inverted full-backs overload central midfield while wingers stretch the backline to open half-space pockets.',
    recommendedFormation: '4-3-3',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Support' },
      { role: 'Inverted Wing-Back', duty: 'Support', instructions: { cutInside: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Half-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Mezzala', duty: 'Support', instructions: { getFurtherForward: true } },
      { role: 'Advanced Playmaker', duty: 'Attack', instructions: { takeMoreRisks: true } },
      { role: 'Winger', duty: 'Attack', instructions: { stayWider: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { cutInside: true } },
      { role: 'Complete Forward', duty: 'Attack' },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Standard',
      directness: 'Shorter',
      width: 'Balanced',
      playOutFromBack: true,
      workBallIntoBox: true,
      attackFocus: 'Mixed',
      crossingStyle: 'Low',
      overlapFlanks: false,
      underlapFlanks: true,
      beMoreExpressive: true,
      counterPress: true,
      regroup: false,
      counterAttack: false,
      gkDistribution: 'ShortToDefenders',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'High',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 90, pressing: 82, transition: 62, solidity: 76, creativity: 92 },
    arrows: [
      { fromX: 14, fromY: 27, toX: 34, toY: 46, kind: 'run' },
      { fromX: 50, fromY: 40, toX: 50, toY: 26, kind: 'run' },
      { fromX: 68, fromY: 54, toX: 68, toY: 75, kind: 'run' },
      { fromX: 18, fromY: 75, toX: 14, toY: 89, kind: 'run' },
      { fromX: 68, fromY: 75, toX: 50, toY: 88, kind: 'pass' },
    ],
    strengthsId: ['Stabil menahan serangan balik lewat struktur 3-2 di belakang', 'Membuat lawan bingung menjaga ruang antar lini'],
    strengthsEn: ['Strong rest-defence 3-2 shape prevents counters', 'Constant numerical superiority between opponent lines'],
    risksId: ['Pemain butuh kecerdasan membaca posisi (Keputusan & Posisi)', 'Adaptasi taktik butuh beberapa pekan agar menyatu'],
    risksEn: ['Demands high positional intelligence across roles', 'Requires higher tactical familiarity to peak'],
    squadWeights: [
      { attr: 'decisions', weight: 0.24 },
      { attr: 'passing', weight: 0.24 },
      { attr: 'positioning', weight: 0.2 },
      { attr: 'vision', weight: 0.18 },
      { attr: 'firstTouch', weight: 0.14 },
    ],
  },
  {
    id: 'total_football',
    category: 'Possession',
    nameId: 'Permainan Cair Bebas',
    classicTerm: 'Total Football',
    nameEn: 'Total Football',
    taglineId: 'Semua pemain aktif menyerang dan bertahan, bek tengah naik ke lini tengah, dan posisi bertukar cair.',
    taglineEn: 'Fluid positional interchange with a stepping Libero, roaming playmakers, and high-tempo attacking waves.',
    recommendedFormation: '4-3-3',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Support' },
      { role: 'Complete Wing-Back', duty: 'Attack', instructions: { getFurtherForward: true } },
      { role: 'Libero', duty: 'Support', instructions: { takeMoreRisks: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Complete Wing-Back', duty: 'Attack', instructions: { getFurtherForward: true } },
      { role: 'Regista', duty: 'Support', instructions: { roamFromPosition: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Support', instructions: { roamFromPosition: true } },
      { role: 'Mezzala', duty: 'Attack', instructions: { roamFromPosition: true } },
      { role: 'Raumdeuter', duty: 'Attack', instructions: { roamFromPosition: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { cutInside: true } },
      { role: 'Complete Forward', duty: 'Support', instructions: { roamFromPosition: true } },
    ],
    instructions: {
      mentality: 'Attacking',
      tempo: 'Higher',
      directness: 'Standard',
      width: 'Wide',
      playOutFromBack: true,
      workBallIntoBox: false,
      attackFocus: 'Mixed',
      crossingStyle: 'Mixed',
      overlapFlanks: true,
      underlapFlanks: true,
      beMoreExpressive: true,
      counterPress: true,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'ShortToDefenders',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'High',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'Balanced',
      getStuckIn: false,
    },
    dna: { possession: 84, pressing: 84, transition: 80, solidity: 58, creativity: 96 },
    arrows: [
      { fromX: 37, fromY: 22, toX: 43, toY: 46, kind: 'run' },
      { fromX: 14, fromY: 27, toX: 12, toY: 68, kind: 'run' },
      { fromX: 86, fromY: 27, toX: 88, toY: 68, kind: 'run' },
      { fromX: 50, fromY: 40, toX: 78, toY: 75, kind: 'pass' },
    ],
    strengthsId: ['Sangat sulit dibaca lawan karena gerakan pemain serba cair', 'Menghasilkan banyak gol dari berbagai lini'],
    strengthsEn: ['Unpredictable rotations break down man-marking systems', 'Goals arrive from midfielders, wing-backs, and forwards'],
    risksId: ['Stamina cepat terkuras karena semua lini aktif naik-turun', 'Ruang belakang terbuka lebar jika umpan terpotong'],
    risksEn: ['High physical workload drains stamina rapidly', 'Exposed spaces behind the high defensive line'],
    squadWeights: [
      { attr: 'offTheBall', weight: 0.22 },
      { attr: 'workRate', weight: 0.2 },
      { attr: 'passing', weight: 0.2 },
      { attr: 'stamina', weight: 0.2 },
      { attr: 'dribbling', weight: 0.18 },
    ],
  },

  // ===================== 2. TEKANAN TINGGI =====================
  {
    id: 'gegenpress',
    category: 'Pressing',
    nameId: 'Tekanan Tinggi Instan',
    classicTerm: 'Gegenpress Modern',
    nameEn: 'Modern Gegenpress',
    taglineId: 'Begitu kehilangan bola langsung menekan ramai-ramai di area lawan, lalu melancarkan serangan cepat.',
    taglineEn: 'Relentless high press and instant counter-pressing to win the ball high and strike vertically.',
    recommendedFormation: '4-2-3-1',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Ball-Winning Midfielder', duty: 'Defend', instructions: { tackleHarder: true, pressMore: true } },
      { role: 'Segundo Volante', duty: 'Support', instructions: { getFurtherForward: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { pressMore: true, cutInside: true } },
      { role: 'Shadow Striker', duty: 'Attack', instructions: { pressMore: true } },
      { role: 'Inverted Winger', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Pressing Forward', duty: 'Attack', instructions: { pressMore: true, tackleHarder: true } },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Higher',
      directness: 'Standard',
      width: 'Balanced',
      playOutFromBack: true,
      workBallIntoBox: false,
      attackFocus: 'Mixed',
      crossingStyle: 'Whipped',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: true,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'RollToFlanks',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'Urgent',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceOutside',
      getStuckIn: true,
    },
    dna: { possession: 68, pressing: 98, transition: 90, solidity: 70, creativity: 72 },
    arrows: [
      { fromX: 50, fromY: 84, toX: 50, toY: 94, kind: 'press' },
      { fromX: 18, fromY: 66, toX: 28, toY: 85, kind: 'press' },
      { fromX: 82, fromY: 66, toX: 72, toY: 85, kind: 'press' },
      { fromX: 62, fromY: 41, toX: 62, toY: 68, kind: 'run' },
      { fromX: 50, fromY: 65, toX: 50, toY: 86, kind: 'pass' },
    ],
    strengthsId: ['Memaksa bek lawan membuat kesalahan fatal di area sendiri', 'Transisi sangat cepat dan menciptakan banyak tembakan'],
    strengthsEn: ['Forces costly opponent errors high up the pitch', 'High shot volume via rapid vertical transitions'],
    risksId: ['Stamina pemain cepat habis di menit 65 ke atas', 'Risiko pelanggaran & kartu kuning lebih tinggi'],
    risksEn: ['Heavy stamina drain after minute 65—use Auto-Sub', 'Higher foul and yellow-card frequency'],
    squadWeights: [
      { attr: 'workRate', weight: 0.28 },
      { attr: 'stamina', weight: 0.26 },
      { attr: 'pace', weight: 0.18 },
      { attr: 'tackling', weight: 0.14 },
      { attr: 'acceleration', weight: 0.14 },
    ],
  },
  {
    id: 'wing_play',
    category: 'Pressing',
    nameId: 'Serangan Lebar Sayap',
    classicTerm: 'Wing Play Modern',
    nameEn: 'Modern Wing Play',
    taglineId: 'Membuka lapangan selebar mungkin, bek sayap rajin menyusul dari pinggir melepas umpan silang deras.',
    taglineEn: 'Stretch the defence wide with relentless overlapping full-backs whipping crosses to a twin-striker box threat.',
    recommendedFormation: '4-4-2',
    roleBlueprint: [
      { role: 'Goalkeeper', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Attack', instructions: { stayWider: true, crossEarly: true } },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Attack', instructions: { stayWider: true, crossEarly: true } },
      { role: 'Winger', duty: 'Attack', instructions: { stayWider: true, crossFromByline: true } },
      { role: 'Deep-Lying Playmaker', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Support' },
      { role: 'Winger', duty: 'Attack', instructions: { stayWider: true, crossFromByline: true } },
      { role: 'Target Forward', duty: 'Support' },
      { role: 'Advanced Forward', duty: 'Attack', instructions: { getFurtherForward: true } },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Higher',
      directness: 'More Direct',
      width: 'Wide',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'BothFlanks',
      crossingStyle: 'Whipped',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: false,
      regroup: true,
      counterAttack: true,
      gkDistribution: 'RollToFlanks',
      defensiveLine: 'Standard',
      lineOfEngagement: 'Standard',
      pressing: 'High',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 56, pressing: 72, transition: 82, solidity: 72, creativity: 68 },
    arrows: [
      { fromX: 14, fromY: 26, toX: 10, toY: 74, kind: 'run' },
      { fromX: 86, fromY: 26, toX: 90, toY: 74, kind: 'run' },
      { fromX: 14, fromY: 78, toX: 52, toY: 87, kind: 'pass' },
      { fromX: 86, fromY: 78, toX: 46, toY: 87, kind: 'pass' },
    ],
    strengthsId: ['Efektif membongkar tim yang menumpuk pemain di tengah', 'Dua striker di kotak penalti memaksimalkan umpan silang'],
    strengthsEn: ['Rips open narrow defensive blocks from both touchlines', 'Twin strikers punish every whipped delivery into the box'],
    risksId: ['Kalah jumlah di lini tengah jika menghadapi formasi 3 gelandang', 'Sangat bergantung pada kualitas umpan silang & duel udara'],
    risksEn: ['Can be outnumbered centrally against 3-man midfields', 'Reliant on crossing accuracy and striker aerial strength'],
    squadWeights: [
      { attr: 'crossing', weight: 0.28 },
      { attr: 'pace', weight: 0.22 },
      { attr: 'stamina', weight: 0.18 },
      { attr: 'strength', weight: 0.16 },
      { attr: 'finishing', weight: 0.16 },
    ],
  },
  {
    id: 'bielsaball',
    category: 'Pressing',
    nameId: 'Tekanan Total 1 Lawan 1',
    classicTerm: 'Bielsaball / Man-Press',
    nameEn: 'Total Man-Oriented Press',
    taglineId: 'Tempo sangat cepat, tekel tegas, tiga bek menjaga lebar, dan dua gelandang serang menekan tanpa henti.',
    taglineEn: 'Breakneck tempo, aggressive duels, wide centre-backs, and relentless man-to-man pressing across the pitch.',
    recommendedFormation: '3-4-2-1',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wide Centre-Back', duty: 'Support', instructions: { markTighter: true } },
      { role: 'Central Defender', duty: 'Defend', instructions: { markTighter: true } },
      { role: 'Wide Centre-Back', duty: 'Support', instructions: { markTighter: true } },
      { role: 'Complete Wing-Back', duty: 'Attack', instructions: { pressMore: true } },
      { role: 'Ball-Winning Midfielder', duty: 'Defend', instructions: { tackleHarder: true, markTighter: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Complete Wing-Back', duty: 'Attack', instructions: { pressMore: true } },
      { role: 'Shadow Striker', duty: 'Attack', instructions: { pressMore: true, getFurtherForward: true } },
      { role: 'Shadow Striker', duty: 'Attack', instructions: { pressMore: true, getFurtherForward: true } },
      { role: 'Pressing Forward', duty: 'Attack', instructions: { pressMore: true, tackleHarder: true } },
    ],
    instructions: {
      mentality: 'Attacking',
      tempo: 'Much Higher',
      directness: 'More Direct',
      width: 'Wide',
      playOutFromBack: true,
      workBallIntoBox: false,
      attackFocus: 'Mixed',
      crossingStyle: 'Whipped',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: true,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'RollToFlanks',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'Urgent',
      preventShortGk: true,
      offsideTrap: false,
      defensiveTrap: 'ForceInside',
      getStuckIn: true,
    },
    dna: { possession: 64, pressing: 100, transition: 92, solidity: 55, creativity: 74 },
    arrows: [
      { fromX: 34, fromY: 69, toX: 36, toY: 88, kind: 'press' },
      { fromX: 66, fromY: 69, toX: 64, toY: 88, kind: 'press' },
      { fromX: 13, fromY: 48, toX: 14, toY: 78, kind: 'run' },
      { fromX: 87, fromY: 48, toX: 86, toY: 78, kind: 'run' },
      { fromX: 26, fromY: 22, toX: 22, toY: 42, kind: 'run' },
    ],
    strengthsId: ['Membuat lawan tidak sempat bernapas membangun serangan', 'Pertandingan berjalan seru dengan intensitas tinggi'],
    strengthsEn: ['Suffocates opponent build-up with zero breathing room', 'Explosive vertical attacks overwhelm passive defences'],
    risksId: ['Paling menguras stamina—wajib punya Pelatih Fisik bagus & rotasi', 'Sangat rentan jika satu pemain kalah duel 1 lawan 1'],
    risksEn: ['Extreme physical toll demands strong Fitness Coach & bench', 'Losing a single 1v1 duel opens dangerous space'],
    squadWeights: [
      { attr: 'stamina', weight: 0.3 },
      { attr: 'workRate', weight: 0.26 },
      { attr: 'acceleration', weight: 0.18 },
      { attr: 'tackling', weight: 0.14 },
      { attr: 'determination', weight: 0.12 },
    ],
  },

  // ===================== 3. SERANGAN BALIK & SOLID =====================
  {
    id: 'vertical_counter',
    category: 'Transition',
    nameId: 'Serangan Balik Cepat',
    classicTerm: 'Fluid Counter-Attack',
    nameEn: 'Fluid Counter-Attack',
    taglineId: 'Menunggu rapi di tengah lapangan, memancing lawan naik, lalu melesat lewat umpan vertikal cepat.',
    taglineEn: 'Compact mid-block absorbing pressure, springing rapid vertical counter-attacks behind high lines.',
    recommendedFormation: '4-2-3-1',
    roleBlueprint: [
      { role: 'Goalkeeper', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Support' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Anchor Man', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Deep-Lying Playmaker', duty: 'Support', instructions: { takeMoreRisks: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { getFurtherForward: true, dribbleMore: true } },
      { role: 'Trequartista', duty: 'Attack', instructions: { takeMoreRisks: true } },
      { role: 'Winger', duty: 'Attack', instructions: { getFurtherForward: true } },
      { role: 'Advanced Forward', duty: 'Attack', instructions: { getFurtherForward: true } },
    ],
    instructions: {
      mentality: 'Balanced',
      tempo: 'Much Higher',
      directness: 'More Direct',
      width: 'Balanced',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'Mixed',
      crossingStyle: 'Low',
      overlapFlanks: false,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: false,
      regroup: true,
      counterAttack: true,
      gkDistribution: 'RollToFlanks',
      defensiveLine: 'Low',
      lineOfEngagement: 'Standard',
      pressing: 'Standard',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceInside',
      getStuckIn: true,
    },
    dna: { possession: 42, pressing: 54, transition: 96, solidity: 84, creativity: 70 },
    arrows: [
      { fromX: 62, fromY: 41, toX: 50, toY: 82, kind: 'pass' },
      { fromX: 50, fromY: 84, toX: 50, toY: 96, kind: 'run' },
      { fromX: 18, fromY: 66, toX: 28, toY: 90, kind: 'run' },
      { fromX: 82, fromY: 66, toX: 74, toY: 90, kind: 'run' },
    ],
    strengthsId: ['Sangat mematikan saat menghadapi tim besar yang suka menyerang', 'Hemat stamina pemain hingga menit akhir'],
    strengthsEn: ['Lethal against bigger teams playing high lines', 'Conserves stamina well into the final 15 minutes'],
    risksId: ['Kurang dominan jika lawan juga memilih bertahan rapat', 'Butuh penyerang dan sayap dengan lari cepat'],
    risksEn: ['Can stall against deep-sitting underdogs', 'Needs electric pace on the wings and up top'],
    squadWeights: [
      { attr: 'pace', weight: 0.28 },
      { attr: 'acceleration', weight: 0.22 },
      { attr: 'finishing', weight: 0.18 },
      { attr: 'positioning', weight: 0.18 },
      { attr: 'passing', weight: 0.14 },
    ],
  },
  {
    id: 'route_one',
    category: 'Transition',
    nameId: 'Umpan Jauh ke Target',
    classicTerm: 'Direct Route One',
    nameEn: 'Direct Route One',
    taglineId: 'Kiper dan bek langsung mengirim bola jauh ke penyerang jangkung untuk diteruskan ke pemburu gol.',
    taglineEn: 'Bypass midfield pressure with direct long balls to a Target Forward laying off for a ruthless Poacher.',
    recommendedFormation: '4-4-2',
    roleBlueprint: [
      { role: 'Goalkeeper', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'No-Nonsense Centre-Back', duty: 'Defend' },
      { role: 'No-Nonsense Centre-Back', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Wide Target Forward', duty: 'Support' },
      { role: 'Ball-Winning Midfielder', duty: 'Defend', instructions: { tackleHarder: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Support', instructions: { getFurtherForward: true } },
      { role: 'Winger', duty: 'Support', instructions: { crossEarly: true } },
      { role: 'Target Forward', duty: 'Support' },
      { role: 'Poacher', duty: 'Attack', instructions: { getFurtherForward: true, shootMore: true } },
    ],
    instructions: {
      mentality: 'Balanced',
      tempo: 'Higher',
      directness: 'More Direct',
      width: 'Balanced',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'Mixed',
      crossingStyle: 'Floated',
      overlapFlanks: false,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: false,
      regroup: true,
      counterAttack: true,
      gkDistribution: 'LongToTarget',
      defensiveLine: 'Low',
      lineOfEngagement: 'Standard',
      pressing: 'Standard',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: true,
    },
    dna: { possession: 36, pressing: 52, transition: 90, solidity: 82, creativity: 46 },
    arrows: [
      { fromX: 50, fromY: 10, toX: 38, toY: 78, kind: 'pass' },
      { fromX: 38, fromY: 82, toX: 62, toY: 88, kind: 'pass' },
      { fromX: 61, fromY: 48, toX: 54, toY: 74, kind: 'run' },
      { fromX: 62, fromY: 84, toX: 56, toY: 95, kind: 'run' },
    ],
    strengthsId: ['Minim risiko blunder build-up di depan gawang sendiri', 'Sangat ampuh melawan tim yang menekan tinggi'],
    strengthsEn: ['Eliminates costly build-up errors near your own box', 'Bypasses aggressive high-pressing opponents instantly'],
    risksId: ['Penguasaan bola rendah sehingga pertahanan sering diuji', 'Wajib punya striker kuat duel fisik dan udara'],
    risksEn: ['Low possession puts sustained pressure on defenders', 'Requires strong physical Target Forward upfront'],
    squadWeights: [
      { attr: 'strength', weight: 0.28 },
      { attr: 'finishing', weight: 0.22 },
      { attr: 'determination', weight: 0.18 },
      { attr: 'tackling', weight: 0.16 },
      { attr: 'offTheBall', weight: 0.16 },
    ],
  },
  {
    id: 'low_block',
    category: 'Transition',
    nameId: 'Benteng Rapat',
    classicTerm: 'Catenaccio / Blok Rendah',
    nameEn: 'Catenaccio Low Block',
    taglineId: 'Pertahanan lima bek sangat disiplin menutup jalur tengah, sabar menyerap tekanan dan mencuri gol.',
    taglineEn: 'Ultra-disciplined 5-at-the-back low block denying central lanes and punishing overcommitted rivals.',
    recommendedFormation: '5-3-2',
    roleBlueprint: [
      { role: 'Goalkeeper', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Central Defender', duty: 'Defend', instructions: { markTighter: true } },
      { role: 'No-Nonsense Centre-Back', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend', instructions: { markTighter: true } },
      { role: 'Full-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Ball-Winning Midfielder', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Deep-Lying Playmaker', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Carrilero', duty: 'Support' },
      { role: 'Target Forward', duty: 'Support' },
      { role: 'Poacher', duty: 'Attack', instructions: { getFurtherForward: true } },
    ],
    instructions: {
      mentality: 'Defensive',
      tempo: 'Lower',
      directness: 'More Direct',
      width: 'Narrow',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'Mixed',
      crossingStyle: 'Floated',
      overlapFlanks: false,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: false,
      regroup: true,
      counterAttack: true,
      gkDistribution: 'LongToTarget',
      defensiveLine: 'Low',
      lineOfEngagement: 'Low',
      pressing: 'Low',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 34, pressing: 32, transition: 74, solidity: 98, creativity: 44 },
    arrows: [
      { fromX: 30, fromY: 21, toX: 36, toY: 18, kind: 'run' },
      { fromX: 70, fromY: 21, toX: 64, toY: 18, kind: 'run' },
      { fromX: 50, fromY: 46, toX: 62, toY: 84, kind: 'pass' },
      { fromX: 62, fromY: 84, toX: 56, toY: 95, kind: 'run' },
    ],
    strengthsId: ['Sangat sulit dibobol—cocok untuk tim promosi atau laga tandang berat', 'Menjaga keunggulan 1 gol di menit-menit krusial'],
    strengthsEn: ['Extremely hard to break down in tough away fixtures', 'Ideal for protecting narrow leads or underdog survival'],
    risksId: ['Jumlah tembakan dan peluang gol sendiri lebih sedikit', 'Bisa tertekan terus-menerus jika serangan balik buntu'],
    risksEn: ['Produces fewer shots and attacking territory', 'Invites sustained waves of opponent pressure'],
    squadWeights: [
      { attr: 'positioning', weight: 0.28 },
      { attr: 'tackling', weight: 0.26 },
      { attr: 'strength', weight: 0.18 },
      { attr: 'composure', weight: 0.14 },
      { attr: 'determination', weight: 0.14 },
    ],
  },

  // ===================== 4. TAKTIK MODERN (MODERN SYSTEMS) =====================
  {
    id: 'positional_modern',
    category: 'Modern',
    nameId: 'Juego de Posición Modern',
    classicTerm: 'Positional Build-Up 4-3-3',
    nameEn: 'Modern Positional 4-3-3',
    taglineId: 'Bangun serangan progresif dari kiper, kuasai ruang half-space, dan rebut bola cepat lewat counter-press terstruktur.',
    taglineEn: 'Progressive build-up from the keeper, structured half-space rotations, and immediate collective counter-pressing.',
    recommendedFormation: '4-3-3',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Support' },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Support' },
      { role: 'Deep-Lying Playmaker', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Mezzala', duty: 'Attack', instructions: { getFurtherForward: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { cutInside: true, dribbleMore: true } },
      { role: 'Inverted Winger', duty: 'Support', instructions: { cutInside: true } },
      { role: 'Advanced Forward', duty: 'Attack', instructions: { pressMore: true } },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Standard',
      directness: 'Shorter',
      width: 'Balanced',
      playOutFromBack: true,
      workBallIntoBox: true,
      attackFocus: 'Mixed',
      crossingStyle: 'Low',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: true,
      counterPress: true,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'ShortToDefenders',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'High',
      preventShortGk: true,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 80, pressing: 82, transition: 78, solidity: 74, creativity: 84 },
    arrows: [
      { fromX: 50, fromY: 9, toX: 37, toY: 22, kind: 'pass' },
      { fromX: 37, fromY: 22, toX: 50, toY: 40, kind: 'pass' },
      { fromX: 14, fromY: 27, toX: 12, toY: 62, kind: 'run' },
      { fromX: 18, fromY: 75, toX: 36, toY: 87, kind: 'run' },
      { fromX: 68, fromY: 54, toX: 64, toY: 76, kind: 'run' },
    ],
    strengthsId: ['Seimbang antara kontrol progresif modern dan penetrasi cepat di half-space', 'Fleksibel diterapkan di liga papan atas maupun skuad berkembang'],
    strengthsEn: ['Balanced blend of structured progressive build-up and rapid half-space penetration', 'Adaptable across elite and developing squads alike'],
    risksId: ['Kiper dan bek tengah harus tenang saat ditekan lawan', 'Perlu disiplin transisi saat kedua bek sayap ikut naik'],
    risksEn: ['Needs composed defenders during early build-up', 'Requires cover when both wing-backs push high'],
    squadWeights: [
      { attr: 'passing', weight: 0.22 },
      { attr: 'agility', weight: 0.2 },
      { attr: 'workRate', weight: 0.2 },
      { attr: 'dribbling', weight: 0.2 },
      { attr: 'decisions', weight: 0.18 },
    ],
  },
  {
    id: 'box_transition_3421',
    category: 'Modern',
    nameId: '3-4-2-1 Box-Midfield Transition',
    classicTerm: 'Skema 3 Bek & Wing-Back Modern',
    nameEn: '3-4-2-1 Box-Midfield Transition',
    taglineId: 'Tiga bek tengah kokoh, dua wing-back menyerang penuh, box midfield rapat, dan transisi vertikal mematikan.',
    taglineEn: 'Three-centre-back base, aggressive wing-backs, compact box midfield, and razor-sharp vertical transitions.',
    recommendedFormation: '3-4-2-1',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wide Centre-Back', duty: 'Defend' },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Wide Centre-Back', duty: 'Defend' },
      { role: 'Complete Wing-Back', duty: 'Attack', instructions: { stayWider: true, getFurtherForward: true } },
      { role: 'Deep-Lying Playmaker', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Support', instructions: { tackleHarder: true } },
      { role: 'Complete Wing-Back', duty: 'Attack', instructions: { stayWider: true, getFurtherForward: true } },
      { role: 'Shadow Striker', duty: 'Attack', instructions: { getFurtherForward: true } },
      { role: 'Advanced Playmaker', duty: 'Support', instructions: { takeMoreRisks: true } },
      { role: 'Pressing Forward', duty: 'Attack', instructions: { getFurtherForward: true } },
    ],
    instructions: {
      mentality: 'Balanced',
      tempo: 'Higher',
      directness: 'More Direct',
      width: 'Wide',
      playOutFromBack: true,
      workBallIntoBox: false,
      attackFocus: 'BothFlanks',
      crossingStyle: 'Low',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: false,
      counterPress: false,
      regroup: true,
      counterAttack: true,
      gkDistribution: 'RollToFlanks',
      defensiveLine: 'Standard',
      lineOfEngagement: 'Standard',
      pressing: 'High',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: true,
    },
    dna: { possession: 54, pressing: 74, transition: 92, solidity: 88, creativity: 72 },
    arrows: [
      { fromX: 13, fromY: 48, toX: 12, toY: 82, kind: 'run' },
      { fromX: 87, fromY: 48, toX: 88, toY: 82, kind: 'run' },
      { fromX: 39, fromY: 45, toX: 14, toY: 72, kind: 'pass' },
      { fromX: 34, fromY: 69, toX: 44, toY: 87, kind: 'run' },
    ],
    strengthsId: ['Kuat bertahan 5-4-1 sekaligus tajam menyerang 3-2-5', 'Sangat efektif melawan tim besar maupun dalam laga tandang sulit'],
    strengthsEn: ['Shifts effortlessly from 5-4-1 defence into 3-2-5 attack', 'Proven modern shape against elite possession rivals'],
    risksId: ['Dua bek sayap (Wing-Back) bekerja ekstra keras sepanjang laga', 'Membutuhkan minimal 3 bek tengah murni yang bugar'],
    risksEn: ['Heavy stamina demand on both wing-backs', 'Requires at least 3 reliable natural centre-backs'],
    squadWeights: [
      { attr: 'stamina', weight: 0.24 },
      { attr: 'pace', weight: 0.22 },
      { attr: 'tackling', weight: 0.2 },
      { attr: 'workRate', weight: 0.18 },
      { attr: 'positioning', weight: 0.16 },
    ],
  },
  {
    id: 'inverted_wing_overload',
    category: 'Modern',
    nameId: 'Inverted Wing & Rest-Defense',
    classicTerm: 'Underlap & Struktur 3-2-5 Modern',
    nameEn: 'Inverted Wing & Rest-Defense',
    taglineId: 'Kombinasi satu-dua di ruang sempit, Half-Back menjaga rest-defense, dan sayap inverted menusuk ke kotak penalti.',
    taglineEn: 'Quick one-two combinations, disciplined Half-Back rest-defense shield, and inverted wingers attacking half-spaces.',
    recommendedFormation: '4-1-4-1',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Support' },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Support' },
      { role: 'Half-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { cutInside: true, dribbleMore: true } },
      { role: 'Carrilero', duty: 'Support' },
      { role: 'Mezzala', duty: 'Attack', instructions: { getFurtherForward: true, takeMoreRisks: true } },
      { role: 'Inverted Winger', duty: 'Attack', instructions: { cutInside: true, dribbleMore: true } },
      { role: 'Deep-Lying Forward', duty: 'Support', instructions: { roamFromPosition: true } },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Higher',
      directness: 'Shorter',
      width: 'Balanced',
      playOutFromBack: true,
      workBallIntoBox: true,
      attackFocus: 'BothFlanks',
      crossingStyle: 'Low',
      overlapFlanks: false,
      underlapFlanks: true,
      beMoreExpressive: true,
      counterPress: true,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'ShortToDefenders',
      defensiveLine: 'Standard',
      lineOfEngagement: 'High',
      pressing: 'High',
      preventShortGk: true,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 74, pressing: 78, transition: 84, solidity: 78, creativity: 88 },
    arrows: [
      { fromX: 16, fromY: 58, toX: 36, toY: 82, kind: 'run' },
      { fromX: 84, fromY: 58, toX: 64, toY: 82, kind: 'run' },
      { fromX: 62, fromY: 55, toX: 74, toY: 78, kind: 'run' },
      { fromX: 50, fromY: 84, toX: 36, toY: 82, kind: 'pass' },
    ],
    strengthsId: ['Memaksimalkan kelincahan dan tusukan sayap inverted modern', 'Struktur rest-defense sangat rapi berkat pelindung Half-Back'],
    strengthsEn: ['Unleashes quick inverted wingers cutting into central lanes', 'Disciplined Half-Back rest-defense shuts down opponent counters'],
    risksId: ['Striker tunggal bisa terisolasi jika gelandang telat naik', 'Membutuhkan sayap yang berani mendribel dan menembak'],
    risksEn: ['Lone striker needs timely midfield support runs', 'Relies on confident 1v1 dribbling wingers'],
    squadWeights: [
      { attr: 'dribbling', weight: 0.26 },
      { attr: 'agility', weight: 0.22 },
      { attr: 'acceleration', weight: 0.2 },
      { attr: 'passing', weight: 0.18 },
      { attr: 'firstTouch', weight: 0.14 },
    ],
  },
  // ===================== 13. RELATIONISM (POSSESSION) =====================
  {
    id: 'relationism_diniz',
    category: 'Possession',
    nameId: 'Relationism Overload Satu Sisi',
    classicTerm: 'Relationism',
    nameEn: 'Relationism Overload',
    taglineId: 'Kumpul di sisi bola, kombinasi segitiga rapat, dan improvisasi kreatif tanpa batas.',
    taglineEn: 'Cluster near the ball for ultra-short combinations and expressive improvisation.',
    recommendedFormation: '4-3-1-2',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Attack', instructions: { getFurtherForward: true, stayWider: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend', instructions: { takeMoreRisks: true } },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Support', instructions: { roamFromPosition: true } },
      { role: 'Mezzala', duty: 'Support', instructions: { roamFromPosition: true, dribbleMore: true } },
      { role: 'Deep-Lying Playmaker', duty: 'Defend', instructions: { takeMoreRisks: true } },
      { role: 'Carrilero', duty: 'Support', instructions: { holdPosition: true } },
      { role: 'Trequartista', duty: 'Attack', instructions: { roamFromPosition: true, takeMoreRisks: true } },
      { role: 'Deep-Lying Forward', duty: 'Support', instructions: { roamFromPosition: true } },
      { role: 'Advanced Forward', duty: 'Attack', instructions: { cutInside: true } },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Lower',
      directness: 'Shorter',
      width: 'Narrow',
      playOutFromBack: true,
      workBallIntoBox: true,
      attackFocus: 'Center',
      crossingStyle: 'Low',
      overlapFlanks: false,
      underlapFlanks: true,
      beMoreExpressive: true,
      buildUpStructure: 'BackTwoPivot',
      possessionRetention: 'High',
      counterPress: true,
      regroup: false,
      counterAttack: false,
      gkDistribution: 'ShortToDefenders',
      transitionBehavior: 'CounterPressHold',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'High',
      pressingTrigger: 'MidfieldTurn',
      defensiveCompactness: 'Compact',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceInside',
      getStuckIn: false,
    },
    dna: { possession: 90, pressing: 74, transition: 64, solidity: 66, creativity: 96 },
    arrows: [
      { fromX: 26, fromY: 49, toX: 38, toY: 66, kind: 'run' },
      { fromX: 50, fromY: 68, toX: 36, toY: 68, kind: 'pass' },
      { fromX: 35, fromY: 88, toX: 46, toY: 74, kind: 'run' },
      { fromX: 12, fromY: 30, toX: 14, toY: 70, kind: 'run' },
    ],
    strengthsId: ['Dominasi teknis & keunggulan jumlah di sekitar bola', 'Menyulitkan pertahanan man-marking lewat pertukaran posisi cair'],
    strengthsEn: ['Creates technical overloads near the ball', 'Breaks man-marking schemes via fluid rotations'],
    risksId: ['Rentan switch-play lawan ke sisi yang ditinggalkan', 'Membutuhkan ketenangan dan kontrol bola sangat tinggi'],
    risksEn: ['Vulnerable to quick switches to the vacated far flank', 'Demands elite composure and first touch under pressure'],
    squadWeights: [
      { attr: 'passing', weight: 0.24 },
      { attr: 'firstTouch', weight: 0.22 },
      { attr: 'dribbling', weight: 0.2 },
      { attr: 'vision', weight: 0.18 },
      { attr: 'composure', weight: 0.16 },
    ],
  },
  // ===================== 14. SARRIBALL 4-3-3 (POSSESSION) =====================
  {
    id: 'sarriball_433',
    category: 'Possession',
    nameId: 'Tiki-Taka Vertikal Cepat',
    classicTerm: 'Sarriball',
    nameEn: 'Vertical Tiki-Taka',
    taglineId: 'Kombinasi satu-dua sentuhan berirama tinggi untuk membelah lini tengah secara vertikal.',
    taglineEn: 'High-tempo one-touch triangles designed to slice vertically through midfield.',
    recommendedFormation: '4-3-3',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Attack', instructions: { getFurtherForward: true, crossEarly: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Deep-Lying Playmaker', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Mezzala', duty: 'Attack', instructions: { getFurtherForward: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { cutInside: true, shootMore: true } },
      { role: 'Winger', duty: 'Support', instructions: { stayWider: true, crossFromByline: true } },
      { role: 'Deep-Lying Forward', duty: 'Support', instructions: { takeMoreRisks: true } },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Higher',
      directness: 'Shorter',
      width: 'Balanced',
      playOutFromBack: true,
      workBallIntoBox: true,
      attackFocus: 'Left',
      crossingStyle: 'Low',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: false,
      buildUpStructure: 'BackTwoPivot',
      possessionRetention: 'High',
      counterPress: true,
      regroup: false,
      counterAttack: false,
      gkDistribution: 'ShortToDefenders',
      transitionBehavior: 'ControlledBuild',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'High',
      pressingTrigger: 'Fullbacks',
      defensiveCompactness: 'Compact',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 88, pressing: 78, transition: 76, solidity: 74, creativity: 82 },
    arrows: [
      { fromX: 50, fromY: 41, toX: 29, toY: 57, kind: 'pass' },
      { fromX: 29, fromY: 57, toX: 14, toY: 77, kind: 'pass' },
      { fromX: 14, fromY: 77, toX: 34, toY: 88, kind: 'run' },
      { fromX: 12, fromY: 28, toX: 12, toY: 66, kind: 'run' },
    ],
    strengthsId: ['Sirkulasi cepat yang menguras konsentrasi blok rendah', 'Keseimbangan serangan sayap kiri dan stabilitas belakang'],
    strengthsEn: ['Rapid wall-passes disorganize deep blocks', 'Clean triangle geometry with disciplined defensive line'],
    risksId: ['Risiko kehilangan bola bila tempo dipaksakan terlalu cepat', 'Sangat bergantung pada pengatur tempo tunggal di pivot'],
    risksEn: ['Turnovers hurt badly if vertical rhythm is rushed', 'Heavily reliant on the single deep-lying metronome'],
    squadWeights: [
      { attr: 'passing', weight: 0.25 },
      { attr: 'decisions', weight: 0.2 },
      { attr: 'firstTouch', weight: 0.2 },
      { attr: 'offTheBall', weight: 0.18 },
      { attr: 'stamina', weight: 0.17 },
    ],
  },
  // ===================== 15. SACCHI FLAT 4-4-2 PRESS (PRESSING) =====================
  {
    id: 'sacchi_442_press',
    category: 'Pressing',
    nameId: 'Pressing Zonal 4-4-2 Klasik',
    classicTerm: 'Sacchi 4-4-2',
    nameEn: 'Sacchi Zonal 4-4-2',
    taglineId: 'Jarak antar-lini maksimal 25 meter, garis bek sejajar tinggi, dan jebakan offside disiplin.',
    taglineEn: 'Ultra-compact 25-meter vertical block with a synchronized high offside trap.',
    recommendedFormation: '4-4-2',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Support', instructions: { markTighter: true } },
      { role: 'Central Defender', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Full-Back', duty: 'Support', instructions: { markTighter: true } },
      { role: 'Winger', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Ball-Winning Midfielder', duty: 'Defend', instructions: { pressMore: true, tackleHarder: true } },
      { role: 'Deep-Lying Playmaker', duty: 'Support' },
      { role: 'Winger', duty: 'Attack', instructions: { pressMore: true } },
      { role: 'Pressing Forward', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Advanced Forward', duty: 'Attack', instructions: { getFurtherForward: true } },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Higher',
      directness: 'Standard',
      width: 'Balanced',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'BothFlanks',
      crossingStyle: 'Whipped',
      overlapFlanks: false,
      underlapFlanks: false,
      beMoreExpressive: false,
      buildUpStructure: 'BackTwoPivot',
      possessionRetention: 'Balanced',
      counterPress: true,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'Mixed',
      transitionBehavior: 'FastCounter',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'Urgent',
      pressingTrigger: 'CenterBacks',
      defensiveCompactness: 'Compact',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceOutside',
      getStuckIn: true,
    },
    dna: { possession: 62, pressing: 94, transition: 84, solidity: 86, creativity: 70 },
    arrows: [
      { fromX: 35, fromY: 85, toX: 40, toY: 94, kind: 'press' },
      { fromX: 65, fromY: 85, toX: 60, toY: 94, kind: 'press' },
      { fromX: 34, fromY: 21, toX: 34, toY: 36, kind: 'press' },
      { fromX: 66, fromY: 21, toX: 66, toY: 36, kind: 'press' },
    ],
    strengthsId: ['Menghancurkan ruang bermain di tengah lapangan', 'Jebakan offside efektif melawan striker cepat'],
    strengthsEn: ['Starves opponents of space between the lines', 'Disciplined offside line neutralizes direct runners'],
    risksId: ['Satu bek terlambat naik membuka peluang satu lawan satu', 'Tuntutan stamina dan konsentrasi sepanjang 90 menit'],
    risksEn: ['One mistimed step breaks the offside trap completely', 'High stamina demand and card exposure from pressing'],
    squadWeights: [
      { attr: 'positioning', weight: 0.24 },
      { attr: 'workRate', weight: 0.22 },
      { attr: 'stamina', weight: 0.2 },
      { attr: 'decisions', weight: 0.18 },
      { attr: 'tackling', weight: 0.16 },
    ],
  },
  // ===================== 16. RANGNICK RED BULL PRESS (PRESSING) =====================
  {
    id: 'rangnick_redbull',
    category: 'Pressing',
    nameId: 'Transisi Vertikal 8 Detik',
    classicTerm: 'Red Bull Press',
    nameEn: 'Direct Vertical Press',
    taglineId: 'Tekan penuh di zona bola dan selesaikan serangan langsung dalam hitungan detik.',
    taglineEn: 'Aggressive ball-oriented pressing followed by instant vertical attacks.',
    recommendedFormation: '4-1-3-2',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Attack', instructions: { getFurtherForward: true, pressMore: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Attack', instructions: { getFurtherForward: true, pressMore: true } },
      { role: 'Ball-Winning Midfielder', duty: 'Defend', instructions: { tackleHarder: true, holdPosition: true } },
      { role: 'Mezzala', duty: 'Attack', instructions: { pressMore: true, cutInside: true } },
      { role: 'Shadow Striker', duty: 'Attack', instructions: { getFurtherForward: true, shootMore: true } },
      { role: 'Mezzala', duty: 'Attack', instructions: { pressMore: true, cutInside: true } },
      { role: 'Pressing Forward', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Advanced Forward', duty: 'Attack', instructions: { getFurtherForward: true } },
    ],
    instructions: {
      mentality: 'Attacking',
      tempo: 'Much Higher',
      directness: 'More Direct',
      width: 'Narrow',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'Center',
      crossingStyle: 'Low',
      overlapFlanks: false,
      underlapFlanks: true,
      beMoreExpressive: false,
      buildUpStructure: 'DirectSkip',
      possessionRetention: 'Low',
      counterPress: true,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'LongToTarget',
      transitionBehavior: 'FastCounter',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'Urgent',
      pressingTrigger: 'TouchlineTrap',
      defensiveCompactness: 'Compact',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceInside',
      getStuckIn: true,
    },
    dna: { possession: 48, pressing: 96, transition: 94, solidity: 68, creativity: 72 },
    arrows: [
      { fromX: 50, fromY: 65, toX: 50, toY: 88, kind: 'run' },
      { fromX: 24, fromY: 62, toX: 38, toY: 84, kind: 'press' },
      { fromX: 76, fromY: 62, toX: 62, toY: 84, kind: 'press' },
      { fromX: 35, fromY: 88, toX: 48, toY: 94, kind: 'press' },
    ],
    strengthsId: ['Menciptakan peluang emas instan dari kesalahan build-up lawan', 'Intensitas serangan sentral sangat menyulitkan'],
    strengthsEn: ['Generates high-xG turnovers directly off opponent build-up', 'Relentless vertical sprint waves overwhelm slow defenders'],
    risksId: ['Kelelahan ekstrem di menit 65 ke atas', 'Risiko pelanggaran dan kartu kuning jauh lebih tinggi'],
    risksEn: ['Severe stamina drop after the 65th minute', 'Elevated foul and yellow card accumulation'],
    squadWeights: [
      { attr: 'workRate', weight: 0.25 },
      { attr: 'stamina', weight: 0.22 },
      { attr: 'acceleration', weight: 0.2 },
      { attr: 'pace', weight: 0.18 },
      { attr: 'tackling', weight: 0.15 },
    ],
  },
  // ===================== 17. WING-BACK TRANSITION 5-2-3 (TRANSITION) =====================
  {
    id: 'wingback_transition_523',
    category: 'Transition',
    nameId: 'Transisi Wing-Back 5-2-3',
    classicTerm: '5-2-3 Transition',
    nameEn: 'Wing-Back Transition',
    taglineId: 'Blok lima bek rapat yang melepaskan dua wing-back dan tiga penyerang ke ruang terbuka.',
    taglineEn: 'Rock-solid five-back shell launching wing-backs and a rapid front three.',
    recommendedFormation: '5-2-3',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Attack', instructions: { getFurtherForward: true, crossEarly: true } },
      { role: 'Wide Centre-Back', duty: 'Defend', instructions: { markTighter: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Wide Centre-Back', duty: 'Defend', instructions: { markTighter: true } },
      { role: 'Wing-Back', duty: 'Attack', instructions: { getFurtherForward: true, crossEarly: true } },
      { role: 'Ball-Winning Midfielder', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Deep-Lying Playmaker', duty: 'Support', instructions: { takeMoreRisks: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { cutInside: true, dribbleMore: true } },
      { role: 'Pressing Forward', duty: 'Attack', instructions: { getFurtherForward: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { cutInside: true, dribbleMore: true } },
    ],
    instructions: {
      mentality: 'Balanced',
      tempo: 'Higher',
      directness: 'More Direct',
      width: 'Wide',
      playOutFromBack: true,
      workBallIntoBox: false,
      attackFocus: 'BothFlanks',
      crossingStyle: 'Whipped',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: false,
      buildUpStructure: 'BackThree',
      possessionRetention: 'Balanced',
      counterPress: false,
      regroup: true,
      counterAttack: true,
      gkDistribution: 'RollToFlanks',
      transitionBehavior: 'FastCounter',
      defensiveLine: 'Standard',
      lineOfEngagement: 'Standard',
      pressing: 'Standard',
      pressingTrigger: 'Fullbacks',
      defensiveCompactness: 'Compact',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 52, pressing: 68, transition: 90, solidity: 88, creativity: 74 },
    arrows: [
      { fromX: 10, fromY: 42, toX: 12, toY: 74, kind: 'run' },
      { fromX: 90, fromY: 42, toX: 88, toY: 74, kind: 'run' },
      { fromX: 18, fromY: 76, toX: 38, toY: 90, kind: 'run' },
      { fromX: 82, fromY: 76, toX: 62, toY: 90, kind: 'run' },
    ],
    strengthsId: ['Sangat solid menghadapi tim penguasaan bola elite', 'Ruang lebar terbuka lebar untuk wing-back dan inside forward'],
    strengthsEn: ['Neutralizes elite possession sides through compact protection', 'Explosive width from wing-backs feeding diagonal forwards'],
    risksId: ['Dua gelandang tengah bisa kalah jumlah saat ditekan', 'Wing-back wajib punya daya tahan lari sangat tinggi'],
    risksEn: ['Central midfield pair can be outnumbered against 3-man midfields', 'Wing-backs endure heavy two-way running loads'],
    squadWeights: [
      { attr: 'pace', weight: 0.24 },
      { attr: 'stamina', weight: 0.22 },
      { attr: 'crossing', weight: 0.18 },
      { attr: 'positioning', weight: 0.18 },
      { attr: 'finishing', weight: 0.18 },
    ],
  },
  // ===================== 18. CLASSIC DIAMOND 4-1-2-1-2 (TRANSITION) =====================
  {
    id: 'classic_diamond_41212',
    category: 'Transition',
    nameId: 'Berlian Tengah Klasik',
    classicTerm: 'Midfield Diamond',
    nameEn: 'Classic Midfield Diamond',
    taglineId: 'Kuasai koridor tengah lewat 4 gelandang berlian dan umpan terobosan ke duet striker.',
    taglineEn: 'Dominate the central corridor with a four-man diamond feeding a lethal strike duo.',
    recommendedFormation: '4-1-2-1-2 Narrow',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Attack', instructions: { stayWider: true, crossEarly: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Wing-Back', duty: 'Attack', instructions: { stayWider: true, crossEarly: true } },
      { role: 'Anchor Man', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Carrilero', duty: 'Support', instructions: { stayWider: true } },
      { role: 'Advanced Playmaker', duty: 'Support', instructions: { takeMoreRisks: true, roamFromPosition: true } },
      { role: 'Deep-Lying Forward', duty: 'Support', instructions: { holdPosition: false } },
      { role: 'Poacher', duty: 'Attack', instructions: { shootMore: true, getFurtherForward: true } },
    ],
    instructions: {
      mentality: 'Balanced',
      tempo: 'Standard',
      directness: 'Standard',
      width: 'Narrow',
      playOutFromBack: true,
      workBallIntoBox: true,
      attackFocus: 'Center',
      crossingStyle: 'Mixed',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: true,
      buildUpStructure: 'BackTwoPivot',
      possessionRetention: 'Balanced',
      counterPress: false,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'ShortToDefenders',
      transitionBehavior: 'FastCounter',
      defensiveLine: 'Standard',
      lineOfEngagement: 'Standard',
      pressing: 'Standard',
      pressingTrigger: 'MidfieldTurn',
      defensiveCompactness: 'Compact',
      preventShortGk: false,
      offsideTrap: false,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 68, pressing: 64, transition: 82, solidity: 80, creativity: 84 },
    arrows: [
      { fromX: 50, fromY: 69, toX: 36, toY: 88, kind: 'pass' },
      { fromX: 50, fromY: 69, toX: 64, toY: 88, kind: 'pass' },
      { fromX: 13, fromY: 31, toX: 12, toY: 68, kind: 'run' },
      { fromX: 87, fromY: 31, toX: 88, toY: 68, kind: 'run' },
    ],
    strengthsId: ['Selalu unggul jumlah 4v3 atau 4v2 di tengah lapangan', 'Kombinasi dua striker tajam sangat berbahaya di kotak penalti'],
    strengthsEn: ['Outnumbers opponents centrally with a compact diamond', 'Twin striker partnership punishes split center-backs'],
    risksId: ['Sisi luar bisa dieksploitasi lawan yang punya winger cepat', 'Wing-back wajib bekerja ganda saat naik dan turun'],
    risksEn: ['Flanks can be exposed against double-wide wingers', 'Heavy defensive recovery burden on fullbacks'],
    squadWeights: [
      { attr: 'passing', weight: 0.22 },
      { attr: 'vision', weight: 0.2 },
      { attr: 'finishing', weight: 0.2 },
      { attr: 'stamina', weight: 0.2 },
      { attr: 'positioning', weight: 0.18 },
    ],
  },
  // ===================== 19. REST-DEFENSE 3-2-5 CONTROL (MODERN) =====================
  {
    id: 'rest_defense_3142',
    category: 'Modern',
    nameId: 'Kontrol Rest-Defense 3-1-4-2',
    classicTerm: 'Rest-Defense 3-2-5',
    nameEn: 'Rest-Defense Control',
    taglineId: 'Kunci lawan di sepertiga akhir dengan lima penyerang dan struktur aman di belakang.',
    taglineEn: 'Pin opponents inside their box with disciplined five-lane rest-defense behind.',
    recommendedFormation: '3-1-4-2',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Wide Centre-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend', instructions: { takeMoreRisks: true } },
      { role: 'Wide Centre-Back', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Anchor Man', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Complete Wing-Back', duty: 'Attack', instructions: { stayWider: true, crossFromByline: true } },
      { role: 'Mezzala', duty: 'Support', instructions: { cutInside: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Attack', instructions: { getFurtherForward: true } },
      { role: 'Complete Wing-Back', duty: 'Attack', instructions: { stayWider: true, crossFromByline: true } },
      { role: 'Deep-Lying Forward', duty: 'Support', instructions: { roamFromPosition: true } },
      { role: 'Advanced Forward', duty: 'Attack', instructions: { getFurtherForward: true } },
    ],
    instructions: {
      mentality: 'Positive',
      tempo: 'Standard',
      directness: 'Shorter',
      width: 'Wide',
      playOutFromBack: true,
      workBallIntoBox: true,
      attackFocus: 'BothFlanks',
      crossingStyle: 'Low',
      overlapFlanks: true,
      underlapFlanks: true,
      beMoreExpressive: false,
      buildUpStructure: 'BackThree',
      possessionRetention: 'High',
      counterPress: true,
      regroup: false,
      counterAttack: false,
      gkDistribution: 'ShortToDefenders',
      transitionBehavior: 'CounterPressHold',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'High',
      pressingTrigger: 'TouchlineTrap',
      defensiveCompactness: 'Compact',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceOutside',
      getStuckIn: false,
    },
    dna: { possession: 84, pressing: 84, transition: 70, solidity: 86, creativity: 80 },
    arrows: [
      { fromX: 10, fromY: 56, toX: 11, toY: 82, kind: 'run' },
      { fromX: 90, fromY: 56, toX: 89, toY: 82, kind: 'run' },
      { fromX: 33, fromY: 58, toX: 36, toY: 78, kind: 'run' },
      { fromX: 67, fromY: 58, toX: 64, toY: 78, kind: 'run' },
    ],
    strengthsId: ['Kontrol bola dominan tanpa mengorbankan pertahanan serangan balik', 'Memenuhi 5 koridor serang sekaligus secara rapi'],
    strengthsEn: ['Dominates territory while neutralizing counter-attacks early', 'Occupies all five vertical attacking lanes seamlessly'],
    risksId: ['Membutuhkan bek tengah cepat untuk ruang belakang garis tinggi', 'Ritme bisa terlalu sabar bila wing-back dibuntu lawan'],
    risksEn: ['Needs recovery pace in the back three behind the high line', 'Can turn sterile if wing-backs are doubled up'],
    squadWeights: [
      { attr: 'passing', weight: 0.22 },
      { attr: 'positioning', weight: 0.22 },
      { attr: 'decisions', weight: 0.2 },
      { attr: 'crossing', weight: 0.18 },
      { attr: 'stamina', weight: 0.18 },
    ],
  },
  // ===================== 20. ALL-OUT ATTACK 4-2-4 (MODERN) =====================
  {
    id: 'ultra_attack_424',
    category: 'Modern',
    nameId: 'Serangan Total 4-2-4',
    classicTerm: 'All-Out 4-2-4',
    nameEn: 'All-Out Attack 4-2-4',
    taglineId: 'Gelombang empat penyerang di garis depan untuk membongkar blok parkir bus dan mengejar gol.',
    taglineEn: 'Four-man front line designed to overwhelm deep blocks and chase decisive goals.',
    recommendedFormation: '4-2-4',
    roleBlueprint: [
      { role: 'Sweeper Keeper', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Support', instructions: { crossEarly: true } },
      { role: 'Ball-Playing Defender', duty: 'Defend' },
      { role: 'Central Defender', duty: 'Defend' },
      { role: 'Full-Back', duty: 'Support', instructions: { crossEarly: true } },
      { role: 'Deep-Lying Playmaker', duty: 'Defend', instructions: { holdPosition: true } },
      { role: 'Box-to-Box Midfielder', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Winger', duty: 'Attack', instructions: { stayWider: true, crossFromByline: true } },
      { role: 'Pressing Forward', duty: 'Support', instructions: { pressMore: true } },
      { role: 'Advanced Forward', duty: 'Attack', instructions: { shootMore: true, getFurtherForward: true } },
      { role: 'Inside Forward', duty: 'Attack', instructions: { cutInside: true, shootMore: true } },
    ],
    instructions: {
      mentality: 'Attacking',
      tempo: 'Much Higher',
      directness: 'More Direct',
      width: 'Wide',
      playOutFromBack: false,
      workBallIntoBox: false,
      attackFocus: 'BothFlanks',
      crossingStyle: 'Whipped',
      overlapFlanks: true,
      underlapFlanks: false,
      beMoreExpressive: true,
      buildUpStructure: 'DirectSkip',
      possessionRetention: 'Low',
      counterPress: true,
      regroup: false,
      counterAttack: true,
      gkDistribution: 'LongToTarget',
      transitionBehavior: 'FastCounter',
      defensiveLine: 'High',
      lineOfEngagement: 'High',
      pressing: 'Urgent',
      pressingTrigger: 'CenterBacks',
      defensiveCompactness: 'Wide',
      preventShortGk: true,
      offsideTrap: true,
      defensiveTrap: 'ForceOutside',
      getStuckIn: true,
    },
    dna: { possession: 56, pressing: 88, transition: 92, solidity: 52, creativity: 86 },
    arrows: [
      { fromX: 12, fromY: 76, toX: 16, toY: 92, kind: 'run' },
      { fromX: 88, fromY: 76, toX: 70, toY: 90, kind: 'run' },
      { fromX: 36, fromY: 88, toX: 42, toY: 95, kind: 'press' },
      { fromX: 64, fromY: 88, toX: 58, toY: 95, kind: 'press' },
    ],
    strengthsId: ['Volume tembakan dan tekanan kotak penalti ekstrem', 'Sangat efektif membalikkan ketertinggalan atau menjebol blok rendah'],
    strengthsEn: ['Generates overwhelming shot volume inside the box', 'Ideal when chasing late goals or punishing passive teams'],
    risksId: ['Lini tengah hanya 2 pemain sangat rentan transisi balik', 'Beban stamina dan risiko kartu kuning sangat besar'],
    risksEn: ['Two-man midfield leaves huge central counter lanes', 'Extreme stamina drain and disciplinary risk'],
    squadWeights: [
      { attr: 'finishing', weight: 0.24 },
      { attr: 'pace', weight: 0.22 },
      { attr: 'offTheBall', weight: 0.2 },
      { attr: 'crossing', weight: 0.18 },
      { attr: 'workRate', weight: 0.16 },
    ],
  },
];

const LEGACY_PHILOSOPHY_ID_MAP: Record<string, string> = {
  filanesia: 'positional_modern',
  garuda_counter: 'box_transition_3421',
  nusantara_wings: 'inverted_wing_overload',
};

export function normalizePhilosophyId(id?: string): string | undefined {
  if (!id) return undefined;
  return LEGACY_PHILOSOPHY_ID_MAP[id] ?? id;
}

export function getPhilosophyById(id?: string): TacticalPhilosophy | undefined {
  const normalized = normalizePhilosophyId(id);
  if (!normalized) return undefined;
  return TACTICAL_PHILOSOPHIES.find((p) => p.id === normalized);
}

export function isTeamInstructionsMatchingPhilosophy(
  ti: TeamInstructions,
  philosophy: TacticalPhilosophy,
): boolean {
  const ref = philosophy.instructions;
  return (
    ti.mentality === ref.mentality &&
    ti.tempo === ref.tempo &&
    ti.directness === ref.directness &&
    ti.width === ref.width &&
    ti.playOutFromBack === ref.playOutFromBack &&
    ti.workBallIntoBox === ref.workBallIntoBox &&
    ti.attackFocus === ref.attackFocus &&
    ti.crossingStyle === ref.crossingStyle &&
    ti.overlapFlanks === ref.overlapFlanks &&
    ti.underlapFlanks === ref.underlapFlanks &&
    ti.beMoreExpressive === ref.beMoreExpressive &&
    ti.counterPress === ref.counterPress &&
    ti.regroup === ref.regroup &&
    ti.counterAttack === ref.counterAttack &&
    ti.gkDistribution === ref.gkDistribution &&
    ti.defensiveLine === ref.defensiveLine &&
    ti.lineOfEngagement === ref.lineOfEngagement &&
    ti.pressing === ref.pressing &&
    ti.preventShortGk === ref.preventShortGk &&
    ti.offsideTrap === ref.offsideTrap &&
    ti.defensiveTrap === ref.defensiveTrap &&
    ti.getStuckIn === ref.getStuckIn
  );
}

export function applyPhilosophyRolesToSlots(
  slots: PlayerTacticalSlot[],
  philosophy: TacticalPhilosophy,
): PlayerTacticalSlot[] {
  return slots.map((slot, idx) => {
    const bp = philosophy.roleBlueprint[idx];
    if (!bp) return slot;
    return {
      ...slot,
      role: bp.role,
      duty: bp.duty,
      instructions: {
        ...DEFAULT_PLAYER_INSTRUCTIONS,
        ...(bp.instructions ?? {}),
      },
    };
  });
}

export interface PhilosophyCompatibilityReport {
  score: number; // 0..100
  topPlayers: Array<{ player: Player; fitScore: number }>;
  watchOutId: string;
  watchOutEn: string;
  weakestAttr: keyof PlayerAttributes;
  weakestAvg: number;
}

const ATTR_PLAIN_NAME: Record<keyof PlayerAttributes, { id: string; en: string }> = {
  finishing: { id: 'Penyelesaian Akhir', en: 'Finishing' },
  passing: { id: 'Akurasi Umpan', en: 'Passing' },
  dribbling: { id: 'Dribel Bola', en: 'Dribbling' },
  tackling: { id: 'Tekel Bertahan', en: 'Tackling' },
  crossing: { id: 'Umpan Silang', en: 'Crossing' },
  firstTouch: { id: 'Kontrol Bola', en: 'First Touch' },
  longShots: { id: 'Tembakan Jauh', en: 'Long Shots' },
  vision: { id: 'Visi Bermain', en: 'Vision' },
  decisions: { id: 'Keputusan Taktis', en: 'Decisions' },
  positioning: { id: 'Posisi Bertahan', en: 'Positioning' },
  offTheBall: { id: 'Gerakan Tanpa Bola', en: 'Off The Ball' },
  workRate: { id: 'Etos Kerja & Lari', en: 'Work Rate' },
  determination: { id: 'Mental Juang', en: 'Determination' },
  composure: { id: 'Ketenangan', en: 'Composure' },
  pace: { id: 'Kecepatan Lari', en: 'Pace' },
  acceleration: { id: 'Akselerasi', en: 'Acceleration' },
  stamina: { id: 'Stamina & Daya Tahan', en: 'Stamina' },
  strength: { id: 'Kekuatan Fisik', en: 'Strength' },
  agility: { id: 'Kelincahan', en: 'Agility' },
  reflexes: { id: 'Refleks Kiper', en: 'Reflexes' },
  handling: { id: 'Tangkapan Kiper', en: 'Handling' },
  aerial: { id: 'Duel Udara', en: 'Aerial' },
  distribution: { id: 'Distribusi Kiper', en: 'Distribution' },
};

export function analyzePhilosophyCompatibility(
  philosophy: TacticalPhilosophy,
  seniorSquad: Player[],
): PhilosophyCompatibilityReport {
  const outfield = seniorSquad
    .filter((p) => p.position !== 'GK')
    .sort((a, b) => b.ca - a.ca)
    .slice(0, 14);

  if (outfield.length === 0) {
    return {
      score: 65,
      topPlayers: [],
      watchOutId: 'Skuad utama belum terisi penuh.',
      watchOutEn: 'Senior squad is not yet populated.',
      weakestAttr: 'passing',
      weakestAvg: 10,
    };
  }

  // 1. Score each outfield player against philosophy attribute weights
  const scoredPlayers = outfield.map((p) => {
    const weightedAvg = philosophy.squadWeights.reduce(
      (sum, w) => sum + p.attributes[w.attr] * w.weight,
      0,
    );
    // Scale 1..20 -> 42..98 meaningfully
    const fitScore = Math.max(42, Math.min(98, Math.round((weightedAvg / 17.5) * 96)));
    return { player: p, fitScore };
  });

  // 2. Check positional coverage for recommended formation
  const formationSlots = FORMATIONS[philosophy.recommendedFormation];
  let matchedSlots = 0;
  const used = new Set<string>();
  for (const tpl of formationSlots) {
    let bestId: string | null = null;
    let bestSuit = 0;
    for (const p of seniorSquad) {
      if (used.has(p.id)) continue;
      const suit = getPositionSuitability(p.position, p.secondaryPositions, tpl.position);
      if (suit > bestSuit) {
        bestSuit = suit;
        bestId = p.id;
      }
    }
    if (bestId && bestSuit >= 0.78) {
      used.add(bestId);
      matchedSlots += 1;
    }
  }
  const formationCoveragePct = (matchedSlots / 11) * 100;

  // 3. Attribute averages & weakest requirement
  let weakestAttr: keyof PlayerAttributes = philosophy.squadWeights[0].attr;
  let weakestAvg = 20;
  for (const w of philosophy.squadWeights) {
    const avg = outfield.reduce((s, p) => s + p.attributes[w.attr], 0) / outfield.length;
    if (avg < weakestAvg) {
      weakestAvg = avg;
      weakestAttr = w.attr;
    }
  }

  const avgPlayerFit = scoredPlayers.reduce((s, x) => s + x.fitScore, 0) / scoredPlayers.length;
  const combined = Math.max(44, Math.min(97, Math.round(avgPlayerFit * 0.72 + formationCoveragePct * 0.28)));

  const topPlayers = [...scoredPlayers].sort((a, b) => b.fitScore - a.fitScore).slice(0, 3);
  const weakName = ATTR_PLAIN_NAME[weakestAttr];
  const watchOutId =
    matchedSlots < 9
      ? `Kedalaman posisi untuk formasi ${philosophy.recommendedFormation} terbatas (${matchedSlots}/11 posisi alami).`
      : weakestAvg < 11.5
      ? `Rata-rata ${weakName.id} skuad (${weakestAvg.toFixed(1)}/20) perlu ditingkatkan lewat latihan atau transfer.`
      : `Skuad cukup siap! Tetap jaga ${weakName.id} (${weakestAvg.toFixed(1)}/20) agar performa konsisten.`;
  const watchOutEn =
    matchedSlots < 9
      ? `Natural depth for ${philosophy.recommendedFormation} is thin (${matchedSlots}/11 natural fits).`
      : weakestAvg < 11.5
      ? `Squad average ${weakName.en} (${weakestAvg.toFixed(1)}/20) could use training or signings.`
      : `Squad is well-suited! Keep sharpening ${weakName.en} (${weakestAvg.toFixed(1)}/20) for peak output.`;

  return {
    score: combined,
    topPlayers,
    watchOutId,
    watchOutEn,
    weakestAttr,
    weakestAvg: Number(weakestAvg.toFixed(1)),
  };
}

export interface PhilosophyOppositionGuidance {
  philosophyId: string;
  recommendedFormation: FormationId;
  defensiveLine: TeamInstructions['defensiveLine'];
  pressing: TeamInstructions['pressing'];
  tempo: TeamInstructions['tempo'];
  width: TeamInstructions['width'];
  triggerPressPrimary: boolean;
  tightMarkPlaymaker: boolean;
  tackleHarderWingers: boolean;
  summaryId: string;
  summaryEn: string;
}

/**
 * Returns philosophy-anchored opposition & structural guidance so Assistant Manager
 * recommendations strictly honor the Manager's chosen Coaching Philosophy.
 */
export function getPhilosophyOppositionGuidance(
  philosophyId?: string,
): PhilosophyOppositionGuidance {
  const phil =
    (philosophyId ? TACTICAL_PHILOSOPHIES.find((p) => p.id === philosophyId) : undefined) ??
    TACTICAL_PHILOSOPHIES[0];
  const highPress = phil.dna.pressing >= 72 || phil.instructions.pressing === 'High' || phil.instructions.pressing === 'Urgent';
  const counterOrSolid = phil.category === 'Transition' || phil.dna.solidity >= 74;
  return {
    philosophyId: phil.id,
    recommendedFormation: phil.recommendedFormation,
    defensiveLine: phil.instructions.defensiveLine,
    pressing: phil.instructions.pressing,
    tempo: phil.instructions.tempo,
    width: phil.instructions.width,
    triggerPressPrimary: highPress,
    tightMarkPlaymaker: counterOrSolid || phil.category === 'Possession',
    tackleHarderWingers: phil.category === 'Pressing' || phil.instructions.getStuckIn,
    summaryId: `Filosofi ${phil.nameId}: formasi ${phil.recommendedFormation}, garis ${phil.instructions.defensiveLine}, pressing ${phil.instructions.pressing}, lebar ${phil.instructions.width}.`,
    summaryEn: `${phil.nameEn} philosophy: ${phil.recommendedFormation} shape, ${phil.instructions.defensiveLine} line, ${phil.instructions.pressing} press, ${phil.instructions.width} width.`,
  };
}

