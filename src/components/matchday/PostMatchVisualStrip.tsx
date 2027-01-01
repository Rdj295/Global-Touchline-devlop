import React, { useMemo, useState } from 'react';
import { Activity, Crosshair, Flame } from 'lucide-react';
import type { Club, Language, MatchRecord, MatchShot } from '../../types/game';
import { buildCumulativeXgTimeline } from '../../engine/tacticsIntelligenceEngine';
import { PlayerHeatmapPanel } from '../PlayerHeatmapPanel';

type VisualStripTab = 'SHOT_MAP' | 'XG_TIMELINE' | 'HEATMAP';

interface PostMatchVisualStripProps {
  shots: MatchShot[];
  finalRecord: MatchRecord | null;
  homeClub: Club;
  awayClub: Club;
  lang: Language;
}

function outcomeMeta(outcome: MatchShot['outcome'], lang: Language) {
  switch (outcome) {
    case 'Goal':
      return {
        label: lang === 'id' ? 'Gol' : 'Goal',
        fill: '#10B981',
        stroke: '#D1FAE5',
        textCls: 'text-[#10B981]',
      };
    case 'Saved':
      return {
        label: lang === 'id' ? 'Ditepis' : 'Saved',
        fill: '#38BDF8',
        stroke: '#E0F2FE',
        textCls: 'text-[#38BDF8]',
      };
    case 'Blocked':
      return {
        label: lang === 'id' ? 'Diblok' : 'Blocked',
        fill: '#F59E0B',
        stroke: '#FEF3C7',
        textCls: 'text-amber-300',
      };
    default:
      return {
        label: lang === 'id' ? 'Melenceng' : 'Off Target',
        fill: '#64748B',
        stroke: '#CBD5E1',
        textCls: 'text-slate-300',
      };
  }
}

export const PostMatchVisualStrip: React.FC<PostMatchVisualStripProps> = ({
  shots,
  finalRecord,
  homeClub,
  awayClub,
  lang,
}) => {
  const isId = lang === 'id';
  const [activeTab, setActiveTab] = useState<VisualStripTab>('SHOT_MAP');
  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);

  const xgData = useMemo(
    () => buildCumulativeXgTimeline(shots, homeClub.id, awayClub.id),
    [shots, homeClub.id, awayClub.id],
  );

  const selectedShot = useMemo(
    () => shots.find((s) => s.id === selectedShotId) ?? shots[shots.length - 1] ?? null,
    [shots, selectedShotId],
  );

  const chartW = 300;
  const chartH = 110;
  const padL = 26;
  const padR = 10;
  const padT = 10;
  const padB = 20;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const toX = (min: number) => padL + (min / Math.max(1, xgData.maxMinute)) * plotW;
  const toY = (xg: number) => padT + plotH - (xg / Math.max(0.1, xgData.maxXg)) * plotH;

  const homePath = xgData.points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.minute).toFixed(1)} ${toY(pt.homeXg).toFixed(1)}`)
    .join(' ');
  const awayPath = xgData.points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.minute).toFixed(1)} ${toY(pt.awayXg).toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-2 rounded-lg border border-slate-800/80 bg-[#070D1A] p-2.5">
      {/* 3-Mode Selector */}
      <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-800 bg-[#0E172A] p-0.5">
        <button
          type="button"
          onClick={() => setActiveTab('SHOT_MAP')}
          className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded text-[10.5px] font-bold transition-colors whitespace-nowrap ${
            activeTab === 'SHOT_MAP'
              ? 'bg-[#070D1A] text-[#10B981]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Crosshair className="h-3 w-3" />
          <span>{isId ? 'Shot Map' : 'Shot Map'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('XG_TIMELINE')}
          className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded text-[10.5px] font-bold transition-colors whitespace-nowrap ${
            activeTab === 'XG_TIMELINE'
              ? 'bg-[#070D1A] text-[#38BDF8]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Activity className="h-3 w-3" />
          <span>xG Race</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('HEATMAP')}
          className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded text-[10.5px] font-bold transition-colors whitespace-nowrap ${
            activeTab === 'HEATMAP'
              ? 'bg-[#070D1A] text-amber-300'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Flame className="h-3 w-3" />
          <span>Heatmap</span>
        </button>
      </div>

      {/* Tab Body */}
      {activeTab === 'SHOT_MAP' && (
        <div className="space-y-1.5">
          {shots.length === 0 ? (
            <div className="py-5 text-center text-[11px] text-slate-500">
              {isId ? 'Belum ada data tembakan.' : 'No shot data recorded.'}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between px-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                <span className="text-[#10B981]">
                  {homeClub.shortName} {xgData.homeShots} ({xgData.homeOnTarget} SOT)
                </span>
                <span className="text-[#38BDF8]">
                  {awayClub.shortName} {xgData.awayShots} ({xgData.awayOnTarget} SOT)
                </span>
              </div>
              <svg
                viewBox="0 0 100 62"
                className="w-full rounded border border-slate-800 bg-[#0B231D]"
              >
                {/* Horizontal Pitch Lines */}
                <g stroke="rgba(226,232,240,0.2)" strokeWidth="0.45" fill="none">
                  <rect x="2" y="2" width="96" height="58" />
                  <line x1="50" y1="2" x2="50" y2="60" />
                  <circle cx="50" cy="31" r="7.5" />
                  {/* Left Box (Home attacks right, Away shoots here) */}
                  <rect x="2" y="13" width="15" height="36" />
                  <rect x="2" y="22" width="5.5" height="18" />
                  {/* Right Box (Home shoots here) */}
                  <rect x="83" y="13" width="15" height="36" />
                  <rect x="92.5" y="22" width="5.5" height="18" />
                </g>

                {shots.map((s) => {
                  const isHome = s.clubId === homeClub.id;
                  // Home shoots toward x=98; Away mirrored toward x=2
                  const rawX = Math.max(4, Math.min(96, s.x));
                  const plotX = isHome ? rawX : 100 - rawX;
                  const plotY = 2 + (Math.max(4, Math.min(96, s.y)) / 100) * 58;
                  const r = Math.max(1.5, Math.min(4.2, 1.3 + s.xG * 4.5));
                  const meta = outcomeMeta(s.outcome, lang);
                  const isSel = selectedShot?.id === s.id;
                  return (
                    <circle
                      key={s.id}
                      cx={plotX}
                      cy={plotY}
                      r={r}
                      fill={meta.fill}
                      fillOpacity={s.outcome === 'Goal' ? 0.92 : 0.62}
                      stroke={isSel ? '#FFFFFF' : meta.stroke}
                      strokeWidth={isSel ? '0.9' : '0.35'}
                      className="cursor-pointer"
                      onClick={() => setSelectedShotId(s.id)}
                    />
                  );
                })}
              </svg>
              {selectedShot && (
                <div className="flex flex-wrap items-center justify-between gap-1 px-0.5 text-[10.5px]">
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-bold text-slate-300 tabular-nums">
                      {selectedShot.minute}&apos;
                    </span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="font-semibold text-white">{selectedShot.playerName}</span>
                  </div>
                  <div className="shrink-0 font-mono tabular-nums">
                    <span className={outcomeMeta(selectedShot.outcome, lang).textCls}>
                      {outcomeMeta(selectedShot.outcome, lang).label}
                    </span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="text-slate-300">xG {selectedShot.xG.toFixed(2)}</span>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 px-0.5 text-[9.5px] text-slate-400">
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#10B981]" />
                  {isId ? 'Gol' : 'Goal'}
                </span>
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#38BDF8]" />
                  {isId ? 'Tepis' : 'Saved'}
                </span>
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#F59E0B]" />
                  {isId ? 'Blok' : 'Blocked'}
                </span>
                <span>
                  <span className="mr-1 inline-block h-2 w-2 rounded-full bg-slate-500" />
                  {isId ? 'Melenceng' : 'Off Target'}
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'XG_TIMELINE' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5 font-mono text-[10.5px] tabular-nums">
            <span className="font-semibold text-[#10B981]">
              {homeClub.shortName} {xgData.homeXg.toFixed(2)} xG
            </span>
            <span className="font-semibold text-[#38BDF8]">
              {awayClub.shortName} {xgData.awayXg.toFixed(2)} xG
            </span>
          </div>
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="w-full rounded border border-slate-800 bg-[#0A1222]"
          >
            {/* Grid lines */}
            {[0, 0.5, 1].map((frac) => {
              const y = padT + plotH - frac * plotH;
              const val = (frac * xgData.maxXg).toFixed(1);
              return (
                <g key={frac}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={chartW - padR}
                    y2={y}
                    stroke="rgba(148,163,184,0.14)"
                    strokeWidth="0.8"
                  />
                  <text
                    x={padL - 4}
                    y={y + 3}
                    fill="#64748B"
                    fontSize="8"
                    textAnchor="end"
                  >
                    {val}
                  </text>
                </g>
              );
            })}
            {[0, 45, xgData.maxMinute].map((m) => (
              <g key={m}>
                <line
                  x1={toX(m)}
                  y1={padT}
                  x2={toX(m)}
                  y2={padT + plotH}
                  stroke="rgba(148,163,184,0.14)"
                  strokeWidth="0.8"
                  strokeDasharray={m === 45 ? '2 2' : undefined}
                />
                <text
                  x={toX(m)}
                  y={chartH - 5}
                  fill="#64748B"
                  fontSize="8"
                  textAnchor="middle"
                >
                  {m}&apos;
                </text>
              </g>
            ))}

            {/* Step Lines */}
            <path d={homePath} fill="none" stroke="#10B981" strokeWidth="2" />
            <path d={awayPath} fill="none" stroke="#38BDF8" strokeWidth="2" />

            {/* Goal Dots */}
            {xgData.goals.map((g) => (
              <circle
                key={g.id}
                cx={toX(g.minute)}
                cy={toY(g.cumXg)}
                r="3.2"
                fill={g.side === 'home' ? '#10B981' : '#38BDF8'}
                stroke="#FFFFFF"
                strokeWidth="1"
              />
            ))}
          </svg>
        </div>
      )}

      {activeTab === 'HEATMAP' && (
        <div className="max-h-[380px] overflow-y-auto overscroll-contain rounded">
          {finalRecord ? (
            <PlayerHeatmapPanel
              match={finalRecord}
              homeClub={homeClub}
              awayClub={awayClub}
              lang={lang}
              compact
            />
          ) : (
            <div className="py-5 text-center text-[11px] text-slate-400">
              {isId
                ? 'Menyimpan telemetri heatmap... buka Analitik Lengkap untuk detail.'
                : 'Finalizing heatmap telemetry... open Full Report for details.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
