import React, { useState, useEffect, useCallback } from 'react';
import {
  PageContainer,
  Card,
  Badge,
  Button,
  Input,
  Select,
  SkeletonCard,
} from '../components/ui';
import * as catalogService from '../services/catalogService';

export function DonationListingPage({ onNavigate }) {
  const [donations, setDonations] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [urgency, setUrgency] = useState('ALL');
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
    const timer = setTimeout(loadDonations, 200);
    return () => clearTimeout(timer);
  }, [loadDonations]);

  return (
    <PageContainer
      eyebrow="Live Catalog"
      title="Available Food Surplus"
      subtitle="Browse active, non-expired surplus food batches published directly by partner kitchens and donors."
    >
      <Card style={{ marginBottom: '1.5rem' }}>
        <div className="grid-3">
          <Input
            id="listing-search"
            label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, area, or donor..."
          />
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
        </div>
      </Card>

      {error && (
        <div className="fc-alert fc-alert-error" style={{ marginBottom: '1rem' }}>
          ⚠ {error}
        </div>
      )}

      {loading ? (
        <div className="grid-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : donations.length === 0 ? (
        <Card title="No Matching Surplus Batches">
          <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
            No active donations match your filters right now. Check back shortly or broaden your search.
          </p>
        </Card>
      ) : (
        <div className="grid-3">
          {donations.map((d) => (
            <Card
              key={d.id}
              title={d.title}
              subtitle={`${d.donorName} • ${d.pickupArea}`}
              badge={
                <Badge tone={d.urgency === 'CRITICAL' ? 'terracotta' : 'mint'}>
                  {d.urgency} • {d.hoursRemaining}h
                </Badge>
              }
              footer={
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {d.donorVerified ? '✓ Verified Donor' : 'Pending Verification'}
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => onNavigate('details', d.id)}>
                    View Details →
                  </Button>
                </div>
              }
            >
              <div style={{ display: 'grid', gap: '0.45rem', fontSize: '0.88rem' }}>
                {d.imageUrl && (
                  <img
                    src={d.imageUrl}
                    alt={d.title}
                    loading="lazy"
                    decoding="async"
                    style={{
                      width: '100%',
                      height: '140px',
                      objectFit: 'cover',
                      borderRadius: 'var(--radius-sm)',
                      marginBottom: '0.25rem',
                    }}
                  />
                )}
                <div><strong>{d.quantity} {d.unit}</strong> • {d.category}</div>
                <div style={{ color: 'var(--text-secondary)' }}>Dietary: {d.dietary}</div>
                {d.storageRequirements && (
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                    Storage: {d.storageRequirements}
                  </div>
                )}
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                  Expires: {new Date(d.expiresAt).toLocaleString()}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </PageContainer>
  );
}

export default DonationListingPage;
