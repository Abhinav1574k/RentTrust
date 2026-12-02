import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from '../ui/Button';

export function ModerationActionDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm Action',
  reasonLabel = 'Administrative Reason (required, min 5 chars)',
  placeholder = 'Provide clear audit reason for this administrative decision...',
  busy = false,
  onConfirm,
  onClose,
}) {
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setValidationError('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = reason.trim();
    if (cleaned.length < 5) {
      setValidationError('Please provide an administrative reason (at least 5 characters).');
      return;
    }
    setValidationError('');
    onConfirm?.(cleaned);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#DCE2DC] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[#133A2E]">
            <AlertTriangle className="h-5 w-5 text-[#B88635] shrink-0" />
            <h3 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#1C2421]">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[#5D6965] hover:bg-[#FAF9F6] cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-[#525D59]">{description}</p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#1C2421] mb-1">
              {reasonLabel}
            </label>
            <textarea
              rows={3}
              required
              minLength={5}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={placeholder}
              className="w-full rounded-xl border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#1C2421] focus:border-[#133A2E] focus:bg-white focus:outline-none"
            />
          </div>

          {validationError && (
            <p className="text-xs font-medium text-rose-700">{validationError}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              {busy ? 'Applying...' : confirmLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

