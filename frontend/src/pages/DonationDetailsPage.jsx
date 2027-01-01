import React, { useState, useEffect } from 'react';
import { PageContainer, Card, Badge, Button, Input, Modal } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import * as catalogService from '../services/catalogService';
import * as donationService from '../services/donationService';

export function DonationDetailsPage({ donationId, onNavigate }) {
  const { user } = useAuth();
  const [donation, setDonation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Request allocation state (for NGOs)
  const [requestNotes, setRequestNotes] = useState('');
  const [requestQty, setRequestQty] = useState('');
  const [requesting, setRequesting] = useState(false);

  // Safety report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (!donationId) {
      setError('No donation ID specified.');
      setLoading(false);
      return () => {};
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    catalogService
      .getPublicDonationById(donationId)
      .then((res) => {
        if (!cancelled) {
          setDonation(res?.donation || null);
          setRequestQty(res?.donation?.quantity ? String(res.donation.quantity) : '');
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Donation batch not found.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [donationId]);

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (!donation) return;
    setRequesting(true);
    setError('');
    setFeedback('');
    try {
      await donationService.requestDonation(donation.id, {
        requestedQuantity: requestQty ? Number(requestQty) : undefined,
        notes: requestNotes.trim() || undefined,
      });
      setFeedback('Allocation request submitted to the donor.');
      setRequestNotes('');
    } catch (err) {
      setError(err.message || 'Unable to submit allocation request.');
    } finally {
      setRequesting(false);
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!donation || !reportReason.trim()) return;
    setReporting(true);
    setError('');
    try {
      await donationService.reportDonation(donation.id, {
        reason: reportReason.trim(),
        details: reportDetails.trim() || undefined,
      });
      setReportOpen(false);
      setReportReason('');
      setReportDetails('');
      setFeedback('Safety report submitted for administrator review.');
    } catch (err) {
      setError(err.message || 'Unable to submit report.');
    } finally {
      setReporting(false);
    }
  };

  if (loading) {
    return (
      <PageContainer eyebrow="Batch Details" title="Loading donation...">
        <Card>
          <p style={{ color: 'var(--text-secondary)' }}>Fetching live batch information.</p>
        </Card>
      </PageContainer>
    );
  }

  if (!donation) {
    return (
      <PageContainer eyebrow="Batch Details" title="Donation Not Found">
        <Card>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            {error || 'This surplus food batch may have been removed or the link is invalid.'}
          </p>
          <Button variant="secondary" onClick={() => onNavigate('listings')}>
            ← Back to Catalog
          </Button>
        </Card>
      </PageContainer>
    );
  }

  const canRequest = user?.role === 'NGO' && ['AVAILABLE', 'REQUESTED'].includes(donation.status);
  const canReport = Boolean(user && ['DONOR', 'NGO', 'VOLUNTEER'].includes(user.role));

  return (
    <PageContainer
      eyebrow={`Surplus Batch • ${donation.category}`}
      title={donation.title}
      subtitle={`Published by ${donation.donorName} • ${donation.pickupArea}`}
      actions={
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={() => onNavigate('listings')}>
            ← Back to Catalog
          </Button>
          {canReport && (
            <Button variant="ghost" onClick={() => setReportOpen(true)}>
              Report Safety Issue
            </Button>
          )}
        </div>
      }
    >
      {error && (
        <div className="fc-alert fc-alert-error" style={{ marginBottom: '1rem' }}>
          ⚠ {error}
        </div>
      )}
      {feedback && (
        <div className="fc-alert fc-alert-success" style={{ marginBottom: '1rem' }}>
          ✓ {feedback}
        </div>
      )}

      <div className="grid-2">
        <div className="form-stack">
          <Card
            title="Batch Specification"
            badge={
              <Badge tone={donation.urgency === 'CRITICAL' ? 'terracotta' : 'mint'}>
                {donation.status} • {donation.urgency}
              </Badge>
            }
          >
            {donation.imageUrl && (
              <div style={{ marginBottom: '1rem' }}>
                <img
                  src={donation.imageUrl}
                  alt={donation.title}
                  loading="lazy"
                  decoding="async"
                  style={{ width: '100%', maxHeight: '260px', objectFit: 'cover', borderRadius: 'var(--radius-sm)' }}
                />
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                  Reference image only — images do not certify food safety.
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gap: '0.65rem', fontSize: '0.92rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.4rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Quantity:</span>
                <strong>{donation.quantity} {donation.unit}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.4rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Dietary Info:</span>
                <strong>{donation.dietary}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.4rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Prepared At:</span>
                <strong>{new Date(donation.preparedAt).toLocaleString()}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.4rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Expires:</span>
                <span style={{ color: donation.urgency === 'CRITICAL' ? 'var(--color-saffron)' : 'inherit', fontWeight: 600 }}>
                  {new Date(donation.expiresAt).toLocaleString()} ({donation.hoursRemaining}h left)
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Pickup Area:</span>
                <strong>{donation.pickupArea}</strong>
              </div>
            </div>

            {donation.description && (
              <p style={{ marginTop: '1rem', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                {donation.description}
              </p>
            )}
          </Card>

          <Card title="Packaging, Storage &amp; Allergens">
            <div style={{ display: 'grid', gap: '0.6rem', fontSize: '0.9rem' }}>
              <div>
                <strong>Packaging:</strong>
                <div style={{ color: 'var(--text-secondary)' }}>{donation.packagingInfo || 'Not provided'}</div>
              </div>
              <div>
                <strong>Storage Requirements:</strong>
                <div style={{ color: 'var(--text-secondary)' }}>{donation.storageRequirements || 'Not provided'}</div>
              </div>
              <div>
                <strong>Allergen Notice:</strong>
                <div style={{ color: 'var(--text-secondary)' }}>{donation.allergenInfo || 'None reported by donor'}</div>
              </div>
            </div>
          </Card>
        </div>

        <div className="form-stack">
          {canRequest ? (
            <Card title="Request Allocation (NGO)">
              <form onSubmit={handleRequestSubmit} className="form-stack">
                <Input
                  id="req-qty"
                  type="number"
                  min={1}
                  max={donation.quantity}
                  label={`Requested Quantity (max ${donation.quantity} ${donation.unit})`}
                  value={requestQty}
                  onChange={(e) => setRequestQty(e.target.value)}
                />
                <Input
                  id="req-notes"
                  label="Notes for Donor (optional)"
                  value={requestNotes}
                  onChange={(e) => setRequestNotes(e.target.value)}
                  placeholder="Expected pickup window, containers, or team details..."
                />
                <Button type="submit" disabled={requesting}>
                  {requesting ? 'Submitting Request...' : 'Submit Allocation Request'}
                </Button>
              </form>
            </Card>
          ) : (
            <Card title="Requesting This Batch">
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.9rem' }}>
                {user
                  ? user.role === 'NGO'
                    ? `This batch is currently ${donation.status} and cannot accept new requests.`
                    : 'Only verified NGO accounts can request food batch allocations.'
                  : 'Sign in with a verified NGO account to request this batch.'}
              </p>
              {!user && (
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Button onClick={() => onNavigate('login')}>Sign In</Button>
                  <Button variant="secondary" onClick={() => onNavigate('signup')}>Register NGO</Button>
                </div>
              )}
            </Card>
          )}

          <Card title="Safety Notices &amp; Disclaimers">
            {donation.safetyWarnings?.length > 0 ? (
              <ul style={{ paddingLeft: '1.1rem', display: 'grid', gap: '0.45rem', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                {donation.safetyWarnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            ) : (
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                Food safety details are donor-reported. Perform physical inspection at handover.
              </p>
            )}
          </Card>

          <Card title="Two-Step QR Handover">
            <div style={{ display: 'grid', gap: '0.6rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              <div className="info-strip">
                <strong>1. Pickup Verification</strong>
                <div>Donor shares a single-use pickup QR code with the assigned volunteer.</div>
              </div>
              <div className="info-strip">
                <strong>2. Delivery Verification</strong>
                <div>NGO shares a single-use delivery QR code upon arrival and inspection.</div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report Food Safety or Compliance Issue"
        footer={
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setReportOpen(false)}>Cancel</Button>
            <Button disabled={reporting || !reportReason.trim()} onClick={handleReportSubmit}>
              {reporting ? 'Submitting...' : 'Submit Report'}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleReportSubmit} className="form-stack">
          <Input
            id="report-reason"
            label="Reason"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="e.g. Expired food, missing allergen info, unsafe storage"
            required
          />
          <Input
            id="report-details"
            label="Additional Details (optional)"
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Provide context for administrators..."
          />
        </form>
      </Modal>
    </PageContainer>
  );
}

export default DonationDetailsPage;
