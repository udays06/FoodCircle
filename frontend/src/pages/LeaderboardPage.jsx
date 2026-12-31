import React, { useState, useEffect, useMemo } from 'react';
import { PageContainer, Card, Badge, Button, Input } from '../components/ui';
import * as catalogService from '../services/catalogService';

const PODIUM_STYLES = {
  1: { medal: '🥇', border: '2px solid #f59e0b', badgeTone: 'terracotta' },
  2: { medal: '🥈', border: '1.5px solid #94a3b8', badgeTone: 'mint' },
  3: { medal: '🥉', border: '1.5px solid #d97706', badgeTone: 'sage' },
};

export function LeaderboardPage({ onNavigate }) {
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [leaders, setLeaders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    catalogService
      .getLeaderboard(category)
      .then((res) => {
        if (!cancelled) setLeaders(res?.leaderboard || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Unable to load leaderboard.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category]);

  const filteredLeaders = useMemo(() => {
    if (!search.trim()) return leaders;
    const q = search.toLowerCase();
    return leaders.filter(
      (item) =>
        item.donorName.toLowerCase().includes(q) ||
        item.donorType.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q)
    );
  }, [leaders, search]);

  const topThree = leaders.slice(0, 3);

  return (
    <PageContainer
      eyebrow="Community Impact Rankings"
      title="Donor Leaderboard"
      subtitle="Live rankings computed directly from non-cancelled donations and completed deliveries in the database."
      actions={
        <Button variant="secondary" onClick={() => onNavigate('listings')}>
          Browse Live Surplus
        </Button>
      }
    >
      {error && (
        <div className="fc-alert fc-alert-error" style={{ marginBottom: '1rem' }}>
          ⚠ {error}
        </div>
      )}

      {topThree.length > 0 && (
        <div className="grid-3" style={{ marginBottom: '1.5rem' }}>
          {topThree.map((donor) => {
            const style = PODIUM_STYLES[donor.rank] || {};
            return (
              <Card
                key={donor.id || donor.donorName}
                title={`${style.medal || ''} ${donor.donorName}`}
                subtitle={`${donor.donorType} • ${donor.city}`}
                badge={<Badge tone={style.badgeTone || 'mint'}>#{donor.rank} • {donor.badge}</Badge>}
                style={{ border: style.border }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                  <span><strong>{donor.deliveredBatches}</strong> delivered</span>
                  <span><strong>{(Number(donor.totalQuantity) || 0).toLocaleString()}</strong> total units</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {['ALL', 'Cooked Meals', 'Bakery & Bread', 'Fresh Produce', 'Dairy & Beverages'].map((cat) => (
              <Button
                key={cat}
                size="sm"
                variant={category === cat ? 'primary' : 'secondary'}
                onClick={() => setCategory(cat)}
              >
                {cat === 'ALL' ? 'All' : cat}
              </Button>
            ))}
          </div>
          <div style={{ minWidth: '240px', flex: '0 1 300px' }}>
            <Input
              id="lb-search"
              label="Filter Donors"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search organization or area..."
            />
          </div>
        </div>
      </Card>

      {loading ? (
        <Card><p style={{ color: 'var(--text-secondary)' }}>Loading donor rankings...</p></Card>
      ) : filteredLeaders.length === 0 ? (
        <Card title="No Donor Activity Found">
          <p style={{ color: 'var(--text-secondary)' }}>
            No active donors match the selected category or search query yet.
          </p>
        </Card>
      ) : (
        <Card title="Full Rankings">
          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Organization</th>
                  <th>Area</th>
                  <th>Delivered Batches</th>
                  <th>Total Batches</th>
                  <th>Total Units</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeaders.map((row) => (
                  <tr key={row.id || row.donorName}>
                    <td><strong>#{row.rank}</strong></td>
                    <td>
                      <strong>{row.donorName}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {row.donorType} • {row.primaryCategory}
                      </div>
                    </td>
                    <td>{row.city}</td>
                    <td><strong>{row.deliveredBatches}</strong></td>
                    <td>{row.totalBatches}</td>
                    <td>{(Number(row.totalQuantity) || 0).toLocaleString()}</td>
                    <td>
                      <Badge tone={row.verified ? 'forest' : 'neutral'}>
                        {row.verified ? 'Verified' : 'Pending'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageContainer>
  );
}

export default LeaderboardPage;
