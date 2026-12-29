import {
  CareerState,
  Club,
  Language,
  OppositionInstruction,
  Player,
  PressContext,
  TacticsConfig,
} from '../types/game';
import { getStartingXI, calcLineRatings } from './preMatchBroadcast';

// ============================================================================
// 1. CLEAR TACTICAL FEEDBACK (STRENGTHS, RISKS, LANE BALANCE, IDENTITY)
// ============================================================================

export interface TacticalLaneScore {
  id: string;
  labelId: string;
  labelEn: string;
  score: number; // 0..100
  noteId: string;
  noteEn: string;
}

export interface TacticalProfileFeedback {
  identityLabelId: string;
  identityLabelEn: string;
  summaryId: string;
  summaryEn: string;
  lanes: TacticalLaneScore[];
  strengthsId: string[];
  strengthsEn: string[];
  risksId: string[];
  risksEn: string[];
}

export function buildTacticalProfileFeedback(
  club: Club,
  players: Record<string, Player>,
  overrideTactics?: TacticsConfig,
): TacticalProfileFeedback {
  const tac = overrideTactics ?? club.tactics;
  const ti = tac.teamInstructions;
  const xi = getStartingXI({ ...club, tactics: tac }, players);

  const avg = (list: Player[], fn: (p: Player) => number) =>
    list.length === 0 ? 60 : list.reduce((s, p) => s + fn(p), 0) / list.length;

  const leftSide = xi.filter((p) => p.position === 'LB' || p.position === 'LW');
  const rightSide = xi.filter((p) => p.position === 'RB' || p.position === 'RW');
  const centerSide = xi.filter(
    (p) => p.position === 'CB' || p.position === 'DM' || p.position === 'CM' || p.position === 'AM' || p.position === 'ST',
  );

  const leftScore = Math.max(
    35,
    Math.min(
      98,
      Math.round(
        avg(leftSide, (p) => p.ca) +
          (ti.attackFocus === 'Left' || ti.attackFocus === 'BothFlanks' ? 6 : 0) +
          (ti.overlapFlanks ? 4 : 0),
      ),
    ),
  );
  const centerScore = Math.max(
    35,
    Math.min(
      98,
      Math.round(
        avg(centerSide, (p) => p.ca) +
          (ti.attackFocus === 'Center' ? 6 : 0) +
          (ti.playOutFromBack ? 3 : 0),
      ),
    ),
  );
  const rightScore = Math.max(
    35,
    Math.min(
      98,
      Math.round(
        avg(rightSide, (p) => p.ca) +
          (ti.attackFocus === 'Right' || ti.attackFocus === 'BothFlanks' ? 6 : 0) +
          (ti.overlapFlanks ? 4 : 0),
      ),
    ),
  );

  const pressBonus =
    ti.pressing === 'Urgent' ? 14 : ti.pressing === 'High' ? 8 : ti.pressing === 'Low' ? -8 : 0;
  const staminaAvg = avg(xi, (p) => p.attributes.stamina); // 1-20 scale
  const paceAvg = avg(xi, (p) => p.attributes.pace); // 1-20 scale
  const passingAvg = avg(xi, (p) => p.attributes.passing); // 1-20 scale
  const pressScore = Math.max(
    30,
    Math.min(98, Math.round((staminaAvg * 0.72 + paceAvg * 0.28) * 5 + pressBonus)),
  );

  const highLine = ti.defensiveLine === 'High';
  const lowLine = ti.defensiveLine === 'Low';
  const isAttacking = ti.mentality === 'Attacking' || ti.mentality === 'Positive';
  const isDefensive = ti.mentality === 'Defensive' || ti.mentality === 'Very Defensive';

  let identityLabelId = 'Kontrol Seimbang';
  let identityLabelEn = 'Balanced Control';
  let summaryId = 'Pendekatan fleksibel yang menjaga keseimbangan antara serangan dan stabilitas belakang.';
  let summaryEn = 'Flexible setup balancing attacking intent with defensive stability.';

  if (ti.counterPress && highLine) {
    identityLabelId = 'Gegenpress Garis Tinggi';
    identityLabelEn = 'High-Line Gegenpress';
    summaryId = 'Menekan lawan di area tinggi untuk merebut bola secepat mungkin dan menyerang langsung.';
    summaryEn = 'Aggressive high pressing aimed at forcing quick turnovers near the opponent box.';
  } else if (ti.counterAttack && (lowLine || isDefensive)) {
    identityLabelId = 'Blok Rendah & Serangan Balik';
    identityLabelEn = 'Low Block Counter';
    summaryId = 'Merapatkan pertahanan sambil mengandalkan transisi cepat ke ruang kosong.';
    summaryEn = 'Compact defensive shell springing rapid vertical counters into open space.';
  } else if (ti.playOutFromBack && ti.workBallIntoBox) {
    identityLabelId = 'Penguasaan Bola Sabar';
    identityLabelEn = 'Possession Control';
    summaryId = 'Membangun serangan dari belakang dengan umpan pendek untuk membuka celah.';
    summaryEn = 'Patient build-up from the back using short passing to unlock disciplined blocks.';
  } else if (ti.directness === 'More Direct') {
    identityLabelId = 'Vertikal Cepat';
    identityLabelEn = 'Direct Vertical';
    summaryId = 'Memindahkan bola secepat mungkin ke sepertiga akhir tanpa banyak sentuhan.';
    summaryEn = 'Moves the ball rapidly into the final third with minimal sideways circulation.';
  }

  const strengthsId: string[] = [];
  const strengthsEn: string[] = [];
  const risksId: string[] = [];
  const risksEn: string[] = [];

  if (passingAvg >= 13 && ti.playOutFromBack) {
    strengthsId.push('Kualitas umpan lini belakang-tengah mendukung build-up rapi.');
    strengthsEn.push('Strong passing quality supports clean build-up from the back.');
  }
  if (ti.counterPress && staminaAvg >= 13) {
    strengthsId.push('Stamina skuad kuat untuk menjaga intensitas pressing tinggi.');
    strengthsEn.push('Squad stamina handles sustained high-intensity pressing well.');
  }
  if (Math.max(leftScore, rightScore) >= centerScore + 3) {
    const flankId = leftScore >= rightScore ? 'kiri' : 'kanan';
    const flankEn = leftScore >= rightScore ? 'left' : 'right';
    strengthsId.push(`Sisi sayap ${flankId} jadi senjata utama untuk membongkar lawan.`);
    strengthsEn.push(`Your ${flankEn} flank is your sharpest route to break opponents down.`);
  } else {
    strengthsId.push('Poros tengah solid untuk mengontrol tempo dan transisi.');
    strengthsEn.push('Strong central spine controls tempo and transitions.');
  }
  if (tac.familiarity >= 78) {
    strengthsId.push(`Pemahaman taktik tim tinggi (${Math.round(tac.familiarity)}%).`);
    strengthsEn.push(`High tactical familiarity (${Math.round(tac.familiarity)}%).`);
  }
  if (isAttacking && strengthsId.length < 3) {
    strengthsId.push('Tekanan konstan di kotak penalti menciptakan volume peluang tinggi.');
    strengthsEn.push('Sustained box presence generates a healthy volume of chances.');
  }

  // Risks
  if (highLine && avg(xi.filter((p) => p.position === 'CB'), (p) => p.attributes.pace) < 12.5) {
    risksId.push('Garis pertahanan tinggi rawan umpan terobosan karena kecepatan bek terbatas.');
    risksEn.push('High line is vulnerable to balls in behind with modest centre-back pace.');
  }
  if (ti.counterPress && ti.overlapFlanks) {
    risksId.push('Beban fisik tinggi dan ruang belakang full-back bisa terbuka saat transisi.');
    risksEn.push('Heavy stamina load and exposed flanks if possession is lost high up.');
  }
  if (tac.familiarity < 60) {
    risksId.push(`Pemahaman formasi masih rendah (${Math.round(tac.familiarity)}%) — rawan salah posisi.`);
    risksEn.push(`Low tactical familiarity (${Math.round(tac.familiarity)}%) may cause positional lapses.`);
  }
  if (ti.getStuckIn) {
    risksId.push('Teakel keras meningkatkan risiko pelanggaran berbahaya dan kartu.');
    risksEn.push('Aggressive tackling raises foul count and booking risk.');
  }
  if (risksId.length === 0) {
    risksId.push(
      isAttacking
        ? 'Tetap waspadai serangan balik cepat saat unggul skor.'
        : 'Risiko minim — pastikan cukup pemain kreatif saat tertinggal.',
    );
    risksEn.push(
      isAttacking
        ? 'Stay alert to quick transitions when protecting a lead.'
        : 'Low structural risk — ensure enough attacking thrust when chasing.',
    );
  }

  return {
    identityLabelId,
    identityLabelEn,
    summaryId,
    summaryEn,
    lanes: [
      {
        id: 'left',
        labelId: 'Sisi Kiri',
        labelEn: 'Left Flank',
        score: leftScore,
        noteId: ti.overlapFlanks ? 'Overlap aktif' : 'Standar',
        noteEn: ti.overlapFlanks ? 'Overlap on' : 'Standard',
      },
      {
        id: 'center',
        labelId: 'Tengah',
        labelEn: 'Center',
        score: centerScore,
        noteId: ti.playOutFromBack ? 'Build-up pendek' : 'Langsung',
        noteEn: ti.playOutFromBack ? 'Short build-up' : 'Direct',
      },
      {
        id: 'right',
        labelId: 'Sisi Kanan',
        labelEn: 'Right Flank',
        score: rightScore,
        noteId: ti.overlapFlanks ? 'Overlap aktif' : 'Standar',
        noteEn: ti.overlapFlanks ? 'Overlap on' : 'Standard',
      },
      {
        id: 'press',
        labelId: 'Daya Tekan',
        labelEn: 'Press Load',
        score: pressScore,
        noteId: ti.pressing,
        noteEn: ti.pressing,
      },
    ],
    strengthsId: strengthsId.slice(0, 3),
    strengthsEn: strengthsEn.slice(0, 3),
    risksId: risksId.slice(0, 3),
    risksEn: risksEn.slice(0, 3),
  };
}

// ============================================================================
// 2. OPPOSITION MATCHUP REPORT & 1-TAP COUNTER PRESET
// ============================================================================

export interface OpponentThreatCard {
  player: Player;
  threatScore: number;
  tagId: string;
  tagEn: string;
  counterLabelId: string;
  counterLabelEn: string;
  reasonId: string;
  reasonEn: string;
  instruction: OppositionInstruction;
}

export interface OppositionMatchupReport {
  userRatings: { gk: number; def: number; mid: number; att: number; ovr: number };
  oppRatings: { gk: number; def: number; mid: number; att: number; ovr: number };
  clashTitleId: string;
  clashTitleEn: string;
  clashAdviceId: string;
  clashAdviceEn: string;
  edgeVerdict: 'USER' | 'EVEN' | 'OPP';
  threats: OpponentThreatCard[];
  counterPreset: Record<string, OppositionInstruction>;
}

export function buildOppositionMatchupReport(
  userClub: Club,
  oppClub: Club,
  career: CareerState,
): OppositionMatchupReport {
  const userXI = getStartingXI(userClub, career.players);
  const oppXI = getStartingXI(oppClub, career.players);
  const userR = calcLineRatings(userXI);
  const oppR = calcLineRatings(oppXI);

  const userAvg = Math.round((userR.gk + userR.def + userR.mid + userR.att) / 4);
  const oppAvg = Math.round((oppR.gk + oppR.def + oppR.mid + oppR.att) / 4);
  const diff = userAvg - oppAvg;
  const edgeVerdict: 'USER' | 'EVEN' | 'OPP' = diff >= 3 ? 'USER' : diff <= -3 ? 'OPP' : 'EVEN';

  let clashTitleId = `${userClub.tactics.formation} vs ${oppClub.tactics.formation}`;
  let clashTitleEn = `${userClub.tactics.formation} vs ${oppClub.tactics.formation}`;
  let clashAdviceId = 'Laga berimbang — kunci duel lini tengah dan maksimalkan bola mati.';
  let clashAdviceEn = 'Even matchup — win the midfield battle and maximize set pieces.';

  if (edgeVerdict === 'USER') {
    clashAdviceId = 'Kualitas tim unggul — kontrol penguasaan bola dan tekan sejak awal untuk gol pembuka.';
    clashAdviceEn = 'Quality advantage — dictate possession early and press for the opener.';
  } else if (edgeVerdict === 'OPP') {
    clashAdviceId = 'Lawan lebih kuat di atas kertas — rapatkan jarak antar lini dan incar transisi cepat.';
    clashAdviceEn = 'Opponent stronger on paper — keep compact lines and exploit fast transitions.';
  }

  if (userR.mid >= oppR.mid + 4) {
    clashTitleId += ' • Dominasi Tengah';
    clashTitleEn += ' • Midfield Edge';
  } else if (oppR.att >= userR.def + 4) {
    clashTitleId += ' • Waspadai Lini Depan';
    clashTitleEn += ' • Threat Upfront';
  }

  // Pick top 3 opponent threats (prioritize attackers/creators with high CA + output)
  const threatCandidates = oppXI
    .filter((p) => p.position !== 'GK')
    .map((p) => {
      const output = p.seasonStats.goals * 2.5 + p.seasonStats.assists * 2;
      const isAtt = p.position === 'ST' || p.position === 'LW' || p.position === 'RW' || p.position === 'AM';
      const threatScore = Math.round(p.ca + (isAtt ? 5 : 0) + Math.min(10, output * 0.6));
      return { p, threatScore };
    })
    .sort((a, b) => b.threatScore - a.threatScore)
    .slice(0, 3);

  const counterPreset: Record<string, OppositionInstruction> = {};
  const threats: OpponentThreatCard[] = threatCandidates.map(({ p, threatScore }) => {
    const isCreator = p.position === 'AM' || p.position === 'CM' || p.position === 'DM';
    const isFinisher = p.position === 'ST';
    const instruction: OppositionInstruction = {
      playerId: p.id,
      tightMarking: isFinisher || p.position === 'LW' || p.position === 'RW',
      triggerPress: isCreator || p.position === 'LW' || p.position === 'RW',
      tackleHarder: !isCreator && p.attributes.pace >= 15,
    };
    counterPreset[p.id] = instruction;

    return {
      player: p,
      threatScore,
      tagId: isFinisher ? 'Mesin Gol' : isCreator ? 'Pengatur Irama' : 'Pelari Sayap',
      tagEn: isFinisher ? 'Goal Threat' : isCreator ? 'Playmaker' : 'Wide Threat',
      counterLabelId: instruction.tightMarking && instruction.triggerPress
        ? 'Jaga Ketat + Tekan'
        : instruction.tightMarking
        ? 'Jaga Ketat'
        : 'Tekan Saat Terima Bola',
      counterLabelEn: instruction.tightMarking && instruction.triggerPress
        ? 'Tight Mark + Press'
        : instruction.tightMarking
        ? 'Tight Marking'
        : 'Trigger Press',
      reasonId: `${p.position} • ${p.seasonStats.goals}G/${p.seasonStats.assists}A musim ini — batasi ruang gerak utamanya.`,
      reasonEn: `${p.position} • ${p.seasonStats.goals}G/${p.seasonStats.assists}A this season — restrict time and space.`,
      instruction,
    };
  });

  return {
    userRatings: { ...userR, ovr: userAvg },
    oppRatings: { ...oppR, ovr: oppAvg },
    clashTitleId,
    clashTitleEn,
    clashAdviceId,
    clashAdviceEn,
    edgeVerdict,
    threats,
    counterPreset,
  };
}

// ============================================================================
// 3. CONTEXTUAL FAN & MEDIA REACTION STORYLINES (PRESS CONFERENCE)
// ============================================================================

export interface FanReactionStoryline {
  moodLabelId: string;
  moodLabelEn: string;
  moodBadgeClass: string;
  headlineId: string;
  headlineEn: string;
  fanTweets: Array<{ handle: string; textId: string; textEn: string; tone: 'POS' | 'NEU' | 'NEG' }>;
}

export function buildContextualFanReaction(params: {
  clubName: string;
  context: PressContext;
  moraleDelta: number;
  boardDelta: number;
  rivalPressure: number;
  delegated?: boolean;
}): FanReactionStoryline {
  const { clubName, context, moraleDelta, boardDelta, rivalPressure, delegated } = params;
  const score = moraleDelta + boardDelta + (rivalPressure > 0 ? 2 : 0);

  const mood =
    delegated
      ? {
          id: 'Netral (Asisten)',
          en: 'Measured (Assistant)',
          cls: 'border-slate-600 bg-slate-800 text-slate-300',
        }
      : score >= 5
      ? {
          id: 'Antusias Tinggi',
          en: 'Supporters Fired Up',
          cls: 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300',
        }
      : score >= 1
      ? {
          id: 'Respons Positif',
          en: 'Positive Buzz',
          cls: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
        }
      : {
          id: 'Publik Waspada',
          en: 'Fans Skeptical',
          cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
        };

  const slug = clubName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'club';

  const contextHookId =
    context === 'DERBY'
      ? 'menjelang laga derby panas'
      : context === 'TRANSFER_SAGA'
      ? 'soal rumor bursa transfer'
      : context === 'CRISIS_OR_STREAK'
      ? 'di tengah sorotan tren performa tim'
      : context === 'POST_MATCH'
      ? 'usai pertandingan'
      : 'menjelang laga penting';
  const contextHookEn =
    context === 'DERBY'
      ? 'ahead of the heated derby'
      : context === 'TRANSFER_SAGA'
      ? 'on the latest transfer rumors'
      : context === 'CRISIS_OR_STREAK'
      ? 'amid intense scrutiny over team form'
      : context === 'POST_MATCH'
      ? 'after the final whistle'
      : 'ahead of the upcoming fixture';

  const headlineId = delegated
    ? `Asisten manajer ${clubName} tampil aman dan meredam spekulasi ${contextHookId}.`
    : rivalPressure > 0
    ? `Pernyataan berani pelatih ${clubName} memanaskan tensi ${contextHookId}!`
    : score >= 3
    ? `Pesan optimistis ${clubName} menuai dukungan luas dari suporter ${contextHookId}.`
    : `Suporter ${clubName} menuntut bukti nyata di lapangan ${contextHookId}.`;

  const headlineEn = delegated
    ? `${clubName}'s assistant kept things calm and deflected speculation ${contextHookEn}.`
    : rivalPressure > 0
    ? `${clubName}'s boss turned up the heat with bold mind games ${contextHookEn}!`
    : score >= 3
    ? `${clubName}'s upbeat tone wins over supporters ${contextHookEn}.`
    : `${clubName} fans demand answers on the pitch ${contextHookEn}.`;

  const fanTweets: FanReactionStoryline['fanTweets'] = [
    {
      handle: `@${slug}_ultras`,
      textId:
        rivalPressure > 0
          ? 'Mental juara! Biar lawan kepanasan sebelum kick-off!'
          : score >= 3
          ? 'Ini baru komunikasi kelas atas. Skuad makin kompak!'
          : 'Oke dengar jawabannya, sekarang buktikan 90 menit penuh.',
      textEn:
        rivalPressure > 0
          ? 'Love the confidence! Let them feel the pressure before kick-off!'
          : score >= 3
          ? 'Spot-on message. Squad unity feels stronger than ever!'
          : 'Fair words, now show us the response over 90 minutes.',
      tone: score >= 2 || rivalPressure > 0 ? 'POS' : 'NEU',
    },
    {
      handle: `@taktik_${slug}`,
      textId: delegated
        ? 'Cukup bijak kirim asisten, fokus penuh ke sesi latihan tim.'
        : boardDelta < 0
        ? 'Hati-hati bicara di media, dewan klub pasti memantau ketat.'
        : 'Dewan dan suporter kelihatannya satu suara dengan arah tim sekarang.',
      textEn: delegated
        ? 'Smart move sending the assistant and keeping focus on training.'
        : boardDelta < 0
        ? 'Bold line — boardroom will definitely be keeping an eye on this.'
        : 'Board and supporters seem fully aligned behind the manager.',
      tone: boardDelta < 0 ? 'NEG' : 'NEU',
    },
  ];

  return {
    moodLabelId: mood.id,
    moodLabelEn: mood.en,
    moodBadgeClass: mood.cls,
    headlineId,
    headlineEn,
    fanTweets,
  };
}

export function getEdgeBadgeMeta(edge: 'USER' | 'EVEN' | 'OPP', lang: Language) {
  if (edge === 'USER') {
    return {
      label: lang === 'id' ? 'Unggul' : 'Advantage',
      cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    };
  }
  if (edge === 'OPP') {
    return {
      label: lang === 'id' ? 'Waspada' : 'Underdog',
      cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
    };
  }
  return {
    label: lang === 'id' ? 'Seimbang' : 'Even',
    cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  };
}
