const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function request(endpoint, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || `Request failed (${response.status})`);
    error.statusCode = response.status;
    throw error;
  }
  return payload.data;
}

export function getPublicDonations(filters = {}) {
  const params = new URLSearchParams();
  if (filters.category && filters.category !== 'ALL') params.set('category', filters.category);
  if (filters.urgency && filters.urgency !== 'ALL') params.set('urgency', filters.urgency);
  if (filters.search && filters.search.trim()) params.set('search', filters.search.trim());
  const qs = params.toString();
  return request(`/catalog/donations${qs ? `?${qs}` : ''}`);
}

export function getPublicDonationById(donationId) {
  return request(`/catalog/donations/${encodeURIComponent(donationId)}`);
}

export function getVerifiedNgos() {
  return request('/catalog/ngos');
}

export function getLeaderboard(category = 'ALL') {
  const params = new URLSearchParams();
  if (category && category !== 'ALL') params.set('category', category);
  const qs = params.toString();
  return request(`/catalog/leaderboard${qs ? `?${qs}` : ''}`);
}

export function getPlatformOverview() {
  return request('/catalog/overview');
}

export function getImpactAnalytics() {
  return request('/analytics/impact');
}
