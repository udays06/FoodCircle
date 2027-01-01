import React, { useState, useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { buildPath } from '../utils/router';
import { Button } from './ui';
import {
  HomeIcon,
  BoxIcon,
  LeafIcon,
  HeartIcon,
  TruckIcon,
  TrophyIcon,
  BellIcon,
  ShieldIcon,
  SettingsIcon,
  SunIcon,
  MoonIcon,
} from './ui/Icons';
import Logo from './Logo';

const ALL_NAV_ITEMS = [
  { id: 'landing', labelKey: 'navHome', Icon: HomeIcon, desc: 'Overview & live rescue stats', roles: null },
  { id: 'listings', labelKey: 'navCatalog', Icon: BoxIcon, desc: 'Marketplace, filters & map view', roles: null },
  { id: 'donor-dashboard', labelKey: 'navDonor', Icon: LeafIcon, desc: 'Publish surplus & manage claims', roles: ['DONOR', 'ADMIN'] },
  { id: 'ngo-dashboard', labelKey: 'navNgo', Icon: HeartIcon, desc: 'Matched allocations & requests', roles: ['NGO', 'ADMIN'] },
  { id: 'volunteer-dashboard', labelKey: 'navVolunteer', Icon: TruckIcon, desc: 'Tasks, live GPS & QR scan', roles: ['VOLUNTEER', 'ADMIN'] },
  { id: 'leaderboard', labelKey: 'navLeaderboard', Icon: TrophyIcon, desc: 'Top surplus food donors', roles: null },
  { id: 'notifications', labelKey: 'navNotifications', Icon: BellIcon, desc: 'Real-time alerts & updates', roles: ['DONOR', 'NGO', 'VOLUNTEER', 'ADMIN'] },
  { id: 'admin-dashboard', labelKey: 'navAdmin', Icon: ShieldIcon, desc: 'Verifications, reports & audits', roles: ['ADMIN'] },
];

export function Header({ currentPage, onNavigate, unreadCount = 0 }) {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const { lang, setLang, t, languages } = useI18n();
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
    <header className="site-header fc-sticky-header">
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
            <span className="brand-sub">{t('brandSub')}</span>
          </span>
        </a>

        <div className="header-actions">
          {activeItem && activeItem.id !== 'landing' && (
            <span className="fc-current-page-pill" title="Current section">
              <activeItem.Icon size={14} /> {t(activeItem.labelKey)}
            </span>
          )}

          {/* Multilingual Selector (EN / KN / TE) */}
          <div className="fc-lang-switch" role="group" aria-label="Language switcher">
            {languages.map((item) => (
              <button
                key={item.code}
                type="button"
                className={`fc-lang-btn ${lang === item.code ? 'is-active' : ''}`}
                onClick={() => setLang(item.code)}
                title={item.label}
                aria-pressed={lang === item.code}
              >
                {item.short}
              </button>
            ))}
          </div>

          {user && (
            <a
              href={buildPath('notifications')}
              className="fc-notif-bell"
              onClick={(e) => handleLinkClick(e, 'notifications')}
              aria-label={`${t('navNotifications')} (${unreadCount})`}
              title={t('navNotifications')}
            >
              <BellIcon size={16} />
              {unreadCount > 0 && (
                <span className="fc-notif-badge">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </a>
          )}

          <button
            type="button"
            className="fc-notif-bell"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          >
            {theme === 'light' ? <MoonIcon size={16} /> : <SunIcon size={16} />}
          </button>

          {user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <a
                href={buildPath('settings')}
                onClick={(e) => handleLinkClick(e, 'settings')}
                className="fc-account-pill"
              >
                <span className="fc-account-dot" />
                <span>{user.organizationName || user.fullName || 'Account'}</span>
                <span className="fc-account-role">({user.role})</span>
              </a>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                {t('signOut')}
              </Button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Button variant="secondary" size="sm" onClick={() => onNavigate('login')}>
                {t('signIn')}
              </Button>
              <Button size="sm" onClick={() => onNavigate('signup')}>
                {t('register')}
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
              <nav className="fc-menu-dropdown" role="menu" aria-label="Main navigation menu">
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
                      <span className="fc-menu-icon"><item.Icon size={17} /></span>
                      <span className="fc-menu-text">
                        <span className="fc-menu-label">{t(item.labelKey)}</span>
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
                  <span className="fc-menu-icon"><SettingsIcon size={17} /></span>
                  <span className="fc-menu-text">
                    <span className="fc-menu-label">{t('navSettings')}</span>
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
