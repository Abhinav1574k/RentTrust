import React from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Clock,
  FileEdit,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { Badge } from './ui/Badge';

const STATUS_META = {
  not_started: {
    label: 'Verification Not Completed',
    tone: 'neutral',
    icon: ShieldAlert,
    ctaLabel: 'Start Verification',
  },
  not_submitted: {
    label: 'Verification Not Completed',
    tone: 'neutral',
    icon: ShieldAlert,
    ctaLabel: 'Start Verification',
  },
  draft: {
    label: 'Draft Saved',
    tone: 'neutral',
    icon: FileEdit,
    ctaLabel: 'Continue Verification',
  },
  submitted: {
    label: 'Verification Submitted',
    tone: 'teal',
    icon: Send,
    ctaLabel: 'View Submission',
  },
  under_review: {
    label: 'Under Review',
    tone: 'teal',
    icon: Clock,
    ctaLabel: 'Under Review',
  },
  additional_information_required: {
    label: 'Additional Information Required',
    tone: 'gold',
    icon: AlertTriangle,
    ctaLabel: 'Additional Information Required',
  },
  approved: {
    label: 'Verified by RentTrust',
    tone: 'emerald',
    icon: BadgeCheck,
    ctaLabel: 'Verified',
  },
  rejected: {
    label: 'Verification Rejected',
    tone: 'gold',
    icon: XCircle,
    ctaLabel: 'Update & Resubmit',
  },
};

export function getVerificationMeta(status) {
  return STATUS_META[status] || STATUS_META.not_started;
}

export function TrustBadge({ status, showScopeNote = false, className = '' }) {
  const meta = getVerificationMeta(status);
  const Icon = meta.icon;

  return (
    <div className={`inline-flex flex-col gap-1 ${className}`}>
      <Badge tone={meta.tone} className="w-fit">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span>{meta.label}</span>
      </Badge>
      {showScopeNote && status === 'approved' && (
        <span className="text-[11px] text-[#525D59]">
          Platform evidence reviewed by RentTrust (not a government guarantee).
        </span>
      )}
    </div>
  );
}

