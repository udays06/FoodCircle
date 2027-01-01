import React, { useState, useEffect } from 'react';
import { PageContainer, Card, Badge, Button, SkeletonCard } from '../components/ui';
import {
  UploadIcon,
  ShieldIcon,
  MapPinIcon,
  QrIcon,
  CheckCircleIcon,
  ClockIcon,
  UsersIcon,
  LeafIcon,
  MailIcon,
  TruckIcon,
} from '../components/ui/Icons';
import ImpactCalculator from '../components/ImpactCalculator';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { getDonationMedia } from '../utils/categoryMedia';
import { calculateFoodImpact } from '../utils/impactCalculator';
import * as catalogService from '../services/catalogService';

export function LandingPage({ onNavigate }) {
  const { user } = useAuth();
  const { t } = useI18n();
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

  const handleDonateClick = () => {
    if (user?.role === 'DONOR') onNavigate('donor-dashboard');
    else onNavigate('signup');
  };

  const handleFindFoodClick = () => {
    if (user?.role === 'NGO') onNavigate('ngo-dashboard');
    else onNavigate('listings');
  };

  const featured = donations[0] || null;
  const categories = ['ALL', ...Array.from(new Set(donations.map((d) => d.category)))];
  const filteredDonations = donations.filter(
    (d) => selectedCategory === 'ALL' || d.category === selectedCategory
  );

  return (
    <PageContainer>
      {/* Editorial Hero with Authentic Photography */}
      <section className="hero-banner-accent" style={{ marginBottom: '2rem' }}>
        <div className="fc-hero-shell">
          <div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.85rem' }}>
              <Badge tone="forest">{t('heroBadge')}</Badge>
              <Badge tone="mint">QR-Verified Handoffs</Badge>
            </div>

            <h1 className="hero-title-lead" style={{ fontSize: 'clamp(2.1rem, 4vw, 3.1rem)', lineHeight: 1.12, margin: '0.25rem 0 1rem' }}>
              {t('heroTitle')}{' '}
              <span className="hero-title-highlight">{t('heroTitleHighlight')}</span>.
            </h1>

            <p className="hero-lead" style={{ fontSize: '1.02rem', maxWidth: '54ch', marginBottom: '1.5rem' }}>
              {t('heroSubtitle')}
            </p>

            <div className="hero-cta-pills">
              <Button size="lg" className="btn-pill" onClick={handleDonateClick}>
                {t('ctaDonate')}
              </Button>
              <Button variant="secondary" size="lg" className="btn-pill" onClick={handleFindFoodClick}>
                {t('ctaFindFood')}
              </Button>
              <Button variant="ghost" size="lg" className="btn-pill" onClick={() => onNavigate('leaderboard')}>
                {t('ctaLeaderboard')}
              </Button>
            </div>
          </div>

          <div className="fc-hero-visual">
            <img
              src="/images/hero-food-rescue.jpg"
              alt="Community kitchen volunteers packing fresh surplus meals into sealed food-grade containers"
              className="fc-hero-photo"
            />
            {featured && (
              <div className="fc-hero-caption">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    Live: {featured.title}
                  </div>
                  <div style={{ fontSize: '0.76rem', opacity: 0.88 }}>
                    {featured.quantity} {featured.unit} • {featured.pickupArea}
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => onNavigate('details', featured.id)}>
                  View →
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>

      {loadError && (
        <div className="fc-alert fc-alert-error" style={{ marginBottom: '1.5rem' }}>
          <span>{loadError}</span>
        </div>
      )}

      {/* Live Database Impact KPIs */}
      <section className="impact-kpi-bar" style={{ marginBottom: '3rem' }}>
        <div className="impact-kpi-card">
          <div className="fc-icon-chip"><LeafIcon size={18} /></div>
          <div className="impact-kpi-num">{overview ? overview.activeDonations : '—'}</div>
          <div className="impact-kpi-sub">{t('kpiActive')}</div>
          <div className="impact-kpi-detail">Open and non-expired right now</div>
        </div>

        <div className="impact-kpi-card">
          <div className="fc-icon-chip"><CheckCircleIcon size={18} /></div>
          <div className="impact-kpi-num">{overview ? overview.deliveredDonations : '—'}</div>
          <div className="impact-kpi-sub">{t('kpiDelivered')}</div>
          <div className="impact-kpi-detail">QR-confirmed handoffs</div>
        </div>

        <div className="impact-kpi-card">
          <div className="fc-icon-chip"><UsersIcon size={18} /></div>
          <div className="impact-kpi-num">{overview ? overview.verifiedNgos : '—'}</div>
          <div className="impact-kpi-sub">{t('kpiNgos')}</div>
          <div className="impact-kpi-detail">Approved by administrators</div>
        </div>

        <div className="impact-kpi-card">
          <div className="fc-icon-chip"><TruckIcon size={18} /></div>
          <div className="impact-kpi-num">{overview && overview.activeVolunteers != null ? overview.activeVolunteers : '—'}</div>
          <div className="impact-kpi-sub">{t('kpiVolunteers')}</div>
          <div className="impact-kpi-detail">Ready for local dispatch</div>
        </div>
      </section>

      {/* How It Works */}
      <section style={{ marginBottom: '3.25rem' }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <span className="page-eyebrow">Simple 4-Step Workflow</span>
          <h2 style={{ fontSize: '1.9rem' }}>{t('sectionHow')}</h2>
        </div>

        <div className="grid-4">
          {[
            {
              step: '01',
              Icon: UploadIcon,
              title: 'Publish Surplus',
              desc: 'Kitchens list food quantities, deadlines, allergens, photos, and a mandatory 4-point safety checklist.',
            },
            {
              step: '02',
              Icon: ShieldIcon,
              title: 'Explainable Matching',
              desc: 'Weighted scoring ranks verified NGOs by distance (30%), category (20%), quantity (20%), urgency (15%), and capacity (15%).',
            },
            {
              step: '03',
              Icon: MapPinIcon,
              title: 'Consent-Based GPS',
              desc: 'Volunteers claim tasks atomically and share live location only with explicit consent.',
            },
            {
              step: '04',
              Icon: QrIcon,
              title: 'Single-Use QR Handoff',
              desc: '256-bit pickup and delivery QR tokens verify every physical handover and stop location sharing on completion.',
            },
          ].map((item) => (
            <Card key={item.step} title={item.title} badge={<Badge tone="mint">Step {item.step}</Badge>}>
              <div className="fc-icon-chip"><item.Icon size={18} /></div>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                {item.desc}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* Live Surplus Feed Preview */}
      <section style={{ marginBottom: '3.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <span className="page-eyebrow">Live Marketplace</span>
            <h2 style={{ fontSize: '1.85rem' }}>{t('sectionFeatured')}</h2>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onNavigate('listings')}>
            {t('viewCatalog')} →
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
              No active surplus batches match this category right now.
            </p>
          </Card>
        ) : (
          <div className="grid-3">
            {filteredDonations.slice(0, 6).map((d) => {
              const media = getDonationMedia(d);
              const est = calculateFoodImpact(d.quantity, d.unit);
              return (
                <Card
                  key={d.id}
                  interactive
                  title={d.title}
                  subtitle={`${d.donorName} • ${d.pickupArea}`}
                  badge={<Badge tone={d.urgency === 'CRITICAL' ? 'terracotta' : 'mint'}>{d.urgency}</Badge>}
                  footer={
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                      <span className="fc-step-icon-row">
                        <ClockIcon size={14} /> {d.hoursRemaining}h left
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
                  </div>
                  <div style={{ fontSize: '0.88rem', display: 'grid', gap: '0.3rem' }}>
                    <div><strong>{d.quantity} {d.unit}</strong> (est. ~{est.estimatedMeals} meals)</div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                      {d.category} • Dietary: {d.dietary}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Verified NGO Partners */}
      <section style={{ marginBottom: '3.25rem' }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <span className="page-eyebrow">Community Network</span>
          <h2 style={{ fontSize: '1.85rem' }}>{t('sectionNgos')}</h2>
        </div>

        {loading ? (
          <div className="grid-3">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : ngos.length === 0 ? (
          <Card title="No Verified NGOs Listed Yet">
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Verified NGOs appear automatically once approved by a platform administrator.
            </p>
          </Card>
        ) : (
          <div className="grid-3">
            {ngos.slice(0, 6).map((ngo) => (
              <Card
                key={ngo.id}
                title={ngo.name}
                subtitle={ngo.serviceArea}
                badge={<Badge tone={ngo.isVerified ? 'forest' : 'neutral'}>{ngo.isVerified ? 'Verified' : 'Pending'}</Badge>}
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

      {/* Food Safety & Privacy */}
      <section style={{ marginBottom: '3.25rem' }}>
        <div style={{ marginBottom: '1rem' }}>
          <span className="page-eyebrow">Safety &amp; Trust</span>
          <h2 style={{ fontSize: '1.8rem' }}>{t('sectionSafety')}</h2>
        </div>
        <div className="grid-3">
          <Card title="Donor-Reported Safety Checklist">
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Every donation requires packaging, safe temperature, expiry window, and zero-spoilage confirmations before publishing.
            </p>
          </Card>
          <Card title="Privacy-First Location">
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Public listings show approximate areas only. Exact addresses and live GPS are restricted strictly to authorized handover parties.
            </p>
          </Card>
          <Card title="Safety Limitation Notice" badge={<Badge tone="terracotta">Important</Badge>}>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              {t('safetyReminder')}
            </p>
          </Card>
        </div>
      </section>

      {/* Authentic Partner Feedback Notice (No Fabricated Testimonials!) */}
      <section style={{ marginBottom: '3.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
          <div>
            <span className="page-eyebrow">Verified Records Only</span>
            <h2 style={{ fontSize: '1.8rem' }}>{t('sectionFeedback')}</h2>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onNavigate('leaderboard')}>
            View Donor Leaderboard →
          </Button>
        </div>

        <div className="grid-2">
          <Card title="Zero Fabricated Testimonials">
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              FoodCircle never publishes invented quotes or stock testimonials. Donors and NGOs submit verified 1–5 star ratings and feedback after each QR-confirmed delivery directly inside their dashboards.
            </p>
          </Card>
          <Card title="Top Active Contributors">
            {topDonors.length === 0 ? (
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                Rankings update automatically from real database records.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '0.6rem', fontSize: '0.88rem' }}>
                {topDonors.map((donor) => (
                  <div
                    key={donor.id || donor.donorName}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderBottom: '1px solid var(--border-color)',
                      paddingBottom: '0.45rem',
                    }}
                  >
                    <span><strong>#{donor.rank}</strong> {donor.donorName}</span>
                    <strong style={{ color: 'var(--color-forest)' }}>
                      {(Number(donor.totalQuantity) || 0).toLocaleString()} units
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </section>

      {/* Environmental Impact Calculator */}
      <section style={{ marginBottom: '3.25rem' }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <span className="page-eyebrow">Sustainability</span>
          <h2 style={{ fontSize: '1.8rem' }}>{t('sectionImpact')}</h2>
        </div>
        <ImpactCalculator initialQuantity={100} initialUnit="servings" />
      </section>

      {/* FAQ */}
      <section style={{ marginBottom: '3.25rem' }}>
        <div style={{ marginBottom: '1rem' }}>
          <span className="page-eyebrow">FAQ</span>
          <h2 style={{ fontSize: '1.75rem' }}>{t('sectionFaq')}</h2>
        </div>
        <div className="faq-accordion">
          {[
            {
              q: 'How does the transparent matching score work?',
              a: 'FoodCircle computes a deterministic score from Distance (30%), Food Category (20%), Quantity (20%), Urgency (15%), and NGO Capacity (15%). Matches always require explicit human confirmation.',
            },
            {
              q: 'How are pickups and deliveries verified?',
              a: 'Each accepted delivery generates two single-use 256-bit QR tokens: one for the Donor (pickup) and one for the NGO (final drop-off). Tokens are verified server-side and cannot be replayed.',
            },
            {
              q: 'How is volunteer GPS privacy protected?',
              a: 'Live GPS sharing is strictly opt-in, can be paused at any time, and automatically stops once delivery is confirmed.',
            },
            {
              q: 'Do images on listings certify food safety?',
              a: 'No. Uploaded donor photos are for visual reference only, and category fallback photos are clearly labeled as illustrative. Physical inspection at handover is mandatory.',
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

      {/* Contact & Partner Support */}
      <section style={{ marginBottom: '2rem' }}>
        <Card
          title={t('sectionContact')}
          subtitle="Onboarding help for restaurants, caterers, verified NGOs, and volunteer networks."
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
              <MailIcon size={18} />
              <span>Create an organization account to start coordinating, or report a food safety concern from any batch details page.</span>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <Button onClick={() => onNavigate('signup')}>Register Organization</Button>
              <Button variant="secondary" onClick={() => onNavigate('listings')}>Browse Surplus</Button>
            </div>
          </div>
        </Card>
      </section>
    </PageContainer>
  );
}

export default LandingPage;
