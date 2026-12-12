import {
  CareerState,
  Club,
  CupCompetitionId,
  MatchRecord,
  RivalryAtmosphereLevel,
  RivalryHeatLevel,
  RivalryMatchLogEntry,
  RivalryProfile,
  RivalryTier,
} from '../types/game';
import { getLeagueMeta, getNationById } from '../data/globalLeagues';
import { getCupDisplayName } from './cupEngine';

interface CuratedDerbyDef {
  clubs: [string, string];
  nameId: string;
  nameEn: string;
  regionId: string;
  regionEn: string;
  tier: RivalryTier;
  baseHeat: number;
}

const CURATED_DERBIES: CuratedDerbyDef[] = [
  // England
  { clubs: ['eng_ars', 'eng_tot'], nameId: 'Derbi London Utara', nameEn: 'North London Derby', regionId: 'London Utara', regionEn: 'North London', tier: 'CITY_DERBY', baseHeat: 76 },
  { clubs: ['eng_ars', 'eng_che'], nameId: 'Derbi London', nameEn: 'London Derby', regionId: 'London', regionEn: 'London', tier: 'CITY_DERBY', baseHeat: 66 },
  { clubs: ['eng_che', 'eng_tot'], nameId: 'Derbi London', nameEn: 'London Derby', regionId: 'London', regionEn: 'London', tier: 'CITY_DERBY', baseHeat: 68 },
  { clubs: ['eng_che', 'eng_ful'], nameId: 'Derbi London Barat', nameEn: 'West London Derby', regionId: 'London Barat', regionEn: 'West London', tier: 'CITY_DERBY', baseHeat: 64 },
  { clubs: ['eng_whu', 'eng_tot'], nameId: 'Derbi London', nameEn: 'London Derby', regionId: 'London', regionEn: 'London', tier: 'CITY_DERBY', baseHeat: 63 },
  { clubs: ['eng_whu', 'eng_mil'], nameId: 'Derbi London Timur', nameEn: 'Dockers Derby', regionId: 'London Timur', regionEn: 'East London', tier: 'CITY_DERBY', baseHeat: 78 },
  { clubs: ['eng_mci', 'eng_mun'], nameId: 'Derbi Manchester', nameEn: 'Manchester Derby', regionId: 'Greater Manchester', regionEn: 'Greater Manchester', tier: 'CITY_DERBY', baseHeat: 76 },
  { clubs: ['eng_liv', 'eng_mun'], nameId: 'Derbi Barat Laut Inggris', nameEn: 'North-West Derby', regionId: 'Inggris Barat Laut', regionEn: 'North West England', tier: 'REGIONAL_RIVAL', baseHeat: 78 },
  { clubs: ['eng_liv', 'eng_eve'], nameId: 'Derbi Merseyside', nameEn: 'Merseyside Derby', regionId: 'Merseyside', regionEn: 'Merseyside', tier: 'CITY_DERBY', baseHeat: 74 },
  { clubs: ['eng_liv', 'eng_mci'], nameId: 'Rivalitas Barat Laut', nameEn: 'North West Title Rivalry', regionId: 'Inggris Barat Laut', regionEn: 'North West England', tier: 'REGIONAL_RIVAL', baseHeat: 68 },
  { clubs: ['eng_new', 'eng_sun'], nameId: 'Derbi Tyne-Wear', nameEn: 'Tyne-Wear Derby', regionId: 'Inggris Timur Laut', regionEn: 'North East England', tier: 'REGIONAL_RIVAL', baseHeat: 76 },
  { clubs: ['eng_avl', 'eng_wol'], nameId: 'Derbi West Midlands', nameEn: 'West Midlands Derby', regionId: 'West Midlands', regionEn: 'West Midlands', tier: 'REGIONAL_RIVAL', baseHeat: 64 },
  { clubs: ['eng_avl', 'eng_wba'], nameId: 'Derbi Midlands', nameEn: 'West Midlands Derby', regionId: 'West Midlands', regionEn: 'West Midlands', tier: 'REGIONAL_RIVAL', baseHeat: 68 },
  { clubs: ['eng_wol', 'eng_wba'], nameId: 'Derbi Black Country', nameEn: 'Black Country Derby', regionId: 'West Midlands', regionEn: 'West Midlands', tier: 'REGIONAL_RIVAL', baseHeat: 74 },
  { clubs: ['eng_nfo', 'eng_der'], nameId: 'Derbi East Midlands', nameEn: 'East Midlands Derby', regionId: 'East Midlands', regionEn: 'East Midlands', tier: 'REGIONAL_RIVAL', baseHeat: 72 },
  { clubs: ['eng_nfo', 'eng_lei'], nameId: 'Derbi East Midlands', nameEn: 'East Midlands Derby', regionId: 'East Midlands', regionEn: 'East Midlands', tier: 'REGIONAL_RIVAL', baseHeat: 62 },
  { clubs: ['eng_shu', 'eng_shw'], nameId: 'Derbi Steel City', nameEn: 'Steel City Derby', regionId: 'South Yorkshire', regionEn: 'South Yorkshire', tier: 'CITY_DERBY', baseHeat: 75 },
  { clubs: ['eng_mun', 'eng_lee'], nameId: 'Rivalitas Roses', nameEn: 'Roses Rivalry', regionId: 'Lancashire–Yorkshire', regionEn: 'Lancashire–Yorkshire', tier: 'REGIONAL_RIVAL', baseHeat: 72 },
  { clubs: ['eng_bha', 'eng_cry'], nameId: 'Derbi M23', nameEn: 'M23 Derby', regionId: 'Inggris Tenggara', regionEn: 'South East England', tier: 'REGIONAL_RIVAL', baseHeat: 66 },
  { clubs: ['eng_sou', 'eng_por'], nameId: 'Derbi South Coast', nameEn: 'South Coast Derby', regionId: 'Hampshire', regionEn: 'Hampshire', tier: 'REGIONAL_RIVAL', baseHeat: 74 },
  { clubs: ['eng_ips', 'eng_nor'], nameId: 'Derbi East Anglia', nameEn: 'East Anglian Derby', regionId: 'East Anglia', regionEn: 'East Anglia', tier: 'REGIONAL_RIVAL', baseHeat: 72 },
  { clubs: ['eng_car', 'eng_swa'], nameId: 'Derbi South Wales', nameEn: 'South Wales Derby', regionId: 'South Wales', regionEn: 'South Wales', tier: 'REGIONAL_RIVAL', baseHeat: 74 },
  { clubs: ['eng_bur', 'eng_bla'], nameId: 'Derbi East Lancashire', nameEn: 'East Lancashire Derby', regionId: 'Lancashire', regionEn: 'Lancashire', tier: 'REGIONAL_RIVAL', baseHeat: 72 },

  // Spain
  { clubs: ['esp_rma', 'esp_bar'], nameId: 'El Clásico', nameEn: 'El Clásico', regionId: 'Rivalitas Nasional Spanyol', regionEn: 'Spanish Classic', tier: 'HISTORIC_RIVAL', baseHeat: 80 },
  { clubs: ['esp_rma', 'esp_atm'], nameId: 'El Derbi Madrileño', nameEn: 'Madrid Derby', regionId: 'Komunitas Madrid', regionEn: 'Community of Madrid', tier: 'CITY_DERBY', baseHeat: 75 },
  { clubs: ['esp_bar', 'esp_esp'], nameId: 'Derbi Barceloní', nameEn: 'Barcelona Derby', regionId: 'Catalonia', regionEn: 'Catalonia', tier: 'CITY_DERBY', baseHeat: 72 },
  { clubs: ['esp_bar', 'esp_gir'], nameId: 'Derbi Catalonia', nameEn: 'Catalan Derby', regionId: 'Catalonia', regionEn: 'Catalonia', tier: 'REGIONAL_RIVAL', baseHeat: 60 },
  { clubs: ['esp_ath', 'esp_rso'], nameId: 'Derbi Basque', nameEn: 'Basque Derby', regionId: 'Basque Country', regionEn: 'Basque Country', tier: 'REGIONAL_RIVAL', baseHeat: 72 },
  { clubs: ['esp_sev', 'esp_bet'], nameId: 'El Gran Derbi', nameEn: 'El Gran Derbi', regionId: 'Andalusia', regionEn: 'Andalusia', tier: 'CITY_DERBY', baseHeat: 78 },
  { clubs: ['esp_val', 'esp_lev'], nameId: 'Derbi del Turia', nameEn: 'Valencian Derby', regionId: 'Valencia', regionEn: 'Valencia', tier: 'CITY_DERBY', baseHeat: 66 },
  { clubs: ['esp_val', 'esp_vil'], nameId: 'Derbi Komunitas Valencia', nameEn: 'Valencian Community Derby', regionId: 'Valencia', regionEn: 'Valencia', tier: 'REGIONAL_RIVAL', baseHeat: 62 },
  { clubs: ['esp_ovi', 'esp_spo'], nameId: 'Derbi Asturias', nameEn: 'Asturian Derby', regionId: 'Asturias', regionEn: 'Asturias', tier: 'REGIONAL_RIVAL', baseHeat: 74 },

  // Italy
  { clubs: ['ita_int', 'ita_mil'], nameId: 'Derby della Madonnina', nameEn: 'Derby della Madonnina', regionId: 'Milan · Lombardy', regionEn: 'Milan · Lombardy', tier: 'CITY_DERBY', baseHeat: 78 },
  { clubs: ['ita_int', 'ita_juv'], nameId: "Derby d'Italia", nameEn: "Derby d'Italia", regionId: 'Italia Utara', regionEn: 'Northern Italy', tier: 'HISTORIC_RIVAL', baseHeat: 76 },
  { clubs: ['ita_juv', 'ita_tor'], nameId: 'Derby della Mole', nameEn: 'Derby della Mole', regionId: 'Turin · Piedmont', regionEn: 'Turin · Piedmont', tier: 'CITY_DERBY', baseHeat: 70 },
  { clubs: ['ita_rom', 'ita_laz'], nameId: 'Derby della Capitale', nameEn: 'Derby della Capitale', regionId: 'Roma · Lazio', regionEn: 'Rome · Lazio', tier: 'CITY_DERBY', baseHeat: 79 },
  { clubs: ['ita_gen', 'ita_sam'], nameId: 'Derby della Lanterna', nameEn: 'Derby della Lanterna', regionId: 'Genoa · Liguria', regionEn: 'Genoa · Liguria', tier: 'CITY_DERBY', baseHeat: 75 },
  { clubs: ['ita_nap', 'ita_rom'], nameId: 'Derby del Sole', nameEn: 'Derby del Sole', regionId: 'Italia Tengah–Selatan', regionEn: 'Central–Southern Italy', tier: 'REGIONAL_RIVAL', baseHeat: 68 },
  { clubs: ['ita_fio', 'ita_bol'], nameId: "Derby dell'Appennino", nameEn: "Derby dell'Appennino", regionId: 'Tuscany–Emilia', regionEn: 'Tuscany–Emilia', tier: 'REGIONAL_RIVAL', baseHeat: 64 },

  // Germany
  { clubs: ['ger_bay', 'ger_bvb'], nameId: 'Der Klassiker', nameEn: 'Der Klassiker', regionId: 'Rivalitas Klasik Jerman', regionEn: 'German Classic', tier: 'HISTORIC_RIVAL', baseHeat: 74 },
  { clubs: ['ger_bvb', 'ger_s04'], nameId: 'Revierderby', nameEn: 'Revierderby', regionId: 'Ruhr Valley', regionEn: 'Ruhr Valley', tier: 'REGIONAL_RIVAL', baseHeat: 78 },
  { clubs: ['ger_lev', 'ger_kol'], nameId: 'Derbi Rheinland', nameEn: 'Rhineland Derby', regionId: 'North Rhine', regionEn: 'North Rhine', tier: 'REGIONAL_RIVAL', baseHeat: 68 },
  { clubs: ['ger_bmg', 'ger_kol'], nameId: 'Derbi Rheinland', nameEn: 'Rhineland Derby', regionId: 'North Rhine', regionEn: 'North Rhine', tier: 'REGIONAL_RIVAL', baseHeat: 74 },
  { clubs: ['ger_hsv', 'ger_stp'], nameId: 'Derbi Hamburg', nameEn: 'Hamburg Derby', regionId: 'Hamburg', regionEn: 'Hamburg', tier: 'CITY_DERBY', baseHeat: 76 },
  { clubs: ['ger_uni', 'ger_her'], nameId: 'Derbi Berlin', nameEn: 'Berlin Derby', regionId: 'Berlin', regionEn: 'Berlin', tier: 'CITY_DERBY', baseHeat: 72 },

  // France / Netherlands / Portugal
  { clubs: ['fra_psg', 'fra_mar'], nameId: 'Le Classique', nameEn: 'Le Classique', regionId: 'Rivalitas Klasik Prancis', regionEn: 'French Classic', tier: 'HISTORIC_RIVAL', baseHeat: 76 },
  { clubs: ['fra_lyo', 'fra_ste'], nameId: 'Derby Rhône-Alpes', nameEn: 'Derby Rhône-Alpes', regionId: 'Auvergne-Rhône-Alpes', regionEn: 'Auvergne-Rhône-Alpes', tier: 'REGIONAL_RIVAL', baseHeat: 76 },
  { clubs: ['fra_lil', 'fra_len'], nameId: 'Derby du Nord', nameEn: 'Derby du Nord', regionId: 'Hauts-de-France', regionEn: 'Hauts-de-France', tier: 'REGIONAL_RIVAL', baseHeat: 74 },
  { clubs: ['ned_aja', 'ned_fey'], nameId: 'De Klassieker', nameEn: 'De Klassieker', regionId: 'Randstad', regionEn: 'Randstad', tier: 'REGIONAL_RIVAL', baseHeat: 78 },
  { clubs: ['ned_aja', 'ned_psv'], nameId: 'De Topper', nameEn: 'De Topper', regionId: 'Belanda', regionEn: 'Netherlands', tier: 'HISTORIC_RIVAL', baseHeat: 70 },
  { clubs: ['por_ben', 'por_spo'], nameId: 'Dérbi de Lisboa', nameEn: 'Lisbon Derby', regionId: 'Lisbon', regionEn: 'Lisbon', tier: 'CITY_DERBY', baseHeat: 76 },
  { clubs: ['por_ben', 'por_por'], nameId: 'O Clássico', nameEn: 'O Clássico', regionId: 'Portugal', regionEn: 'Portugal', tier: 'HISTORIC_RIVAL', baseHeat: 76 },

  // Asia
  { clubs: ['ksa_hil', 'ksa_nas'], nameId: 'Derbi Riyadh', nameEn: 'Riyadh Derby', regionId: 'Riyadh', regionEn: 'Riyadh', tier: 'CITY_DERBY', baseHeat: 76 },
  { clubs: ['ksa_itt', 'ksa_ahl'], nameId: 'Derbi Jeddah', nameEn: 'Jeddah Derby', regionId: 'Jeddah · Hejaz', regionEn: 'Jeddah · Hejaz', tier: 'CITY_DERBY', baseHeat: 76 },
  { clubs: ['chn_shp', 'chn_shs'], nameId: 'Derbi Shanghai', nameEn: 'Shanghai Derby', regionId: 'Shanghai', regionEn: 'Shanghai', tier: 'CITY_DERBY', baseHeat: 74 },
  { clubs: ['aus_mcy', 'aus_mvc'], nameId: 'Derbi Melbourne', nameEn: 'Melbourne Derby', regionId: 'Melbourne · Victoria', regionEn: 'Melbourne · Victoria', tier: 'CITY_DERBY', baseHeat: 72 },
  { clubs: ['aus_syd', 'aus_wsw'], nameId: 'Derbi Sydney', nameEn: 'Sydney Derby', regionId: 'Sydney · NSW', regionEn: 'Sydney · NSW', tier: 'CITY_DERBY', baseHeat: 74 },

  // Indonesia
  { clubs: ['persib', 'persija'], nameId: 'El Clasico Indonesia', nameEn: 'Indonesian Classic', regionId: 'Jakarta–Bandung', regionEn: 'Jakarta–Bandung', tier: 'HISTORIC_RIVAL', baseHeat: 80 },
  { clubs: ['persebaya', 'arema'], nameId: 'Derbi Super Jawa Timur', nameEn: 'Super East Java Derby', regionId: 'Jawa Timur', regionEn: 'East Java', tier: 'REGIONAL_RIVAL', baseHeat: 78 },
  { clubs: ['persebaya', 'persik'], nameId: 'Derbi Jawa Timur', nameEn: 'East Java Derby', regionId: 'Jawa Timur', regionEn: 'East Java', tier: 'REGIONAL_RIVAL', baseHeat: 64 },
  { clubs: ['persebaya', 'madura-united'], nameId: 'Derbi Suramadu', nameEn: 'Suramadu Derby', regionId: 'Jawa Timur', regionEn: 'East Java', tier: 'REGIONAL_RIVAL', baseHeat: 66 },
  { clubs: ['persis', 'psis'], nameId: 'Derbi Jawa Tengah', nameEn: 'Central Java Derby', regionId: 'Jawa Tengah', regionEn: 'Central Java', tier: 'REGIONAL_RIVAL', baseHeat: 70 },
  { clubs: ['persis', 'pss'], nameId: 'Derbi Mataram', nameEn: 'Mataram Derby', regionId: 'Solo–Yogyakarta', regionEn: 'Solo–Yogyakarta', tier: 'REGIONAL_RIVAL', baseHeat: 72 },
  { clubs: ['psis', 'pss'], nameId: 'Derbi Jateng–DIY', nameEn: 'Central Java–DIY Derby', regionId: 'Jawa Tengah & DIY', regionEn: 'Central Java & DIY', tier: 'REGIONAL_RIVAL', baseHeat: 64 },
  { clubs: ['persija', 'dewa-united'], nameId: 'Derbi Jabodetabek', nameEn: 'Greater Jakarta Derby', regionId: 'Jabodetabek', regionEn: 'Greater Jakarta', tier: 'REGIONAL_RIVAL', baseHeat: 60 },
  { clubs: ['persija', 'persita'], nameId: 'Derbi Jabodetabek', nameEn: 'Greater Jakarta Derby', regionId: 'Jabodetabek', regionEn: 'Greater Jakarta', tier: 'REGIONAL_RIVAL', baseHeat: 62 },
  { clubs: ['persib', 'persikabo'], nameId: 'Derbi Pasundan', nameEn: 'Pasundan Derby', regionId: 'Jawa Barat', regionEn: 'West Java', tier: 'REGIONAL_RIVAL', baseHeat: 62 },
  { clubs: ['borneo', 'barito'], nameId: 'Derbi Papadaan Kalimantan', nameEn: 'Kalimantan Derby', regionId: 'Kalimantan', regionEn: 'Kalimantan', tier: 'REGIONAL_RIVAL', baseHeat: 68 },
  { clubs: ['psm', 'persipura'], nameId: 'Derbi Indonesia Timur', nameEn: 'Eastern Indonesia Derby', regionId: 'Indonesia Timur', regionEn: 'Eastern Indonesia', tier: 'REGIONAL_RIVAL', baseHeat: 66 },
];

// Regional clusters by lowercase city name for automatic proximity discovery worldwide
const CITY_TO_REGION: Record<string, { key: string; labelId: string; labelEn: string }> = {
  // England
  london: { key: 'eng_london', labelId: 'Greater London', labelEn: 'Greater London' },
  watford: { key: 'eng_london', labelId: 'Greater London', labelEn: 'Greater London' },
  luton: { key: 'eng_london', labelId: 'Greater London', labelEn: 'Greater London' },
  manchester: { key: 'eng_nw', labelId: 'Inggris Barat Laut', labelEn: 'North West England' },
  liverpool: { key: 'eng_nw', labelId: 'Inggris Barat Laut', labelEn: 'North West England' },
  burnley: { key: 'eng_nw', labelId: 'Inggris Barat Laut', labelEn: 'North West England' },
  blackburn: { key: 'eng_nw', labelId: 'Inggris Barat Laut', labelEn: 'North West England' },
  preston: { key: 'eng_nw', labelId: 'Inggris Barat Laut', labelEn: 'North West England' },
  birmingham: { key: 'eng_midlands', labelId: 'Midlands', labelEn: 'Midlands' },
  wolverhampton: { key: 'eng_midlands', labelId: 'Midlands', labelEn: 'Midlands' },
  'west bromwich': { key: 'eng_midlands', labelId: 'Midlands', labelEn: 'Midlands' },
  leicester: { key: 'eng_midlands', labelId: 'Midlands', labelEn: 'Midlands' },
  nottingham: { key: 'eng_midlands', labelId: 'Midlands', labelEn: 'Midlands' },
  coventry: { key: 'eng_midlands', labelId: 'Midlands', labelEn: 'Midlands' },
  derby: { key: 'eng_midlands', labelId: 'Midlands', labelEn: 'Midlands' },
  'stoke-on-trent': { key: 'eng_midlands', labelId: 'Midlands', labelEn: 'Midlands' },
  newcastle: { key: 'eng_ne', labelId: 'Inggris Timur Laut', labelEn: 'North East England' },
  sunderland: { key: 'eng_ne', labelId: 'Inggris Timur Laut', labelEn: 'North East England' },
  middlesbrough: { key: 'eng_ne', labelId: 'Inggris Timur Laut', labelEn: 'North East England' },
  leeds: { key: 'eng_yorks', labelId: 'Yorkshire', labelEn: 'Yorkshire' },
  sheffield: { key: 'eng_yorks', labelId: 'Yorkshire', labelEn: 'Yorkshire' },
  hull: { key: 'eng_yorks', labelId: 'Yorkshire', labelEn: 'Yorkshire' },
  southampton: { key: 'eng_south', labelId: 'Pesisir Selatan', labelEn: 'South Coast' },
  bournemouth: { key: 'eng_south', labelId: 'Pesisir Selatan', labelEn: 'South Coast' },
  brighton: { key: 'eng_south', labelId: 'Pesisir Selatan', labelEn: 'South Coast' },
  portsmouth: { key: 'eng_south', labelId: 'Pesisir Selatan', labelEn: 'South Coast' },
  norwich: { key: 'eng_east', labelId: 'East Anglia', labelEn: 'East Anglia' },
  ipswich: { key: 'eng_east', labelId: 'East Anglia', labelEn: 'East Anglia' },
  cardiff: { key: 'eng_wales', labelId: 'South Wales', labelEn: 'South Wales' },
  swansea: { key: 'eng_wales', labelId: 'South Wales', labelEn: 'South Wales' },
  bristol: { key: 'eng_sw', labelId: 'Inggris Barat Daya', labelEn: 'South West England' },
  plymouth: { key: 'eng_sw', labelId: 'Inggris Barat Daya', labelEn: 'South West England' },

  // Spain
  madrid: { key: 'esp_madrid', labelId: 'Komunitas Madrid', labelEn: 'Community of Madrid' },
  getafe: { key: 'esp_madrid', labelId: 'Komunitas Madrid', labelEn: 'Community of Madrid' },
  leganés: { key: 'esp_madrid', labelId: 'Komunitas Madrid', labelEn: 'Community of Madrid' },
  barcelona: { key: 'esp_cat', labelId: 'Catalonia', labelEn: 'Catalonia' },
  girona: { key: 'esp_cat', labelId: 'Catalonia', labelEn: 'Catalonia' },
  bilbao: { key: 'esp_basque', labelId: 'Basque Country', labelEn: 'Basque Country' },
  'san sebastián': { key: 'esp_basque', labelId: 'Basque Country', labelEn: 'Basque Country' },
  'vitoria-gasteiz': { key: 'esp_basque', labelId: 'Basque Country', labelEn: 'Basque Country' },
  pamplona: { key: 'esp_basque', labelId: 'Basque–Navarre', labelEn: 'Basque–Navarre' },
  eibar: { key: 'esp_basque', labelId: 'Basque Country', labelEn: 'Basque Country' },
  seville: { key: 'esp_and', labelId: 'Andalusia', labelEn: 'Andalusia' },
  málaga: { key: 'esp_and', labelId: 'Andalusia', labelEn: 'Andalusia' },
  granada: { key: 'esp_and', labelId: 'Andalusia', labelEn: 'Andalusia' },
  cádiz: { key: 'esp_and', labelId: 'Andalusia', labelEn: 'Andalusia' },
  almería: { key: 'esp_and', labelId: 'Andalusia', labelEn: 'Andalusia' },
  córdoba: { key: 'esp_and', labelId: 'Andalusia', labelEn: 'Andalusia' },
  valencia: { key: 'esp_val', labelId: 'Komunitas Valencia', labelEn: 'Valencian Community' },
  villarreal: { key: 'esp_val', labelId: 'Komunitas Valencia', labelEn: 'Valencian Community' },
  elche: { key: 'esp_val', labelId: 'Komunitas Valencia', labelEn: 'Valencian Community' },
  castellón: { key: 'esp_val', labelId: 'Komunitas Valencia', labelEn: 'Valencian Community' },

  // Italy
  milan: { key: 'ita_lom', labelId: 'Lombardy', labelEn: 'Lombardy' },
  bergamo: { key: 'ita_lom', labelId: 'Lombardy', labelEn: 'Lombardy' },
  como: { key: 'ita_lom', labelId: 'Lombardy', labelEn: 'Lombardy' },
  monza: { key: 'ita_lom', labelId: 'Lombardy', labelEn: 'Lombardy' },
  brescia: { key: 'ita_lom', labelId: 'Lombardy', labelEn: 'Lombardy' },
  cremona: { key: 'ita_lom', labelId: 'Lombardy', labelEn: 'Lombardy' },
  turin: { key: 'ita_pie', labelId: 'Piedmont', labelEn: 'Piedmont' },
  rome: { key: 'ita_laz', labelId: 'Lazio', labelEn: 'Lazio' },
  frosinone: { key: 'ita_laz', labelId: 'Lazio', labelEn: 'Lazio' },
  florence: { key: 'ita_tus', labelId: 'Tuscany', labelEn: 'Tuscany' },
  empoli: { key: 'ita_tus', labelId: 'Tuscany', labelEn: 'Tuscany' },
  pisa: { key: 'ita_tus', labelId: 'Tuscany', labelEn: 'Tuscany' },
  bologna: { key: 'ita_emi', labelId: 'Emilia-Romagna', labelEn: 'Emilia-Romagna' },
  parma: { key: 'ita_emi', labelId: 'Emilia-Romagna', labelEn: 'Emilia-Romagna' },
  sassuolo: { key: 'ita_emi', labelId: 'Emilia-Romagna', labelEn: 'Emilia-Romagna' },
  modena: { key: 'ita_emi', labelId: 'Emilia-Romagna', labelEn: 'Emilia-Romagna' },
  genoa: { key: 'ita_lig', labelId: 'Liguria', labelEn: 'Liguria' },
  naples: { key: 'ita_cam', labelId: 'Campania', labelEn: 'Campania' },
  salerno: { key: 'ita_cam', labelId: 'Campania', labelEn: 'Campania' },

  // Germany
  munich: { key: 'ger_bav', labelId: 'Bavaria', labelEn: 'Bavaria' },
  augsburg: { key: 'ger_bav', labelId: 'Bavaria', labelEn: 'Bavaria' },
  nuremberg: { key: 'ger_bav', labelId: 'Bavaria', labelEn: 'Bavaria' },
  dortmund: { key: 'ger_nrw', labelId: 'North Rhine-Westphalia', labelEn: 'North Rhine-Westphalia' },
  leverkusen: { key: 'ger_nrw', labelId: 'North Rhine-Westphalia', labelEn: 'North Rhine-Westphalia' },
  cologne: { key: 'ger_nrw', labelId: 'North Rhine-Westphalia', labelEn: 'North Rhine-Westphalia' },
  mönchengladbach: { key: 'ger_nrw', labelId: 'North Rhine-Westphalia', labelEn: 'North Rhine-Westphalia' },
  bochum: { key: 'ger_nrw', labelId: 'North Rhine-Westphalia', labelEn: 'North Rhine-Westphalia' },
  gelsenkirchen: { key: 'ger_nrw', labelId: 'North Rhine-Westphalia', labelEn: 'North Rhine-Westphalia' },
  düsseldorf: { key: 'ger_nrw', labelId: 'North Rhine-Westphalia', labelEn: 'North Rhine-Westphalia' },

  // Indonesia
  jakarta: { key: 'idn_jabo', labelId: 'Jabodetabek & Banten', labelEn: 'Greater Jakarta & Banten' },
  tangerang: { key: 'idn_jabo', labelId: 'Jabodetabek & Banten', labelEn: 'Greater Jakarta & Banten' },
  serang: { key: 'idn_jabo', labelId: 'Jabodetabek & Banten', labelEn: 'Greater Jakarta & Banten' },
  bekasi: { key: 'idn_jabo', labelId: 'Jabodetabek & Banten', labelEn: 'Greater Jakarta & Banten' },
  depok: { key: 'idn_jabo', labelId: 'Jabodetabek & Banten', labelEn: 'Greater Jakarta & Banten' },
  bogor: { key: 'idn_jabo', labelId: 'Jabodetabek & Banten', labelEn: 'Greater Jakarta & Banten' },
  bandung: { key: 'idn_jabar', labelId: 'Jawa Barat', labelEn: 'West Java' },
  cimahi: { key: 'idn_jabar', labelId: 'Jawa Barat', labelEn: 'West Java' },
  surabaya: { key: 'idn_jatim', labelId: 'Jawa Timur', labelEn: 'East Java' },
  malang: { key: 'idn_jatim', labelId: 'Jawa Timur', labelEn: 'East Java' },
  kediri: { key: 'idn_jatim', labelId: 'Jawa Timur', labelEn: 'East Java' },
  pamekasan: { key: 'idn_jatim', labelId: 'Jawa Timur', labelEn: 'East Java' },
  madura: { key: 'idn_jatim', labelId: 'Jawa Timur', labelEn: 'East Java' },
  lamongan: { key: 'idn_jatim', labelId: 'Jawa Timur', labelEn: 'East Java' },
  gresik: { key: 'idn_jatim', labelId: 'Jawa Timur', labelEn: 'East Java' },
  sidoarjo: { key: 'idn_jatim', labelId: 'Jawa Timur', labelEn: 'East Java' },
  semarang: { key: 'idn_jateng', labelId: 'Jawa Tengah & DIY', labelEn: 'Central Java & DIY' },
  solo: { key: 'idn_jateng', labelId: 'Jawa Tengah & DIY', labelEn: 'Central Java & DIY' },
  surakarta: { key: 'idn_jateng', labelId: 'Jawa Tengah & DIY', labelEn: 'Central Java & DIY' },
  sleman: { key: 'idn_jateng', labelId: 'Jawa Tengah & DIY', labelEn: 'Central Java & DIY' },
  yogyakarta: { key: 'idn_jateng', labelId: 'Jawa Tengah & DIY', labelEn: 'Central Java & DIY' },
  kudus: { key: 'idn_jateng', labelId: 'Jawa Tengah & DIY', labelEn: 'Central Java & DIY' },
  pati: { key: 'idn_jateng', labelId: 'Jawa Tengah & DIY', labelEn: 'Central Java & DIY' },
  jepara: { key: 'idn_jateng', labelId: 'Jawa Tengah & DIY', labelEn: 'Central Java & DIY' },
  cilacap: { key: 'idn_jateng', labelId: 'Jawa Tengah & DIY', labelEn: 'Central Java & DIY' },
  samarinda: { key: 'idn_kal', labelId: 'Kalimantan', labelEn: 'Kalimantan' },
  banjarmasin: { key: 'idn_kal', labelId: 'Kalimantan', labelEn: 'Kalimantan' },
  balikpapan: { key: 'idn_kal', labelId: 'Kalimantan', labelEn: 'Kalimantan' },
  palangka: { key: 'idn_kal', labelId: 'Kalimantan', labelEn: 'Kalimantan' },
  palembang: { key: 'idn_sum', labelId: 'Sumatera', labelEn: 'Sumatra' },
  medan: { key: 'idn_sum', labelId: 'Sumatera', labelEn: 'Sumatra' },
  padang: { key: 'idn_sum', labelId: 'Sumatera', labelEn: 'Sumatra' },
  pekanbaru: { key: 'idn_sum', labelId: 'Sumatera', labelEn: 'Sumatra' },
  banda: { key: 'idn_sum', labelId: 'Sumatera', labelEn: 'Sumatra' },
  makassar: { key: 'idn_sul', labelId: 'Sulawesi', labelEn: 'Sulawesi' },
  palu: { key: 'idn_sul', labelId: 'Sulawesi', labelEn: 'Sulawesi' },
  denpasar: { key: 'idn_bali', labelId: 'Bali & Nusa Tenggara', labelEn: 'Bali & Nusa Tenggara' },
  gianyar: { key: 'idn_bali', labelId: 'Bali & Nusa Tenggara', labelEn: 'Bali & Nusa Tenggara' },

  // Asia major hubs
  tokyo: { key: 'jpn_kanto', labelId: 'Wilayah Kanto', labelEn: 'Kanto Region' },
  yokohama: { key: 'jpn_kanto', labelId: 'Wilayah Kanto', labelEn: 'Kanto Region' },
  kawasaki: { key: 'jpn_kanto', labelId: 'Wilayah Kanto', labelEn: 'Kanto Region' },
  saitama: { key: 'jpn_kanto', labelId: 'Wilayah Kanto', labelEn: 'Kanto Region' },
  chiba: { key: 'jpn_kanto', labelId: 'Wilayah Kanto', labelEn: 'Kanto Region' },
  osaka: { key: 'jpn_kansai', labelId: 'Wilayah Kansai', labelEn: 'Kansai Region' },
  kobe: { key: 'jpn_kansai', labelId: 'Wilayah Kansai', labelEn: 'Kansai Region' },
  kyoto: { key: 'jpn_kansai', labelId: 'Wilayah Kansai', labelEn: 'Kansai Region' },
  seoul: { key: 'kor_capital', labelId: 'Area Metropolitan Seoul', labelEn: 'Seoul Capital Area' },
  incheon: { key: 'kor_capital', labelId: 'Area Metropolitan Seoul', labelEn: 'Seoul Capital Area' },
  suwon: { key: 'kor_capital', labelId: 'Area Metropolitan Seoul', labelEn: 'Seoul Capital Area' },
  seongnam: { key: 'kor_capital', labelId: 'Area Metropolitan Seoul', labelEn: 'Seoul Capital Area' },
  bucheon: { key: 'kor_capital', labelId: 'Area Metropolitan Seoul', labelEn: 'Seoul Capital Area' },
  gimpo: { key: 'kor_capital', labelId: 'Area Metropolitan Seoul', labelEn: 'Seoul Capital Area' },
  riyadh: { key: 'ksa_riyadh', labelId: 'Provinsi Riyadh', labelEn: 'Riyadh Province' },
  jeddah: { key: 'ksa_hejaz', labelId: 'Wilayah Hejaz', labelEn: 'Hejaz Region' },
  mecca: { key: 'ksa_hejaz', labelId: 'Wilayah Hejaz', labelEn: 'Hejaz Region' },
  dammam: { key: 'ksa_east', labelId: 'Provinsi Timur', labelEn: 'Eastern Province' },
  khobar: { key: 'ksa_east', labelId: 'Provinsi Timur', labelEn: 'Eastern Province' },
  shanghai: { key: 'chn_yangtze', labelId: 'Delta Yangtze', labelEn: 'Yangtze River Delta' },
  suzhou: { key: 'chn_yangtze', labelId: 'Delta Yangtze', labelEn: 'Yangtze River Delta' },
  hangzhou: { key: 'chn_yangtze', labelId: 'Delta Yangtze', labelEn: 'Yangtze River Delta' },
  doha: { key: 'qat_doha', labelId: 'Greater Doha', labelEn: 'Greater Doha' },
  'al rayyan': { key: 'qat_doha', labelId: 'Greater Doha', labelEn: 'Greater Doha' },
  sydney: { key: 'aus_nsw', labelId: 'New South Wales', labelEn: 'New South Wales' },
  melbourne: { key: 'aus_vic', labelId: 'Victoria', labelEn: 'Victoria' },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getCityRegion(city: string): { key: string; labelId: string; labelEn: string } | null {
  const norm = city.trim().toLowerCase();
  if (CITY_TO_REGION[norm]) return CITY_TO_REGION[norm];
  for (const [k, val] of Object.entries(CITY_TO_REGION)) {
    if (norm.includes(k)) return val;
  }
  return null;
}

function findCuratedDerby(clubA: string, clubB: string): CuratedDerbyDef | null {
  return (
    CURATED_DERBIES.find(
      (d) =>
        (d.clubs[0] === clubA && d.clubs[1] === clubB) ||
        (d.clubs[0] === clubB && d.clubs[1] === clubA),
    ) ?? null
  );
}

export function classifyHeatLevel(score: number): RivalryHeatLevel {
  if (score >= 85) return 'BOILING';
  if (score >= 68) return 'FIERCE';
  if (score >= 48) return 'HEATED';
  return 'SIMMERING';
}

export function classifyAtmosphereLevel(score: number): RivalryAtmosphereLevel {
  if (score >= 86) return 'CAULDRON';
  if (score >= 70) return 'ELECTRIC';
  if (score >= 52) return 'CHARGED';
  return 'LIVELY';
}

/**
 * Factors both the rivalry's Heat Score and historical meeting count into a 0–100 Match Atmosphere rating
 * and derives the Home Morale Bonus applied during derby matches (with an extra surge on high-heat derbies).
 */
export function computeMatchAtmosphere(
  heatScore: number,
  historicalMeetings: number,
): {
  atmosphereScore: number;
  atmosphereLevel: RivalryAtmosphereLevel;
  historyAtmosphereBonus: number;
  homeMoraleBonus: number;
  isHighHeatDerby: boolean;
} {
  const historyAtmosphereBonus = Math.min(24, Math.round(historicalMeetings * 3.5));
  const atmosphereScore = clamp(
    Math.round(heatScore * 0.78 + historyAtmosphereBonus),
    20,
    100,
  );
  const atmosphereLevel = classifyAtmosphereLevel(atmosphereScore);
  const isHighHeatDerby = heatScore >= 68;

  // Base home crowd lift from atmosphere (1..5), plus high-heat derby surge (+2 for Fierce, +4 for Boiling)
  const baseHomeLift = Math.max(1, Math.round((atmosphereScore - 28) / 14));
  const highHeatSurge = heatScore >= 85 ? 4 : heatScore >= 68 ? 2 : 0;
  const legacyMeetingBoost = historicalMeetings >= 5 ? 1 : 0;
  const homeMoraleBonus = clamp(baseHomeLift + highHeatSurge + legacyMeetingBoost, 1, 10);

  return {
    atmosphereScore,
    atmosphereLevel,
    historyAtmosphereBonus,
    homeMoraleBonus,
    isHighHeatDerby,
  };
}

export interface DiscoveredRivalMeta {
  rivalClubId: string;
  derbyNameId: string;
  derbyNameEn: string;
  regionLabelId: string;
  regionLabelEn: string;
  tier: RivalryTier;
  baseHeat: number;
}

/**
 * Discovers the user club's regional & classic rivals (up to 6) with authentic derby labels.
 */
export function discoverRegionalRivals(career: CareerState): DiscoveredRivalMeta[] {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return [];

  const allClubs = Object.values(career.clubs).filter((c) => c.id !== userClub.id);
  const sameNationClubs = allClubs.filter((c) =>
    userClub.nationId ? c.nationId === userClub.nationId : c.region !== 'ASIA',
  );
  const pool = sameNationClubs.length > 0 ? sameNationClubs : allClubs;

  const userCityNorm = userClub.city.trim().toLowerCase();
  const userRegion = getCityRegion(userClub.city);

  const scored: Array<{ meta: DiscoveredRivalMeta; priority: number }> = [];
  const addedIds = new Set<string>();

  for (const cand of pool) {
    const curated = findCuratedDerby(userClub.id, cand.id);
    if (curated) {
      addedIds.add(cand.id);
      const sameLeagueBoost = cand.worldLeagueId && cand.worldLeagueId === userClub.worldLeagueId ? 14 : cand.tier === userClub.tier ? 12 : 0;
      scored.push({
        meta: {
          rivalClubId: cand.id,
          derbyNameId: curated.nameId,
          derbyNameEn: curated.nameEn,
          regionLabelId: curated.regionId,
          regionLabelEn: curated.regionEn,
          tier: curated.tier,
          baseHeat: curated.baseHeat,
        },
        priority: 120 + curated.baseHeat + sameLeagueBoost,
      });
      continue;
    }

    const candCityNorm = cand.city.trim().toLowerCase();
    const sameLeague = Boolean(
      (userClub.worldLeagueId && cand.worldLeagueId === userClub.worldLeagueId) ||
        (!userClub.worldLeagueId && cand.tier === userClub.tier),
    );

    // Same city derby
    if (userCityNorm && candCityNorm === userCityNorm) {
      addedIds.add(cand.id);
      const repProximity = Math.max(0, 12 - Math.abs(userClub.reputation - cand.reputation));
      scored.push({
        meta: {
          rivalClubId: cand.id,
          derbyNameId: `Derbi ${userClub.city}`,
          derbyNameEn: `${userClub.city} Derby`,
          regionLabelId: userClub.city,
          regionLabelEn: userClub.city,
          tier: 'CITY_DERBY',
          baseHeat: clamp(60 + Math.round(repProximity * 0.8), 58, 72),
        },
        priority: 100 + (sameLeague ? 20 : 0) + repProximity,
      });
      continue;
    }

    // Same regional metropolitan cluster
    const candRegion = getCityRegion(cand.city);
    if (userRegion && candRegion && userRegion.key === candRegion.key) {
      addedIds.add(cand.id);
      const repProximity = Math.max(0, 12 - Math.abs(userClub.reputation - cand.reputation));
      scored.push({
        meta: {
          rivalClubId: cand.id,
          derbyNameId: `Derbi ${userRegion.labelId}`,
          derbyNameEn: `${userRegion.labelEn} Derby`,
          regionLabelId: userRegion.labelId,
          regionLabelEn: userRegion.labelEn,
          tier: 'REGIONAL_RIVAL',
          baseHeat: clamp(50 + Math.round(repProximity * 0.7), 48, 64),
        },
        priority: 72 + (sameLeague ? 20 : 0) + repProximity,
      });
    }
  }

  // Ensure every club has at least 4 tracked rivals by filling with closest same-division domestic competitors
  if (scored.length < 4) {
    const domesticLeagueRivals = pool
      .filter((c) => !addedIds.has(c.id))
      .sort((a, b) => {
        const aSame = (userClub.worldLeagueId ? a.worldLeagueId === userClub.worldLeagueId : a.tier === userClub.tier) ? 1 : 0;
        const bSame = (userClub.worldLeagueId ? b.worldLeagueId === userClub.worldLeagueId : b.tier === userClub.tier) ? 1 : 0;
        if (aSame !== bSame) return bSame - aSame;
        return Math.abs(a.reputation - userClub.reputation) - Math.abs(b.reputation - userClub.reputation);
      });

    const nationLabel = userClub.nationId ? getNationById(userClub.nationId) : null;
    for (const cand of domesticLeagueRivals) {
      if (scored.length >= 4) break;
      addedIds.add(cand.id);
      const repDelta = Math.abs(cand.reputation - userClub.reputation);
      scored.push({
        meta: {
          rivalClubId: cand.id,
          derbyNameId: repDelta <= 4 ? 'Rivalitas Klasemen' : 'Rivalitas Regional',
          derbyNameEn: repDelta <= 4 ? 'Title & Table Rivalry' : 'Regional Rivalry',
          regionLabelId: `${userClub.city} – ${cand.city}`,
          regionLabelEn: nationLabel ? `${cand.city} · ${nationLabel.nameEn}` : `${userClub.city} – ${cand.city}`,
          tier: 'REGIONAL_RIVAL',
          baseHeat: clamp(46 + Math.max(0, 8 - repDelta), 42, 56),
        },
        priority: 40 + Math.max(0, 10 - repDelta),
      });
    }
  }

  // Also include any opponent already present in persisted rivalryHistory
  if (career.rivalryHistory) {
    for (const rivalId of Object.keys(career.rivalryHistory)) {
      if (addedIds.has(rivalId) || !career.clubs[rivalId]) continue;
      const cand = career.clubs[rivalId];
      addedIds.add(rivalId);
      scored.push({
        meta: {
          rivalClubId: rivalId,
          derbyNameId: 'Rivalitas Panas',
          derbyNameEn: 'Fierce Rivalry',
          regionLabelId: `${userClub.city} – ${cand.city}`,
          regionLabelEn: `${userClub.city} – ${cand.city}`,
          tier: 'REGIONAL_RIVAL',
          baseHeat: 50,
        },
        priority: 55,
      });
    }
  }

  return scored
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 6)
    .map((x) => x.meta);
}

const TRACKED_CUP_IDS = new Set<CupCompetitionId>([
  'PIALA_INDONESIA',
  'ASIA_CUP',
  'DOMESTIC_CUP',
  'EURO_CHAMPIONS',
  'EURO_CONTINENTAL',
  'ACL_ELITE',
  'ACL_TWO',
  'CLUB_WORLD_CUP',
]);

function getCompetitionLabelForRecord(career: CareerState, record: MatchRecord): { id: string; en: string; isCup: boolean } {
  const cupId = record.competitionId;
  if (cupId === 'PIALA_PRESIDEN') {
    return { id: 'Turnamen Pramusim', en: 'Pre-Season Cup', isCup: true };
  }
  if (cupId && TRACKED_CUP_IDS.has(cupId as CupCompetitionId)) {
    const validCupId = cupId as CupCompetitionId;
    return {
      id: getCupDisplayName(validCupId, 'id', career),
      en: getCupDisplayName(validCupId, 'en', career),
      isCup: true,
    };
  }
  const userClub = career.clubs[career.userClubId];
  if (userClub?.worldLeagueId) {
    const meta = getLeagueMeta(userClub.worldLeagueId);
    if (meta) return { id: meta.shortName, en: meta.shortName, isCup: false };
  }
  if (record.tier === 'LIGA_1') return { id: 'Liga 1', en: 'Liga 1', isCup: false };
  if (record.tier === 'LIGA_2') return { id: 'Liga 2', en: 'Liga 2', isCup: false };
  return { id: 'Liga Nusantara', en: 'Liga Nusantara', isCup: false };
}

/**
 * Analyzes a completed MatchRecord for rivalry flashpoints and computes its Heat Score delta.
 * Increases Heat Score notably when a match features a controversial red card or late equalizer.
 */
export function evaluateMatchRivalryDrama(
  record: MatchRecord,
  career: CareerState,
): RivalryMatchLogEntry {
  const events = [...(record.events ?? [])].sort((a, b) => a.minute - b.minute);

  // 1. Detect Red Cards & VAR controversies
  const redCardEvents = events.filter((e) => e.type === 'RedCard');
  const varEvents = events.filter((e) => e.type === 'VAR');
  const ratingsRedCount = (record.playerRatings ?? []).reduce((sum, p) => sum + (p.redCards ?? 0), 0);
  const redCardCount = Math.max(redCardEvents.length, ratingsRedCount);

  const firstRed = redCardEvents[0];
  const redCardViaVar = Boolean(
    firstRed &&
      (/var/i.test(firstRed.textEn) ||
        /var/i.test(firstRed.textId) ||
        varEvents.some((v) => Math.abs(v.minute - firstRed.minute) <= 2)),
  );
  const redCardPlayerName = firstRed?.playerId
    ? career.players[firstRed.playerId]?.name
    : record.playerRatings.find((pr) => (pr.redCards ?? 0) > 0)?.name;

  // In a regional rivalry clash, any sending off is a major flashpoint (especially VAR / 2nd yellow / late)
  const controversialRedCard = redCardCount > 0;
  const varControversy = varEvents.length > 0;

  // 2. Reconstruct running score from Goal events to detect Late Equalizer (80'+) or Late Winner (85'+)
  let runH = 0;
  let runA = 0;
  let lateEqualizer = false;
  let lateEqualizerMinute: number | undefined;
  let lateEqualizerClubId: string | undefined;
  let lateWinner = false;
  let lateWinnerMinute: number | undefined;

  const goalEvents = events.filter((e) => e.type === 'Goal');
  for (const g of goalEvents) {
    const isHomeGoal = g.clubId === record.homeClubId;
    const isAwayGoal = g.clubId === record.awayClubId;
    if (isHomeGoal) runH += 1;
    else if (isAwayGoal) runA += 1;
    else continue;

    if (g.minute >= 80 && runH === runA) {
      lateEqualizer = true;
      lateEqualizerMinute = g.minute;
      lateEqualizerClubId = g.clubId;
    } else if (g.minute >= 85 && Math.abs(runH - runA) === 1) {
      lateWinner = true;
      lateWinnerMinute = g.minute;
    }
  }

  // Fallback check if match ended in a scoring draw and a late goal exists in shots
  if (!lateEqualizer && record.homeGoals === record.awayGoals && record.homeGoals > 0) {
    const lateGoalShot = [...(record.shots ?? [])]
      .filter((s) => s.outcome === 'Goal' && s.minute >= 80)
      .sort((a, b) => b.minute - a.minute)[0];
    if (lateGoalShot) {
      lateEqualizer = true;
      lateEqualizerMinute = lateGoalShot.minute;
      lateEqualizerClubId = lateGoalShot.clubId;
    }
  }

  // 3. Calculate Heat Delta
  const comp = getCompetitionLabelForRecord(career, record);
  const totalGoals = record.homeGoals + record.awayGoals;
  let heatDelta = 3; // Base derby tension per meeting

  if (comp.isCup) heatDelta += 5;
  if (controversialRedCard) {
    heatDelta += redCardViaVar ? 18 : 14;
    if (redCardCount >= 2) heatDelta += 5;
  }
  if (lateEqualizer) {
    heatDelta += (lateEqualizerMinute ?? 85) >= 88 ? 15 : 12;
  } else if (lateWinner) {
    heatDelta += 8;
  }
  if (varControversy && !redCardViaVar) {
    heatDelta += 5;
  }
  if (totalGoals >= 5) {
    heatDelta += 4;
  }

  // 4. Build concise drama summary
  const notesId: string[] = [];
  const notesEn: string[] = [];
  if (controversialRedCard) {
    const minTxt = firstRed ? ` (${firstRed.minute}')` : '';
    notesId.push(
      redCardViaVar
        ? `Kartu merah kontroversial VAR${minTxt}`
        : `Kartu merah kontroversial${minTxt}`,
    );
    notesEn.push(
      redCardViaVar
        ? `Controversial VAR red card${minTxt}`
        : `Controversial red card${minTxt}`,
    );
  }
  if (lateEqualizer) {
    const minTxt = lateEqualizerMinute ? ` (${lateEqualizerMinute}')` : '';
    notesId.push(`Gol penyeimbang menit akhir${minTxt}`);
    notesEn.push(`Late equalizer${minTxt}`);
  } else if (lateWinner) {
    const minTxt = lateWinnerMinute ? ` (${lateWinnerMinute}')` : '';
    notesId.push(`Gol penentu dramatis${minTxt}`);
    notesEn.push(`Late dramatic winner${minTxt}`);
  }
  if (varControversy && !redCardViaVar) {
    notesId.push('Intervensi VAR');
    notesEn.push('VAR intervention');
  }
  if (notesId.length === 0) {
    if (totalGoals >= 5) {
      notesId.push('Duel sengit hujan gol');
      notesEn.push('High-scoring derby thriller');
    } else if (record.homeGoals === record.awayGoals) {
      notesId.push('Pertarungan ketat tanpa pemenang');
      notesEn.push('Tightly contested stalemate');
    } else {
      notesId.push('Duel penuh gengsi regional');
      notesEn.push('Fiercely contested regional clash');
    }
  }

  return {
    id: `riv_${record.id}`,
    matchRecordId: record.id,
    season: career.season,
    date: record.date,
    competitionLabelId: comp.id,
    competitionLabelEn: comp.en,
    homeClubId: record.homeClubId,
    awayClubId: record.awayClubId,
    homeGoals: record.homeGoals,
    awayGoals: record.awayGoals,
    heatDelta,
    controversialRedCard,
    redCardCount,
    redCardMinute: firstRed?.minute,
    redCardPlayerName,
    redCardViaVar,
    lateEqualizer,
    lateEqualizerMinute,
    lateEqualizerClubId,
    lateWinner,
    lateWinnerMinute,
    varControversy,
    dramaSummaryId: notesId.join(' · '),
    dramaSummaryEn: notesEn.join(' · '),
    isPreCareerArchive: false,
  };
}

/**
 * Records a completed user match into career.rivalryHistory if played against a tracked regional rival.
 * Mutates `next` safely (intended for use inside fastCloneCareer pipelines like applyMatchAndAdvanceWeek).
 */
export function recordMatchIntoRivalryHistory(
  next: CareerState,
  matchRecord: MatchRecord,
): void {
  const userId = next.userClubId;
  if (matchRecord.homeClubId !== userId && matchRecord.awayClubId !== userId) return;
  const oppId = matchRecord.homeClubId === userId ? matchRecord.awayClubId : matchRecord.homeClubId;

  const rivals = discoverRegionalRivals(next);
  const rivalMeta = rivals.find((r) => r.rivalClubId === oppId);
  const entry = evaluateMatchRivalryDrama(matchRecord, next);

  // Track if it's a regional/historic rival OR if a huge flashpoint ignited a new rivalry
  const isIgnitedFlashpoint = entry.controversialRedCard && entry.lateEqualizer;
  if (!rivalMeta && !isIgnitedFlashpoint) return;

  const existingMap = next.rivalryHistory ?? {};
  const list = existingMap[oppId] ? [...existingMap[oppId]] : [];
  if (list.some((x) => x.matchRecordId === matchRecord.id || x.id === entry.id)) {
    return;
  }
  list.unshift(entry);
  next.rivalryHistory = {
    ...existingMap,
    [oppId]: list.slice(0, 24),
  };
}

/**
 * Generates deterministic pre-career historical derby results (3 recent meetings prior to Season 1)
 * so every club starts with authentic head-to-head context before playing new career fixtures.
 */
function buildPreCareerArchive(
  userClub: Club,
  rivalClub: Club,
  meta: DiscoveredRivalMeta,
): RivalryMatchLogEntry[] {
  const pairKey = [userClub.id, rivalClub.id].sort().join('__');
  const baseSeed = hashSeed(`rivalry_archive_${pairKey}`);
  const leagueName = userClub.worldLeagueId
    ? getLeagueMeta(userClub.worldLeagueId)?.shortName ?? 'League'
    : userClub.tier === 'LIGA_1'
    ? 'Liga 1'
    : 'Liga 2';

  const archiveDates = ['2026-03-15', '2025-11-02', '2025-04-19'];
  const entries: RivalryMatchLogEntry[] = [];

  for (let i = 0; i < archiveDates.length; i++) {
    const s = hashSeed(`${pairKey}_${i}_${baseSeed}`);
    const userIsHome = (s + i) % 2 === 0;
    const homeClubId = userIsHome ? userClub.id : rivalClub.id;
    const awayClubId = userIsHome ? rivalClub.id : userClub.id;

    const repDiff = (userClub.reputation - rivalClub.reputation) * (userIsHome ? 1 : -1);
    const homeBias = repDiff >= 6 ? 1 : repDiff <= -6 ? 0 : 0;
    const hGoals = clamp((s % 3) + (homeBias > 0 && s % 4 === 0 ? 1 : 0), 0, 3);
    const aGoals = clamp(((s >> 3) % 3) + (repDiff <= -6 && s % 3 === 0 ? 1 : 0), 0, 3);

    // Give ~1 in 3 historical derbies a classic flashpoint so initial Heat Scores vary organically
    const isDrawScoring = hGoals === aGoals && hGoals > 0;
    const lateEqualizer = isDrawScoring && s % 2 === 0;
    const lateEqualizerMinute = lateEqualizer ? 83 + (s % 9) : undefined;
    const controversialRedCard = !lateEqualizer && meta.baseHeat >= 66 && s % 3 === 0;
    const redCardMinute = controversialRedCard ? 62 + (s % 24) : undefined;
    const varControversy = controversialRedCard && s % 2 === 1;

    let heatDelta = 2;
    if (controversialRedCard) heatDelta += varControversy ? 10 : 8;
    if (lateEqualizer) heatDelta += 8;

    const summaryId = controversialRedCard
      ? `Kartu merah kontroversial (${redCardMinute}') memanaskan derbi`
      : lateEqualizer
      ? `Gol penyeimbang menit ${lateEqualizerMinute}' memaksa hasil imbang`
      : hGoals === aGoals
      ? 'Duel ketat berakhir imbang'
      : 'Pertemuan sengit arsip musim lalu';

    const summaryEn = controversialRedCard
      ? `Controversial red card (${redCardMinute}') sparked heated protests`
      : lateEqualizer
      ? `Late equalizer (${lateEqualizerMinute}') rescued a dramatic draw`
      : hGoals === aGoals
      ? 'Tightly fought derby draw'
      : 'Hard-fought past regional meeting';

    entries.push({
      id: `arch_${pairKey}_${i}`,
      season: 0,
      date: archiveDates[i],
      competitionLabelId: leagueName,
      competitionLabelEn: leagueName,
      homeClubId,
      awayClubId,
      homeGoals: hGoals,
      awayGoals: aGoals,
      heatDelta,
      controversialRedCard,
      redCardCount: controversialRedCard ? 1 : 0,
      redCardMinute,
      redCardViaVar: varControversy,
      lateEqualizer,
      lateEqualizerMinute,
      lateWinner: false,
      varControversy,
      dramaSummaryId: summaryId,
      dramaSummaryEn: summaryEn,
      isPreCareerArchive: true,
    });
  }

  return entries;
}

/**
 * Builds complete, live RivalryProfile objects for the Competitions -> Rivalry Tracker view.
 * Combines persisted rivalryHistory, live career matchRecords, played fixtures/cups, and archive history.
 */
export function getUserRivalryProfiles(career: CareerState): RivalryProfile[] {
  const userClub = career.clubs[career.userClubId];
  if (!userClub) return [];

  const discovered = discoverRegionalRivals(career);
  const userId = career.userClubId;

  const profiles: RivalryProfile[] = [];

  for (const meta of discovered) {
    const rivalClub = career.clubs[meta.rivalClubId];
    if (!rivalClub) continue;

    // 1. Collect persisted career rivalry logs
    const byKey = new Map<string, RivalryMatchLogEntry>();
    const persisted = career.rivalryHistory?.[meta.rivalClubId] ?? [];
    for (const item of persisted) {
      const k = item.matchRecordId ?? item.id;
      if (!byKey.has(k)) byKey.set(k, item);
    }

    // 2. Backfill from any career.matchRecords against this rival (for saves created prior to Rivalry Tracker)
    for (const rec of career.matchRecords) {
      const involvesBoth =
        (rec.homeClubId === userId && rec.awayClubId === meta.rivalClubId) ||
        (rec.awayClubId === userId && rec.homeClubId === meta.rivalClubId);
      if (!involvesBoth) continue;
      if (!byKey.has(rec.id)) {
        byKey.set(rec.id, evaluateMatchRivalryDrama(rec, career));
      }
    }

    // 3. Backfill from played league fixtures without a retained MatchRecord
    for (const fix of career.fixtures) {
      if (!fix.played) continue;
      const involvesBoth =
        (fix.homeClubId === userId && fix.awayClubId === meta.rivalClubId) ||
        (fix.awayClubId === userId && fix.homeClubId === meta.rivalClubId);
      if (!involvesBoth) continue;
      const recKey = fix.matchRecordId ?? `fix_${fix.id}`;
      if (byKey.has(recKey)) continue;
      const alreadySameDate = Array.from(byKey.values()).some(
        (m) => !m.isPreCareerArchive && m.date === fix.date,
      );
      if (alreadySameDate) continue;

      const leagueLabel = fix.worldLeagueId
        ? getLeagueMeta(fix.worldLeagueId)?.shortName ?? 'League'
        : fix.tier === 'LIGA_1'
        ? 'Liga 1'
        : 'Liga 2';

      byKey.set(recKey, {
        id: `riv_${fix.id}`,
        matchRecordId: fix.matchRecordId,
        season: fix.season,
        date: fix.date,
        competitionLabelId: leagueLabel,
        competitionLabelEn: leagueLabel,
        homeClubId: fix.homeClubId,
        awayClubId: fix.awayClubId,
        homeGoals: fix.homeGoals,
        awayGoals: fix.awayGoals,
        heatDelta: 3,
        controversialRedCard: false,
        redCardCount: 0,
        lateEqualizer: false,
        lateWinner: false,
        varControversy: false,
        dramaSummaryId: 'Pertemuan liga resmi musim berjalan',
        dramaSummaryEn: 'Official league meeting this season',
        isPreCareerArchive: false,
      });
    }

    const careerEntries = Array.from(byKey.values()).sort((a, b) =>
      b.date.localeCompare(a.date),
    );
    const archiveEntries = buildPreCareerArchive(userClub, rivalClub, meta);
    const allMatches = [...careerEntries, ...archiveEntries];

    // 4. Aggregate Head-to-Head stats & Heat Score
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let goalsFor = 0;
    let goalsAgainst = 0;
    let controversialRedCardsTotal = 0;
    let lateEqualizersTotal = 0;
    let varControversiesTotal = 0;

    let archiveHeatSum = 0;
    let careerHeatSum = 0;

    for (const m of allMatches) {
      const userIsHome = m.homeClubId === userId;
      const gf = userIsHome ? m.homeGoals : m.awayGoals;
      const ga = userIsHome ? m.awayGoals : m.homeGoals;
      goalsFor += gf;
      goalsAgainst += ga;
      if (gf > ga) wins += 1;
      else if (gf < ga) losses += 1;
      else draws += 1;

      if (m.controversialRedCard) controversialRedCardsTotal += Math.max(1, m.redCardCount);
      if (m.lateEqualizer) lateEqualizersTotal += 1;
      if (m.varControversy) varControversiesTotal += 1;

      if (m.isPreCareerArchive) archiveHeatSum += m.heatDelta;
      else careerHeatSum += m.heatDelta;
    }

    // Archive contributes tempered residual tension (max +12); career flashpoints directly surge Heat Score up to 100
    const heatScore = clamp(
      Math.round(meta.baseHeat + Math.min(12, Math.round(archiveHeatSum * 0.45)) + careerHeatSum),
      15,
      100,
    );

    // 5. Find next scheduled meeting in fixtures or cups
    let nextMeeting: RivalryProfile['nextMeeting'];
    const upcomingLeague = career.fixtures
      .filter(
        (f) =>
          !f.played &&
          ((f.homeClubId === userId && f.awayClubId === meta.rivalClubId) ||
            (f.awayClubId === userId && f.homeClubId === meta.rivalClubId)),
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0];

    if (upcomingLeague) {
      const lbl = upcomingLeague.worldLeagueId
        ? getLeagueMeta(upcomingLeague.worldLeagueId)?.shortName ?? 'League'
        : upcomingLeague.tier === 'LIGA_1'
        ? 'Liga 1'
        : 'Liga 2';
      nextMeeting = {
        date: upcomingLeague.date,
        isHome: upcomingLeague.homeClubId === userId,
        competitionLabelId: lbl,
        competitionLabelEn: lbl,
      };
    }

    if (career.cups) {
      for (const cup of Object.values(career.cups)) {
        const upcomingCup = cup.matches
          .filter(
            (m) =>
              !m.played &&
              ((m.homeClubId === userId && m.awayClubId === meta.rivalClubId) ||
                (m.awayClubId === userId && m.homeClubId === meta.rivalClubId)),
          )
          .sort((a, b) => a.date.localeCompare(b.date))[0];
        if (upcomingCup && (!nextMeeting || upcomingCup.date < nextMeeting.date)) {
          nextMeeting = {
            date: upcomingCup.date,
            isHome: upcomingCup.homeClubId === userId,
            competitionLabelId: getCupDisplayName(cup.id, 'id', career),
            competitionLabelEn: getCupDisplayName(cup.id, 'en', career),
          };
        }
      }
    }

    const atm = computeMatchAtmosphere(heatScore, allMatches.length);

    profiles.push({
      rivalClubId: meta.rivalClubId,
      derbyNameId: meta.derbyNameId,
      derbyNameEn: meta.derbyNameEn,
      regionLabelId: meta.regionLabelId,
      regionLabelEn: meta.regionLabelEn,
      tier: meta.tier,
      baseHeat: meta.baseHeat,
      heatScore,
      heatLevel: classifyHeatLevel(heatScore),
      atmosphereScore: atm.atmosphereScore,
      atmosphereLevel: atm.atmosphereLevel,
      historyAtmosphereBonus: atm.historyAtmosphereBonus,
      homeMoraleBonus: atm.homeMoraleBonus,
      isHighHeatDerby: atm.isHighHeatDerby,
      lastMatchHeatDelta: careerEntries[0]?.heatDelta ?? 0,
      played: allMatches.length,
      wins,
      draws,
      losses,
      goalsFor,
      goalsAgainst,
      careerMatchesCount: careerEntries.length,
      controversialRedCardsTotal,
      lateEqualizersTotal,
      varControversiesTotal,
      nextMeeting,
      matches: allMatches,
    });
  }

  return profiles.sort(
    (a, b) => b.heatScore - a.heatScore || b.careerMatchesCount - a.careerMatchesCount,
  );
}

/**
 * Looks up whether a match between homeClubId and awayClubId is one of the user club's tracked rivalries,
 * returning its live Match Atmosphere & Home Morale Bonus for Matchday & Pre-Match Briefing integration.
 */
export function getMatchDerbyAtmosphere(
  career: CareerState,
  homeClubId: string,
  awayClubId: string,
): RivalryProfile | null {
  const userId = career.userClubId;
  if (homeClubId !== userId && awayClubId !== userId) return null;
  const oppId = homeClubId === userId ? awayClubId : homeClubId;
  const profiles = getUserRivalryProfiles(career);
  return profiles.find((p) => p.rivalClubId === oppId) ?? null;
}
