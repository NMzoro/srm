import React, { useState, useRef, useEffect } from 'react';
import { Menu, Bell, Search, User, ChevronDown, Sun, Moon, X } from 'lucide-react';

const Header = ({ onMenuClick, sidebarOpen, path }) => {
  const [darkMode, setDarkMode] = useState(false);
  const [searchActive, setSearchActive] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const searchRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    const handler = e => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const notifications = [
    { text: 'Nouvelle facture soumise', time: 'il y a 5 min', unread: true },
    { text: 'Rapport mensuel disponible', time: 'il y a 1 h', unread: true },
    { text: 'Mise à jour système', time: 'hier', unread: false },
  ];

  return (
    <header style={{
      height: '64px',
      background: '#ffffff',
      borderBottom: '1px solid rgba(0,0,0,0.07)',
      display: 'flex',
      alignItems: 'center',
      padding: '0 20px',
      gap: '12px',
      flexShrink: 0,
      position: 'relative',
      zIndex: 20,
      fontFamily: "'Plus Jakarta Sans', sans-serif",
    }}>

      {/* ─── TOGGLE BUTTON ─── */}
      <button
        onClick={onMenuClick}
        title={sidebarOpen ? 'Réduire' : 'Étendre'}
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '8px',
          border: '1px solid rgba(0,0,0,0.08)',
          background: 'transparent',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          color: '#64748b',
          transition: 'all 0.15s',
          flexShrink: 0,
        }}
        onMouseEnter={e => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = '#1e293b'; }}
        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#64748b'; }}
      >
        <Menu size={17} strokeWidth={2} />
      </button>

      {/* ─── PAGE TITLE (md+) ─── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span style={{ fontSize: '13px', color: '#94a3b8', fontWeight: 400 }}>SRM</span>
        <span style={{ fontSize: '13px', color: '#cbd5e1' }}>/</span>
        <span style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>{path}</span>
      </div>

      <div style={{ flex: 1 }} />

      {/* ─── SEARCH ─── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: searchActive ? '#fff' : '#f8fafc',
          border: searchActive ? '1.5px solid #16a34a' : '1px solid rgba(0,0,0,0.08)',
          borderRadius: '10px',
          padding: '0 12px',
          height: '36px',
          width: searchActive ? '260px' : '200px',
          transition: 'all 0.2s ease',
          boxShadow: searchActive ? '0 0 0 3px rgba(99,102,241,0.12)' : 'none',
        }}
      >
        <Search size={14} style={{ color: '#94a3b8', flexShrink: 0 }} />
        <input
          ref={searchRef}
          type="text"
          placeholder="Rechercher…"
          onFocus={() => setSearchActive(true)}
          onBlur={() => setSearchActive(false)}
          style={{
            border: 'none',
            outline: 'none',
            background: 'transparent',
            fontSize: '13px',
            color: '#1e293b',
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            flex: 1,
            minWidth: 0,
          }}
        />
        {searchActive && (
          <kbd style={{
            fontSize: '10px',
            color: '#94a3b8',
            border: '1px solid rgba(0,0,0,0.1)',
            borderRadius: '4px',
            padding: '1px 5px',
            background: '#f1f5f9',
            fontFamily: 'monospace',
            flexShrink: 0,
          }}>
            esc
          </kbd>
        )}
      </div>

      {/* ─── THEME TOGGLE ─── */}
      <button
        onClick={() => setDarkMode(d => !d)}
        title={darkMode ? 'Mode clair' : 'Mode sombre'}
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '8px',
          border: '1px solid rgba(0,0,0,0.08)',
          background: 'transparent',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          color: '#64748b',
          transition: 'all 0.15s',
          flexShrink: 0,
        }}
        onMouseEnter={e => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = '#1e293b'; }}
        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#64748b'; }}
      >
        {darkMode ? <Moon size={16} strokeWidth={1.75} /> : <Sun size={16} strokeWidth={1.75} />}
      </button>

      {/* ─── NOTIFICATIONS ─── */}
      <div ref={notifRef} style={{ position: 'relative' }}>
        <button
          onClick={() => setNotifOpen(o => !o)}
          title="Notifications"
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '8px',
            border: '1px solid rgba(0,0,0,0.08)',
            background: notifOpen ? '#f1f5f9' : 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: '#64748b',
            transition: 'all 0.15s',
            position: 'relative',
            flexShrink: 0,
          }}
          onMouseEnter={e => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = '#1e293b'; }}
          onMouseLeave={e => { e.currentTarget.style.background = notifOpen ? '#f1f5f9' : 'transparent'; e.currentTarget.style.color = '#64748b'; }}
        >
          <Bell size={16} strokeWidth={1.75} />
          <span style={{
            position: 'absolute',
            top: '7px',
            right: '7px',
            width: '7px',
            height: '7px',
            background: '#ef4444',
            borderRadius: '50%',
            border: '1.5px solid #fff',
          }} />
        </button>

        {/* Dropdown */}
        {notifOpen && (
          <div style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: '300px',
            background: '#fff',
            borderRadius: '12px',
            border: '1px solid rgba(0,0,0,0.08)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
            overflow: 'hidden',
            animation: 'fadeIn 0.15s ease',
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 16px',
              borderBottom: '1px solid rgba(0,0,0,0.06)',
            }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>Notifications</span>
              <span style={{
                fontSize: '11px',
                color: '#16a34a',
                fontWeight: 600,
                cursor: 'pointer',
              }}>
                Tout lire
              </span>
            </div>
            {notifications.map((n, i) => (
              <div key={i} style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                padding: '12px 16px',
                borderBottom: i < notifications.length - 1 ? '1px solid rgba(0,0,0,0.04)' : 'none',
                background: n.unread ? 'rgba(99,102,241,0.03)' : 'transparent',
                cursor: 'pointer',
              }}>
                <div style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: n.unread ? '#16a34a' : 'transparent',
                  border: n.unread ? 'none' : '1.5px solid #cbd5e1',
                  marginTop: '5px',
                  flexShrink: 0,
                }} />
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: '12.5px', color: '#334155', margin: '0 0 2px', fontWeight: n.unread ? 500 : 400 }}>
                    {n.text}
                  </p>
                  <p style={{ fontSize: '11px', color: '#94a3b8', margin: 0 }}>{n.time}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ─── USER PROFILE ─── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '9px',
        padding: '0 10px',
        height: '36px',
        borderRadius: '10px',
        border: '1px solid rgba(0,0,0,0.08)',
        cursor: 'pointer',
        transition: 'all 0.15s',
        flexShrink: 0,
      }}
        onMouseEnter={e => e.currentTarget.style.background = '#f8fafc'}
        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
      >
        <div style={{
          width: '26px',
          height: '26px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #16a34a, #15803d)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '10px',
          fontWeight: 700,
          color: '#fff',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          flexShrink: 0,
        }}>
          AD
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
          <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#1e293b' }}>Admin</span>
          <span style={{ fontSize: '10.5px', color: '#94a3b8' }}>Administrateur</span>
        </div>
        <ChevronDown size={13} style={{ color: '#94a3b8', marginLeft: '2px' }} />
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </header>
  );
};

export default Header;