import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Info,
  Save,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { DocumentUploader } from '../components/DocumentUploader';
import { TrustBadge } from '../components/TrustBadge';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { VerificationTimeline } from '../components/VerificationTimeline';
import { useAuth } from '../context/AuthContext';
import {
  createPropertyVerificationFoundation,
  fetchMyPropertyVerifications,
  fetchMyVerification,
  initiateVerification,
  submitVerification,
  updateVerificationDraft,
} from '../services/api';

const OWNER_DOC_OPTIONS = [
  { value: 'owner_identity_masked', label: 'Owner Identity Evidence (Masked PDF/JPG/PNG)' },
  { value: 'ownership_or_authority_evidence', label: 'Ownership / Authority-to-Rent Document' },
  { value: 'utility_or_tax_bill', label: 'Property Tax Receipt / Utility Bill' },
];

const STEPS = [
  'Owner Profile',
  'Authority Context',
  'Evidence Upload',
  'Consent & Submit',
];

const DEFAULT_FORM = {
  full_name: '',
  phone_number: '',
  owner_capacity: 'individual_owner',
  correspondence_address: {
    line1: '',
    city: '',
    state: '',
    postal_code: '',
  },
  identity_evidence_type: 'passport_masked',
  identity_reference_last4: '',
  authority_evidence_type: 'title_deed_extract',
  properties_count_estimate: 1,
  authority_notes: '',
};

export function OwnerVerificationPage() {
  const { user, refreshUser } = useAuth();
  const [verification, setVerification] = useState(null);
  const [propertyRecords, setPropertyRecords] = useState([]);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [activeStep, setActiveStep] = useState(0);

  const [propForm, setPropForm] = useState({
    property_title: '',
    address_line1: '',
    city: '',
    state: '',
    postal_code: '',
    authority_basis: 'sole_owner',
    notes: '',
  });
  const [creatingProp, setCreatingProp] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const hydrateFromRecord = useCallback(
    (record) => {
      setVerification(record);
      const info = record?.submitted_information || {};
      setForm({
        ...DEFAULT_FORM,
        full_name: info.full_name || user?.full_name || '',
        phone_number: info.phone_number || user?.phone_number || '',
        owner_capacity: info.owner_capacity || 'individual_owner',
        correspondence_address: {
          ...DEFAULT_FORM.correspondence_address,
          ...(info.correspondence_address || {}),
        },
        identity_evidence_type: info.identity_evidence_type || 'passport_masked',
        identity_reference_last4: info.identity_reference_last4 || '',
        authority_evidence_type: info.authority_evidence_type || 'title_deed_extract',
        properties_count_estimate: info.properties_count_estimate || 1,
        authority_notes: info.authority_notes || '',
      });
      setConsentAccepted(Boolean(record?.consent_accepted));
    },
    [user],
  );

  const loadAll = useCallback(async () => {
    const [existing, propList] = await Promise.all([
      fetchMyVerification(),
      fetchMyPropertyVerifications(),
    ]);
    setPropertyRecords(propList || []);

    if (existing) {
      hydrateFromRecord(existing);
    } else {
      const initiated = await initiateVerification();
      hydrateFromRecord(initiated);
      await refreshUser();
    }
  }, [hydrateFromRecord, refreshUser]);

  useEffect(() => {
    setLoading(true);
    loadAll()
      .catch((err) => setError(err.message || 'Unable to load owner verification.'))
      .finally(() => setLoading(false));
  }, [loadAll]);

  const editableStatuses = ['draft', 'additional_information_required', 'rejected'];
  const isEditable = verification ? editableStatuses.includes(verification.status) : false;

  const buildPayload = () => ({
    ...form,
    properties_count_estimate: Number(form.properties_count_estimate) || 1,
    identity_reference_last4: form.identity_reference_last4.trim() || null,
    authority_notes: form.authority_notes.trim() || null,
  });

  const handleSaveDraft = async (silent = false) => {
    if (!verification || !isEditable || saving) return;
    setError('');
    if (!silent) setFeedback('');
    setSaving(true);
    try {
      const updated = await updateVerificationDraft(verification.verification_id, {
        submitted_information: buildPayload(),
        consent_accepted: consentAccepted,
      });
      hydrateFromRecord(updated);
      if (!silent) setFeedback('Owner verification draft saved.');
    } catch (err) {
      setError(err.message || 'Could not save draft.');
    } finally {
      setSaving(false);
    }
  };

  const handleNextStep = async () => {
    await handleSaveDraft(true);
    setActiveStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!verification || !isEditable || submitting) return;
    setError('');
    setFeedback('');

    if (!consentAccepted) {
      setError('Please confirm the declaration before submitting.');
      return;
    }
    if (!verification.documents || verification.documents.length === 0) {
      setError('Please upload at least one supporting identity or authority document.');
      return;
    }

    setSubmitting(true);
    try {
      const submitted = await submitVerification(verification.verification_id, {
        submitted_information: buildPayload(),
        consent_accepted: true,
      });
      hydrateFromRecord(submitted);
      await refreshUser();
      setFeedback('Owner verification submitted for review.');
    } catch (err) {
      setError(err.message || 'Could not submit owner verification.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePropertyFoundation = async (e) => {
    e.preventDefault();
    if (creatingProp) return;
    setError('');
    setCreatingProp(true);
    try {
      await createPropertyVerificationFoundation(propForm);
      setPropForm({
        property_title: '',
        address_line1: '',
        city: '',
        state: '',
        postal_code: '',
        authority_basis: 'sole_owner',
        notes: '',
      });
      const updated = await fetchMyPropertyVerifications();
      setPropertyRecords(updated || []);
      setFeedback('Property verification record prepared and linked to your owner profile.');
    } catch (err) {
      setError(err.message || 'Could not create property verification record.');
    } finally {
      setCreatingProp(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-[#525D59]">
        Loading property owner verification workflow...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/verification"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#236B62] hover:text-[#133A2E]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Verification Center
      </Link>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            Property Owner Verification
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Submit owner identity and authority-to-rent evidence. Property listings are verified
            separately per property.
          </p>
        </div>
        {verification && <TrustBadge status={verification.status} showScopeNote />}
      </div>

      {verification?.requested_additional_information && (
        <div className="mt-6 rounded-xl border border-[#E6D5B4] bg-[#F6EFE1]/85 p-4 text-sm text-[#755117]">
          <p className="font-semibold">Reviewer Requested Additional Information</p>
          <p className="mt-1">{verification.requested_additional_information}</p>
        </div>
      )}

      {verification?.rejection_reason && (
        <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p className="font-semibold">Submission Rejected</p>
          <p className="mt-1">{verification.rejection_reason}</p>
        </div>
      )}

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

      {isEditable ? (
        <div className="mt-8 space-y-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STEPS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setActiveStep(idx)}
                className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  activeStep === idx
                    ? 'border-[#133A2E] bg-[#133A2E] text-white'
                    : 'border-[#DCE2DC] bg-white text-[#454E4B] hover:bg-[#FAF9F6]'
                }`}
              >
                <span className="block text-[10px] font-semibold uppercase tracking-wider opacity-80">
                  Step {idx + 1}
                </span>
                <span className="text-xs font-semibold">{label}</span>
              </button>
            ))}
          </div>

          <Card className="p-6 sm:p-8">
            <form onSubmit={handleSubmit} className="space-y-6">
              {activeStep === 0 && (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-[#2E3834]">Full Name</label>
                      <input
                        type="text"
                        required
                        value={form.full_name}
                        onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#2E3834]">Phone Number</label>
                      <input
                        type="tel"
                        required
                        value={form.phone_number}
                        onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-[#2E3834]">
                        Capacity / Authority Role
                      </label>
                      <select
                        value={form.owner_capacity}
                        onChange={(e) => setForm({ ...form, owner_capacity: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                      >
                        <option value="individual_owner">Individual Property Owner</option>
                        <option value="co_owner">Co-Owner</option>
                        <option value="authorized_representative">
                          Authorized Representative / Caretaker
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="border-t border-[#ECEFED] pt-4">
                    <h3 className="text-sm font-semibold text-[#1C2421]">Correspondence Address</h3>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          required
                          placeholder="Address Line 1"
                          value={form.correspondence_address.line1}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              correspondence_address: {
                                ...form.correspondence_address,
                                line1: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        placeholder="City"
                        value={form.correspondence_address.city}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            correspondence_address: {
                              ...form.correspondence_address,
                              city: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        placeholder="State"
                        value={form.correspondence_address.state}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            correspondence_address: {
                              ...form.correspondence_address,
                              state: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Postal Code"
                        value={form.correspondence_address.postal_code}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            correspondence_address: {
                              ...form.correspondence_address,
                              postal_code: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeStep === 1 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Identity Evidence Type
                    </label>
                    <select
                      value={form.identity_evidence_type}
                      onChange={(e) => setForm({ ...form, identity_evidence_type: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    >
                      <option value="passport_masked">Passport (Masked)</option>
                      <option value="drivers_license_masked">Driver&apos;s License (Masked)</option>
                      <option value="voter_id_masked">Voter ID (Masked)</option>
                      <option value="pan_masked">PAN Card (Masked)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Identity Last 4 Characters <span className="text-xs text-[#6B7773]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="e.g. 92K1"
                      value={form.identity_reference_last4}
                      onChange={(e) =>
                        setForm({ ...form, identity_reference_last4: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Ownership / Authority Evidence Type
                    </label>
                    <select
                      value={form.authority_evidence_type}
                      onChange={(e) =>
                        setForm({ ...form, authority_evidence_type: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    >
                      <option value="title_deed_extract">Title Deed / Sale Deed Extract</option>
                      <option value="property_tax_receipt">Municipal Property Tax Receipt</option>
                      <option value="utility_bill_owner_name">Utility Bill in Owner&apos;s Name</option>
                      <option value="owner_authorization_letter">
                        Signed Owner Authorization Letter
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Estimated Properties to List
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={form.properties_count_estimate}
                      onChange={(e) =>
                        setForm({ ...form, properties_count_estimate: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Authority / Ownership Context Notes
                    </label>
                    <textarea
                      rows={3}
                      value={form.authority_notes}
                      onChange={(e) => setForm({ ...form, authority_notes: e.target.value })}
                      placeholder="Briefly describe your authority to rent (e.g., sole owner on property tax bill, co-owner with consent)."
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {activeStep === 2 && (
                <div className="space-y-4">
                  <div className="flex items-start gap-2 rounded-xl border border-[#E4E7E3] bg-[#FAF9F6] p-3.5 text-xs text-[#525D59]">
                    <Info className="h-4 w-4 shrink-0 text-[#236B62] mt-0.5" />
                    <span>
                      A single uploaded document helps establish supporting evidence but does not
                      conclusively prove legal title. Each individual property listing also
                      requires property-level verification before public publication.
                    </span>
                  </div>

                  <DocumentUploader
                    verificationId={verification.verification_id}
                    documents={verification.documents}
                    documentTypeOptions={OWNER_DOC_OPTIONS}
                    editable={isEditable}
                    onDocumentsChanged={loadAll}
                  />
                </div>
              )}

              {activeStep === 3 && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#DCE2DC] bg-[#FAF9F6] p-4 text-xs text-[#525D59] space-y-1.5">
                    <p>
                      <strong>Owner:</strong> {form.full_name} ({form.owner_capacity.replace(/_/g, ' ')})
                    </p>
                    <p>
                      <strong>Authority Evidence:</strong>{' '}
                      {form.authority_evidence_type.replace(/_/g, ' ')}
                    </p>
                    <p>
                      <strong>Documents Uploaded:</strong> {verification.documents?.length || 0}
                    </p>
                  </div>

                  <label className="flex items-start gap-3 rounded-xl border border-[#D4DDD8] bg-white p-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-[#133A2E] text-[#133A2E]"
                    />
                    <span className="text-xs leading-relaxed text-[#3D4743]">
                      I declare that I am the rightful owner or duly authorized representative for
                      the evidence submitted, and I understand that Owner Verification is distinct
                      from individual Property Listing Verification.
                    </span>
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFED] pt-5">
                <div className="flex gap-2">
                  {activeStep > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setActiveStep((s) => s - 1)}
                    >
                      Previous
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => handleSaveDraft(false)}
                  >
                    <Save className="h-4 w-4" />
                    {saving ? 'Saving...' : 'Save Draft'}
                  </Button>
                </div>

                {activeStep < STEPS.length - 1 ? (
                  <Button type="button" onClick={handleNextStep}>
                    Save &amp; Continue
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button type="submit" disabled={submitting}>
                    <Send className="h-4 w-4" />
                    {submitting
                      ? 'Submitting...'
                      : verification.version > 0
                        ? 'Resubmit Owner Verification'
                        : 'Submit Owner Verification'}
                  </Button>
                )}
              </div>
            </form>
          </Card>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <Card className="p-6 lg:col-span-2 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#133A2E]" />
                <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
                  Submitted Owner Verification
                </h2>
              </div>
              <Badge tone="neutral">Version {verification.version}</Badge>
            </div>
            <DocumentUploader
              verificationId={verification.verification_id}
              documents={verification.documents}
              editable={false}
            />
          </Card>
          <Card className="p-6">
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
              Review Timeline
            </h2>
            <div className="mt-4">
              <VerificationTimeline verification={verification} />
            </div>
          </Card>
        </div>
      )}

      {/* Property Verification Pre-Registration */}
      <Card className="mt-10 p-6 sm:p-8 bg-[#FAF9F6]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#133A2E]" />
            <h2 className="font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
              Property-Specific Verification Records
            </h2>
          </div>
          <Badge tone="teal">Separate from Owner Approval</Badge>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#525D59]">
          Owner approval does not automatically verify individual properties. You can pre-register
          property verification records here or submit evidence directly from your property editor
          before publishing a listing.
        </p>

        <form onSubmit={handleCreatePropertyFoundation} className="mt-5 grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            required
            placeholder="Property Title (e.g. Indiranagar 2BHK)"
            value={propForm.property_title}
            onChange={(e) => setPropForm({ ...propForm, property_title: e.target.value })}
            className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm sm:col-span-2"
          />
          <select
            value={propForm.authority_basis}
            onChange={(e) => setPropForm({ ...propForm, authority_basis: e.target.value })}
            className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm"
          >
            <option value="sole_owner">Sole Owner</option>
            <option value="co_owner">Co-Owner</option>
            <option value="power_of_attorney">Power of Attorney</option>
            <option value="authorized_manager">Authorized Manager</option>
          </select>
          <input
            type="text"
            required
            placeholder="Street Address"
            value={propForm.address_line1}
            onChange={(e) => setPropForm({ ...propForm, address_line1: e.target.value })}
            className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm sm:col-span-3"
          />
          <input
            type="text"
            required
            placeholder="City"
            value={propForm.city}
            onChange={(e) => setPropForm({ ...propForm, city: e.target.value })}
            className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="State"
            value={propForm.state}
            onChange={(e) => setPropForm({ ...propForm, state: e.target.value })}
            className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Postal Code"
            value={propForm.postal_code}
            onChange={(e) => setPropForm({ ...propForm, postal_code: e.target.value })}
            className="rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm"
          />
          <div className="sm:col-span-3">
            <Button type="submit" variant="secondary" size="sm" disabled={creatingProp}>
              {creatingProp ? 'Saving Foundation Record...' : 'Prepare Property Verification Record'}
            </Button>
          </div>
        </form>

        {propertyRecords.length > 0 && (
          <div className="mt-5 space-y-2">
            <p className="text-xs font-semibold text-[#1C2421]">
              Prepared Property Records ({propertyRecords.length})
            </p>
            {propertyRecords.map((rec) => (
              <div
                key={rec.property_verification_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E7E3] bg-white px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#1C2421]">
                    {rec.property_details?.property_title}
                  </p>
                  <p className="text-[#525D59]">
                    {rec.property_details?.city}, {rec.property_details?.state} •{' '}
                    {rec.authority_claim?.authority_basis?.replace(/_/g, ' ')}
                  </p>
                </div>
                <TrustBadge status={rec.status} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

