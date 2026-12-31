import type {
  Club,
  FormationId,
  MatchEvent,
  MatchMomentumBin,
  MatchRecord,
  MatchTacticalShiftMeta,
  Mentality,
  Player,
} from '../../types/game';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

// ============================================================================
// Consolidated from matchTimelineEngine.ts
// ============================================================================

export type TimelineCategory = 'GOAL' | 'CARD' | 'SUB' | 'TACTIC' | 'VAR_PEN' | 'INJURY' | 'PHASE' | 'CHANCE';

export interface TacticalImpactDelta {
  preMomentum: number; // average pressure for shifting side in [m-10..m]
  postMomentum: number; // average pressure for shifting side in [m..m+10]
  momentumDelta: number; // post - pre
  preXg: number; // xG created in [m-10..m]
  postXg: number; // xG created in [m..m+10]
  xgDelta: number; // post - pre
  postOpponentXg: number; // opponent xG conceded in [m..m+10]
}

export interface ChronologicalTimelineItem {
  id: string;
  minute: number;
  category: TimelineCategory;
  rawType: MatchEvent['type'];
  side: 'home' | 'away' | 'neutral';
  clubId?: string;
  playerId?: string;
  playerName?: string;
  assistPlayerName?: string;
  titleId: string;
  titleEn: string;
  detailId: string;
  detailEn: string;
  scoreAfterHome: number;
  scoreAfterAway: number;
  isKeyEvent: boolean;
  tacticalShift?: MatchTacticalShiftMeta;
  impactDelta?: TacticalImpactDelta;
}

export interface ClubTacticalPosture {
  formation: FormationId;
  mentality: Mentality;
  mode: 'BASE' | 'CHASE' | 'PROTECT' | 'CUSTOM';
  lastShiftMinute: number;
  lastShiftLabelId: string;
  lastShiftLabelEn: string;
}

export interface TimelineStateAtMinute {
  minute: number;
  homeGoals: number;
  awayGoals: number;
  homeXg: number;
  awayXg: number;
  homeShots: number;
  awayShots: number;
  homeOnTarget: number;
  awayOnTarget: number;
  homeMomentum: number;
  awayMomentum: number;
  homePosture: ClubTacticalPosture;
  awayPosture: ClubTacticalPosture;
  activeEvent: ChronologicalTimelineItem | null;
  latestTacticalShift: ChronologicalTimelineItem | null;
  eventsUpToMinute: ChronologicalTimelineItem[];
}



function detectLegacyTacticalShift(ev: MatchEvent): {
  isShift: boolean;
  mode: 'CHASE' | 'PROTECT' | 'BASE' | 'CUSTOM';
  source: MatchTacticalShiftMeta['source'];
} {
  if (ev.tacticalShift) {
    return {
      isShift: true,
      mode: ev.tacticalShift.mode ?? 'CUSTOM',
      source: ev.tacticalShift.source,
    };
  }
  const combined = `${ev.textId} ${ev.textEn}`.toLowerCase();
  if (ev.type === 'Tactic') {
    if (combined.includes('all-out') || combined.includes('menyerang') || combined.includes('attacking') || combined.includes('mengejar')) {
      return { isShift: true, mode: 'CHASE', source: 'AI_MANAGER' };
    }
    if (combined.includes('parkir') || combined.includes('cautious') || combined.includes('bertahan') || combined.includes('mengunci')) {
      return { isShift: true, mode: 'PROTECT', source: 'AI_MANAGER' };
    }
    if (combined.includes('instruksi') || combined.includes('touchline') || combined.includes('shout')) {
      return { isShift: true, mode: 'CUSTOM', source: 'SHOUT' };
    }
    if (combined.includes('ruang ganti') || combined.includes('team talk')) {
      return { isShift: true, mode: 'CUSTOM', source: 'TEAM_TALK' };
    }
    return { isShift: true, mode: 'CUSTOM', source: 'USER_TACTICS' };
  }
  // Legacy match2DEngine logged AI tactical shifts as type === 'Sub'
  if (
    ev.type === 'Sub' &&
    (combined.includes('perubahan taktik') ||
      combined.includes('tactical shift') ||
      combined.includes('all-out attack') ||
      combined.includes('menyerang total') ||
      combined.includes('parkir bus') ||
      combined.includes('mengunci kemenangan') ||
      combined.includes('protect the lead'))
  ) {
    const mode =
      combined.includes('all-out') || combined.includes('menyerang') || combined.includes('mengejar')
        ? 'CHASE'
        : combined.includes('parkir') || combined.includes('mengunci') || combined.includes('protect')
        ? 'PROTECT'
        : 'CUSTOM';
    return { isShift: true, mode, source: 'AI_MANAGER' };
  }
  return { isShift: false, mode: 'BASE', source: 'AI_MANAGER' };
}

function classifyEventCategory(ev: MatchEvent, isLegacyShift: boolean): TimelineCategory {
  if (isLegacyShift || ev.type === 'Tactic') return 'TACTIC';
  switch (ev.type) {
    case 'Goal':
      return 'GOAL';
    case 'YellowCard':
    case 'RedCard':
      return 'CARD';
    case 'Sub':
      return 'SUB';
    case 'VAR':
    case 'Penalty':
      return 'VAR_PEN';
    case 'Injury':
      return 'INJURY';
    case 'KickOff':
    case 'HalfTime':
    case 'FullTime':
      return 'PHASE';
    default:
      return 'CHANCE';
  }
}

function getMomentumBins(match: MatchRecord): MatchMomentumBin[] {
  if (match.momentumBins && match.momentumBins.length > 0) {
    return match.momentumBins;
  }
  // Synthesize 18 five-minute bins from shots & events if missing
  const bins: MatchMomentumBin[] = [];
  for (let m = 5; m <= 90; m += 5) {
    const start = m - 5;
    let homeP = 42 + Math.round((match.homeStats.possession - 50) * 0.45);
    let awayP = 42 + Math.round((match.awayStats.possession - 50) * 0.45);
    match.shots
      .filter((s) => s.minute > start && s.minute <= m)
      .forEach((s) => {
        const boost = s.outcome === 'Goal' ? 28 : s.outcome === 'Saved' ? 16 : 10;
        if (s.clubId === match.homeClubId) homeP += boost;
        else awayP += boost;
      });
    match.events
      .filter((e) => e.minute > start && e.minute <= m)
      .forEach((e) => {
        if (e.type === 'Goal') {
          if (e.clubId === match.homeClubId) homeP += 18;
          else if (e.clubId === match.awayClubId) awayP += 18;
        } else if (e.type === 'RedCard') {
          if (e.clubId === match.homeClubId) awayP += 16;
          else if (e.clubId === match.awayClubId) homeP += 16;
        }
      });
    bins.push({
      minute: m,
      homePressure: clamp(Math.round(homeP), 15, 96),
      awayPressure: clamp(Math.round(awayP), 15, 96),
    });
  }
  return bins;
}

export function computeTacticalImpactDelta(
  minute: number,
  side: 'home' | 'away',
  match: MatchRecord,
): TacticalImpactDelta {
  const bins = getMomentumBins(match);
  const preBins = bins.filter((b) => b.minute >= Math.max(5, minute - 10) && b.minute <= Math.max(5, minute));
  const postBins = bins.filter((b) => b.minute > minute && b.minute <= Math.min(95, minute + 15));

  const avgSide = (arr: MatchMomentumBin[]) => {
    if (arr.length === 0) return 45;
    const sum = arr.reduce((acc, b) => acc + (side === 'home' ? b.homePressure : b.awayPressure), 0);
    return Math.round(sum / arr.length);
  };

  const preMomentum = avgSide(preBins);
  const postMomentum = avgSide(postBins.length > 0 ? postBins : preBins);

  const sideClubId = side === 'home' ? match.homeClubId : match.awayClubId;
  const oppClubId = side === 'home' ? match.awayClubId : match.homeClubId;

  const preXg = match.shots
    .filter((s) => s.clubId === sideClubId && s.minute >= Math.max(0, minute - 10) && s.minute <= minute)
    .reduce((acc, s) => acc + s.xG, 0);
  const postXg = match.shots
    .filter((s) => s.clubId === sideClubId && s.minute > minute && s.minute <= Math.min(98, minute + 15))
    .reduce((acc, s) => acc + s.xG, 0);
  const postOpponentXg = match.shots
    .filter((s) => s.clubId === oppClubId && s.minute > minute && s.minute <= Math.min(98, minute + 15))
    .reduce((acc, s) => acc + s.xG, 0);

  return {
    preMomentum,
    postMomentum,
    momentumDelta: postMomentum - preMomentum,
    preXg: Number(preXg.toFixed(2)),
    postXg: Number(postXg.toFixed(2)),
    xgDelta: Number((postXg - preXg).toFixed(2)),
    postOpponentXg: Number(postOpponentXg.toFixed(2)),
  };
}

function inferMentalityFromMode(mode: 'BASE' | 'CHASE' | 'PROTECT' | 'CUSTOM', club?: Club): Mentality {
  if (mode === 'CHASE') return 'Attacking';
  if (mode === 'PROTECT') return 'Defensive';
  return club?.tactics.teamInstructions.mentality ?? 'Balanced';
}

export function buildChronologicalMatchTimeline(
  match: MatchRecord,
  homeClub?: Club,
  awayClub?: Club,
  players?: Record<string, Player>,
): ChronologicalTimelineItem[] {
  const homeName = homeClub?.shortName ?? homeClub?.name ?? 'Home';
  const awayName = awayClub?.shortName ?? awayClub?.name ?? 'Away';

  const ratingNameMap = new Map<string, string>();
  match.playerRatings.forEach((r) => ratingNameMap.set(r.playerId, r.name));
  const resolvePlayerName = (pid?: string) => {
    if (!pid) return undefined;
    return players?.[pid]?.name ?? ratingNameMap.get(pid);
  };

  // Deduplicate and sort base events chronologically
  const rawEvents = [...(match.events ?? [])].sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    const rank = (t: MatchEvent['type']) =>
      t === 'KickOff' ? 0 : t === 'HalfTime' ? 1 : t === 'FullTime' ? 99 : t === 'Goal' ? 2 : t === 'Tactic' ? 3 : 4;
    return rank(a.type) - rank(b.type);
  });

  // Ensure KickOff, HalfTime, FullTime anchor milestones exist
  const hasKO = rawEvents.some((e) => e.type === 'KickOff');
  const hasHT = rawEvents.some((e) => e.type === 'HalfTime');
  const hasFT = rawEvents.some((e) => e.type === 'FullTime');

  const workingEvents: MatchEvent[] = [...rawEvents];
  if (!hasKO) {
    workingEvents.unshift({
      id: `tl_ko_${match.id}`,
      minute: 0,
      type: 'KickOff',
      textId: `Kick-off: ${homeName} (${match.homeFormation}) vs ${awayName} (${match.awayFormation})`,
      textEn: `Kick-off: ${homeName} (${match.homeFormation}) vs ${awayName} (${match.awayFormation})`,
    });
  }
  if (!hasHT) {
    workingEvents.push({
      id: `tl_ht_${match.id}`,
      minute: 45,
      type: 'HalfTime',
      textId: 'Turun minum — jeda evaluasi taktik kedua pelatih.',
      textEn: 'Half-time — both coaching benches review first-half metrics.',
    });
  }
  if (!hasFT) {
    workingEvents.push({
      id: `tl_ft_${match.id}`,
      minute: 90,
      type: 'FullTime',
      textId: `Peluit akhir: ${homeName} ${match.homeGoals} - ${match.awayGoals} ${awayName}.`,
      textEn: `Full-time whistle: ${homeName} ${match.homeGoals} - ${match.awayGoals} ${awayName}.`,
    });
  }

  // Re-sort after adding phase anchors
  workingEvents.sort((a, b) => {
    if (a.minute !== b.minute) return a.minute - b.minute;
    const order = (t: MatchEvent['type']) =>
      t === 'KickOff' ? 0 : t === 'HalfTime' ? 50 : t === 'FullTime' ? 99 : 20;
    return order(a.type) - order(b.type);
  });

  // Convert raw events into normalized timeline items with running score
  let runningHome = 0;
  let runningAway = 0;
  const items: ChronologicalTimelineItem[] = [];

  for (const ev of workingEvents) {
    const side: 'home' | 'away' | 'neutral' =
      ev.clubId === match.homeClubId ? 'home' : ev.clubId === match.awayClubId ? 'away' : 'neutral';

    if (ev.type === 'Goal') {
      if (side === 'home') runningHome += 1;
      else if (side === 'away') runningAway += 1;
    }

    const legacyShift = detectLegacyTacticalShift(ev);
    const category = classifyEventCategory(ev, legacyShift.isShift);

    // Filter noisy non-key chances if timeline is very dense (keep saves/chances only if notable, or always keep key categories)
    if (category === 'CHANCE' && ev.type !== 'Save' && workingEvents.length > 32) {
      continue;
    }

    let tacticalShift = ev.tacticalShift;
    if (category === 'TACTIC' && !tacticalShift && side !== 'neutral') {
      const club = side === 'home' ? homeClub : awayClub;
      const clubLabel = side === 'home' ? homeName : awayName;
      const baseFormation = side === 'home' ? match.homeFormation : match.awayFormation;
      const toMentality = inferMentalityFromMode(legacyShift.mode, club);
      const triggerId =
        legacyShift.mode === 'CHASE'
          ? `Tertinggal di menit ${ev.minute}' — menaikkan garis tekan`
          : legacyShift.mode === 'PROTECT'
          ? `Unggul di menit ${ev.minute}' — merapatkan blok pertahanan`
          : `Penyesuaian ritme & struktur taktik di menit ${ev.minute}'`;
      const triggerEn =
        legacyShift.mode === 'CHASE'
          ? `Trailing at ${ev.minute}' — pushing defensive line & tempo higher`
          : legacyShift.mode === 'PROTECT'
          ? `Leading at ${ev.minute}' — compressing defensive block to protect lead`
          : `Mid-match tactical & tempo adjustment at ${ev.minute}'`;

      const rationaleId =
        legacyShift.mode === 'CHASE'
          ? `${clubLabel} beralih ke mentalitas Menyerang untuk membanjiri kotak penalti lawan dan merebut bola lebih tinggi.`
          : legacyShift.mode === 'PROTECT'
          ? `${clubLabel} menurunkan garis pertahanan dan memperlambat tempo agar ruang antar lini tertutup rapat.`
          : `${clubLabel} mengubah instruksi pinggir lapangan guna merespons pola penguasaan bola lawan.`;
      const rationaleEn =
        legacyShift.mode === 'CHASE'
          ? `${clubLabel} switched to Attacking mentality to overload the final third and press higher up the pitch.`
          : legacyShift.mode === 'PROTECT'
          ? `${clubLabel} dropped into a compact Cautious block to starve central lanes and manage transitions.`
          : `${clubLabel} applied touchline tactical adjustments to counter the opponent's midfield buildup.`;

      tacticalShift = {
        source: legacyShift.source,
        clubId: ev.clubId ?? (side === 'home' ? match.homeClubId : match.awayClubId),
        side,
        mode: legacyShift.mode,
        fromFormation: baseFormation,
        toFormation: baseFormation,
        fromMentality: club?.tactics.teamInstructions.mentality ?? 'Balanced',
        toMentality,
        triggerId,
        triggerEn,
        rationaleId,
        rationaleEn,
      };
    }

    const playerName = resolvePlayerName(ev.playerId);
    const assistPlayerName = resolvePlayerName(ev.assistPlayerId);
    const clubLabel = side === 'home' ? homeName : side === 'away' ? awayName : '';

    let titleId = ev.textId;
    let titleEn = ev.textEn;
    if (category === 'GOAL') {
      titleId = `GOL! ${playerName ?? clubLabel} (${runningHome}-${runningAway})`;
      titleEn = `GOAL! ${playerName ?? clubLabel} (${runningHome}-${runningAway})`;
    } else if (category === 'CARD') {
      titleId = `${ev.type === 'RedCard' ? 'Kartu Merah' : 'Kartu Kuning'} — ${playerName ?? clubLabel}`;
      titleEn = `${ev.type === 'RedCard' ? 'Red Card' : 'Yellow Card'} — ${playerName ?? clubLabel}`;
    } else if (category === 'SUB') {
      titleId = `Pergantian Pemain · ${clubLabel}`;
      titleEn = `Substitution · ${clubLabel}`;
    } else if (category === 'TACTIC') {
      titleId = `Pergeseran Taktik · ${clubLabel}`;
      titleEn = `Tactical Shift · ${clubLabel}`;
    } else if (category === 'VAR_PEN') {
      titleId = ev.type === 'VAR' ? `Tinjauan VAR · ${clubLabel || 'Laga'}` : `Penalti · ${clubLabel}`;
      titleEn = ev.type === 'VAR' ? `VAR Review · ${clubLabel || 'Match'}` : `Penalty · ${clubLabel}`;
    } else if (category === 'INJURY') {
      titleId = `Cedera · ${playerName ?? clubLabel}`;
      titleEn = `Injury · ${playerName ?? clubLabel}`;
    } else if (category === 'PHASE') {
      titleId = ev.type === 'KickOff' ? 'Kick-Off Babak 1' : ev.type === 'HalfTime' ? 'Turun Minum (HT)' : 'Peluit Akhir (FT)';
      titleEn = ev.type === 'KickOff' ? 'Kick-Off 1st Half' : ev.type === 'HalfTime' ? 'Half-Time (HT)' : 'Full-Time (FT)';
    }

    const impactDelta =
      category === 'TACTIC' && side !== 'neutral'
        ? computeTacticalImpactDelta(ev.minute, side, match)
        : undefined;

    items.push({
      id: ev.id,
      minute: clamp(ev.minute, 0, 96),
      category,
      rawType: ev.type,
      side,
      clubId: ev.clubId,
      playerId: ev.playerId,
      playerName,
      assistPlayerName,
      titleId,
      titleEn,
      detailId: ev.textId,
      detailEn: ev.textEn,
      scoreAfterHome: runningHome,
      scoreAfterAway: runningAway,
      isKeyEvent: category !== 'CHANCE',
      tacticalShift,
      impactDelta,
    });
  }

  // Synthesize deterministic AI tactical shift turning points for legacy matches that have < 2 tactical shifts
  const existingTactics = items.filter((it) => it.category === 'TACTIC');
  if (existingTactics.length < 2) {
    const synthesized: ChronologicalTimelineItem[] = [];
    const bins = getMomentumBins(match);

    // 1. Check for major momentum swing (>22 pt shift between consecutive 5-min windows) or 2nd-half game-state shift
    let peakSwingBin: { minute: number; side: 'home' | 'away'; swing: number } | null = null;
    for (let i = 1; i < bins.length; i++) {
      const prevNet = bins[i - 1].homePressure - bins[i - 1].awayPressure;
      const curNet = bins[i].homePressure - bins[i].awayPressure;
      const diff = curNet - prevNet;
      if (Math.abs(diff) >= 20 && (!peakSwingBin || Math.abs(diff) > peakSwingBin.swing)) {
        peakSwingBin = {
          minute: bins[i].minute,
          side: diff > 0 ? 'home' : 'away',
          swing: Math.abs(diff),
        };
      }
    }

    const scoreAtMinute = (m: number) => {
      let h = 0;
      let a = 0;
      items.forEach((it) => {
        if (it.minute <= m && it.category === 'GOAL') {
          h = it.scoreAfterHome;
          a = it.scoreAfterAway;
        }
      });
      return { h, a };
    };

    // Synthesize 65' tactical inflection based on game state if no tactic event near 60-78'
    const hasLateTactic = existingTactics.some((t) => t.minute >= 58 && t.minute <= 82);
    if (!hasLateTactic) {
      const targetMin = 66;
      const sc = scoreAtMinute(targetMin);
      const trailingSide: 'home' | 'away' =
        sc.h < sc.a ? 'home' : sc.a < sc.h ? 'away' : match.awayStats.possession < 48 ? 'away' : 'home';
      const isTrailing = (trailingSide === 'home' && sc.h < sc.a) || (trailingSide === 'away' && sc.a < sc.h);
      const mode: 'CHASE' | 'PROTECT' | 'CUSTOM' = isTrailing ? 'CHASE' : sc.h !== sc.a ? 'PROTECT' : 'CUSTOM';
      const sideClubId = trailingSide === 'home' ? match.homeClubId : match.awayClubId;
      const sideName = trailingSide === 'home' ? homeName : awayName;
      const form = trailingSide === 'home' ? match.homeFormation : match.awayFormation;

      const meta: MatchTacticalShiftMeta = {
        source: 'SYNTHESIZED',
        clubId: sideClubId,
        side: trailingSide,
        mode,
        fromFormation: form,
        toFormation: form,
        fromMentality: 'Balanced',
        toMentality: mode === 'CHASE' ? 'Attacking' : mode === 'PROTECT' ? 'Defensive' : 'Positive',
        triggerId: isTrailing
          ? `Tertinggal ${sc.h}-${sc.a} memasuki fase akhir babak kedua`
          : `Evaluasi momentum AI pada menit ${targetMin}' (skor ${sc.h}-${sc.a})`,
        triggerEn: isTrailing
          ? `Trailing ${sc.h}-${sc.a} entering the final third of the second half`
          : `AI momentum phase inflection at ${targetMin}' (score ${sc.h}-${sc.a})`,
        rationaleId: isTrailing
          ? `${sideName} menaikkan tempo umpan vertikal dan mendorong full-back lebih tinggi untuk memecah blok lawan.`
          : `${sideName} menyesuaikan tinggi garis pressing guna mengamankan transisi di lini tengah.`,
        rationaleEn: isTrailing
          ? `${sideName} increased vertical passing tempo and pushed full-backs higher to overload the box.`
          : `${sideName} recalibrated pressing height to stabilize central transitions and control space.`,
      };

      synthesized.push({
        id: `tl_syn_late_${match.id}`,
        minute: targetMin,
        category: 'TACTIC',
        rawType: 'Tactic',
        side: trailingSide,
        clubId: sideClubId,
        titleId: `Adaptasi Taktik AI · ${sideName}`,
        titleEn: `AI Tactical Adaptation · ${sideName}`,
        detailId: meta.rationaleId,
        detailEn: meta.rationaleEn,
        scoreAfterHome: sc.h,
        scoreAfterAway: sc.a,
        isKeyEvent: true,
        tacticalShift: meta,
        impactDelta: computeTacticalImpactDelta(targetMin, trailingSide, match),
      });
    }

    if (peakSwingBin && !existingTactics.some((t) => Math.abs(t.minute - peakSwingBin!.minute) <= 8)) {
      const m = clamp(peakSwingBin.minute - 3, 15, 84);
      const sc = scoreAtMinute(m);
      const side = peakSwingBin.side;
      const sideClubId = side === 'home' ? match.homeClubId : match.awayClubId;
      const sideName = side === 'home' ? homeName : awayName;
      const form = side === 'home' ? match.homeFormation : match.awayFormation;

      const meta: MatchTacticalShiftMeta = {
        source: 'SYNTHESIZED',
        clubId: sideClubId,
        side,
        mode: 'CUSTOM',
        fromFormation: form,
        toFormation: form,
        fromMentality: 'Balanced',
        toMentality: 'Positive',
        triggerId: `Lonjakan momentum +${peakSwingBin.swing} poin terdeteksi mesin AI`,
        triggerEn: `AI engine detected a +${peakSwingBin.swing} pt momentum surge`,
        rationaleId: `${sideName} memperketat counter-press di sepertiga tengah sehingga memaksa turnover cepat dan dominasi wilayah.`,
        rationaleEn: `${sideName} tightened middle-third counter-pressing, forcing rapid turnovers and territorial control.`,
      };

      synthesized.push({
        id: `tl_syn_swing_${match.id}_${m}`,
        minute: m,
        category: 'TACTIC',
        rawType: 'Tactic',
        side,
        clubId: sideClubId,
        titleId: `Titik Balik Momentum · ${sideName}`,
        titleEn: `Momentum Inflection · ${sideName}`,
        detailId: meta.rationaleId,
        detailEn: meta.rationaleEn,
        scoreAfterHome: sc.h,
        scoreAfterAway: sc.a,
        isKeyEvent: true,
        tacticalShift: meta,
        impactDelta: computeTacticalImpactDelta(m, side, match),
      });
    }

    items.push(...synthesized);
    items.sort((a, b) => a.minute - b.minute);
  }

  return items;
}

export function computeTimelineStateAtMinute(
  minute: number,
  timeline: ChronologicalTimelineItem[],
  match: MatchRecord,
  homeClub?: Club,
  awayClub?: Club,
): TimelineStateAtMinute {
  const m = clamp(minute, 0, 95);
  const eventsUpToMinute = timeline.filter((it) => it.minute <= m);

  // Score up to minute m
  let homeGoals = 0;
  let awayGoals = 0;
  eventsUpToMinute.forEach((it) => {
    if (it.category === 'GOAL') {
      homeGoals = it.scoreAfterHome;
      awayGoals = it.scoreAfterAway;
    }
  });
  // At FT (>= 90), align strictly with final matchRecord goals in case of missing goal events
  if (m >= 90) {
    homeGoals = match.homeGoals;
    awayGoals = match.awayGoals;
  }

  // Shots & xG up to minute m
  const homeShotsArr = match.shots.filter((s) => s.clubId === match.homeClubId && s.minute <= m);
  const awayShotsArr = match.shots.filter((s) => s.clubId === match.awayClubId && s.minute <= m);
  const homeXg = Number(homeShotsArr.reduce((acc, s) => acc + s.xG, 0).toFixed(2));
  const awayXg = Number(awayShotsArr.reduce((acc, s) => acc + s.xG, 0).toFixed(2));
  const homeOnTarget = homeShotsArr.filter((s) => s.outcome === 'Goal' || s.outcome === 'Saved').length;
  const awayOnTarget = awayShotsArr.filter((s) => s.outcome === 'Goal' || s.outcome === 'Saved').length;

  // Momentum at minute m
  const bins = getMomentumBins(match);
  const activeBin = bins.find((b) => m <= b.minute) ?? bins[bins.length - 1];
  const homeMomentum = activeBin?.homePressure ?? 50;
  const awayMomentum = activeBin?.awayPressure ?? 50;

  // Track Home & Away tactical postures up to minute m
  const homePosture: ClubTacticalPosture = {
    formation: match.homeFormation,
    mentality: homeClub?.tactics.teamInstructions.mentality ?? 'Balanced',
    mode: 'BASE',
    lastShiftMinute: 0,
    lastShiftLabelId: 'Rencana awal kick-off',
    lastShiftLabelEn: 'Initial kick-off gameplan',
  };
  const awayPosture: ClubTacticalPosture = {
    formation: match.awayFormation,
    mentality: awayClub?.tactics.teamInstructions.mentality ?? 'Balanced',
    mode: 'BASE',
    lastShiftMinute: 0,
    lastShiftLabelId: 'Rencana awal kick-off',
    lastShiftLabelEn: 'Initial kick-off gameplan',
  };

  let latestTacticalShift: ChronologicalTimelineItem | null = null;
  eventsUpToMinute.forEach((it) => {
    if (it.category === 'TACTIC' && it.tacticalShift) {
      latestTacticalShift = it;
      const target = it.tacticalShift.side === 'home' ? homePosture : awayPosture;
      if (it.tacticalShift.toFormation) target.formation = it.tacticalShift.toFormation;
      if (it.tacticalShift.toMentality) target.mentality = it.tacticalShift.toMentality;
      if (it.tacticalShift.mode) target.mode = it.tacticalShift.mode;
      target.lastShiftMinute = it.minute;
      target.lastShiftLabelId = it.tacticalShift.triggerId;
      target.lastShiftLabelEn = it.tacticalShift.triggerEn;
    }
  });

  // Active event is the latest key event at or before minute m
  const keyUpTo = eventsUpToMinute.filter((it) => it.isKeyEvent);
  const activeEvent = keyUpTo.length > 0 ? keyUpTo[keyUpTo.length - 1] : eventsUpToMinute[eventsUpToMinute.length - 1] ?? null;

  return {
    minute: m,
    homeGoals,
    awayGoals,
    homeXg,
    awayXg,
    homeShots: homeShotsArr.length,
    awayShots: awayShotsArr.length,
    homeOnTarget,
    awayOnTarget,
    homeMomentum,
    awayMomentum,
    homePosture,
    awayPosture,
    activeEvent,
    latestTacticalShift,
    eventsUpToMinute,
  };
}
