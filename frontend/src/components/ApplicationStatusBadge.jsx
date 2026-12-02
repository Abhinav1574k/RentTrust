import React from 'react';
import {
  Ban,
  CalendarCheck2,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  Clock,
  Send,
  XCircle,
} from 'lucide-react';
import { Badge } from './ui/Badge';

const APPLICATION_STATUS_META = {
  submitted: {
    label: 'Submitted',
    tone: 'teal',
    icon: Send,
  },
  under_review: {
    label: 'Under Review',
    tone: 'gold',
    icon: Clock,
  },
  visit_proposed: {
    label: 'Visit Slots Proposed',
    tone: 'gold',
    icon: CalendarClock,
  },
  visit_confirmed: {
    label: 'Visit Confirmed',
    tone: 'emerald',
    icon: CalendarCheck2,
  },
  visit_cancelled: {
    label: 'Visit Cancelled',
    tone: 'neutral',
    icon: CalendarX2,
  },
  completed: {
    label: 'Visit Completed',
    tone: 'emerald',
    icon: CheckCircle2,
  },
  declined: {
    label: 'Declined',
    tone: 'neutral',
    icon: XCircle,
  },
  withdrawn: {
    label: 'Withdrawn',
    tone: 'neutral',
    icon: Ban,
  },
};

export function getApplicationStatusMeta(status) {
  return APPLICATION_STATUS_META[status] || APPLICATION_STATUS_META.submitted;
}

export function formatISTDateTime(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function ApplicationStatusBadge({ status, className = '' }) {
  const meta = getApplicationStatusMeta(status);
  const Icon = meta.icon;

  return (
    <Badge tone={meta.tone} className={className}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{meta.label}</span>
    </Badge>
  );
}

