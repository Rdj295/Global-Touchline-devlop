import React from 'react';
import { AlertTriangle, FastForward, RefreshCw } from 'lucide-react';
import type { CareerState, Language, MatchRecord } from '../../types/game';
import { buildEmergencyQuickSimMatchRecord } from '../../engine/match2DEngine';
import { ensureValidMatchdayLineup } from '../../engine/livingAcademyEngine';
import { getUserNextFixture } from '../../engine/seasonEngine';

export interface MatchdayErrorBoundaryProps {
  career: CareerState;
  lang: Language;
  onMatchFinished: (record: MatchRecord, goToAnalytics: boolean) => void;
  children: React.ReactNode;
}

interface MatchdayErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack?: string;
  retryKey: number;
}

export class MatchdayErrorBoundary extends React.Component<
  MatchdayErrorBoundaryProps,
  MatchdayErrorBoundaryState
> {
  constructor(props: MatchdayErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: undefined,
      retryKey: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<MatchdayErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected match engine runtime error.',
      errorStack: error?.stack,
    };
  }

  componentDidCatch(_error: Error, _info: React.ErrorInfo): void {
    // Error details captured into state for user-visible diagnostic card & safe recovery
  }

  private handleRecoverAndQuickSim = () => {
    const { career, onMatchFinished } = this.props;
    const fixture = getUserNextFixture(career);
    if (!fixture) {
      this.setState((prev) => ({
        hasError: false,
        errorMessage: '',
        errorStack: undefined,
        retryKey: prev.retryKey + 1,
      }));
      return;
    }
    const homeClub = career.clubs[fixture.homeClubId];
    const awayClub = career.clubs[fixture.awayClubId];
    if (!homeClub || !awayClub) {
      this.setState((prev) => ({
        hasError: false,
        errorMessage: '',
        errorStack: undefined,
        retryKey: prev.retryKey + 1,
      }));
      return;
    }

    const validHome = ensureValidMatchdayLineup(homeClub, career.players, {
      seedHint: `${fixture.id}_rec_h`,
    });
    const validAway = ensureValidMatchdayLineup(awayClub, validHome.playersMap, {
      seedHint: `${fixture.id}_rec_a`,
    });
    const record = buildEmergencyQuickSimMatchRecord(
      fixture,
      validHome.club,
      validAway.club,
      validAway.playersMap,
    );
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      errorStack: undefined,
      retryKey: prev.retryKey + 1,
    }));
    onMatchFinished(record, false);
  };

  private handleRetryPitch = () => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: '',
      errorStack: undefined,
      retryKey: prev.retryKey + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      const { lang } = this.props;
      return (
        <div className="mx-auto my-6 max-w-xl rounded-2xl border border-rose-500/40 bg-[#0B1221] p-5 text-slate-100 shadow-2xl sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-extrabold text-white sm:text-lg">
                {lang === 'id'
                  ? 'Gangguan Mesin Pertandingan Terdeteksi'
                  : 'Match Engine Runtime Interruption Detected'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {lang === 'id'
                  ? 'Data karier Anda tetap aman. Anda dapat memulihkan pertandingan dan mensimulasikan hasil secara cepat atau mencoba memuat ulang lapangan 2D.'
                  : 'Your career save is completely safe. You can recover and quick-simulate the match result immediately or retry loading the 2D pitch.'}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-800 bg-[#060B14] p-3 font-mono text-[11px] text-rose-300 break-words">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {lang === 'id' ? 'Diagnostik Error' : 'Error Diagnostic'}
            </div>
            {this.state.errorMessage}
          </div>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={this.handleRecoverAndQuickSim}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 font-display text-xs font-extrabold uppercase tracking-wider text-slate-950 transition-colors hover:bg-emerald-400"
            >
              <FastForward className="h-4 w-4" />
              <span>
                {lang === 'id'
                  ? 'Pulihkan & Simulasikan Cepat'
                  : 'Recover & Quick Simulate'}
              </span>
            </button>
            <button
              type="button"
              onClick={this.handleRetryPitch}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{lang === 'id' ? 'Coba Muat Ulang' : 'Retry 2D Pitch'}</span>
            </button>
          </div>
        </div>
      );
    }

    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}
