import React, { useEffect } from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  Settings,
  BrainCircuit,
  CalendarDays,
  MapPinned,
  CircleHelp,
  AlertTriangle,
  WifiOff,
  TowerControl,
  ChevronDown,
  Dot,
  BarChart3,
  Sparkles,
  Bot
} from 'lucide-react';
import { useLocation } from 'react-router-dom';

const menuItems = [
  { icon: LayoutDashboard, label: 'Tableau de bord',  path: '/admin/dashboard' },
  { icon: Users,           label: 'Clients',           path: '/admin/clients' },
  { icon: FileText,        label: 'Factures',           path: '/admin/factures', badge: 3 },
  {
  icon: BrainCircuit,
  label: 'AI',
  children: [
    {
      icon: Sparkles,
      label: 'Prédictions',
      path: '/admin/ai'
    },
    { 
      icon: BarChart3,
      label: 'Analyse',
      path: '/admin/ai/analyse'
    },
    {
      icon: Bot,
      label: 'Chatbot',
      path: '/admin/ai/chatbot'
    }
  ]
},
  { icon: CalendarDays,    label: 'Calendrier',         path: '/admin/calendar' },
  { icon: MapPinned,       label: 'Maps',               path: '/admin/maps' },
  { icon: TowerControl,         label: 'Panne Réseau',    path: '/admin/pannes-reseau' },

];

const bottomItems = [
  { icon: Settings,   label: 'Paramètres', path: '/admin/settings' },
  { icon: CircleHelp, label: 'Aide',       path: '/admin/help' },
];

/* ─── Design tokens green ─── */
const G = {
  gradient:  'linear-gradient(135deg, #1CB05E 0%, #1CB05E 100%)',
  glow:      '0 4px 14px rgba(22,163,74,0.28)',
  hoverBg:   'rgba(22,163,74,0.07)',
  hoverText: '#15803d',
  badgeBg:   '#1CB05E',
};

/* ─── SidebarItem ─── */
const SidebarItem = ({ item, isOpen }) => {
  const Icon = item.icon;
  const [open, setOpen] = React.useState(
  item.children?.some(
    (child) => location.pathname === child.path
  )
);

  // ITEM SIMPLE
  if (!item.children) {
    return (
      <a
        href={item.path}
        title={!isOpen ? item.label : undefined}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: isOpen ? '11px 14px' : '11px',
          borderRadius: '14px',
          marginBottom: '6px',
          textDecoration: 'none',
          transition: 'all .22s ease',
          justifyContent: isOpen ? 'flex-start' : 'center',
          background: item.active ? G.gradient : 'transparent',
          color: item.active ? '#fff' : '#64748b',
          boxShadow: item.active ? G.glow : 'none',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          position: 'relative',
          overflow: 'hidden',
        }}
        onMouseEnter={(e) => {
          if (!item.active) {
            e.currentTarget.style.background = G.hoverBg;
            e.currentTarget.style.color = G.hoverText;
            e.currentTarget.style.transform = 'translateX(3px)';
          }
        }}
        onMouseLeave={(e) => {
          if (!item.active) {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#64748b';
            e.currentTarget.style.transform = 'translateX(0px)';
          }
        }}
      >
        <Icon size={18} strokeWidth={1.9} />

        {isOpen && (
          <span
            style={{
              fontSize: '13.5px',
              fontWeight: 600,
              flex: 1,
              whiteSpace: 'nowrap',
            }}
          >
            {item.label}
          </span>
        )}

        {item.badge && isOpen && (
          <div
            style={{
              minWidth: '20px',
              height: '20px',
              borderRadius: '999px',
              background: item.active ? '#fff' : G.badgeBg,
              color: item.active ? '#16a34a' : '#fff',
              fontSize: '11px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 6px',
            }}
          >
            {item.badge}
          </div>
        )}
      </a>
    );
  }

  // DROPDOWN
  return (
    <div style={{ marginBottom: '6px' }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          width: '100%',
          border: 'none',
          background: open ? G.hoverBg : 'transparent',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: isOpen ? '11px 14px' : '11px',
          borderRadius: '14px',
          cursor: 'pointer',
          color: open ? '#15803d' : '#64748b',
          transition: 'all .22s ease',
          justifyContent: isOpen ? 'flex-start' : 'center',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
        }}
        onMouseEnter={(e) => {
          if (!open) {
            e.currentTarget.style.background = G.hoverBg;
            e.currentTarget.style.color = G.hoverText;
          }
        }}
        onMouseLeave={(e) => {
          if (!open) {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = '#64748b';
          }
        }}
      >
        {/* ICON BOX */}
        <div
          style={{
            width: '33px',
            height: '33px',
            borderRadius: '11px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: open
              ? G.gradient
              : 'rgba(22,163,74,0.09)',
            color: open ? '#fff' : '#64748b',
            transition: 'all .22s ease',
            flexShrink: 0,
            boxShadow: open ? G.glow : 'none',
          }}
        >
          <Icon size={17} strokeWidth={2.1} />
        </div>

        {isOpen && (
          <>
            <span
              style={{
                fontSize: '13.5px',
                fontWeight: 600,
                flex: 1,
                textAlign: 'left',
                whiteSpace: 'nowrap',
              }}
            >
              {item.label}
            </span>

            <ChevronDown
              size={16}
              strokeWidth={2.3}
              style={{
                transition: 'transform .25s ease',
                transform: open
                  ? 'rotate(180deg)'
                  : 'rotate(0deg)',
              }}
            />
          </>
        )}
      </button>

      {/* CHILDREN */}
      <div
        style={{
          maxHeight:
            open && isOpen
              ? `${item.children.length * 56}px`
              : '0px',
          overflow: 'hidden',
          transition: 'all .30s ease',
        }}
      >
        <div
          style={{
            marginLeft: '18px',
            marginTop: '8px',
            paddingLeft: '15px',
            borderLeft: '2px solid rgba(22,163,74,.12)',
          }}
        >
          {item.children.map((child, index) => {
            const childActive = location.pathname === child.path;
            const ChildIcon = child.icon;

            return (
<a
  key={index}
  href={child.path}
  style={{
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '10px 12px',
    fontSize: '13px',
    fontWeight: 500,
    color: childActive ? '#16a34a' : '#64748b',
    textDecoration: 'none',
    borderRadius: '11px',
    marginBottom: '5px',
    transition: 'all .18s ease',
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    background: childActive ? 'rgba(22,163,74,0.10)' : 'transparent',
    transform: childActive ? 'translateX(4px)' : 'translateX(0px)',
  }}
  onMouseEnter={(e) => {
    if (!childActive) {
      e.currentTarget.style.background = G.hoverBg;
      e.currentTarget.style.color = '#16a34a';
      e.currentTarget.style.transform = 'translateX(4px)';
    }
  }}
  onMouseLeave={(e) => {
    if (!childActive) {
      e.currentTarget.style.background = 'transparent';
      e.currentTarget.style.color = '#64748b';
      e.currentTarget.style.transform = 'translateX(0px)';
    }
  }}
>
                {/* CHILD ICON */}
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '8px',
                    // background: 'rgba(22,163,74,0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {ChildIcon ? (
                    <ChildIcon
                      size={14}
                      strokeWidth={2.2}
                    />
                  ) : (
                    <Dot
                      size={16}
                      strokeWidth={2.5}
                    />
                  )}
                </div>

                <span>{child.label}</span>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ─── Sidebar ─── */
const Sidebar = ({ isOpen }) => {
  const location = useLocation();

  useEffect(() => {
    if (document.querySelector('link[data-font="plus-jakarta"]')) return;
    const link = document.createElement('link');
    link.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
    link.rel  = 'stylesheet';
    link.setAttribute('data-font', 'plus-jakarta');
    document.head.appendChild(link);
  }, []);

  return (
    <aside
      style={{
        width:     isOpen ? '240px' : '72px',
        minWidth:  isOpen ? '240px' : '72px',
        height:    '100vh',
        background: '#ffffff',
        borderRight: '1px solid rgba(0,0,0,0.07)',
        /* Shadow subtile teintée vert */
        boxShadow:  '4px 0 20px rgba(22,163,74,0.08), 2px 0 6px rgba(0,0,0,0.04)',
        display:       'flex',
        flexDirection: 'column',
        transition:    'width 0.25s cubic-bezier(0.4,0,0.2,1), min-width 0.25s cubic-bezier(0.4,0,0.2,1)',
        overflow:      'hidden',
        flexShrink:     0,
        position:      'relative',
        zIndex:         30,
        fontFamily:    "'Plus Jakarta Sans', sans-serif",
      }}
    >

      {/* ══════════════ LOGO ══════════════ */}
      <div style={{
        display:        'flex',
        alignItems:     'center',
        height:          '66px',
        padding:         isOpen ? '0 16px' : '0',
        justifyContent:  isOpen ? 'flex-start' : 'center',
        borderBottom:   '1px solid rgba(0,0,0,0.06)',
        gap:             '11px',
        overflow:        'hidden',
        flexShrink:       0,
        background:      '#fff',
      }}>

        {/* Badge carré gradient vert */}
        <div style={{
          width:          '38px',
          height:         '38px',
          minWidth:       '38px',
          borderRadius:   '11px',
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'center',
          overflow:        'hidden',
          position:        'relative',
        }}>
          <img
            src="/logo.png"
            alt="SRM"
            style={{ width: '100px', height: '100px', objectFit: 'contain', filter: 'none' }}
            onError={e => {
              e.currentTarget.style.display = 'none';
              e.currentTarget.nextElementSibling.style.display = 'flex';
            }}
          />
          {/* Fallback lettre si pas de logo */}
          <span style={{
            display:        'none',
            alignItems:     'center',
            justifyContent: 'center',
            position:       'absolute',
            inset:           0,
            color:          '#fff',
            fontWeight:      800,
            fontSize:       '16px',
            lineHeight:      1,
          }}>
            S
          </span>
        </div>

        {/* Texte logo — slide in/out proprement */}
        <div style={{
          overflow:   'hidden',
          maxWidth:    isOpen ? '160px' : '0px',
          opacity:     isOpen ? 1 : 0,
          transition: 'max-width 0.22s cubic-bezier(0.4,0,0.2,1), opacity 0.18s ease',
          whiteSpace:  'nowrap',
        }}>
          <p style={{ fontWeight: 700, fontSize: '15px', color: '#1e293b', margin: 0, letterSpacing: '0.2px' }}>
            SRM
          </p>
          <p style={{ fontSize: '9.5px', color: '#94a3b8', margin: 0, letterSpacing: '0.7px', textTransform: 'uppercase', fontWeight: 500 }}>
            Rabat-Salé-Kénitra
          </p>
        </div>

      </div>

      {/* ══════════════ NAV PRINCIPALE ══════════════ */}
      <nav style={{ flex: 1, padding: '12px 10px',background:'#fafafa', overflowY: 'auto', overflowX: 'hidden' }}>

        {/* Label section animé */}
        <div style={{
          maxHeight:   isOpen ? '28px' : '0px',
          opacity:     isOpen ? 1 : 0,
          overflow:    'hidden',
          transition:  'max-height 0.2s ease, opacity 0.15s ease',
          marginBottom: isOpen ? '2px' : 0,
        }}>
          <p style={{
            fontSize: '10px', fontWeight: 600, color: '#b0bec5',
            letterSpacing: '1px', textTransform: 'uppercase',
            padding: '0 6px 6px', margin: 0,
          }}>
            Navigation
          </p>
        </div>

        {menuItems.map((item, i) => (
          <SidebarItem
            key={i}
            item={{ ...item, active: location.pathname === item.path }}
            isOpen={isOpen}
          />
        ))}
      </nav>

      {/* ══════════════ BOTTOM NAV ══════════════ */}
      <div style={{ padding: '8px 10px', borderTop: '1px solid rgba(0,0,0,0.06)',background:'#fafafa' }}>
        {bottomItems.map((item, i) => (
          <SidebarItem
            key={i}
            item={{ ...item, active: location.pathname === item.path }}
            isOpen={isOpen}
          />
        ))}
      </div>

      {/* ══════════════ USER CARD ══════════════ */}
      <div style={{
        padding:    isOpen ? '11px 14px' : '11px 10px',
        borderTop:  '1px solid rgba(0,0,0,0.06)',
        display:    'flex',
        alignItems: 'center',
        gap:         '10px',
        overflow:   'hidden',
        background: '#fafafa',
      }}>
        {/* Avatar vert */}
        <div style={{
          width:          '34px',
          height:         '34px',
          minWidth:       '34px',
          borderRadius:   '50%',
          background:      G.gradient,
          boxShadow:       G.glow,
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'center',
          fontSize:        '12px',
          fontWeight:       700,
          color:           '#fff',
          letterSpacing:  '0.4px',
        }}>
          AD
        </div>

        {/* Infos user — slide in/out */}
        <div style={{
          flex:       1,
          overflow:  'hidden',
          maxWidth:   isOpen ? '180px' : '0px',
          opacity:    isOpen ? 1 : 0,
          transition: 'max-width 0.22s cubic-bezier(0.4,0,0.2,1), opacity 0.18s ease',
          whiteSpace: 'nowrap',
        }}>
          <p style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b', margin: 0 }}>
            Administrateur
          </p>
          <p style={{ fontSize: '11px', color: '#94a3b8', margin: 0 }}>
            admin@srm.ma
          </p>
        </div>
      </div>

    </aside>
  );
};

export default Sidebar;