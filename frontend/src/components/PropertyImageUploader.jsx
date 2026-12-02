import React, { useRef, useState } from 'react';
import { ImagePlus, Star, Trash2 } from 'lucide-react';
import {
  deletePropertyImage,
  resolveBackendAssetUrl,
  uploadPropertyImage,
} from '../services/api';
import { Button } from './ui/Button';

export function PropertyImageUploader({
  propertyId,
  images = [],
  maxImages = 8,
  onImagesChanged,
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [error, setError] = useState('');

  const handleSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setError('');

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setError('Only JPEG, PNG, and WebP property images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image exceeds the 5 MB size limit.');
      return;
    }

    setUploading(true);
    try {
      await uploadPropertyImage(propertyId, file);
      await onImagesChanged?.();
    } catch (err) {
      setError(err.message || 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async (imageId) => {
    setError('');
    setRemovingId(imageId);
    try {
      await deletePropertyImage(propertyId, imageId);
      await onImagesChanged?.();
    } catch (err) {
      setError(err.message || 'Could not remove image.');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#B7C7BF] bg-[#FAF9F6] p-4">
        <div>
          <p className="text-sm font-medium text-[#1C2421]">
            Property Photos ({images.length} / {maxImages})
          </p>
          <p className="text-xs text-[#5D6965]">
            Upload clear JPEG, PNG, or WebP photos (max 5 MB each). First photo is used as cover.
          </p>
        </div>

        <div>
          <input
            ref={inputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={handleSelect}
            className="hidden"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={uploading || images.length >= maxImages}
            onClick={() => inputRef.current?.click()}
          >
            <ImagePlus className="h-4 w-4" />
            {uploading ? 'Uploading Photo...' : 'Upload Photo'}
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img) => (
            <div
              key={img.image_id}
              className="group relative overflow-hidden rounded-xl border border-[#E4E7E3] bg-white"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#EAEFE9]">
                <img
                  src={resolveBackendAssetUrl(img.url)}
                  alt={img.original_filename}
                  className="h-full w-full object-cover"
                />
              </div>
              {img.is_primary && (
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#133A2E] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  <Star className="h-3 w-3 text-[#E6D5B4]" />
                  Cover
                </span>
              )}
              <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-[11px] text-[#525D59]">
                <span className="truncate">{img.original_filename}</span>
                <button
                  type="button"
                  disabled={removingId === img.image_id}
                  onClick={() => handleRemove(img.image_id)}
                  className="text-rose-700 hover:text-rose-900 cursor-pointer disabled:opacity-50"
                  aria-label="Remove image"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

