import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Trash2,
  Play,
  Search,
  Building2,
  Shield,
  UserCheck,
  ChevronRight,
  ChevronLeft,
  Compass,
  Award,
  Globe2,
  Check,
  Gauge,
  Layers,
  Database,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import {
  ALL_GLOBAL_CLUBS,
  CLUB_DNA_META,
  DEFAULT_ACTIVE_NATIONS,
  FM_NATION_PRESETS,
  GLOBAL_NATIONS,
  GlobalClubSeed,
  estimateWorldLoad,
  getLeagueMeta,
  getNationById,
} from '../data/globalLeagues';
import {
  CareerState,
  CoachPortraitId,
  Confederation,
  DisplayCurrency,
  Language,
  ManagerBackgroundId,
  ManagerLeadershipStyle,
  ManagerProfile,
  NationId,
  PhilosophyCategory,
} from '../types/game';
import {
  CURRENCY_META,
  eurToBase,
  formatMoney,
  TIER_LABELS,
} from '../i18n/translations';
import { CareerSlotMeta } from '../engine/seasonEngine';
import { ClubBadge } from './ClubBadge';
import { LeagueLogo, NationFlag } from './MediaVisuals';
import { useMedia } from '../context/MediaContext';
import {
  COACH_PORTRAITS,
  FM_ATMOSPHERE_BANNERS,
  LEADERSHIP_STYLES,
  MANAGER_BACKGROUNDS,
  PHILOSOPHY_BANNERS,
  getManagerBackgroundMeta,
} from '../data/visualAssets';
import {
  PHILOSOPHY_CATEGORIES,
  TACTICAL_PHILOSOPHIES,
  getPhilosophyById,
} from '../data/philosophies';
import {
  BUILT_IN_REAL_PACK_ID,
  getCachedBuiltInRealPlayersPack,
  loadBuiltInRealPlayersPack,
} from '../data/builtInRealPackMeta';
import { computeLeagueCoverageReport } from '../engine/realDatabaseEngine';
import { loadDatabasePack } from '../services/databasePackStore';
import type { DatabasePack, LeagueCoverageReport, NewCareerDatabaseMode } from '../types/database';
import type { DatabaseManagerTab } from './DatabaseManagerModal';

interface NewCareerViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  currency: DisplayCurrency;
  onChangeCurrency: (currency: DisplayCurrency) => void;
  savedCareers: CareerSlotMeta[];
  onStartNewCareer: (
    managerName: string,
    clubId: string,
    managerProfile: ManagerProfile,
    activeNations: NationId[],
    currency: DisplayCurrency,
    dbConfig?: { mode: NewCareerDatabaseMode; packId: string | null },
  ) => void;
  onLoadCareer: (careerId: string) => void;
  onDeleteCareer: (careerId: string) => void;
  onImportCareer: (career: CareerState) => void;
  onBackToTitle?: () => void;
  onOpenDatabaseManager?: (tab?: DatabaseManagerTab) => void;
}

const HERO_STADIUM_SRC = FM_ATMOSPHERE_BANNERS.careerTunnel;
const CURRENCIES: DisplayCurrency[] = ['EUR', 'GBP', 'USD', 'IDR'];

const GLOBAL_NATIONALITY_PRESETS = [
  'England',
  'Spain',
  'Italy',
  'Germany',
  'France',
  'Netherlands',
  'Portugal',
  'Japan',
  'South Korea',
  'Saudi Arabia',
  'Australia',
  'Indonesia',
  'Thailand',
  'Brazil',
  'Argentina',
  'Croatia',
];

function computeEstimatedClubBudgets(club: GlobalClubSeed): {
  transferBudgetBase: number;
  annualWageBase: number;
  balanceBase: number;
} {
  const leagueMeta = getLeagueMeta(club.worldLeagueId);
  const repRange = Math.max(1, leagueMeta.reputationCeiling - leagueMeta.reputationFloor);
  const repNorm = Math.max(0, Math.min(1, (club.reputation - leagueMeta.reputationFloor) / repRange));
  const repScale = 0.45 + Math.pow(repNorm, 1.55) * 2.15;
  const transferBudgetEur = Math.round(leagueMeta.baseBudgetEur * repScale);
  const annualWageEur = Math.round(leagueMeta.baseWageAnnualEur * repScale);
  const balanceEur = Math.round(transferBudgetEur * 2.2 + annualWageEur * 0.4);
  return {
    transferBudgetBase: eurToBase(transferBudgetEur),
    annualWageBase: eurToBase(annualWageEur),
    balanceBase: eurToBase(balanceEur),
  };
}

export const NewCareerView: React.FC<NewCareerViewProps> = ({
  lang,
  onChangeLang,
  currency,
  onChangeCurrency,
  savedCareers,
  onStartNewCareer,
  onLoadCareer,
  onDeleteCareer,
  onImportCareer,
  onBackToTitle,
  onOpenDatabaseManager,
}) => {
  const [setupStep, setSetupStep] = useState<'NATIONS' | 'CLUB' | 'MANAGER'>('NATIONS');

  // Step 1: FM Active Nations Database Selection
  const [activeNations, setActiveNations] = useState<NationId[]>(() => [...DEFAULT_ACTIVE_NATIONS]);

  // Step 2: Club Picker filters
  const [confFilter, setConfFilter] = useState<'ALL' | 'EUROPE' | 'ASIA' | 'AMERICAS'>('ALL');
  const [selectedNationId, setSelectedNationId] = useState<NationId>('ENG');
  const [selectedDivision, setSelectedDivision] = useState<1 | 2>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClubId, setSelectedClubId] = useState<string>('eng_ars');

  // Step 3: Manager Profile & Philosophy
  const [managerName, setManagerName] = useState('Alex Morgan');
  const [nationality, setNationality] = useState('England');
  const [portraitId, setPortraitId] = useState<CoachPortraitId>('tactician');
  const [background, setBackground] = useState<ManagerBackgroundId>('TacticalAnalyst');
  const [leadershipStyle, setLeadershipStyle] = useState<ManagerLeadershipStyle>('Tactician');
  const [startingPhilosophyId, setStartingPhilosophyId] = useState<string>('gegenpress');
  const [philCategoryFilter, setPhilCategoryFilter] = useState<'ALL' | PhilosophyCategory>('ALL');

  const [imgFailed, setImgFailed] = useState(false);
  const [bannerFailed, setBannerFailed] = useState<Record<string, boolean>>({});
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Mandatory Database Mode selection (never silently auto-chosen)
  const { packMetas, activePackId, coverage, selectActivePack } = useMedia();
  const [dbMode, setDbMode] = useState<NewCareerDatabaseMode>('UNSELECTED');
  const [selectedPackId, setSelectedPackId] = useState<string>(BUILT_IN_REAL_PACK_ID);
  const [selectedPackData, setSelectedPackData] = useState<DatabasePack | null>(() =>
    getCachedBuiltInRealPlayersPack(),
  );
  const [coverageWarningAccepted, setCoverageWarningAccepted] = useState<boolean>(false);

  // Keep selectedPackId aligned when user saves/picks a pack inside DatabaseManagerModal
  useEffect(() => {
    if (activePackId && packMetas.some((m) => m.id === activePackId)) {
      setSelectedPackId(activePackId);
    }
  }, [activePackId, packMetas]);

  useEffect(() => {
    if (!selectedPackId) {
      setSelectedPackData(null);
      return;
    }
    if (selectedPackId === BUILT_IN_REAL_PACK_ID) {
      const cached = getCachedBuiltInRealPlayersPack();
      if (cached) {
        setSelectedPackData(cached);
        return;
      }
      let cancelled = false;
      void loadBuiltInRealPlayersPack()
        .then((pack) => {
          if (!cancelled) setSelectedPackData(pack);
        })
        .catch(() => {
          if (!cancelled) setSelectedPackData(null);
        });
      return () => {
        cancelled = true;
      };
    }
    let cancelled = false;
    void loadDatabasePack(selectedPackId).then((pack) => {
      if (!cancelled) setSelectedPackData(pack);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedPackId, packMetas]);

  const activeNationsKey = activeNations.join(',');
  useEffect(() => {
    setCoverageWarningAccepted(false);
  }, [activeNationsKey, selectedPackId, dbMode]);

  const coverageReport = useMemo(
    () => computeLeagueCoverageReport(activeNations, selectedPackData),
    [activeNations, selectedPackData],
  );
  const hasCoverageGap =
    coverageReport.missingLeagues.length > 0 || coverageReport.partialLeagues.length > 0;
  const canLaunchCareer =
    dbMode === 'GENERATOR' ||
    (dbMode === 'REAL_PLAYERS' && Boolean(selectedPackData) && (!hasCoverageGap || coverageWarningAccepted));

  const worldLoad = useMemo(() => estimateWorldLoad(activeNations), [activeNations]);

  const europeNations = useMemo(
    () => GLOBAL_NATIONS.filter((n) => n.confederation === 'EUROPE'),
    [],
  );
  const asiaNations = useMemo(
    () => GLOBAL_NATIONS.filter((n) => n.confederation === 'ASIA'),
    [],
  );
  const americasNations = useMemo(
    () =>
      GLOBAL_NATIONS.filter(
        (n) => n.confederation === 'SOUTH_AMERICA' || n.confederation === 'NORTH_AMERICA',
      ),
    [],
  );

  // Active nations filtered by confederation for Step 2
  const selectableNations = useMemo(() => {
    const activeSet = new Set(activeNations);
    return GLOBAL_NATIONS.filter((n) => {
      if (!activeSet.has(n.id)) return false;
      if (confFilter === 'ALL') return true;
      if (confFilter === 'AMERICAS') {
        return n.confederation === 'SOUTH_AMERICA' || n.confederation === 'NORTH_AMERICA';
      }
      return n.confederation === confFilter;
    });
  }, [activeNations, confFilter]);

  const effectiveNationId: NationId = useMemo(() => {
    if (selectableNations.some((n) => n.id === selectedNationId)) return selectedNationId;
    return selectableNations[0]?.id ?? activeNations[0] ?? 'ENG';
  }, [selectableNations, selectedNationId, activeNations]);

  const currentNationMeta = useMemo(() => getNationById(effectiveNationId), [effectiveNationId]);
  const currentLeagueMeta = useMemo(
    () => (selectedDivision === 1 ? currentNationMeta.tier1 : currentNationMeta.tier2),
    [currentNationMeta, selectedDivision],
  );

  const filteredClubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const activeSet = new Set(activeNations);
    if (q) {
      return ALL_GLOBAL_CLUBS.filter(
        (c) =>
          activeSet.has(c.nationId) &&
          (c.name.toLowerCase().includes(q) ||
            c.city.toLowerCase().includes(q) ||
            c.shortName.toLowerCase().includes(q)),
      ).slice(0, 60);
    }
    return ALL_GLOBAL_CLUBS.filter(
      (c) => c.nationId === effectiveNationId && c.division === selectedDivision,
    ).sort((a, b) => b.reputation - a.reputation);
  }, [activeNations, effectiveNationId, selectedDivision, searchQuery]);

  const selectedClub: GlobalClubSeed = useMemo(() => {
    const found = ALL_GLOBAL_CLUBS.find(
      (c) => c.id === selectedClubId && activeNations.includes(c.nationId),
    );
    return found ?? filteredClubs[0] ?? ALL_GLOBAL_CLUBS[0];
  }, [selectedClubId, activeNations, filteredClubs]);

  const selectedClubLeague = useMemo(
    () => getLeagueMeta(selectedClub.worldLeagueId),
    [selectedClub.worldLeagueId],
  );
  const selectedClubNation = useMemo(
    () => getNationById(selectedClub.nationId),
    [selectedClub.nationId],
  );
  const selectedClubBudgets = useMemo(
    () => computeEstimatedClubBudgets(selectedClub),
    [selectedClub],
  );
  const selectedClubDna = CLUB_DNA_META[selectedClub.clubDna];

  const selectedPhilosophy = useMemo(
    () => getPhilosophyById(startingPhilosophyId) ?? TACTICAL_PHILOSOPHIES[0],
    [startingPhilosophyId],
  );
  const filteredPhilosophies = useMemo(
    () =>
      TACTICAL_PHILOSOPHIES.filter((p) =>
        philCategoryFilter === 'ALL' ? true : p.category === philCategoryFilter,
      ),
    [philCategoryFilter],
  );
  const activeBgMeta = useMemo(() => getManagerBackgroundMeta(background), [background]);

  const toggleNation = (nationId: NationId) => {
    setActiveNations((prev) => {
      if (prev.includes(nationId)) {
        if (prev.length <= 1) return prev; // Keep at least 1 active nation
        return prev.filter((id) => id !== nationId);
      }
      return [...prev, nationId];
    });
  };

  const applyPreset = (nations: NationId[]) => {
    setActiveNations([...nations]);
    if (!nations.includes(selectedNationId)) {
      const nextNat = nations[0];
      setSelectedNationId(nextNat);
      const firstClub = ALL_GLOBAL_CLUBS.find((c) => c.nationId === nextNat && c.division === 1);
      if (firstClub) setSelectedClubId(firstClub.id);
    }
  };

  const handleSelectNationInClubStep = (nationId: NationId) => {
    setSelectedNationId(nationId);
    setSearchQuery('');
    const firstClub = ALL_GLOBAL_CLUBS.find(
      (c) => c.nationId === nationId && c.division === selectedDivision,
    );
    if (firstClub) setSelectedClubId(firstClub.id);
  };

  const handleSwitchDivision = (div: 1 | 2) => {
    setSelectedDivision(div);
    const firstClub = ALL_GLOBAL_CLUBS.find(
      (c) => c.nationId === effectiveNationId && c.division === div,
    );
    if (firstClub) setSelectedClubId(firstClub.id);
  };

  const handleSelectBackground = (bgId: ManagerBackgroundId) => {
    setBackground(bgId);
    const meta = getManagerBackgroundMeta(bgId);
    setPortraitId(meta.defaultPortrait);
  };

  const handleLaunchCareer = () => {
    if (!canLaunchCareer) return;
    const cleanName = managerName.trim() || 'Alex Morgan';
    const ensuredNations = activeNations.includes(selectedClub.nationId)
      ? activeNations
      : [...activeNations, selectedClub.nationId];
    const profile: ManagerProfile = {
      name: cleanName,
      nationality: nationality.trim() || 'England',
      portraitId,
      background,
      startingPhilosophyId: selectedPhilosophy.id,
      leadershipStyle,
    };
    onStartNewCareer(cleanName, selectedClub.id, profile, ensuredNations, currency, {
      mode: dbMode,
      packId: dbMode === 'REAL_PLAYERS' ? selectedPackId : null,
    });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as CareerState;
        if (!parsed.clubs || !parsed.players || !parsed.userClubId) {
          throw new Error('Invalid career file');
        }
        onImportCareer(parsed);
      } catch {
        setImportError(
          lang === 'id'
            ? 'File JSON karier tidak valid atau rusak.'
            : 'Invalid or corrupted career JSON file.',
        );
      }
    };
    reader.readAsText(file);
  };

  const activeBannerSrc = PHILOSOPHY_BANNERS[selectedPhilosophy.category];

  return (
    <div className="flex min-h-screen w-full max-w-[100vw] flex-col overflow-x-hidden bg-[#070D1A] text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 shrink-0 border-b border-slate-800/80 bg-[#070D1A]/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-[52px] max-w-[1440px] items-center justify-between gap-1 px-3 sm:gap-3 sm:px-5">
          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            {onBackToTitle && (
              <button
                onClick={onBackToTitle}
                className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white whitespace-nowrap"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {lang === 'id' ? 'Layar Awal' : 'Title'}
              </button>
            )}
            <div className="font-display text-base font-extrabold tracking-tight text-slate-100 whitespace-nowrap">
              Global Touchline
            </div>
          </div>

          <div className="hidden items-center gap-2.5 font-mono text-xs text-slate-400 md:flex tabular-nums">
            <span>{worldLoad.nationCount} {lang === 'id' ? 'Negara Aktif' : 'Active Nations'}</span>
            <span aria-hidden="true">·</span>
            <span>{worldLoad.leagueCount} {lang === 'id' ? 'Liga' : 'Leagues'}</span>
            <span aria-hidden="true">·</span>
            <span>{worldLoad.clubCount} {lang === 'id' ? 'Klub' : 'Clubs'}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden items-center rounded-lg border border-slate-800 bg-[#0E172A] p-0.5 text-xs sm:flex">
              {CURRENCIES.map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => onChangeCurrency(cur)}
                  className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    currency === cur
                      ? 'bg-[#152238] text-[#10B981]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {CURRENCY_META[cur].symbol}
                </button>
              ))}
            </div>

            <div className="flex items-center rounded-lg border border-slate-800 bg-[#0E172A] p-0.5 text-xs">
              <button
                onClick={() => onChangeLang('id')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  lang === 'id' ? 'bg-[#152238] text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                ID
              </button>
              <button
                onClick={() => onChangeLang('en')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  lang === 'en' ? 'bg-[#152238] text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                EN
              </button>
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-800 bg-[#0E172A] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{lang === 'id' ? 'Impor Save' : 'Import Save'}</span>
            </button>
            <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImportFile} />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full min-w-0 max-w-[1440px] flex-1 flex-col gap-4 px-3 py-4 sm:px-5 sm:py-5">
        {/* Stadium Banner + 3-Step FM Wizard Switcher */}
        <section className="relative shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A]">
          <div className="relative w-full">
            {!imgFailed ? (
              <img
                src={HERO_STADIUM_SRC}
                alt="Global Football Stadium"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
            ) : (
              <div className="absolute inset-0 h-full w-full bg-gradient-to-br from-[#0E172A] via-[#13294B] to-[#064E3B]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#070D1A]/95 via-[#070D1A]/82 to-[#070D1A]/45" />
            <div className="relative z-10 flex flex-col justify-between gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5 sm:py-4">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#38BDF8]">
                  {lang === 'id'
                    ? '18 Negara · 36 Liga 2 Kasta Autentik · 100% Generator Pemain Prosedural · Akademi U-19 Aktif'
                    : '18 Nations · 36 Authentic 2-Tier Leagues · 100% Procedural Players · Living U-19 Academy'}
                </p>
                <h1 className="truncate font-display text-sm font-bold tracking-tight text-white lg:text-xl">
                  {setupStep === 'NATIONS'
                    ? lang === 'id'
                      ? 'Langkah 1: Pilih Negara & Liga Aktif Dunia'
                      : 'Step 1: Select Active World Nations & Leagues'
                    : setupStep === 'CLUB'
                    ? lang === 'id'
                      ? 'Langkah 2: Pilih Klub Eropa atau Asia'
                      : 'Step 2: Choose Your European or Asian Club'
                    : lang === 'id'
                    ? 'Langkah 3: Profil Manajer, Mata Uang & Filosofi'
                    : 'Step 3: Manager Profile, Currency & Philosophy'}
                </h1>
              </div>

              {/* Clean 3-Step Switcher */}
              <div className="flex w-full max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-lg border border-slate-700/80 bg-[#070D1A]/90 p-1 sm:w-auto">
                <button
                  type="button"
                  onClick={() => setSetupStep('NATIONS')}
                  className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    setupStep === 'NATIONS'
                      ? 'bg-[#152238] text-[#10B981]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="font-mono text-[10px]">1</span>
                  {lang === 'id' ? 'Liga Aktif' : 'Active Leagues'}
                </button>
                <button
                  type="button"
                  onClick={() => setSetupStep('CLUB')}
                  className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    setupStep === 'CLUB'
                      ? 'bg-[#152238] text-[#10B981]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="font-mono text-[10px]">2</span>
                  {lang === 'id' ? 'Pilih Klub' : 'Choose Club'}
                </button>
                <button
                  type="button"
                  onClick={() => setSetupStep('MANAGER')}
                  className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    setupStep === 'MANAGER'
                      ? 'bg-[#152238] text-[#38BDF8]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="font-mono text-[10px]">3</span>
                  {lang === 'id' ? 'Manajer & Filosofi' : 'Manager & Tactics'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {importError && (
          <div className="shrink-0 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs text-red-300">
            {importError}
          </div>
        )}

        {/* Saved Careers Strip */}
        {savedCareers.length > 0 && (
          <section className="shrink-0">
            <div className="flex items-center gap-2.5 overflow-x-auto pb-0.5">
              <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {lang === 'id' ? 'Save Tersimpan:' : 'Saved:'}
              </span>
              {savedCareers.map((slot) => (
                <div
                  key={slot.id}
                  className="flex shrink-0 items-center gap-2.5 rounded-lg border border-slate-800 bg-[#0E172A] px-3 py-1.5"
                >
                  <div className="text-xs">
                    <span className="font-display font-semibold text-slate-100">{slot.clubName}</span>
                    <span className="ml-2 font-mono text-[11px] text-slate-400 tabular-nums">
                      {TIER_LABELS[slot.tier]?.short ?? 'Div 1'} · S{slot.season} W{slot.week}
                    </span>
                  </div>
                  <button
                    onClick={() => onLoadCareer(slot.id)}
                    className="rounded bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                  >
                    {lang === 'id' ? 'Muat' : 'Load'}
                  </button>
                  <button
                    onClick={() => onDeleteCareer(slot.id)}
                    aria-label="Delete save"
                    className="rounded border border-slate-700 p-1 text-slate-400 hover:border-red-500/50 hover:text-red-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* STEP 1: FM ACTIVE NATIONS & LEAGUES SELECTOR */}
        {setupStep === 'NATIONS' && (
          <section className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Cols: Presets + Europe (7) & Asia (11) Checklists */}
            <div className="flex min-w-0 flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-8">
              {/* Quick Presets */}
              <div className="shrink-0 border-b border-slate-800 pb-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {lang === 'id' ? 'Preset Cepat Football Manager' : 'Quick Database Presets'}
                  </span>
                  <span className="font-mono text-[11px] text-[#38BDF8] tabular-nums">
                    {activeNations.length} / {GLOBAL_NATIONS.length} {lang === 'id' ? 'Negara' : 'Nations'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                  {FM_NATION_PRESETS.map((preset) => {
                    const isMatch =
                      preset.nations.length === activeNations.length &&
                      preset.nations.every((n) => activeNations.includes(n));
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset.nations)}
                        className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isMatch
                            ? 'border-[#10B981] bg-[#152238] text-[#10B981]'
                            : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700 hover:text-white'
                        }`}
                      >
                        {lang === 'id' ? preset.nameId : preset.nameEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Nations Grid */}
              <div className="mt-3 space-y-5">
                {/* Europe (7 Nations / 14 Leagues) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                      <Globe2 className="h-3.5 w-3.5" />
                      {lang === 'id' ? 'Eropa — 7 Negara (14 Liga 2 Kasta)' : 'Europe — 7 Nations (14 Two-Tier Leagues)'}
                    </h2>
                    <span className="text-[11px] text-slate-500">UCL · UEL</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {europeNations.map((nation) => {
                      const checked = activeNations.includes(nation.id);
                      return (
                        <button
                          key={nation.id}
                          type="button"
                          onClick={() => toggleNation(nation.id)}
                          className={`flex items-start justify-between gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                            checked
                              ? 'border-[#10B981] bg-[#152238]'
                              : 'border-slate-800/90 bg-[#0A1222] hover:border-slate-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] font-bold text-[#38BDF8]">
                                {nation.flagCode}
                              </span>
                              <span className="truncate font-display text-xs font-bold text-white">
                                {lang === 'id' ? nation.nameId : nation.nameEn}
                              </span>
                            </div>
                            <div className="mt-1 truncate text-[11px] text-slate-300">
                              {nation.tier1.shortName} ({nation.tier1.teamCount}) · {nation.tier2.shortName} ({nation.tier2.teamCount})
                            </div>
                            <div className="mt-0.5 truncate text-[10px] text-slate-500">
                              {lang === 'id' ? nation.domesticCupNameId : nation.domesticCupNameEn} ·{' '}
                              {lang === 'id' ? nation.youthLeagueNameId : nation.youthLeagueNameEn}
                            </div>
                          </div>
                          <div
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-[#10B981] bg-[#10B981] text-[#052016]'
                                : 'border-slate-700 bg-[#070D1A] text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Asia (11 Nations / 22 Leagues) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-amber-400">
                      <Globe2 className="h-3.5 w-3.5" />
                      {lang === 'id' ? 'Asia — 11 Negara (22 Liga 2 Kasta)' : 'Asia — 11 Nations (22 Two-Tier Leagues)'}
                    </h2>
                    <span className="text-[11px] text-slate-500">ACL Elite · ACL Two</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {asiaNations.map((nation) => {
                      const checked = activeNations.includes(nation.id);
                      return (
                        <button
                          key={nation.id}
                          type="button"
                          onClick={() => toggleNation(nation.id)}
                          className={`flex items-start justify-between gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                            checked
                              ? 'border-[#10B981] bg-[#152238]'
                              : 'border-slate-800/90 bg-[#0A1222] hover:border-slate-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] font-bold text-amber-400">
                                {nation.flagCode}
                              </span>
                              <span className="truncate font-display text-xs font-bold text-white">
                                {lang === 'id' ? nation.nameId : nation.nameEn}
                              </span>
                            </div>
                            <div className="mt-1 truncate text-[11px] text-slate-300">
                              {nation.tier1.shortName} ({nation.tier1.teamCount}) · {nation.tier2.shortName} ({nation.tier2.teamCount})
                            </div>
                            <div className="mt-0.5 truncate text-[10px] text-slate-500">
                              {lang === 'id' ? nation.domesticCupNameId : nation.domesticCupNameEn} ·{' '}
                              {lang === 'id' ? nation.youthLeagueNameId : nation.youthLeagueNameEn}
                            </div>
                          </div>
                          <div
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-[#10B981] bg-[#10B981] text-[#052016]'
                                : 'border-slate-700 bg-[#070D1A] text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Americas (2 Nations / 4 Leagues: Brazil & USA/MLS) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-emerald-400">
                      <Globe2 className="h-3.5 w-3.5" />
                      {lang === 'id' ? 'Amerika — 2 Negara (Brasileirão & MLS)' : 'Americas — 2 Nations (Brasileirão & MLS)'}
                    </h2>
                    <span className="text-[11px] text-slate-500">CONMEBOL · CONCACAF</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {americasNations.map((nation) => {
                      const checked = activeNations.includes(nation.id);
                      return (
                        <button
                          key={nation.id}
                          type="button"
                          onClick={() => toggleNation(nation.id)}
                          className={`flex items-start justify-between gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                            checked
                              ? 'border-[#10B981] bg-[#152238]'
                              : 'border-slate-800/90 bg-[#0A1222] hover:border-slate-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] font-bold text-emerald-400">
                                {nation.flagCode}
                              </span>
                              <span className="truncate font-display text-xs font-bold text-white">
                                {lang === 'id' ? nation.nameId : nation.nameEn}
                              </span>
                            </div>
                            <div className="mt-1 truncate text-[11px] text-slate-300">
                              {nation.tier1.shortName} ({nation.tier1.teamCount}) · {nation.tier2.shortName} ({nation.tier2.teamCount})
                            </div>
                            <div className="mt-0.5 truncate text-[10px] text-slate-500">
                              {lang === 'id' ? nation.domesticCupNameId : nation.domesticCupNameEn} ·{' '}
                              {lang === 'id' ? nation.youthLeagueNameId : nation.youthLeagueNameEn}
                            </div>
                          </div>
                          <div
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-[#10B981] bg-[#10B981] text-[#052016]'
                                : 'border-slate-700 bg-[#070D1A] text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Right 4 Cols: Live World Load & Performance Summary */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-4 lg:sticky lg:top-16 lg:self-start">
              <div className="space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2 text-[#10B981]">
                    <Gauge className="h-4 w-4" />
                    <h2 className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? 'Ringkasan Database Dunia' : 'World Database Summary'}
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {lang === 'id'
                      ? 'Setiap negara aktif menjalankan simulasi penuh Divisi 1 + Divisi 2 (promosi & degradasi nyata), Piala Domestik, serta Liga Akademi U-19.'
                      : 'Every active nation runs full Division 1 + Division 2 simulation (real promotion & relegation), Domestic Cup, and U-19 Academy League.'}
                  </p>
                </div>

                {/* Numeric KPI Grid */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="text-[11px] text-slate-400">
                      {lang === 'id' ? 'Negara Aktif' : 'Active Nations'}
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                      {worldLoad.nationCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="text-[11px] text-slate-400">
                      {lang === 'id' ? 'Liga 2 Kasta' : '2-Tier Leagues'}
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold text-[#10B981] tabular-nums">
                      {worldLoad.leagueCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="text-[11px] text-slate-400">
                      {lang === 'id' ? 'Total Klub Aktif' : 'Simulated Clubs'}
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold text-[#38BDF8] tabular-nums">
                      {worldLoad.clubCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                    <div className="text-[11px] text-slate-400">
                      {lang === 'id' ? 'Est. Pemain Prosedural' : 'Est. Procedural Players'}
                    </div>
                    <div className="mt-1 font-mono text-xl font-bold text-amber-400 tabular-nums">
                      {worldLoad.estimatedPlayers.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Simulation Speed Meter */}
                <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      {lang === 'id' ? 'Kecepatan Simulasi' : 'Simulation Speed'}
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        worldLoad.speedStars >= 4
                          ? 'text-[#10B981]'
                          : worldLoad.speedStars === 3
                          ? 'text-[#38BDF8]'
                          : 'text-amber-400'
                      }`}
                    >
                      {lang === 'id' ? worldLoad.speedLabelId : worldLoad.speedLabelEn} ({worldLoad.speedStars}/5)
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <div
                        key={star}
                        className={`h-1.5 rounded-full ${
                          star <= worldLoad.speedStars
                            ? worldLoad.speedStars >= 4
                              ? 'bg-[#10B981]'
                              : worldLoad.speedStars === 3
                              ? 'bg-[#38BDF8]'
                              : 'bg-amber-400'
                            : 'bg-slate-800'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                    {lang === 'id'
                      ? 'Negara non-aktif tetap menyumbang 2 wakil top ke UCL/UEL/ACL & Club World Cup sehingga turnamen kontinental selalu autentik.'
                      : 'Inactive nations still enter top representatives into UCL/UEL/ACL & Club World Cup so continental tournaments stay authentic.'}
                  </p>
                </div>

                {/* Currency Quick Picker */}
                <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      {lang === 'id' ? 'Mata Uang Tampilan' : 'Display Currency'}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#10B981]">
                      {CURRENCY_META[currency].label}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CURRENCIES.map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => onChangeCurrency(cur)}
                        className={`rounded-md border py-1.5 font-mono text-xs font-bold transition-colors ${
                          currency === cur
                            ? 'border-[#10B981] bg-[#152238] text-[#10B981]'
                            : 'border-slate-800 bg-[#070D1A] text-slate-400 hover:text-white'
                        }`}
                      >
                        {CURRENCY_META[cur].symbol} {cur}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => {
                    if (!activeNations.includes(selectedNationId)) {
                      const firstNat = activeNations[0];
                      setSelectedNationId(firstNat);
                      const firstClub = ALL_GLOBAL_CLUBS.find(
                        (c) => c.nationId === firstNat && c.division === 1,
                      );
                      if (firstClub) setSelectedClubId(firstClub.id);
                    }
                    setSetupStep('CLUB');
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 py-3 font-display text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399]"
                >
                  {lang === 'id' ? 'Lanjut: Pilih Klub dari Negara Aktif' : 'Next: Pick Club from Active Nations'}
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* STEP 2: CLUB SELECTOR ACROSS ACTIVE NATIONS & 2 TIERS */}
        {setupStep === 'CLUB' && (
          <section className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Cols: Confederation -> Nation -> Division -> Clubs */}
            <div className="flex min-w-0 flex-col rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-8">
              {/* Top Filter Row */}
              <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-1 rounded-lg bg-[#070D1A] p-1">
                  {(['ALL', 'EUROPE', 'ASIA', 'AMERICAS'] as const).map((cf) => (
                    <button
                      key={cf}
                      type="button"
                      onClick={() => setConfFilter(cf)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        confFilter === cf
                          ? 'bg-[#152238] text-[#38BDF8]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cf === 'ALL'
                        ? lang === 'id'
                          ? 'Semua'
                          : 'All'
                        : cf === 'EUROPE'
                        ? lang === 'id'
                          ? 'Eropa'
                          : 'Europe'
                        : cf === 'AMERICAS'
                        ? lang === 'id'
                          ? 'Amerika'
                          : 'Americas'
                        : 'Asia'}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={lang === 'id' ? 'Cari klub atau kota global...' : 'Search global club or city...'}
                    className="w-full rounded-lg border border-slate-800 bg-[#070D1A] py-1.5 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* Active Nations Horizontal Strip */}
              <div className="mt-2.5 flex shrink-0 items-center gap-1.5 overflow-x-auto pb-1">
                {selectableNations.map((nat) => {
                  const active = nat.id === effectiveNationId && !searchQuery.trim();
                  return (
                    <button
                      key={nat.id}
                      type="button"
                      onClick={() => handleSelectNationInClubStep(nat.id)}
                      className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'border-[#10B981] bg-[#152238] text-white'
                          : 'border-slate-800 bg-[#0A1222] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <span className="font-mono text-[10px] text-[#38BDF8]">{nat.flagCode}</span>
                      <span>{lang === 'id' ? nat.nameId : nat.nameEn}</span>
                    </button>
                  );
                })}
              </div>

              {/* Division 1 / Division 2 Switcher + Authentic League Format Strip */}
              {!searchQuery.trim() && (
                <div className="mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0A1222] px-3 py-2">
                  <div className="flex items-center gap-1 rounded-md bg-[#070D1A] p-0.5">
                    <button
                      type="button"
                      onClick={() => handleSwitchDivision(1)}
                      className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selectedDivision === 1
                          ? 'bg-[#152238] text-[#10B981]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {currentNationMeta.tier1.name}{' '}
                      <span className="font-mono text-[10px] opacity-75">({currentNationMeta.tier1.teamCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchDivision(2)}
                      className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selectedDivision === 2
                          ? 'bg-[#152238] text-amber-400'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {currentNationMeta.tier2.name}{' '}
                      <span className="font-mono text-[10px] opacity-75">({currentNationMeta.tier2.teamCount})</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400 tabular-nums">
                    <Layers className="h-3.5 w-3.5 text-[#38BDF8]" />
                    {currentLeagueMeta.division === 1 ? (
                      <span>
                        {currentLeagueMeta.directRelegation} {lang === 'id' ? 'Degradasi' : 'Relegated'}
                        {currentLeagueMeta.relegationPlayoff > 0
                          ? ` + ${currentLeagueMeta.relegationPlayoff} PO`
                          : ''}
                      </span>
                    ) : (
                      <span>
                        {currentLeagueMeta.directPromotion} {lang === 'id' ? 'Promosi' : 'Promoted'}
                        {currentLeagueMeta.promotionPlayoff > 0
                          ? ` + ${currentLeagueMeta.promotionPlayoff} PO`
                          : ''}
                        {currentLeagueMeta.hasGroups ? ' · West/East' : ''}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Club Grid */}
              <div className="mt-3 grid grid-cols-1 content-start gap-2 sm:grid-cols-2 lg:max-h-[580px] lg:overflow-y-auto lg:pr-1">
                {filteredClubs.map((club) => {
                  const active = club.id === selectedClub.id;
                  const est = computeEstimatedClubBudgets(club);
                  const dna = CLUB_DNA_META[club.clubDna];
                  return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => setSelectedClubId(club.id)}
                      className={`flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-[#10B981] bg-[#152238]'
                          : 'border-slate-800/80 bg-[#0A1222] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ClubBadge
                          shortName={club.shortName}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          size={32}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-display text-xs font-semibold text-slate-100">
                            {club.name}
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {club.city} · {lang === 'id' ? dna.id : dna.en}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-[11px] font-semibold text-[#10B981] tabular-nums">
                          {formatMoney(est.transferBudgetBase, lang, currency)}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                          Rep {club.reputation}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right 4 Cols: Selected Club Dossier */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-4 lg:sticky lg:top-16 lg:self-start">
              <div>
                <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
                  <ClubBadge
                    shortName={selectedClub.shortName}
                    primaryColor={selectedClub.primaryColor}
                    secondaryColor={selectedClub.secondaryColor}
                    size={44}
                  />
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-base font-bold text-white">
                      {selectedClub.name}
                    </h2>
                    <p className="truncate text-xs text-slate-400">
                      {selectedClubNation.flagCode} · {selectedClubLeague.name}
                    </p>
                  </div>
                </div>

                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <Building2 className="h-3.5 w-3.5" />
                      {lang === 'id' ? 'Stadion' : 'Stadium'}
                    </span>
                    <span className="truncate pl-2 font-medium text-slate-200">
                      {selectedClub.stadium}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                    <span className="text-slate-400">Club DNA</span>
                    <span className="font-semibold text-[#38BDF8]">
                      {lang === 'id' ? selectedClubDna.id : selectedClubDna.en}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                    <span className="text-slate-400">{lang === 'id' ? 'Reputasi Global' : 'Global Reputation'}</span>
                    <span className="font-mono font-bold text-white tabular-nums">{selectedClub.reputation} / 100</span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                    <span className="text-slate-400">{lang === 'id' ? 'Kas Klub' : 'Club Balance'}</span>
                    <span className="font-mono font-semibold text-slate-100 tabular-nums">
                      {formatMoney(selectedClubBudgets.balanceBase, lang, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                    <span className="text-slate-400">{lang === 'id' ? 'Dana Transfer' : 'Transfer Budget'}</span>
                    <span className="font-mono font-semibold text-[#10B981] tabular-nums">
                      {formatMoney(selectedClubBudgets.transferBudgetBase, lang, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-800/60 pb-1.5">
                    <span className="text-slate-400">{lang === 'id' ? 'Anggaran Gaji / Thn' : 'Annual Wage Cap'}</span>
                    <span className="font-mono font-semibold text-slate-100 tabular-nums">
                      {formatMoney(selectedClubBudgets.annualWageBase, lang, currency)}
                    </span>
                  </div>
                  <div className="pt-1">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Shield className="h-3.5 w-3.5" />
                      {lang === 'id' ? 'Identitas Prosedural Skuad' : 'Procedural Squad Profile'}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                      {lang === 'id'
                        ? `Skuad 100% prosedural berkarakter ${selectedClubDna.id} (${selectedClubDna.descId}), lengkap dengan akademi ${selectedClubNation.youthLeagueNameId}.`
                        : `100% procedural roster shaped by ${selectedClubDna.en} (${selectedClubDna.descEn}), complete with a living ${selectedClubNation.youthLeagueNameEn} squad.`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSetupStep('NATIONS')}
                    className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#152238] px-3 py-2.5 text-xs font-semibold text-slate-200 hover:text-white whitespace-nowrap"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    {lang === 'id' ? 'Liga' : 'Leagues'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetupStep('MANAGER')}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#152238] px-4 py-2.5 font-display text-xs font-bold text-[#38BDF8] transition-colors hover:bg-[#1B2C47] whitespace-nowrap"
                  >
                    <UserCheck className="h-4 w-4" />
                    {lang === 'id' ? 'Atur Profil Manajer' : 'Manager Profile'}
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleLaunchCareer}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 py-2.5 font-display text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {lang === 'id'
                    ? `Mulai Cepat di ${selectedClub.name}`
                    : `Quick Start at ${selectedClub.name}`}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* STEP 3: MANAGER PROFILE, CURRENCY & PHILOSOPHY */}
        {setupStep === 'MANAGER' && (
          <section className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Cols: Manager Form */}
            <div className="flex min-w-0 flex-col gap-4 rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-8">
              <div className="border-b border-slate-800 pb-4">
                <h2 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? '1. Identitas Pelatih & Mata Uang' : '1. Manager Identity & Currency'}
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block text-xs font-medium text-slate-300">
                    {lang === 'id' ? 'Nama Manajer' : 'Manager Name'}
                    <input
                      type="text"
                      value={managerName}
                      onChange={(e) => setManagerName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-300">
                    {lang === 'id' ? 'Kebangsaan' : 'Nationality'}
                    <select
                      value={nationality}
                      onChange={(e) => setNationality(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                    >
                      {GLOBAL_NATIONALITY_PRESETS.map((nat) => (
                        <option key={nat} value={nat}>
                          {nat}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-300">
                    {lang === 'id' ? 'Mata Uang Utama' : 'Primary Currency'}
                    <select
                      value={currency}
                      onChange={(e) => onChangeCurrency(e.target.value as DisplayCurrency)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 font-mono text-xs text-[#10B981] focus:border-[#10B981] focus:outline-none"
                    >
                      {CURRENCIES.map((cur) => (
                        <option key={cur} value={cur}>
                          {CURRENCY_META[cur].symbol} — {CURRENCY_META[cur].label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Coach Portrait Selector (All 4 Studio Portraits) */}
                <div className="mt-3.5">
                  <div className="mb-1.5 text-xs font-medium text-slate-300">
                    {lang === 'id' ? 'Potret Manajer' : 'Manager Portrait'}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {COACH_PORTRAITS.map((p) => {
                      const active = portraitId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPortraitId(p.id)}
                          className={`group flex items-center gap-2.5 rounded-lg border p-2 text-left transition-colors ${
                            active
                              ? 'border-[#10B981] bg-[#152238]'
                              : 'border-slate-800 bg-[#0A1222] hover:border-slate-700'
                          }`}
                        >
                          <img
                            src={p.src}
                            alt={lang === 'id' ? p.labelId : p.labelEn}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-11 w-11 shrink-0 rounded-lg border border-slate-700/80 object-cover object-top"
                          />
                          <div className="min-w-0">
                            <div className="truncate font-display text-[11px] font-bold text-white">
                              {lang === 'id' ? p.labelId : p.labelEn}
                            </div>
                            <div className="line-clamp-2 text-[10px] leading-snug text-slate-400">
                              {lang === 'id' ? p.styleNoteId : p.styleNoteEn}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Background & Leadership Style */}
              <div className="border-b border-slate-800 pb-4">
                <h2 className="font-display text-sm font-bold text-white">
                  {lang === 'id'
                    ? '2. Latar Belakang Manajer (Bonus Nyata Gameplay)'
                    : '2. Manager Background (Real Gameplay Perks)'}
                </h2>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MANAGER_BACKGROUNDS.map((bg) => {
                    const active = background === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => handleSelectBackground(bg.id)}
                        className={`rounded-lg border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#10B981] bg-[#152238]'
                            : 'border-slate-800 bg-[#0A1222] hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-bold text-white">
                            {lang === 'id' ? bg.titleId : bg.titleEn}
                          </span>
                          {active && <Award className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />}
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-400">
                          {lang === 'id' ? bg.subtitleId : bg.subtitleEn}
                        </p>
                        <div className="mt-2 font-mono text-[10.5px] font-semibold text-[#10B981]">
                          {lang === 'id' ? bg.perkSummaryId : bg.perkSummaryEn}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3">
                  <div className="mb-1.5 text-xs font-medium text-slate-300">
                    {lang === 'id' ? 'Gaya Kepemimpinan' : 'Leadership Style'}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {LEADERSHIP_STYLES.map((style) => {
                      const active = leadershipStyle === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => setLeadershipStyle(style.id)}
                          className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#38BDF8] bg-[#152238] text-white'
                              : 'border-slate-800 bg-[#0A1222] text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="font-display text-[11px] font-bold">
                            {lang === 'id' ? style.labelId : style.labelEn}
                          </div>
                          <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-400">
                            {lang === 'id' ? style.descId : style.descEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Starting Philosophy Selector */}
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
                    <Compass className="h-4 w-4 text-[#38BDF8]" />
                    {lang === 'id' ? '3. Filosofi Permainan Awal' : '3. Starting Playing Philosophy'}
                  </h2>
                  <div className="flex w-full max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[#070D1A] p-1 sm:w-auto">
                    {PHILOSOPHY_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setPhilCategoryFilter(cat.id)}
                        className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          philCategoryFilter === cat.id
                            ? 'bg-[#152238] text-[#38BDF8]'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? cat.labelId : cat.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredPhilosophies.map((phil) => {
                    const active = startingPhilosophyId === phil.id;
                    return (
                      <button
                        key={phil.id}
                        type="button"
                        onClick={() => setStartingPhilosophyId(phil.id)}
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#10B981] bg-[#152238]'
                            : 'border-slate-800 bg-[#0A1222] hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-display text-xs font-bold text-white">
                              {lang === 'id' ? phil.nameId : phil.nameEn}
                            </div>
                            <div className="truncate text-[10px] text-slate-400">{phil.classicTerm}</div>
                          </div>
                          <span className="shrink-0 font-mono text-[10.5px] font-bold text-[#38BDF8]">
                            {phil.recommendedFormation}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[10.5px] leading-snug text-slate-400">
                          {lang === 'id' ? phil.taglineId : phil.taglineEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right 4 Cols: Summary + Launch */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-4 lg:col-span-4 lg:sticky lg:top-16 lg:self-start">
              <div className="space-y-3">
                <div className="relative h-28 overflow-hidden rounded-lg border border-slate-800 bg-[#070D1A]">
                  {!bannerFailed[selectedPhilosophy.category] ? (
                    <img
                      src={activeBannerSrc}
                      alt={lang === 'id' ? selectedPhilosophy.nameId : selectedPhilosophy.nameEn}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBannerFailed((prev) => ({ ...prev, [selectedPhilosophy.category]: true }))
                      }
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="h-full w-full bg-gradient-to-br from-[#0F1E36] via-[#13294B] to-[#064E3B]" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#070D1A] via-[#070D1A]/60 to-transparent" />
                  <div className="absolute right-3 bottom-2.5 left-3">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                      {selectedPhilosophy.classicTerm} · {selectedPhilosophy.recommendedFormation}
                    </div>
                    <div className="font-display text-sm font-bold text-white">
                      {lang === 'id' ? selectedPhilosophy.nameId : selectedPhilosophy.nameEn}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#10B981]/40 bg-[#152238] font-display text-sm font-extrabold tracking-wider text-[#10B981]">
                    {(managerName.trim() || 'AM')
                      .split(/\s+/)
                      .map((w) => w[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-base font-bold text-white">
                      {managerName.trim() || 'Alex Morgan'}
                    </div>
                    <div className="truncate text-xs text-slate-400">
                      {nationality} · {lang === 'id' ? activeBgMeta.titleId : activeBgMeta.titleEn}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#10B981]">
                      <ClubBadge
                        clubId={selectedClub.id}
                        clubName={selectedClub.name}
                        shortName={selectedClub.shortName}
                        primaryColor={selectedClub.primaryColor}
                        secondaryColor={selectedClub.secondaryColor}
                        size={18}
                      />
                      <NationFlag nationId={selectedClub.nationId} size={11} />
                      <span className="truncate">
                        {selectedClub.name} ({selectedClubLeague.shortName})
                      </span>
                      <LeagueLogo
                        leagueId={selectedClubLeague.id}
                        shortName={selectedClubLeague.shortName}
                        division={selectedClubLeague.division}
                        size={16}
                      />
                    </div>
                  </div>
                </div>

                <MandatoryDatabaseModeSelector
                  lang={lang}
                  dbMode={dbMode}
                  onChangeMode={setDbMode}
                  selectedPackId={selectedPackId}
                  onSelectPack={(id) => {
                    setSelectedPackId(id);
                    void selectActivePack(id);
                  }}
                  packMetas={packMetas}
                  coverage={coverage}
                  coverageReport={coverageReport}
                  warningAccepted={coverageWarningAccepted}
                  onToggleWarningAccepted={setCoverageWarningAccepted}
                  onOpenDatabaseManager={onOpenDatabaseManager}
                />

                <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{lang === 'id' ? 'Dunia Simulasi' : 'Simulated World'}</span>
                    <span className="font-mono font-semibold text-white tabular-nums">
                      {worldLoad.nationCount} {lang === 'id' ? 'Negara' : 'Nations'} · {worldLoad.leagueCount} {lang === 'id' ? 'Liga' : 'Leagues'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{lang === 'id' ? 'Mata Uang' : 'Currency'}</span>
                    <span className="font-mono font-semibold text-[#10B981]">
                      {CURRENCY_META[currency].symbol} {CURRENCY_META[currency].code}
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-xs font-semibold text-[#10B981]">
                    {lang === 'id' ? activeBgMeta.perkSummaryId : activeBgMeta.perkSummaryEn}
                  </div>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  {(
                    [
                      ['possession', lang === 'id' ? 'Penguasaan Bola' : 'Possession'],
                      ['pressing', lang === 'id' ? 'Tekanan (Pressing)' : 'Pressing'],
                      ['transition', lang === 'id' ? 'Kecepatan Transisi' : 'Transition Speed'],
                      ['solidity', lang === 'id' ? 'Kerapatan Pertahanan' : 'Defensive Solidity'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <div className="flex items-center justify-between text-slate-400">
                        <span>{label}</span>
                        <span className="font-mono font-semibold text-slate-200 tabular-nums">
                          {selectedPhilosophy.dna[key]}%
                        </span>
                      </div>
                      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[#070D1A]">
                        <div
                          className="h-full rounded-full bg-[#38BDF8]"
                          style={{ width: `${selectedPhilosophy.dna[key]}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {!canLaunchCareer && (
                <p className="mt-3 text-center text-[11px] font-medium text-[#FBBF24]">
                  {dbMode === 'UNSELECTED'
                    ? lang === 'id'
                      ? 'Pilih dulu mode Database Pemain (Pemain Asli atau Generator) untuk memulai.'
                      : 'Choose a Player Database mode (Real Players or Generator) to start.'
                    : lang === 'id'
                    ? 'Centang konfirmasi peringatan liga di atas untuk melanjutkan.'
                    : 'Tick the league coverage warning box above to continue.'}
                </p>
              )}

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSetupStep('CLUB')}
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#152238] px-3 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:text-white whitespace-nowrap"
                >
                  <ChevronLeft className="h-4 w-4" />
                  {lang === 'id' ? 'Ganti Klub' : 'Change Club'}
                </button>
                <button
                  type="button"
                  disabled={!canLaunchCareer}
                  onClick={handleLaunchCareer}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 py-2.5 font-display text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {lang === 'id'
                    ? `Mulai Karier di ${selectedClub.shortName}`
                    : `Start Career at ${selectedClub.shortName}`}
                </button>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

const MandatoryDatabaseModeSelector: React.FC<{
  lang: Language;
  dbMode: NewCareerDatabaseMode;
  onChangeMode: (mode: NewCareerDatabaseMode) => void;
  selectedPackId: string;
  onSelectPack: (packId: string) => void;
  packMetas: ReturnType<typeof useMedia>['packMetas'];
  coverage: ReturnType<typeof useMedia>['coverage'];
  coverageReport: LeagueCoverageReport;
  warningAccepted: boolean;
  onToggleWarningAccepted: (checked: boolean) => void;
  onOpenDatabaseManager?: (tab?: DatabaseManagerTab) => void;
}> = ({
  lang,
  dbMode,
  onChangeMode,
  selectedPackId,
  onSelectPack,
  packMetas,
  coverage,
  coverageReport,
  warningAccepted,
  onToggleWarningAccepted,
  onOpenDatabaseManager,
}) => {
  const activeMeta = packMetas.find((m) => m.id === selectedPackId);
  const gapLeagues = [...coverageReport.partialLeagues, ...coverageReport.missingLeagues];
  const hasGap = gapLeagues.length > 0;

  return (
    <div
      className={`rounded-lg border p-3 text-xs transition-colors ${
        dbMode === 'UNSELECTED'
          ? 'border-[#D97706]/60 bg-[#D97706]/8'
          : 'border-slate-800 bg-[#0A1222]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white">
          <Database className="h-3.5 w-3.5 text-[#10B981]" />
          {lang === 'id' ? 'Mode Database Pemain *' : 'Player Database Mode *'}
        </span>
        {onOpenDatabaseManager && (
          <button
            type="button"
            onClick={() => onOpenDatabaseManager('PATCH')}
            className="text-[11px] font-semibold text-[#38BDF8] hover:text-white"
          >
            {lang === 'id' ? 'Patch / Kelola →' : 'Patch / Manage →'}
          </button>
        )}
      </div>

      {/* Mandatory choice cards */}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChangeMode('REAL_PLAYERS')}
          className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors ${
            dbMode === 'REAL_PLAYERS'
              ? 'border-[#10B981] bg-[#10B981]/15 text-white'
              : 'border-slate-700 bg-[#070D1A] text-slate-300 hover:border-slate-500'
          }`}
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-bold">
            <Database className={`h-3 w-3 ${dbMode === 'REAL_PLAYERS' ? 'text-[#10B981]' : 'text-slate-400'}`} />
            {lang === 'id' ? 'Pemain Asli' : 'Real Players'}
          </span>
          <span className="mt-0.5 text-[10px] text-slate-400">
            {lang === 'id' ? 'Update 2026/27 + Pack' : '2026/27 Update + Packs'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('GENERATOR')}
          className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors ${
            dbMode === 'GENERATOR'
              ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-white'
              : 'border-slate-700 bg-[#070D1A] text-slate-300 hover:border-slate-500'
          }`}
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-bold">
            <Sparkles className={`h-3 w-3 ${dbMode === 'GENERATOR' ? 'text-[#38BDF8]' : 'text-slate-400'}`} />
            {lang === 'id' ? 'Generator' : 'Generator'}
          </span>
          <span className="mt-0.5 text-[10px] text-slate-400">
            {lang === 'id' ? 'Pemain fiksi seimbang' : 'Balanced fictional world'}
          </span>
        </button>
      </div>

      {/* Unselected prompt */}
      {dbMode === 'UNSELECTED' && (
        <div className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-snug text-[#FDE68A]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
          <span>
            {lang === 'id'
              ? 'Wajib pilih salah satu sebelum memulai karier baru.'
              : 'Required: pick one mode before launching a new career.'}
          </span>
        </div>
      )}

      {/* Generator active note */}
      {dbMode === 'GENERATOR' && (
        <div className="mt-2 flex items-start gap-1.5 rounded border border-[#38BDF8]/30 bg-[#38BDF8]/8 px-2.5 py-1.5 text-[10.5px] text-slate-200">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
          <span>
            {lang === 'id'
              ? 'Seluruh klub memakai skuad generator prosedural penuh. Paket pemain asli tidak diterapkan.'
              : 'All clubs use full procedural squads. Real-player packs are skipped.'}
          </span>
        </div>
      )}

      {/* Real players active details + coverage check */}
      {dbMode === 'REAL_PLAYERS' && (
        <div className="mt-2 space-y-2">
          <select
            value={selectedPackId}
            onChange={(e) => onSelectPack(e.target.value)}
            className="w-full rounded border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-[11px] text-white"
          >
            {packMetas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.playerCount})
              </option>
            ))}
          </select>

          {activeMeta && (
            <div className="space-y-1">
              <div className="font-mono text-[10px] tabular-nums text-slate-400">
                v{activeMeta.version} · {activeMeta.transferWindowLabel ?? activeMeta.updatedAt.slice(0, 10)} ·{' '}
                {coverage.players} {lang === 'id' ? 'foto' : 'photos'} · {coverage.clubs}{' '}
                {lang === 'id' ? 'logo' : 'logos'}
              </div>
              {(activeMeta.verifiedPlayerCount || activeMeta.freeAgentCount) && (
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tabular-nums">
                  {activeMeta.verifiedPlayerCount ? (
                    <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">
                      {activeMeta.verifiedPlayerCount.toLocaleString()}{' '}
                      {lang === 'id' ? 'terverifikasi' : 'verified'}
                      {activeMeta.fullHistoryCount
                        ? ` (${activeMeta.fullHistoryCount} ${lang === 'id' ? 'riwayat penuh' : 'full'})`
                        : ''}
                    </span>
                  ) : null}
                  {activeMeta.freeAgentCount ? (
                    <span className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-amber-300">
                      {activeMeta.freeAgentCount} {lang === 'id' ? 'bebas transfer asli' : 'real free agents'}
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {!hasGap ? (
            <div className="flex items-start gap-1.5 rounded border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-1.5 text-[10.5px] text-[#6EE7B7]">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {lang === 'id'
                  ? `Semua ${coverageReport.totalActiveLeagues} liga aktif sudah tercakup data pemain asli.`
                  : `All ${coverageReport.totalActiveLeagues} active leagues are covered by real-player data.`}
              </span>
            </div>
          ) : (
            <div className="space-y-2 rounded border border-[#D97706]/45 bg-[#D97706]/10 px-2.5 py-2 text-[10.5px]">
              <div className="flex items-start gap-1.5 text-[#FDE68A]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
                <div className="min-w-0">
                  <div className="font-bold">
                    {lang === 'id'
                      ? `${coverageReport.missingLeagues.length} liga kosong · ${coverageReport.partialLeagues.length} liga sebagian`
                      : `${coverageReport.missingLeagues.length} missing · ${coverageReport.partialLeagues.length} partial leagues`}
                  </div>
                  <div className="mt-0.5 max-h-14 overflow-y-auto text-[10px] leading-snug text-amber-200/85">
                    {gapLeagues.slice(0, 8).map((l) => `${l.leagueName} (${l.coveredClubs}/${l.totalClubs})`).join(' · ')}
                    {gapLeagues.length > 8 ? ` · +${gapLeagues.length - 8} lainnya` : ''}
                  </div>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2 rounded bg-[#070D1A]/60 px-2 py-1.5 text-[10px] leading-snug text-slate-200">
                <input
                  type="checkbox"
                  checked={warningAccepted}
                  onChange={(e) => onToggleWarningAccepted(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#10B981]"
                />
                <span>
                  {lang === 'id'
                    ? 'Saya mengerti, isi sisa klub/liga yang belum punya data asli dengan Generator.'
                    : 'I understand — fill remaining uncovered clubs/leagues with Generator.'}
                </span>
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
