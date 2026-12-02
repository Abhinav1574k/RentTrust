import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { getVerificationMeta, TrustBadge } from '../components/TrustBadge';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { VerificationTimeline } from '../components/VerificationTimeline';
import { useAuth } from '../context/AuthContext';
import { fetchMyVerification, fetchVerificationNotifications } from '../services/api';

export function VerificationCenterPage() {
  const { user } = useAuth();
  const [verification, setVerification] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchMyVerification(controller.signal),
      fetchVerificationNotifications(controller.signal),
    ])
      .then(([verData, notifData]) => {
        setVerification(verData);
        setNotifications(notifData || []);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Could not load verification status.');
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  const currentStatus = verification?.status || 'not_started';
  const meta = getVerificationMeta(currentStatus);
  const targetRoute = user?.role === 'owner' ? '/verification/owner' : '/verification/tenant';

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge tone="emerald">RentTrust Digital Verification</Badge>
          <h1 className="mt-2.5 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            Verification Center
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Submit supporting evidence online to build transparent trust before renting or
            listing.
          </p>
        </div>

        {!loading && (
          <Link to={targetRoute}>
            <Button variant="primary" size="lg">
              {meta.ctaLabel}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        )}
      </div>

      {error && (
        <Card className="mt-6 border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</Card>
      )}

      {loading ? (
        <Card className="mt-8 p-10 text-center text-sm text-[#525D59]">
          Loading your verification record...
        </Card>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          {/* Status Overview */}
          <Card className="p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5D6965]">
                  Current Verification Status
                </p>
                <div className="mt-2">
                  <TrustBadge status={currentStatus} showScopeNote />
                </div>
              </div>
              {verification?.version > 0 && (
                <Badge tone="neutral">Submission v{verification.version}</Badge>
              )}
            </div>

            {verification?.requested_additional_information && (
              <div className="mt-5 rounded-xl border border-[#E6D5B4] bg-[#F6EFE1]/80 p-4 text-sm text-[#755117]">
                <p className="font-semibold">Additional Information Requested by Reviewer</p>
                <p className="mt-1">{verification.requested_additional_information}</p>
              </div>
            )}

            {verification?.rejection_reason && (
              <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                <p className="font-semibold">Rejection Reason</p>
                <p className="mt-1">{verification.rejection_reason}</p>
              </div>
            )}

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-4">
                <ClipboardList className="h-5 w-5 text-[#133A2E]" />
                <p className="mt-2 text-xs font-semibold text-[#1C2421]">1. Profile &amp; Context</p>
                <p className="mt-1 text-xs text-[#525D59]">
                  {verification ? 'Saved in your verification record' : 'Ready to start'}
                </p>
              </div>
              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-4">
                <FileCheck2 className="h-5 w-5 text-[#133A2E]" />
                <p className="mt-2 text-xs font-semibold text-[#1C2421]">2. Private Evidence</p>
                <p className="mt-1 text-xs text-[#525D59]">
                  {verification?.documents?.length || 0} document(s) uploaded
                </p>
              </div>
              <div className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-4">
                <ShieldCheck className="h-5 w-5 text-[#133A2E]" />
                <p className="mt-2 text-xs font-semibold text-[#1C2421]">3. Reviewer Evaluation</p>
                <p className="mt-1 text-xs text-[#525D59]">
                  {currentStatus === 'approved'
                    ? 'Approved by RentTrust'
                    : currentStatus === 'under_review'
                      ? 'Currently under review'
                      : 'Pending submission/review'}
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-[#ECEFED] pt-5">
              <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                Submission &amp; Review Timeline
              </h2>
              <div className="mt-4">
                <VerificationTimeline verification={verification} />
              </div>
            </div>
          </Card>

          {/* Notifications & Scope Disclosure */}
          <div className="space-y-6">
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421] flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#133A2E]" />
                  Status Notifications
                </h2>
              </div>
              <p className="mt-2 text-[11px] text-[#6B7773]">
                In-app audit notifications (email delivery requires SMTP configuration).
              </p>

              {notifications.length > 0 ? (
                <ul className="mt-4 space-y-3">
                  {notifications.slice(0, 6).map((n) => (
                    <li
                      key={n.notification_id}
                      className="rounded-xl border border-[#ECEFED] bg-[#FAF9F6] p-3"
                    >
                      <p className="text-xs font-semibold text-[#1C2421]">{n.title}</p>
                      <p className="mt-1 text-xs text-[#525D59]">{n.message}</p>
                      <p className="mt-1 text-[10px] text-[#7A8682]">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-xs text-[#5D6965]">
                  No verification updates yet. Notifications will appear here once you submit.
                </p>
              )}
            </Card>

            <Card className="p-5 bg-[#FAF9F6]">
              <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#454E4B]">
                <Info className="h-4 w-4 shrink-0 text-[#236B62] mt-0.5" />
                <div>
                  <p className="font-semibold text-[#1C2421]">Transparent Review Scope</p>
                  <p className="mt-1">
                    RentTrust verifies submitted onboarding evidence through platform review
                    workflows. Platform approval indicates documents were reviewed by RentTrust,
                    not a government registry or legal title guarantee.
                  </p>
                  {user?.role === 'owner' && (
                    <p className="mt-2 flex items-center gap-1 font-medium text-[#133A2E]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Owner verification and property verification are evaluated separately.
                    </p>
                  )}
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

