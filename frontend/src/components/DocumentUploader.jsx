import React, { useRef, useState } from 'react';
import { ExternalLink, FileText, Trash2, UploadCloud } from 'lucide-react';
import {
  deleteVerificationDocument,
  fetchProtectedDocumentBlobUrl,
  uploadVerificationDocument,
} from '../services/api';
import { Button } from './ui/Button';

export function DocumentUploader({
  verificationId,
  documents = [],
  documentTypeOptions = [],
  editable = true,
  onDocumentsChanged,
}) {
  const fileInputRef = useRef(null);
  const [selectedDocType, setSelectedDocType] = useState(
    documentTypeOptions[0]?.value || 'supporting_document',
  );
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setError('');

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      setError('Only PDF, JPEG, and PNG files are accepted.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('File exceeds the 5 MB upload limit.');
      return;
    }

    setUploading(true);
    try {
      await uploadVerificationDocument(verificationId, selectedDocType, file);
      await onDocumentsChanged?.();
    } catch (err) {
      setError(err.message || 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (documentId) => {
    setError('');
    setDeletingId(documentId);
    try {
      await deleteVerificationDocument(verificationId, documentId);
      await onDocumentsChanged?.();
    } catch (err) {
      setError(err.message || 'Could not remove document.');
    } finally {
      setDeletingId(null);
    }
  };

  const handlePreview = async (documentId) => {
    setError('');
    try {
      const blobUrl = await fetchProtectedDocumentBlobUrl(verificationId, documentId);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      setError(err.message || 'Could not open document preview.');
    }
  };

  const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-4">
      {editable && (
        <div className="rounded-xl border border-dashed border-[#B7C7BF] bg-[#FAF9F6] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="doc-type-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[#525D59]"
              >
                Document Category
              </label>
              <select
                id="doc-type-select"
                value={selectedDocType}
                onChange={(e) => setSelectedDocType(e.target.value)}
                disabled={uploading}
                className="mt-1.5 w-full rounded-lg border border-[#D4DDD8] bg-white px-3 py-2 text-sm text-[#1C2421] focus:border-[#133A2E] focus:outline-none"
              >
                {documentTypeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={handleFileChange}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <UploadCloud className="h-4 w-4" />
                {uploading ? 'Uploading...' : 'Select PDF / JPG / PNG'}
              </Button>
            </div>
          </div>

          <p className="mt-2.5 text-xs text-[#5D6965]">
            Files are stored in restricted private storage (max 5 MB, PDF/JPEG/PNG). Please mask
            full Aadhaar numbers before uploading.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      {documents.length > 0 ? (
        <ul className="divide-y divide-[#ECEFED] rounded-xl border border-[#E4E7E3] bg-white">
          {documents.map((doc) => (
            <li
              key={doc.document_id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E7F0EC] text-[#133A2E]">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#1C2421]">
                    {doc.original_filename}
                  </p>
                  <p className="text-xs text-[#5D6965]">
                    {doc.document_type.replace(/_/g, ' ')} • {formatBytes(doc.file_size)} • Private
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handlePreview(doc.document_id)}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  View
                </Button>
                {editable && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={deletingId === doc.document_id}
                    onClick={() => handleDelete(doc.document_id)}
                    className="text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deletingId === doc.document_id ? 'Removing...' : 'Remove'}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[#5D6965] italic">No supporting documents uploaded yet.</p>
      )}
    </div>
  );
}

