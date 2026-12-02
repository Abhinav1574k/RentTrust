import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Flag, X } from 'lucide-react';
import { submitUserReport } from '../services/api';
import { Button } from './ui/Button';

const CATEGORY_OPTIONS = [
  { value: 'suspicious_listing', label: 'Suspicious Property Listing' },
  { value: 'misleading_information', label: 'Misleading Property Information' },
  { value: 'suspected_fraud', label: 'Suspected Fraudulent Activity' },
  { value: 'inappropriate_behavior', label: 'Inappropriate User Behavior' },
  { value: 'messaging_abuse', label: 'Messaging Abuse / Harassment' },
  { value: 'other', label: 'Other Platform Complaint' },
];

export function ReportIssueModal({
  open,
  targetType = 'platform',
  targetId = null,
  targetLabel = 'RentTrust Platform',
  defaultCategory = 'other',
  onClose,
  onSubmitted,
}) {
  const [category, setCategory] = useState(defaultCategory);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (description.trim().length < 15) {
      setError('Please describe the issue in at least 15 characters.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const created = await submitUserReport({
        target_type: targetType,
        target_id: targetId || null,
        category,
        description: description.trim(),
      });
      setSuccess(true);
      setDescription('');
      onSubmitted?.(created);
    } catch (err) {
      setError(err.message || 'Unable to submit report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#DCE2DC] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-[#133A2E]">
            <Flag className="h-5 w-5 text-[#B88635]" />
            <h3 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#1C2421]">
              Report Concern
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setSuccess(false);
              setError('');
              onClose?.();
            }}
            className="rounded-lg p-1 text-[#5D6965] hover:bg-[#FAF9F6] cursor-pointer"
            aria-label="Close report dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[#525D59]">
          Target: <strong>{targetLabel}</strong>
        </p>

        {success ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3.5 text-xs text-[#133A2E]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Your report has been logged securely for RentTrust Trust &amp; Safety review. You
                can track its status anytime in My Reports.
              </span>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setSuccess(false);
                  onClose?.();
                }}
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#1C2421] mb-1">
                Report Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#1C2421]"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C2421] mb-1">
                Details (min 15 characters)
              </label>
              <textarea
                rows={4}
                required
                minLength={15}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what appears suspicious or inappropriate without sharing sensitive IDs..."
                className="w-full rounded-xl border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#1C2421] focus:border-[#133A2E] focus:bg-white focus:outline-none"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                {busy ? 'Submitting...' : 'Submit Report'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
