import React, { useState, useEffect } from 'react';
import { PageContainer, Card, Badge, Button, SkeletonCard } from '../components/ui';
import ImpactCalculator from '../components/ImpactCalculator';
import { useAuth } from '../context/AuthContext';
import * as catalogService from '../services/catalogService';

function getPrimaryAction(user) {
  if (!user) return { page: 'signup', label: 'Join FoodCircle' };
  if (user.role === 'DONOR') return { page: 'donor-dashboard', label: 'Open Donor Hub' };
  if (user.role === 'NGO') return { page: 'ngo-dashboard', label: 'Open NGO Portal' };
  if (user.role === 'VOLUNTEER') return { page: 'volunteer-dashboard', label: 'Open Dispatch' };
  return { page: 'admin-dashboard', label: 'Open Admin Panel' };
}

export function LandingPage({ onNavigate }) {
  const { user } = useAuth();
  const [donations, setDonations] = useState([]);
  const [ngos, setNgos] = useState([]);
  const [topDonors, setTopDonors] = useState([]);
  const [overview, setOverview] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [expandedFaq, setExpandedFaq] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');

    Promise.all([
      catalogService.getPublicDonations(),
      catalogService.getVerifiedNgos(),
      catalogService.getLeaderboard('ALL'),
      catalogService.getPlatformOverview(),
    ])
      .then(([donRes, ngoRes, lbRes, ovRes]) => {
        if (cancelled) return;
        setDonations(donRes?.donations || []);
        setNgos(ngoRes?.ngos || []);
        setTopDonors((lbRes?.leaderboard || []).slice(0, 3));
        setOverview(ovRes?.counts || null);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err.message || 'Unable to load live platform data right now.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const primaryAction = getPrimaryAction(user);
  const featured = donations[0] || null;
  const categories = ['ALL', ...Array.from(new Set(donations.map((d) => d.category)))];
  const filteredDonations = donations.filter(
    (d) => selectedCategory === 'ALL' || d.category === selectedCategory
  );

  return (
    <PageContainer>
      {/* Hero Section */}
      <section className="hero-banner-accent hero-dot-grid">
        <div className="hero-split-grid">
          <div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.5rem' }}>
              <Badge tone="forest">FoodCircle Platform</Badge>
              <Badge tone="mint">Verified NGO Network</Badge>
              <Badge tone="terracotta">QR-Verified Handoffs</Badge>
            </div>

            <h1 className="hero-title-lead" style={{ fontSize: '2.6rem', margin: '0.5rem 0 0.85rem' }}>
              Connecting surplus food with <span className="hero-title-highlight">those who need it</span>.
            </h1>

            <p className="hero-lead" style={{ fontSize: '1.02rem', maxWidth: '54ch', marginBottom: '1.25rem' }}>
              A real-time coordination network uniting kitchens, verified NGOs, and volunteers with explainable matching, explicit GPS consent, and single-use QR handover verification.
            </p>

            <div className="hero-cta-pills">
              <Button size="lg" className="btn-pill" onClick={() => onNavigate(primaryAction.page)}>
                {primaryAction.label}
              </Button>
              <Button variant="secondary" size="lg" className="btn-pill" onClick={() => onNavigate('listings')}>
                Browse Live Surplus
              </Button>
              <Button variant="ghost" size="lg" className="btn-pill" onClick={() => onNavigate('leaderboard')}>
                Donor Leaderboard
              </Button>
            </div>
          </div>

          {/* Live Featured Batch */}
          {loading ? (
            <Card title="Live Rescue Feed" subtitle="Loading active donations...">
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                Fetching real-time surplus availability from the database.
              </p>
            </Card>
          ) : featured ? (
            <Card
              title={featured.title}
              subtitle={featured.donorName}
              badge={
                <Badge tone={featured.urgency === 'CRITICAL' ? 'terracotta' : 'mint'}>
                  {featured.hoursRemaining}h left
                </Badge>
              }
              footer={
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    {featured.pickupArea}
                  </span>
                  <Button variant="secondary" size="sm" onClick={() => onNavigate('details', featured.id)}>
                    View Details →
                  </Button>
                </div>
              }
            >
              <div style={{ display: 'grid', gap: '0.5rem', fontSize: '0.88rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Quantity:</span>
                  <strong>{featured.quantity} {featured.unit}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Dietary:</span>
                  <strong>{featured.dietary}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Storage:</span>
                  <span style={{ color: 'var(--color-forest)', fontWeight: 600, textAlign: 'right' }}>
                    {featured.storageRequirements || 'See batch details'}
                  </span>
                </div>
              </div>
            </Card>
          ) : (
            <Card title="No Active Batches Right Now" subtitle="Live database status">
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                There are currently no unclaimed surplus batches waiting for pickup.
              </p>
              <Button variant="secondary" size="sm" onClick={() => onNavigate(user ? 'donor-dashboard' : 'signup')}>
                Publish a Food Batch
              </Button>
            </Card>
          )}
        </div>
      </section>

      {loadError && (
        <div className="fc-alert fc-alert-error" style={{ marginBottom: '1.5rem' }}>
          ⚠ {loadError}
        </div>
      )}

      {/* Real Database Impact KPIs */}
      <section className="impact-kpi-bar">
        <div className="impact-kpi-card">
          <div className="impact-kpi-num">{overview ? overview.activeDonations : '—'}</div>
          <div className="impact-kpi-sub">Active Batches</div>
          <div className="impact-kpi-detail">Open and non-expired right now</div>
        </div>

        <div className="impact-kpi-card">
          <div className="impact-kpi-num">{overview ? overview.deliveredDonations : '—'}</div>
          <div className="impact-kpi-sub">Verified Deliveries</div>
          <div className="impact-kpi-detail">Completed with QR confirmation</div>
        </div>

        <div className="impact-kpi-card">
          <div className="impact-kpi-num">{overview ? overview.verifiedNgos : '—'}</div>
          <div className="impact-kpi-sub">Verified NGOs</div>
          <div className="impact-kpi-detail">Approved by platform admins</div>
        </div>

        <div className="impact-kpi-card">
          <div className="impact-kpi-num">{overview && overview.activeVolunteers != null ? overview.activeVolunteers : '—'}</div>
          <div className="impact-kpi-sub">Available Volunteers</div>
          <div className="impact-kpi-detail">Ready for local dispatch</div>
        </div>
      </section>

      {/* How It Works */}
      <section style={{ marginBottom: '3rem' }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <span className="page-eyebrow">Workflow</span>
          <h2 style={{ fontSize: '1.85rem' }}>How FoodCircle Coordinates Rescue</h2>
        </div>

        <div className="grid-4">
          {[
            {
              step: '01',
              title: 'Publish Surplus',
              desc: 'Donors list quantities, expiry deadlines, allergens, storage needs, and a mandatory 4-point safety checklist.',
            },
            {
              step: '02',
              title: 'Explainable Matching',
              desc: 'Weighted scoring ranks NGOs by distance (30%), category (20%), quantity (20%), urgency (15%), and capacity (15%).',
            },
            {
              step: '03',
              title: 'Consent-Based GPS',
              desc: 'Volunteers claim tasks atomically and share live device location only with explicit consent.',
            },
            {
              step: '04',
              title: 'Single-Use QR Handoff',
              desc: '256-bit pickup and delivery QR tokens verify every physical handover and stop location sharing on completion.',
            },
          ].map((item) => (
            <Card key={item.step} title={item.title} badge={<Badge tone="mint">Step {item.step}</Badge>}>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                {item.desc}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* Live Surplus Feed Preview */}
      <section style={{ marginBottom: '3rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <span className="page-eyebrow">Live Network</span>
            <h2 style={{ fontSize: '1.75rem' }}>Available Surplus Batches</h2>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onNavigate('listings')}>
            View Full Catalog →
          </Button>
        </div>

        {categories.length > 1 && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            {categories.map((cat) => (
              <Button
                key={cat}
                size="sm"
                variant={selectedCategory === cat ? 'primary' : 'secondary'}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </Button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="grid-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : filteredDonations.length === 0 ? (
          <Card title="No Matching Surplus Batches">
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              No unclaimed surplus batches match the selected filter right now.
            </p>
          </Card>
        ) : (
          <div className="grid-3">
            {filteredDonations.slice(0, 6).map((d) => (
              <Card
                key={d.id}
                title={d.title}
                subtitle={`${d.donorName} • ${d.pickupArea}`}
                badge={<Badge tone={d.urgency === 'CRITICAL' ? 'terracotta' : 'mint'}>{d.urgency}</Badge>}
                footer={
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{d.hoursRemaining}h left</span>
                    <Button variant="secondary" size="sm" onClick={() => onNavigate('details', d.id)}>
                      Inspect →
                    </Button>
                  </div>
                }
              >
                <div style={{ fontSize: '0.88rem', display: 'grid', gap: '0.35rem' }}>
                  <div><strong>{d.quantity} {d.unit}</strong> • {d.category}</div>
                  <div style={{ color: 'var(--text-secondary)' }}>Dietary: {d.dietary}</div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Verified NGO Directory */}
      <section style={{ marginBottom: '3rem' }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <span className="page-eyebrow">Verified Recipients</span>
          <h2 style={{ fontSize: '1.75rem' }}>Active Partner NGOs</h2>
        </div>

        {loading ? (
          <Card><p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Loading verified organizations...</p></Card>
        ) : ngos.length === 0 ? (
          <Card title="No Verified NGOs Listed Yet">
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Verified NGOs will appear here once approved by a platform administrator.
            </p>
          </Card>
        ) : (
          <div className="grid-3">
            {ngos.slice(0, 6).map((ngo) => (
              <Card
                key={ngo.id}
                title={ngo.name}
                subtitle={ngo.serviceArea}
                badge={<Badge tone="forest">Verified</Badge>}
              >
                <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', display: 'grid', gap: '0.3rem' }}>
                  <div>Capacity: <strong>{ngo.capacity ? `${ngo.capacity} units` : 'Not specified'}</strong></div>
                  {ngo.preferredCategories?.length > 0 && (
                    <div>Focus: {ngo.preferredCategories.join(', ')}</div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Safety Disclaimer */}
      <section style={{ marginBottom: '3rem' }}>
        <div className="info-strip" style={{ display: 'flex', gap: '0.9rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <Badge tone="terracotta">Important Reminder</Badge>
          <div style={{ fontSize: '0.88rem', color: 'var(--text-primary)', flex: 1 }}>
            <strong>Platform tools organize donor-reported details and cannot certify food safety.</strong> Proper thermal handling, allergen checks, and physical inspection remain essential at every pickup and drop-off.
          </div>
        </div>
      </section>

      {/* Live Donor Leaderboard Preview */}
      <section style={{ marginBottom: '3rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <span className="page-eyebrow">Community Leaders</span>
            <h2 style={{ fontSize: '1.75rem' }}>Top Surplus Food Donors</h2>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onNavigate('leaderboard')}>
            View Full Leaderboard →
          </Button>
        </div>

        {topDonors.length === 0 ? (
          <Card>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Donor rankings appear automatically as kitchens publish and complete surplus deliveries.
            </p>
          </Card>
        ) : (
          <div className="grid-3">
            {topDonors.map((donor) => (
              <Card
                key={donor.id || donor.donorName}
                title={donor.donorName}
                subtitle={`${donor.donorType} • ${donor.city}`}
                badge={<Badge tone="mint">#{donor.rank} • {donor.badge}</Badge>}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.6rem', fontSize: '0.86rem' }}>
                  <span><strong style={{ color: 'var(--color-forest)' }}>{donor.deliveredBatches}</strong> delivered</span>
                  <span><strong>{(Number(donor.totalQuantity) || 0).toLocaleString()}</strong> total units</span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Interactive Food Waste & Environmental Impact Calculator */}
      <section style={{ marginBottom: '3rem' }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <span className="page-eyebrow">Environmental Impact</span>
          <h2 style={{ fontSize: '1.75rem' }}>Estimate Your Rescue Footprint</h2>
        </div>
        <ImpactCalculator initialQuantity={100} initialUnit="servings" />
      </section>

      {/* FAQ */}
      <section style={{ marginBottom: '2.5rem' }}>
        <div style={{ marginBottom: '1rem' }}>
          <span className="page-eyebrow">FAQ</span>
          <h2 style={{ fontSize: '1.65rem' }}>Common Questions</h2>
        </div>

        <div className="faq-accordion">
          {[
            {
              q: 'How does the transparent matching score work?',
              a: 'FoodCircle computes a deterministic score based on Distance (30%), Food Category (20%), Quantity (20%), Urgency (15%), and NGO Capacity (15%). Matches are never auto-accepted without explicit confirmation.',
            },
            {
              q: 'How are pickups and deliveries verified?',
              a: 'Each accepted delivery generates two single-use 256-bit QR tokens: one visible only to the Donor for pickup, and one visible only to the NGO for final delivery. Tokens are verified server-side and cannot be replayed.',
            },
            {
              q: 'How is volunteer location privacy handled?',
              a: 'Volunteers explicitly opt in before live device GPS coordinates are shared, can stop sharing at any time, and sharing automatically turns off once delivery is confirmed.',
            },
          ].map((item, idx) => {
            const isOpen = expandedFaq === idx;
            return (
              <div key={item.q} className="faq-row">
                <button
                  type="button"
                  className="faq-trigger"
                  onClick={() => setExpandedFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                >
                  <span>{item.q}</span>
                  <span style={{ fontSize: '1.1rem', color: 'var(--color-forest)', fontWeight: 700 }}>
                    {isOpen ? '−' : '+'}
                  </span>
                </button>
                {isOpen && <div className="faq-content">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </section>
    </PageContainer>
  );
}

export default LandingPage;
