'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Flag,
  Loader2,
  Send,
  X,
} from 'lucide-react';

export type OmrItemStatus = 'unanswered' | 'answered' | 'correct' | 'wrong';

export interface OmrBubbleItem {
  id: string;
  orderNumber: number;
  flagged: boolean;
  status: OmrItemStatus;
}

export interface OmrAnswerSheetProps {
  items: readonly OmrBubbleItem[];
  currentIndex: number;
  onSelectIndex: (index: number) => void;
  answeredCount: number;
  totalCount: number;
  flaggedCount: number;
  canSubmit: boolean;
  isSubmitting: boolean;
  isSubmitted: boolean;
  onRequestSubmit: () => void;
}

function getBubbleClasses(status: OmrItemStatus, isCurrent: boolean): string {
  const currentRing = isCurrent
    ? 'ring-2 ring-[var(--accent-cobalt)] ring-offset-2 ring-offset-[var(--bg-surface)]'
    : '';

  switch (status) {
    case 'correct':
      return `border-[var(--state-correct)] bg-[var(--state-correct)] text-white ${currentRing}`;
    case 'wrong':
      return `border-[var(--state-wrong)] bg-[var(--state-wrong)] text-white ${currentRing}`;
    case 'answered':
      return `border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white ${currentRing}`;
    case 'unanswered':
      return `border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--accent-cobalt)] hover:bg-[var(--bg-subtle)] ${currentRing}`;
  }
}

export function OmrAnswerSheet({
  items,
  currentIndex,
  onSelectIndex,
  answeredCount,
  totalCount,
  flaggedCount,
  canSubmit,
  isSubmitting,
  isSubmitted,
  onRequestSubmit,
}: OmrAnswerSheetProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleJump = (index: number) => {
    onSelectIndex(index);
    setMobileOpen(false);
  };

  const renderGridAndLegend = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-5 justify-items-center gap-2.5 sm:grid-cols-6 lg:grid-cols-5">
        {items.map((item, idx) => {
          const isCurrent = idx === currentIndex;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleJump(idx)}
              aria-label={`Câu ${item.orderNumber}${item.flagged ? ', đã đánh dấu xem lại' : ''}`}
              aria-current={isCurrent ? 'step' : undefined}
              className={`relative flex aspect-square h-[38px] w-[38px] items-center justify-center rounded-full border text-sm font-bold tabular-nums transition-colors ${getBubbleClasses(item.status, isCurrent)}`}
            >
              <span>{item.orderNumber}</span>
              {item.flagged && (
                <span
                  aria-hidden="true"
                  className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--state-warn)] ring-2 ring-[var(--bg-surface)]"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[var(--border-line)] pt-3 text-[11px] text-[var(--ink-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-cobalt)]" />
          Đã chọn
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]" />
          Chưa làm
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--state-warn)]" />
          Đánh dấu
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--state-correct)]" />
          Đúng
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--state-wrong)]" />
          Sai
        </span>
      </div>

      {canSubmit && !isSubmitted && (
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => {
            setMobileOpen(false);
            onRequestSubmit();
          }}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--accent-cobalt)] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-60"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isSubmitting ? 'Đang nộp bài...' : 'Nộp bài'}</span>
        </button>
      )}

      {isSubmitted && (
        <div className="flex items-center justify-center gap-1.5 rounded-[6px] border border-[var(--state-correct)] bg-[var(--state-correct-soft)] px-3 py-2 text-xs font-semibold text-[var(--state-correct)]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Bài làm đã được nộp</span>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Right OMR Panel */}
      <aside
        aria-label="Phiếu trả lời OMR"
        className="hidden lg:block"
      >
        <div className="sticky top-20 rounded-[4px] border border-[var(--border-line)] bg-[var(--bg-surface)] p-4">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--border-line)] pb-3">
            <div>
              <h2 className="font-serif text-base font-bold text-[var(--ink-primary)]">
                Phiếu trả lời
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                Đã làm {answeredCount}/{totalCount} câu
                {flaggedCount > 0 ? ` · ${flaggedCount} đánh dấu` : ''}
              </p>
            </div>
            <ClipboardList
              className="h-5 w-5 text-[var(--accent-cobalt)]"
              aria-hidden="true"
            />
          </div>

          {renderGridAndLegend()}
        </div>
      </aside>

      {/* Mobile Sticky Drawer Trigger Bar (positioned above StudentLayout mobile Bottom Nav) */}
      <div className="fixed inset-x-0 bottom-[57px] z-30 border-t border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2 shadow-[0_-2px_8px_rgba(19,38,58,0.08)] md:bottom-0 lg:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
            <span>
              Đã làm {answeredCount}/{totalCount}
            </span>
            {flaggedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--state-warn-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--state-warn)]">
                <Flag className="h-3 w-3" aria-hidden="true" />
                {flaggedCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-bold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              <span>Mở phiếu trả lời</span>
            </button>

            {canSubmit && !isSubmitted && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onRequestSubmit}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[var(--accent-cobalt)] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[var(--accent-cobalt-dark)] disabled:opacity-60"
              >
                {isSubmitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Nộp bài</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile OMR Bottom-Sheet Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Phiếu trả lời OMR"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/45 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="max-h-[82vh] overflow-y-auto rounded-t-[10px] border-t border-[var(--border-line)] bg-[var(--bg-surface)] p-4 pb-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-[var(--border-line)] pb-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-[var(--ink-primary)]">
                  Phiếu trả lời OMR
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                  Đã làm {answeredCount}/{totalCount} câu
                  {flaggedCount > 0 ? ` · ${flaggedCount} câu đánh dấu` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Đóng phiếu trả lời"
                className="flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border-line)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {renderGridAndLegend()}
          </div>
        </div>
      )}
    </>
  );
}
