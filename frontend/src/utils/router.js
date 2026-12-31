/**
 * Zero-dependency History API router for FoodCircle.
 * Supports clean URLs, browser back/forward, direct deep links, and page reloads.
 */

const STATIC_ROUTES = {
  '/': 'landing',
  '/listings': 'listings',
  '/leaderboard': 'leaderboard',
  '/donor': 'donor-dashboard',
  '/ngo': 'ngo-dashboard',
  '/volunteer': 'volunteer-dashboard',
  '/admin': 'admin-dashboard',
  '/notifications': 'notifications',
  '/settings': 'settings',
  '/login': 'login',
  '/signup': 'signup',
};

const PAGE_TO_PATH = {
  landing: '/',
  listings: '/listings',
  leaderboard: '/leaderboard',
  'donor-dashboard': '/donor',
  'ngo-dashboard': '/ngo',
  'volunteer-dashboard': '/volunteer',
  'admin-dashboard': '/admin',
  notifications: '/notifications',
  settings: '/settings',
  login: '/login',
  signup: '/signup',
};

export function parseLocation(pathname = '/') {
  const clean = pathname.replace(/\/+$/, '') || '/';

  if (STATIC_ROUTES[clean]) {
    return { page: STATIC_ROUTES[clean], param: null };
  }

  const donationMatch = clean.match(/^\/donations\/([^/]+)$/);
  if (donationMatch) {
    return { page: 'details', param: decodeURIComponent(donationMatch[1]) };
  }

  return { page: 'landing', param: null };
}

export function buildPath(page, param = null) {
  if (page === 'details' && param) {
    return `/donations/${encodeURIComponent(param)}`;
  }
  return PAGE_TO_PATH[page] || '/';
}
