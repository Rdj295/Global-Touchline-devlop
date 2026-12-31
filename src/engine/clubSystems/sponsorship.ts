import type {
  CareerState,
  Club,
  LeagueTier,
  NewsArticle,
  SponsorDeal,
  SponsorOffer,
  SponsorPrestigeTier,
  SponsorSlotType,
  SponsorTargetKey,
} from '../../types/game';
import { getLeagueMeta, getNationById } from '../../data/globalLeagues';
import { formatMoney } from '../../i18n/translations';
import { addDaysISO } from '../dateUtils';
import { fastCloneCareer } from '../perfUtils';
import {
  getClubEconomicScale,
  safeNonNegMoney,
  safeSignedMoney,
  sanitizeClubFinances,
} from './financeRealism';

// ============================================================================
// Consolidated from sponsorshipEngine.ts
// ============================================================================

export const SPONSOR_SLOT_ORDER: SponsorSlotType[] = [
  'FRONT_OF_SHIRT',
  'KIT_APPAREL',
  'SLEEVE',
  'TRAINING_BACK',
  'STADIUM_PARTNER',
];

export const SPONSOR_SLOT_META: Record<
  SponsorSlotType,
  {
    labelId: string;
    labelEn: string;
    shortId: string;
    shortEn: string;
    dealType: SponsorDeal['type'];
    valueRatio: number;
    descId: string;
    descEn: string;
  }
> = {
  FRONT_OF_SHIRT: {
    labelId: 'Sponsor Utama Dada',
    labelEn: 'Front-of-Shirt Partner',
    shortId: 'Dada Jersey',
    shortEn: 'Front Shirt',
    dealType: 'Main Kit',
    valueRatio: 1.0,
    descId: 'Logo utama di bagian depan jersey kandang & tandang klub.',
    descEn: 'Primary brand placement across the chest of home & away kits.',
  },
  KIT_APPAREL: {
    labelId: 'Apparel Resmi Jersey',
    labelEn: 'Official Kit Apparel',
    shortId: 'Apparel',
    shortEn: 'Apparel',
    dealType: 'Apparel',
    valueRatio: 0.56,
    descId: 'Pemasok resmi jersey pertandingan, kit latihan, dan royalti merchandise.',
    descEn: 'Official matchwear, training range manufacturer, and retail royalties.',
  },
  SLEEVE: {
    labelId: 'Sponsor Lengan Jersey',
    labelEn: 'Sleeve Sponsor',
    shortId: 'Lengan',
    shortEn: 'Sleeve',
    dealType: 'Sleeve',
    valueRatio: 0.34,
    descId: 'Penempatan logo komersial eksklusif pada lengan kanan & kiri jersey.',
    descEn: 'High-visibility commercial patch on the matchday jersey sleeves.',
  },
  TRAINING_BACK: {
    labelId: 'Punggung & Kit Latihan',
    labelEn: 'Back-of-Shirt & Training',
    shortId: 'Latihan/Punggung',
    shortEn: 'Training/Back',
    dealType: 'Training Kit',
    valueRatio: 0.38,
    descId: 'Branding punggung jersey & seluruh perlengkapan sesi latihan harian.',
    descEn: 'Back-of-shirt placement and full daily training complex apparel.',
  },
  STADIUM_PARTNER: {
    labelId: 'Mitra Stadion & LED',
    labelEn: 'Stadium & LED Partner',
    shortId: 'Stadion',
    shortEn: 'Stadium',
    dealType: 'Stadium',
    valueRatio: 0.52,
    descId: 'Hak penamaan tribun, papan LED pinggir lapangan, dan aktivasi hari laga.',
    descEn: 'Perimeter LED boards, stand naming rights, and matchday activations.',
  },
};

export type SponsorMarketRegion = 'GLOBAL' | 'EUROPE' | 'ASIA' | 'IDN';

export interface RealSponsorBrandSeed {
  brandName: string;
  slots: SponsorSlotType[];
  sectorId: string;
  sectorEn: string;
  brandColor: string;
  accentColor: string;
  prestige: SponsorPrestigeTier;
  minReputation: number;
  valueMult: number;
  markets: SponsorMarketRegion[];
}

export const REAL_SPONSOR_BRANDS: RealSponsorBrandSeed[] = [
  // ==================== GLOBAL & EUROPEAN PARTNERS ====================
  {
    brandName: 'Fly Emirates',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Maskapai Global',
    sectorEn: 'Global Aviation',
    brandColor: '#D71921',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 72,
    valueMult: 1.56,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Etihad Airways',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Maskapai Global',
    sectorEn: 'Global Aviation',
    brandColor: '#8B6F4E',
    accentColor: '#FDE68A',
    prestige: 'Global',
    minReputation: 74,
    valueMult: 1.58,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Qatar Airways',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Maskapai Global',
    sectorEn: 'Global Aviation',
    brandColor: '#5C0632',
    accentColor: '#F59E0B',
    prestige: 'Global',
    minReputation: 70,
    valueMult: 1.5,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Standard Chartered',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Internasional',
    sectorEn: 'International Banking',
    brandColor: '#0072AA',
    accentColor: '#21AA47',
    prestige: 'Global',
    minReputation: 70,
    valueMult: 1.44,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Allianz',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'SLEEVE'],
    sectorId: 'Asuransi & Finansial',
    sectorEn: 'Global Insurance & Finance',
    brandColor: '#003781',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 68,
    valueMult: 1.42,
    markets: ['GLOBAL', 'EUROPE'],
  },
  {
    brandName: 'Spotify',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Streaming Audio Global',
    sectorEn: 'Global Audio Streaming',
    brandColor: '#1DB954',
    accentColor: '#111827',
    prestige: 'Global',
    minReputation: 72,
    valueMult: 1.48,
    markets: ['GLOBAL', 'EUROPE'],
  },
  {
    brandName: 'Deutsche Telekom',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Telekomunikasi Eropa',
    sectorEn: 'European Telecom',
    brandColor: '#E20074',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 66,
    valueMult: 1.38,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Santander',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'SLEEVE'],
    sectorId: 'Perbankan Eropa',
    sectorEn: 'European Banking',
    brandColor: '#EC0000',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 64,
    valueMult: 1.34,
    markets: ['EUROPE'],
  },
  {
    brandName: 'DHL Express',
    slots: ['TRAINING_BACK', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Logistik Global',
    sectorEn: 'Global Logistics',
    brandColor: '#FFCC00',
    accentColor: '#D40511',
    prestige: 'Global',
    minReputation: 58,
    valueMult: 1.26,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Heineken 0.0',
    slots: ['STADIUM_PARTNER', 'SLEEVE'],
    sectorId: 'Minuman Global',
    sectorEn: 'Global Beverage',
    brandColor: '#008200',
    accentColor: '#EF4444',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.28,
    markets: ['GLOBAL', 'EUROPE'],
  },
  {
    brandName: 'Red Bull',
    slots: ['FRONT_OF_SHIRT', 'TRAINING_BACK', 'STADIUM_PARTNER'],
    sectorId: 'Minuman Energi Global',
    sectorEn: 'Global Energy Drink',
    brandColor: '#0C1E42',
    accentColor: '#DB0A40',
    prestige: 'Global',
    minReputation: 62,
    valueMult: 1.36,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'SAP Cloud',
    slots: ['FRONT_OF_SHIRT', 'TRAINING_BACK', 'SLEEVE'],
    sectorId: 'Teknologi Enterprise',
    sectorEn: 'Enterprise Tech',
    brandColor: '#008FD3',
    accentColor: '#FACC15',
    prestige: 'Global',
    minReputation: 62,
    valueMult: 1.3,
    markets: ['EUROPE', 'GLOBAL'],
  },
  {
    brandName: 'Pirelli',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Otomotif & Ban Eropa',
    sectorEn: 'Automotive & Tires',
    brandColor: '#111827',
    accentColor: '#FACC15',
    prestige: 'Regional',
    minReputation: 58,
    valueMult: 1.24,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Volkswagen',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Otomotif Eropa',
    sectorEn: 'European Automotive',
    brandColor: '#001E50',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.3,
    markets: ['EUROPE'],
  },
  {
    brandName: 'AXA',
    slots: ['TRAINING_BACK', 'SLEEVE', 'FRONT_OF_SHIRT'],
    sectorId: 'Asuransi Eropa',
    sectorEn: 'European Insurance',
    brandColor: '#00008F',
    accentColor: '#EF4444',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.28,
    markets: ['EUROPE', 'GLOBAL'],
  },
  {
    brandName: 'Philips',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Elektronik Eropa',
    sectorEn: 'European Electronics',
    brandColor: '#0B5ED7',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 54,
    valueMult: 1.18,
    markets: ['EUROPE'],
  },
  {
    brandName: 'BNP Paribas',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Eropa',
    sectorEn: 'European Banking',
    brandColor: '#00915A',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 56,
    valueMult: 1.2,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Vodafone',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'TRAINING_BACK'],
    sectorId: 'Telekomunikasi Eropa',
    sectorEn: 'European Telecom',
    brandColor: '#E60000',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 52,
    valueMult: 1.16,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Booking.com',
    slots: ['SLEEVE', 'TRAINING_BACK', 'STADIUM_PARTNER'],
    sectorId: 'Travel Digital Global',
    sectorEn: 'Global Travel Tech',
    brandColor: '#003580',
    accentColor: '#009FE3',
    prestige: 'Global',
    minReputation: 54,
    valueMult: 1.22,
    markets: ['EUROPE', 'GLOBAL'],
  },
  {
    brandName: 'HP Enterprise',
    slots: ['SLEEVE', 'TRAINING_BACK', 'FRONT_OF_SHIRT'],
    sectorId: 'Teknologi Global',
    sectorEn: 'Global Technology',
    brandColor: '#0096D6',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.28,
    markets: ['EUROPE', 'GLOBAL'],
  },
  {
    brandName: 'AIA',
    slots: ['FRONT_OF_SHIRT', 'TRAINING_BACK'],
    sectorId: 'Asuransi Asia Pasifik',
    sectorEn: 'Asia-Pacific Insurance',
    brandColor: '#D31145',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 64,
    valueMult: 1.38,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },

  // ==================== ASIA & PACIFIC POWERHOUSES ====================
  {
    brandName: 'Toyota',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Otomotif Global',
    sectorEn: 'Global Automotive',
    brandColor: '#EB0A1E',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 58,
    valueMult: 1.34,
    markets: ['GLOBAL', 'ASIA'],
  },
  {
    brandName: 'Hyundai',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'SLEEVE'],
    sectorId: 'Otomotif & EV Global',
    sectorEn: 'Global Mobility & EV',
    brandColor: '#002C5F',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 58,
    valueMult: 1.34,
    markets: ['GLOBAL', 'ASIA', 'EUROPE'],
  },
  {
    brandName: 'Rakuten',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'TRAINING_BACK'],
    sectorId: 'E-Commerce & Fintech Asia',
    sectorEn: 'Asian E-Commerce & Tech',
    brandColor: '#BF0000',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.32,
    markets: ['ASIA', 'EUROPE'],
  },
  {
    brandName: 'Samsung',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Elektronik Global',
    sectorEn: 'Global Electronics',
    brandColor: '#1428A0',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 62,
    valueMult: 1.38,
    markets: ['GLOBAL', 'ASIA', 'EUROPE'],
  },
  {
    brandName: 'Sony',
    slots: ['SLEEVE', 'STADIUM_PARTNER', 'TRAINING_BACK'],
    sectorId: 'Hiburan & Teknologi',
    sectorEn: 'Entertainment & Tech',
    brandColor: '#0F172A',
    accentColor: '#38BDF8',
    prestige: 'Global',
    minReputation: 60,
    valueMult: 1.32,
    markets: ['GLOBAL', 'ASIA', 'EUROPE'],
  },
  {
    brandName: 'Aramco',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Energi Global',
    sectorEn: 'Global Energy',
    brandColor: '#00733B',
    accentColor: '#00A3E0',
    prestige: 'Global',
    minReputation: 66,
    valueMult: 1.54,
    markets: ['ASIA', 'GLOBAL'],
  },
  {
    brandName: 'BYD Auto',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Kendaraan Listrik Asia',
    sectorEn: 'Electric Mobility',
    brandColor: '#1E293B',
    accentColor: '#EF4444',
    prestige: 'Regional',
    minReputation: 54,
    valueMult: 1.24,
    markets: ['ASIA', 'EUROPE'],
  },
  {
    brandName: 'Ping An',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Finansial Asia Timur',
    sectorEn: 'East Asian Finance',
    brandColor: '#FF6600',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 54,
    valueMult: 1.22,
    markets: ['ASIA'],
  },
  {
    brandName: 'Grab',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Mobilitas ASEAN',
    sectorEn: 'ASEAN Mobility',
    brandColor: '#00B14F',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 46,
    valueMult: 1.18,
    markets: ['ASIA', 'IDN'],
  },
  {
    brandName: 'AirAsia',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE'],
    sectorId: 'Penerbangan Regional',
    sectorEn: 'Regional Aviation',
    brandColor: '#E11D48',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 48,
    valueMult: 1.2,
    markets: ['ASIA', 'IDN'],
  },
  {
    brandName: 'Shopee',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'TRAINING_BACK'],
    sectorId: 'E-Commerce ASEAN',
    sectorEn: 'ASEAN E-Commerce',
    brandColor: '#EE4D2D',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 44,
    valueMult: 1.18,
    markets: ['ASIA', 'IDN'],
  },
  {
    brandName: 'Traveloka',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Perjalanan Digital',
    sectorEn: 'Travel Tech',
    brandColor: '#0194F3',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 44,
    valueMult: 1.14,
    markets: ['ASIA', 'IDN'],
  },
  {
    brandName: 'J&T Express',
    slots: ['SLEEVE', 'TRAINING_BACK'],
    sectorId: 'Logistik Cepat',
    sectorEn: 'Express Logistics',
    brandColor: '#DC2626',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 38,
    valueMult: 1.04,
    markets: ['ASIA', 'IDN'],
  },

  // ==================== INDONESIAN NATIONAL PARTNERS ====================
  {
    brandName: 'Indofood',
    slots: ['FRONT_OF_SHIRT', 'TRAINING_BACK'],
    sectorId: 'Makanan & Minuman',
    sectorEn: 'Food & Beverage',
    brandColor: '#004B93',
    accentColor: '#E31E24',
    prestige: 'National',
    minReputation: 50,
    valueMult: 1.18,
    markets: ['IDN'],
  },
  {
    brandName: 'Bank Mandiri',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Korporasi',
    sectorEn: 'Corporate Banking',
    brandColor: '#003D79',
    accentColor: '#FFB81C',
    prestige: 'National',
    minReputation: 54,
    valueMult: 1.24,
    markets: ['IDN'],
  },
  {
    brandName: 'Bank BCA',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Digital',
    sectorEn: 'Digital Banking',
    brandColor: '#0060AF',
    accentColor: '#FFFFFF',
    prestige: 'National',
    minReputation: 56,
    valueMult: 1.26,
    markets: ['IDN'],
  },
  {
    brandName: 'BRI',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Perbankan Nasional',
    sectorEn: 'National Banking',
    brandColor: '#00529C',
    accentColor: '#F37021',
    prestige: 'National',
    minReputation: 52,
    valueMult: 1.22,
    markets: ['IDN'],
  },
  {
    brandName: 'Pertamina',
    slots: ['FRONT_OF_SHIRT', 'STADIUM_PARTNER'],
    sectorId: 'Energi Nasional',
    sectorEn: 'National Energy',
    brandColor: '#005EB8',
    accentColor: '#ED1C24',
    prestige: 'National',
    minReputation: 54,
    valueMult: 1.24,
    markets: ['IDN'],
  },
  {
    brandName: 'Telkomsel',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'STADIUM_PARTNER'],
    sectorId: 'Telekomunikasi',
    sectorEn: 'Telecommunications',
    brandColor: '#E11D48',
    accentColor: '#1E293B',
    prestige: 'National',
    minReputation: 48,
    valueMult: 1.16,
    markets: ['IDN'],
  },
  {
    brandName: 'Gojek',
    slots: ['FRONT_OF_SHIRT', 'SLEEVE', 'TRAINING_BACK'],
    sectorId: 'Teknologi & Superapp',
    sectorEn: 'Tech & Superapp',
    brandColor: '#00AA13',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 48,
    valueMult: 1.18,
    markets: ['IDN', 'ASIA'],
  },
  {
    brandName: 'Le Minerale',
    slots: ['SLEEVE', 'TRAINING_BACK', 'STADIUM_PARTNER'],
    sectorId: 'Air Mineral & Hidrasi',
    sectorEn: 'Hydration Partner',
    brandColor: '#0284C7',
    accentColor: '#38BDF8',
    prestige: 'National',
    minReputation: 34,
    valueMult: 0.96,
    markets: ['IDN'],
  },

  // ==================== KIT APPAREL (GLOBAL, EUROPEAN, ASIAN) ====================
  {
    brandName: 'Adidas',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Global Elite',
    sectorEn: 'Elite Global Sportswear',
    brandColor: '#000000',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 64,
    valueMult: 1.48,
    markets: ['GLOBAL', 'EUROPE', 'ASIA', 'IDN'],
  },
  {
    brandName: 'Nike',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Global Elite',
    sectorEn: 'Elite Global Sportswear',
    brandColor: '#111827',
    accentColor: '#10B981',
    prestige: 'Global',
    minReputation: 64,
    valueMult: 1.48,
    markets: ['GLOBAL', 'EUROPE', 'ASIA', 'IDN'],
  },
  {
    brandName: 'Puma',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Global',
    sectorEn: 'Global Sportswear',
    brandColor: '#111827',
    accentColor: '#FACC15',
    prestige: 'Global',
    minReputation: 58,
    valueMult: 1.38,
    markets: ['GLOBAL', 'EUROPE', 'ASIA', 'IDN'],
  },
  {
    brandName: 'New Balance',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Global',
    sectorEn: 'Global Sportswear',
    brandColor: '#CF0A2C',
    accentColor: '#FFFFFF',
    prestige: 'Global',
    minReputation: 56,
    valueMult: 1.32,
    markets: ['GLOBAL', 'EUROPE', 'ASIA'],
  },
  {
    brandName: 'Castore',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Performa Eropa',
    sectorEn: 'European Performance Wear',
    brandColor: '#0F172A',
    accentColor: '#E2E8F0',
    prestige: 'Regional',
    minReputation: 52,
    valueMult: 1.24,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Macron',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Italia & Eropa',
    sectorEn: 'Italian & European Sportswear',
    brandColor: '#1E3A8A',
    accentColor: '#38BDF8',
    prestige: 'Regional',
    minReputation: 48,
    valueMult: 1.18,
    markets: ['EUROPE', 'ASIA'],
  },
  {
    brandName: 'Umbro',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Klasik Eropa',
    sectorEn: 'Heritage Sportswear',
    brandColor: '#0F172A',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 45,
    valueMult: 1.15,
    markets: ['EUROPE', 'ASIA'],
  },
  {
    brandName: 'Kappa',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Italia',
    sectorEn: 'Italian Sportswear',
    brandColor: '#111827',
    accentColor: '#EF4444',
    prestige: 'Regional',
    minReputation: 46,
    valueMult: 1.16,
    markets: ['EUROPE', 'ASIA'],
  },
  {
    brandName: 'Joma',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Spanyol',
    sectorEn: 'Spanish Sportswear',
    brandColor: '#1E293B',
    accentColor: '#38BDF8',
    prestige: 'Regional',
    minReputation: 44,
    valueMult: 1.12,
    markets: ['EUROPE'],
  },
  {
    brandName: 'Mizuno',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Jepang',
    sectorEn: 'Japanese Sportswear',
    brandColor: '#00205B',
    accentColor: '#38BDF8',
    prestige: 'Regional',
    minReputation: 50,
    valueMult: 1.24,
    markets: ['ASIA', 'EUROPE', 'IDN'],
  },
  {
    brandName: 'ASICS',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Performa Asia',
    sectorEn: 'Asian Performance Wear',
    brandColor: '#001E62',
    accentColor: '#60A5FA',
    prestige: 'Regional',
    minReputation: 48,
    valueMult: 1.22,
    markets: ['ASIA', 'GLOBAL'],
  },
  {
    brandName: 'Kelme',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Eropa-Asia',
    sectorEn: 'International Sportswear',
    brandColor: '#1E40AF',
    accentColor: '#FFFFFF',
    prestige: 'Regional',
    minReputation: 42,
    valueMult: 1.14,
    markets: ['ASIA', 'EUROPE', 'IDN'],
  },
  {
    brandName: 'SPECS',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Nasional',
    sectorEn: 'National Sportswear',
    brandColor: '#0F172A',
    accentColor: '#38BDF8',
    prestige: 'National',
    minReputation: 34,
    valueMult: 1.04,
    markets: ['IDN'],
  },
  {
    brandName: 'Erspo',
    slots: ['KIT_APPAREL'],
    sectorId: 'Apparel Olahraga',
    sectorEn: 'Regional Sportswear',
    brandColor: '#111827',
    accentColor: '#EF4444',
    prestige: 'National',
    minReputation: 40,
    valueMult: 1.1,
    markets: ['IDN'],
  },
];

export const CLUB_AUTHENTIC_SPONSORS: Record<string, Partial<Record<SponsorSlotType, string>>> = {};

function findBrand(brandName: string): RealSponsorBrandSeed | undefined {
  return REAL_SPONSOR_BRANDS.find((b) => b.brandName.toLowerCase() === brandName.toLowerCase());
}

function getClubMarketRegion(club: Club): SponsorMarketRegion {
  if (club.nationId === 'IDN') return 'IDN';
  if (club.confederation === 'EUROPE' || club.region === 'EUROPE') return 'EUROPE';
  if (club.confederation === 'ASIA' || club.region === 'ASIA') return 'ASIA';
  return 'IDN';
}

function brandMatchesClubMarket(brand: RealSponsorBrandSeed, club: Club): boolean {
  const clubMarket = getClubMarketRegion(club);
  if (brand.markets.includes('GLOBAL')) return true;
  if (brand.markets.includes(clubMarket)) return true;
  if (clubMarket === 'IDN' && brand.markets.includes('ASIA')) return true;
  return false;
}

function getLeagueDisplayName(club: Club): string {
  if (club.worldLeagueId) return getLeagueMeta(club.worldLeagueId).name;
  return club.tier === 'LIGA_1' ? 'Division 1' : club.tier === 'LIGA_2' ? 'Division 2' : 'Division 3';
}

function getDomesticCupName(club: Club): { id: string; en: string } {
  if (club.nationId) {
    const n = getNationById(club.nationId);
    return { id: n.domesticCupNameId, en: n.domesticCupNameEn };
  }
  return { id: 'Piala Domestik', en: 'Domestic Cup' };
}

function getTargetForClub(
  club: Club,
  slot: SponsorSlotType,
): { targetKey: SponsorTargetKey; id: string; en: string } {
  const leagueName = getLeagueDisplayName(club);
  const cupName = getDomesticCupName(club);
  const isDiv1 = club.division === 1 || club.tier === 'LIGA_1';

  if (slot === 'STADIUM_PARTNER') {
    return {
      targetKey: 'ATTENDANCE_65',
      id: 'Jaga rata-rata kehadiran stadion di atas 65%',
      en: 'Maintain average stadium attendance above 65%',
    };
  }
  if (slot === 'SLEEVE') {
    return {
      targetKey: 'CUP_RUN',
      id: `Tembus minimal Perempat Final ${cupName.id}`,
      en: `Reach at least the Quarter-Finals of the ${cupName.en}`,
    };
  }
  if (isDiv1) {
    const meta = club.worldLeagueId ? getLeagueMeta(club.worldLeagueId) : null;
    const topThreshold = meta ? meta.reputationCeiling - 8 : 74;
    const upperThreshold = meta ? (meta.reputationFloor + meta.reputationCeiling) / 2 : 64;

    if (club.reputation >= topThreshold) {
      return {
        targetKey: 'TITLE_CHALLENGE',
        id: `Finis 3 besar ${leagueName} & bersaing di jalur juara`,
        en: `Finish Top 3 in ${leagueName} and mount a title challenge`,
      };
    }
    if (club.reputation >= upperThreshold) {
      return {
        targetKey: 'TOP_FIVE',
        id: `Finis 6 besar klasemen akhir ${leagueName}`,
        en: `Finish in the Top 6 of the ${leagueName} table`,
      };
    }
    return {
      targetKey: 'AVOID_RELEGATION',
      id: `Bertahan aman di kasta tertinggi ${leagueName}`,
      en: `Avoid relegation and retain ${leagueName} status`,
    };
  }

  return club.reputation >= 55
    ? {
        targetKey: 'PROMOTION',
        id: `Raih tiket promosi dari ${leagueName} atau finis 3 besar`,
        en: `Challenge for promotion from ${leagueName} or finish Top 3`,
      }
    : {
        targetKey: 'AVOID_RELEGATION',
        id: `Amankan posisi papan tengah yang stabil di ${leagueName}`,
        en: `Secure comfortable mid-table stability in ${leagueName}`,
      };
}

function clampTrust(v: number): number {
  return Math.max(15, Math.min(100, Math.round(v)));
}

export function getClubCommercialTrust(club: Club): number {
  return clampTrust(club.finances.commercialTrust ?? 76);
}

export function evaluateSponsorSelectionReasons(
  brand: RealSponsorBrandSeed,
  club: Club,
  slot: SponsorSlotType,
): {
  reasonsId: string[];
  reasonsEn: string[];
  matchScore: number;
  regionalAffinity: boolean;
} {
  const clubMarket = getClubMarketRegion(club);
  const regional = brand.markets.includes(clubMarket) && !brand.markets.includes('GLOBAL');
  const trust = getClubCommercialTrust(club);
  const cap = club.finances.stadiumCapacity;
  const slotMeta = SPONSOR_SLOT_META[slot];
  const leagueName = getLeagueDisplayName(club);
  const reasonsId: string[] = [];
  const reasonsEn: string[] = [];

  let score = 58;

  if (regional) {
    score += 16;
    reasonsId.push(
      `Kesesuaian pasar regional di ${club.city}: ${brand.brandName} membidik audiens utama ${club.shortName} di ${leagueName}.`,
    );
    reasonsEn.push(
      `Strong regional market fit in ${club.city}: ${brand.brandName} targets ${club.shortName}'s core audience in ${leagueName}.`,
    );
  } else if (brand.prestige === 'Global') {
    score += club.reputation >= 72 ? 16 : 8;
    reasonsId.push(
      `Eksposur siaran global & kontinental: reputasi ${club.name} (${club.reputation}/100) selaras dengan posisi brand global ${brand.brandName}.`,
    );
    reasonsEn.push(
      `Global & continental broadcast reach: ${club.name}'s reputation (${club.reputation}/100) aligns with ${brand.brandName}'s global positioning.`,
    );
  } else {
    score += 10;
    reasonsId.push(
      `Kesesuaian sektor ${brand.sectorId} untuk visibilitas ${slotMeta.shortId} pada siaran ${leagueName}.`,
    );
    reasonsEn.push(
      `${brand.sectorEn} category alignment for ${slotMeta.shortEn} visibility across ${leagueName} broadcasts.`,
    );
  }

  if (cap >= 35_000) {
    score += 12;
    reasonsId.push(
      `Kapasitas stadion besar (${cap.toLocaleString('id-ID')} kursi) di ${club.stadium} menjamin impresi LED & tribun tinggi setiap laga kandang.`,
    );
    reasonsEn.push(
      `Major stadium footprint (${cap.toLocaleString('en-US')} seats at ${club.stadium}) guarantees high matchday LED & crowd impressions.`,
    );
  } else if (cap >= 15_000) {
    score += 7;
    reasonsId.push(
      `Basis suporter loyal di ${club.stadium} (${cap.toLocaleString('id-ID')} kursi) memberi aktivasi hari laga yang stabil.`,
    );
    reasonsEn.push(
      `Loyal matchday audience at ${club.stadium} (${cap.toLocaleString('en-US')} capacity) offers reliable local activation.`,
    );
  } else {
    score += 3;
    reasonsId.push(
      `Kemitraan komunitas efisien di ${club.city} dengan biaya aktivasi terukur di segmen ${leagueName}.`,
    );
    reasonsEn.push(
      `Cost-efficient community sponsorship in ${club.city} tailored to ${leagueName} exposure.`,
    );
  }

  if (trust >= 78) {
    score += 10;
    reasonsId.push(
      `Rekam jejak komersial klub sangat terpercaya (Indeks Kepercayaan ${trust}/100) — brand berani menawarkan komitmen multi-musim.`,
    );
    reasonsEn.push(
      `High commercial reliability (Trust Index ${trust}/100) — brand is confident offering multi-season stability.`,
    );
  } else if (trust < 58) {
    score -= 12;
    reasonsId.push(
      `Catatan pemutusan kontrak dini menurunkan Indeks Kepercayaan (${trust}/100); nilai penawaran didiskon untuk mitigasi risiko.`,
    );
    reasonsEn.push(
      `Prior early contract termination lowered Trust Index (${trust}/100); offer valuation includes a risk discount.`,
    );
  } else {
    score += 6;
    reasonsId.push(
      `Stabilitas proyek olahraga ${club.shortName} (kepercayaan direksi ${club.boardConfidence}%) sesuai profil investasi ${brand.brandName}.`,
    );
    reasonsEn.push(
      `Sporting stability at ${club.shortName} (${club.boardConfidence}% board backing) matches ${brand.brandName}'s ROI profile.`,
    );
  }

  return {
    reasonsId,
    reasonsEn,
    matchScore: Math.max(35, Math.min(99, Math.round(score))),
    regionalAffinity: regional,
  };
}

export interface SponsorEarlyTerminationCalc {
  isLocked: boolean;
  existingBrandName: string;
  yearsRemaining: number;
  remainingContractValue: number;
  buyoutPenalty: number;
  trustPenalty: number;
  repPenalty: number;
  cooldownSeasons: number;
  netCashImpact: number;
  canAfford: boolean;
}

export function computeSponsorEarlyTermination(
  existingDeal: SponsorDeal | undefined,
  offer: SponsorOffer,
  clubBalance: number,
): SponsorEarlyTerminationCalc {
  const isRenewal =
    Boolean(offer.isLoyaltyRenewal) ||
    (existingDeal != null && existingDeal.brandName.toLowerCase() === offer.brandName.toLowerCase());

  if (!existingDeal || existingDeal.yearsRemaining <= 0 || isRenewal) {
    return {
      isLocked: false,
      existingBrandName: existingDeal?.brandName ?? '',
      yearsRemaining: 0,
      remainingContractValue: 0,
      buyoutPenalty: 0,
      trustPenalty: 0,
      repPenalty: 0,
      cooldownSeasons: 0,
      netCashImpact: offer.signingBonus,
      canAfford: true,
    };
  }

  const remainingContractValue = existingDeal.annualValue * existingDeal.yearsRemaining;
  const buyoutPenalty = Math.max(
    100_000_000,
    Math.round((remainingContractValue * 0.65) / 25_000_000) * 25_000_000,
  );
  const netCashImpact = offer.signingBonus - buyoutPenalty;
  const canAfford = clubBalance + netCashImpact >= 0 && clubBalance >= Math.round(buyoutPenalty * 0.5);

  return {
    isLocked: true,
    existingBrandName: existingDeal.brandName,
    yearsRemaining: existingDeal.yearsRemaining,
    remainingContractValue,
    buyoutPenalty,
    trustPenalty: 18,
    repPenalty: 2,
    cooldownSeasons: 2,
    netCashImpact,
    canAfford,
  };
}

function computeBaseAnnualValue(
  club: Club,
  slot: SponsorSlotType,
  valueMult: number,
  commercialBoostPct = 0,
  commercialTrust = 76,
  regionalAffinity = false,
): number {
  const econScale = getClubEconomicScale(club);
  const baseFront = (2_400_000_000 + Math.max(0, club.reputation - 45) * 115_000_000) * econScale;
  const slotRatio = SPONSOR_SLOT_META[slot].valueRatio;
  const boost = 1 + Math.max(0, commercialBoostPct) / 100;
  const trustMult = 0.78 + (clampTrust(commercialTrust) / 100) * 0.34;
  const stadiumMult = 0.92 + Math.min(0.22, (club.finances.stadiumCapacity / 55_000) * 0.2);
  const regionalMult = regionalAffinity ? 1.06 : 1.0;

  const raw = baseFront * slotRatio * valueMult * boost * trustMult * stadiumMult * regionalMult;
  const step = econScale >= 5 ? 100_000_000 : 25_000_000;
  const floor = Math.max(40_000_000, Math.round(180_000_000 * econScale));
  return Math.max(floor, Math.round(raw / step) * step);
}

export function ensureSponsorDealMetadata(deal: SponsorDeal, club: Club): SponsorDeal {
  const slot = deal.slot ?? 'FRONT_OF_SHIRT';
  const brand = findBrand(deal.brandName) ?? {
    brandName: deal.brandName,
    slots: [slot],
    sectorId: deal.sectorId ?? 'Mitra Komersial',
    sectorEn: deal.sectorEn ?? 'Commercial Partner',
    brandColor: deal.brandColor ?? '#1E293B',
    accentColor: deal.accentColor ?? '#38BDF8',
    prestige: deal.prestige ?? 'Regional',
    minReputation: 50,
    valueMult: 1.0,
    markets: ['GLOBAL'] as SponsorMarketRegion[],
  };
  const evalRes = evaluateSponsorSelectionReasons(brand, club, slot);
  return {
    ...deal,
    slot,
    totalYears: deal.totalYears ?? Math.max(deal.yearsRemaining, 2),
    selectionReasonsId:
      deal.selectionReasonsId && deal.selectionReasonsId.length > 0
        ? deal.selectionReasonsId
        : evalRes.reasonsId,
    selectionReasonsEn:
      deal.selectionReasonsEn && deal.selectionReasonsEn.length > 0
        ? deal.selectionReasonsEn
        : evalRes.reasonsEn,
    matchScore: deal.matchScore ?? evalRes.matchScore,
    regionalAffinity: deal.regionalAffinity ?? evalRes.regionalAffinity,
  };
}

export function buildInitialClubSponsors(
  clubId: string,
  tier: LeagueTier,
  reputation: number,
  rng: () => number,
  city = 'Global',
  stadium = 'Main Stadium',
  stadiumCapacity = 22_000,
  clubContext?: Partial<Club>,
): SponsorDeal[] {
  const usedBrands = new Set<string>();
  const deals: SponsorDeal[] = [];

  const pseudoClub = {
    id: clubId,
    name: clubContext?.name ?? clubId,
    shortName: clubContext?.shortName ?? clubId,
    city,
    stadium,
    tier,
    reputation,
    region: clubContext?.region,
    nationId: clubContext?.nationId,
    confederation: clubContext?.confederation,
    worldLeagueId: clubContext?.worldLeagueId,
    division: clubContext?.division ?? (tier === 'LIGA_1' ? 1 : 2),
    targetPosition: tier === 'LIGA_1' ? 8 : 4,
    boardConfidence: 70,
    finances: {
      stadiumCapacity,
      commercialTrust: 78,
    },
  } as unknown as Club;

  SPONSOR_SLOT_ORDER.forEach((slot, idx) => {
    const marketPool = REAL_SPONSOR_BRANDS.filter(
      (b) =>
        b.slots.includes(slot) &&
        !usedBrands.has(b.brandName) &&
        brandMatchesClubMarket(b, pseudoClub) &&
        b.minReputation <= Math.max(48, reputation + 10),
    );
    const fallbackPool = REAL_SPONSOR_BRANDS.filter(
      (b) => b.slots.includes(slot) && !usedBrands.has(b.brandName),
    );
    const pool = marketPool.length > 0 ? marketPool : fallbackPool;
    const brand = pool[Math.floor(rng() * pool.length)] ?? REAL_SPONSOR_BRANDS[0];
    usedBrands.add(brand.brandName);

    const evalRes = evaluateSponsorSelectionReasons(brand, pseudoClub, slot);
    const annualValue = computeBaseAnnualValue(
      pseudoClub,
      slot,
      brand.valueMult,
      0,
      78,
      evalRes.regionalAffinity,
    );
    const target = getTargetForClub(pseudoClub, slot);
    const yearsRemaining = slot === 'FRONT_OF_SHIRT' ? 2 : slot === 'KIT_APPAREL' ? 2 : 1;

    deals.push({
      id: `sp_${clubId}_${slot.toLowerCase()}_${idx + 1}`,
      brandName: brand.brandName,
      type: SPONSOR_SLOT_META[slot].dealType,
      slot,
      sectorId: brand.sectorId,
      sectorEn: brand.sectorEn,
      brandColor: brand.brandColor,
      accentColor: brand.accentColor,
      prestige: brand.prestige,
      annualValue,
      signingBonus: Math.round((annualValue * 0.1) / 10_000_000) * 10_000_000,
      targetBonus: Math.round((annualValue * 0.18) / 10_000_000) * 10_000_000,
      targetKey: target.targetKey,
      yearsRemaining,
      totalYears: yearsRemaining,
      signedSeason: 1,
      objectiveTextId: target.id,
      objectiveTextEn: target.en,
      selectionReasonsId: evalRes.reasonsId,
      selectionReasonsEn: evalRes.reasonsEn,
      matchScore: evalRes.matchScore,
      regionalAffinity: evalRes.regionalAffinity,
    });
  });

  return deals;
}

export function upgradeLegacySponsors(club: Club): SponsorDeal[] {
  const existing = club.finances.sponsors ?? [];
  const hasFullSlots = SPONSOR_SLOT_ORDER.every((slot) => existing.some((s) => s.slot === slot));
  if (hasFullSlots) {
    // Also detect severely under-scaled global clubs from older saves (e.g. European club with Liga 1 IDR sponsors)
    const expectedMin = computeBaseAnnualValue(club, 'FRONT_OF_SHIRT', 0.8) * 0.35;
    const frontDeal = existing.find((s) => s.slot === 'FRONT_OF_SHIRT');
    if (!club.worldLeagueId || (frontDeal && frontDeal.annualValue >= expectedMin)) {
      return existing.map((deal) => ensureSponsorDealMetadata(deal, club));
    }
  }

  let seed = 7711;
  for (let i = 0; i < club.id.length; i++) {
    seed = (seed * 31 + club.id.charCodeAt(i)) >>> 0;
  }
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return buildInitialClubSponsors(
    club.id,
    club.tier,
    club.reputation,
    rng,
    club.city,
    club.stadium,
    club.finances.stadiumCapacity,
    club,
  );
}

export function generateSponsorOffers(
  club: Club,
  season: number,
  currentDate: string,
  commercialBoostPct = 0,
): SponsorOffer[] {
  let seed = season * 9973 + club.reputation * 131 + Math.round(commercialBoostPct * 17);
  for (let i = 0; i < club.id.length; i++) {
    seed = (seed * 33 + club.id.charCodeAt(i)) >>> 0;
  }
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const activeBySlot = new Map<SponsorSlotType, SponsorDeal>();
  (club.finances.sponsors ?? []).forEach((sp) => {
    if (sp.slot) activeBySlot.set(sp.slot, sp);
  });

  const trust = getClubCommercialTrust(club);
  const cooldowns = club.finances.terminatedSponsorCooldowns ?? {};
  const offers: SponsorOffer[] = [];
  const expiresDate = addDaysISO(currentDate, 45);

  SPONSOR_SLOT_ORDER.forEach((slot) => {
    const existingDeal = activeBySlot.get(slot);
    const activeBrand = existingDeal?.brandName.toLowerCase();

    if (existingDeal && existingDeal.yearsRemaining <= 1 && trust >= 55) {
      const existingBrandDef = findBrand(existingDeal.brandName) ?? {
        brandName: existingDeal.brandName,
        slots: [slot],
        sectorId: existingDeal.sectorId ?? 'Mitra Komersial',
        sectorEn: existingDeal.sectorEn ?? 'Commercial Partner',
        brandColor: existingDeal.brandColor ?? '#1E293B',
        accentColor: existingDeal.accentColor ?? '#38BDF8',
        prestige: existingDeal.prestige ?? 'Regional',
        minReputation: 45,
        valueMult: 1.05,
        markets: ['GLOBAL'] as SponsorMarketRegion[],
      };
      const evalRes = evaluateSponsorSelectionReasons(existingBrandDef, club, slot);
      const renewedAnnual = Math.max(
        Math.round((existingDeal.annualValue * 1.08) / 25_000_000) * 25_000_000,
        computeBaseAnnualValue(
          club,
          slot,
          existingBrandDef.valueMult * 1.08,
          commercialBoostPct,
          trust,
          evalRes.regionalAffinity,
        ),
      );
      const target = getTargetForClub(club, slot);
      offers.push({
        id: `sp_renew_s${season}_${slot.toLowerCase()}_${existingDeal.brandName.replace(/\s+/g, '').toLowerCase()}`,
        slot,
        brandName: existingDeal.brandName,
        sectorId: existingBrandDef.sectorId,
        sectorEn: existingBrandDef.sectorEn,
        brandColor: existingBrandDef.brandColor,
        accentColor: existingBrandDef.accentColor,
        prestige: existingBrandDef.prestige,
        annualValue: renewedAnnual,
        signingBonus: Math.max(25_000_000, Math.round((renewedAnnual * 0.12) / 10_000_000) * 10_000_000),
        targetBonus: Math.max(35_000_000, Math.round((renewedAnnual * 0.2) / 10_000_000) * 10_000_000),
        targetKey: target.targetKey,
        durationYears: 2,
        objectiveTextId: target.id,
        objectiveTextEn: target.en,
        expiresDate,
        selectionReasonsId: [
          `Perpanjangan Loyalitas (+8% nilai): ${existingDeal.brandName} puas dengan performa kemitraan musim ini tanpa denda pemutusan.`,
          ...evalRes.reasonsId.slice(0, 2),
        ],
        selectionReasonsEn: [
          `Loyalty Renewal (+8% value): ${existingDeal.brandName} is satisfied with partnership ROI — zero buyout penalty.`,
          ...evalRes.reasonsEn.slice(0, 2),
        ],
        matchScore: Math.min(99, evalRes.matchScore + 6),
        regionalAffinity: evalRes.regionalAffinity,
        isLoyaltyRenewal: true,
      });
    }

    const isEligibleBrand = (b: RealSponsorBrandSeed) => {
      const lower = b.brandName.toLowerCase();
      if (!b.slots.includes(slot)) return false;
      if (lower === activeBrand) return false;
      if ((cooldowns[lower] ?? 0) > season) return false;
      return true;
    };

    const marketEligible = REAL_SPONSOR_BRANDS.filter(
      (b) =>
        isEligibleBrand(b) &&
        brandMatchesClubMarket(b, club) &&
        b.minReputation <= club.reputation + 14 + Math.round(commercialBoostPct * 0.35),
    );
    const pool =
      marketEligible.length >= 3
        ? marketEligible
        : REAL_SPONSOR_BRANDS.filter((b) => isEligibleBrand(b) && brandMatchesClubMarket(b, club));
    const finalPool = pool.length > 0 ? pool : REAL_SPONSOR_BRANDS.filter((b) => isEligibleBrand(b));

    const scoredPool = [...finalPool].sort((a, b) => {
      const scoreA = a.valueMult + (rng() - 0.5) * 0.4;
      const scoreB = b.valueMult + (rng() - 0.5) * 0.4;
      return scoreB - scoreA;
    });

    const pickCount = existingDeal && existingDeal.yearsRemaining <= 1 && trust >= 55 ? 2 : 3;
    const chosen = scoredPool.slice(0, pickCount);
    chosen.forEach((brand, idx) => {
      const variance = 0.94 + rng() * 0.18;
      const styleAnnualMult = idx === 0 ? 1.08 : idx === 1 ? 0.96 : 1.03;
      const styleSignMult = idx === 1 ? 0.14 : idx === 0 ? 0.1 : 0.08;
      const durationYears = idx === 2 ? 3 : idx === 0 ? 2 : 1;
      const evalRes = evaluateSponsorSelectionReasons(brand, club, slot);

      const annualValue = computeBaseAnnualValue(
        club,
        slot,
        brand.valueMult * variance * styleAnnualMult,
        commercialBoostPct,
        trust,
        evalRes.regionalAffinity,
      );
      const signingBonus = Math.max(
        20_000_000,
        Math.round((annualValue * styleSignMult) / 10_000_000) * 10_000_000,
      );
      const targetBonus = Math.max(
        30_000_000,
        Math.round((annualValue * (idx === 0 ? 0.22 : 0.16)) / 10_000_000) * 10_000_000,
      );
      const target = getTargetForClub(club, slot);

      offers.push({
        id: `sp_off_s${season}_${slot.toLowerCase()}_${idx + 1}_${brand.brandName.replace(/\s+/g, '').toLowerCase()}`,
        slot,
        brandName: brand.brandName,
        sectorId: brand.sectorId,
        sectorEn: brand.sectorEn,
        brandColor: brand.brandColor,
        accentColor: brand.accentColor,
        prestige: brand.prestige,
        annualValue,
        signingBonus,
        targetBonus,
        targetKey: target.targetKey,
        durationYears,
        objectiveTextId: target.id,
        objectiveTextEn: target.en,
        expiresDate,
        selectionReasonsId: evalRes.reasonsId,
        selectionReasonsEn: evalRes.reasonsEn,
        matchScore: evalRes.matchScore,
        regionalAffinity: evalRes.regionalAffinity,
        isLoyaltyRenewal: false,
      });
    });
  });

  return offers;
}

export interface SignSponsorResult {
  career: CareerState;
  ok: boolean;
  requiresConfirmation?: boolean;
  messageId: string;
  messageEn: string;
}

export function signSponsorOffer(
  career: CareerState,
  offerId: string,
  forceEarlyBreak = false,
): SignSponsorResult {
  const offer = (career.sponsorOffers ?? []).find((o) => o.id === offerId);
  if (!offer) {
    return {
      career,
      ok: false,
      messageId: 'Penawaran sponsor tidak ditemukan atau sudah kedaluwarsa.',
      messageEn: 'Sponsor offer not found or has expired.',
    };
  }

  const currentClub = career.clubs[career.userClubId];
  if (!currentClub) {
    return {
      career,
      ok: false,
      messageId: 'Klub tidak ditemukan.',
      messageEn: 'Club not found.',
    };
  }

  const existingDeal = (currentClub.finances.sponsors ?? []).find((s) => s.slot === offer.slot);
  const termination = computeSponsorEarlyTermination(existingDeal, offer, currentClub.finances.balance);

  if (termination.isLocked && !forceEarlyBreak) {
    return {
      career,
      ok: false,
      requiresConfirmation: true,
      messageId: `Kontrak ${termination.existingBrandName} masih terkunci (${termination.yearsRemaining} musim). Pemutusan dini dikenakan denda 65%.`,
      messageEn: `${termination.existingBrandName} contract is locked (${termination.yearsRemaining} season(s) left). Early termination incurs a 65% buyout penalty.`,
    };
  }

  if (termination.isLocked && !termination.canAfford) {
    return {
      career,
      ok: false,
      messageId: `Kas klub tidak mencukupi untuk membayar penalti pemutusan dini sebesar ${formatMoney(termination.buyoutPenalty, 'id')}.`,
      messageEn: `Club balance is insufficient to pay the ${formatMoney(termination.buyoutPenalty, 'en')} early termination buyout.`,
    };
  }

  const next: CareerState = fastCloneCareer(career);
  const club = next.clubs[next.userClubId];
  const slotMeta = SPONSOR_SLOT_META[offer.slot];
  const nowTs = Date.now();

  if (termination.isLocked && existingDeal) {
    club.finances.balance -= termination.buyoutPenalty;
    club.finances.commercialTrust = clampTrust(
      getClubCommercialTrust(club) - termination.trustPenalty,
    );
    club.reputation = Math.max(30, club.reputation - termination.repPenalty);
    club.finances.terminatedSponsorCooldowns = {
      ...(club.finances.terminatedSponsorCooldowns ?? {}),
      [existingDeal.brandName.toLowerCase()]: next.season + termination.cooldownSeasons,
    };

    club.finances.ledger.unshift({
      id: `led_sp_pen_${nowTs}`,
      date: next.currentDate,
      category: 'Penalty',
      descriptionId: `Denda pemutusan dini kontrak ${slotMeta.shortId}: ${existingDeal.brandName} (65% sisa kontrak)`,
      descriptionEn: `Early termination buyout (${slotMeta.shortEn}): ${existingDeal.brandName} (65% remaining value)`,
      amount: -termination.buyoutPenalty,
    });

    next.inbox.unshift({
      id: `msg_sp_breach_${nowTs}`,
      date: next.currentDate,
      read: false,
      category: 'Finance',
      titleId: `Penalti Komersial: Kontrak ${existingDeal.brandName} Diputus Dini`,
      titleEn: `Commercial Penalty: ${existingDeal.brandName} Deal Terminated Early`,
      bodyId: `Klub membayar denda buyout ${formatMoney(termination.buyoutPenalty, 'id')} kepada ${existingDeal.brandName}. Indeks Kepercayaan Komersial turun menjadi ${club.finances.commercialTrust}/100 dan ${existingDeal.brandName} membekukan negosiasi selama 2 musim.`,
      bodyEn: `The club paid a ${formatMoney(termination.buyoutPenalty, 'en')} buyout penalty to ${existingDeal.brandName}. Commercial Trust dropped to ${club.finances.commercialTrust}/100 and ${existingDeal.brandName} will not negotiate for 2 seasons.`,
    });
  } else if (offer.isLoyaltyRenewal) {
    club.finances.commercialTrust = clampTrust(getClubCommercialTrust(club) + 5);
  }

  const newDeal: SponsorDeal = {
    id: `sp_${club.id}_${offer.slot.toLowerCase()}_s${next.season}_${nowTs}`,
    brandName: offer.brandName,
    type: slotMeta.dealType,
    slot: offer.slot,
    sectorId: offer.sectorId,
    sectorEn: offer.sectorEn,
    brandColor: offer.brandColor,
    accentColor: offer.accentColor,
    prestige: offer.prestige,
    annualValue: offer.annualValue,
    signingBonus: offer.signingBonus,
    targetBonus: offer.targetBonus,
    targetKey: offer.targetKey,
    yearsRemaining: offer.durationYears,
    totalYears: offer.durationYears,
    signedSeason: next.season,
    objectiveTextId: offer.objectiveTextId,
    objectiveTextEn: offer.objectiveTextEn,
    selectionReasonsId: offer.selectionReasonsId,
    selectionReasonsEn: offer.selectionReasonsEn,
    matchScore: offer.matchScore,
    regionalAffinity: offer.regionalAffinity,
  };

  const others = (club.finances.sponsors ?? []).filter((s) => s.slot !== offer.slot);
  const combined = [...others, newDeal].sort(
    (a, b) =>
      SPONSOR_SLOT_ORDER.indexOf(a.slot ?? 'FRONT_OF_SHIRT') -
      SPONSOR_SLOT_ORDER.indexOf(b.slot ?? 'FRONT_OF_SHIRT'),
  );
  club.finances.sponsors = combined;

  const safeSigningBonus = safeNonNegMoney(offer.signingBonus, 0);
  const safeBuyoutPenalty = safeNonNegMoney(termination.buyoutPenalty, 0);
  const netSigningProceeds = safeNonNegMoney(safeSigningBonus - safeBuyoutPenalty, 0);
  const budgetBoost = safeNonNegMoney(Math.round(netSigningProceeds * 0.25), 0);
  club.finances.balance = safeSignedMoney(club.finances.balance, 0) + safeSigningBonus;
  club.finances.transferBudget = safeNonNegMoney(club.finances.transferBudget, 0) + budgetBoost;
  club.finances.ledger.unshift({
    id: `led_sp_sign_${nowTs}`,
    date: next.currentDate,
    category: 'Sponsor',
    descriptionId: `${offer.isLoyaltyRenewal ? 'Bonus perpanjangan loyalitas' : 'Signing bonus kontrak'} ${slotMeta.labelId}: ${offer.brandName}`,
    descriptionEn: `${offer.isLoyaltyRenewal ? 'Loyalty renewal bonus' : 'Signing bonus'} (${slotMeta.labelEn}): ${offer.brandName}`,
    amount: safeSigningBonus,
  });

  next.sponsorOffers = (next.sponsorOffers ?? []).filter((o) => o.id !== offerId && o.slot !== offer.slot);

  const newsItem: NewsArticle = {
    id: `news_sp_${offer.id}_${next.currentDate}`,
    date: next.currentDate,
    category: 'LEAGUE_HEADLINE',
    importance: offer.slot === 'FRONT_OF_SHIRT' || offer.slot === 'KIT_APPAREL' ? 'major' : 'standard',
    titleId: offer.isLoyaltyRenewal
      ? `${club.name} Perpanjang Kemitraan Loyal bersama ${offer.brandName}!`
      : `${club.name} Resmi Gandeng ${offer.brandName} sebagai ${slotMeta.labelId}!`,
    titleEn: offer.isLoyaltyRenewal
      ? `${club.name} Extend Commercial Partnership with ${offer.brandName}!`
      : `${club.name} Announce ${offer.brandName} as Official ${slotMeta.labelEn}!`,
    summaryId: termination.isLocked
      ? `Usai menebus klausul pemutusan dini sponsor sebelumnya, ${club.name} mengikat ${offer.brandName} selama ${offer.durationYears} musim.`
      : `Kesepakatan berdurasi ${offer.durationYears} musim ini memperkuat stabilitas komersial ${club.name} dengan cicilan bulanan & bonus target performa.`,
    summaryEn: termination.isLocked
      ? `After paying an early termination buyout on their previous partner, ${club.name} signed ${offer.brandName} for ${offer.durationYears} seasons.`
      : `The ${offer.durationYears}-season commercial partnership reinforces ${club.name}'s financial stability with monthly installments and performance incentives.`,
    relatedClubIds: [club.id],
    relatedPlayerIds: [],
    source: 'World Football Business',
    readMinutes: 2,
    tagLabelId: 'Sponsor Resmi',
    tagLabelEn: 'Commercial Deal',
  };
  next.newsFeed = [newsItem, ...(next.newsFeed ?? [])].slice(0, 30);

  const monthlyVal = Math.round(offer.annualValue / 12);
  next.inbox.unshift({
    id: `msg_sp_signed_${nowTs}`,
    date: next.currentDate,
    read: false,
    category: 'Finance',
    titleId: `Kontrak Komersial Resmi: ${offer.brandName} (${slotMeta.shortId})`,
    titleEn: `Commercial Deal Signed: ${offer.brandName} (${slotMeta.shortEn})`,
    bodyId: `${offer.brandName} resmi menempati slot ${slotMeta.labelId} selama ${offer.durationYears} musim (terkunci hingga kontrak selesai). Cicilan bulanan ${formatMoney(monthlyVal, 'id')}/bln mulai aktif.`,
    bodyEn: `${offer.brandName} has officially signed as ${slotMeta.labelEn} for ${offer.durationYears} seasons (locked until expiry). Monthly installments of ${formatMoney(monthlyVal, 'en')}/mo are now active.`,
  });

  return {
    career: next,
    ok: true,
    messageId: termination.isLocked
      ? `Kontrak ${offer.brandName} resmi diteken usai melunasi denda pemutusan dini.`
      : `Kontrak ${offer.brandName} resmi ditandatangani selama ${offer.durationYears} musim.`,
    messageEn: termination.isLocked
      ? `${offer.brandName} deal signed after paying the early termination penalty.`
      : `${offer.brandName} contract officially signed for ${offer.durationYears} season(s).`,
  };
}

export function evaluateEndOfSeasonSponsors(
  career: CareerState,
  userFinalRank: number,
  wonAnyCup: boolean,
  promoted: boolean,
): void {
  const club = career.clubs[career.userClubId];
  if (!club) return;

  let totalBonus = 0;
  let honoredCount = 0;
  const expiredBrands: string[] = [];
  const retained: SponsorDeal[] = [];

  for (const deal of club.finances.sponsors ?? []) {
    honoredCount += 1;
    let met = false;
    switch (deal.targetKey) {
      case 'TITLE_CHALLENGE':
        met = userFinalRank <= 3;
        break;
      case 'TOP_FIVE':
        met = userFinalRank <= 6;
        break;
      case 'AVOID_RELEGATION':
        met = userFinalRank <= 15;
        break;
      case 'CUP_RUN':
        met = wonAnyCup || userFinalRank <= 5;
        break;
      case 'ATTENDANCE_65':
        met = club.boardConfidence >= 55;
        break;
      case 'PROMOTION':
        met = promoted || userFinalRank <= 3;
        break;
      default:
        met = userFinalRank <= club.targetPosition + 2;
    }

    if (met && (deal.targetBonus ?? 0) > 0) {
      totalBonus += deal.targetBonus ?? 0;
    }

    const nextYears = deal.yearsRemaining - 1;
    if (nextYears > 0) {
      retained.push({ ...deal, yearsRemaining: nextYears });
    } else {
      expiredBrands.push(deal.brandName);
    }
  }

  club.finances.sponsors = retained;

  if (honoredCount > 0) {
    club.finances.commercialTrust = clampTrust(getClubCommercialTrust(club) + 4);
  }

  const safeTotalBonus = safeNonNegMoney(totalBonus, 0);
  if (safeTotalBonus > 0) {
    club.finances.balance = safeSignedMoney(club.finances.balance, 0) + safeTotalBonus;
    club.finances.transferBudget =
      safeNonNegMoney(club.finances.transferBudget, 0) + safeNonNegMoney(Math.round(safeTotalBonus * 0.3), 0);
    club.finances.ledger.unshift({
      id: `led_sp_bonus_s${career.season}`,
      date: career.currentDate,
      category: 'Sponsor',
      descriptionId: `Bonus target performa sponsor akhir musim ${career.season}`,
      descriptionEn: `End-of-season sponsor performance target bonuses (Season ${career.season})`,
      amount: safeTotalBonus,
    });
  }
  sanitizeClubFinances(club);

  if (expiredBrands.length > 0 || totalBonus > 0) {
    career.inbox.unshift({
      id: `msg_sp_eoy_s${career.season}`,
      date: career.currentDate,
      read: false,
      category: 'Finance',
      titleId: 'Evaluasi Sponsor Akhir Musim & Tawaran Baru Tersedia',
      titleEn: 'End-of-Season Sponsor Review & Fresh Offers Ready',
      bodyId: `${
        totalBonus > 0
          ? `Klub meraih bonus performa sponsor sebesar ${formatMoney(totalBonus, 'id')}. `
          : ''
      }${
        expiredBrands.length > 0
          ? `Kontrak bersama ${expiredBrands.join(', ')} telah berakhir secara resmi. `
          : ''
      }Indeks Kepercayaan Komersial kini ${getClubCommercialTrust(club)}/100. Buka Keuangan → Sponsor & Jersey untuk negosiasi.`,
      bodyEn: `${
        totalBonus > 0
          ? `Your club earned ${formatMoney(totalBonus, 'en')} in sponsor target bonuses. `
          : ''
      }${
        expiredBrands.length > 0
          ? `Deals with ${expiredBrands.join(', ')} have reached full term. `
          : ''
      }Commercial Trust is now ${getClubCommercialTrust(club)}/100. Visit Finances → Sponsors & Kit to negotiate.`,
    });
  }
}

export function getTotalAnnualSponsorValue(club: Club): number {
  return (club.finances.sponsors ?? []).reduce((sum, s) => sum + s.annualValue, 0);
}
