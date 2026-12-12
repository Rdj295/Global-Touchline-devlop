import { AsianLeagueId, DisplayCurrency, Language, LeagueTier } from '../types/game';

const CURRENCY_STORAGE_KEY = 'touchline_display_currency_v1';

// Conversion rates from internal base ledger unit (1 EUR = 17,000 internal units)
export const CURRENCY_META: Record<
  DisplayCurrency,
  { code: DisplayCurrency; symbol: string; divisor: number; label: string }
> = {
  EUR: { code: 'EUR', symbol: '€', divisor: 17_000, label: 'EUR (€)' },
  GBP: { code: 'GBP', symbol: '£', divisor: 20_000, label: 'GBP (£)' },
  USD: { code: 'USD', symbol: '$', divisor: 15_800, label: 'USD ($)' },
  IDR: { code: 'IDR', symbol: 'Rp', divisor: 1, label: 'IDR (Rp)' },
};

export const EUR_TO_BASE = 17_000;

export function eurToBase(eurAmount: number): number {
  return Math.round(eurAmount * EUR_TO_BASE);
}

let activeCurrency: DisplayCurrency = (() => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY) as DisplayCurrency | null;
      if (saved && saved in CURRENCY_META) return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'EUR';
})();

export function getActiveCurrency(): DisplayCurrency {
  return activeCurrency;
}

export function setActiveCurrency(next: DisplayCurrency): void {
  activeCurrency = next;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, next);
    }
  } catch {
    // ignore
  }
}

export const TIER_LABELS: Record<LeagueTier, { id: string; en: string; short: string }> = {
  LIGA_1: { id: 'Divisi 1', en: 'Division 1', short: 'Div 1' },
  LIGA_2: { id: 'Divisi 2', en: 'Division 2', short: 'Div 2' },
  LIGA_NUSANTARA: { id: 'Divisi 3', en: 'Division 3', short: 'Div 3' },
};

export const ASIAN_LEAGUE_LABELS: Record<
  AsianLeagueId,
  { id: string; en: string; short: string; countryId: string; countryEn: string; code: string }
> = {
  J1_LEAGUE: {
    id: 'J1 League Jepang',
    en: 'J1 League (Japan)',
    short: 'J1 League',
    countryId: 'Jepang',
    countryEn: 'Japan',
    code: 'JPN',
  },
  K_LEAGUE_1: {
    id: 'K League 1 Korea',
    en: 'K League 1 (South Korea)',
    short: 'K League 1',
    countryId: 'Korea Selatan',
    countryEn: 'South Korea',
    code: 'KOR',
  },
  THAI_LEAGUE_1: {
    id: 'Thai League 1',
    en: 'Thai League 1',
    short: 'Thai League',
    countryId: 'Thailand',
    countryEn: 'Thailand',
    code: 'THA',
  },
  MALAYSIA_SUPER: {
    id: 'Liga Super Malaysia',
    en: 'Malaysia Super League',
    short: 'Liga Super MY',
    countryId: 'Malaysia',
    countryEn: 'Malaysia',
    code: 'MAS',
  },
  SAUDI_PRO: {
    id: 'Saudi Pro League',
    en: 'Saudi Pro League',
    short: 'Saudi Pro',
    countryId: 'Arab Saudi',
    countryEn: 'Saudi Arabia',
    code: 'KSA',
  },
  A_LEAGUE: {
    id: 'A-League Australia',
    en: 'A-League Men (Australia)',
    short: 'A-League',
    countryId: 'Australia',
    countryEn: 'Australia',
    code: 'AUS',
  },
  V_LEAGUE_1: {
    id: 'V.League 1 Vietnam',
    en: 'V.League 1 (Vietnam)',
    short: 'V.League 1',
    countryId: 'Vietnam',
    countryEn: 'Vietnam',
    code: 'VIE',
  },
  SINGAPORE_PL: {
    id: 'Singapore Premier League',
    en: 'Singapore Premier League',
    short: 'S-League',
    countryId: 'Singapura',
    countryEn: 'Singapore',
    code: 'SGP',
  },
  CHINESE_SUPER: {
    id: 'Chinese Super League',
    en: 'Chinese Super League',
    short: 'CSL',
    countryId: 'Tiongkok',
    countryEn: 'China',
    code: 'CHN',
  },
  QATAR_STARS: {
    id: 'Qatar Stars League',
    en: 'Qatar Stars League',
    short: 'QSL',
    countryId: 'Qatar',
    countryEn: 'Qatar',
    code: 'QAT',
  },
};

const DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_FULL_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DAYS_FULL_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const MONTHS_FULL_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatCalendarDate(isoDate: string, lang: Language = 'id', includeWeekday = true): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const wd = lang === 'id' ? DAYS_ID[d.getUTCDay()] : DAYS_EN[d.getUTCDay()];
  const mon = lang === 'id' ? MONTHS_ID[d.getUTCMonth()] : MONTHS_EN[d.getUTCMonth()];
  const day = d.getUTCDate();
  const yr = d.getUTCFullYear();
  return includeWeekday ? `${wd}, ${day} ${mon} ${yr}` : `${day} ${mon} ${yr}`;
}

export function formatFullCalendarDate(isoDate: string, lang: Language = 'id'): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const wd = lang === 'id' ? DAYS_FULL_ID[d.getUTCDay()] : DAYS_FULL_EN[d.getUTCDay()];
  const mon = lang === 'id' ? MONTHS_FULL_ID[d.getUTCMonth()] : MONTHS_FULL_EN[d.getUTCMonth()];
  const day = d.getUTCDate();
  const yr = d.getUTCFullYear();
  return `${wd}, ${day} ${mon} ${yr}`;
}

export function formatShortDayMonth(isoDate: string, lang: Language = 'id'): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const mon = lang === 'id' ? MONTHS_ID[d.getUTCMonth()] : MONTHS_EN[d.getUTCMonth()];
  return `${d.getUTCDate()} ${mon}`;
}

export function formatMoney(
  baseAmount: number,
  lang: Language = 'id',
  compactOrCurrency: boolean | DisplayCurrency = true,
  currencyOverride?: DisplayCurrency,
): string {
  const compact = typeof compactOrCurrency === 'boolean' ? compactOrCurrency : true;
  const cur =
    currencyOverride ??
    (typeof compactOrCurrency === 'string' ? compactOrCurrency : activeCurrency);
  const meta = CURRENCY_META[cur];
  const neg = baseAmount < 0;
  const sign = neg ? '-' : '';
  const absRaw = Math.abs(baseAmount);

  if (cur === 'IDR') {
    if (compact) {
      if (absRaw >= 1_000_000_000_000) {
        const val = (absRaw / 1_000_000_000_000).toFixed(2);
        return lang === 'id' ? `${sign}Rp ${val.replace('.', ',')} T` : `${sign}IDR ${val}T`;
      }
      if (absRaw >= 1_000_000_000) {
        const val = (absRaw / 1_000_000_000).toFixed(absRaw >= 10_000_000_000 ? 1 : 2);
        return lang === 'id' ? `${sign}Rp ${val.replace('.', ',')} M` : `${sign}IDR ${val}B`;
      }
      if (absRaw >= 1_000_000) {
        const val = Math.round(absRaw / 1_000_000);
        return lang === 'id' ? `${sign}Rp ${val} jt` : `${sign}IDR ${val}M`;
      }
      if (absRaw >= 1_000) {
        const val = Math.round(absRaw / 1_000);
        return lang === 'id' ? `${sign}Rp ${val} rb` : `${sign}IDR ${val}K`;
      }
    }
    const formatted = Math.round(absRaw).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
    return lang === 'id' ? `${sign}Rp ${formatted}` : `${sign}IDR ${formatted}`;
  }

  const converted = absRaw / meta.divisor;
  if (compact) {
    if (converted >= 1_000_000_000) {
      const val = (converted / 1_000_000_000).toFixed(2);
      return lang === 'id'
        ? `${sign}${meta.symbol}${val.replace('.', ',')} M`
        : `${sign}${meta.symbol}${val}B`;
    }
    if (converted >= 1_000_000) {
      const val = (converted / 1_000_000).toFixed(converted >= 10_000_000 ? 1 : 2);
      return lang === 'id'
        ? `${sign}${meta.symbol}${val.replace('.', ',')} jt`
        : `${sign}${meta.symbol}${val}M`;
    }
    if (converted >= 1_000) {
      const val = converted >= 100_000 ? Math.round(converted / 1_000).toString() : (converted / 1_000).toFixed(1);
      return lang === 'id'
        ? `${sign}${meta.symbol}${val.replace('.', ',')} rb`
        : `${sign}${meta.symbol}${val}K`;
    }
  }
  const formatted = Math.round(converted).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
  return `${sign}${meta.symbol}${formatted}`;
}

// Legacy alias kept so every existing call site automatically reflects the active global currency (EUR/GBP/USD/IDR)
export function formatIDR(amount: number, lang: Language = 'id', compact = true): string {
  return formatMoney(amount, lang, compact);
}

export const WEEKS_PER_YEAR = 52;

export function toAnnualWage(weeklyWage: number): number {
  return Math.round(weeklyWage * WEEKS_PER_YEAR);
}

export function toWeeklyWage(annualWage: number): number {
  return Math.max(500_000, Math.round(annualWage / WEEKS_PER_YEAR));
}

export function formatAnnualWage(
  weeklyWage: number,
  lang: Language = 'id',
  includeUnit = true,
  compact = true,
): string {
  const base = formatMoney(toAnnualWage(weeklyWage), lang, compact);
  if (!includeUnit) return base;
  return lang === 'id' ? `${base}/thn` : `${base}/yr`;
}

export function formatWeeklyWage(
  weeklyWage: number,
  lang: Language = 'id',
  currencyOverride?: DisplayCurrency,
): string {
  const base = formatMoney(Math.round(weeklyWage), lang, true, currencyOverride);
  return lang === 'id' ? `${base}/pekan` : `${base}/wk`;
}

export const TEXT = {
  topTabs: {
    home: { id: 'BERANDA', en: 'HOME' },
    info: { id: 'INFORMASI', en: 'INFO' },
    team: { id: 'TIM', en: 'TEAM' },
    market: { id: 'PASAR', en: 'MARKET' },
    club: { id: 'KLUB', en: 'CLUB' },
  },
  shell: {
    currentDate: { id: 'TANGGAL SAAT INI', en: 'CURRENT DATE' },
    budget: { id: 'ANGGARAN', en: 'BUDGET' },
    wages: { id: 'GAJI', en: 'WAGES' },
    news: { id: 'BERITA', en: 'NEWS' },
    advanceOneDay: { id: 'LANJUT SATU HARI', en: 'ADVANCE ONE DAY' },
    goToMatch: { id: 'MASUK KE PERTANDINGAN', en: 'GO TO MATCH' },
    rotateTitle: { id: 'Mode Lanskap Disarankan', en: 'Landscape Mode Recommended' },
    rotateBody: {
      id: 'Putar perangkat Anda ke posisi horizontal untuk pengalaman manajer sepak bola terbaik.',
      en: 'Rotate your device horizontally for the best football management layout.',
    },
    continuePortrait: { id: 'Lanjutkan', en: 'Continue' },
  },
  dashboard: {
    nextMatch: { id: 'PERTANDINGAN BERIKUTNYA', en: 'NEXT MATCH' },
    bestPlayer: { id: 'PEMAIN TERBAIK', en: 'BEST PLAYER' },
    standings: { id: 'KLASEMEN', en: 'STANDINGS' },
    teamCol: { id: 'TIM', en: 'TEAM' },
    playedCol: { id: 'MAIN', en: 'PL' },
    gdCol: { id: 'SG', en: 'GD' },
    ptsCol: { id: 'POIN', en: 'PTS' },
    avgRating: { id: 'Rating Rata-Rata', en: 'Avg Rating' },
  },
  // Authentic Indonesian football terminology (eliminates literal machine translations)
  football: {
    match: { id: 'PERTANDINGAN', en: 'MATCH' },
    played: { id: 'MAIN', en: 'PLAYED' },
    goToMatch: { id: 'MASUK KE PERTANDINGAN', en: 'GO TO MATCH' },
    live: { id: 'LIVE', en: 'LIVE' },
    friendly: { id: 'PERSAHABATAN', en: 'FRIENDLY' },
    form: { id: 'PERFORMA', en: 'FORM' },
    sunday: { id: 'MINGGU', en: 'SUNDAY' },
    cleanSheet: { id: 'NIRBOBOL', en: 'CLEAN SHEET' },
    defending: { id: 'BERTAHAN', en: 'DEFENDING' },
    jerseyNo: { id: 'NO', en: 'NO' },
    pitch: { id: 'LAPANGAN', en: 'PITCH' },
    residence: { id: 'ASRAMA', en: 'RESIDENCE' },
  },
  infoHub: {
    backHome: { id: 'Beranda', en: 'Home' },
    inbox: { id: 'KOTAK MASUK', en: 'INBOX' },
    calendar: { id: 'KALENDER', en: 'CALENDAR' },
    standings: { id: 'KLASEMEN', en: 'STANDINGS' },
    searchMessages: { id: 'Telusuri pesan...', en: 'Search messages...' },
    backToToday: { id: 'KEMBALI KE HARI INI', en: 'BACK TO TODAY' },
    restDay: { id: 'Hari libur', en: 'Rest day' },
    today: { id: 'HARI INI', en: 'TODAY' },
    leagueLeader: { id: 'Pemimpin Klasemen', en: 'League Leader' },
    results: { id: 'HASIL', en: 'RESULTS' },
    topScorers: { id: 'PENCETAK GOL', en: 'TOP SCORERS' },
    assists: { id: 'ASIST', en: 'ASSISTS' },
    cleanSheets: { id: 'NIRBOBOL', en: 'CLEAN SHEETS' },
  },
  teamHub: {
    squad: { id: 'SKUAD', en: 'SQUAD' },
    tactics: { id: 'TAKTIK', en: 'TACTICS' },
    dynamics: { id: 'DINAMIKA', en: 'DYNAMICS' },
    academy: { id: 'AKADEMI', en: 'ACADEMY' },
    searchPlayers: { id: 'Cari pemain...', en: 'Search players...' },
    all: { id: 'SEMUA', en: 'ALL' },
    loanedOut: { id: 'DIPINJAMKAN', en: 'LOANED OUT' },
    yourAcademy: { id: 'Akademi Anda', en: 'Your Academy' },
    worldNetwork: { id: '01 JARINGAN DUNIA', en: '01 WORLD NETWORK' },
    myAcademy: { id: '02 AKADEMI SAYA', en: '02 MY ACADEMY' },
    youthPlayers: { id: '03 PEMAIN MUDA', en: '03 YOUTH PLAYERS' },
    mainAcademy: { id: 'AKADEMI UTAMA', en: 'MAIN ACADEMY' },
    satelliteAcademy: { id: 'AKADEMI SATELIT', en: 'SATELLITE ACADEMY' },
    academyLevel: { id: 'TINGKAT AKADEMI', en: 'ACADEMY LEVEL' },
    upkeep: { id: 'PEMELIHARAAN', en: 'MAINTENANCE' },
    enterAcademy: { id: 'MASUK AKADEMI', en: 'ENTER ACADEMY' },
    nextIntake: { id: 'Asupan berikutnya', en: 'Next intake' },
    facility: { id: 'FASILITAS', en: 'FACILITY' },
    investment: { id: 'INVESTASI', en: 'INVESTMENT' },
    construction: { id: 'KONSTRUKSI', en: 'CONSTRUCTION' },
    promoteFirstTeam: { id: '↑ TIM PERTAMA', en: '↑ FIRST TEAM' },
  },
  nav: {
    hub: { id: 'Beranda', en: 'Home' },
    inbox: { id: 'Kotak Masuk', en: 'Inbox' },
    social: { id: 'Media Sosial', en: 'Social Media' },
    calendar: { id: 'Kalender & Jadwal', en: 'Calendar & Schedule' },
    board: { id: 'Ruang Direksi', en: 'Board Room' },
    squad: { id: 'Skuad & Dinamika', en: 'Squad & Dynamics' },
    tactics: { id: 'Taktik & Bola Mati', en: 'Tactics & Set Pieces' },
    medical: { id: 'Pusat Medis', en: 'Medical Center' },
    matchday: { id: 'Pertandingan', en: 'Matchday' },
    staff: { id: 'Manajer & Staf', en: 'Manager & Staff' },
    analytics: { id: 'Analitik', en: 'Analytics' },
    scouting: { id: 'Pusat Scout', en: 'Scout Center' },
    transfers: { id: 'Bursa Transfer', en: 'Transfers' },
    development: { id: 'Latihan & Akademi', en: 'Training & Academy' },
    finances: { id: 'Keuangan', en: 'Finances' },
    competitions: { id: 'Kompetisi & Klasemen', en: 'Competitions & Tables' },
  },
  common: {
    continue: { id: 'Lanjut Satu Hari', en: 'Advance One Day' },
    playMatch: { id: 'Masuk ke Pertandingan', en: 'Go to Match' },
    nextSeason: { id: 'Musim Baru', en: 'New Season' },
    save: { id: 'Simpan', en: 'Save' },
    saved: { id: 'Tersimpan', en: 'Saved' },
    cancel: { id: 'Batal', en: 'Cancel' },
    close: { id: 'Tutup', en: 'Close' },
    search: { id: 'Cari pemain atau klub...', en: 'Search player or club...' },
    all: { id: 'Semua', en: 'All' },
    week: { id: 'Pekan', en: 'Week' },
    season: { id: 'Musim', en: 'Season' },
    home: { id: 'Kandang', en: 'Home' },
    away: { id: 'Tandang', en: 'Away' },
    age: { id: 'Usia', en: 'Age' },
    pos: { id: 'Pos', en: 'Pos' },
    value: { id: 'Nilai Pasar', en: 'Market Value' },
    wage: { id: 'Gaji / Pekan', en: 'Wage / Wk' },
    rating: { id: 'Rating', en: 'Rating' },
    goals: { id: 'Gol', en: 'Goals' },
    assists: { id: 'Asis', en: 'Assists' },
    apps: { id: 'Main', en: 'Apps' },
    balance: { id: 'Kas Klub', en: 'Club Cash' },
    transferBudget: { id: 'Anggaran', en: 'Budget' },
    wageBudget: { id: 'Gaji', en: 'Wages' },
    westGroup: { id: 'Grup Barat', en: 'West Group' },
    eastGroup: { id: 'Grup Timur', en: 'East Group' },
    nationalLeague: { id: 'Divisi Nasional', en: 'National Division' },
    exportSave: { id: 'Ekspor JSON', en: 'Export JSON' },
    mainMenu: { id: 'Ganti Karir', en: 'Switch Career' },
  },
} as const;

export function tr(lang: Language, obj: { id: string; en: string }): string {
  return obj[lang];
}
