import React, { useMemo, useState } from 'react';
import { Flame, Megaphone, Shield, Sparkles, X, Hand, UserCheck, AlertOctagon, HeartHandshake } from 'lucide-react';
import { Language, Player } from '../types/game';
import { ViewportModalPortal } from './FMWidgets';
import { FM_ATMOSPHERE_BANNERS, STUDIO_OVERLAY_GRADIENT } from '../data/visualAssets';

export interface TeamTalkModalProps {
  context: 'PRE_MATCH' | 'HALF_TIME';
  scoreDiff: number; // userGoals - oppGoals
  players: Player[];
  clubName: string;
  lang: Language;
  onClose: () => void;
  onApplyTalk: (payload: {
    moraleDelta: number;
    focusDelta: number;
    summaryId: string;
    summaryEn: string;
    branchLabelId?: string;
    branchLabelEn?: string;
    positiveCount?: number;
    negativeCount?: number;
  }) => void;
}

type DeliveryToneId = 'CALM' | 'ASSERTIVE' | 'AGGRESSIVE' | 'ENCOURAGING';
type BodyLanguageReaction = 'Inspired' | 'Fired Up' | 'Focused' | 'Confused' | 'Switched Off';

interface DeliveryToneOption {
  id: DeliveryToneId;
  gestureId: string;
  gestureEn: string;
  labelId: string;
  labelEn: string;
  descId: string;
  descEn: string;
  moraleMod: number;
  focusMod: number;
}

interface SpeechOption {
  id: string;
  labelId: string;
  labelEn: string;
  quoteId: string;
  quoteEn: string;
  baseMorale: number;
  baseFocus: number;
  idealScoreState: 'ANY' | 'WINNING' | 'DRAWING' | 'TRAILING';
  idealTones: DeliveryToneId[];
}

const DELIVERY_TONES: DeliveryToneOption[] = [
  {
    id: 'CALM',
    gestureId: 'Rentangkan Tangan',
    gestureEn: 'Arms Outstretched',
    labelId: 'Tenang',
    labelEn: 'Calm',
    descId: 'Menjaga fokus & ketenangan tanpa risiko panik.',
    descEn: 'Steady composure & focus with minimal backlash risk.',
    moraleMod: 2,
    focusMod: 4,
  },
  {
    id: 'ASSERTIVE',
    gestureId: 'Tangan di Pinggang',
    gestureEn: 'Hands on Hips',
    labelId: 'Tegas',
    labelEn: 'Assertive',
    descId: 'Menuntut standar tinggi & konsentrasi penuh.',
    descEn: 'Demands accountability and sharp tactical focus.',
    moraleMod: 1,
    focusMod: 7,
  },
  {
    id: 'AGGRESSIVE',
    gestureId: 'Lempar Botol Air',
    gestureEn: 'Throw Water Bottle',
    labelId: 'Agresif',
    labelEn: 'Aggressive',
    descId: 'Efektif memicu respons saat tertinggal — berisiko jika unggul.',
    descEn: 'Sparks urgency when trailing — risks backlash if winning.',
    moraleMod: -2,
    focusMod: 9,
  },
  {
    id: 'ENCOURAGING',
    gestureId: 'Tepuk Pundak',
    gestureEn: 'Encouraging',
    labelId: 'Menyemangati',
    labelEn: 'Encouraging',
    descId: 'Mengangkat kepercayaan diri dan moral ruang ganti.',
    descEn: 'Lifts dressing room belief and positive morale.',
    moraleMod: 6,
    focusMod: 2,
  },
];

const PRE_MATCH_SPEECHES: SpeechOption[] = [
  {
    id: 'pm_expect_win',
    labelId: 'Tuntut Kemenangan',
    labelEn: 'Expect a Win Today',
    quoteId: '"Tunjukkan kualitas kita sejak peluit pertama — saya berharap kemenangan hari ini!"',
    quoteEn: '"Show our quality from the opening whistle — I expect nothing less than a win today!"',
    baseMorale: 5,
    baseFocus: 6,
    idealScoreState: 'ANY',
    idealTones: ['ASSERTIVE', 'ENCOURAGING'],
  },
  {
    id: 'pm_no_pressure',
    labelId: 'Main Lepas & Nikmati',
    labelEn: 'No Pressure — Express Yourselves',
    quoteId: '"Tidak ada tekanan. Main lepas, percaya rekan setim, dan ekspresikan permainan kalian."',
    quoteEn: '"There is no pressure out there. Go enjoy your football and express yourselves."',
    baseMorale: 7,
    baseFocus: 2,
    idealScoreState: 'ANY',
    idealTones: ['CALM', 'ENCOURAGING'],
  },
  {
    id: 'pm_for_fans',
    labelId: 'Berikan Segalanya untuk Suporter',
    labelEn: 'Give the Fans Something to Cheer',
    quoteId: '"Suporter datang untuk mendukung kita. Berlari lebih keras dan menangkan setiap duel!"',
    quoteEn: '"The supporters are right behind us. Outwork them and give the fans a performance to remember!"',
    baseMorale: 6,
    baseFocus: 5,
    idealScoreState: 'ANY',
    idealTones: ['ENCOURAGING', 'ASSERTIVE'],
  },
  {
    id: 'pm_tactical_discipline',
    labelId: 'Disiplin Bentuk & Transisi',
    labelEn: 'Stick to the Tactical Plan',
    quoteId: '"Jaga jarak antarlini tetap rapat, disiplin saat transisi, dan tunggu momen menyerang."',
    quoteEn: '"Keep our tactical shape compact, stay disciplined in transitions, and pick our moments."',
    baseMorale: 3,
    baseFocus: 8,
    idealScoreState: 'ANY',
    idealTones: ['CALM', 'ASSERTIVE'],
  },
];

function getHalfTimeSpeeches(scoreDiff: number): SpeechOption[] {
  if (scoreDiff >= 2) {
    return [
      {
        id: 'ht_dont_complacent',
        labelId: 'Jangan Lengah!',
        labelEn: "Don't Get Complacent",
        quoteId: '"Babak pertama luar biasa, tapi laga belum selesai. Jaga intensitas dan jangan beri mereka celah!"',
        quoteEn: '"Superb first half, but the job is not done. Stay switched on and give them nothing!"',
        baseMorale: 4,
        baseFocus: 8,
        idealScoreState: 'WINNING',
        idealTones: ['ASSERTIVE', 'CALM'],
      },
      {
        id: 'ht_thrilled',
        labelId: 'Puji Performa Dominan',
        labelEn: 'Praise Dominant Display',
        quoteId: '"Saya sangat puas dengan cara kalian mengontrol pertandingan. Lanjutkan di babak kedua!"',
        quoteEn: '"I am delighted with how we have controlled this match. Keep it up after the break!"',
        baseMorale: 8,
        baseFocus: 3,
        idealScoreState: 'WINNING',
        idealTones: ['ENCOURAGING', 'CALM'],
      },
      {
        id: 'ht_demand_more',
        labelId: 'Tuntut Gol Tambahan',
        labelEn: 'Push for More Goals',
        quoteId: '"Kita masih bisa lebih tajam di sepertiga akhir. Tuntaskan pertandingan ini!"',
        quoteEn: '"We can be even more ruthless in the final third. Go out and kill this game off!"',
        baseMorale: 3,
        baseFocus: 6,
        idealScoreState: 'WINNING',
        idealTones: ['ASSERTIVE', 'ENCOURAGING'],
      },
    ];
  }
  if (scoreDiff === 1) {
    return [
      {
        id: 'ht_keep_going',
        labelId: 'Pertahankan Keunggulan',
        labelEn: 'Keep Concentration High',
        quoteId: '"Keunggulan satu gol sangat tipis. Fokus penuh, rapikan pertahanan, dan cari gol kedua!"',
        quoteEn: '"A one-goal lead is fragile. Stay locked in, stay organized, and hunt that second goal!"',
        baseMorale: 5,
        baseFocus: 7,
        idealScoreState: 'WINNING',
        idealTones: ['CALM', 'ASSERTIVE'],
      },
      {
        id: 'ht_praise_lead',
        labelId: 'Apresiasi Kerja Keras',
        labelEn: 'Encourage & Back the Squad',
        quoteId: '"Kerja keras kalian membuahkan hasil. Percaya diri dan tuntaskan 45 menit tersisa."',
        quoteEn: '"Your hard work has put us ahead. Keep believing and see out the second half."',
        baseMorale: 7,
        baseFocus: 4,
        idealScoreState: 'WINNING',
        idealTones: ['ENCOURAGING', 'CALM'],
      },
      {
        id: 'ht_warn_sloppy',
        labelId: 'Peringatkan Penurunan Tempo',
        labelEn: 'Demand Sharper Finishing',
        quoteId: '"Kita unggul tapi masih terlalu banyak kesalahan sendiri. Naikkan standar di babak kedua!"',
        quoteEn: '"We lead, yet we have been sloppy on the ball. Raise the level immediately!"',
        baseMorale: 1,
        baseFocus: 7,
        idealScoreState: 'WINNING',
        idealTones: ['ASSERTIVE'],
      },
    ];
  }
  if (scoreDiff === 0) {
    return [
      {
        id: 'ht_we_can_win',
        labelId: 'Laga Ini Milik Kita',
        labelEn: 'This Game Is There to Be Won',
        quoteId: '"Skor masih imbang dan kita punya kualitas untuk menang. Tunjukkan keberanian di babak kedua!"',
        quoteEn: '"It is all square and this match is ours for the taking. Go out and win it!"',
        baseMorale: 6,
        baseFocus: 6,
        idealScoreState: 'DRAWING',
        idealTones: ['ENCOURAGING', 'ASSERTIVE'],
      },
      {
        id: 'ht_sharper_plan',
        labelId: 'Sabar & Tingkatkan Akurasi',
        labelEn: 'Stay Patient & Sharper',
        quoteId: '"Tetap tenang, jaga sirkulasi bola lebih rapi, peluang emas pasti datang."',
        quoteEn: '"Stay calm, move the ball with precision, and the opening will come."',
        baseMorale: 4,
        baseFocus: 7,
        idealScoreState: 'DRAWING',
        idealTones: ['CALM', 'ASSERTIVE'],
      },
      {
        id: 'ht_not_good_enough',
        labelId: 'Tuntut Intensitas Lebih Tinggi',
        labelEn: 'Not Good Enough Yet',
        quoteId: '"Saya tahu kalian bisa jauh lebih baik dari 45 menit tadi. Naikkan tempo dan menangkan duel!"',
        quoteEn: '"I know you are far better than what you showed in that half. Up the tempo and win your duels!"',
        baseMorale: 1,
        baseFocus: 8,
        idealScoreState: 'DRAWING',
        idealTones: ['ASSERTIVE', 'AGGRESSIVE'],
      },
    ];
  }
  // Trailing (< 0)
  return [
    {
      id: 'ht_hairdryer',
      labelId: 'Bangkit Sekarang atau Kalah!',
      labelEn: 'Unacceptable — Show Some Fight!',
      quoteId: '"Performa tadi sama sekali tidak bisa diterima! Tunjukkan karakter kalian dan balikkan keadaan!"',
      quoteEn: '"That first half was nowhere near good enough! Show me some passion and turn this around!"',
      baseMorale: 2,
      baseFocus: 9,
      idealScoreState: 'TRAILING',
      idealTones: ['AGGRESSIVE', 'ASSERTIVE'],
    },
    {
      id: 'ht_rally_belief',
      labelId: 'Kita Bisa Membalikkan Skor',
      labelEn: 'Believe — We Can Turn This Around',
      quoteId: '"Masih ada 45 menit! Tetap angkat kepala, cetak satu gol cepat dan lawan akan panik."',
      quoteEn: '"There are 45 minutes left! Keep your heads up, grab an early goal, and swing the momentum."',
      baseMorale: 7,
      baseFocus: 5,
      idealScoreState: 'TRAILING',
      idealTones: ['ENCOURAGING', 'CALM'],
    },
    {
      id: 'ht_reset_tactics',
      labelId: 'Tenang & Perbaiki Bentuk Tim',
      labelEn: 'Reset & Execute the Plan',
      quoteId: '"Jangan panik. Rapatkan kembali pertahanan, perbaiki umpan, dan bangkit perlahan."',
      quoteEn: '"Do not panic. Tighten our shape, move the ball cleanly, and play our way back in."',
      baseMorale: 4,
      baseFocus: 7,
      idealScoreState: 'TRAILING',
      idealTones: ['CALM', 'ASSERTIVE'],
    },
  ];
}

function evaluatePlayerBodyLanguage(
  player: Player,
  tone: DeliveryToneOption,
  speech: SpeechOption,
  context: 'PRE_MATCH' | 'HALF_TIME',
  scoreDiff: number,
): { reaction: BodyLanguageReaction; moraleEffect: number; focusEffect: number } {
  const det = player.attributes.determination;
  const comp = player.attributes.composure;
  const morale = player.morale;

  const isAggressiveWhileWinning =
    tone.id === 'AGGRESSIVE' && (context === 'PRE_MATCH' || scoreDiff > 0);
  const isToneIdeal = speech.idealTones.includes(tone.id);

  // Backlash check: throwing water bottle while winning or pre-match confuses / switches off players
  if (isAggressiveWhileWinning) {
    if (det >= 15 && scoreDiff <= 1) {
      return { reaction: 'Focused', moraleEffect: -1, focusEffect: 3 };
    }
    return {
      reaction: comp < 11 ? 'Switched Off' : 'Confused',
      moraleEffect: -6,
      focusEffect: -4,
    };
  }

  // Aggressive when trailing: high determination players get Fired Up!
  if (tone.id === 'AGGRESSIVE' && scoreDiff < 0) {
    if (det >= 13) {
      return { reaction: 'Fired Up', moraleEffect: 6, focusEffect: 9 };
    }
    if (det >= 9) {
      return { reaction: 'Focused', moraleEffect: 2, focusEffect: 6 };
    }
    return { reaction: 'Switched Off', moraleEffect: -4, focusEffect: -2 };
  }

  // Encouraging or Ideal Calm/Assertive match
  const score =
    (isToneIdeal ? 3 : 0) +
    (det >= 14 ? 2 : det >= 10 ? 1 : 0) +
    (morale >= 72 ? 2 : morale >= 52 ? 1 : -1) +
    (tone.id === 'ENCOURAGING' ? 2 : 0);

  if (score >= 6) {
    return {
      reaction: tone.id === 'ENCOURAGING' ? 'Inspired' : 'Fired Up',
      moraleEffect: Math.round((speech.baseMorale + tone.moraleMod) * 1.15),
      focusEffect: Math.round((speech.baseFocus + tone.focusMod) * 1.1),
    };
  }
  if (score >= 3) {
    return {
      reaction: 'Focused',
      moraleEffect: speech.baseMorale + tone.moraleMod,
      focusEffect: speech.baseFocus + tone.focusMod,
    };
  }
  if (score >= 1) {
    return {
      reaction: 'Confused',
      moraleEffect: Math.max(-2, Math.round((speech.baseMorale + tone.moraleMod) * 0.25)),
      focusEffect: 1,
    };
  }
  return {
    reaction: 'Switched Off',
    moraleEffect: -3,
    focusEffect: -2,
  };
}

const REACTION_STYLE: Record<
  BodyLanguageReaction,
  { labelId: string; labelEn: string; textCls: string; borderCls: string }
> = {
  Inspired: {
    labelId: 'Terinspirasi',
    labelEn: 'Inspired',
    textCls: 'text-[#10B981]',
    borderCls: 'border-[#10B981]/45 bg-[#10B981]/10',
  },
  'Fired Up': {
    labelId: 'Berapi-api',
    labelEn: 'Fired Up',
    textCls: 'text-amber-300',
    borderCls: 'border-amber-400/45 bg-amber-500/10',
  },
  Focused: {
    labelId: 'Fokus',
    labelEn: 'Focused',
    textCls: 'text-[#38BDF8]',
    borderCls: 'border-[#38BDF8]/40 bg-[#38BDF8]/10',
  },
  Confused: {
    labelId: 'Bingung',
    labelEn: 'Confused',
    textCls: 'text-slate-300',
    borderCls: 'border-slate-700 bg-slate-800/40',
  },
  'Switched Off': {
    labelId: 'Hilang Fokus',
    labelEn: 'Switched Off',
    textCls: 'text-rose-400',
    borderCls: 'border-rose-500/45 bg-rose-500/10',
  },
};

export const TeamTalkModal: React.FC<TeamTalkModalProps> = ({
  context,
  scoreDiff,
  players,
  clubName,
  lang,
  onClose,
  onApplyTalk,
}) => {
  const speeches = useMemo(
    () => (context === 'PRE_MATCH' ? PRE_MATCH_SPEECHES : getHalfTimeSpeeches(scoreDiff)),
    [context, scoreDiff],
  );

  const defaultTone: DeliveryToneId =
    context === 'HALF_TIME' && scoreDiff < 0
      ? 'ASSERTIVE'
      : context === 'HALF_TIME' && scoreDiff > 0
      ? 'CALM'
      : 'ENCOURAGING';

  const [selectedToneId, setSelectedToneId] = useState<DeliveryToneId>(defaultTone);
  const [selectedSpeechId, setSelectedSpeechId] = useState<string>(speeches[0].id);
  const [delivered, setDelivered] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('none');

  const selectedTone =
    DELIVERY_TONES.find((t) => t.id === selectedToneId) ?? DELIVERY_TONES[0];
  const selectedSpeech =
    speeches.find((s) => s.id === selectedSpeechId) ?? speeches[0];

  const baseReactions = useMemo(
    () =>
      players.slice(0, 11).map((p) => ({
        player: p,
        ...evaluatePlayerBodyLanguage(p, selectedTone, selectedSpeech, context, scoreDiff),
      })),
    [players, selectedTone, selectedSpeech, context, scoreDiff],
  );

  const followUpBranches = useMemo(() => {
    const doubtfulCount = baseReactions.filter(
      (r) => r.reaction === 'Confused' || r.reaction === 'Switched Off',
    ).length;
    const branches: Array<{
      id: string;
      labelId: string;
      labelEn: string;
      descId: string;
      descEn: string;
      moraleBonus: number;
      focusBonus: number;
      targetPositions?: string[];
    }> = [];

    if (doubtfulCount > 0) {
      branches.push({
        id: 'reassure_doubtful',
        labelId: `Tenangkan ${doubtfulCount} Pemain Ragu`,
        labelEn: `Reassure ${doubtfulCount} Doubtful`,
        descId: 'Pulihkan moral pemain yang bingung atau kehilangan fokus.',
        descEn: 'Calms confused or switched-off players back into the plan.',
        moraleBonus: 3,
        focusBonus: 2,
      });
    }

    branches.push({
      id: 'challenge_leaders',
      labelId: 'Pimpin Bersama Pemain Senior',
      labelEn: 'Rally Senior Leaders',
      descId: 'Dorong determinasi & disiplin lini belakang/tengah.',
      descEn: 'Sharpens defensive and midfield accountability.',
      moraleBonus: 1,
      focusBonus: 4,
      targetPositions: ['CB', 'DM', 'CM', 'GK'],
    });

    branches.push({
      id: 'back_attackers',
      labelId: 'Bakar Percaya Diri Lini Depan',
      labelEn: 'Back the Attackers',
      descId: 'Beri kebebasan & keyakinan ekstra untuk penyerang.',
      descEn: 'Gives forwards extra composure and belief in front of goal.',
      moraleBonus: 3,
      focusBonus: 1,
      targetPositions: ['ST', 'LW', 'RW', 'AM'],
    });

    branches.push({
      id: 'none',
      labelId: 'Cukup (Tanpa Lanjutan)',
      labelEn: 'Finish Without Follow-Up',
      descId: 'Langsung tutup sesi ruang ganti.',
      descEn: 'End the dressing room talk as delivered.',
      moraleBonus: 0,
      focusBonus: 0,
    });

    return branches;
  }, [baseReactions]);

  const activeBranch =
    followUpBranches.find((b) => b.id === selectedBranchId) ?? followUpBranches[0];

  const reactions = useMemo(() => {
    if (!delivered || !activeBranch || activeBranch.id === 'none') return baseReactions;
    return baseReactions.map((r) => {
      if (
        activeBranch.id === 'reassure_doubtful' &&
        (r.reaction === 'Confused' || r.reaction === 'Switched Off')
      ) {
        return {
          ...r,
          reaction: 'Focused' as BodyLanguageReaction,
          moraleEffect: r.moraleEffect + 4,
          focusEffect: r.focusEffect + 3,
        };
      }
      if (activeBranch.targetPositions?.includes(r.player.position)) {
        return {
          ...r,
          reaction:
            r.reaction === 'Confused'
              ? ('Focused' as BodyLanguageReaction)
              : r.reaction === 'Focused'
              ? ('Fired Up' as BodyLanguageReaction)
              : r.reaction,
          moraleEffect: r.moraleEffect + activeBranch.moraleBonus,
          focusEffect: r.focusEffect + activeBranch.focusBonus,
        };
      }
      return r;
    });
  }, [baseReactions, delivered, activeBranch]);

  const aggregate = useMemo(() => {
    if (reactions.length === 0) return { moraleDelta: 0, focusDelta: 0, positiveCount: 0, negativeCount: 0 };
    const moraleAvg = Math.round(
      reactions.reduce((acc, r) => acc + r.moraleEffect, 0) / reactions.length,
    );
    const focusAvg = Math.round(
      reactions.reduce((acc, r) => acc + r.focusEffect, 0) / reactions.length,
    );
    const positiveCount = reactions.filter(
      (r) => r.reaction === 'Inspired' || r.reaction === 'Fired Up' || r.reaction === 'Focused',
    ).length;
    const negativeCount = reactions.filter(
      (r) => r.reaction === 'Confused' || r.reaction === 'Switched Off',
    ).length;
    return {
      moraleDelta: moraleAvg,
      focusDelta: focusAvg,
      positiveCount,
      negativeCount,
    };
  }, [reactions]);

  const scoreContextLabel =
    context === 'PRE_MATCH'
      ? lang === 'id'
        ? 'Pra-Pertandingan · Siap Kick-Off'
        : 'Pre-Match · Dressing Room'
      : scoreDiff >= 2
      ? lang === 'id'
        ? `Babak Pertama · Unggul Nyaman (+${scoreDiff})`
        : `Half-Time · Winning Comfortably (+${scoreDiff})`
      : scoreDiff === 1
      ? lang === 'id'
        ? 'Babak Pertama · Unggul Tipis (+1)'
        : 'Half-Time · Narrow Lead (+1)'
      : scoreDiff === 0
      ? lang === 'id'
        ? 'Babak Pertama · Skor Imbang'
        : 'Half-Time · All Square'
      : lang === 'id'
      ? `Babak Pertama · Tertinggal (${scoreDiff})`
      : `Half-Time · Trailing (${scoreDiff})`;

  const toneIcon = (id: DeliveryToneId) => {
    if (id === 'CALM') return <Hand className="h-3.5 w-3.5 text-[#38BDF8]" />;
    if (id === 'ASSERTIVE') return <UserCheck className="h-3.5 w-3.5 text-amber-300" />;
    if (id === 'AGGRESSIVE') return <AlertOctagon className="h-3.5 w-3.5 text-rose-400" />;
    return <HeartHandshake className="h-3.5 w-3.5 text-[#10B981]" />;
  };

  const handleConfirm = () => {
    const branchUsed = activeBranch && activeBranch.id !== 'none' ? activeBranch : null;
    const branchSuffixId = branchUsed ? ` + ${branchUsed.labelId}` : '';
    const branchSuffixEn = branchUsed ? ` + ${branchUsed.labelEn}` : '';
    onApplyTalk({
      moraleDelta: aggregate.moraleDelta,
      focusDelta: aggregate.focusDelta,
      summaryId: `[${selectedTone.labelId}] ${selectedSpeech.labelId}${branchSuffixId} (${aggregate.positiveCount}/11 respons positif)`,
      summaryEn: `[${selectedTone.labelEn}] ${selectedSpeech.labelEn}${branchSuffixEn} (${aggregate.positiveCount}/11 positive response)`,
      branchLabelId: branchUsed?.labelId,
      branchLabelEn: branchUsed?.labelEn,
      positiveCount: aggregate.positiveCount,
      negativeCount: aggregate.negativeCount,
    });
  };

  return (
    <ViewportModalPortal
      onClose={onClose}
      zIndexClass="z-[70]"
      alignClass="items-end justify-center p-0 sm:items-center sm:p-4"
      backdropClassName="bg-black/80 backdrop-blur-xs"
    >
      <div
        className="flex h-[94dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border border-slate-700/80 bg-[#0E172A] shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:max-w-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Dressing Room Backdrop */}
        <div className="relative flex shrink-0 items-center justify-between gap-2.5 overflow-hidden border-b border-slate-800 px-3 py-2.5 sm:px-5 sm:py-3.5">
          <img
            src={FM_ATMOSPHERE_BANNERS.lockerRoom}
            alt=""
            aria-hidden="true"
            loading="lazy"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: STUDIO_OVERLAY_GRADIENT }}
          />
          <div className="relative z-10 min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
              <Megaphone className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{scoreContextLabel}</span>
            </div>
            <h3 className="mt-0.5 truncate font-display text-sm font-bold text-white sm:text-lg">
              {lang === 'id' ? `Ruang Ganti ${clubName}` : `${clubName} Dressing Room Team Talk`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'id' ? 'Tutup Team Talk' : 'Close Team Talk'}
            className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#0A1222]/90 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-3 pb-6 sm:space-y-4 sm:p-5">
          {/* Step 1: Authentic FM Tonal Delivery Selector */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-display font-bold text-slate-200">
                {lang === 'id' ? '1. Gaya Penyampaian (Body Language)' : '1. Tonal Delivery (Gesture)'}
              </span>
              <span className="text-[11px] text-slate-400">
                {lang === 'id' ? selectedTone.descId : selectedTone.descEn}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DELIVERY_TONES.map((tone) => {
                const active = tone.id === selectedToneId;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    disabled={delivered}
                    onClick={() => setSelectedToneId(tone.id)}
                    className={`rounded-xl border p-2.5 text-left transition-colors disabled:opacity-60 ${
                      active
                        ? tone.id === 'AGGRESSIVE'
                          ? 'border-rose-400/70 bg-rose-500/12 text-white'
                          : 'border-[#38BDF8] bg-[#152238] text-white'
                        : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {toneIcon(tone.id)}
                      <span className="truncate">{lang === 'id' ? tone.labelId : tone.labelEn}</span>
                    </div>
                    <div className="mt-1 truncate text-[10px] text-slate-400">
                      {lang === 'id' ? tone.gestureId : tone.gestureEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Score-State Speech Selection */}
          <div>
            <div className="mb-2 text-xs font-display font-bold text-slate-200">
              {lang === 'id' ? '2. Pesan Ruang Ganti' : '2. Dressing Room Message'}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {speeches.map((sp) => {
                const active = sp.id === selectedSpeechId;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    disabled={delivered}
                    onClick={() => setSelectedSpeechId(sp.id)}
                    className={`rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${
                      active
                        ? 'border-[#10B981]/70 bg-[#152238] text-white'
                        : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-white">
                        {lang === 'id' ? sp.labelId : sp.labelEn}
                      </span>
                      {active && <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />}
                    </div>
                    <p className="mt-1 text-[11px] italic leading-relaxed text-slate-400">
                      {lang === 'id' ? sp.quoteId : sp.quoteEn}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2 Branch: Targeted Follow-Up After Initial Speech Delivery */}
          {delivered && (
            <div className="rounded-xl border border-[#38BDF8]/40 bg-[#070D1A] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-display font-bold text-[#7DD3FC]">
                  {lang === 'id'
                    ? 'Lanjutan Bercabang: Tindak Lanjut Ruang Ganti'
                    : 'Branching Follow-Up: Target a Group'}
                </span>
                <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                  {aggregate.positiveCount}/11 {lang === 'id' ? 'positif' : 'positive'} ·{' '}
                  {aggregate.negativeCount} {lang === 'id' ? 'ragu' : 'doubtful'}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {followUpBranches.map((br) => {
                  const active = activeBranch?.id === br.id;
                  return (
                    <button
                      key={br.id}
                      type="button"
                      onClick={() => setSelectedBranchId(br.id)}
                      className={`min-h-[44px] rounded-lg border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-[#10B981]/70 bg-[#10B981]/12 text-white'
                          : 'border-slate-800 bg-[#0E172A] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-bold text-white">
                        {lang === 'id' ? br.labelId : br.labelEn}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-slate-400">
                        {lang === 'id' ? br.descId : br.descEn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 3: Live Squad Body Language Reactions */}
          <div className="rounded-xl border border-slate-800 bg-[#0A1222] p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-display font-bold text-white">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                {delivered
                  ? lang === 'id'
                    ? 'Reaksi Bahasa Tubuh Skuad (Terkirim)'
                    : 'Squad Body Language Reactions (Delivered)'
                  : lang === 'id'
                  ? 'Pratinjau Reaksi Bahasa Tubuh XI'
                  : 'Expected XI Body Language Reactions'}
              </div>
              <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                <span className={aggregate.moraleDelta >= 0 ? 'text-[#10B981]' : 'text-rose-400'}>
                  {lang === 'id' ? 'Moral' : 'Morale'}{' '}
                  {aggregate.moraleDelta >= 0 ? `+${aggregate.moraleDelta}` : aggregate.moraleDelta}
                </span>
                <span className={aggregate.focusDelta >= 0 ? 'text-[#38BDF8]' : 'text-rose-400'}>
                  {lang === 'id' ? 'Kerja & Fokus' : 'Work Rate'}{' '}
                  {aggregate.focusDelta >= 0 ? `+${aggregate.focusDelta}` : aggregate.focusDelta}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-3">
              {reactions.map(({ player, reaction }) => {
                const st = REACTION_STYLE[reaction];
                return (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${st.borderCls}`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-100">{player.name}</div>
                      <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {player.position} · DET {player.attributes.determination}
                      </div>
                    </div>
                    <span className={`shrink-0 font-mono text-[10px] font-bold whitespace-nowrap ${st.textCls}`}>
                      {lang === 'id' ? st.labelId : st.labelEn}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0A1222] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Shield className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>
              {lang === 'id'
                ? `${aggregate.positiveCount}/11 pemain merespons positif · berdampak langsung ke moral & work rate laga`
                : `${aggregate.positiveCount}/11 players respond positively · directly modifies match morale & work rate`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {!delivered ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[38px] rounded-lg border border-slate-700 bg-[#0E172A] px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap"
                >
                  {lang === 'id' ? 'Lewati' : 'Skip'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const hasDoubtful = baseReactions.some(
                      (r) => r.reaction === 'Confused' || r.reaction === 'Switched Off',
                    );
                    setSelectedBranchId(hasDoubtful ? 'reassure_doubtful' : 'challenge_leaders');
                    setDelivered(true);
                  }}
                  className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-1.5 font-display text-xs font-bold text-[#04101B] hover:bg-sky-300 whitespace-nowrap"
                >
                  {lang === 'id' ? 'Sampaikan Arahan' : 'Deliver Team Talk'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleConfirm}
                className="min-h-[38px] rounded-lg bg-[#10B981] px-5 py-1.5 font-display text-xs font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
              >
                {context === 'HALF_TIME'
                  ? lang === 'id'
                    ? 'Lanjut Babak Kedua →'
                    : 'Start 2nd Half →'
                  : lang === 'id'
                  ? 'Terapkan & Kembali ke Briefing'
                  : 'Apply & Return to Briefing'}
              </button>
            )}
          </div>
        </div>
      </div>
    </ViewportModalPortal>
  );
};
