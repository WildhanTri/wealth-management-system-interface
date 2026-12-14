import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { LineChart, Plus, Save, Search, Target, X } from 'lucide-react';
import { MarketCatalogItem, WatchlistItem } from '../../types';
import { CurrencyInput } from '../CurrencyInput';
import { formatRupiah } from '../../utils/financialCalculations';

export interface WatchlistFormValues {
  ticker: string;
  exchange: string;
  customName: string | null;
  targetBuyPrice: number | null;
  targetSellPrice: number | null;
  notes: string | null;
}

interface WatchlistItemModalProps {
  isOpen: boolean;
  editingItem: WatchlistItem | null;
  initialTicker?: string;
  initialName?: string;
  catalog: MarketCatalogItem[];
  watchedTickers: Set<string>;
  onClose: () => void;
  onSubmit: (values: WatchlistFormValues, editingId?: string) => Promise<string | null>;
}

export const WatchlistItemModal: React.FC<WatchlistItemModalProps> = ({
  isOpen,
  editingItem,
  initialTicker,
  initialName,
  catalog,
  watchedTickers,
  onClose,
  onSubmit,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [ticker, setTicker] = useState(editingItem?.ticker || initialTicker || '');
  const [exchange, setExchange] = useState(editingItem?.exchange || 'IDX');
  const [customName, setCustomName] = useState(
    editingItem?.customName || editingItem?.name || initialName || ''
  );
  const [targetBuyPrice, setTargetBuyPrice] = useState<number | ''>(
    editingItem?.targetBuyPrice !== null && editingItem?.targetBuyPrice !== undefined
      ? editingItem.targetBuyPrice
      : ''
  );
  const [targetSellPrice, setTargetSellPrice] = useState<number | ''>(
    editingItem?.targetSellPrice !== null && editingItem?.targetSellPrice !== undefined
      ? editingItem.targetSellPrice
      : ''
  );
  const [notes, setNotes] = useState(editingItem?.notes || '');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Fallback for browsers without native `closedby="any"` support (e.g., Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const filteredSuggestions = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalog
      .filter((item) => !watchedTickers.has(item.ticker.toUpperCase()))
      .filter(
        (item) =>
          !q ||
          item.ticker.toLowerCase().includes(q) ||
          (item.name && item.name.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [catalog, watchedTickers, catalogSearch]);

  const handleSelectSuggestion = (item: MarketCatalogItem) => {
    setTicker(item.ticker);
    setExchange(item.exchange || 'IDX');
    setCustomName(item.name || '');
    setErrorMsg(null);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTicker = ticker.trim().toUpperCase().replace(/^IDX:/, '').replace(/\.JK$/, '');
    if (!cleanTicker) {
      setErrorMsg('Stock ticker is required (e.g. BBCA, BBRI, TLKM).');
      return;
    }

    const buyNum = targetBuyPrice === '' ? null : Number(targetBuyPrice);
    const sellNum = targetSellPrice === '' ? null : Number(targetSellPrice);
    if (buyNum !== null && sellNum !== null && sellNum > 0 && buyNum > sellNum) {
      setErrorMsg('Target sell price should be greater than or equal to target buy price.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const err = await onSubmit(
      {
        ticker: cleanTicker,
        exchange: exchange.trim().toUpperCase() || 'IDX',
        customName: customName.trim() || null,
        targetBuyPrice: buyNum,
        targetSellPrice: sellNum,
        notes: notes.trim() || null,
      },
      editingItem?.id
    );

    setIsSubmitting(false);
    if (err) {
      setErrorMsg(err);
    } else {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="cf-day-modal"
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {isOpen && (
        <>
          <div className="modal-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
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
              <div style={{ minWidth: 0 }}>
                <h1 id={titleId} className="modal-title" style={{ margin: 0 }}>
                  {editingItem ? `Edit ${editingItem.ticker}` : 'Add Stock to Watchlist'}
                </h1>
                <p className="modal-subtitle">
                  {editingItem
                    ? 'Update target entry/exit prices and investment notes'
                    : 'Pick from IDX market catalog or enter any ticker manually'}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close modal"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleFormSubmit} className="modal-body">
            {errorMsg && (
              <div
                role="alert"
                style={{
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--rose-light)',
                  color: 'var(--rose)',
                  fontSize: '12.5px',
                  fontWeight: 600,
                }}
              >
                {errorMsg}
              </div>
            )}

            {/* Quick pick from active market provider catalog */}
            {!editingItem && catalog.length > 0 && (
              <div className="form-group">
                <label className="form-label" htmlFor="wl-catalog-search">
                  <Search size={14} />
                  <span>Quick Pick from IDX Catalog</span>
                </label>
                <input
                  id="wl-catalog-search"
                  type="search"
                  className="form-input"
                  placeholder="Search BBCA, BBRI, TLKM..."
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                />
                {filteredSuggestions.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '6px',
                      marginTop: '8px',
                    }}
                  >
                    {filteredSuggestions.map((item) => {
                      const isSelected = ticker.toUpperCase() === item.ticker.toUpperCase();
                      return (
                        <button
                          key={item.ticker}
                          type="button"
                          onClick={() => handleSelectSuggestion(item)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 'var(--radius-full)',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            border: isSelected
                              ? '1px solid var(--primary)'
                              : '1px solid var(--border-light)',
                            background: isSelected ? 'var(--primary)' : 'var(--bg-app)',
                            color: isSelected ? '#FFFFFF' : 'var(--text-primary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <span>{item.ticker}</span>
                          {item.price !== null && (
                            <span
                              className="tabular-nums"
                              style={{
                                fontSize: '10.5px',
                                opacity: isSelected ? 0.9 : 0.7,
                              }}
                            >
                              {formatRupiah(item.price)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="responsive-grid-2" style={{ gap: '12px' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="wl-ticker">
                  Ticker Symbol *
                </label>
                <input
                  id="wl-ticker"
                  type="text"
                  className="form-input"
                  placeholder="e.g. BBCA"
                  value={ticker}
                  onChange={(e) => setTicker(e.target.value.toUpperCase())}
                  disabled={Boolean(editingItem)}
                  autoFocus={!editingItem}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="wl-exchange">
                  Exchange
                </label>
                <input
                  id="wl-exchange"
                  type="text"
                  className="form-input"
                  placeholder="IDX"
                  value={exchange}
                  onChange={(e) => setExchange(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="wl-custom-name">
                Company Name / Label (Optional)
              </label>
              <input
                id="wl-custom-name"
                type="text"
                className="form-input"
                placeholder="Auto-filled from market feed if left blank"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
              />
            </div>

            <div className="responsive-grid-2" style={{ gap: '12px' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="wl-buy-target">
                  <Target size={14} />
                  <span>Target Buy Price</span>
                </label>
                <CurrencyInput
                  id="wl-buy-target"
                  value={targetBuyPrice}
                  onChange={setTargetBuyPrice}
                  placeholder="Optional entry price"
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="wl-sell-target">
                  <Target size={14} />
                  <span>Target Sell Price</span>
                </label>
                <CurrencyInput
                  id="wl-sell-target"
                  value={targetSellPrice}
                  onChange={setTargetSellPrice}
                  placeholder="Optional take-profit"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="wl-notes">
                Investment Thesis / Notes
              </label>
              <textarea
                id="wl-notes"
                rows={3}
                className="form-input"
                style={{ height: 'auto', paddingTop: '10px', resize: 'vertical' }}
                placeholder="e.g. Accumulate near support 5.800, strong ROE & dividend yield..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-neutral" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={isSubmitting}>
                {editingItem ? <Save size={15} /> : <Plus size={15} />}
                <span>
                  {isSubmitting
                    ? 'Saving...'
                    : editingItem
                      ? 'Save Changes'
                      : 'Add to Watchlist'}
                </span>
              </button>
            </div>
          </form>
        </>
      )}
    </dialog>
  );
};
