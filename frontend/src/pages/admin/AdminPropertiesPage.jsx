import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, EyeOff, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import { formatISTDateTime } from '../../components/ApplicationStatusBadge';
import { PropertyStatusBadge } from '../../components/PropertyStatusBadge';
import { TrustBadge } from '../../components/TrustBadge';
import { AdminLayout } from '../../components/admin/AdminSidebar';
import { AdminStatusBadge } from '../../components/admin/AdminStatusBadge';
import { ModerationActionDialog } from '../../components/admin/ModerationActionDialog';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { fetchAdminProperties, moderateAdminProperty } from '../../services/api';

export function AdminPropertiesPage() {
  const [q, setQ] = useState('');
  const [listingFilter, setListingFilter] = useState('');
  const [modFilter, setModFilter] = useState('');
  const [reportedOnly, setReportedOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [bundle, setBundle] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [selectedProp, setSelectedProp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [dialog, setDialog] = useState({ open: false, action: 'hide', prop: null });

  const loadProperties = useCallback(
    async (signal) => {
      setError('');
      const data = await fetchAdminProperties(
        {
          q: q.trim(),
          listing_status: listingFilter,
          moderation_status: modFilter,
          reported_only: reportedOnly,
          page,
          page_size: 15,
        },
        signal,
      );
      setBundle(data);
      if (data?.items?.length > 0) {
        setSelectedProp((prev) =>
          data.items.find((p) => p.property_id === prev?.property_id) || data.items[0],
        );
      } else {
        setSelectedProp(null);
      }
    },
    [q, listingFilter, modFilter, reportedOnly, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadProperties(controller.signal)
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load property moderation list.');
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [loadProperties]);

  const handleConfirmModeration = async (reason) => {
    const target = dialog.prop;
    if (!target) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const updated = await moderateAdminProperty(target.property_id, {
        action: dialog.action,
        reason,
      });
      setBundle((prev) => ({
        ...prev,
        items: prev.items.map((p) => (p.property_id === updated.property_id ? updated : p)),
      }));
      setSelectedProp(updated);
      setFeedback(`Moderation action '${dialog.action}' recorded and owner notified.`);
      setDialog({ open: false, action: 'hide', prop: null });
    } catch (err) {
      setError(err.message || 'Moderation action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout
      title="Property Moderation"
      subtitle="Browse listings across publication states, inspect owner vs. property verification, and moderate suspicious properties."
    >
      <Card className="p-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A8682]" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search by title, city, locality, or ID..."
            className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] pl-9 pr-3 py-2 text-xs"
          />
        </div>

        <select
          value={listingFilter}
          onChange={(e) => {
            setListingFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
        >
          <option value="">All Listing States</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="inactive">Inactive</option>
          <option value="archived">Archived</option>
        </select>

        <select
          value={modFilter}
          onChange={(e) => {
            setModFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
        >
          <option value="">All Moderation States</option>
          <option value="clear">Clear</option>
          <option value="moderated">Moderated (Hidden/Suspended)</option>
        </select>

        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1C2421] cursor-pointer">
          <input
            type="checkbox"
            checked={reportedOnly}
            onChange={(e) => {
              setReportedOnly(e.target.checked);
              setPage(1);
            }}
          />
          Reported Only
        </label>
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
        <Card className="p-4 lg:col-span-7 overflow-x-auto">
          {loading ? (
            <p className="py-10 text-center text-xs text-[#525D59]">Loading properties...</p>
          ) : bundle.items.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#525D59]">
              No properties match the selected moderation filters.
            </p>
          ) : (
            <div className="space-y-2.5">
              {bundle.items.map((p) => (
                <button
                  key={p.property_id}
                  type="button"
                  onClick={() => setSelectedProp(p)}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    selectedProp?.property_id === p.property_id
                      ? 'border-[#133A2E] bg-[#E7F0EC]/50'
                      : 'border-[#ECEFED] bg-[#FAF9F6] hover:border-[#C8DBD2]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-[#1C2421]">{p.title}</p>
                    <div className="flex items-center gap-1.5">
                      <PropertyStatusBadge status={p.listing_status} />
                      <AdminStatusBadge value={p.moderation_status} />
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-[#525D59]">
                    {p.locality}, {p.city} • Owner: {p.owner_name} • ₹
                    {p.rent_amount.toLocaleString('en-IN')}/mo
                  </p>
                  {p.open_report_count > 0 && (
                    <Badge tone="gold" className="mt-2 text-[10px]">
                      {p.open_report_count} Open Report(s)
                    </Badge>
                  )}
                </button>
              ))}
            </div>
          )}

          {bundle.total_pages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-[#ECEFED] pt-3 text-xs">
              <span>
                Page {bundle.page} of {bundle.total_pages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= bundle.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Detail & Moderation Actions */}
        <Card className="p-5 lg:col-span-5 space-y-4">
          {!selectedProp ? (
            <p className="py-10 text-center text-xs text-[#525D59]">
              Select a property listing to inspect verification statuses and moderation controls.
            </p>
          ) : (
            <>
              <div className="border-b border-[#ECEFED] pb-3">
                <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#1C2421]">
                  {selectedProp.title}
                </h2>
                <p className="text-xs text-[#525D59]">
                  {selectedProp.locality}, {selectedProp.city}, {selectedProp.state}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <PropertyStatusBadge status={selectedProp.listing_status} />
                  <AdminStatusBadge value={selectedProp.moderation_status} />
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <p className="text-[11px] font-semibold text-[#5D6965] mb-1">
                    Owner Identity Verification ({selectedProp.owner_name})
                  </p>
                  <TrustBadge status={selectedProp.owner_verification_status} />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#5D6965] mb-1">
                    Property Evidence Verification
                  </p>
                  <TrustBadge status={selectedProp.property_verification_status} />
                </div>
              </div>

              {selectedProp.moderation_reason && (
                <div className="rounded-xl border border-[#E6D5B4] bg-[#F6EFE1]/70 p-3 text-xs text-[#6B4B16]">
                  <strong>Active Moderation Reason:</strong> {selectedProp.moderation_reason}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {!['hidden', 'suspended'].includes(selectedProp.moderation_status) ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setDialog({ open: true, action: 'hide', prop: selectedProp })}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      Hide from Discovery
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setDialog({ open: true, action: 'suspend', prop: selectedProp })
                      }
                      className="text-rose-700 hover:bg-rose-50"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Suspend Listing
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setDialog({ open: true, action: 'restore', prop: selectedProp })}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore Listing Eligibility
                  </Button>
                )}
              </div>

              <div className="border-t border-[#ECEFED] pt-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6965] mb-2">
                  Moderation History
                </h3>
                {selectedProp.moderation_history?.length > 0 ? (
                  <ul className="space-y-2 text-xs">
                    {selectedProp.moderation_history.map((h, i) => (
                      <li key={i} className="rounded-lg border border-[#ECEFED] bg-[#FAF9F6] p-2.5">
                        <p className="font-semibold capitalize text-[#1C2421]">
                          {h.action} — {h.actor_name}
                        </p>
                        <p className="mt-0.5 text-[#525D59]">{h.reason}</p>
                        <p className="mt-0.5 text-[10px] text-[#7A8682]">
                          {formatISTDateTime(h.timestamp)} IST
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#6B7773]">No moderation actions recorded.</p>
                )}
              </div>
            </>
          )}
        </Card>
      </div>

      <ModerationActionDialog
        open={dialog.open}
        title={`Moderation: ${dialog.action?.toUpperCase()} Listing`}
        description={
          dialog.action === 'restore'
            ? 'Restoring lifts the administrative block and sets the listing to unpublished/inactive so normal owner and property verification rules still govern publication.'
            : 'This immediately removes the listing from public discovery while preserving existing applications and direct messages.'
        }
        confirmLabel={`Confirm ${dialog.action}`}
        busy={busy}
        onConfirm={handleConfirmModeration}
        onClose={() => setDialog({ open: false, action: 'hide', prop: null })}
      />
    </AdminLayout>
  );
}

