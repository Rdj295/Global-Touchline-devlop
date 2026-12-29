import { TIER_LABELS, formatIDR } from '../i18n/translations';
import { getLeagueMeta } from '../data/globalLeagues';
import {
  CareerState,
  Club,
  Fixture,
  InboxMediaStoryPayload,
  InboxMessage,
  MatchRecord,
  NewsArticle,
  Player,
  PressConferenceSession,
  PressContext,
  PressQuestion,
  StaffMember,
} from '../types/game';
import {
  buildPostMatchTopicCandidates,
  buildPreMatchTopicCandidates,
  PressTopicCandidate,
  selectFreshTopics,
} from './pressTopicPool';

/**
 * Global Touchline — Lightweight Event-Driven Press & Media Engine
 */

const JOURNALISTS = [
  { name: 'Fabrizio Romano', outlet: 'Fabrizio Romano' },
  { name: 'David Ornstein', outlet: 'The Athletic' },
  { name: 'Florian Plettenberg', outlet: 'Sky Sport DE' },
  { name: 'Matteo Moretto', outlet: 'Relevo · Marca' },
  { name: 'Dharmesh Sheth', outlet: 'Sky Sports News' },
  { name: 'Julien Laurens', outlet: 'ESPN FC' },
  { name: 'Simon Stone', outlet: 'BBC Sport' },
  { name: 'Jon Mackenzie', outlet: 'Opta Analyst' },
  { name: 'Ferril Dennys', outlet: 'Kompas Bola' },
  { name: 'Sasongko Dwi', outlet: 'BolaSport' },
  { name: 'Amalia Dwi Septi', outlet: 'detikSport' },
  { name: 'Kenji Sato', outlet: 'AFC Hub' },
];

const PUNDITS_2026 = [
  'David Ornstein (The Athletic)',
  'Fabrizio Romano (Transfer Insider)',
  'Michael Cox (The Athletic)',
  'Jon Mackenzie (Opta Analyst)',
  'Ferril Dennys (Kompas Bola)',
];

const DERBY_PAIRS: Array<[string, string]> = [
  ['persib', 'persija'],
  ['persebaya', 'arema'],
  ['psm', 'bali'],
  ['borneo', 'persib'],
  ['persis', 'psis'],
  ['pss', 'psis'],
  ['madura', 'persebaya'],
];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(arr: T[], seed: string, offset = 0): T {
  const idx = (hashStr(seed) + offset) % arr.length;
  return arr[idx];
}

export function isDerbyMatchup(clubA: Club, clubB: Club): boolean {
  if (clubA.city && clubB.city && clubA.city.toLowerCase() === clubB.city.toLowerCase()) {
    return true;
  }
  const aLow = clubA.name.toLowerCase();
  const bLow = clubB.name.toLowerCase();
  return DERBY_PAIRS.some(
    ([x, y]) => (aLow.includes(x) && bLow.includes(y)) || (aLow.includes(y) && bLow.includes(x)),
  );
}

export const MAX_NEWS_ITEMS = 30;

/**
 * Prepend articles to career.newsFeed while strictly capping storage at 30 items.
 */
export function appendCappedNews(career: CareerState, articles: NewsArticle[]): void {
  if (articles.length === 0) return;
  const seen = new Set<string>();
  const combined = [...articles, ...(career.newsFeed ?? [])].filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  career.newsFeed = combined.slice(0, MAX_NEWS_ITEMS);
}

/**
 * Deliver a concise Sports Media Headline, Transfer Rumor, or Fan Reaction card directly
 * into the main Inbox while keeping at most 30 media stories saved.
 */
export function pushMediaStoryToInbox(
  career: CareerState,
  params: {
    id: string;
    date: string;
    titleId: string;
    titleEn: string;
    bodyId: string;
    bodyEn: string;
    mediaStory: InboxMediaStoryPayload;
    relatedClubId?: string;
    relatedPlayerId?: string;
  },
): void {
  if (!career.inbox) career.inbox = [];
  if (career.inbox.some((m) => m.id === params.id)) return;
  const msg: InboxMessage = {
    id: params.id,
    date: params.date,
    read: false,
    category: 'Press',
    kind: 'MEDIA_STORY',
    titleId: params.titleId,
    titleEn: params.titleEn,
    bodyId: params.bodyId,
    bodyEn: params.bodyEn,
    mediaStory: params.mediaStory,
    relatedClubId: params.relatedClubId,
    relatedPlayerId: params.relatedPlayerId,
  };
  career.inbox.unshift(msg);
  let mediaCount = 0;
  career.inbox = career.inbox.filter((m) => {
    if (m.kind !== 'MEDIA_STORY') return true;
    mediaCount += 1;
    return mediaCount <= MAX_NEWS_ITEMS;
  });
}

/**
 * Rolling history compaction for newsroom & media items:
 * Strictly caps career.newsFeed and inbox MEDIA_STORY items to the latest 30 entries.
 */
export function pruneNewsAndMediaHistory(career: CareerState): void {
  if (Array.isArray(career.newsFeed)) {
    const seen = new Set<string>();
    const deduped: NewsArticle[] = [];
    for (const item of career.newsFeed) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      deduped.push(item);
      if (deduped.length >= MAX_NEWS_ITEMS) break;
    }
    career.newsFeed = deduped;
  }

  if (Array.isArray(career.inbox)) {
    let mediaCount = 0;
    career.inbox = career.inbox.filter((m) => {
      if (m.kind !== 'MEDIA_STORY') return true;
      mediaCount += 1;
      return mediaCount <= MAX_NEWS_ITEMS;
    });
  }
}

/**
 * Determine whether an upcoming fixture warrants a Pre-Match Press Conference
 * (big matches only: derbies, cup knockouts, title/top-4 clashes, relegation battles, or active streaks/crisis).
 */
export function isBigMatchForPress(career: CareerState, fixture: Fixture | null | undefined): boolean {
  if (!fixture) return false;
  const userClub = career.clubs[career.userClubId];
  const oppId = fixture.homeClubId === career.userClubId ? fixture.awayClubId : fixture.homeClubId;
  const oppClub = career.clubs[oppId];
  if (!userClub || !oppClub) return false;

  if (isDerbyMatchup(userClub, oppClub)) return true;

  const userStreak = getClubFormStreak(career, userClub.id);
  const oppStreak = getClubFormStreak(career, oppClub.id);
  // Top-4 / Title clash or Relegation six-pointer
  if (userStreak.rank <= 4 && oppStreak.rank <= 4) return true;
  if (userStreak.rank >= Math.max(1, userStreak.totalClubs - 3) && oppStreak.rank >= Math.max(1, oppStreak.totalClubs - 3)) {
    return true;
  }
  // Crisis or hot streak
  if (userStreak.losses >= 3 || userStreak.wins >= 4 || userClub.boardConfidence < 45) return true;
  // Opening matchday or final 2 decisive matchweeks
  if (fixture.week === 1 || fixture.week >= Math.max(20, (career.currentWeek || 1)) && career.fixtures.filter((f) => !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id)).length <= 2) {
    return true;
  }
  // Big reputation rival
  if (oppClub.reputation >= userClub.reputation + 8) return true;
  return false;
}

/**
 * Streamlines any generated Press Conference to at most 3 focused questions,
 * each with exactly 3 crisp tone options: Calm, Assertive, and MindGames
 * (removing multi-step branching trap trees for clean FM pacing).
 */
type PressOption = PressQuestion['options'][number];

function normalizePressQuestions(rawQuestions: PressQuestion[], oppName?: string): PressQuestion[] {
  const targetOpp = oppName || 'the opposition';
  return rawQuestions.slice(0, 3).map((q) => {
    const cleanOpt = (o: PressOption, tone: 'Calm' | 'Assertive' | 'MindGames'): PressOption => {
      const { followUp: _removed, ...rest } = o;
      return {
        ...rest,
        tone,
        rivalPressureDelta:
          tone === 'MindGames' ? Math.max(4, rest.rivalPressureDelta ?? 5) : rest.rivalPressureDelta,
      };
    };

    const opts = q.options;
    const calmSrc =
      opts.find((o) => o.tone === 'Calm' || o.tone === 'Cautious') ?? opts[0];
    const assertiveSrc =
      opts.find((o) => o.tone === 'Assertive' || o.tone === 'Passionate' || o.tone === 'PlayerSpotlight') ??
      opts[1] ??
      opts[0];
    const mindSrc =
      opts.find((o) => o.tone === 'MindGames') ??
      opts.find((o) => o.id !== calmSrc?.id && o.id !== assertiveSrc?.id);

    const finalOptions: PressOption[] = [];
    if (calmSrc) finalOptions.push(cleanOpt(calmSrc, 'Calm'));
    if (assertiveSrc && assertiveSrc.id !== calmSrc?.id) {
      finalOptions.push(cleanOpt(assertiveSrc, 'Assertive'));
    } else {
      finalOptions.push({
        id: `${q.id}_assertive_auto`,
        tone: 'Assertive',
        textId: 'Standar klub ini sangat jelas — kami menuntut intensitas penuh dan kemenangan di setiap laga.',
        textEn: 'Our club standards are crystal clear — we demand full intensity and victory every time we step out.',
        moraleDelta: 3,
        boardDelta: 2,
        mediaHeatDelta: 8,
        quoteId: '"Standar kami tidak bisa ditawar — kami bermain untuk menang."',
        quoteEn: '"Our standards are non-negotiable — we play to win."',
        reactionSpeakerId: 'Ruang Ganti',
        reactionSpeakerEn: 'Dressing Room',
        reactionId: 'Pemain merespons tegas tuntutan tinggi dari sang manajer.',
        reactionEn: 'The squad responds positively to the manager’s assertive leadership.',
      });
    }

    if (mindSrc && mindSrc.id !== calmSrc?.id && mindSrc.id !== assertiveSrc?.id) {
      finalOptions.push(cleanOpt(mindSrc, 'MindGames'));
    } else {
      finalOptions.push({
        id: `${q.id}_mindgames_auto`,
        tone: 'MindGames',
        textId: `Semua tekanan sekarang ada di pundak ${targetOpp}. Mari kita lihat apakah mereka sanggup menahan tempo kami.`,
        textEn: `All the pressure is on ${targetOpp} right now. Let’s see if they can actually handle our tempo.`,
        moraleDelta: 2,
        boardDelta: 0,
        rivalPressureDelta: 5,
        mediaHeatDelta: 14,
        quoteId: `"Tekanan penuh ada di kubu ${targetOpp} — kami siap menguji mental mereka!"`,
        quoteEn: `"The pressure is firmly on ${targetOpp} — let's test their nerve!"`,
        reactionSpeakerId: `Kubu ${targetOpp}`,
        reactionSpeakerEn: `${targetOpp} Camp`,
        reactionId: 'Psywar tajam Anda menjadi berita utama dan meningkatkan tekanan pada kubu lawan.',
        reactionEn: 'Your sharp mind games grab the headlines and crank up pressure on the opposition.',
      });
    }

    return {
      ...q,
      isTrap: false,
      options: finalOptions,
    };
  });
}

export function getClubFormStreak(career: CareerState, clubId: string): {
  wins: number;
  losses: number;
  unbeaten: number;
  winless: number;
  rank: number;
  totalClubs: number;
} {
  const st = career.standings[clubId];
  const club = career.clubs[clubId];
  const form = st?.form ?? [];
  let wins = 0;
  let losses = 0;
  let unbeaten = 0;
  let winless = 0;

  for (let i = form.length - 1; i >= 0; i--) {
    if (form[i] === 'W') wins++;
    else break;
  }
  for (let i = form.length - 1; i >= 0; i--) {
    if (form[i] === 'L') losses++;
    else break;
  }
  for (let i = form.length - 1; i >= 0; i--) {
    if (form[i] !== 'L') unbeaten++;
    else break;
  }
  for (let i = form.length - 1; i >= 0; i--) {
    if (form[i] !== 'W') winless++;
    else break;
  }

  const sameTier = Object.values(career.clubs)
    .filter((c) => c.region !== 'ASIA' && c.tier === club?.tier && c.group === club?.group)
    .map((c) => ({ id: c.id, s: career.standings[c.id] }))
    .sort((a, b) => {
      const pDiff = (b.s?.points ?? 0) - (a.s?.points ?? 0);
      if (pDiff !== 0) return pDiff;
      return ((b.s?.gf ?? 0) - (b.s?.ga ?? 0)) - ((a.s?.gf ?? 0) - (a.s?.ga ?? 0));
    });

  const rank = Math.max(1, sameTier.findIndex((x) => x.id === clubId) + 1);
  return { wins, losses, unbeaten, winless, rank, totalClubs: Math.max(1, sameTier.length) };
}

function getAssistantManager(career: CareerState): StaffMember | null {
  return (
    Object.values(career.staff).find(
      (s) => s.clubId === career.userClubId && s.role === 'AssistantManager',
    ) ?? null
  );
}

// ============================================================================
// 1. MULTI-CONTEXT DYNAMIC PRESS CONFERENCE ENGINE
// ============================================================================

export function buildDynamicPressConference(
  career: CareerState,
  requestedContext: PressContext,
  options?: {
    relatedClubId?: string;
    relatedPlayerId?: string;
    matchRecord?: MatchRecord;
  },
): PressConferenceSession {
  const userClub = career.clubs[career.userClubId];
  const oppClub = options?.relatedClubId ? career.clubs[options.relatedClubId] : null;
  const recentKeys = new Set(career.recentPressTopicKeys ?? []);
  const seed = `${career.currentDate}_${career.currentWeek}_${requestedContext}_${oppClub?.id ?? ''}`;
  const streak = getClubFormStreak(career, userClub.id);

  // Auto-upgrade PRE_MATCH into DERBY or CRISIS_OR_STREAK when conditions warrant
  let context: PressContext = requestedContext;
  if (requestedContext === 'PRE_MATCH' && oppClub) {
    if (isDerbyMatchup(userClub, oppClub)) {
      context = 'DERBY';
    } else if (streak.losses >= 2 || streak.winless >= 4 || streak.wins >= 3 || userClub.boardConfidence < 48) {
      context = 'CRISIS_OR_STREAK';
    }
  }

  const squad = Object.values(career.players).filter((p) => p.clubId === userClub.id && !p.isAcademy);
  const starPlayer =
    (options?.relatedPlayerId ? career.players[options.relatedPlayerId] : null) ??
    [...squad].sort((a, b) => b.ca - a.ca)[0];
  const youthGem = [...squad].filter((p) => p.age <= 22).sort((a, b) => b.dynamicPa - a.dynamicPa)[0];
  const injuredStar = squad.find((p) => p.injuryDays > 0);
  const hotScorer = [...squad].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];

  const j1 = pick(JOURNALISTS, seed, 0);
  const j2 = pick(JOURNALISTS, seed, 2);
  const j3 = pick(JOURNALISTS, seed, 5);
  const j4 = pick(JOURNALISTS, seed, 7);

  // ---------------- POST-MATCH REACTIVE PRESS CONFERENCE ----------------
  if (context === 'POST_MATCH' && options?.matchRecord) {
    const rec = options.matchRecord;
    const isHome = rec.homeClubId === userClub.id;
    const rival = career.clubs[isHome ? rec.awayClubId : rec.homeClubId];
    const userGoals = isHome ? rec.homeGoals : rec.awayGoals;
    const oppGoals = isHome ? rec.awayGoals : rec.homeGoals;
    const userStats = isHome ? rec.homeStats : rec.awayStats;
    const oppStats = isHome ? rec.awayStats : rec.homeStats;
    const won = userGoals > oppGoals;
    const lost = userGoals < oppGoals;
    const userRatings = rec.playerRatings.filter((r) => r.clubId === userClub.id);
    const bestUser = [...userRatings].sort((a, b) => b.rating - a.rating)[0];
    const worstUser = [...userRatings].sort((a, b) => a.rating - b.rating)[0];
    const hadVarOrOffside =
      rec.events.some((e) => e.type === 'VAR') || (userStats.offsides ?? 0) >= 3;
    const xgDiff = Number((userStats.xG - oppStats.xG).toFixed(2));

    const seedNum = hashStr(seed);
    const verdictWinVariantsId = [
      `Selamat atas kemenangan ${userGoals}-${oppGoals} melawan ${rival?.name ?? 'lawan'}! Penguasaan bola ${userStats.possession}% dan xG ${userStats.xG.toFixed(2)} — apakah ini cerminan sempurna filosofi Anda?`,
      `Tiga poin meyakinkan (${userGoals}-${oppGoals}) kontra ${rival?.name ?? 'lawan'} dengan dominasi ${userStats.possession}% bola. Bagian mana dari performa tim yang paling memuaskan Anda malam ini?`,
      `Kemenangan ${userGoals}-${oppGoals} atas ${rival?.name ?? 'lawan'} mengundang pujian publik. Dengan xG ${userStats.xG.toFixed(2)}, apakah ini standar baru ${userClub.name}?`,
    ];
    const verdictWinVariantsEn = [
      `Congrats on the ${userGoals}-${oppGoals} win over ${rival?.name ?? 'your rivals'}! ${userStats.possession}% possession and ${userStats.xG.toFixed(2)} xG — is this the blueprint of your philosophy?`,
      `A convincing ${userGoals}-${oppGoals} victory against ${rival?.name ?? 'the opposition'} with ${userStats.possession}% possession. Which facet of the display pleased you most tonight?`,
      `Your ${userGoals}-${oppGoals} win over ${rival?.name ?? 'the opposition'} drew loud praise. With ${userStats.xG.toFixed(2)} xG, is this the new benchmark for ${userClub.name}?`,
    ];
    const verdictLossVariantsId = [
      `Kekalahan ${userGoals}-${oppGoals} dari ${rival?.name ?? 'lawan'} jelas menyakitkan. Dengan xG ${userStats.xG.toFixed(2)} berbanding ${oppStats.xG.toFixed(2)}, apa yang salah hari ini?`,
      `Skor ${userGoals}-${oppGoals} melawan ${rival?.name ?? 'lawan'} membuat suporter kecewa berat. Apakah kekalahan ini murni soal eksekusi pemain atau rencana taktik?`,
      `Pulang tanpa poin setelah tumbang ${userGoals}-${oppGoals} dari ${rival?.name ?? 'lawan'}. Apa evaluasi paling mendesak yang langsung Anda catat dari pinggir lapangan?`,
    ];
    const verdictLossVariantsEn = [
      `A painful ${userGoals}-${oppGoals} defeat to ${rival?.name ?? 'the opposition'}. With ${userStats.xG.toFixed(2)} xG against their ${oppStats.xG.toFixed(2)}, where did it go wrong?`,
      `Falling ${userGoals}-${oppGoals} against ${rival?.name ?? 'the opposition'} left fans frustrated. Was this down to player execution or the tactical blueprint?`,
      `Zero points after a ${userGoals}-${oppGoals} loss to ${rival?.name ?? 'the opposition'}. What is the most urgent flaw you spotted from the touchline?`,
    ];
    const verdictDrawVariantsId = [
      `Hasil imbang ${userGoals}-${oppGoals} kontra ${rival?.name ?? 'lawan'} terasa ketat. Apakah Anda melihat ini sebagai 1 poin berharga atau 2 poin yang terbuang?`,
      `Berbagi angka ${userGoals}-${oppGoals} melawan ${rival?.name ?? 'lawan'} (xG ${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)}). Merasa puas atau justru frustrasi gagal mengunci kemenangan?`,
    ];
    const verdictDrawVariantsEn = [
      `A tight ${userGoals}-${oppGoals} draw against ${rival?.name ?? 'the opposition'}. Is that a valuable point gained or two points dropped?`,
      `Honors even at ${userGoals}-${oppGoals} against ${rival?.name ?? 'the opposition'} (${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)} xG). Satisfied with a point or frustrated not to win?`,
    ];

    const questions: PressQuestion[] = [
      {
        id: 'pm_verdict',
        topicKey: won ? 'pm_win' : lost ? 'pm_loss' : 'pm_draw',
        journalist: j1.name,
        outlet: j1.outlet,
        questionId: won
          ? verdictWinVariantsId[seedNum % verdictWinVariantsId.length]
          : lost
          ? verdictLossVariantsId[seedNum % verdictLossVariantsId.length]
          : verdictDrawVariantsId[seedNum % verdictDrawVariantsId.length],
        questionEn: won
          ? verdictWinVariantsEn[seedNum % verdictWinVariantsEn.length]
          : lost
          ? verdictLossVariantsEn[seedNum % verdictLossVariantsEn.length]
          : verdictDrawVariantsEn[seedNum % verdictDrawVariantsEn.length],
        options: [
          {
            id: 'pm_v1',
            tone: 'Passionate',
            textId: won
              ? 'Anak-anak tampil luar biasa berani! Intensitas dan mental juara mereka membuat suporter bangga.'
              : 'Saya tetap bangga dengan daya juang pemain. Kami akan bangkit lebih ganas pekan depan!',
            textEn: won
              ? 'The lads were fearless tonight! Their intensity and winning mentality made the fans proud.'
              : 'I am still proud of the players’ fight. We will bounce back hungrier next week!',
            moraleDelta: won ? 6 : 3,
            boardDelta: won ? 2 : 0,
            mediaHeatDelta: 8,
            quoteId: won
              ? `"Mental juara dan keberanian anak-anak malam ini benar-benar luar biasa!"`
              : `"Kami tidak akan menundukkan kepala — reaksi tim ini akan terlihat di laga berikutnya!"`,
            quoteEn: won
              ? `"The winning mentality and bravery of these players tonight was outstanding!"`
              : `"We will not drop our heads — you will see our response next match!"`,
            reactionSpeakerId: bestUser ? `${bestUser.name} (Rating ${bestUser.rating.toFixed(1)})` : 'Ruang Ganti',
            reactionSpeakerEn: bestUser ? `${bestUser.name} (${bestUser.rating.toFixed(1)} rating)` : 'Dressing Room',
            reactionId: 'Pemain merasa energik dan termotivasi mendengar pujian terbuka pelatih.',
            reactionEn: 'Players feel energized and backed by the manager’s passionate words.',
          },
          {
            id: 'pm_v2',
            tone: 'Calm',
            textId: won
              ? `Kemenangan yang solid, tapi data xG (${userStats.xG.toFixed(2)}) menunjukkan kami masih bisa lebih klinis lagi.`
              : `Kami evaluasi secara objektif lewat video analisis. Detail transisi bertahan harus segera dibenahi.`,
            textEn: won
              ? `A solid win, though our xG (${userStats.xG.toFixed(2)}) shows we can be even sharper in front of goal.`
              : `We will review the footage objectively. Our defensive transition details need immediate work.`,
            moraleDelta: 2,
            boardDelta: 3,
            mediaHeatDelta: -4,
            quoteId: `"Sepak bola modern soal detail — kami akan terus membedah data dan memperbaiki struktur."`,
            quoteEn: `"Modern football is about margins — we will analyze the numbers and refine our structure."`,
            reactionSpeakerId: 'Direksi Klub',
            reactionSpeakerEn: 'Club Board',
            reactionId: 'Manajemen menyukai ketenangan dan pendekatan berbasis data Anda.',
            reactionEn: 'The board appreciates your calm, analytical composure.',
          },
          {
            id: 'pm_v3',
            tone: 'Assertive',
            textId: lost
              ? 'Terus terang, performa ini jauh di bawah standar klub sebesar ini. Beberapa pemain harus bercermin!'
              : xgDiff < -0.3
              ? 'Kami menang, tapi saya tidak mau tim berpuas diri — lawan terlalu mudah menciptakan peluang.'
              : 'Kami datang untuk mendominasi dan angka di lapangan membuktikan kualitas kami.',
            textEn: lost
              ? 'Frankly, that display was below the standard of this club. Several players need to look in the mirror!'
              : xgDiff < -0.3
              ? 'We got a result, but I will not accept complacency — we conceded too many chances.'
              : 'We set out to dictate the match and the numbers proved our superiority.',
            moraleDelta: lost ? -3 : 3,
            boardDelta: 2,
            mediaHeatDelta: 16,
            quoteId: lost
              ? `"Performa hari ini jauh di bawah standar ${userClub.name}. Semua harus bertanggung jawab!"`
              : `"Standar di ${userClub.name} tinggi — kami tidak boleh cepat puas."`,
            quoteEn: lost
              ? `"Today’s display was well below ${userClub.name}’s standards. Everyone must take responsibility!"`
              : `"Standards at ${userClub.name} are high — complacency is not an option."`,
            reactionSpeakerId: worstUser ? `${worstUser.name} (Rating ${worstUser.rating.toFixed(1)})` : 'Skuad Inti',
            reactionSpeakerEn: worstUser ? `${worstUser.name} (${worstUser.rating.toFixed(1)} rating)` : 'First Team',
            reactionId: lost
              ? 'Beberapa pemain tampak tegang, namun pemain berdeterminasi tinggi terpacu membuktikan diri.'
              : 'Skuad menangkap pesan tegas bahwa posisi inti harus diperjuangkan tiap pekan.',
            reactionEn: lost
              ? 'A few players look uneasy, while determined leaders vow to respond in training.'
              : 'The squad gets the message that starting spots must be earned every week.',
            followUp: {
              journalist: j2.name,
              outlet: j2.outlet,
              isTrap: true,
              questionId: worstUser
                ? `Anda menyinggung standar pemain — apakah itu sindiran langsung untuk ${worstUser.name} yang tampil di bawah performa (rating ${worstUser.rating.toFixed(1)})?`
                : 'Apakah komentar keras itu tanda ruang ganti mulai kehilangan disiplin?',
              questionEn: worstUser
                ? `You mentioned standards — was that a direct dig at ${worstUser.name} after his ${worstUser.rating.toFixed(1)} display?`
                : 'Are those harsh words a sign that discipline in the dressing room is slipping?',
              options: [
                {
                  id: 'pm_fu_shield',
                  tone: 'Calm',
                  textId: 'Saya tidak pernah menyalahkan satu individu di depan media. Kami menang dan kalah sebagai satu tim.',
                  textEn: 'I never single out individuals in the press. We win and lose together as a squad.',
                  moraleDelta: 4,
                  boardDelta: 2,
                  playerMoraleDelta: 5,
                  playerTrustDelta: 6,
                  mediaHeatDelta: -6,
                  quoteId: `"Saya lindungi pemain saya di depan publik — evaluasi individu hanya terjadi di ruang ganti."`,
                  quoteEn: `"I protect my players publicly — individual feedback stays inside the dressing room."`,
                  reactionSpeakerId: worstUser?.name ?? 'Kapten Tim',
                  reactionSpeakerEn: worstUser?.name ?? 'Team Captain',
                  reactionId: 'Pemain merasa lega dan menaruh respek lebih tinggi karena Anda melindunginya dari jebakan media.',
                  reactionEn: 'The player feels relieved and deeply respects you for shielding him from the media trap.',
                },
                {
                  id: 'pm_fu_push',
                  tone: 'PlayerSpotlight',
                  textId: `${worstUser?.name ?? 'Dia'} tahu kualitas sejatinya lebih tinggi dari hari ini. Saya tantang dia membalas di latihan besok.`,
                  textEn: `${worstUser?.name ?? 'He'} knows his real level is far higher than today. I challenge him to answer on the training pitch.`,
                  moraleDelta: 1,
                  boardDelta: 1,
                  playerMoraleDelta: -2,
                  playerTrustDelta: 2,
                  mediaHeatDelta: 12,
                  quoteId: `"Saya menantang ${worstUser?.name ?? 'pemain saya'} untuk segera menunjukkan level terbaiknya!"`,
                  quoteEn: `"I am challenging ${worstUser?.name ?? 'my player'} to immediately show his true level!"`,
                  reactionSpeakerId: worstUser?.name ?? 'Pemain Disorot',
                  reactionSpeakerEn: worstUser?.name ?? 'Spotlighted Player',
                  reactionId: 'Tantangan terbuka ini memicu tekanan, tapi bisa memantik reaksi keras di laga berikutnya.',
                  reactionEn: 'The public challenge adds pressure, pushing him to prove a point next match.',
                },
                {
                  id: 'pm_fu_nc',
                  tone: 'NoComment',
                  textId: 'No comment. Pertanyaan berikutnya.',
                  textEn: 'No comment. Next question.',
                  moraleDelta: 0,
                  boardDelta: -1,
                  mediaHeatDelta: 10,
                  quoteId: `"No comment soal individu — mari beralih ke pertanyaan lain."`,
                  quoteEn: `"No comment on individuals — let’s move on."`,
                  reactionSpeakerId: j2.outlet,
                  reactionSpeakerEn: j2.outlet,
                  reactionId: 'Wartawan mencatat reaksi dingin Anda dan langsung menulis rumor ketegangan internal.',
                  reactionEn: 'Journalists note your frosty deflection and speculate about dressing-room tension.',
                },
              ],
            },
          },
          {
            id: 'pm_v4',
            tone: 'NoComment',
            textId: 'Hasil di papan skor sudah berbicara sendiri. Saya tidak ingin membahas detail terlalu jauh malam ini.',
            textEn: 'The scoreboard speaks for itself. I have nothing further to dissect tonight.',
            moraleDelta: -1,
            boardDelta: -1,
            mediaHeatDelta: 10,
            quoteId: `"Papan skor sudah berbicara — tidak ada tambahan dari saya malam ini."`,
            quoteEn: `"The scoreboard speaks for itself — nothing more to add tonight."`,
            reactionSpeakerId: 'Media Lokal',
            reactionSpeakerEn: 'Local Press',
            reactionId: 'Jawaban singkat membuat ruang media gaduh dan memancing spekulasi.',
            reactionEn: 'The terse response leaves reporters buzzing with speculation.',
          },
        ],
      },
    ];

    const postCandidates: PressTopicCandidate[] = buildPostMatchTopicCandidates(
      career,
      rec,
      userClub,
      rival ?? null,
    );

    if (hadVarOrOffside) {
      postCandidates.push({
        topicKey: 'pm_var_offside',
        priority: 92,
        build: (j) => ({
          id: 'pm_var_spotlight',
          topicKey: 'pm_var_offside',
          focusPlayerId: bestUser?.playerId ?? starPlayer?.id,
          journalist: j.name,
          outlet: j.outlet,
          isTrap: true,
          questionId: `Garis offside ketat dan keputusan wasit/VAR jadi sorotan laga tadi (${userStats.offsides ?? 0} offside). Apakah Anda merasa dirugikan oleh ofisial pertandingan?`,
          questionEn: `Tight offside calls and refereeing/VAR moments took center stage (${userStats.offsides ?? 0} offsides). Do you feel hard done by the officials?`,
          options: [
            {
              id: 'pm_var_calm',
              tone: 'Calm',
              textId: 'Teknologi VAR & aturan offside memang sangat presisi. Kami harus memperbaiki timing lari penyerang kami sendiri.',
              textEn: 'Modern VAR and offside lines are razor-sharp. We must sharpen our attackers’ run timing.',
              moraleDelta: 2,
              boardDelta: 3,
              mediaHeatDelta: -5,
              quoteId: `"Kami menghormati presisi VAR — PR kami adalah memperbaiki timing pergerakan lini depan."`,
              quoteEn: `"We respect VAR precision — our job is sharpening our forwards’ run timing."`,
              reactionSpeakerId: 'Komisi Disiplin & Dewan',
              reactionSpeakerEn: 'Board & League Officials',
              reactionId: 'Sikap profesional menghindarkan klub dari denda dan dipuji pengamat sepak bola.',
              reactionEn: 'Classy response avoids any fine and earns praise from pundits.',
            },
            {
              id: 'pm_var_blast',
              tone: 'Assertive',
              textId: 'Keputusan itu memotong momentum terbaik kami! Standar konsistensi wasit dan VAR masih harus ditingkatkan.',
              textEn: 'Those calls killed our best momentum! Consistency from referees and VAR still needs serious work.',
              moraleDelta: 4,
              boardDelta: -3,
              mediaHeatDelta: 22,
              quoteId: `"Keputusan ofisial hari ini memotong momentum kami — konsistensi VAR wajib dievaluasi!"`,
              quoteEn: `"Officiating decisions killed our momentum — VAR consistency must be scrutinized!"`,
              reactionSpeakerId: 'Suporter & Media',
              reactionSpeakerEn: 'Fans & Media',
              reactionId: 'Fans bersorak membela Anda, tetapi direksi khawatir dengan potensi teguran liga.',
              reactionEn: 'Fans rally behind your fire, though the board worries about a league warning.',
            },
            {
              id: 'pm_var_nc',
              tone: 'NoComment',
              textId: 'Jika saya berbicara soal wasit, saya bisa kena sanksi. Biar publik menilai dari tayangan ulang.',
              textEn: 'If I speak about the officials, I will be in trouble. Let the fans judge from the replays.',
              moraleDelta: 2,
              boardDelta: 0,
              mediaHeatDelta: 14,
              quoteId: `"Jika saya berkomentar soal wasit saya bisa terkena sanksi — biar rekaman berbicara."`,
              quoteEn: `"If I speak I am in big trouble — let the replays do the talking."`,
              reactionSpeakerId: j.outlet,
              reactionSpeakerEn: j.outlet,
              reactionId: 'Kutipan sindiran klasik Anda langsung viral di media sosial sepak bola Indonesia!',
              reactionEn: 'Your sly deflection instantly goes viral across football social feeds!',
            },
          ],
        }),
      });
    } else if (bestUser) {
      postCandidates.push({
        topicKey: 'pm_timnas_spotlight',
        priority: 72,
        build: (j) => ({
          id: 'pm_spotlight',
          topicKey: 'pm_timnas_spotlight',
          focusPlayerId: bestUser.playerId,
          journalist: j.name,
          outlet: j.outlet,
          questionId: `${bestUser.name} mencuri perhatian dengan rating ${bestUser.rating.toFixed(1)}${bestUser.goals > 0 ? ` dan ${bestUser.goals} gol` : ''}. Layakkah ia jadi kandidat kuat Timnas Garuda tahun ini?`,
          questionEn: `${bestUser.name} stole the show with a ${bestUser.rating.toFixed(1)} rating${bestUser.goals > 0 ? ` and ${bestUser.goals} goal(s)` : ''}. Does he deserve an international call-up?`,
          options: [
            {
              id: 'pm_st_praise',
              tone: 'PlayerSpotlight',
              textId: `Tentu saja! ${bestUser.name} sedang berada di puncak kematangan dan sangat pantas masuk radar Timnas.`,
              textEn: `Absolutely! ${bestUser.name} is playing at peak maturity and thoroughly deserves international recognition.`,
              moraleDelta: 3,
              boardDelta: 1,
              playerMoraleDelta: 8,
              playerTrustDelta: 7,
              mediaHeatDelta: 8,
              quoteId: `"${bestUser.name} membuktikan kualitasnya — ia layak mendapat tempat di Timnas!"`,
              quoteEn: `"${bestUser.name} proved his class tonight — he deserves an international call-up!"`,
              reactionSpeakerId: bestUser.name,
              reactionSpeakerEn: bestUser.name,
              reactionId: `${bestUser.name} tersenyum lebar mendengar dukungan penuh pelatihnya di depan pers.`,
              reactionEn: `${bestUser.name} beams with pride at your public endorsement.`,
            },
            {
              id: 'pm_st_team',
              tone: 'Calm',
              textId: `${bestUser.name} brilian, tapi keberhasilan itu lahir dari kerja keras seluruh struktur tim sejak lini belakang.`,
              textEn: `${bestUser.name} was brilliant, yet that performance was built on the entire team’s collective structure.`,
              moraleDelta: 4,
              boardDelta: 2,
              playerMoraleDelta: 3,
              mediaHeatDelta: -2,
              quoteId: `"Bintang sesungguhnya adalah kolektivitas seluruh pemain ${userClub.name}."`,
              quoteEn: `"The real star tonight was the collective unity of ${userClub.name}."`,
              reactionSpeakerId: 'Ruang Ganti',
              reactionSpeakerEn: 'Dressing Room',
              reactionId: 'Seluruh pemain—termasuk bek dan gelandang bertahan—merasa kerja kerasnya diakui.',
              reactionEn: 'The entire squad appreciates having their unsung work recognized.',
            },
            {
              id: 'pm_st_humble',
              tone: 'Cautious',
              textId: 'Satu laga bagus belum cukup. Saya ingin melihat konsistensi seperti ini di 10 pertandingan beruntun.',
              textEn: 'One strong outing is not enough. I want to see this level consistently over ten games straight.',
              moraleDelta: 1,
              boardDelta: 2,
              playerMoraleDelta: 1,
              playerTrustDelta: 2,
              mediaHeatDelta: 2,
              quoteId: `"Jangan cepat melambung — konsistensi selama satu musim adalah ukuran sebenarnya."`,
              quoteEn: `"Let’s keep feet on the ground — consistency over a full season is the real test."`,
              reactionSpeakerId: 'Staf Pelatih',
              reactionSpeakerEn: 'Coaching Staff',
              reactionId: 'Menjaga pemain tetap rendah hati dan fokus menghadapi latihan pekan depan.',
              reactionEn: 'Keeps the player grounded and hungry ahead of next week’s sessions.',
            },
          ],
        }),
      });
    }

    const extraPostQuestions = selectFreshTopics(postCandidates, recentKeys, seedNum, 2, JOURNALISTS);
    questions.push(...extraPostQuestions);

    return {
      id: `press_post_${rec.id}`,
      date: career.currentDate,
      context: 'POST_MATCH',
      titleId: `Konferensi Pers Pasca-Laga: ${userClub.shortName} ${userGoals}-${oppGoals} ${rival?.shortName ?? ''}`,
      titleEn: `Post-Match Press Conference: ${userClub.shortName} ${userGoals}-${oppGoals} ${rival?.shortName ?? ''}`,
      subtitleId: won
        ? 'Suasana media hangat menantikan rahasia kemenangan Anda'
        : lost
        ? 'Wartawan datang dengan pertanyaan tajam pasca kekalahan'
        : 'Ruang media membedah hasil imbang ketat tadi',
      subtitleEn: won
        ? 'Reporters gather eagerly to hear the blueprint behind your win'
        : lost
        ? 'Journalists arrive with sharp scrutiny following the defeat'
        : 'Media room dissects a finely balanced draw',
      relatedClubId: rival?.id,
      relatedPlayerId: bestUser?.playerId,
      matchRecordId: rec.id,
      initialMediaHeat: lost ? 62 : won ? 34 : 46,
      questions: normalizePressQuestions(questions, rival?.name),
      completed: false,
    };
  }

  // ---------------- TRANSFER SAGA PRESS CONFERENCE ----------------
  if (context === 'TRANSFER_SAGA' && starPlayer) {
    const questions: PressQuestion[] = [
      {
        id: 'tf_saga_1',
        topicKey: 'transfer_rumor_star',
        focusPlayerId: starPlayer.id,
        journalist: j1.name,
        outlet: j1.outlet,
        isTrap: true,
        questionId: `Bursa transfer 2026 memanas! ${oppClub ? `${oppClub.name} dikabarkan serius membajak` : 'Beberapa klub Asia & Liga 1 disebut mengincar'} ${starPlayer.name} (${formatIDR(starPlayer.marketValue, 'id')}). Apakah ia akan dijual?`,
        questionEn: `The 2026 market is heating up! ${oppClub ? `${oppClub.name} are heavily linked with` : 'Several Asian and Liga 1 clubs are circling'} ${starPlayer.name} (${formatIDR(starPlayer.marketValue, 'en')}). Is he for sale?`,
        options: [
          {
            id: 'tf_keep',
            tone: 'Assertive',
            textId: `${starPlayer.name} tidak dijual pada harga berapa pun! Dia pilar proyek jangka panjang ${userClub.name}.`,
            textEn: `${starPlayer.name} is not for sale at any price! He is a cornerstone of our long-term project.`,
            moraleDelta: 4,
            boardDelta: 2,
            playerMoraleDelta: 7,
            playerTrustDelta: 8,
            rivalPressureDelta: 4,
            mediaHeatDelta: 12,
            quoteId: `"${starPlayer.name} tidak tersentuh di bursa transfer — dia masa depan ${userClub.name}!"`,
            quoteEn: `"${starPlayer.name} is untouchable in this window — he is the future of ${userClub.name}!"`,
            reactionSpeakerId: starPlayer.name,
            reactionSpeakerEn: starPlayer.name,
            reactionId: `${starPlayer.name} merasa sangat dihargai dan menegaskan komitmennya di ruang ganti.`,
            reactionEn: `${starPlayer.name} feels deeply valued and reaffirms his loyalty to the squad.`,
          },
          {
            id: 'tf_price',
            tone: 'Calm',
            textId: 'Dalam sepak bola modern setiap pemain punya valuasi. Tapi tawaran harus benar-benar luar biasa agar kami mau duduk bernegosiasi.',
            textEn: 'Every player has a valuation in modern football, yet any bid would need to be extraordinary for us to even listen.',
            moraleDelta: 1,
            boardDelta: 3,
            playerMoraleDelta: -2,
            mediaHeatDelta: 6,
            quoteId: `"Kami punya valuasi jelas — klub peminat tahu harga yang harus dibayar."`,
            quoteEn: `"We have a clear valuation — suitors know the price required to open talks."`,
            reactionSpeakerId: 'Direksi Keuangan',
            reactionSpeakerEn: 'Club Finance Board',
            reactionId: 'Manajemen menilai sikap pragmatis Anda memperkuat posisi tawar klub di bursa.',
            reactionEn: 'The board feels your pragmatic stance strengthens the club’s negotiating leverage.',
          },
          {
            id: 'tf_mind',
            tone: 'MindGames',
            textId: `${oppClub?.name ?? 'Klub peminat'} sering melempar rumor ke media hanya untuk mengganggu fokus lawan sebelum bertanding!`,
            textEn: `${oppClub?.name ?? 'Interested clubs'} love leaking rumors to unsettle rivals before big matches!`,
            moraleDelta: 3,
            boardDelta: 0,
            rivalPressureDelta: 7,
            mediaHeatDelta: 18,
            quoteId: `"Rumor transfer ini cuma taktik murahan untuk memecah konsentrasi tim kami!"`,
            quoteEn: `"These transfer leaks are cheap mind-games meant to disrupt our focus!"`,
            reactionSpeakerId: oppClub?.name ?? 'Rival Bursa',
            reactionSpeakerEn: oppClub?.name ?? 'Market Rivals',
            reactionId: 'Sindiran tajam Anda memicu perang komentar panas di portal berita olahraga!',
            reactionEn: 'Your sharp jab sparks a fiery war of words across sports media!',
          },
          {
            id: 'tf_nc',
            tone: 'NoComment',
            textId: 'Saya tidak pernah membahas spekulasi bursa transfer di depan mikrofon.',
            textEn: 'I never comment on transfer speculation in front of microphones.',
            moraleDelta: 0,
            boardDelta: 1,
            mediaHeatDelta: 4,
            quoteId: `"Kami tidak menanggapi gosip bursa — fokus penuh ada di lapangan latihan."`,
            quoteEn: `"We do not engage with market gossip — full focus stays on the training pitch."`,
            reactionSpeakerId: j1.outlet,
            reactionSpeakerEn: j1.outlet,
            reactionId: 'Wartawan gagal memancing kontroversi, namun rumor tetap bergulir di kolom gosip.',
            reactionEn: 'Reporters fail to bait a headline, though gossip columns keep churning.',
          },
        ],
      },
      {
        id: 'tf_saga_2',
        topicKey: 'transfer_strategy_2026',
        journalist: j2.name,
        outlet: j2.outlet,
        questionId: `Dengan regulasi kuota asing & starter U-22 Liga 2026, apakah ${userClub.name} lebih memprioritaskan rekrutan asing kelas Asia atau mempromosikan talenta akademi${youthGem ? ` seperti ${youthGem.name}` : ''}?`,
        questionEn: `With 2026 foreign quotas and U-22 starter rules, is ${userClub.name} prioritizing marquee Asian signings or academy prospects${youthGem ? ` like ${youthGem.name}` : ''}?`,
        options: [
          {
            id: 'tf_youth',
            tone: 'PlayerSpotlight',
            textId: `Akademi adalah jiwa klub ini. Pemain muda${youthGem ? ` seperti ${youthGem.name}` : ''} akan mendapat panggung nyata musim ini!`,
            textEn: `The academy is this club’s heartbeat. Young talents${youthGem ? ` like ${youthGem.name}` : ''} will earn real minutes this season!`,
            moraleDelta: 4,
            boardDelta: 3,
            playerMoraleDelta: 6,
            mediaHeatDelta: 4,
            quoteId: `"Pintu tim utama selalu terbuka lebar bagi darah muda akademi kami!"`,
            quoteEn: `"The first-team door is wide open for our homegrown academy talent!"`,
            reactionSpeakerId: youthGem?.name ?? 'Skuad U-22',
            reactionSpeakerEn: youthGem?.name ?? 'U-22 Squad',
            reactionId: 'Para pemain muda di tim utama dan akademi bersemangat menembus Starting XI.',
            reactionEn: 'Youth players across the squad feel inspired to push for starting berths.',
          },
          {
            id: 'tf_ambition',
            tone: 'Assertive',
            textId: 'Kami ingin bersaing di level Asia — jika ada pemain asing atau diaspora berkualitas di pasar, kami siap bergerak agresif.',
            textEn: 'We want to compete at Asian level — if elite foreign or diaspora talent is available, we will act decisively.',
            moraleDelta: 2,
            boardDelta: 2,
            mediaHeatDelta: 10,
            quoteId: `"Ambisi ${userClub.name} menembus panggung Asia — kami siap mendatangkan kualitas kelas atas."`,
            quoteEn: `"${userClub.name}’s ambition is Asia — we are ready to recruit top-tier quality."`,
            reactionSpeakerId: 'Suporter Klub',
            reactionSpeakerEn: 'Club Supporters',
            reactionId: 'Suporter antusias menantikan kejutan transfer kelas bintang dari manajemen.',
            reactionEn: 'Supporters buzz with anticipation over potential marquee arrivals.',
          },
        ],
      },
    ];

    return {
      id: `press_tf_${career.currentDate}_${starPlayer.id}`,
      date: career.currentDate,
      context: 'TRANSFER_SAGA',
      titleId: `Konferensi Pers Bursa Transfer: Masa Depan ${starPlayer.name}`,
      titleEn: `Transfer Saga Briefing: Future of ${starPlayer.name}`,
      subtitleId: 'Media olahraga menyoroti manuver transfer & strategi skuad 2026',
      subtitleEn: 'Sports press zeroes in on transfer bids and 2026 squad strategy',
      relatedClubId: oppClub?.id,
      relatedPlayerId: starPlayer.id,
      initialMediaHeat: 58,
      questions: normalizePressQuestions(questions, oppClub?.name),
      completed: false,
    };
  }

  // ---------------- PRE-MATCH / DERBY / CRISIS_OR_STREAK ----------------
  const isDerby = context === 'DERBY';
  const isCrisis = context === 'CRISIS_OR_STREAK' && (streak.losses >= 2 || streak.winless >= 4 || userClub.boardConfidence < 48);
  const isStreak = context === 'CRISIS_OR_STREAK' && !isCrisis;

  const questionPool: PressQuestion[] = [];

  const preSeedNum = hashStr(seed);
  const preOpenersId = [
    `Menghadapi ${oppClub?.name ?? 'lawan'} yang mengandalkan formasi ${oppClub?.tactics.formation ?? '4-3-3'}, pendekatan apa yang Anda siapkan di pekan ke-${career.currentWeek} ini?`,
    `${oppClub?.name ?? 'Lawan'} datang membawa skema ${oppClub?.tactics.formation ?? '4-3-3'} di pekan ke-${career.currentWeek}. Di sektor mana Anda melihat celah terbesar untuk dieksploitasi?`,
    `Jelang pertemuan pekan ke-${career.currentWeek} kontra ${oppClub?.name ?? 'lawan'}, persiapan khusus apa yang menjadi fokus utama latihan ${userClub.name} sepanjang minggu ini?`,
  ];
  const preOpenersEn = [
    `Facing ${oppClub?.name ?? 'the opposition'} and their ${oppClub?.tactics.formation ?? '4-3-3'} setup in Week ${career.currentWeek}, what tactical approach have you prepared?`,
    `${oppClub?.name ?? 'Your opponents'} line up in a ${oppClub?.tactics.formation ?? '4-3-3'} for Week ${career.currentWeek}. Where do you see the biggest spaces to exploit?`,
    `Ahead of Week ${career.currentWeek} against ${oppClub?.name ?? 'the opposition'}, what key tactical detail dominated ${userClub.name}'s training sessions?`,
  ];

  // Q1: Tactical & Rivalry / Crisis opener
  questionPool.push({
    id: 'q_main_context',
    topicKey: isDerby ? 'derby_rivalry' : isCrisis ? 'crisis_pressure' : isStreak ? 'unbeaten_streak' : 'tactical_matchup',
    journalist: j1.name,
    outlet: j1.outlet,
    isTrap: isDerby || isCrisis,
    questionId: isDerby && oppClub
      ? `Atmosfer Derby panas melawan ${oppClub.name} sudah terasa di seluruh kota! Mampukah ${userClub.name} meredam skema ${oppClub.tactics.formation} mereka di bawah tekanan stadion penuh?`
      : isCrisis
      ? `Tekanan suporter meningkat setelah tren buruk belakangan ini (peringkat #${streak.rank}). Apakah Anda masih yakin taktik ${userClub.tactics.formation} Anda adalah jawaban yang tepat?`
      : isStreak
      ? `Rekor impresif ${streak.wins > 0 ? `${streak.wins} kemenangan beruntun` : `${streak.unbeaten} laga tak terkalahkan`} membawa ${userClub.name} ke posisi #${streak.rank}. Bagaimana menjaga skuad agar tidak jemawa menghadapi ${oppClub?.name ?? 'lawan'}?`
      : preOpenersId[preSeedNum % preOpenersId.length],
    questionEn: isDerby && oppClub
      ? `Derby fever against ${oppClub.name} has gripped the city! Can ${userClub.name} neutralize their ${oppClub.tactics.formation} under cauldron-like pressure?`
      : isCrisis
      ? `Fan pressure is mounting after your recent slump (rank #${streak.rank}). Are you still convinced your ${userClub.tactics.formation} blueprint is the right path?`
      : isStreak
      ? `An impressive run (${streak.wins > 0 ? `${streak.wins} straight wins` : `${streak.unbeaten} unbeaten`}) has lifted ${userClub.name} to #${streak.rank}. How do you prevent complacency against ${oppClub?.name ?? 'your next opponent'}?`
      : preOpenersEn[preSeedNum % preOpenersEn.length],
    options: [
      {
        id: 'q1_passionate',
        tone: 'Passionate',
        textId: isDerby
          ? `Derby dimenangkan dengan hati, nyali, dan kebanggaan lambang di dada! Kami siap tempur total untuk suporter!`
          : isCrisis
          ? `Badai seperti ini justru menguji karakter sejati kami. Kami bersatu di ruang ganti dan akan membalikkan keadaan!`
          : `Kami sedang dalam momentum luar biasa — anak-anak lapar untuk terus menekan dan menghibur suporter!`,
        textEn: isDerby
          ? `Derbies are won with heart, courage, and pride for the badge! We are ready for an all-out battle for the fans!`
          : isCrisis
          ? `Storms like this reveal true character. This dressing room is united and ready to turn the tide!`
          : `We are riding tremendous momentum — the squad is hungry to keep pushing and thrill the supporters!`,
        moraleDelta: isDerby ? 7 : 5,
        boardDelta: 1,
        mediaHeatDelta: 10,
        quoteId: isDerby
          ? `"Derby ini milik suporter kami — kami akan bertarung habis-habisan demi harga diri klub!"`
          : `"Ruang ganti kami solid dan siap menunjukkan karakter sejati di lapangan!"`,
        quoteEn: isDerby
          ? `"This derby belongs to our fans — we will fight for every blade of grass for club pride!"`
          : `"Our dressing room is united and ready to prove our real character on the pitch!"`,
        reactionSpeakerId: 'Kapten & Ruang Ganti',
        reactionSpeakerEn: 'Captain & Dressing Room',
        reactionId: 'Semangat pemain langsung terangkat; para pemimpin tim menyuarakan dukungan penuh.',
        reactionEn: 'Squad morale surges immediately as team leaders rally behind your rally cry.',
      },
      {
        id: 'q1_mindgames',
        tone: 'MindGames',
        textId: oppClub
          ? `Pelatih ${oppClub.name} mungkin terlihat percaya diri, tapi semua orang tahu pola ${oppClub.tactics.formation} mereka mudah terbaca saat ditekan tinggi.`
          : `Lawan kami jelas jauh lebih tertekan daripada kami — beban ekspektasi sepenuhnya ada di pundak mereka.`,
        textEn: oppClub
          ? `${oppClub.name}’s boss may sound confident, yet everyone can see their ${oppClub.tactics.formation} cracks under sustained high pressing.`
          : `All the pressure sits squarely on our opponents’ shoulders — not ours.`,
        moraleDelta: 3,
        boardDelta: 0,
        rivalPressureDelta: 6,
        mediaHeatDelta: 20,
        quoteId: oppClub
          ? `"${oppClub.name} terlalu mudah ditebak saat ditekan — mari lihat apakah mereka sanggup menahan tempo kami."`
          : `"Beban tekanan sepenuhnya ada di kubu lawan pekan ini."`,
        quoteEn: oppClub
          ? `"${oppClub.name} become predictable under pressure — let’s see if they can handle our tempo."`
          : `"All the pressure sits firmly on our opponents this week."`,
        reactionSpeakerId: oppClub ? `Kubu ${oppClub.name}` : 'Kubu Lawan',
        reactionSpeakerEn: oppClub ? `${oppClub.name} Camp` : 'Opposition Camp',
        reactionId: 'Perang urat syaraf Anda memicu kegaduhan di kubu lawan dan menjadi tajuk utama media!',
        reactionEn: 'Your mind-games rattle the rival camp and dominate the evening sports headlines!',
        followUp: {
          journalist: j4.name,
          outlet: j4.outlet,
          isTrap: true,
          questionId: oppClub
            ? `Pernyataan berani! Bukankah meremehkan ${oppClub.name} justru bisa menjadi bahan bakar balas dendam bagi mereka di ruang ganti?`
            : 'Apakah Anda tidak khawatir pernyataan tajam ini justru memicu reaksi keras dari lawan?',
          questionEn: oppClub
            ? `Bold claim! Aren’t you worried dismissing ${oppClub.name} like that will pin your quote straight onto their dressing-room wall?`
            : 'Aren’t you worried those sharp words will just fire up the opposition?',
          options: [
            {
              id: 'q1_fu_double',
              tone: 'Assertive',
              textId: 'Silakan tempel kutipan saya di ruang ganti mereka. Kami buktikan siapa yang lebih siap di atas rumput!',
              textEn: 'They can pin my quote on their wall if they like. We will settle it on the grass!',
              moraleDelta: 5,
              boardDelta: 1,
              rivalPressureDelta: 5,
              mediaHeatDelta: 14,
              quoteId: `"Silakan tempel ucapan saya di dinding ruang ganti mereka — kami buktikan di lapangan!"`,
              quoteEn: `"Pin my words on their dressing-room wall — we’ll prove it on the pitch!"`,
              reactionSpeakerId: 'Media Nasional',
              reactionSpeakerEn: 'National Press',
              reactionId: 'Tensi jelang kick-off melonjak drastis! Ruang ganti Anda makin bergelora.',
              reactionEn: 'Pre-match tension skyrockets! Your squad feeds off your fearless swagger.',
            },
            {
              id: 'q1_fu_cool',
              tone: 'Calm',
              textId: 'Saya tidak meremehkan siapa pun — itu murni pengamatan taktik. Kami tetap menghormati kualitas mereka.',
              textEn: 'I am not disrespecting anyone — that is purely tactical analysis. We respect their quality.',
              moraleDelta: 2,
              boardDelta: 2,
              rivalPressureDelta: 2,
              mediaHeatDelta: -6,
              quoteId: `"Itu murni analisis taktik, bukan meremehkan — respek kami tetap tinggi."`,
              quoteEn: `"That is pure tactical observation, not disrespect — our respect remains high."`,
              reactionSpeakerId: 'Direksi Klub',
              reactionSpeakerEn: 'Club Board',
              reactionId: 'Anda berhasil mendinginkan jebakan media tanpa kehilangan kendali narasi.',
              reactionEn: 'You defuse the media trap cleanly while keeping control of the narrative.',
            },
          ],
        },
      },
      {
        id: 'q1_calm',
        tone: 'Calm',
        textId: `Kami sudah memetakan celah ruang di latihan sepanjang pekan. Kunci laga ini adalah disiplin struktur dan ketenangan mengambil keputusan.`,
        textEn: `We mapped out the key spaces all week in training. Structural discipline and calm decision-making will decide this match.`,
        moraleDelta: 3,
        boardDelta: 3,
        mediaHeatDelta: -4,
        quoteId: `"Disiplin struktur taktik dan ketenangan di momen krusial akan menentukan hasil pertandingan."`,
        quoteEn: `"Tactical discipline and composure in decisive moments will decide this fixture."`,
        reactionSpeakerId: 'Staf Analisis & Dewan',
        reactionSpeakerEn: 'Analysts & Board',
        reactionId: 'Pendekatan terukur membuat skuad tetap fokus tanpa tekanan berlebihan.',
        reactionEn: 'Measured composure keeps the players focused without needless pressure.',
      },
      {
        id: 'q1_cautious',
        tone: 'Cautious',
        textId: isCrisis
          ? 'Kami harus realistis. Fokus pertama adalah merapatkan pertahanan dan tidak kebobolan gol mudah.'
          : 'Lawan memiliki transisi berbahaya. Satu kelengahan saja bisa membuat kami pulang dengan tangan hampa.',
        textEn: isCrisis
          ? 'We must be realistic. Priority one is tightening our defensive block and stopping soft goals.'
          : 'They are lethal in transition. One lapse in concentration could leave us empty-handed.',
        moraleDelta: 0,
        boardDelta: 1,
        mediaHeatDelta: -2,
        quoteId: `"Kerapian pertahanan dan kewaspadaan penuh jadi prioritas utama kami."`,
        quoteEn: `"Defensive solidity and total concentration are our top priorities."`,
        reactionSpeakerId: 'Lini Pertahanan',
        reactionSpeakerEn: 'Defensive Unit',
        reactionId: 'Para bek merespons pesan kehati-hatian, meski pemain depan terasa kurang terbakar.',
        reactionEn: 'Defenders nod at the emphasis on solidity, though attackers stay muted.',
      },
    ],
  });

  // Q2: Varied Player Spotlight / Injury / Youth / Scoring Form question (anti-repetition)
  const candidateTopics: Array<{ key: string; q: PressQuestion }> = [];

  if (injuredStar && !recentKeys.has('injury_crisis')) {
    candidateTopics.push({
      key: 'injury_crisis',
      q: {
        id: 'q_injury',
        topicKey: 'injury_crisis',
        focusPlayerId: injuredStar.id,
        journalist: j2.name,
        outlet: j2.outlet,
        questionId: `Absennya ${injuredStar.name} karena cedera (${injuredStar.injuryDays} hari lagi) tentu pukulan berat. Seberapa besar pengaruhnya pada rencana permainan Anda?`,
        questionEn: `Losing ${injuredStar.name} to injury (${injuredStar.injuryDays} days left) is a setback. How deeply does that disrupt your game plan?`,
        options: [
          {
            id: 'qi_depth',
            tone: 'Passionate',
            textId: `Kami punya kedalaman skuad yang kuat! Ini panggung emas bagi pemain pelapis untuk membuktikan kualitasnya.`,
            textEn: `We have real squad depth! This is a golden stage for squad players to step up and shine.`,
            moraleDelta: 5,
            boardDelta: 2,
            mediaHeatDelta: 2,
            quoteId: `"Absennya satu pemain membuka panggung bagi pahlawan baru di skuad kami!"`,
            quoteEn: `"One absence opens the stage for a new hero in our squad to step up!"`,
            reactionSpeakerId: 'Pemain Pelapis',
            reactionSpeakerEn: 'Squad Players',
            reactionId: 'Pemain cadangan termotivasi tinggi menyambut peluang tampil di Starting XI.',
            reactionEn: 'Fringe players feel fired up by your vote of confidence.',
          },
          {
            id: 'qi_medical',
            tone: 'Calm',
            textId: `Tim medis bekerja ekstra keras untuk pemulihan ${injuredStar.name}. Kami tidak akan mengambil risiko yang memperparah cederanya.`,
            textEn: `Our medical team is working tirelessly on ${injuredStar.name}’s recovery. We will never rush a player back at risk.`,
            moraleDelta: 2,
            boardDelta: 2,
            playerMoraleDelta: 5,
            playerTrustDelta: 6,
            mediaHeatDelta: -3,
            quoteId: `"Kesehatan jangka panjang ${injuredStar.name} jauh lebih penting daripada memaksakan satu laga."`,
            quoteEn: `"${injuredStar.name}’s long-term welfare matters far more than rushing him back for one match."`,
            reactionSpeakerId: injuredStar.name,
            reactionSpeakerEn: injuredStar.name,
            reactionId: `${injuredStar.name} sangat menghargai kepedulian Anda terhadap proses pemulihannya.`,
            reactionEn: `${injuredStar.name} deeply appreciates your care for his fitness recovery.`,
          },
        ],
      },
    });
  }

  if (youthGem && !recentKeys.has('u22_regulation_2026')) {
    candidateTopics.push({
      key: 'u22_regulation_2026',
      q: {
        id: 'q_u22',
        topicKey: 'u22_regulation_2026',
        focusPlayerId: youthGem.id,
        journalist: j2.name,
        outlet: j2.outlet,
        questionId: `Regulasi pemain lokal U-22 Liga 2026 membuat banyak mata tertuju pada ${youthGem.name} (${youthGem.age} th). Apakah ia sudah siap memikul tanggung jawab di laga besar?`,
        questionEn: `The 2026 domestic U-22 rule has put the spotlight on ${youthGem.name} (age ${youthGem.age}). Is he ready for big-match responsibility?`,
        options: [
          {
            id: 'qu_back',
            tone: 'PlayerSpotlight',
            textId: `Jika pemain cukup bagus, usia tidak masalah! ${youthGem.name} tampil luar biasa di latihan dan punya mental baja.`,
            textEn: `If you’re good enough, you’re old enough! ${youthGem.name} has been electric in training with steel mentality.`,
            moraleDelta: 3,
            boardDelta: 2,
            playerMoraleDelta: 9,
            playerTrustDelta: 8,
            mediaHeatDelta: 6,
            quoteId: `"${youthGem.name} bukan sekadar pemenuh regulasi U-22 — ia bermain karena kualitasnya!"`,
            quoteEn: `"${youthGem.name} isn’t just filling a U-22 quota — he plays on pure merit!"`,
            reactionSpeakerId: youthGem.name,
            reactionSpeakerEn: youthGem.name,
            reactionId: `Kepercayaan penuh Anda melambungkan rasa percaya diri ${youthGem.name}!`,
            reactionEn: `Your glowing backing sends ${youthGem.name}’s confidence soaring!`,
          },
          {
            id: 'qu_protect',
            tone: 'Calm',
            textId: `Ia talenta istimewa, tapi kami mengelola menit bermainnya secara bertahap agar perkembangannya optimal.`,
            textEn: `He is a special talent, and we are managing his minutes carefully for long-term development.`,
            moraleDelta: 2,
            boardDelta: 2,
            playerMoraleDelta: 3,
            mediaHeatDelta: -2,
            quoteId: `"Kami melindungi perkembangan ${youthGem.name} agar matang di waktu yang tepat."`,
            quoteEn: `"We are guiding ${youthGem.name}’s development carefully so he peaks at the right moment."`,
            reactionSpeakerId: 'Kepala Akademi',
            reactionSpeakerEn: 'Head of Youth',
            reactionId: 'Pendekatan berimbang menjaga pemain muda bebas dari tekanan media berlebihan.',
            reactionEn: 'A measured approach shields the youngster from excessive media hype.',
          },
        ],
      },
    });
  }

  // Fallback / Star player spotlight with follow-up branch
  if (starPlayer) {
    candidateTopics.push({
      key: 'star_spotlight',
      q: {
        id: 'q_star',
        topicKey: 'star_spotlight',
        focusPlayerId: starPlayer.id,
        journalist: j2.name,
        outlet: j2.outlet,
        questionId:
          hotScorer && hotScorer.seasonStats.goals >= 2
            ? `${hotScorer.name} sudah mengemas ${hotScorer.seasonStats.goals} gol musim ini. Apakah seluruh skema serangan Anda kini bertumpu padanya?`
            : `Sorotan media tertuju pada ${starPlayer.name} jelang laga ini. Apa pesan khusus Anda untuknya?`,
        questionEn:
          hotScorer && hotScorer.seasonStats.goals >= 2
            ? `${hotScorer.name} already has ${hotScorer.seasonStats.goals} goals this term. Does your entire attacking plan revolve around him?`
            : `All eyes are on ${starPlayer.name} ahead of kickoff. What specific message have you given him?`,
        options: [
          {
            id: 'qs_praise',
            tone: 'PlayerSpotlight',
            textId: `${(hotScorer?.seasonStats.goals ? hotScorer : starPlayer).name} pemain pembeda kelas atas — saat ia dalam mood terbaik, tak ada bek yang nyaman menjaganya!`,
            textEn: `${(hotScorer?.seasonStats.goals ? hotScorer : starPlayer).name} is an elite difference-maker — when he’s in the zone, no defender enjoys marking him!`,
            moraleDelta: 3,
            boardDelta: 1,
            playerMoraleDelta: 8,
            playerTrustDelta: 6,
            mediaHeatDelta: 8,
            quoteId: `"Ketika ${(hotScorer?.seasonStats.goals ? hotScorer : starPlayer).name} menemukan ritmenya, ia hampir mustahil dihentikan!"`,
            quoteEn: `"When ${(hotScorer?.seasonStats.goals ? hotScorer : starPlayer).name} finds his rhythm, he is virtually unplayable!"`,
            reactionSpeakerId: (hotScorer?.seasonStats.goals ? hotScorer : starPlayer).name,
            reactionSpeakerEn: (hotScorer?.seasonStats.goals ? hotScorer : starPlayer).name,
            reactionId: 'Pemain bintang Anda makin percaya diri dan tajam menjelang kick-off.',
            reactionEn: 'Your star man walks into matchday brimming with confidence.',
          },
          {
            id: 'qs_team',
            tone: 'Calm',
            textId: 'Kami tidak pernah bergantung pada satu pemain. Ancaman bisa datang dari lini kedua, sayap, maupun bola mati.',
            textEn: 'We never rely on one individual. Threats come from midfield runners, flanks, and set pieces alike.',
            moraleDelta: 4,
            boardDelta: 2,
            mediaHeatDelta: -2,
            quoteId: `"Kekuatan ${userClub.name} terletak pada ancaman kolektif dari setiap lini."`,
            quoteEn: `"${userClub.name}’s strength lies in collective threats from every zone of the pitch."`,
            reactionSpeakerId: 'Ruang Ganti',
            reactionSpeakerEn: 'Dressing Room',
            reactionId: 'Keseimbangan ego terjaga baik di seluruh lini skuad.',
            reactionEn: 'Team harmony stays strong across all departments.',
          },
          {
            id: 'qs_demand',
            tone: 'Assertive',
            textId: 'Ia memang bertalenta, tapi saya tetap menuntut etos kerja bertahan yang sama kerasnya seperti rekan lain.',
            textEn: 'He is talented, no doubt, yet I demand the exact same defensive work rate as everyone else.',
            moraleDelta: 2,
            boardDelta: 2,
            playerMoraleDelta: -1,
            playerTrustDelta: 3,
            mediaHeatDelta: 6,
            quoteId: `"Di tim saya tidak ada penumpang — bintang sekalipun wajib bekerja keras saat kehilangan bola."`,
            quoteEn: `"There are no passengers in my side — even stars must press when we lose the ball."`,
            reactionSpeakerId: 'Gelandang & Bek',
            reactionSpeakerEn: 'Midfield & Defense',
            reactionId: 'Rekan setim menghormati standar adil yang Anda terapkan untuk semua pemain.',
            reactionEn: 'Teammates respect your fair, no-privileges standard across the roster.',
          },
        ],
      },
    });
  }

  const thirdVariants: PressQuestion[] = [
    {
      id: 'q_2026_tactics',
      topicKey: 'modern_2026_tactics',
      journalist: j3.name,
      outlet: j3.outlet,
      questionId: `Sepak bola Indonesia & Asia kian mengandalkan pressing tinggi dan build-up modern dari kiper. Apakah ${userClub.name} siap beradaptasi penuh dengan tuntutan tempo cepat itu?`,
      questionEn: `Modern Indonesian and Asian football increasingly demands high pressing and build-up from the keeper. Is ${userClub.name} ready for that relentless tempo?`,
      options: [
        {
          id: 'qt_modern',
          tone: 'Assertive',
          textId: 'Kami bukan sekadar mengikuti tren — kami ingin menjadi tolok ukur sepak bola modern di Indonesia!',
          textEn: 'We aren’t just following trends — we intend to set the benchmark for modern football in Indonesia!',
          moraleDelta: 4,
          boardDelta: 3,
          mediaHeatDelta: 8,
          quoteId: `"${userClub.name} ingin menjadi tolok ukur taktik modern di Liga Indonesia!"`,
          quoteEn: `"${userClub.name} aims to set the tactical benchmark in Indonesian football!"`,
          reactionSpeakerId: 'Pengamat & Direksi',
          reactionSpeakerEn: 'Pundits & Board',
          reactionId: 'Visi progresif Anda mendapat apresiasi luas dari direksi dan kolom analis taktik.',
          reactionEn: 'Your progressive vision earns praise from both the board and tactical columnists.',
        },
        {
          id: 'qt_pragmatic',
          tone: 'Calm',
          textId: 'Taktik modern hebat, tapi kemenangan selalu datang dari kecerdasan membaca lawan — kadang kita menekan, kadang kita mengontrol ruang.',
          textEn: 'Modern trends are great, yet winning always comes from reading the opponent — sometimes pressing, sometimes controlling space.',
          moraleDelta: 3,
          boardDelta: 2,
          mediaHeatDelta: 0,
          quoteId: `"Fleksibilitas adalah kunci — taktik harus melayani pemain, bukan sebaliknya."`,
          quoteEn: `"Flexibility is key — tactics must serve the players, never the reverse."`,
          reactionSpeakerId: 'Ruang Ganti',
          reactionSpeakerEn: 'Dressing Room',
          reactionId: 'Pemain merasa nyaman dengan pendekatan taktik yang adaptif.',
          reactionEn: 'Players feel comfortable with your adaptable, pragmatic approach.',
        },
        {
          id: 'qt_nc',
          tone: 'NoComment',
          textId: 'Saya tidak akan membocorkan rencana taktik kami kepada lawan di ruangan ini.',
          textEn: 'I am not going to hand our tactical blueprint to the opposition in this room.',
          moraleDelta: 1,
          boardDelta: 1,
          rivalPressureDelta: 2,
          mediaHeatDelta: 5,
          quoteId: `"Rencana taktik kami akan terlihat saat peluit kick-off berbunyi."`,
          quoteEn: `"Our tactical blueprint will be revealed when the kickoff whistle blows."`,
          reactionSpeakerId: j3.outlet,
          reactionSpeakerEn: j3.outlet,
          reactionId: 'Kerahasiaan taktik terjaga rapat menjelang pertandingan.',
          reactionEn: 'Your tactical cards remain firmly hidden ahead of matchday.',
        },
      ],
    },
    {
      id: 'q_2026_garuda_asia',
      topicKey: 'garuda_asia_2026',
      journalist: j3.name,
      outlet: j3.outlet,
      questionId: `Klub-klub J1 League, Thai League hingga Saudi Pro League kian aktif memantau Liga Indonesia musim ini. Bagaimana Anda menjaga fokus pemain di tengah sorotan scout Asia?`,
      questionEn: `Scouts from the J1 League, Thai League, and Saudi Pro League are closely watching Liga Indonesia this season. How do you keep players focused amidst Asian interest?`,
      options: [
        {
          id: 'qa_pride',
          tone: 'Passionate',
          textId: 'Justru itu bukti kualitas liga kita naik kelas! Jika pemain tampil gemilang bersama kami, pintu Timnas dan Asia terbuka lebar.',
          textEn: 'That proves our league is leveling up! If players shine for us, the doors to the National Team and Asia swing wide open.',
          moraleDelta: 5,
          boardDelta: 2,
          mediaHeatDelta: 4,
          quoteId: `"Sorotan scout Asia memacu pemain kami tampil di level tertinggi setiap pekan!"`,
          quoteEn: `"Asian scouting attention pushes our players to perform at their peak every week!"`,
          reactionSpeakerId: 'Pemain Inti',
          reactionSpeakerEn: 'First-Team Core',
          reactionId: 'Skuad termotivasi menjadikan laga berikutnya sebagai panggung pembuktian.',
          reactionEn: 'The squad feels motivated to treat every match as a showcase.',
        },
        {
          id: 'qa_focus',
          tone: 'Assertive',
          textId: 'Siapa pun yang pikirannya sudah terbang ke klub lain tidak akan masuk daftar susunan pemain saya!',
          textEn: 'Anyone whose head is already at another club will not make my matchday squad!',
          moraleDelta: 1,
          boardDelta: 3,
          mediaHeatDelta: 12,
          quoteId: `"Hanya pemain dengan komitmen 100% untuk ${userClub.name} yang akan turun ke lapangan!"`,
          quoteEn: `"Only players with 100% commitment to ${userClub.name} will step onto the pitch!"`,
          reactionSpeakerId: 'Direksi Klub',
          reactionSpeakerEn: 'Club Board',
          reactionId: 'Ketegasan Anda mendapat dukungan kuat dari manajemen dan suporter.',
          reactionEn: 'Your firm discipline draws strong support from both board and fans.',
        },
      ],
    },
  ];

  const unifiedPreCandidates: PressTopicCandidate[] = [
    ...buildPreMatchTopicCandidates(career, userClub, oppClub, squad, starPlayer, youthGem),
    ...candidateTopics.map((item) => ({
      topicKey: item.key,
      priority: item.key === 'injury_crisis' ? 85 : item.key === 'u22_regulation_2026' ? 76 : 74,
      build: (j: { name: string; outlet: string }) => ({
        ...item.q,
        journalist: j.name,
        outlet: j.outlet,
      }),
    })),
    ...thirdVariants.map((variant) => ({
      topicKey: variant.topicKey ?? variant.id,
      priority: 66,
      build: (j: { name: string; outlet: string }) => ({
        ...variant,
        journalist: j.name,
        outlet: j.outlet,
      }),
    })),
  ];

  const selectedPreExtras = selectFreshTopics(
    unifiedPreCandidates,
    recentKeys,
    preSeedNum,
    2,
    JOURNALISTS,
  );
  questionPool.push(...selectedPreExtras);

  const titleMap: Record<PressContext, { id: string; en: string; subId: string; subEn: string }> = {
    PRE_MATCH: {
      id: `Konferensi Pers Pra-Laga: ${userClub.shortName} vs ${oppClub?.shortName ?? 'Lawan'}`,
      en: `Pre-Match Press Conference: ${userClub.shortName} vs ${oppClub?.shortName ?? 'Opponent'}`,
      subId: `Pekan ${career.currentWeek} · Posisi #${streak.rank} ${TIER_LABELS[userClub.tier].short}`,
      subEn: `Week ${career.currentWeek} · Ranked #${streak.rank} in ${TIER_LABELS[userClub.tier].short}`,
    },
    DERBY: {
      id: `Konferensi Pers Derby Panas: ${userClub.shortName} vs ${oppClub?.shortName ?? 'Rival'}`,
      en: `Derby Press Conference: ${userClub.shortName} vs ${oppClub?.shortName ?? 'Rival'}`,
      subId: 'Tensi rivalitas tinggi — tiap kata bisa memantik api sebelum kick-off',
      subEn: 'Rivalry tension at boiling point — every word shapes the pre-match fire',
    },
    CRISIS_OR_STREAK: isCrisis
      ? {
          id: `Sorotan Media & Tekanan: ${userClub.name} di Bawah Evaluasi`,
          en: `Media Scrutiny: ${userClub.name} Under Pressure`,
          subId: `Ruang media penuh pertanyaan tajam di posisi #${streak.rank}`,
          subEn: `Press room loaded with tough questions at rank #${streak.rank}`,
        }
      : {
          id: `Sorotan Tren Positif: ${userClub.name} Melaju Kencang`,
          en: `Momentum Briefing: ${userClub.name} Flying High`,
          subId: `Rekor ${streak.wins >= 3 ? `${streak.wins} menang beruntun` : `${streak.unbeaten} laga tak terkalahkan`} jadi perbincangan nasional`,
          subEn: `${streak.wins >= 3 ? `${streak.wins} straight wins` : `${streak.unbeaten} unbeaten`} draws national media spotlight`,
        },
    POST_MATCH: {
      id: `Konferensi Pers Pasca-Laga`,
      en: `Post-Match Press Conference`,
      subId: 'Reaksi langsung seusai 90 menit',
      subEn: 'Immediate post-match media reaction',
    },
    TRANSFER_SAGA: {
      id: `Konferensi Pers Bursa Transfer`,
      en: `Transfer Saga Briefing`,
      subId: 'Spekulasi pasar pemain',
      subEn: 'Transfer market speculation',
    },
  };

  const meta = titleMap[context];

  return {
    id: `press_${context.toLowerCase()}_${career.currentDate}_${oppClub?.id ?? career.currentWeek}`,
    date: career.currentDate,
    context,
    titleId: meta.id,
    titleEn: meta.en,
    subtitleId: meta.subId,
    subtitleEn: meta.subEn,
    relatedClubId: oppClub?.id,
    relatedPlayerId: starPlayer?.id,
    initialMediaHeat: isDerby ? 70 : isCrisis ? 68 : isStreak ? 42 : 38,
    questions: normalizePressQuestions(questionPool, oppClub?.name),
    completed: false,
  };
}

/**
 * Resolve delegating the press conference to the club's Assistant Manager.
 * Uses real Assistant Manager `manManagement` & `tactical` attributes!
 */
export function resolveAssistantPressDelegation(
  career: CareerState,
  session: PressConferenceSession,
): {
  assistantName: string;
  moraleDelta: number;
  boardDelta: number;
  headlineId: string;
  headlineEn: string;
  summaryId: string;
  summaryEn: string;
  bodyId: string;
  bodyEn: string;
  ratingLabelId: string;
  ratingLabelEn: string;
} {
  const userClub = career.clubs[career.userClubId];
  const asst = getAssistantManager(career);
  const asstName = asst?.name ?? 'Asisten Pelatih';
  const quality = asst ? (asst.attributes.manManagement + asst.attributes.tactical) / 2 : 11;

  if (quality >= 14.5) {
    return {
      assistantName: asstName,
      moraleDelta: 4,
      boardDelta: 2,
      headlineId: `Asisten ${asstName} Tampil Meyakinkan di Ruang Media ${userClub.name}`,
      headlineEn: `Assistant ${asstName} Impresses Media in ${userClub.name} Briefing`,
      summaryId: `Mewakili ${career.managerName}, ${asstName} menepis jebakan jurnalis dengan elegan dan menjaga moral skuad tetap tinggi.`,
      summaryEn: `Standing in for ${career.managerName}, ${asstName} smoothly defused press traps and lifted squad morale.`,
      bodyId: `${asstName} menangani sesi ${session.titleId} dengan kematangan komunikasi tinggi. Para wartawan memuji kejelasan arah taktik ${userClub.name} sementara ruang ganti merespons positif dukungan sang asisten.`,
      bodyEn: `${asstName} handled the ${session.titleEn} with polished composure. Journalists praised the tactical clarity at ${userClub.name} while the dressing room reacted warmly to his backing.`,
      ratingLabelId: 'Brilian (Komunikasi Elit)',
      ratingLabelEn: 'Composed (Elite Media Handling)',
    };
  }

  if (quality >= 11) {
    return {
      assistantName: asstName,
      moraleDelta: 2,
      boardDelta: 1,
      headlineId: `${asstName} Wakili ${career.managerName} di Konferensi Pers ${userClub.name}`,
      headlineEn: `${asstName} Handles Media Duties for ${userClub.name}`,
      summaryId: `${asstName} memberikan jawaban aman dan diplomatis tanpa memicu kontroversi menjelang agenda ${userClub.name}.`,
      summaryEn: `${asstName} delivered safe, diplomatic answers without sparking controversy ahead of ${userClub.name}’s schedule.`,
      bodyId: `Mengambil alih mikrofon dari ${career.managerName}, ${asstName} menjaga atmosfer media tetap terkendali dengan menekankan kerja keras tim dan fokus menghadapi jadwal padat musim 2026/27.`,
      bodyEn: `Stepping up to the microphone for ${career.managerName}, ${asstName} kept the room calm by stressing squad unity and focus through the busy 2026/27 calendar.`,
      ratingLabelId: 'Stabil & Diplomatis',
      ratingLabelEn: 'Steady & Diplomatic',
    };
  }

  return {
    assistantName: asstName,
    moraleDelta: -2,
    boardDelta: -1,
    headlineId: `Asisten ${userClub.name} Tampak Gugup Dicecar Pertanyaan Tajam Media`,
    headlineEn: `${userClub.name} Assistant Looks Flustered Under Media Pressure`,
    summaryId: `${asstName} kesulitan menepis pertanyaan jebakan jurnalis, memicu beberapa komentar canggung soal kesiapan tim.`,
    summaryEn: `${asstName} struggled against probing follow-up questions, prompting awkward headlines about squad readiness.`,
    bodyId: `Keputusan ${career.managerName} menyerahkan konferensi pers kepada ${asstName} kurang berjalan mulus. Beberapa jawaban yang ragu-ragu sempat memancing senyum sinis wartawan dan sedikit menurunkan kepercayaan diri ruang ganti.`,
    bodyEn: `${career.managerName}’s decision to delegate media duties to ${asstName} proved bumpy, with hesitant answers inviting media skepticism and slightly denting dressing-room confidence.`,
    ratingLabelId: 'Kurang Meyakinkan',
    ratingLabelEn: 'Shaky Under Pressure',
  };
}

// ============================================================================
// 2. REAL-TIME CONTEXTUAL 2026 NEWSROOM ENGINE
// ============================================================================

export function generateOpening2026News(career: CareerState): NewsArticle[] {
  const userClub = career.clubs[career.userClubId];
  const asianGiant = career.clubs['asia_vissel_kobe'] ?? Object.values(career.clubs).find((c) => c.region === 'ASIA');
  const saudiGiant = career.clubs['asia_al_hilal'];
  const topRival = Object.values(career.clubs)
    .filter((c) => c.region !== 'ASIA' && c.tier === userClub.tier && c.id !== userClub.id)
    .sort((a, b) => b.reputation - a.reputation)[0];
  const squad = Object.values(career.players).filter((p) => p.clubId === userClub.id && !p.isAcademy);
  const starPlayer = [...squad].sort((a, b) => b.ca - a.ca)[0];
  const u22Talent = [...squad].filter((p) => p.age <= 22 && !p.isForeign).sort((a, b) => b.dynamicPa - a.dynamicPa)[0];

  const userLeagueMeta = userClub.worldLeagueId ? getLeagueMeta(userClub.worldLeagueId) : null;
  const userLeagueNameId = userLeagueMeta ? userLeagueMeta.name : TIER_LABELS[userClub.tier].id;
  const userLeagueNameEn = userLeagueMeta ? userLeagueMeta.name : TIER_LABELS[userClub.tier].en;
  const userLeagueShort = userLeagueMeta ? userLeagueMeta.shortName : TIER_LABELS[userClub.tier].short;

  const feed: NewsArticle[] = [
    {
      id: `news_open_1_${career.currentDate}`,
      date: career.currentDate,
      category: 'LEAGUE_HEADLINE',
      importance: 'major',
      source: 'ESPN FC',
      readMinutes: 2,
      tagLabelId: 'Edisi Musim 2026/27',
      tagLabelEn: '2026/27 Season Preview',
      titleId: `Era Baru ${userClub.name}: ${career.managerName} Usung Proyek Modern di Musim 2026/27`,
      titleEn: `New Era at ${userClub.name}: ${career.managerName} Launches Modern 2026/27 Project`,
      summaryId: `Manajemen ${userClub.name} mematok target ${userClub.boardExpectationId.toLowerCase()} dengan skema awal ${userClub.tactics.formation} dan tumpuan pada ${starPlayer?.name ?? 'skuad inti'}.`,
      summaryEn: `${userClub.name} board sets clear ambitions (${userClub.boardExpectationEn}) with ${userClub.tactics.formation} built around ${starPlayer?.name ?? 'the core squad'}.`,
      bodyId: `Kick-off musim 2026/27 ${userLeagueNameId} langsung menempatkan ${userClub.name} dalam sorotan tajam. Penunjukan ${career.managerName} diharapkan membawa standar pressing modern, pemanfaatan data xG, dan kedisiplinan ruang ganti sejak pekan pembuka. ${starPlayer ? `Sosok ${starPlayer.name} (CA ${starPlayer.ca}) diprediksi menjadi poros utama permainan tim.` : ''}`,
      bodyEn: `The 2026/27 ${userLeagueNameEn} campaign opens with intense scrutiny on ${userClub.name}. ${career.managerName}’s appointment signals a shift toward modern pressing structure, data-driven execution, and sharper squad cohesion. ${starPlayer ? `${starPlayer.name} (CA ${starPlayer.ca}) is tipped as the tactical centerpiece.` : ''}`,
      punditName: PUNDITS_2026[0],
      punditQuoteId: `"Jika ${career.managerName} mampu memadukan transisi cepat dengan integrasi pemain muda, ${userClub.name} bisa jadi kekuatan paling berbahaya musim ini."`,
      punditQuoteEn: `"If ${career.managerName} blends high-tempo transitions with youth integration, ${userClub.name} will be a formidable force."`,
      relatedClubIds: [userClub.id],
      relatedPlayerIds: starPlayer ? [starPlayer.id] : [],
    },
    {
      id: `news_open_garuda2026_${career.currentDate}`,
      date: career.currentDate,
      category: 'GARUDA_2026',
      importance: 'major',
      source: 'Sky Sports News',
      readMinutes: 3,
      tagLabelId: 'Sorotan Musim 2026/27',
      tagLabelEn: '2026/27 Season Watch',
      titleId: `Sorotan ${userLeagueNameId} 2026/27: Teknologi VAR Presisi, Regulasi Akademi & Radar Timnas`,
      titleEn: `${userLeagueNameEn} 2026/27 Spotlight: Precision VAR, Academy Pathways & National Team Watch`,
      summaryId: `Musim 2026/27 menghadirkan pengawasan garis offside lebih presisi serta pemantauan rutin pelatih tim nasional terhadap talenta muda${u22Talent ? ` termasuk ${u22Talent.name}` : ''}.`,
      summaryEn: `The 2026/27 campaign features stricter VAR offside calibration and active national-team scouting of young standouts${u22Talent ? ` including ${u22Talent.name}` : ''}.`,
      bodyId: `Kompetisi ${userLeagueNameId} 2026/27 memasuki babak modernisasi penuh. Penggunaan teknologi VAR semi-otomatis menuntut penyerang lebih cerdas menjaga timing lari, sementara kompetisi akademi U-19 yang hidup membuka jalur cepat menuju tim utama dan pemanggilan FIFA Matchday.`,
      bodyEn: `${userLeagueNameEn} 2026/27 enters a new era of modernization. Semi-automated VAR offside lines demand smarter forward movement, while a competitive U-19 academy circuit creates a direct fast-track to first-team football and FIFA Matchday call-ups.`,
      punditName: PUNDITS_2026[2],
      punditQuoteId: `"Pemain muda yang konsisten mencatat rating di atas 7.2 di liga pasti langsung masuk daftar pantau FIFA Matchday!"`,
      punditQuoteEn: `"Any young player sustaining ratings above 7.2 in the league will shoot straight onto the FIFA Matchday shortlist!"`,
      relatedClubIds: [userClub.id],
      relatedPlayerIds: u22Talent ? [u22Talent.id] : [],
    },
    {
      id: `news_open_asia_${career.currentDate}`,
      date: career.currentDate,
      category: 'ASIAN_MARKET',
      importance: 'standard',
      source: 'AFC Hub',
      readMinutes: 2,
      tagLabelId: 'Radar Bursa Global',
      tagLabelEn: 'Global Market Radar',
      titleId: `Scout Klub Top Eropa & Asia Perluas Jaringan Pemantauan Jelang Musim 2026/27`,
      titleEn: `Top European & Asian Clubs Expand Global Scouting Networks Ahead of 2026/27`,
      summaryId: `${asianGiant?.name ?? 'Klub papan atas'} dan ${saudiGiant?.name ?? 'raksasa kontinental'} aktif memantau talenta muda berbakat menuju persaingan kontinental & Club World Cup.`,
      summaryEn: `${asianGiant?.name ?? 'Leading clubs'} and ${saudiGiant?.name ?? 'continental giants'} expand global scouting ahead of continental and Club World Cup play.`,
      bodyId: `Persaingan bursa transfer 2026/27 diprediksi berlangsung sengit lintas konfederasi. Klub-klub papan atas Eropa dan Asia mulai mengamati wonderkid berpotensi tinggi sejak pekan pembuka musim.`,
      bodyEn: `The 2026/27 transfer market promises fierce cross-confederation competition as elite European and Asian clubs track high-potential wonderkids from the opening week.`,
      relatedClubIds: [asianGiant?.id, saudiGiant?.id].filter(Boolean) as string[],
      relatedPlayerIds: [],
    },
  ];

  if (topRival) {
    feed.push({
      id: `news_open_rival_${career.currentDate}`,
      date: career.currentDate,
      category: 'TRANSFER_RUMOR',
      importance: 'standard',
      source: 'The Athletic',
      readMinutes: 2,
      tagLabelId: 'Bursa Rival',
      tagLabelEn: 'Rival Watch',
      titleId: `Rival Sekasta Bergerak: ${topRival.name} Siapkan Skuad Beraroma ${topRival.tactics.formation} untuk Buru Gelar`,
      titleEn: `Title Rivals Move Early: ${topRival.name} Tool Up ${topRival.tactics.formation} Squad for Glory`,
      summaryId: `${topRival.name} disebut tengah memburu gelandang pengatur tempo dan penyerang tajam dari bursa domestik serta pasar internasional.`,
      summaryEn: `${topRival.name} are reportedly scouting a tempo-setting midfielder and clinical striker across domestic and international markets.`,
      bodyId: `Ambisi besar ditunjukkan ${topRival.name} jelang bergulirnya ${userLeagueShort}. Dengan reputasi ${topRival.reputation}, mereka diproyeksikan menjadi batu sandungan utama ${userClub.name} sepanjang musim.`,
      bodyEn: `${topRival.name} have signaled clear title intent ahead of ${userLeagueShort}. Backed by a ${topRival.reputation} club reputation, they loom as a major obstacle for ${userClub.name}.`,
      relatedClubIds: [topRival.id],
      relatedPlayerIds: [],
    });
  }

  return feed;
}

export function generateReactiveMatchdayNews(
  career: CareerState,
  userMatch?: MatchRecord,
): NewsArticle[] {
  const articles: NewsArticle[] = [];
  const date = career.currentDate;
  const userClub = career.clubs[career.userClubId];
  const streak = getClubFormStreak(career, userClub.id);

  // 1. Deep Tactical Post-Match Report for User's Match
  if (userMatch) {
    const h = career.clubs[userMatch.homeClubId];
    const a = career.clubs[userMatch.awayClubId];
    const isUserHome = userMatch.homeClubId === userClub.id;
    const uGoals = isUserHome ? userMatch.homeGoals : userMatch.awayGoals;
    const oGoals = isUserHome ? userMatch.awayGoals : userMatch.homeGoals;
    const uStats = isUserHome ? userMatch.homeStats : userMatch.awayStats;
    const oStats = isUserHome ? userMatch.awayStats : userMatch.homeStats;
    const opp = isUserHome ? a : h;
    const totalGoals = userMatch.homeGoals + userMatch.awayGoals;
    const winner =
      userMatch.homeGoals > userMatch.awayGoals
        ? h
        : userMatch.awayGoals > userMatch.homeGoals
        ? a
        : null;
    const motm = [...userMatch.playerRatings].sort((x, y) => y.rating - x.rating)[0];
    const goalScorers = userMatch.events
      .filter((e) => e.type === 'Goal' && e.playerId)
      .map((e) => career.players[e.playerId!]?.name)
      .filter(Boolean) as string[];
    const uniqueScorers = Array.from(new Set(goalScorers));
    const varCount = userMatch.events.filter((e) => e.type === 'VAR').length;
    const totalOffsides = (userMatch.homeStats.offsides ?? 0) + (userMatch.awayStats.offsides ?? 0);
    const pundit = pick(PUNDITS_2026, userMatch.id, 1);

    const xgStoryId =
      uGoals > uStats.xG + 0.7
        ? `Efektivitas finishing ${userClub.shortName} luar biasa (xG ${uStats.xG.toFixed(2)} berbuah ${uGoals} gol).`
        : uStats.xG > uGoals + 0.9
        ? `${userClub.shortName} sebenarnya mendominasi peluang (xG ${uStats.xG.toFixed(2)}), namun ketajaman penyelesaian akhir jadi sorotan.`
        : `Pertarungan xG berlangsung berimbang (${userMatch.homeStats.xG.toFixed(2)} vs ${userMatch.awayStats.xG.toFixed(2)}) dengan penguasaan bola ${userMatch.homeStats.possession}%–${userMatch.awayStats.possession}%.`;

    const xgStoryEn =
      uGoals > uStats.xG + 0.7
        ? `${userClub.shortName} delivered ruthless finishing (${uGoals} goals from ${uStats.xG.toFixed(2)} xG).`
        : uStats.xG > uGoals + 0.9
        ? `${userClub.shortName} created plenty (${uStats.xG.toFixed(2)} xG) yet wasteful finishing proved costly.`
        : `Expected goals stayed razor-close (${userMatch.homeStats.xG.toFixed(2)} vs ${userMatch.awayStats.xG.toFixed(2)}) with ${userMatch.homeStats.possession}%–${userMatch.awayStats.possession}% possession.`;

    articles.push({
      id: `news_match_tac_${userMatch.id}`,
      date,
      category: 'MATCH_TACTICS',
      importance: 'major',
      source: 'Taktika Indonesia',
      readMinutes: 3,
      tagLabelId: 'Bedah Laga & Taktik',
      tagLabelEn: 'Match & Tactics Analysis',
      titleId: winner
        ? isDerbyMatchup(h, a)
          ? `Derby Membara! ${winner.name} Taklukkan Rival ${userMatch.homeGoals}-${userMatch.awayGoals} di ${h.stadium}`
          : totalGoals >= 4
          ? `Drama ${totalGoals} Gol! ${winner.name} Menang ${userMatch.homeGoals}-${userMatch.awayGoals} atas ${winner.id === h.id ? a.name : h.name}`
          : `${winner.name} Kunci 3 Poin (${h.shortName} ${userMatch.homeGoals}-${userMatch.awayGoals} ${a.shortName}) Lewat Duel ${userMatch.homeFormation} vs ${userMatch.awayFormation}`
        : `Adu Taktik Tanpa Pemenang: ${h.name} ${userMatch.homeGoals}-${userMatch.awayGoals} ${a.name}`,
      titleEn: winner
        ? isDerbyMatchup(h, a)
          ? `Derby Fire! ${winner.name} Claim ${userMatch.homeGoals}-${userMatch.awayGoals} Triumph at ${h.stadium}`
          : totalGoals >= 4
          ? `${totalGoals}-Goal Thriller! ${winner.name} Prevail ${userMatch.homeGoals}-${userMatch.awayGoals}`
          : `${winner.name} Seal 3 Points (${h.shortName} ${userMatch.homeGoals}-${userMatch.awayGoals} ${a.shortName}) in ${userMatch.homeFormation} vs ${userMatch.awayFormation} Clash`
        : `Tactical Stalemate: ${h.name} ${userMatch.homeGoals}-${userMatch.awayGoals} ${a.name}`,
      summaryId: `${xgStoryId}${motm ? ` ${motm.name} dinobatkan Man of the Match (${motm.rating.toFixed(1)}).` : ''}`,
      summaryEn: `${xgStoryEn}${motm ? ` ${motm.name} claimed Man of the Match (${motm.rating.toFixed(1)}).` : ''}`,
      bodyId: `Sebanyak ${userMatch.attendance.toLocaleString('id-ID')} penonton memadati ${h.stadium} menyaksikan bentrokan taktik ${h.name} (${userMatch.homeFormation}) kontra ${a.name} (${userMatch.awayFormation}). ${uniqueScorers.length > 0 ? `Pencetak gol yang mencuri panggung: ${uniqueScorers.join(', ')}. ` : ''}${xgStoryId} ${varCount > 0 || totalOffsides >= 4 ? `Wasit dan perangkat VAR juga bekerja ekstra ketat dengan ${totalOffsides} jebakan offside${varCount > 0 ? ` serta ${varCount} tinjauan VAR krusial` : ''}.` : `Intensitas pressing tercatat di angka PPDA ${userMatch.homeStats.ppda} berbanding ${userMatch.awayStats.ppda}.`} Di klasemen sementara, ${userClub.name} kini menempati peringkat #${streak.rank}.`,
      bodyEn: `A crowd of ${userMatch.attendance.toLocaleString('en-US')} packed ${h.stadium} for the tactical duel between ${h.name} (${userMatch.homeFormation}) and ${a.name} (${userMatch.awayFormation}). ${uniqueScorers.length > 0 ? `Goalscorers on the sheet: ${uniqueScorers.join(', ')}. ` : ''}${xgStoryEn} ${varCount > 0 || totalOffsides >= 4 ? `Officials and VAR stayed busy with ${totalOffsides} offside flags${varCount > 0 ? ` and ${varCount} pivotal VAR check(s)` : ''}.` : `Pressing intensity measured ${userMatch.homeStats.ppda} vs ${userMatch.awayStats.ppda} PPDA.`} ${userClub.name} now sit #${streak.rank} in the table.`,
      punditName: pundit,
      punditQuoteId:
        uGoals > oGoals
          ? `"Struktur ${userClub.tactics.formation} ${career.managerName} terlihat makin matang — transisi mereka menyulitkan ${opp.shortName} sepanjang babak kedua."`
          : uGoals < oGoals
          ? `"${career.managerName} perlu meninjau ulang jarak antarlini saat kehilangan bola. Lawan terlalu leluasa masuk sepertiga akhir."`
          : `"Kedua pelatih saling mematikan ruang di lini tengah — duel catur taktik yang sangat berkualitas untuk Liga 2026."`,
      punditQuoteEn:
        uGoals > oGoals
          ? `"${career.managerName}’s ${userClub.tactics.formation} looks increasingly cohesive — their transitions hurt ${opp.shortName} repeatedly."`
          : uGoals < oGoals
          ? `"${career.managerName} must revisit vertical compactness out of possession; ${opp.shortName} found too much room in the final third."`
          : `"Both managers canceled out midfield pockets — a genuinely high-level 2026 tactical chess match."`,
      relatedClubIds: [h.id, a.id],
      relatedPlayerIds: motm ? [motm.playerId] : [],
    });

    // 2. Streak or Crisis Pulse Article if triggered
    if (streak.wins >= 3 || streak.losses >= 3) {
      const isHot = streak.wins >= 3;
      articles.push({
        id: `news_streak_${career.currentWeek}_${userClub.id}`,
        date,
        category: 'LEAGUE_HEADLINE',
        importance: 'major',
        source: 'Global Football Network',
        readMinutes: 2,
        tagLabelId: isHot ? 'Tren Membara' : 'Alarm Evaluasi',
        tagLabelEn: isHot ? 'Hot Streak' : 'Pressure Watch',
        titleId: isHot
          ? `Tak Terbendung! ${userClub.name} Catat ${streak.wins} Kemenangan Beruntun & Tembus #${streak.rank}`
          : `Alarm Bahaya di ${userClub.name}: ${streak.losses} Kekalahan Beruntun, Kursi ${career.managerName} Disorot`,
        titleEn: isHot
          ? `Unstoppable! ${userClub.name} Make It ${streak.wins} Wins in a Row to Hit #${streak.rank}`
          : `Alarm Bells at ${userClub.name}: ${streak.losses} Straight Defeats Put ${career.managerName} Under Scrutiny`,
        summaryId: isHot
          ? `Konsistensi skuad besutan ${career.managerName} langsung memanaskan persaingan papan atas ${TIER_LABELS[userClub.tier].short}.`
          : `Suporter menuntut perubahan cepat setelah ${userClub.name} melorot ke peringkat #${streak.rank} dengan kepercayaan dewan ${userClub.boardConfidence}%.`,
        summaryEn: isHot
          ? `${career.managerName}’s relentless form has ignited the ${TIER_LABELS[userClub.tier].short} upper-table race.`
          : `Supporters demand an urgent turnaround as ${userClub.name} slide to #${streak.rank} with board trust at ${userClub.boardConfidence}%.`,
        bodyId: isHot
          ? `Laju ${streak.wins} kemenangan beruntun membuat ${userClub.name} menjadi tim paling ditakuti di ${TIER_LABELS[userClub.tier].id} bulan ini. Kepercayaan diri ruang ganti berada di titik puncak.`
          : `Tiga hasil buruk beruntun membuat tekanan media kian keras mengarah pada ${career.managerName}. Laga pekan depan akan menjadi ujian mental sekaligus penentu arah musim klub.`,
        bodyEn: isHot
          ? `A run of ${streak.wins} consecutive victories has made ${userClub.name} the form team of ${TIER_LABELS[userClub.tier].en} this month, with dressing-room morale sky-high.`
          : `Consecutive setbacks have intensified scrutiny on ${career.managerName}. Next matchday looms as a crucial test of nerve and tactical adaptability.`,
        relatedClubIds: [userClub.id],
        relatedPlayerIds: [],
      });
    }
  }

  // 3. Biggest Upset / Thriller across the same week in domestic tier
  const thrillerWeek = userMatch?.week ?? career.currentWeek;
  const existingNewsIds = new Set((career.newsFeed ?? []).map((n) => n.id));
  const weekPlayed = career.fixtures.filter(
    (f) =>
      f.played &&
      f.week === thrillerWeek &&
      f.tier === userClub.tier &&
      f.homeClubId !== userClub.id &&
      f.awayClubId !== userClub.id,
  );
  const thriller = [...weekPlayed].sort(
    (a, b) =>
      b.homeGoals +
      b.awayGoals +
      Math.abs(b.homeGoals - b.awayGoals) -
      (a.homeGoals + a.awayGoals + Math.abs(a.homeGoals - a.awayGoals)),
  )[0];
  if (thriller && !existingNewsIds.has(`news_thriller_${thriller.id}`)) {
    const hc = career.clubs[thriller.homeClubId];
    const ac = career.clubs[thriller.awayClubId];
    if (hc && ac) {
      articles.push({
        id: `news_thriller_${thriller.id}`,
        date,
        category: 'BIG_MATCH',
        importance: 'standard',
        source: 'Suara Stadion',
        readMinutes: 2,
        tagLabelId: `Pekan ${thriller.week}`,
        tagLabelEn: `Matchweek ${thriller.week}`,
        titleId: `Sorotan ${TIER_LABELS[thriller.tier].short}: ${hc.name} ${thriller.homeGoals}-${thriller.awayGoals} ${ac.name}`,
        titleEn: `${TIER_LABELS[thriller.tier].short} Spotlight: ${hc.name} ${thriller.homeGoals}-${thriller.awayGoals} ${ac.name}`,
        summaryId: `Pertarungan terbuka di ${hc.stadium} mencuri perhatian publik dengan skor ${thriller.homeGoals}-${thriller.awayGoals} yang mengubah peta klasemen.`,
        summaryEn: `An open contest at ${hc.stadium} shook up the standings with a dramatic ${thriller.homeGoals}-${thriller.awayGoals} scoreline.`,
        bodyId: `Hasil pekan ke-${thriller.week} di ${hc.stadium} kembali memperlihatkan ketatnya persaingan ${TIER_LABELS[thriller.tier].id} musim 2026/27. Kedua tim saling menekan sejak menit awal di hadapan suporter.`,
        bodyEn: `Matchweek ${thriller.week} action at ${hc.stadium} underscored the fierce competitiveness of the 2026/27 ${TIER_LABELS[thriller.tier].en} campaign.`,
        relatedClubIds: [hc.id, ac.id],
        relatedPlayerIds: [],
      });
    }
  }

  // 4. Contextual 2026 Rotating Feature: Golden Boot / National Watch / Market Radar
  const userLeagueMetaR = userClub.worldLeagueId ? getLeagueMeta(userClub.worldLeagueId) : null;
  const leagueShortR = userLeagueMetaR ? userLeagueMetaR.shortName : TIER_LABELS[userClub.tier].short;
  const tierPlayers = Object.values(career.players).filter((p) => {
    const c = p.clubId ? career.clubs[p.clubId] : null;
    if (!c) return false;
    if (userClub.worldLeagueId) return c.worldLeagueId === userClub.worldLeagueId;
    return c.region !== 'ASIA' && c.tier === userClub.tier;
  });

  if (career.currentWeek % 3 === 0) {
    const breakoutLocal = [...tierPlayers]
      .filter((p) => !p.isForeign && p.age <= 24 && p.seasonStats.ratingCount >= 1)
      .sort(
        (a, b) =>
          b.seasonStats.ratingSum / Math.max(1, b.seasonStats.ratingCount) -
          a.seasonStats.ratingSum / Math.max(1, a.seasonStats.ratingCount),
      )[0];
    if (breakoutLocal && breakoutLocal.clubId) {
      const bc = career.clubs[breakoutLocal.clubId];
      const avgR = (breakoutLocal.seasonStats.ratingSum / Math.max(1, breakoutLocal.seasonStats.ratingCount)).toFixed(2);
      articles.push({
        id: `news_garuda_watch_${career.currentWeek}_${breakoutLocal.id}`,
        date,
        category: 'GARUDA_2026',
        importance: 'standard',
        source: 'Sky Sports News',
        readMinutes: 2,
        tagLabelId: 'Radar Timnas',
        tagLabelEn: 'National Team Watch',
        titleId: `Radar Timnas: ${breakoutLocal.name} (${bc.shortName}) Tampil Memikat dengan Rating ${avgR}`,
        titleEn: `International Watch: ${breakoutLocal.name} (${bc.shortName}) Turns Heads with ${avgR} Average Rating`,
        summaryId: `Pemain muda berusia ${breakoutLocal.age} tahun itu tampil konsisten di posisi ${breakoutLocal.position} dan digadang masuk skuad FIFA Matchday berikutnya.`,
        summaryEn: `The ${breakoutLocal.age}-year-old ${breakoutLocal.position} has shone consistently and is tipped for the next FIFA Matchday squad.`,
        bodyId: `Staf pemantau tim nasional dikabarkan hadir langsung menyaksikan performa ${breakoutLocal.name} bersama ${bc.name}. Dengan kontribusi ${breakoutLocal.seasonStats.goals} gol dan ${breakoutLocal.seasonStats.assists} assist sejauh ini, namanya makin menguat untuk panggilan internasional berikutnya.`,
        bodyEn: `National team scouts have been spotted tracking ${breakoutLocal.name} at ${bc.name}. With ${breakoutLocal.seasonStats.goals} goal(s) and ${breakoutLocal.seasonStats.assists} assist(s) so far, he is pushing hard for a senior international call-up.`,
        relatedClubIds: [bc.id],
        relatedPlayerIds: [breakoutLocal.id],
      });
    }
  } else if (career.currentWeek % 2 === 0) {
    const topScorer = [...tierPlayers]
      .filter((p) => p.seasonStats.goals > 0)
      .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];
    if (topScorer && topScorer.clubId) {
      const scClub = career.clubs[topScorer.clubId];
      articles.push({
        id: `news_scorer_${career.currentWeek}_${topScorer.id}`,
        date,
        category: 'LEAGUE_HEADLINE',
        importance: 'standard',
        source: 'Kompas Bola',
        readMinutes: 2,
        tagLabelId: 'Perebutan Top Skor',
        tagLabelEn: 'Golden Boot Race',
        titleId: `Top Skor ${leagueShortR}: ${topScorer.name} Melesat dengan ${topScorer.seasonStats.goals} Gol`,
        titleEn: `${leagueShortR} Golden Boot: ${topScorer.name} Surges Ahead on ${topScorer.seasonStats.goals} Goals`,
        summaryId: `Ketajaman penyerang ${scClub.name} tersebut kini mulai masuk radar pemandu bakat klub-klub papan atas Eropa & Asia.`,
        summaryEn: `The ${scClub.name} striker’s lethal streak is drawing scouting eyes from top European & Asian clubs.`,
        bodyId: `${topScorer.name} terus menunjukkan naluri gol mematikan bersama ${scClub.name} (nilai pasar kini ${formatIDR(topScorer.marketValue, 'id')}). Jika tren ini bertahan, klub-klub besar diprediksi mengajukan tawaran di bursa berikutnya.`,
        bodyEn: `${topScorer.name} continues to torch defenses for ${scClub.name} (now valued at ${formatIDR(topScorer.marketValue, 'en')}), with major clubs expected to test the waters next window.`,
        relatedClubIds: [scClub.id],
        relatedPlayerIds: [topScorer.id],
      });
    }
  }

  return articles;
}

/**
 * Generate a contextual mid-week daily news item (transfer rumors based on real squad needs,
 * Asian league updates, tactical columns) so the newsroom feels alive between matchdays.
 */
export function generateDailyContextualNews(career: CareerState): NewsArticle | null {
  const date = career.currentDate;
  const userClub = career.clubs[career.userClubId];
  const dayNum = Number(date.slice(-2)) || 1;
  // Trigger roughly every 3-4 days so feed stays fresh without spamming
  if (dayNum % 4 !== 0) return null;

  const squad = Object.values(career.players).filter((p) => p.clubId === userClub.id && !p.isAcademy);
  const asianClubs = Object.values(career.clubs).filter((c) => c.region === 'ASIA');
  const randomAsian = asianClubs.length > 0 ? pick(asianClubs, date, 2) : null;

  if (career.transferWindowOpen && dayNum % 8 === 0) {
    // Rumor linked to actual weakest position in user's Starting XI
    const weakestSlot = [...userClub.tactics.slots]
      .filter((s) => s.playerId && career.players[s.playerId])
      .sort((a, b) => (career.players[a.playerId!]?.ca ?? 70) - (career.players[b.playerId!]?.ca ?? 70))[0];
    const targetPos = weakestSlot?.position ?? 'ST';
    const candidate = Object.values(career.players)
      .filter((p) => p.clubId && p.clubId !== userClub.id && p.position === targetPos && p.ca >= (career.players[weakestSlot?.playerId ?? '']?.ca ?? 60) + 2)
      .sort((a, b) => a.marketValue - b.marketValue)[0];
    if (candidate && candidate.clubId) {
      const seller = career.clubs[candidate.clubId];
      return {
        id: `news_rumor_need_${date}_${candidate.id}`,
        date,
        category: 'TRANSFER_RUMOR',
        importance: 'standard',
        source: 'Tribun Analisis',
        readMinutes: 2,
        tagLabelId: 'Gosip Bursa',
        tagLabelEn: 'Transfer Whisper',
        titleId: `Rumor Bursa: ${userClub.name} Dikaitkan dengan ${candidate.name} (${targetPos}) untuk Tambal Skuad`,
        titleEn: `Market Whisper: ${userClub.name} Linked With ${candidate.name} (${targetPos}) to Bolster XI`,
        summaryId: `Pengamat melihat sektor ${targetPos} ${userClub.shortName} butuh penyegaran; bintang ${seller?.name ?? 'rival'} bervaluasi ${formatIDR(candidate.marketValue, 'id')} disebut masuk radar.`,
        summaryEn: `Pundits identify ${targetPos} as an upgrade zone for ${userClub.shortName}, linking ${seller?.name ?? 'rival'} standout (${formatIDR(candidate.marketValue, 'en')}).`,
        bodyId: `Di tengah terbukanya jendela transfer 2026/27, media mengaitkan ${userClub.name} dengan ${candidate.name} (${candidate.age} th, ${candidate.position}) milik ${seller?.name ?? 'klub rival'}. Apakah ${career.managerName} akan mengirimkan scout dan tawaran resmi?`,
        bodyEn: `With the 2026/27 transfer window open, reporters have linked ${userClub.name} with ${seller?.name ?? 'rival'} ${candidate.position} ${candidate.name} (age ${candidate.age}).`,
        relatedClubIds: [userClub.id, seller?.id].filter(Boolean) as string[],
        relatedPlayerIds: [candidate.id],
      };
    }
  }

  if (randomAsian && dayNum % 12 === 0) {
    const star = [...squad].sort((a, b) => b.ca - a.ca)[0];
    return {
      id: `news_asia_pulse_${date}_${randomAsian.id}`,
      date,
      category: 'ASIAN_MARKET',
      importance: 'standard',
      source: 'Skor Asia Desk',
      readMinutes: 2,
      tagLabelId: 'Panggung Asia 2026',
      tagLabelEn: 'Asia 2026 Desk',
      titleId: `Laporan Asia: ${randomAsian.name} (${randomAsian.country ?? 'Asia'}) Panaskan Persaingan Menuju AFC Champions League`,
      titleEn: `Asia Watch: ${randomAsian.name} (${randomAsian.country ?? 'Asia'}) Ramp Up AFC Champions League Push`,
      summaryId: `Performa impresif ${randomAsian.name} di liga domestiknya menjadi tolok ukur standar intensitas klub-klub Asia musim 2026/27.`,
      summaryEn: `${randomAsian.name}’s surging domestic campaign sets the intensity benchmark for 2026/27 Asian club competition.`,
      bodyId: `Peta kekuatan klub Asia musim 2026/27 makin kompetitif. ${randomAsian.name} dari ${randomAsian.country ?? 'Asia'} tampil agresif baik di papan klasemen maupun perburuan pemain muda ASEAN${star ? `, termasuk disebut memantau perkembangan ${star.name} di ${userClub.name}` : ''}.`,
      bodyEn: `Asia’s 2026/27 club landscape grows fiercer by the week. ${randomAsian.name} (${randomAsian.country ?? 'Asia'}) are pushing hard domestically while tracking ASEAN standouts${star ? `, reportedly keeping tabs on ${userClub.name}’s ${star.name}` : ''}.`,
      relatedClubIds: [randomAsian.id, userClub.id],
      relatedPlayerIds: star ? [star.id] : [],
    };
  }

  return null;
}
