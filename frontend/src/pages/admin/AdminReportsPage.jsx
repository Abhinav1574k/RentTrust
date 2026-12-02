import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, UserCheck } from 'lucide-react';
import { formatISTDateTime } from '../../components/ApplicationStatusBadge';
import { AdminLayout } from '../../components/admin/AdminSidebar';
import { AdminStatusBadge } from '../../components/admin/AdminStatusBadge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { fetchAdminReports, updateAdminReport } from '../../services/api';

export function AdminReportsPage() {
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [bundle, setBundle] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [internalNote, setInternalNote] = useState('');
  const [resolutionSummary, setResolutionSummary] = useState('');

  const loadReports = useCallback(
    async (signal) => {
      setError('');
      const data = await fetchAdminReports(
        {
          category: categoryFilter,
          priority: priorityFilter,
          status: statusFilter,
          page,
          page_size: 15,
        },
        signal,
      );
      setBundle(data);
      if (data?.items?.length > 0) {
        setSelected((prev) =>
          data.items.find((r) => r.report_id === prev?.report_id) || data.items[0],
        );
      } else {
        setSelected(null);
      }
    },
    [categoryFilter, priorityFilter, statusFilter, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadReports(controller.signal)
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load reports queue.');
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [loadReports]);

  const applyUpdate = async (payload, successMsg) => {
    if (!selected || busy) return;
    setError('');
    setFeedback('');
    setBusy(true);
    try {
      const updated = await updateAdminReport(selected.report_id, payload);
      setBundle((prev) => ({
        ...prev,
        items: prev.items.map((r) => (r.report_id === updated.report_id ? updated : r)),
      }));
      setSelected(updated);
      setInternalNote('');
      setResolutionSummary('');
      setFeedback(successMsg);
    } catch (err) {
      setError(err.message || 'Could not update report.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout
      title="Reports, Complaints & Disputes"
      subtitle="Review user-submitted complaints, record private investigation notes, and resolve or dismiss cases with an audit trail."
    >
      <Card className="p-4 flex flex-wrap gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
        >
          <option value="">All Categories</option>
          <option value="suspicious_listing">Suspicious Listing</option>
          <option value="misleading_information">Misleading Information</option>
          <option value="suspected_fraud">Suspected Fraud</option>
          <option value="inappropriate_behavior">Inappropriate Behavior</option>
          <option value="messaging_abuse">Messaging Abuse</option>
          <option value="other">Other</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
        >
          <option value="">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
        >
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="under_review">Under Review</option>
          <option value="awaiting_information">Awaiting Info</option>
          <option value="resolved">Resolved</option>
          <option value="dismissed">Dismissed</option>
        </select>
      </Card>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3.5 text-xs text-[#133A2E] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-5">
          {loading ? (
            <p className="py-10 text-center text-xs text-[#525D59]">Loading reports...</p>
          ) : bundle.items.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#525D59]">No reports found.</p>
          ) : (
            <div className="space-y-2.5">
              {bundle.items.map((rep) => (
                <button
                  key={rep.report_id}
                  type="button"
                  onClick={() => setSelected(rep)}
                  className={`w-full text-left rounded-xl border p-3.5 cursor-pointer ${
                    selected?.report_id === rep.report_id
                      ? 'border-[#133A2E] bg-[#E7F0EC]/50'
                      : 'border-[#ECEFED] bg-[#FAF9F6] hover:border-[#C8DBD2]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <AdminStatusBadge value={rep.status} />
                    <AdminStatusBadge value={rep.priority} />
                  </div>
                  <p className="mt-2 text-xs font-semibold capitalize text-[#1C2421]">
                    {rep.category.replace(/_/g, ' ')} ({rep.target_type})
                  </p>
                  <p className="mt-0.5 text-xs text-[#525D59] line-clamp-2">{rep.description}</p>
                  <p className="mt-1 text-[10px] text-[#7A8682]">
                    Reporter: {rep.reporter_name} • {formatISTDateTime(rep.created_at)} IST
                  </p>
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Report Detail & Resolution Panel */}
        <Card className="p-6 lg:col-span-7 space-y-5">
          {!selected ? (
            <p className="py-12 text-center text-xs text-[#525D59]">
              Select a report to view details, add internal notes, and update resolution status.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#ECEFED] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <AdminStatusBadge value={selected.status} />
                    <AdminStatusBadge value={selected.priority} />
                  </div>
                  <h2 className="mt-2 font-['Plus_Jakarta_Sans'] text-lg font-bold capitalize text-[#1C2421]">
                    {selected.category.replace(/_/g, ' ')}
                  </h2>
                  <p className="text-xs text-[#525D59]">
                    Target: {selected.target_summary || selected.target_type} • Reporter:{' '}
                    {selected.reporter_name} ({selected.reporter_role})
                  </p>
                  {selected.assigned_admin_name && (
                    <p className="mt-0.5 text-xs font-medium text-[#236B62]">
                      Assigned to: {selected.assigned_admin_name}
                    </p>
                  )}
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => applyUpdate({ assign_to_self: true }, 'Report assigned to you.')}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Assign to Me
                </Button>
              </div>

              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-4 text-xs leading-relaxed text-[#1C2421]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965] mb-1">
                  Untrusted Reporter Statement
                </p>
                {selected.description}
              </div>

              {/* Internal Admin Notes (Private) */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6965] flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-[#133A2E]" />
                  Internal Admin Notes (Never Exposed to Users)
                </h3>
                {selected.internal_notes?.length > 0 && (
                  <ul className="space-y-2">
                    {selected.internal_notes.map((n) => (
                      <li
                        key={n.note_id}
                        className="rounded-xl border border-[#DCE2DC] bg-[#FAF9F6] p-3 text-xs"
                      >
                        <p className="font-semibold text-[#133A2E]">{n.admin_name}</p>
                        <p className="mt-0.5 text-[#2E3834]">{n.note}</p>
                        <p className="mt-0.5 text-[10px] text-[#7A8682]">
                          {formatISTDateTime(n.created_at)} IST
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={internalNote}
                    onChange={(e) => setInternalNote(e.target.value)}
                    placeholder="Add internal investigation note..."
                    className="flex-1 rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy || !internalNote.trim()}
                    onClick={() =>
                      applyUpdate({ internal_note: internalNote.trim() }, 'Internal note saved.')
                    }
                  >
                    Add Note
                  </Button>
                </div>
              </div>

              {/* Status & Resolution Controls */}
              {!['resolved', 'dismissed'].includes(selected.status) ? (
                <div className="rounded-xl border border-[#DCE2DC] bg-[#FAF9F6] p-4 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        applyUpdate({ status: 'under_review' }, 'Report moved to Under Review.')
                      }
                    >
                      Mark Under Review
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        applyUpdate(
                          { status: 'awaiting_information' },
                          'Report marked Awaiting Information.',
                        )
                      }
                    >
                      Await Info
                    </Button>
                  </div>

                  <div className="space-y-2 border-t border-[#E4E7E3] pt-3">
                    <textarea
                      rows={2}
                      value={resolutionSummary}
                      onChange={(e) => setResolutionSummary(e.target.value)}
                      placeholder="Required summary when resolving or dismissing (visible to reporter)..."
                      className="w-full rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
                    />
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busy || resolutionSummary.trim().length < 5}
                        onClick={() =>
                          applyUpdate(
                            { status: 'resolved', resolution_summary: resolutionSummary.trim() },
                            'Report resolved.',
                          )
                        }
                      >
                        Resolve Report
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busy || resolutionSummary.trim().length < 5}
                        onClick={() =>
                          applyUpdate(
                            { status: 'dismissed', resolution_summary: resolutionSummary.trim() },
                            'Report dismissed.',
                          )
                        }
                      >
                        Dismiss Report
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                selected.resolution_summary && (
                  <div className="rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3.5 text-xs text-[#133A2E]">
                    <strong>Final Resolution Summary:</strong> {selected.resolution_summary}
                  </div>
                )
              )}

              {/* History */}
              <div className="border-t border-[#ECEFED] pt-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6965] mb-2">
                  Report History
                </h3>
                <ul className="space-y-1.5 text-xs">
                  {(selected.history || []).map((h) => (
                    <li key={h.event_id} className="text-[#454E4B]">
                      • {h.summary}{' '}
                      <span className="text-[#7A8682]">({formatISTDateTime(h.timestamp)} IST)</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </Card>
      </div>
    </AdminLayout>
  );
}

