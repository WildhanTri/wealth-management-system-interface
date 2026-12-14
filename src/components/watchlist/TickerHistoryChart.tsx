import React, { useId, useMemo, useState } from 'react';
import {
  Activity,
  BarChart2,
  CandlestickChart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { StockHistoryResult, StockHistoryTimeframe } from '../../types';
import { formatRupiah } from '../../utils/financialCalculations';

interface TickerHistoryChartProps {
  ticker: string;
  history: StockHistoryResult | null;
  timeframe: StockHistoryTimeframe;
  onChangeTimeframe: (tf: StockHistoryTimeframe) => void;
  isLoading?: boolean;
  targetBuyPrice?: number | null;
  targetSellPrice?: number | null;
}

type ChartDisplayMode = 'area' | 'candle';

const TIMEFRAMES: StockHistoryTimeframe[] = ['1W', '1M', '3M', '6M', '1Y', 'ALL'];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  return `${MONTHS[monthIdx] || parts[1]} ${day}`;
}

function formatAxisPrice(val: number): string {
  if (val >= 1000) {
    return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val);
  }
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(val);
}

function formatCompactVolume(vol: number | null | undefined): string {
  if (vol === null || vol === undefined) return '—';
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)}B`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1)}K`;
  return new Intl.NumberFormat('id-ID').format(vol);
}

export const TickerHistoryChart: React.FC<TickerHistoryChartProps> = ({
  ticker,
  history,
  timeframe,
  onChangeTimeframe,
  isLoading = false,
  targetBuyPrice,
  targetSellPrice,
}) => {
  const gradId = useId().replace(/:/g, '');
  const [chartMode, setChartMode] = useState<ChartDisplayMode>('area');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const points = useMemo(() => history?.points ?? [], [history?.points]);

  const hasOhlc = useMemo(
    () => points.some((p) => p.open !== null && p.high !== null && p.low !== null),
    [points]
  );

  const hasVolume = useMemo(
    () => points.some((p) => p.volume !== null && p.volume > 0),
    [points]
  );

  const effectiveMode: ChartDisplayMode = chartMode === 'candle' && hasOhlc ? 'candle' : 'area';

  const summary = history?.summary;
  const periodChangePct = summary?.changePct ?? null;
  const isBullish = periodChangePct !== null ? periodChangePct >= 0 : true;

  const strokeColor = isBullish ? '#059669' : '#E11D48';
  const fillTop = isBullish ? 'rgba(16, 185, 129, 0.25)' : 'rgba(225, 29, 72, 0.22)';
  const fillBottom = isBullish ? 'rgba(16, 185, 129, 0.01)' : 'rgba(225, 29, 72, 0.01)';

  // SVG dimensions
  const width = 820;
  const height = hasVolume ? 310 : 260;
  const padLeft = 18;
  const padRight = 72;
  const padTop = 22;
  const volumeHeight = hasVolume ? 44 : 0;
  const padBottom = 30 + volumeHeight;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const bounds = useMemo(() => {
    if (points.length === 0) return { min: 0, max: 100, maxVol: 1 };
    let min = Infinity;
    let max = -Infinity;
    let maxVol = 0;

    for (const pt of points) {
      const lo = pt.low ?? pt.close;
      const hi = pt.high ?? pt.close;
      if (lo < min) min = lo;
      if (hi > max) max = hi;
      if (pt.volume && pt.volume > maxVol) maxVol = pt.volume;
    }

    // Include target prices in view only if reasonably close (within 35% of range) so chart doesn't flatten
    const rawSpan = Math.max(1, max - min);
    if (
      targetBuyPrice &&
      targetBuyPrice >= min - rawSpan * 0.35 &&
      targetBuyPrice <= max + rawSpan * 0.35
    ) {
      min = Math.min(min, targetBuyPrice);
      max = Math.max(max, targetBuyPrice);
    }
    if (
      targetSellPrice &&
      targetSellPrice >= min - rawSpan * 0.35 &&
      targetSellPrice <= max + rawSpan * 0.35
    ) {
      min = Math.min(min, targetSellPrice);
      max = Math.max(max, targetSellPrice);
    }

    const paddedSpan = max - min || max * 0.05 || 1;
    return {
      min: Math.max(0, min - paddedSpan * 0.08),
      max: max + paddedSpan * 0.08,
      maxVol: maxVol || 1,
    };
  }, [points, targetBuyPrice, targetSellPrice]);

  const toX = (idx: number) => {
    if (points.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (points.length - 1)) * plotW;
  };

  const toY = (val: number) => {
    const span = bounds.max - bounds.min || 1;
    return padTop + plotH - ((val - bounds.min) / span) * plotH;
  };

  const yTicks = useMemo(() => {
    const count = 4;
    const step = (bounds.max - bounds.min) / count;
    return Array.from({ length: count + 1 }, (_, i) => bounds.min + i * step);
  }, [bounds]);

  const xTickIndices = useMemo(() => {
    if (points.length === 0) return [];
    if (points.length <= 6) return points.map((_, i) => i);
    const steps = 5;
    const indices = new Set<number>();
    for (let i = 0; i <= steps; i++) {
      indices.add(Math.round((i / steps) * (points.length - 1)));
    }
    return [...indices];
  }, [points]);

  const activeIdx =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < points.length
      ? hoveredIndex
      : points.length - 1;
  const activePoint = points[activeIdx] || null;

  const activeDeltaPct =
    activePoint && points[0] && points[0].close > 0
      ? ((activePoint.close - points[0].close) / points[0].close) * 100
      : null;

  const linePath = useMemo(() => {
    if (points.length < 2) return '';
    return points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(pt.close).toFixed(1)}`)
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, bounds]);

  const areaPath = useMemo(() => {
    if (points.length < 2) return '';
    const baseY = (padTop + plotH).toFixed(1);
    return `${linePath} L ${toX(points.length - 1).toFixed(1)} ${baseY} L ${toX(0).toFixed(1)} ${baseY} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linePath, points.length, plotH]);

  const handlePointerMove = (clientX: number, rect: DOMRect) => {
    if (points.length === 0) return;
    const svgX = ((clientX - rect.left) / Math.max(1, rect.width)) * width;
    const ratio = Math.max(0, Math.min(1, (svgX - padLeft) / Math.max(1, plotW)));
    setHoveredIndex(Math.round(ratio * (points.length - 1)));
  };

  const candleWidth = Math.max(3, Math.min(12, (plotW / Math.max(1, points.length)) * 0.62));

  return (
    <div className="bento-card sd-chart-card">
      {/* Chart Header */}
      <div className="sd-chart-topbar">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              Historical Price Chart
            </h2>
            {history && (
              <span className="wl-pill wl-pill--neutral" style={{ fontSize: '10.5px' }}>
                {history.interval === 'daily' ? 'Daily OHLCV' : 'Weekly Close'}
              </span>
            )}
          </div>

          {activePoint ? (
            <div className="sd-chart-readout tabular-nums">
              <span className="sd-chart-readout-price">{formatRupiah(activePoint.close)}</span>
              {activeDeltaPct !== null && (
                <span
                  className={`wl-pill ${activeDeltaPct >= 0 ? 'wl-pill--positive' : 'wl-pill--negative'}`}
                >
                  {activeDeltaPct >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  {activeDeltaPct >= 0 ? '+' : ''}
                  {activeDeltaPct.toFixed(2)}% ({timeframe})
                </span>
              )}
              <span className="sd-chart-readout-date">
                {activePoint.date}
                {activePoint.open !== null && activePoint.high !== null && activePoint.low !== null
                  ? ` · O ${formatAxisPrice(activePoint.open)} · H ${formatAxisPrice(activePoint.high)} · L ${formatAxisPrice(activePoint.low)}`
                  : ''}
                {activePoint.volume !== null ? ` · Vol ${formatCompactVolume(activePoint.volume)}` : ''}
              </span>
            </div>
          ) : (
            <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Pluggable historical series for {ticker} ({timeframe})
            </p>
          )}
        </div>

        {/* Timeframe & Chart Type Controls */}
        <div className="sd-chart-controls">
          <div className="wl-layout-toggle" role="group" aria-label="Chart display type">
            <button
              type="button"
              className="wl-layout-btn"
              aria-pressed={effectiveMode === 'area'}
              onClick={() => setChartMode('area')}
            >
              <Activity size={13} />
              <span>Line</span>
            </button>
            <button
              type="button"
              className="wl-layout-btn"
              aria-pressed={effectiveMode === 'candle'}
              disabled={!hasOhlc}
              title={
                hasOhlc
                  ? 'Switch to OHLC Candlestick chart'
                  : 'Candlestick requires daily OHLC data (History tab or OHLCV provider)'
              }
              style={{ opacity: hasOhlc ? 1 : 0.45, cursor: hasOhlc ? 'pointer' : 'not-allowed' }}
              onClick={() => setChartMode('candle')}
            >
              <CandlestickChart size={13} />
              <span>Candle</span>
            </button>
          </div>

          <div className="wl-layout-toggle" role="group" aria-label="Historical timeframe">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                className="wl-layout-btn"
                aria-pressed={timeframe === tf}
                onClick={() => {
                  setHoveredIndex(null);
                  onChangeTimeframe(tf);
                }}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main SVG Plot or Empty State */}
      {isLoading ? (
        <div className="sd-chart-empty">
          <BarChart2 size={24} color="var(--primary)" />
          <span>Loading {timeframe} historical chart for {ticker}...</span>
        </div>
      ) : points.length < 2 ? (
        <div className="sd-chart-empty">
          <BarChart2 size={26} color="var(--text-muted)" />
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '14px' }}>
            Historical Data Not Available Yet
          </div>
          <p style={{ maxWidth: '520px', fontSize: '12.5px', color: 'var(--text-muted)', margin: 0 }}>
            {history?.warning ||
              'Populate Column O (History 52W) or a History tab (Ticker, Date, Open, High, Low, Close, Volume) in your Google Sheet, or connect an OHLCV provider in the backend.'}
          </p>
        </div>
      ) : (
        <div className="sd-chart-canvas">
          <svg
            width="100%"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`${ticker} ${timeframe} historical price chart`}
            onMouseMove={(e) => handlePointerMove(e.clientX, e.currentTarget.getBoundingClientRect())}
            onMouseLeave={() => setHoveredIndex(null)}
            onTouchMove={(e) => {
              if (e.touches[0]) {
                handlePointerMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect());
              }
            }}
            onTouchEnd={() => setHoveredIndex(null)}
            style={{ display: 'block', cursor: 'crosshair', touchAction: 'pan-y' }}
          >
            <defs>
              <linearGradient id={`sd-grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={fillTop} />
                <stop offset="100%" stopColor={fillBottom} />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines + right Y-axis labels */}
            {yTicks.map((val, idx) => {
              const y = toY(val);
              return (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#E5EFE9"
                    strokeWidth="1"
                  />
                  <text
                    x={width - padRight + 8}
                    y={y + 4}
                    fontSize="10.5"
                    fill="#758E81"
                    fontFamily="var(--font-mono)"
                  >
                    {formatAxisPrice(val)}
                  </text>
                </g>
              );
            })}

            {/* Target Buy Price horizontal guide */}
            {targetBuyPrice &&
              targetBuyPrice >= bounds.min &&
              targetBuyPrice <= bounds.max && (
                <g>
                  <line
                    x1={padLeft}
                    y1={toY(targetBuyPrice)}
                    x2={width - padRight}
                    y2={toY(targetBuyPrice)}
                    stroke="#059669"
                    strokeWidth="1.25"
                    strokeDasharray="5 4"
                  />
                  <text
                    x={padLeft + 6}
                    y={toY(targetBuyPrice) - 5}
                    fontSize="10"
                    fontWeight="700"
                    fill="#059669"
                  >
                    Buy Target {formatRupiah(targetBuyPrice)}
                  </text>
                </g>
              )}

            {/* Target Sell Price horizontal guide */}
            {targetSellPrice &&
              targetSellPrice >= bounds.min &&
              targetSellPrice <= bounds.max && (
                <g>
                  <line
                    x1={padLeft}
                    y1={toY(targetSellPrice)}
                    x2={width - padRight}
                    y2={toY(targetSellPrice)}
                    stroke="#D97706"
                    strokeWidth="1.25"
                    strokeDasharray="5 4"
                  />
                  <text
                    x={padLeft + 6}
                    y={toY(targetSellPrice) - 5}
                    fontSize="10"
                    fontWeight="700"
                    fill="#B45309"
                  >
                    Sell Target {formatRupiah(targetSellPrice)}
                  </text>
                </g>
              )}

            {/* Optional Volume Histogram */}
            {hasVolume &&
              points.map((pt, i) => {
                if (!pt.volume) return null;
                const barH = (pt.volume / bounds.maxVol) * (volumeHeight - 10);
                const x = toX(i) - candleWidth / 2;
                const y = height - 24 - barH;
                const up = pt.open !== null ? pt.close >= pt.open : true;
                return (
                  <rect
                    key={`vol-${pt.date}-${i}`}
                    x={x}
                    y={y}
                    width={candleWidth}
                    height={Math.max(1, barH)}
                    rx="1.5"
                    fill={up ? 'rgba(16, 185, 129, 0.28)' : 'rgba(225, 29, 72, 0.26)'}
                  />
                );
              })}

            {/* Area/Line OR Candlestick Series */}
            {effectiveMode === 'area' ? (
              <>
                <path d={areaPath} fill={`url(#sd-grad-${gradId})`} />
                <path
                  d={linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            ) : (
              points.map((pt, i) => {
                const open = pt.open ?? pt.close;
                const high = pt.high ?? Math.max(open, pt.close);
                const low = pt.low ?? Math.min(open, pt.close);
                const x = toX(i);
                const isUp = pt.close >= open;
                const color = isUp ? '#059669' : '#E11D48';
                const bodyTop = toY(Math.max(open, pt.close));
                const bodyBottom = toY(Math.min(open, pt.close));
                const bodyH = Math.max(2, bodyBottom - bodyTop);
                return (
                  <g key={`c-${pt.date}-${i}`}>
                    <line
                      x1={x}
                      y1={toY(high)}
                      x2={x}
                      y2={toY(low)}
                      stroke={color}
                      strokeWidth="1.5"
                    />
                    <rect
                      x={x - candleWidth / 2}
                      y={bodyTop}
                      width={candleWidth}
                      height={bodyH}
                      rx="1.5"
                      fill={color}
                    />
                  </g>
                );
              })
            )}

            {/* Hover crosshair & active marker */}
            {activePoint && (
              <g>
                <line
                  x1={toX(activeIdx)}
                  y1={padTop}
                  x2={toX(activeIdx)}
                  y2={padTop + plotH}
                  stroke={isBullish ? 'rgba(5, 150, 105, 0.35)' : 'rgba(225, 29, 72, 0.35)'}
                  strokeWidth="1.25"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={toX(activeIdx)}
                  cy={toY(activePoint.close)}
                  r="7"
                  fill={isBullish ? 'rgba(16, 185, 129, 0.22)' : 'rgba(225, 29, 72, 0.20)'}
                />
                <circle
                  cx={toX(activeIdx)}
                  cy={toY(activePoint.close)}
                  r="4"
                  fill={strokeColor}
                  stroke="#FFFFFF"
                  strokeWidth="1.75"
                />
              </g>
            )}

            {/* X-axis date labels */}
            {xTickIndices.map((idx) => (
              <text
                key={`x-${idx}`}
                x={toX(idx)}
                y={height - 6}
                textAnchor="middle"
                fontSize="10.5"
                fill="#758E81"
                fontFamily="var(--font-sans)"
              >
                {formatShortDate(points[idx].date)}
              </text>
            ))}
          </svg>
        </div>
      )}

      {/* Period Summary Footer */}
      {summary && points.length >= 2 && (
        <div className="sd-chart-summary">
          <div className="sd-chart-summary-item">
            <span className="sd-chart-summary-label">Period Open</span>
            <strong className="tabular-nums">
              {summary.startPrice !== null ? formatRupiah(summary.startPrice) : '—'}
            </strong>
          </div>
          <div className="sd-chart-summary-item">
            <span className="sd-chart-summary-label">Period High</span>
            <strong className="tabular-nums">
              {summary.periodHigh !== null ? formatRupiah(summary.periodHigh) : '—'}
            </strong>
          </div>
          <div className="sd-chart-summary-item">
            <span className="sd-chart-summary-label">Period Low</span>
            <strong className="tabular-nums">
              {summary.periodLow !== null ? formatRupiah(summary.periodLow) : '—'}
            </strong>
          </div>
          <div className="sd-chart-summary-item">
            <span className="sd-chart-summary-label">Avg Volume</span>
            <strong className="tabular-nums">{formatCompactVolume(summary.avgVolume)}</strong>
          </div>
        </div>
      )}
    </div>
  );
};
