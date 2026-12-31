import type { CareerState, Club, Player } from '../../types/game';
import { getClubForeignQuota } from '../fmEngine';

export const MAX_SQUAD_REGISTRATION = 25;

export function getLeagueForeignQuota(club: Club | undefined): number {
  return getClubForeignQuota(club).maxRegistered;
}

export function getMatchdayForeignLimit(club: Club | undefined): number {
  return getClubForeignQuota(club).maxInXI;
}

export interface SquadRegistrationStatus {
  maxSquad: number;
  maxForeign: number;
  registeredIds: string[];
  registeredCount: number;
  foreignRegisteredCount: number;
  u21ExemptCount: number;
  valid: boolean;
}

export function buildDefaultRegisteredIds(
  club: Club,
  players: Record<string, Player>,
  precomputedClubPlayers?: Player[],
): string[] {
  const maxForeign = getLeagueForeignQuota(club);
  const startingSet = new Set((club.tactics?.slots ?? []).map((s) => s.playerId).filter(Boolean) as string[]);
  const source = precomputedClubPlayers ?? Object.values(players ?? {});
  const senior = source
    .filter((p) => p && p.clubId === club.id && !p.isAcademy && p.age > 21)
    .sort((a, b) => {
      const aStart = startingSet.has(a.id) ? 1 : 0;
      const bStart = startingSet.has(b.id) ? 1 : 0;
      if (bStart !== aStart) return bStart - aStart;
      return b.ca - a.ca;
    });

  const picked: string[] = [];
  let foreignCount = 0;
  for (const p of senior) {
    if (picked.length >= MAX_SQUAD_REGISTRATION) break;
    if (p.isForeign) {
      if (foreignCount >= maxForeign) continue;
      foreignCount++;
    }
    picked.push(p.id);
  }
  return picked;
}

export function getSquadRegistrationStatus(career: CareerState, clubId: string): SquadRegistrationStatus {
  const club = career.clubs[clubId];
  const maxForeign = getLeagueForeignQuota(club);
  if (!club) {
    return {
      maxSquad: MAX_SQUAD_REGISTRATION,
      maxForeign,
      registeredIds: [],
      registeredCount: 0,
      foreignRegisteredCount: 0,
      u21ExemptCount: 0,
      valid: true,
    };
  }
  const seniorOver21 = Object.values(career.players).filter(
    (p) => p.clubId === clubId && !p.isAcademy && p.age > 21,
  );
  const u21ExemptCount = Object.values(career.players).filter(
    (p) => p.clubId === clubId && !p.isAcademy && p.age <= 21,
  ).length;
  const validIds = new Set(seniorOver21.map((p) => p.id));
  const raw = club.registeredPlayerIds
    ? club.registeredPlayerIds.filter((id) => validIds.has(id))
    : buildDefaultRegisteredIds(club, career.players);
  const foreignRegisteredCount = raw.filter((id) => career.players[id]?.isForeign).length;

  return {
    maxSquad: MAX_SQUAD_REGISTRATION,
    maxForeign,
    registeredIds: raw,
    registeredCount: raw.length,
    foreignRegisteredCount,
    u21ExemptCount,
    valid: raw.length <= MAX_SQUAD_REGISTRATION && foreignRegisteredCount <= maxForeign,
  };
}

export function autoRegisterSquad(career: CareerState, clubId: string): CareerState {
  const club = career.clubs[clubId];
  if (!club) return career;
  const picked = buildDefaultRegisteredIds(club, career.players);
  return {
    ...career,
    clubs: {
      ...career.clubs,
      [clubId]: {
        ...club,
        registeredPlayerIds: picked,
      },
    },
  };
}

export function togglePlayerRegistration(
  career: CareerState,
  clubId: string,
  playerId: string,
): { ok: boolean; career: CareerState; messageId: string; messageEn: string } {
  const club = career.clubs[clubId];
  const player = career.players[playerId];
  if (!club || !player || player.clubId !== clubId || player.isAcademy) {
    return { ok: false, career, messageId: 'Pemain tidak valid.', messageEn: 'Invalid player.' };
  }
  if (player.age <= 21) {
    return {
      ok: true,
      career,
      messageId: `${player.name} (U-21) otomatis terdaftar tanpa memakan kuota 25 pemain.`,
      messageEn: `${player.name} (U-21) is automatically eligible without using a 25-man squad slot.`,
    };
  }
  const status = getSquadRegistrationStatus(career, clubId);
  const currentSet = new Set(status.registeredIds);
  if (currentSet.has(playerId)) {
    currentSet.delete(playerId);
    const updated: CareerState = {
      ...career,
      clubs: {
        ...career.clubs,
        [clubId]: { ...club, registeredPlayerIds: Array.from(currentSet) },
      },
    };
    return {
      ok: true,
      career: updated,
      messageId: `${player.name} dikeluarkan dari daftar skuad 25 pemain.`,
      messageEn: `${player.name} removed from the 25-player registered squad.`,
    };
  }
  if (currentSet.size >= MAX_SQUAD_REGISTRATION) {
    return {
      ok: false,
      career,
      messageId: `Kuota pendaftaran skuad penuh (${MAX_SQUAD_REGISTRATION}/${MAX_SQUAD_REGISTRATION}). Keluarkan pemain lain terlebih dahulu.`,
      messageEn: `Squad registration limit reached (${MAX_SQUAD_REGISTRATION}/${MAX_SQUAD_REGISTRATION}). Unregister another player first.`,
    };
  }
  if (player.isForeign && status.foreignRegisteredCount >= status.maxForeign) {
    return {
      ok: false,
      career,
      messageId: `Kuota pemain asing liga penuh (${status.foreignRegisteredCount}/${status.maxForeign}).`,
      messageEn: `League foreign player quota reached (${status.foreignRegisteredCount}/${status.maxForeign}).`,
    };
  }
  currentSet.add(playerId);
  const updated: CareerState = {
    ...career,
    clubs: {
      ...career.clubs,
      [clubId]: { ...club, registeredPlayerIds: Array.from(currentSet) },
    },
  };
  return {
    ok: true,
    career: updated,
    messageId: `${player.name} resmi didaftarkan ke skuad liga (${currentSet.size}/${MAX_SQUAD_REGISTRATION}).`,
    messageEn: `${player.name} registered to the league squad (${currentSet.size}/${MAX_SQUAD_REGISTRATION}).`,
  };
}
