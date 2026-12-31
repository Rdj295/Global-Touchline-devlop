import React, { lazy } from 'react';

// Centralized lazy-loaded heavy views & modals to keep App.tsx focused on orchestration
export const CalendarProcessingModal = lazy(() =>
  import('../CalendarProcessingModal').then((m) => ({
    default: m.CalendarProcessingModal,
  })),
);
export const NewCareerView = lazy(() =>
  import('../NewCareerView').then((m) => ({ default: m.NewCareerView })),
);
export const ClubProfileModal = lazy(() =>
  import('../ClubProfileModal').then((m) => ({ default: m.ClubProfileModal })),
);
export const PressConferenceModal = lazy(() =>
  import('../PressConferenceModal').then((m) => ({ default: m.PressConferenceModal })),
);
export const TransferNegotiationModal = lazy(() =>
  import('../TransferNegotiationModal').then((m) => ({ default: m.TransferNegotiationModal })),
);
export const GlobalSearchModal = lazy(() =>
  import('../GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal })),
);
export const CloudSaveModal = lazy(() =>
  import('../CloudSaveModal').then((m) => ({ default: m.CloudSaveModal })),
);
export const DatabaseManagerModal = lazy(() =>
  import('../DatabaseManagerModal').then((m) => ({ default: m.DatabaseManagerModal })),
);
export const ScoutCompareModal = lazy(() =>
  import('../ScoutCompareModal').then((m) => ({ default: m.ScoutCompareModal })),
);
export const YouthMatchLiveModal = lazy(() =>
  import('../YouthMatchLiveModal').then((m) => ({ default: m.YouthMatchLiveModal })),
);

export const BoardView = lazy(() =>
  import('../BoardView').then((m) => ({ default: m.BoardView })),
);
export const TacticsView = lazy(() =>
  import('../TacticsView').then((m) => ({ default: m.TacticsView })),
);
export const MedicalCenterView = lazy(() =>
  import('../MedicalCenterView').then((m) => ({ default: m.MedicalCenterView })),
);
export const MatchdayView = lazy(() =>
  import('../MatchdayView').then((m) => ({ default: m.MatchdayView })),
);
export const AnalyticsView = lazy(() =>
  import('../AnalyticsView').then((m) => ({ default: m.AnalyticsView })),
);
export const RecruitmentHubView = lazy(() =>
  import('../RecruitmentHubView').then((m) => ({ default: m.RecruitmentHubView })),
);
export const DevelopmentView = lazy(() =>
  import('../DevelopmentView').then((m) => ({ default: m.DevelopmentView })),
);
export const FinancesView = lazy(() =>
  import('../FinancesView').then((m) => ({ default: m.FinancesView })),
);
export const CompetitionsView = lazy(() =>
  import('../CompetitionsView').then((m) => ({ default: m.CompetitionsView })),
);
export const StaffView = lazy(() =>
  import('../StaffView').then((m) => ({ default: m.StaffView })),
);
export const ActionableInboxPane = lazy(() =>
  import('../ActionableInboxPane').then((m) => ({ default: m.ActionableInboxPane })),
);
export const CalendarView = lazy(() =>
  import('../CalendarView').then((m) => ({ default: m.CalendarView })),
);
export const SquadView = lazy(() =>
  import('../SquadView').then((m) => ({ default: m.SquadView })),
);
export const PlayerModal = lazy(() =>
  import('../PlayerModal').then((m) => ({ default: m.PlayerModal })),
);

export const LazyViewFallback: React.FC = () => (
  <div className="flex flex-1 items-center justify-center rounded-xl border border-slate-800 bg-[#070D1A]/60 p-8 text-xs font-medium text-slate-400">
    Loading...
  </div>
);
