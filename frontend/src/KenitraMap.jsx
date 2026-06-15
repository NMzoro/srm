/**
 * KenitraMap.jsx — SRM Kénitra · Carte Interactive
 * Compatible FastAPI :
 *   GET /quartiers                      → liste quartiers + stats
 *   GET /quartiers/:id/clients          → clients d'un quartier
 *   GET /quartiers/:id/predictions      → prédiction agrégée quartier
 *   GET /clients                        → tous les clients (avec coordonnées si dispo)
 *
 * Carte : react-leaflet + TileLayer OSM + GeoJSON Points
 * FIX : getBounds() invalide sur les Points → calcul manuel des bounds
 */
import React, { useEffect, useState, useCallback, useRef } from 'react';
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin, Users, RefreshCw, AlertCircle, Eye, EyeOff,
  BrainCircuit, X,
} from 'lucide-react';

const FASTAPI_BASE = import.meta.env?.VITE_API_URL || 'http://localhost:8000';

/* ─── Tokens ─── */
const T = {
  green:       '#1CB05E', greenDark: '#15803d', greenLight: 'rgba(28,176,94,0.10)',
  blue:        '#2563eb', blueLight:  'rgba(37,99,235,0.10)',
  amber:       '#d97706', amberLight: 'rgba(217,119,6,0.10)',
  danger:      '#dc2626', dangerLight:'rgba(220,38,38,0.10)',
  border:  '#e2e8f0', bg: '#f8fafc', card: '#ffffff',
  text:    '#0f172a', muted: '#475569', faint: '#94a3b8',
};

/* ─── Consommation config ─── */
const CONSO_CFG = {
  low:     { color: '#16a34a', fillColor: '#22c55e', label: 'Faible',  fill: 'rgba(34,197,94,0.22)' },
  medium:  { color: '#1d4ed8', fillColor: '#3b82f6', label: 'Moyenne', fill: 'rgba(59,130,246,0.22)' },
  high:    { color: '#b45309', fillColor: '#f59e0b', label: 'Forte',   fill: 'rgba(245,158,11,0.22)' },
  unknown: { color: '#64748b', fillColor: '#94a3b8', label: 'Inconnu', fill: 'rgba(148,163,184,0.18)' },
};

function classifyConso(v) {
  if (v == null) return 'unknown';
  const n = Number(v);
  if (n < 200) return 'low';
  if (n < 500) return 'medium';
  return 'high';
}

function Spinner({ size = 18, color = T.green }) {
  return (
    <RefreshCw
      size={size}
      color={color}
      style={{ animation: 'spin 0.8s linear infinite', display: 'block' }}
    />
  );
}

/* ─── Calcul du centre d'une feature Point (fix getBounds invalide) ─── */
function getFeatureCenter(feature) {
  if (!feature?.geometry) return null;
  const { type, coordinates } = feature.geometry;

  if (type === 'Point') {
    // coordinates = [lng, lat]
    return [coordinates[1], coordinates[0]];
  }
  if (type === 'Polygon' || type === 'MultiPolygon') {
    // Utiliser getBounds de Leaflet — valide pour les polygones
    try {
      const layer = L.geoJSON(feature);
      const bounds = layer.getBounds();
      if (bounds.isValid()) {
        const c = bounds.getCenter();
        return [c.lat, c.lng];
      }
    } catch (_) {}
  }
  return null;
}

/* ─── Calcul des bounds manuelles pour une FeatureCollection de Points ─── */
function computeBoundsFromFeatures(features) {
  const coords = features
    .map((f) => getFeatureCenter(f))
    .filter(Boolean);

  if (coords.length === 0) return null;

  const lats = coords.map((c) => c[0]);
  const lngs = coords.map((c) => c[1]);
  return [
    [Math.min(...lats), Math.min(...lngs)],
    [Math.max(...lats), Math.max(...lngs)],
  ];
}

/* ─── Composant interne qui ajuste la vue ─── */
function MapController({ features, selectedFeature }) {
  const map = useMap();

  useEffect(() => {
    if (selectedFeature) {
      const center = getFeatureCenter(selectedFeature);
      if (center) {
        map.setView(center, 15, { animate: true });
      }
      return;
    }
    if (features && features.length > 0) {
      const bounds = computeBoundsFromFeatures(features);
      if (bounds) {
        map.fitBounds(bounds, { padding: [40, 40] });
      }
    }
  }, [features, selectedFeature, map]);

  return null;
}

/* ─── Sidebar ─── */
function Sidebar({
  quartiers, clients,
  selectedQuartierId, setSelectedQuartierId,
  filterConso, setFilterConso,
  filterZone, setFilterZone,
  showClients, setShowClients,
  loading, onQuartierSelect,
}) {
  const filtered = quartiers.filter((q) => {
    const matchConso = !filterConso || classifyConso(q.avg_consommation) === filterConso;
    const matchZone  = !filterZone  || (q.zone_type && q.zone_type.toLowerCase().includes(filterZone));
    return matchConso && matchZone;
  });

  return (
    <div style={{
      width: 300, minWidth: 260, background: T.card,
      borderRight: `1px solid ${T.border}`,
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
      fontFamily: "'DM Sans', sans-serif",
    }}>
      {/* Header */}
      <div style={{ padding: '18px 18px 12px', borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        </div>

        {/* Filtre consommation */}
        <select
          value={filterConso}
          onChange={(e) => { setFilterConso(e.target.value); setSelectedQuartierId(''); }}
          style={{ width: '100%', marginBottom: 8, padding: '7px 10px', borderRadius: 9, border: `1px solid ${T.border}`, fontSize: 12.5, color: T.muted, background: T.bg, outline: 'none' }}
        >
          <option value="">Toutes consommations</option>
          <option value="low">🟢 Faible</option>
          <option value="medium">🔵 Moyenne</option>
          <option value="high">🟠 Élevée</option>
        </select>

        {/* Filtre zone */}
        <select
          value={filterZone}
          onChange={(e) => { setFilterZone(e.target.value); setSelectedQuartierId(''); }}
          style={{ width: '100%', padding: '7px 10px', borderRadius: 9, border: `1px solid ${T.border}`, fontSize: 12.5, color: T.muted, background: T.bg, outline: 'none' }}
        >
          <option value="">Toutes les zones</option>
          <option value="residentiel">Résidentiel</option>
          <option value="commercial">Commercial</option>
          <option value="industriel">Industriel</option>
        </select>
      </div>

      {/* Toggle clients */}
      <div style={{ padding: '10px 18px', borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
        <button
          onClick={() => setShowClients((v) => !v)}
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: 9, border: `1px solid ${showClients ? T.green : T.border}`, background: showClients ? T.greenLight : T.bg, cursor: 'pointer' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Users size={13} color={showClients ? T.green : T.faint} />
            <span style={{ fontSize: 12.5, fontWeight: 600, color: showClients ? T.greenDark : T.muted }}>
              Clients ({clients.length})
            </span>
          </div>
          {showClients ? <Eye size={13} color={T.green} /> : <EyeOff size={13} color={T.faint} />}
        </button>
      </div>

      {/* Légende */}
      <div style={{ margin: '0 18px 10px', marginTop: 10, background: T.bg, borderRadius: 12, padding: '10px 14px', border: `1px solid ${T.border}`, flexShrink: 0 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>Légende</div>
        {Object.entries(CONSO_CFG).filter(([k]) => k !== 'unknown').map(([key, { color, label }]) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: T.muted, marginBottom: 4 }}>
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: color, flexShrink: 0 }} />
            <span>{label}</span>
          </div>
        ))}
      </div>

      {/* Liste quartiers */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 18px 12px' }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>
          {filtered.length} quartier{filtered.length !== 1 ? 's' : ''}
        </div>
        {loading
          ? <div style={{ display: 'flex', justifyContent: 'center', padding: '20px 0' }}><Spinner /></div>
          : filtered.map((q) => {
              const catKey = filterConso && ['low', 'medium', 'high'].includes(filterConso) ? filterConso : classifyConso(q.avg_consommation);
              const cfg = CONSO_CFG[catKey] || CONSO_CFG.unknown;
              const sel = String(selectedQuartierId) === String(q.id);
              return (
                <div
                  key={q.id}
                  onClick={() => { onQuartierSelect(q); setSelectedQuartierId(sel ? '' : String(q.id)); }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, padding: '9px 11px', marginBottom: 5,
                    borderRadius: 11, border: `1.5px solid ${sel ? cfg.color : T.border}`,
                    background: sel ? cfg.fill : T.bg, cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: cfg.color, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {q.nom || `Quartier ${q.id}`}
                    </div>
                    <div style={{ fontSize: 11, color: T.faint, marginTop: 1 }}>
                      {q.client_count || 0} clients{q.zone_type ? ` · ${q.zone_type}` : ''}
                    </div>
                  </div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: cfg.color, fontFamily: "'JetBrains Mono', monospace", flexShrink: 0 }}>
                    {q.avg_consommation != null ? Number(q.avg_consommation).toFixed(0) : '—'}
                    <span style={{ fontSize: 9.5, fontWeight: 400, color: T.faint }}>kWh</span>
                  </span>
                </div>
              );
            })
        }
      </div>
    </div>
  );
}

/* ─── QuartierPanel ─── */
function QuartierPanel({ quartier, onClose }) {
  const [pred,    setPred]    = useState(null);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState({ pred: true, clients: true });
  const [horizon, setHorizon] = useState('month');
  const [tab,     setTab]     = useState('overview');

  useEffect(() => {
    if (!quartier) return;
    setPred(null); setClients([]);
    setLoading({ pred: true, clients: true });

    fetch(`${FASTAPI_BASE}/quartiers/${quartier.id}/predictions?horizon=${horizon}`)
      .then(r => r.ok ? r.json() : null).then(setPred)
      .catch(() => {})
      .finally(() => setLoading(l => ({ ...l, pred: false })));

    fetch(`${FASTAPI_BASE}/quartiers/${quartier.id}/clients`)
      .then(r => r.ok ? r.json() : [])
      .then(d => setClients(Array.isArray(d) ? d : []))
      .catch(() => setClients([]))
      .finally(() => setLoading(l => ({ ...l, clients: false })));
  }, [quartier, horizon]);

  if (!quartier) return null;

  const catKey = pred?.category || classifyConso(quartier.avg_consommation);
  const cfg    = CONSO_CFG[catKey] || CONSO_CFG.unknown;

  return (
    <div style={{
      position: 'absolute', top: 16, right: 16, bottom: 16, width: 320,
      background: T.card, borderRadius: 16, boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
      display: 'flex', flexDirection: 'column', overflow: 'hidden', zIndex: 1000,
      fontFamily: "'DM Sans', sans-serif",
    }}>
      {/* Header */}
      <div style={{ padding: '16px 18px', background: T.bg, borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: cfg.fill, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <MapPin size={16} color={cfg.color} />
            </div>
            <div>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: T.text }}>{quartier.nom || `Quartier ${quartier.id}`}</div>
              {quartier.zone_type && <div style={{ fontSize: 11.5, color: T.faint }}>{quartier.zone_type}</div>}
            </div>
          </div>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: T.faint }}>
            <X size={16} />
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          {[
            { label: 'Clients',    val: quartier.client_count || 0,                                                    color: T.blue },
            { label: 'Moy. conso', val: quartier.avg_consommation != null ? `${Number(quartier.avg_consommation).toFixed(0)} kWh` : '—', color: T.green },
            { label: 'Zone',       val: cfg.label,                                                                     color: cfg.color },
          ].map(({ label, val, color }) => (
            <div key={label} style={{ background: T.card, borderRadius: 9, padding: '9px 10px', border: `1px solid ${T.border}`, textAlign: 'center' }}>
              <div style={{ fontSize: 10, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>{label}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
        {[['overview', 'Prédiction'], ['clients', 'Clients']].map(([id, lbl]) => (
          <button key={id} onClick={() => setTab(id)} style={{
            flex: 1, padding: '11px', border: 'none', background: 'none', cursor: 'pointer',
            fontSize: 13, fontWeight: 600, color: tab === id ? T.green : T.muted,
            borderBottom: `2px solid ${tab === id ? T.green : 'transparent'}`,
            transition: 'all 0.15s', fontFamily: 'inherit',
          }}>{lbl}</button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px' }}>
        {tab === 'overview' && (
          <>
            <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
              {[['month', 'Mois'], ['year', 'Année']].map(([h, lbl]) => (
                <button key={h} onClick={() => setHorizon(h)} style={{
                  flex: 1, padding: '7px', border: `1.5px solid ${horizon === h ? T.green : T.border}`,
                  borderRadius: 9, background: horizon === h ? T.greenLight : T.bg,
                  cursor: 'pointer', fontSize: 12.5, fontWeight: 600,
                  color: horizon === h ? T.greenDark : T.muted, fontFamily: 'inherit', transition: 'all 0.15s',
                }}>{lbl}</button>
              ))}
            </div>

            {loading.pred
              ? <div style={{ display: 'flex', justifyContent: 'center', padding: '20px 0' }}><Spinner /></div>
              : pred
                ? <div style={{ background: cfg.fill, borderRadius: 14, padding: '16px', border: `1.5px solid ${cfg.color}40`, marginBottom: 14 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
                      Prédiction IA · {horizon === 'month' ? 'Mois prochain' : 'Année prochaine'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 28, fontWeight: 700, color: cfg.color, lineHeight: 1, fontFamily: "'JetBrains Mono', monospace" }}>
                          {pred.total != null ? Number(pred.total).toFixed(0) : '—'}
                          <span style={{ fontSize: 12, fontWeight: 400, color: T.muted, marginLeft: 5 }}>kWh total</span>
                        </div>
                        <div style={{ fontSize: 12, color: T.muted, marginTop: 5 }}>
                          Moy. {pred.average != null ? Number(pred.average).toFixed(0) : '—'} kWh/client
                          {pred.count != null && ` · ${pred.count} clients`}
                        </div>
                      </div>
                      <span style={{ background: cfg.color, color: '#fff', fontSize: 12, fontWeight: 700, padding: '4px 13px', borderRadius: 20 }}>{cfg.label}</span>
                    </div>
                  </div>
                : <div style={{ textAlign: 'center', padding: '20px 0', color: T.faint, fontSize: 12.5 }}>
                    <BrainCircuit size={24} color={T.border} style={{ display: 'block', margin: '0 auto 8px' }} />
                    Prédiction indisponible
                  </div>
            }

            <div style={{ background: T.bg, borderRadius: 12, padding: '12px 14px', border: `1px solid ${T.border}` }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Statistiques actuelles</div>
              {[
                ['Conso. totale',    quartier.total_consommation != null ? `${Number(quartier.total_consommation).toFixed(0)} kWh` : '—'],
                ['Conso. moy/client', quartier.avg_consommation != null ? `${Number(quartier.avg_consommation).toFixed(0)} kWh` : '—'],
                ['Nombre de clients', quartier.client_count ?? '—'],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 7, fontSize: 12.5 }}>
                  <span style={{ color: T.faint }}>{k}</span>
                  <span style={{ fontWeight: 700, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>{v}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'clients' && (
          loading.clients
            ? <div style={{ display: 'flex', justifyContent: 'center', padding: '20px 0' }}><Spinner /></div>
            : clients.length === 0
              ? <div style={{ textAlign: 'center', padding: '20px 0', color: T.faint, fontSize: 12.5 }}>Aucun client</div>
              : clients.map((c) => {
                  const ck = classifyConso(c.last_consommation);
                  const cc = CONSO_CFG[ck] || CONSO_CFG.unknown;
                  return (
                    <div key={c.client_id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: `1px solid ${T.border}` }}>
                      <div style={{ width: 9, height: 9, borderRadius: '50%', background: cc.color, flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {c.client_nom || `Client #${c.client_id}`}
                        </div>
                      </div>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: cc.color, fontFamily: "'JetBrains Mono', monospace" }}>
                        {c.last_consommation != null ? Number(c.last_consommation).toFixed(0) : '—'}
                        <span style={{ fontSize: 9.5, fontWeight: 400, color: T.faint }}>kWh</span>
                      </span>
                    </div>
                  );
                })
        )}
      </div>
    </div>
  );
}

/* ─── MAIN ─── */
export default function KenitraMap() {
  const [quartiers,          setQuartiers]          = useState([]);
  const [clients,            setClients]            = useState([]);
  const [geoJsonData,        setGeoJsonData]        = useState(null);
  const [loading,            setLoading]            = useState(true);
  const [error,              setError]              = useState(null);
  const [selectedQuartierId, setSelectedQuartierId] = useState('');
  const [selectedQuartier,   setSelectedQuartier]   = useState(null);
  const [filterConso,        setFilterConso]        = useState('');
  const [filterZone,         setFilterZone]         = useState('');
  const [showClients,        setShowClients]        = useState(false);

  const kenitraCenter = [34.257, -6.587];

  /* ── Charger les données API ── */
  const load = useCallback(() => {
    setLoading(true); setError(null);
    Promise.all([
      fetch(`${FASTAPI_BASE}/quartiers`).then(r => r.ok ? r.json() : []),
      fetch(`${FASTAPI_BASE}/clients?limit=500`).then(r => r.ok ? r.json() : []),
    ])
      .then(([q, c]) => {
        setQuartiers(Array.isArray(q) ? q : []);
        setClients(Array.isArray(c) ? c : c.clients || []);
      })
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  /* ── Charger le GeoJSON ── */
  useEffect(() => {
    fetch('/data/export.geojson')
      .then(res => {
        if (!res.ok) throw new Error('GeoJSON introuvable');
        return res.json();
      })
      .then(setGeoJsonData)
      .catch(err => console.error('Erreur GeoJSON:', err));
  }, []);

  const handleQuartierSelect = useCallback((q) => {
    setSelectedQuartier(prev => prev?.id === q.id ? null : q);
    setSelectedQuartierId(prev => String(prev) === String(q.id) ? '' : String(q.id));
  }, []);

  /* ── Filtrage des features GeoJSON ── */
  const filteredFeatures = geoJsonData?.features?.filter((feature) => {
    const name = feature.properties?.name || feature.properties?.nom;
    const quartier = quartiers.find(q => q.nom === name || feature.id === String(q.id));
    if (!quartier) return true; // afficher si pas de correspondance API
    const matchConso = !filterConso || classifyConso(quartier.avg_consommation) === filterConso;
    const matchZone  = !filterZone  || (quartier.zone_type && quartier.zone_type.toLowerCase().includes(filterZone));
    return matchConso && matchZone;
  }) || [];

  /* ── Feature GeoJSON sélectionnée (pour zoom) ── */
  const selectedFeature = selectedQuartierId && geoJsonData
    ? geoJsonData.features?.find(f => String(f.id) === String(selectedQuartierId)) || null
    : null;

  /* ── Style des features ── */
  const getFeatureStyle = useCallback((feature) => {
    const name = feature.properties?.name || feature.properties?.nom;
    const quartier = quartiers.find(q =>
      q.nom === name ||
      q.id === feature.properties?.quartier_id ||
      feature.id === String(q.id)
    );

    let catKey = 'unknown';
    if (quartier) {
      catKey = filterConso && ['low', 'medium', 'high'].includes(filterConso)
        ? filterConso
        : classifyConso(quartier.avg_consommation);
    }

    const cfg = CONSO_CFG[catKey] || CONSO_CFG.unknown;
    const isSelected = selectedQuartierId && quartier && String(quartier.id) === String(selectedQuartierId);

    return {
      fillColor: isSelected ? '#ef4444' : cfg.fillColor,
      weight: isSelected ? 4 : 1.5,
      opacity: 1,
      color: isSelected ? '#1e293b' : cfg.color,
      fillOpacity: isSelected ? 0.75 : 0.45,
    };
  }, [quartiers, filterConso, selectedQuartierId]);

  /* ── Événements par feature ── */
  const onEachFeature = useCallback((feature, layer) => {
    const name = feature.properties?.name || feature.properties?.nom;
    const quartier = quartiers.find(q =>
      q.nom === name ||
      q.id === feature.properties?.quartier_id ||
      feature.id === String(q.id)
    );

    const catKey = quartier ? classifyConso(quartier.avg_consommation) : 'unknown';
    const cfg = CONSO_CFG[catKey] || CONSO_CFG.unknown;
    layer.bindPopup(`
      <div style="font-family:'DM Sans',sans-serif;min-width:180px;">
        <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:6px;">
          ${quartier?.nom || name || `Quartier ${feature.id}`}
        </div>
        <div style="font-size:12px;color:#475569;margin-bottom:4px;">
          <b style="color:${cfg.color}">${cfg.label}</b> consommation
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:11.5px;">
          <div><span style="color:#94a3b8">Clients</span><br/><b>${quartier?.client_count || 0}</b></div>
          <div><span style="color:#94a3b8">Moy. conso.</span><br/><b>${quartier?.avg_consommation != null ? Number(quartier.avg_consommation).toFixed(0) + ' kWh' : '—'}</b></div>
          ${quartier?.zone_type ? `<div style="grid-column:1/-1"><span style="color:#94a3b8">Zone</span> <b>${quartier.zone_type}</b></div>` : ''}
        </div>
      </div>
    `);

    layer.on({
      mouseover: (e) => {
        if (!selectedQuartierId || (quartier && String(quartier.id) !== String(selectedQuartierId))) {
          e.target.setStyle({ fillOpacity: 0.75, weight: 3 });
        }
      },
      mouseout: (e) => {
        if (!selectedQuartierId || (quartier && String(quartier.id) !== String(selectedQuartierId))) {
          e.target.setStyle({ fillOpacity: 0.45, weight: 1.5 });
        }
      },
      click: () => {
        if (quartier) handleQuartierSelect(quartier);
      },
    });
  }, [quartiers, selectedQuartierId, handleQuartierSelect]);

  /* ── Clients filtrés ── */
  const filteredClients = showClients
    ? (selectedQuartierId
        ? clients.filter(c => String(c.quartier_id) === String(selectedQuartierId))
        : clients
      ).slice(0, 200)
    : [];

  return (
    <div style={{
      fontFamily: "'DM Sans', sans-serif",
      background: T.bg,
      height: '100vh',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap');
        @keyframes spin    { to { transform: rotate(360deg); } }
        @keyframes fadeUp  { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:none; } }
      `}</style>

      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 24px', background: T.card, borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: `linear-gradient(135deg, ${T.green}, ${T.greenDark})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <MapPin size={16} color="#fff" />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: T.text }}>Carte de Kénitra</h1>
            <p style={{ margin: 0, fontSize: 11.5, color: T.faint }}>Distribution électrique · SRM · Quartiers & Clients</p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {error && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', background: 'rgba(220,38,38,0.08)', borderRadius: 8, border: '1px solid rgba(220,38,38,0.2)' }}>
              <AlertCircle size={13} color={T.danger} />
              <span style={{ fontSize: 12, color: T.danger }}>API indisponible</span>
            </div>
          )}
          <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 13px', background: T.card, border: `1px solid ${T.border}`, borderRadius: 9, fontSize: 12.5, fontWeight: 600, color: T.muted, cursor: 'pointer', fontFamily: 'inherit' }}>
            {loading ? <Spinner size={12} /> : <RefreshCw size={12} />}
            Actualiser
          </button>
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <Sidebar
          quartiers={quartiers} clients={clients}
          selectedQuartierId={selectedQuartierId} setSelectedQuartierId={setSelectedQuartierId}
          filterConso={filterConso} setFilterConso={setFilterConso}
          filterZone={filterZone}  setFilterZone={setFilterZone}
          showClients={showClients} setShowClients={setShowClients}
          loading={loading} onQuartierSelect={handleQuartierSelect}
        />

        {/* Zone carte */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          <MapContainer
            center={kenitraCenter}
            zoom={13}
            style={{ width: '100%', height: '100%' }}
            scrollWheelZoom={true}
          >
            {/* ── Fond de carte OSM ── */}
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/*
              ── FIX principal : MapController calcule les bounds manuellement
                 pour les features de type Point, évitant l'erreur
                 "Bounds are not valid" de fitBounds.
            */}
            <MapController
              features={filteredFeatures}
              selectedFeature={selectedFeature}
            />

            {/* ── Couche GeoJSON ── */}
            {geoJsonData && filteredFeatures.length > 0 && (
              <GeoJSON
                key={`geojson-${selectedQuartierId}-${filterConso}-${filterZone}`}
                data={{ type: 'FeatureCollection', features: filteredFeatures }}
                style={getFeatureStyle}
                onEachFeature={onEachFeature}
              />
            )}

            {/* ── Marqueurs clients ── */}
            {filteredClients.map((c) => {
              const lat = parseFloat(c.latitude);
              const lng = parseFloat(c.longitude);
              if (isNaN(lat) || isNaN(lng)) return null;
              if (lat < 33.5 || lat > 35.5 || lng < -7.5 || lng > -5.5) return null;

              const catKey = classifyConso(c.last_consommation);
              const cfg = CONSO_CFG[catKey] || CONSO_CFG.unknown;

              return (
                <CircleMarker
                  key={c.client_id || `${lat}-${lng}`}
                  center={[lat, lng]}
                  radius={5}
                  pathOptions={{ color: '#fff', fillColor: cfg.fillColor, fillOpacity: 0.9, weight: 1.5 }}
                >
                  <Popup>
                    <div style={{ fontFamily: 'sans-serif', minWidth: 160 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>
                        {c.client_nom || `Client #${c.client_id}`}
                      </div>
                      <div style={{ fontSize: 12, color: '#475569' }}>
                        ⚡ {c.last_consommation != null ? `${Number(c.last_consommation).toFixed(0)} kWh` : '—'}
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
          </MapContainer>

          {/* Loading overlay */}
          {loading && (
            <div style={{ position: 'absolute', inset: 0, background: 'rgba(248,250,252,0.85)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, zIndex: 999 }}>
              <Spinner size={28} />
              <span style={{ fontSize: 13.5, color: T.muted }}>Chargement de la carte…</span>
            </div>
          )}

          {/* Quartier detail panel */}
          {selectedQuartier && (
            <QuartierPanel
              quartier={selectedQuartier}
              onClose={() => { setSelectedQuartier(null); setSelectedQuartierId(''); }}
            />
          )}

          {/* Bottom legend bar */}
          <div style={{
            position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
            background: T.card, borderRadius: 12, border: `1px solid ${T.border}`,
            padding: '8px 16px', display: 'flex', gap: 16, alignItems: 'center',
            boxShadow: '0 4px 16px rgba(0,0,0,0.08)', zIndex: 500, flexWrap: 'wrap',
            fontFamily: "'DM Sans', sans-serif",
          }}>
            {Object.entries(CONSO_CFG).filter(([k]) => k !== 'unknown').map(([key, { color, label }]) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: T.muted }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: color }} />
                {label}
              </div>
            ))}
            <div style={{ width: 1, height: 14, background: T.border }} />
            <div style={{ fontSize: 11.5, color: T.faint }}>
              {quartiers.length} quartiers · {clients.length} clients
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}