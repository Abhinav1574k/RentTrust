import React from 'react';
import { Badge } from './ui/Badge';

const LISTING_STATUS_MAP = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending_review: { label: 'Pending Review', tone: 'gold' },
  published: { label: 'Published', tone: 'emerald' },
  rejected: { label: 'Rejected', tone: 'gold' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  rented: { label: 'Rented', tone: 'teal' },
  archived: { label: 'Archived', tone: 'neutral' },
};

export function PropertyStatusBadge({ status }) {
  const meta = LISTING_STATUS_MAP[status] || LISTING_STATUS_MAP.draft;
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

