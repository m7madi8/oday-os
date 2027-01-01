import { useEffect, useState } from 'react';
import { C, FONT_HEAD } from '../../theme';
import { GhostButton, PrimaryButton } from './Actions';
import { TextArea } from '../settings/Fields';

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'تأكيد',
  cancelLabel = 'تراجع',
  danger = false,
  reasonRequired = false,
  reasonLabel = 'السبب',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) setReason('');
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(event) {
      if (event.key === 'Escape') onCancel?.();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const blocked = loading || (reasonRequired && !reason.trim());

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-4"
      style={{ background: 'color-mix(in srgb, var(--c-ink) 40%, transparent)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="os-confirm-title"
    >
      <div
        className="w-full max-w-md rounded-2xl p-5 space-y-4"
        style={{ background: C.card, border: `1px solid ${C.border}` }}
      >
        <h2 id="os-confirm-title" className="text-lg font-semibold" style={{ color: C.ink, fontFamily: FONT_HEAD }}>
          {title}
        </h2>
        {body ? (
          <div className="text-sm space-y-2" style={{ color: C.inkSoft }}>
            {typeof body === 'string' ? <p>{body}</p> : body}
          </div>
        ) : null}
        {reasonRequired ? (
          <label className="block">
            <span className="block text-sm mb-1.5" style={{ color: C.inkSoft }}>{reasonLabel}</span>
            <TextArea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              aria-required="true"
            />
          </label>
        ) : null}
        <div className="flex flex-wrap gap-2 justify-end">
          <GhostButton type="button" onClick={onCancel} className="min-h-11" disabled={loading}>
            {cancelLabel}
          </GhostButton>
          <PrimaryButton
            type="button"
            className="min-h-11"
            loading={loading}
            disabled={blocked}
            onClick={() => onConfirm?.(reasonRequired ? reason.trim() : undefined)}
            style={danger ? { background: 'var(--danger-500)', borderColor: 'var(--danger-500)', color: '#fff' } : undefined}
          >
            {confirmLabel}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
