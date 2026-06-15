// components/clients/ClientDetails.jsx
import React, { useState, useEffect } from 'react';
import { 
  X, 
  Zap, 
  Calendar, 
  CreditCard,
  TrendingUp,
  Activity,
  Loader2,
  AlertCircle,
  Download
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';

const ClientDetails = ({ clientId, onClose }) => {
  const [client, setClient] = useState(null);
  const [factures, setFactures] = useState([]);
  const [predictions, setPredictions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('historique');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (clientId) {
      fetchClientData();
    }
  }, [clientId]);

  const fetchClientData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [clientRes, facturesRes] = await Promise.all([
        fetch(`http://localhost:8000/clients/${clientId}`),
        fetch(`http://localhost:8000/clients/${clientId}/factures?limit=24`)
      ]);

      if (!clientRes.ok) throw new Error('Client non trouvé');
      
      const clientData = await clientRes.json();
      const facturesData = await facturesRes.json();
      
      setClient(clientData);
      setFactures(facturesData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchPredictions = async (horizon) => {
    try {
      const response = await fetch(`http://localhost:8000/clients/${clientId}/predictions?horizon=${horizon}`);
      if (response.ok) {
        const data = await response.json();
        setPredictions(data);
      }
    } catch (err) {
      console.error('Erreur lors du chargement des prédictions:', err);
    }
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    if (tab === 'predictions' && !predictions) {
      fetchPredictions('month');
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('fr-FR');
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-xl p-8">
          <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl w-full max-w-6xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">{client?.client_nom}</h2>
            <p className="text-sm text-gray-500">{client?.adresse}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error ? (
          <div className="p-6">
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-center">
                <AlertCircle className="w-5 h-5 text-red-500 mr-2" />
                <p className="text-red-700">{error}</p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Informations client */}
            <div className="p-6 border-b border-gray-100">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-blue-50 rounded-lg p-4">
                  <div className="flex items-center text-blue-600 mb-2">
                    <Zap className="w-5 h-5 mr-2" />
                    <span className="font-medium">Dernière consommation</span>
                  </div>
                  <p className="text-2xl font-bold text-gray-900">{client?.last_consommation?.toLocaleString() || 0} kWh</p>
                </div>
                <div className="bg-green-50 rounded-lg p-4">
                  <div className="flex items-center text-green-600 mb-2">
                    <CreditCard className="w-5 h-5 mr-2" />
                    <span className="font-medium">Tarif</span>
                  </div>
                  <p className="text-lg font-semibold text-gray-900">{client?.tarif_client || 'N/A'}</p>
                  <p className="text-sm text-gray-600">{client?.type_tarif_client || 'Standard'}</p>
                </div>
                <div className="bg-purple-50 rounded-lg p-4">
                  <div className="flex items-center text-purple-600 mb-2">
                    <Activity className="w-5 h-5 mr-2" />
                    <span className="font-medium">Compteur</span>
                  </div>
                  <p className="text-lg font-semibold text-gray-900">{client?.numero_compteur || 'N/A'}</p>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="border-b border-gray-100">
              <div className="flex px-6">
                <button
                  onClick={() => handleTabChange('historique')}
                  className={`px-4 py-3 font-medium text-sm ${
                    activeTab === 'historique'
                      ? 'text-blue-600 border-b-2 border-blue-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Historique des factures
                </button>
                <button
                  onClick={() => handleTabChange('predictions')}
                  className={`px-4 py-3 font-medium text-sm ${
                    activeTab === 'predictions'
                      ? 'text-blue-600 border-b-2 border-blue-600'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  Prédictions
                </button>
              </div>
            </div>

            {/* Contenu des tabs */}
            <div className="p-6">
              {activeTab === 'historique' && (
                <div>
                  {/* Graphique d'historique */}
                  <div className="h-96 mb-6">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={factures}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis 
                          dataKey="date_ancien" 
                          tickFormatter={formatDate}
                        />
                        <YAxis />
                        <Tooltip 
                          labelFormatter={formatDate}
                          formatter={(value) => [`${value.toLocaleString()} kWh`, 'Consommation']}
                        />
                        <Legend />
                        <Area 
                          type="monotone" 
                          dataKey="consommation" 
                          stroke="#8884d8" 
                          fill="#8884d8" 
                          fillOpacity={0.3}
                          name="Consommation (kWh)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Tableau des factures */}
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Période</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Consommation (kWh)</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total HT (€)</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tarif</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Jours</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {factures.map((facture) => (
                          <tr key={facture.facture_id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 text-sm">
                              {formatDate(facture.date_ancien)} - {formatDate(facture.date_nouveau)}
                            </td>
                            <td className="px-4 py-3 text-sm font-medium">
                              {facture.consommation?.toLocaleString() || 0} kWh
                            </td>
                            <td className="px-4 py-3 text-sm">
                              {facture.total_ht?.toLocaleString()} €
                            </td>
                            <td className="px-4 py-3 text-sm">{facture.tarif}</td>
                            <td className="px-4 py-3 text-sm">{facture.nb_jours} jours</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'predictions' && predictions && (
                <div>
                  <div className="mb-4 flex justify-end">
                    <div className="flex gap-2">
                      <button
                        onClick={() => fetchPredictions('month')}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                      >
                        Mensuel
                      </button>
                      <button
                        onClick={() => fetchPredictions('year')}
                        className="px-4 py-2 border border-blue-600 text-blue-600 rounded-lg hover:bg-blue-50"
                      >
                        Annuel
                      </button>
                    </div>
                  </div>
                  
                  <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl p-6 text-white mb-6">
                    <h3 className="text-lg font-semibold mb-2">Prédiction de consommation</h3>
                    <p className="text-3xl font-bold mb-2">
                      {predictions.predicted_consumption?.toLocaleString()} kWh
                    </p>
                    <p className="text-blue-100">
                      Horizon: {predictions.horizon === 'month' ? 'Mensuel' : 'Annuel'}
                    </p>
                  </div>

                  {predictions.feature_importance && (
                    <div>
                      <h4 className="font-semibold text-gray-900 mb-3">Facteurs influençant la prédiction</h4>
                      <div className="space-y-2">
                        {Object.entries(predictions.feature_importance)
                          .slice(0, 5)
                          .map(([feature, importance]) => (
                            <div key={feature}>
                              <div className="flex justify-between text-sm mb-1">
                                <span>{feature}</span>
                                <span>{Math.round(importance * 100)}%</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-2">
                                <div
                                  className="bg-blue-600 rounded-full h-2"
                                  style={{ width: `${importance * 100}%` }}
                                />
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ClientDetails;