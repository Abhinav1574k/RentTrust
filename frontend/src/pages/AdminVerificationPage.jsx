import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Search,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { TrustBadge } from '../components/TrustBadge';
import { AdminLayout } from '../components/admin/AdminSidebar';
import { AdminStatCard } from '../components/admin/AdminStatCard';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { VerificationTimeline } from '../components/VerificationTimeline';
import { useAuth } from '../context/AuthContext';
import {
  fetchAdminPropertyVerifications,
  fetchAdminVerificationOverview,
  fetchAdminVerifications,
  fetchProtectedDocumentBlobUrl,
  submitAdminPropertyReviewDecision,
  submitAdminReviewDecision,
} from '../services/api';

const TYPE_FILTERS = [
  { value: '', label: 'All User Types' },
  { value: 'tenant_identity', label: 'Tenant' },
  { value: 'owner_identity', label: 'Property Owner' },
];

const STATUS_FILTERS = [
  { value: '', label: 'All Statuses' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'additional_information_required', label: 'Additional Info Required' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

export function AdminVerificationPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [queueTab, setQueueTab] = useState('users'); // 'users' | 'properties'
  const [items, setItems] = useState([]);
  const [overviewCounts, setOverviewCounts] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [reviewNotes, setReviewNotes] = useState('');
  const [decisionReason, setDecisionReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const getItemId = (item) => item?.property_verification_id || item?.verification_id;

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [data, overview] = await Promise.all([
        queueTab === 'properties'
          ? fetchAdminPropertyVerifications(statusFilter)
          : fetchAdminVerifications({
              verificationType: typeFilter,
              status: statusFilter,
            }),
        isAdmin ? fetchAdminVerificationOverview().catch(() => null) : Promise.resolve(null),
      ]);
      if (overview?.counts) setOverviewCounts(overview.counts);

      const qLower = searchQuery.trim().toLowerCase();
      const filteredData = qLower
        ? (data || []).filter((item) => {
            const hay =
              queueTab === 'properties'
                ? `${item.property_verification_id} ${item.property_id || ''} ${item.property_details?.property_title || ''} ${item.property_details?.city || ''}`
                : `${item.verification_id} ${item.user_id} ${item.applicant_name || ''} ${item.applicant_email || ''}`;
            return hay.toLowerCase().includes(qLower);
          })
        : data || [];

      setItems(filteredData);
      if (filteredData.length > 0) {
        setSelectedId((prev) =>
          filteredData.some((item) => getItemId(item) === prev) ? prev : getItemId(filteredData[0]),
        );
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      setError(err.message || 'Could not load verification review queue.');
    } finally {
      setLoading(false);
    }
  }, [queueTab, typeFilter, statusFilter, searchQuery, isAdmin]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const selected = items.find((item) => getItemId(item) === selectedId) || null;

  const handleAction = async (action) => {
    if (!selected || acting) return;
    setError('');
    setFeedback('');

    const payload = {
      action,
      review_notes: reviewNotes.trim() || null,
    };

    if (action === 'reject') {
      if (decisionReason.trim().length < 5) {
        setError('Please enter a rejection reason (at least 5 characters).');
        return;
      }
      payload.rejection_reason = decisionReason.trim();
    }

    if (action === 'request_info') {
      if (decisionReason.trim().length < 5) {
        setError('Please specify what additional information is needed (at least 5 characters).');
        return;
      }
      payload.requested_additional_information = decisionReason.trim();
    }

    setActing(true);
    try {
      const id = getItemId(selected);
      const updated =
        queueTab === 'properties'
          ? await submitAdminPropertyReviewDecision(id, payload)
          : await submitAdminReviewDecision(id, payload);

      setItems((prev) => prev.map((item) => (getItemId(item) === id ? updated : item)));
      setDecisionReason('');
      setReviewNotes('');
      setFeedback(`Updated status to "${updated.status.replace(/_/g, ' ')}".`);
    } catch (err) {
      setError(err.message || 'Review action failed.');
    } finally {
      setActing(false);
    }
  };

  const handleOpenDocument = async (verificationId, documentId) => {
    setError('');
    try {
      const blobUrl = await fetchProtectedDocumentBlobUrl(verificationId, documentId);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      setError(err.message || 'Unable to open document.');
    }
  };

  const content = (
    <div className={isAdmin ? 'space-y-6' : 'mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8'}>
      {isAdmin && overviewCounts && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <AdminStatCard label="Pending Tenant" value={overviewCounts.pending_tenant} />
          <AdminStatCard label="Pending Owner" value={overviewCounts.pending_owner} />
          <AdminStatCard label="Pending Property" value={overviewCounts.pending_property} />
          <AdminStatCard label="Approved Total" value={overviewCounts.approved_total} />
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {!isAdmin && <Badge tone="emerald">Authorized Reviewer Console</Badge>}
          <h1 className="mt-2 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            Verification Review Queue
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Evaluate Tenant, Owner, and Property verification submissions with auditable decisions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#7A8682]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user/property..."
              className="rounded-lg border border-[#D4DDD8] bg-white pl-8 pr-3 py-2 text-xs text-[#1C2421]"
            />
          </div>
          {queueTab === 'users' && (
            <select
              aria-label="Filter by applicant type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm text-[#1C2421]"
            >
              {TYPE_FILTERS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm text-[#1C2421]"
          >
            {STATUS_FILTERS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Queue Tabs */}
      <div className="mt-6 flex gap-2 border-b border-[#E3E7E3] pb-3">
        <Button
          type="button"
          variant={queueTab === 'users' ? 'primary' : 'ghost'}
          size="sm"
          onClick={() => {
            setQueueTab('users');
            setSelectedId(null);
          }}
        >
          <Users className="h-4 w-4" />
          Tenant &amp; Owner Verifications
        </Button>
        <Button
          type="button"
          variant={queueTab === 'properties' ? 'primary' : 'ghost'}
          size="sm"
          onClick={() => {
            setQueueTab('properties');
            setSelectedId(null);
          }}
        >
          <Building2 className="h-4 w-4" />
          Property Verifications
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3.5 text-sm text-[#133A2E]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Queue List */}
        <Card className="p-4 lg:col-span-5">
          <h2 className="px-2 font-['Plus_Jakarta_Sans'] text-sm font-semibold text-[#1C2421]">
            Submissions ({items.length})
          </h2>
          {loading ? (
            <p className="p-6 text-center text-sm text-[#525D59]">Loading submissions...</p>
          ) : items.length === 0 ? (
            <p className="p-6 text-center text-sm text-[#525D59]">
              No verification records match the selected filters.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {items.map((item) => {
                const id = getItemId(item);
                const active = id === selectedId;
                const title =
                  queueTab === 'properties'
                    ? item.property_details?.property_title || 'Untitled Property'
                    : item.applicant_name;
                const subtitle =
                  queueTab === 'properties'
                    ? `${item.property_details?.city || ''}, ${item.property_details?.state || ''}`
                    : item.applicant_email;

                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(id);
                        setError('');
                        setFeedback('');
                      }}
                      className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#133A2E] bg-[#E7F0EC]/50'
                          : 'border-[#ECEFED] bg-[#FAF9F6] hover:border-[#C8DBD2]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-sm text-[#1C2421] truncate">{title}</p>
                        <Badge tone="neutral" className="uppercase text-[10px]">
                          {queueTab === 'properties' ? 'property' : item.applicant_role}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-[#5D6965] truncate">{subtitle}</p>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <TrustBadge status={item.status} />
                        <span className="text-[11px] text-[#6B7773]">v{item.version}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Detail & Decision Panel */}
        <Card className="p-6 lg:col-span-7">
          {!selected ? (
            <div className="py-12 text-center text-sm text-[#525D59]">
              Select a verification submission from the queue to inspect evidence and record a
              decision.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEFED] pb-4">
                <div>
                  <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#1C2421]">
                    {queueTab === 'properties'
                      ? selected.property_details?.property_title
                      : selected.applicant_name}
                  </h2>
                  <p className="text-xs text-[#5D6965]">
                    {queueTab === 'properties'
                      ? `Property ID: ${selected.property_id || 'Unlinked'} • ${selected.authority_claim?.authority_basis?.replace(/_/g, ' ')}`
                      : `${selected.applicant_email} • ${selected.verification_type.replace(/_/g, ' ')}`}
                    {' • '}v{selected.version}
                  </p>
                </div>
                <TrustBadge status={selected.status} />
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6965]">
                  Submitted Information
                </h3>
                <pre className="mt-2 max-h-56 overflow-auto rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-3.5 text-xs text-[#1C2421]">
                  {JSON.stringify(
                    queueTab === 'properties'
                      ? {
                          property_details: selected.property_details,
                          authority_claim: selected.authority_claim,
                        }
                      : selected.submitted_information,
                    null,
                    2,
                  )}
                </pre>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6965]">
                  Private Evidence Documents ({selected.documents?.length || 0})
                </h3>
                {selected.documents?.length > 0 ? (
                  <ul className="mt-2 divide-y divide-[#ECEFED] rounded-xl border border-[#E4E7E3]">
                    {selected.documents.map((doc) => (
                      <li
                        key={doc.document_id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="h-4 w-4 text-[#133A2E] shrink-0" />
                          <span className="truncate font-medium text-[#1C2421]">
                            {doc.original_filename}
                          </span>
                          <span className="text-[#6B7773]">
                            ({doc.document_type.replace(/_/g, ' ')})
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenDocument(getItemId(selected), doc.document_id)}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Inspect
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-[#5D6965]">No documents uploaded.</p>
                )}
              </div>

              {['submitted', 'under_review'].includes(selected.status) && (
                <div className="space-y-4 rounded-xl border border-[#DCE2DC] bg-[#FAF9F6] p-4">
                  <h3 className="text-sm font-semibold text-[#1C2421] flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#133A2E]" />
                    Reviewer Decision
                  </h3>

                  <div>
                    <label className="block text-xs font-medium text-[#525D59]">
                      Internal Review Notes (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="Notes for audit trail..."
                      className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs focus:border-[#133A2E] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#525D59]">
                      Rejection Reason / Additional Info Request
                    </label>
                    <textarea
                      rows={2}
                      value={decisionReason}
                      onChange={(e) => setDecisionReason(e.target.value)}
                      placeholder="Required when rejecting or requesting additional information..."
                      className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs focus:border-[#133A2E] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {selected.status === 'submitted' && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={acting}
                        onClick={() => handleAction('start_review')}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Mark Under Review
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={acting}
                      onClick={() => handleAction('approve')}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="accent"
                      size="sm"
                      disabled={acting}
                      onClick={() => handleAction('request_info')}
                    >
                      Request Additional Info
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={acting}
                      onClick={() => handleAction('reject')}
                      className="text-rose-700 hover:bg-rose-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>
              )}

              <div className="border-t border-[#ECEFED] pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6965] mb-3">
                  Audit &amp; Submission History
                </h3>
                <VerificationTimeline verification={selected} />
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );

  if (isAdmin) {
    return (
      <AdminLayout
        title="Verification Oversight"
        subtitle="Unified supervision across Tenant, Owner, and Property verification records."
      >
        {content}
      </AdminLayout>
    );
  }

  return content;
}
