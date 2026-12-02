import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Search, ShieldAlert, UserCheck } from 'lucide-react';
import { formatISTDateTime } from '../../components/ApplicationStatusBadge';
import { AdminLayout } from '../../components/admin/AdminSidebar';
import { AdminStatusBadge } from '../../components/admin/AdminStatusBadge';
import { ModerationActionDialog } from '../../components/admin/ModerationActionDialog';
import { TrustBadge } from '../../components/TrustBadge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import {
  fetchAdminUsers,
  reactivateAdminUser,
  restrictAdminUser,
} from '../../services/api';

export function AdminUsersPage() {
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [bundle, setBundle] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [selectedUser, setSelectedUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [dialogState, setDialogState] = useState({ open: false, mode: 'restrict', user: null });

  const loadUsers = useCallback(
    async (signal) => {
      setError('');
      const data = await fetchAdminUsers(
        { q: q.trim(), role: roleFilter, account_status: statusFilter, page, page_size: 15 },
        signal,
      );
      setBundle(data);
      if (data?.items?.length > 0) {
        setSelectedUser((prev) =>
          data.items.find((u) => u.user_id === prev?.user_id) || data.items[0],
        );
      } else {
        setSelectedUser(null);
      }
    },
    [q, roleFilter, statusFilter, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadUsers(controller.signal)
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load users.');
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [loadUsers]);

  const handleConfirmDialog = async (reason) => {
    const target = dialogState.user;
    if (!target) return;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const updated =
        dialogState.mode === 'restrict'
          ? await restrictAdminUser(target.user_id, { reason })
          : await reactivateAdminUser(target.user_id, { reason });
      setBundle((prev) => ({
        ...prev,
        items: prev.items.map((u) => (u.user_id === updated.user_id ? updated : u)),
      }));
      setSelectedUser(updated);
      setFeedback(
        dialogState.mode === 'restrict'
          ? `Account restricted and active sessions invalidated for ${updated.full_name}.`
          : `Account reactivated for ${updated.full_name}.`,
      );
      setDialogState({ open: false, mode: 'restrict', user: null });
    } catch (err) {
      setError(err.message || 'Action could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout
      title="User Management"
      subtitle="Inspect tenant and owner accounts, verification state, and restriction histories with privacy-safe summaries."
    >
      {/* Filters */}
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
            placeholder="Search by full name or user ID..."
            className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] pl-9 pr-3 py-2 text-xs"
          />
        </div>

        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
        >
          <option value="">All Roles (Tenant &amp; Owner)</option>
          <option value="tenant">Tenants</option>
          <option value="owner">Property Owners</option>
        </select>

        <select
          aria-label="Filter by account status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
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
        {/* Table */}
        <Card className="p-4 lg:col-span-7 overflow-x-auto">
          {loading ? (
            <p className="py-10 text-center text-xs text-[#525D59]">Loading accounts...</p>
          ) : bundle.items.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#525D59]">No accounts match these filters.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#ECEFED] text-[11px] uppercase text-[#5D6965]">
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Role</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFED]">
                {bundle.items.map((u) => (
                  <tr
                    key={u.user_id}
                    onClick={() => setSelectedUser(u)}
                    className={`cursor-pointer transition-colors ${
                      selectedUser?.user_id === u.user_id
                        ? 'bg-[#E7F0EC]/50'
                        : 'hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-[#1C2421]">{u.full_name}</p>
                      <p className="text-[11px] text-[#6B7773]">{u.masked_email}</p>
                    </td>
                    <td className="py-3 pr-3 capitalize">{u.role}</td>
                    <td className="py-3 pr-3">
                      <AdminStatusBadge value={u.account_status} />
                    </td>
                    <td className="py-3">
                      <TrustBadge status={u.verification_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {bundle.total_pages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-[#ECEFED] pt-3 text-xs">
              <span>
                Page {bundle.page} of {bundle.total_pages} ({bundle.total} users)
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

        {/* Detail Panel */}
        <Card className="p-5 lg:col-span-5 space-y-4">
          {!selectedUser ? (
            <p className="py-10 text-center text-xs text-[#525D59]">
              Select a user row to inspect details and manage restrictions.
            </p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 border-b border-[#ECEFED] pb-3">
                <div>
                  <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#1C2421]">
                    {selectedUser.full_name}
                  </h2>
                  <p className="text-xs text-[#5D6965]">
                    {selectedUser.masked_email} • <span className="capitalize">{selectedUser.role}</span>
                  </p>
                </div>
                <AdminStatusBadge value={selectedUser.account_status} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-3">
                  <p className="text-[11px] text-[#5D6965]">Joined</p>
                  <p className="mt-0.5 font-semibold text-[#1C2421]">
                    {formatISTDateTime(selectedUser.created_at)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-3">
                  <p className="text-[11px] text-[#5D6965]">
                    {selectedUser.role === 'owner' ? 'Active Listings' : 'Applications'}
                  </p>
                  <p className="mt-0.5 font-semibold text-[#1C2421]">
                    {selectedUser.role === 'owner'
                      ? selectedUser.property_count
                      : selectedUser.application_count}
                  </p>
                </div>
              </div>

              {selectedUser.restriction_reason && (
                <div className="rounded-xl border border-[#E6D5B4] bg-[#F6EFE1]/70 p-3 text-xs text-[#6B4B16]">
                  <strong>Current Restriction Reason:</strong> {selectedUser.restriction_reason}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {selectedUser.account_status === 'active' ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setDialogState({ open: true, mode: 'restrict', user: selectedUser })
                    }
                    className="text-rose-700 border-rose-200 hover:bg-rose-50"
                  >
                    <ShieldAlert className="h-4 w-4" />
                    Suspend / Restrict Account
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      setDialogState({ open: true, mode: 'reactivate', user: selectedUser })
                    }
                  >
                    <UserCheck className="h-4 w-4" />
                    Reactivate Account
                  </Button>
                )}
              </div>

              <div className="border-t border-[#ECEFED] pt-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5D6965] mb-2">
                  Restriction History
                </h3>
                {selectedUser.restriction_history?.length > 0 ? (
                  <ul className="space-y-2 text-xs">
                    {selectedUser.restriction_history.map((h, i) => (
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
                  <p className="text-xs text-[#6B7773]">No account restrictions recorded.</p>
                )}
              </div>
            </>
          )}
        </Card>
      </div>

      <ModerationActionDialog
        open={dialogState.open}
        title={
          dialogState.mode === 'restrict'
            ? `Restrict Account: ${dialogState.user?.full_name}`
            : `Reactivate Account: ${dialogState.user?.full_name}`
        }
        description={
          dialogState.mode === 'restrict'
            ? 'Suspending this account immediately blocks login, invalidates existing sessions/WebSockets, and writes a permanent audit log entry.'
            : 'Reactivating restores active account access while retaining full restriction and audit history.'
        }
        confirmLabel={dialogState.mode === 'restrict' ? 'Suspend Account' : 'Reactivate Account'}
        busy={busy}
        onConfirm={handleConfirmDialog}
        onClose={() => setDialogState({ open: false, mode: 'restrict', user: null })}
      />
    </AdminLayout>
  );
}

