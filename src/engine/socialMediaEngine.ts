import {
  CareerState,
  Club,
  MatchRecord,
  Player,
  SocialMediaState,
  SocialPost,
  SocialPostPersona,
  SocialPostSentiment,
} from '../types/game';
import { formatIDR } from '../i18n/translations';
import { getLeagueMeta } from '../data/globalLeagues';

const MAX_SOCIAL_POSTS = 30;

const FAN_ACCOUNTS = [
  { name: 'Matchday Ultras 94', handle: '@matchday_ultras94' },
  { name: 'North Stand Terrace', handle: '@northstand_fc' },
  { name: 'Curva Tactica', handle: '@curva_tactica' },
  { name: 'Coffee & Football', handle: '@coffeeandball' },
  { name: 'Away End Voice', handle: '@awayend_voice' },
  { name: 'Terrace Pulse', handle: '@terrace_pulse' },
  { name: 'Stadium Regular 99', handle: '@stadiumreg99' },
  { name: 'Touchline Banter', handle: '@touchlinebanter' },
];

const PUNDIT_ACCOUNTS = [
  { name: 'Tactical Board Lab', handle: '@tacticalboard_lab', verified: true },
  { name: 'Expected Goals Desk', handle: '@xg_analyticsdesk', verified: true },
  { name: 'Global Football Lab', handle: '@globalfooty_lab', verified: true },
  { name: 'High Press Weekly', handle: '@highpress_weekly', verified: false },
];

const INSIDER_ACCOUNTS = [
  { name: 'Global Mercato Wire', handle: '@global_mercato', verified: true },
  { name: 'Transfer Room Live', handle: '@transferroom_live', verified: true },
  { name: 'Continental Scout Feed', handle: '@continental_scout', verified: true },
];

function slugifyTag(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');
  return cleaned || 'GlobalTouchline';
}

function clubHandle(club: Club): string {
  const clean = club.name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 14);
  return `@${clean || club.shortName.toLowerCase()}_fc`;
}

function clubHashtag(club: Club): string {
  return `#${slugifyTag(club.name.replace(/\bFC\b|\bUnited\b/gi, '').trim() || club.shortName)}`;
}

function leagueHashtag(club: Club): string {
  if (club.worldLeagueId) {
    const meta = getLeagueMeta(club.worldLeagueId);
    if (meta?.name) return `#${slugifyTag(meta.name)}`;
  }
  if (club.tier === 'LIGA_1') return '#TopDivision';
  if (club.tier === 'LIGA_2') return '#SecondDivision';
  return '#FootballLeague';
}

function pick<T>(arr: T[], seedOffset = 0): T {
  const idx = Math.abs(Math.floor(Math.random() * arr.length) + seedOffset) % arr.length;
  return arr[idx];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function scaleEngagement(club: Club, persona: SocialPostPersona, sentiment: SocialPostSentiment) {
  const repScale = Math.max(0.35, Math.pow(club.reputation / 62, 1.8));
  const personaMult =
    persona === 'OFFICIAL' ? 2.6 : persona === 'INSIDER' ? 2.1 : persona === 'PUNDIT' ? 1.5 : 0.85;
  const moodMult = sentiment === 'CRITICAL' ? 1.25 : sentiment === 'POSITIVE' ? 1.15 : 0.9;
  const baseLikes = Math.round(randomInt(120, 950) * repScale * personaMult * moodMult);
  const reposts = Math.max(8, Math.round(baseLikes * (0.14 + Math.random() * 0.16)));
  const replies = Math.max(5, Math.round(baseLikes * (0.07 + Math.random() * 0.12)));
  return { likes: baseLikes, reposts, replies };
}

export function computeBaseFollowers(club: Club): number {
  const tierBase =
    club.tier === 'LIGA_1' ? 260_000 : club.tier === 'LIGA_2' ? 68_000 : 18_500;
  const repBonus = Math.round(Math.pow(Math.max(10, club.reputation - 38), 2.35) * 140);
  return Math.max(12_000, Math.round((tierBase + repBonus) / 100) * 100);
}

function makePost(
  club: Club,
  params: {
    id: string;
    date: string;
    timeLabel: string;
    persona: SocialPostPersona;
    authorName: string;
    handle: string;
    verified?: boolean;
    sentiment: SocialPostSentiment;
    category: SocialPost['category'];
    textId: string;
    textEn: string;
    tags: string[];
    relatedPlayerId?: string;
    relatedClubId?: string;
  },
): SocialPost {
  const eng = scaleEngagement(club, params.persona, params.sentiment);
  return {
    ...params,
    tags: Array.from(new Set(params.tags.map((t) => (t.startsWith('#') ? t : `#${t}`)))),
    likes: eng.likes,
    reposts: eng.reposts,
    replies: eng.replies,
  };
}

export function ensureSocialMediaState(career: CareerState): SocialMediaState {
  if (career.socialMedia && Array.isArray(career.socialMedia.posts) && career.socialMedia.posts.length > 0) {
    return career.socialMedia;
  }

  const userClub = career.clubs[career.userClubId];
  if (!userClub) {
    return {
      posts: [],
      followers: 50_000,
      followerDelta: 0,
      sentimentScore: 65,
      unreadCount: 0,
      lastGeneratedDate: career.currentDate,
    };
  }

  const squad = Object.values(career.players)
    .filter((p) => p.clubId === userClub.id && !p.isAcademy)
    .sort((a, b) => b.ca - a.ca);
  const starPlayer = squad[0];
  const youngProspect = squad.filter((p) => p.age <= 22).sort((a, b) => b.dynamicPa - a.dynamicPa)[0];
  const nextFix = career.fixtures
    .filter((f) => !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const nextOpp = nextFix
    ? career.clubs[nextFix.homeClubId === userClub.id ? nextFix.awayClubId : nextFix.homeClubId]
    : undefined;

  const cTag = clubHashtag(userClub);
  const lTag = leagueHashtag(userClub);
  const date = career.currentDate;
  const managerName = career.managerName;

  const seedPosts: SocialPost[] = [
    makePost(userClub, {
      id: `soc_seed_off_${userClub.id}`,
      date,
      timeLabel: '09:15',
      persona: 'OFFICIAL',
      authorName: userClub.name,
      handle: clubHandle(userClub),
      verified: true,
      sentiment: 'POSITIVE',
      category: 'SQUAD',
      textId: `Era baru di ${userClub.stadium}! Latihan hari ini dipimpin langsung oleh Coach ${managerName} dengan fokus intensitas dan kekompakan tim. Ayo kawal bersama!`,
      textEn: `A new chapter at ${userClub.stadium}! Today's session is led by Head Coach ${managerName} focusing on sharpness and squad unity. Together we push forward!`,
      tags: [cTag, lTag, '#MatchdayPrep'],
      relatedClubId: userClub.id,
    }),
    makePost(userClub, {
      id: `soc_seed_pundit_${userClub.id}`,
      date,
      timeLabel: '10:40',
      persona: 'PUNDIT',
      authorName: PUNDIT_ACCOUNTS[0].name,
      handle: PUNDIT_ACCOUNTS[0].handle,
      verified: true,
      sentiment: 'NEUTRAL',
      category: 'TACTICS',
      textId: `Menarik melihat skema ${userClub.tactics.formation} yang disiapkan ${managerName} di ${userClub.name}. Jika chemistry antar lini cepat terbangun, mereka bisa jadi kuda hitam serius musim ini.`,
      textEn: `Interesting to watch ${managerName}'s ${userClub.tactics.formation} blueprint at ${userClub.name}. If on-pitch chemistry clicks early, they could surprise plenty of rivals this season.`,
      tags: [cTag, '#AnalisisTaktik', lTag],
      relatedClubId: userClub.id,
    }),
  ];

  if (starPlayer) {
    seedPosts.push(
      makePost(userClub, {
        id: `soc_seed_fan_star_${starPlayer.id}`,
        date,
        timeLabel: '11:25',
        persona: 'FAN',
        authorName: FAN_ACCOUNTS[0].name,
        handle: FAN_ACCOUNTS[0].handle,
        sentiment: 'POSITIVE',
        category: 'SQUAD',
        textId: `Kalau ${starPlayer.name} (${starPlayer.position}) bisa jaga kebugaran dan performa stabil sepanjang musim, lini ${userClub.shortName} bakal susah dihentikan! 🔥`,
        textEn: `If ${starPlayer.name} (${starPlayer.position}) stays fit and consistent all season, ${userClub.shortName} will be seriously hard to stop! 🔥`,
        tags: [cTag, `#${slugifyTag(starPlayer.name)}`],
        relatedPlayerId: starPlayer.id,
        relatedClubId: userClub.id,
      }),
    );
  }

  if (nextOpp) {
    seedPosts.push(
      makePost(userClub, {
        id: `soc_seed_fan_next_${nextOpp.id}`,
        date,
        timeLabel: '13:05',
        persona: 'FAN',
        authorName: FAN_ACCOUNTS[2].name,
        handle: FAN_ACCOUNTS[2].handle,
        sentiment: 'NEUTRAL',
        category: 'MATCH',
        textId: `Fokus penuh ke laga berikutnya melawan ${nextOpp.name}! Jangan sampai lengah di menit awal, 3 poin wajib kita amankan buat moral ruang ganti.`,
        textEn: `All eyes on the upcoming clash against ${nextOpp.name}! Stay sharp from the opening whistle — we need a strong statement for dressing-room momentum.`,
        tags: [cTag, clubHashtag(nextOpp), lTag],
        relatedClubId: nextOpp.id,
      }),
    );
  }

  seedPosts.push(
    makePost(userClub, {
      id: `soc_seed_insider_${userClub.id}`,
      date,
      timeLabel: '14:50',
      persona: 'INSIDER',
      authorName: INSIDER_ACCOUNTS[0].name,
      handle: INSIDER_ACCOUNTS[0].handle,
      verified: true,
      sentiment: 'NEUTRAL',
      category: 'TRANSFER',
      textId: `Pantauan bursa: Tim pemandu bakat ${userClub.name} dikabarkan aktif menyaring opsi penguatan skuad di pasar domestik maupun Asia sebelum penutupan jendela transfer.`,
      textEn: `Market watch: ${userClub.name}'s scouting department is actively screening domestic and Asian targets to reinforce key positions before the window shuts.`,
      tags: ['#BursaTransfer', cTag, '#MercatoID'],
      relatedClubId: userClub.id,
    }),
  );

  if (youngProspect) {
    seedPosts.push(
      makePost(userClub, {
        id: `soc_seed_youth_${youngProspect.id}`,
        date,
        timeLabel: '16:20',
        persona: 'PUNDIT',
        authorName: PUNDIT_ACCOUNTS[1].name,
        handle: PUNDIT_ACCOUNTS[1].handle,
        verified: true,
        sentiment: 'POSITIVE',
        category: 'SQUAD',
        textId: `Nama muda wajib dipantau: ${youngProspect.name} (${youngProspect.age} thn) di ${userClub.name}. Punya potensi besar kalau dapat menit bermain reguler musim ini.`,
        textEn: `Youngster to watch: ${youngProspect.name} (${youngProspect.age}) at ${userClub.name}. Massive ceiling if given regular minutes this campaign.`,
        tags: ['#TalentaMuda', cTag, `#${slugifyTag(youngProspect.name)}`],
        relatedPlayerId: youngProspect.id,
        relatedClubId: userClub.id,
      }),
    );
  }

  const baseSentiment = Math.max(
    45,
    Math.min(82, Math.round((userClub.boardConfidence + (career.clubDynamics?.atmosphere ?? 68)) / 2)),
  );

  return {
    posts: seedPosts,
    followers: computeBaseFollowers(userClub),
    followerDelta: Math.round(computeBaseFollowers(userClub) * 0.008),
    sentimentScore: baseSentiment,
    unreadCount: 0,
    lastGeneratedDate: date,
  };
}

export function mergeSocialUpdate(
  career: CareerState,
  newPosts: SocialPost[],
  followerDelta: number,
  sentimentDelta: number,
  markUnread = true,
): SocialMediaState {
  const current = ensureSocialMediaState(career);
  const seen = new Set<string>();
  const merged: SocialPost[] = [];
  for (const post of [...newPosts, ...current.posts]) {
    if (seen.has(post.id)) continue;
    seen.add(post.id);
    merged.push(post);
    if (merged.length >= MAX_SOCIAL_POSTS) break;
  }
  return {
    posts: merged,
    followers: Math.max(5_000, current.followers + Math.round(followerDelta)),
    followerDelta: Math.round(followerDelta),
    sentimentScore: Math.max(12, Math.min(98, Math.round(current.sentimentScore + sentimentDelta))),
    unreadCount: markUnread ? Math.min(99, current.unreadCount + newPosts.length) : current.unreadCount,
    lastGeneratedDate: career.currentDate,
  };
}

export function generateMatchSocialPosts(
  career: CareerState,
  matchRecord: MatchRecord,
): SocialMediaState {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return ensureSocialMediaState(career);

  const isHome = matchRecord.homeClubId === userClub.id;
  const oppId = isHome ? matchRecord.awayClubId : matchRecord.homeClubId;
  const oppClub = career.clubs[oppId];
  const oppName = oppClub?.name ?? 'Lawan';
  const userGoals = isHome ? matchRecord.homeGoals : matchRecord.awayGoals;
  const oppGoals = isHome ? matchRecord.awayGoals : matchRecord.homeGoals;
  const diff = userGoals - oppGoals;
  const outcome: 'WIN' | 'DRAW' | 'LOSS' = diff > 0 ? 'WIN' : diff < 0 ? 'LOSS' : 'DRAW';

  const userStats = isHome ? matchRecord.homeStats : matchRecord.awayStats;
  const oppStats = isHome ? matchRecord.awayStats : matchRecord.homeStats;
  const userRatings = matchRecord.playerRatings
    .filter((r) => r.clubId === userClub.id)
    .sort((a, b) => b.rating - a.rating);
  const bestPlayer = userRatings[0];
  const worstPlayer = userRatings[userRatings.length - 1];

  const cTag = clubHashtag(userClub);
  const oTag = oppClub ? clubHashtag(oppClub) : '#Matchday';
  const lTag = leagueHashtag(userClub);
  const scoreStr = isHome
    ? `${userClub.shortName} ${matchRecord.homeGoals}-${matchRecord.awayGoals} ${oppClub?.shortName ?? 'OPP'}`
    : `${oppClub?.shortName ?? 'OPP'} ${matchRecord.homeGoals}-${matchRecord.awayGoals} ${userClub.shortName}`;

  const posts: SocialPost[] = [];
  const date = matchRecord.date || career.currentDate;
  const suffix = `${matchRecord.id}_${Date.now() % 10000}`;

  // 1. Official Full-Time Club Post
  posts.push(
    makePost(userClub, {
      id: `soc_ft_off_${suffix}`,
      date,
      timeLabel: '21:55',
      persona: 'OFFICIAL',
      authorName: userClub.name,
      handle: clubHandle(userClub),
      verified: true,
      sentiment: outcome === 'WIN' ? 'POSITIVE' : outcome === 'LOSS' ? 'CRITICAL' : 'NEUTRAL',
      category: 'MATCH',
      textId:
        outcome === 'WIN'
          ? `FULL TIME! ${scoreStr}. Tiga poin penting diamankan dengan kerja keras seluruh skuad! Terima kasih untuk dukungan luar biasa suporter malam ini.`
          : outcome === 'DRAW'
          ? `FULL TIME: ${scoreStr}. Berbagi satu poin usai duel ketat 90 menit. Kami segera evaluasi dan fokus ke laga berikutnya.`
          : `FULL TIME: ${scoreStr}. Bukan hasil yang kami harapkan malam ini. Kami menerima kritik dan berjanji bangkit lebih kuat di pertandingan selanjutnya.`,
      textEn:
        outcome === 'WIN'
          ? `FULL TIME! ${scoreStr}. Huge victory earned through relentless team effort! Thank you to every supporter backing us tonight.`
          : outcome === 'DRAW'
          ? `FULL TIME: ${scoreStr}. Points shared after a tightly contested 90 minutes. We review and push on for the next fixture.`
          : `FULL TIME: ${scoreStr}. Not the result we wanted tonight. We take responsibility and vow to bounce back stronger next match.`,
      tags: [cTag, oTag, '#FullTime'],
      relatedClubId: oppClub?.id ?? userClub.id,
    }),
  );

  // 2. Fan Reaction Post
  const fan1 = pick(FAN_ACCOUNTS, userGoals + oppGoals);
  posts.push(
    makePost(userClub, {
      id: `soc_ft_fan_${suffix}`,
      date,
      timeLabel: '22:02',
      persona: 'FAN',
      authorName: fan1.name,
      handle: fan1.handle,
      sentiment: outcome === 'WIN' ? 'POSITIVE' : outcome === 'LOSS' ? 'CRITICAL' : 'NEUTRAL',
      category: 'MATCH',
      textId:
        outcome === 'WIN' && diff >= 2
          ? `KELAS! Menang meyakinkan ${userGoals}-${oppGoals} atas ${oppName}! Permainan anak asuh Coach ${career.managerName} makin enak ditonton, gas terus papan atas!`
          : outcome === 'WIN'
          ? `Alhamdulillah 3 poin lawan ${oppName}! Memang sempat tegang di akhir laga, tapi mental juara ${userClub.shortName} berbicara malam ini!`
          : outcome === 'DRAW'
          ? `Skor ${userGoals}-${oppGoals} lawan ${oppName} lumayan lah, tapi penyelesaian akhir masih perlu diasah lagi kalau mau konsisten bersaing di ${lTag}.`
          : diff <= -2
          ? `Jujur kecewa berat kalah ${userGoals}-${oppGoals} dari ${oppName}. Lini belakang terlalu gampang ditembus, Coach ${career.managerName} wajib rombak taktik segera!`
          : `Kalah tipis ${userGoals}-${oppGoals} dari ${oppName} bikin nyesek. Padahal peluang ada, tapi kurang klinis di kotak penalti lawan.`,
      textEn:
        outcome === 'WIN' && diff >= 2
          ? `PURE CLASS! Dominant ${userGoals}-${oppGoals} win over ${oppName}! ${career.managerName}'s football is clicking beautifully — keep this charge going!`
          : outcome === 'WIN'
          ? `Massive 3 points against ${oppName}! Tense closing minutes, but ${userClub.shortName}'s mentality saw us over the line!`
          : outcome === 'DRAW'
          ? `${userGoals}-${oppGoals} against ${oppName} is a fair point, though our finishing definitely needs sharpening to push higher in ${lTag}.`
          : diff <= -2
          ? `Honestly painful watching a ${userGoals}-${oppGoals} defeat to ${oppName}. Too easy to cut open at the back — ${career.managerName} needs a tactical rethink fast!`
          : `A narrow ${userGoals}-${oppGoals} loss to ${oppName} stings. We created openings, just lacked composure inside the box.`,
      tags: [cTag, oTag, lTag],
      relatedClubId: oppClub?.id,
    }),
  );

  // 3. Pundit Tactical / xG Reaction
  const pundit = pick(PUNDIT_ACCOUNTS, matchRecord.homeGoals * 3 + matchRecord.awayGoals);
  const xgDiff = Number((userStats.xG - oppStats.xG).toFixed(2));
  const dominatedXg = xgDiff >= 0.45;
  const outplayedXg = xgDiff <= -0.45;
  posts.push(
    makePost(userClub, {
      id: `soc_ft_pundit_${suffix}`,
      date,
      timeLabel: '22:14',
      persona: 'PUNDIT',
      authorName: pundit.name,
      handle: pundit.handle,
      verified: pundit.verified,
      sentiment: outcome === 'WIN' || dominatedXg ? 'POSITIVE' : outcome === 'LOSS' ? 'CRITICAL' : 'NEUTRAL',
      category: 'TACTICS',
      textId: dominatedXg && outcome !== 'WIN'
        ? `Catatan data: ${userClub.name} sebenarnya dominan xG (${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)}) dan ${userStats.possession}% penguasaan bola, namun kurang efisien di depan gawang ${oppName}.`
        : outplayedXg && outcome === 'WIN'
        ? `Efektivitas mematikan! Meski kalah xG (${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)}), organisasi transisi ${userClub.name} sukses mencuri kemenangan dari ${oppName}.`
        : `Angka akhir ${userClub.shortName}: ${userStats.possession}% poss, ${userStats.shots} tembakan (${userStats.shotsOnTarget} on target), xG ${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)}. ${
            outcome === 'WIN'
              ? 'Struktur pressing & umpan progresif berjalan sangat rapi.'
              : 'Transisi bertahan masih menyisakan celah di half-space.'
          }`,
      textEn: dominatedXg && outcome !== 'WIN'
        ? `By the numbers: ${userClub.name} dominated xG (${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)}) with ${userStats.possession}% possession, yet failed to punish ${oppName} clinically.`
        : outplayedXg && outcome === 'WIN'
        ? `Clinical smash-and-grab! Despite trailing on xG (${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)}), ${userClub.name}'s transition game stunned ${oppName}.`
        : `Full-time metrics for ${userClub.shortName}: ${userStats.possession}% poss, ${userStats.shots} shots (${userStats.shotsOnTarget} on target), xG ${userStats.xG.toFixed(2)} vs ${oppStats.xG.toFixed(2)}. ${
            outcome === 'WIN'
              ? 'Pressing structure and progressive passing looked cohesive.'
              : 'Defensive transitions still leave gaps in the half-spaces.'
          }`,
      tags: ['#DataLaga', cTag, '#xGAnalysis'],
      relatedClubId: userClub.id,
    }),
  );

  // 4. Standout Player or Under-fire Player Spotlight
  if (bestPlayer && (bestPlayer.rating >= 7.5 || bestPlayer.goals > 0)) {
    const fan2 = pick(FAN_ACCOUNTS, 3);
    const goalTextId =
      bestPlayer.goals > 0
        ? `dengan ${bestPlayer.goals} gol`
        : bestPlayer.assists > 0
        ? `dengan ${bestPlayer.assists} assist`
        : 'sepanjang laga';
    const goalTextEn =
      bestPlayer.goals > 0
        ? `with ${bestPlayer.goals} goal${bestPlayer.goals > 1 ? 's' : ''}`
        : bestPlayer.assists > 0
        ? `with ${bestPlayer.assists} assist${bestPlayer.assists > 1 ? 's' : ''}`
        : 'all evening';
    posts.push(
      makePost(userClub, {
        id: `soc_ft_motm_${suffix}`,
        date,
        timeLabel: '22:21',
        persona: 'FAN',
        authorName: fan2.name,
        handle: fan2.handle,
        sentiment: 'POSITIVE',
        category: 'MATCH',
        textId: `MOTM mutlak hari ini: ${bestPlayer.name} (Rating ${bestPlayer.rating.toFixed(1)})! Tampil luar biasa ${goalTextId}. Wajib dikunci kontrak jangka panjang nih!`,
        textEn: `Undisputed MOTM today: ${bestPlayer.name} (Rating ${bestPlayer.rating.toFixed(1)})! Unreal display ${goalTextEn}. Lock down that contract ASAP!`,
        tags: [cTag, `#${slugifyTag(bestPlayer.name)}`, '#MOTM'],
        relatedPlayerId: bestPlayer.playerId,
        relatedClubId: userClub.id,
      }),
    );
  } else if (outcome === 'LOSS' && worstPlayer && worstPlayer.rating <= 6.2) {
    const fan2 = pick(FAN_ACCOUNTS, 5);
    posts.push(
      makePost(userClub, {
        id: `soc_ft_crit_${suffix}`,
        date,
        timeLabel: '22:24',
        persona: 'FAN',
        authorName: fan2.name,
        handle: fan2.handle,
        sentiment: 'CRITICAL',
        category: 'SQUAD',
        textId: `Performa ${worstPlayer.name} (Rating ${worstPlayer.rating.toFixed(1)}) terlihat kelelahan dan sering kehilangan bola lawan ${oppName}. Mungkin butuh rotasi di laga berikut.`,
        textEn: `${worstPlayer.name} (Rating ${worstPlayer.rating.toFixed(1)}) looked off the pace against ${oppName}. Might be time for rotation in the next fixture.`,
        tags: [cTag, `#${slugifyTag(worstPlayer.name)}`],
        relatedPlayerId: worstPlayer.playerId,
        relatedClubId: userClub.id,
      }),
    );
  }

  const baseFollowers = ensureSocialMediaState(career).followers;
  const followerDelta =
    outcome === 'WIN'
      ? Math.round(baseFollowers * (0.006 + Math.min(0.012, diff * 0.003)))
      : outcome === 'DRAW'
      ? Math.round(baseFollowers * 0.001)
      : -Math.round(baseFollowers * (0.003 + Math.min(0.008, Math.abs(diff) * 0.002)));
  const sentimentDelta =
    outcome === 'WIN' ? Math.min(10, 4 + diff * 2) : outcome === 'DRAW' ? 0 : Math.max(-11, -4 + diff * 2);

  return mergeSocialUpdate(career, posts, followerDelta, sentimentDelta, true);
}

export function generatePressSocialPosts(
  career: CareerState,
  payload: {
    sessionId: string;
    context: string;
    headlineId: string;
    headlineEn: string;
    walkedOut?: boolean;
    delegatedToAssistant?: boolean;
    rivalClubId?: string;
    focusPlayerId?: string;
    totalMoraleDelta: number;
    rivalPressureDelta: number;
  },
): SocialMediaState {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return ensureSocialMediaState(career);

  const cTag = clubHashtag(userClub);
  const rival = payload.rivalClubId ? career.clubs[payload.rivalClubId] : undefined;
  const focusPlayer = payload.focusPlayerId ? career.players[payload.focusPlayerId] : undefined;
  const date = career.currentDate;
  const suffix = `${payload.sessionId}_${Date.now() % 10000}`;

  const posts: SocialPost[] = [];
  const pundit = pick(PUNDIT_ACCOUNTS, 1);
  const fan = pick(FAN_ACCOUNTS, 2);

  if (payload.walkedOut) {
    posts.push(
      makePost(userClub, {
        id: `soc_press_walkout_p_${suffix}`,
        date,
        timeLabel: '15:18',
        persona: 'PUNDIT',
        authorName: pundit.name,
        handle: pundit.handle,
        verified: pundit.verified,
        sentiment: 'CRITICAL',
        category: 'PRESS',
        textId: `BREAKING: Coach ${career.managerName} WALK-OUT dari ruang konferensi pers ${userClub.name}! Situasi memanas — apakah ini strategi mengalihkan tekanan dari pemain atau tanda stres?`,
        textEn: `BREAKING: ${career.managerName} WALKS OUT of the ${userClub.name} press conference! Tensions boiling over — calculated deflection or cracking under pressure?`,
        tags: ['#KonferensiPers', cTag, '#DramaMedia'],
        relatedClubId: userClub.id,
        relatedPlayerId: focusPlayer?.id,
      }),
      makePost(userClub, {
        id: `soc_press_walkout_f_${suffix}`,
        date,
        timeLabel: '15:24',
        persona: 'FAN',
        authorName: fan.name,
        handle: fan.handle,
        sentiment: 'NEUTRAL',
        category: 'PRESS',
        textId: `Waduh Coach ${career.managerName} langsung cabut dari ruangan media 😅 Yang penting di lapangan nanti buktiin lewat permainan, jangan sampai ruang ganti ikut goyang.`,
        textEn: `Whoa ${career.managerName} just stormed out of the media room 😅 As long as the team responds on the pitch, we're watching closely!`,
        tags: [cTag, '#KonferensiPers'],
        relatedClubId: userClub.id,
      }),
    );
    return mergeSocialUpdate(career, posts, Math.round(userClub.reputation * 18), -5, true);
  }

  if (payload.delegatedToAssistant) {
    posts.push(
      makePost(userClub, {
        id: `soc_press_asst_${suffix}`,
        date,
        timeLabel: '15:10',
        persona: 'PUNDIT',
        authorName: pundit.name,
        handle: pundit.handle,
        verified: pundit.verified,
        sentiment: 'NEUTRAL',
        category: 'PRESS',
        textId: `Asisten Pelatih mewakili ${userClub.name} di sesi media hari ini. Pernyataan aman dan diplomatis, sementara ${career.managerName} fokus penuh di lapangan latihan.`,
        textEn: `The Assistant Manager took media duties for ${userClub.name} today — calm and diplomatic answers while ${career.managerName} stays locked in on the training pitch.`,
        tags: [cTag, '#KonferensiPers'],
        relatedClubId: userClub.id,
      }),
    );
    return mergeSocialUpdate(career, posts, 120, 1, true);
  }

  const boldMindGame = Boolean(rival && payload.rivalPressureDelta >= 3);
  const sentiment: SocialPostSentiment =
    payload.totalMoraleDelta >= 2 ? 'POSITIVE' : payload.totalMoraleDelta <= -2 ? 'CRITICAL' : 'NEUTRAL';

  posts.push(
    makePost(userClub, {
      id: `soc_press_p_${suffix}`,
      date,
      timeLabel: '15:15',
      persona: 'PUNDIT',
      authorName: pundit.name,
      handle: pundit.handle,
      verified: pundit.verified,
      sentiment,
      category: 'PRESS',
      textId: `Kutipan utama pers hari ini: "${payload.headlineId}". ${
        boldMindGame && rival
          ? `Perang urat syaraf mulai dilancarkan Coach ${career.managerName} ke kubu ${rival.name}!`
          : `Nada komunikasi ${career.managerName} jelas memberi pesan kuat ke ruang ganti ${userClub.shortName}.`
      }`,
      textEn: `Headline from today's briefing: "${payload.headlineEn}". ${
        boldMindGame && rival
          ? `${career.managerName} is turning up the psychological heat on ${rival.name}!`
          : `Clear message sent from ${career.managerName} straight into the ${userClub.shortName} dressing room.`
      }`,
      tags: [cTag, '#KonferensiPers', ...(rival ? [clubHashtag(rival)] : [])],
      relatedClubId: rival?.id ?? userClub.id,
      relatedPlayerId: focusPlayer?.id,
    }),
    makePost(userClub, {
      id: `soc_press_f_${suffix}`,
      date,
      timeLabel: '15:23',
      persona: 'FAN',
      authorName: fan.name,
      handle: fan.handle,
      sentiment,
      category: 'PRESS',
      textId:
        sentiment === 'POSITIVE'
          ? `Suka banget dengar jawaban tegas Coach ${career.managerName} di konferensi pers tadi! Bikin suporter makin optimis dan percaya sama proyek klub.`
          : sentiment === 'CRITICAL'
          ? `Pernyataan di pers barusan agak berisiko sih... semoga pemain ${userClub.shortName} nggak malah terbebani menjelang laga penting.`
          : `Pernyataan yang cukup tenang dari Coach ${career.managerName}. Kita tunggu pembuktiannya langsung di atas rumput hijau!`,
      textEn:
        sentiment === 'POSITIVE'
          ? `Loved ${career.managerName}'s confident tone in the press room today! Gives the fanbase real belief in the project.`
          : sentiment === 'CRITICAL'
          ? `That press conference answer felt a bit risky... hopefully it doesn't rattle the ${userClub.shortName} squad before kickoff.`
          : `Measured response from ${career.managerName}. Now let's see the talking done on the grass!`,
      tags: [cTag, ...(focusPlayer ? [`#${slugifyTag(focusPlayer.name)}`] : ['#SuaraSuporter'])],
      relatedPlayerId: focusPlayer?.id,
      relatedClubId: userClub.id,
    }),
  );

  const followerDelta = boldMindGame ? 850 : sentiment === 'POSITIVE' ? 420 : 140;
  const sentimentDelta = sentiment === 'POSITIVE' ? 3 : sentiment === 'CRITICAL' ? -3 : 0;
  return mergeSocialUpdate(career, posts, followerDelta, sentimentDelta, true);
}

export function generateTransferSocialPosts(
  career: CareerState,
  params: {
    kind: 'SIGNING' | 'SALE' | 'INCOMING_OFFER' | 'BOSMAN' | 'RELEASE_CLAUSE' | 'LOAN';
    player: Player;
    otherClub?: Club | null;
    fee?: number;
  },
): SocialMediaState {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return ensureSocialMediaState(career);

  const { kind, player, otherClub, fee = 0 } = params;
  const cTag = clubHashtag(userClub);
  const pTag = `#${slugifyTag(player.name)}`;
  const otherName = otherClub?.name ?? (kind === 'BOSMAN' ? 'Bosman' : 'Free Agent');
  const feeText = fee > 0 ? formatIDR(fee, 'id', true) : 'bebas transfer';
  const feeTextEn = fee > 0 ? formatIDR(fee, 'en', true) : 'free transfer';
  const date = career.currentDate;
  const suffix = `${kind}_${player.id}_${Date.now() % 10000}`;

  const insider = pick(INSIDER_ACCOUNTS, player.ca);
  const fan = pick(FAN_ACCOUNTS, player.age);
  const posts: SocialPost[] = [];

  if (kind === 'SIGNING' || kind === 'RELEASE_CLAUSE' || kind === 'LOAN') {
    posts.push(
      makePost(userClub, {
        id: `soc_tf_ins_${suffix}`,
        date,
        timeLabel: '18:05',
        persona: 'INSIDER',
        authorName: insider.name,
        handle: insider.handle,
        verified: true,
        sentiment: 'POSITIVE',
        category: 'TRANSFER',
        textId:
          kind === 'RELEASE_CLAUSE'
            ? `HERE WE GO! 🚨 ${userClub.name} resmi menebus klausul rilis ${player.name} (${player.position}) dari ${otherName} senilai ${feeText}! Langkah ambisius di bursa transfer.`
            : kind === 'LOAN'
            ? `DONE DEAL! ${userClub.name} resmi meminjam ${player.name} (${player.position}) dari ${otherName}. Tambahan kedalaman skuad yang cerdas untuk Coach ${career.managerName}.`
            : `HERE WE GO! 🚨 ${player.name} (${player.position}, ${player.age} thn) resmi berseragam ${userClub.name} dari ${otherName} (${feeText})! Dokumen tuntas dan siap merumput.`,
        textEn:
          kind === 'RELEASE_CLAUSE'
            ? `HERE WE GO! 🚨 ${userClub.name} have triggered ${player.name}'s (${player.position}) release clause from ${otherName} for ${feeTextEn}! Statement signing.`
            : kind === 'LOAN'
            ? `DONE DEAL! ${userClub.name} complete a loan swoop for ${player.name} (${player.position}) from ${otherName}. Smart depth boost for ${career.managerName}.`
            : `HERE WE GO! 🚨 ${player.name} (${player.position}, ${player.age}) officially joins ${userClub.name} from ${otherName} (${feeTextEn})! Paperwork signed and sealed.`,
        tags: ['#HereWeGo', '#BursaTransfer', cTag, pTag],
        relatedPlayerId: player.id,
        relatedClubId: otherClub?.id ?? userClub.id,
      }),
      makePost(userClub, {
        id: `soc_tf_off_${suffix}`,
        date,
        timeLabel: '18:18',
        persona: 'OFFICIAL',
        authorName: userClub.name,
        handle: clubHandle(userClub),
        verified: true,
        sentiment: 'POSITIVE',
        category: 'TRANSFER',
        textId: `SELAMAT DATANG, ${player.name.toUpperCase()}! ✍️ ${userClub.name} dengan bangga mengumumkan kedatangan ${player.name} (${player.position}). Mari ukir sejarah bersama!`,
        textEn: `WELCOME, ${player.name.toUpperCase()}! ✍️ ${userClub.name} are proud to announce the signing of ${player.name} (${player.position}). Let's write history together!`,
        tags: [cTag, pTag, '#NewSigning'],
        relatedPlayerId: player.id,
        relatedClubId: userClub.id,
      }),
      makePost(userClub, {
        id: `soc_tf_fan_${suffix}`,
        date,
        timeLabel: '18:26',
        persona: 'FAN',
        authorName: fan.name,
        handle: fan.handle,
        sentiment: player.ca >= 66 ? 'POSITIVE' : 'NEUTRAL',
        category: 'TRANSFER',
        textId:
          player.ca >= 68
            ? `BOOM!! ${player.name} masuk ${userClub.shortName}!! Manajemen & Coach ${career.managerName} nggak main-main musim ini, langsung pesan jersey! 🔥`
            : `Selamat datang ${player.name}! Semoga cepat nyetel sama skema ${userClub.tactics.formation} dan kasih kontribusi maksimal di lapangan.`,
        textEn:
          player.ca >= 68
            ? `BOOM!! ${player.name} to ${userClub.shortName}!! The board and ${career.managerName} mean business — ordering the shirt right now! 🔥`
            : `Welcome ${player.name}! Hope you settle quickly into our ${userClub.tactics.formation} setup and deliver on the pitch.`,
        tags: [cTag, pTag],
        relatedPlayerId: player.id,
        relatedClubId: userClub.id,
      }),
    );
    const boost = Math.max(600, Math.round(player.ca * 45));
    return mergeSocialUpdate(career, posts, boost, player.ca >= 68 ? 5 : 2, true);
  }

  if (kind === 'BOSMAN') {
    posts.push(
      makePost(userClub, {
        id: `soc_bosman_${suffix}`,
        date,
        timeLabel: '17:35',
        persona: 'INSIDER',
        authorName: insider.name,
        handle: insider.handle,
        verified: true,
        sentiment: 'POSITIVE',
        category: 'TRANSFER',
        textId: `EKSKLUSIF BOSMAN! ${userClub.name} sukses mengunci pra-kontrak bebas transfer untuk ${player.name} (${player.position}) dari ${otherName} untuk musim depan. Bisnis luar biasa!`,
        textEn: `BOSMAN EXCLUSIVE! ${userClub.name} have locked in a free pre-contract agreement for ${player.name} (${player.position}) from ${otherName} for next season. Shrewd business!`,
        tags: ['#BosmanDeal', '#BursaTransfer', cTag, pTag],
        relatedPlayerId: player.id,
        relatedClubId: otherClub?.id ?? userClub.id,
      }),
    );
    return mergeSocialUpdate(career, posts, 520, 3, true);
  }

  if (kind === 'SALE') {
    const isKeyPlayer = player.ca >= 68;
    posts.push(
      makePost(userClub, {
        id: `soc_sale_ins_${suffix}`,
        date,
        timeLabel: '19:10',
        persona: 'INSIDER',
        authorName: insider.name,
        handle: insider.handle,
        verified: true,
        sentiment: 'NEUTRAL',
        category: 'TRANSFER',
        textId: `RESMI: ${userClub.name} melepas ${player.name} (${player.position}) ke ${otherName} dengan nilai paket ${feeText}. Dana segar kini siap diputar kembali di bursa.`,
        textEn: `OFFICIAL: ${userClub.name} finalize the departure of ${player.name} (${player.position}) to ${otherName} in a ${feeTextEn} package. Fresh funds ready to reinvest.`,
        tags: ['#BursaTransfer', cTag, pTag],
        relatedPlayerId: player.id,
        relatedClubId: otherClub?.id,
      }),
      makePost(userClub, {
        id: `soc_sale_fan_${suffix}`,
        date,
        timeLabel: '19:22',
        persona: 'FAN',
        authorName: fan.name,
        handle: fan.handle,
        sentiment: isKeyPlayer ? 'CRITICAL' : 'NEUTRAL',
        category: 'TRANSFER',
        textId: isKeyPlayer
          ? `Sedih banget lihat ${player.name} dijual ke ${otherName} 😢 Semoga uang ${feeText} langsung dipakai beli pengganti sepadan!`
          : `Terima kasih atas jasamu, ${player.name}! Sukses di ${otherName}, keputusan bisnis yang masuk akal buat ruang gaji ${userClub.shortName}.`,
        textEn: isKeyPlayer
          ? `Gutted to see ${player.name} sold to ${otherName} 😢 That ${feeTextEn} fee better be reinvested into a top replacement!`
          : `Thank you for your service, ${player.name}! Best of luck at ${otherName} — sensible squad business for ${userClub.shortName}.`,
        tags: [cTag, pTag],
        relatedPlayerId: player.id,
        relatedClubId: otherClub?.id,
      }),
    );
    return mergeSocialUpdate(career, posts, isKeyPlayer ? -450 : 120, isKeyPlayer ? -4 : 0, true);
  }

  // INCOMING_OFFER rumor/breaking
  posts.push(
    makePost(userClub, {
      id: `soc_offer_${suffix}`,
      date,
      timeLabel: '14:12',
      persona: 'INSIDER',
      authorName: insider.name,
      handle: insider.handle,
      verified: true,
      sentiment: 'NEUTRAL',
      category: 'TRANSFER',
      textId: `RUMOR PANAS 🔥 ${otherName} resmi melayangkan tawaran ke ${userClub.name} untuk memboyong ${player.name} (${player.position})! Apakah Coach ${career.managerName} akan bertahan atau melepas?`,
      textEn: `TRANSFER ALERT 🔥 ${otherName} have tabled an official bid to ${userClub.name} for ${player.name} (${player.position})! Will ${career.managerName} hold firm or cash in?`,
      tags: ['#RumorTransfer', cTag, pTag],
      relatedPlayerId: player.id,
      relatedClubId: otherClub?.id,
    }),
  );
  return mergeSocialUpdate(career, posts, 240, 0, true);
}

export function generateDailySocialPulse(career: CareerState): SocialMediaState | null {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return null;

  const date = career.currentDate;
  const current = ensureSocialMediaState(career);
  if (current.lastGeneratedDate === date && current.posts.length >= 6) {
    return null;
  }

  // Generate a fresh pulse roughly every 3-4 days (or guaranteed on Deadline Day)
  const dayNum = Number(date.slice(-2)) || 1;
  const shouldTrigger = Boolean(career.deadlineDayActive) || dayNum % 4 === 0;
  if (!shouldTrigger) return null;

  const cTag = clubHashtag(userClub);
  const lTag = leagueHashtag(userClub);
  const suffix = `pulse_${date}`;
  const posts: SocialPost[] = [];

  if (career.deadlineDayActive) {
    const insider = INSIDER_ACCOUNTS[1];
    posts.push(
      makePost(userClub, {
        id: `soc_dl_${suffix}`,
        date,
        timeLabel: '10:30',
        persona: 'INSIDER',
        authorName: insider.name,
        handle: insider.handle,
        verified: true,
        sentiment: 'NEUTRAL',
        category: 'TRANSFER',
        textId: `DEADLINE DAY LIVE! ⏰ Telepon di kantor manajemen ${userClub.name} terus berdering. Suporter menanti apakah ada kejutan menit akhir sebelum pukul 23:00 WIB!`,
        textEn: `DEADLINE DAY LIVE! ⏰ Phones are ringing non-stop at ${userClub.name}'s HQ. Supporters are waiting to see if any late drama drops before 23:00 WIB!`,
        tags: ['#DeadlineDay', '#BursaTransfer', cTag],
        relatedClubId: userClub.id,
      }),
    );
    return mergeSocialUpdate(career, posts, 380, 0, true);
  }

  // Pick a contextual rumor or league pulse
  const shortlistPlayerId = (career.shortlistIds ?? []).find((pid) => career.players[pid]);
  const shortlistedPlayer = shortlistPlayerId ? career.players[shortlistPlayerId] : null;
  const squad = Object.values(career.players)
    .filter((p) => p.clubId === userClub.id && !p.isAcademy)
    .sort((a, b) => b.ca - a.ca);

  if (shortlistedPlayer && career.transferWindowOpen && dayNum % 8 === 0) {
    const insider = pick(INSIDER_ACCOUNTS, dayNum);
    const targetClub = shortlistedPlayer.clubId ? career.clubs[shortlistedPlayer.clubId] : null;
    posts.push(
      makePost(userClub, {
        id: `soc_rumor_${suffix}`,
        date,
        timeLabel: '12:45',
        persona: 'INSIDER',
        authorName: insider.name,
        handle: insider.handle,
        verified: true,
        sentiment: 'NEUTRAL',
        category: 'TRANSFER',
        textId: `Kabar ruang bursa: ${userClub.name} terus memantau situasi ${shortlistedPlayer.name} (${shortlistedPlayer.position}${
          targetClub ? `, ${targetClub.name}` : ''
        }). Nama ini masuk radar serius untuk memperkuat tim.`,
        textEn: `Transfer whisper: ${userClub.name} are closely monitoring ${shortlistedPlayer.name} (${shortlistedPlayer.position}${
          targetClub ? `, ${targetClub.name}` : ''
        }) as a serious recruitment option.`,
        tags: ['#RumorTransfer', cTag, `#${slugifyTag(shortlistedPlayer.name)}`],
        relatedPlayerId: shortlistedPlayer.id,
        relatedClubId: targetClub?.id,
      }),
    );
  } else {
    // Standings or Star player buzz
    const table = Object.values(career.standings)
      .filter((r) => {
        const club = career.clubs[r.clubId];
        return club && club.tier === userClub.tier && club.group === userClub.group;
      })
      .sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga));
    const userPos = table.findIndex((r) => r.clubId === userClub.id) + 1;
    const pundit = pick(PUNDIT_ACCOUNTS, dayNum);
    const injuredCount = squad.filter((p) => p.injuryDays > 0).length;

    if (injuredCount >= 3) {
      const fan = pick(FAN_ACCOUNTS, dayNum);
      posts.push(
        makePost(userClub, {
          id: `soc_med_${suffix}`,
          date,
          timeLabel: '11:20',
          persona: 'FAN',
          authorName: fan.name,
          handle: fan.handle,
          sentiment: 'CRITICAL',
          category: 'SQUAD',
          textId: `Daftar cedera ${userClub.shortName} sudah ${injuredCount} pemain nih. Semoga tim medis & rotasi latihan segera bikin skuad bugar lagi sebelum jadwal padat!`,
          textEn: `${userClub.shortName}'s injury list is up to ${injuredCount} players now. Hoping the medical staff and training rotation get everyone fit before the fixture crunch!`,
          tags: [cTag, '#SkuadBugar', lTag],
          relatedClubId: userClub.id,
        }),
      );
    } else if (userPos > 0) {
      const topHalf = userPos <= Math.max(4, Math.ceil(table.length / 3));
      posts.push(
        makePost(userClub, {
          id: `soc_tbl_${suffix}`,
          date,
          timeLabel: '13:15',
          persona: 'PUNDIT',
          authorName: pundit.name,
          handle: pundit.handle,
          verified: pundit.verified,
          sentiment: topHalf ? 'POSITIVE' : 'NEUTRAL',
          category: 'LEAGUE',
          textId: topHalf
            ? `Persaingan ${lTag} makin panas! ${userClub.name} duduk di peringkat #${userPos} dengan tren positif. Konsistensi laga tandang akan jadi penentu gelar.`
            : `${userClub.name} saat ini di posisi #${userPos} klasemen ${lTag}. Masih banyak pertandingan tersisa bagi Coach ${career.managerName} untuk mendongkrak posisi.`,
          textEn: topHalf
            ? `The ${lTag} race is heating up! ${userClub.name} sit #${userPos} with real momentum — away consistency could prove decisive.`
            : `${userClub.name} currently sit #${userPos} in ${lTag}. Plenty of football left for ${career.managerName} to climb the standings.`,
          tags: [lTag, cTag, '#Klasemen'],
          relatedClubId: userClub.id,
        }),
      );
    }
  }

  if (posts.length === 0) return null;
  return mergeSocialUpdate(career, posts, randomInt(80, 260), 0, true);
}

export function generateAwardSocialPosts(
  career: CareerState,
  params: {
    kind: 'POTW' | 'POTM' | 'MANAGER_OF_THE_MONTH' | 'POTY' | 'CUP_MVP';
    competitionLabelId: string;
    competitionLabelEn: string;
    winnerName: string;
    winnerClubId: string;
    winnerPlayerId?: string;
    periodLabelId: string;
    periodLabelEn: string;
    statSummaryId: string;
    statSummaryEn: string;
    isUserWinner: boolean;
  },
): SocialMediaState {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return ensureSocialMediaState(career);

  const winnerClub = career.clubs[params.winnerClubId];
  const cTag = winnerClub ? clubHashtag(winnerClub) : clubHashtag(userClub);
  const wTag = `#${slugifyTag(params.winnerName)}`;
  const awardTag =
    params.kind === 'POTW'
      ? '#POTW'
      : params.kind === 'POTM'
      ? '#POTM'
      : params.kind === 'MANAGER_OF_THE_MONTH'
      ? '#ManagerOfTheMonth'
      : params.kind === 'POTY'
      ? '#POTY'
      : '#MVP';

  const date = career.currentDate;
  const suffix = `aw_${params.kind}_${params.winnerClubId}_${Date.now() % 10000}`;
  const pundit = pick(PUNDIT_ACCOUNTS, params.winnerName.length);
  const fan = pick(FAN_ACCOUNTS, params.winnerName.length + 2);
  const posts: SocialPost[] = [];

  const titleId =
    params.kind === 'POTW'
      ? `Player of the Week (${params.periodLabelId})`
      : params.kind === 'POTM'
      ? `Player of the Month (${params.periodLabelId})`
      : params.kind === 'MANAGER_OF_THE_MONTH'
      ? `Manager of the Month (${params.periodLabelId})`
      : params.kind === 'POTY'
      ? `Player of the Year (${params.periodLabelId})`
      : `MVP Turnamen (${params.periodLabelId})`;

  const titleEn =
    params.kind === 'POTW'
      ? `Player of the Week (${params.periodLabelEn})`
      : params.kind === 'POTM'
      ? `Player of the Month (${params.periodLabelEn})`
      : params.kind === 'MANAGER_OF_THE_MONTH'
      ? `Manager of the Month (${params.periodLabelEn})`
      : params.kind === 'POTY'
      ? `Player of the Year (${params.periodLabelEn})`
      : `Tournament MVP (${params.periodLabelEn})`;

  posts.push(
    makePost(userClub, {
      id: `soc_aw_p_${suffix}`,
      date,
      timeLabel: '10:05',
      persona: 'PUNDIT',
      authorName: pundit.name,
      handle: pundit.handle,
      verified: true,
      sentiment: 'POSITIVE',
      category: 'LEAGUE',
      textId: `RESMI! ${params.winnerName} (${winnerClub?.name ?? ''}) dinobatkan sebagai ${titleId} ${params.competitionLabelId}! Catatan luar biasa: ${params.statSummaryId}. Layak 100%!`,
      textEn: `OFFICIAL! ${params.winnerName} (${winnerClub?.name ?? ''}) is crowned ${params.competitionLabelEn} ${titleEn}! Standout numbers: ${params.statSummaryEn}. Fully deserved!`,
      tags: [awardTag, cTag, wTag],
      relatedPlayerId: params.winnerPlayerId,
      relatedClubId: params.winnerClubId,
    }),
  );

  if (params.isUserWinner) {
    posts.push(
      makePost(userClub, {
        id: `soc_aw_off_${suffix}`,
        date,
        timeLabel: '10:15',
        persona: 'OFFICIAL',
        authorName: userClub.name,
        handle: clubHandle(userClub),
        verified: true,
        sentiment: 'POSITIVE',
        category: 'SQUAD',
        textId: `BANGGA! ${params.winnerName} membawa pulang penghargaan ${titleId} ${params.competitionLabelId} (${params.statSummaryId}). Terus jaga standar tertinggi bersama ${userClub.shortName}!`,
        textEn: `PROUD MOMENT! ${params.winnerName} brings home ${params.competitionLabelEn} ${titleEn} (${params.statSummaryEn}). Setting the standard at ${userClub.shortName}!`,
        tags: [awardTag, clubHashtag(userClub), wTag],
        relatedPlayerId: params.winnerPlayerId,
        relatedClubId: userClub.id,
      }),
      makePost(userClub, {
        id: `soc_aw_fan_${suffix}`,
        date,
        timeLabel: '10:24',
        persona: 'FAN',
        authorName: fan.name,
        handle: fan.handle,
        sentiment: 'POSITIVE',
        category: 'SQUAD',
        textId: `Nggak salah pilih! ${params.winnerName} benar-benar lagi on-fire! Penghargaan ${awardTag} ini bukti nyata proyek Coach ${career.managerName} berjalan ke arah juara!`,
        textEn: `Unstoppable form! ${params.winnerName} fully earned that ${awardTag} award — proof that ${career.managerName}'s project is building something special!`,
        tags: [awardTag, clubHashtag(userClub), wTag],
        relatedPlayerId: params.winnerPlayerId,
        relatedClubId: userClub.id,
      }),
    );
  }

  const baseFollowers = ensureSocialMediaState(career).followers;
  const followerDelta = params.isUserWinner
    ? Math.round(
        baseFollowers *
          (params.kind === 'POTY' || params.kind === 'CUP_MVP'
            ? 0.02
            : params.kind === 'MANAGER_OF_THE_MONTH' || params.kind === 'POTM'
            ? 0.015
            : 0.006),
      )
    : 120;
  const sentimentDelta = params.isUserWinner
    ? params.kind === 'POTY' || params.kind === 'CUP_MVP'
      ? 6
      : params.kind === 'MANAGER_OF_THE_MONTH' || params.kind === 'POTM'
      ? 4
      : 2
    : 0;

  return mergeSocialUpdate(career, posts, followerDelta, sentimentDelta, true);
}

export function generateTeamTalkSocialPosts(
  career: CareerState,
  params: {
    context: 'PRE_MATCH' | 'HALF_TIME';
    moraleDelta: number;
    focusDelta: number;
    branchLabelId?: string;
    branchLabelEn?: string;
    positiveCount?: number;
    negativeCount?: number;
    oppName?: string;
  },
): SocialMediaState {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return ensureSocialMediaState(career);

  const date = career.currentDate;
  const fan = pick(FAN_ACCOUNTS, params.moraleDelta + 5);
  const pundit = pick(PUNDIT_ACCOUNTS, params.focusDelta + 2);
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const cTag = clubHashtag(userClub);
  const oppRef = params.oppName ? ` vs ${params.oppName}` : '';

  const isPositive = params.moraleDelta >= 3 || (params.positiveCount ?? 0) >= 7;
  const isTense = params.moraleDelta < 0 || (params.negativeCount ?? 0) >= 4;
  const sentiment: SocialPostSentiment = isPositive
    ? 'POSITIVE'
    : isTense
    ? 'CRITICAL'
    : 'NEUTRAL';

  const momentId = params.context === 'PRE_MATCH' ? 'ruang ganti jelang laga' : 'jeda babak pertama';
  const momentEn = params.context === 'PRE_MATCH' ? 'pre-match dressing room' : 'half-time talk';
  const branchTextId = params.branchLabelId ? ` (${params.branchLabelId})` : '';
  const branchTextEn = params.branchLabelEn ? ` (${params.branchLabelEn})` : '';

  const posts: SocialPost[] = [
    makePost(userClub, {
      id: `soc_tt_fan_${suffix}`,
      date,
      timeLabel: params.context === 'PRE_MATCH' ? '14:40' : '15:52',
      persona: 'FAN',
      authorName: fan.name,
      handle: fan.handle,
      sentiment,
      category: 'MATCH',
      textId: isPositive
        ? `Kabar dari ${momentId}${oppRef}: arahan Coach ${career.managerName}${branchTextId} bikin skuad tampil penuh api! Atmosfer tribune langsung panas!`
        : isTense
        ? `Ada sedikit ketegangan dari ${momentId}${oppRef}${branchTextId}. Semoga para pemain bisa merespons cepat di lapangan!`
        : `Fokus penuh dari ${momentId}${oppRef}${branchTextId}. Sekarang waktunya pembuktian taktik di atas rumput.`,
      textEn: isPositive
        ? `Word from the ${momentEn}${oppRef}: Coach ${career.managerName}'s message${branchTextEn} fired the squad right up! Buzzing atmosphere!`
        : isTense
        ? `Rumors of a tense ${momentEn}${oppRef}${branchTextEn}. Hoping the players answer straight away on the pitch!`
        : `Steady focus out of the ${momentEn}${oppRef}${branchTextEn}. Time to execute on the grass.`,
      tags: [cTag, params.context === 'PRE_MATCH' ? '#Matchday' : '#HalfTime'],
      relatedClubId: userClub.id,
    }),
  ];

  if (isPositive || isTense) {
    posts.push(
      makePost(userClub, {
        id: `soc_tt_pun_${suffix}`,
        date,
        timeLabel: params.context === 'PRE_MATCH' ? '14:45' : '15:55',
        persona: 'PUNDIT',
        authorName: pundit.name,
        handle: pundit.handle,
        verified: pundit.verified,
        sentiment,
        category: 'TACTICS',
        textId: isPositive
          ? `Manajemen ruang ganti ${userClub.shortName} tepat sasaran (${params.positiveCount ?? 8}/11 respons positif). Perhatikan lonjakan intensitas duel di 15 menit pertama.`
          : `Nada keras dari ${userClub.shortName} bisa jadi pedang bermata dua. Respons mental pemain senior akan sangat menentukan.`,
        textEn: isPositive
          ? `Sharp man-management from ${userClub.shortName} (${params.positiveCount ?? 8}/11 positive response). Watch for sharper duel intensity in the next 15 minutes.`
          : `A tough tone from ${userClub.shortName} carries risk. How the senior core reacts mentally will decide the tempo.`,
        tags: [cTag, '#DressingRoom'],
        relatedClubId: userClub.id,
      }),
    );
  }

  const followerDelta = isPositive ? 420 : isTense ? -120 : 80;
  const sentimentDelta = isPositive ? 2 : isTense ? -2 : 0;

  return mergeSocialUpdate(career, posts, followerDelta, sentimentDelta, true);
}

export function computeTrendingTags(
  posts: SocialPost[],
  limit = 6,
): Array<{ tag: string; count: number }> {
  const map = new Map<string, number>();
  for (const post of posts.slice(0, 40)) {
    for (const raw of post.tags) {
      const tag = raw.startsWith('#') ? raw : `#${raw}`;
      map.set(tag, (map.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(map.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, limit);
}
