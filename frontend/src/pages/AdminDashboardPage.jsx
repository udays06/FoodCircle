import React, { useState, useEffect, useCallback } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import { Card, Badge, Button, Input, Modal } from '../components/ui';
import { downloadCsv } from '../utils/csvExport';
import { useToast } from '../context/ToastContext';
import * as adminService from '../services/adminService';

function getProfileInfo(user) {
  if (user.role === 'NGO' && user.ngoProfile) {
    return {
      profileId: user.ngoProfile.id,
      displayName: user.ngoProfile.organizationName || user.fullName,
      subtitle: `${user.ngoProfile.serviceArea || 'N/A'} • ${user.ngoProfile.registrationNumber || 'No Reg#'}`,
      verificationStatus: user.ngoProfile.verificationStatus || 'PENDING',
    };
  }
  if (user.role === 'DONOR' && user.donorProfile) {
    return {
      profileId: user.donorProfile.id,
      displayName: user.donorProfile.organizationName || user.fullName,
      subtitle: `${user.donorProfile.businessType || 'Donor'} • ${user.donorProfile.address || ''}`,
      verificationStatus: user.donorProfile.verificationStatus || 'PENDING',
    };
  }
  if (user.role === 'VOLUNTEER' && user.volunteerProfile) {
    return {
      profileId: user.volunteerProfile.id,
      displayName: user.fullName,
      subtitle: `${user.volunteerProfile.serviceArea || 'Courier'} • ${user.volunteerProfile.vehicleType || 'No vehicle listed'}`,
      verificationStatus: user.volunteerProfile.verificationStatus || 'PENDING',
    };
  }
  return {
    profileId: null,
    displayName: user.fullName,
    subtitle: user.email,
    verificationStatus: user.role === 'ADMIN' ? 'APPROVED' : 'PENDING',
  };
}

export function AdminDashboardPage() {
  const { showToast } = useToast();
  const [section, setSection] = useState('users');
  const [users, setUsers] = useState([]);
  const [donations, setDonations] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [reports, setReports] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [stats, setStats] = useState(null);
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Confirm modal state for Block Forever / Delete
  const [actionModal, setActionModal] = useState(null); // { type: 'block' | 'delete', user }
  const [blockReason, setBlockReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const showSuccess = (msg) => {
    setErrorMsg('');
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 4500);
  };

  const showError = (msg) => {
    setFeedback('');
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(''), 5000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, usersRes, donRes, delRes, repRes, logRes] = await Promise.all([
        adminService.getDashboardStats(),
        adminService.getUsers({ page: 1, limit: 100, role: roleFilter, search }),
        adminService.getDonations({ page: 1, limit: 50 }),
        adminService.getDeliveries({ page: 1, limit: 50 }),
        adminService.getReports({ page: 1, limit: 50 }),
        adminService.getAuditLogs({ page: 1, limit: 30 }),
      ]);
      setStats(statsRes.stats || null);
      setUsers(usersRes.users || []);
      setDonations(donRes.donations || []);
      setDeliveries(delRes.deliveries || []);
      setReports(repRes.reports || []);
      setAuditLogs(logRes.logs || []);
    } catch (err) {
      showError(err.message || 'Failed to load admin data from database.');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, search]);

  const handleReviewReport = async (reportId, status, cancelDonation = false) => {
    try {
      await adminService.reviewReport(reportId, {
        status,
        adminNotes: `Reviewed as ${status} via Admin Panel`,
        cancelDonation,
      });
      showSuccess(`Report marked as ${status}.`);
      showToast(`Report updated to ${status}.`, 'success');
      await loadAll();
    } catch (err) {
      showError(err.message || 'Failed to review report.');
    }
  };

  const handleExportAuditCsv = () => {
    downloadCsv(
      'foodcircle-audit-logs.csv',
      [
        { label: 'Action', key: 'action' },
        { label: 'Target Type', key: 'targetType' },
        { label: 'Target ID', key: 'targetId' },
        { label: 'Timestamp', value: (r) => new Date(r.createdAt).toISOString() },
      ],
      auditLogs
    );
    showToast('Audit logs exported to CSV.', 'success');
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleVerifyDecision = async (targetUser, status) => {
    const info = getProfileInfo(targetUser);
    if (!info.profileId) {
      showError('Profile record not found for this user.');
      return;
    }

    try {
      const notes = status === 'APPROVED' ? 'Approved by administrator' : 'Rejected by administrator';
      if (targetUser.role === 'NGO') {
        await adminService.verifyNgo(info.profileId, { status, notes });
      } else if (targetUser.role === 'DONOR') {
        await adminService.verifyDonor(info.profileId, { status, notes });
      } else if (targetUser.role === 'VOLUNTEER') {
        await adminService.verifyVolunteer(info.profileId, { status, notes });
      }
      showSuccess(`${targetUser.role} "${info.displayName}" marked as ${status}.`);
      await loadAll();
    } catch (err) {
      showError(err.message || 'Failed to update verification status.');
    }
  };

  const handleConfirmAction = async () => {
    if (!actionModal) return;
    setSubmitting(true);
    try {
      if (actionModal.type === 'block') {
        await adminService.blockUserForever(
          actionModal.user.id,
          blockReason.trim() || 'Permanently blocked by administrator'
        );
        showSuccess(`"${actionModal.user.fullName}" (${actionModal.user.email}) has been permanently blocked.`);
      } else if (actionModal.type === 'delete') {
        await adminService.deleteUser(actionModal.user.id);
        showSuccess(`"${actionModal.user.fullName}" (${actionModal.user.email}) has been permanently deleted.`);
      }
      setActionModal(null);
      setBlockReason('');
      await loadAll();
    } catch (err) {
      showError(err.message || 'Action failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingAccounts = users.filter((u) => {
    if (u.role === 'ADMIN' || u.isBlockedForever) return false;
    return getProfileInfo(u).verificationStatus === 'PENDING';
  });

  const manageableUsers = users.filter((u) => u.role !== 'ADMIN');

  const sidebarItems = [
    { id: 'users', label: 'Manage Accounts', count: manageableUsers.length },
    { id: 'verifications', label: 'Verification Queue', count: stats?.pendingVerifications ?? pendingAccounts.length },
    { id: 'reports', label: 'Safety Reports', count: reports.filter((r) => r.status === 'OPEN').length },
    { id: 'deliveries', label: 'Deliveries', count: deliveries.length },
    { id: 'donations', label: 'Network Donations', count: donations.length },
    { id: 'audit', label: 'Audit Trail', count: auditLogs.length },
  ];

  const metrics = [
    { label: 'Total Accounts', value: String(stats?.totalUsers ?? users.length), note: `${stats?.totalDonors ?? 0}D • ${stats?.totalNgos ?? 0}N • ${stats?.totalVolunteers ?? 0}V` },
    { label: 'Pending Verifications', value: String(stats?.pendingVerifications ?? pendingAccounts.length), note: 'NGOs, Donors, Volunteers' },
    { label: 'Blocked Forever', value: String(stats?.blockedUsers ?? 0), note: 'Permanent bans' },
    { label: 'Active Deliveries', value: String(stats?.activeDeliveries ?? 0), note: 'Live GPS tracking' },
  ];

  return (
    <DashboardLayout
      roleLabel="Admin"
      title="Admin Panel &amp; Account Control"
      subtitle="Verify NGOs, Donors, and Volunteers, permanently block violators, or delete accounts directly from the database."
      sidebarItems={sidebarItems}
      activeSection={section}
      onSectionChange={setSection}
      metrics={metrics}
      actions={
        <Button variant="secondary" size="sm" onClick={loadAll} disabled={loading}>
          {loading ? 'Refreshing...' : '↻ Refresh DB'}
        </Button>
      }
    >
      {feedback && (
        <div style={{ backgroundColor: 'var(--color-mint)', border: '1px solid var(--color-mint-border)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.88rem', color: 'var(--color-forest)', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <span>✓ {feedback}</span>
          <button type="button" onClick={() => setFeedback('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 'bold' }}>×</button>
        </div>
      )}

      {errorMsg && (
        <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.35)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.88rem', color: '#ef4444', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <span>⚠ {errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 'bold' }}>×</button>
        </div>
      )}

      {section === 'users' && (
        <Card
          title="All Registered Accounts (NGOs, Donors, Volunteers)"
          subtitle="Verify accounts, reject applications, block users forever, or delete them permanently."
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div className="geo-pills">
              {[
                { val: '', label: 'All Roles' },
                { val: 'NGO', label: 'NGOs' },
                { val: 'DONOR', label: 'Donors' },
                { val: 'VOLUNTEER', label: 'Volunteers' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`geo-filter-pill ${roleFilter === opt.val ? 'is-active' : ''}`}
                  onClick={() => setRoleFilter(opt.val)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div style={{ minWidth: '240px' }}>
              <Input
                id="admin-user-search"
                label="Search User"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name or email..."
              />
            </div>
          </div>

          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Role</th>
                  <th>Verification</th>
                  <th>Status</th>
                  <th>Admin Actions</th>
                </tr>
              </thead>
              <tbody>
                {manageableUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '1.25rem' }}>
                      {loading ? 'Loading accounts from database...' : 'No matching accounts found.'}
                    </td>
                  </tr>
                ) : (
                  manageableUsers.map((u) => {
                    const info = getProfileInfo(u);
                    return (
                      <tr key={u.id}>
                        <td>
                          <strong>{info.displayName}</strong>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                            {u.email} • {u.phone || 'No phone'}
                          </div>
                        </td>
                        <td>
                          <Badge tone="neutral">{u.role}</Badge>
                        </td>
                        <td>
                          <Badge
                            tone={
                              info.verificationStatus === 'APPROVED'
                                ? 'forest'
                                : info.verificationStatus === 'REJECTED'
                                ? 'terracotta'
                                : 'mint'
                            }
                          >
                            {info.verificationStatus}
                          </Badge>
                        </td>
                        <td>
                          {u.isBlockedForever ? (
                            <Badge tone="terracotta">Blocked Forever</Badge>
                          ) : u.isActive ? (
                            <Badge tone="mint">Active</Badge>
                          ) : (
                            <Badge tone="neutral">Suspended</Badge>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {!u.isBlockedForever && info.verificationStatus !== 'APPROVED' && (
                              <Button
                                size="sm"
                                onClick={() => handleVerifyDecision(u, 'APPROVED')}
                              >
                                Verify
                              </Button>
                            )}
                            {!u.isBlockedForever && info.verificationStatus !== 'REJECTED' && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleVerifyDecision(u, 'REJECTED')}
                              >
                                Reject
                              </Button>
                            )}
                            {!u.isBlockedForever && (
                              <Button
                                variant="secondary"
                                size="sm"
                                style={{ color: '#c2410c', borderColor: 'rgba(234, 88, 12, 0.4)' }}
                                onClick={() => setActionModal({ type: 'block', user: u })}
                              >
                                Block Forever
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              style={{ color: '#dc2626' }}
                              onClick={() => setActionModal({ type: 'delete', user: u })}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {section === 'verifications' && (
        <Card
          title="Pending Verification Queue"
          subtitle="Approve or reject newly registered NGOs, Donors, and Volunteers."
        >
          {pendingAccounts.length === 0 ? (
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              No pending verification requests. All accounts have been reviewed.
            </p>
          ) : (
            <div className="form-stack">
              {pendingAccounts.map((u) => {
                const info = getProfileInfo(u);
                return (
                  <div
                    key={u.id}
                    className="info-strip"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <strong>{info.displayName}</strong>
                        <Badge tone="forest">{u.role}</Badge>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                        {u.email} • {info.subtitle}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <Button size="sm" onClick={() => handleVerifyDecision(u, 'APPROVED')}>
                        Approve &amp; Verify
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => handleVerifyDecision(u, 'REJECTED')}>
                        Reject
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        style={{ color: '#dc2626' }}
                        onClick={() => setActionModal({ type: 'delete', user: u })}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {section === 'donations' && (
        <Card title="Network Food Batches" subtitle="Live surplus donations stored in SQLite database.">
          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Batch / Donor</th>
                  <th>Category</th>
                  <th>Quantity</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {donations.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.title}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {d.donor?.organizationName || 'Donor'}
                      </div>
                    </td>
                    <td>{d.foodCategory}</td>
                    <td><strong>{d.quantity} {d.unit}</strong></td>
                    <td><Badge tone="mint">{d.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {section === 'reports' && (
        <Card title="Safety Reports Moderation" subtitle="Review reported donations and optionally cancel unsafe listings.">
          {reports.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>No safety reports submitted.</p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr><th>Reason</th><th>Details</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {reports.map((rep) => (
                    <tr key={rep.id}>
                      <td><strong>{rep.reason}</strong></td>
                      <td style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{rep.details || '—'}</td>
                      <td><Badge tone={rep.status === 'OPEN' ? 'terracotta' : 'mint'}>{rep.status}</Badge></td>
                      <td>
                        {rep.status === 'OPEN' ? (
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <Button size="sm" onClick={() => handleReviewReport(rep.id, 'ACTION_TAKEN', true)}>Cancel Batch</Button>
                            <Button variant="secondary" size="sm" onClick={() => handleReviewReport(rep.id, 'DISMISSED', false)}>Dismiss</Button>
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Reviewed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {section === 'deliveries' && (
        <Card title="Delivery Monitoring" subtitle="Live overview of pickup and drop-off statuses.">
          {deliveries.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>No deliveries recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr><th>Pickup</th><th>Destination</th><th>GPS</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {deliveries.map((del) => (
                    <tr key={del.id}>
                      <td style={{ fontSize: '0.84rem' }}>{del.pickupAddress}</td>
                      <td style={{ fontSize: '0.84rem' }}>{del.deliveryAddress}</td>
                      <td><Badge tone={del.isLocationSharing ? 'forest' : 'neutral'}>{del.isLocationSharing ? 'Live' : 'Off'}</Badge></td>
                      <td><Badge tone="mint">{del.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {section === 'audit' && (
        <Card
          title="Immutable Audit Trail"
          subtitle="Every verification, permanent block, and deletion logged in the database."
          footer={<Button variant="secondary" size="sm" onClick={handleExportAuditCsv}>Export Audit CSV</Button>}
        >
          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Details</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <Badge
                        tone={
                          log.action.includes('BLOCKED') || log.action.includes('DELETED') || log.action.includes('REJECTED')
                            ? 'terracotta'
                            : 'forest'
                        }
                      >
                        {log.action}
                      </Badge>
                    </td>
                    <td>{log.targetType}</td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {log.details ? JSON.stringify(log.details) : log.targetId}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Confirmation Modal for Permanent Block or Delete */}
      <Modal
        isOpen={Boolean(actionModal)}
        onClose={() => {
          setActionModal(null);
          setBlockReason('');
        }}
        title={
          actionModal?.type === 'block'
            ? 'Permanently Block Account?'
            : 'Permanently Delete Account?'
        }
        footer={
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button
              variant="secondary"
              onClick={() => {
                setActionModal(null);
                setBlockReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={submitting}
              style={{ backgroundColor: actionModal?.type === 'delete' ? '#dc2626' : '#c2410c', color: '#ffffff' }}
              onClick={handleConfirmAction}
            >
              {submitting
                ? 'Processing...'
                : actionModal?.type === 'block'
                ? 'Confirm Block Forever'
                : 'Confirm Permanent Delete'}
            </Button>
          </div>
        }
      >
        {actionModal && (
          <div className="form-stack">
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {actionModal.type === 'block' ? (
                <>
                  You are about to <strong>permanently block</strong> <strong>{actionModal.user.fullName}</strong> ({actionModal.user.email}, {actionModal.user.role}).
                  They will never be able to sign in again or re-register with this email.
                </>
              ) : (
                <>
                  You are about to <strong>permanently delete</strong> <strong>{actionModal.user.fullName}</strong> ({actionModal.user.email}, {actionModal.user.role}) and all associated profile records from the database. This cannot be undone.
                </>
              )}
            </p>

            {actionModal.type === 'block' && (
              <Input
                id="block-reason-input"
                label="Reason for Permanent Block"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g. Repeated policy violations or fraudulent listing"
              />
            )}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}

export default AdminDashboardPage;
