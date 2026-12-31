import React from 'react';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';
import { buildPath } from '../utils/router';

export function Footer({ onNavigate }) {
  const { user } = useAuth();
  const role = user?.role;
  const isAdmin = role === 'ADMIN';

  const handleLinkClick = (e, page) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    if (onNavigate) {
      onNavigate(page);
    }
  };

  return (
    <footer className="site-footer">
      <div className="site-footer-inner" style={{ flexDirection: 'column', gap: '1.75rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2rem', width: '100%' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.65rem' }}>
              <Logo size={32} />
              <strong style={{ fontSize: '1.12rem', letterSpacing: '-0.02em' }}>FoodCircle</strong>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5, maxWidth: '32ch' }}>
              Surplus food donation and NGO coordination platform connecting kitchens, verified NGOs, and volunteers with QR-verified handoffs.
            </p>
          </div>

          <div>
            <div className="footer-col-title">Platform</div>
            <ul className="footer-link-list">
              <li>
                <a href={buildPath('listings')} onClick={(e) => handleLinkClick(e, 'listings')}>
                  Surplus Catalog
                </a>
              </li>
              {(role === 'DONOR' || isAdmin) && (
                <li>
                  <a href={buildPath('donor-dashboard')} onClick={(e) => handleLinkClick(e, 'donor-dashboard')}>
                    Donor Hub
                  </a>
                </li>
              )}
              {(role === 'NGO' || isAdmin) && (
                <li>
                  <a href={buildPath('ngo-dashboard')} onClick={(e) => handleLinkClick(e, 'ngo-dashboard')}>
                    NGO Portal
                  </a>
                </li>
              )}
              {(role === 'VOLUNTEER' || isAdmin) && (
                <li>
                  <a href={buildPath('volunteer-dashboard')} onClick={(e) => handleLinkClick(e, 'volunteer-dashboard')}>
                    Volunteer Dispatch
                  </a>
                </li>
              )}
              <li>
                <a href={buildPath('leaderboard')} onClick={(e) => handleLinkClick(e, 'leaderboard')}>
                  Donor Leaderboard
                </a>
              </li>
            </ul>
          </div>

          <div>
            <div className="footer-col-title">Account</div>
            <ul className="footer-link-list">
              {user ? (
                <>
                  <li>
                    <a href={buildPath('notifications')} onClick={(e) => handleLinkClick(e, 'notifications')}>
                      Notifications
                    </a>
                  </li>
                  <li>
                    <a href={buildPath('settings')} onClick={(e) => handleLinkClick(e, 'settings')}>
                      Profile Settings
                    </a>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <a href={buildPath('login')} onClick={(e) => handleLinkClick(e, 'login')}>
                      Sign In
                    </a>
                  </li>
                  <li>
                    <a href={buildPath('signup')} onClick={(e) => handleLinkClick(e, 'signup')}>
                      Register Organization
                    </a>
                  </li>
                </>
              )}
              {isAdmin && (
                <li>
                  <a href={buildPath('admin-dashboard')} onClick={(e) => handleLinkClick(e, 'admin-dashboard')}>
                    Admin Governance
                  </a>
                </li>
              )}
            </ul>
          </div>

          <div>
            <div className="footer-col-title">Food Safety Notice</div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Listings and matching scores organize donor-reported details only. They do not certify food safety. Always perform physical inspection on pickup and delivery.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          <span>FoodCircle &copy; {new Date().getFullYear()} • Surplus Food Rescue &amp; NGO Coordination</span>
          <span>Transparent matching &bull; Single-use QR handoffs</span>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
