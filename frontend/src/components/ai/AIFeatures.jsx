// components/ai/AIFeatures.jsx
import React, { useState, useEffect } from 'react';
import {
  Brain,
  Cpu,
  BarChart3,
  History,
  Play,
  Download,
  TrendingUp,
  Shield,
  Loader2,
  AlertCircle,
  CheckCircle
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line
} from 'recharts';

const AIFeatures = () => {
  const [status, setStatus] = useState(null);
  const [models, setModels] = useState([]);
  const [featureImportance, setFeatureImportance] = useState(null);
  const [pipelineHistory, setPipelineHistory] = useState(null);
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('status');

  useEffect(() => {
    fetchAIStatus();
    fetchModels();
    fetchPipelineHistory();
  }, []);

  const fetchAIStatus = async () => {
    try {
      const response = await fetch('http://localhost:8000/ai/status');
      if (response.ok) {
        const data = await response.json();
        setStatus(data);
      }
    } catch (err) {
      console.error('Erreur lors du chargement du status IA:', err);
    }
  };

  const fetchModels = async () => {
    try {
      const response = await fetch('http://localhost:8000/ai/models');
      if (response.ok) {
        const data = await response.json();
        setModels(data);
      }
    } catch (err) {
      console.error('Erreur lors du chargement des modèles:', err);
    }
  };

  const fetchPipelineHistory = async () => {
    try {
      const response = await fetch('http://localhost:8000/ai/pipeline/history');
      if (response.ok) {
        const data = await response.json();
        setPipelineHistory(data);
      }
    } catch (err) {
      console.error('Erreur lors du chargement de l\'historique:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchFeatureImportance = async (modelName) => {
    setLoading(true);
    try {
      const response = await fetch(`http://localhost:8000/ai/feature-importance?model_name=${modelName}`);
      if (response.ok) {
        const data = await response.json();
        setFeatureImportance(data);
      }
    } catch (err) {
      console.error('Erreur lors du chargement de l\'importance des features:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchBatchPredictions = async () => {
    setLoading(true);
    try {
      const response = await fetch('http://localhost:8000/ai/predictions/batch?horizon=month');
      if (response.ok) {
        const data = await response.json();
        setPredictions(data.predictions || []);
      }
    } catch (err) {
      console.error('Erreur lors du chargement des prédictions:', err);
    } finally {
      setLoading(false);
    }
  };

  const runPipeline = async () => {
    setRunningPipeline(true);
    try {
      const response = await fetch('http://localhost:8000/ai/pipeline/run', { method: 'POST' });
      if (response.ok) {
        const data = await response.json();
        alert(`Pipeline lancé avec succès! Task ID: ${data.task_id}`);
        setTimeout(() => {
          fetchPipelineHistory();
          fetchAIStatus();
          fetchModels();
        }, 5000);
      }
    } catch (err) {
      console.error('Erreur lors du lancement du pipeline:', err);
      alert('Erreur lors du lancement du pipeline');
    } finally {
      setRunningPipeline(false);
    }
  };

  const StatusCard = ({ title, value, status, icon: Icon }) => (
    <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center">
          <Icon className="w-5 h-5 text-gray-400 mr-2" />
          <h3 className="text-sm font-medium text-gray-500">{title}</h3>
        </div>
        {status === 'ok' && <CheckCircle className="w-5 h-5 text-green-500" />}
        {status === 'no_models' && <AlertCircle className="w-5 h-5 text-yellow-500" />}
      </div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header avec actions */}
      <div className="flex justify-between items-center">
        <div className="flex items-center">
          <Brain className="w-6 h-6 text-blue-600 mr-2" />
          <h1 className="text-2xl font-bold text-gray-900">IA & Prédictions</h1>
        </div>
        <button
          onClick={runPipeline}
          disabled={runningPipeline}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {runningPipeline ? (
            <Loader2 className="w-4 h-4 animate-spin mr-2" />
          ) : (
            <Play className="w-4 h-4 mr-2" />
          )}
          Lancer le Pipeline
        </button>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-100">
        <div className="flex space-x-8">
          <button
            onClick={() => setActiveTab('status')}
            className={`px-1 py-2 font-medium text-sm ${
              activeTab === 'status'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Statut
          </button>
          <button
            onClick={() => setActiveTab('models')}
            className={`px-1 py-2 font-medium text-sm ${
              activeTab === 'models'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Modèles
          </button>
          <button
            onClick={() => {
              setActiveTab('importance');
              fetchFeatureImportance('lightgbm');
            }}
            className={`px-1 py-2 font-medium text-sm ${
              activeTab === 'importance'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Importance des Features
          </button>
          <button
            onClick={() => {
              setActiveTab('predictions');
              fetchBatchPredictions();
            }}
            className={`px-1 py-2 font-medium text-sm ${
              activeTab === 'predictions'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Prédictions Batch
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-1 py-2 font-medium text-sm ${
              activeTab === 'history'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Historique
          </button>
        </div>
      </div>

      {/* Contenu */}
      {activeTab === 'status' && status && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatusCard
            title="Statut IA"
            value={status.status === 'ok' ? 'Actif' : 'Inactif'}
            status={status.status}
            icon={Brain}
          />
          <StatusCard
            title="Meilleur modèle"
            value={status.best_model || 'N/A'}
            icon={Cpu}
          />
          <StatusCard
            title="Dataset prêt"
            value={status.dataset_ready ? 'Oui' : 'Non'}
            status={status.dataset_ready ? 'ok' : 'no_models'}
            icon={BarChart3}
          />
          <StatusCard
            title="Lignes dataset"
            value={status.dataset_rows?.toLocaleString() || 0}
            icon={History}
          />
        </div>
      )}

      {activeTab === 'models' && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Modèle</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">RMSE</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">MAE</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">R²</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {models.map((model) => (
                  <tr key={model.model} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm font-medium">{model.model}</td>
                    <td className="px-6 py-4 text-sm">{model.rmse?.toFixed(2) || 'N/A'}</td>
                    <td className="px-6 py-4 text-sm">{model.mae?.toFixed(2) || 'N/A'}</td>
                    <td className="px-6 py-4 text-sm">{model.r2?.toFixed(4) || 'N/A'}</td>
                    <td className="px-6 py-4">
                      {model.error ? (
                        <span className="text-red-600 text-sm">Erreur</span>
                      ) : (
                        <span className="text-green-600 text-sm">Entraîné</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'importance' && featureImportance && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            Top Features - {featureImportance.model}
          </h3>
          <div className="space-y-3">
            {featureImportance.native_importance?.slice(0, 10).map((feature, idx) => (
              <div key={idx}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-700">{feature.feature}</span>
                  <span className="text-gray-500">{feature.importance.toFixed(3)}</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-blue-600 rounded-full h-2"
                    style={{ width: `${(feature.importance / featureImportance.native_importance[0].importance) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'predictions' && (
        <div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Prédictions batch</h3>
              <button
                onClick={fetchBatchPredictions}
                className="flex items-center px-3 py-1 text-sm bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"
              >
                <Download className="w-4 h-4 mr-1" />
                Actualiser
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client ID</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Prédiction (kWh)</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Intervalle bas</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Intervalle haut</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Confiance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {predictions.slice(0, 20).map((pred, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm">{pred.client_id}</td>
                      <td className="px-4 py-3 text-sm font-medium">{pred.prediction?.toLocaleString()}</td>
                      <td className="px-4 py-3 text-sm">{pred.confidence_interval?.lower?.toLocaleString()}</td>
                      <td className="px-4 py-3 text-sm">{pred.confidence_interval?.upper?.toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span className="text-green-600 text-sm">{Math.round(pred.confidence * 100)}%</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'history' && pipelineHistory && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Datasets</h3>
            <div className="space-y-3">
              {Object.entries(pipelineHistory.datasets || {}).map(([key, dataset]) => (
                <div key={key} className="border-b border-gray-100 pb-3">
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-medium text-gray-900">{key}</span>
                    <span className="text-xs text-gray-500">
                      {new Date(dataset.last_modified).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-sm text-gray-600">
                    Lignes: {dataset.rows?.toLocaleString()} | Taille: {dataset.size_kb} KB
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Modèles entraînés</h3>
            <div className="space-y-3">
              {Object.entries(pipelineHistory.models || {}).map(([name, model]) => (
                <div key={name} className="border-b border-gray-100 pb-3">
                  <div className="flex justify-between items-start mb-2">
                    <span className="font-medium text-gray-900">{name}</span>
                    <span className="text-xs text-gray-500">
                      {new Date(model.last_modified).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-sm text-gray-600">
                    Taille: {model.size_kb} KB
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AIFeatures;