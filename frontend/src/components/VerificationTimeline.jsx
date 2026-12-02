import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Send, XCircle } from 'lucide-react';

export function VerificationTimeline({ verification }) {
  if (!verification) return null;

  const events = [
    ...(verification.submission_history || []).map((entry) => ({
      id: `sub-${entry.version}`,
      timestamp: entry.submitted_at,
      title: `Submission v${entry.version}`,
      subtitle: `${entry.note} (${entry.document_count} document${entry.document_count === 1 ? '' : 's'})`,
      icon: Send,
      tone: 'text-[#236B62] bg-[#E6F1F0]',
    })),
    ...(verification.review_history || []).map((entry, idx) => {
      let title = 'Under Review';
      let icon = Clock;
      let tone = 'text-[#236B62] bg-[#E6F1F0]';

      if (entry.action === 'approved') {
        title = 'Approved by RentTrust';
        icon = CheckCircle2;
        tone = 'text-[#133A2E] bg-[#E7F0EC]';
      } else if (entry.action === 'rejected') {
        title = 'Rejected';
        icon = XCircle;
        tone = 'text-rose-700 bg-rose-50';
      } else if (entry.action === 'additional_information_required') {
        title = 'Additional Information Requested';
        icon = AlertTriangle;
        tone = 'text-[#8A611E] bg-[#F6EFE1]';
      }

      return {
        id: `rev-${idx}-${entry.reviewed_at}`,
        timestamp: entry.reviewed_at,
        title,
        subtitle: entry.reason_or_request || entry.review_notes || 'Reviewer status update',
        meta: entry.reviewer_name ? `Reviewed by ${entry.reviewer_name}` : undefined,
        icon,
        tone,
      };
    }),
  ].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  if (events.length === 0) {
    return (
      <p className="text-sm text-[#5D6965]">
        No submission or review events yet. Save your draft and submit when ready.
      </p>
    );
  }

  return (
    <ol className="space-y-4">
      {events.map((ev) => {
        const Icon = ev.icon;
        return (
          <li key={ev.id} className="flex items-start gap-3">
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ev.tone}`}>
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#1C2421]">{ev.title}</p>
                <span className="text-xs text-[#6B7773]">
                  {new Date(ev.timestamp).toLocaleString()}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525D59]">{ev.subtitle}</p>
              {ev.meta && <p className="mt-0.5 text-[11px] text-[#6B7773]">{ev.meta}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

