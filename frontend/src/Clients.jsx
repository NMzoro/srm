/**
 * Clients.jsx — SRM Kénitra
 * Compatible FastAPI :
 *   GET /clients
 *   GET /clients/:id
 *   GET /clients/:id/factures
 *   GET /clients/:id/predictions?horizon=month|year
 */
import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Search, Filter, ChevronDown, ChevronUp, ChevronRight, X, RefreshCw,
  Zap, User, MapPin, CreditCard, TrendingUp, TrendingDown,
  AlertCircle, CheckCircle, Clock, BarChart2, ArrowUpRight,
  Hash, Calendar, Layers, FileText, Download, SlidersHorizontal,
} from 'lucide-react';

const FASTAPI_BASE = import.meta.env?.VITE_API_URL || 'http://localhost:8000';

/* ─── Fonts ─── */
const FONTS = `@import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&family=JetBrains+Mono:wght@400;500;600;700&display=swap');`;

/* ─── Tokens ─── */
const T = {
  green:       '#1CB05E',
  greenDark:   '#15803d',
  greenLight:  'rgba(28,176,94,0.08)',
  greenBorder: 'rgba(28,176,94,0.25)',
  greenGlow:   '0 4px 18px rgba(28,176,94,0.22)',
  border:      '#e2e8f0',
  bg:          '#f8fafc',
  card:        '#ffffff',
  text:        '#0f172a',
  muted:       '#475569',
  faint:       '#94a3b8',
  danger:      '#dc2626',
  dangerLight: 'rgba(220,38,38,0.08)',
  warning:     '#d97706',
  warningLight:'rgba(217,119,6,0.08)',
  blue:        '#2563eb',
  blueLight:   'rgba(37,99,235,0.08)',
  purple:      '#7c3aed',
  purpleLight: 'rgba(124,58,237,0.08)',
};

const ANIM = `
@keyframes spin    { to { transform: rotate(360deg); } }
@keyframes fadeUp  { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:none; } }
@keyframes slideIn { from { transform:translateX(100%); } to { transform:translateX(0); } }
@keyframes pulse   { 0%,100%{opacity:.4}50%{opacity:1} }
`;

/* ─── Helpers ─── */
const typeColor = (type) => {
  if (!type) return { bg: '#f1f5f9', color: T.faint };
  const t = type.toLowerCase();
  if (t.includes('résid') || t.includes('resid')) return { bg: '#ecfdf5', color: '#065f46' };
  if (t.includes('indus')) return { bg: T.warningLight, color: '#92400e' };
  if (t.includes('comm') || t.includes('tert')) return { bg: T.blueLight, color: '#1e40af' };
  return { bg: T.purpleLight, color: '#5b21b6' };
};

const consumLevel = (val) => {
  if (val == null || val === '') return { label: '—', color: T.faint, bg: '#f1f5f9', dot: '#cbd5e1' };
  const n = Number(val);
  if (n < 200)  return { label: 'Faible',  color: T.greenDark, bg: T.greenLight,   dot: T.green };
  if (n < 500)  return { label: 'Moyenne', color: '#1d4ed8',   bg: T.blueLight,    dot: T.blue };
  return           { label: 'Forte',   color: '#92400e',   bg: T.warningLight, dot: T.warning };
};

const catFromStr = (cat) => {
  if (cat === 'low')    return { label: 'Faible',  color: T.greenDark, bg: T.greenLight,   dot: T.green };
  if (cat === 'medium') return { label: 'Moyenne', color: '#1d4ed8',   bg: T.blueLight,    dot: T.blue };
  if (cat === 'high')   return { label: 'Forte',   color: '#92400e',   bg: T.warningLight, dot: T.warning };
  return                       { label: cat || '—', color: T.faint,    bg: '#f1f5f9',      dot: '#cbd5e1' };
};

function Badge({ label, color, bg, small }) {
  return (
    <span style={{
      background: bg, color, fontSize: small ? 10.5 : 11.5, fontWeight: 700,
      padding: small ? '1px 7px' : '3px 10px', borderRadius: 20, whiteSpace: 'nowrap',
      fontFamily: "'DM Sans', sans-serif",
    }}>{label}</span>
  );
}

function Spinner({ size = 18, color = T.green }) {
  return <RefreshCw size={size} color={color} style={{ animation: 'spin 0.8s linear infinite' }} />;
}

function Avatar({ name, size = 36 }) {
  const initials = (name || '?').slice(0, 2).toUpperCase();
  const hue = (name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: `hsl(${hue},55%,38%)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: size * 0.33, fontWeight: 700, color: '#fff', flexShrink: 0,
      fontFamily: "'DM Sans', sans-serif", letterSpacing: '0.02em',
    }}>{initials}</div>
  );
}

/* ─── Mini sparkline (canvas) ─── */
function Sparkline({ values = [], color = T.green }) {
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !values.length) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.offsetWidth || 80, H = 28;
    canvas.width = W; canvas.height = H;
    const min = Math.min(...values), max = Math.max(...values, min + 1);
    const pts = values.map((v, i) => [
      (i / (values.length - 1)) * W,
      H - ((v - min) / (max - min)) * H * 0.85 - 2,
    ]);
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath();
    pts.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    // Fill area
    ctx.lineTo(pts[pts.length - 1][0], H);
    ctx.lineTo(pts[0][0], H);
    ctx.closePath();
    ctx.fillStyle = color + '20'; ctx.fill();
  }, [values, color]);
  return <canvas ref={ref} style={{ width: 80, height: 28, display: 'block' }} />;
}

/* ─── Stat card ─── */
function StatCard({ icon: Icon, label, value, sub, color = T.green }) {
  return (
    <div style={{
      background: T.card, borderRadius: 14, border: `1px solid ${T.border}`,
      padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 8,
      boxShadow: '0 1px 4px rgba(15,23,42,0.05)', minWidth: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11.5, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', fontFamily: "'DM Sans', sans-serif" }}>
          {label}
        </span>
        <div style={{ width: 32, height: 32, borderRadius: 9, background: color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={15} color={color} />
        </div>
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color: T.text, lineHeight: 1, fontFamily: "'JetBrains Mono', monospace" }}>
        {value ?? '—'}
      </div>
      {sub && <div style={{ fontSize: 12, color: T.faint, fontFamily: "'DM Sans', sans-serif" }}>{sub}</div>}
    </div>
  );
}

/* ─── Facture card ─── */
function FactureCard({ f, index }) {
  const lv = consumLevel(f.consommation);
  const dateStr = f.date_ancien
    ? new Date(f.date_ancien).toLocaleDateString('fr-FR', { year: 'numeric', month: 'short', day: '2-digit' })
    : `Facture #${index + 1}`;
  return (
    <div style={{
      background: T.bg, borderRadius: 12, padding: '12px 16px',
      border: `1px solid ${T.border}`,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 34, height: 34, borderRadius: 9, background: T.greenLight, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <FileText size={15} color={T.green} />
        </div>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: T.text, fontFamily: "'DM Sans', sans-serif" }}>{dateStr}</div>
          <div style={{ fontSize: 11.5, color: T.faint, marginTop: 2, fontFamily: "'DM Sans', sans-serif" }}>
            {f.nb_jours ? `${f.nb_jours}j` : ''}{f.code_releve ? ` · ${f.code_releve}` : ''}
            {f.ancien_index != null && f.nouvel_index != null && ` · ${f.ancien_index} → ${f.nouvel_index}`}
          </div>
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>
          {f.consommation ?? '—'} <span style={{ fontSize: 10, fontWeight: 400, color: T.faint }}>kWh</span>
        </div>
        {f.total_ht != null && (
          <div style={{ fontSize: 12, color: T.muted, fontFamily: "'DM Sans', sans-serif", marginTop: 2 }}>
            {Number(f.total_ht).toFixed(2)} 
          </div>
        )}
        <div style={{ marginTop: 4 }}>
          <Badge label={lv.label} color={lv.color} bg={lv.bg} small />
        </div>
      </div>
    </div>
  );
}

/* ─── Prediction banner ─── */
function PredictionBanner({ clientId, horizon = 'month' }) {
  const [pred, setPred]   = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!clientId) return;
    setLoading(true); setError(null); setPred(null);
    fetch(`${FASTAPI_BASE}/clients/${clientId}/predictions?horizon=${horizon}`)
      .then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(e.detail || `HTTP ${r.status}`)))
      .then(setPred)
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, [clientId, horizon]);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', background: T.greenLight, borderRadius: 12, border: `1px dashed ${T.green}60` }}>
      <Spinner size={14} /><span style={{ fontSize: 12.5, color: T.greenDark, fontFamily: "'DM Sans', sans-serif" }}>Chargement prédiction IA…</span>
    </div>
  );

  if (error) return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', background: T.dangerLight, borderRadius: 12, border: `1px solid ${T.danger}30` }}>
      <AlertCircle size={14} color={T.danger} />
      <span style={{ fontSize: 12, color: T.danger, fontFamily: "'DM Sans', sans-serif" }}>Prédiction indisponible : {error}</span>
    </div>
  );

  if (!pred) return null;
  const cfg = catFromStr(pred.category);

  return (
    <div style={{
      padding: '16px 18px', background: cfg.bg, borderRadius: 12,
      border: `1.5px solid ${cfg.dot}40`,
      animation: 'fadeUp 0.3s ease',
    }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10, fontFamily: "'DM Sans', sans-serif" }}>
        Prédiction IA — {horizon === 'month' ? 'Mois prochain' : 'Année prochaine'}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 30, fontWeight: 700, color: cfg.dot, lineHeight: 1, fontFamily: "'JetBrains Mono', monospace" }}>
            {pred.predicted_consumption != null ? Number(pred.predicted_consumption).toFixed(1) : '—'}
            <span style={{ fontSize: 13, fontWeight: 400, color: T.muted, marginLeft: 5 }}>kWh</span>
          </div>
          <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Badge label={cfg.label} color={cfg.color} bg={cfg.dot + '20'} />
            {pred.model_used && <Badge label={pred.model_used} color={T.muted} bg={T.bg} />}
          </div>
        </div>
        {pred.model_metrics && (
          <div style={{ background: T.card, borderRadius: 10, padding: '10px 14px', border: `1px solid ${T.border}`, minWidth: 120 }}>
            {['RMSE', 'R2', 'MAPE'].filter(k => pred.model_metrics[k] != null).map(k => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
                <span style={{ fontSize: 11, color: T.faint, fontFamily: "'DM Sans', sans-serif" }}>{k}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>
                  {k === 'MAPE' ? Number(pred.model_metrics[k]).toFixed(1) + '%' : Number(pred.model_metrics[k]).toFixed(3)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      {pred.monthly_breakdown && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 11, color: T.faint, marginBottom: 6, fontFamily: "'DM Sans', sans-serif" }}>Répartition mensuelle estimée</div>
          <Sparkline values={pred.monthly_breakdown} color={cfg.dot} />
        </div>
      )}
    </div>
  );
}

/* ─── Detail drawer ─── */
function ClientDrawer({ client, onClose }) {
  const [factures, setFactures] = useState([]);
  const [loadingF, setLoadingF] = useState(false);
  const [tab, setTab]           = useState('factures');
  const [horizon, setHorizon]   = useState('month');

  useEffect(() => {
    if (!client) return;
    setFactures([]); setTab('factures');
    setLoadingF(true);
    fetch(`${FASTAPI_BASE}/clients/${client.client_id}/factures`)
      .then(r => r.ok ? r.json() : [])
      .then(d => setFactures(Array.isArray(d) ? d : d.factures || []))
      .catch(() => setFactures([]))
      .finally(() => setLoadingF(false));
  }, [client]);

  if (!client) return null;

  const tc = typeColor(client.type_tarif_client);
  const TABS = [
    { id: 'factures',   label: 'Factures' },
    { id: 'prediction', label: 'Prédiction IA' },
  ];

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'stretch', justifyContent: 'flex-end' }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: 460, background: T.card, display: 'flex', flexDirection: 'column',
          boxShadow: '-12px 0 40px rgba(0,0,0,0.15)',
          animation: 'slideIn 0.22s cubic-bezier(0.4,0,0.2,1)',
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        {/* Header */}
        <div style={{ padding: '20px 24px 16px', background: T.bg, borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Avatar name={client.client_nom} size={44} />
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: T.text }}>{client.client_nom}</div>
                <div style={{ fontSize: 12, color: T.faint, fontFamily: "'JetBrains Mono', monospace" }}>ID #{client.client_id}</div>
              </div>
            </div>
            <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 6, borderRadius: 8, color: T.faint, display: 'flex' }}>
              <X size={18} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Badge label={client.type_tarif_client || 'N/A'} color={tc.color} bg={tc.bg} />
            {client.numero_compteur && <Badge label={`Compteur : ${client.numero_compteur}`} color={T.muted} bg="#f1f5f9" />}
          </div>
        </div>
        {/* Info grid */}
        <div style={{ padding: '14px 24px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, flexShrink: 0, borderBottom: `1px solid ${T.border}` }}>
          {[
            { label: 'Adresse', val: client.adresse || '—', icon: MapPin },
            { label: 'Tarif', val: client.tarif_client != null ? `${client.tarif_client} MAD` : '—', icon: CreditCard, accent: true },
            { label: 'Dernière conso.', val: client.last_consommation != null ? `${client.last_consommation} kWh` : '—', icon: Zap },
            { label: 'Nb factures', val: factures.length > 0 ? `${factures.length} factures` : '…', icon: FileText },
          ].map(({ label, val, icon: Icon, accent }) => (
            <div key={label} style={{ background: T.bg, borderRadius: 10, padding: '11px 13px', border: `1px solid ${T.border}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                <Icon size={12} color={T.faint} />
                <span style={{ fontSize: 10.5, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</span>
              </div>
              <div style={{ fontSize: accent ? 15 : 12.5, fontWeight: accent ? 700 : 500, color: accent ? T.green : T.text, fontFamily: accent ? "'JetBrains Mono', monospace" : 'inherit', lineHeight: 1.3 }}>{val}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
          {TABS.map(({ id, label }) => (
            <button key={id} onClick={() => setTab(id)} style={{
              flex: 1, padding: '12px', border: 'none', background: 'none', cursor: 'pointer',
              fontSize: 13, fontWeight: 600, fontFamily: "'DM Sans', sans-serif",
              color: tab === id ? T.green : T.muted,
              borderBottom: `2px solid ${tab === id ? T.green : 'transparent'}`,
              transition: 'all 0.15s',
            }}>{label}</button>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
          {tab === 'factures' && (
            loadingF
              ? <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}><Spinner size={24} /></div>
              : factures.length === 0
                ? <div style={{ textAlign: 'center', padding: '40px 0', color: T.faint, fontSize: 13 }}>Aucune facture</div>
                : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {factures.map((f, i) => <FactureCard key={i} f={f} index={i} />)}
                  </div>
          )}
          {tab === 'prediction' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                {[['month', 'Mois prochain'], ['year', 'Année prochaine']].map(([h, lbl]) => (
                  <button key={h} onClick={() => setHorizon(h)} style={{
                    flex: 1, padding: '9px', border: `1.5px solid ${horizon === h ? T.green : T.border}`,
                    borderRadius: 10, background: horizon === h ? T.greenLight : T.bg,
                    cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: "'DM Sans', sans-serif",
                    color: horizon === h ? T.greenDark : T.muted, transition: 'all 0.15s',
                  }}>{lbl}</button>
                ))}
              </div>
              <PredictionBanner clientId={client.client_id} horizon={horizon} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Sort header ─── */
function SortTh({ col, sortBy, sortDir, onSort, children }) {
  const active = sortBy === col;
  return (
    <th
      onClick={() => onSort(col)}
      style={{
        padding: '11px 14px', textAlign: 'left', fontSize: 11, fontWeight: 700,
        color: active ? T.green : T.faint, textTransform: 'uppercase',
        letterSpacing: '0.07em', cursor: 'pointer', whiteSpace: 'nowrap',
        fontFamily: "'DM Sans', sans-serif", userSelect: 'none',
        background: 'transparent',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {children}
        {active ? (sortDir === 'asc' ? <ChevronUp size={11} /> : <ChevronDown size={11} />) : <ChevronDown size={11} style={{ opacity: 0.3 }} />}
      </span>
    </th>
  );
}

/* ─── Client table row ─── */
function ClientRow({ client, selected, onSelect }) {
  const tc  = typeColor(client.type_tarif_client);
  const lv  = consumLevel(client.last_consommation);
  return (
    <tr
      onClick={() => onSelect(client)}
      style={{
        background: selected ? T.greenLight : 'transparent',
        borderBottom: `1px solid ${T.border}`,
        cursor: 'pointer', transition: 'background 0.12s',
      }}
      onMouseEnter={e => { if (!selected) e.currentTarget.style.background = '#f8fafc'; }}
      onMouseLeave={e => { if (!selected) e.currentTarget.style.background = 'transparent'; }}
    >
      <td style={{ padding: '11px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar name={client.client_nom} size={34} />
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text, fontFamily: "'DM Sans', sans-serif" }}>{client.client_nom}</div>
            <div style={{ fontSize: 11, color: T.faint, fontFamily: "'JetBrains Mono', monospace" }}># {client.client_id}</div>
          </div>
        </div>
      </td>
      <td style={{ padding: '11px 14px', maxWidth: 180 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <MapPin size={12} color={T.faint} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 12.5, color: T.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: "'DM Sans', sans-serif" }}>
            {client.adresse || '—'}
          </span>
        </div>
      </td>
      <td style={{ padding: '11px 14px' }}>
        <Badge label={client.type_tarif_client || '—'} color={tc.color} bg={tc.bg} small />
      </td>
      <td style={{ padding: '11px 14px' }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>
          {client.tarif_client ?? '—'}
        </span>
      </td>
      <td style={{ padding: '11px 14px', textAlign: 'center' }}>
        {client.last_consommation != null
          ? <Badge label={`${lv.label} · ${Number(client.last_consommation).toFixed(0)} kWh`} color={lv.color} bg={lv.bg} small />
          : <span style={{ color: T.faint, fontSize: 12 }}>—</span>
        }
      </td>
      <td style={{ padding: '11px 14px' }}>
        <span style={{ fontSize: 12, color: T.muted, fontFamily: "'JetBrains Mono', monospace" }}>{client.numero_compteur || '—'}</span>
      </td>
      <td style={{ padding: '11px 10px', textAlign: 'right' }}>
        <ChevronRight size={15} color={selected ? T.green : T.faint} />
      </td>
    </tr>
  );
}

/* ─── MAIN ─── */
export default function Clients() {
  const [clients,       setClients]       = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [error,         setError]         = useState(null);
  const [search,        setSearch]        = useState('');
  const [filterType,    setFilterType]    = useState('');
  const [filterConso,   setFilterConso]   = useState('');
  const [sortBy,        setSortBy]        = useState('client_nom');
  const [sortDir,       setSortDir]       = useState('asc');
  const [selected,      setSelected]      = useState(null);
  const [page,          setPage]          = useState(1);
  const [showFilters,   setShowFilters]   = useState(false);
  const PER_PAGE = 15;

  const load = useCallback(() => {
    setLoading(true); setError(null);
    fetch(`${FASTAPI_BASE}/clients?limit=500`)
      .then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(e.detail || `HTTP ${r.status}`)))
      .then(data => setClients(Array.isArray(data) ? data : data.clients || []))
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleSort = (col) => {
    if (sortBy === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortBy(col); setSortDir('asc'); }
    setPage(1);
  };

  const filtered = clients
    .filter(c => {
      const s = search.toLowerCase();
      const matchS = !s
        || (c.client_nom || '').toLowerCase().includes(s)
        || String(c.client_id).includes(s)
        || (c.adresse || '').toLowerCase().includes(s)
        || (c.numero_compteur || '').toLowerCase().includes(s);
      const matchT = !filterType || c.type_tarif_client === filterType;
      const matchC = !filterConso || (() => {
        const v = Number(c.last_consommation || 0);
        if (filterConso === 'low')    return v < 200;
        if (filterConso === 'medium') return v >= 200 && v < 500;
        if (filterConso === 'high')   return v >= 500;
        return true;
      })();
      return matchS && matchT && matchC;
    })
    .sort((a, b) => {
      const va = a[sortBy] ?? '', vb = b[sortBy] ?? '';
      const cmp = typeof va === 'string' ? va.localeCompare(vb, 'fr') : Number(va) - Number(vb);
      return sortDir === 'asc' ? cmp : -cmp;
    });

  const paged  = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const pages  = Math.ceil(filtered.length / PER_PAGE);
  const types  = [...new Set(clients.map(c => c.type_tarif_client).filter(Boolean))];

  const stats = {
    total:    clients.length,
    types:    types.length,
    avgCons:  clients.filter(c => c.last_consommation > 0).length > 0
      ? Math.round(clients.reduce((s, c) => s + (Number(c.last_consommation) || 0), 0) / clients.filter(c => c.last_consommation > 0).length)
      : 0,
    high:     clients.filter(c => Number(c.last_consommation || 0) >= 500).length,
  };

  const hasFilters = search || filterType || filterConso;

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif", background: T.bg, minHeight: '100vh', padding: '28px 32px' }}>
      <style>{FONTS}{ANIM}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: T.text, letterSpacing: '-0.02em' }}>Clients</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: T.faint }}>Annuaire · SRM Kénitra · <code style={{ fontSize: 11.5, background: T.bg, padding: '1px 5px', borderRadius: 4 }}>GET /clients</code></p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: T.card, border: `1px solid ${T.border}`, borderRadius: 10, fontSize: 13, fontWeight: 600, color: T.muted, cursor: 'pointer', fontFamily: 'inherit' }}>
            {loading ? <Spinner size={13} /> : <RefreshCw size={13} />} Actualiser
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 22 }}>
        <StatCard icon={User}     label="Total clients"   value={loading ? '…' : stats.total}  sub={`${stats.types} types tarifaires`} color={T.blue} />
        <StatCard icon={Zap}      label="Conso. moyenne"  value={loading ? '…' : `${stats.avgCons} kWh`} sub="par facture" color={T.green} />
        <StatCard icon={TrendingUp} label="Forte conso."  value={loading ? '…' : stats.high}   sub="clients ≥ 500 kWh" color={T.warning} />
        <StatCard icon={Layers}   label="Types tarifaires" value={loading ? '…' : stats.types} sub="catégories actives" color={T.purple} />
      </div>

      {/* Toolbar */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        {/* Search */}
        <div style={{ flex: 1, minWidth: 220, position: 'relative' }}>
          <Search size={14} color={T.faint} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder="Rechercher par nom, ID, adresse, compteur…"
            style={{
              width: '100%', paddingLeft: 36, paddingRight: search ? 32 : 12, padding: '9px 12px 9px 36px',
              border: `1px solid ${T.border}`, borderRadius: 10, fontSize: 13.5,
              fontFamily: "'DM Sans', sans-serif", outline: 'none', background: T.card,
              color: T.text, boxSizing: 'border-box',
            }}
          />
          {search && (
            <button onClick={() => { setSearch(''); setPage(1); }} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', cursor: 'pointer', color: T.faint, display: 'flex', padding: 2 }}>
              <X size={13} />
            </button>
          )}
        </div>

        {/* Filter toggle */}
        <button
          onClick={() => setShowFilters(f => !f)}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '9px 14px',
            background: showFilters ? T.greenLight : T.card,
            border: `1px solid ${showFilters ? T.green : T.border}`,
            borderRadius: 10, fontSize: 13, fontWeight: 600, color: showFilters ? T.greenDark : T.muted,
            cursor: 'pointer', fontFamily: 'inherit',
          }}
        >
          <SlidersHorizontal size={14} />Filtres{hasFilters && <span style={{ background: T.green, color: '#fff', borderRadius: '50%', width: 16, height: 16, fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>!</span>}
        </button>

        <span style={{ fontSize: 12, color: T.faint, marginLeft: 'auto' }}>
          {filtered.length} résultat{filtered.length > 1 ? 's' : ''} sur {clients.length}
        </span>
      </div>

      {/* Filters row */}
      {showFilters && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', padding: '14px 16px', background: T.card, borderRadius: 12, border: `1px solid ${T.border}`, animation: 'fadeUp 0.2s ease' }}>
          <div style={{ flex: 1, minWidth: 180 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', display: 'block', marginBottom: 6 }}>Type tarifaire</label>
            <select value={filterType} onChange={e => { setFilterType(e.target.value); setPage(1); }}
              style={{ width: '100%', padding: '8px 10px', border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 13, fontFamily: "'DM Sans', sans-serif", outline: 'none', background: T.bg, color: T.text, cursor: 'pointer' }}>
              <option value="">Tous</option>
              {types.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', display: 'block', marginBottom: 6 }}>Consommation</label>
            <select value={filterConso} onChange={e => { setFilterConso(e.target.value); setPage(1); }}
              style={{ width: '100%', padding: '8px 10px', border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 13, fontFamily: "'DM Sans', sans-serif", outline: 'none', background: T.bg, color: T.text, cursor: 'pointer' }}>
              <option value="">Toutes</option>
              <option value="low">Faible (&lt; 200 kWh)</option>
              <option value="medium">Moyenne (200–500 kWh)</option>
              <option value="high">Forte (≥ 500 kWh)</option>
            </select>
          </div>
          {hasFilters && (
            <button onClick={() => { setFilterType(''); setFilterConso(''); setSearch(''); setPage(1); }}
              style={{ alignSelf: 'flex-end', display: 'flex', alignItems: 'center', gap: 5, padding: '8px 12px', border: `1px solid ${T.border}`, borderRadius: 8, background: 'none', fontSize: 12.5, color: T.muted, cursor: 'pointer', fontFamily: 'inherit' }}>
              <X size={12} /> Effacer tout
            </button>
          )}
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: T.dangerLight, border: `1px solid ${T.danger}30`, borderRadius: 12, padding: '14px 18px', marginBottom: 16 }}>
          <AlertCircle size={16} color={T.danger} />
          <div style={{ fontSize: 13, color: T.danger }}>
            Erreur API <code style={{ fontSize: 11.5 }}>{FASTAPI_BASE}/clients</code> : {error}
          </div>
        </div>
      )}

      {/* Table */}
      <div style={{ background: T.card, borderRadius: 14, border: `1px solid ${T.border}`, boxShadow: '0 1px 6px rgba(15,23,42,0.04)', overflow: 'hidden' }}>
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 0', gap: 12 }}>
            <Spinner size={28} />
            <span style={{ fontSize: 13, color: T.faint }}>Chargement depuis l'API…</span>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'auto' }}>
              <thead style={{ background: T.bg, borderBottom: `1px solid ${T.border}` }}>
                <tr>
                  {[
                    ['client_nom',       'Client'],
                    ['adresse',          'Adresse'],
                    ['type_tarif_client','Type'],
                    ['tarif_client',     'Tarif'],
                    ['last_consommation','Consommation'],
                    [null,              'Compteur'],
                    [null,              ''],
                  ].map(([col, lbl], i) => col
                    ? <SortTh key={i} col={col} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort}>{lbl}</SortTh>
                    : <th key={i} style={{ padding: '11px 14px', textAlign: lbl ? 'left' : 'right', fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', fontFamily: "'DM Sans', sans-serif" }}>{lbl}</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {paged.length === 0
                  ? <tr><td colSpan={7} style={{ padding: '50px', textAlign: 'center', color: T.faint, fontSize: 13 }}>Aucun client trouvé</td></tr>
                  : paged.map(c => (
                      <ClientRow key={c.client_id} client={c} selected={selected?.client_id === c.client_id} onSelect={setSelected} />
                    ))
                }
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pages > 1 && (
          <div style={{ padding: '12px 18px', borderTop: `1px solid ${T.border}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 12, color: T.faint }}>Page {page} / {pages} · {filtered.length} clients</span>
            <div style={{ display: 'flex', gap: 5 }}>
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                style={{ padding: '6px 12px', border: `1px solid ${T.border}`, borderRadius: 8, background: 'none', cursor: page === 1 ? 'not-allowed' : 'pointer', fontSize: 12.5, color: T.muted, opacity: page === 1 ? 0.4 : 1, fontFamily: 'inherit' }}>
                ← Préc.
              </button>
              {Array.from({ length: Math.min(5, pages) }, (_, i) => {
                let p = i + 1;
                if (pages > 5 && page > 3) p = page - 2 + i;
                if (p > pages) return null;
                return (
                  <button key={p} onClick={() => setPage(p)} style={{
                    padding: '6px 11px', border: `1px solid ${page === p ? T.green : T.border}`,
                    borderRadius: 8, background: page === p ? T.greenLight : 'none',
                    cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit',
                    color: page === p ? T.greenDark : T.muted, fontWeight: page === p ? 700 : 400,
                  }}>{p}</button>
                );
              })}
              <button onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page === pages}
                style={{ padding: '6px 12px', border: `1px solid ${T.border}`, borderRadius: 8, background: 'none', cursor: page === pages ? 'not-allowed' : 'pointer', fontSize: 12.5, color: T.muted, opacity: page === pages ? 0.4 : 1, fontFamily: 'inherit' }}>
                Suiv. →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Detail drawer */}
      {selected && <ClientDrawer client={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}