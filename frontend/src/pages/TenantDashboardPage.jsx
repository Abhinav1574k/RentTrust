import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  CalendarCheck2,
  Compass,
  FileText,
  MessageSquare,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { ApplicationStatusBadge, formatISTDateTime } from '../components/ApplicationStatusBadge';
import { NotificationsPanel } from '../components/NotificationsPanel';
import { getVerificationMeta, TrustBadge } from '../components/TrustBadge';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
  fetchConversations,
  fetchMyApplications,
  fetchMyFavoriteIds,
  fetchMyVerification,
  fetchNotifications,
} from '../services/api';

export function TenantDashboardPage() {
  const { user } = useAuth();
  const [verification, setVerification] = useState(null);
  const [savedCount, setSavedCount] = useState(0);
  const [appBundle, setAppBundle] = useState({
    stats: { total: 0, active: 0, visit_proposed: 0, visit_confirmed: 0 },
    items: [],
  });
  const [notifBundle, setNotifBundle] = useState({ unread_count: 0, items: [] });
  const [convBundle, setConvBundle] = useState({ total_unread: 0, items: [] });
  const [verLoading, setVerLoading] = useState(true);

  const loadDashboard = useCallback(async (signal) => {
    const [verData, favData, appData, notifData, convData] = await Promise.all([
      fetchMyVerification(signal).catch(() => null),
      fetchMyFavoriteIds(signal).catch(() => null),
      fetchMyApplications({}, signal).catch(() => null),
      fetchNotifications({}, signal).catch(() => null),
      fetchConversations(signal).catch(() => null),
    ]);
    setVerification(verData);
    setSavedCount((favData?.property_ids || []).length);
    if (appData) setAppBundle(appData);
    if (notifData) setNotifBundle(notifData);
    if (convData) setConvBundle(convData);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal)
      .catch(() => {})
      .finally(() => setVerLoading(false));

    return () => controller.abort();
  }, [loadDashboard]);

  const currentStatus = verification?.status || user?.verification_status || 'not_started';
  const verMeta = getVerificationMeta(currentStatus);

  const completionSteps = [
    Boolean(user?.full_name),
    Boolean(user?.phone_number),
    currentStatus === 'submitted' || currentStatus === 'under_review' || currentStatus === 'approved',
    currentStatus === 'approved',
  ];
  const completedCount = completionSteps.filter(Boolean).length;
  const completionPct = Math.round((completedCount / completionSteps.length) * 100);

  const confirmedVisitApps = (appBundle.items || []).filter(
    (app) => app.status === 'visit_confirmed' && app.visit_details?.start_datetime,
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge tone="emerald">Tenant Workspace</Badge>
          <h1 className="mt-2.5 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            Welcome, {user?.full_name}
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Manage your digital verification, saved homes, rental applications, and scheduled visits.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link to="/properties">
            <Button variant="primary">
              <Compass className="h-4 w-4" />
              Explore Properties
            </Button>
          </Link>
          <Link to="/tenant/applications">
            <Button variant="secondary">
              <FileText className="h-4 w-4" />
              My Applications
            </Button>
          </Link>
          <Link to="/tenant/messages">
            <Button variant="secondary">
              <MessageSquare className="h-4 w-4" />
              Messages
              {convBundle.total_unread > 0 && ` (${convBundle.total_unread})`}
            </Button>
          </Link>
          <Link to="/profile">
            <Button variant="ghost">
              <UserCheck className="h-4 w-4" />
              Edit Profile
            </Button>
          </Link>
        </div>
      </div>

      {/* Verification Onboarding & Profile Completion */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2 border-[#DCE2DC] bg-[#FAF9F6]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {verLoading ? (
              <Badge tone="neutral">Loading verification status...</Badge>
            ) : (
              <TrustBadge status={currentStatus} showScopeNote />
            )}
            <Link
              to="/verification"
              className="text-xs font-semibold text-[#236B62] hover:underline"
            >
              Verification Center
            </Link>
          </div>

          <h2 className="mt-4 font-['Plus_Jakarta_Sans'] text-xl font-semibold text-[#1C2421]">
            Digital Tenant Verification Onboarding
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#525D59]">
            {currentStatus === 'approved'
              ? 'Your tenant onboarding submission has been approved by RentTrust.'
              : currentStatus === 'additional_information_required'
                ? verification?.requested_additional_information ||
                  'A reviewer requested additional details before approval.'
                : currentStatus === 'rejected'
                  ? verification?.rejection_reason ||
                    'Your submission was rejected. Please review feedback and resubmit.'
                  : currentStatus === 'submitted' || currentStatus === 'under_review'
                    ? 'Your evidence has been submitted privately and is awaiting/undergoing RentTrust review.'
                    : 'Submit basic personal, rental-readiness, and masked supporting evidence online to earn a Verified by RentTrust badge.'}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link to="/verification/tenant">
              <Button variant="primary" size="sm">
                <ShieldCheck className="h-4 w-4" />
                {verMeta.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/verification">
              <Button variant="secondary" size="sm">
                View Timeline &amp; Status
              </Button>
            </Link>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
              Onboarding Readiness
            </h2>
            <span className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#133A2E]">
              {completionPct}%
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E8ECE9]">
            <div
              className="h-full rounded-full bg-[#133A2E] transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
          <ul className="mt-4 space-y-2 text-xs text-[#525D59]">
            <li>• Account created ({user?.full_name ? 'Done' : 'Pending'})</li>
            <li>• Phone number ({user?.phone_number ? 'Added' : 'Optional in profile'})</li>
            <li>
              • Verification submitted (
              {['submitted', 'under_review', 'approved'].includes(currentStatus) ? 'Done' : 'Pending'}
              )
            </li>
            <li>• RentTrust review ({currentStatus === 'approved' ? 'Approved' : 'Pending'})</li>
          </ul>
        </Card>
      </div>

      {/* Live Saved Properties, Rental Applications & Direct Messages */}
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E7F0EC] text-[#133A2E]">
                <Bookmark className="h-5 w-5" />
              </div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                Saved Properties
              </h2>
            </div>
            <Badge tone="emerald">{savedCount} Saved</Badge>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[#525D59]">
            {savedCount > 0
              ? `You currently have ${savedCount} published listing${savedCount === 1 ? '' : 's'} saved in your favorites.`
              : 'Bookmark published listings while exploring the marketplace to compare them here.'}
          </p>
          <Link
            to="/favorites"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#133A2E] hover:underline"
          >
            View Saved Properties
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E7F0EC] text-[#133A2E]">
                <FileText className="h-5 w-5" />
              </div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                Rental Applications
              </h2>
            </div>
            <Badge tone="teal">{appBundle.stats.active} Active</Badge>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-2.5">
              <p className="text-[11px] text-[#5D6965]">Total</p>
              <p className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#133A2E]">
                {verLoading ? '—' : appBundle.stats.total}
              </p>
            </div>
            <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-2.5">
              <p className="text-[11px] text-[#5D6965]">Proposed</p>
              <p className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#8A611E]">
                {verLoading ? '—' : appBundle.stats.visit_proposed}
              </p>
            </div>
            <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-2.5">
              <p className="text-[11px] text-[#5D6965]">Confirmed</p>
              <p className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#133A2E]">
                {verLoading ? '—' : appBundle.stats.visit_confirmed}
              </p>
            </div>
          </div>

          <Link
            to="/tenant/applications"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#133A2E] hover:underline"
          >
            Manage Applications &amp; Visits
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>

        <Card className="p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E7F0EC] text-[#133A2E]">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                  Direct Messages
                </h2>
              </div>
              <Badge tone={convBundle.total_unread > 0 ? 'gold' : 'neutral'}>
                {convBundle.total_unread} Unread
              </Badge>
            </div>

            {convBundle.items.length === 0 ? (
              <p className="mt-3 text-sm leading-relaxed text-[#525D59]">
                Apply to a property to start direct real-time conversations with owners.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {convBundle.items.slice(0, 2).map((conv) => (
                  <li key={conv.conversation_id}>
                    <Link
                      to={`/tenant/messages?conversation=${conv.conversation_id}`}
                      className="block rounded-lg border border-[#ECEFED] bg-[#FAF9F6] px-3 py-2 text-xs hover:border-[#C8DBD2]"
                    >
                      <span className="font-semibold text-[#1C2421]">
                        {conv.counterpart.full_name}
                      </span>{' '}
                      <span className="text-[#525D59]">— {conv.property_context.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            to="/tenant/messages"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#133A2E] hover:underline"
          >
            Open Tenant Inbox
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>
      </div>

      {/* Upcoming Confirmed Visits, Recent Applications & Notifications */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {confirmedVisitApps.length > 0 && (
            <Card className="p-6 border-[#B7D4C7] bg-[#E7F0EC]/40">
              <div className="flex items-center gap-2 text-[#133A2E]">
                <CalendarCheck2 className="h-5 w-5" />
                <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold">
                  Upcoming Confirmed Property Visits
                </h2>
              </div>
              <div className="mt-3 space-y-2.5">
                {confirmedVisitApps.map((app) => (
                  <Link
                    key={app.application_id}
                    to={`/tenant/applications/${app.application_id}`}
                    className="flex flex-col gap-1 rounded-xl border border-[#C8DBD2] bg-white p-3.5 hover:border-[#133A2E] transition-colors sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#1C2421]">
                        {app.property_summary.title}
                      </p>
                      <p className="text-xs text-[#525D59]">
                        {app.visit_details.ist_label}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#133A2E] inline-flex items-center gap-1">
                      View Details <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                Recent Application Activity
              </h2>
              <Link
                to="/tenant/applications"
                className="text-xs font-semibold text-[#236B62] hover:underline"
              >
                View All ({appBundle.stats.total})
              </Link>
            </div>

            {appBundle.items.length === 0 ? (
              <p className="text-sm text-[#525D59]">
                You haven&apos;t applied to any properties yet.{' '}
                <Link to="/properties" className="font-semibold text-[#133A2E] underline">
                  Explore verified listings
                </Link>
                .
              </p>
            ) : (
              <div className="space-y-3">
                {appBundle.items.slice(0, 5).map((app) => (
                  <Link
                    key={app.application_id}
                    to={`/tenant/applications/${app.application_id}`}
                    className="flex flex-col gap-2 rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-3.5 hover:border-[#C8DBD2] transition-colors sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#1C2421]">
                        {app.property_summary.title}
                      </p>
                      <p className="text-xs text-[#525D59]">
                        {app.property_summary.locality}, {app.property_summary.city} • Updated{' '}
                        {formatISTDateTime(app.updated_at)} IST
                      </p>
                    </div>
                    <ApplicationStatusBadge status={app.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        <NotificationsPanel
          notifications={notifBundle.items}
          unreadCount={notifBundle.unread_count}
          role="tenant"
          onUpdated={() => loadDashboard()}
        />
      </div>
    </div>
  );
}
