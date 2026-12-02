import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Search } from 'lucide-react';
import { formatISTDateTime } from '../../components/ApplicationStatusBadge';
import { AdminLayout } from '../../components/admin/AdminSidebar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { fetchAdminAuditLogs } from '../../services/api';

export function AdminAuditLogsPage() {
  const [q, setQ] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [targetFilter, setTargetFilter] = useState('');
  const [page, setPage] = useState(1);

  const [bundle, setBundle] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(
    async (signal) => {
      setError('');
      const data = await fetchAdminAuditLogs(
        { q: q.trim(), action_type: actionFilter, target_type: targetFilter, page, page_size: 20 },
        signal,
      );
      setBundle(data);
    },
    [q, actionFilter, targetFilter, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadLogs(controller.signal)
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load audit logs.');
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [loadLogs]);

  return (
    <AdminLayout
      title="Administrative Audit Logs"
      subtitle="Immutable server-side record of user restrictions, property moderation, verification reviews, and report resolutions."
    >
      <Card className="p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A8682]" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search by actor, target ID, or reason..."
            className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] pl-9 pr-3 py-2 text-xs"
          />
        </div>

        <select
          value={targetFilter}
          onChange={(e) => {
            setTargetFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
        >
          <option value="">All Target Types</option>
          <option value="user">User</option>
          <option value="property">Property</option>
          <option value="report">Report</option>
          <option value="verification">User Verification</option>
          <option value="property_verification">Property Verification</option>
        </select>

        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs"
        >
          <option value="">All Action Types</option>
          <option value="user_suspended">User Suspended</option>
          <option value="user_reactivated">User Reactivated</option>
          <option value="property_hidden">Property Hidden</option>
          <option value="property_suspended">Property Suspended</option>
          <option value="property_restored">Property Restored</option>
          <option value="verification_reviewed">Verification Reviewed</option>
          <option value="property_verification_reviewed">Property Verification Reviewed</option>
          <option value="report_resolved">Report Resolved</option>
          <option value="report_dismissed">Report Dismissed</option>
        </select>
      </Card>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card className="p-4 overflow-x-auto">
        {loading ? (
          <p className="py-10 text-center text-xs text-[#525D59]">Loading audit logs...</p>
        ) : bundle.items.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#525D59]">No audit events found.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#ECEFED] text-[11px] uppercase text-[#5D6965]">
                <th className="py-2 pr-3">Timestamp (IST)</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2">Reason / Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFED]">
              {bundle.items.map((entry) => (
                <tr key={entry.event_id} className="hover:bg-[#FAF9F6]">
                  <td className="py-3 pr-3 whitespace-nowrap text-[#525D59]">
                    {formatISTDateTime(entry.timestamp)}
                  </td>
                  <td className="py-3 pr-3">
                    <span className="font-semibold text-[#1C2421]">{entry.actor_name}</span>{' '}
                    <span className="text-[#6B7773]">({entry.actor_role})</span>
                  </td>
                  <td className="py-3 pr-3">
                    <Badge tone="teal" className="text-[10px]">
                      {entry.action_type.replace(/_/g, ' ')}
                    </Badge>
                  </td>
                  <td className="py-3 pr-3 font-mono text-[11px] text-[#454E4B]">
                    {entry.target_type}: {entry.target_id.slice(0, 12)}
                  </td>
                  <td className="py-3 text-[#1C2421]">{entry.reason_or_summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {bundle.total_pages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-[#ECEFED] pt-3 text-xs">
            <span>
              Page {bundle.page} of {bundle.total_pages} ({bundle.total} records)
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
    </AdminLayout>
  );
}

