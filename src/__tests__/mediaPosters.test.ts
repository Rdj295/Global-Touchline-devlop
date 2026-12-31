import { describe, expect, it } from 'vitest';
import {
  MEDIA_POSTERS,
  MEDIA_POSTER_POOLS,
  getPosterForCategory,
  getRegionLeagueBanner,
  resolvePosterForArticle,
} from '../data/mediaChannels';
import type { NewsArticle, NewsCategory } from '../types/game';

const ALL_CATEGORIES: NewsCategory[] = [
  'TRANSFER_RUMOR',
  'BIG_MATCH',
  'MATCH_TACTICS',
  'PRESS_QUOTE',
  'LEAGUE_HEADLINE',
  'GARUDA_2026',
  'ASIAN_MARKET',
  'FIFA_BREAK',
  'DISCIPLINE',
];

function makeArticle(overrides: Partial<NewsArticle>): NewsArticle {
  return {
    id: 'art-1',
    date: '2026-08-12',
    category: 'LEAGUE_HEADLINE',
    importance: 'standard',
    source: 'Opta Analyst',
    readMinutes: 2,
    titleId: 'Berita uji',
    titleEn: 'Test news',
    summaryId: 'Ringkasan',
    summaryEn: 'Summary',
    bodyId: 'Isi',
    bodyEn: 'Body',
    relatedClubIds: [],
    relatedPlayerIds: [],
    ...overrides,
  };
}

describe('Media poster catalog, pools, rotation & region banners', () => {
  it('exposes 24 unique posters in MEDIA_POSTERS with >= 2 variants per category', () => {
    const vals = Object.values(MEDIA_POSTERS);
    expect(vals.length).toBe(24);
    for (const cat of ALL_CATEGORIES) {
      const pool = MEDIA_POSTER_POOLS[cat];
      expect(pool.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('rotates deterministically across multiple posters within a category', () => {
    const picked = new Set<string>();
    for (let i = 0; i < 20; i += 1) {
      picked.add(getPosterForCategory('TRANSFER_RUMOR', `transfer-${i}`).posterSrc);
    }
    expect(picked.size).toBeGreaterThanOrEqual(2);
  });

  it('routes keyword-specific stories to thematic posters', () => {
    const youth = resolvePosterForArticle(
      makeArticle({ id: 'y1', category: 'MATCH_TACTICS', titleId: 'Bintang akademi U-19 naik kelas' }),
    );
    expect(youth.src).toBe(MEDIA_POSTERS.tacticsTraining);

    const medical = resolvePosterForArticle(
      makeArticle({ id: 'm1', category: 'DISCIPLINE', titleEn: 'Striker injury rehab update' }),
    );
    expect(medical.src).toBe(MEDIA_POSTERS.disciplineMedical);

    const redCard = resolvePosterForArticle(
      makeArticle({ id: 'r1', category: 'DISCIPLINE', titleEn: 'Red card ban handed down' }),
    );
    expect(redCard.src).toBe(MEDIA_POSTERS.disciplineReferee);
  });

  it('returns regional banners matching league region', () => {
    expect(getRegionLeagueBanner('KSA', 'KSA_1').src).toBe(MEDIA_POSTERS.asiaGulf);
    expect(getRegionLeagueBanner('JPN', 'JPN_1').src).toBe(MEDIA_POSTERS.asiaEast);
    const idn = getRegionLeagueBanner('IDN', 'IDN_1').src;
    expect([MEDIA_POSTERS.garudaJakarta, MEDIA_POSTERS.garudaChoreo]).toContain(idn);
  });
});
