import React, { useMemo, useState } from 'react';
import {
  UserCog,
  Search,
  ArrowRightLeft,
  Award,
  Activity,
  TrendingUp,
  HeartPulse,
  Sparkles,
  UserCheck,
  Pencil,
  X,
  Check,
  Compass,
  ClipboardList,
  SlidersHorizontal,
  Target,
  ShieldAlert,
  Crosshair,
} from 'lucide-react';
import {
  STAFF_ROLES_META,
  computeClubStaffBonuses,
  createDefaultManagerProfile,
  getClubStaffList,
  getStaffOverall,
  getStaffRoleMeta,
  isStaffAlignedWithPhilosophy,
} from '../engine/staffEngine';
import {
  buildOppositionTacticalReport,
  buildWeeklyStaffBriefing,
  DEFAULT_STAFF_DELEGATION,
  StaffBriefingAction,
} from '../engine/clubSystemsEngine';
import { getUserNextFixture } from '../engine/seasonEngine';
import { formatAnnualWage, formatIDR } from '../i18n/translations';
import {
  CareerState,
  Language,
  ManagerBackgroundId,
  ManagerLeadershipStyle,
  ManagerProfile,
  StaffAttributes,
  StaffDelegationConfig,
  StaffMember,
  StaffRole,
} from '../types/game';
import {
  LEADERSHIP_STYLES,
  MANAGER_BACKGROUNDS,
  STAFF_SPECIAL_FOCUS_OPTIONS,
  getManagerBackgroundMeta,
} from '../data/visualAssets';
import { AnimatePresence } from 'motion/react';
import { TACTICAL_PHILOSOPHIES, getPhilosophyById } from '../data/philosophies';
import {
  AnimatedModalOverlay,
  SlidingActivePill,
  StaggerGrid,
  StaggerItem,
  SubTabPanel,
} from './FMWidgets';

interface StaffViewProps {
  career: CareerState;
  lang: Language;
  onHireStaff: (candidateId: string, severanceCost: number) => void;
  onUpdateManagerProfile: (profile: ManagerProfile, applyPhilosophyToClub?: boolean) => void;
  onUpdateStaffMember: (staffId: string, patch: Partial<StaffMember>) => void;
  onUpdateStaffDelegation?: (patch: Partial<StaffDelegationConfig>) => void;
  onExecuteStaffBriefing?: (action: StaffBriefingAction) => void;
  onDismissStaffBriefing?: (actionId: string) => void;
}

const STAFF_ATTR_LABELS: Array<{ key: keyof StaffAttributes; id: string; en: string }> = [
  { key: 'tactical', id: 'Taktik', en: 'Tactical' },
  { key: 'coaching', id: 'Melatih', en: 'Coaching' },
  { key: 'fitness', id: 'Fisik', en: 'Fitness' },
  { key: 'judging', id: 'Evaluasi', en: 'Judging' },
  { key: 'manManagement', id: 'Manajemen', en: 'Man Mgmt' },
  { key: 'physio', id: 'Medis', en: 'Physio' },
];

const NATIONALITY_OPTIONS = [
  'Indonesia',
  'Belanda',
  'Spanyol',
  'Jepang',
  'Korea Selatan',
  'Brasil',
  'Kroasia',
  'Inggris',
];

export const StaffView: React.FC<StaffViewProps> = ({
  career,
  lang,
  onHireStaff,
  onUpdateManagerProfile,
  onUpdateStaffMember,
  onUpdateStaffDelegation,
  onExecuteStaffBriefing,
  onDismissStaffBriefing,
}) => {
  const userClub = career.clubs[career.userClubId];
  const currentManagerProfile: ManagerProfile = useMemo(
    () =>
      career.managerProfile ??
      createDefaultManagerProfile(career.managerName, userClub.tactics.activePhilosophyId ?? 'positional_modern'),
    [career.managerProfile, career.managerName, userClub.tactics.activePhilosophyId],
  );

  const [activeSubTab, setActiveSubTab] = useState<'BRIEFING' | 'DELEGATION' | 'CLUB' | 'MARKET' | 'MANAGER'>('BRIEFING');
  const [roleFilter, setRoleFilter] = useState<'ALL' | StaffRole>('ALL');
  const [searchText, setSearchText] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Editable Manager Profile form state
  const [mgrDraft, setMgrDraft] = useState<ManagerProfile>(currentManagerProfile);
  const [applyPhilToClub, setApplyPhilToClub] = useState(false);

  // Edit Staff Modal state
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffDraftName, setStaffDraftName] = useState('');
  const [staffDraftPhilosophyId, setStaffDraftPhilosophyId] = useState('positional_modern');
  const [staffDraftFocus, setStaffDraftFocus] = useState('balanced');

  const activeClubPhilosophyId =
    userClub.tactics.activePhilosophyId ?? currentManagerProfile.startingPhilosophyId;
  const activeClubPhilosophy = getPhilosophyById(activeClubPhilosophyId);

  const clubStaff = useMemo(
    () => getClubStaffList(userClub.id, career.staff),
    [career.staff, userClub.id],
  );

  const bonuses = useMemo(
    () =>
      computeClubStaffBonuses(
        userClub.id,
        career.staff,
        currentManagerProfile,
        activeClubPhilosophyId,
      ),
    [career.staff, userClub.id, currentManagerProfile, activeClubPhilosophyId],
  );

  const nextFix = useMemo(() => getUserNextFixture(career), [career]);
  const oppReport = useMemo(
    () => buildOppositionTacticalReport(career, nextFix, bonuses),
    [career, nextFix, bonuses],
  );
  const briefingActions = useMemo(
    () => buildWeeklyStaffBriefing(career, nextFix, bonuses),
    [career, nextFix, bonuses],
  );
  const delegation: StaffDelegationConfig = {
    ...DEFAULT_STAFF_DELEGATION,
    ...(career.staffDelegation ?? {}),
  };
  const totalRoleSlots = STAFF_ROLES_META.length;

  const incumbentByRole = useMemo(() => {
    const map: Partial<Record<StaffRole, StaffMember>> = {};
    clubStaff.forEach((s) => {
      map[s.role] = s;
    });
    return map;
  }, [clubStaff]);

  const marketCandidates = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return Object.values(career.staff)
      .filter((s) => s.clubId === null)
      .filter((s) => (roleFilter === 'ALL' ? true : s.role === roleFilter))
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.nationality.toLowerCase().includes(q))
      .sort((a, b) => getStaffOverall(b) - getStaffOverall(a));
  }, [career.staff, roleFilter, searchText]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const handleHireClick = (cand: StaffMember) => {
    const incumbent = incumbentByRole[cand.role];
    const severance = incumbent ? Math.round(incumbent.wageWeekly * 8) : 0;
    if (userClub.finances.balance < severance) return;
    onHireStaff(cand.id, severance);
    const roleMeta = getStaffRoleMeta(cand.role);
    showToast(
      lang === 'id'
        ? `${cand.name} resmi direkrut sebagai ${roleMeta.titleId}!`
        : `${cand.name} appointed as ${roleMeta.titleEn}!`,
    );
  };

  const openEditStaffModal = (member: StaffMember) => {
    setEditingStaffId(member.id);
    setStaffDraftName(member.name);
    setStaffDraftPhilosophyId(member.preferredPhilosophyId ?? activeClubPhilosophyId ?? 'positional_modern');
    setStaffDraftFocus(member.specialFocus ?? 'balanced');
  };

  const handleSaveStaffEdit = () => {
    if (!editingStaffId) return;
    const phil = getPhilosophyById(staffDraftPhilosophyId);
    onUpdateStaffMember(editingStaffId, {
      name: staffDraftName.trim() || career.staff[editingStaffId]?.name || 'Pelatih Klub',
      preferredPhilosophyId: staffDraftPhilosophyId,
      preferredStyle: phil ? phil.nameId : career.staff[editingStaffId]?.preferredStyle,
      specialFocus: staffDraftFocus,
    });
    setEditingStaffId(null);
    showToast(lang === 'id' ? 'Profil staf berhasil diperbarui.' : 'Staff member profile updated.');
  };

  const handleSaveManagerProfile = () => {
    const cleaned: ManagerProfile = {
      ...mgrDraft,
      name: mgrDraft.name.trim() || 'Touchline Manager',
    };
    onUpdateManagerProfile(cleaned, applyPhilToClub);
    setApplyPhilToClub(false);
    showToast(
      lang === 'id'
        ? 'Profil Manajer & bonus latar belakang disimpan!'
        : 'Manager Profile & background bonuses saved!',
    );
  };

  const getFocusLabel = (focusId?: string) => {
    const item = STAFF_SPECIAL_FOCUS_OPTIONS.find((f) => f.id === focusId) ?? STAFF_SPECIAL_FOCUS_OPTIONS[0];
    return lang === 'id' ? item.labelId : item.labelEn;
  };

  const renderAlignmentLabel = (member: StaffMember) => {
    const status = isStaffAlignedWithPhilosophy(member, activeClubPhilosophyId);
    if (status === 'EXACT') {
      return (
        <span className="font-mono text-[10px] font-bold text-[#10B981]">
          {lang === 'id' ? 'Selaras Penuh' : 'Exact Match'}
        </span>
      );
    }
    if (status === 'CATEGORY') {
      return (
        <span className="font-mono text-[10px] font-semibold text-[#38BDF8]">
          {lang === 'id' ? 'Satu Aliran' : 'Same Style'}
        </span>
      );
    }
    return (
      <span className="font-mono text-[10px] text-slate-500">
        {lang === 'id' ? 'Beda Aliran' : 'Different'}
      </span>
    );
  };

  const renderMonogram = (altName: string, accent: 'emerald' | 'sky' = 'sky', sizeClass = 'h-10 w-10') => {
    const initials = (altName.trim() || 'ST')
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    return (
      <div
        className={`${sizeClass} flex shrink-0 items-center justify-center rounded-lg border font-display text-xs font-extrabold tracking-wider ${
          accent === 'emerald'
            ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
            : 'border-[#38BDF8]/35 bg-[#152238] text-[#38BDF8]'
        }`}
      >
        {initials}
      </div>
    );
  };

  const staminaSavedPct = Math.round((1 - bonuses.matchStaminaDrainMult) * 100);
  const trainingPct = Math.round((bonuses.trainingGrowthMult - 1) * 100);
  const currentBgMeta = getManagerBackgroundMeta(currentManagerProfile.background);
  const draftBgMeta = getManagerBackgroundMeta(mgrDraft.background);
  const editingStaffMember = editingStaffId ? career.staff[editingStaffId] : null;

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Top Club Staff & Alignment Impact Summary Strip */}
      <StaggerGrid className="grid shrink-0 grid-cols-3 gap-1.5 sm:grid-cols-6 sm:gap-2">
        <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="flex items-center gap-1 truncate text-[10px] text-slate-400">
            <Compass className="h-3 w-3 shrink-0 text-[#10B981]" />
            <span className="truncate">{lang === 'id' ? 'Selaras Filosofi' : 'Philosophy Sync'}</span>
          </div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="font-mono text-sm font-bold text-[#10B981] tabular-nums">
              {bonuses.alignmentCount}/{totalRoleSlots}
            </span>
            <span className="font-mono text-[10px] font-semibold text-[#38BDF8] tabular-nums">
              +{bonuses.alignmentBonusPct}%
            </span>
          </div>
        </StaggerItem>

        <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="flex items-center gap-1 truncate text-[10px] text-slate-400">
            <TrendingUp className="h-3 w-3 shrink-0 text-[#10B981]" />
            <span className="truncate">{lang === 'id' ? 'Efek Latihan' : 'Training Growth'}</span>
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-[#10B981] tabular-nums">
            {trainingPct >= 0 ? `+${trainingPct}%` : `${trainingPct}%`}
          </div>
        </StaggerItem>

        <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="flex items-center gap-1 truncate text-[10px] text-slate-400">
            <Activity className="h-3 w-3 shrink-0 text-[#38BDF8]" />
            <span className="truncate">{lang === 'id' ? 'Hemat Stamina 2D' : '2D Stamina Save'}</span>
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-[#38BDF8] tabular-nums">
            {staminaSavedPct >= 0 ? `+${staminaSavedPct}%` : `${staminaSavedPct}%`}
          </div>
        </StaggerItem>

        <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="flex items-center gap-1 truncate text-[10px] text-slate-400">
            <Crosshair className="h-3 w-3 shrink-0 text-purple-400" />
            <span className="truncate">{lang === 'id' ? 'Bonus Bola Mati' : 'Set-Piece Edge'}</span>
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-purple-300 tabular-nums">
            +{bonuses.setPieceAttackBonus ?? 0}% / +{bonuses.setPieceDefenseBonus ?? 0}%
          </div>
        </StaggerItem>

        <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="flex items-center gap-1 truncate text-[10px] text-slate-400">
            <Target className="h-3 w-3 shrink-0 text-amber-400" />
            <span className="truncate">{lang === 'id' ? 'Analisis Lawan' : 'Opposition Data'}</span>
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-amber-300 tabular-nums">
            {bonuses.oppositionAnalysisQuality ?? 74}%
          </div>
        </StaggerItem>

        <StaggerItem className="rounded-lg border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
          <div className="flex items-center gap-1 truncate text-[10px] text-slate-400">
            <Award className="h-3 w-3 shrink-0 text-[#38BDF8]" />
            <span className="truncate">{lang === 'id' ? 'Rehab / Gaji Staf' : 'Rehab / Payroll'}</span>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-1">
            <span className="font-mono text-xs font-bold text-slate-100 tabular-nums">
              +{bonuses.injuryHealExtraDays}d
            </span>
            <span className="truncate font-mono text-[10px] text-slate-400 tabular-nums">
              {formatIDR(bonuses.weeklyStaffWages, lang)}
            </span>
          </div>
        </StaggerItem>
      </StaggerGrid>

      {/* Sub-Navigation Bar (5 Single-Line Modern Staff Tabs) */}
      <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-2 overflow-hidden rounded-xl border border-slate-800 bg-[#0E172A] px-2.5 py-1.5">
        <div className="flex w-full max-w-full items-center gap-1 overflow-x-auto overscroll-x-contain rounded-lg bg-[#070D1A] p-1 no-scrollbar sm:w-auto">
          <button
            onClick={() => setActiveSubTab('BRIEFING')}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSubTab === 'BRIEFING' ? 'text-[#10B981]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {activeSubTab === 'BRIEFING' && (
              <SlidingActivePill
                layoutId="staff-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <ClipboardList className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">
              {lang === 'id' ? 'Rapat Staf & Lawan' : 'Briefing & Analyst'}
            </span>
            {briefingActions.length > 0 && (
              <span className="relative z-10 ml-0.5 rounded bg-[#10B981]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#10B981] tabular-nums">
                {briefingActions.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveSubTab('DELEGATION')}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSubTab === 'DELEGATION' ? 'text-[#38BDF8]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {activeSubTab === 'DELEGATION' && (
              <SlidingActivePill
                layoutId="staff-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <SlidersHorizontal className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Delegasi Tugas' : 'Delegation'}</span>
          </button>
          <button
            onClick={() => setActiveSubTab('CLUB')}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSubTab === 'CLUB' ? 'text-[#10B981]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {activeSubTab === 'CLUB' && (
              <SlidingActivePill
                layoutId="staff-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <UserCog className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">
              {lang === 'id'
                ? `Staf Klub (${clubStaff.length}/${totalRoleSlots})`
                : `Club Staff (${clubStaff.length}/${totalRoleSlots})`}
            </span>
          </button>
          <button
            onClick={() => setActiveSubTab('MARKET')}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSubTab === 'MARKET' ? 'text-[#38BDF8]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {activeSubTab === 'MARKET' && (
              <SlidingActivePill
                layoutId="staff-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <ArrowRightLeft className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">
              {lang === 'id'
                ? `Bursa Staf (${marketCandidates.length})`
                : `Staff Market (${marketCandidates.length})`}
            </span>
          </button>
          <button
            onClick={() => {
              setMgrDraft(currentManagerProfile);
              setActiveSubTab('MANAGER');
            }}
            className={`relative flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              activeSubTab === 'MANAGER' ? 'text-[#10B981]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {activeSubTab === 'MANAGER' && (
              <SlidingActivePill
                layoutId="staff-subtab-pill"
                className="absolute inset-0 rounded-md bg-[#152238]"
              />
            )}
            <UserCheck className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">{lang === 'id' ? 'Manajer' : 'Manager'}</span>
          </button>
        </div>

        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          {activeClubPhilosophy && activeSubTab !== 'MARKET' && (
            <div className="hidden text-xs text-slate-400 md:block">
              {lang === 'id' ? 'Filosofi Aktif Klub:' : 'Club Philosophy:'}{' '}
              <span className="font-semibold text-[#38BDF8]">
                {lang === 'id' ? activeClubPhilosophy.nameId : activeClubPhilosophy.nameEn}
              </span>
            </div>
          )}

          {toastMsg && (
            <div className="rounded-lg border border-[#10B981]/50 bg-[#10B981]/15 px-3 py-1 text-xs font-semibold text-[#10B981]">
              {toastMsg}
            </div>
          )}

          {activeSubTab === 'MARKET' && (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="relative w-full sm:w-auto">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={lang === 'id' ? 'Cari nama / negara...' : 'Search name / country...'}
                  className="w-full rounded-lg border border-slate-700 bg-[#070D1A] py-1.5 pr-2.5 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none sm:w-44"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | StaffRole)}
                className="w-full rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-xs font-medium text-slate-100 sm:w-auto"
              >
                <option value="ALL">{lang === 'id' ? 'Semua Jabatan' : 'All Staff Roles'}</option>
                {STAFF_ROLES_META.map((m) => (
                  <option key={m.role} value={m.role}>
                    {lang === 'id' ? m.titleId : m.titleEn}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <SubTabPanel panelKey={`${activeSubTab}-${roleFilter}`} className="space-y-4">
        {activeSubTab === 'BRIEFING' ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:gap-3">
            {/* Left 6 Cols: Performance Analyst Pre-Match Opposition Dossier */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-6 lg:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                    {lang === 'id' ? 'Laporan Analisis Lawan Pra-Laga' : 'Pre-Match Opposition Tactical Dossier'}
                  </div>
                  <h3 className="mt-0.5 font-display text-base font-bold text-white">
                    {oppReport
                      ? `${oppReport.isHome ? 'vs' : '@'} ${oppReport.opponentName}`
                      : lang === 'id'
                      ? 'Belum Ada Jadwal Laga Berikutnya'
                      : 'No Upcoming Fixture Scheduled'}
                  </h3>
                </div>
                {oppReport && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-right">
                    <div className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                      {oppReport.analysisQuality}% {lang === 'id' ? 'Akurasi' : 'Depth'}
                    </div>
                    <div className="text-[10px] text-slate-400">{oppReport.analystName}</div>
                  </div>
                )}
              </div>

              {oppReport ? (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">
                        {lang === 'id' ? 'Formasi & Gaya Pressing' : 'Expected Shape & Press'}
                      </div>
                      <div className="mt-1 font-mono text-sm font-bold text-white">
                        {oppReport.expectedFormation}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#38BDF8]">
                        {lang === 'id' ? oppReport.pressingStyleId : oppReport.pressingStyleEn}
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500">
                        {lang === 'id' ? 'Pemain Paling Berbahaya' : 'Key Danger Man'}
                      </div>
                      <div className="mt-1 truncate font-display text-sm font-bold text-amber-300">
                        {oppReport.dangerPlayer?.name ?? '—'}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                        {oppReport.dangerPlayer
                          ? `${oppReport.dangerPlayer.position} · CA ${oppReport.dangerPlayer.ca}`
                          : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-3">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-red-300">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {lang === 'id' ? 'Titik Lemah Lawan Terdeteksi' : 'Exposed Tactical Vulnerability'}
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-200">
                      {lang === 'id' ? oppReport.weakAreaId : oppReport.weakAreaEn}
                    </p>
                  </div>

                  <div className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/8 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#10B981]">
                        {lang === 'id' ? 'Rencana Counter-Taktik Analis' : 'Analyst Counter-Tactic Blueprint'}
                      </div>
                      <span className="font-mono text-[10px] text-slate-300">
                        {oppReport.recommendedMentality} · {oppReport.recommendedPressing}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-200">
                      {lang === 'id' ? oppReport.counterPlanId : oppReport.counterPlanEn}
                    </p>
                    <p className="mt-1.5 text-[11px] text-purple-300">
                      {lang === 'id' ? oppReport.setPieceEdgeId : oppReport.setPieceEdgeEn}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-500">
                  {lang === 'id'
                    ? 'Laporan lawan otomatis disiapkan begitu jadwal pertandingan berikutnya tersedia.'
                    : 'Opposition dossiers generate automatically as soon as your next fixture is set.'}
                </div>
              )}
            </div>

            {/* Right 6 Cols: Weekly Backroom Staff Meeting with 1-Click Apply */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-6 lg:p-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                    {lang === 'id' ? 'Rapat Staf Mingguan (1-Klik Terapkan)' : 'Weekly Backroom Meeting (1-Click Apply)'}
                  </div>
                  <h3 className="mt-0.5 font-display text-base font-bold text-white">
                    {lang === 'id' ? 'Rekomendasi Staf Spesialis' : 'Actionable Specialist Recommendations'}
                  </h3>
                </div>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {briefingActions.length} {lang === 'id' ? 'saran' : 'items'}
                </span>
              </div>

              {briefingActions.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-4 text-xs text-slate-400">
                  {lang === 'id'
                    ? 'Semua saran rapat staf pekan ini sudah ditindaklanjuti. Staf akan memberi masukan baru pada jadwal berikutnya.'
                    : 'All weekly backroom staff recommendations have been addressed. Your staff will report fresh findings next matchweek.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {briefingActions.map((act) => {
                    const roleMeta = getStaffRoleMeta(act.staffRole);
                    return (
                      <div
                        key={act.id}
                        className="rounded-lg border border-slate-800 bg-[#0A1222] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                            {lang === 'id' ? roleMeta.titleId : roleMeta.titleEn} · {act.staffName}
                          </span>
                        </div>
                        <div className="mt-1 font-display text-xs font-bold text-white">
                          {lang === 'id' ? act.titleId : act.titleEn}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                          {lang === 'id' ? act.detailId : act.detailEn}
                        </p>
                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onExecuteStaffBriefing?.(act);
                              showToast(
                                lang === 'id'
                                  ? `Rekomendasi diterapkan: ${act.titleId}`
                                  : `Applied recommendation: ${act.titleEn}`,
                              );
                            }}
                            className="flex items-center gap-1 rounded-md bg-[#10B981] px-3 py-1.5 font-display text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] whitespace-nowrap"
                          >
                            <Check className="h-3 w-3" />
                            {lang === 'id' ? act.ctaId : act.ctaEn}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDismissStaffBriefing?.(act.id)}
                            className="rounded-md border border-slate-700 bg-[#070D1A] px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 hover:text-white whitespace-nowrap"
                          >
                            {lang === 'id' ? 'Abaikan' : 'Dismiss'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : activeSubTab === 'DELEGATION' ? (
          <div className="rounded-xl border border-slate-800 bg-[#0E172A] p-4">
            <div className="border-b border-slate-800 pb-3">
              <h3 className="font-display text-sm font-bold text-white">
                {lang === 'id'
                  ? 'Matriks Delegasi Tanggung Jawab Staf Modern'
                  : 'Modern Backroom Staff Responsibility Matrix'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                {lang === 'id'
                  ? 'Tentukan tugas mana yang Anda kendalikan penuh dan mana yang didelegasikan ke tim staf spesialis klub.'
                  : 'Decide which club workflows you control directly and which are delegated to your specialist backroom staff.'}
              </p>
            </div>

            <div className="mt-3 divide-y divide-slate-800/80">
              {(
                [
                  {
                    key: 'weeklyTraining',
                    role: 'AssistantManager' as StaffRole,
                    titleId: 'Periodisasi Jadwal Latihan Mingguan',
                    titleEn: 'Weekly Training Periodization Schedule',
                    descId:
                      'Jika didelegasikan ke Staf, Asisten Manajer otomatis menyesuaikan mikro-siklus (Pemulihan / Identitas Taktik / Standar) setiap Senin berdasarkan kebugaran skuad.',
                    descEn:
                      'When delegated, your Assistant Manager automatically optimizes the weekly microcycle every Monday based on squad fitness and familiarity.',
                  },
                  {
                    key: 'oppositionReport',
                    role: 'PerformanceAnalyst' as StaffRole,
                    titleId: 'Laporan Analisis Lawan & Counter-Taktik',
                    titleEn: 'Pre-Match Opposition Analysis & Counter Plans',
                    descId:
                      'Analis Performa menyusun laporan formasi, pemain kunci, dan titik lemah lawan menjelang setiap laga.',
                    descEn:
                      'Your Performance Analyst compiles rival formations, danger men, and tactical vulnerabilities before every match.',
                  },
                  {
                    key: 'matchdayAdvice',
                    role: 'AssistantManager' as StaffRole,
                    titleId: 'Saran Taktik & Pergantian Pemain Saat Laga 2D',
                    titleEn: 'Live 2D Matchday Tactical & Sub Advice',
                    descId:
                      'Asisten memantau kelelahan, cedera di lapangan, dan momentum untuk memberi tombol rekomendasi cepat di pinggir lapangan.',
                    descEn:
                      'Your Assistant monitors fatigue, knocks, and match momentum to surface urgent touchline recommendations.',
                  },
                  {
                    key: 'scoutingFocus',
                    role: 'ChiefScout' as StaffRole,
                    titleId: 'Pembaruan Fokus Rekrutmen Mingguan',
                    titleEn: 'Weekly Recruitment Focus Scouting',
                    descId:
                      'Kepala Pemandu Bakat rutin memindai bakat sesuai kriteria Fokus Rekrutmen setiap pekan.',
                    descEn:
                      'Your Chief Scout refreshes target shortlists across assigned regions every week.',
                  },
                  {
                    key: 'pressConference',
                    role: 'AssistantManager' as StaffRole,
                    titleId: 'Kehadiran Konferensi Pers Pra & Pasca Laga',
                    titleEn: 'Pre-Match & Post-Match Press Conferences',
                    descId:
                      'Jika didelegasikan ke Staf, Asisten Manajer menangani media secara otomatis agar kalender Anda melaju tanpa jeda konferensi pers.',
                    descEn:
                      'When delegated, your Assistant handles routine media briefings automatically without interrupting calendar flow.',
                  },
                ] as Array<{
                  key: keyof StaffDelegationConfig;
                  role: StaffRole;
                  titleId: string;
                  titleEn: string;
                  descId: string;
                  descEn: string;
                }>
              ).map((item) => {
                const isStaff = delegation[item.key] === 'STAFF';
                const assignedStaff = incumbentByRole[item.role];
                const rMeta = getStaffRoleMeta(item.role);
                return (
                  <div
                    key={item.key}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-xs font-bold text-white">
                          {lang === 'id' ? item.titleId : item.titleEn}
                        </span>
                        <span className="font-mono text-[10px] text-[#38BDF8]">
                          {lang === 'id' ? rMeta.shortId : rMeta.shortEn}:{' '}
                          {assignedStaff?.name ?? '—'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {lang === 'id' ? item.descId : item.descEn}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 rounded-lg bg-[#070D1A] p-1">
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateStaffDelegation?.({ [item.key]: 'MANAGER' });
                          showToast(
                            lang === 'id'
                              ? 'Tugas diambil alih langsung oleh Manajer.'
                              : 'Responsibility set to Manager control.',
                          );
                        }}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          !isStaff ? 'bg-[#152238] text-[#10B981]' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? 'Manajer' : 'Manager'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateStaffDelegation?.({ [item.key]: 'STAFF' });
                          showToast(
                            lang === 'id'
                              ? 'Tugas didelegasikan ke staf spesialis!'
                              : 'Responsibility delegated to specialist staff!',
                          );
                        }}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isStaff ? 'bg-[#152238] text-[#38BDF8]' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'id' ? 'Staf Spesialis' : 'Delegate to Staff'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : activeSubTab === 'MANAGER' ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 lg:gap-3">
            {/* Left 4 Cols: Manager Identity Card & Synergy Meter */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-4 lg:p-4">
              <div className="flex items-center gap-3.5 border-b border-slate-800 pb-3.5">
                {renderMonogram(currentManagerProfile.name, 'emerald', 'h-14 w-14 text-sm')}
                <div className="min-w-0">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                    {lang === 'id' ? 'Manajer Kepala' : 'Head Manager'} · {userClub.shortName}
                  </div>
                  <h2 className="truncate font-display text-lg font-bold text-white">
                    {currentManagerProfile.name}
                  </h2>
                  <div className="text-xs text-slate-400">
                    {currentManagerProfile.nationality} ·{' '}
                    {lang === 'id' ? currentBgMeta.titleId : currentBgMeta.titleEn}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'id' ? 'Efek Latar Belakang Aktif' : 'Active Background Bonus'}
                </div>
                <div className="mt-1 font-mono text-xs font-semibold text-[#10B981]">
                  {lang === 'id' ? currentBgMeta.perkSummaryId : currentBgMeta.perkSummaryEn}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {lang === 'id' ? currentBgMeta.subtitleId : currentBgMeta.subtitleEn}
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0A1222] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    {lang === 'id' ? 'Keselarasan Staf & Filosofi' : 'Staff Philosophy Alignment'}
                  </span>
                  <span className="font-mono font-bold text-[#10B981] tabular-nums">
                    {bonuses.alignmentCount}/{totalRoleSlots} ({bonuses.alignmentBonusPct >= 0 ? `+${bonuses.alignmentBonusPct}%` : '0%'})
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#070D1A]">
                  <div
                    className="h-full rounded-full bg-[#10B981] transition-all"
                    style={{ width: `${Math.min(100, Math.round((bonuses.alignmentCount / totalRoleSlots) * 100))}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                  {lang === 'id'
                    ? 'Semakin banyak staf pelatih yang satu filosofi dengan taktik klub, semakin cepat progres latihan dan adaptasi formasi mingguan.'
                    : 'The more coaches share your active playing philosophy, the faster your squad grows in training and tactical familiarity.'}
                </p>
              </div>
            </div>

            {/* Right 8 Cols: Complete Editable Manager Profile Form */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0E172A] p-3 sm:col-span-8 lg:gap-4 lg:p-4">
              <div className="border-b border-slate-800 pb-3">
                <h3 className="font-display text-sm font-bold text-white">
                  {lang === 'id' ? 'Kustomisasi Profil & Filosofi Manajer' : 'Customize Manager Profile & Philosophy'}
                </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {lang === 'id'
                      ? 'Ubah identitas, latar belakang bonus, gaya kepemimpinan, dan filosofi favorit Anda kapan saja.'
                      : 'Customize your name, gameplay background bonus, leadership style, and preferred philosophy anytime.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-slate-300">
                    {lang === 'id' ? 'Nama Manajer' : 'Manager Name'}
                    <input
                      type="text"
                      value={mgrDraft.name}
                      onChange={(e) => setMgrDraft((prev) => ({ ...prev, name: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                    />
                  </label>

                  <label className="block text-xs font-medium text-slate-300">
                    {lang === 'id' ? 'Kebangsaan' : 'Nationality'}
                    <select
                      value={mgrDraft.nationality}
                      onChange={(e) => setMgrDraft((prev) => ({ ...prev, nationality: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                    >
                      {NATIONALITY_OPTIONS.map((nat) => (
                        <option key={nat} value={nat}>
                          {nat}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

              {/* Manager Background */}
              <div>
                <div className="mb-1.5 text-xs font-medium text-slate-300">
                  {lang === 'id' ? 'Latar Belakang (Bonus Gameplay)' : 'Background (Gameplay Bonus)'}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MANAGER_BACKGROUNDS.map((bg) => {
                    const active = mgrDraft.background === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() =>
                          setMgrDraft((prev) => ({ ...prev, background: bg.id as ManagerBackgroundId }))
                        }
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-[#10B981] bg-[#152238]'
                            : 'border-slate-800 bg-[#0A1222] hover:border-slate-700'
                        }`}
                      >
                        <div className="font-display text-xs font-bold text-white">
                          {lang === 'id' ? bg.titleId : bg.titleEn}
                        </div>
                        <div className="mt-1 font-mono text-[10.5px] font-semibold text-[#10B981]">
                          {lang === 'id' ? bg.perkSummaryId : bg.perkSummaryEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Leadership + Favorite Philosophy */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-300">
                  {lang === 'id' ? 'Gaya Kepemimpinan' : 'Leadership Style'}
                  <select
                    value={mgrDraft.leadershipStyle}
                    onChange={(e) =>
                      setMgrDraft((prev) => ({
                        ...prev,
                        leadershipStyle: e.target.value as ManagerLeadershipStyle,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-slate-100"
                  >
                    {LEADERSHIP_STYLES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {lang === 'id' ? st.labelId : st.labelEn}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-300">
                  {lang === 'id' ? 'Filosofi Permainan Utama' : 'Signature Playing Philosophy'}
                  <select
                    value={mgrDraft.startingPhilosophyId}
                    onChange={(e) =>
                      setMgrDraft((prev) => ({ ...prev, startingPhilosophyId: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-slate-100"
                  >
                    {TACTICAL_PHILOSOPHIES.map((phil) => (
                      <option key={phil.id} value={phil.id}>
                        {lang === 'id' ? `${phil.nameId} (${phil.classicTerm})` : `${phil.nameEn} (${phil.classicTerm})`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={applyPhilToClub}
                    onChange={(e) => setApplyPhilToClub(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#10B981]"
                  />
                  <span>
                    {lang === 'id'
                      ? 'Sekaligus terapkan instruksi filosofi ini ke taktik klub'
                      : 'Also apply this philosophy instructions to club tactics'}
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
                    {lang === 'id' ? draftBgMeta.titleId : draftBgMeta.titleEn}
                  </span>
                  <button
                    onClick={handleSaveManagerProfile}
                    className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 font-display text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {lang === 'id' ? 'Simpan Profil Manajer' : 'Save Manager Profile'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : activeSubTab === 'CLUB' ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {STAFF_ROLES_META.map((meta) => {
              const member = incumbentByRole[meta.role];
              const ovr = member ? getStaffOverall(member) : 0;
              const staffPhil = member ? getPhilosophyById(member.preferredPhilosophyId) : undefined;

              return (
                <div
                  key={meta.role}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2.5 border-b border-slate-800 pb-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {member && renderMonogram(member.name, 'sky', 'h-10 w-10')}
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                            {lang === 'id' ? meta.titleId : meta.titleEn}
                          </div>
                          <h3 className="mt-0.5 truncate font-display text-sm font-bold text-white">
                            {member ? member.name : lang === 'id' ? 'Posisi Kosong' : 'Vacant'}
                          </h3>
                          {member && (
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              {member.nationality} · {member.age} {lang === 'id' ? 'thn' : 'y/o'} · {member.license}
                            </div>
                          )}
                        </div>
                      </div>
                      {member && (
                        <div className="shrink-0 rounded-lg border border-slate-700 bg-[#070D1A] px-2.5 py-1 text-center">
                          <div className="font-mono text-sm font-bold text-[#10B981] tabular-nums">{ovr}</div>
                          <div className="font-mono text-[9px] text-slate-500">OVR</div>
                        </div>
                      )}
                    </div>

                    {member && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-1.5 text-[11px]">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-200">
                            {staffPhil
                              ? lang === 'id'
                                ? staffPhil.nameId
                                : staffPhil.nameEn
                              : member.preferredStyle}
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            {lang === 'id' ? 'Fokus' : 'Focus'}: {getFocusLabel(member.specialFocus)}
                          </div>
                        </div>
                        <div className="shrink-0">{renderAlignmentLabel(member)}</div>
                      </div>
                    )}

                    {member && (
                      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                        {STAFF_ATTR_LABELS.map((attr) => {
                          const val = member.attributes[attr.key];
                          const isKey = attr.key === meta.primaryAttr || attr.key === meta.secondaryAttr;
                          return (
                            <div
                              key={attr.key}
                              className={`flex items-center justify-between rounded-md border px-2 py-1 text-[11px] ${
                                isKey
                                  ? 'border-[#38BDF8]/35 bg-[#152238]/70 text-slate-100'
                                  : 'border-slate-800/80 bg-[#0A1222] text-slate-400'
                              }`}
                            >
                              <span className="truncate">{attr[lang]}</span>
                              <span
                                className={`ml-1 font-mono font-bold tabular-nums ${
                                  val >= 16 ? 'text-[#10B981]' : val >= 13 ? 'text-[#38BDF8]' : 'text-slate-300'
                                }`}
                              >
                                {val}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
                      {lang === 'id' ? meta.impactId : meta.impactEn}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800 pt-2.5 text-xs">
                    <div className="font-mono text-[11px] text-slate-300 tabular-nums">
                      {member ? formatAnnualWage(member.wageWeekly, lang) : '—'}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {member && (
                        <button
                          onClick={() => openEditStaffModal(member)}
                          className="flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0A1222] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors hover:border-[#10B981]/60 hover:text-white whitespace-nowrap"
                        >
                          <Pencil className="h-3 w-3" />
                          {lang === 'id' ? 'Ubah' : 'Edit'}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setRoleFilter(meta.role);
                          setActiveSubTab('MARKET');
                        }}
                        className="rounded-lg border border-slate-700 bg-[#152238] px-2.5 py-1 text-[11px] font-semibold text-[#38BDF8] transition-colors hover:border-[#38BDF8]/60 whitespace-nowrap"
                      >
                        {lang === 'id' ? 'Cari Pengganti' : 'Find Upgrade'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {marketCandidates.map((cand) => {
              const meta = getStaffRoleMeta(cand.role);
              const incumbent = incumbentByRole[cand.role];
              const candOvr = getStaffOverall(cand);
              const incOvr = incumbent ? getStaffOverall(incumbent) : 0;
              const ovrDelta = candOvr - incOvr;
              const severance = incumbent ? Math.round(incumbent.wageWeekly * 8) : 0;
              const canAfford = userClub.finances.balance >= severance;
              const candPhil = getPhilosophyById(cand.preferredPhilosophyId);

              return (
                <div
                  key={cand.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0E172A] p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        {renderMonogram(cand.name, 'sky', 'h-10 w-10')}
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                            {lang === 'id' ? meta.titleId : meta.titleEn} · {cand.license}
                          </div>
                          <h3 className="mt-0.5 truncate font-display text-sm font-bold text-white">{cand.name}</h3>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {cand.nationality} · {cand.age} {lang === 'id' ? 'thn' : 'y/o'}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-base font-bold text-white tabular-nums">{candOvr}</div>
                        <div
                          className={`font-mono text-[10px] font-bold tabular-nums ${
                            ovrDelta > 0 ? 'text-[#10B981]' : ovrDelta < 0 ? 'text-rose-400' : 'text-slate-500'
                          }`}
                        >
                          {ovrDelta > 0 ? `+${ovrDelta}` : ovrDelta} vs {lang === 'id' ? 'Staf Lama' : 'Current'}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0A1222] px-2.5 py-1.5 text-[11px]">
                      <span className="truncate text-slate-300">
                        {candPhil ? (lang === 'id' ? candPhil.nameId : candPhil.nameEn) : cand.preferredStyle}
                      </span>
                      {renderAlignmentLabel(cand)}
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      {STAFF_ATTR_LABELS.map((attr) => {
                        const val = cand.attributes[attr.key];
                        const oldVal = incumbent ? incumbent.attributes[attr.key] : 0;
                        const diff = val - oldVal;
                        const isKey = attr.key === meta.primaryAttr || attr.key === meta.secondaryAttr;
                        return (
                          <div
                            key={attr.key}
                            className={`flex items-center justify-between rounded-md border px-2 py-1 text-[11px] ${
                              isKey
                                ? 'border-[#10B981]/30 bg-[#152238]/70 text-slate-100'
                                : 'border-slate-800/80 bg-[#0A1222] text-slate-400'
                            }`}
                          >
                            <span className="truncate">{attr[lang]}</span>
                            <span className="ml-1 font-mono font-bold tabular-nums">
                              <span className={val >= 16 ? 'text-[#10B981]' : 'text-slate-100'}>{val}</span>
                              {incumbent && diff !== 0 && (
                                <span
                                  className={`ml-1 text-[9.5px] ${diff > 0 ? 'text-[#10B981]' : 'text-rose-400'}`}
                                >
                                  ({diff > 0 ? `+${diff}` : diff})
                                </span>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {incumbent && (
                      <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#0A1222] px-2.5 py-1.5 text-[11px] text-slate-400">
                        {lang === 'id' ? 'Menggantikan' : 'Replaces'}:{' '}
                        <span className="font-semibold text-slate-200">{incumbent.name}</span> ·{' '}
                        {lang === 'id' ? 'Pesangon' : 'Severance'}:{' '}
                        <span className="font-mono text-amber-300 tabular-nums">{formatIDR(severance, lang)}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5">
                    <div>
                      <div className="text-[10px] text-slate-500">
                        {lang === 'id' ? 'Permintaan Gaji' : 'Wage Demand'}
                      </div>
                      <div className="font-mono text-xs font-bold text-slate-200 tabular-nums">
                        {formatAnnualWage(cand.wageWeekly, lang)}
                      </div>
                    </div>
                    <button
                      disabled={!canAfford}
                      onClick={() => handleHireClick(cand)}
                      className="rounded-lg bg-[#10B981] px-3 py-1.5 font-display text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] disabled:opacity-40 whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Rekrut & Ganti' : 'Hire & Replace'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SubTabPanel>

      {/* Edit Club Staff Modal */}
      <AnimatePresence>
        {editingStaffMember && (
          <AnimatedModalOverlay onClose={() => setEditingStaffId(null)}>
            <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#0E172A] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#38BDF8]">
                  {lang === 'id'
                    ? getStaffRoleMeta(editingStaffMember.role).titleId
                    : getStaffRoleMeta(editingStaffMember.role).titleEn}
                </div>
                <h3 className="font-display text-base font-bold text-white">
                  {lang === 'id' ? 'Kustomisasi Staf Pelatih' : 'Customize Staff Member'}
                </h3>
              </div>
              <button
                onClick={() => setEditingStaffId(null)}
                className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <label className="block text-xs font-medium text-slate-300">
                {lang === 'id' ? 'Nama Staf' : 'Staff Name'}
                <input
                  type="text"
                  value={staffDraftName}
                  onChange={(e) => setStaffDraftName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-slate-100 focus:border-[#38BDF8] focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-slate-300">
                {lang === 'id' ? 'Filosofi Melatih (Menyelaraskan Sinergi Klub)' : 'Coaching Philosophy (Club Synergy)'}
                <select
                  value={staffDraftPhilosophyId}
                  onChange={(e) => setStaffDraftPhilosophyId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-slate-100"
                >
                  {TACTICAL_PHILOSOPHIES.map((phil) => (
                    <option key={phil.id} value={phil.id}>
                      {lang === 'id'
                        ? `${phil.nameId} (${phil.classicTerm})`
                        : `${phil.nameEn} (${phil.classicTerm})`}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-300">
                {lang === 'id' ? 'Fokus Program Latihan Spesial' : 'Special Coaching Focus'}
                <select
                  value={staffDraftFocus}
                  onChange={(e) => setStaffDraftFocus(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#070D1A] px-3 py-2 text-xs text-slate-100"
                >
                  {STAFF_SPECIAL_FOCUS_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {lang === 'id' ? opt.labelId : opt.labelEn}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                onClick={() => setEditingStaffId(null)}
                className="rounded-lg border border-slate-700 bg-[#152238] px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
              >
                {lang === 'id' ? 'Batal' : 'Cancel'}
              </button>
              <button
                onClick={handleSaveStaffEdit}
                className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 font-display text-xs font-bold text-[#04120D] hover:bg-[#34D399]"
              >
                <Check className="h-3.5 w-3.5" />
                {lang === 'id' ? 'Simpan Perubahan' : 'Save Changes'}
              </button>
            </div>
          </div>
          </AnimatedModalOverlay>
        )}
      </AnimatePresence>
    </div>
  );
};
