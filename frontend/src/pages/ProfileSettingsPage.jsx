import React, { useState, useEffect } from 'react';
import {
  PageContainer,
  Card,
  Input,
  Button,
  Badge,
} from '../components/ui';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import * as notificationService from '../services/notificationService';

export function ProfileSettingsPage({ onNavigate }) {
  const { theme, toggleTheme } = useTheme();
  const { user, updateProfile } = useAuth();
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    organization: user?.organizationName || '',
    address: user?.address || '',
    serviceArea: user?.serviceArea || '',
    vehicleType: user?.volunteerProfile?.vehicleType || '',
  });

  const [prefs, setPrefs] = useState({
    requestAlerts: true,
    deliveryAlerts: true,
    expiryAlerts: true,
    verificationAlerts: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    if (user) {
      setProfile({
        fullName: user.fullName || '',
        email: user.email || '',
        phone: user.phone || '',
        organization: user.organizationName || '',
        address: user.address || '',
        serviceArea: user.serviceArea || '',
        vehicleType: user.volunteerProfile?.vehicleType || '',
      });
    }
  }, [user]);

  useEffect(() => {
    if (!user) return () => {};
    let cancelled = false;
    notificationService
      .getPreferences()
      .then((res) => {
        if (!cancelled && res?.preferences) {
          setPrefs(res.preferences);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!user) {
    return (
      <PageContainer
        eyebrow="Account Settings"
        title="Sign In Required"
        subtitle="Please sign in to view or update your registered account details."
      >
        <Card title="Authentication Required">
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <Button onClick={() => onNavigate?.('login')}>Sign In</Button>
            <Button variant="secondary" onClick={() => onNavigate?.('signup')}>Register</Button>
          </div>
        </Card>
      </PageContainer>
    );
  }

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const updates = {
        fullName: profile.fullName.trim(),
        phone: profile.phone.trim(),
        address: profile.address.trim() || undefined,
      };
      if (user.role === 'DONOR' || user.role === 'NGO') {
        updates.organizationName = profile.organization.trim();
      }
      if (user.role === 'NGO' || user.role === 'VOLUNTEER') {
        updates.serviceArea = profile.serviceArea.trim() || undefined;
      }
      if (user.role === 'VOLUNTEER') {
        updates.vehicleType = profile.vehicleType.trim() || undefined;
      }
      await updateProfile(updates);
      setFeedback('Your profile details have been saved to the database.');
      setTimeout(() => setFeedback(''), 4000);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handlePrefToggle = async (key) => {
    const nextValue = !prefs[key];
    setPrefs((prev) => ({ ...prev, [key]: nextValue }));
    setSavingPrefs(true);
    setErrorMsg('');
    try {
      const res = await notificationService.updatePreferences({ [key]: nextValue });
      if (res?.preferences) setPrefs(res.preferences);
      setFeedback('Notification preference saved.');
      setTimeout(() => setFeedback(''), 3000);
    } catch (err) {
      setPrefs((prev) => ({ ...prev, [key]: !nextValue }));
      setErrorMsg(err.message || 'Failed to update notification preference.');
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <PageContainer
      eyebrow="Account Settings"
      title="Profile &amp; Preferences"
      subtitle="Manage your contact details, organization address, theme, and real notification preferences."
    >
      {feedback && (
        <div className="fc-alert fc-alert-success" style={{ marginBottom: '1.25rem' }}>
          <span>✓ {feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="fc-alert-close">×</button>
        </div>
      )}

      {errorMsg && (
        <div className="fc-alert fc-alert-error" style={{ marginBottom: '1.25rem' }}>
          <span>⚠ {errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="fc-alert-close">×</button>
        </div>
      )}

      <div className="grid-2">
        <Card
          title="Registered Account Details"
          badge={<Badge tone="mint">{user.role}</Badge>}
        >
          <form onSubmit={handleSave} className="form-stack">
            <Input
              id="profile-name"
              label="Full Name"
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
            />

            {(user.role === 'DONOR' || user.role === 'NGO') && (
              <Input
                id="profile-org"
                label="Organization / Kitchen Name"
                value={profile.organization}
                onChange={(e) => setProfile({ ...profile, organization: e.target.value })}
              />
            )}

            <div className="form-grid-2">
              <Input
                id="profile-email"
                label="Email Address"
                value={profile.email}
                disabled
              />
              <Input
                id="profile-phone"
                label="Phone Number"
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              />
            </div>

            <Input
              id="profile-addr"
              label="Physical Address / Facility Location"
              value={profile.address}
              onChange={(e) => setProfile({ ...profile, address: e.target.value })}
            />

            {(user.role === 'NGO' || user.role === 'VOLUNTEER') && (
              <Input
                id="profile-area"
                label="Service Area"
                value={profile.serviceArea}
                onChange={(e) => setProfile({ ...profile, serviceArea: e.target.value })}
              />
            )}

            {user.role === 'VOLUNTEER' && (
              <Input
                id="profile-vehicle"
                label="Vehicle Type"
                value={profile.vehicleType}
                onChange={(e) => setProfile({ ...profile, vehicleType: e.target.value })}
                placeholder="e.g. Scooter, Van, Bicycle"
              />
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </Card>

        <div className="form-stack">
          <Card title="Interface Appearance">
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Switch between Light and Dark interface modes according to your preference.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div>
                <strong>Active Theme</strong>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Currently using {theme === 'light' ? 'Light Mode' : 'Dark Mode'}
                </div>
              </div>
              <Button variant="secondary" onClick={toggleTheme}>
                Switch to {theme === 'light' ? 'Dark' : 'Light'} Mode
              </Button>
            </div>
          </Card>

          <Card title="Notification Preferences">
            <div style={{ display: 'grid', gap: '0.75rem', fontSize: '0.88rem' }}>
              {[
                ['requestAlerts', 'Instant alerts when an NGO requests a food batch or a donor responds'],
                ['deliveryAlerts', 'Live dispatch and courier handover updates'],
                ['expiryAlerts', 'Urgent alerts when food approaches its expiry deadline'],
                ['verificationAlerts', 'Account verification status changes'],
              ].map(([key, label]) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    disabled={savingPrefs}
                    checked={Boolean(prefs[key])}
                    onChange={() => handlePrefToggle(key)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}

export default ProfileSettingsPage;
