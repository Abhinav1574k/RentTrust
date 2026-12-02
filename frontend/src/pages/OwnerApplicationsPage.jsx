import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarCheck2,
  ClipboardList,
  MapPin,
} from 'lucide-react';
import { ApplicationStatusBadge, formatISTDateTime } from '../components/ApplicationStatusBadge';
import { TrustBadge } from '../components/TrustBadge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  fetchMyProperties,
  fetchReceivedApplications,
  resolveBackendAssetUrl,
} from '../services/api';

const OWNER_STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'submitted', label: 'New / Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'visit_proposed', label: 'Visit Proposed' },
  { value: 'visit_confirmed', label: 'Visit Confirmed' },
  { value: 'visit_cancelled', label: 'Visit Cancelled' },
  { value: 'completed', label: 'Completed' },
  { value: 'declined', label: 'Declined' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

export function OwnerApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialPropertyId = searchParams.get('property_id') || '';
  const initialStatus = searchParams.get('status') || '';

  const [propertyFilter, setPropertyFilter] = useState(initialPropertyId);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [ownerProperties, setOwnerProperties] = useState([]);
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

  useEffect(() => {
    const controller = new AbortController();
    fetchMyProperties(controller.signal)
      .then((res) => setOwnerProperties(res?.items || []))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const syncUrlParams = (propId, st) => {
    const next = new URLSearchParams();
    if (propId) next.set('property_id', propId);
    if (st) next.set('status', st);
    setSearchParams(next, { replace: true });
  };

  const loadReceived = useCallback(
    async (signal) => {
      setError('');
      const data = await fetchReceivedApplications(
        { propertyId: propertyFilter, status: statusFilter },
        signal,
      );
      setBundle(data);
    },
    [propertyFilter, statusFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    loadReceived(controller.signal)
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Unable to load received applications.');
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [loadReceived]);

  const handlePropertyChange = (val) => {
    setPropertyFilter(val);
    syncUrlParams(val, statusFilter);
  };

  const handleStatusChange = (val) => {
    setStatusFilter(val);
    syncUrlParams(propertyFilter, val);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            Received Rental Applications
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Review tenant applications for your properties, propose visit slots, and manage visits.
          </p>
        </div>

        <Link to="/owner/properties">
          <Button variant="secondary">
            <Building2 className="h-4 w-4" />
            My Properties
          </Button>
        </Link>
      </div>

      {/* Stats Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Total Received', value: bundle.stats.total },
          { label: 'New / Submitted', value: bundle.stats.submitted },
          { label: 'Under Review', value: bundle.stats.under_review },
          { label: 'Visit Proposed', value: bundle.stats.visit_proposed },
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

      {/* Property Filter & Status Filter */}
      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {OWNER_STATUS_TABS.map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              onClick={() => handleStatusChange(tab.value)}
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

        <div className="min-w-[220px]">
          <label htmlFor="property-filter" className="sr-only">
            Filter by property
          </label>
          <select
            id="property-filter"
            value={propertyFilter}
            onChange={(e) => handlePropertyChange(e.target.value)}
            className="w-full rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-xs font-medium text-[#1C2421] focus:border-[#133A2E] focus:outline-none"
          >
            <option value="">All My Properties</option>
            {ownerProperties.map((prop) => (
              <option key={prop.property_id} value={prop.property_id}>
                {prop.title} ({prop.city})
              </option>
            ))}
          </select>
        </div>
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
            Loading incoming applications...
          </Card>
        ) : bundle.items.length === 0 ? (
          <Card className="p-10 text-center bg-[#FAF9F6]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F0EC] text-[#133A2E]">
              <ClipboardList className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
              No applications match these filters
            </h2>
            <p className="mt-1.5 text-sm text-[#525D59] max-w-md mx-auto">
              Applications submitted by tenants on your published properties will appear here.
            </p>
            {(propertyFilter || statusFilter) && (
              <Button
                variant="secondary"
                className="mt-5"
                onClick={() => {
                  setPropertyFilter('');
                  setStatusFilter('');
                  syncUrlParams('', '');
                }}
              >
                Clear Filters
              </Button>
            )}
          </Card>
        ) : (
          bundle.items.map((app) => {
            const prop = app.property_summary;
            const applicant = app.applicant_summary;
            const imgSrc = prop.primary_image_url
              ? resolveBackendAssetUrl(prop.primary_image_url)
              : '/properties/prop-1.svg';

            return (
              <Card key={app.application_id} className="overflow-hidden">
                <div className="grid sm:grid-cols-[180px_1fr]">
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
                          Applied {formatISTDateTime(app.created_at)} IST
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                            Applicant: {applicant.full_name}
                          </h2>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-[#525D59]">
                            <MapPin className="h-3.5 w-3.5 text-[#236B62]" />
                            For: <strong>{prop.title}</strong> ({prop.locality}, {prop.city})
                          </p>
                        </div>

                        <div className="shrink-0">
                          <TrustBadge status={applicant.verification_status} />
                        </div>
                      </div>

                      <p className="mt-2.5 text-xs text-[#454E4B] line-clamp-2">
                        {app.application_message}
                      </p>

                      {app.status === 'visit_confirmed' && app.visit_details?.ist_label && (
                        <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#E7F0EC] px-2.5 py-1 text-xs font-medium text-[#133A2E]">
                          <CalendarCheck2 className="h-3.5 w-3.5" />
                          Confirmed Visit: {app.visit_details.ist_label}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEFED] pt-3">
                      <span className="text-xs text-[#525D59]">
                        {app.proposed_move_in_date
                          ? `Target move-in: ${app.proposed_move_in_date}`
                          : 'Flexible move-in date'}
                      </span>
                      <Link to={`/owner/applications/${app.application_id}`}>
                        <Button variant="primary" size="sm">
                          Review &amp; Schedule Visit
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

