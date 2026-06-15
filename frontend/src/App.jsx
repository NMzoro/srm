// components/dashboard/App.jsx
import React, { useState } from 'react';
import { 
  LayoutDashboard, 
  Users, 
  Map, 
  Brain,
  Menu,
  X,
  Zap
} from 'lucide-react';
import DashboardStats from './components/dashboard/DashboardStats';
import ClientsList from './components/clients/ClientsList';
import ClientDetails from './components/clients/ClientDetails';
import QuartiersView from './components/quartiers/QuartiersView';
import AIFeatures from './components/ai/AIFeatures';

const App = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedClientId, setSelectedClientId] = useState(null);

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'quartiers', label: 'Quartiers', icon: Map },
    { id: 'ai', label: 'IA & Prédictions', icon: Brain },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardStats />;
      case 'clients':
        return <ClientsList onSelectClient={setSelectedClientId} />;
      case 'quartiers':
        return <QuartiersView />;
      case 'ai':
        return <AIFeatures />;
      default:
        return <DashboardStats />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className={`fixed left-0 top-0 h-full bg-white shadow-lg transition-all duration-300 z-20 ${
        sidebarOpen ? 'w-64' : 'w-20'
      }`}>
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center justify-between p-4 border-b border-gray-100">
            <div className={`flex items-center ${!sidebarOpen && 'justify-center w-full'}`}>
              <Zap className="w-8 h-8 text-blue-600" />
              {sidebarOpen && (
                <span className="ml-2 text-xl font-bold text-gray-900">EnergyDash</span>
              )}
            </div>
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-1 rounded-lg hover:bg-gray-100 lg:hidden"
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          {/* Menu */}
          <nav className="flex-1 p-4 space-y-2">
            {menuItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center px-4 py-3 rounded-lg transition-colors ${
                  activeTab === item.id
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-gray-600 hover:bg-gray-50'
                } ${!sidebarOpen && 'justify-center'}`}
              >
                <item.icon className={`w-5 h-5 ${!sidebarOpen && 'mr-0'}`} />
                {sidebarOpen && <span className="ml-3">{item.label}</span>}
              </button>
            ))}
          </nav>
        </div>
      </aside>

      {/* Main content */}
      <main className={`transition-all duration-300 ${sidebarOpen ? 'ml-64' : 'ml-20'}`}>
        <div className="p-6">
          {renderContent()}
        </div>
      </main>

      {/* Client Details Modal */}
      {selectedClientId && (
        <ClientDetails
          clientId={selectedClientId}
          onClose={() => setSelectedClientId(null)}
        />
      )}
    </div>
  );
};

export default App;