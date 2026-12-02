import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, ClipboardList, Eye } from 'lucide-react';
import { PropertyForm } from '../components/PropertyForm';
import { PropertyImageUploader } from '../components/PropertyImageUploader';
import { PropertyStatusBadge } from '../components/PropertyStatusBadge';
import { PropertyVerificationStatus } from '../components/PropertyVerificationStatus';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import {
  fetchPropertyDetail,
  fetchPropertyVerificationStatus,
  submitPropertyForPublication,
  updateProperty,
} from '../services/api';

export function EditPropertyPage() {
  const { propertyId } = useParams();
  const location = useLocation();

  const [property, setProperty] = useState(null);
  const [verificationBundle, setVerificationBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(
    location.state?.justCreated
      ? 'Draft created and linked to a property verification record. Upload photos and property evidence below.'
      : '',
  );

  const loadData = useCallback(async () => {
    const [propData, verBundle] = await Promise.all([
      fetchPropertyDetail(propertyId),
      fetchPropertyVerificationStatus(propertyId),
    ]);
    setProperty(propData);
    setVerificationBundle(verBundle);
  }, [propertyId]);

  useEffect(() => {
    setLoading(true);
    loadData()
      .catch((err) => setError(err.message || 'Could not load property listing.'))
      .finally(() => setLoading(false));
  }, [loadData]);

  const handleSave = async (payload) => {
    setError('');
    setFeedback('');
    setSaving(true);
    try {
      const updated = await updateProperty(propertyId, payload);
      setProperty(updated);
      const bundle = await fetchPropertyVerificationStatus(propertyId);
      setVerificationBundle(bundle);
      setFeedback('Property changes saved.');
    } catch (err) {
      setError(err.message || 'Could not update property.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    setError('');
    setFeedback('');
    setPublishing(true);
    try {
      const published = await submitPropertyForPublication(propertyId);
      setProperty(published);
      const bundle = await fetchPropertyVerificationStatus(propertyId);
      setVerificationBundle(bundle);
      setFeedback('Property listing is now published!');
    } catch (err) {
      setError(err.message || 'Publication blocked by verification policy.');
      await loadData();
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-[#525D59]">
        Loading property editor...
      </div>
    );
  }

  if (!property) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center">
        <p className="text-sm text-rose-700">{error || 'Property not found.'}</p>
        <Link to="/owner/properties" className="mt-4 inline-block text-sm font-semibold text-[#133A2E]">
          ← Back to My Properties
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/owner/properties"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#236B62] hover:text-[#133A2E]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to My Properties
      </Link>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421]">
              Edit Property Listing
            </h1>
            <PropertyStatusBadge status={property.listing_status} />
          </div>
          <p className="mt-1 text-sm text-[#525D59]">{property.title}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link to={`/owner/applications?property_id=${propertyId}`}>
            <Button variant="ghost" size="sm">
              <ClipboardList className="h-4 w-4 text-[#236B62]" />
              Property Applications
            </Button>
          </Link>
          <Link to={`/owner/properties/${propertyId}/preview`}>
            <Button variant="secondary" size="sm">
              <Eye className="h-4 w-4" />
              Owner Preview
            </Button>
          </Link>
        </div>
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

      <div className="mt-6">
        <PropertyForm
          initialData={property}
          onSave={handleSave}
          onPublish={handlePublish}
          saving={saving}
          publishing={publishing}
          submitLabel="Save Changes"
          showPublishButton={property.listing_status !== 'published'}
          extraChildren={
            <div className="space-y-6">
              <Card className="p-6 space-y-4">
                <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                  5. Property Photos
                </h2>
                <PropertyImageUploader
                  propertyId={propertyId}
                  images={property.images}
                  onImagesChanged={loadData}
                />
              </Card>

              <PropertyVerificationStatus
                propertyId={propertyId}
                ownerVerificationStatus={property.owner_verification_status}
                propertyVerificationStatus={property.property_verification_status}
                publicationEligibility={property.publication_eligibility}
                propertyVerification={verificationBundle?.property_verification}
                allowEvidenceSubmission
                onUpdated={loadData}
              />
            </div>
          }
        />
      </div>
    </div>
  );
}

