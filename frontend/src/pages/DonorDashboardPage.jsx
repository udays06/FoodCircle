import React, { useState, useEffect, useCallback } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import { Card, Badge, Button, Input, Select, Modal } from '../components/ui';
import QrCodeDisplay from '../components/QrCodeDisplay';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { suggestFoodCategory } from '../utils/foodCategorySuggest';
import { downloadImpactCertificate } from '../utils/certificateGenerator';
import { downloadCsv } from '../utils/csvExport';
import { saveDraft, loadDraft, clearDraft } from '../utils/draftStorage';
import * as donationService from '../services/donationService';
import * as deliveryService from '../services/deliveryService';
import * as matchingService from '../services/matchingService';

const DRAFT_KEY = 'donor_batch_v1';

const DEFAULT_EXPIRY = () => {
  const dt = new Date(Date.now() + 6 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
};

const EMPTY_BATCH = (addr = '') => ({
  title: '',
  description: '',
  foodCategory: 'Cooked Meals',
  quantity: '',
  unit: 'servings',
  expiresAt: DEFAULT_EXPIRY(),
  pickupAddress: addr,
  packagingInfo: '',
  allergenInfo: '',
  storageRequirements: '',
});

const EMPTY_CHECKLIST = {
  properlyPackaged: false,
  storedAtSafeTemp: false,
  withinSafeConsumptionWindow: false,
  noSpoilageSigns: false,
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

  // Create / Edit modal state
  const [showModal, setShowModal] = useState(false);
  const [editingDonation, setEditingDonation] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [newBatch, setNewBatch] = useState(() => EMPTY_BATCH(user?.address || ''));
  const [checklist, setChecklist] = useState(EMPTY_CHECKLIST);

  // Bulk publishing state
  const [bulkRows, setBulkRows] = useState([
    { title: '', foodCategory: 'Cooked Meals', quantity: '', unit: 'servings', packagingInfo: 'Sealed containers', storageRequirements: 'Keep temperature controlled' },
  ]);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  // Recommendations modal, Cancel confirmation, Ratings
  const [recModal, setRecModal] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [ratingDrafts, setRatingDrafts] = useState({});
  const [ratedIds, setRatedIds] = useState({});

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

  // Restore offline draft once on mount
  useEffect(() => {
    const saved = loadDraft(DRAFT_KEY);
    if (saved?.data?.title) {
      setNewBatch((prev) => ({ ...prev, ...saved.data }));
      setDraftRestored(true);
    }
  }, []);

  // Auto-save draft when creating (not editing)
  useEffect(() => {
    if (editingDonation) return;
    if (newBatch.title || newBatch.quantity || newBatch.description) {
      saveDraft(DRAFT_KEY, newBatch);
    }
  }, [newBatch, editingDonation]);

  // Manage live image preview object URL cleanly
  useEffect(() => {
    if (!imageFile) {
      setImagePreviewUrl('');
      return () => {};
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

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

  const categorySuggestion = suggestFoodCategory({
    title: newBatch.title,
    description: newBatch.description,
    fileName: imageFile?.name || '',
  });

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

  const openCreateModal = () => {
    setEditingDonation(null);
    setImageFile(null);
    setChecklist(EMPTY_CHECKLIST);
    if (!draftRestored) {
      setNewBatch(EMPTY_BATCH(user?.address || ''));
    }
    setShowModal(true);
  };

  const openEditModal = (donation) => {
    const dt = new Date(donation.expiresAt);
    const pad = (n) => String(n).padStart(2, '0');
    const localDt = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
    setEditingDonation(donation);
    setImageFile(null);
    setNewBatch({
      title: donation.title || '',
      description: donation.description || '',
      foodCategory: donation.foodCategory || 'Cooked Meals',
      quantity: String(donation.quantity || ''),
      unit: donation.unit || 'servings',
      expiresAt: localDt,
      pickupAddress: donation.pickupAddress || user?.address || '',
      packagingInfo: donation.packagingInfo || '',
      allergenInfo: donation.allergenInfo || '',
      storageRequirements: donation.storageRequirements || '',
    });
    setShowModal(true);
  };

  const handleFileSelect = (file) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showError('Only JPEG, PNG, and WebP images are supported.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showError('Image must be smaller than 5 MB.');
      return;
    }
    setImageFile(file);
  };

  const handleSubmitDonation = async (e) => {
    e.preventDefault();
    if (!editingDonation && !Object.values(checklist).every(Boolean)) {
      showError('Please confirm all 4 food safety checklist items before publishing.');
      return;
    }

    setSubmitting(true);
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
      if (!editingDonation) {
        formData.append('safetyChecklist', JSON.stringify(checklist));
      }
      if (imageFile) formData.append('image', imageFile);

      if (editingDonation) {
        await donationService.updateDonation(editingDonation.id, formData);
        showSuccess('Donation batch updated successfully.');
      } else {
        await donationService.createDonation(formData);
        clearDraft(DRAFT_KEY);
        setDraftRestored(false);
        setNewBatch(EMPTY_BATCH(user?.address || ''));
        setChecklist(EMPTY_CHECKLIST);
        showSuccess('Surplus food batch published to the live network.');
      }

      setShowModal(false);
      setEditingDonation(null);
      setImageFile(null);
      await loadData();
    } catch (err) {
      showError(err.message || 'Failed to save donation batch.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkPublish = async (e) => {
    e.preventDefault();
    const validRows = bulkRows.filter((r) => r.title.trim() && Number(r.quantity) > 0);
    if (validRows.length === 0) {
      showError('Add at least one valid batch row with title and quantity.');
      return;
    }

    setBulkSubmitting(true);
    let ok = 0;
    let failed = 0;
    for (const row of validRows) {
      try {
        const fd = new FormData();
        fd.append('title', row.title.trim());
        fd.append('foodCategory', row.foodCategory);
        fd.append('quantity', String(Number(row.quantity)));
        fd.append('unit', row.unit);
        fd.append('expiresAt', new Date(DEFAULT_EXPIRY()).toISOString());
        fd.append('pickupAddress', user?.address || 'Address provided upon pickup');
        fd.append('packagingInfo', row.packagingInfo || 'Sealed food-grade containers');
        fd.append('storageRequirements', row.storageRequirements || 'Temperature-controlled');
        fd.append(
          'safetyChecklist',
          JSON.stringify({
            properlyPackaged: true,
            storedAtSafeTemp: true,
            withinSafeConsumptionWindow: true,
            noSpoilageSigns: true,
          })
        );
        await donationService.createDonation(fd);
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    setBulkSubmitting(false);
    if (ok > 0) {
      showSuccess(`Published ${ok} batch(es)${failed ? ` (${failed} failed)` : ''}.`);
      setBulkRows([{ title: '', foodCategory: 'Cooked Meals', quantity: '', unit: 'servings', packagingInfo: 'Sealed containers', storageRequirements: 'Keep temperature controlled' }]);
      await loadData();
    } else {
      showError(`All ${failed} batch(es) failed to publish. Check your pickup address and fields.`);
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
      showSuccess('Volunteer rating recorded.');
    } catch (err) {
      showError(err.message || 'Unable to submit volunteer rating.');
    }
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

  if (!isDonor) {
    return (
      <DashboardLayout roleLabel="Donor" title="Donor Hub" subtitle="Manage surplus food batches and NGO requests." sidebarItems={[]} activeSection="overview" onSectionChange={() => {}} metrics={[]}>
        <Card title="Donor Account Required">
          <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            Publishing donations and responding to NGO requests are restricted to authenticated Donor accounts.
          </p>
          <Button variant="secondary" onClick={() => onNavigate('admin-dashboard')}>Go to Admin Panel</Button>
        </Card>
      </DashboardLayout>
    );
  }

  const sidebarItems = [
    { id: 'overview', label: 'Active Listings', count: activeDonations.length },
    { id: 'bulk', label: 'Bulk Publish', count: bulkRows.length },
    { id: 'requests', label: 'Incoming Requests', count: pendingRequests.length },
    { id: 'deliveries', label: 'Pickup QR & Handoffs', count: deliveries.length },
    { id: 'history', label: 'History & Certificates', count: completedDonations.length },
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
      subtitle="Publish single or bulk surplus batches, edit eligible listings, and verify pickups via single-use QR codes."
      sidebarItems={sidebarItems}
      activeSection={section}
      onSectionChange={setSection}
      metrics={metrics}
      actions={<Button onClick={openCreateModal}>+ Publish Food Batch</Button>}
    >
      {feedback && (
        <div className="fc-alert fc-alert-success">
          <span>✓ {feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="fc-alert-close">×</button>
        </div>
      )}
      {errorMsg && (
        <div className="fc-alert fc-alert-error">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="fc-alert-close">×</button>
        </div>
      )}

      {loading ? (
        <Card><p style={{ color: 'var(--text-secondary)' }}>Loading your donor workspace...</p></Card>
      ) : section === 'overview' ? (
        <Card title="Active &amp; Recent Food Batches" subtitle="Edit, match, or cancel eligible listings directly.">
          {donations.length === 0 ? (
            <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)' }}>
              You haven&apos;t published any surplus batches yet. Click &ldquo;+ Publish Food Batch&rdquo; to start.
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
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <Button variant="secondary" size="sm" onClick={() => onNavigate('details', d.id)}>Details</Button>
                          {['AVAILABLE', 'REQUESTED'].includes(d.status) && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => openEditModal(d)}>Edit</Button>
                              <Button variant="ghost" size="sm" onClick={() => handleOpenRecommendations(d)}>Matches</Button>
                              <Button variant="ghost" size="sm" onClick={() => setCancelTarget(d)}>Cancel</Button>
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
      ) : section === 'bulk' ? (
        <Card
          title="Bulk Donation Publishing"
          subtitle="Publish multiple surplus batches at once (default 6-hour safe expiry window; adjust anytime from Active Listings)."
        >
          <form onSubmit={handleBulkPublish} className="form-stack">
            {bulkRows.map((row, idx) => (
              <div key={idx} className="info-strip" style={{ display: 'grid', gap: '0.6rem' }}>
                <div className="form-grid-2">
                  <Input
                    id={`bulk-title-${idx}`}
                    label={`Batch #${idx + 1} Title`}
                    value={row.title}
                    onChange={(e) => setBulkRows((prev) => prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r)))}
                    placeholder="e.g. Rice Trays"
                    required
                  />
                  <Select
                    id={`bulk-cat-${idx}`}
                    label="Category"
                    value={row.foodCategory}
                    onChange={(e) => setBulkRows((prev) => prev.map((r, i) => (i === idx ? { ...r, foodCategory: e.target.value } : r)))}
                    options={[
                      { value: 'Cooked Meals', label: 'Cooked Meals' },
                      { value: 'Bakery & Bread', label: 'Bakery & Bread' },
                      { value: 'Fresh Produce', label: 'Fresh Produce' },
                      { value: 'Dairy & Beverages', label: 'Dairy & Beverages' },
                      { value: 'Packaged Dry Goods', label: 'Packaged Dry Goods' },
                    ]}
                  />
                </div>
                <div className="form-grid-2">
                  <Input
                    id={`bulk-qty-${idx}`}
                    type="number"
                    min={1}
                    label="Quantity"
                    value={row.quantity}
                    onChange={(e) => setBulkRows((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))}
                    required
                  />
                  <Select
                    id={`bulk-unit-${idx}`}
                    label="Unit"
                    value={row.unit}
                    onChange={(e) => setBulkRows((prev) => prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)))}
                    options={[
                      { value: 'servings', label: 'servings' },
                      { value: 'kg', label: 'kg' },
                      { value: 'loaves', label: 'loaves' },
                      { value: 'boxes', label: 'boxes' },
                    ]}
                  />
                </div>
                {bulkRows.length > 1 && (
                  <div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setBulkRows((prev) => prev.filter((_, i) => i !== idx))}>
                      Remove Row
                    </Button>
                  </div>
                )}
              </div>
            ))}
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setBulkRows((prev) => [
                    ...prev,
                    { title: '', foodCategory: 'Cooked Meals', quantity: '', unit: 'servings', packagingInfo: 'Sealed containers', storageRequirements: 'Keep temperature controlled' },
                  ])
                }
              >
                + Add Batch Row
              </Button>
              <Button type="submit" disabled={bulkSubmitting}>
                {bulkSubmitting ? 'Publishing...' : `Publish ${bulkRows.length} Batch(es)`}
              </Button>
            </div>
          </form>
        </Card>
      ) : section === 'requests' ? (
        <Card title="Incoming NGO Requests" subtitle="Accepting one request atomically rejects competing requests.">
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
                      <div>Est. route time: <strong>~{del.estimatedArrivalMinutes} min</strong></div>
                    )}
                    <div>Live location sharing: <strong>{del.isLocationSharing ? 'Active' : 'Off'}</strong></div>
                    {del.status === 'DELIVERY_CONFIRMED' && del.volunteerId && !ratedIds[del.id] && (
                      <div className="info-strip" style={{ marginTop: '0.6rem', display: 'grid', gap: '0.45rem' }}>
                        <strong style={{ fontSize: '0.84rem' }}>Rate Volunteer Performance</strong>
                        <Select
                          id={`donor-rate-${del.id}`}
                          label="Rating"
                          value={String(ratingDrafts[del.id]?.rating ?? 5)}
                          onChange={(e) => setRatingDrafts((prev) => ({ ...prev, [del.id]: { ...(prev[del.id] || {}), rating: Number(e.target.value) } }))}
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
                          onChange={(e) => setRatingDrafts((prev) => ({ ...prev, [del.id]: { ...(prev[del.id] || { rating: 5 }), comment: e.target.value } }))}
                          placeholder="Punctuality, food handling..."
                        />
                        <Button size="sm" onClick={() => handleRateVolunteer(del.id)}>Submit Rating</Button>
                      </div>
                    )}
                    {ratedIds[del.id] && <div style={{ fontSize: '0.82rem', color: 'var(--color-forest)', fontWeight: 600 }}>✓ Rating submitted</div>}
                  </div>
                  {del.pickupQrToken ? (
                    <QrCodeDisplay
                      token={del.pickupQrToken}
                      label="Single-Use Pickup QR"
                      caption="Show this only to the assigned volunteer during physical pickup."
                    />
                  ) : (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      {del.pickupQrUsedAt ? `Pickup verified on ${new Date(del.pickupQrUsedAt).toLocaleString()}.` : 'Pickup QR token is no longer active.'}
                    </div>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      ) : (
        <Card
          title="Completed Deliveries &amp; Impact Reports"
          footer={
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>Export CSV</Button>
              {completedDonations.length > 0 && (
                <Button size="sm" onClick={handleDownloadCertificate}>Download Impact Certificate</Button>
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
                  <tr><th>Batch</th><th>Category</th><th>Quantity</th><th>Completed</th></tr>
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

      {/* Publish / Edit Modal with Offline Draft & Drag-and-Drop Photo Upload */}
      <Modal
        isOpen={showModal}
        onClose={() => { setShowModal(false); setEditingDonation(null); }}
        title={editingDonation ? 'Edit Surplus Food Batch' : 'Publish Surplus Food Batch'}
        footer={
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {!editingDonation && draftRestored && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  clearDraft(DRAFT_KEY);
                  setDraftRestored(false);
                  setNewBatch(EMPTY_BATCH(user?.address || ''));
                }}
              >
                Clear Draft
              </Button>
            )}
            <Button variant="secondary" onClick={() => { setShowModal(false); setEditingDonation(null); }}>Cancel</Button>
            <Button disabled={submitting} onClick={handleSubmitDonation}>
              {submitting ? 'Saving...' : editingDonation ? 'Save Changes' : 'Publish Batch'}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSubmitDonation} className="form-stack">
          {!editingDonation && draftRestored && (
            <div className="fc-alert fc-alert-success" style={{ fontSize: '0.8rem' }}>
              <span>Offline draft restored automatically.</span>
            </div>
          )}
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
              <div><strong>Suggested:</strong> {categorySuggestion.suggestedCategory} ({categorySuggestion.confidence} — confirm manually)</div>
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
            <Input id="don-qty" type="number" min={1} label="Quantity" value={newBatch.quantity} onChange={(e) => setNewBatch({ ...newBatch, quantity: e.target.value })} required />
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
          <Input id="don-addr" label="Pickup Address" value={newBatch.pickupAddress} onChange={(e) => setNewBatch({ ...newBatch, pickupAddress: e.target.value })} required />
          <Input id="don-pack" label="Packaging Information" value={newBatch.packagingInfo} onChange={(e) => setNewBatch({ ...newBatch, packagingInfo: e.target.value })} required />
          <Input id="don-storage" label="Storage Requirements" value={newBatch.storageRequirements} onChange={(e) => setNewBatch({ ...newBatch, storageRequirements: e.target.value })} required />
          <Input id="don-allergens" label="Allergen Notice (optional)" value={newBatch.allergenInfo} onChange={(e) => setNewBatch({ ...newBatch, allergenInfo: e.target.value })} />
          <Input id="don-desc" label="Description / Dietary Info (optional)" value={newBatch.description} onChange={(e) => setNewBatch({ ...newBatch, description: e.target.value })} />

          {/* Drag-and-Drop Image Upload with Live Preview */}
          <div>
            <span style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              Reference Photo (optional — JPEG/PNG/WebP, max 5 MB)
            </span>
            <label
              htmlFor="don-image"
              className={`fc-dropzone ${isDragging ? 'is-dragging' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFileSelect(e.dataTransfer.files?.[0]);
              }}
            >
              {imagePreviewUrl ? (
                <img src={imagePreviewUrl} alt="Upload preview" style={{ maxHeight: '140px', borderRadius: '8px', objectFit: 'cover' }} />
              ) : (
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Drag &amp; drop a photo here, or click to select
                </span>
              )}
              {imageFile && <span style={{ fontSize: '0.78rem', color: 'var(--color-forest)', fontWeight: 600 }}>{imageFile.name}</span>}
              <input
                id="don-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
              />
            </label>
          </div>

          {!editingDonation && (
            <div className="info-strip" style={{ display: 'grid', gap: '0.45rem', fontSize: '0.85rem' }}>
              <strong>Mandatory Food Safety Checklist</strong>
              {[
                ['properlyPackaged', 'Food is properly sealed and packaged for transport'],
                ['storedAtSafeTemp', 'Food has been stored at a safe temperature'],
                ['withinSafeConsumptionWindow', 'Food is within its safe-consumption deadline'],
                ['noSpoilageSigns', 'No signs of spoilage, odour, or contamination'],
              ].map(([key, label]) => (
                <label key={key} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" checked={checklist[key]} onChange={(e) => setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          )}
        </form>
      </Modal>

      {/* Recommendations Modal */}
      <Modal isOpen={Boolean(recModal)} onClose={() => setRecModal(null)} title={`Matched NGOs — ${recModal?.donation?.title || ''}`} footer={<Button onClick={() => setRecModal(null)}>Close</Button>}>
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
                  {(item.reasons || []).map((r, i) => (<li key={i}>{r}</li>))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Cancel Confirmation Modal */}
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
          Cancel <strong>{cancelTarget?.title}</strong>? All pending NGO requests for this batch will be rejected automatically.
        </p>
      </Modal>
    </DashboardLayout>
  );
}

export default DonorDashboardPage;
