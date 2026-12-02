import React from 'react';
import { Badge } from '../ui/Badge';

const STATUS_STYLES = {
  active: { label: 'Active', tone: 'emerald' },
  suspended: { label: 'Suspended', tone: 'gold' },
  restricted: { label: 'Restricted', tone: 'gold' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  clear: { label: 'Clear', tone: 'emerald' },
  hidden: { label: 'Hidden', tone: 'gold' },
  open: { label: 'Open', tone: 'gold' },
  under_review: { label: 'Under Review', tone: 'teal' },
  awaiting_information: { label: 'Awaiting Info', tone: 'gold' },
  resolved: { label: 'Resolved', tone: 'emerald' },
  dismissed: { label: 'Dismissed', tone: 'neutral' },
  urgent: { label: 'Urgent', tone: 'gold' },
  high: { label: 'High', tone: 'gold' },
  medium: { label: 'Medium', tone: 'teal' },
  low: { label: 'Low', tone: 'neutral' },
};

export function AdminStatusBadge({ value }) {
  const key = String(value || '').toLowerCase();
  const cfg = STATUS_STYLES[key] || {
    label: key ? key.replace(/_/g, ' ') : 'Unknown',
    tone: 'neutral',
  };
  return (
    <Badge tone={cfg.tone} className="capitalize">
      {cfg.label}
    </Badge>
  );
}

