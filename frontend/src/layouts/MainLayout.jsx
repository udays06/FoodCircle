import React from 'react';
import Header from '../components/Header';
import Footer from '../components/Footer';

export function MainLayout({ children, currentPage, onNavigate, unreadCount = 0 }) {
  return (
    <div className="app-shell">
      <Header
        currentPage={currentPage}
        onNavigate={onNavigate}
        unreadCount={unreadCount}
      />
      <main className="main-body">{children}</main>
      <Footer onNavigate={onNavigate} />
    </div>
  );
}

export default MainLayout;
