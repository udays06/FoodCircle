import React, { useState, useEffect, useCallback } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import { Card, Badge, Button, Input, Select } from '../components/ui';
import QrCodeDisplay from '../components/QrCodeDisplay';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { downloadImpactCertificate } from '../utils/certificateGenerator';
import { downloadCsv } from '../utils/csvExport';
import * as dashboardService from '../services/dashboardService';
import * as donationService from '../services/donationService';
import * as deliveryService from '../services/deliveryService';
import * as matchingService from '../services/matchingService';

export function NgoDashboardPage({ onNavigate }) {
  const { user, updateProfile } = useAuth();
  const { showToast } = useToast();
  const isNgo = user?.role === 'NGO';
  const [section, setSection] = useState('recommended');
  const [dashboard, setDashboard] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [browseItems, setBrowseItems] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [ratingDrafts, setRatingDrafts] = useState({});
  const [ratedIds, setRatedIds] = useState({});
  const [reqForm, setReqForm] = useState({
    capacity: String(user?.ngoProfile?.capacity ?? ''),
    requiredQuantity: String(user?.ngoProfile?.requiredQuantity ?? ''),
    currentRequirements: user?.ngoProfile?.currentRequirements || '',
    preferredCategories: Array.isArray(user?.ngoProfile?.preferredCategories)
      ? user.ngoProfile.preferredCategories.join(', ')
      : '',
  });
  const [savingReq, setSavingReq] = useState(false);

  const showSuccess = (msg) => {
    setErrorMsg('');
    setFeedback(msg);
    showToast(msg, 'success');
    setTimeout(() => setFeedback(''), 4500);
  };

  const showError = (msg) => {
    setFeedback('');
    setErrorMsg(msg);
    showToast(msg, 'error');
    setTimeout(() => setErrorMsg(''), 5500);
  };

  const loadData = useCallback(async () => {
    if (!isNgo) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [dashRes, recRes, browseRes, delRes] = await Promise.all([
        dashboardService.getNgoDashboard(),
        matchingService.getRecommendedDonationsForNgo(),
        donationService.browseDonations(),
        deliveryService.getMyDeliveries(),
      ]);
      setDashboard(dashRes);
      setRecommendations(recRes?.recommendations || []);
      setBrowseItems(browseRes?.donations || []);
      setDeliveries(delRes?.deliveries || []);
    } catch (err) {
      showError(err.message || 'Failed to load NGO portal.');
    } finally {
      setLoading(false);
    }
  }, [isNgo]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRequestDonation = async (donationId, title) => {
    try {
      await donationService.requestDonation(donationId, {});
      showSuccess(`Allocation request sent for "${title}".`);
      await loadData();
    } catch (err) {
      showError(err.message || 'Unable to request donation.');
    }
  };

  const handleIgnoreRecommendation = async (rec) => {
    try {
      const ngoId = user?.ngoProfile?.id;
      if (!ngoId) return;
      await matchingService.sendRecommendationAction({
        donationId: rec.donation.id,
        ngoId,
        action: 'IGNORE',
      });
      showSuccess('Recommendation hidden.');
      await loadData();
    } catch (err) {
      showError(err.message || 'Unable to save feedback.');
    }
  };

  const handleRequestVolunteer = async (donationId) => {
    try {
      await deliveryService.requestVolunteer(donationId, 'Pickup requested via NGO Portal');
      showSuccess('Volunteer dispatch task created. Your single-use Delivery QR code is ready under Deliveries.');
      await loadData();
    } catch (err) {
      showError(err.message || 'Unable to request a volunteer.');
    }
  };

  const handleRateVolunteer = async (deliveryId) => {
    const draft = ratingDrafts[deliveryId] || { rating: 5, comment: '' };
    try {
      await deliveryService.rateVolunteer(deliveryId, {
        rating: Number(draft.rating),
        comment: draft.comment?.trim() || undefined,
      });
      setRatedIds((prev) => ({ ...prev, [deliveryId]: true }));
      showSuccess('Volunteer rating submitted.');
    } catch (err) {
      showError(err.message || 'Unable to submit volunteer rating.');
    }
  };

  const confirmedDeliveries = deliveries.filter((d) => d.status === 'DELIVERY_CONFIRMED');

  const handleExportDeliveriesCsv = () => {
    downloadCsv(
      'foodcircle-ngo-deliveries.csv',
      [
        { label: 'Batch', value: (r) => r.donation?.title || 'Delivery' },
        { label: 'Pickup', key: 'pickupAddress' },
        { label: 'Drop-off', key: 'deliveryAddress' },
        { label: 'Status', key: 'status' },
        { label: 'Delivered At', value: (r) => (r.deliveredAt ? new Date(r.deliveredAt).toISOString() : '') },
      ],
      deliveries
    );
    showSuccess('Delivery history exported to CSV.');
  };

  const handleDownloadCertificate = () => {
    const totalUnits = confirmedDeliveries.reduce(
      (sum, d) => sum + (Number(d.donation?.quantity) || 0),
      0
    );
    downloadImpactCertificate({
      organizationName: user?.organizationName || user?.fullName || 'Partner NGO',
      roleLabel: 'Verified Recipient NGO',
      completedBatches: confirmedDeliveries.length,
      totalUnits,
      unitLabel: confirmedDeliveries[0]?.donation?.unit || 'servings',
    });
    showSuccess('Impact certificate downloaded.');
  };

  if (!isNgo) {
    return (
      <DashboardLayout
        roleLabel="NGO"
        title="NGO Portal"
        subtitle="Explainable matching, donation requests, and delivery verification."
        sidebarItems={[]}
        activeSection="recommended"
        onSectionChange={() => {}}
        metrics={[]}
      >
        <Card title="NGO Account Required">
          <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            Requesting food batches and generating delivery QR codes require an authenticated NGO account.
          </p>
          <Button variant="secondary" onClick={() => onNavigate('admin-dashboard')}>
            Go to Admin Panel
          </Button>
        </Card>
      </DashboardLayout>
    );
  }

  const acceptedRequests = dashboard?.acceptedDonations || [];
  const pendingRequests = dashboard?.pendingRequests || [];

  const handleSaveRequirements = async (e) => {
    e.preventDefault();
    setSavingReq(true);
    try {
      const cats = reqForm.preferredCategories
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      await updateProfile({
        capacity: reqForm.capacity ? Number(reqForm.capacity) : null,
        requiredQuantity: reqForm.requiredQuantity ? Number(reqForm.requiredQuantity) : null,
        currentRequirements: reqForm.currentRequirements.trim() || null,
        preferredCategories: cats,
      });
      showSuccess('Capacity & food requirements saved. Matching scores updated.');
      await loadData();
    } catch (err) {
      showError(err.message || 'Unable to update requirements.');
    } finally {
      setSavingReq(false);
    }
  };

  const sidebarItems = [
    { id: 'recommended', label: 'Matched Batches', count: recommendations.length },
    { id: 'browse', label: 'Browse All', count: browseItems.length },
    { id: 'requirements', label: 'Capacity & Needs', count: null },
    { id: 'requests', label: 'My Requests', count: pendingRequests.length + acceptedRequests.length },
    { id: 'deliveries', label: 'Deliveries & QR', count: deliveries.length },
  ];

  const metrics = [
    { label: 'Matched Batches', value: String(recommendations.length), note: 'Scored by suitability' },
    { label: 'Pending Requests', value: String(pendingRequests.length), note: 'Awaiting donor approval' },
    { label: 'Approved Allocations', value: String(acceptedRequests.length), note: 'Ready for pickup' },
    { label: 'Active Deliveries', value: String(deliveries.filter((d) => d.status !== 'DELIVERY_CONFIRMED').length), note: 'Tracked handovers' },
  ];

  return (
    <DashboardLayout
      roleLabel="NGO"
      title={user?.organizationName || user?.fullName || 'NGO Portal'}
      subtitle="Review explainable match scores, claim surplus batches, and verify drop-offs with single-use QR codes."
      sidebarItems={sidebarItems}
      activeSection={section}
      onSectionChange={setSection}
      metrics={metrics}
    >
      {dashboard && dashboard.ngoVerified === false && (
        <div className="fc-alert fc-alert-error">
          <span>Your NGO profile is pending administrator verification. Some matching recommendations remain restricted until approved.</span>
        </div>
      )}
      {feedback && (
        <div className="fc-alert fc-alert-success">
          <span>✓ {feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="fc-alert-close">×</button>
        </div>
      )}
      {errorMsg && (
        <div className="fc-alert fc-alert-error">
          <span>⚠ {errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="fc-alert-close">×</button>
        </div>
      )}

      {loading ? (
        <Card><p style={{ color: 'var(--text-secondary)' }}>Loading NGO workspace...</p></Card>
      ) : section === 'recommended' ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {recommendations.length === 0 ? (
            <Card title="No Matched Recommendations">
              <p style={{ color: 'var(--text-secondary)' }}>
                No suitable active donations are currently matched to your NGO profile.
              </p>
            </Card>
          ) : (
            recommendations.map((rec) => (
              <Card
                key={rec.donation.id}
                title={rec.donation.title}
                subtitle={`${rec.donation.foodCategory} • ${rec.donation.quantity} ${rec.donation.unit}`}
                badge={<Badge tone="forest">Score {rec.totalScore}/100</Badge>}
                footer={
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <Button size="sm" onClick={() => handleRequestDonation(rec.donation.id, rec.donation.title)}>
                      Request Allocation
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => onNavigate('details', rec.donation.id)}>
                      Inspect Batch
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleIgnoreRecommendation(rec)}>
                      Ignore
                    </Button>
                  </div>
                }
              >
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.82rem', marginBottom: '0.65rem' }}>
                  <Badge tone="mint">Distance: {rec.breakdown?.distance ?? 0}</Badge>
                  <Badge tone="mint">Category: {rec.breakdown?.foodCategory ?? 0}</Badge>
                  <Badge tone="mint">Quantity: {rec.breakdown?.quantity ?? 0}</Badge>
                  <Badge tone="mint">Urgency: {rec.breakdown?.urgency ?? 0}</Badge>
                  <Badge tone="mint">Capacity: {rec.breakdown?.capacity ?? 0}</Badge>
                </div>
                <ul style={{ paddingLeft: '1.1rem', fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'grid', gap: '0.25rem' }}>
                  {(rec.reasons || []).map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              </Card>
            ))
          )}
        </div>
      ) : section === 'browse' ? (
        <div className="grid-2">
          {browseItems.length === 0 ? (
            <Card title="No Available Donations">
              <p style={{ color: 'var(--text-secondary)' }}>There are no active donations available right now.</p>
            </Card>
          ) : (
            browseItems.map((d) => (
              <Card
                key={d.id}
                title={d.title}
                subtitle={`${d.donor?.organizationName || 'Verified Donor'} • ${d.pickupAddress}`}
                badge={<Badge tone="mint">{d.status}</Badge>}
                footer={
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <Button size="sm" onClick={() => handleRequestDonation(d.id, d.title)}>Request</Button>
                    <Button variant="secondary" size="sm" onClick={() => onNavigate('details', d.id)}>Details</Button>
                  </div>
                }
              >
                <div style={{ fontSize: '0.88rem' }}>
                  <strong>{d.quantity} {d.unit}</strong> • {d.foodCategory}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Expires: {new Date(d.expiresAt).toLocaleString()}
                </div>
              </Card>
            ))
          )}
        </div>
      ) : section === 'requirements' ? (
        <Card
          title="Capacity &amp; Food Requirements"
          subtitle="Keep these accurate so weighted donor–NGO matching recommends the best-fit batches for your kitchen."
        >
          <form onSubmit={handleSaveRequirements} className="form-stack">
            <div className="form-grid-2">
              <Input
                id="ngo-capacity"
                type="number"
                min={1}
                label="Daily Storage Capacity (units)"
                value={reqForm.capacity}
                onChange={(e) => setReqForm({ ...reqForm, capacity: e.target.value })}
                placeholder="e.g. 250"
              />
              <Input
                id="ngo-req-qty"
                type="number"
                min={1}
                label="Current Needed Quantity"
                value={reqForm.requiredQuantity}
                onChange={(e) => setReqForm({ ...reqForm, requiredQuantity: e.target.value })}
                placeholder="e.g. 80"
              />
            </div>
            <Input
              id="ngo-pref-cats"
              label="Preferred Categories (comma-separated)"
              value={reqForm.preferredCategories}
              onChange={(e) => setReqForm({ ...reqForm, preferredCategories: e.target.value })}
              placeholder="Cooked Meals, Bakery & Bread, Fresh Produce"
            />
            <Input
              id="ngo-current-req"
              label="Current Requirements Notes"
              value={reqForm.currentRequirements}
              onChange={(e) => setReqForm({ ...reqForm, currentRequirements: e.target.value })}
              placeholder="e.g. Pure Veg cooked lunches needed before 2 PM"
            />
            <div>
              <Button type="submit" disabled={savingReq}>
                {savingReq ? 'Saving...' : 'Save Requirements & Refresh Matches'}
              </Button>
            </div>
          </form>
        </Card>
      ) : section === 'requests' ? (
        <Card title="My Allocation Requests">
          {acceptedRequests.length === 0 && pendingRequests.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)' }}>You haven&apos;t submitted any donation requests yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Donor</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {[...acceptedRequests, ...pendingRequests].map((req) => (
                    <tr key={req.id}>
                      <td><strong>{req.donation?.title || 'Donation'}</strong></td>
                      <td>{req.donation?.donor?.organizationName || 'Donor'}</td>
                      <td><Badge tone={req.status === 'APPROVED' ? 'forest' : 'mint'}>{req.status}</Badge></td>
                      <td>
                        {req.status === 'APPROVED' && req.donation?.status === 'ACCEPTED' ? (
                          <Button size="sm" onClick={() => handleRequestVolunteer(req.donation.id)}>
                            Request Volunteer
                          </Button>
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            {req.donation?.status || req.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {deliveries.length > 0 && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <Button variant="secondary" size="sm" onClick={handleExportDeliveriesCsv}>
                Export Deliveries CSV
              </Button>
              {confirmedDeliveries.length > 0 && (
                <Button size="sm" onClick={handleDownloadCertificate}>
                  Download Certificate
                </Button>
              )}
            </div>
          )}
          {deliveries.length === 0 ? (
            <Card title="No Inbound Deliveries">
              <p style={{ color: 'var(--text-secondary)' }}>
                Once you request a volunteer for an approved donation, live tracking and your delivery QR code will appear here.
              </p>
            </Card>
          ) : (
            deliveries.map((del) => (
              <Card
                key={del.id}
                title={del.donation?.title || 'Inbound Delivery'}
                subtitle={`From: ${del.pickupAddress}`}
                badge={<Badge tone={del.status === 'DELIVERY_CONFIRMED' ? 'forest' : 'mint'}>{del.status}</Badge>}
              >
                <div className="grid-2" style={{ alignItems: 'center' }}>
                  <div style={{ display: 'grid', gap: '0.4rem', fontSize: '0.88rem' }}>
                    <div>Drop-off: <strong>{del.deliveryAddress}</strong></div>
                    {del.volunteer?.user?.fullName && (
                      <div>Courier: <strong>{del.volunteer.user.fullName}</strong> ({del.volunteer.user.phone || 'No phone'})</div>
                    )}
                    <div>Estimated time: <strong>{del.estimatedArrivalMinutes ? `~${del.estimatedArrivalMinutes} min` : 'Pending route'}</strong></div>
                    <div>Live GPS sharing: <strong>{del.isLocationSharing ? 'Active' : 'Off'}</strong></div>
                    {del.status === 'DELIVERY_CONFIRMED' && del.volunteerId && !ratedIds[del.id] && (
                      <div className="info-strip" style={{ marginTop: '0.65rem', display: 'grid', gap: '0.45rem' }}>
                        <strong style={{ fontSize: '0.84rem' }}>Rate Volunteer Performance</strong>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          <Select
                            id={`ngo-rate-${del.id}`}
                            label="Rating"
                            value={String(ratingDrafts[del.id]?.rating ?? 5)}
                            onChange={(e) =>
                              setRatingDrafts((prev) => ({
                                ...prev,
                                [del.id]: { ...(prev[del.id] || {}), rating: Number(e.target.value) },
                              }))
                            }
                            options={[
                              { value: '5', label: '5 - Excellent' },
                              { value: '4', label: '4 - Good' },
                              { value: '3', label: '3 - Satisfactory' },
                              { value: '2', label: '2 - Needs Improvement' },
                              { value: '1', label: '1 - Poor' },
                            ]}
                          />
                          <Input
                            id={`ngo-comment-${del.id}`}
                            label="Feedback (optional)"
                            value={ratingDrafts[del.id]?.comment || ''}
                            onChange={(e) =>
                              setRatingDrafts((prev) => ({
                                ...prev,
                                [del.id]: { ...(prev[del.id] || { rating: 5 }), comment: e.target.value },
                              }))
                            }
                            placeholder="Punctuality, food handling..."
                          />
                          <Button size="sm" onClick={() => handleRateVolunteer(del.id)}>
                            Submit Rating
                          </Button>
                        </div>
                      </div>
                    )}
                    {ratedIds[del.id] && (
                      <div style={{ fontSize: '0.82rem', color: 'var(--color-forest)', fontWeight: 600 }}>
                        ✓ Rating submitted
                      </div>
                    )}
                  </div>
                  {del.deliveryQrToken ? (
                    <QrCodeDisplay
                      token={del.deliveryQrToken}
                      label="Single-Use Delivery QR"
                      caption="Present this to the volunteer ONLY after receiving and inspecting the food."
                    />
                  ) : (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      {del.deliveryQrUsedAt
                        ? `Delivery confirmed on ${new Date(del.deliveryQrUsedAt).toLocaleString()}.`
                        : 'Delivery QR token is no longer active.'}
                    </div>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </DashboardLayout>
  );
}

export default NgoDashboardPage;
