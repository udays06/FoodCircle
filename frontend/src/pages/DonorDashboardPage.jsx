import React, { useState, useEffect, useCallback } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import { Card, Badge, Button, Input, Select, Modal } from '../components/ui';
import QrCodeDisplay from '../components/QrCodeDisplay';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { suggestFoodCategory } from '../utils/foodCategorySuggest';
import { downloadImpactCertificate } from '../utils/certificateGenerator';
import { downloadCsv } from '../utils/csvExport';
import * as donationService from '../services/donationService';
import * as deliveryService from '../services/deliveryService';
import * as matchingService from '../services/matchingService';

const DEFAULT_EXPIRY = () => {
  const dt = new Date(Date.now() + 6 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
};

export function DonorDashboardPage({ onNavigate }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isDonor = user?.role === 'DONOR';
  const [section, setSection] = useState('overview');
  const [donations, setDonations] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Create batch modal state
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [newBatch, setNewBatch] = useState({
    title: '',
    description: '',
    foodCategory: 'Cooked Meals',
    quantity: '',
    unit: 'servings',
    expiresAt: DEFAULT_EXPIRY(),
    pickupAddress: user?.address || '',
    packagingInfo: '',
    allergenInfo: '',
    storageRequirements: '',
  });
  const [checklist, setChecklist] = useState({
    properlyPackaged: false,
    storedAtSafeTemp: false,
    withinSafeConsumptionWindow: false,
    noSpoilageSigns: false,
  });

  // Recommendations modal
  const [recModal, setRecModal] = useState(null); // { donation, items, loading }

  // Destructive cancel confirmation dialog
  const [cancelTarget, setCancelTarget] = useState(null);

  // Volunteer rating state per deliveryId
  const [ratingDrafts, setRatingDrafts] = useState({});
  const [ratedIds, setRatedIds] = useState({});

  const categorySuggestion = suggestFoodCategory({
    title: newBatch.title,
    description: newBatch.description,
    fileName: imageFile?.name || '',
  });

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
    if (!isDonor) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [donRes, delRes] = await Promise.all([
        donationService.getDonorDonations(),
        deliveryService.getMyDeliveries(),
      ]);
      setDonations(donRes?.donations || []);
      setDeliveries(delRes?.deliveries || []);
    } catch (err) {
      showError(err.message || 'Failed to load donor data.');
    } finally {
      setLoading(false);
    }
  }, [isDonor]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const incomingRequests = donations.flatMap((d) =>
    (d.requests || []).map((req) => ({ ...req, donation: d }))
  );
  const pendingRequests = incomingRequests.filter((r) => r.status === 'PENDING');
  const activeDonations = donations.filter((d) => ['AVAILABLE', 'REQUESTED'].includes(d.status));
  const acceptedDonations = donations.filter((d) =>
    ['ACCEPTED', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'].includes(d.status)
  );
  const completedDonations = donations.filter((d) => d.status === 'DELIVERED');
  const totalDeliveredUnits = completedDonations.reduce((sum, d) => sum + (Number(d.quantity) || 0), 0);

  const handleCreateDonation = async (e) => {
    e.preventDefault();
    const allChecked = Object.values(checklist).every(Boolean);
    if (!allChecked) {
      showError('Please confirm all 4 food safety checklist items before publishing.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('title', newBatch.title.trim());
      if (newBatch.description.trim()) formData.append('description', newBatch.description.trim());
      formData.append('foodCategory', newBatch.foodCategory);
      formData.append('quantity', String(Number(newBatch.quantity)));
      formData.append('unit', newBatch.unit.trim());
      formData.append('expiresAt', new Date(newBatch.expiresAt).toISOString());
      formData.append('pickupAddress', newBatch.pickupAddress.trim());
      formData.append('packagingInfo', newBatch.packagingInfo.trim());
      if (newBatch.allergenInfo.trim()) formData.append('allergenInfo', newBatch.allergenInfo.trim());
      formData.append('storageRequirements', newBatch.storageRequirements.trim());
      formData.append('safetyChecklist', JSON.stringify(checklist));
      if (imageFile) formData.append('image', imageFile);

      await donationService.createDonation(formData);
      setShowModal(false);
      setImageFile(null);
      setNewBatch({
        title: '',
        description: '',
        foodCategory: 'Cooked Meals',
        quantity: '',
        unit: 'servings',
        expiresAt: DEFAULT_EXPIRY(),
        pickupAddress: user?.address || '',
        packagingInfo: '',
        allergenInfo: '',
        storageRequirements: '',
      });
      setChecklist({
        properlyPackaged: false,
        storedAtSafeTemp: false,
        withinSafeConsumptionWindow: false,
        noSpoilageSigns: false,
      });
      showSuccess('Surplus food batch published to the live network.');
      await loadData();
    } catch (err) {
      showError(err.message || 'Failed to publish donation batch.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (requestId, action) => {
    try {
      await donationService.respondToRequest(requestId, action);
      showSuccess(action === 'ACCEPT' ? 'Request accepted. The NGO can now dispatch a volunteer.' : 'Request declined.');
      await loadData();
    } catch (err) {
      showError(err.message || 'Failed to update request.');
    }
  };

  const handleConfirmCancelDonation = async () => {
    if (!cancelTarget) return;
    try {
      await donationService.cancelDonation(cancelTarget.id);
      setCancelTarget(null);
      showSuccess('Donation batch cancelled.');
      await loadData();
    } catch (err) {
      showError(err.message || 'Unable to cancel donation.');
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
      showSuccess('Thank you! Volunteer rating recorded.');
    } catch (err) {
      showError(err.message || 'Unable to submit volunteer rating.');
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      'foodcircle-donor-history.csv',
      [
        { label: 'Title', key: 'title' },
        { label: 'Category', key: 'foodCategory' },
        { label: 'Quantity', key: 'quantity' },
        { label: 'Unit', key: 'unit' },
        { label: 'Status', key: 'status' },
        { label: 'Expires At', value: (r) => new Date(r.expiresAt).toISOString() },
      ],
      donations
    );
    showSuccess('Donation history exported to CSV.');
  };

  const handleDownloadCertificate = () => {
    downloadImpactCertificate({
      organizationName: user?.organizationName || user?.fullName || 'FoodCircle Donor',
      roleLabel: 'Verified Food Donor',
      completedBatches: completedDonations.length,
      totalUnits: totalDeliveredUnits,
      unitLabel: completedDonations[0]?.unit || 'servings',
    });
    showSuccess('Impact certificate downloaded.');
  };

  const handleOpenRecommendations = async (donation) => {
    setRecModal({ donation, items: [], loading: true });
    try {
      const res = await matchingService.getRecommendedNgosForDonation(donation.id);
      setRecModal({ donation, items: res?.recommendations || [], loading: false });
    } catch (err) {
      setRecModal(null);
      showError(err.message || 'Unable to compute NGO matches.');
    }
  };

  if (!isDonor) {
    return (
      <DashboardLayout
        roleLabel="Donor"
        title="Donor Hub"
        subtitle="Manage surplus food batches and incoming NGO requests."
        sidebarItems={[]}
        activeSection="overview"
        onSectionChange={() => {}}
        metrics={[]}
      >
        <Card title="Donor Account Required">
          <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            Publishing donations and responding to NGO requests are restricted to authenticated Donor accounts.
          </p>
          <Button variant="secondary" onClick={() => onNavigate('admin-dashboard')}>
            Go to Admin Panel
          </Button>
        </Card>
      </DashboardLayout>
    );
  }

  const sidebarItems = [
    { id: 'overview', label: 'Active Listings', count: activeDonations.length },
    { id: 'requests', label: 'Incoming Requests', count: pendingRequests.length },
    { id: 'deliveries', label: 'Pickup QR & Handoffs', count: deliveries.length },
    { id: 'history', label: 'Completed Deliveries', count: completedDonations.length },
  ];

  const metrics = [
    { label: 'Active Listings', value: String(activeDonations.length), note: 'Available or requested' },
    { label: 'Pending Requests', value: String(pendingRequests.length), note: 'Awaiting your decision' },
    { label: 'In Coordination', value: String(acceptedDonations.length), note: 'Accepted or in transit' },
    { label: 'Delivered Units', value: totalDeliveredUnits.toLocaleString(), note: `${completedDonations.length} completed batches` },
  ];

  return (
    <DashboardLayout
      roleLabel="Donor"
      title={user?.organizationName || user?.fullName || 'Donor Dashboard'}
      subtitle="Publish surplus food batches, review NGO requests, and share single-use pickup QR codes."
      sidebarItems={sidebarItems}
      activeSection={section}
      onSectionChange={setSection}
      metrics={metrics}
      actions={<Button onClick={() => setShowModal(true)}>+ Publish Food Batch</Button>}
    >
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
        <Card><p style={{ color: 'var(--text-secondary)' }}>Loading your donor workspace...</p></Card>
      ) : section === 'overview' ? (
        <Card title="Active &amp; Recent Food Batches" subtitle="Live listings stored in the database.">
          {donations.length === 0 ? (
            <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
              You haven&apos;t published any surplus food batches yet. Click &ldquo;+ Publish Food Batch&rdquo; to create your first listing.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Food Batch</th>
                    <th>Quantity</th>
                    <th>Expires</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {donations.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.title}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {d.foodCategory} • {d.packagingInfo}
                        </div>
                      </td>
                      <td><strong>{d.quantity} {d.unit}</strong></td>
                      <td style={{ fontSize: '0.84rem' }}>{new Date(d.expiresAt).toLocaleString()}</td>
                      <td><Badge tone={d.status === 'DELIVERED' ? 'forest' : 'mint'}>{d.status}</Badge></td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <Button variant="secondary" size="sm" onClick={() => onNavigate('details', d.id)}>
                            Details
                          </Button>
                          {['AVAILABLE', 'REQUESTED'].includes(d.status) && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => handleOpenRecommendations(d)}>
                                Matches
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => setCancelTarget(d)}>
                                Cancel
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : section === 'requests' ? (
        <Card title="Incoming NGO Requests" subtitle="Accepting one request atomically rejects competing requests for the same batch.">
          {incomingRequests.length === 0 ? (
            <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)' }}>No NGO allocation requests received yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>NGO</th>
                    <th>Requested</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {incomingRequests.map((req) => (
                    <tr key={req.id}>
                      <td><strong>{req.donation.title}</strong></td>
                      <td>
                        <strong>{req.ngo?.organizationName || 'Partner NGO'}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {req.ngo?.serviceArea || ''} {req.ngo?.isVerified ? '• Verified' : '• Unverified'}
                        </div>
                      </td>
                      <td>{req.requestedQuantity ?? req.donation.quantity} {req.donation.unit}</td>
                      <td><Badge tone={req.status === 'APPROVED' ? 'forest' : req.status === 'PENDING' ? 'terracotta' : 'neutral'}>{req.status}</Badge></td>
                      <td>
                        {req.status === 'PENDING' ? (
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <Button size="sm" onClick={() => handleRespond(req.id, 'ACCEPT')}>Accept</Button>
                            <Button variant="secondary" size="sm" onClick={() => handleRespond(req.id, 'REJECT')}>Reject</Button>
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Processed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : section === 'deliveries' ? (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {deliveries.length === 0 ? (
            <Card title="No Active Handovers">
              <p style={{ color: 'var(--text-secondary)' }}>
                Once an accepted NGO requests a volunteer, your single-use pickup QR code will appear here.
              </p>
            </Card>
          ) : (
            deliveries.map((del) => (
              <Card
                key={del.id}
                title={del.donation?.title || 'Scheduled Delivery'}
                subtitle={`Pickup: ${del.pickupAddress}`}
                badge={<Badge tone={del.status === 'DELIVERY_CONFIRMED' ? 'forest' : 'mint'}>{del.status}</Badge>}
              >
                <div className="grid-2" style={{ alignItems: 'center' }}>
                  <div style={{ display: 'grid', gap: '0.4rem', fontSize: '0.88rem' }}>
                    <div>Destination: <strong>{del.deliveryAddress}</strong></div>
                    {del.volunteer?.user?.fullName && (
                      <div>Volunteer: <strong>{del.volunteer.user.fullName}</strong> ({del.volunteer.user.phone || 'No phone'})</div>
                    )}
                    {del.estimatedArrivalMinutes && (
                      <div>Estimated route time: <strong>~{del.estimatedArrivalMinutes} min</strong></div>
                    )}
                    <div>Live location sharing: <strong>{del.isLocationSharing ? 'Active' : 'Off'}</strong></div>
                    {del.status === 'DELIVERY_CONFIRMED' && del.volunteerId && !ratedIds[del.id] && (
                      <div className="info-strip" style={{ marginTop: '0.65rem', display: 'grid', gap: '0.45rem' }}>
                        <strong style={{ fontSize: '0.84rem' }}>Rate Volunteer Performance</strong>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                          <Select
                            id={`donor-rate-${del.id}`}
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
                            id={`donor-comment-${del.id}`}
                            label="Feedback (optional)"
                            value={ratingDrafts[del.id]?.comment || ''}
                            onChange={(e) =>
                              setRatingDrafts((prev) => ({
                                ...prev,
                                [del.id]: { ...(prev[del.id] || { rating: 5 }), comment: e.target.value },
                              }))
                            }
                            placeholder="Punctuality, handling..."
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
                  {del.pickupQrToken ? (
                    <QrCodeDisplay
                      token={del.pickupQrToken}
                      label="Single-Use Pickup QR"
                      caption="Show this only to the assigned volunteer during physical pickup."
                    />
                  ) : (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      {del.pickupQrUsedAt
                        ? `Pickup verified on ${new Date(del.pickupQrUsedAt).toLocaleString()}.`
                        : 'Pickup QR token is no longer active.'}
                    </div>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      ) : (
        <Card
          title="Completed Deliveries"
          footer={
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                Export CSV
              </Button>
              {completedDonations.length > 0 && (
                <Button size="sm" onClick={handleDownloadCertificate}>
                  Download Certificate
                </Button>
              )}
            </div>
          }
        >
          {completedDonations.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)' }}>No completed deliveries recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Category</th>
                    <th>Quantity</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {completedDonations.map((d) => (
                    <tr key={d.id}>
                      <td><strong>{d.title}</strong></td>
                      <td>{d.foodCategory}</td>
                      <td>{d.quantity} {d.unit}</td>
                      <td>{new Date(d.updatedAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Publish Donation Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Publish Surplus Food Batch"
        footer={
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button disabled={submitting} onClick={handleCreateDonation}>
              {submitting ? 'Publishing...' : 'Publish Batch'}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleCreateDonation} className="form-stack">
          <Input
            id="don-title"
            label="Food Batch Title"
            value={newBatch.title}
            onChange={(e) => setNewBatch({ ...newBatch, title: e.target.value })}
            placeholder="e.g. Fresh Vegetable Pulao & Dal Trays"
            required
          />
          {categorySuggestion && categorySuggestion.suggestedCategory !== newBatch.foodCategory && (
            <div className="info-strip" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', fontSize: '0.82rem' }}>
              <div>
                <strong>Suggested category:</strong> {categorySuggestion.suggestedCategory} ({categorySuggestion.confidence} match — confirm manually)
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  setNewBatch((prev) => ({
                    ...prev,
                    foodCategory: categorySuggestion.suggestedCategory,
                    storageRequirements: prev.storageRequirements || categorySuggestion.storageTip,
                  }))
                }
              >
                Apply Suggestion
              </Button>
            </div>
          )}
          <div className="form-grid-2">
            <Select
              id="don-cat"
              label="Category"
              value={newBatch.foodCategory}
              onChange={(e) => setNewBatch({ ...newBatch, foodCategory: e.target.value })}
              options={[
                { value: 'Cooked Meals', label: 'Cooked Meals' },
                { value: 'Bakery & Bread', label: 'Bakery & Bread' },
                { value: 'Fresh Produce', label: 'Fresh Produce' },
                { value: 'Dairy & Beverages', label: 'Dairy & Beverages' },
                { value: 'Packaged Dry Goods', label: 'Packaged Dry Goods' },
              ]}
            />
            <Input
              id="don-exp"
              type="datetime-local"
              label="Safe-Consumption Deadline"
              value={newBatch.expiresAt}
              onChange={(e) => setNewBatch({ ...newBatch, expiresAt: e.target.value })}
              required
            />
          </div>
          <div className="form-grid-2">
            <Input
              id="don-qty"
              type="number"
              min={1}
              label="Quantity"
              value={newBatch.quantity}
              onChange={(e) => setNewBatch({ ...newBatch, quantity: e.target.value })}
              required
            />
            <Select
              id="don-unit"
              label="Unit"
              value={newBatch.unit}
              onChange={(e) => setNewBatch({ ...newBatch, unit: e.target.value })}
              options={[
                { value: 'servings', label: 'servings' },
                { value: 'kg', label: 'kg' },
                { value: 'loaves', label: 'loaves' },
                { value: 'boxes', label: 'boxes' },
                { value: 'liters', label: 'liters' },
              ]}
            />
          </div>
          <Input
            id="don-addr"
            label="Pickup Address"
            value={newBatch.pickupAddress}
            onChange={(e) => setNewBatch({ ...newBatch, pickupAddress: e.target.value })}
            required
          />
          <Input
            id="don-pack"
            label="Packaging Information"
            value={newBatch.packagingInfo}
            onChange={(e) => setNewBatch({ ...newBatch, packagingInfo: e.target.value })}
            placeholder="e.g. Sealed food-grade aluminum trays"
            required
          />
          <Input
            id="don-storage"
            label="Storage Requirements"
            value={newBatch.storageRequirements}
            onChange={(e) => setNewBatch({ ...newBatch, storageRequirements: e.target.value })}
            placeholder="e.g. Keep above 60°C or refrigerated below 5°C"
            required
          />
          <Input
            id="don-allergens"
            label="Allergen Notice (optional)"
            value={newBatch.allergenInfo}
            onChange={(e) => setNewBatch({ ...newBatch, allergenInfo: e.target.value })}
            placeholder="e.g. Contains dairy, gluten, or nuts"
          />
          <Input
            id="don-desc"
            label="Description / Dietary Info (optional)"
            value={newBatch.description}
            onChange={(e) => setNewBatch({ ...newBatch, description: e.target.value })}
            placeholder="e.g. Pure Veg, freshly prepared for lunch service"
          />
          <div>
            <label htmlFor="don-image" style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              Reference Photo (optional — JPEG/PNG/WebP, max 5 MB)
            </label>
            <input
              id="don-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
            />
          </div>

          <div className="info-strip" style={{ display: 'grid', gap: '0.45rem', fontSize: '0.85rem' }}>
            <strong>Mandatory Food Safety Checklist</strong>
            {[
              ['properlyPackaged', 'Food is properly sealed and packaged for transport'],
              ['storedAtSafeTemp', 'Food has been stored at a safe temperature'],
              ['withinSafeConsumptionWindow', 'Food is within its safe-consumption deadline'],
              ['noSpoilageSigns', 'No signs of spoilage, odour, or contamination'],
            ].map(([key, label]) => (
              <label key={key} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={checklist[key]}
                  onChange={(e) => setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </form>
      </Modal>

      {/* Recommended NGOs Modal */}
      <Modal
        isOpen={Boolean(recModal)}
        onClose={() => setRecModal(null)}
        title={`Matched NGOs — ${recModal?.donation?.title || ''}`}
        footer={<Button onClick={() => setRecModal(null)}>Close</Button>}
      >
        {recModal?.loading ? (
          <p style={{ color: 'var(--text-secondary)' }}>Calculating explainable match scores...</p>
        ) : !recModal?.items?.length ? (
          <p style={{ color: 'var(--text-secondary)' }}>No verified NGOs available to match yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            {recModal.items.map((item) => (
              <div key={item.ngo?.id || item.ngoId} className="info-strip">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{item.ngo?.organizationName || 'Partner NGO'}</strong>
                  <Badge tone="forest">{item.totalScore} / 100</Badge>
                </div>
                <ul style={{ marginTop: '0.45rem', paddingLeft: '1.1rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  {(item.reasons || []).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Destructive Action Confirmation Modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Donation Batch?"
        footer={
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>Keep Batch</Button>
            <Button onClick={handleConfirmCancelDonation}>Yes, Cancel Batch</Button>
          </div>
        }
      >
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          Are you sure you want to cancel <strong>{cancelTarget?.title}</strong>? Any pending NGO requests for this batch will be rejected automatically.
        </p>
      </Modal>
    </DashboardLayout>
  );
}

export default DonorDashboardPage;
