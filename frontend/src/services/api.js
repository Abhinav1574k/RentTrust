const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:8000/api' : '/api')
).replace(/\/+$/, '');

function extractErrorMessage(data, fallbackStatus) {
  if (!data) {
    return `Request failed with status ${fallbackStatus}`;
  }
  if (typeof data.detail === 'string') {
    return data.detail;
  }
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const first = data.detail[0];
    if (first?.msg) {
      return first.msg.replace(/^Value error,\s*/i, '');
    }
  }
  return data.message || `Request failed with status ${fallbackStatus}`;
}

async function apiRequest(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    const error = new Error(extractErrorMessage(data, response.status));
    error.status = response.status;
    throw error;
  }

  return data;
}

export async function fetchHealthStatus(signal) {
  return apiRequest('/health', { method: 'GET', signal });
}

export async function registerUser(payload) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function logoutUser() {
  return apiRequest('/auth/logout', {
    method: 'POST',
  });
}

export async function fetchCurrentUser(signal) {
  return apiRequest('/auth/me', {
    method: 'GET',
    signal,
  });
}

export async function updateUserProfile(payload) {
  return apiRequest('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function fetchEmailVerificationStatus(signal) {
  return apiRequest('/auth/email-verification-status', {
    method: 'GET',
    signal,
  });
}

// ---------------------------------------------------------------------------
// Phase 3: Verification & Review APIs
// ---------------------------------------------------------------------------

export async function initiateVerification() {
  return apiRequest('/verifications/initiate', { method: 'POST' });
}

export async function fetchMyVerification(signal) {
  return apiRequest('/verifications/me', { method: 'GET', signal });
}

export async function updateVerificationDraft(verificationId, payload) {
  return apiRequest(`/verifications/${verificationId}/draft`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function uploadVerificationDocument(verificationId, documentType, file) {
  const formData = new FormData();
  formData.append('document_type', documentType);
  formData.append('file', file);
  return apiRequest(`/verifications/${verificationId}/documents`, {
    method: 'POST',
    body: formData,
  });
}

export async function deleteVerificationDocument(verificationId, documentId) {
  return apiRequest(`/verifications/${verificationId}/documents/${documentId}`, {
    method: 'DELETE',
  });
}

export async function fetchProtectedDocumentBlobUrl(verificationId, documentId) {
  const response = await fetch(
    `${API_BASE_URL}/verifications/${verificationId}/documents/${documentId}/content`,
    {
      method: 'GET',
      credentials: 'include',
    },
  );
  if (!response.ok) {
    throw new Error('Unable to access document preview.');
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function submitVerification(verificationId, payload) {
  return apiRequest(`/verifications/${verificationId}/submit`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchVerificationNotifications(signal) {
  return apiRequest('/verifications/notifications', { method: 'GET', signal });
}

export async function createPropertyVerificationFoundation(payload) {
  return apiRequest('/verifications/property-foundation', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMyPropertyVerifications(signal) {
  return apiRequest('/verifications/property-foundation', { method: 'GET', signal });
}

export async function fetchAdminVerifications({ verificationType = '', status = '' } = {}, signal) {
  const params = new URLSearchParams();
  if (verificationType) params.set('verification_type', verificationType);
  if (status) params.set('status', status);
  const query = params.toString();
  return apiRequest(`/admin/verifications${query ? `?${query}` : ''}`, {
    method: 'GET',
    signal,
  });
}

export async function fetchAdminVerificationDetail(verificationId, signal) {
  return apiRequest(`/admin/verifications/${verificationId}`, {
    method: 'GET',
    signal,
  });
}

export async function submitAdminReviewDecision(verificationId, payload) {
  return apiRequest(`/admin/verifications/${verificationId}/review`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminPropertyVerifications(status = '', signal) {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest(`/admin/verifications/properties${query}`, { method: 'GET', signal });
}

export async function submitAdminPropertyReviewDecision(propertyVerificationId, payload) {
  return apiRequest(`/admin/verifications/properties/${propertyVerificationId}/review`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Phase 4: Property Listing Management APIs
// ---------------------------------------------------------------------------

export function resolveBackendAssetUrl(pathOrUrl) {
  if (!pathOrUrl) return '';
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  const baseOrigin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${baseOrigin}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

export async function createProperty(payload) {
  return apiRequest('/properties', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMyProperties(signal) {
  return apiRequest('/properties/my', { method: 'GET', signal });
}

export async function fetchPropertyDetail(propertyId, signal) {
  return apiRequest(`/properties/${propertyId}/manage`, { method: 'GET', signal });
}

export async function updateProperty(propertyId, payload) {
  return apiRequest(`/properties/${propertyId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function archiveProperty(propertyId) {
  return apiRequest(`/properties/${propertyId}`, { method: 'DELETE' });
}

export async function uploadPropertyImage(propertyId, file) {
  const formData = new FormData();
  formData.append('file', file);
  return apiRequest(`/properties/${propertyId}/images`, {
    method: 'POST',
    body: formData,
  });
}

export async function deletePropertyImage(propertyId, imageId) {
  return apiRequest(`/properties/${propertyId}/images/${imageId}`, {
    method: 'DELETE',
  });
}

export async function submitPropertyForPublication(propertyId) {
  return apiRequest(`/properties/${propertyId}/submit`, { method: 'POST' });
}

export async function deactivateProperty(propertyId) {
  return apiRequest(`/properties/${propertyId}/deactivate`, { method: 'POST' });
}

export async function reactivateProperty(propertyId) {
  return apiRequest(`/properties/${propertyId}/reactivate`, { method: 'POST' });
}

export async function fetchPropertyVerificationStatus(propertyId, signal) {
  return apiRequest(`/properties/${propertyId}/verification-status`, {
    method: 'GET',
    signal,
  });
}

export async function uploadPropertyVerificationEvidence(propertyId, documentType, file) {
  const formData = new FormData();
  formData.append('document_type', documentType);
  formData.append('file', file);
  return apiRequest(`/properties/${propertyId}/verification/evidence`, {
    method: 'POST',
    body: formData,
  });
}

export async function submitPropertyVerification(propertyId, payload) {
  return apiRequest(`/properties/${propertyId}/verification/submit`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Phase 5: Public Property Discovery & Tenant Favorites APIs
// ---------------------------------------------------------------------------

export async function discoverPublicProperties(filters = {}, signal) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.city) params.set('city', filters.city);
  if (filters.locality) params.set('locality', filters.locality);
  if (filters.property_type) params.set('property_type', filters.property_type);
  if (filters.min_rent !== '' && filters.min_rent !== undefined && filters.min_rent !== null) {
    params.set('min_rent', String(filters.min_rent));
  }
  if (filters.max_rent !== '' && filters.max_rent !== undefined && filters.max_rent !== null) {
    params.set('max_rent', String(filters.max_rent));
  }
  if (filters.bedrooms !== '' && filters.bedrooms !== undefined && filters.bedrooms !== null) {
    params.set('bedrooms', String(filters.bedrooms));
  }
  if (filters.min_bedrooms !== '' && filters.min_bedrooms !== undefined && filters.min_bedrooms !== null) {
    params.set('min_bedrooms', String(filters.min_bedrooms));
  }
  if (filters.furnishing_status) params.set('furnishing_status', filters.furnishing_status);
  if (filters.available_immediately) params.set('available_immediately', 'true');
  if (Array.isArray(filters.amenities)) {
    filters.amenities.forEach((a) => params.append('amenities', a));
  }
  if (filters.sort_by) params.set('sort_by', filters.sort_by);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.page_size) params.set('page_size', String(filters.page_size));

  const qs = params.toString();
  return apiRequest(`/properties${qs ? `?${qs}` : ''}`, { method: 'GET', signal });
}

export async function fetchPublicPropertyDetail(propertyId, signal) {
  return apiRequest(`/properties/${propertyId}`, { method: 'GET', signal });
}

export async function fetchPublicLocations(signal) {
  return apiRequest('/properties/locations', { method: 'GET', signal });
}

export async function fetchMyFavoriteIds(signal) {
  return apiRequest('/favorites/ids', { method: 'GET', signal });
}

export async function fetchMyFavorites(signal) {
  return apiRequest('/favorites', { method: 'GET', signal });
}

export async function addFavoriteProperty(propertyId) {
  return apiRequest(`/favorites/${propertyId}`, { method: 'POST' });
}

export async function removeFavoriteProperty(propertyId) {
  return apiRequest(`/favorites/${propertyId}`, { method: 'DELETE' });
}

// ---------------------------------------------------------------------------
// Phase 6: Rental Applications, Visit Scheduling & Notifications APIs
// ---------------------------------------------------------------------------

export async function submitApplication(payload) {
  return apiRequest('/applications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMyApplications({ status = '', propertyId = '' } = {}, signal) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (propertyId) params.set('property_id', propertyId);
  const qs = params.toString();
  return apiRequest(`/applications/my${qs ? `?${qs}` : ''}`, { method: 'GET', signal });
}

export async function fetchReceivedApplications({ propertyId = '', status = '' } = {}, signal) {
  const params = new URLSearchParams();
  if (propertyId) params.set('property_id', propertyId);
  if (status) params.set('status', status);
  const qs = params.toString();
  return apiRequest(`/applications/received${qs ? `?${qs}` : ''}`, { method: 'GET', signal });
}

export async function fetchApplicationDetail(applicationId, signal) {
  return apiRequest(`/applications/${applicationId}`, { method: 'GET', signal });
}

export async function markApplicationUnderReview(applicationId, payload = {}) {
  return apiRequest(`/applications/${applicationId}/review`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function declineApplication(applicationId, payload = {}) {
  return apiRequest(`/applications/${applicationId}/decline`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function withdrawApplication(applicationId, payload = {}) {
  return apiRequest(`/applications/${applicationId}/withdraw`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function proposeVisitSlots(applicationId, payload) {
  return apiRequest(`/applications/${applicationId}/visits/propose`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function confirmVisitSlot(applicationId, payload) {
  return apiRequest(`/applications/${applicationId}/visits/confirm`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function cancelVisit(applicationId, payload = {}) {
  return apiRequest(`/applications/${applicationId}/visits/cancel`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function completeVisit(applicationId, payload = {}) {
  return apiRequest(`/applications/${applicationId}/visits/complete`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchNotifications({ unreadOnly = false } = {}, signal) {
  const qs = unreadOnly ? '?unread_only=true' : '';
  return apiRequest(`/notifications${qs}`, { method: 'GET', signal });
}

export async function markNotificationRead(notificationId) {
  return apiRequest(`/notifications/${notificationId}/read`, { method: 'POST' });
}

export async function markAllNotificationsRead() {
  return apiRequest('/notifications/read-all', { method: 'POST' });
}

// ---------------------------------------------------------------------------
// Phase 7: Real-Time Direct Messaging & Conversations APIs
// ---------------------------------------------------------------------------

export function getMessagingWebSocketUrl() {
  const configuredWs = import.meta.env.VITE_WS_BASE_URL;
  const targetBase = (configuredWs || API_BASE_URL).replace(/\/+$/, '');
  if (targetBase.startsWith('/')) {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}${targetBase}/ws/messages`;
  }
  const wsBase = targetBase.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
  return `${wsBase}/ws/messages`;
}

export async function createOrGetConversation(payload) {
  return apiRequest('/conversations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchConversations(signal) {
  return apiRequest('/conversations', { method: 'GET', signal });
}

export async function fetchConversationDetail(conversationId, signal) {
  return apiRequest(`/conversations/${conversationId}`, { method: 'GET', signal });
}

export async function fetchConversationMessages(
  conversationId,
  { before = '', limit = 30 } = {},
  signal,
) {
  const params = new URLSearchParams();
  if (before) params.set('before', before);
  if (limit) params.set('limit', String(limit));
  const qs = params.toString();
  return apiRequest(`/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    signal,
  });
}

export async function sendConversationMessage(conversationId, payload) {
  return apiRequest(`/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function markConversationRead(conversationId) {
  return apiRequest(`/conversations/${conversationId}/read`, { method: 'POST' });
}

// ---------------------------------------------------------------------------
// Phase 8: Gemini AI Natural Language Search & Rental Assistant APIs
// ---------------------------------------------------------------------------

export async function aiSearchProperties(payload, signal) {
  return apiRequest('/ai/search', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function aiAssistantChat(payload, signal) {
  return apiRequest('/ai/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

// ---------------------------------------------------------------------------
// Phase 9: User Reporting & Admin Trust Management APIs
// ---------------------------------------------------------------------------

export async function submitUserReport(payload) {
  return apiRequest('/reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMyReports(signal) {
  return apiRequest('/reports/my', { method: 'GET', signal });
}

export async function fetchMyReportDetail(reportId, signal) {
  return apiRequest(`/reports/${reportId}`, { method: 'GET', signal });
}

export async function fetchAdminDashboard(signal) {
  return apiRequest('/admin/dashboard', { method: 'GET', signal });
}

export async function fetchAdminUsers(filters = {}, signal) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.role) params.set('role', filters.role);
  if (filters.account_status) params.set('account_status', filters.account_status);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.page_size) params.set('page_size', String(filters.page_size));
  const qs = params.toString();
  return apiRequest(`/admin/users${qs ? `?${qs}` : ''}`, { method: 'GET', signal });
}

export async function restrictAdminUser(userId, payload) {
  return apiRequest(`/admin/users/${userId}/restrict`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function reactivateAdminUser(userId, payload) {
  return apiRequest(`/admin/users/${userId}/reactivate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminVerificationOverview(filters = {}, signal) {
  const params = new URLSearchParams();
  if (filters.verification_type) params.set('verification_type', filters.verification_type);
  if (filters.status) params.set('status', filters.status);
  if (filters.q) params.set('q', filters.q);
  const qs = params.toString();
  return apiRequest(`/admin/verifications/overview${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    signal,
  });
}

export async function fetchAdminProperties(filters = {}, signal) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.listing_status) params.set('listing_status', filters.listing_status);
  if (filters.moderation_status) params.set('moderation_status', filters.moderation_status);
  if (filters.reported_only) params.set('reported_only', 'true');
  if (filters.page) params.set('page', String(filters.page));
  if (filters.page_size) params.set('page_size', String(filters.page_size));
  const qs = params.toString();
  return apiRequest(`/admin/properties${qs ? `?${qs}` : ''}`, { method: 'GET', signal });
}

export async function moderateAdminProperty(propertyId, payload) {
  return apiRequest(`/admin/properties/${propertyId}/moderate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminReports(filters = {}, signal) {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.status) params.set('status', filters.status);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.page_size) params.set('page_size', String(filters.page_size));
  const qs = params.toString();
  return apiRequest(`/admin/reports${qs ? `?${qs}` : ''}`, { method: 'GET', signal });
}

export async function updateAdminReport(reportId, payload) {
  return apiRequest(`/admin/reports/${reportId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminAuditLogs(filters = {}, signal) {
  const params = new URLSearchParams();
  if (filters.action_type) params.set('action_type', filters.action_type);
  if (filters.target_type) params.set('target_type', filters.target_type);
  if (filters.q) params.set('q', filters.q);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.page_size) params.set('page_size', String(filters.page_size));
  const qs = params.toString();
  return apiRequest(`/admin/audit-logs${qs ? `?${qs}` : ''}`, { method: 'GET', signal });
}

export async function fetchAdminNotifications(signal) {
  return apiRequest('/admin/notifications', { method: 'GET', signal });
}

export async function markAdminNotificationRead(notificationId) {
  return apiRequest(`/admin/notifications/${notificationId}/read`, { method: 'POST' });
}

export async function markAllAdminNotificationsRead() {
  return apiRequest('/admin/notifications/read-all', { method: 'POST' });
}

export { API_BASE_URL };
