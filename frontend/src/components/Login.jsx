import React from 'react';
import { Mail, Lock, ArrowRight, Apple } from 'lucide-react';

const Login = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 border border-gray-100">
        
        {/* Logo centré */}
        <div className="flex justify-center mb-6">
          <img 
            src="/logo.png" 
            alt="Logo SRM" 
            className="h-12 w-auto" 
          />
        </div>

        {/* En-tête */}
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Connectez-vous</h2>
          <p className="text-gray-500">Utilisez vos identifiants SRM</p>
        </div>

        {/* Formulaire */}
        <form className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Adresse e-mail</label>
            <div className="relative">
              <Mail className="absolute left-3 top-3 text-gray-400" size={18} />
              <input 
                type="email" 
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0054a6] focus:border-transparent outline-none transition"
                placeholder="Votre adresse e-mail"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Mot de passe</label>
            <div className="relative">
              <Lock className="absolute left-3 top-3 text-gray-400" size={18} />
              <input 
                type="password" 
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0054a6] focus:border-transparent outline-none transition"
                placeholder="Mot de passe"
              />
            </div>
          </div>

          <a href="#" className="text-sm text-[#0054a6] hover:underline block">Mot de passe oublié ?</a>

          <button className="w-full bg-[#0054a6] hover:bg-blue-800 text-white font-semibold py-2.5 rounded-lg transition duration-200">
            Continuer
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;