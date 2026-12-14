import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  Database,
  Edit3,
  LayoutGrid,
  LineChart,
  List,
  Plus,
  RefreshCw,
  Rows3,
  Search,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../store';
import {
  addWatchlistItemState,
  removeWatchlistItemState,
  setMarketCatalogState,
  setWatchlistState,
  updateWatchlistItemState,
} from '../../store/slices/watchlistSlice';
import { apiService } from '../../services/apiService';
import { MarketCatalogItem, WatchlistItem, WatchlistMeta } from '../../types';
import { formatRupiah } from '../../utils/financialCalculations';
import {
  WatchlistFormValues,
  WatchlistItemModal,
} from '../watchlist/WatchlistItemModal';
import { StockPriceChart } from '../watchlist/StockPriceChart';
import './WatchlistTab.css';

type ViewMode = 'watchlist' | 'catalog';
type DisplayLayout = 'ribbon' | 'card' | 'list';
type FilterMode = 'all' | 'buy_zone' | 'sell_zone' | 'gainers' | 'losers';
type SortKey = 'ticker' | 'price' | 'changePct' | 'marketCap' | 'volume' | 'pe';
type SortDirection = 'ascending' | 'descending';

const textCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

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
  if (trillion >= 1) return `Rp ${trillion.toFixed(1)}T`;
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

function formatSyncedTime(iso?: string | null): string {
  if (!iso) return 'Not synced yet';
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const WatchlistTab: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const items = useAppSelector((state) => state.watchlist.items);
  const meta = useAppSelector((state) => state.watchlist.meta);
  const catalog = useAppSelector((state) => state.watchlist.catalog);
  const catalogMeta = useAppSelector((state) => state.watchlist.catalogMeta);

  const [viewMode, setViewMode] = useState<ViewMode>('watchlist');
  const [displayLayout, setDisplayLayout] = useState<DisplayLayout>('ribbon');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('ticker');
  const [sortDir, setSortDir] = useState<SortDirection>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [busyTicker, setBusyTicker] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WatchlistItem | null>(null);

  const watchlistCaptionId = useId();
  const catalogCaptionId = useId();

  const watchedTickers = useMemo(
    () => new Set(items.map((i) => i.ticker.toUpperCase())),
    [items]
  );

  const fetchAllData = useCallback(
    async (forceRefresh = false) => {
      setIsRefreshing(true);
      setFetchError(null);
      try {
        const [wlRes, catRes] = await Promise.all([
          apiService.getWatchlist({ refresh: forceRefresh }),
          apiService.getMarketCatalog({ refresh: forceRefresh }),
        ]);

        if (wlRes.success && Array.isArray(wlRes.data)) {
          dispatch(
            setWatchlistState({
              items: wlRes.data,
              meta: (wlRes.meta as WatchlistMeta) || null,
            })
          );
        } else {
          setFetchError(wlRes.message || `Watchlist API error (${wlRes.statusCode})`);
        }
        if (catRes.success && Array.isArray(catRes.data)) {
          dispatch(
            setMarketCatalogState({
              catalog: catRes.data,
              meta: (catRes.meta as WatchlistMeta) || null,
            })
          );
        } else if (wlRes.success) {
          setFetchError(catRes.message || `Market catalog API error (${catRes.statusCode})`);
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [dispatch]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiService.getWatchlist({ refresh: false }),
      apiService.getMarketCatalog({ refresh: false }),
    ]).then(([wlRes, catRes]) => {
      if (cancelled) return;
      if (wlRes.success && Array.isArray(wlRes.data)) {
        setFetchError(null);
        dispatch(
          setWatchlistState({
            items: wlRes.data,
            meta: (wlRes.meta as WatchlistMeta) || null,
          })
        );
      } else {
        setFetchError(wlRes.message || `Watchlist API error (${wlRes.statusCode})`);
      }
      if (catRes.success && Array.isArray(catRes.data)) {
        dispatch(
          setMarketCatalogState({
            catalog: catRes.data,
            meta: (catRes.meta as WatchlistMeta) || null,
          })
        );
      } else if (wlRes.success) {
        setFetchError(catRes.message || `Market catalog API error (${catRes.statusCode})`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  const activeMeta = meta || catalogMeta;

  const summary = useMemo(() => {
    const gainers = items.filter(
      (i) => i.quote?.changePct !== null && i.quote?.changePct !== undefined && i.quote.changePct > 0
    ).length;
    const losers = items.filter(
      (i) => i.quote?.changePct !== null && i.quote?.changePct !== undefined && i.quote.changePct < 0
    ).length;
    const buyZone = items.filter((i) => i.priceStatus === 'below_buy_target').length;
    const sellZone = items.filter((i) => i.priceStatus === 'above_sell_target').length;
    return { gainers, losers, buyZone, sellZone };
  }, [items]);

  const handleSort = (key: SortKey, label: string) => {
    const nextDir: SortDirection =
      sortKey === key && sortDir === 'ascending' ? 'descending' : 'ascending';
    setSortKey(key);
    setSortDir(nextDir);
    setSortAnnouncement(`Sorted by ${label}, ${nextDir}`);
  };

  const filteredWatchlist = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (
        q &&
        !item.ticker.toLowerCase().includes(q) &&
        !(item.name && item.name.toLowerCase().includes(q)) &&
        !(item.notes && item.notes.toLowerCase().includes(q))
      ) {
        return false;
      }

      switch (filterMode) {
        case 'buy_zone':
          return item.priceStatus === 'below_buy_target';
        case 'sell_zone':
          return item.priceStatus === 'above_sell_target';
        case 'gainers':
          return (item.quote?.changePct ?? 0) > 0;
        case 'losers':
          return (item.quote?.changePct ?? 0) < 0;
        default:
          return true;
      }
    });

    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case 'price':
          return factor * ((a.quote?.price ?? -Infinity) - (b.quote?.price ?? -Infinity));
        case 'changePct':
          return factor * ((a.quote?.changePct ?? -Infinity) - (b.quote?.changePct ?? -Infinity));
        case 'marketCap':
          return (
            factor * ((a.quote?.marketCapIdr ?? -Infinity) - (b.quote?.marketCapIdr ?? -Infinity))
          );
        case 'volume':
          return factor * ((a.quote?.volume ?? -Infinity) - (b.quote?.volume ?? -Infinity));
        case 'pe':
          return factor * ((a.quote?.pe ?? -Infinity) - (b.quote?.pe ?? -Infinity));
        default:
          return factor * textCollator.compare(a.ticker, b.ticker);
      }
    });
  }, [items, searchQuery, filterMode, sortKey, sortDir]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = catalog.filter(
      (item) =>
        !q ||
        item.ticker.toLowerCase().includes(q) ||
        (item.name && item.name.toLowerCase().includes(q))
    );

    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortKey) {
        case 'price':
          return factor * ((a.price ?? -Infinity) - (b.price ?? -Infinity));
        case 'changePct':
          return factor * ((a.changePct ?? -Infinity) - (b.changePct ?? -Infinity));
        case 'marketCap':
          return factor * ((a.marketCapIdr ?? -Infinity) - (b.marketCapIdr ?? -Infinity));
        case 'volume':
          return factor * ((a.volume ?? -Infinity) - (b.volume ?? -Infinity));
        case 'pe':
          return factor * ((a.pe ?? -Infinity) - (b.pe ?? -Infinity));
        default:
          return factor * textCollator.compare(a.ticker, b.ticker);
      }
    });
  }, [catalog, searchQuery, sortKey, sortDir]);

  const handleOpenDetail = (ticker: string) => {
    navigate(`/watchlist/${encodeURIComponent(ticker.toUpperCase())}`);
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: WatchlistItem) => {
    setEditingItem(item);
    setIsModalOpen(true);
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
        return res.message || 'Failed to update stock';
      }
      dispatch(updateWatchlistItemState(res.data));
      return null;
    }

    const res = await apiService.createWatchlistItem(values);
    if (!res.success || !res.data) {
      return res.message || 'Failed to add stock to watchlist';
    }
    dispatch(addWatchlistItemState(res.data));
    return null;
  };

  const handleDeleteItem = async (item: WatchlistItem) => {
    if (!window.confirm(`Remove ${item.ticker} (${item.name}) from your watchlist?`)) return;
    setBusyTicker(item.ticker);
    try {
      const res = await apiService.deleteWatchlistItem(item.id);
      if (res.success) {
        dispatch(removeWatchlistItemState(item.id));
      }
    } finally {
      setBusyTicker(null);
    }
  };

  const handleQuickWatchFromCatalog = async (stock: MarketCatalogItem) => {
    if (stock.inWatchlist) return;
    setBusyTicker(stock.ticker);
    try {
      const res = await apiService.createWatchlistItem({
        ticker: stock.ticker,
        exchange: stock.exchange || 'IDX',
        customName: stock.name,
      });
      if (res.success && res.data) {
        dispatch(addWatchlistItemState(res.data));
      }
    } finally {
      setBusyTicker(null);
    }
  };

  const renderPriceStatusBadge = (item: WatchlistItem) => {
    switch (item.priceStatus) {
      case 'below_buy_target':
        return <span className="wl-pill wl-pill--positive">Buy Zone</span>;
      case 'above_sell_target':
        return <span className="wl-pill wl-pill--amber">Take Profit</span>;
      case 'in_range':
        return <span className="wl-pill wl-pill--blue">In Range</span>;
      case 'unavailable':
        return <span className="wl-pill wl-pill--neutral">No Quote</span>;
      default:
        return <span className="wl-pill wl-pill--neutral">No Target</span>;
    }
  };

  const renderChangePill = (changePct: number | null | undefined) => {
    if (changePct === null || changePct === undefined) {
      return <span className="wl-pill wl-pill--neutral">—</span>;
    }
    const isPos = changePct > 0;
    const isNeg = changePct < 0;
    return (
      <span
        className={`wl-pill tabular-nums ${
          isPos ? 'wl-pill--positive' : isNeg ? 'wl-pill--negative' : 'wl-pill--neutral'
        }`}
      >
        {isPos ? <ArrowUpRight size={12} /> : isNeg ? <ArrowDownRight size={12} /> : null}
        {isPos ? `+${changePct.toFixed(2)}%` : `${changePct.toFixed(2)}%`}
      </span>
    );
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* Screen-reader live region for sort announcements */}
      <div role="status" className="wl-sr-status">
        {sortAnnouncement}
      </div>

      {/* Compact Page Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: 'var(--primary-light)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <LineChart size={18} />
          </div>
          <div>
            <h1 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.15, margin: 0 }}>
              Stock Watchlist
            </h1>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
              IDX Equity Monitor · Click any stock for historical chart & target plan
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-neutral"
            style={{ padding: '8px 13px', fontSize: '12.5px' }}
            onClick={() => void fetchAllData(true)}
            disabled={isRefreshing}
          >
            <RefreshCw size={14} className={isRefreshing ? 'wl-spin' : ''} />
            <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            className="btn-primary"
            style={{ padding: '8px 14px', fontSize: '12.5px' }}
            onClick={handleOpenAdd}
          >
            <Plus size={15} />
            <span>Add Stock</span>
          </button>
        </div>
      </div>

      {/* Error banner when watchlist endpoint itself fails (e.g., 404 on remote backend or network error) */}
      {fetchError && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--rose-light)',
            border: '1px solid rgba(225, 29, 72, 0.25)',
            color: 'var(--rose)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            fontSize: '12.5px',
          }}
        >
          <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong>Watchlist API Error:</strong> {fetchError}
          </div>
        </div>
      )}

      {/* Warning banner when provider credentials/sheet aren't ready yet */}
      {activeMeta?.warning && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--amber-light)',
            border: '1px solid rgba(217, 119, 6, 0.25)',
            color: '#92400E',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            fontSize: '12.5px',
          }}
        >
          <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong>Market Feed Notice ({formatProviderName(activeMeta.provider)}):</strong>{' '}
            {activeMeta.warning}
          </div>
        </div>
      )}

      {/* Single-Line Compact Summary Strip (maximizes vertical space for stocks) */}
      <div className="wl-summary-strip">
        <div className="wl-summary-items">
          <div className="wl-summary-stat">
            <span>Watched:</span>
            <strong>{items.length}</strong>
            <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>/ {catalog.length} IDX</span>
          </div>

          <span className="wl-summary-divider" aria-hidden="true" />

          <div className="wl-summary-stat">
            <span>Movers:</span>
            <strong style={{ color: 'var(--emerald)' }}>+{summary.gainers}</strong>
            <strong style={{ color: 'var(--rose)' }}>-{summary.losers}</strong>
          </div>

          <span className="wl-summary-divider" aria-hidden="true" />

          <div className="wl-summary-stat">
            <Target size={13} color="var(--primary)" />
            <span>Buy Zone:</span>
            <strong style={{ color: 'var(--emerald)' }}>{summary.buyZone}</strong>
            <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
              · TP {summary.sellZone}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
          <Database size={13} color="var(--secondary)" />
          <strong style={{ color: 'var(--text-primary)' }}>
            {formatProviderName(activeMeta?.provider)}
          </strong>
          {activeMeta?.delayedMinutes ? (
            <span className="wl-pill wl-pill--blue" style={{ padding: '2px 7px', fontSize: '10px' }}>
              ~{activeMeta.delayedMinutes}m
            </span>
          ) : null}
          <span style={{ color: 'var(--text-muted)' }}>
            {formatSyncedTime(activeMeta?.fetchedAt)}
            {activeMeta?.fromCache ? ' · Cached' : ''}
          </span>
        </div>
      </div>

      {/* Main Watchlist / Catalog Card */}
      <div className="bento-card" style={{ gap: '12px', padding: '16px 18px' }}>
        {/* Controls Toolbar */}
        <div className="wl-toolbar">
          {/* View Toggle */}
          <div className="wl-segmented responsive-pill-bar" role="group" aria-label="Watchlist section">
            <button
              type="button"
              className="wl-segmented-btn"
              aria-pressed={viewMode === 'watchlist'}
              onClick={() => setViewMode('watchlist')}
            >
              My Watchlist ({items.length})
            </button>
            <button
              type="button"
              className="wl-segmented-btn"
              aria-pressed={viewMode === 'catalog'}
              onClick={() => setViewMode('catalog')}
            >
              IDX Market Catalog ({catalog.length})
            </button>
          </div>

          {/* Search input & Catalog layout switcher (aligned on one row) */}
          <div className="wl-toolbar-right">
            <div className="wl-search-box">
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: '13px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="search"
                className="form-input"
                style={{ height: '40px', paddingLeft: '38px', fontSize: '13px' }}
                placeholder="Search ticker, company, or notes..."
                aria-label="Search stocks"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="wl-layout-toggle" role="group" aria-label="Display mode">
              <button
                type="button"
                className="wl-layout-btn"
                aria-pressed={displayLayout === 'ribbon'}
                onClick={() => setDisplayLayout('ribbon')}
                title="Ultra-dense 2-column stock ribbons"
              >
                <Rows3 size={14} />
                <span>Ribbon</span>
              </button>
              <button
                type="button"
                className="wl-layout-btn"
                aria-pressed={displayLayout === 'card'}
                onClick={() => setDisplayLayout('card')}
                title="Compact stock cards"
              >
                <LayoutGrid size={14} />
                <span>Card</span>
              </button>
              <button
                type="button"
                className="wl-layout-btn"
                aria-pressed={displayLayout === 'list'}
                onClick={() => setDisplayLayout('list')}
                title="Full sortable data table"
              >
                <List size={14} />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Combined Filter + Sort Subbar (saves a full row of vertical space) */}
        {(viewMode === 'watchlist' ||
          (displayLayout !== 'list' && filteredCatalog.length > 0)) && (
          <div className="wl-subbar">
            {viewMode === 'watchlist' && (
              <div className="wl-subbar-group responsive-pill-bar">
                {(
                  [
                    ['all', 'All'],
                    ['buy_zone', `Buy (${summary.buyZone})`],
                    ['sell_zone', `TP (${summary.sellZone})`],
                    ['gainers', `Up (${summary.gainers})`],
                    ['losers', `Down (${summary.losers})`],
                  ] as [FilterMode, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilterMode(key)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 'var(--radius-full)',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      border:
                        filterMode === key
                          ? '1px solid var(--primary)'
                          : '1px solid var(--border-light)',
                      background: filterMode === key ? 'var(--primary-light)' : '#FFFFFF',
                      color: filterMode === key ? 'var(--primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {displayLayout !== 'list' &&
              ((viewMode === 'watchlist' && filteredWatchlist.length > 0) ||
                (viewMode === 'catalog' && filteredCatalog.length > 0)) && (
                <div className="wl-subbar-group responsive-pill-bar" style={{ marginLeft: 'auto' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>
                    Sort:
                  </span>
                  {(
                    [
                      ['ticker', 'Ticker'],
                      ['changePct', 'Chg%'],
                      ['price', 'Price'],
                      ['marketCap', 'MCap'],
                      ['volume', 'Vol'],
                      ['pe', 'P/E'],
                    ] as [SortKey, string][]
                  ).map(([key, label]) => {
                    const isActive = sortKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleSort(key, label)}
                        style={{
                          padding: '4px 9px',
                          borderRadius: 'var(--radius-full)',
                          fontSize: '11px',
                          fontWeight: 700,
                          border: isActive
                            ? '1px solid var(--primary)'
                            : '1px solid var(--border-light)',
                          background: isActive ? 'var(--primary-light)' : '#FFFFFF',
                          color: isActive ? 'var(--primary)' : 'var(--text-secondary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                        }}
                      >
                        <span>{label}</span>
                        {isActive && (
                          <ArrowUp
                            size={10}
                            style={{
                              transform: sortDir === 'descending' ? 'rotate(180deg)' : 'none',
                              transition: 'transform 0.15s ease',
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
          </div>
        )}

        {/* MY WATCHLIST (CARD OR LIST VIEW) */}
        {viewMode === 'watchlist' ? (
          filteredWatchlist.length === 0 ? (
            <div
              style={{
                padding: '44px 20px',
                textAlign: 'center',
                border: '1.5px dashed var(--border-light)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-app)',
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '14px',
                  background: 'var(--primary-light)',
                  color: 'var(--primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '12px',
                }}
              >
                <Sparkles size={22} />
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)' }}>
                {items.length === 0 ? 'Your Stock Watchlist is Empty' : 'No Matching Stocks'}
              </h3>
              <p
                style={{
                  fontSize: '13px',
                  color: 'var(--text-muted)',
                  maxWidth: '420px',
                  margin: '6px auto 16px',
                }}
              >
                {items.length === 0
                  ? 'Add IDX stocks manually or pick directly from the synced IDX Market Catalog to track live prices and target entry zones.'
                  : 'Try adjusting your search query or status filter.'}
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button type="button" className="btn-primary" onClick={handleOpenAdd}>
                  <Plus size={15} />
                  <span>Add Stock</span>
                </button>
                {catalog.length > 0 && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setViewMode('catalog')}
                  >
                    <span>Browse IDX Catalog ({catalog.length})</span>
                  </button>
                )}
              </div>
            </div>
          ) : displayLayout === 'ribbon' ? (
            <ul className="wl-ribbon-grid" aria-label="Personal IDX Stock Watchlist Ribbons">
              {filteredWatchlist.map((item) => {
                const q = item.quote;
                const toneClass =
                  q?.changePct !== null && q?.changePct !== undefined && q.changePct > 0
                    ? 'wl-ribbon-row--positive'
                    : q?.changePct !== null && q?.changePct !== undefined && q.changePct < 0
                      ? 'wl-ribbon-row--negative'
                      : 'wl-ribbon-row--neutral';

                return (
                  <li key={item.id}>
                    <article
                      className={`wl-ribbon-row ${toneClass}`}
                      onClick={() => handleOpenDetail(item.ticker)}
                    >
                      <div className="wl-ribbon-id">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 800,
                              fontSize: '13.5px',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {item.ticker}
                          </span>
                          {item.priceStatus !== 'no_target' && item.priceStatus !== 'unavailable' && (
                            <span
                              className={`wl-pill ${
                                item.priceStatus === 'below_buy_target'
                                  ? 'wl-pill--positive'
                                  : item.priceStatus === 'above_sell_target'
                                    ? 'wl-pill--amber'
                                    : 'wl-pill--blue'
                              }`}
                              style={{ fontSize: '9px', padding: '1px 5px' }}
                            >
                              {item.priceStatus === 'below_buy_target'
                                ? 'Buy'
                                : item.priceStatus === 'above_sell_target'
                                  ? 'TP'
                                  : 'Plan'}
                            </span>
                          )}
                        </div>
                        <div className="wl-ribbon-name" title={item.name}>
                          {item.name}
                        </div>
                      </div>

                      <div className="wl-ribbon-spark">
                        <StockPriceChart
                          ticker={item.ticker}
                          price={q?.price}
                          low52w={q?.low52w}
                          high52w={q?.high52w}
                          changePct={q?.changePct}
                          history52w={q?.history52w}
                          compact
                        />
                      </div>

                      <div className="wl-ribbon-price">
                        <div
                          className="tabular-nums"
                          style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.15 }}
                        >
                          {q?.price !== null && q?.price !== undefined ? formatRupiah(q.price) : '—'}
                        </div>
                        <div style={{ marginTop: '2px', display: 'flex', justifyContent: 'flex-end' }}>
                          {renderChangePill(q?.changePct)}
                        </div>
                      </div>

                      <div className="wl-ribbon-meta">
                        <span>
                          MCap <strong>{formatMarketCap(q?.marketCapIdr).replace(/^Rp\s*/, '')}</strong>
                        </span>
                        <span>
                          PE <strong>{q?.pe !== null && q?.pe !== undefined ? q.pe.toFixed(1) : '—'}</strong>
                        </span>
                        <span>
                          EPS{' '}
                          <strong>
                            {q?.eps !== null && q?.eps !== undefined
                              ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(q.eps)
                              : '—'}
                          </strong>
                        </span>
                        {item.targetBuyPrice ? (
                          <span style={{ color: 'var(--emerald)' }}>
                            Buy ≤<strong>{new Intl.NumberFormat('id-ID').format(item.targetBuyPrice)}</strong>
                          </span>
                        ) : null}
                      </div>

                      <div className="wl-ribbon-actions">
                        <button
                          type="button"
                          className="btn-danger-ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEdit(item);
                          }}
                          title={`Edit ${item.ticker}`}
                          aria-label={`Edit ${item.ticker}`}
                          style={{ color: 'var(--text-secondary)', padding: '4px' }}
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-danger-ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteItem(item);
                          }}
                          disabled={busyTicker === item.ticker}
                          title={`Remove ${item.ticker}`}
                          aria-label={`Remove ${item.ticker}`}
                          style={{ padding: '4px' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          ) : displayLayout === 'card' ? (
            <ul className="wl-catalog-grid" aria-label="Personal IDX Stock Watchlist Cards">
              {filteredWatchlist.map((item) => {
                const q = item.quote;
                const toneClass =
                  q?.changePct !== null && q?.changePct !== undefined && q.changePct > 0
                    ? 'wl-stock-card--positive'
                    : q?.changePct !== null && q?.changePct !== undefined && q.changePct < 0
                      ? 'wl-stock-card--negative'
                      : 'wl-stock-card--neutral';

                return (
                  <li key={item.id}>
                    <article
                      className={`wl-stock-card ${toneClass}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => handleOpenDetail(item.ticker)}
                    >
                      {/* Ultra-Compact Card Top: Ticker + Change% + Micro Actions */}
                      <div>
                        <div className="wl-card-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 800,
                                fontSize: '13px',
                                color: 'var(--text-primary)',
                                lineHeight: 1.15,
                              }}
                            >
                              {item.ticker}
                            </span>
                            {q?.changePct !== null && q?.changePct !== undefined && (
                              <span
                                className={`wl-pill tabular-nums ${
                                  q.changePct > 0
                                    ? 'wl-pill--positive'
                                    : q.changePct < 0
                                      ? 'wl-pill--negative'
                                      : 'wl-pill--neutral'
                                }`}
                                style={{ padding: '1px 5px', fontSize: '9.5px' }}
                              >
                                {q.changePct > 0 ? `+${q.changePct.toFixed(2)}%` : `${q.changePct.toFixed(2)}%`}
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '1px', flexShrink: 0 }}>
                            <button
                              type="button"
                              className="btn-danger-ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEdit(item);
                              }}
                              title={`Edit ${item.ticker}`}
                              aria-label={`Edit ${item.ticker}`}
                              style={{ color: 'var(--text-secondary)', padding: '3px' }}
                            >
                              <Edit3 size={12} />
                            </button>
                            <button
                              type="button"
                              className="btn-danger-ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteItem(item);
                              }}
                              disabled={busyTicker === item.ticker}
                              title={`Remove ${item.ticker}`}
                              aria-label={`Remove ${item.ticker}`}
                              style={{ padding: '3px' }}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>

                        <div
                          style={{
                            fontSize: '10px',
                            color: 'var(--text-muted)',
                            fontWeight: 500,
                            marginTop: '1px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={item.name}
                        >
                          {item.name}
                        </div>
                      </div>

                      {/* Middle Row: Price & Day Range (Left) + Inline Sparkline (Right) */}
                      <div className="wl-card-mid">
                        <div style={{ minWidth: 0 }}>
                          <div
                            className="tabular-nums"
                            style={{
                              fontSize: '14.5px',
                              fontWeight: 800,
                              color: 'var(--text-primary)',
                              lineHeight: 1.1,
                            }}
                          >
                            {q?.price !== null && q?.price !== undefined ? formatRupiah(q.price) : '—'}
                          </div>
                          <div
                            className="tabular-nums"
                            style={{
                              fontSize: '9.5px',
                              color: 'var(--text-muted)',
                              marginTop: '2px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {q?.low !== null &&
                            q?.low !== undefined &&
                            q?.high !== null &&
                            q?.high !== undefined
                              ? `${new Intl.NumberFormat('id-ID').format(q.low)}–${new Intl.NumberFormat('id-ID').format(q.high)}`
                              : '—'}
                          </div>
                        </div>

                        <div className="wl-card-spark">
                          <StockPriceChart
                            ticker={item.ticker}
                            price={q?.price}
                            low52w={q?.low52w}
                            high52w={q?.high52w}
                            changePct={q?.changePct}
                            history52w={q?.history52w}
                            compact
                          />
                        </div>
                      </div>

                      {/* 4-Stat Micro Strip: MCap | P/E | EPS | Vol */}
                      <div className="wl-stock-card-metrics">
                        <div className="wl-stock-card-metric-item">
                          <div className="wl-stock-card-metric-label">MCap</div>
                          <div className="wl-stock-card-metric-value">
                            {formatMarketCap(q?.marketCapIdr).replace(/^Rp\s*/, '')}
                          </div>
                        </div>
                        <div className="wl-stock-card-metric-item">
                          <div className="wl-stock-card-metric-label">P/E</div>
                          <div className="wl-stock-card-metric-value">
                            {q?.pe !== null && q?.pe !== undefined ? q.pe.toFixed(1) : '—'}
                          </div>
                        </div>
                        <div className="wl-stock-card-metric-item">
                          <div className="wl-stock-card-metric-label">EPS</div>
                          <div className="wl-stock-card-metric-value">
                            {q?.eps !== null && q?.eps !== undefined
                              ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(q.eps)
                              : '—'}
                          </div>
                        </div>
                        <div className="wl-stock-card-metric-item">
                          <div className="wl-stock-card-metric-label">Vol</div>
                          <div className="wl-stock-card-metric-value">
                            {formatCompactVolume(q?.volume)}
                          </div>
                        </div>
                      </div>

                      {/* Optional 1-line Target/Notes pill (zero wasted height when empty) */}
                      {(item.targetBuyPrice || item.targetSellPrice || item.notes) && (
                        <div className="wl-card-target-line" title={item.notes || undefined}>
                          {item.priceStatus !== 'no_target' && item.priceStatus !== 'unavailable' && (
                            <span
                              className={`wl-pill ${
                                item.priceStatus === 'below_buy_target'
                                  ? 'wl-pill--positive'
                                  : item.priceStatus === 'above_sell_target'
                                    ? 'wl-pill--amber'
                                    : 'wl-pill--blue'
                              }`}
                              style={{ fontSize: '8.5px', padding: '1px 5px' }}
                            >
                              {item.priceStatus === 'below_buy_target'
                                ? 'Buy'
                                : item.priceStatus === 'above_sell_target'
                                  ? 'TP'
                                  : 'Plan'}
                            </span>
                          )}
                          <span className="tabular-nums" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.targetBuyPrice
                              ? `≤${new Intl.NumberFormat('id-ID').format(item.targetBuyPrice)}`
                              : ''}
                            {item.targetBuyPrice && item.targetSellPrice ? ' · ' : ''}
                            {item.targetSellPrice
                              ? `≥${new Intl.NumberFormat('id-ID').format(item.targetSellPrice)}`
                              : ''}
                            {!item.targetBuyPrice && !item.targetSellPrice && item.notes
                              ? `“${item.notes}”`
                              : ''}
                          </span>
                        </div>
                      )}
                    </article>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={watchlistCaptionId}
              className="wl-table-wrapper"
            >
              <table className="wl-table">
                <caption id={watchlistCaptionId}>Personal IDX Stock Watchlist</caption>
                <thead>
                  <tr>
                    <th
                      scope="col"
                      aria-sort={sortKey === 'ticker' ? sortDir : undefined}
                    >
                      <button
                        type="button"
                        className="wl-sort-btn"
                        aria-description="Sortable"
                        onClick={() => handleSort('ticker', 'Stock')}
                      >
                        <span>Stock</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={sortKey === 'price' ? sortDir : undefined}
                    >
                      <button
                        type="button"
                        className="wl-sort-btn wl-sort-btn--right"
                        aria-description="Sortable"
                        onClick={() => handleSort('price', 'Price')}
                      >
                        <span>Price</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={sortKey === 'changePct' ? sortDir : undefined}
                    >
                      <button
                        type="button"
                        className="wl-sort-btn wl-sort-btn--right"
                        aria-description="Sortable"
                        onClick={() => handleSort('changePct', 'Change %')}
                      >
                        <span>Change</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th scope="col">Day Range</th>
                    <th scope="col">52W Range</th>
                    <th scope="col">Target Plan</th>
                    <th
                      scope="col"
                      aria-sort={sortKey === 'marketCap' ? sortDir : undefined}
                    >
                      <button
                        type="button"
                        className="wl-sort-btn wl-sort-btn--right"
                        aria-description="Sortable"
                        onClick={() => handleSort('marketCap', 'Market Cap')}
                      >
                        <span>Valuation</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th scope="col" style={{ textAlign: 'right' }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWatchlist.map((item) => {
                    const q = item.quote;
                    return (
                      <tr key={item.id}>
                        <th scope="row">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(item.ticker)}
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 800,
                                fontSize: '13.5px',
                                color: 'var(--primary)',
                                padding: 0,
                                textDecoration: 'none',
                              }}
                              title={`Open ${item.ticker} details`}
                            >
                              {item.ticker}
                            </button>
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 'var(--radius-xs)',
                                background: 'var(--bg-chip)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {item.exchange}
                            </span>
                            {q?.isStale && (
                              <span
                                title="Showing last cached price"
                                className="wl-pill wl-pill--amber"
                                style={{ fontSize: '9.5px', padding: '1px 6px' }}
                              >
                                Stale
                              </span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: '11.5px',
                              color: 'var(--text-muted)',
                              fontWeight: 500,
                              marginTop: '2px',
                              maxWidth: '220px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={item.name}
                          >
                            {item.name}
                          </div>
                          {item.notes && (
                            <div
                              style={{
                                fontSize: '11px',
                                color: 'var(--text-secondary)',
                                marginTop: '3px',
                                maxWidth: '220px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              title={item.notes}
                            >
                              “{item.notes}”
                            </div>
                          )}
                        </th>

                        <td className="wl-num-cell">
                          <div style={{ fontWeight: 800, fontSize: '13.5px', color: 'var(--text-primary)' }}>
                            {q?.price !== null && q?.price !== undefined ? formatRupiah(q.price) : '—'}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            Vol {formatCompactVolume(q?.volume)}
                          </div>
                        </td>

                        <td className="wl-num-cell">{renderChangePill(q?.changePct)}</td>

                        <td className="wl-num-cell" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {q?.low !== null &&
                          q?.low !== undefined &&
                          q?.high !== null &&
                          q?.high !== undefined
                            ? `${formatRupiah(q.low)} – ${formatRupiah(q.high)}`
                            : '—'}
                        </td>

                        <td>
                          <StockPriceChart
                            ticker={item.ticker}
                            price={q?.price}
                            prevClose={q?.prevClose}
                            open={q?.open}
                            low={q?.low}
                            high={q?.high}
                            low52w={q?.low52w}
                            high52w={q?.high52w}
                            changePct={q?.changePct}
                            history52w={q?.history52w}
                            compact
                          />
                        </td>

                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                            {renderPriceStatusBadge(item)}
                            {(item.targetBuyPrice || item.targetSellPrice) && (
                              <span className="tabular-nums" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                {item.targetBuyPrice ? `Buy ≤ ${formatRupiah(item.targetBuyPrice)}` : ''}
                                {item.targetBuyPrice && item.targetSellPrice ? ' · ' : ''}
                                {item.targetSellPrice ? `Sell ≥ ${formatRupiah(item.targetSellPrice)}` : ''}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="wl-num-cell">
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                            {formatMarketCap(q?.marketCapIdr)}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            P/E {q?.pe !== null && q?.pe !== undefined ? q.pe.toFixed(1) : '—'} · EPS{' '}
                            {q?.eps !== null && q?.eps !== undefined ? q.eps.toFixed(0) : '—'}
                          </div>
                        </td>

                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn-danger-ghost"
                            onClick={() => handleOpenEdit(item)}
                            title={`Edit ${item.ticker}`}
                            aria-label={`Edit ${item.ticker}`}
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn-danger-ghost"
                            onClick={() => void handleDeleteItem(item)}
                            disabled={busyTicker === item.ticker}
                            title={`Remove ${item.ticker}`}
                            aria-label={`Remove ${item.ticker}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          /* IDX MARKET CATALOG (CARD OR LIST VIEW) */
          filteredCatalog.length === 0 ? (
            <div
              style={{
                padding: '40px 20px',
                textAlign: 'center',
                border: '1.5px dashed var(--border-light)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-app)',
                color: 'var(--text-muted)',
                fontSize: '13px',
              }}
            >
              No market quotes loaded yet. Verify your Google Sheets Service Account env vars or
              click <strong>Refresh Quotes</strong>.
            </div>
          ) : displayLayout === 'ribbon' ? (
            <ul className="wl-ribbon-grid" aria-label="IDX Market Stock Catalog Ribbons">
              {filteredCatalog.map((stock) => {
                const isWatched = stock.inWatchlist || watchedTickers.has(stock.ticker);
                const toneClass =
                  stock.changePct !== null && stock.changePct > 0
                    ? 'wl-ribbon-row--positive'
                    : stock.changePct !== null && stock.changePct < 0
                      ? 'wl-ribbon-row--negative'
                      : 'wl-ribbon-row--neutral';

                return (
                  <li key={stock.ticker}>
                    <article
                      className={`wl-ribbon-row ${toneClass}`}
                      onClick={() => handleOpenDetail(stock.ticker)}
                    >
                      <div className="wl-ribbon-id">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 800,
                              fontSize: '13.5px',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {stock.ticker}
                          </span>
                          {stock.isStale && (
                            <span className="wl-pill wl-pill--amber" style={{ fontSize: '9px', padding: '1px 5px' }}>
                              Stale
                            </span>
                          )}
                        </div>
                        <div className="wl-ribbon-name" title={stock.name || stock.ticker}>
                          {stock.name || '—'}
                        </div>
                      </div>

                      <div className="wl-ribbon-spark">
                        <StockPriceChart
                          ticker={stock.ticker}
                          price={stock.price}
                          low52w={stock.low52w}
                          high52w={stock.high52w}
                          changePct={stock.changePct}
                          history52w={stock.history52w}
                          compact
                        />
                      </div>

                      <div className="wl-ribbon-price">
                        <div
                          className="tabular-nums"
                          style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.15 }}
                        >
                          {stock.price !== null ? formatRupiah(stock.price) : '—'}
                        </div>
                        <div style={{ marginTop: '2px', display: 'flex', justifyContent: 'flex-end' }}>
                          {renderChangePill(stock.changePct)}
                        </div>
                      </div>

                      <div className="wl-ribbon-meta">
                        <span>
                          MCap <strong>{formatMarketCap(stock.marketCapIdr).replace(/^Rp\s*/, '')}</strong>
                        </span>
                        <span>
                          PE <strong>{stock.pe !== null ? stock.pe.toFixed(1) : '—'}</strong>
                        </span>
                        <span>
                          EPS{' '}
                          <strong>
                            {stock.eps !== null
                              ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(stock.eps)
                              : '—'}
                          </strong>
                        </span>
                        <span>
                          Vol <strong>{formatCompactVolume(stock.volume)}</strong>
                        </span>
                      </div>

                      <div className="wl-ribbon-actions">
                        {isWatched ? (
                          <span
                            className="wl-pill wl-pill--positive"
                            style={{ padding: '3px 7px', fontSize: '10px' }}
                            title="In your watchlist"
                          >
                            <Check size={11} />
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '4px 8px', fontSize: '11px' }}
                            disabled={busyTicker === stock.ticker}
                            title={`Watch ${stock.ticker}`}
                            aria-label={`Watch ${stock.ticker}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleQuickWatchFromCatalog(stock);
                            }}
                          >
                            <Plus size={12} />
                          </button>
                        )}
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          ) : displayLayout === 'card' ? (
            <ul className="wl-catalog-grid" aria-label="IDX Market Stock Catalog Cards">
              {filteredCatalog.map((stock) => {
                const isWatched = stock.inWatchlist || watchedTickers.has(stock.ticker);
                const toneClass =
                  stock.changePct !== null && stock.changePct > 0
                    ? 'wl-stock-card--positive'
                    : stock.changePct !== null && stock.changePct < 0
                      ? 'wl-stock-card--negative'
                      : 'wl-stock-card--neutral';

                return (
                  <li key={stock.ticker}>
                    <article
                      className={`wl-stock-card ${toneClass}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => handleOpenDetail(stock.ticker)}
                    >
                      {/* Ultra-Compact Card Top: Ticker + Change% + Watch Action */}
                      <div>
                        <div className="wl-card-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 800,
                                fontSize: '13px',
                                color: 'var(--text-primary)',
                                lineHeight: 1.15,
                              }}
                            >
                              {stock.ticker}
                            </span>
                            {stock.changePct !== null && (
                              <span
                                className={`wl-pill tabular-nums ${
                                  stock.changePct > 0
                                    ? 'wl-pill--positive'
                                    : stock.changePct < 0
                                      ? 'wl-pill--negative'
                                      : 'wl-pill--neutral'
                                }`}
                                style={{ padding: '1px 5px', fontSize: '9.5px' }}
                              >
                                {stock.changePct > 0
                                  ? `+${stock.changePct.toFixed(2)}%`
                                  : `${stock.changePct.toFixed(2)}%`}
                              </span>
                            )}
                          </div>

                          {isWatched ? (
                            <span
                              className="wl-pill wl-pill--positive"
                              style={{ padding: '2px 5px', fontSize: '9.5px' }}
                              title="Watching"
                            >
                              <Check size={10} />
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '2px 6px', fontSize: '10px', borderRadius: '6px' }}
                              disabled={busyTicker === stock.ticker}
                              title={`Watch ${stock.ticker}`}
                              aria-label={`Watch ${stock.ticker}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleQuickWatchFromCatalog(stock);
                              }}
                            >
                              <Plus size={11} />
                            </button>
                          )}
                        </div>

                        <div
                          style={{
                            fontSize: '10px',
                            color: 'var(--text-muted)',
                            fontWeight: 500,
                            marginTop: '1px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={stock.name || stock.ticker}
                        >
                          {stock.name || '—'}
                        </div>
                      </div>

                      {/* Middle Row: Price & Day Range (Left) + Inline Sparkline (Right) */}
                      <div className="wl-card-mid">
                        <div style={{ minWidth: 0 }}>
                          <div
                            className="tabular-nums"
                            style={{
                              fontSize: '14.5px',
                              fontWeight: 800,
                              color: 'var(--text-primary)',
                              lineHeight: 1.1,
                            }}
                          >
                            {stock.price !== null ? formatRupiah(stock.price) : '—'}
                          </div>
                          <div
                            className="tabular-nums"
                            style={{
                              fontSize: '9.5px',
                              color: 'var(--text-muted)',
                              marginTop: '2px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {stock.low !== null && stock.high !== null
                              ? `${new Intl.NumberFormat('id-ID').format(stock.low)}–${new Intl.NumberFormat('id-ID').format(stock.high)}`
                              : '—'}
                          </div>
                        </div>

                        <div className="wl-card-spark">
                          <StockPriceChart
                            ticker={stock.ticker}
                            price={stock.price}
                            low52w={stock.low52w}
                            high52w={stock.high52w}
                            changePct={stock.changePct}
                            history52w={stock.history52w}
                            compact
                          />
                        </div>
                      </div>

                      {/* 4-Stat Micro Strip: MCap | P/E | EPS | Vol */}
                      <div className="wl-stock-card-metrics">
                        <div className="wl-stock-card-metric-item">
                          <div className="wl-stock-card-metric-label">MCap</div>
                          <div className="wl-stock-card-metric-value">
                            {formatMarketCap(stock.marketCapIdr).replace(/^Rp\s*/, '')}
                          </div>
                        </div>
                        <div className="wl-stock-card-metric-item">
                          <div className="wl-stock-card-metric-label">P/E</div>
                          <div className="wl-stock-card-metric-value">
                            {stock.pe !== null ? stock.pe.toFixed(1) : '—'}
                          </div>
                        </div>
                        <div className="wl-stock-card-metric-item">
                          <div className="wl-stock-card-metric-label">EPS</div>
                          <div className="wl-stock-card-metric-value">
                            {stock.eps !== null
                              ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(stock.eps)
                              : '—'}
                          </div>
                        </div>
                        <div className="wl-stock-card-metric-item">
                          <div className="wl-stock-card-metric-label">Vol</div>
                          <div className="wl-stock-card-metric-value">
                            {formatCompactVolume(stock.volume)}
                          </div>
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={catalogCaptionId}
              className="wl-table-wrapper"
            >
              <table className="wl-table wl-table--catalog">
                <caption id={catalogCaptionId}>IDX Market Stock Catalog</caption>
                <thead>
                  <tr>
                    <th scope="col" aria-sort={sortKey === 'ticker' ? sortDir : undefined}>
                      <button
                        type="button"
                        className="wl-sort-btn"
                        aria-description="Sortable"
                        onClick={() => handleSort('ticker', 'Stock')}
                      >
                        <span>Stock</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th scope="col" aria-sort={sortKey === 'price' ? sortDir : undefined}>
                      <button
                        type="button"
                        className="wl-sort-btn wl-sort-btn--right"
                        aria-description="Sortable"
                        onClick={() => handleSort('price', 'Price')}
                      >
                        <span>Price</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th scope="col" aria-sort={sortKey === 'changePct' ? sortDir : undefined}>
                      <button
                        type="button"
                        className="wl-sort-btn wl-sort-btn--right"
                        aria-description="Sortable"
                        onClick={() => handleSort('changePct', 'Change %')}
                      >
                        <span>Change</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th scope="col">Day Range</th>
                    <th scope="col" aria-sort={sortKey === 'volume' ? sortDir : undefined}>
                      <button
                        type="button"
                        className="wl-sort-btn wl-sort-btn--right"
                        aria-description="Sortable"
                        onClick={() => handleSort('volume', 'Volume')}
                      >
                        <span>Volume</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th scope="col" aria-sort={sortKey === 'marketCap' ? sortDir : undefined}>
                      <button
                        type="button"
                        className="wl-sort-btn wl-sort-btn--right"
                        aria-description="Sortable"
                        onClick={() => handleSort('marketCap', 'Market Cap')}
                      >
                        <span>Market Cap</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th scope="col" aria-sort={sortKey === 'pe' ? sortDir : undefined}>
                      <button
                        type="button"
                        className="wl-sort-btn wl-sort-btn--right"
                        aria-description="Sortable"
                        onClick={() => handleSort('pe', 'P/E')}
                      >
                        <span>P/E & EPS</span>
                        <span className="wl-sort-indicator" aria-hidden="true">
                          <ArrowUp size={12} />
                        </span>
                      </button>
                    </th>
                    <th scope="col" style={{ textAlign: 'right' }}>
                      Watchlist
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCatalog.map((stock) => {
                    const isWatched = stock.inWatchlist || watchedTickers.has(stock.ticker);
                    return (
                      <tr key={stock.ticker}>
                        <th scope="row">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(stock.ticker)}
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 800,
                                fontSize: '13.5px',
                                color: 'var(--primary)',
                                padding: 0,
                              }}
                              title={`Open ${stock.ticker} details`}
                            >
                              {stock.ticker}
                            </button>
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 'var(--radius-xs)',
                                background: 'var(--bg-chip)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {stock.exchange}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: '11.5px',
                              color: 'var(--text-muted)',
                              fontWeight: 500,
                              marginTop: '2px',
                              maxWidth: '220px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={stock.name || stock.ticker}
                          >
                            {stock.name || '—'}
                          </div>
                        </th>

                        <td className="wl-num-cell" style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                          {stock.price !== null ? formatRupiah(stock.price) : '—'}
                        </td>

                        <td className="wl-num-cell">{renderChangePill(stock.changePct)}</td>

                        <td className="wl-num-cell" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {stock.low !== null && stock.high !== null
                            ? `${formatRupiah(stock.low)} – ${formatRupiah(stock.high)}`
                            : '—'}
                        </td>

                        <td className="wl-num-cell">{formatCompactVolume(stock.volume)}</td>

                        <td className="wl-num-cell" style={{ fontWeight: 700 }}>
                          {formatMarketCap(stock.marketCapIdr)}
                        </td>

                        <td className="wl-num-cell">
                          <div>{stock.pe !== null ? `P/E ${stock.pe.toFixed(1)}` : 'P/E —'}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            EPS {stock.eps !== null ? stock.eps.toFixed(0) : '—'}
                          </div>
                        </td>

                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {isWatched ? (
                            <span className="wl-pill wl-pill--positive">
                              <Check size={12} />
                              <span>Watching</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '6px 12px', fontSize: '12px' }}
                              disabled={busyTicker === stock.ticker}
                              onClick={() => void handleQuickWatchFromCatalog(stock)}
                            >
                              <Plus size={13} />
                              <span>{busyTicker === stock.ticker ? 'Adding...' : 'Watch'}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* Native Accessible Modal for Add / Edit */}
      <WatchlistItemModal
        key={isModalOpen ? editingItem?.id || 'new-open' : 'closed'}
        isOpen={isModalOpen}
        editingItem={editingItem}
        catalog={catalog}
        watchedTickers={watchedTickers}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSubmitModal}
      />
    </div>
  );
};
