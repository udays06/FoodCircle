import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  PageContainer,
  Card,
  Badge,
  Button,
  Input,
  Select,
  SkeletonCard,
} from '../components/ui';
import { HeartIcon, ListIcon, MapIcon, MapPinIcon, ClockIcon, ShieldIcon } from '../components/ui/Icons';
import DeliveryMap from '../components/DeliveryMap';
import { useI18n } from '../context/I18nContext';
import { getDonationMedia } from '../utils/categoryMedia';
import { getFavouriteIds, toggleFavouriteId } from '../utils/favourites';
import { calculateFoodImpact } from '../utils/impactCalculator';
import * as catalogService from '../services/catalogService';

const PAGE_SIZE = 6;

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

export function DonationListingPage({ onNavigate }) {
  const { t } = useI18n();
  const [donations, setDonations] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [urgency, setUrgency] = useState('ALL');
  const [sortBy, setSortBy] = useState('expiry');
  const [viewMode, setViewMode] = useState('list');
  const [savedOnly, setSavedOnly] = useState(false);
  const [favourites, setFavourites] = useState(() => getFavouriteIds());
  const [userCoords, setUserCoords] = useState(null);
  const [locNotice, setLocNotice] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDonations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await catalogService.getPublicDonations({ category, urgency, search });
      setDonations(res?.donations || []);
    } catch (err) {
      setError(err.message || 'Failed to load surplus catalog.');
    } finally {
      setLoading(false);
    }
  }, [category, urgency, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      loadDonations();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadDonations]);

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setLocNotice('Geolocation is unavailable in this browser.');
      return;
    }
    setLocNotice('Requesting location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSortBy('distance');
        setLocNotice('Distances calculated from your current location (browser only).');
      },
      (err) => setLocNotice(`Location denied: ${err.message}`)
    );
  };

  const handleToggleFav = (id) => {
    setFavourites((prev) => toggleFavouriteId(id, prev));
  };

  const suggestions = useMemo(() => {
    const set = new Set();
    donations.forEach((d) => {
      if (d.category) set.add(d.category);
      if (d.pickupArea) set.add(d.pickupArea);
    });
    return Array.from(set).slice(0, 12);
  }, [donations]);

  const processed = useMemo(() => {
    let list = donations.map((d) => {
      const hasCoords = d.lat != null && d.lng != null;
      const computedDistance =
        userCoords && hasCoords
          ? haversineKm(userCoords.lat, userCoords.lng, d.lat, d.lng)
          : d.distanceKm ?? null;
      return { ...d, computedDistance };
    });

    if (savedOnly) {
      list = list.filter((d) => favourites.includes(d.id));
    }

    list.sort((a, b) => {
      if (sortBy === 'quantity') return b.quantity - a.quantity;
      if (sortBy === 'distance') {
        const da = a.computedDistance ?? 99999;
        const db = b.computedDistance ?? 99999;
        return da - db;
      }
      if (sortBy === 'recent') {
        return new Date(b.createdAt || b.preparedAt || 0) - new Date(a.createdAt || a.preparedAt || 0);
      }
      return (a.hoursRemaining ?? 9999) - (b.hoursRemaining ?? 9999);
    });

    return list;
  }, [donations, savedOnly, favourites, sortBy, userCoords]);

  const totalPages = Math.max(1, Math.ceil(processed.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = processed.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const mapCenterItem = processed.find((d) => d.lat != null && d.lng != null) || null;

  return (
    <PageContainer
      eyebrow="Surplus Marketplace"
      title="Available Food Surplus"
      subtitle="Search, sort, save favourites, and browse active surplus food batches published by partner kitchens."
      actions={
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button
            variant={savedOnly ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => {
              setSavedOnly((p) => !p);
              setPage(1);
            }}
          >
            <HeartIcon size={14} filled={savedOnly} /> {t('savedOnly')} ({favourites.length})
          </Button>
          <Button
            variant={viewMode === 'list' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('list')}
          >
            <ListIcon size={14} /> {t('listView')}
          </Button>
          <Button
            variant={viewMode === 'map' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setViewMode('map')}
          >
            <MapIcon size={14} /> {t('mapView')}
          </Button>
        </div>
      }
    >
      <Card style={{ marginBottom: '1.25rem' }}>
        <div className="grid-4">
          <div>
            <Input
              id="listing-search"
              label="Search"
              list="fc-search-suggestions"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Title, area, donor..."
            />
            <datalist id="fc-search-suggestions">
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          <Select
            id="listing-category"
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Categories' },
              { value: 'Cooked Meals', label: 'Cooked Meals' },
              { value: 'Bakery & Bread', label: 'Bakery & Bread' },
              { value: 'Fresh Produce', label: 'Fresh Produce' },
              { value: 'Dairy & Beverages', label: 'Dairy & Beverages' },
              { value: 'Packaged Dry Goods', label: 'Packaged Dry Goods' },
            ]}
          />
          <Select
            id="listing-urgency"
            label="Urgency"
            value={urgency}
            onChange={(e) => setUrgency(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Deadlines' },
              { value: 'CRITICAL', label: 'Critical (≤ 4h)' },
              { value: 'HIGH', label: 'High (≤ 12h)' },
              { value: 'MEDIUM', label: 'Medium (≤ 24h)' },
              { value: 'LOW', label: 'Low (> 24h)' },
            ]}
          />
          <Select
            id="listing-sort"
            label="Sort By"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            options={[
              { value: 'expiry', label: 'Expiring Soonest' },
              { value: 'quantity', label: 'Highest Quantity' },
              { value: 'distance', label: 'Nearest Distance' },
              { value: 'recent', label: 'Recently Posted' },
            ]}
          />
        </div>

        <div className="fc-toolbar" style={{ marginTop: '0.85rem', marginBottom: 0 }}>
          <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Showing <strong>{processed.length}</strong> batch(es){locNotice ? ` • ${locNotice}` : ''}
          </span>
          <Button variant="ghost" size="sm" onClick={handleUseLocation}>
            <MapPinIcon size={14} /> {t('useLocation')}
          </Button>
        </div>
      </Card>

      {error && (
        <div className="fc-alert fc-alert-error" style={{ marginBottom: '1rem' }}>
          <span>{error}</span>
          <Button variant="secondary" size="sm" onClick={loadDonations}>Retry</Button>
        </div>
      )}

      {loading ? (
        <div className="grid-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : processed.length === 0 ? (
        <Card title={savedOnly ? 'No Saved Batches Yet' : 'No Matching Surplus Batches'}>
          <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
            {savedOnly
              ? 'Tap the heart icon on any batch to bookmark it here for quick access.'
              : 'No active donations match your filters right now. Broaden your search or check back shortly.'}
          </p>
        </Card>
      ) : viewMode === 'map' ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <Card title="Approximate Pickup Area Map" subtitle="Precise street addresses remain protected until authorized pickup.">
            {mapCenterItem ? (
              <DeliveryMap
                pickup={{
                  lat: mapCenterItem.lat,
                  lng: mapCenterItem.lng,
                  name: mapCenterItem.donorName,
                  address: mapCenterItem.pickupArea,
                }}
                volunteerLocation={userCoords ? { ...userCoords, isSharing: true } : null}
                height="400px"
              />
            ) : (
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                Map coordinates are not publicly exposed on these listings to protect donor privacy. Use List View to browse approximate areas.
              </p>
            )}
          </Card>
        </div>
      ) : (
        <>
          <div className="grid-3">
            {pageItems.map((d) => {
              const media = getDonationMedia(d);
              const isSaved = favourites.includes(d.id);
              const est = calculateFoodImpact(d.quantity, d.unit);
              return (
                <Card
                  key={d.id}
                  interactive
                  title={d.title}
                  subtitle={`${d.donorName} • ${d.pickupArea}`}
                  badge={
                    <Badge tone={d.urgency === 'CRITICAL' ? 'terracotta' : 'mint'}>
                      {d.urgency}
                    </Badge>
                  }
                  footer={
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                      <span className="fc-step-icon-row">
                        <ShieldIcon size={14} /> {d.donorVerified ? 'Verified Donor' : 'Pending'}
                      </span>
                      <Button variant="secondary" size="sm" onClick={() => onNavigate('details', d.id)}>
                        {t('viewDetails')} →
                      </Button>
                    </div>
                  }
                >
                  <div className="fc-media-frame">
                    <img src={media.src} alt={d.title} loading="lazy" decoding="async" className="fc-media-img" />
                    <span className="fc-media-tag">{media.label}</span>
                    <button
                      type="button"
                      className={`fc-fav-btn ${isSaved ? 'is-saved' : ''}`}
                      onClick={() => handleToggleFav(d.id)}
                      aria-label={isSaved ? 'Remove from saved' : 'Save batch'}
                      title={isSaved ? 'Remove from saved' : 'Save batch'}
                    >
                      <HeartIcon size={16} filled={isSaved} />
                    </button>
                  </div>

                  <div style={{ display: 'grid', gap: '0.35rem', fontSize: '0.86rem' }}>
                    <div>
                      <strong>{d.quantity} {d.unit}</strong> • Est. ~{est.estimatedMeals} meals
                    </div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                      {d.category} • Dietary: {d.dietary}
                    </div>
                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                      <span className="fc-step-icon-row"><ClockIcon size={13} /> {d.hoursRemaining}h left</span>
                      {d.computedDistance != null && (
                        <span className="fc-step-icon-row"><MapPinIcon size={13} /> {d.computedDistance} km</span>
                      )}
                    </div>
                    {d.allergenInfo && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--color-saffron)' }}>
                        Allergens: {d.allergenInfo}
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="fc-pagination" role="navigation" aria-label="Pagination">
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Previous
              </Button>
              <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next →
              </Button>
            </div>
          )}
        </>
      )}
    </PageContainer>
  );
}

export default DonationListingPage;
