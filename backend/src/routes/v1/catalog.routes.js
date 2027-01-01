const express = require('express');
const { prisma } = require('../../config/database');
const { authenticate } = require('../../middleware/auth.middleware');
const { sendSuccess } = require('../../utils/response');
const AppError = require('../../utils/AppError');
const { calculateDistanceKm } = require('../../utils/geo');

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const router = express.Router();

function extractCityOrArea(address) {
  if (!address || typeof address !== 'string') return 'Location not provided';
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return parts.slice(-2).join(', ');
  }
  return parts[0] || 'Location not provided';
}

function getUrgencyMeta(expiresAt) {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  const hoursRemaining = Math.max(0, Number((diffMs / (1000 * 60 * 60)).toFixed(1)));
  const urgency =
    hoursRemaining <= 4
      ? 'CRITICAL'
      : hoursRemaining <= 12
      ? 'HIGH'
      : hoursRemaining <= 24
      ? 'MEDIUM'
      : 'LOW';
  return { urgency, hoursRemaining };
}

function parseDietaryFromRecord(donation) {
  const text = `${donation.title || ''} ${donation.description || ''}`.toLowerCase();
  if (text.includes('non-veg') || text.includes('non veg') || text.includes('chicken') || text.includes('mutton') || text.includes('fish') || text.includes('egg')) {
    return 'Non-Veg / Mixed';
  }
  if (text.includes('vegan')) return 'Vegan';
  if (text.includes('pure veg') || text.includes('pure-veg')) return 'Pure Veg';
  if (text.includes('vegetarian') || text.includes('veg ')) return 'Vegetarian';
  return 'Not specified';
}

function formatPublicDonation(d, viewerCoords = null) {
  const { urgency, hoursRemaining } = getUrgencyMeta(d.expiresAt);
  const rawDistance =
    viewerCoords &&
    d.latitude != null &&
    d.longitude != null
      ? calculateDistanceKm(viewerCoords.lat, viewerCoords.lng, d.latitude, d.longitude)
      : null;

  const isWeightUnit = ['kg', 'kgs', 'kilogram', 'kilograms'].includes(
    String(d.unit || '').trim().toLowerCase()
  );

  return {
    id: d.id,
    title: d.title,
    description: d.description || '',
    category: d.foodCategory,
    foodCategory: d.foodCategory,
    dietary: parseDietaryFromRecord(d),
    quantity: d.quantity,
    unit: d.unit,
    weightKg: isWeightUnit ? d.quantity : null,
    preparedAt: d.preparedAt,
    expiresAt: d.expiresAt,
    urgency,
    hoursRemaining,
    distanceKm: rawDistance != null ? Number(rawDistance.toFixed(1)) : null,
    pickupArea: extractCityOrArea(d.pickupAddress),
    donorName: d.donor?.organizationName || 'Verified Donor',
    donorType: d.donor?.businessType || 'Partner Organization',
    donorVerified: Boolean(d.donor?.isVerified),
    packagingInfo: d.packagingInfo || null,
    allergenInfo: d.allergenInfo || null,
    storageRequirements: d.storageRequirements || null,
    safetyWarnings: Array.isArray(d.safetyWarnings) ? d.safetyWarnings : [],
    imageUrl: d.imageUrl || null,
    status: d.status,
    createdAt: d.createdAt,
  };
}

// GET /api/v1/catalog/donations — public safe browse of active, non-expired surplus batches
router.get(
  '/donations',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const { category, urgency, search, lat, lng } = req.query;

    const viewerCoords =
      lat !== undefined && lng !== undefined && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
        ? { lat: Number(lat), lng: Number(lng) }
        : null;

    const donations = await prisma.donation.findMany({
      where: {
        status: { in: ['AVAILABLE', 'REQUESTED'] },
        expiresAt: { gt: now },
      },
      include: {
        donor: {
          select: {
            id: true,
            organizationName: true,
            businessType: true,
            isVerified: true,
          },
        },
      },
      orderBy: { expiresAt: 'asc' },
    });

    let formatted = donations.map((d) => formatPublicDonation(d, viewerCoords));

    if (category && category !== 'ALL') {
      const catNeedle = String(category).trim().toLowerCase();
      formatted = formatted.filter((d) => d.category.toLowerCase() === catNeedle);
    }

    if (urgency && urgency !== 'ALL') {
      formatted = formatted.filter((d) => d.urgency === String(urgency).toUpperCase());
    }

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      formatted = formatted.filter((d) =>
        `${d.title} ${d.description} ${d.pickupArea} ${d.donorName} ${d.category}`
          .toLowerCase()
          .includes(q)
      );
    }

    return sendSuccess(res, 200, 'Active surplus donations fetched', {
      count: formatted.length,
      donations: formatted,
    });
  })
);

// GET /api/v1/catalog/donations/:id — public details for a single donation batch
router.get(
  '/donations/:id',
  asyncHandler(async (req, res) => {
    const donation = await prisma.donation.findUnique({
      where: { id: req.params.id },
      include: {
        donor: {
          select: {
            id: true,
            organizationName: true,
            businessType: true,
            isVerified: true,
          },
        },
      },
    });

    if (!donation) {
      throw new AppError('Donation batch not found.', 404);
    }

    return sendSuccess(res, 200, 'Donation details fetched', {
      donation: formatPublicDonation(donation),
    });
  })
);

// GET /api/v1/catalog/ngos — public directory of verified NGOs (no private street addresses)
router.get(
  '/ngos',
  asyncHandler(async (req, res) => {
    const ngos = await prisma.nGOProfile.findMany({
      where: {
        isVerified: true,
        user: { isActive: true, isBlockedForever: false },
      },
      orderBy: { organizationName: 'asc' },
      select: {
        id: true,
        organizationName: true,
        serviceArea: true,
        capacity: true,
        preferredCategories: true,
        isVerified: true,
        verificationStatus: true,
      },
    });

    const formatted = ngos.map((n) => ({
      id: n.id,
      name: n.organizationName,
      serviceArea: n.serviceArea,
      capacity: n.capacity,
      preferredCategories: Array.isArray(n.preferredCategories)
        ? n.preferredCategories
        : [],
      isVerified: n.isVerified,
      verificationStatus: n.verificationStatus,
    }));

    return sendSuccess(res, 200, 'Verified NGOs fetched', {
      count: formatted.length,
      ngos: formatted,
    });
  })
);

// GET /api/v1/catalog/leaderboard — live donor leaderboard aggregated from database
router.get(
  '/leaderboard',
  asyncHandler(async (req, res) => {
    const { category } = req.query;
    const donors = await prisma.donorProfile.findMany({
      where: {
        user: { isActive: true, isBlockedForever: false },
      },
      include: {
        donations: {
          where: { status: { not: 'CANCELLED' } },
          select: {
            foodCategory: true,
            quantity: true,
            unit: true,
            status: true,
          },
        },
      },
    });

    const rows = donors
      .map((donor) => {
        const relevantDonations =
          category && category !== 'ALL'
            ? donor.donations.filter((d) => d.foodCategory === category)
            : donor.donations;

        if (category && category !== 'ALL' && relevantDonations.length === 0) {
          return null;
        }
        if (relevantDonations.length === 0) {
          return null;
        }

        const totalUnits = relevantDonations.reduce(
          (sum, d) => sum + (Number(d.quantity) || 0),
          0
        );
        const deliveredBatches = relevantDonations.filter(
          (d) => d.status === 'DELIVERED'
        ).length;
        const primaryCategory = relevantDonations[0]?.foodCategory || 'General';
        const area = extractCityOrArea(donor.address);

        return {
          id: donor.id,
          donorName: donor.organizationName,
          donorType: donor.businessType || 'Partner Donor',
          city: area,
          totalQuantity: totalUnits,
          totalBatches: relevantDonations.length,
          deliveredBatches,
          verified: Boolean(donor.isVerified),
          primaryCategory,
          badge:
            deliveredBatches >= 10
              ? 'Top Rescue Partner'
              : deliveredBatches >= 3
              ? 'Active Rescue Partner'
              : donor.isVerified
              ? 'Verified Donor'
              : 'Community Donor',
        };
      })
      .filter(Boolean)
      .sort(
        (a, b) =>
          b.deliveredBatches - a.deliveredBatches || b.totalQuantity - a.totalQuantity
      )
      .map((item, idx) => ({ ...item, rank: idx + 1 }));

    return sendSuccess(res, 200, 'Donor leaderboard fetched', {
      count: rows.length,
      leaderboard: rows,
    });
  })
);

// GET /api/v1/catalog/deliveries — AUTHENTICATED; returns only authorized deliveries
router.get(
  '/deliveries',
  authenticate,
  asyncHandler(async (req, res) => {
    let where = {};
    if (req.user.role === 'VOLUNTEER' && req.user.volunteerProfile?.id) {
      where = { volunteerId: req.user.volunteerProfile.id };
    } else if (req.user.role === 'NGO' && req.user.ngoProfile?.id) {
      where = { ngoId: req.user.ngoProfile.id };
    } else if (req.user.role === 'DONOR' && req.user.donorProfile?.id) {
      where = { donation: { donorId: req.user.donorProfile.id } };
    } else if (req.user.role !== 'ADMIN') {
      return sendSuccess(res, 200, 'Deliveries fetched', { count: 0, deliveries: [] });
    }

    const deliveries = await prisma.delivery.findMany({
      where,
      include: {
        donation: {
          include: {
            donor: { select: { userId: true, organizationName: true } },
          },
        },
        volunteer: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const ngoIds = [...new Set(deliveries.map((d) => d.ngoId))];
    const ngoRows = ngoIds.length
      ? await prisma.nGOProfile.findMany({
          where: { id: { in: ngoIds } },
          select: { id: true, organizationName: true },
        })
      : [];
    const ngoNameById = new Map(ngoRows.map((n) => [n.id, n.organizationName]));

    const formatted = deliveries.map((del) => ({
      id: del.id,
      title: del.donation?.title || 'Surplus Food Delivery',
      donorName: del.donation?.donor?.organizationName || 'Verified Donor',
      donorUserId: del.donation?.donor?.userId || null,
      ngoName: ngoNameById.get(del.ngoId) || 'Partner NGO',
      volunteerId: del.volunteerId || null,
      volunteerUserId: del.volunteer?.user?.id || null,
      volunteerName: del.volunteer?.user?.fullName || null,
      pickupAddress: del.pickupAddress,
      deliveryAddress: del.deliveryAddress,
      pickupLatitude: del.pickupLatitude,
      pickupLongitude: del.pickupLongitude,
      deliveryLatitude: del.deliveryLatitude,
      deliveryLongitude: del.deliveryLongitude,
      estimatedArrivalMinutes: del.estimatedArrivalMinutes,
      category: del.donation?.foodCategory || 'General',
      status: del.status,
      deliveredAt: del.deliveredAt ? new Date(del.deliveredAt).toISOString() : null,
      isLocationSharing: Boolean(del.isLocationSharing),
      lastVolunteerLat: del.lastVolunteerLat ?? null,
      lastVolunteerLng: del.lastVolunteerLng ?? null,
      lastLocationUpdatedAt: del.lastLocationUpdatedAt
        ? new Date(del.lastLocationUpdatedAt).toISOString()
        : null,
      createdAt: del.createdAt,
    }));

    return sendSuccess(res, 200, 'Deliveries fetched', {
      count: formatted.length,
      deliveries: formatted,
    });
  })
);

// GET /api/v1/catalog/deliveries/:deliveryId/location — AUTHENTICATED lightweight live GPS polling endpoint
router.get(
  '/deliveries/:deliveryId/location',
  authenticate,
  asyncHandler(async (req, res) => {
    const { deliveryId } = req.params;
    if (!UUID_RE.test(deliveryId)) {
      throw new AppError('Invalid delivery ID format.', 400);
    }

    const delivery = await prisma.delivery.findUnique({
      where: { id: deliveryId },
      select: {
        id: true,
        status: true,
        ngoId: true,
        volunteerId: true,
        isLocationSharing: true,
        lastVolunteerLat: true,
        lastVolunteerLng: true,
        lastLocationUpdatedAt: true,
        donation: { select: { donorId: true } },
        volunteer: {
          select: {
            user: { select: { fullName: true } },
          },
        },
      },
    });

    if (!delivery) {
      throw new AppError('Delivery not found.', 404);
    }

    const isAdmin = req.user.role === 'ADMIN';
    const isDonor = req.user.role === 'DONOR' && req.user.donorProfile?.id === delivery.donation?.donorId;
    const isNgo = req.user.role === 'NGO' && req.user.ngoProfile?.id === delivery.ngoId;
    const isVolunteer =
      req.user.role === 'VOLUNTEER' &&
      delivery.volunteerId &&
      req.user.volunteerProfile?.id === delivery.volunteerId;

    if (!isAdmin && !isDonor && !isNgo && !isVolunteer) {
      throw new AppError('You are not authorized to view live coordinates for this delivery.', 403);
    }

    return sendSuccess(res, 200, 'Delivery live location fetched', {
      deliveryId: delivery.id,
      status: delivery.status,
      isLocationSharing: Boolean(delivery.isLocationSharing),
      latitude: delivery.lastVolunteerLat ?? null,
      longitude: delivery.lastVolunteerLng ?? null,
      updatedAt: delivery.lastLocationUpdatedAt
        ? new Date(delivery.lastLocationUpdatedAt).toISOString()
        : null,
      volunteerName: delivery.volunteer?.user?.fullName || null,
    });
  })
);

// GET /api/v1/catalog/requests — AUTHENTICATED; returns only authorized requests
router.get(
  '/requests',
  authenticate,
  asyncHandler(async (req, res) => {
    let where = {};
    if (req.user.role === 'NGO' && req.user.ngoProfile?.id) {
      where = { ngoId: req.user.ngoProfile.id };
    } else if (req.user.role === 'DONOR' && req.user.donorProfile?.id) {
      where = { donation: { donorId: req.user.donorProfile.id } };
    } else if (req.user.role !== 'ADMIN') {
      return sendSuccess(res, 200, 'Requests fetched', { count: 0, requests: [] });
    }

    const requests = await prisma.donationRequest.findMany({
      where,
      include: {
        donation: { select: { id: true, title: true, quantity: true, unit: true } },
        ngo: { select: { organizationName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, 200, 'Donation requests fetched', {
      count: requests.length,
      requests,
    });
  })
);

// GET /api/v1/catalog/overview — public non-sensitive platform impact overview
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const [activeDonations, deliveredDonations, verifiedNgos, activeVolunteers] =
      await Promise.all([
        prisma.donation.count({
          where: { status: { in: ['AVAILABLE', 'REQUESTED'] }, expiresAt: { gt: now } },
        }),
        prisma.donation.count({ where: { status: 'DELIVERED' } }),
        prisma.nGOProfile.count({
          where: { isVerified: true, user: { isActive: true, isBlockedForever: false } },
        }),
        prisma.volunteerProfile.count({
          where: { isAvailable: true, user: { isActive: true, isBlockedForever: false } },
        }),
      ]);

    const isPostgres = String(process.env.DATABASE_URL || '').startsWith('postgres');
    return sendSuccess(res, 200, 'Platform overview fetched', {
      connected: true,
      engine: isPostgres ? 'PostgreSQL (Prisma)' : 'SQLite (Prisma)',
      counts: {
        activeDonations,
        deliveredDonations,
        verifiedNgos,
        activeVolunteers,
      },
    });
  })
);

module.exports = router;
