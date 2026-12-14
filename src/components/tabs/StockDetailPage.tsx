import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Database,
  Edit3,
  Plus,
  RefreshCw,
  Target,
  Trash2,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../store';
import {
  addWatchlistItemState,
  removeWatchlistItemState,
  updateWatchlistItemState,
} from '../../store/slices/watchlistSlice';
import { apiService } from '../../services/apiService';
import {
  StockDetailPayload,
  StockHistoryResult,
  StockHistoryTimeframe,
  WatchlistMeta,
} from '../../types';
import { formatRupiah } from '../../utils/financialCalculations';
import { TickerHistoryChart } from '../watchlist/TickerHistoryChart';
import { StockPriceChart } from '../watchlist/StockPriceChart';
import {
  WatchlistFormValues,
  WatchlistItemModal,
} from '../watchlist/WatchlistItemModal';
import './WatchlistTab.css';
import './StockDetailPage.css';

function formatCompactVolume(vol: number | null | undefined): string {
  if (vol === null || vol === undefined) return '—';
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)}B`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1)}K`;
  return new Intl.NumberFormat('id-ID').format(vol);
}

function formatMarketCap(capIdr: number | null | undefined): string {
  if (capIdr === null || capIdr === undefined) return '—';
  const trillion = capIdr / 1_000_000_000_000;
  if (trillion >= 1) return `Rp ${trillion.toFixed(2)}T`;
  const billion = capIdr / 1_000_000_000;
  return `Rp ${billion.toFixed(0)}B`;
}

function formatProviderName(provider?: string | null): string {
  if (!provider) return 'Market Feed';
  switch (provider.toLowerCase()) {
    case 'google_sheets':
      return 'Google Sheets';
    case 'yfinance':
      return 'Yahoo Finance';
    case 'goapi':
      return 'GoAPI IDX';
    case 'sectors':
      return 'Sectors IDX';
    default:
      return provider;
  }
}

function formatDistancePct(current: number | null | undefined, target: number | null | undefined): string | null {
  if (!current || !target || current <= 0) return null;
  const diffPct = ((target - current) / current) * 100;
  return `${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%`;
}

export const StockDetailPage: React.FC = () => {
  const { ticker: rawTickerParam } = useParams<{ ticker: string }>();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const watchlistItems = useAppSelector((state) => state.watchlist.items);
  const catalog = useAppSelector((state) => state.watchlist.catalog);

  const ticker = useMemo(
    () => (rawTickerParam || '').trim().toUpperCase().replace(/^IDX:/, '').replace(/\.JK$/, ''),
    [rawTickerParam]
  );

  const watchedTickers = useMemo(
    () => new Set(watchlistItems.map((i) => i.ticker.toUpperCase())),
    [watchlistItems]
  );

  const [detail, setDetail] = useState<StockDetailPayload | null>(null);
  const [meta, setMeta] = useState<WatchlistMeta | null>(null);
  const [history, setHistory] = useState<StockHistoryResult | null>(null);
  const [timeframe, setTimeframe] = useState<StockHistoryTimeframe>('3M');

  const [isLoading, setIsLoading] = useState(true);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMutating, setIsMutating] = useState(false);

  const loadDetail = useCallback(
    async (tf: StockHistoryTimeframe, forceRefresh = false) => {
      if (!ticker) return;
      if (forceRefresh) {
        setIsRefreshing(true);
      }
      setErrorMsg(null);

      try {
        const res = await apiService.getStockDetail(ticker, {
          timeframe: tf,
          refresh: forceRefresh,
        });

        if (res.success && res.data) {
          setDetail(res.data);
          setHistory(res.data.history || null);
          setMeta((res.meta as WatchlistMeta) || null);
        } else {
          setErrorMsg(res.message || `Failed to load details for ${ticker}`);
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [ticker]
  );

  useEffect(() => {
    let cancelled = false;
    if (!ticker) return;

    apiService
      .getStockDetail(ticker, { timeframe: '3M', refresh: false })
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) {
          setDetail(res.data);
          setHistory(res.data.history || null);
          setMeta((res.meta as WatchlistMeta) || null);
          setErrorMsg(null);
        } else {
          setErrorMsg(res.message || `Failed to load details for ${ticker}`);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ticker]);

  const handleChangeTimeframe = async (nextTf: StockHistoryTimeframe) => {
    setTimeframe(nextTf);
    if (!ticker) return;
    setIsHistoryLoading(true);
    try {
      const res = await apiService.getStockHistory(ticker, { timeframe: nextTf });
      if (res.success && res.data) {
        setHistory(res.data);
      }
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const handleSubmitModal = async (
    values: WatchlistFormValues,
    editingId?: string
  ): Promise<string | null> => {
    if (editingId) {
      const res = await apiService.updateWatchlistItem(editingId, {
        exchange: values.exchange,
        customName: values.customName,
        targetBuyPrice: values.targetBuyPrice,
        targetSellPrice: values.targetSellPrice,
        notes: values.notes,
      });
      if (!res.success || !res.data) {
        return res.message || 'Failed to update stock plan';
      }
      dispatch(updateWatchlistItemState(res.data));
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              inWatchlist: true,
              priceStatus: res.data!.priceStatus,
              watchlistItem: res.data!,
            }
          : prev
      );
      return null;
    }

    const res = await apiService.createWatchlistItem({
      ...values,
      ticker: values.ticker || ticker,
    });
    if (!res.success || !res.data) {
      return res.message || 'Failed to add stock to watchlist';
    }
    dispatch(addWatchlistItemState(res.data));
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            inWatchlist: true,
            priceStatus: res.data!.priceStatus,
            watchlistItem: res.data!,
          }
        : prev
    );
    return null;
  };

  const handleQuickAdd = async () => {
    if (!ticker || detail?.inWatchlist) return;
    setIsMutating(true);
    try {
      const res = await apiService.createWatchlistItem({
        ticker,
        exchange: detail?.exchange || 'IDX',
        customName: detail?.name || ticker,
      });
      if (res.success && res.data) {
        dispatch(addWatchlistItemState(res.data));
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                inWatchlist: true,
                priceStatus: res.data!.priceStatus,
                watchlistItem: res.data!,
              }
            : prev
        );
      }
    } finally {
      setIsMutating(false);
    }
  };

  const handleRemoveFromWatchlist = async () => {
    const wl = detail?.watchlistItem;
    if (!wl) return;
    if (!window.confirm(`Remove ${ticker} from your watchlist?`)) return;
    setIsMutating(true);
    try {
      const res = await apiService.deleteWatchlistItem(wl.id);
      if (res.success) {
        dispatch(removeWatchlistItemState(wl.id));
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                inWatchlist: false,
                priceStatus: prev.quote?.price ? 'no_target' : 'unavailable',
                watchlistItem: null,
              }
            : prev
        );
      }
    } finally {
      setIsMutating(false);
    }
  };

  const quote = detail?.quote || null;
  const watchlistItem = detail?.watchlistItem || null;
  const changePct = quote?.changePct ?? null;

  const heroToneClass =
    changePct !== null && changePct > 0
      ? 'sd-hero--positive'
      : changePct !== null && changePct < 0
        ? 'sd-hero--negative'
        : 'sd-hero--neutral';

  const buyDistance = formatDistancePct(quote?.price, watchlistItem?.targetBuyPrice);
  const sellDistance = formatDistancePct(quote?.price, watchlistItem?.targetSellPrice);

  return (
    <div className="sd-page animate-fade-in">
      {/* Top Action Bar */}
      <div className="sd-topbar">
        <button
          type="button"
          className="btn-neutral"
          onClick={() => navigate('/watchlist')}
        >
          <ArrowLeft size={15} />
          <span>Back to Watchlist</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-neutral"
            onClick={() => void loadDetail(timeframe, true)}
            disabled={isRefreshing}
          >
            <RefreshCw size={15} className={isRefreshing ? 'wl-spin' : ''} />
            <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>

          {detail?.inWatchlist && watchlistItem ? (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setIsModalOpen(true)}
              >
                <Edit3 size={15} />
                <span>Edit Plan</span>
              </button>
              <button
                type="button"
                className="btn-danger-ghost"
                onClick={() => void handleRemoveFromWatchlist()}
                disabled={isMutating}
                title="Remove from watchlist"
                aria-label="Remove from watchlist"
                style={{ border: '1px solid var(--border-light)', padding: '9px 11px' }}
              >
                <Trash2 size={15} />
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={() => void handleQuickAdd()}
              disabled={isMutating || isLoading}
            >
              <Plus size={15} />
              <span>{isMutating ? 'Adding...' : 'Add to Watchlist'}</span>
            </button>
          )}
        </div>
      </div>

      {/* API / Feed Warnings */}
      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--rose-light)',
            border: '1px solid rgba(225, 29, 72, 0.25)',
            color: 'var(--rose)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '12.5px',
          }}
        >
          <AlertTriangle size={17} />
          <span>{errorMsg}</span>
        </div>
      )}

      {meta?.warning && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--amber-light)',
            border: '1px solid rgba(217, 119, 6, 0.25)',
            color: '#92400E',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '12.5px',
          }}
        >
          <AlertTriangle size={17} />
          <span>
            <strong>Market Feed Notice:</strong> {meta.warning}
          </span>
        </div>
      )}

      {/* Hero Stock Header Card */}
      <section className={`sd-hero ${heroToneClass}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '13px',
                fontWeight: 800,
                padding: '3px 10px',
                borderRadius: 'var(--radius-full)',
                background: 'rgba(255, 255, 255, 0.85)',
                border: '1px solid var(--border-light)',
                color: 'var(--text-primary)',
              }}
            >
              {detail?.exchange || 'IDX'}:{ticker}
            </span>
            {detail?.inWatchlist && (
              <span className="wl-pill wl-pill--positive">In Watchlist</span>
            )}
            {quote?.isStale && (
              <span className="wl-pill wl-pill--amber">Cached Quote</span>
            )}
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11.5px',
                fontWeight: 600,
                color: 'var(--text-muted)',
              }}
            >
              <Database size={12} />
              <span>
                {formatProviderName(meta?.provider || history?.provider)}
                {meta?.delayedMinutes ? ` · ~${meta.delayedMinutes}m delay` : ''}
              </span>
            </span>
          </div>

          <h1
            className="text-display-lg"
            style={{ color: 'var(--text-primary)', margin: 0, lineHeight: 1.2 }}
          >
            {isLoading ? `Loading ${ticker}...` : detail?.name || ticker}
          </h1>

          <div className="tabular-nums" style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            Open {quote?.open !== null && quote?.open !== undefined ? formatRupiah(quote.open) : '—'} ·
            Prev Close{' '}
            {quote?.prevClose !== null && quote?.prevClose !== undefined
              ? formatRupiah(quote.prevClose)
              : '—'}{' '}
            · Day Range{' '}
            {quote?.low !== null &&
            quote?.low !== undefined &&
            quote?.high !== null &&
            quote?.high !== undefined
              ? `${formatRupiah(quote.low)} – ${formatRupiah(quote.high)}`
              : '—'}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
          <div className="sd-hero-price tabular-nums">
            {quote?.price !== null && quote?.price !== undefined ? formatRupiah(quote.price) : '—'}
          </div>
          {changePct !== null ? (
            <span
              className={`wl-pill tabular-nums ${
                changePct > 0
                  ? 'wl-pill--positive'
                  : changePct < 0
                    ? 'wl-pill--negative'
                    : 'wl-pill--neutral'
              }`}
              style={{ fontSize: '12.5px', padding: '5px 12px' }}
            >
              {changePct > 0 ? (
                <ArrowUpRight size={14} />
              ) : changePct < 0 ? (
                <ArrowDownRight size={14} />
              ) : null}
              {changePct > 0 ? `+${changePct.toFixed(2)}%` : `${changePct.toFixed(2)}%`} today
            </span>
          ) : (
            <span className="wl-pill wl-pill--neutral">No daily change</span>
          )}
        </div>
      </section>

      {/* Full Interactive Historical Ticker Chart */}
      <TickerHistoryChart
        ticker={ticker}
        history={history}
        timeframe={timeframe}
        onChangeTimeframe={(tf) => void handleChangeTimeframe(tf)}
        isLoading={isLoading || isHistoryLoading}
        targetBuyPrice={watchlistItem?.targetBuyPrice}
        targetSellPrice={watchlistItem?.targetSellPrice}
      />

      {/* Bottom 2-Column Details: Key Market Metrics & Personal Target Plan */}
      <div className="sd-detail-grid">
        {/* Left: Key Market & Valuation Metrics */}
        <div className="bento-card" style={{ gap: '16px' }}>
          <h2 style={{ fontSize: '15.5px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            Market & Valuation Snapshot
          </h2>

          <div className="sd-metrics-grid">
            <div className="sd-metric-tile">
              <span className="sd-metric-tile-label">Market Cap</span>
              <span className="sd-metric-tile-val">{formatMarketCap(quote?.marketCapIdr)}</span>
            </div>
            <div className="sd-metric-tile">
              <span className="sd-metric-tile-label">Volume</span>
              <span className="sd-metric-tile-val">{formatCompactVolume(quote?.volume)}</span>
            </div>
            <div className="sd-metric-tile">
              <span className="sd-metric-tile-label">P/E Ratio</span>
              <span className="sd-metric-tile-val">
                {quote?.pe !== null && quote?.pe !== undefined ? `${quote.pe.toFixed(2)}x` : '—'}
              </span>
            </div>
            <div className="sd-metric-tile">
              <span className="sd-metric-tile-label">EPS</span>
              <span className="sd-metric-tile-val">
                {quote?.eps !== null && quote?.eps !== undefined
                  ? formatRupiah(Math.round(quote.eps))
                  : '—'}
              </span>
            </div>
            <div className="sd-metric-tile">
              <span className="sd-metric-tile-label">52W Low</span>
              <span className="sd-metric-tile-val">
                {quote?.low52w !== null && quote?.low52w !== undefined
                  ? formatRupiah(quote.low52w)
                  : '—'}
              </span>
            </div>
            <div className="sd-metric-tile">
              <span className="sd-metric-tile-label">52W High</span>
              <span className="sd-metric-tile-val">
                {quote?.high52w !== null && quote?.high52w !== undefined
                  ? formatRupiah(quote.high52w)
                  : '—'}
              </span>
            </div>
          </div>

          {/* Calibrated 52W Position Bar */}
          <StockPriceChart
            ticker={ticker}
            price={quote?.price}
            prevClose={quote?.prevClose}
            open={quote?.open}
            low={quote?.low}
            high={quote?.high}
            low52w={quote?.low52w}
            high52w={quote?.high52w}
            changePct={quote?.changePct}
          />
        </div>

        {/* Right: Personal Watchlist Plan */}
        <div className="bento-card" style={{ gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <h2
              style={{
                fontSize: '15.5px',
                fontWeight: 800,
                color: 'var(--text-primary)',
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '7px',
              }}
            >
              <Target size={16} color="var(--primary)" />
              <span>My Watchlist Plan</span>
            </h2>
            {watchlistItem && (
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '6px 12px', fontSize: '12px' }}
                onClick={() => setIsModalOpen(true)}
              >
                <Edit3 size={13} />
                <span>Edit</span>
              </button>
            )}
          </div>

          {watchlistItem ? (
            <>
              <div className="sd-target-box">
                <div className="sd-target-row">
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>
                    Signal Status
                  </span>
                  <span
                    className={`wl-pill ${
                      watchlistItem.priceStatus === 'below_buy_target'
                        ? 'wl-pill--positive'
                        : watchlistItem.priceStatus === 'above_sell_target'
                          ? 'wl-pill--amber'
                          : watchlistItem.priceStatus === 'in_range'
                            ? 'wl-pill--blue'
                            : 'wl-pill--neutral'
                    }`}
                  >
                    {watchlistItem.priceStatus === 'below_buy_target'
                      ? 'Buy Zone'
                      : watchlistItem.priceStatus === 'above_sell_target'
                        ? 'Take Profit'
                        : watchlistItem.priceStatus === 'in_range'
                          ? 'In Range'
                          : 'No Target'}
                  </span>
                </div>

                <div className="sd-target-row">
                  <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Target Buy Price
                  </span>
                  <div style={{ textAlign: 'right' }}>
                    <strong className="tabular-nums" style={{ color: 'var(--emerald)' }}>
                      {watchlistItem.targetBuyPrice
                        ? formatRupiah(watchlistItem.targetBuyPrice)
                        : 'Not set'}
                    </strong>
                    {buyDistance && (
                      <div className="tabular-nums" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {buyDistance} vs current
                      </div>
                    )}
                  </div>
                </div>

                <div className="sd-target-row">
                  <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Target Sell Price
                  </span>
                  <div style={{ textAlign: 'right' }}>
                    <strong className="tabular-nums" style={{ color: 'var(--amber)' }}>
                      {watchlistItem.targetSellPrice
                        ? formatRupiah(watchlistItem.targetSellPrice)
                        : 'Not set'}
                    </strong>
                    {sellDistance && (
                      <div className="tabular-nums" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {sellDistance} vs current
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="sd-target-box">
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                  Investment Thesis / Notes
                </span>
                <p
                  style={{
                    fontSize: '13px',
                    color: watchlistItem.notes ? 'var(--text-primary)' : 'var(--text-muted)',
                    margin: 0,
                    lineHeight: 1.55,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {watchlistItem.notes || 'No thesis notes added yet. Click Edit to record your entry rationale.'}
                </p>
              </div>
            </>
          ) : (
            <div
              style={{
                padding: '24px 16px',
                borderRadius: 'var(--radius-md)',
                border: '1.5px dashed var(--border-light)',
                background: 'var(--bg-app)',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0 }}>
                Add <strong>{ticker}</strong> to your watchlist to set Buy/Sell target lines on the
                chart and save your investment thesis.
              </p>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setIsModalOpen(true)}
              >
                <Plus size={15} />
                <span>Add {ticker} with Targets</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Target Modal */}
      <WatchlistItemModal
        key={isModalOpen ? watchlistItem?.id || `detail-new-${ticker}` : 'closed'}
        isOpen={isModalOpen}
        editingItem={watchlistItem}
        initialTicker={ticker}
        initialName={detail?.name || ''}
        catalog={catalog}
        watchedTickers={watchedTickers}
        onClose={() => setIsModalOpen(false)}
        onSubmit={(values) => handleSubmitModal(values, watchlistItem?.id)}
      />
    </div>
  );
};
