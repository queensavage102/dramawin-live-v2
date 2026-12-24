import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Coins,
  Compass,
  Crown,
  Eye,
  Film,
  Flame,
  Globe,
  Layers,
  Loader2,
  Monitor,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  TrendingUp,
  Tv,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  fetchTrafficInsightsDashboard,
  toAnalyticsDayKey,
} from '../services/analyticsService';
import {
  AnalyticsConversionKey,
  AnalyticsPageKey,
  DailyTrafficPoint,
  TrafficDateFilter,
  TrafficDateRangePreset,
  TrafficInsightsDashboardData,
} from '../types';

interface AdminTrafficInsightsPanelProps {
  unlocked: boolean;
  adminAuthReady?: boolean;
}

const PRESET_OPTIONS: { id: TrafficDateRangePreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom' },
];

function getPageIcon(key: AnalyticsPageKey) {
  switch (key) {
    case 'home':
      return Globe;
    case 'ai_short_dramas':
      return Flame;
    case 'video_page':
      return Play;
    case 'watch_lobby':
      return Tv;
    case 'creator_profile':
      return Users;
    case 'creator_discovery':
      return Compass;
    case 'rewards':
      return Coins;
    default:
      return Layers;
  }
}

function getConversionIcon(key: AnalyticsConversionKey) {
  switch (key) {
    case 'visit':
      return Eye;
    case 'video_play':
      return Play;
    case 'coin_claim':
      return Coins;
    case 'registration':
      return UserCheck;
    case 'creator_follow':
      return Sparkles;
    case 'watch_room_create':
      return Tv;
    case 'watch_room_join':
      return Users;
    default:
      return Activity;
  }
}

const DailyVisitorChart: React.FC<{ data: DailyTrafficPoint[] }> = ({ data }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartStats = useMemo(() => {
    const maxVal = Math.max(
      4,
      ...data.map((d) => Math.max(d.sessions, d.uniqueVisitors))
    );
    return { maxVal };
  }, [data]);

  const activePoint =
    hoveredIdx !== null && data[hoveredIdx]
      ? data[hoveredIdx]
      : data[data.length - 1] || null;

  if (data.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center rounded-xl bg-[#0D0B0E] border border-white/[0.06] text-xs text-[#94A3B8]">
        No daily visit history recorded in this date range yet.
      </div>
    );
  }

  const svgWidth = Math.max(520, data.length * 36);
  const svgHeight = 200;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const barGroupW = plotW / Math.max(1, data.length);
  const barWidth = Math.max(6, Math.min(20, barGroupW * 0.44));

  const visitorLinePoints = data
    .map((point, idx) => {
      const cx = padLeft + barGroupW * idx + barGroupW / 2;
      const cy =
        padTop + plotH - (point.uniqueVisitors / chartStats.maxVal) * plotH;
      return `${cx},${cy}`;
    })
    .join(' ');

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="space-y-3">
      {/* Legend + Active Day Inspection Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3.5 text-[11px] text-[#CBD5E1]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500/80" />
            <span>Sessions</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48]" />
            <span>Unique Visitors</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400/85" />
            <span>Registered</span>
          </span>
        </div>

        {activePoint && (
          <div className="inline-flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 font-mono-num text-[11px]">
            <span className="font-bold text-[#FDA4AF]">{activePoint.label}</span>
            <span className="text-slate-300">
              Visitors: <strong className="text-white">{activePoint.uniqueVisitors}</strong>
            </span>
            <span className="text-indigo-300">
              Sessions: <strong className="text-white">{activePoint.sessions}</strong>
            </span>
            <span className="text-emerald-300">
              Registered: <strong className="text-white">{activePoint.registeredUsers}</strong>
            </span>
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto pb-1">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full min-w-[480px] h-52 select-none"
          role="img"
          aria-label="Daily unique visitors and sessions chart"
        >
          {/* Horizontal gridlines */}
          {gridTicks.map((ratio) => {
            const y = padTop + plotH - ratio * plotH;
            const labelVal = Math.round(ratio * chartStats.maxVal);
            return (
              <g key={`grid-${ratio}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="rgba(255,255,255,0.07)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="9.5"
                  className="font-mono-num"
                >
                  {labelVal}
                </text>
              </g>
            );
          })}

          {/* Session & Registered Bars */}
          {data.map((point, idx) => {
            const cx = padLeft + barGroupW * idx + barGroupW / 2;
            const sessionH = (point.sessions / chartStats.maxVal) * plotH;
            const regH = (point.registeredUsers / chartStats.maxVal) * plotH;
            const isHovered = hoveredIdx === idx;
            const showLabel =
              data.length <= 10 ||
              idx === 0 ||
              idx === data.length - 1 ||
              idx % Math.ceil(data.length / 8) === 0;

            return (
              <g
                key={point.dayKey}
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
                className="cursor-pointer"
              >
                {isHovered && (
                  <rect
                    x={padLeft + barGroupW * idx}
                    y={padTop}
                    width={barGroupW}
                    height={plotH}
                    fill="rgba(225,29,72,0.08)"
                    rx={4}
                  />
                )}
                {/* Total Sessions Bar */}
                <rect
                  x={cx - barWidth / 2}
                  y={padTop + plotH - Math.max(sessionH, point.sessions > 0 ? 3 : 0)}
                  width={barWidth}
                  height={Math.max(sessionH, point.sessions > 0 ? 3 : 0)}
                  rx={3}
                  fill={isHovered ? '#818CF8' : 'rgba(99, 102, 241, 0.55)'}
                />
                {/* Registered Subset Bar */}
                {point.registeredUsers > 0 && (
                  <rect
                    x={cx - barWidth / 2}
                    y={padTop + plotH - Math.max(regH, 3)}
                    width={barWidth}
                    height={Math.max(regH, 3)}
                    rx={3}
                    fill="#34D399"
                  />
                )}
                {showLabel && (
                  <text
                    x={cx}
                    y={svgHeight - 8}
                    textAnchor="middle"
                    fill={isHovered ? '#FDA4AF' : '#94A3B8'}
                    fontSize="9.5"
                    className="font-mono-num"
                  >
                    {point.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Unique Visitors Gold Trend Line */}
          {data.length > 1 && (
            <polyline
              fill="none"
              stroke="#E11D48"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={visitorLinePoints}
            />
          )}

          {/* Unique Visitors Data Dots */}
          {data.map((point, idx) => {
            const cx = padLeft + barGroupW * idx + barGroupW / 2;
            const cy =
              padTop + plotH - (point.uniqueVisitors / chartStats.maxVal) * plotH;
            const isHovered = hoveredIdx === idx;
            return (
              <circle
                key={`dot-${point.dayKey}`}
                cx={cx}
                cy={cy}
                r={isHovered ? 4.5 : 3}
                fill="#FDA4AF"
                stroke="#0D0B0E"
                strokeWidth="1.5"
                pointerEvents="none"
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const AdminTrafficInsightsPanel: React.FC<AdminTrafficInsightsPanelProps> = ({
  unlocked,
  adminAuthReady = true,
}) => {
  const todayKey = useMemo(() => toAnalyticsDayKey(), []);
  const [preset, setPreset] = useState<TrafficDateRangePreset>('30d');
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 13);
    return toAnalyticsDayKey(d);
  });
  const [customEnd, setCustomEnd] = useState<string>(todayKey);

  const [data, setData] = useState<TrafficInsightsDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const filter: TrafficDateFilter = useMemo(
    () => ({
      preset,
      startDate: preset === 'custom' ? customStart : undefined,
      endDate: preset === 'custom' ? customEnd : undefined,
    }),
    [preset, customStart, customEnd]
  );

  const loadAnalytics = useCallback(async () => {
    if (!unlocked || !adminAuthReady) return;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchTrafficInsightsDashboard(filter);
      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load visitor analytics right now. Verify your Admin Firebase connection.'
      );
    } finally {
      setLoading(false);
    }
  }, [unlocked, adminAuthReady, filter]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  if (!unlocked) return null;

  const maxPageSessions = Math.max(
    1,
    ...(data?.popularPages.map((p) => p.sessions) || [1])
  );

  return (
    <section
      aria-labelledby="traffic-insights-heading"
      className="rounded-2xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-4 sm:p-6 space-y-5"
    >
      {/* Header + Date Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-indigo-500/20">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 via-rose-600 to-[#E11D48] text-white flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <h2
              id="traffic-insights-heading"
              className="text-lg sm:text-xl font-display font-bold text-[#F1F5F9]"
            >
              Traffic Insights &amp; Visitor Analytics
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E11D48]/15 border border-[#5C1D2E]/50 text-[10px] font-bold uppercase tracking-wider text-[#FDA4AF]">
              <ShieldCheck className="w-3 h-3" />
              Admin Only
            </span>
          </div>
          <p className="text-xs text-[#94A3B8]">
            Privacy-conscious tracking across anonymous visitors, UTM campaigns, page activity, Watch Lobbies &amp; conversion funnels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Analytics date range filter"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#07070B] border border-[#5C1D2E]/50"
          >
            {PRESET_OPTIONS.map((opt) => {
              const active = preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreset(opt.id)}
                  className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 to-orange-600 text-white'
                      : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAnalytics()}
            className="min-h-[38px] px-3 rounded-xl bg-[#13172B] hover:bg-[#1B203B] border border-indigo-400/35 text-xs font-bold text-indigo-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#E11D48] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Custom Date Range Picker */}
      {preset === 'custom' && (
        <div className="rounded-xl bg-[#0D0B0E] border border-indigo-500/25 p-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FDA4AF]">
            <Calendar className="w-4 h-4" />
            <span>Custom Window:</span>
          </div>
          <label className="flex items-center gap-1.5 text-xs text-[#CBD5E1]">
            <span>From</span>
            <input
              type="date"
              value={customStart}
              max={todayKey}
              onChange={(e) => setCustomStart(e.target.value)}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs font-mono-num text-white focus:outline-none focus:border-[#E11D48]"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-[#CBD5E1]">
            <span>To</span>
            <input
              type="date"
              value={customEnd}
              max={todayKey}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#0D0B0E] border border-[#5C1D2E]/50 text-xs font-mono-num text-white focus:outline-none focus:border-[#E11D48]"
            />
          </label>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-950/70 border border-rose-500/50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-rose-100"
        >
          <div className="space-y-0.5">
            <p className="font-bold text-rose-200">Unable to load Traffic Insights</p>
            <p className="text-rose-200/80 break-words">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="min-h-[36px] px-3.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-xs font-bold text-white shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && !data ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[#94A3B8]">
          <Loader2 className="w-6 h-6 text-[#E11D48] animate-spin" />
          <span>Aggregating visitor metrics from Firestore...</span>
        </div>
      ) : data ? (
        <div className="space-y-5">
          {/* 1. Core Visitor Snapshot KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            <div className="rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3.5 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Today&apos;s Visitors
              </p>
              <p className="font-mono-num text-xl sm:text-2xl font-bold text-[#FDA4AF]">
                {data.todayVisitors.toLocaleString()}
              </p>
              <p className="text-[11px] text-[#94A3B8]">Unique browsers today</p>
            </div>

            <div className="rounded-xl bg-[#0D0B0E] border border-indigo-500/25 p-3.5 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Last 7 Days
              </p>
              <p className="font-mono-num text-xl sm:text-2xl font-bold text-white">
                {data.last7DaysVisitors.toLocaleString()}
              </p>
              <p className="text-[11px] text-[#94A3B8]">Unique visitors (7d)</p>
            </div>

            <div className="rounded-xl bg-[#0D0B0E] border border-indigo-500/25 p-3.5 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Last 30 Days
              </p>
              <p className="font-mono-num text-xl sm:text-2xl font-bold text-white">
                {data.last30DaysVisitors.toLocaleString()}
              </p>
              <p className="text-[11px] text-[#94A3B8]">Unique visitors (30d)</p>
            </div>

            <div className="rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3.5 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Total Unique Visitors
              </p>
              <p className="font-mono-num text-xl sm:text-2xl font-bold text-rose-200">
                {data.totalUniqueVisitors.toLocaleString()}
              </p>
              <p className="text-[11px] text-[#94A3B8]">All-time tracked</p>
            </div>

            <div className="col-span-2 sm:col-span-1 rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-3.5 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                Total Sessions
              </p>
              <p className="font-mono-num text-xl sm:text-2xl font-bold text-white">
                {data.totalSessions.toLocaleString()}
              </p>
              <p className="text-[11px] font-mono-num text-[#94A3B8]">
                {data.rangeSessions.toLocaleString()} in selected range
              </p>
            </div>
          </div>

          {/* 2. Filtered Audience Split: Returning, Registered, Anonymous */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="rounded-xl bg-[#101324] border border-indigo-400/25 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-indigo-200">
                <span className="font-semibold">Unique in Range</span>
                <Users className="w-3.5 h-3.5 text-indigo-300" />
              </div>
              <p className="font-mono-num text-xl font-bold text-white">
                {data.rangeUniqueVisitors.toLocaleString()}
              </p>
              <p className="text-[11px] font-mono-num text-[#94A3B8]">
                New: {data.newVisitors.toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-[#101324] border border-[#5C1D2E]/50 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-rose-200">
                <span className="font-semibold">Returning Visitors</span>
                <TrendingUp className="w-3.5 h-3.5 text-rose-300" />
              </div>
              <p className="font-mono-num text-xl font-bold text-white">
                {data.returningVisitors.toLocaleString()}
              </p>
              <p className="text-[11px] font-mono-num text-[#94A3B8]">
                {data.rangeUniqueVisitors > 0
                  ? `${((data.returningVisitors / data.rangeUniqueVisitors) * 100).toFixed(1)}% of range`
                  : '0% of range'}
              </p>
            </div>

            <div className="rounded-xl bg-[#0D1614] border border-emerald-500/30 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-emerald-200">
                <span className="font-semibold">Registered Users</span>
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <p className="font-mono-num text-xl font-bold text-emerald-300">
                {data.registeredUsers.toLocaleString()}
              </p>
              <p className="text-[11px] font-mono-num text-emerald-200/75">
                Active: {data.activeRegisteredUsers.toLocaleString()} ({data.registeredToActiveRatePct}%)
              </p>
            </div>

            <div className="rounded-xl bg-[#14110B] border border-[#5C1D2E]/50 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[#FDA4AF]">
                <span className="font-semibold">Anonymous Visitors</span>
                <Eye className="w-3.5 h-3.5 text-[#E11D48]" />
              </div>
              <p className="font-mono-num text-xl font-bold text-[#FDA4AF]">
                {data.anonymousVisitors.toLocaleString()}
              </p>
              <p className="text-[11px] font-mono-num text-[#94A3B8]">
                No signup required
              </p>
            </div>
          </div>

          {/* 3. Top Performing Campaign Spotlight */}
          {data.topCampaign && (
            <div className="rounded-xl bg-gradient-to-r from-[#2A0C15] via-[#121325] to-[#0D0B0E] border border-[#5C1D2E]/50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg gold-gradient-bg text-[#FFFFFF] flex items-center justify-center shrink-0">
                  <Crown className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#E11D48]">
                    Top Campaign Sending Most Visitors
                  </p>
                  <p className="text-sm sm:text-base font-display font-bold text-white truncate">
                    {data.topCampaign.utmCampaign ||
                      data.topCampaign.refCode ||
                      data.topCampaign.utmSource ||
                      'Partner Campaign'}
                  </p>
                  <p className="text-[11px] text-[#CBD5E1] truncate">
                    Source: {data.topCampaign.utmSource || 'Partner'}
                    {data.topCampaign.utmMedium ? ` · Medium: ${data.topCampaign.utmMedium}` : ''}
                    {data.topCampaign.refCode ? ` · Ref: ${data.topCampaign.refCode}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0 font-mono-num text-xs">
                <div>
                  <span className="block text-[10px] text-[#94A3B8] uppercase">Visitors</span>
                  <strong className="text-base text-[#FDA4AF]">
                    {data.topCampaign.uniqueVisitors.toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span className="block text-[10px] text-[#94A3B8] uppercase">Sessions</span>
                  <strong className="text-base text-white">
                    {data.topCampaign.sessions.toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span className="block text-[10px] text-[#94A3B8] uppercase">Registered</span>
                  <strong className="text-base text-emerald-300">
                    {data.topCampaign.conversionRatePct}%
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* 4. Daily Visitor & Session Chart */}
          <div className="rounded-xl bg-[#0D0B0E] border border-indigo-500/20 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#E11D48]" />
                <h3 className="text-sm font-display font-bold text-white">
                  Daily Visitor &amp; Session Activity
                </h3>
              </div>
              <span className="font-mono-num text-[11px] text-[#94A3B8]">
                {data.rangeStartDay} → {data.rangeEndDay}
              </span>
            </div>
            <DailyVisitorChart data={data.dailySeries} />
          </div>

          {/* 5. Traffic Sources + Popular Pages (2-Column Grid) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Traffic Sources */}
            <div className="rounded-xl bg-[#0D0B0E] border border-indigo-500/20 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ArrowUpRight className="w-4 h-4 text-indigo-400" />
                  <h3 className="text-sm font-display font-bold text-white">
                    Traffic Sources &amp; Referrers
                  </h3>
                </div>
                <span className="text-[11px] font-mono-num text-[#94A3B8]">
                  {data.trafficSources.length} channels
                </span>
              </div>

              {data.trafficSources.length === 0 ? (
                <p className="text-xs text-[#94A3B8] py-4">
                  No traffic source sessions recorded in this range yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.trafficSources.slice(0, 8).map((src) => (
                    <div key={src.sourceLabel} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#F1F5F9] truncate">
                          {src.sourceLabel}
                        </span>
                        <span className="font-mono-num text-[11px] text-[#CBD5E1] shrink-0">
                          <strong className="text-white">{src.uniqueVisitors}</strong> visitors ·{' '}
                          {src.sessions} visits ({src.sharePct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-rose-500 to-[#E11D48]"
                          style={{ width: `${Math.max(4, Math.min(100, src.sharePct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Popular Pages */}
            <div className="rounded-xl bg-[#0D0B0E] border border-indigo-500/20 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#E11D48]" />
                  <h3 className="text-sm font-display font-bold text-white">
                    Popular Pages &amp; Sections
                  </h3>
                </div>
                <span className="text-[11px] font-mono-num text-[#94A3B8]">
                  Deduplicated per session
                </span>
              </div>

              <div className="space-y-2.5">
                {data.popularPages.map((pg) => {
                  const Icon = getPageIcon(pg.pageKey);
                  const barPct = Math.round((pg.sessions / maxPageSessions) * 100);
                  return (
                    <div key={pg.pageKey} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#F1F5F9] min-w-0 truncate">
                          <Icon className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                          <span className="truncate">{pg.label}</span>
                        </span>
                        <span className="font-mono-num text-[11px] text-[#CBD5E1] shrink-0">
                          <strong className="text-[#FDA4AF]">{pg.uniqueVisitors}</strong> visitors ·{' '}
                          {pg.sessions} sessions ({pg.sharePct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#E11D48] to-[#BE123C]"
                          style={{ width: `${pg.sessions > 0 ? Math.max(4, barPct) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 6. Conversion Funnel & Watch Room Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Conversion Funnel */}
            <div className="lg:col-span-7 rounded-xl bg-[#0D0B0E] border border-indigo-500/20 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-display font-bold text-white">
                    Visitor Journey &amp; Conversion Funnel
                  </h3>
                </div>
                <div className="flex items-center gap-2 font-mono-num text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-200">
                    Reg Rate: {data.anonToRegisteredRatePct}%
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-950/70 border border-indigo-400/40 text-indigo-200">
                    Active Reg: {data.registeredToActiveRatePct}%
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {data.conversions.map((step) => {
                  const Icon = getConversionIcon(step.key);
                  return (
                    <div key={step.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#F1F5F9] truncate">
                          <Icon className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
                          <span className="truncate">{step.label}</span>
                        </span>
                        <span className="font-mono-num text-[11px] text-[#CBD5E1] shrink-0">
                          <strong className="text-white">{step.uniqueVisitors}</strong> visitors ·{' '}
                          <span className="text-emerald-300">{step.rateFromVisitPct}%</span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-indigo-400"
                          style={{
                            width: `${step.uniqueVisitors > 0 ? Math.max(4, step.rateFromVisitPct) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Watch Room Activity + Device Breakdown */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl bg-[#0D0B0E] border border-[#5C1D2E]/50 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Tv className="w-4 h-4 text-rose-400" />
                  <h3 className="text-sm font-display font-bold text-white">
                    Watch Room Activity
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-2.5 font-mono-num">
                  <div className="rounded-lg bg-[#0D1020] border border-white/[0.07] p-2.5">
                    <p className="text-[10px] text-[#94A3B8] uppercase">Rooms Created</p>
                    <p className="text-lg font-bold text-white">
                      {data.watchRoomStats.roomsCreatedInRange.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0D1020] border border-white/[0.07] p-2.5">
                    <p className="text-[10px] text-[#94A3B8] uppercase">Rooms Joined</p>
                    <p className="text-lg font-bold text-white">
                      {data.watchRoomStats.roomsJoinedInRange.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0D1020] border border-white/[0.07] p-2.5">
                    <p className="text-[10px] text-[#94A3B8] uppercase">Live Free / VIP</p>
                    <p className="text-base font-bold text-[#FDA4AF]">
                      {data.watchRoomStats.liveFreeRoomsCount} / {data.watchRoomStats.livePaidRoomsCount}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#0D1020] border border-white/[0.07] p-2.5">
                    <p className="text-[10px] text-[#94A3B8] uppercase">Live Viewers</p>
                    <p className="text-base font-bold text-emerald-300">
                      {data.watchRoomStats.activeViewersInRooms.toLocaleString()}
                    </p>
                  </div>
                </div>

                <p className="text-[11px] font-mono-num text-[#94A3B8]">
                  Live Rooms Visibility: {data.watchRoomStats.livePublicRoomsCount} Public ·{' '}
                  {data.watchRoomStats.livePrivateRoomsCount} Private
                </p>
              </div>

              <div className="rounded-xl bg-[#0D0B0E] border border-indigo-500/20 p-4 space-y-2.5">
                <h3 className="text-sm font-display font-bold text-white">
                  Device Breakdown
                </h3>
                <div className="grid grid-cols-3 gap-2 font-mono-num">
                  {data.deviceBreakdown.map((dev) => {
                    const DevIcon =
                      dev.deviceType === 'mobile'
                        ? Smartphone
                        : dev.deviceType === 'tablet'
                          ? Tablet
                          : Monitor;
                    return (
                      <div
                        key={dev.deviceType}
                        className="rounded-lg bg-[#0D1020] border border-white/[0.07] p-2.5 text-center space-y-0.5"
                      >
                        <DevIcon className="w-4 h-4 text-indigo-300 mx-auto" />
                        <p className="text-[11px] text-[#CBD5E1]">{dev.label}</p>
                        <p className="text-sm font-bold text-white">{dev.sessions}</p>
                        <p className="text-[10px] text-[#94A3B8]">{dev.sharePct}%</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 7. UTM Campaigns & Partner Referrals Table */}
          <div className="rounded-xl bg-[#0D0B0E] border border-indigo-500/20 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#E11D48]" />
                <h3 className="text-sm font-display font-bold text-white">
                  UTM Campaigns, Telegram Channels &amp; Partner Referrals
                </h3>
              </div>
              <span className="text-[11px] font-mono-num text-[#94A3B8]">
                {data.campaigns.length} tracked campaigns
              </span>
            </div>

            {data.campaigns.length === 0 ? (
              <p className="text-xs text-[#94A3B8] py-3">
                No UTM campaign parameters (<code className="text-[#FDA4AF]">utm_source</code>,{' '}
                <code className="text-[#FDA4AF]">utm_medium</code>,{' '}
                <code className="text-[#FDA4AF]">utm_campaign</code>) or partner{' '}
                <code className="text-[#FDA4AF]">?ref=</code> links recorded in this window yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#5C1D2E]/50 text-[10px] uppercase tracking-wider text-[#94A3B8]">
                      <th className="py-2 pr-3 font-semibold">Campaign / Partner</th>
                      <th className="py-2 px-3 font-semibold">Source / Medium</th>
                      <th className="py-2 px-3 font-semibold text-right">Visitors</th>
                      <th className="py-2 px-3 font-semibold text-right">Sessions</th>
                      <th className="py-2 px-3 font-semibold text-right">Video Plays</th>
                      <th className="py-2 pl-3 font-semibold text-right">Reg Conv %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] font-mono-num">
                    {data.campaigns.slice(0, 15).map((camp) => (
                      <tr key={camp.campaignKey} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-3 font-sans font-semibold text-white max-w-[200px] truncate">
                          {camp.utmCampaign || camp.refCode || camp.utmSource || 'Campaign'}
                          {camp.refCode && camp.utmCampaign && (
                            <span className="block text-[10px] font-mono-num text-[#94A3B8] truncate">
                              ref: {camp.refCode}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[#CBD5E1]">
                          {camp.utmSource || 'direct'}
                          {camp.utmMedium ? ` / ${camp.utmMedium}` : ''}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#FDA4AF]">
                          {camp.uniqueVisitors}
                        </td>
                        <td className="py-2.5 px-3 text-right text-white">{camp.sessions}</td>
                        <td className="py-2.5 px-3 text-right text-indigo-200">
                          {camp.videoPlays}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-bold text-emerald-300">
                          {camp.conversionRatePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
};
