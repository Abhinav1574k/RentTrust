import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarCheck2,
  ClipboardList,
  MessageSquare,
  PlusCircle,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { ApplicationStatusBadge, formatISTDateTime } from '../components/ApplicationStatusBadge';
import { NotificationsPanel } from '../components/NotificationsPanel';
import { PropertyStatusBadge } from '../components/PropertyStatusBadge';
import { getVerificationMeta, TrustBadge } from '../components/TrustBadge';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
  fetchConversations,
  fetchMyProperties,
  fetchMyVerification,
  fetchNotifications,
  fetchReceivedApplications,
} from '../services/api';

export function OwnerDashboardPage() {
  const { user } = useAuth();
  const [verification, setVerification] = useState(null);
  const [propertyBundle, setPropertyBundle] = useState({
    stats: {
      total: 0,
      drafts: 0,
      published: 0,
      pending_review: 0,
      inactive_or_rented: 0,
      property_verified: 0,
    },
    items: [],
  });
  const [appBundle, setAppBundle] = useState({
    stats: {
      total: 0,
      active: 0,
      submitted: 0,
      under_review: 0,
      visit_proposed: 0,
      visit_confirmed: 0,
    },
    items: [],
  });
  const [notifBundle, setNotifBundle] = useState({ unread_count: 0, items: [] });
  const [convBundle, setConvBundle] = useState({ total_unread: 0, items: [] });
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async (signal) => {
    const [verData, propData, appData, notifData, convData] = await Promise.all([
      fetchMyVerification(signal).catch(() => null),
      fetchMyProperties(signal).catch(() => null),
      fetchReceivedApplications({}, signal).catch(() => null),
      fetchNotifications({}, signal).catch(() => null),
      fetchConversations(signal).catch(() => null),
    ]);
    setVerification(verData);
    if (propData) setPropertyBundle(propData);
    if (appData) setAppBundle(appData);
    if (notifData) setNotifBundle(notifData);
    if (convData) setConvBundle(convData);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal)
      .catch(() => {})
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [loadDashboard]);

  const currentStatus = verification?.status || user?.verification_status || 'not_started';
  const verMeta = getVerificationMeta(currentStatus);
  const { stats, items } = propertyBundle;
  const appStats = appBundle.stats;

  const upcomingVisits = (appBundle.items || []).filter(
    (app) => app.status === 'visit_confirmed' && app.visit_details?.start_datetime,
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge tone="teal">Property Owner Workspace</Badge>
          <h1 className="mt-2.5 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            Welcome, {user?.full_name}
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Manage your rental listings, review tenant applications, schedule visits, and track
            verification.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link to="/owner/properties/new">
            <Button variant="primary">
              <PlusCircle className="h-4 w-4" />
              Add Property
            </Button>
          </Link>
          <Link to="/owner/applications">
            <Button variant="secondary">
              <ClipboardList className="h-4 w-4" />
              Applications ({appStats.total})
            </Button>
          </Link>
          <Link to="/owner/messages">
            <Button variant="secondary">
              <MessageSquare className="h-4 w-4" />
              Messages
              {convBundle.total_unread > 0 && ` (${convBundle.total_unread})`}
            </Button>
          </Link>
          <Link to="/owner/properties">
            <Button variant="secondary">
              <Building2 className="h-4 w-4" />
              Manage Properties
            </Button>
          </Link>
          <Link to="/profile">
            <Button variant="ghost">
              <UserCheck className="h-4 w-4" />
              Profile
            </Button>
          </Link>
        </div>
      </div>

      {/* Live Property Metrics (Phase 4 preserved) */}
      <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-5">
        {[
          { label: 'Total Listings', value: stats.total },
          { label: 'Drafts', value: stats.drafts },
          { label: 'Published', value: stats.published },
          { label: 'Pending Review', value: stats.pending_review },
          { label: 'Property Verified', value: stats.property_verified },
        ].map((metric) => (
          <Card key={metric.label} className="p-4">
            <p className="text-xs font-medium text-[#5D6965]">{metric.label}</p>
            <p className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-bold text-[#133A2E]">
              {loading ? '—' : metric.value}
            </p>
          </Card>
        ))}
      </div>

      {/* Owner Verification & Live Incoming Application Metrics */}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2 border-[#DCE2DC] bg-[#FAF9F6]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {loading ? (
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
            Owner Identity &amp; Authority-to-Rent Verification
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#525D59]">
            {currentStatus === 'approved'
              ? 'Your owner identity is Verified by RentTrust. Each property listing also requires its own property-level verification approval before public publication.'
              : 'You can create and save property drafts right now. Public listing publication requires both approved owner verification and approved property verification.'}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link to="/verification/owner">
              <Button variant="primary" size="sm">
                <ShieldCheck className="h-4 w-4" />
                {verMeta.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/owner/properties">
              <Button variant="secondary" size="sm">
                Go to My Properties
              </Button>
            </Link>
          </div>
        </Card>

        <Card className="p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-[#133A2E]" />
                <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                  Incoming Applications
                </h2>
              </div>
              <Badge tone="emerald">{appStats.total} Total</Badge>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-2.5">
                <p className="text-[11px] text-[#5D6965]">New / Submitted</p>
                <p className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#133A2E]">
                  {loading ? '—' : appStats.submitted}
                </p>
              </div>
              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-2.5">
                <p className="text-[11px] text-[#5D6965]">Under Review</p>
                <p className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#8A611E]">
                  {loading ? '—' : appStats.under_review}
                </p>
              </div>
              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-2.5">
                <p className="text-[11px] text-[#5D6965]">Visit Proposed</p>
                <p className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#236B62]">
                  {loading ? '—' : appStats.visit_proposed}
                </p>
              </div>
              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-2.5">
                <p className="text-[11px] text-[#5D6965]">Confirmed Visits</p>
                <p className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#133A2E]">
                  {loading ? '—' : appStats.visit_confirmed}
                </p>
              </div>
            </div>
          </div>

          <Link
            to="/owner/applications"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#133A2E] hover:underline"
          >
            Review Applications &amp; Visits
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>
      </div>

      {/* Recent Applications, Upcoming Confirmed Visits & Notifications */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {upcomingVisits.length > 0 && (
            <Card className="p-6 border-[#B7D4C7] bg-[#E7F0EC]/40">
              <div className="flex items-center gap-2 text-[#133A2E]">
                <CalendarCheck2 className="h-5 w-5" />
                <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold">
                  Upcoming Confirmed Property Visits
                </h2>
              </div>
              <div className="mt-3 space-y-2.5">
                {upcomingVisits.map((app) => (
                  <Link
                    key={app.application_id}
                    to={`/owner/applications/${app.application_id}`}
                    className="flex flex-col gap-1 rounded-xl border border-[#C8DBD2] bg-white p-3.5 hover:border-[#133A2E] transition-colors sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#1C2421]">
                        {app.applicant_summary.full_name} — {app.property_summary.title}
                      </p>
                      <p className="text-xs text-[#525D59]">{app.visit_details.ist_label}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#133A2E] inline-flex items-center gap-1">
                      Manage Visit <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                Recent Applications Received
              </h2>
              <Link
                to="/owner/applications"
                className="text-xs font-semibold text-[#236B62] hover:underline"
              >
                View All ({appStats.total})
              </Link>
            </div>

            {appBundle.items.length === 0 ? (
              <p className="text-sm text-[#525D59]">
                No tenant applications received yet. Once your verified properties are published,
                tenants can apply and schedule visits.
              </p>
            ) : (
              <div className="space-y-3">
                {appBundle.items.slice(0, 5).map((app) => (
                  <Link
                    key={app.application_id}
                    to={`/owner/applications/${app.application_id}`}
                    className="flex flex-col gap-2 rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-3.5 hover:border-[#C8DBD2] transition-colors sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#1C2421]">
                        {app.applicant_summary.full_name} •{' '}
                        <span className="font-normal text-[#525D59]">
                          {app.property_summary.title}
                        </span>
                      </p>
                      <p className="text-xs text-[#525D59]">
                        Updated {formatISTDateTime(app.updated_at)} IST
                      </p>
                    </div>
                    <ApplicationStatusBadge status={app.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[#133A2E]" />
                <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                  Applicant Messages
                </h2>
              </div>
              <Badge tone={convBundle.total_unread > 0 ? 'gold' : 'neutral'}>
                {convBundle.total_unread} Unread
              </Badge>
            </div>

            {convBundle.items.length === 0 ? (
              <p className="mt-3 text-xs text-[#525D59]">
                No applicant message threads yet. Open any received application to start a direct
                conversation.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {convBundle.items.slice(0, 3).map((conv) => (
                  <li key={conv.conversation_id}>
                    <Link
                      to={`/owner/messages?conversation=${conv.conversation_id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-2.5 text-xs hover:border-[#C8DBD2]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1C2421] truncate">
                          {conv.counterpart.full_name}
                        </p>
                        <p className="text-[#525D59] truncate">{conv.property_context.title}</p>
                      </div>
                      {conv.unread_count > 0 && (
                        <Badge tone="gold">{conv.unread_count}</Badge>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <Link
              to="/owner/messages"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#133A2E] hover:underline"
            >
              Open Owner Inbox
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Card>

          <NotificationsPanel
            notifications={notifBundle.items}
            unreadCount={notifBundle.unread_count}
            role="owner"
            onUpdated={() => loadDashboard()}
          />
        </div>
      </div>

      {/* My Properties Overview (Phase 4 preserved + quick link to property applications) */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-['Plus_Jakarta_Sans'] text-xl font-bold text-[#1C2421]">
            My Properties
          </h2>
          {items.length > 0 && (
            <Link
              to="/owner/properties"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#133A2E] hover:underline"
            >
              View All ({items.length})
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        {loading ? (
          <Card className="p-8 text-center text-sm text-[#525D59]">
            Loading your properties...
          </Card>
        ) : items.length === 0 ? (
          <Card className="p-10 text-center bg-[#FAF9F6]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F0EC] text-[#133A2E]">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
              You haven&apos;t added any properties yet
            </h3>
            <p className="mt-1.5 text-sm text-[#525D59] max-w-md mx-auto">
              Start by saving a draft listing with property photos and linking property evidence for
              verification.
            </p>
            <Link to="/owner/properties/new" className="mt-5 inline-block">
              <Button variant="primary">
                <PlusCircle className="h-4 w-4" />
                Add Your First Property
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {items.slice(0, 6).map((prop) => (
              <Card key={prop.property_id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <PropertyStatusBadge status={prop.listing_status} />
                    <TrustBadge status={prop.property_verification_status} />
                  </div>
                  <h3 className="mt-3 font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421] line-clamp-1">
                    {prop.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#525D59]">
                    {prop.locality}, {prop.city} • ₹{prop.rent_amount.toLocaleString('en-IN')}/mo
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#ECEFED] pt-3">
                  <Link to={`/owner/properties/${prop.property_id}/preview`} className="flex-1">
                    <Button variant="ghost" size="sm" className="w-full">
                      Preview
                    </Button>
                  </Link>
                  <Link to={`/owner/properties/${prop.property_id}/edit`} className="flex-1">
                    <Button variant="secondary" size="sm" className="w-full">
                      Manage
                    </Button>
                  </Link>
                  <Link
                    to={`/owner/applications?property_id=${prop.property_id}`}
                    className="w-full"
                  >
                    <Button variant="ghost" size="sm" className="w-full text-[#236B62]">
                      <ClipboardList className="h-3.5 w-3.5" />
                      View Property Applications
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
