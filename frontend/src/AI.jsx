/**
 * AI.jsx — SRM Kénitra · Système Intelligent de Prévision
 * Compatible FastAPI :
 *   GET  /ai/status
 *   GET  /ai/models
 *   POST /ai/predict            body: { client_id, horizon }
 *   GET  /ai/predictions/batch
 *   GET  /ai/feature-importance?model_name=lightgbm
 *   GET  /ai/pipeline/history
 *   POST /ai/pipeline/run
 */
import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  BrainCircuit, Zap, RefreshCw, ChevronDown, ChevronUp,
  CheckCircle, AlertCircle, Clock, BarChart2, TrendingUp, TrendingDown,
  Database, Cpu, Layers, FlaskConical, BookOpen, Play, Star,
  Activity, Thermometer, Calendar, Users, Settings2, Info,
  ArrowRight, Terminal, Package, Gauge,
} from 'lucide-react';

const FASTAPI_BASE = import.meta.env?.VITE_API_URL || 'http://localhost:8000';

/* ─── Fonts ─── */
const FONTS = `@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap');`;
const ANIM = `
@keyframes spin    { to { transform: rotate(360deg); } }
@keyframes fadeUp  { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:none; } }
@keyframes pulse   { 0%,100%{opacity:1} 50%{opacity:0.4} }
@keyframes blink   { 0%,100%{opacity:1} 50%{opacity:0} }
`;

/* ─── Tokens ─── */
const T = {
  green:       '#1CB05E', greenDark: '#15803d', greenLight: 'rgba(28,176,94,0.08)', greenGlow: '0 4px 18px rgba(28,176,94,0.22)',
  blue:        '#2563eb', blueLight: 'rgba(37,99,235,0.08)',
  purple:      '#7c3aed', purpleLight: 'rgba(124,58,237,0.08)',
  amber:       '#d97706', amberLight: 'rgba(217,119,6,0.08)',
  danger:      '#dc2626', dangerLight: 'rgba(220,38,38,0.08)',
  cyan:        '#0891b2', cyanLight:  'rgba(8,145,178,0.08)',
  bg:    '#f8fafc', card: '#ffffff', border: '#e2e8f0',
  text:  '#0f172a', muted: '#475569', faint: '#94a3b8',
};

/* ─── Pipeline steps ─── */
const PIPELINE_STEPS = [
  {
    id: 'collection', icon: Database, color: T.blue,
    title: 'Collecte de données', agent: 'agent_data_collection.py',
    description: 'Extraction MySQL (factures, clients, compteurs, relevés). Météo historique via Open-Meteo API. Jours fériés marocains + Ramadan via AlAdhan API.',
    features: ['Historique MySQL SRM Kénitra', 'Météo Open-Meteo (34.02°N, -6.84°E)', 'Température min/max/mean, humidité, précipitations', 'Rayonnement solaire, vitesse du vent', 'Jours fériés civils marocains', 'Mois Ramadan (AlAdhan gToHCalendar API)', 'Saisons + comptage week-ends'],
  },
  {
    id: 'cleaning', icon: FlaskConical, color: T.purple,
    title: 'Nettoyage des données', agent: 'agent_data_cleaning.py',
    description: 'Nettoyage complet : dates invalides, consommations négatives, doublons. Détection d\'anomalies par IQR et seuil 3× médiane. Feature engineering de base.',
    features: ['Fix dates (date_ancien, date_nouveau)', 'Recalcul nb_jours manquants', 'Suppression doublons (priorité code relevé)', 'Outliers : IQR + 3× médiane', 'Flag is_anomaly', 'consommation_log = log1p(consommation)', 'Clip consommation ≥ 0'],
  },
  {
    id: 'features', icon: Layers, color: T.green,
    title: 'Feature Engineering', agent: 'agent_feature_engineering.py',
    description: 'Création de features temporelles avancées pour capturer les patterns de consommation. Lag, rolling et encodage.',
    features: ['conso_lag_1 (période N-1)', 'conso_lag_12 (même mois an-1)', 'conso_mean_3m (rolling 3 mois)', 'conso_mean_12m (rolling 12 mois)', 'Encodage code_releve N=0 E=1 A=2 C=3', 'Toutes features météo + calendrier'],
  },
  {
    id: 'split', icon: Activity, color: T.cyan,
    title: 'Split chronologique', agent: 'agent_train_test_split.py',
    description: 'Division temporelle stricte pour éviter le data leakage.',
    features: ['Train : 70% des mois', 'Validation : 15% des mois', 'Test : 15% des mois', 'TimeSeriesSplit (5 folds) pour CV', 'Tri chronologique strict'],
  },
  {
    id: 'models', icon: Cpu, color: T.amber,
    title: 'Entraînement & Optuna', agent: 'agent_algo.py',
    description: 'Entraînement de 4 modèles ML avec optimisation automatique Optuna. Preprocessor fitté UNE SEULE FOIS (fix data leakage).',
    features: ['Ridge Regression (alpha Optuna)', 'Random Forest (50 trials)', 'XGBoost (100 trials, 2h timeout)', 'LightGBM (100 trials, 2h timeout)', 'Preprocessor partagé (1 fit)', 'Modèles + preprocessor sauvegardés'],
  },
  {
    id: 'evaluation', icon: Star, color: T.purple,
    title: 'Évaluation & Comparaison', agent: 'agent_evaluation.py + agent_comparaison.py',
    description: 'Évaluation rigoureuse sur jeu de test, comparaison des modèles, sélection automatique.',
    features: ['RMSE, MAE, R², MAPE, SMAPE', 'Évaluation sur vrais modèles (no fake data)', 'Comparaison CSV + best_model.json', 'Statut : Production Ready / Acceptable / Needs Improvement'],
  },
  {
    id: 'shap', icon: BookOpen, color: '#be185d',
    title: 'Interprétabilité SHAP', agent: 'agent_feature_importance.py',
    description: 'Analyse SHAP + importance native pour comprendre les décisions du modèle.',
    features: ['SHAP TreeExplainer / LinearExplainer', 'Summary plot + Beeswarm plot', 'Feature importance bar chart (top 20)', 'Export CSV valeurs SHAP', 'mean |SHAP| par feature', 'JSON top features par modèle'],
  },
];

const FEATURES_INFO = [
  { icon: Thermometer, label: 'Météo', color: T.blue, items: ['temp_max, temp_min, temp_mean', 'humidity (humidité relative %)', 'precipitation_sum (mm)', 'wind_speed_max (km/h)', 'solar_radiation_sum (MJ/m²)'] },
  { icon: Calendar, label: 'Calendrier', color: T.purple, items: ['season (hiver / printemps / été / automne)', 'is_ramadan (0/1)', 'holiday_count_in_month', 'weekend_count_in_month', 'mois, annee'] },
  { icon: Zap, label: 'Consommation', color: T.green, items: ['conso_lag_1 (période N-1)', 'conso_lag_12 (même mois an-1)', 'conso_mean_3m (rolling 3 mois)', 'conso_mean_12m (rolling 12 mois)', 'consommation_log, nb_jours'] },
  { icon: Users, label: 'Client', color: T.amber, items: ['tarif_client', 'type_tarif_client (encodé)', 'code_releve_enc (N/E/A/C)', 'ancien_index, nouvel_index', 'is_anomaly'] },
];

/* ─── Sub-components ─── */
function Spinner({ size = 18, color = T.green }) {
  return <RefreshCw size={size} color={color} style={{ animation: 'spin 0.8s linear infinite' }} />;
}

function StatusDot({ ok, pulse = false }) {
  return (
    <span style={{
      display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
      background: ok ? T.green : T.faint, flexShrink: 0,
      boxShadow: ok ? `0 0 0 2px rgba(28,176,94,0.2)` : 'none',
      animation: ok && pulse ? 'pulse 2s ease-in-out infinite' : 'none',
    }} />
  );
}

function SectionNav({ sections, active, onSelect }) {
  return (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 24 }}>
      {sections.map(({ id, label, icon: Icon }) => (
        <button key={id} onClick={() => onSelect(id)} style={{
          display: 'flex', alignItems: 'center', gap: 7,
          padding: '9px 16px', border: `1.5px solid ${active === id ? T.green : T.border}`,
          borderRadius: 10, background: active === id ? T.greenLight : T.card,
          cursor: 'pointer', fontSize: 13, fontWeight: 600, fontFamily: "'DM Sans', sans-serif",
          color: active === id ? T.greenDark : T.muted, transition: 'all 0.15s',
        }}>
          <Icon size={14} color={active === id ? T.green : T.faint} />
          {label}
        </button>
      ))}
    </div>
  );
}

function KpiCard({ label, value, icon: Icon, color = T.green, loading }) {
  return (
    <div style={{ background: T.card, borderRadius: 14, border: `1px solid ${T.border}`, padding: '16px 18px', boxShadow: '0 1px 4px rgba(15,23,42,0.05)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', fontFamily: "'DM Sans', sans-serif" }}>{label}</span>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={14} color={color} />
        </div>
      </div>
      <div style={{ fontSize: 22, fontWeight: 700, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>
        {loading ? <span style={{ fontSize: 13, color: T.faint }}>…</span> : (value ?? '—')}
      </div>
    </div>
  );
}

/* ─── Pipeline step ─── */
function PipelineStep({ step, index, total, expanded, onToggle }) {
  const Icon = step.icon;
  return (
    <div style={{ display: 'flex', gap: 14 }}>
      {/* Timeline */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 36, flexShrink: 0 }}>
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: step.color + '18', border: `2px solid ${step.color}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <Icon size={16} color={step.color} />
        </div>
        {index < total - 1 && (
          <div style={{ width: 2, flex: 1, minHeight: 16, background: step.color + '30', marginTop: 4 }} />
        )}
      </div>
      {/* Card */}
      <div style={{ flex: 1, paddingBottom: index < total - 1 ? 14 : 0 }}>
        <div
          onClick={onToggle}
          style={{
            background: T.card, border: `1px solid ${expanded ? step.color + '60' : T.border}`,
            borderRadius: 12, padding: '13px 16px',
            cursor: 'pointer', transition: 'border 0.2s',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: T.text, fontFamily: "'DM Sans', sans-serif" }}>{step.title}</div>
            <code style={{ fontSize: 11, color: T.faint, background: T.bg, padding: '1px 6px', borderRadius: 4, marginTop: 3, display: 'inline-block' }}>{step.agent}</code>
          </div>
          {expanded ? <ChevronUp size={15} color={T.faint} /> : <ChevronDown size={15} color={T.faint} />}
        </div>
        {expanded && (
          <div style={{ background: T.bg, border: `1px solid ${step.color}30`, borderRadius: '0 0 12px 12px', padding: '14px 16px', borderTop: 'none', animation: 'fadeUp 0.2s ease' }}>
            <p style={{ fontSize: 12.5, color: T.muted, margin: '0 0 12px', lineHeight: 1.6, fontFamily: "'DM Sans', sans-serif" }}>{step.description}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {step.features.map((f, i) => (
                <span key={i} style={{ fontSize: 11.5, background: T.card, border: `1px solid ${T.border}`, borderRadius: 6, padding: '3px 9px', color: T.text, fontFamily: "'DM Sans', sans-serif" }}>{f}</span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Model card ─── */
function ModelCard({ model, isBest }) {
  const metrics = [
    ['RMSE', model.RMSE ?? model.RMSE_test],
    ['MAE',  model.MAE  ?? model.MAE_test],
    ['R²',   model.R2   ?? model.R2_test],
    ['MAPE', (model.MAPE ?? model.MAPE_test) != null ? ((model.MAPE ?? model.MAPE_test).toFixed(1) + '%') : null],
  ].filter(([, v]) => v != null);

  return (
    <div style={{
      background: isBest ? T.greenLight : T.bg,
      border: `1.5px solid ${isBest ? T.green : T.border}`,
      borderRadius: 14, padding: '16px 18px', position: 'relative', overflow: 'hidden',
    }}>
      {isBest && (
        <div style={{ position: 'absolute', top: 10, right: 12, background: T.green, color: '#fff', fontSize: 10, fontWeight: 700, padding: '2px 9px', borderRadius: 20, letterSpacing: '0.05em', fontFamily: "'DM Sans', sans-serif" }}>
          ★ MEILLEUR
        </div>
      )}
      <div style={{ fontSize: 14, fontWeight: 700, color: isBest ? T.greenDark : T.text, marginBottom: 12, fontFamily: "'DM Sans', sans-serif", textTransform: 'capitalize' }}>
        {(model.model || model.Modele || '—').replace(/_/g, ' ')}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 14px' }}>
        {metrics.map(([k, v]) => (
          <div key={k}>
            <div style={{ fontSize: 10, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', fontFamily: "'DM Sans', sans-serif" }}>{k}</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: isBest ? T.greenDark : T.text, fontFamily: "'JetBrains Mono', monospace" }}>
              {typeof v === 'number' ? v.toFixed(3) : v}
            </div>
          </div>
        ))}
      </div>
      {model.Statut && (
        <div style={{ marginTop: 10 }}>
          <span style={{
            fontSize: 11, fontWeight: 600, padding: '2px 9px', borderRadius: 20, fontFamily: "'DM Sans', sans-serif",
            background: model.Statut === 'Production Ready' ? T.greenLight : model.Statut === 'Acceptable' ? T.amberLight : T.dangerLight,
            color: model.Statut === 'Production Ready' ? T.greenDark : model.Statut === 'Acceptable' ? T.amber : T.danger,
          }}>{model.Statut}</span>
        </div>
      )}
    </div>
  );
}

/* ─── Predict form + result ─── */
function PredictSection() {
  const [clientId, setClientId] = useState('');
  const [horizon,  setHorizon]  = useState('month');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState(null);
  const [result,   setResult]   = useState(null);
  const inputRef = useRef();

  const predict = () => {
    if (!clientId) { setError('Veuillez saisir un ID client.'); return; }
    setLoading(true); setError(null); setResult(null);
    fetch(`${FASTAPI_BASE}/ai/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: Number(clientId), horizon }),
    })
      .then(r => r.ok ? r.json() : r.json().then(e => Promise.reject(e.detail || `HTTP ${r.status}`)))
      .then(setResult)
      .catch(e => setError(String(e)))
      .finally(() => setLoading(false));
  };

  const catCfg = {
    low:    { label: 'Faible',  color: T.greenDark, bg: T.greenLight,  dot: T.green },
    medium: { label: 'Moyenne', color: '#1d4ed8',   bg: T.blueLight,   dot: T.blue },
    high:   { label: 'Forte',   color: '#92400e',   bg: T.amberLight,  dot: T.amber },
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Form */}
      <div style={{ background: T.card, borderRadius: 16, border: `1px solid ${T.border}`, padding: '22px 24px', boxShadow: '0 1px 6px rgba(15,23,42,0.04)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <BrainCircuit size={16} color={T.green} />
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: T.text, fontFamily: "'DM Sans', sans-serif" }}>Prédiction de consommation</h2>
        </div>
        <p style={{ fontSize: 12.5, color: T.faint, margin: '0 0 20px', lineHeight: 1.6, fontFamily: "'DM Sans', sans-serif" }}>
          Saisissez un ID client pour obtenir une prédiction. Le modèle analyse le profil historique, la météo et le calendrier culturel.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 10, alignItems: 'flex-end' }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', display: 'block', marginBottom: 6, fontFamily: "'DM Sans', sans-serif" }}>ID Client</label>
            <input
              ref={inputRef}
              type="number" value={clientId} onChange={e => setClientId(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && predict()}
              placeholder="ex: 1"
              style={{ width: '100%', padding: '10px 12px', border: `1px solid ${T.border}`, borderRadius: 10, fontSize: 13.5, fontFamily: "'JetBrains Mono', monospace", outline: 'none', background: T.bg, color: T.text, boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', display: 'block', marginBottom: 6, fontFamily: "'DM Sans', sans-serif" }}>Horizon</label>
            <select value={horizon} onChange={e => setHorizon(e.target.value)}
              style={{ width: '100%', padding: '10px 12px', border: `1px solid ${T.border}`, borderRadius: 10, fontSize: 13, fontFamily: "'DM Sans', sans-serif", outline: 'none', background: T.bg, color: T.text, cursor: 'pointer' }}>
              <option value="month">Mois prochain</option>
              <option value="year">Année prochaine</option>
            </select>
          </div>
          <button
            onClick={predict} disabled={loading}
            style={{
              padding: '10px 22px', background: loading ? T.faint : T.green, color: '#fff',
              border: 'none', borderRadius: 10, fontSize: 13.5, fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer', fontFamily: "'DM Sans', sans-serif",
              display: 'flex', alignItems: 'center', gap: 7,
              boxShadow: loading ? 'none' : T.greenGlow,
            }}
          >
            {loading ? <Spinner size={14} color="#fff" /> : <Play size={14} />}
            Prédire
          </button>
        </div>
        {error && (
          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: T.dangerLight, borderRadius: 10, border: `1px solid ${T.danger}30` }}>
            <AlertCircle size={14} color={T.danger} />
            <span style={{ fontSize: 12.5, color: T.danger, fontFamily: "'DM Sans', sans-serif" }}>{error}</span>
          </div>
        )}
      </div>

      {/* Result */}
      {result && (() => {
        const cfg = catCfg[result.category] || { label: result.category, color: T.faint, bg: '#f1f5f9', dot: T.faint };
        return (
          <div style={{ background: cfg.bg, border: `1.5px solid ${cfg.dot}40`, borderRadius: 16, padding: '20px 22px', animation: 'fadeUp 0.3s ease' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10, fontFamily: "'DM Sans', sans-serif" }}>
              Résultat · Client #{result.client_id} · {result.horizon === 'month' ? 'Mois prochain' : 'Année prochaine'}
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
              <div>
                <div style={{ fontSize: 42, fontWeight: 700, color: cfg.dot, lineHeight: 1, fontFamily: "'JetBrains Mono', monospace" }}>
                  {result.predicted_consumption != null ? Number(result.predicted_consumption).toFixed(1) : '—'}
                  <span style={{ fontSize: 16, fontWeight: 400, color: T.muted, marginLeft: 8 }}>kWh</span>
                </div>
                <div style={{ marginTop: 10, display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ background: cfg.dot, color: '#fff', fontSize: 12.5, fontWeight: 700, padding: '4px 14px', borderRadius: 20, fontFamily: "'DM Sans', sans-serif" }}>{cfg.label}</span>
                  {result.model_used && <span style={{ background: T.card, color: T.muted, fontSize: 11.5, fontWeight: 600, padding: '3px 10px', borderRadius: 20, border: `1px solid ${T.border}`, fontFamily: "'DM Sans', sans-serif" }}>{result.model_used}</span>}
                </div>
              </div>
              {result.model_metrics && (
                <div style={{ background: T.card, borderRadius: 12, padding: '14px 16px', border: `1px solid ${T.border}` }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10, fontFamily: "'DM Sans', sans-serif" }}>Métriques modèle</div>
                  {['RMSE', 'MAE', 'R2', 'MAPE'].filter(k => result.model_metrics[k] != null).map(k => (
                    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 14, marginBottom: 5 }}>
                      <span style={{ fontSize: 12, color: T.faint, fontFamily: "'DM Sans', sans-serif" }}>{k}</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>
                        {k === 'MAPE' ? Number(result.model_metrics[k]).toFixed(1) + '%' : Number(result.model_metrics[k]).toFixed(3)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {result.monthly_breakdown && (
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 12, color: T.muted, marginBottom: 8, fontFamily: "'DM Sans', sans-serif" }}>Répartition mensuelle estimée</div>
                <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 48 }}>
                  {result.monthly_breakdown.map((v, i) => {
                    const maxV = Math.max(...result.monthly_breakdown, 1);
                    return (
                      <div key={i} title={`Mois ${i + 1} : ${v} kWh`} style={{
                        flex: 1, borderRadius: '3px 3px 0 0',
                        background: i === result.monthly_breakdown.length - 1 ? cfg.dot : cfg.dot + '55',
                        height: `${Math.max(4, (v / maxV) * 48)}px`,
                        transition: 'height 0.5s ease', cursor: 'default',
                      }} />
                    );
                  })}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 10, color: T.faint, fontFamily: "'DM Sans', sans-serif" }}>
                  <span>Mois 1</span><span>Mois 12</span>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Categories legend */}
      <div style={{ background: T.card, borderRadius: 14, border: `1px solid ${T.border}`, padding: '16px 20px' }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginBottom: 12, fontFamily: "'DM Sans', sans-serif" }}>Catégories de consommation</div>
        <div style={{ display: 'flex', gap: 10 }}>
          {[
            { label: 'Faible',  range: '< 200 kWh',   color: T.green,   bg: T.greenLight },
            { label: 'Moyenne', range: '200–500 kWh',  color: T.blue,    bg: T.blueLight },
            { label: 'Forte',   range: '≥ 500 kWh',    color: T.amber,   bg: T.amberLight },
          ].map(({ label, range, color, bg }) => (
            <div key={label} style={{ flex: 1, background: bg, borderRadius: 10, padding: '12px 14px', border: `1px solid ${color}30` }}>
              <div style={{ width: 10, height: 10, borderRadius: '50%', background: color, marginBottom: 6 }} />
              <div style={{ fontSize: 13.5, fontWeight: 700, color, fontFamily: "'DM Sans', sans-serif" }}>{label}</div>
              <div style={{ fontSize: 11.5, color: T.faint, fontFamily: "'DM Sans', sans-serif" }}>{range}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─── Feature importance ─── */
function FeaturesSection() {
  const [features,   setFeatures]   = useState([]);
  const [loading,    setLoading]    = useState(false);
  const [loaded,     setLoaded]     = useState(false);
  const [modelName,  setModelName]  = useState('lightgbm');

  const load = useCallback(() => {
    setLoading(true);
    fetch(`${FASTAPI_BASE}/ai/feature-importance?model_name=${modelName}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d) {
          const feats = d.shap_importance?.length ? d.shap_importance : d.native_importance || [];
          setFeatures(feats);
        }
        setLoaded(true);
      })
      .catch(() => setLoaded(true))
      .finally(() => setLoading(false));
  }, [modelName]);

  const maxImp = features.length ? (features[0]?.importance ?? features[0]?.mean_abs_shap ?? 1) : 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Feature groups */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
        {FEATURES_INFO.map(({ icon: Icon, label, color, items }) => (
          <div key={label} style={{ background: T.card, borderRadius: 14, border: `1px solid ${T.border}`, padding: '18px 20px', boxShadow: '0 1px 4px rgba(15,23,42,0.04)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <div style={{ width: 30, height: 30, borderRadius: 8, background: color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={15} color={color} />
              </div>
              <span style={{ fontSize: 14, fontWeight: 700, color: T.text, fontFamily: "'DM Sans', sans-serif" }}>{label}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {items.map((item, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <div style={{ width: 5, height: 5, borderRadius: '50%', background: color, flexShrink: 0 }} />
                  <code style={{ fontSize: 12, color: T.text, background: T.bg, padding: '2px 7px', borderRadius: 5, fontFamily: "'JetBrains Mono', monospace" }}>{item}</code>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Live importance */}
      <div style={{ background: T.card, borderRadius: 16, border: `1px solid ${T.border}`, padding: '20px 22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: T.text, fontFamily: "'DM Sans', sans-serif" }}>Importance des features (temps réel)</h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select value={modelName} onChange={e => { setModelName(e.target.value); setLoaded(false); setFeatures([]); }}
              style={{ padding: '7px 10px', border: `1px solid ${T.border}`, borderRadius: 8, fontSize: 12.5, fontFamily: "'DM Sans', sans-serif", outline: 'none', background: T.bg, color: T.text }}>
              {['lightgbm', 'xgboost', 'random_forest', 'ridge'].map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <button onClick={load} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', background: T.green, color: '#fff', border: 'none', borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: "'DM Sans', sans-serif" }}>
              {loading ? <Spinner size={12} color="#fff" /> : <BarChart2 size={13} />}
              Charger
            </button>
          </div>
        </div>

        {loading && <div style={{ display: 'flex', justifyContent: 'center', padding: '30px 0' }}><Spinner size={24} /></div>}

        {!loading && loaded && features.length === 0 && (
          <div style={{ textAlign: 'center', padding: '30px 0' }}>
            <BarChart2 size={28} color={T.border} style={{ marginBottom: 10 }} />
            <p style={{ fontSize: 13, color: T.faint, margin: 0, fontFamily: "'DM Sans', sans-serif" }}>
              Lancez d'abord le pipeline ML pour générer les importances
            </p>
          </div>
        )}

        {!loading && features.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {features.slice(0, 15).map((f, i) => {
              const val = f.importance ?? f.mean_abs_shap ?? 0;
              const pct = Math.round((val / maxImp) * 100);
              const barColor = i < 3 ? T.green : i < 7 ? T.blue : T.purple;
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 12, fontFamily: "'JetBrains Mono', monospace", color: T.text, width: 190, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {f.feature}
                  </span>
                  <div style={{ flex: 1, height: 8, background: T.bg, borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: barColor, borderRadius: 4, transition: 'width 0.6s ease' }} />
                  </div>
                  <span style={{ fontSize: 11.5, color: T.faint, width: 55, textAlign: 'right', fontFamily: "'JetBrains Mono', monospace" }}>
                    {typeof val === 'number' ? val.toFixed(3) : val}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Batch predictions ─── */
function BatchSection() {
  const [batch,   setBatch]   = useState(null);
  const [loading, setLoading] = useState(false);
  const [loaded,  setLoaded]  = useState(false);

  const load = () => {
    setLoading(true);
    fetch(`${FASTAPI_BASE}/ai/predictions/batch?horizon=month`)
      .then(r => r.ok ? r.json() : null)
      .then(setBatch)
      .catch(() => {})
      .finally(() => { setLoading(false); setLoaded(true); });
  };

  const preds = batch?.predictions || [];
  const summary = preds.reduce((acc, p) => {
    acc[p.category] = (acc[p.category] || 0) + 1;
    return acc;
  }, {});

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {!loaded && !loading && (
        <div style={{ background: T.card, borderRadius: 16, border: `1px dashed ${T.border}`, padding: '48px', textAlign: 'center' }}>
          <Users size={32} color={T.border} style={{ marginBottom: 12 }} />
          <p style={{ color: T.faint, fontSize: 13, margin: '0 0 18px', fontFamily: "'DM Sans', sans-serif" }}>
            Vue globale des prédictions
          </p>
          <button onClick={load} style={{ padding: '10px 26px', background: T.green, color: '#fff', border: 'none', borderRadius: 10, fontSize: 13.5, fontWeight: 700, cursor: 'pointer', boxShadow: T.greenGlow, fontFamily: "'DM Sans', sans-serif" }}>
            Charger les prédictions
          </button>
        </div>
      )}

      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 0', gap: 14 }}>
          <Spinner size={28} />
          <span style={{ fontSize: 13, color: T.faint, fontFamily: "'DM Sans', sans-serif" }}>Calcul en cours…</span>
        </div>
      )}

      {loaded && !loading && preds.length > 0 && (
        <>
          {/* Summary cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
            {[
              { key: 'low',    label: 'Faible',  color: T.green,  bg: T.greenLight,  dot: '●' },
              { key: 'medium', label: 'Moyenne', color: T.blue,   bg: T.blueLight,   dot: '●' },
              { key: 'high',   label: 'Forte',   color: T.amber,  bg: T.amberLight,  dot: '●' },
            ].map(({ key, label, color, bg, dot }) => (
              <div key={key} style={{ background: bg, borderRadius: 14, border: `1.5px solid ${color}30`, padding: '18px 20px', textAlign: 'center' }}>
                <div style={{ fontSize: 14, color, marginBottom: 6, fontFamily: "'DM Sans', sans-serif" }}>{dot} {label}</div>
                <div style={{ fontSize: 34, fontWeight: 700, color, fontFamily: "'JetBrains Mono', monospace" }}>{summary[key] || 0}</div>
                <div style={{ fontSize: 11.5, color: T.faint, marginTop: 4, fontFamily: "'DM Sans', sans-serif" }}>clients</div>
              </div>
            ))}
          </div>

          {/* Table */}
          <div style={{ background: T.card, borderRadius: 16, border: `1px solid ${T.border}`, overflow: 'hidden' }}>
            <div style={{ padding: '14px 20px', borderBottom: `1px solid ${T.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: T.text, fontFamily: "'DM Sans', sans-serif" }}>Prédictions par client</h3>
              <span style={{ fontSize: 12, color: T.faint, fontFamily: "'DM Sans', sans-serif" }}>{preds.length} clients · mois prochain</span>
            </div>
            <div style={{ overflowX: 'auto', maxHeight: 480, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead style={{ background: T.bg, position: 'sticky', top: 0 }}>
                  <tr>
                    {['ID', 'Prédiction', 'Catégorie', 'Modèle'].map(h => (
                      <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: T.faint, textTransform: 'uppercase', letterSpacing: '0.07em', fontFamily: "'DM Sans', sans-serif" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preds.map((p, i) => {
                    const catCfg = { low: [T.green, T.greenLight, 'Faible'], medium: [T.blue, T.blueLight, 'Moyenne'], high: [T.amber, T.amberLight, 'Forte'] }[p.category] || [T.faint, '#f1f5f9', p.category || '—'];
                    return (
                      <tr key={i} style={{ borderBottom: `1px solid ${T.border}` }}>
                        <td style={{ padding: '10px 16px', fontSize: 12.5, color: T.muted, fontFamily: "'JetBrains Mono', monospace" }}>#{p.client_id}</td>
                        <td style={{ padding: '10px 16px', fontSize: 14, fontWeight: 700, color: T.text, fontFamily: "'JetBrains Mono', monospace" }}>
                          {p.predicted_consumption != null ? Number(p.predicted_consumption).toFixed(1) : '—'} <span style={{ fontSize: 10, fontWeight: 400, color: T.faint }}>kWh</span>
                        </td>
                        <td style={{ padding: '10px 16px' }}>
                          <span style={{ background: catCfg[1], color: catCfg[0], fontSize: 11.5, fontWeight: 700, padding: '3px 10px', borderRadius: 20, fontFamily: "'DM Sans', sans-serif" }}>{catCfg[2]}</span>
                        </td>
                        <td style={{ padding: '10px 16px', fontSize: 12, color: T.faint, fontFamily: "'JetBrains Mono', monospace" }}>{p.model_used || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ─── MAIN ─── */
export default function SrmAi() {
  const [status,       setStatus]       = useState(null);
  const [models,       setModels]       = useState([]);
  const [pipelineHist, setPipelineHist] = useState(null);
  const [loading,      setLoading]      = useState({ status: true, models: true, hist: false });
  const [expandedStep, setExpandedStep] = useState(null);
  const [activeSection,setActiveSection]= useState('pipeline');
  const [runningPipe,  setRunningPipe]  = useState(false);

  const loadStatus = useCallback(() => {
    setLoading(l => ({ ...l, status: true }));
    fetch(`${FASTAPI_BASE}/ai/status`)
      .then(r => r.ok ? r.json() : null).then(setStatus)
      .catch(() => setStatus(null))
      .finally(() => setLoading(l => ({ ...l, status: false })));
  }, []);

  const loadModels = useCallback(() => {
    setLoading(l => ({ ...l, models: true }));
    fetch(`${FASTAPI_BASE}/ai/models`)
      .then(r => r.ok ? r.json() : [])
      .then(d => setModels(Array.isArray(d) ? d : []))
      .catch(() => setModels([]))
      .finally(() => setLoading(l => ({ ...l, models: false })));
  }, []);

  const loadHistory = useCallback(() => {
    setLoading(l => ({ ...l, hist: true }));
    fetch(`${FASTAPI_BASE}/ai/pipeline/history`)
      .then(r => r.ok ? r.json() : null).then(setPipelineHist)
      .catch(() => {})
      .finally(() => setLoading(l => ({ ...l, hist: false })));
  }, []);

  const runPipeline = () => {
    setRunningPipe(true);
    fetch(`${FASTAPI_BASE}/ai/pipeline/run`, { method: 'POST' })
      .then(r => r.ok ? r.json() : null)
      .catch(() => {})
      .finally(() => setTimeout(() => setRunningPipe(false), 3000));
  };

  useEffect(() => { loadStatus(); loadModels(); loadHistory(); }, []);

  const modelsReady = status?.models?.filter(m => m.available).length > 0;
  const bestModel   = status?.best_model;

  const SECTIONS = [
    { id: 'pipeline',  label: 'Pipeline ML',   icon: Layers },
    { id: 'features',  label: 'Features',       icon: Database },
    { id: 'models',    label: 'Modèles',        icon: Cpu },
    { id: 'predict',   label: 'Prédiction',     icon: BrainCircuit },
    { id: 'batch',     label: 'Vue globale',    icon: Users },
  ];

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif", background: T.bg, minHeight: '100vh', padding: '28px 32px' }}>
      <style>{FONTS}{ANIM}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: `linear-gradient(135deg, ${T.green}, ${T.greenDark})`, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: T.greenGlow }}>
            <BrainCircuit size={22} color="#fff" />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: T.text, letterSpacing: '-0.02em' }}>Intelligence Artificielle</h1>
            <p style={{ margin: '3px 0 0', fontSize: 12.5, color: T.faint }}>Système de Prévision de Consommation Électrique · SRM Kénitra</p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, background: T.card, border: `1px solid ${modelsReady ? T.green + '40' : T.border}`, borderRadius: 20, padding: '7px 14px' }}>
            <StatusDot ok={modelsReady} pulse={modelsReady} />
            <span style={{ fontSize: 12.5, fontWeight: 600, color: modelsReady ? T.green : T.faint, fontFamily: "'DM Sans', sans-serif" }}>
              {loading.status ? 'Vérification…' : modelsReady ? 'Opérationnel' : 'Aucun modèle'}
            </span>
          </div>
          <button onClick={() => { loadStatus(); loadModels(); loadHistory(); }}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: T.card, border: `1px solid ${T.border}`, borderRadius: 10, fontSize: 13, fontWeight: 600, color: T.muted, cursor: 'pointer', fontFamily: "'DM Sans', sans-serif" }}>
            {(loading.status || loading.models) ? <Spinner size={13} /> : <RefreshCw size={13} />}
            Actualiser
          </button>
          <button onClick={runPipeline} disabled={runningPipe}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', background: runningPipe ? T.faint : T.green, color: '#fff', border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: runningPipe ? 'not-allowed' : 'pointer', fontFamily: "'DM Sans', sans-serif", boxShadow: runningPipe ? 'none' : T.greenGlow }}>
            {runningPipe ? <Spinner size={13} color="#fff" /> : <Terminal size={13} />}
            {runningPipe ? 'Pipeline lancé…' : 'Lancer pipeline'}
          </button>
        </div>
      </div>

      {/* KPI row */}
      {status && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 22 }}>
          <KpiCard label="Modèle actif"    value={bestModel || '—'}                     icon={Star}    color={T.green}  loading={loading.status} />
          <KpiCard label="Modèles dispo."  value={`${status?.models?.filter(m => m.available).length || 0} / 4`} icon={Package} color={T.blue}   loading={loading.status} />
          <KpiCard label="Dataset"         value={status.dataset_ready ? '✓ Prêt' : '✗ Manquant'}   icon={Database} color={status.dataset_ready ? T.green : T.danger} loading={loading.status} />
          <KpiCard label="Lignes dataset"  value={status.dataset_rows != null ? status.dataset_rows.toLocaleString('fr') : '—'} icon={Gauge} color={T.purple} loading={loading.status} />
        </div>
      )}

      {/* Section nav */}
      <SectionNav sections={SECTIONS} active={activeSection} onSelect={setActiveSection} />

      {/* ── Pipeline section ── */}
      {activeSection === 'pipeline' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20, animation: 'fadeUp 0.25s ease' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            <h2 style={{ fontSize: 15, fontWeight: 700, color: T.text, margin: '0 0 16px', fontFamily: "'DM Sans', sans-serif" }}>Étapes du pipeline ML</h2>
            {PIPELINE_STEPS.map((step, i) => (
              <PipelineStep key={step.id} step={step} index={i} total={PIPELINE_STEPS.length}
                expanded={expandedStep === step.id}
                onToggle={() => setExpandedStep(expandedStep === step.id ? null : step.id)}
              />
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ background: T.card, borderRadius: 16, border: `1px solid ${T.border}`, padding: '20px 22px', boxShadow: '0 1px 4px rgba(15,23,42,0.05)' }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: 8, fontFamily: "'DM Sans', sans-serif" }}>
                <Info size={14} color={T.blue} /> À propos du système
              </h3>
              {[
                ['Zone', 'Kénitra, Maroc (34.02°N, -6.84°E)'],
                ['Source', 'MySQL SRM + Open-Meteo + AlAdhan'],
                ['Cible', 'consommation (kWh) par période'],
                ['Classes', 'Faible / Moyenne / Forte'],
                ['Optimisation', 'Optuna (50–100 trials / modèle)'],
                ['Fix data leakage', 'Preprocessor fitté 1× sur X_train'],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', gap: 8, fontSize: 12, marginBottom: 7 }}>
                  <span style={{ color: T.faint, minWidth: 110, flexShrink: 0, fontFamily: "'DM Sans', sans-serif" }}>{k}</span>
                  <span style={{ color: T.text, fontWeight: 500, fontFamily: "'DM Sans', sans-serif" }}>{v}</span>
                </div>
              ))}
            </div>
            {/* Pipeline history */}
            {pipelineHist && (
              <div style={{ background: T.card, borderRadius: 14, border: `1px solid ${T.border}`, padding: '18px 20px' }}>
                <h3 style={{ fontSize: 13.5, fontWeight: 700, color: T.text, margin: '0 0 12px', fontFamily: "'DM Sans', sans-serif" }}>Dernière exécution</h3>
                {Object.entries(pipelineHist.datasets || {}).map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, marginBottom: 6 }}>
                    <code style={{ fontFamily: "'JetBrains Mono', monospace", color: T.text, fontSize: 11 }}>{k}</code>
                    <span style={{ color: T.faint }}>{v.rows?.toLocaleString('fr')} lignes · {v.size_kb} KB</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Features section ── */}
      {activeSection === 'features' && (
        <div style={{ animation: 'fadeUp 0.25s ease' }}>
          <FeaturesSection />
        </div>
      )}

      {/* ── Models section ── */}
      {activeSection === 'models' && (
        <div style={{ animation: 'fadeUp 0.25s ease' }}>
          {loading.models
            ? <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}><Spinner size={26} /></div>
            : models.length === 0
              ? <div style={{ background: T.card, borderRadius: 16, border: `1px dashed ${T.border}`, padding: '50px', textAlign: 'center' }}>
                  <Cpu size={32} color={T.border} style={{ marginBottom: 12 }} />
                  <p style={{ color: T.faint, fontSize: 13, margin: 0, fontFamily: "'DM Sans', sans-serif" }}>Aucun modèle entraîné. Lancez le pipeline d'abord.</p>
                </div>
              : <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 18 }}>
                    {models.map((m, i) => {
                      const name = (m.model || m.Modele || '').toLowerCase().replace(/ /g, '_');
                      return <ModelCard key={i} model={m} isBest={name === (bestModel || '').toLowerCase().replace(/ /g, '_')} />;
                    })}
                  </div>
                  <div style={{ background: T.card, borderRadius: 12, border: `1px solid ${T.border}`, padding: '14px 18px', fontSize: 12.5, color: T.muted, lineHeight: 1.7, fontFamily: "'DM Sans', sans-serif" }}>
                    <strong style={{ color: T.text }}>Guide métriques : </strong>
                    RMSE / MAE = erreur en kWh (plus bas = meilleur). R² ≈ 1 = bonne explication de la variance.
                    MAPE / SMAPE = erreur relative en % (plus bas = meilleur).
                  </div>
                </>
          }
        </div>
      )}

      {/* ── Predict section ── */}
      {activeSection === 'predict' && (
        <div style={{ maxWidth: 640, animation: 'fadeUp 0.25s ease' }}>
          <PredictSection />
        </div>
      )}

      {/* ── Batch section ── */}
      {activeSection === 'batch' && (
        <div style={{ animation: 'fadeUp 0.25s ease' }}>
          <BatchSection />
        </div>
      )}
    </div>
  );
}