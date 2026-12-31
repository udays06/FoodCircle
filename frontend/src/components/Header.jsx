import React, { useState, useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { buildPath } from '../utils/router';
import { Button } from './ui';
import Logo from './Logo';

const ALL_NAV_ITEMS = [
  { id: 'landing', label: 'Home', icon: '🏠', desc: 'Overview & live rescue stats', roles: null },
  { id: 'listings', label: 'Surplus Catalog', icon: '📦', desc: 'Browse active food batches', roles: null },
  { id: 'donor-dashboard', label: 'Donor Hub', icon: '🍲', desc: 'Publish surplus & manage claims', roles: ['DONOR', 'ADMIN'] },
  { id: 'ngo-dashboard', label: 'NGO Portal', icon: '🤝', desc: 'Matched allocations & requests', roles: ['NGO', 'ADMIN'] },
  { id: 'volunteer-dashboard', label: 'Volunteer Dispatch', icon: '🛵', desc: 'Accept tasks, GPS & QR handoff', roles: ['VOLUNTEER', 'ADMIN'] },
  { id: 'leaderboard', label: 'Leaderboard', icon: '🏆', desc: 'Top surplus food donors', roles: null },
  { id: 'notifications', label: 'Notifications', icon: '🔔', desc: 'Real-time alerts & preferences', roles: ['DONOR', 'NGO', 'VOLUNTEER', 'ADMIN'] },
  { id: 'admin-dashboard', label: 'Admin Panel', icon: '🛡️', desc: 'Verifications & audit trail', roles: ['ADMIN'] },
];

export function Header({ currentPage, onNavigate, unreadCount = 0 }) {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const visibleNavItems = ALL_NAV_ITEMS.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role))
  );

  const activeItem = ALL_NAV_ITEMS.find((i) => i.id === currentPage);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleLinkClick = (e, pageId) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    setMenuOpen(false);
    onNavigate(pageId);
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    await logout();
    onNavigate('landing');
  };

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <a
          href={buildPath('landing')}
          className="brand-link"
          onClick={(e) => handleLinkClick(e, 'landing')}
          title="FoodCircle — Surplus Food Donation & NGO Coordination"
        >
          <Logo size={38} />
          <span className="brand-text-block">
            <span className="brand-name">FoodCircle</span>
            <span className="brand-sub">Food Rescue Network</span>
          </span>
        </a>

        <div className="header-actions">
          {activeItem && activeItem.id !== 'landing' && (
            <span className="fc-current-page-pill" title="Current section">
              {activeItem.icon} {activeItem.label}
            </span>
          )}

          {user && (
            <a
              href={buildPath('notifications')}
              className="fc-notif-bell"
              onClick={(e) => handleLinkClick(e, 'notifications')}
              aria-label={`Notifications (${unreadCount} unread)`}
              title="Notifications"
            >
              <span aria-hidden="true">🔔</span>
              {unreadCount > 0 && (
                <span className="fc-notif-badge">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </a>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          >
            {theme === 'light' ? 'Dark' : 'Light'}
          </Button>

          {user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <a
                href={buildPath('settings')}
                onClick={(e) => handleLinkClick(e, 'settings')}
                className="fc-account-pill"
              >
                <span className="fc-account-dot" />
                <span>{user.organizationName || user.fullName || 'My Account'}</span>
                <span className="fc-account-role">({user.role})</span>
              </a>

              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                Sign Out
              </Button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onNavigate('login')}
              >
                Sign In
              </Button>
              <Button
                size="sm"
                onClick={() => onNavigate('signup')}
              >
                Register
              </Button>
            </div>
          )}

          <div className="fc-menu-container" ref={menuRef}>
            <button
              type="button"
              className={`fc-menu-trigger ${menuOpen ? 'is-open' : ''}`}
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              title="Open menu"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="5" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="12" cy="19" r="2" />
              </svg>
            </button>

            {menuOpen && (
              <nav
                className="fc-menu-dropdown"
                role="menu"
                aria-label="Main navigation menu"
              >
                <div className="fc-menu-header">Navigation</div>
                {visibleNavItems.map((item) => {
                  const isActive = currentPage === item.id;
                  return (
                    <a
                      key={item.id}
                      href={buildPath(item.id)}
                      role="menuitem"
                      className={`fc-menu-item ${isActive ? 'is-active' : ''}`}
                      onClick={(e) => handleLinkClick(e, item.id)}
                    >
                      <span className="fc-menu-icon">{item.icon}</span>
                      <span className="fc-menu-text">
                        <span className="fc-menu-label">{item.label}</span>
                        <span className="fc-menu-desc">{item.desc}</span>
                      </span>
                      {item.id === 'notifications' && unreadCount > 0 && (
                        <span className="fc-notif-badge" style={{ position: 'static' }}>
                          {unreadCount}
                        </span>
                      )}
                      {isActive && <span className="fc-menu-active-dot" />}
                    </a>
                  );
                })}

                <div className="fc-menu-divider" />
                <a
                  href={buildPath('settings')}
                  role="menuitem"
                  className={`fc-menu-item ${currentPage === 'settings' ? 'is-active' : ''}`}
                  onClick={(e) => handleLinkClick(e, 'settings')}
                >
                  <span className="fc-menu-icon">⚙️</span>
                  <span className="fc-menu-text">
                    <span className="fc-menu-label">Profile &amp; Settings</span>
                    <span className="fc-menu-desc">Account, theme &amp; alerts</span>
                  </span>
                </a>
              </nav>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;
