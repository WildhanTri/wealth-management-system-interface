import React, { useId, useMemo, useState } from 'react';
import { formatRupiah } from '../../utils/financialCalculations';

interface StockPriceChartProps {
  ticker: string;
  price: number | null | undefined;
  prevClose?: number | null;
  open?: number | null;
  low?: number | null;
  high?: number | null;
  low52w?: number | null;
  high52w?: number | null;
  changePct?: number | null;
  history52w?: number[];
  compact?: boolean;
  dense?: boolean;
}

export const StockPriceChart: React.FC<StockPriceChartProps> = ({
  ticker,
  price,
  prevClose,
  open,
  low,
  high,
  low52w,
  high52w,
  changePct,
  history52w,
  compact = false,
  dense = false,
}) => {
  const gradId = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    const valid = (history52w || []).filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0);
    if (valid.length >= 2) {
      // Append current live price if different from last weekly close so endpoint reflects live quote
      if (price !== null && price !== undefined && valid[valid.length - 1] !== price) {
        return [...valid, price];
      }
      return valid;
    }
    return [];
  }, [history52w, price]);

  const hasHistory = series.length >= 2;

  // Color palette aligned with bullish/bearish modern minimalist theme
  const palette = useMemo(() => {
    const isPositive =
      changePct !== null && changePct !== undefined
        ? changePct > 0
        : hasHistory
          ? series[series.length - 1] >= series[0]
          : false;
    const isNegative =
      changePct !== null && changePct !== undefined
        ? changePct < 0
        : hasHistory
          ? series[series.length - 1] < series[0]
          : false;

    if (isPositive) {
      return {
        stroke: '#059669',
        fillTop: 'rgba(16, 185, 129, 0.26)',
        fillBottom: 'rgba(16, 185, 129, 0.01)',
        muted: 'rgba(5, 150, 105, 0.22)',
        dotRing: 'rgba(16, 185, 129, 0.25)',
      };
    }
    if (isNegative) {
      return {
        stroke: '#E11D48',
        fillTop: 'rgba(225, 29, 72, 0.22)',
        fillBottom: 'rgba(225, 29, 72, 0.01)',
        muted: 'rgba(225, 29, 72, 0.20)',
        dotRing: 'rgba(225, 29, 72, 0.24)',
      };
    }
    return {
      stroke: '#64748B',
      fillTop: 'rgba(100, 116, 139, 0.20)',
      fillBottom: 'rgba(100, 116, 139, 0.01)',
      muted: 'rgba(100, 116, 139, 0.22)',
      dotRing: 'rgba(100, 116, 139, 0.22)',
    };
  }, [changePct, hasHistory, series]);

  // =========================================================================
  // MODE 1: REAL 52-WEEK HISTORICAL AREA / LINE CHART
  // =========================================================================
  if (hasHistory) {
    const width = compact ? 116 : 240;
    const height = compact ? 34 : dense ? 44 : 74;
    const padX = compact ? 4 : 4;
    const padY = compact ? 5 : dense ? 5 : 9;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const minVal = Math.min(...series);
    const maxVal = Math.max(...series);
    const span = maxVal - minVal || 1;

    const points = series.map((val, idx) => {
      const x = padX + (idx / (series.length - 1)) * innerW;
      const y = padY + innerH - ((val - minVal) / span) * innerH;
      return { x, y, val };
    });

    const linePath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;

    const activeIdx = hoveredIdx !== null && hoveredIdx < points.length ? hoveredIdx : points.length - 1;
    const activePoint = points[activeIdx];
    const startVal = series[0];
    const periodDeltaPct = startVal > 0 ? ((activePoint.val - startVal) / startVal) * 100 : 0;

    if (compact) {
      return (
        <div style={{ display: 'inline-flex', alignItems: 'center', width: '100%', maxWidth: '116px' }}>
          <svg
            width="100%"
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`${ticker} 52-week trend chart`}
            style={{ overflow: 'visible', display: 'block' }}
          >
            <defs>
              <linearGradient id={`wl-grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={palette.fillTop} />
                <stop offset="100%" stopColor={palette.fillBottom} />
              </linearGradient>
            </defs>
            <path d={areaPath} fill={`url(#wl-grad-${gradId})`} />
            <path
              d={linePath}
              fill="none"
              stroke={palette.stroke}
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx={activePoint.x} cy={activePoint.y} r="2.6" fill={palette.stroke} />
          </svg>
        </div>
      );
    }

    const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width;
      const ratio = Math.max(0, Math.min(1, (relX - padX) / innerW));
      const idx = Math.round(ratio * (points.length - 1));
      setHoveredIdx(idx);
    };

    return (
      <div className={dense ? 'wl-chart-box wl-chart-box--dense' : 'wl-chart-box'}>
        <div className="wl-chart-header">
          <span className="wl-chart-label">
            {hoveredIdx !== null ? (
              <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatRupiah(activePoint.val)}{' '}
                <span style={{ color: periodDeltaPct >= 0 ? 'var(--emerald)' : 'var(--rose)' }}>
                  ({periodDeltaPct >= 0 ? '+' : ''}
                  {periodDeltaPct.toFixed(1)}%)
                </span>
              </strong>
            ) : dense && low !== null && low !== undefined && high !== null && high !== undefined ? (
              <span className="tabular-nums">
                D {new Intl.NumberFormat('id-ID').format(low)}–{new Intl.NumberFormat('id-ID').format(high)}
              </span>
            ) : (
              <>52W Trend</>
            )}
          </span>
          <span className="wl-chart-bounds tabular-nums">
            {dense
              ? `52W ${new Intl.NumberFormat('id-ID').format(low52w ?? minVal)}–${new Intl.NumberFormat('id-ID').format(high52w ?? maxVal)}`
              : `${formatRupiah(low52w ?? minVal)} – ${formatRupiah(high52w ?? maxVal)}`}
          </span>
        </div>

        <svg
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${ticker} 52-week historical price chart`}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredIdx(null)}
          style={{ display: 'block', cursor: 'crosshair' }}
        >
          <defs>
            <linearGradient id={`wl-grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.fillTop} />
              <stop offset="100%" stopColor={palette.fillBottom} />
            </linearGradient>
          </defs>

          {/* Reference baseline at period open */}
          <line
            x1={padX}
            y1={points[0].y}
            x2={width - padX}
            y2={points[0].y}
            stroke={palette.muted}
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          <path d={areaPath} fill={`url(#wl-grad-${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={palette.stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />

          {/* Interactive hover vertical guide */}
          {hoveredIdx !== null && (
            <line
              x1={activePoint.x}
              y1={padY}
              x2={activePoint.x}
              y2={height - padY}
              stroke={palette.muted}
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {/* Active endpoint / hovered point */}
          <circle cx={activePoint.x} cy={activePoint.y} r="5.5" fill={palette.dotRing} />
          <circle
            cx={activePoint.x}
            cy={activePoint.y}
            r="3"
            fill={palette.stroke}
            stroke="#FFFFFF"
            strokeWidth="1.25"
          />
        </svg>
      </div>
    );
  }

  // =========================================================================
  // MODE 2: CALIBRATED 52W POSITION + INTRADAY OHLC BULLET CHART (REAL DATA)
  // =========================================================================
  const has52w =
    price !== null &&
    price !== undefined &&
    low52w !== null &&
    low52w !== undefined &&
    high52w !== null &&
    high52w !== undefined &&
    high52w > low52w;

  if (!has52w) {
    return (
      <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>—</span>
    );
  }

  const clampPct = (val: number) =>
    Math.max(0, Math.min(100, ((val - low52w!) / (high52w! - low52w!)) * 100));

  const pricePct = clampPct(price!);
  const prevPct = prevClose !== null && prevClose !== undefined ? clampPct(prevClose) : null;
  const dayLowPct = low !== null && low !== undefined ? clampPct(low) : null;
  const dayHighPct = high !== null && high !== undefined ? clampPct(high) : null;
  const openPct = open !== null && open !== undefined ? clampPct(open) : null;

  const width = compact ? 116 : 240;
  const height = compact ? 28 : dense ? 26 : 42;
  const padX = 8;
  const trackY = compact ? 14 : dense ? 13 : 21;
  const trackW = width - padX * 2;
  const toX = (pct: number) => padX + (pct / 100) * trackW;

  const currentX = toX(pricePct);
  const bandStart =
    dayLowPct !== null && dayHighPct !== null ? toX(Math.min(dayLowPct, dayHighPct)) : null;
  const bandWidth =
    dayLowPct !== null && dayHighPct !== null
      ? Math.max(4, toX(Math.max(dayLowPct, dayHighPct)) - bandStart!)
      : null;

  if (compact) {
    return (
      <div style={{ display: 'inline-flex', flexDirection: 'column', gap: '2px', width: '100%', maxWidth: '116px' }}>
        <div
          className="tabular-nums"
          style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: 'var(--text-muted)' }}
        >
          <span>{formatRupiah(low52w!)}</span>
          <span>{formatRupiah(high52w!)}</span>
        </div>
        <svg
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${ticker} at ${pricePct.toFixed(0)}% of 52-week range`}
          style={{ display: 'block' }}
        >
          <line x1={padX} y1={trackY} x2={width - padX} y2={trackY} stroke={palette.muted} strokeWidth="2.5" strokeLinecap="round" />
          {[0, 25, 50, 75, 100].map((t) => (
            <line key={t} x1={toX(t)} y1={trackY - 4} x2={toX(t)} y2={trackY + 4} stroke={palette.muted} strokeWidth="1" />
          ))}
          <line x1={padX} y1={trackY} x2={currentX} y2={trackY} stroke={palette.stroke} strokeWidth="2.5" strokeLinecap="round" />
          <circle cx={currentX} cy={trackY} r="4.5" fill={palette.stroke} stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      </div>
    );
  }

  return (
    <div className={dense ? 'wl-chart-box wl-chart-box--dense' : 'wl-chart-box'}>
      <div className="wl-chart-header">
        <span className="wl-chart-label">
          {dense ? `52W · ${pricePct.toFixed(0)}%` : `52W Position · ${pricePct.toFixed(0)}%`}
        </span>
        <span className="wl-chart-bounds tabular-nums">
          {dense
            ? `${new Intl.NumberFormat('id-ID').format(low52w!)}–${new Intl.NumberFormat('id-ID').format(high52w!)}`
            : `${formatRupiah(low52w!)} – ${formatRupiah(high52w!)}`}
        </span>
      </div>

      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${ticker} 52-week range gauge at ${pricePct.toFixed(0)}%`}
        style={{ display: 'block' }}
      >
        {/* Calibrated quartile axis ticks */}
        {[0, 25, 50, 75, 100].map((tick) => {
          const tx = toX(tick);
          const isMajor = tick === 0 || tick === 50 || tick === 100;
          return (
            <line
              key={tick}
              x1={tx}
              y1={trackY - (isMajor ? 7 : 4)}
              x2={tx}
              y2={trackY + (isMajor ? 7 : 4)}
              stroke={palette.muted}
              strokeWidth={isMajor ? '1.5' : '1'}
            />
          );
        })}

        {/* Base range track */}
        <line
          x1={padX}
          y1={trackY}
          x2={width - padX}
          y2={trackY}
          stroke={palette.muted}
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Filled range up to current price */}
        <line
          x1={padX}
          y1={trackY}
          x2={currentX}
          y2={trackY}
          stroke={palette.stroke}
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Today's High-Low whisker overlay */}
        {bandStart !== null && bandWidth !== null && (
          <rect
            x={bandStart}
            y={trackY - 6}
            width={bandWidth}
            height="12"
            rx="3"
            fill={palette.dotRing}
            stroke={palette.stroke}
            strokeWidth="1"
          />
        )}

        {/* Prev close / Open tick reference */}
        {prevPct !== null && (
          <line
            x1={toX(prevPct)}
            y1={trackY - 9}
            x2={toX(prevPct)}
            y2={trackY + 9}
            stroke="#64748B"
            strokeWidth="1.25"
            strokeDasharray="2 2"
          />
        )}
        {openPct !== null && (
          <circle cx={toX(openPct)} cy={trackY} r="2" fill="#475569" />
        )}

        {/* Current price pin marker */}
        <circle cx={currentX} cy={trackY} r="8" fill={palette.dotRing} />
        <circle
          cx={currentX}
          cy={trackY}
          r="4.5"
          fill={palette.stroke}
          stroke="#FFFFFF"
          strokeWidth="1.75"
        />
      </svg>
    </div>
  );
};
