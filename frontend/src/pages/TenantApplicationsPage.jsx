import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  Compass,
  FileText,
  MapPin,
} from 'lucide-react';
import { ApplicationStatusBadge, formatISTDateTime } from '../components/ApplicationStatusBadge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { fetchMyApplications, resolveBackendAssetUrl } from '../services/api';

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'visit_proposed', label: 'Visit Proposed' },
  { value: 'visit_confirmed', label: 'Visit Confirmed' },
  { value: 'visit_cancelled', label: 'Visit Cancelled' },
  { value: 'completed', label: 'Completed' },
  { value: 'declined', label: 'Declined' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

export function TenantApplicationsPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [bundle, setBundle] = useState({
    stats: {
      total: 0,
      active: 0,
      submitted: 0,
      under_review: 0,
      visit_proposed: 0,
      visit_confirmed: 0,
      visit_cancelled: 0,
      completed: 0,
      declined: 0,
      withdrawn: 0,
    },
    items: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadApplications = useCallback(async (signal) => {
    setError('');
    const data = await fetchMyApplications({ status: statusFilter }, signal);
    setBundle(data);
  }, [statusFilter]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadApplications(controller.signal)
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load your applications.');
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [loadApplications]);

  const formatINR = (amount) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount || 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            My Rental Applications
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Track application reviews, respond to proposed visit slots, and manage scheduled visits.
          </p>
        </div>

        <Link to="/properties">
          <Button variant="primary">
            <Compass className="h-4 w-4" />
            Explore Properties
          </Button>
        </Link>
      </div>

      {/* Stats Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total Applications', value: bundle.stats.total },
          { label: 'Active', value: bundle.stats.active },
          { label: 'Awaiting Slot Choice', value: bundle.stats.visit_proposed },
          { label: 'Confirmed Visits', value: bundle.stats.visit_confirmed },
        ].map((metric) => (
          <Card key={metric.label} className="p-4">
            <p className="text-xs font-medium text-[#5D6965]">{metric.label}</p>
            <p className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-bold text-[#133A2E]">
              {loading ? '—' : metric.value}
            </p>
          </Card>
        ))}
      </div>

      {/* Status Filter Pills */}
      <div className="mt-6 flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value || 'all'}
            type="button"
            onClick={() => setStatusFilter(tab.value)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              statusFilter === tab.value
                ? 'border-[#133A2E] bg-[#133A2E] text-white'
                : 'border-[#DCE2DC] bg-white text-[#454E4B] hover:bg-[#FAF9F6]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {loading ? (
          <Card className="p-10 text-center text-sm text-[#525D59]">
            Loading your rental applications...
          </Card>
        ) : bundle.items.length === 0 ? (
          <Card className="p-10 text-center bg-[#FAF9F6]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F0EC] text-[#133A2E]">
              <FileText className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
              {statusFilter ? 'No applications match this status' : 'No rental applications yet'}
            </h2>
            <p className="mt-1.5 text-sm text-[#525D59] max-w-md mx-auto">
              {statusFilter
                ? 'Choose another filter above or view all your submitted applications.'
                : 'Browse verified rental homes and submit an application to request a visit.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {statusFilter && (
                <Button variant="secondary" onClick={() => setStatusFilter('')}>
                  Show All
                </Button>
              )}
              <Link to="/properties">
                <Button variant="primary">Browse Marketplace</Button>
              </Link>
            </div>
          </Card>
        ) : (
          bundle.items.map((app) => {
            const prop = app.property_summary;
            const imgSrc = prop.primary_image_url
              ? resolveBackendAssetUrl(prop.primary_image_url)
              : '/properties/prop-1.svg';

            return (
              <Card key={app.application_id} className="overflow-hidden">
                <div className="grid sm:grid-cols-[200px_1fr]">
                  <div className="bg-[#EAEFE9] aspect-[16/10] sm:aspect-auto sm:h-full">
                    <img
                      src={imgSrc}
                      alt={prop.title}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = '/properties/prop-1.svg';
                      }}
                    />
                  </div>

                  <div className="p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <ApplicationStatusBadge status={app.status} />
                        <span className="text-xs text-[#6B7773]">
                          Updated {formatISTDateTime(app.updated_at)} IST
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                            {prop.title}
                          </h2>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-[#525D59]">
                            <MapPin className="h-3.5 w-3.5 text-[#236B62]" />
                            {prop.locality}, {prop.city}
                          </p>
                        </div>
                        <p className="font-['Plus_Jakarta_Sans'] text-base font-bold text-[#133A2E]">
                          {formatINR(prop.rent_amount)}
                          <span className="text-xs font-normal text-[#5D6965]"> /mo</span>
                        </p>
                      </div>

                      <p className="mt-2 text-xs text-[#454E4B] line-clamp-2">
                        {app.application_message}
                      </p>

                      {app.status === 'visit_proposed' && (
                        <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#F6EFE1] px-2.5 py-1 text-xs font-medium text-[#8A611E]">
                          <CalendarClock className="h-3.5 w-3.5" />
                          Owner proposed {(app.visit_slots || []).filter((s) => s.status === 'proposed').length} visit slot(s) — select one to confirm.
                        </p>
                      )}

                      {app.status === 'visit_confirmed' && app.visit_details?.ist_label && (
                        <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#E7F0EC] px-2.5 py-1 text-xs font-medium text-[#133A2E]">
                          <CalendarCheck2 className="h-3.5 w-3.5" />
                          Confirmed Visit: {app.visit_details.ist_label}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEFED] pt-3">
                      <span className="text-xs text-[#525D59]">
                        Owner: <strong>{prop.owner_display_name}</strong>
                      </span>
                      <Link to={`/tenant/applications/${app.application_id}`}>
                        <Button variant="secondary" size="sm">
                          Open Application &amp; Visits
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

