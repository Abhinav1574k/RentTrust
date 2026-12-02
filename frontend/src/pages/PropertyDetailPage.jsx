import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bath,
  BedDouble,
  Calendar,
  CalendarCheck2,
  CalendarX2,
  Check,
  CheckCircle2,
  FileText,
  Flag,
  Heart,
  Info,
  MapPin,
  Maximize2,
  MessageSquare,
  MessageSquareLock,
  Send,
  Sofa,
  UserCheck,
  Wind,
} from 'lucide-react';
import { ApplicationStatusBadge } from '../components/ApplicationStatusBadge';
import { PropertyMap } from '../components/PropertyMap';
import { ReportIssueModal } from '../components/ReportIssueModal';
import { TrustBadge } from '../components/TrustBadge';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
  addFavoriteProperty,
  cancelVisit,
  confirmVisitSlot,
  createOrGetConversation,
  fetchMyApplications,
  fetchMyFavoriteIds,
  fetchPublicPropertyDetail,
  removeFavoriteProperty,
  resolveBackendAssetUrl,
  submitApplication,
} from '../services/api';

export function PropertyDetailPage() {
  const { propertyId } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [property, setProperty] = useState(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);

  const [isFavorited, setIsFavorited] = useState(false);
  const [favBusy, setFavBusy] = useState(false);

  // Phase 6: Tenant application & visit scheduling state
  const [existingApp, setExistingApp] = useState(null);
  const [appLoading, setAppLoading] = useState(false);
  const [appMessage, setAppMessage] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [preferredWindow, setPreferredWindow] = useState('');
  const [appBusy, setAppBusy] = useState(false);
  const [appError, setAppError] = useState('');
  const [appFeedback, setAppFeedback] = useState('');
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const isTenant = isAuthenticated && user?.role === 'tenant';

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setNotFound(false);

    fetchPublicPropertyDetail(propertyId, controller.signal)
      .then((data) => {
        setProperty(data);
        setActiveImageIdx(0);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        if (err.status === 404) {
          setNotFound(true);
        } else {
          setError(err.message || 'Unable to load property details.');
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [propertyId]);

  useEffect(() => {
    if (!isTenant) {
      setIsFavorited(false);
      setExistingApp(null);
      return;
    }
    const controller = new AbortController();
    setAppLoading(true);
    Promise.all([
      fetchMyFavoriteIds(controller.signal).catch(() => null),
      fetchMyApplications({ propertyId }, controller.signal).catch(() => null),
    ])
      .then(([favRes, appRes]) => {
        if (favRes) {
          setIsFavorited((favRes.property_ids || []).includes(propertyId));
        }
        const items = appRes?.items || [];
        const activeOrLatest = items.find((item) => item.is_active) || items[0] || null;
        setExistingApp(activeOrLatest);
      })
      .finally(() => setAppLoading(false));
    return () => controller.abort();
  }, [isTenant, propertyId]);

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    setAppError('');
    setAppFeedback('');
    if (appMessage.trim().length < 10) {
      setAppError('Please write at least 10 characters introducing yourself and rental needs.');
      return;
    }
    setAppBusy(true);
    try {
      const created = await submitApplication({
        property_id: propertyId,
        application_message: appMessage.trim(),
        proposed_move_in_date: moveInDate || null,
        preferred_visit_slots: preferredWindow.trim() ? [preferredWindow.trim()] : [],
      });
      setExistingApp(created);
      setAppMessage('');
      setMoveInDate('');
      setPreferredWindow('');
      setAppFeedback('Your rental application has been sent to the property owner.');
    } catch (err) {
      setAppError(err.message || 'Could not submit application.');
    } finally {
      setAppBusy(false);
    }
  };

  const handleInlineConfirmSlot = async (slotId) => {
    if (!existingApp) return;
    setAppError('');
    setAppFeedback('');
    setAppBusy(true);
    try {
      const updated = await confirmVisitSlot(existingApp.application_id, { slot_id: slotId });
      setExistingApp(updated);
      setAppFeedback('Visit slot confirmed!');
    } catch (err) {
      setAppError(err.message || 'Unable to confirm visit slot.');
    } finally {
      setAppBusy(false);
    }
  };

  const handleInlineCancelVisit = async () => {
    if (!existingApp) return;
    setAppError('');
    setAppFeedback('');
    setAppBusy(true);
    try {
      const updated = await cancelVisit(existingApp.application_id, {});
      setExistingApp(updated);
      setAppFeedback('Confirmed visit cancelled. Your application record remains active.');
    } catch (err) {
      setAppError(err.message || 'Unable to cancel visit.');
    } finally {
      setAppBusy(false);
    }
  };

  const handleMessageOwner = async () => {
    if (!existingApp) return;
    setAppError('');
    setAppBusy(true);
    try {
      const conv = await createOrGetConversation({
        property_id: propertyId,
        application_id: existingApp.application_id,
      });
      navigate(`/tenant/messages?conversation=${conv.conversation_id}`);
    } catch (err) {
      setAppError(err.message || 'Could not open conversation with owner.');
    } finally {
      setAppBusy(false);
    }
  };

  const todayISO = new Date().toISOString().split('T')[0];

  const handleToggleFavorite = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (!isTenant || favBusy) return;

    setFavBusy(true);
    try {
      if (isFavorited) {
        await removeFavoriteProperty(propertyId);
        setIsFavorited(false);
      } else {
        await addFavoriteProperty(propertyId);
        setIsFavorited(true);
      }
    } finally {
      setFavBusy(false);
    }
  };

  const formatINR = (amount) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-14 text-center text-sm text-[#525D59]">
        Loading property details...
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <Card className="p-10 bg-[#FAF9F6]">
          <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold text-[#1C2421]">
            Property Listing Unavailable
          </h1>
          <p className="mt-2 text-sm text-[#525D59]">
            This property may have been unpublished, archived, or does not exist.
          </p>
          <Link to="/properties" className="mt-6 inline-block">
            <Button variant="primary">Browse Published Properties</Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <Card className="p-8 border-rose-200 bg-rose-50 text-rose-800">
          <AlertCircle className="mx-auto h-6 w-6 mb-2" />
          <p className="text-sm font-medium">{error || 'Could not load property.'}</p>
          <Link to="/properties" className="mt-4 inline-block text-sm font-semibold underline">
            Return to Explore
          </Link>
        </Card>
      </div>
    );
  }

  const images = property.images || [];
  const mainImageSrc = images[activeImageIdx]
    ? resolveBackendAssetUrl(images[activeImageIdx].url)
    : '/properties/prop-1.svg';

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <Link
          to="/properties"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#236B62] hover:text-[#133A2E]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Explore Properties
        </Link>

        {(!isAuthenticated || isTenant) && (
          <Button
            type="button"
            variant={isFavorited ? 'primary' : 'secondary'}
            size="sm"
            disabled={favBusy}
            onClick={handleToggleFavorite}
          >
            <Heart className={`h-4 w-4 ${isFavorited ? 'fill-current' : ''}`} />
            {isFavorited ? 'Saved to Favorites' : 'Save Property'}
          </Button>
        )}
      </div>

      {/* Image Gallery */}
      <div className="space-y-3">
        <div className="overflow-hidden rounded-2xl border border-[#E4E7E3] bg-[#EAEFE9] aspect-[16/9] max-h-[480px] w-full">
          <img
            src={mainImageSrc}
            alt={property.title}
            className="h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.src = '/properties/prop-1.svg';
            }}
          />
        </div>
        {images.length > 1 && (
          <div className="flex gap-3 overflow-x-auto pb-1">
            {images.map((img, idx) => (
              <button
                key={img.image_id}
                type="button"
                onClick={() => setActiveImageIdx(idx)}
                className={`h-18 w-28 shrink-0 overflow-hidden rounded-xl border-2 cursor-pointer ${
                  activeImageIdx === idx ? 'border-[#133A2E]' : 'border-transparent opacity-75 hover:opacity-100'
                }`}
              >
                <img
                  src={resolveBackendAssetUrl(img.url)}
                  alt={`${property.title} view ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content + Sidebar */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-6 space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="emerald" className="capitalize">
                  {property.property_type.replace(/_/g, ' ')}
                </Badge>
                <Badge tone="neutral">Direct Owner Listing</Badge>
              </div>
              <h1 className="mt-3 font-['Plus_Jakarta_Sans'] text-2xl font-bold text-[#1C2421] sm:text-3xl">
                {property.title}
              </h1>
              <p className="mt-1.5 flex items-center gap-1.5 text-sm text-[#525D59]">
                <MapPin className="h-4 w-4 text-[#236B62]" />
                {property.locality}, {property.city}, {property.state} – {property.postal_code}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 border-y border-[#ECEFED] py-4 sm:grid-cols-5 text-xs font-medium text-[#3D4743]">
              <div className="flex items-center gap-1.5">
                <BedDouble className="h-4 w-4 text-[#133A2E]" />
                <span>{property.bedrooms} Bedrooms</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Bath className="h-4 w-4 text-[#133A2E]" />
                <span>{property.bathrooms} Bathrooms</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Wind className="h-4 w-4 text-[#133A2E]" />
                <span>{property.balconies ?? 0} Balconies</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Maximize2 className="h-4 w-4 text-[#133A2E]" />
                <span>
                  {property.area} {property.area_unit === 'sq_m' ? 'sq.m' : 'sq.ft'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 capitalize">
                <Sofa className="h-4 w-4 text-[#133A2E]" />
                <span>{property.furnishing_status.replace(/_/g, ' ')}</span>
              </div>
            </div>

            <div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                About This Property
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#525D59]">
                {property.description}
              </p>
            </div>

            {property.amenities?.length > 0 && (
              <div>
                <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                  Amenities
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {property.amenities.map((amenity) => (
                    <span
                      key={amenity}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E7E3] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#2E3834]"
                    >
                      <Check className="h-3.5 w-3.5 text-[#236B62]" />
                      {amenity}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-[#ECEFED] pt-4 text-xs text-[#525D59] flex flex-wrap gap-x-6 gap-y-2">
              <span>
                <strong>Occupancy Suitability:</strong>{' '}
                {(property.preferred_tenant || ['any']).map((p) => p.replace(/_/g, ' ')).join(', ')}
              </span>
              {property.pets_allowed !== null && property.pets_allowed !== undefined && (
                <span>
                  <strong>Pets:</strong> {property.pets_allowed ? 'Allowed' : 'Not Allowed'}
                </span>
              )}
            </div>
          </Card>

          {/* Location Map */}
          {property.location_coordinates ? (
            <PropertyMap properties={[property]} heightClass="h-[320px]" singlePropertyMode />
          ) : (
            <Card className="p-5 bg-[#FAF9F6] flex items-start gap-2.5 text-xs text-[#525D59]">
              <Info className="h-4 w-4 shrink-0 text-[#236B62] mt-0.5" />
              <span>
                Exact map coordinates were not provided by the owner for this listing (
                {property.locality}, {property.city}).
              </span>
            </Card>
          )}
        </div>

        {/* Right Sidebar: Pricing, Genuine Verification & Connect */}
        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5D6965]">
                Monthly Rent
              </p>
              <p className="mt-1 font-['Plus_Jakarta_Sans'] text-3xl font-bold text-[#133A2E]">
                {formatINR(property.rent_amount)}
                <span className="text-sm font-medium text-[#5D6965]"> /month</span>
              </p>
            </div>

            <div className="space-y-2 border-t border-[#ECEFED] pt-3 text-xs text-[#525D59]">
              <div className="flex justify-between">
                <span>Security Deposit</span>
                <span className="font-semibold text-[#1C2421]">
                  {formatINR(property.security_deposit)}
                </span>
              </div>
              {property.maintenance_charges != null && (
                <div className="flex justify-between">
                  <span>Monthly Maintenance</span>
                  <span className="font-semibold text-[#1C2421]">
                    {formatINR(property.maintenance_charges)}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center pt-1">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#236B62]" />
                  Availability
                </span>
                <span className="font-semibold text-[#1C2421]">
                  {property.is_available_immediately
                    ? 'Immediate'
                    : property.availability_date || 'Flexible'}
                </span>
              </div>
            </div>
          </Card>

          {/* Separated Genuine Verification Status */}
          <Card className="p-6 space-y-4 bg-[#FAF9F6]">
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
              Verification Transparency
            </h2>
            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965] mb-1">
                  Listed By: {property.owner_display_name}
                </p>
                <div className="flex items-center gap-1.5 text-xs text-[#525D59] mb-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-[#236B62]" />
                  <span>Owner Identity Verification</span>
                </div>
                <TrustBadge status={property.owner_verification_status} showScopeNote />
              </div>

              <div className="border-t border-[#E4E7E3] pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965] mb-1.5">
                  Property-Level Verification
                </p>
                <TrustBadge status={property.property_verification_status} showScopeNote />
              </div>
            </div>
          </Card>

          {/* Phase 6: Functional Rental Application & Visit Request Card */}
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#133A2E]">
              <FileText className="h-5 w-5" />
              <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold">
                Apply &amp; Request a Visit
              </h2>
            </div>

            {appError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                {appError}
              </div>
            )}

            {appFeedback && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3 text-xs text-[#133A2E]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{appFeedback}</span>
              </div>
            )}

            {!isAuthenticated ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-[#525D59]">
                  Sign in with a Tenant account to submit a rental application and coordinate
                  property visits directly with the verified owner.
                </p>
                <Link to="/login" className="block">
                  <Button type="button" variant="primary" className="w-full">
                    Sign In as Tenant to Apply
                  </Button>
                </Link>
              </div>
            ) : !isTenant ? (
              <p className="text-xs leading-relaxed text-[#525D59]">
                Rental applications can only be submitted by Tenant accounts. You are currently
                signed in as a <span className="capitalize font-semibold">{user?.role}</span>.
              </p>
            ) : appLoading ? (
              <p className="text-xs text-[#525D59]">Checking your application status...</p>
            ) : existingApp && (existingApp.is_active || existingApp.status === 'completed') ? (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#525D59]">Application Status</span>
                  <ApplicationStatusBadge status={existingApp.status} />
                </div>

                {existingApp.status === 'visit_proposed' && (
                  <div className="rounded-xl border border-[#E6D5B4] bg-[#F6EFE1]/70 p-3 space-y-2.5">
                    <p className="text-xs font-semibold text-[#755117]">
                      Owner proposed visit slots (IST):
                    </p>
                    {(existingApp.visit_slots || [])
                      .filter((s) => s.status === 'proposed')
                      .map((slot) => (
                        <div
                          key={slot.slot_id}
                          className="rounded-lg border border-[#E6D5B4] bg-white p-2.5 space-y-2"
                        >
                          <p className="text-xs font-semibold text-[#1C2421]">{slot.ist_label}</p>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            className="w-full"
                            disabled={appBusy}
                            onClick={() => handleInlineConfirmSlot(slot.slot_id)}
                          >
                            <CalendarCheck2 className="h-3.5 w-3.5" />
                            Confirm Slot
                          </Button>
                        </div>
                      ))}
                  </div>
                )}

                {existingApp.status === 'visit_confirmed' && existingApp.visit_details?.ist_label && (
                  <div className="rounded-xl border border-[#B7D4C7] bg-[#E7F0EC] p-3 space-y-2">
                    <p className="text-xs font-semibold text-[#133A2E]">
                      Confirmed Visit: {existingApp.visit_details.ist_label}
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      disabled={appBusy}
                      onClick={handleInlineCancelVisit}
                    >
                      <CalendarX2 className="h-3.5 w-3.5" />
                      Cancel Visit
                    </Button>
                  </div>
                )}

                <Link to={`/tenant/applications/${existingApp.application_id}`} className="block">
                  <Button type="button" variant="secondary" className="w-full" size="sm">
                    Manage Application &amp; Visits
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>

                <Button
                  type="button"
                  variant="primary"
                  className="w-full"
                  size="sm"
                  disabled={appBusy}
                  onClick={handleMessageOwner}
                >
                  <MessageSquare className="h-4 w-4" />
                  Message Owner Directly
                </Button>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="space-y-3">
                {existingApp && ['declined', 'withdrawn'].includes(existingApp.status) && (
                  <div className="rounded-lg border border-[#DCE2DC] bg-[#FAF9F6] p-2.5 text-[11px] text-[#525D59] space-y-2">
                    <p>
                      Your earlier application was <strong>{existingApp.status}</strong>. You may
                      submit a new application below.
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-full"
                      disabled={appBusy}
                      onClick={handleMessageOwner}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Open Existing Conversation
                    </Button>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="apply-message"
                    className="block text-xs font-medium text-[#2E3834] mb-1"
                  >
                    Message to Owner *
                  </label>
                  <textarea
                    id="apply-message"
                    rows={3}
                    required
                    minLength={10}
                    maxLength={1500}
                    value={appMessage}
                    onChange={(e) => setAppMessage(e.target.value)}
                    placeholder="Share your occupation, household details, and why this home fits you..."
                    className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#1C2421] focus:border-[#133A2E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="apply-move-in"
                    className="block text-xs font-medium text-[#2E3834] mb-1"
                  >
                    Preferred Move-In Date (optional)
                  </label>
                  <input
                    id="apply-move-in"
                    type="date"
                    min={todayISO}
                    value={moveInDate}
                    onChange={(e) => setMoveInDate(e.target.value)}
                    className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#1C2421] focus:border-[#133A2E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="apply-visit-window"
                    className="block text-xs font-medium text-[#2E3834] mb-1"
                  >
                    Preferred Visit Availability (optional)
                  </label>
                  <input
                    id="apply-visit-window"
                    type="text"
                    maxLength={120}
                    value={preferredWindow}
                    onChange={(e) => setPreferredWindow(e.target.value)}
                    placeholder="e.g. Weekends 10 AM – 1 PM IST"
                    className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs text-[#1C2421] focus:border-[#133A2E] focus:bg-white focus:outline-none"
                  />
                </div>

                <Button type="submit" variant="primary" className="w-full" disabled={appBusy}>
                  <Send className="h-4 w-4" />
                  {appBusy ? 'Submitting...' : 'Submit Rental Application'}
                </Button>
              </form>
            )}

            <p className="border-t border-[#ECEFED] pt-3 text-[11px] text-[#6B7773] flex items-start gap-1.5">
              <MessageSquareLock className="h-3.5 w-3.5 shrink-0 text-[#236B62] mt-0.5" />
              Direct real-time messaging unlocks once you apply to this property. Private contact
              details remain protected inside RentTrust.
            </p>

            {isAuthenticated && (user?.role === 'tenant' || user?.role === 'owner') && (
              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7773] hover:text-rose-700 cursor-pointer pt-1"
              >
                <Flag className="h-3.5 w-3.5" />
                Report suspicious or misleading listing
              </button>
            )}
          </Card>
        </div>
      </div>

      <ReportIssueModal
        open={reportModalOpen}
        targetType="property"
        targetId={property.property_id}
        targetLabel={property.title}
        defaultCategory="suspicious_listing"
        onClose={() => setReportModalOpen(false)}
      />
    </div>
  );
}

