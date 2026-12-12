import {
  CareerState,
  Club,
  MatchRecord,
  Player,
  PressQuestion,
} from '../types/game';
import { getCompetitionLabel, getUserPrimaryCompetitionId } from './awardsEngine';

interface JournalistInfo {
  name: string;
  outlet: string;
}

export interface PressTopicCandidate {
  topicKey: string;
  priority: number; // higher = more contextually urgent
  build: (j: JournalistInfo, followUpJ: JournalistInfo) => PressQuestion;
}

function getLeagueRank(career: CareerState, clubId: string): { rank: number; total: number } {
  const club = career.clubs[clubId];
  if (!club) return { rank: 6, total: 18 };
  const rows = Object.values(career.standings)
    .filter((r) => {
      const c = career.clubs[r.clubId];
      return c && c.region !== 'ASIA' && c.tier === club.tier && c.group === club.group;
    })
    .sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga));
  const idx = rows.findIndex((r) => r.clubId === clubId);
  return { rank: idx >= 0 ? idx + 1 : 6, total: Math.max(1, rows.length) };
}

/**
 * Builds rich contextual POST-MATCH question candidates so post-match press
 * conferences react to clean sheets, MOTM heroes, xG waste/efficiency,
 * discipline, social media sentiment, and table stakes without repeating.
 */
export function buildPostMatchTopicCandidates(
  career: CareerState,
  rec: MatchRecord,
  userClub: Club,
  rival: Club | null,
): PressTopicCandidate[] {
  const isHome = rec.homeClubId === userClub.id;
  const userGoals = isHome ? rec.homeGoals : rec.awayGoals;
  const oppGoals = isHome ? rec.awayGoals : rec.homeGoals;
  const userStats = isHome ? rec.homeStats : rec.awayStats;
  const oppStats = isHome ? rec.awayStats : rec.homeStats;
  const won = userGoals > oppGoals;
  const lost = userGoals < oppGoals;
  const { rank, total } = getLeagueRank(career, userClub.id);

  const userRatings = rec.playerRatings
    .filter((r) => r.clubId === userClub.id)
    .sort((a, b) => b.rating - a.rating);
  const bestUser = userRatings[0];
  const worstUser = userRatings[userRatings.length - 1];
  const userYellows = userRatings.reduce((s, r) => s + (r.yellowCards ?? 0), 0);
  const userReds = userRatings.reduce((s, r) => s + (r.redCards ?? 0), 0);
  const xgMinusGoals = Number((userStats.xG - userGoals).toFixed(2));
  const sentiment = career.socialMedia?.sentimentScore ?? 65;

  const candidates: PressTopicCandidate[] = [];

  // 1. MOTM Hero Spotlight
  if (bestUser && (rec.motmPlayerId === bestUser.playerId || bestUser.rating >= 7.6)) {
    candidates.push({
      topicKey: 'pm_motm_hero',
      priority: rec.motmPlayerId === bestUser.playerId ? 95 : 80,
      build: (j, fj) => ({
        id: `pm_motm_${bestUser.playerId}`,
        topicKey: 'pm_motm_hero',
        focusPlayerId: bestUser.playerId,
        journalist: j.name,
        outlet: j.outlet,
        questionId: `${bestUser.name} tampil luar biasa dengan rating ${bestUser.rating.toFixed(1)}${bestUser.goals > 0 ? ` dan ${bestUser.goals} gol` : ''}${rec.motmPlayerId === bestUser.playerId ? ' serta menyabet gelar Man of the Match' : ''}. Seberapa besar pengaruhnya bagi skema tim Anda hari ini?`,
        questionEn: `${bestUser.name} was sensational with a ${bestUser.rating.toFixed(1)} rating${bestUser.goals > 0 ? ` and ${bestUser.goals} goal(s)` : ''}${rec.motmPlayerId === bestUser.playerId ? ', earning Man of the Match honors' : ''}. How vital was he to your game plan tonight?`,
        options: [
          {
            id: 'pm_motm_praise',
            tone: 'PlayerSpotlight',
            textId: `Penampilan kelas atas dari ${bestUser.name}! Ketika dia bermain dengan keberanian seperti itu, level seluruh tim ikut terangkat.`,
            textEn: `Top-class display from ${bestUser.name}! When he plays with that courage, he lifts the entire team's level.`,
            moraleDelta: 3,
            boardDelta: 1,
            playerMoraleDelta: 6,
            playerTrustDelta: 6,
            mediaHeatDelta: 4,
            quoteId: `"${bestUser.name} tampil di level tertinggi malam ini — benar-benar pembeda!"`,
            quoteEn: `"${bestUser.name} operated at an elite level tonight — a true difference-maker!"`,
            reactionSpeakerId: bestUser.name,
            reactionSpeakerEn: bestUser.name,
            reactionId: `${bestUser.name} tersenyum lebar mendengar pujian terbuka Anda dan makin percaya diri.`,
            reactionEn: `${bestUser.name} beams at your public praise and grows even more confident.`,
            followUp: {
              journalist: fj.name,
              outlet: fj.outlet,
              questionId: `Dengan performa sepanas ini, apakah Anda khawatir klub-klub besar Asia atau rival liga mulai melirik ${bestUser.name} di bursa transfer?`,
              questionEn: `With form this red-hot, are you worried rival clubs or Asian sides will try to lure ${bestUser.name} away?`,
              options: [
                {
                  id: 'pm_motm_fu_stay',
                  tone: 'Assertive',
                  textId: `${bestUser.name} adalah fondasi proyek ${userClub.name}. Dia tidak dijual dengan harga berapa pun!`,
                  textEn: `${bestUser.name} is a cornerstone of ${userClub.name}'s project. He is not for sale at any price!`,
                  moraleDelta: 3,
                  boardDelta: 2,
                  playerMoraleDelta: 4,
                  playerTrustDelta: 5,
                  mediaHeatDelta: 8,
                  quoteId: `"${bestUser.name} tidak dijual — dia jantung proyek kami di ${userClub.name}!"`,
                  quoteEn: `"${bestUser.name} is not for sale — he is the heartbeat of our project!"`,
                  reactionSpeakerId: 'Suporter & Pemain',
                  reactionSpeakerEn: 'Fans & Player',
                  reactionId: 'Pernyataan tegas Anda disambut sorakan suporter dan memperkuat loyalitas pemain.',
                  reactionEn: 'Fans love your firm stance and the player feels deeply valued.',
                },
                {
                  id: 'pm_motm_fu_calm',
                  tone: 'Calm',
                  textId: 'Minat dari luar itu hal wajar kalau pemain tampil hebat. Tugas kami adalah memastikan dia bahagia berkembang di sini.',
                  textEn: 'Outside interest is natural when players shine. Our job is keeping him happy and thriving right here.',
                  moraleDelta: 2,
                  boardDelta: 2,
                  playerTrustDelta: 3,
                  mediaHeatDelta: -2,
                  quoteId: `"Kami fokus menjaga lingkungan terbaik agar ${bestUser.name} terus berkembang bersama kami."`,
                  quoteEn: `"We focus on giving ${bestUser.name} the best environment to keep growing here."`,
                  reactionSpeakerId: 'Direksi Klub',
                  reactionSpeakerEn: 'Club Board',
                  reactionId: 'Jawaban bijak menjaga nilai tawar klub tanpa menimbulkan kegaduhan.',
                  reactionEn: 'A measured answer that protects club leverage without sparking noise.',
                },
              ],
            },
          },
          {
            id: 'pm_motm_team',
            tone: 'Calm',
            textId: `Dia layak mendapat kredit, namun kerja keras 11 pemain di lapangan yang memberinya panggung untuk bersinar.`,
            textEn: `He deserves full credit, yet it was the collective shift from all eleven players that gave him the platform to shine.`,
            moraleDelta: 4,
            boardDelta: 2,
            playerMoraleDelta: 2,
            mediaHeatDelta: -3,
            quoteId: `"Individu memenangkan sorotan, tetapi kolektivitas tim yang memenangkan pertandingan."`,
            quoteEn: `"Individuals earn headlines, but team unity wins football matches."`,
            reactionSpeakerId: 'Ruang Ganti',
            reactionSpeakerEn: 'Dressing Room',
            reactionId: 'Seluruh skuad merasa dihargai atas kerja keras kolektif mereka.',
            reactionEn: 'The entire squad appreciates recognition for the collective shift.',
          },
          {
            id: 'pm_motm_push',
            tone: 'Assertive',
            textId: `Penampilan bagus, tapi saya tahu potensinya lebih tinggi lagi. Tantangannya adalah konsisten pekan demi pekan.`,
            textEn: `A strong display, though I know his ceiling is even higher. The challenge is delivering this every single week.`,
            moraleDelta: 1,
            boardDelta: 2,
            playerMoraleDelta: 1,
            playerTrustDelta: 3,
            mediaHeatDelta: 4,
            quoteId: `"Saya tidak ingin dia cepat puas — konsistensi adalah pembeda pemain hebat."`,
            quoteEn: `"No complacency — week-in, week-out consistency separates good players from great ones."`,
            reactionSpeakerId: bestUser.name,
            reactionSpeakerEn: bestUser.name,
            reactionId: `${bestUser.name} termotivasi mempertahankan level performanya di sesi latihan berikutnya.`,
            reactionEn: `${bestUser.name} stays hungry to maintain this standard in training.`,
          },
        ],
      }),
    });
  }

  // 2. Clean Sheet Wall
  if (oppGoals === 0) {
    candidates.push({
      topicKey: 'pm_clean_sheet_wall',
      priority: 86,
      build: (j) => ({
        id: 'pm_clean_sheet',
        topicKey: 'pm_clean_sheet_wall',
        journalist: j.name,
        outlet: j.outlet,
        questionId: `Clean sheet penting hari ini melawan ${rival?.name ?? 'lawan'} dengan lawan hanya mencatat xG ${oppStats.xG.toFixed(2)}. Apa kunci solidnya lini belakang Anda?`,
        questionEn: `A crucial clean sheet against ${rival?.name ?? 'the opposition'}, restricting them to ${oppStats.xG.toFixed(2)} xG. What was the key to that defensive solidity?`,
        options: [
          {
            id: 'pm_cs_press',
            tone: 'Calm',
            textId: 'Pertahanan dimulai dari penyerang paling depan. Koordinasi jarak antar lini membuat lawan kesulitan masuk kotak penalti.',
            textEn: 'Defending starts from the front line. Compact spacing between our units suffocated their supply into the box.',
            moraleDelta: 4,
            boardDelta: 2,
            mediaHeatDelta: -2,
            quoteId: `"Clean sheet adalah hasil disiplin seluruh tim saat tanpa bola, bukan hanya empat bek belakang."`,
            quoteEn: `"Clean sheets come from all eleven players staying compact without the ball."`,
            reactionSpeakerId: 'Lini Pertahanan & Kiper',
            reactionSpeakerEn: 'Backline & Goalkeeper',
            reactionId: 'Unit pertahanan dan kiper merasa kompak serta percaya diri.',
            reactionEn: 'The defenders and goalkeeper feel rock-solid and united.',
          },
          {
            id: 'pm_cs_ambition',
            tone: 'Passionate',
            textId: 'Tim juara selalu dibangun dari pertahanan yang sulit ditembus! Kami ingin menjadikan ini identitas klub.',
            textEn: 'Title-winning sides are built on granite defenses! We want clean sheets to become our trademark.',
            moraleDelta: 5,
            boardDelta: 2,
            mediaHeatDelta: 6,
            quoteId: `"Pertahanan kokoh adalah fondasi gelar — kami ingin setiap lawan frustrasi menghadapi kami!"`,
            quoteEn: `"A rock-solid defense wins titles — we want every rival frustrated against us!"`,
            reactionSpeakerId: 'Suporter Klub',
            reactionSpeakerEn: 'Supporters',
            reactionId: 'Suporter terpukau dengan mentalitas tangguh lini belakang tim.',
            reactionEn: 'Supporters rally behind the team’s gritty defensive mindset.',
          },
        ],
      }),
    });
  }

  // 3. Leaky Defense Scrutiny
  if (oppGoals >= 2) {
    candidates.push({
      topicKey: 'pm_leaky_defense',
      priority: lost ? 92 : 78,
      build: (j, fj) => ({
        id: 'pm_defense_leak',
        topicKey: 'pm_leaky_defense',
        journalist: j.name,
        outlet: j.outlet,
        isTrap: true,
        questionId: `Kebobolan ${oppGoals} gol dari ${rival?.name ?? 'lawan'} memicu kritik suporter soal kerapuhan lini belakang. Apakah garis pertahanan Anda terlalu berisiko?`,
        questionEn: `Conceding ${oppGoals} goals against ${rival?.name ?? 'the opposition'} sparked fan criticism over defensive fragility. Was your defensive line too exposed?`,
        options: [
          {
            id: 'pm_def_own',
            tone: 'Calm',
            textId: 'Tanggung jawab struktur taktik ada di pundak saya. Kami akan memperbaiki transisi bertahan di sesi latihan pekan ini.',
            textEn: 'Tactical structure is my responsibility. We will tighten our defensive transitions on the training pitch this week.',
            moraleDelta: 3,
            boardDelta: 2,
            mediaHeatDelta: -4,
            quoteId: `"Saya bertanggung jawab atas celah transisi hari ini — kami akan perbaiki secara kolektif."`,
            quoteEn: `"I take responsibility for our transition gaps — we will fix it together on the training pitch."`,
            reactionSpeakerId: 'Lini Belakang',
            reactionSpeakerEn: 'Defensive Unit',
            reactionId: 'Para bek lega Anda pasang badan dan siap bekerja ekstra saat latihan.',
            reactionEn: 'Defenders appreciate you absorbing the heat and pledge sharper focus.',
          },
          {
            id: 'pm_def_demand',
            tone: 'Assertive',
            textId: 'Bukan soal skema — beberapa kesalahan individu yang seharusnya tak terjadi memberi gol gratis pada lawan!',
            textEn: 'It wasn’t the system — avoidable individual lapses handed them soft goals!',
            moraleDelta: -2,
            boardDelta: 1,
            mediaHeatDelta: 15,
            quoteId: `"Kesalahan individu di area berbahaya harus segera dihentikan!"`,
            quoteEn: `"Avoidable individual errors in our own third must stop immediately!"`,
            reactionSpeakerId: worstUser?.name ?? 'Pemain Belakang',
            reactionSpeakerEn: worstUser?.name ?? 'Back Four',
            reactionId: 'Kritik tajam membuat ruang ganti sedikit panas menjelang latihan besok.',
            reactionEn: 'Sharp criticism creates tension among the back four ahead of training.',
            followUp: {
              journalist: fj.name,
              outlet: fj.outlet,
              isTrap: true,
              questionId: 'Apakah itu berarti Anda berencana mencadangkan beberapa bek inti pada pertandingan berikutnya?',
              questionEn: 'Does that mean you plan to drop starting defenders for the next match?',
              options: [
                {
                  id: 'pm_def_fu_merit',
                  tone: 'Assertive',
                  textId: 'Posisi inti selalu ditentukan performa latihan dan laga. Siapa yang paling siap, dia yang bermain.',
                  textEn: 'Starting spots are always decided on merit in training and matches. Whoever is sharpest plays.',
                  moraleDelta: 1,
                  boardDelta: 2,
                  mediaHeatDelta: 6,
                  quoteId: `"Tidak ada garansi tempat inti — semua harus bersaing sehat setiap pekan."`,
                  quoteEn: `"Nobody is guaranteed a shirt — every place is earned every week."`,
                  reactionSpeakerId: 'Skuad Cadangan',
                  reactionSpeakerEn: 'Bench Players',
                  reactionId: 'Pemain pelapis termotivasi melihat pintu starting XI terbuka lebar.',
                  reactionEn: 'Fringe players feel energized knowing starting spots are up for grabs.',
                },
                {
                  id: 'pm_def_fu_back',
                  tone: 'Calm',
                  textId: 'Tidak perlu reaksi panik. Mereka tahu kesalahannya dan saya masih percaya pada kualitas mereka.',
                  textEn: 'No knee-jerk decisions. They know the mistakes and I still trust their quality to respond.',
                  moraleDelta: 3,
                  boardDelta: 1,
                  mediaHeatDelta: -5,
                  quoteId: `"Saya masih percaya pada bek kami — mereka akan menjawabnya di laga berikutnya."`,
                  quoteEn: `"I still back our defenders — they will put it right next match."`,
                  reactionSpeakerId: 'Lini Pertahanan',
                  reactionSpeakerEn: 'Backline',
                  reactionId: 'Kepercayaan yang Anda pulihkan meredakan ketegangan ruang ganti.',
                  reactionEn: 'Restoring faith calms nerves inside the dressing room.',
                },
              ],
            },
          },
        ],
      }),
    });
  }

  // 4. xG Waste vs Clinical Finishing
  if (Math.abs(xgMinusGoals) >= 0.8) {
    const wasteful = xgMinusGoals >= 0.8;
    candidates.push({
      topicKey: 'pm_xg_efficiency',
      priority: 84,
      build: (j) => ({
        id: 'pm_xg_story',
        topicKey: 'pm_xg_efficiency',
        journalist: j.name,
        outlet: j.outlet,
        questionId: wasteful
          ? `Tim Anda menciptakan xG ${userStats.xG.toFixed(2)} dari ${userStats.shots} tembakan tetapi hanya mencetak ${userGoals} gol. Apakah lini depan butuh latihan penyelesaian akhir khusus?`
          : `Dengan xG hanya ${userStats.xG.toFixed(2)}, tim Anda mampu melesakkan ${userGoals} gol secara klinis. Apakah ketajaman ini bisa dipertahankan?`,
        questionEn: wasteful
          ? `Your side generated ${userStats.xG.toFixed(2)} xG from ${userStats.shots} shots yet scored only ${userGoals}. Is finishing becoming a concern?`
          : `From just ${userStats.xG.toFixed(2)} xG, your side netted ${userGoals} clinical goals. How sustainable is this ruthless edge?`,
        options: [
          {
            id: 'pm_xg_calm',
            tone: 'Calm',
            textId: wasteful
              ? 'Yang terpenting kami konsisten menciptakan peluang berkualitas. Gol akan mengalir deras begitu ketenangan di kotak penalti meningkat.'
              : 'Para penyerang bekerja keras melatih ketenangan penyelesaian akhir. Efisiensi di momen krusial memang kami latih setiap hari.',
            textEn: wasteful
              ? 'Creating high-value chances consistently is the hardest part. The goals will flow once composure in the box clicks.'
              : 'Our forwards drill finishing composure daily. Being ruthless in big moments is no accident.',
            moraleDelta: 4,
            boardDelta: 2,
            mediaHeatDelta: -3,
            quoteId: wasteful
              ? `"Selama kami terus memproduksi peluang berbahaya, gol pasti akan datang."`
              : `"Ketajaman di depan gawang adalah buah latihan disiplin lini depan kami."`,
            quoteEn: wasteful
              ? `"As long as we keep creating quality openings, the goals will come."`
              : `"Clinical finishing is the reward for relentless daily training."`,
            reactionSpeakerId: 'Lini Depan',
            reactionSpeakerEn: 'Attacking Unit',
            reactionId: 'Para penyerang tetap tenang dan percaya diri menghadapi laga selanjutnya.',
            reactionEn: 'Your attackers stay composed and confident going into the next match.',
          },
          {
            id: 'pm_xg_assert',
            tone: 'Assertive',
            textId: wasteful
              ? 'Di level ini membuang peluang emas bisa berakibat fatal. Saya menuntut eksekusi jauh lebih kejam pekan depan!'
              : 'Kami melatih eksekusi cepat dan efektif, namun saya masih ingin melihat lebih banyak suplai peluang lagi.',
            textEn: wasteful
              ? 'At this level wasting big chances is costly. I expect far more ruthless finishing next week!'
              : 'We thrive on clinical moments, yet I still want us creating even more volume going forward.',
            moraleDelta: wasteful ? 0 : 3,
            boardDelta: 2,
            mediaHeatDelta: 8,
            quoteId: wasteful
              ? `"Kami harus jauh lebih kejam di depan gawang — peluang emas tak boleh terbuang!"`
              : `"Efektif itu bagus, tapi saya menuntut intensitas serangan lebih tinggi lagi!"`,
            quoteEn: wasteful
              ? `"We must be far more ruthless in front of goal — big chances cannot go begging!"`
              : `"Efficiency is great, yet I demand even greater attacking output!"`,
            reactionSpeakerId: 'Pelatih Serangan & Striker',
            reactionSpeakerEn: 'Attacking Coach & Forwards',
            reactionId: 'Unit serang memfokuskan menu latihan penyelesaian akhir pekan ini.',
            reactionEn: 'Forwards double down on finishing drills this week.',
          },
        ],
      }),
    });
  }

  // 5. Discipline & Aggressive Pressing
  if (userYellows >= 3 || userReds > 0) {
    candidates.push({
      topicKey: 'pm_discipline_cards',
      priority: userReds > 0 ? 94 : 82,
      build: (j) => ({
        id: 'pm_discipline',
        topicKey: 'pm_discipline_cards',
        journalist: j.name,
        outlet: j.outlet,
        isTrap: true,
        questionId: `Tercatat ${userYellows} kartu kuning${userReds > 0 ? ` dan ${userReds} kartu merah` : ''} untuk skuad Anda tadi. Apakah instruksi pressing agresif membuat pemain kehilangan kontrol emosi?`,
        questionEn: `Your side picked up ${userYellows} yellow card(s)${userReds > 0 ? ` and ${userReds} red card(s)` : ''} today. Is aggressive pressing causing discipline issues?`,
        options: [
          {
            id: 'pm_disc_firm',
            tone: 'Assertive',
            textId: 'Kami ingin bermain penuh gairah, tetapi kartu yang tidak perlu merugikan tim. Saya akan bicara tegas soal disiplin.',
            textEn: 'We want passion, yet needless bookings hurt the team. I will address discipline firmly behind closed doors.',
            moraleDelta: 1,
            boardDelta: 3,
            mediaHeatDelta: -2,
            quoteId: `"Agresif boleh, ceroboh tidak — disiplin adalah syarat mutlak di tim saya."`,
            quoteEn: `"Aggressive yes, reckless never — discipline is non-negotiable in my squad."`,
            reactionSpeakerId: 'Direksi & Kapten',
            reactionSpeakerEn: 'Board & Captain',
            reactionId: 'Manajemen menghargai komitmen Anda menjaga sportivitas dan menghindari skorsing.',
            reactionEn: 'The board values your commitment to keeping players available and disciplined.',
          },
          {
            id: 'pm_disc_defend',
            tone: 'Passionate',
            textId: 'Sepak bola itu olahraga kontak dengan tensi tinggi. Saya tidak akan pernah mematikan semangat juang pemain saya!',
            textEn: 'Football is a high-intensity contact sport. I will never strip away my players’ competitive fire!',
            moraleDelta: 4,
            boardDelta: -1,
            mediaHeatDelta: 12,
            quoteId: `"Saya suka tim yang bertarung habis-habisan di setiap duel perebutan bola!"`,
            quoteEn: `"I want a team that fights tooth and nail for every single ball!"`,
            reactionSpeakerId: 'Ruang Ganti',
            reactionSpeakerEn: 'Dressing Room',
            reactionId: 'Pemain merasa dibela sepenuhnya oleh sang pelatih.',
            reactionEn: 'Players feel fiercely backed by their manager.',
          },
        ],
      }),
    });
  }

  // 6. Social Media & Public Sentiment Reaction
  candidates.push({
    topicKey: 'pm_social_pulse',
    priority: sentiment >= 75 || sentiment <= 48 ? 85 : 64,
    build: (j) => ({
      id: 'pm_social_buzz',
      topicKey: 'pm_social_pulse',
      journalist: j.name,
      outlet: j.outlet,
      questionId:
        sentiment >= 72
          ? `Linimasa media sosial suporter ${userClub.name} sedang euforia (indeks sentimen ${sentiment}%). Bagaimana Anda menjaga pemain agar tidak terbuai pujian publik?`
          : sentiment <= 50
          ? `Tekanan suporter di media sosial cukup keras belakangan ini (sentimen ${sentiment}%). Apakah kebisingan di luar lapangan memengaruhi ruang ganti?`
          : `Perdebatan suporter dan pundit soal gaya main ${userClub.name} ramai di media sosial seusai laga. Apa pesan Anda untuk para pendukung?`,
      questionEn:
        sentiment >= 72
          ? `${userClub.name} fans are euphoric on social media (${sentiment}% sentiment index). How do you stop players from getting carried away?`
          : sentiment <= 50
          ? `Fan scrutiny on social media has intensified (${sentiment}% sentiment). Is the outside noise creeping into the dressing room?`
          : `Supporters and pundits are debating ${userClub.name}'s playing style online after full-time. What is your message to the fanbase?`,
      options: [
        {
          id: 'pm_soc_grounded',
          tone: 'Calm',
          textId: 'Dukungan maupun kritik suporter adalah energi sepak bola. Namun kami tetap membumi dan fokus bekerja dari satu laga ke laga berikutnya.',
          textEn: 'Both praise and criticism fuel football. Still, we stay grounded and take every fixture one step at a time.',
          moraleDelta: 3,
          boardDelta: 2,
          mediaHeatDelta: -4,
          quoteId: `"Kami dengar suara suporter, tapi kaki kami tetap berpijak di tanah dan fokus pada kerja keras."`,
          quoteEn: `"We hear the fans, yet our feet stay firmly on the ground."`,
          reactionSpeakerId: 'Suporter & Media',
          reactionSpeakerEn: 'Fans & Media',
          reactionId: 'Pesan dewasa Anda disambut positif di linimasa Media Sosial.',
          reactionEn: 'Your grounded message resonates strongly across social media.',
        },
        {
          id: 'pm_soc_rally',
          tone: 'Passionate',
          textId: 'Terus suarakan dukungan kalian di stadion maupun media sosial! Energi suporter adalah pemain ke-12 kami musim ini.',
          textEn: 'Keep bringing that passion in the stands and online! Our supporters are our twelfth man all season long.',
          moraleDelta: 5,
          boardDelta: 1,
          mediaHeatDelta: 5,
          quoteId: `"Suporter ${userClub.name} adalah energi terbesar kami — mari kawal perjalanan ini bersama!"`,
          quoteEn: `"${userClub.name} supporters are our biggest engine — let's ride this wave together!"`,
          reactionSpeakerId: 'Tribun Suporter',
          reactionSpeakerEn: 'Supporter Stands',
          reactionId: 'Hubungan pelatih dan basis suporter kian erat.',
          reactionEn: 'The bond between manager and fanbase grows even stronger.',
        },
      ],
    }),
  });

  // 7. Table Stakes (Title Push or Survival Fight)
  if (career.currentWeek >= 3 && (rank <= 4 || rank >= total - 3)) {
    const titlePush = rank <= 4;
    candidates.push({
      topicKey: 'pm_table_stakes',
      priority: 81,
      build: (j) => ({
        id: 'pm_table_race',
        topicKey: 'pm_table_stakes',
        journalist: j.name,
        outlet: j.outlet,
        questionId: titlePush
          ? `Dengan posisi saat ini di peringkat #${rank}, publik mulai membicarakan peluang juara ${userClub.name}. Apakah target trofi kini resmi dipasang?`
          : `Posisi #${rank} di klasemen membuat alarm degradasi mulai menyala. Seberapa yakin Anda bisa membawa ${userClub.name} keluar dari zona rawan?`,
        questionEn: titlePush
          ? `Sitting #${rank} in the standings, talk of a ${userClub.name} title charge is growing louder. Are you officially targeting silverware?`
          : `Sitting #${rank} puts relegation alarm bells ringing. How confident are you of steering ${userClub.name} to safety?`,
        options: [
          {
            id: 'pm_tbl_bold',
            tone: 'Passionate',
            textId: titlePush
              ? 'Kami tidak takut bicara gelar! Skuad ini punya kualitas dan mentalitas untuk bersaing hingga pekan terakhir.'
              : 'Saya 100% yakin dengan karakter tim ini! Kami akan bertarung di setiap laga seperti partai final.',
            textEn: titlePush
              ? 'We do not shy away from title talk! This squad has the quality and mentality to fight until the final day.'
              : 'I have 100% faith in this group’s character! Every remaining match is a cup final for us.',
            moraleDelta: 5,
            boardDelta: 2,
            mediaHeatDelta: 10,
            quoteId: titlePush
              ? `"Kami siap bertarung memperebutkan gelar juara sampai pekan terakhir!"`
              : `"Kami tidak akan menyerah — setiap laga sisa adalah final bagi ${userClub.name}!"`,
            quoteEn: titlePush
              ? `"We are ready to fight for the championship until the very last matchday!"`
              : `"No surrender — every remaining game is a final for ${userClub.name}!"`,
            reactionSpeakerId: 'Ruang Ganti & Suporter',
            reactionSpeakerEn: 'Squad & Fans',
            reactionId: 'Ambisi tegas Anda memompa semangat bertanding seluruh tim.',
            reactionEn: 'Your fearless ambition energizes the entire club.',
          },
          {
            id: 'pm_tbl_calm',
            tone: 'Cautious',
            textId: 'Musim masih panjang. Klasemen baru benar-benar menentukan di lima pekan terakhir, jadi kami fokus mengumpulkan poin demi poin.',
            textEn: 'It is a marathon, not a sprint. Tables are decided in the final stretch, so we focus purely on the next three points.',
            moraleDelta: 2,
            boardDelta: 2,
            mediaHeatDelta: -4,
            quoteId: `"Klasemen ditentukan di garis finis — fokus kami hanya laga di depan mata."`,
            quoteEn: `"Tables are decided at the finish line — our sole focus is the next match."`,
            reactionSpeakerId: 'Direksi Klub',
            reactionSpeakerEn: 'Club Board',
            reactionId: 'Ketenangan Anda meredam tekanan eksternal pada skuad.',
            reactionEn: 'Your composure keeps external pressure off the players.',
          },
        ],
      }),
    });
  }

  return candidates;
}

/**
 * Builds 14+ rich contextual PRE-MATCH / CLUB / AWARDS / SOCIAL / CONTRACT
 * press conference topics with branching journalist follow-ups so weekly
 * briefings never feel monotonous.
 */
export function buildPreMatchTopicCandidates(
  career: CareerState,
  userClub: Club,
  oppClub: Club | null,
  squad: Player[],
  starPlayer: Player | undefined,
  youthGem: Player | undefined,
): PressTopicCandidate[] {
  const candidates: PressTopicCandidate[] = [];
  const { rank, total } = getLeagueRank(career, userClub.id);
  const userComp = getUserPrimaryCompetitionId(career);
  const compLabelId = getCompetitionLabel(userComp, 'id', false, career);
  const compLabelEn = getCompetitionLabel(userComp, 'en', false, career);

  // 1. Recent Award Momentum (User won MOTM, POTW, POTM, or Manager of the Month!)
  const latestPotw = career.awards?.weeklyPotw.find((w) => w.winner.clubId === userClub.id);
  const latestMonthly = career.awards?.monthlyAwards.find(
    (m) => m.potm.clubId === userClub.id || m.userWonManager,
  );
  if (latestMonthly || latestPotw) {
    const isMgrAward = Boolean(latestMonthly?.userWonManager);
    const focusName = isMgrAward
      ? career.managerName
      : latestMonthly?.potm.clubId === userClub.id
      ? latestMonthly.potm.name
      : latestPotw?.winner.name ?? starPlayer?.name ?? userClub.name;
    const awardNameId = isMgrAward
      ? `Manager of the Month (${latestMonthly?.monthLabelId})`
      : latestMonthly?.potm.clubId === userClub.id
      ? `Player of the Month (${latestMonthly.monthLabelId})`
      : `Player of the Week Pekan ${latestPotw?.week}`;
    const awardNameEn = isMgrAward
      ? `Manager of the Month (${latestMonthly?.monthLabelEn})`
      : latestMonthly?.potm.clubId === userClub.id
      ? `Player of the Month (${latestMonthly.monthLabelEn})`
      : `Matchweek ${latestPotw?.week} Player of the Week`;
    const focusPid = !isMgrAward
      ? latestMonthly?.potm.clubId === userClub.id
        ? latestMonthly.potm.entityId
        : latestPotw?.winner.entityId
      : undefined;

    candidates.push({
      topicKey: 'pre_recent_award_hype',
      priority: 96,
      build: (j, fj) => ({
        id: `q_award_hype_${career.currentWeek}`,
        topicKey: 'pre_recent_award_hype',
        focusPlayerId: focusPid,
        journalist: j.name,
        outlet: j.outlet,
        questionId: `Selamat atas raihan ${awardNameId} di ${compLabelId} untuk ${focusName}! Apakah pengakuan resmi liga ini menambah kepercayaan diri atau justru membawa beban ekspektasi baru?`,
        questionEn: `Congratulations on ${focusName} winning ${compLabelEn} ${awardNameEn}! Does official league recognition fuel momentum or bring added expectation?`,
        options: [
          {
            id: 'qaw_humble',
            tone: 'Calm',
            textId: 'Penghargaan individu selalu lahir dari kerja keras kolektif seluruh pemain dan staf. Kami syukuri, lalu langsung fokus ke laga berikutnya.',
            textEn: 'Individual honors always stem from the collective work of players and staff. We appreciate it, then refocus immediately on the next game.',
            moraleDelta: 4,
            boardDelta: 3,
            playerMoraleDelta: 4,
            mediaHeatDelta: -2,
            quoteId: `"Penghargaan ${awardNameId} ini milik seluruh elemen ${userClub.name}!"`,
            quoteEn: `"This ${awardNameEn} award belongs to everyone at ${userClub.name}!"`,
            reactionSpeakerId: 'Ruang Ganti & Staf',
            reactionSpeakerEn: 'Squad & Staff',
            reactionId: 'Kerendahan hati Anda membuat suasana ruang ganti makin harmonis.',
            reactionEn: 'Your humility keeps the dressing room united and grounded.',
          },
          {
            id: 'qaw_fire',
            tone: 'Passionate',
            textId: 'Ini baru permulaan! Kami membuktikan standar kami memang layak mendominasi penghargaan hingga akhir musim!',
            textEn: 'This is only the beginning! We are proving our standard belongs at the very top all season long!',
            moraleDelta: 5,
            boardDelta: 2,
            playerMoraleDelta: 5,
            mediaHeatDelta: 10,
            quoteId: `"Raihan ${awardNameId} baru pemanasan — kami membidik penghargaan tertinggi di akhir musim!"`,
            quoteEn: `"${awardNameEn} is just the warm-up — we want the biggest prizes at season's end!"`,
            reactionSpeakerId: 'Suporter Klub',
            reactionSpeakerEn: 'Fanbase',
            reactionId: 'Pernyataan penuh percaya diri memicu antusiasme tinggi di kalangan fans.',
            reactionEn: 'Your bold confidence sparks huge excitement among supporters.',
            followUp: {
              journalist: fj.name,
              outlet: fj.outlet,
              isTrap: true,
              questionId: 'Banyak pelatih bicara soal "kutukan penghargaan" di mana tim langsung terpeleset di laga berikutnya. Apakah Anda tak khawatir?',
              questionEn: 'Pundits love talking about the "award curse" where winners slip up in the very next fixture. Does that worry you?',
              options: [
                {
                  id: 'qaw_fu_dismiss',
                  tone: 'Assertive',
                  textId: 'Saya tidak percaya takhayul. Yang menentukan di lapangan adalah persiapan, disiplin taktik, dan kerja keras 90 menit.',
                  textEn: 'I don’t believe in superstitions. Preparation, tactical discipline, and 90 minutes of work decide football matches.',
                  moraleDelta: 3,
                  boardDelta: 2,
                  mediaHeatDelta: 2,
                  quoteId: `"Tidak ada kutukan dalam sepak bola — hanya persiapan matang dan mental pemenang."`,
                  quoteEn: `"There are no curses in football — only preparation and winning mentality."`,
                  reactionSpeakerId: 'Skuad Inti',
                  reactionSpeakerEn: 'First Team',
                  reactionId: 'Mentalitas tajam Anda menjaga fokus pemain tetap dingin.',
                  reactionEn: 'Your sharp focus keeps the squad laser-locked.',
                },
                {
                  id: 'qaw_fu_cautious',
                  tone: 'Cautious',
                  textId: 'Justru karena itu saya mengingatkan pemain agar tidak lengah sedikit pun saat menghadapi lawan besok.',
                  textEn: 'That is precisely why I have warned the players not to drop their concentration for a single second tomorrow.',
                  moraleDelta: 2,
                  boardDelta: 2,
                  mediaHeatDelta: -4,
                  quoteId: `"Kami jadikan pengingat untuk tampil jauh lebih waspada dan lapar kemenangan."`,
                  quoteEn: `"We use it as a reminder to stay even sharper and hungrier."`,
                  reactionSpeakerId: 'Direksi Klub',
                  reactionSpeakerEn: 'Board',
                  reactionId: 'Sikap waspada Anda mendapat respek dari pengamat dan manajemen.',
                  reactionEn: 'Your grounded vigilance earns praise from pundits and the board.',
                },
              ],
            },
          },
        ],
      }),
    });
  }

  // 2. Opponent Star Threat
  if (oppClub) {
    const oppStar = Object.values(career.players)
      .filter((p) => p.clubId === oppClub.id && !p.isAcademy && p.injuryDays === 0)
      .sort((a, b) => b.seasonStats.goals * 3 + b.ca - (a.seasonStats.goals * 3 + a.ca))[0];
    if (oppStar) {
      candidates.push({
        topicKey: 'pre_opponent_key_threat',
        priority: 86,
        build: (j, fj) => ({
          id: `q_opp_threat_${oppStar.id}`,
          topicKey: 'pre_opponent_key_threat',
          journalist: j.name,
          outlet: j.outlet,
          questionId: `${oppClub.name} memiliki ancaman utama lewat ${oppStar.name} (${oppStar.position}${oppStar.seasonStats.goals > 0 ? `, ${oppStar.seasonStats.goals} gol musim ini` : ''}). Apakah Anda menyiapkan penjagaan khusus untuk mematikannya?`,
          questionEn: `${oppClub.name} carry a major threat in ${oppStar.name} (${oppStar.position}${oppStar.seasonStats.goals > 0 ? `, ${oppStar.seasonStats.goals} goals this term` : ''}). Will you assign special marking to neutralize him?`,
          options: [
            {
              id: 'qot_respect',
              tone: 'Calm',
              textId: `Kami menghormati kualitas ${oppStar.name}, tetapi fokus kami menutup jalur suplai bolanya secara kolektif.`,
              textEn: `We respect ${oppStar.name}'s quality, yet our focus is cutting off his supply lines collectively.`,
              moraleDelta: 3,
              boardDelta: 2,
              mediaHeatDelta: -2,
              quoteId: `"Kami mematikan ancaman lawan lewat organisasi tim, bukan panik mengejar satu nama."`,
              quoteEn: `"We neutralize threats through collective structure, never panic."`,
              reactionSpeakerId: 'Analis Taktik',
              reactionSpeakerEn: 'Tactical Analyst',
              reactionId: 'Pendekatan struktural Anda dipuji sebagai rencana taktik yang matang.',
              reactionEn: 'Pundits admire your structured tactical preparation.',
            },
            {
              id: 'qot_mind',
              tone: 'MindGames',
              textId: `Biar ${oppClub.name} saja yang pusing memikirkan cara menghentikan para pemain kami!`,
              textEn: `Let ${oppClub.name} lose sleep figuring out how to stop our players instead!`,
              moraleDelta: 4,
              boardDelta: 0,
              rivalPressureDelta: 5,
              mediaHeatDelta: 14,
              quoteId: `"Kami tidak takut pada satu pemain — justru ${oppClub.name} yang harus khawatir menghadapi kami!"`,
              quoteEn: `"We fear no single player — ${oppClub.name} should worry about stopping us!"`,
              reactionSpeakerId: `Kubu ${oppClub.shortName}`,
              reactionSpeakerEn: `${oppClub.shortName} Camp`,
              reactionId: 'Komentar percaya diri Anda langsung memanaskan tensi pra-pertandingan!',
              reactionEn: 'Your fearless retort cranks up the pre-match tension!',
              followUp: {
                journalist: fj.name,
                outlet: fj.outlet,
                questionId: `Pelatih ${oppClub.name} bisa memakai kutipan itu untuk membakar motivasi ruang gantinya. Bukankah itu terlalu berisiko?`,
                questionEn: `${oppClub.name}'s boss could pin that quote on their dressing-room wall. Isn't that playing with fire?`,
                options: [
                  {
                    id: 'qot_fu_double',
                    tone: 'Passionate',
                    textId: 'Silakan tempel di dinding mereka! Kami selalu siap membuktikan kualitas kami di atas lapangan.',
                    textEn: 'They are welcome to pin it up! We always back our words up on the grass.',
                    moraleDelta: 4,
                    boardDelta: 0,
                    rivalPressureDelta: 4,
                    mediaHeatDelta: 12,
                    quoteId: `"Biar pertandingan besok membuktikan siapa yang benar-benar siap!"`,
                    quoteEn: `"Tomorrow's match will prove who is truly ready!"`,
                    reactionSpeakerId: 'Suporter & Media',
                    reactionSpeakerEn: 'Fans & Press',
                    reactionId: 'Atmosfer jelang laga makin membara — tiket stadion jadi rebutan!',
                    reactionEn: 'Matchday anticipation skyrockets across the league!',
                  },
                  {
                    id: 'qot_fu_cool',
                    tone: 'Calm',
                    textId: 'Saya menghormati mereka sebagai rival tangguh. Yang saya maksud adalah kami percaya penuh pada kekuatan tim sendiri.',
                    textEn: 'I respect them as tough rivals — I simply have total belief in our own squad.',
                    moraleDelta: 2,
                    boardDelta: 2,
                    mediaHeatDelta: -5,
                    quoteId: `"Rasa hormat tetap ada, namun kepercayaan diri kami juga tak tergoyahkan."`,
                    quoteEn: `"Full respect for our rivals, alongside unshakable belief in ourselves."`,
                    reactionSpeakerId: 'Ruang Media',
                    reactionSpeakerEn: 'Press Room',
                    reactionId: 'Anda meredam kontroversi tanpa kehilangan wibawa.',
                    reactionEn: 'You cool the controversy without losing authority.',
                  },
                ],
              },
            },
          ],
        }),
      });
    }
  }

  // 3. Squad Rotation & Fitness Management
  const avgFit = Math.round(
    squad.reduce((s, p) => s + p.fitness, 0) / Math.max(1, squad.length),
  );
  candidates.push({
    topicKey: 'pre_squad_rotation',
    priority: avgFit < 84 ? 88 : 66,
    build: (j) => ({
      id: 'q_rotation_fit',
      topicKey: 'pre_squad_rotation',
      journalist: j.name,
      outlet: j.outlet,
      questionId: `Rata-rata kebugaran skuad berada di kisaran ${avgFit}%. Apakah Anda mempertimbangkan rotasi pemain di laga berikut untuk mencegah cedera otot?`,
      questionEn: `Squad fitness is sitting around ${avgFit}%. Are you planning rotation in the upcoming fixture to prevent muscle injuries?`,
      options: [
        {
          id: 'qrot_smart',
          tone: 'Calm',
          textId: 'Tim medis dan pelatih fisik memberi laporan harian. Kami akan merotasi dengan cerdas tanpa mengorbankan keseimbangan tim.',
          textEn: 'Our medical and fitness staff give daily telemetry. We will rotate smartly without sacrificing team balance.',
          moraleDelta: 3,
          boardDelta: 2,
          mediaHeatDelta: -3,
          quoteId: `"Kebugaran pemain adalah aset jangka panjang — rotasi cerdas menjaga ritme sepanjang musim."`,
          quoteEn: `"Player freshness is a season-long asset — smart rotation keeps our rhythm high."`,
          reactionSpeakerId: 'Pemain Pelapis & Medis',
          reactionSpeakerEn: 'Bench & Medical Staff',
          reactionId: 'Pemain cadangan siap tampil maksimal bila dipanggil.',
          reactionEn: 'Squad players feel ready to step up whenever called upon.',
        },
        {
          id: 'qrot_bestxi',
          tone: 'Assertive',
          textId: 'Setiap poin sangat krusial. Selama pemain inti fit dan lapar bermain, saya akan menurunkan komposisi terbaik kami!',
          textEn: 'Every point is vital. As long as our starters are fit and hungry, I field our strongest XI!',
          moraleDelta: 3,
          boardDelta: 1,
          mediaHeatDelta: 4,
          quoteId: `"Kami menghormati setiap lawan dengan menurunkan kekuatan terbaik sejak menit pertama."`,
          quoteEn: `"We respect every opponent by naming our strongest lineup from kickoff."`,
          reactionSpeakerId: 'Starting XI',
          reactionSpeakerEn: 'Starting XI',
          reactionId: 'Pemain inti merasa dipercaya penuh menjadi tulang punggung klub.',
          reactionEn: 'Regular starters relish the manager’s unwavering trust.',
        },
      ],
    }),
  });

  // 4. Expiring Contract Talks
  const expiringStar = squad
    .filter((p) => p.contractYears <= 1 && p.ca >= 62)
    .sort((a, b) => b.ca - a.ca)[0];
  if (expiringStar) {
    candidates.push({
      topicKey: 'pre_expiring_contract',
      priority: 85,
      build: (j) => ({
        id: `q_contract_${expiringStar.id}`,
        topicKey: 'pre_expiring_contract',
        focusPlayerId: expiringStar.id,
        journalist: j.name,
        outlet: j.outlet,
        questionId: `Kontrak ${expiringStar.name} (${expiringStar.position}) memasuki tahun terakhirnya. Apakah manajemen sudah membuka negosiasi agar tidak kehilangan dia secara gratis lewat Bosman?`,
        questionEn: `${expiringStar.name}'s (${expiringStar.position}) contract is in its final year. Are renewal talks underway to prevent a free Bosman exit?`,
        options: [
          {
            id: 'qct_keep',
            tone: 'PlayerSpotlight',
            textId: `Saya sangat ingin ${expiringStar.name} bertahan jangka panjang. Kontribusinya luar biasa dan saya sudah memberi rekomendasi ke manajemen.`,
            textEn: `I want ${expiringStar.name} here long-term. His contribution has been vital and I have told the board as much.`,
            moraleDelta: 2,
            boardDelta: 1,
            playerMoraleDelta: 6,
            playerTrustDelta: 6,
            mediaHeatDelta: 4,
            quoteId: `"Saya ingin ${expiringStar.name} tetap menjadi bagian penting masa depan ${userClub.name}."`,
            quoteEn: `"I want ${expiringStar.name} to remain a key pillar of ${userClub.name}'s future."`,
            reactionSpeakerId: expiringStar.name,
            reactionSpeakerEn: expiringStar.name,
            reactionId: `${expiringStar.name} merasa sangat dihargai dan lebih terbuka memperpanjang kontrak.`,
            reactionEn: `${expiringStar.name} feels valued and warmly inclined toward staying.`,
          },
          {
            id: 'qct_board',
            tone: 'Cautious',
            textId: 'Urusan kontrak ditangani secara profesional oleh manajemen dan agen. Tugas kami berdua sekarang fokus memberi performa terbaik di lapangan.',
            textEn: 'Contract terms are handled professionally between the board and his agent. Right now we both focus purely on football.',
            moraleDelta: 1,
            boardDelta: 3,
            mediaHeatDelta: -3,
            quoteId: `"Negosiasi berjalan di jalur manajemen — di lapangan fokus kami 100% pada pertandingan."`,
            quoteEn: `"Talks stay in the boardroom — on the pitch our focus is 100% on winning."`,
            reactionSpeakerId: 'Direksi Keuangan',
            reactionSpeakerEn: 'Club Board',
            reactionId: 'Direksi menyukai sikap Anda yang tidak melemahkan posisi negosiasi klub.',
            reactionEn: 'The board appreciates you keeping wage leverage intact.',
          },
        ],
      }),
    });
  }

  // 5. Youth Academy Pathway
  if (youthGem) {
    candidates.push({
      topicKey: 'pre_academy_pathway',
      priority: 79,
      build: (j, fj) => ({
        id: `q_youth_path_${youthGem.id}`,
        topicKey: 'pre_academy_pathway',
        focusPlayerId: youthGem.id,
        journalist: j.name,
        outlet: j.outlet,
        questionId: `Suporter penasaran melihat perkembangan talenta muda ${youthGem.name} (${youthGem.age} thn). Kapan publik bisa melihatnya mendapat peran lebih besar di tim utama?`,
        questionEn: `Fans are excited about ${youthGem.age}-year-old talent ${youthGem.name}. When can supporters expect to see him play a bigger first-team role?`,
        options: [
          {
            id: 'qyp_promise',
            tone: 'PlayerSpotlight',
            textId: `Perkembangannya di latihan sangat impresif. Jika terus bekerja keras seperti ini, kesempatan menit bermainnya pasti datang segera!`,
            textEn: `His training levels have been super impressive. Keep working like this and meaningful first-team minutes are coming very soon!`,
            moraleDelta: 3,
            boardDelta: 2,
            playerMoraleDelta: 7,
            playerTrustDelta: 6,
            mediaHeatDelta: 5,
            quoteId: `"Pintu tim utama selalu terbuka bagi talenta muda seperti ${youthGem.name}!"`,
            quoteEn: `"The first-team door is wide open for young talents like ${youthGem.name}!"`,
            reactionSpeakerId: youthGem.name,
            reactionSpeakerEn: youthGem.name,
            reactionId: `${youthGem.name} bersemangat luar biasa dan berlatih dengan intensitas tinggi!`,
            reactionEn: `${youthGem.name} is buzzing with excitement and trains at maximum intensity!`,
            followUp: {
              journalist: fj.name,
              outlet: fj.outlet,
              questionId: `Banyak pemain muda terbebani ekspektasi media terlalu dini. Apakah ${youthGem.name} siap secara mental bermain di bawah tekanan suporter?`,
              questionEn: `Many youngsters buckle under early hype. Is ${youthGem.name} mentally ready for first-team pressure?`,
              options: [
                {
                  id: 'qyp_fu_ready',
                  tone: 'Passionate',
                  textId: 'Kalau Anda cukup bagus, Anda cukup dewasa! Pemain senior di ruang ganti juga siap membimbingnya.',
                  textEn: 'If you are good enough, you are old enough! Our senior leaders are right beside him to guide the way.',
                  moraleDelta: 3,
                  boardDelta: 2,
                  playerMoraleDelta: 4,
                  mediaHeatDelta: 3,
                  quoteId: `"Kalau kualitasnya mumpuni, usia bukan penghalang — senior kami siap mengawalnya."`,
                  quoteEn: `"If you're good enough, you're old enough — our seniors have his back."`,
                  reactionSpeakerId: 'Akademi & Suporter',
                  reactionSpeakerEn: 'Academy & Fans',
                  reactionId: 'Filosofi pengembangan pemain muda Anda menuai pujian luas.',
                  reactionEn: 'Your youth-first philosophy earns widespread applause.',
                },
                {
                  id: 'qyp_fu_protect',
                  tone: 'Calm',
                  textId: 'Kami melindunginya secara bertahap — memberinya menit di momen yang tepat tanpa membakar potensinya terlalu cepat.',
                  textEn: 'We manage his steps carefully — giving him minutes at the right moments without burning him out.',
                  moraleDelta: 2,
                  boardDelta: 3,
                  mediaHeatDelta: -3,
                  quoteId: `"Pengembangan pemain muda butuh kesabaran agar puncaknya bertahan lama."`,
                  quoteEn: `"Developing youth takes patience so they peak for the long haul."`,
                  reactionSpeakerId: 'Kepala Akademi',
                  reactionSpeakerEn: 'Head of Youth',
                  reactionId: 'Staf pengembangan mengapresiasi rencana jangka panjang Anda.',
                  reactionEn: 'Development staff endorse your measured pathway.',
                },
              ],
            },
          },
          {
            id: 'qyp_earn',
            tone: 'Calm',
            textId: 'Dia punya potensi bagus, tapi di tim utama semua pemain—muda atau senior—harus merebut tempat lewat performa latihan.',
            textEn: 'He has strong potential, yet in the first team every player—young or senior—must earn minutes on the training pitch.',
            moraleDelta: 2,
            boardDelta: 2,
            playerTrustDelta: 2,
            mediaHeatDelta: -1,
            quoteId: `"Bakat membuka pintu, kerja keras di latihan yang menjaga Anda tetap di dalamnya."`,
            quoteEn: `"Talent opens the door; daily work keeps you inside it."`,
            reactionSpeakerId: 'Ruang Ganti',
            reactionSpeakerEn: 'Dressing Room',
            reactionId: 'Standar meritokrasi Anda dihormati seluruh skuad.',
            reactionEn: 'The squad respects your merit-based approach.',
          },
        ],
      }),
    });
  }

  // 6. Set-Piece Tactical Weapon
  candidates.push({
    topicKey: 'pre_set_piece_weapon',
    priority: 72,
    build: (j) => ({
      id: 'q_set_pieces',
      topicKey: 'pre_set_piece_weapon',
      journalist: j.name,
      outlet: j.outlet,
      questionId: `Banyak laga ketat di ${compLabelId} ditentukan oleh bola mati seperti sepak pojok dan tendangan bebas. Seberapa besar porsi latihan set-piece Anda pekan ini?`,
      questionEn: `So many tight ${compLabelEn} matches are settled by corners and free kicks. How heavily have you drilled set-pieces this week?`,
      options: [
        {
          id: 'qsp_detail',
          tone: 'Calm',
          textId: 'Staf pelatih set-piece kami membedah pola pertahanan lawan secara rinci. Detail kecil seperti blok dan pergerakan tiang dekat bisa jadi penentu.',
          textEn: 'Our set-piece coach studies opposition zonal schemes closely. Near-post runs and blocks can decide tight games.',
          moraleDelta: 3,
          boardDelta: 2,
          mediaHeatDelta: -2,
          quoteId: `"Bola mati bisa menyumbang 30% gol dalam semusim — kami tidak pernah meremehkan detail kecil."`,
          quoteEn: `"Set-pieces can account for 30% of a season's goals — we leave zero details to chance."`,
          reactionSpeakerId: 'Pelatih Bola Mati',
          reactionSpeakerEn: 'Set-Piece Coach',
          reactionId: 'Staf kepelatihan dan eksekutor bola mati makin percaya diri.',
          reactionEn: 'Coaching staff and set-piece takers feel dialed in.',
        },
        {
          id: 'qsp_open',
          tone: 'Assertive',
          textId: 'Bola mati penting, tapi identitas utama kami tetap menguasai permainan terbuka dan mendikte tempo lawan!',
          textEn: 'Set-pieces matter, yet our true identity is dominating open play and dictating the tempo!',
          moraleDelta: 4,
          boardDelta: 1,
          mediaHeatDelta: 4,
          quoteId: `"Kami ingin menang lewat sepak bola terbuka yang dominan, dengan bola mati sebagai bonus mematikan."`,
          quoteEn: `"We want to win through dominant open-play football, with set-pieces as a lethal bonus."`,
          reactionSpeakerId: 'Gelandang Kreatif',
          reactionSpeakerEn: 'Creative Midfielders',
          reactionId: 'Lini tengah bersemangat mengendalikan ritme laga.',
          reactionEn: 'Your playmakers relish the creative license.',
        },
      ],
    }),
  });

  // 7. Transfer Window & Recruitment Plans
  if (career.transferWindowOpen) {
    candidates.push({
      topicKey: 'pre_transfer_window_plans',
      priority: 83,
      build: (j, fj) => ({
        id: 'q_transfer_window',
        topicKey: 'pre_transfer_window_plans',
        journalist: j.name,
        outlet: j.outlet,
        questionId: `Bursa transfer sedang terbuka dan suporter menanti kejutan baru di ${userClub.name}. Apakah tim pemandu bakat Anda tengah menyiapkan rekrutan anyar?`,
        questionEn: `With the transfer window open, ${userClub.name} fans are hoping for fresh faces. Is your recruitment team working on new arrivals?`,
        options: [
          {
            id: 'qtw_active',
            tone: 'Assertive',
            textId: 'Kami selalu memantau pasar domestik maupun Asia. Jika muncul pemain yang benar-benar meningkatkan kualitas skuad, kami siap bergerak!',
            textEn: 'We constantly monitor domestic and Asian markets. If the right player who truly raises our level becomes available, we will act!',
            moraleDelta: 1,
            boardDelta: 2,
            mediaHeatDelta: 10,
            quoteId: `"Tim scout kami aktif 24 jam — jika target ideal tersedia, ${userClub.name} siap bergerak!"`,
            quoteEn: `"Our scouts never sleep — if the right target is available, ${userClub.name} are ready to strike!"`,
            reactionSpeakerId: 'Suporter & Media Bursa',
            reactionSpeakerEn: 'Fans & Transfer Insiders',
            reactionId: 'Rumor bursa transfer langsung menghangat di linimasa Media Sosial!',
            reactionEn: 'Transfer speculation heats up immediately on social media!',
            followUp: {
              journalist: fj.name,
              outlet: fj.outlet,
              questionId: 'Posisi mana yang paling menjadi prioritas Anda: lini serang, gelandang kreatif, atau bek tambahan?',
              questionEn: 'Which area is your top priority: attack, midfield creativity, or defensive reinforcement?',
              options: [
                {
                  id: 'qtw_fu_secret',
                  tone: 'NoComment',
                  textId: 'Menyebut posisi spesifik di media hanya akan membuat harga pasar melambung. Biarkan kami bekerja diam-diam.',
                  textEn: 'Naming specific positions in public only inflates asking prices. Let us do our business quietly.',
                  moraleDelta: 2,
                  boardDelta: 3,
                  mediaHeatDelta: 3,
                  quoteId: `"Bisnis transfer terbaik selalu diselesaikan secara senyap tanpa menaikkan harga pasar."`,
                  quoteEn: `"The smartest transfer business is always completed quietly."`,
                  reactionSpeakerId: 'Direksi & Scout',
                  reactionSpeakerEn: 'Board & Chief Scout',
                  reactionId: 'Direksi memuji kecerdasan negosiasi Anda.',
                  reactionEn: 'The board praises your sharp market savvy.',
                },
                {
                  id: 'qtw_fu_trust',
                  tone: 'Calm',
                  textId: 'Fokus utama tetap memaksimalkan pemain yang ada saat ini. Tambahan hanya jika benar-benar menambah kedalaman.',
                  textEn: 'Our main priority is maximizing the players already in this room. Additions will only come for genuine depth.',
                  moraleDelta: 4,
                  boardDelta: 2,
                  mediaHeatDelta: -4,
                  quoteId: `"Kepercayaan pertama saya selalu untuk skuad yang sudah berjuang di sini setiap hari."`,
                  quoteEn: `"My first trust always lies with the players fighting for this badge every day."`,
                  reactionSpeakerId: 'Ruang Ganti',
                  reactionSpeakerEn: 'Dressing Room',
                  reactionId: 'Pemain merasa tenang dan percaya diri tidak akan disingkirkan sembarangan.',
                  reactionEn: 'Players feel secure and backed by the manager.',
                },
              ],
            },
          },
          {
            id: 'qtw_happy',
            tone: 'Calm',
            textId: 'Saya sangat puas dengan komposisi skuad saat ini. Kekompakan tim yang sudah terbentuk jauh lebih berharga daripada belanja impulsif.',
            textEn: 'I am very happy with our current roster. Dressing-room cohesion is worth far more than impulsive spending.',
            moraleDelta: 5,
            boardDelta: 2,
            mediaHeatDelta: -4,
            quoteId: `"Skuad ini sudah cukup tangguh — chemistry tim adalah rekrutan terbaik kami."`,
            quoteEn: `"This squad is strong enough — team chemistry is our best signing."`,
            reactionSpeakerId: 'Seluruh Skuad',
            reactionSpeakerEn: 'Entire Squad',
            reactionId: 'Moral ruang ganti melonjak mendengar kepercayaan penuh Anda pada skuad yang ada.',
            reactionEn: 'Squad morale rises sharply at your total vote of confidence.',
          },
        ],
      }),
    });
  }

  // 8. Tactical Evolution & Formation Debate
  candidates.push({
    topicKey: 'pre_tactical_evolution',
    priority: 74,
    build: (j) => ({
      id: 'q_tactic_evo',
      topicKey: 'pre_tactical_evolution',
      journalist: j.name,
      outlet: j.outlet,
      questionId: `Beberapa pelatih lawan mengaku sudah mempelajari pola ${userClub.tactics.formation} milik ${userClub.name}. Apakah Anda menyiapkan variasi taktik kejutan?`,
      questionEn: `Several rival coaches claim they have studied ${userClub.name}'s ${userClub.tactics.formation} blueprint. Do you have tactical surprises up your sleeve?`,
      options: [
        {
          id: 'qte_evolve',
          tone: 'Calm',
          textId: 'Formasi di atas kertas hanyalah titik awal. Saat menguasai bola dan bertahan, bentuk kami terus berubah sesuai situasi pertandingan.',
          textEn: 'Formations on paper are only starting points. Our shape shifts fluidly in possession and out of possession.',
          moraleDelta: 3,
          boardDelta: 3,
          mediaHeatDelta: 0,
          quoteId: `"Sepak bola bukan sekadar angka formasi statis — melainkan penguasaan ruang dan momen."`,
          quoteEn: `"Football isn't static formation numbers — it is mastering space and timing."`,
          reactionSpeakerId: 'Analis Taktik',
          reactionSpeakerEn: 'Tactical Pundits',
          reactionId: 'Pemahaman taktik modern Anda menuai pujian di kolom sepak bola.',
          reactionEn: 'Pundits highlight your modern tactical intelligence.',
        },
        {
          id: 'qte_confident',
          tone: 'Assertive',
          textId: 'Mengetahui cara kami bermain adalah satu hal — mampu menghentikannya selama 90 menit adalah hal yang sama sekali berbeda!',
          textEn: 'Knowing how we play is one thing — actually stopping it for 90 minutes is another story altogether!',
          moraleDelta: 4,
          boardDelta: 1,
          rivalPressureDelta: 3,
          mediaHeatDelta: 8,
          quoteId: `"Silakan pelajari skema kami — menghentikannya di lapangan tidak semudah di papan tulis!"`,
          quoteEn: `"Study us all you want — stopping us on the grass is far harder than on a whiteboard!"`,
          reactionSpeakerId: 'Skuad & Suporter',
          reactionSpeakerEn: 'Squad & Fans',
          reactionId: 'Kepercayaan diri tinggi mengalir ke seluruh tim.',
          reactionEn: 'High confidence ripples through the squad.',
        },
      ],
    }),
  });

  // 9. Captain & Dressing Room Leadership
  const captainId = userClub.captainOrder?.[0] ?? userClub.setPieceTakers?.captainId;
  const captain = (captainId ? career.players[captainId] : undefined) ?? squad.sort((a, b) => b.age - a.age)[0];
  if (captain) {
    candidates.push({
      topicKey: 'pre_captain_leadership',
      priority: 70,
      build: (j) => ({
        id: `q_captain_${captain.id}`,
        topicKey: 'pre_captain_leadership',
        focusPlayerId: captain.id,
        journalist: j.name,
        outlet: j.outlet,
        questionId: `Peran kepemimpinan ${captain.name} di ruang ganti sering disebut vital menjaga fokus tim. Bagaimana hubungan kerja Anda dengannya musim ini?`,
        questionEn: `${captain.name}'s dressing-room leadership is often praised as vital to team focus. How strong is your working partnership with him this season?`,
        options: [
          {
            id: 'qcap_praise',
            tone: 'PlayerSpotlight',
            textId: `${captain.name} adalah perpanjangan tangan saya di lapangan. Profesionalisme dan suaranya membuat ruang ganti selalu solid.`,
            textEn: `${captain.name} is my voice on the pitch. His professionalism and standards keep the dressing room rock-solid.`,
            moraleDelta: 4,
            boardDelta: 2,
            playerMoraleDelta: 5,
            playerTrustDelta: 6,
            mediaHeatDelta: -2,
            quoteId: `"Pemimpin seperti ${captain.name} adalah anugerah bagi setiap pelatih."`,
            quoteEn: `"A leader like ${captain.name} is priceless for any manager."`,
            reactionSpeakerId: captain.name,
            reactionSpeakerEn: captain.name,
            reactionId: `${captain.name} makin berdedikasi mengawal kekompakan rekan-rekannya.`,
            reactionEn: `${captain.name} doubles down on rallying his teammates.`,
          },
          {
            id: 'qcap_group',
            tone: 'Calm',
            textId: 'Dia luar biasa, tetapi kami juga membangun grup kepemimpinan lintas generasi agar semua pemain merasa ikut memiliki klub ini.',
            textEn: 'He has been brilliant, and we also cultivate a wider leadership group so every generation feels ownership.',
            moraleDelta: 4,
            boardDelta: 2,
            playerTrustDelta: 3,
            mediaHeatDelta: -2,
            quoteId: `"Kami butuh banyak pemimpin di atas lapangan, bukan hanya satu ban kapten."`,
            quoteEn: `"We want leaders all across the pitch, not just one armband."`,
            reactionSpeakerId: 'Ruang Ganti',
            reactionSpeakerEn: 'Dressing Room',
            reactionId: 'Pemain senior dan muda sama-sama merasa didengar.',
            reactionEn: 'Both senior and younger players feel empowered.',
          },
        ],
      }),
    });
  }

  // 10. Cup Silverware Ambition (when alive in any domestic or continental cup)
  const aliveInCup = Object.values(career.cups ?? {}).some(
    (cup) =>
      cup &&
      !cup.championClubId &&
      cup.matches.some(
        (m) => !m.played && (m.homeClubId === userClub.id || m.awayClubId === userClub.id),
      ),
  );
  if (aliveInCup) {
    candidates.push({
      topicKey: 'pre_cup_ambition',
      priority: 77,
      build: (j) => ({
        id: 'q_cup_ambition',
        topicKey: 'pre_cup_ambition',
        journalist: j.name,
        outlet: j.outlet,
        questionId: `Klub Anda masih bersaing di kompetisi piala sekaligus liga. Apakah Anda memprioritaskan klasemen liga atau membidik trofi ganda musim ini?`,
        questionEn: `Your club is competing across both league and knockout cup fronts. Will you prioritize the league table or chase a trophy double?`,
        options: [
          {
            id: 'qcup_both',
            tone: 'Passionate',
            textId: `Klub sebesar ${userClub.name} tidak memilih-milih kompetisi! Kami ingin melangkah sejauh mungkin di semua ajang dan membawa pulang trofi!`,
            textEn: `A club of ${userClub.name}'s stature never picks and chooses! We compete to win on every single front!`,
            moraleDelta: 5,
            boardDelta: 3,
            mediaHeatDelta: 6,
            quoteId: `"Kami tidak melepas satu kompetisi pun — kami bertarung untuk setiap trofi yang tersedia!"`,
            quoteEn: `"We sacrifice nothing — we fight for every piece of silverware available!"`,
            reactionSpeakerId: 'Suporter & Direksi',
            reactionSpeakerEn: 'Fans & Board',
            reactionId: 'Mentalitas pemenang Anda mendapat sambutan hangat dari fans dan dewan.',
            reactionEn: 'Both supporters and directors applaud your trophy hunger.',
          },
          {
            id: 'qcup_balance',
            tone: 'Calm',
            textId: 'Liga adalah roti utama kami setiap pekan, namun kompetisi piala memberi panggung fantastis bagi kedalaman skuad untuk unjuk gigi.',
            textEn: 'The league is our bread and butter, while cup ties offer a fantastic stage for our squad depth to shine.',
            moraleDelta: 3,
            boardDelta: 2,
            mediaHeatDelta: -2,
            quoteId: `"Jadwal padat membutuhkan keseimbangan cerdas antara liga dan piala."`,
            quoteEn: `"Fighting on multiple fronts demands smart squad management."`,
            reactionSpeakerId: 'Pemain Rotasi',
            reactionSpeakerEn: 'Rotation Players',
            reactionId: 'Pemain pelapis makin termotivasi menghadapi jadwal piala.',
            reactionEn: 'Squad players feel fired up for upcoming cup opportunities.',
          },
        ],
      }),
    });
  }

  // 11. Home Fortress vs Away Test
  const nextFix = career.fixtures
    .filter((f) => !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (nextFix) {
    const isNextHome = nextFix.homeClubId === userClub.id;
    candidates.push({
      topicKey: isNextHome ? 'pre_home_fortress' : 'pre_away_test',
      priority: 71,
      build: (j) => ({
        id: isNextHome ? 'q_home_fortress' : 'q_away_test',
        topicKey: isNextHome ? 'pre_home_fortress' : 'pre_away_test',
        journalist: j.name,
        outlet: j.outlet,
        questionId: isNextHome
          ? `Bermain di hadapan pendukung sendiri di ${userClub.stadium} selalu menghadirkan ekspektasi kemenangan. Bagaimana Anda memanfaatkan atmosfer kandang?`
          : `Laga tandang di markas ${oppClub?.name ?? 'lawan'} dikenal sulit dengan tekanan suporter tuan rumah. Apa kunci mencuri poin di laga tandang?`,
        questionEn: isNextHome
          ? `Playing in front of your home faithful at ${userClub.stadium} always brings expectation. How will you harness that atmosphere?`
          : `Travelling to ${oppClub?.name ?? 'the opposition'} is always a hostile test. What is the key to taking points on the road?`,
        options: [
          {
            id: 'qha_fast',
            tone: 'Passionate',
            textId: isNextHome
              ? `Kami ingin langsung tancap gas sejak menit pertama agar ${userClub.stadium} bergemuruh dan lawan tertekan!`
              : 'Kami datang bukan untuk sekadar bertahan! Jika kami tenang mengontrol bola di 15 menit awal, tekanan akan berbalik ke tuan rumah.',
            textEn: isNextHome
              ? `We want a blistering start from minute one to get ${userClub.stadium} roaring and pin them back!`
              : 'We are not travelling just to park the bus! Control the opening 15 minutes and the pressure flips onto the hosts.',
            moraleDelta: 4,
            boardDelta: 2,
            mediaHeatDelta: 4,
            quoteId: isNextHome
              ? `"Kami ingin menjadikan ${userClub.stadium} benteng yang menakutkan bagi setiap tamu!"`
              : `"Mental tandang kami kuat — kami datang untuk berani bermain dan membawa pulang poin!"`,
            quoteEn: isNextHome
              ? `"We want ${userClub.stadium} to be an intimidating fortress for every visitor!"`
              : `"Our away mentality is fearless — we go there to play our football and win!"`,
            reactionSpeakerId: 'Suporter & Skuad',
            reactionSpeakerEn: 'Fans & Squad',
            reactionId: 'Pemain merasa siap secara mental menghadapi atmosfer pertandingan.',
            reactionEn: 'Players feel mentally primed for the matchday atmosphere.',
          },
          {
            id: 'qha_patient',
            tone: 'Calm',
            textId: 'Kesabaran dan kedewasaan membaca momentum adalah kuncinya. Jangan terpancing emosi, jalankan rencana 90 menit penuh.',
            textEn: 'Patience and game-management are key. Stay emotionally composed and execute the plan for all 90 minutes.',
            moraleDelta: 3,
            boardDelta: 2,
            mediaHeatDelta: -3,
            quoteId: `"Ketenangan dan disiplin sepanjang 90 menit selalu memberi peluang terbaik."`,
            quoteEn: `"Composure and 90-minute discipline always give us the best platform."`,
            reactionSpeakerId: 'Staf Pelatih',
            reactionSpeakerEn: 'Coaching Staff',
            reactionId: 'Skuad terlihat tenang dan fokus pada detail taktik.',
            reactionEn: 'The squad looks composed and locked into tactical details.',
          },
        ],
      }),
    });
  }

  // 12. Title Race / Survival Pressure (mid-season+)
  if (career.currentWeek >= 4 && (rank <= 3 || rank >= total - 3)) {
    const isTop = rank <= 3;
    candidates.push({
      topicKey: isTop ? 'pre_title_pressure' : 'pre_survival_battle',
      priority: 82,
      build: (j) => ({
        id: isTop ? 'q_title_press' : 'q_survival_press',
        topicKey: isTop ? 'pre_title_pressure' : 'pre_survival_battle',
        journalist: j.name,
        outlet: j.outlet,
        questionId: isTop
          ? `Posisi #${rank} menempatkan ${userClub.name} dalam sorotan perburuan gelar ${compLabelId}. Apakah skuad Anda siap menghadapi tekanan papan atas?`
          : `Dengan posisi #${rank} saat ini, tekanan keluar dari papan bawah ${compLabelId} semakin nyata. Bagaimana Anda menjaga keyakinan pemain?`,
        questionEn: isTop
          ? `Sitting #${rank} puts ${userClub.name} squarely in the ${compLabelEn} title spotlight. Can your squad handle the heat at the top?`
          : `Sitting #${rank} puts real pressure on ${userClub.name} near the bottom of ${compLabelEn}. How are you keeping belief alive?`,
        options: [
          {
            id: 'qts_embrace',
            tone: 'Passionate',
            textId: isTop
              ? 'Tekanan memburu gelar adalah privilese! Kami menikmati setiap detiknya dan siap membuktikan mental juara.'
              : 'Di saat sulit seperti inilah karakter sejati terlihat. Kami bersatu erat dan siap membalikkan keadaan!',
            textEn: isTop
              ? 'Pressure at the top is a privilege! We embrace every second and are ready to prove our mentality.'
              : 'Tough moments reveal true character. This group is tightly united and ready to turn the tide!',
            moraleDelta: 5,
            boardDelta: 2,
            mediaHeatDelta: 6,
            quoteId: isTop
              ? `"Tekanan papan atas adalah privilese — kami menikmati perburuan ini!"`
              : `"Kami bersatu dan tidak akan goyah — kebangkitan ${userClub.name} dimulai sekarang!"`,
            quoteEn: isTop
              ? `"Pressure at the summit is a privilege — we relish the chase!"`
              : `"We stand united — ${userClub.name}'s fightback starts right now!"`,
            reactionSpeakerId: 'Ruang Ganti',
            reactionSpeakerEn: 'Dressing Room',
            reactionId: 'Pesan penuh keyakinan Anda mengangkat mental seluruh pemain.',
            reactionEn: 'Your rallying message lifts belief across the squad.',
          },
          {
            id: 'qts_process',
            tone: 'Calm',
            textId: 'Jangan terlalu sering melihat papan klasemen. Fokus pada kualitas latihan harian dan performa di lapangan, hasilnya akan mengikuti.',
            textEn: 'Stop staring at the league table. Focus on daily training standards and performances, and the points will follow.',
            moraleDelta: 3,
            boardDelta: 3,
            mediaHeatDelta: -4,
            quoteId: `"Fokus pada proses setiap hari — papan klasemen akan mengurus dirinya sendiri."`,
            quoteEn: `"Focus on daily standards — the league table will take care of itself."`,
            reactionSpeakerId: 'Direksi Klub',
            reactionSpeakerEn: 'Club Board',
            reactionId: 'Pendekatan tenang dan terukur Anda menenangkan suasana klub.',
            reactionEn: 'Your steady, process-first outlook calms the club.',
          },
        ],
      }),
    });
  }

  return candidates;
}

/**
 * Selects up to `count` fresh, contextually high-priority questions while
 * strictly avoiding any `topicKey` present in `recentKeys` (anti-repetition memory),
 * falling back gracefully only if the entire pool has been exhausted.
 */
export function selectFreshTopics(
  candidates: PressTopicCandidate[],
  recentKeys: Set<string>,
  seedHash: number,
  count: number,
  journalists: JournalistInfo[],
): PressQuestion[] {
  const fresh = candidates.filter((c) => !recentKeys.has(c.topicKey));
  const pool = fresh.length >= count ? fresh : [...fresh, ...candidates.filter((c) => recentKeys.has(c.topicKey))];

  // Add deterministic pseudo-random jitter to priority so equally relevant topics rotate smoothly
  const ranked = pool
    .map((c, idx) => {
      const jitter = ((seedHash + idx * 37 + c.topicKey.length * 13) % 19) - 9;
      const penalty = recentKeys.has(c.topicKey) ? -45 : 0;
      return { c, score: c.priority + jitter + penalty };
    })
    .sort((a, b) => b.score - a.score);

  const picked: PressQuestion[] = [];
  const usedKeys = new Set<string>();
  for (const item of ranked) {
    if (picked.length >= count) break;
    if (usedKeys.has(item.c.topicKey)) continue;
    usedKeys.add(item.c.topicKey);
    const jIdx = (seedHash + picked.length * 3) % journalists.length;
    const fjIdx = (jIdx + 2) % journalists.length;
    picked.push(item.c.build(journalists[jIdx], journalists[fjIdx]));
  }
  return picked;
}
