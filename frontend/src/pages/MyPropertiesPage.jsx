import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Building2, CheckCircle2, PlusCircle } from 'lucide-react';
import { PropertyManagementCard } from '../components/PropertyManagementCard';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  archiveProperty,
  deactivateProperty,
  fetchMyProperties,
  reactivateProperty,
  submitPropertyForPublication,
} from '../services/api';

export function MyPropertiesPage() {
  const [data, setData] = useState({ stats: null, items: [] });
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadProperties = useCallback(async () => {
    setError('');
    const result = await fetchMyProperties();
    setData(result);
  }, []);

  useEffect(() => {
    setLoading(true);
    loadProperties()
      .catch((err) => setError(err.message || 'Could not load your properties.'))
      .finally(() => setLoading(false));
  }, [loadProperties]);

  const runAction = async (propertyId, fn, successMessage) => {
    setError('');
    setFeedback('');
    setBusyId(propertyId);
    try {
      await fn(propertyId);
      await loadProperties();
      setFeedback(successMessage);
    } catch (err) {
      setError(err.message || 'Action could not be completed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (propertyId) => {
    if (!window.confirm('Archive this listing? Archived listings are hidden from active management.')) {
      return;
    }
    await runAction(propertyId, archiveProperty, 'Listing archived.');
  };

  const filteredItems =
    statusFilter === 'all'
      ? data.items
      : data.items.filter((item) => item.listing_status === statusFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            My Properties
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Create drafts, upload photos, track property verification, and control listing
            publication.
          </p>
        </div>

        <Link to="/owner/properties/new">
          <Button variant="primary" size="lg">
            <PlusCircle className="h-4 w-4" />
            Add Property
          </Button>
        </Link>
      </div>

      {/* Stats Strip */}
      {data.stats && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Total', value: data.stats.total },
            { label: 'Drafts', value: data.stats.drafts },
            { label: 'Published', value: data.stats.published },
            { label: 'Inactive / Rented', value: data.stats.inactive_or_rented },
            { label: 'Property Verified', value: data.stats.property_verified },
          ].map((stat) => (
            <Card key={stat.label} className="p-4">
              <p className="text-xs font-medium text-[#5D6965]">{stat.label}</p>
              <p className="mt-1 font-['Plus_Jakarta_Sans'] text-2xl font-bold text-[#133A2E]">
                {stat.value}
              </p>
            </Card>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { value: 'all', label: 'All' },
          { value: 'draft', label: 'Drafts' },
          { value: 'published', label: 'Published' },
          { value: 'inactive', label: 'Inactive' },
          { value: 'rented', label: 'Rented' },
        ].map((tab) => (
          <button
            key={tab.value}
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
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3.5 text-sm text-[#133A2E]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {loading ? (
          <Card className="p-10 text-center text-sm text-[#525D59]">
            Loading your property listings...
          </Card>
        ) : filteredItems.length === 0 ? (
          <Card className="p-10 text-center bg-[#FAF9F6]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F0EC] text-[#133A2E]">
              <Building2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
              {data.items.length === 0
                ? 'No property listings yet'
                : 'No listings match this filter'}
            </h2>
            <p className="mt-1.5 text-sm text-[#525D59] max-w-md mx-auto">
              {data.items.length === 0
                ? 'Create your first rental listing draft, upload photos, and link your property verification evidence.'
                : 'Select another status filter or create a new property listing.'}
            </p>
            <Link to="/owner/properties/new" className="mt-5 inline-block">
              <Button variant="primary">
                <PlusCircle className="h-4 w-4" />
                Add Your First Property
              </Button>
            </Link>
          </Card>
        ) : (
          filteredItems.map((property) => (
            <PropertyManagementCard
              key={property.property_id}
              property={property}
              busyId={busyId}
              onPublish={(id) =>
                runAction(id, submitPropertyForPublication, 'Property published!')
              }
              onDeactivate={(id) => runAction(id, deactivateProperty, 'Listing deactivated.')}
              onReactivate={(id) => runAction(id, reactivateProperty, 'Listing reactivated!')}
              onArchive={handleArchive}
            />
          ))
        )}
      </div>
    </div>
  );
}

