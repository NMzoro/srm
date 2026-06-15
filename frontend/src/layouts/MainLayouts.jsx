import React, { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar';
import Header from '../components/Header';
import { Outlet, useLocation } from 'react-router-dom';

const MainLayouts = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [path, setPath] = useState('');
const location = useLocation();

useEffect(() => {
  switch (location.pathname) {
    case '/admin/dashboard':
      setPath('Tableau de bord');
      break;

    case '/admin/clients':
      setPath('Clients');
      break;

    case '/admin/factures':
      setPath('Factures');
      break;

    case '/admin/ai':
      setPath('AI');
      break;

    case '/admin/calendar':
      setPath('Calendrier');
      break;

    case '/admin/maps':
      setPath('Maps');
      break;

    case '/admin/panne-reseau':
      setPath('Panne Réseau');
      break;

    default:
      setPath('');
      break;
  }
}, [location.pathname]);
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) {
        setSidebarOpen(false);
      } else {
        setMobileOpen(false);
      }
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const handleMenuClick = () => {
    if (isMobile) {
      setMobileOpen(o => !o);
    } else {
      setSidebarOpen(o => !o);
    }
  };

  return (
    <div style={{
      display: 'flex',
      height: '100vh',
      background: '#f8fafc',
      overflow: 'hidden',
      fontFamily: "'Plus Jakarta Sans', sans-serif",
    }}>

      {/* ─── DESKTOP SIDEBAR ─── */}
      {!isMobile && (
        <Sidebar isOpen={sidebarOpen} />
      )}

      {/* ─── MOBILE SIDEBAR (drawer) ─── */}
      {isMobile && (
        <>
          {/* Backdrop */}
          <div
            onClick={() => setMobileOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.5)',
              backdropFilter: 'blur(2px)',
              zIndex: 40,
              opacity: mobileOpen ? 1 : 0,
              pointerEvents: mobileOpen ? 'auto' : 'none',
              transition: 'opacity 0.25s ease',
            }}
          />
          {/* Drawer */}
          <div style={{
            position: 'fixed',
            left: 0,
            top: 0,
            bottom: 0,
            zIndex: 50,
            transform: mobileOpen ? 'translateX(0)' : 'translateX(-100%)',
            transition: 'transform 0.25s cubic-bezier(0.4,0,0.2,1)',
          }}>
            <Sidebar isOpen={true} />
          </div>
        </>
      )}

      {/* ─── MAIN CONTENT ─── */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        minWidth: 0,
      }}>
        <Header
          onMenuClick={handleMenuClick}
          path={path}
          sidebarOpen={isMobile ? mobileOpen : sidebarOpen}
        />

        {/* ─── PAGE CONTENT ─── */}
        <main style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          background: '#f8fafc',
        }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default MainLayouts;