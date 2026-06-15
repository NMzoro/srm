/**
 * Dashboard.jsx — SRM Kénitra
 * Compatible FastAPI :
 *   GET /dashboard/stats
 *   GET /ai/status
 *   GET /ai/models
 *   GET /ai/pipeline/history
 * Design: Refined utility-tech, vert SRM #1CB05E, typographie DM Sans + JetBrains Mono
 */
import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Zap, Users, FileText, TrendingUp, TrendingDown, RefreshCw,
  Activity, Database, Cpu, CheckCircle, AlertCircle, Clock,
  BarChart2, BrainCircuit, ArrowUpRight, Layers, Calendar, Thermometer,
} from 'lucide-react';

const FASTAPI_BASE = import.meta.env?.VITE_API_URL || 'http://localhost:8000';

/* ─── Design Tokens ─── */
const T = {
  green:      '#1CB05E',
  greenDark:  '#15803d',
  greenLight: 'rgba(28,176,94,0.09)',
  greenMid:   'rgba(28,176,94,0.18)',
  blue:       '#2563eb',
  blueLight:  'rgba(37,99,235,0.09)',
  purple:     '#7c3aed',
  purpleLight:'rgba(124,58,237,0.09)',
  amber:      '#d97706',
  amberLight: 'rgba(217,119,6,0.09)',
  danger:     '#dc2626',
  dangerLight:'rgba(220,38,38,0.09)',
  border:     '#e2e8f0',
  borderMid:  '#cbd5e1',
  bg:         '#f8fafc',
  card:       '#ffffff',
  text:       '#0f172a',
  muted:      '#475569',
  faint:      '#94a3b8',
  subtle:     '#64748b',
};

/* ─── Fonts injection ─── */
const FONTS = `@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');`;

/* ─── Helpers ─── */
function fmt(n) {
  if (n == null) return '—';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000)    return (n / 1_000).toFixed(1) + 'k';
  return Number(n).toLocaleString('fr-MA');
}
function fmtKwh(n) {
  if (n == null) return '—';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + ' GWh';
  if (n >= 1_000)    return (n / 1_000).toFixed(1) + ' MWh';
  return Number(n).toFixed(0) + ' kWh';
}
function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

/* ─── useFetch hook ─── */
function useFetch(url) {
  const [data, setData]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState(null);
  const load = useCallback(() => {
    setLoading(true); setError(null);
    fetch(url)
      .then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(e.detail || `HTTP ${r.status}`)))
      .then(setData)
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
}

/* ─── Mini bar chart (SVG) ─── */
function Sparkbar({ values = [], color = T.green, height = 36 }) {
  if (!values.length) return null;
  const max = Math.max(...values, 1);
  const w = 4, gap = 3;
  const total = values.length * w + (values.length - 1) * gap;
  return (
    <svg width={total} height={height} style={{ display: 'block' }}>
      {values.map((v, i) => {
        const barH = Math.max(2, (v / max) * height);
        return (
          <rect
            key={i} x={i * (w + gap)} y={height - barH}
            width={w} height={barH} rx={1}
            fill={color} opacity={i === values.length - 1 ? 1 : 0.45}
          />
        );
      })}
    </svg>
  );
}

/* ─── KPI Card ─── */
function KpiCard({ icon: Icon, label, value, sub, color = T.green, colorBg, trend, loading }) {
  return (
    <div style={{
      background: T.card, border: `1px solid ${T.border}`,
      borderRadius: 16, padding: '20px 22px',
      display: 'flex', flexDirection: 'column', gap: 10,
      boxShadow: '0 1px 3px rgba(15,23,42,0.06)',
      transition: 'box-shadow 0.2s',
      fontFamily: "'DM Sans', sans-serif",
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: T.subtle, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
          {label}
        </span>
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: colorBg || color + '18',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon size={17} color={color} />
        </div>
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color: T.text, lineHeight: 1, fontFamily: "'JetBrains Mono', monospace" }}>
        {loading ? <LoadingDots /> : value || '—'}
      </div>
      {sub && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: T.muted }}>
          {trend != null && (
            trend >= 0
              ? <TrendingUp size={13} color={T.green} />
              : <TrendingDown size={13} color={T.danger} />
          )}
          {sub}
        </div>
      )}
    </div>
  );
}

/* ─── Loading dots ─── */
function LoadingDots() {
  return (
    <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', paddingTop: 4 }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          width: 6, height: 6, borderRadius: '50%', background: T.faint,
          animation: `pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
        }} />
      ))}
    </span>
  );
}

/* ─── Pulse animation injection ─── */
const ANIM_CSS = `
@keyframes pulse { 0%,100%{opacity:.3}50%{opacity:1} }
@keyframes fadeUp { from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none} }
@keyframes spin { to{transform:rotate(360deg)} }
`;

/* ─── Model status dot ─── */
function ModelDot({ available }) {
  return (
    <span style={{
      display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
      background: available ? T.green : T.faint, marginRight: 6,
      boxShadow: available ? `0 0 0 2px ${T.greenMid}` : 'none',
    }} />
  );
}

/* ─── Section header ─── */
function SectionHeader({ title, icon: Icon, color = T.green, right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ width: 28, height: 28, borderRadius: 8, background: color + '15', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={14} color={color} />
        </div>
        <span style={{ fontSize: 13, fontWeight: 700, color: T.text, fontFamily: "'DM Sans', sans-serif", letterSpacing: '-0.01em' }}>{title}</span>
      </div>
      {right}
    </div>
  );
}

/* ─── Monthly bar chart ─── */
function MonthlyChart({ data = [], loading }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (!data.length || loading || typeof window === 'undefined') return;
    // Simple vanilla canvas chart to avoid Chart.js dependency
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    const W = rect.width, H = rect.height;
    const pad = { top: 16, right: 16, bottom: 36, left: 50 };
    const cW = W - pad.left - pad.right;
    const cH = H - pad.top - pad.bottom;
    const vals = data.map(d => d.total || 0);
    const maxV = Math.max(...vals, 1);
    const barW = cW / vals.length * 0.6;
    const gap   = cW / vals.length;
    ctx.clearRect(0, 0, W, H);
    // Grid
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 0.5;
    [0.25, 0.5, 0.75, 1].forEach(r => {
      const y = pad.top + cH * (1 - r);
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + cW, y); ctx.stroke();
      ctx.fillStyle = T.faint;
      ctx.font = '10px DM Sans, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(fmtKwh(maxV * r), pad.left - 6, y + 3.5);
    });
    // Bars
    vals.forEach((v, i) => {
      const x = pad.left + i * gap + gap / 2 - barW / 2;
      const barH = (v / maxV) * cH;
      const y = pad.top + cH - barH;
      const isLast = i === vals.length - 1;
      ctx.fillStyle = isLast ? T.green : T.green + '55';
      ctx.beginPath();
      ctx.roundRect?.(x, y, barW, barH, [3, 3, 0, 0]) || ctx.rect(x, y, barW, barH);
      ctx.fill();
      // Label
      if (data[i]?.mois) {
        const lbl = data[i].mois.slice(5); // MM
        ctx.fillStyle = T.faint;
        ctx.font = '10px DM Sans, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lbl, x + barW / 2, H - 10);
      }
    });
    // Y-axis line
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.left, pad.top); ctx.lineTo(pad.left, pad.top + cH); ctx.stroke();
  }, [data, loading]);

  return (
    <div style={{ position: 'relative', width: '100%', height: 180 }}>
      {loading
        ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}><LoadingDots /></div>
        : <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
      }
    </div>
  );
}

/* ─── Top clients table ─── */
function TopClientsTable({ data = [], loading }) {
  if (loading) return <div style={{ padding: '20px 0', textAlign: 'center' }}><LoadingDots /></div>;
  if (!data.length) return <div style={{ color: T.faint, fontSize: 13, padding: '16px 0' }}>Aucune donnée</div>;
  const max = Math.max(...data.map(d => d.total || 0), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {data.map((c, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: T.faint, width: 16, textAlign: 'right' }}>{i + 1}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: T.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: 3 }}>
              {c.client_nom || `Client #${i + 1}`}
            </div>
            <div style={{ height: 5, borderRadius: 3, background: T.bg, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${((c.total || 0) / max) * 100}%`, background: T.green, borderRadius: 3, transition: 'width 0.6s ease' }} />
            </div>
          </div>
          <span style={{ fontSize: 12, fontFamily: "'JetBrains Mono', monospace", fontWeight: 600, color: T.greenDark, whiteSpace: 'nowrap' }}>
            {fmtKwh(c.total)}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ─── Tarif distribution ─── */
function TarifDonut({ data = [], loading }) {
  if (loading) return <div style={{ padding: '20px 0', textAlign: 'center' }}><LoadingDots /></div>;
  if (!data.length) return <div style={{ color: T.faint, fontSize: 13 }}>Aucune donnée</div>;
  const total = data.reduce((s, d) => s + (d.n || 0), 0);
  const COLORS = [T.green, T.blue, T.purple, T.amber, '#06b6d4', '#ec4899'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {data.slice(0, 6).map((d, i) => {
        const pct = total > 0 ? ((d.n / total) * 100) : 0;
        return (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 8, height: 8, borderRadius: 2, background: COLORS[i % COLORS.length], flexShrink: 0 }} />
            <span style={{ fontSize: 12.5, color: T.text, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {d.type_tarif || '—'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ width: 60, height: 4, borderRadius: 2, background: T.bg }}>
                <div style={{ height: '100%', width: `${pct}%`, background: COLORS[i % COLORS.length], borderRadius: 2 }} />
              </div>
              <span style={{ fontSize: 11, fontFamily: "'JetBrains Mono', monospace", color: T.subtle, width: 32, textAlign: 'right' }}>
                {pct.toFixed(0)}%
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ─── AI Status panel ─── */
function AiStatusPanel({ status, loading }) {
  if (loading) return <div style={{ padding: '12px 0' }}><LoadingDots /></div>;
  if (!status) return null;
  const models = status.models || [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {models.map(m => (
          <div key={m.model} style={{
            display: 'flex', alignItems: 'center', gap: 6,
            background: m.available ? T.greenLight : T.bg,
            border: `1px solid ${m.available ? T.green + '40' : T.border}`,
            borderRadius: 8, padding: '6px 10px',
          }}>
            <ModelDot available={m.available} />
            <span style={{ fontSize: 12, fontWeight: 600, color: T.text, fontFamily: "'DM Sans', sans-serif" }}>
              {m.model.replace('_', ' ')}
            </span>
          </div>
        ))}
      </div>
      {status.best_model && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: T.greenLight, borderRadius: 10, border: `1px solid ${T.green}30` }}>
          <CheckCircle size={14} color={T.green} />
          <span style={{ fontSize: 12.5, color: T.greenDark, fontWeight: 600 }}>
            Meilleur modèle actif : <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>{status.best_model}</span>
          </span>
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11.5, color: T.muted }}>
          Dataset : {status.dataset_ready
            ? <span style={{ color: T.green, fontWeight: 600 }}>✓ prêt</span>
            : <span style={{ color: T.danger }}>✗ manquant</span>}
          {status.dataset_rows != null && <span style={{ color: T.faint }}> · {fmt(status.dataset_rows)} lignes</span>}
        </span>
      </div>
    </div>
  );
}

/* ─── Pipeline history ─── */
function PipelineHistory({ hist, loading }) {
  if (loading) return <div style={{ padding: '12px 0' }}><LoadingDots /></div>;
  if (!hist) return null;
  const datasets = hist.datasets || {};
  const models   = hist.models   || {};
  const rows = [
    ...Object.entries(datasets).map(([k, v]) => ({ key: k, ...v, kind: 'dataset' })),
    ...Object.entries(models).map(([k, v])   => ({ key: k, ...v, kind: 'model' })),
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rows.map(r => (
        <div key={r.key} style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '8px 12px', background: T.bg, borderRadius: 8,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {r.kind === 'dataset'
              ? <Database size={13} color={T.blue} />
              : <Cpu size={13} color={T.purple} />
            }
            <span style={{ fontSize: 12, fontWeight: 600, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>
              {r.key}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0 }}>
            {r.rows != null && (
              <span style={{ fontSize: 11, color: T.faint }}>{fmt(r.rows)} lignes</span>
            )}
            {r.size_kb != null && (
              <span style={{ fontSize: 11, color: T.faint }}>{r.size_kb} KB</span>
            )}
            {r.last_modified && (
              <span style={{ fontSize: 11, color: T.faint }}>
                {new Date(r.last_modified).toLocaleDateString('fr-MA', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── MAIN DASHBOARD ─── */
export default function Dashboard() {
  const { data: stats,   loading: lStats,  error: eStats,  reload: rStats  } = useFetch(`${FASTAPI_BASE}/dashboard/stats`);
  const { data: aiStatus, loading: lAi,   error: eAi,    reload: rAi     } = useFetch(`${FASTAPI_BASE}/ai/status`);
  const { data: hist,    loading: lHist,   error: eHist,  reload: rHist   } = useFetch(`${FASTAPI_BASE}/ai/pipeline/history`);

  const reload = () => { rStats(); rAi(); rHist(); };

  const anyError = eStats || eAi;
  const lastRefresh = new Date().toLocaleTimeString('fr-MA', { hour: '2-digit', minute: '2-digit' });

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif", background: T.bg, minHeight: '100vh', padding: '28px 32px' }}>
      <style>{FONTS}{ANIM_CSS}</style>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: `linear-gradient(135deg, ${T.green}, ${T.greenDark})`, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: T.greenGlow}}>
              <Zap size={18} color="#fff" />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: T.text, letterSpacing: '-0.02em' }}>SRM Kénitra</h1>
              <p style={{ margin: 0, fontSize: 12.5, color: T.subtle }}>Tableau de bord · Distribution électrique</p>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {anyError && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: T.dangerLight, border: `1px solid ${T.danger}30`, borderRadius: 8, padding: '6px 12px' }}>
              <AlertCircle size={13} color={T.danger} />
              <span style={{ fontSize: 12, color: T.danger }}>API indisponible</span>
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: T.faint }}>
            <Clock size={12} />
            {lastRefresh}
          </div>
          <button
            onClick={reload}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: T.card, border: `1px solid ${T.border}`, borderRadius: 10, fontSize: 13, fontWeight: 600, color: T.muted, cursor: 'pointer', fontFamily: 'inherit' }}
          >
            <RefreshCw size={13} style={{ animation: (lStats || lAi) ? 'spin 1s linear infinite' : 'none' }} />
            Actualiser
          </button>
        </div>
      </div>

      {/* ── KPI Row ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
        <KpiCard
          icon={Users} label="Clients" color={T.blue}
          value={lStats ? null : fmt(stats?.total_clients)}
          sub={`${fmt(stats?.total_factures)} factures`}
          loading={lStats}
        />
        <KpiCard
          icon={Zap} label="Conso. totale" color={T.green}
          value={lStats ? null : fmtKwh(stats?.total_consommation_kwh)}
          sub="historique complet"
          loading={lStats}
        />
        <KpiCard
          icon={BarChart2} label="Conso. moyenne" color={T.purple}
          value={lStats ? null : fmtKwh(stats?.avg_consommation_kwh)}
          sub="par facture"
          loading={lStats}
        />
        <KpiCard
          icon={BrainCircuit} label="Modèles IA" color={T.amber}
          value={lAi ? null : (aiStatus?.models?.filter(m => m.available).length ?? '—') + ' / 4'}
          sub={aiStatus?.best_model ? `Meilleur : ${aiStatus.best_model}` : 'Aucun entraîné'}
          loading={lAi}
        />
      </div>

      {/* ── Main grid ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 20, marginBottom: 20 }}>

        {/* Monthly consumption chart */}
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 3px rgba(15,23,42,0.05)' }}>
          <SectionHeader title="Consommation mensuelle (12 derniers mois)" icon={Activity} />
          <MonthlyChart data={stats?.monthly_consumption || []} loading={lStats} />
          {stats?.monthly_consumption?.length > 0 && (
            <div style={{ display: 'flex', gap: 20, marginTop: 14, borderTop: `1px solid ${T.border}`, paddingTop: 14 }}>
              {(() => {
                const mc = stats.monthly_consumption;
                if (mc.length < 2) return null;
                const last = mc[mc.length - 1]?.total || 0;
                const prev = mc[mc.length - 2]?.total || 1;
                const delta = ((last - prev) / prev * 100).toFixed(1);
                return (
                  <>
                    <div>
                      <div style={{ fontSize: 11, color: T.faint, marginBottom: 3 }}>Dernier mois</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>{fmtKwh(last)}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: T.faint, marginBottom: 3 }}>Variation</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: delta >= 0 ? T.amber : T.green, fontFamily: "'JetBrains Mono', monospace" }}>
                        {delta > 0 ? '+' : ''}{delta}%
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: T.faint, marginBottom: 3 }}>Pic annuel</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>{fmtKwh(Math.max(...mc.map(d => d.total || 0)))}</div>
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>

        {/* Top clients */}
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 3px rgba(15,23,42,0.05)' }}>
          <SectionHeader title="Top 5 consommateurs" icon={TrendingUp} color={T.amber} />
          <TopClientsTable data={stats?.top5_clients || []} loading={lStats} />
        </div>
      </div>

      {/* ── Secondary grid ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20 }}>

        {/* Tarif distribution */}
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 3px rgba(15,23,42,0.05)' }}>
          <SectionHeader title="Répartition tarifaire" icon={Layers} color={T.blue} />
          <TarifDonut data={stats?.by_type_tarif || []} loading={lStats} />
        </div>

        {/* AI status */}
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 3px rgba(15,23,42,0.05)' }}>
          <SectionHeader title="État des modèles IA" icon={BrainCircuit} color={T.purple} />
          <AiStatusPanel status={aiStatus} loading={lAi} />
        </div>

        {/* Pipeline history */}
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 3px rgba(15,23,42,0.05)' }}>
          <SectionHeader title="Historique pipeline" icon={Database} color={T.green}
            right={
              <button onClick={rHist} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: T.faint, cursor: 'pointer', fontSize: 12, padding: '2px 6px', borderRadius: 6 }}>
                <RefreshCw size={11} />Actualiser
              </button>
            }
          />
          <PipelineHistory hist={hist} loading={lHist} />
        </div>
      </div>

      {/* ── Footer ── */}
      <div style={{ marginTop: 28, display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 16, borderTop: `1px solid ${T.border}` }}>
        <span style={{ fontSize: 11.5, color: T.faint }}>
          SRM Kénitra · Système Intelligent de Prévision · 
        </span>
        <span style={{ fontSize: 11.5, color: T.faint }}>v1.0.0</span>
      </div>
    </div>
  );
}