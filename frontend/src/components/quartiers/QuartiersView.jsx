// components/quartiers/QuartiersView.jsx
import React, { useState, useEffect } from 'react';
import { 
  MapPin, 
  Users, 
  Zap, 
  TrendingUp,
  Loader2,
  AlertCircle,
  ChevronDown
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
  PieChart,
  Pie,
  Cell
} from 'recharts';

const QuartiersView = () => {
  const [quartiers, setQuartiers] = useState([]);
  const [selectedQuartier, setSelectedQuartier] = useState(null);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchQuartiers();
  }, []);

  const fetchQuartiers = async () => {
    try {
      const response = await fetch('http://localhost:8000/quartiers');
      if (!response.ok) throw new Error('Erreur lors du chargement des quartiers');
      const data = await response.json();
      setQuartiers(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchQuartierClients = async (quartierId) => {
    setLoading(true);
    try {
      const response = await fetch(`http://localhost:8000/quartiers/${quartierId}/clients`);
      if (!response.ok) throw new Error('Erreur lors du chargement des clients');
      const data = await response.json();
      setClients(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleQuartierSelect = (quartier) => {
    setSelectedQuartier(quartier);
    fetchQuartierClients(quartier.id);
  };

  const getZoneColor = (zoneType) => {
    switch(zoneType?.toLowerCase()) {
      case 'residentiel':
        return 'bg-green-100 text-green-800';
      case 'commercial':
        return 'bg-blue-100 text-blue-800';
      case 'industriel':
        return 'bg-purple-100 text-purple-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <div className="flex items-center">
          <AlertCircle className="w-5 h-5 text-red-500 mr-2" />
          <p className="text-red-700">Erreur: {error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Liste des quartiers */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {quartiers.map((quartier) => (
          <div
            key={quartier.id}
            onClick={() => handleQuartierSelect(quartier)}
            className={`bg-white rounded-xl shadow-sm border p-6 cursor-pointer transition-all hover:shadow-md ${
              selectedQuartier?.id === quartier.id ? 'ring-2 ring-blue-500' : ''
            }`}
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{quartier.nom}</h3>
                <span className={`inline-block px-2 py-1 text-xs rounded-full mt-2 ${getZoneColor(quartier.zoneType)}`}>
                  {quartier.zoneType || 'Mixte'}
                </span>
              </div>
              <MapPin className="w-5 h-5 text-gray-400" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center text-sm text-gray-600">
                <Users className="w-4 h-4 mr-2" />
                <span>{quartier.client_count || 0} clients</span>
              </div>
              <div className="flex items-center text-sm text-gray-600">
                <Zap className="w-4 h-4 mr-2" />
                <span>Moyenne: {quartier.avg_consommation?.toLocaleString() || 0} kWh</span>
              </div>
              <div className="flex items-center text-sm text-gray-600">
                <TrendingUp className="w-4 h-4 mr-2" />
                <span>Total: {quartier.total_consommation?.toLocaleString() || 0} kWh</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Détails du quartier sélectionné */}
      {selectedQuartier && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            Clients du quartier {selectedQuartier.nom}
          </h3>
          
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Adresse</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Compteur</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Consommation (kWh)</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tarif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {clients.map((client) => (
                    <tr key={client.client_id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-sm font-medium">{client.client_nom}</td>
                      <td className="px-4 py-3 text-sm text-gray-600">{client.adresse}</td>
                      <td className="px-4 py-3 text-sm">{client.numero_compteur || 'N/A'}</td>
                      <td className="px-4 py-3 text-sm">{client.last_consommation?.toLocaleString() || 0}</td>
                      <td className="px-4 py-3 text-sm">{client.tarif_client || 'N/A'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default QuartiersView;