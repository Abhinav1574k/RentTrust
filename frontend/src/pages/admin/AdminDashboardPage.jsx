import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCheck,
  History,
  ShieldCheck,
} from 'lucide-react';
import { formatISTDateTime } from '../../components/ApplicationStatusBadge';
import { AdminLayout } from '../../components/admin/AdminSidebar';
import { AdminStatCard } from '../../components/admin/AdminStatCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import {
  fetchAdminDashboard,
  fetchAdminNotifications,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from '../../services/api';

export function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [notifBundle, setNotifBundle] = useState({ unread_count: 0, items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async (signal) => {
    setError('');
    const [dashData, notifData] = await Promise.all([
      fetchAdminDashboard(signal),
      fetchAdminNotifications(signal),
    ]);
    setStats(dashData);
    setNotifBundle(notifData || { unread_count: 0, items: [] });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadData(controller.signal)
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load administrative dashboard.');
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [loadData]);

  const handleMarkNotif = async (id) => {
    await markAdminNotificationRead(id);
    await loadData();
  };

  const handleMarkAll = async () => {
    await markAllAdminNotificationsRead();
    await loadData();
  };

  return (
    <AdminLayout
      title="Platform Oversight Dashboard"
      subtitle="Live MongoDB metrics across user accounts, verifications, listings, complaints, and audit trails."
      actions={
        <Link to="/admin/verifications">
          <Button variant="primary" size="sm">
            <ShieldCheck className="h-4 w-4" />
            Open Verification Queue
          </Button>
        </Link>
      }
    >
      {error && (
        <Card className="p-4 border-rose-200 bg-rose-50 text-rose-800 text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </Card>
      )}

      {/* User & Listing Statistics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <AdminStatCard label="Registered Tenants" value={stats?.total_tenants} loading={loading} to="/admin/users" />
        <AdminStatCard label="Registered Owners" value={stats?.total_owners} loading={loading} to="/admin/users" />
        <AdminStatCard label="Active Accounts" value={stats?.total_active_accounts} loading={loading} to="/admin/users" />
        <AdminStatCard
          label="Suspended Accounts"
          value={stats?.total_suspended_accounts}
          loading={loading}
          toneClass="text-[#8A611E]"
          to="/admin/users"
        />
        <AdminStatCard label="Total Listings" value={stats?.total_properties} loading={loading} to="/admin/properties" />
        <AdminStatCard label="Published Listings" value={stats?.published_properties} loading={loading} to="/admin/properties" />
        <AdminStatCard label="Unpublished Listings" value={stats?.unpublished_properties} loading={loading} to="/admin/properties" />
        <AdminStatCard
          label="Moderated / Hidden"
          value={stats?.moderated_properties}
          loading={loading}
          toneClass="text-[#8A611E]"
          to="/admin/properties"
        />
      </div>

      {/* Verification & Complaint Metrics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <AdminStatCard
          label="Pending Tenant Verifications"
          value={stats?.pending_tenant_verifications}
          loading={loading}
          to="/admin/verifications"
        />
        <AdminStatCard
          label="Pending Owner Verifications"
          value={stats?.pending_owner_verifications}
          loading={loading}
          to="/admin/verifications"
        />
        <AdminStatCard
          label="Pending Property Verifications"
          value={stats?.pending_property_verifications}
          loading={loading}
          to="/admin/verifications"
        />
        <AdminStatCard
          label="Approved Verifications"
          value={stats?.approved_verifications}
          loading={loading}
          to="/admin/verifications"
        />
        <AdminStatCard
          label="Open Reports / Disputes"
          value={stats?.open_reports}
          loading={loading}
          toneClass="text-[#8A611E]"
          to="/admin/reports"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Administrative Audit Activity */}
        <Card className="p-6 lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421] flex items-center gap-2">
              <History className="h-4 w-4 text-[#133A2E]" />
              Recent Administrative Activity
            </h2>
            <Link
              to="/admin/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#236B62] hover:underline"
            >
              Full Audit Log <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <p className="py-6 text-center text-xs text-[#525D59]">Loading audit trail...</p>
          ) : (stats?.recent_audit_logs || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-[#525D59]">
              No administrative actions recorded yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {stats.recent_audit_logs.map((entry) => (
                <li
                  key={entry.event_id}
                  className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="teal" className="text-[10px]">
                      {entry.action_type.replace(/_/g, ' ')}
                    </Badge>
                    <span className="text-[10px] text-[#7A8682]">
                      {formatISTDateTime(entry.timestamp)} IST
                    </span>
                  </div>
                  <p className="mt-1.5 font-medium text-[#1C2421]">{entry.reason_or_summary}</p>
                  <p className="mt-0.5 text-[11px] text-[#525D59]">
                    Actor: {entry.actor_name} ({entry.actor_role}) • Target: {entry.target_type} (
                    {entry.target_id.slice(0, 8)}…)
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Admin Notifications */}
        <Card className="p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#133A2E]" />
              <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                Trust &amp; Safety Alerts
              </h2>
              {notifBundle.unread_count > 0 && (
                <Badge tone="gold">{notifBundle.unread_count}</Badge>
              )}
            </div>
            {notifBundle.unread_count > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={handleMarkAll}>
                <CheckCheck className="h-3.5 w-3.5" />
                Mark All
              </Button>
            )}
          </div>

          {notifBundle.items.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#525D59]">
              No administrative alerts yet.
            </p>
          ) : (
            <ul className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {notifBundle.items.slice(0, 10).map((n) => (
                <li
                  key={n.notification_id}
                  className={`rounded-xl border p-3 text-xs ${
                    n.read
                      ? 'border-[#ECEFED] bg-[#FAF9F6]'
                      : 'border-[#C8DBD2] bg-[#E7F0EC]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[#133A2E]">{n.title}</p>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => handleMarkNotif(n.notification_id)}
                        className="text-[11px] font-medium text-[#236B62] hover:underline shrink-0 cursor-pointer"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[#454E4B]">{n.message}</p>
                  <p className="mt-1 text-[10px] text-[#7A8682]">
                    {formatISTDateTime(n.created_at)} IST
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </AdminLayout>
  );
}

