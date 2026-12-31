import React, { useState, useEffect, useCallback } from 'react';
import { PageContainer, Card, Badge, Button } from '../components/ui';
import * as notificationService from '../services/notificationService';

export function NotificationsPage({ onUnreadChange }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await notificationService.getNotifications({ unreadOnly, limit: 50 });
      setNotifications(res.notifications || []);
      const count = res.unreadCount ?? 0;
      setUnreadCount(count);
      if (onUnreadChange) onUnreadChange(count);
    } catch (err) {
      setError(err.message || 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, onUnreadChange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMarkRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      await loadData();
    } catch (err) {
      setError(err.message || 'Unable to mark notification as read.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setFeedback('All notifications marked as read.');
      setTimeout(() => setFeedback(''), 3500);
      await loadData();
    } catch (err) {
      setError(err.message || 'Unable to mark all notifications as read.');
    }
  };

  return (
    <PageContainer
      eyebrow="Alerts & Activity"
      title={`Notifications${unreadCount > 0 ? ` (${unreadCount} Unread)` : ''}`}
      subtitle="Persistent and real-time updates for requests, deliveries, expiry warnings, and account verification."
      actions={
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button
            variant={unreadOnly ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setUnreadOnly((prev) => !prev)}
          >
            {unreadOnly ? 'Showing Unread' : 'Filter Unread'}
          </Button>
          {unreadCount > 0 && (
            <Button size="sm" onClick={handleMarkAllRead}>
              Mark All Read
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

      {loading ? (
        <Card>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>Loading notifications...</p>
        </Card>
      ) : notifications.length === 0 ? (
        <Card title={unreadOnly ? 'All Caught Up' : 'No Notifications Yet'}>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            {unreadOnly
              ? 'You have no unread alerts right now.'
              : 'Updates about donation requests, volunteer handoffs, and verifications will appear here.'}
          </p>
        </Card>
      ) : (
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          {notifications.map((n) => (
            <Card
              key={n.id}
              title={n.title}
              subtitle={`${n.type.replace(/_/g, ' ')} • ${new Date(n.createdAt).toLocaleString()}`}
              badge={n.isRead ? <Badge tone="neutral">Read</Badge> : <Badge tone="forest">New</Badge>}
              style={{
                borderLeft: n.isRead ? '3px solid var(--border-color)' : '4px solid var(--color-forest)',
              }}
              footer={
                !n.isRead ? (
                  <Button variant="secondary" size="sm" onClick={() => handleMarkRead(n.id)}>
                    Mark as Read
                  </Button>
                ) : null
              }
            >
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{n.message}</p>
            </Card>
          ))}
        </div>
      )}
    </PageContainer>
  );
}

export default NotificationsPage;
