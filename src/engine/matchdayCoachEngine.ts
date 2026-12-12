import {
  Club,
  Language,
  LineHeight,
  Mentality,
  Player,
  PressingIntensity,
  StaffMember,
  StaffRole,
} from '../types/game';
import type { LiveMatchSnapshot } from './match2DEngine';

export type CoachConfidence = 'LOW' | 'MEDIUM' | 'HIGH';

export type CoachPersonalityTag =
  | 'ATTACKING'
  | 'DEFENSIVE'
  | 'BALANCED'
  | 'POSSESSION'
  | 'PRESSING'
  | 'COUNTER'
  | 'PRAGMATIC';

export interface CoachRecommendationAction {
  type: 'MENTALITY' | 'PRESSING' | 'LINE' | 'SUB' | 'HOLD';
  mentality?: Mentality;
  pressing?: PressingIntensity;
  defensiveLine?: LineHeight;
  outPlayerId?: string;
  outPlayerName?: string;
  inPlayerId?: string;
  inPlayerName?: string;
  labelId: string;
  labelEn: string;
}

export interface CoachOpinion {
  id: string;
  staffId: string;
  staffName: string;
  role: StaffRole;
  roleLabelId: string;
  roleLabelEn: string;
  specializationId: string;
  specializationEn: string;
  personality: CoachPersonalityTag;
  personalityLabelId: string;
  personalityLabelEn: string;
  /** Scaled 1-100 competency metrics derived from existing StaffMember attributes */
  tactical100: number;
  judging100: number;
  coaching100: number;
  fitness100: number;
  experience100: number;
  /** Deterministic analytical quality indicator (never guarantees correctness) */
  confidence: CoachConfidence;
  confidenceScore: number; // 30..92
  observationId: string;
  observationEn: string;
  interpretationId: string;
  interpretationEn: string;
  evidenceId: string;
  evidenceEn: string;
  benefitId: string;
  benefitEn: string;
  riskId: string;
  riskEn: string;
  action: CoachRecommendationAction;
  focusPlayerId?: string;
  /** Flags whether the recommendation is imperfect/debatable based on coach bias or limited judgement */
  biasNoteId?: string;
  biasNoteEn?: string;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function scale20To100(val: number | undefined): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : 10;
  return clamp(Math.round(n * 5), 10, 99);
}

function deriveExperience100(staff: StaffMember): number {
  const ageFactor = clamp((staff.age - 28) * 2.1, 10, 68);
  const licenseBonus =
    staff.license === 'UEFA Pro' || staff.license === 'AFC Pro'
      ? 24
      : staff.license === 'UEFA A' || staff.license === 'AFC A'
      ? 16
      : 12;
  const repBonus = clamp((staff.reputation ?? 50) * 0.14, 4, 14);
  return clamp(Math.round(ageFactor + licenseBonus + repBonus), 25, 99);
}

function derivePersonality(staff: StaffMember): {
  tag: CoachPersonalityTag;
  labelId: string;
  labelEn: string;
} {
  const style = (staff.preferredStyle || '').toLowerCase();
  if (style.includes('press') || style.includes('gegen')) {
    return { tag: 'PRESSING', labelId: 'Agresif / Pressing', labelEn: 'Pressing-Minded' };
  }
  if (style.includes('tiki') || style.includes('poss') || style.includes('control')) {
    return { tag: 'POSSESSION', labelId: 'Berorientasi Penguasaan', labelEn: 'Possession-Oriented' };
  }
  if (style.includes('counter') || style.includes('transi') || style.includes('direct')) {
    return { tag: 'COUNTER', labelId: 'Serangan Balik', labelEn: 'Counter-Attacking' };
  }
  if (style.includes('defen') || style.includes('caten') || style.includes('block') || style.includes('prag')) {
    return { tag: 'DEFENSIVE', labelId: 'Bertahan / Konservatif', labelEn: 'Defensive-Minded' };
  }
  if (style.includes('attack') || style.includes('wing') || style.includes('offen')) {
    return { tag: 'ATTACKING', labelId: 'Menyerang', labelEn: 'Attacking-Minded' };
  }
  if (staff.role === 'AttackingCoach') {
    return { tag: 'ATTACKING', labelId: 'Menyerang', labelEn: 'Attacking-Minded' };
  }
  if (staff.role === 'DefensiveGKCoach') {
    return { tag: 'DEFENSIVE', labelId: 'Bertahan / Kompak', labelEn: 'Defensive-Minded' };
  }
  if (staff.role === 'FitnessCoach') {
    return { tag: 'PRAGMATIC', labelId: 'Pragmatis / Fisik', labelEn: 'Condition-First' };
  }
  return { tag: 'BALANCED', labelId: 'Seimbang', labelEn: 'Balanced' };
}

function getRoleMeta(role: StaffRole): {
  labelId: string;
  labelEn: string;
  specId: string;
  specEn: string;
} {
  switch (role) {
    case 'AssistantManager':
      return {
        labelId: 'Asisten Manajer',
        labelEn: 'Assistant Manager',
        specId: 'Spesialis Taktik & Struktur',
        specEn: 'Tactical Specialist',
      };
    case 'AttackingCoach':
      return {
        labelId: 'Pelatih Serangan',
        labelEn: 'Attacking Coach',
        specId: 'Spesialis Penyerangan',
        specEn: 'Attacking Specialist',
      };
    case 'DefensiveGKCoach':
      return {
        labelId: 'Pelatih Bertahan & GK',
        labelEn: 'Defensive & GK Coach',
        specId: 'Spesialis Pertahanan',
        specEn: 'Defensive Specialist',
      };
    case 'FitnessCoach':
      return {
        labelId: 'Pelatih Fisik',
        labelEn: 'Fitness Coach',
        specId: 'Spesialis Kebugaran',
        specEn: 'Fitness Specialist',
      };
    case 'PerformanceAnalyst':
      return {
        labelId: 'Analis Performa',
        labelEn: 'Performance Analyst',
        specId: 'Analisis Data & Pola',
        specEn: 'Data & Video Analyst',
      };
    case 'SetPieceCoach':
      return {
        labelId: 'Pelatih Bola Mati',
        labelEn: 'Set-Piece Coach',
        specId: 'Spesialis Bola Mati',
        specEn: 'Set-Piece Specialist',
      };
    default:
      return {
        labelId: 'Staf Pelatih',
        labelEn: 'Coaching Staff',
        specId: 'Pengembangan Pemain',
        specEn: 'Player Development',
      };
  }
}

/**
 * Generates deterministic, competency-weighted, potentially disagreeing coaching opinions
 * directly from live match telemetry and real club StaffMember attributes.
 * Never fabricates stats and never behaves like an omniscient solver.
 */
export function buildMatchdayCoachOpinions(params: {
  snapshot: LiveMatchSnapshot;
  userSide: 'home' | 'away';
  userClub: Club;
  oppClub: Club;
  staffList: StaffMember[];
  allPlayers: Record<string, Player>;
  benchIds: string[];
  matchId: string;
  lang?: Language;
}): CoachOpinion[] {
  const { snapshot, userSide, userClub, oppClub, staffList, allPlayers, benchIds, matchId } = params;

  const userStats = userSide === 'home' ? snapshot.homeStats : snapshot.awayStats;
  const oppStats = userSide === 'home' ? snapshot.awayStats : snapshot.homeStats;
  const userGoals = userSide === 'home' ? snapshot.homeGoals : snapshot.awayGoals;
  const oppGoals = userSide === 'home' ? snapshot.awayGoals : snapshot.homeGoals;
  const goalDiff = userGoals - oppGoals;
  const minute = snapshot.minute;

  const userOnPitch = snapshot.players.filter((p) => p.side === userSide && !p.redCard);
  const avgStamina =
    userOnPitch.length > 0
      ? Math.round(userOnPitch.reduce((s, p) => s + p.stamina, 0) / userOnPitch.length)
      : 80;
  const tiredPlayers = [...userOnPitch]
    .filter((p) => p.position !== 'GK' && p.stamina < 64)
    .sort((a, b) => a.stamina - b.stamina);
  const lowRatedPlayers = [...userOnPitch]
    .filter((p) => p.position !== 'GK' && p.rating < 6.2 && minute >= 20)
    .sort((a, b) => a.rating - b.rating);
  const yellowCardedOutfield = userOnPitch.filter((p) => p.position !== 'GK' && p.yellowCardsCount >= 1);

  const userPoss = userStats.possession ?? 50;
  const oppShots = oppStats.shots ?? 0;
  const userShots = userStats.shots ?? 0;
  const userXg = Number((userStats.xG ?? 0).toFixed(2));
  const oppXg = Number((oppStats.xG ?? 0).toFixed(2));
  const userPassAcc =
    userStats.passesAttempted > 0
      ? Math.round((userStats.passesCompleted / userStats.passesAttempted) * 100)
      : 0;
  const userTactics = userClub.tactics.teamInstructions;
  const canSub =
    (userSide === 'home' ? snapshot.homeSubsUsed < snapshot.maxHomeSubs : snapshot.awaySubsUsed < snapshot.maxAwaySubs);

  const pickBenchSubFor = (targetPos: string): Player | undefined => {
    const candidates = benchIds
      .map((id) => allPlayers[id])
      .filter((p): p is Player => Boolean(p && p.position !== 'GK' && p.injuryDays <= 0));
    if (candidates.length === 0) return undefined;
    const samePos = candidates.filter((p) => p.position === targetPos);
    const pool = samePos.length > 0 ? samePos : candidates;
    return [...pool].sort((a, b) => b.fitness * 0.5 + b.ca * 0.5 - (a.fitness * 0.5 + a.ca * 0.5))[0];
  };

  // Pick relevant matchday staff (up to 4 distinct voices so coaches can disagree!)
  const priorityRoles: StaffRole[] = [
    'AssistantManager',
    'DefensiveGKCoach',
    'AttackingCoach',
    'FitnessCoach',
    'PerformanceAnalyst',
  ];
  const clubStaff = staffList
    .filter((s) => s.clubId === userClub.id && priorityRoles.includes(s.role))
    .sort((a, b) => priorityRoles.indexOf(a.role) - priorityRoles.indexOf(b.role))
    .slice(0, 4);

  // If a club has no assigned staff yet, provide a single fallback Assistant Coach voice clearly labeled as generic staff
  const activeVoices: StaffMember[] =
    clubStaff.length > 0
      ? clubStaff
      : [
          {
            id: `temp_asst_${userClub.id}`,
            clubId: userClub.id,
            role: 'AssistantManager',
            name: 'Pelatih Asisten Klub',
            nationality: userClub.country ?? 'ID',
            age: 41,
            license: 'AFC A',
            preferredStyle: 'Balanced',
            attributes: { tactical: 11, coaching: 11, fitness: 10, judging: 10, manManagement: 11, physio: 9 },
            wageWeekly: 0,
            reputation: 45,
            contractYears: 1,
          },
        ];

  const timeBucket = Math.floor(Math.max(0, minute) / 10);
  const opinions: CoachOpinion[] = [];

  for (const staff of activeVoices) {
    const tactical100 = scale20To100(staff.attributes.tactical);
    const judging100 = scale20To100(staff.attributes.judging);
    const coaching100 = scale20To100(staff.attributes.coaching);
    const fitness100 = scale20To100(staff.attributes.fitness);
    const experience100 = deriveExperience100(staff);
    const personality = derivePersonality(staff);
    const roleMeta = getRoleMeta(staff.role);

    const h = stableHash(`${matchId}|${staff.id}|${timeBucket}`);
    const overallCompetency =
      staff.role === 'FitnessCoach'
        ? Math.round(fitness100 * 0.55 + judging100 * 0.25 + experience100 * 0.2)
        : Math.round(tactical100 * 0.45 + judging100 * 0.3 + experience100 * 0.25);

    // Lower-competency coaches may occasionally hold an overly aggressive or overly cautious bias
    const biasRoll = (h % 100) / 100;
    const isImperfectBias = biasRoll > overallCompetency / 112;

    const confScore = clamp(
      Math.round(overallCompetency * 0.65 + (minute >= 25 ? 16 : 6) + (Math.abs(goalDiff) >= 1 ? 8 : 2)),
      34,
      91,
    );
    const confidence: CoachConfidence = confScore >= 74 ? 'HIGH' : confScore >= 54 ? 'MEDIUM' : 'LOW';

    let obsId = '';
    let obsEn = '';
    let intId = '';
    let intEn = '';
    let evId = '';
    let evEn = '';
    let benId = '';
    let benEn = '';
    let riskId = '';
    let riskEn = '';
    let biasNoteId: string | undefined;
    let biasNoteEn: string | undefined;
    let focusPlayerId: string | undefined;
    let action: CoachRecommendationAction = {
      type: 'HOLD',
      labelId: 'Pertahankan Struktur Saat Ini',
      labelEn: 'Maintain Current Structure',
    };

    // --- FITNESS COACH PERSPECTIVE ---
    if (staff.role === 'FitnessCoach') {
      const mostTired = tiredPlayers[0];
      if (mostTired && canSub) {
        const sub = pickBenchSubFor(mostTired.position);
        focusPlayerId = mostTired.id;
        obsId = `Stamina ${mostTired.name} turun ke ${Math.round(mostTired.stamina)}% pada menit ${minute}'.`;
        obsEn = `${mostTired.name}'s stamina has dropped to ${Math.round(mostTired.stamina)}% in minute ${minute}'.`;
        intId = `Kelelahan di posisi ${mostTired.position} menurunkan akurasi keputusan dan meningkatkan risiko cedera.`;
        intEn = `Fatigue at ${mostTired.position} lowers decision quality and elevates soft-tissue injury risk.`;
        evId = `Stamina rata-rata tim ${avgStamina}% · ${tiredPlayers.length} pemain di bawah 64%.`;
        evEn = `Team avg stamina ${avgStamina}% · ${tiredPlayers.length} outfield players below 64%.`;
        benId = sub
          ? `Energi segar dari ${sub.name} membantu menjaga intensitas duel hingga peluit akhir.`
          : 'Mengurangi beban lari pada pemain yang kelelahan.';
        benEn = sub
          ? `Fresh legs from ${sub.name} preserve duel intensity through full time.`
          : 'Reduces physical strain on fatigued starters.';
        riskId = sub
          ? `Pergantian bisa sedikit mengubah koordinasi di area ${mostTired.position}.`
          : 'Menurunkan intensitas pressing dapat memberi lawan ruang mengumpan.';
        riskEn = sub
          ? `A substitution can momentarily disrupt rhythm at ${mostTired.position}.`
          : 'Dialing back pressing may give the opponent extra time on the ball.';
        if (sub) {
          action = {
            type: 'SUB',
            outPlayerId: mostTired.id,
            outPlayerName: mostTired.name,
            inPlayerId: sub.id,
            inPlayerName: sub.name,
            labelId: `Ganti ${mostTired.name} → ${sub.name}`,
            labelEn: `Sub ${mostTired.name} → ${sub.name}`,
          };
        } else {
          action = {
            type: 'PRESSING',
            pressing: 'Low',
            labelId: 'Turunkan Intensitas Pressing',
            labelEn: 'Lower Pressing Intensity',
          };
        }
      } else {
        obsId = `Kebugaran rata-rata tim saat ini berada di level ${avgStamina}% (menit ${minute}').`;
        obsEn = `Average team stamina currently stands at ${avgStamina}% (minute ${minute}').`;
        intId =
          avgStamina < 72
            ? 'Tim mulai kehilangan ketajaman fisik; pressing tinggi terlalu lama bisa berbahaya.'
            : 'Kondisi fisik pemain masih memadai untuk mempertahankan tempo permainan.';
        intEn =
          avgStamina < 72
            ? 'Physical sharpness is dipping; prolonged high pressing carries late-game risk.'
            : 'Squad conditioning remains sufficient to sustain current tempo.';
        evId = `Stamina rata-rata ${avgStamina}% · Pressing saat ini: ${userTactics.pressing}.`;
        evEn = `Avg stamina ${avgStamina}% · Current pressing: ${userTactics.pressing}.`;
        benId = avgStamina < 72 ? 'Menghindari kelelahan berat di 15 menit terakhir.' : 'Menjaga konsistensi duel fisik.';
        benEn = avgStamina < 72 ? 'Prevents late-match collapse in the final 15 minutes.' : 'Sustains physical duel consistency.';
        riskId = avgStamina < 72 ? 'Lawan dapat lebih nyaman membangun serangan dari belakang.' : 'Resiko cedera ringan tetap ada jika duel meningkat.';
        riskEn = avgStamina < 72 ? 'Opponent may enjoy easier build-up from the back.' : 'Minor fatigue risk remains if match tempo spikes.';
        action =
          avgStamina < 72 && userTactics.pressing !== 'Low'
            ? {
                type: 'PRESSING',
                pressing: 'Standard',
                labelId: 'Atur Pressing ke Seimbang',
                labelEn: 'Set Pressing to Standard',
              }
            : {
                type: 'HOLD',
                labelId: 'Pantau Stamina Babak Berikutnya',
                labelEn: 'Continue Monitoring Stamina',
              };
      }
    }
    // --- DEFENSIVE & GK COACH PERSPECTIVE ---
    else if (staff.role === 'DefensiveGKCoach') {
      const underPressure = oppXg >= userXg + 0.25 || oppShots >= userShots + 3 || goalDiff < 0;
      if (underPressure || personality.tag === 'DEFENSIVE') {
        obsId = `${oppClub.shortName} mencatat ${oppShots} tembakan (xG ${oppXg.toFixed(2)}) ke area pertahanan.`;
        obsEn = `${oppClub.shortName} have generated ${oppShots} shots (xG ${oppXg.toFixed(2)}) against our block.`;
        intId = isImperfectBias
          ? 'Menurut penilaian saya, menjaga garis belakang lebih rapat adalah prioritas utama saat ini meski tertinggal atau imbang.'
          : 'Ruang di antara lini tengah dan bek sering terbuka ketika transisi bertahan.';
        intEn = isImperfectBias
          ? 'In my view, keeping the back line deeper is the safest priority regardless of scoreline.'
          : 'Gaps between midfield and defense open up during defensive transitions.';
        evId = `Tembakan lawan ${oppShots} · xG lawan ${oppXg.toFixed(2)} · Pelanggaran kita ${userStats.fouls}.`;
        evEn = `Opp shots ${oppShots} · Opp xG ${oppXg.toFixed(2)} · Our fouls ${userStats.fouls}.`;
        benId = 'Mempersempit ruang tembak di dalam kotak penalti dan meredam umpan terobosan.';
        benEn = 'Compresses shooting lanes inside the box and cuts through-ball danger.';
        riskId = 'Dukungan serangan di lini depan dapat berkurang dan penguasaan bola menurun.';
        riskEn = 'Attacking support upfront may drop, inviting more territory to the opponent.';
        if (isImperfectBias) {
          biasNoteId = 'Catatan: Dipengaruhi kecenderungan hati-hati pelatih bertahan.';
          biasNoteEn = 'Note: Influenced by the defensive coach’s conservative bias.';
        }
        action = {
          type: 'LINE',
          defensiveLine: 'Low',
          labelId: 'Turunkan Garis Pertahanan (Dalam)',
          labelEn: 'Drop Defensive Line (Low)',
        };
      } else {
        obsId = `Lini belakang cukup solid sejauh ini (xG lawan ${oppXg.toFixed(2)}, ${oppShots} tembakan).`;
        obsEn = `The back line has stayed relatively compact (opp xG ${oppXg.toFixed(2)}, ${oppShots} shots).`;
        intId = yellowCardedOutfield.length > 0
          ? `${yellowCardedOutfield[0].name} sudah mengantongi kartu kuning sehingga perlu berhati-hati dalam duel.`
          : 'Struktur defensif bekerja baik terhadap pola serangan lawan.';
        intEn = yellowCardedOutfield.length > 0
          ? `${yellowCardedOutfield[0].name} is on a yellow card and should avoid reckless duels.`
          : 'Defensive spacing is coping well with the opponent’s attacking patterns.';
        evId = `Tekel sukses ${userStats.tacklesWon} · Intersepsi ${userStats.interceptions}.`;
        evEn = `Tackles won ${userStats.tacklesWon} · Interceptions ${userStats.interceptions}.`;
        benId = 'Stabilitas koordinasi bek tengah dan fullback tetap terjaga.';
        benEn = 'Maintains coordination between center-backs and fullbacks.';
        riskId = 'Lawan bisa meningkatkan intensitas pada fase akhir laga.';
        riskEn = 'Opponent could still ramp up urgency late in the match.';
        focusPlayerId = yellowCardedOutfield[0]?.id;
        action = {
          type: 'HOLD',
          labelId: 'Pertahankan Bentuk Bertahan',
          labelEn: 'Hold Defensive Shape',
        };
      }
    }
    // --- ATTACKING COACH PERSPECTIVE ---
    else if (staff.role === 'AttackingCoach') {
      const needsGoals = goalDiff <= 0 || userXg < 0.7 || userShots < 5;
      if (needsGoals || personality.tag === 'ATTACKING') {
        obsId = `Produksi peluang tim baru ${userShots} tembakan dengan xG ${userXg.toFixed(2)} (penguasaan ${userPoss}%).`;
        obsEn = `Our attacking output stands at ${userShots} shots and ${userXg.toFixed(2)} xG (${userPoss}% poss.).`;
        intId = isImperfectBias
          ? 'Mendorong lebih banyak pemain ke sepertiga akhir bisa memaksa kesalahan lawan.'
          : 'Distribusi bola belum cukup tajam menembus lini pertahanan lawan.';
        intEn = isImperfectBias
          ? 'Pushing extra bodies into the final third could force defensive errors.'
          : 'Ball progression is not creating enough high-value chances inside the box.';
        evId = `xG ${userXg.toFixed(2)} vs ${oppXg.toFixed(2)} · Tembakan tepat ${userStats.shotsOnTarget}.`;
        evEn = `xG ${userXg.toFixed(2)} vs ${oppXg.toFixed(2)} · On target ${userStats.shotsOnTarget}.`;
        benId = 'Meningkatkan volume umpan progresif dan kehadiran di kotak penalti.';
        benEn = 'Increases progressive entries and box presence.';
        riskId = 'Sisi belakang rentan terkena serangan balik cepat lawan.';
        riskEn = 'Leaves larger space behind fullbacks for counter-attacks.';
        if (isImperfectBias) {
          biasNoteId = 'Catatan: Pelatih cenderung mengambil risiko ofensif tinggi.';
          biasNoteEn = 'Note: Influenced by an aggressive attacking bias.';
        }
        action = {
          type: 'MENTALITY',
          mentality: goalDiff < 0 ? 'Attacking' : 'Positive',
          labelId: goalDiff < 0 ? 'Ubah Mentalitas ke Menyerang' : 'Ubah Mentalitas ke Positif',
          labelEn: goalDiff < 0 ? 'Switch Mentality to Attacking' : 'Switch Mentality to Positive',
        };
      } else {
        obsId = `Efektivitas serangan baik dengan ${userGoals} gol dari xG ${userXg.toFixed(2)}.`;
        obsEn = `Attacking efficiency is strong with ${userGoals} goals from ${userXg.toFixed(2)} xG.`;
        intId = 'Transisi cepat ke lini depan terus menghasilkan ruang berbahaya.';
        intEn = 'Quick vertical transitions continue to exploit open pockets.';
        evId = `Skor ${userGoals}-${oppGoals} · Tembakan tepat ${userStats.shotsOnTarget}/${userShots}.`;
        evEn = `Score ${userGoals}-${oppGoals} · On target ${userStats.shotsOnTarget}/${userShots}.`;
        benId = 'Menjaga ketajaman lini depan tanpa merusak keseimbangan.';
        benEn = 'Preserves attacking threat without overcommitting.';
        riskId = 'Mempertahankan tempo terlalu tinggi bisa menguras stamina penyerang.';
        riskEn = 'Sustaining high sprint volume can drain forward stamina.';
        action = {
          type: 'HOLD',
          labelId: 'Pertahankan Pendekatan Serang',
          labelEn: 'Maintain Attacking Approach',
        };
      }
    }
    // --- ASSISTANT MANAGER / PERFORMANCE ANALYST PERSPECTIVE ---
    else {
      const lowPlayer = lowRatedPlayers[0];
      if (lowPlayer && canSub && minute >= 40) {
        const sub = pickBenchSubFor(lowPlayer.position);
        focusPlayerId = lowPlayer.id;
        obsId = `Performa ${lowPlayer.name} (${lowPlayer.position}) sedang menurun dengan rating ${lowPlayer.rating.toFixed(1)}.`;
        obsEn = `${lowPlayer.name} (${lowPlayer.position}) is struggling with a live rating of ${lowPlayer.rating.toFixed(1)}.`;
        intId = isImperfectBias
          ? 'Pergantian lebih cepat mungkin bisa mengubah momentum permainan meski belum tentu menjamin gol.'
          : 'Kontribusi pemain tersebut pada fase transisi kalah efektif dibanding rata-rata tim.';
        intEn = isImperfectBias
          ? 'An early change could spark momentum, though the tactical cause may be collective.'
          : 'Individual effectiveness in transitions has fallen below the team baseline.';
        evId = `Rating ${lowPlayer.rating.toFixed(1)} · Stamina ${Math.round(lowPlayer.stamina)}% · Operan ${lowPlayer.passesCompleted}/${lowPlayer.passesAttempted}.`;
        evEn = `Rating ${lowPlayer.rating.toFixed(1)} · Stamina ${Math.round(lowPlayer.stamina)}% · Passes ${lowPlayer.passesCompleted}/${lowPlayer.passesAttempted}.`;
        benId = sub
          ? `Kehadiran ${sub.name} dapat menyegarkan sektor ${lowPlayer.position}.`
          : 'Memberi kesempatan pemain cadangan menunjukkan kontribusi.';
        benEn = sub
          ? `Introducing ${sub.name} may stabilize the ${lowPlayer.position} zone.`
          : 'Gives a fresh bench option a chance to influence the match.';
        riskId = 'Jika masalah sebenarnya ada pada instruksi tim, pergantian saja belum tentu menyelesaikan masalah.';
        riskEn = 'If the issue is structural rather than individual, a sub alone may not fix it.';
        if (isImperfectBias) {
          biasNoteId = 'Catatan: Penilaian dipengaruhi kemampuan evaluasi pemain staf ini.';
          biasNoteEn = 'Note: Weighted by this staff member’s player-judging attribute.';
        }
        action = sub
          ? {
              type: 'SUB',
              outPlayerId: lowPlayer.id,
              outPlayerName: lowPlayer.name,
              inPlayerId: sub.id,
              inPlayerName: sub.name,
              labelId: `Ganti ${lowPlayer.name} → ${sub.name}`,
              labelEn: `Sub ${lowPlayer.name} → ${sub.name}`,
            }
          : {
              type: 'HOLD',
              labelId: 'Evaluasi Ulang 10 Menit Lagi',
              labelEn: 'Re-evaluate in 10 Minutes',
            };
      } else if (userPassAcc < 76 || userPoss < 45) {
        obsId = `Penguasaan bola kita di angka ${userPoss}% dengan akurasi operan ${userPassAcc}%.`;
        obsEn = `Possession sits at ${userPoss}% with ${userPassAcc}% passing accuracy.`;
        intId =
          personality.tag === 'COUNTER'
            ? 'Angka penguasaan rendah masih wajar selama serangan balik menghasilkan tembakan bersih.'
            : 'Tim kesulitan mengontrol tempo di lini tengah sehingga terlalu sering bertahan.';
        intEn =
          personality.tag === 'COUNTER'
            ? 'Lower possession is acceptable if direct counters keep producing clean chances.'
            : 'Midfield control is slipping, forcing prolonged defensive spells.';
        evId = `Operan sukses ${userStats.passesCompleted}/${userStats.passesAttempted} (${userPassAcc}%) · Corner ${userStats.corners}.`;
        evEn = `Passes ${userStats.passesCompleted}/${userStats.passesAttempted} (${userPassAcc}%) · Corners ${userStats.corners}.`;
        benId =
          personality.tag === 'PRESSING' || personality.tag === 'ATTACKING'
            ? 'Pressing lebih tinggi dapat merebut bola lebih dekat ke gawang lawan.'
            : 'Menjaga keseimbangan struktur mengurangi risiko kehilangan bola fatal.';
        benEn =
          personality.tag === 'PRESSING' || personality.tag === 'ATTACKING'
            ? 'Higher pressing can force turnovers closer to the opponent’s goal.'
            : 'Balanced spacing curbs risky midfield turnovers.';
        riskId =
          personality.tag === 'PRESSING'
            ? 'Pressing tinggi mempercepat kelelahan jika stamina di bawah 70%.'
            : 'Tempo konservatif bisa mengurangi ancaman serangan cepat.';
        riskEn =
          personality.tag === 'PRESSING'
            ? 'Higher pressing accelerates stamina drain when fatigue sets in.'
            : 'Conservative tempo may reduce counter-attacking edge.';
        action =
          personality.tag === 'PRESSING'
            ? {
                type: 'PRESSING',
                pressing: 'High',
                labelId: 'Naikkan Intensitas Pressing',
                labelEn: 'Increase Pressing Intensity',
              }
            : {
                type: 'MENTALITY',
                mentality: goalDiff > 0 ? 'Defensive' : 'Balanced',
                labelId: goalDiff > 0 ? 'Atur Mentalitas ke Bertahan' : 'Atur Mentalitas ke Seimbang',
                labelEn: goalDiff > 0 ? 'Set Mentality to Defensive' : 'Set Mentality to Balanced',
              };
      } else {
        obsId = `Struktur taktik ${userClub.tactics.formation} berjalan terkendali dengan penguasaan ${userPoss}%.`;
        obsEn = `The ${userClub.tactics.formation} shape is functioning steadily with ${userPoss}% possession.`;
        intId = `Kualitas peluang (${userXg.toFixed(2)} vs ${oppXg.toFixed(2)} xG) menunjukkan duel masih bisa ditentukan detail kecil.`;
        intEn = `Chance quality (${userXg.toFixed(2)} vs ${oppXg.toFixed(2)} xG) suggests fine margins will decide the result.`;
        evId = `Skor ${userGoals}-${oppGoals} · Akurasi operan ${userPassAcc}% · Tembakan ${userShots}-${oppShots}.`;
        evEn = `Score ${userGoals}-${oppGoals} · Pass acc ${userPassAcc}% · Shots ${userShots}-${oppShots}.`;
        benId = 'Menghindari perubahan tergesa-gesa yang dapat merusak ritme tim.';
        benEn = 'Avoids unnecessary disruption to team rhythm.';
        riskId = 'Jika lawan mengubah formasi, kita perlu merespons cepat.';
        riskEn = 'Requires quick adjustment if the opponent shifts shape.';
        action = {
          type: 'HOLD',
          labelId: 'Lanjutkan Rencana Taktik',
          labelEn: 'Stay the Course',
        };
      }
    }

    opinions.push({
      id: `${staff.id}_${timeBucket}`,
      staffId: staff.id,
      staffName: staff.name,
      role: staff.role,
      roleLabelId: roleMeta.labelId,
      roleLabelEn: roleMeta.labelEn,
      specializationId: roleMeta.specId,
      specializationEn: roleMeta.specEn,
      personality: personality.tag,
      personalityLabelId: personality.labelId,
      personalityLabelEn: personality.labelEn,
      tactical100,
      judging100,
      coaching100,
      fitness100,
      experience100,
      confidence,
      confidenceScore: confScore,
      observationId: obsId,
      observationEn: obsEn,
      interpretationId: intId,
      interpretationEn: intEn,
      evidenceId: evId,
      evidenceEn: evEn,
      benefitId: benId,
      benefitEn: benEn,
      riskId: riskId,
      riskEn: riskEn,
      biasNoteId,
      biasNoteEn,
      focusPlayerId,
      action,
    });
  }

  return opinions;
}
