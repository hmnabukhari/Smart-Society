import React, { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Inbox,
  ShieldAlert,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';

export function StatCard({
  label,
  value,
  subtext,
  tone = 'neutral',
  icon: Icon,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent';
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const toneStyles =
    tone === 'danger'
      ? {
          card: 'border-red-200/90 bg-gradient-to-br from-white to-red-50/45',
          iconWrap: 'bg-red-100/85 text-red-700',
          valueText: 'text-red-950',
        }
      : tone === 'warning'
      ? {
          card: 'border-amber-200/85 bg-gradient-to-br from-white to-[#FDF9EE]',
          iconWrap: 'bg-amber-100/80 text-amber-800',
          valueText: 'text-[#0F1E36]',
        }
      : tone === 'success'
      ? {
          card: 'border-[#DCE8E0] bg-gradient-to-br from-white to-[#F2F7F4]',
          iconWrap: 'bg-[#DCE8E0] text-[#1B4332]',
          valueText: 'text-[#1B4332]',
        }
      : tone === 'accent'
      ? {
          card: 'border-[#D5DDE8] bg-gradient-to-br from-white to-[#F2F5FA]',
          iconWrap: 'bg-[#0F1E36]/10 text-[#0F1E36]',
          valueText: 'text-[#0F1E36]',
        }
      : {
          card: 'border-[#E6E4DD] bg-white',
          iconWrap: 'bg-[#EBF2ED] text-[#2D5A43]',
          valueText: 'text-[#0F1E36]',
        };

  return (
    <div
      className={`rounded-2xl border p-5 shadow-[0_1px_2px_rgba(15,30,54,0.03),0_6px_18px_-6px_rgba(15,30,54,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_6px_22px_-6px_rgba(15,30,54,0.09)] flex flex-col justify-between ${toneStyles.card}`}
    >
      <div className="flex items-start justify-between gap-2.5 min-h-[2.25rem]">
        <p className="text-[11px] font-semibold tracking-wider uppercase leading-snug text-slate-500 pt-0.5">
          {label}
        </p>
        {Icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneStyles.iconWrap}`}>
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
        )}
      </div>
      <div>
        <p
          className={`mt-2.5 text-2xl sm:text-[1.75rem] font-bold tracking-tight tabular-nums font-mono leading-none ${toneStyles.valueText}`}
        >
          {value}
        </p>
        {subtext && <p className="mt-2 text-xs text-slate-500 leading-snug">{subtext}</p>}
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();

  let style = 'border-[#E6E4DD] bg-[#F7F6F2] text-[#0F1E36]';
  let Icon = Clock;

  if (['completed', 'resolved', 'closed', 'occupied', 'accepted', 'active', 'available'].includes(normalized)) {
    style = 'border-[#B9D3C2] bg-[#EBF2ED] text-[#1B4332]';
    Icon = CheckCircle2;
  } else if (['critical', 'rejected', 'cancelled', 'inactive', 'unavailable'].includes(normalized)) {
    style = 'border-red-200 bg-red-50 text-red-800';
    Icon = normalized === 'critical' ? ShieldAlert : XCircle;
  } else if (['high', 'in progress', 'assigned', 'under review'].includes(normalized)) {
    style = 'border-amber-200 bg-amber-50/90 text-amber-800';
    Icon = normalized === 'high' ? AlertTriangle : Wrench;
  } else if (normalized === 'low') {
    style = 'border-[#CBD5E1] bg-[#F1F5F9] text-[#0F1E36]';
    Icon = CheckCircle2;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0 ${style}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-16 w-full rounded-2xl border border-[#E6E4DD] bg-white/90 p-4 flex items-center gap-4 animate-pulse"
        >
          <div className="h-9 w-9 rounded-xl bg-[#EBF2ED] shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-1/3 rounded bg-[#E6E4DD]" />
            <div className="h-2.5 w-1/2 rounded bg-[#F4F3EE]" />
          </div>
          <div className="h-6 w-20 rounded-lg bg-[#F4F3EE] shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#D5D1C7] bg-white px-6 py-12 text-center">
      <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF2ED] text-[#1B4332]">
        <Inbox className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-[#0F1E36]">{title}</h3>
      <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800"
    >
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#091426]/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-heading"
    >
      <div
        className={`w-full ${maxWidth} rounded-2xl border border-[#E6E4DD] bg-white shadow-2xl max-h-[90vh] flex flex-col animate-modal-enter`}
      >
        <div className="flex items-center justify-between border-b border-[#EFECE4] px-6 py-4">
          <h2 id="modal-heading" className="text-base font-bold text-[#0F1E36]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-[#F4F3EE] hover:text-[#0F1E36] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl border border-[#D5D1C7] bg-white px-4 py-2 text-sm font-medium text-[#0F1E36] hover:bg-[#F7F6F2] whitespace-nowrap shrink-0 transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onConfirm}
          className={`rounded-xl px-4 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors ${
            danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#1B4332] hover:bg-[#143326]'
          }`}
        >
          {loading ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
