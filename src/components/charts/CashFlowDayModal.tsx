import React, { useEffect, useId, useRef } from 'react';
import { TransactionItem, TransactionType } from '../../types';
import { formatRupiah } from '../../utils/financialCalculations';
import { ArrowDownLeft, ArrowUpRight, Calendar, PlusCircle, X } from 'lucide-react';

export interface CashFlowDayBucket {
  key: string;
  label: string;
  fullLabel: string;
  inflow: number;
  outflow: number;
  net: number;
  count: number;
  items: TransactionItem[];
}

interface CashFlowDayModalProps {
  bucket: CashFlowDayBucket | null;
  onClose: () => void;
  onOpenAddTx?: (type?: TransactionType) => void;
}

export const CashFlowDayModal: React.FC<CashFlowDayModalProps> = ({
  bucket,
  onClose,
  onOpenAddTx,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (bucket) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [bucket]);

  // Fallback for browsers without native `closedby="any"` support (e.g. Safari)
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

  return (
    <dialog
      ref={dialogRef}
      className="cf-day-modal"
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      {bucket && (
        <>
          {/* Modal Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-light)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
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
                <Calendar size={17} />
              </div>
              <div style={{ minWidth: 0 }}>
                <h1
                  id={titleId}
                  style={{
                    fontSize: '15px',
                    fontWeight: 800,
                    color: 'var(--text-primary)',
                    margin: 0,
                    lineHeight: 1.3,
                  }}
                >
                  {bucket.fullLabel}
                </h1>
                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {bucket.count} {bucket.count === 1 ? 'transaction' : 'transactions'} recorded
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close transactions modal"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: '1px solid var(--border-light)',
                background: 'var(--bg-chip)',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Day KPI Summary */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '10px',
              padding: '12px 20px',
              background: 'var(--bg-chip)',
              borderBottom: '1px solid var(--border-light)',
            }}
          >
            <div>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: 600, display: 'block' }}>
                Inflow
              </span>
              <span className="tabular-nums" style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--emerald)' }}>
                +{formatRupiah(bucket.inflow)}
              </span>
            </div>
            <div>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: 600, display: 'block' }}>
                Outflow
              </span>
              <span className="tabular-nums" style={{ fontSize: '13.5px', fontWeight: 800, color: 'var(--rose)' }}>
                -{formatRupiah(bucket.outflow)}
              </span>
            </div>
            <div>
              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: 600, display: 'block' }}>
                Net
              </span>
              <span
                className="tabular-nums"
                style={{
                  fontSize: '13.5px',
                  fontWeight: 800,
                  color: bucket.net >= 0 ? 'var(--emerald)' : 'var(--rose)',
                }}
              >
                {bucket.net >= 0 ? '+' : '-'}
                {formatRupiah(Math.abs(bucket.net))}
              </span>
            </div>
          </div>

          {/* Transaction List */}
          <div
            style={{
              padding: '14px 20px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              maxHeight: '360px',
            }}
          >
            {bucket.items.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '28px 16px',
                  color: 'var(--text-muted)',
                  fontSize: '12.5px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <span>No transactions recorded on this date.</span>
                {onOpenAddTx && (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      dialogRef.current?.close();
                      onOpenAddTx('expense');
                    }}
                  >
                    <PlusCircle size={14} />
                    <span>Record Expense</span>
                  </button>
                )}
              </div>
            ) : (
              bucket.items.map((tx) => {
                const isIncome = tx.type === 'income';
                return (
                  <div
                    key={tx.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-light)',
                      background: '#FFFFFF',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '8px',
                          background: isIncome ? 'rgba(5, 150, 105, 0.1)' : 'rgba(244, 63, 94, 0.1)',
                          color: isIncome ? 'var(--emerald)' : 'var(--rose)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {isIncome ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 700,
                            color: 'var(--text-primary)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {tx.title}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 600,
                              color: 'var(--text-secondary)',
                              background: 'var(--bg-chip)',
                              padding: '1px 7px',
                              borderRadius: 'var(--radius-full)',
                            }}
                          >
                            {tx.category}
                          </span>
                          {!isIncome && tx.isImpulse && (
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 700,
                                color: 'var(--rose)',
                                background: 'rgba(244, 63, 94, 0.1)',
                                padding: '1px 7px',
                                borderRadius: 'var(--radius-full)',
                              }}
                            >
                              Impulse
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      className="tabular-nums"
                      style={{
                        fontSize: '13px',
                        fontWeight: 800,
                        color: isIncome ? 'var(--emerald)' : 'var(--rose)',
                        flexShrink: 0,
                      }}
                    >
                      {isIncome ? '+' : '-'}
                      {formatRupiah(Number(tx.amount) || 0)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </dialog>
  );
};
