import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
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
  fetchMyVerification,
  initiateVerification,
  submitVerification,
  updateVerificationDraft,
} from '../services/api';

const TENANT_DOC_OPTIONS = [
  { value: 'identity_evidence_masked', label: 'Masked Identity Document (PDF/JPG/PNG)' },
  { value: 'address_proof', label: 'Current Address / Utility Bill' },
  { value: 'employment_or_student_proof', label: 'Employment / Student ID Letter' },
];

const STEPS = [
  'Personal & Address',
  'Rental Context',
  'Evidence & Documents',
  'Consent & Submit',
];

const DEFAULT_FORM = {
  full_name: '',
  date_of_birth: '',
  phone_number: '',
  current_address: {
    line1: '',
    city: '',
    state: '',
    postal_code: '',
  },
  occupation_status: 'salaried',
  monthly_income_band: '50k_to_100k',
  intended_occupants: 1,
  preferred_move_in_window: 'Within 30 days',
  emergency_contact_name: '',
  emergency_contact_relation: '',
  identity_evidence_type: 'passport_masked',
  document_reference_last4: '',
};

export function TenantVerificationPage() {
  const { user, refreshUser } = useAuth();
  const [verification, setVerification] = useState(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [activeStep, setActiveStep] = useState(0);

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
        date_of_birth: info.date_of_birth || '',
        phone_number: info.phone_number || user?.phone_number || '',
        current_address: {
          ...DEFAULT_FORM.current_address,
          ...(info.current_address || {}),
        },
        occupation_status: info.occupation_status || 'salaried',
        monthly_income_band: info.monthly_income_band || '50k_to_100k',
        intended_occupants: info.intended_occupants || 1,
        preferred_move_in_window: info.preferred_move_in_window || 'Within 30 days',
        emergency_contact_name: info.emergency_contact_name || '',
        emergency_contact_relation: info.emergency_contact_relation || '',
        identity_evidence_type: info.identity_evidence_type || 'passport_masked',
        document_reference_last4: info.document_reference_last4 || '',
      });
      setConsentAccepted(Boolean(record?.consent_accepted));
    },
    [user],
  );

  const loadVerification = useCallback(async () => {
    const existing = await fetchMyVerification();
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
    loadVerification()
      .catch((err) => setError(err.message || 'Unable to initialize tenant verification.'))
      .finally(() => setLoading(false));
  }, [loadVerification]);

  const editableStatuses = ['draft', 'additional_information_required', 'rejected'];
  const isEditable = verification ? editableStatuses.includes(verification.status) : false;

  const buildPayload = () => ({
    ...form,
    date_of_birth: form.date_of_birth || null,
    intended_occupants: Number(form.intended_occupants) || 1,
    document_reference_last4: form.document_reference_last4.trim() || null,
  });

  const handleSaveDraft = async (silent = false) => {
    if (!verification || !isEditable || saving) return false;
    setError('');
    if (!silent) setFeedback('');
    setSaving(true);
    try {
      const updated = await updateVerificationDraft(verification.verification_id, {
        submitted_information: buildPayload(),
        consent_accepted: consentAccepted,
      });
      hydrateFromRecord(updated);
      if (!silent) setFeedback('Draft saved safely.');
      return true;
    } catch (err) {
      setError(err.message || 'Could not save draft.');
      return false;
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
      setError('Please confirm the consent and accuracy declaration before submitting.');
      return;
    }
    if (!verification.documents || verification.documents.length === 0) {
      setError('Please upload at least one supporting document in Step 3 before submitting.');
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
      setFeedback('Verification submitted! Our review team will evaluate your evidence.');
    } catch (err) {
      setError(err.message || 'Could not submit verification. Please check all required fields.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-[#525D59]">
        Loading tenant verification workflow...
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
            Tenant Digital Verification
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Complete your tenant onboarding profile and upload supporting evidence privately.
          </p>
        </div>
        {verification && <TrustBadge status={verification.status} showScopeNote />}
      </div>

      {/* Feedback & Errors */}
      {verification?.requested_additional_information && (
        <div className="mt-6 rounded-xl border border-[#E6D5B4] bg-[#F6EFE1]/85 p-4 text-sm text-[#755117]">
          <p className="font-semibold">Reviewer Requested Additional Information</p>
          <p className="mt-1">{verification.requested_additional_information}</p>
          <p className="mt-1.5 text-xs">Update the requested details or upload documents below, then resubmit.</p>
        </div>
      )}

      {verification?.rejection_reason && (
        <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p className="font-semibold">Submission Rejected</p>
          <p className="mt-1">{verification.rejection_reason}</p>
          <p className="mt-1.5 text-xs">You may update your submission and resubmit for review.</p>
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
          {/* Stepper */}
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
                <div className="space-y-5">
                  <div className="flex items-start gap-2 rounded-xl bg-[#FAF9F6] border border-[#E4E7E3] p-3.5 text-xs text-[#525D59]">
                    <Info className="h-4 w-4 shrink-0 text-[#236B62] mt-0.5" />
                    <span>
                      We minimize personal data collection. Do not enter full Aadhaar or government
                      ID numbers anywhere in address or profile fields.
                    </span>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-[#2E3834]">Full Name</label>
                      <input
                        type="text"
                        required
                        value={form.full_name}
                        onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#2E3834]">
                        Date of Birth <span className="text-xs text-[#6B7773]">(18+ check, optional)</span>
                      </label>
                      <input
                        type="date"
                        value={form.date_of_birth}
                        onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-[#2E3834]">Phone Number</label>
                      <input
                        type="tel"
                        required
                        placeholder="+91 98765 43210"
                        value={form.phone_number}
                        onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="border-t border-[#ECEFED] pt-4">
                    <h3 className="text-sm font-semibold text-[#1C2421]">Current Address</h3>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#525D59]">Street / Locality</label>
                        <input
                          type="text"
                          required
                          value={form.current_address.line1}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              current_address: { ...form.current_address, line1: e.target.value },
                            })
                          }
                          placeholder="Apartment, Street, Locality"
                          className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#525D59]">City</label>
                        <input
                          type="text"
                          required
                          value={form.current_address.city}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              current_address: { ...form.current_address, city: e.target.value },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#525D59]">State</label>
                        <input
                          type="text"
                          required
                          value={form.current_address.state}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              current_address: { ...form.current_address, state: e.target.value },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#525D59]">Postal Code</label>
                        <input
                          type="text"
                          required
                          value={form.current_address.postal_code}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              current_address: {
                                ...form.current_address,
                                postal_code: e.target.value,
                              },
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeStep === 1 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">Occupation Status</label>
                    <select
                      value={form.occupation_status}
                      onChange={(e) => setForm({ ...form, occupation_status: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    >
                      <option value="salaried">Salaried Professional</option>
                      <option value="self_employed">Self-Employed</option>
                      <option value="student">Student</option>
                      <option value="freelancer">Freelancer / Consultant</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Monthly Income Range
                    </label>
                    <select
                      value={form.monthly_income_band}
                      onChange={(e) => setForm({ ...form, monthly_income_band: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    >
                      <option value="under_25k">Under ₹25,000</option>
                      <option value="25k_to_50k">₹25,000 – ₹50,000</option>
                      <option value="50k_to_100k">₹50,000 – ₹1,00,000</option>
                      <option value="above_100k">Above ₹1,00,000</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Intended Occupants
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={form.intended_occupants}
                      onChange={(e) => setForm({ ...form, intended_occupants: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Preferred Move-in Window
                    </label>
                    <input
                      type="text"
                      value={form.preferred_move_in_window}
                      onChange={(e) =>
                        setForm({ ...form, preferred_move_in_window: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Emergency Contact Name
                    </label>
                    <input
                      type="text"
                      required
                      value={form.emergency_contact_name}
                      onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#2E3834]">
                      Emergency Contact Relation
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Parent, Sibling, Spouse..."
                      value={form.emergency_contact_relation}
                      onChange={(e) =>
                        setForm({ ...form, emergency_contact_relation: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {activeStep === 2 && (
                <div className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-[#2E3834]">
                        Identity Evidence Selection
                      </label>
                      <select
                        value={form.identity_evidence_type}
                        onChange={(e) =>
                          setForm({ ...form, identity_evidence_type: e.target.value })
                        }
                        className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                      >
                        <option value="passport_masked">Passport (Masked copy)</option>
                        <option value="drivers_license_masked">Driver&apos;s License (Masked)</option>
                        <option value="voter_id_masked">Voter ID (Masked)</option>
                        <option value="employer_or_student_id">Employer / University ID</option>
                        <option value="utility_bill_address_proof">Utility Bill Address Proof</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-[#2E3834]">
                        Last 4 Characters Only <span className="text-xs text-[#6B7773]">(Optional)</span>
                      </label>
                      <input
                        type="text"
                        maxLength={4}
                        placeholder="e.g. 4829"
                        value={form.document_reference_last4}
                        onChange={(e) =>
                          setForm({ ...form, document_reference_last4: e.target.value })
                        }
                        className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3.5 py-2.5 text-sm focus:border-[#133A2E] focus:outline-none"
                      />
                      <p className="mt-1 text-[11px] text-[#6B7773]">
                        Do not enter full Aadhaar or government ID numbers.
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[#1C2421] mb-2">
                      Supporting Documents
                    </h3>
                    <DocumentUploader
                      verificationId={verification.verification_id}
                      documents={verification.documents}
                      documentTypeOptions={TENANT_DOC_OPTIONS}
                      editable={isEditable}
                      onDocumentsChanged={loadVerification}
                    />
                  </div>
                </div>
              )}

              {activeStep === 3 && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-[#DCE2DC] bg-[#FAF9F6] p-4 text-sm space-y-2">
                    <h3 className="font-['Plus_Jakarta_Sans'] font-semibold text-[#1C2421]">
                      Submission Summary
                    </h3>
                    <p className="text-xs text-[#525D59]">
                      <strong>Applicant:</strong> {form.full_name} • {form.phone_number}
                    </p>
                    <p className="text-xs text-[#525D59]">
                      <strong>Address:</strong> {form.current_address.line1},{' '}
                      {form.current_address.city}, {form.current_address.state}{' '}
                      {form.current_address.postal_code}
                    </p>
                    <p className="text-xs text-[#525D59]">
                      <strong>Evidence Selected:</strong>{' '}
                      {form.identity_evidence_type.replace(/_/g, ' ')} •{' '}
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
                      I confirm that the information and supporting evidence submitted are accurate
                      to the best of my knowledge, and I consent to RentTrust reviewers evaluating
                      these private records for platform onboarding. I understand RentTrust review
                      does not constitute a government identity certification.
                    </span>
                  </label>
                </div>
              )}

              {/* Actions */}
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
                        ? 'Resubmit for Review'
                        : 'Submit for Review'}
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
                  Submitted Verification Record
                </h2>
              </div>
              <Badge tone="neutral">Version {verification.version}</Badge>
            </div>

            <div className="grid gap-3 rounded-xl bg-[#FAF9F6] border border-[#ECEFED] p-4 text-xs sm:grid-cols-2">
              <p>
                <span className="font-semibold text-[#1C2421]">Name:</span>{' '}
                {verification.submitted_information?.full_name}
              </p>
              <p>
                <span className="font-semibold text-[#1C2421]">Phone:</span>{' '}
                {verification.submitted_information?.phone_number}
              </p>
              <p>
                <span className="font-semibold text-[#1C2421]">Occupation:</span>{' '}
                {verification.submitted_information?.occupation_status?.replace(/_/g, ' ')}
              </p>
              <p>
                <span className="font-semibold text-[#1C2421]">Evidence Type:</span>{' '}
                {verification.submitted_information?.identity_evidence_type?.replace(/_/g, ' ')}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#1C2421] mb-2">
                Uploaded Private Evidence
              </h3>
              <DocumentUploader
                verificationId={verification.verification_id}
                documents={verification.documents}
                editable={false}
              />
            </div>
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
    </div>
  );
}

