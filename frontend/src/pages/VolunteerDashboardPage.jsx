import React, { useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import DashboardLayout from '../layouts/DashboardLayout';
import { Card, Badge, Button, Input } from '../components/ui';
import DeliveryMap from '../components/DeliveryMap';
import QrScanner from '../components/QrScanner';
import { useAuth } from '../context/AuthContext';
import * as deliveryService from '../services/deliveryService';

function formatClockTime(isoOrDate) {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function VolunteerDashboardPage({ onNavigate }) {
  const { user } = useAuth();
  const isVolunteer = user?.role === 'VOLUNTEER';
  const [section, setSection] = useState('available');
  const [availableTasks, setAvailableTasks] = useState([]);
  const [myDeliveries, setMyDeliveries] = useState([]);
  const [selectedDelivery, setSelectedDelivery] = useState(null);
  const [route, setRoute] = useState(null);
  const [liveLocation, setLiveLocation] = useState(null);
  const [gpsConsent, setGpsConsent] = useState(false);
  const [isSharingGps, setIsSharingGps] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [ratingSummary, setRatingSummary] = useState(null);
  const watchIdRef = useRef(null);
  const lastPushAtRef = useRef(0);
  const isSharingGpsRef = useRef(false);

  useEffect(() => {
    isSharingGpsRef.current = isSharingGps;
  }, [isSharingGps]);

  const showSuccess = (msg) => {
    setErrorMsg('');
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 4500);
  };

  const showError = (msg) => {
    setFeedback('');
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(''), 5500);
  };

  const loadData = useCallback(async () => {
    if (!isVolunteer) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [availRes, myRes] = await Promise.all([
        deliveryService.getAvailableTasks(),
        deliveryService.getMyDeliveries(),
      ]);
      const avail = availRes?.tasks || [];
      const mine = myRes?.deliveries || [];
      setAvailableTasks(avail);
      setMyDeliveries(mine);

      const active =
        mine.find((d) => ['VOLUNTEER_ASSIGNED', 'PICKUP_CONFIRMED', 'IN_TRANSIT'].includes(d.status)) ||
        mine[0] ||
        null;
      setSelectedDelivery((prev) =>
        prev ? mine.find((d) => d.id === prev.id) || active : active
      );
    } catch (err) {
      showError(err.message || 'Failed to load volunteer tasks.');
    } finally {
      setLoading(false);
    }
  }, [isVolunteer]);

  useEffect(() => {
    loadData();
    if (isVolunteer && user?.volunteerProfile?.id) {
      deliveryService
        .getVolunteerRating(user.volunteerProfile.id)
        .then((res) => setRatingSummary(res))
        .catch(() => {});
    }
  }, [loadData, isVolunteer, user?.volunteerProfile?.id]);

  // Hydrate persisted live GPS state when switching deliveries
  useEffect(() => {
    if (!selectedDelivery?.id) {
      if (!isSharingGpsRef.current) setLiveLocation(null);
      return;
    }
    if (
      !isSharingGpsRef.current &&
      selectedDelivery.isLocationSharing &&
      selectedDelivery.lastVolunteerLat != null &&
      selectedDelivery.lastVolunteerLng != null
    ) {
      setLiveLocation({
        lat: Number(Number(selectedDelivery.lastVolunteerLat).toFixed(6)),
        lng: Number(Number(selectedDelivery.lastVolunteerLng).toFixed(6)),
        isSharing: true,
        updatedAt: formatClockTime(selectedDelivery.lastLocationUpdatedAt),
        name: user?.fullName || 'Volunteer Live GPS',
      });
    }
  }, [
    selectedDelivery?.id,
    selectedDelivery?.isLocationSharing,
    selectedDelivery?.lastVolunteerLat,
    selectedDelivery?.lastVolunteerLng,
    selectedDelivery?.lastLocationUpdatedAt,
    user?.fullName,
  ]);

  // Fetch route & subscribe to Socket.IO room for the selected delivery
  useEffect(() => {
    if (!selectedDelivery?.id) {
      setRoute(null);
      return () => {};
    }

    let cancelled = false;
    deliveryService
      .getDeliveryRoute(selectedDelivery.id)
      .then((res) => {
        if (!cancelled) setRoute(res?.route || null);
      })
      .catch(() => {});

    const socketOrigin =
      import.meta.env.VITE_SOCKET_URL ||
      (typeof window !== 'undefined' ? window.location.origin : '');
    const socket = io(socketOrigin, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      socket.emit('delivery:join', { deliveryId: selectedDelivery.id });
    });

    socket.on('delivery:location_updated', (payload) => {
      if (!cancelled && payload.deliveryId === selectedDelivery.id && !isSharingGpsRef.current) {
        setLiveLocation({
          lat: Number(Number(payload.latitude).toFixed(6)),
          lng: Number(Number(payload.longitude).toFixed(6)),
          isSharing: true,
          updatedAt: formatClockTime(payload.updatedAt),
          name: user?.fullName || 'Volunteer Live GPS',
        });
      }
    });

    socket.on('delivery:location_stopped', (payload) => {
      if (!cancelled && payload.deliveryId === selectedDelivery.id) {
        setLiveLocation(null);
        setIsSharingGps(false);
      }
    });

    return () => {
      cancelled = true;
      socket.emit('delivery:leave', { deliveryId: selectedDelivery.id });
      socket.disconnect();
    };
  }, [selectedDelivery?.id, user?.fullName]);

  // 4-second authenticated HTTP polling fallback (keeps map synced if WebSockets drop)
  useEffect(() => {
    const isActive =
      selectedDelivery &&
      ['VOLUNTEER_ASSIGNED', 'PICKUP_CONFIRMED', 'IN_TRANSIT'].includes(selectedDelivery.status);
    if (!isActive || isSharingGps) return () => {};

    let cancelled = false;
    const poll = async () => {
      try {
        const loc = await deliveryService.getDeliveryLiveLocation(selectedDelivery.id);
        if (cancelled || !loc) return;
        if (loc.isLocationSharing && loc.latitude != null && loc.longitude != null) {
          setLiveLocation({
            lat: Number(Number(loc.latitude).toFixed(6)),
            lng: Number(Number(loc.longitude).toFixed(6)),
            isSharing: true,
            updatedAt: formatClockTime(loc.updatedAt),
            name: loc.volunteerName || user?.fullName || 'Volunteer Live GPS',
          });
        } else if (!isSharingGps) {
          setLiveLocation(null);
        }
      } catch {
        // Silent retry on next poll interval
      }
    };

    poll();
    const timer = setInterval(poll, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [selectedDelivery?.id, selectedDelivery?.status, isSharingGps, user?.fullName]);

  // Cleanup geolocation watch on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleAcceptTask = async (deliveryId) => {
    try {
      await deliveryService.acceptTask(deliveryId);
      showSuccess('Delivery task claimed. Navigate to Active Deliveries to track and verify pickup.');
      setSection('assigned');
      await loadData();
    } catch (err) {
      showError(err.message || 'Unable to accept task.');
    }
  };

  const handleStartGps = () => {
    if (!selectedDelivery) return;
    if (!gpsConsent) {
      showError('Please check the explicit consent box before sharing live GPS.');
      return;
    }
    if (!navigator.geolocation) {
      showError('Geolocation is not supported in this browser.');
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const latitude = Number(pos.coords.latitude.toFixed(6));
        const longitude = Number(pos.coords.longitude.toFixed(6));
        const accuracy = typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : null;
        const updatedAt = formatClockTime(pos.timestamp || Date.now());

        setIsSharingGps(true);
        setLiveLocation({
          lat: latitude,
          lng: longitude,
          accuracy,
          updatedAt,
          name: user?.fullName || 'Volunteer Live GPS',
          isSharing: true,
        });

        // Throttle DB/Socket broadcasts to at most once every 3 seconds
        const now = Date.now();
        if (now - lastPushAtRef.current < 3000) return;
        lastPushAtRef.current = now;

        try {
          await deliveryService.updateVolunteerLocation(selectedDelivery.id, {
            latitude,
            longitude,
            consentGranted: true,
          });
        } catch (err) {
          showError(err.message || 'Failed to sync GPS coordinates.');
        }
      },
      (err) => {
        showError(`GPS unavailable: ${err.message}`);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );
  };

  const handleStopGps = async () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (selectedDelivery) {
      try {
        await deliveryService.stopVolunteerLocation(selectedDelivery.id);
      } catch {
        // ignore if already stopped
      }
    }
    setIsSharingGps(false);
    setLiveLocation(null);
    showSuccess('Live GPS sharing stopped.');
  };

  const handleConfirmPickup = async () => {
    if (!selectedDelivery || !qrInput.trim()) return;
    try {
      await deliveryService.confirmPickup(selectedDelivery.id, qrInput.trim());
      setQrInput('');
      showSuccess('Pickup confirmed via single-use QR token.');
      await loadData();
    } catch (err) {
      showError(err.message || 'Invalid pickup QR token.');
    }
  };

  const handleStartTransit = async () => {
    if (!selectedDelivery) return;
    try {
      await deliveryService.startTransit(selectedDelivery.id);
      showSuccess('Delivery marked as in transit.');
      await loadData();
    } catch (err) {
      showError(err.message || 'Unable to start transit.');
    }
  };

  const handleConfirmDelivery = async () => {
    if (!selectedDelivery || !qrInput.trim()) return;
    try {
      await deliveryService.confirmDelivery(selectedDelivery.id, qrInput.trim());
      setQrInput('');
      handleStopGps();
      showSuccess('Delivery confirmed via single-use QR token. Location sharing stopped automatically.');
      await loadData();
    } catch (err) {
      showError(err.message || 'Invalid delivery QR token.');
    }
  };

  if (!isVolunteer) {
    return (
      <DashboardLayout
        roleLabel="Volunteer"
        title="Volunteer Dispatch"
        subtitle="Accept food rescue deliveries, share live GPS with consent, and confirm QR handoffs."
        sidebarItems={[]}
        activeSection="available"
        onSectionChange={() => {}}
        metrics={[]}
      >
        <Card title="Volunteer Account Required">
          <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            Accepting delivery tasks and confirming QR handoffs require an authenticated Volunteer account.
          </p>
          <Button variant="secondary" onClick={() => onNavigate('admin-dashboard')}>
            Go to Admin Panel
          </Button>
        </Card>
      </DashboardLayout>
    );
  }

  const activeDeliveries = myDeliveries.filter((d) =>
    ['VOLUNTEER_ASSIGNED', 'PICKUP_CONFIRMED', 'IN_TRANSIT'].includes(d.status)
  );
  const completedDeliveries = myDeliveries.filter((d) => d.status === 'DELIVERY_CONFIRMED');

  const sidebarItems = [
    { id: 'available', label: 'Available Tasks', count: availableTasks.length },
    { id: 'assigned', label: 'Active Deliveries', count: activeDeliveries.length },
    { id: 'history', label: 'Completed', count: completedDeliveries.length },
  ];

  const metrics = [
    { label: 'Available Tasks', value: String(availableTasks.length), note: 'Ready to claim' },
    { label: 'Active Deliveries', value: String(activeDeliveries.length), note: 'In progress' },
    { label: 'Completed', value: String(completedDeliveries.length), note: 'QR verified' },
    {
      label: 'Avg Rating',
      value: ratingSummary?.averageRating ? `${ratingSummary.averageRating} ★` : '—',
      note: ratingSummary?.totalRatings ? `${ratingSummary.totalRatings} review(s)` : 'No ratings yet',
    },
  ];

  return (
    <DashboardLayout
      roleLabel="Volunteer"
      title={user?.fullName || 'Volunteer Dispatch'}
      subtitle="Claim available rescue tasks, share live location with explicit consent, and verify handoffs via single-use QR codes."
      sidebarItems={sidebarItems}
      activeSection={section}
      onSectionChange={setSection}
      metrics={metrics}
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
        <Card><p style={{ color: 'var(--text-secondary)' }}>Loading delivery tasks...</p></Card>
      ) : section === 'available' ? (
        availableTasks.length === 0 ? (
          <Card title="No Open Pickup Tasks">
            <p style={{ color: 'var(--text-secondary)' }}>
              All requested deliveries are currently assigned. Check back shortly.
            </p>
          </Card>
        ) : (
          <div className="grid-2">
            {availableTasks.map((task) => (
              <Card
                key={task.id}
                title={task.donation?.title || 'Surplus Pickup Task'}
                subtitle={`${task.donation?.donor?.organizationName || 'Verified Donor'}`}
                badge={<Badge tone="terracotta">Open</Badge>}
                footer={
                  <Button size="sm" onClick={() => handleAcceptTask(task.id)}>
                    Accept Delivery Task
                  </Button>
                }
              >
                <div style={{ display: 'grid', gap: '0.35rem', fontSize: '0.86rem' }}>
                  <div><strong>Pickup:</strong> {task.pickupAddress}</div>
                  <div><strong>Drop-off:</strong> {task.deliveryAddress}</div>
                  {task.estimatedArrivalMinutes && (
                    <div><strong>Est. time:</strong> ~{task.estimatedArrivalMinutes} min</div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )
      ) : section === 'assigned' ? (
        !selectedDelivery ? (
          <Card title="No Active Delivery Selected">
            <p style={{ color: 'var(--text-secondary)' }}>
              Accept an available delivery task to start live tracking and QR verification.
            </p>
          </Card>
        ) : (
          <div style={{ display: 'grid', gap: '1.25rem' }}>
            {activeDeliveries.length > 1 && (
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {activeDeliveries.map((d) => (
                  <Button
                    key={d.id}
                    size="sm"
                    variant={selectedDelivery.id === d.id ? 'primary' : 'secondary'}
                    onClick={() => setSelectedDelivery(d)}
                  >
                    {d.donation?.title || 'Delivery'}
                  </Button>
                ))}
              </div>
            )}

            <Card
              title={selectedDelivery.donation?.title || 'Active Delivery'}
              subtitle={`${selectedDelivery.pickupAddress} → ${selectedDelivery.deliveryAddress}`}
              badge={<Badge tone="forest">{selectedDelivery.status}</Badge>}
            >
              <DeliveryMap
                key={selectedDelivery.id}
                pickup={{
                  lat: selectedDelivery.pickupLatitude,
                  lng: selectedDelivery.pickupLongitude,
                  name: selectedDelivery.donation?.donor?.organizationName || 'Pickup Kitchen',
                  address: selectedDelivery.pickupAddress,
                }}
                delivery={{
                  lat: selectedDelivery.deliveryLatitude,
                  lng: selectedDelivery.deliveryLongitude,
                  name: 'Recipient NGO',
                  address: selectedDelivery.deliveryAddress,
                }}
                volunteerLocation={liveLocation}
                route={route}
                height="380px"
              />

              <div className="info-strip" style={{ marginTop: '1rem', display: 'grid', gap: '0.65rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.86rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={gpsConsent}
                      onChange={(e) => setGpsConsent(e.target.checked)}
                    />
                    <span>I consent to sharing my live device GPS for this delivery</span>
                  </label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {isSharingGps ? (
                      <Button variant="secondary" size="sm" onClick={handleStopGps}>Stop GPS Sharing</Button>
                    ) : (
                      <Button size="sm" disabled={!gpsConsent} onClick={handleStartGps}>Start Live GPS</Button>
                    )}
                  </div>
                </div>
                {route?.fallbackReason && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {route.fallbackReason}
                  </div>
                )}
              </div>
            </Card>

            <Card title="Handover Verification (Single-Use QR Token)">
              <div className="form-stack">
                {selectedDelivery.status === 'VOLUNTEER_ASSIGNED' && (
                  <>
                    <QrScanner
                      buttonLabel="Scan Pickup QR with Camera"
                      onScan={(token) => setQrInput(token)}
                    />
                    <Input
                      id="pickup-qr"
                      label="Donor Pickup QR Token"
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="Scan or paste donor's 64-char pickup token"
                    />
                    <Button disabled={!qrInput.trim()} onClick={handleConfirmPickup}>
                      Confirm Pickup
                    </Button>
                  </>
                )}
                {selectedDelivery.status === 'PICKUP_CONFIRMED' && (
                  <Button onClick={handleStartTransit}>
                    Start Transit to NGO
                  </Button>
                )}
                {['PICKUP_CONFIRMED', 'IN_TRANSIT'].includes(selectedDelivery.status) && (
                  <>
                    <QrScanner
                      buttonLabel="Scan Delivery QR with Camera"
                      onScan={(token) => setQrInput(token)}
                    />
                    <Input
                      id="delivery-qr"
                      label="NGO Delivery QR Token"
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="Scan or paste NGO's 64-char delivery token"
                    />
                    <Button disabled={!qrInput.trim()} onClick={handleConfirmDelivery}>
                      Confirm Final Delivery
                    </Button>
                  </>
                )}
                {selectedDelivery.status === 'DELIVERY_CONFIRMED' && (
                  <p style={{ color: 'var(--color-forest)', fontWeight: 600 }}>
                    ✓ This delivery has been verified and completed.
                  </p>
                )}
              </div>
            </Card>
          </div>
        )
      ) : (
        <Card title="Completed Deliveries">
          {completedDeliveries.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)' }}>You haven&apos;t completed any deliveries yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Route</th>
                    <th>Delivered At</th>
                  </tr>
                </thead>
                <tbody>
                  {completedDeliveries.map((d) => (
                    <tr key={d.id}>
                      <td><strong>{d.donation?.title || 'Delivery'}</strong></td>
                      <td style={{ fontSize: '0.84rem' }}>{d.pickupAddress} → {d.deliveryAddress}</td>
                      <td>{d.deliveredAt ? new Date(d.deliveredAt).toLocaleString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </DashboardLayout>
  );
}

export default VolunteerDashboardPage;
