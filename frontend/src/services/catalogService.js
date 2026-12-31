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

function extractArea(address) {
  if (!address || typeof address !== 'string') return 'Location not provided';
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length >= 2 ? parts.slice(-2).join(', ') : parts[0] || 'Location not provided';
}

function normalizeDonation(d) {
  if (!d) return null;
  return {
    ...d,
    category: d.category || d.foodCategory || 'General',
    foodCategory: d.foodCategory || d.category || 'General',
    pickupArea: d.pickupArea || extractArea(d.pickupAddress),
    dietary: d.dietary || 'Not specified',
    donorName: d.donorName || d.donor?.organizationName || 'Verified Donor',
    donorType: d.donorType || d.donor?.businessType || 'Partner Organization',
    donorVerified: Boolean(d.donorVerified ?? d.donor?.isVerified),
    safetyWarnings: Array.isArray(d.safetyWarnings) ? d.safetyWarnings : [],
    hoursRemaining: Number.isFinite(Number(d.hoursRemaining)) ? Number(d.hoursRemaining) : 0,
    quantity: Number(d.quantity) || 0,
    unit: d.unit || 'units',
  };
}

function normalizeNgo(n) {
  if (!n) return null;
  return {
    ...n,
    name: n.name || n.organizationName || 'Partner NGO',
    serviceArea: n.serviceArea || 'Regional coverage',
    capacity: n.capacity ?? n.capacityKg ?? null,
    preferredCategories: Array.isArray(n.preferredCategories) ? n.preferredCategories : [],
    isVerified: Boolean(n.isVerified),
  };
}

function normalizeLeaderRow(row, idx) {
  const totalQuantity = Number(row.totalQuantity ?? row.totalServings ?? 0);
  const totalBatches = Number(row.totalBatches ?? 0);
  const deliveredBatches = Number(row.deliveredBatches ?? row.totalBatches ?? 0);
  return {
    ...row,
    id: row.id || `${row.donorName || 'donor'}-${idx}`,
    donorName: row.donorName || 'Partner Donor',
    donorType: row.donorType || 'Commercial Kitchen',
    city: row.city || 'Location not provided',
    totalQuantity,
    totalBatches,
    deliveredBatches,
    verified: Boolean(row.verified),
    primaryCategory: row.primaryCategory || 'General',
    badge: row.badge || (row.verified ? 'Verified Donor' : 'Community Donor'),
    rank: row.rank ?? idx + 1,
  };
}

export async function getPublicDonations(filters = {}) {
  const params = new URLSearchParams();
  if (filters.category && filters.category !== 'ALL') params.set('category', filters.category);
  if (filters.urgency && filters.urgency !== 'ALL') params.set('urgency', filters.urgency);
  if (filters.search && filters.search.trim()) params.set('search', filters.search.trim());
  const qs = params.toString();

  const res = await request(`/catalog/donations${qs ? `?${qs}` : ''}`);
  let donations = (res?.donations || []).map(normalizeDonation).filter(Boolean);

  // Client-side filter fallback for older backend deployments
  if (filters.category && filters.category !== 'ALL') {
    const catNeedle = filters.category.trim().toLowerCase();
    donations = donations.filter((d) => d.category.toLowerCase() === catNeedle);
  }
  if (filters.urgency && filters.urgency !== 'ALL') {
    const urgNeedle = filters.urgency.trim().toUpperCase();
    donations = donations.filter((d) => String(d.urgency || '').toUpperCase() === urgNeedle);
  }
  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    donations = donations.filter((d) =>
      `${d.title} ${d.description || ''} ${d.pickupArea} ${d.donorName} ${d.category}`
        .toLowerCase()
        .includes(q)
    );
  }

  return { count: donations.length, donations };
}

export async function getPublicDonationById(donationId) {
  try {
    const res = await request(`/catalog/donations/${encodeURIComponent(donationId)}`);
    return { donation: normalizeDonation(res?.donation) };
  } catch (err) {
    // Fallback for older backend deployments without GET /catalog/donations/:id
    if (err.statusCode === 404) {
      const list = await getPublicDonations();
      const found = list.donations.find((d) => d.id === donationId);
      if (found) return { donation: found };
    }
    throw err;
  }
}

export async function getVerifiedNgos() {
  const res = await request('/catalog/ngos');
  const ngos = (res?.ngos || []).map(normalizeNgo).filter(Boolean);
  return { count: ngos.length, ngos };
}

export async function getLeaderboard(category = 'ALL') {
  const params = new URLSearchParams();
  if (category && category !== 'ALL') params.set('category', category);
  const qs = params.toString();

  const res = await request(`/catalog/leaderboard${qs ? `?${qs}` : ''}`);
  const leaderboard = (res?.leaderboard || []).map(normalizeLeaderRow);
  return { count: leaderboard.length, leaderboard };
}

export async function getPlatformOverview() {
  const res = await request('/catalog/overview');
  const c = res?.counts || {};
  return {
    connected: Boolean(res?.connected),
    counts: {
      activeDonations: c.activeDonations ?? c.donations ?? 0,
      deliveredDonations: c.deliveredDonations ?? c.deliveries ?? 0,
      verifiedNgos: c.verifiedNgos ?? c.ngos ?? 0,
      activeVolunteers: c.activeVolunteers ?? null,
    },
  };
}

export function getImpactAnalytics() {
  return request('/analytics/impact');
}
