import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Info,
  Send,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import {
  submitPropertyVerification,
  uploadPropertyVerificationEvidence,
} from '../services/api';
import { TrustBadge } from './TrustBadge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

export function PropertyVerificationStatus({
  propertyId,
  ownerVerificationStatus,
  propertyVerificationStatus,
  publicationEligibility,
  propertyVerification,
  onUpdated,
  allowEvidenceSubmission = false,
}) {
  const fileRef = useRef(null);
  const [docType, setDocType] = useState('property_ownership_evidence');
  const [authorityBasis, setAuthorityBasis] = useState(
    propertyVerification?.authority_claim?.authority_basis || 'sole_owner',
  );
  const [notes, setNotes] = useState(propertyVerification?.authority_claim?.notes || '');
  const [consent, setConsent] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const editableStates = ['draft', 'additional_information_required', 'rejected'];
  const canEditPropVer = editableStates.includes(propertyVerificationStatus);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setError('');
    setFeedback('');

    setUploading(true);
    try {
      await uploadPropertyVerificationEvidence(propertyId, docType, file);
      setFeedback('Private property verification document uploaded.');
      await onUpdated?.();
    } catch (err) {
      setError(err.message || 'Could not upload property verification evidence.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitEvidence = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setFeedback('');
    if (!consent) {
      setError('Please confirm the authority declaration before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      await submitPropertyVerification(propertyId, {
        authority_basis: authorityBasis,
        notes: notes.trim() || null,
        consent_accepted: true,
      });
      setFeedback('Property evidence submitted for RentTrust reviewer evaluation.');
      await onUpdated?.();
    } catch (err) {
      setError(err.message || 'Could not submit property verification.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="p-6 space-y-5 bg-[#FAF9F6]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421] flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#133A2E]" />
            Verification &amp; Publication Eligibility
          </h3>
          <p className="mt-1 text-xs text-[#525D59]">
            Owner identity and property verification are tracked independently.
          </p>
        </div>
      </div>

      {/* Distinct Statuses */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E4E7E3] bg-white p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965]">
            1. Owner Identity Status
          </p>
          <div className="mt-2">
            <TrustBadge status={ownerVerificationStatus} />
          </div>
          {ownerVerificationStatus !== 'approved' && (
            <Link
              to="/verification/owner"
              className="mt-2.5 inline-block text-xs font-semibold text-[#133A2E] hover:underline"
            >
              Manage Owner Verification →
            </Link>
          )}
        </div>

        <div className="rounded-xl border border-[#E4E7E3] bg-white p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D6965]">
            2. This Property&apos;s Verification
          </p>
          <div className="mt-2">
            <TrustBadge status={propertyVerificationStatus} />
          </div>
          <p className="mt-2 text-[11px] text-[#6B7773]">
            Evaluated separately per property listing.
          </p>
        </div>
      </div>

      {/* Publication Blockers */}
      {publicationEligibility && !publicationEligibility.eligible && (
        <div className="rounded-xl border border-[#E6D5B4] bg-[#F6EFE1]/80 p-3.5 text-xs text-[#755117]">
          <p className="font-semibold flex items-center gap-1.5">
            <Info className="h-4 w-4 shrink-0" />
            Publication Requirements Remaining
          </p>
          <ul className="mt-1.5 space-y-1 list-disc pl-4">
            {publicationEligibility.missing_requirements.map((req) => (
              <li key={req}>{req}</li>
            ))}
          </ul>
        </div>
      )}

      {publicationEligibility?.eligible && (
        <div className="rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3.5 text-xs text-[#133A2E] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>All publication verification and listing requirements are satisfied.</span>
        </div>
      )}

      {propertyVerification?.requested_additional_information && (
        <div className="rounded-xl border border-[#E6D5B4] bg-[#F6EFE1] p-3.5 text-xs text-[#755117]">
          <strong>Reviewer Requested Info:</strong>{' '}
          {propertyVerification.requested_additional_information}
        </div>
      )}

      {propertyVerification?.rejection_reason && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
          <strong>Property Verification Rejected:</strong> {propertyVerification.rejection_reason}
        </div>
      )}

      {/* Property-Specific Evidence Submission */}
      {allowEvidenceSubmission && propertyId && (
        <div className="border-t border-[#E4E7E3] pt-4 space-y-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[#1C2421]">
            Property Evidence Documents (Private Storage)
          </h4>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {feedback && (
            <div className="flex items-start gap-2 rounded-lg border border-[#C8DBD2] bg-[#E7F0EC] p-3 text-xs text-[#133A2E]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{feedback}</span>
            </div>
          )}

          {propertyVerification?.documents?.length > 0 && (
            <ul className="divide-y divide-[#ECEFED] rounded-xl border border-[#E4E7E3] bg-white">
              {propertyVerification.documents.map((doc) => (
                <li key={doc.document_id} className="flex items-center gap-2.5 px-3.5 py-2.5 text-xs">
                  <FileText className="h-4 w-4 text-[#133A2E]" />
                  <span className="font-medium text-[#1C2421] truncate">{doc.original_filename}</span>
                  <span className="text-[#6B7773]">({doc.document_type.replace(/_/g, ' ')})</span>
                </li>
              ))}
            </ul>
          )}

          {canEditPropVer && (
            <div className="space-y-3 rounded-xl border border-[#DCE2DC] bg-white p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-[#525D59]">Evidence Type</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs"
                  >
                    <option value="property_ownership_evidence">Title / Sale Deed Extract</option>
                    <option value="property_tax_receipt">Property Tax Receipt</option>
                    <option value="utility_bill_property">Recent Property Utility Bill</option>
                    <option value="owner_authorization_letter">Owner Authorization Letter</option>
                  </select>
                </div>
                <div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleUpload}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    <UploadCloud className="h-4 w-4" />
                    {uploading ? 'Uploading...' : 'Upload Evidence (PDF/JPG/PNG)'}
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 pt-2">
                <div>
                  <label className="block text-xs font-medium text-[#525D59]">Authority Basis</label>
                  <select
                    value={authorityBasis}
                    onChange={(e) => setAuthorityBasis(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs"
                  >
                    <option value="sole_owner">Sole Owner</option>
                    <option value="co_owner">Co-Owner</option>
                    <option value="power_of_attorney">Power of Attorney</option>
                    <option value="authorized_manager">Authorized Manager</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525D59]">
                    Notes for Reviewer (optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Tax receipt matches unit address"
                    className="mt-1 w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2 text-xs text-[#3D4743] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#133A2E]"
                />
                <span>
                  I confirm I hold legal authority to rent this property and consent to RentTrust
                  reviewing this private evidence.
                </span>
              </label>

              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={submitting}
                onClick={handleSubmitEvidence}
              >
                <Send className="h-3.5 w-3.5" />
                {submitting ? 'Submitting Evidence...' : 'Submit Property for Verification'}
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

