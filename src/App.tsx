import { Routes, Route } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import { Dashboard } from './pages/DyeingDashboard';
import CustomerMaster from './pages/CustomerMaster';
import OrderManagement from './pages/OrderManagement';
import ChemicalMaster from './pages/ChemicalMaster';
import DyeMaster from './pages/DyeMaster';
import ColorMaster from './pages/ColorMaster';
import LabMaster from './pages/LabMaster';
import ProcessStageMaster from './pages/ProcessStageMaster';
import ChemicalUsage from './pages/ChemicalUsage';
import BrandMaster from './pages/BrandMaster';
import RateCalculator from './pages/RateCalculator';
import DyeingApp from './pages/DyeingApp';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Login } from './modules/dyeing-module/components/Login';
import { useState } from 'react';
import './App.css';

function MainLayout() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  
  return (
    <div className={`app-layout ${isCollapsed ? 'collapsed' : ''}`}>
      <Sidebar isCollapsed={isCollapsed} onToggle={() => setIsCollapsed(!isCollapsed)} />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<ProtectedRoute requiredRole="admin"><Dashboard /></ProtectedRoute>} />
          <Route path="/customers" element={<ProtectedRoute requiredRole="admin"><CustomerMaster /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute requiredRole="admin"><OrderManagement /></ProtectedRoute>} />
          <Route path="/chemicals" element={<ProtectedRoute requiredRole="admin"><ChemicalMaster /></ProtectedRoute>} />
          <Route path="/dyes" element={<ProtectedRoute requiredRole="admin"><DyeMaster /></ProtectedRoute>} />
          <Route path="/colors" element={<ProtectedRoute requiredRole="admin"><ColorMaster /></ProtectedRoute>} />
          <Route path="/labs" element={<ProtectedRoute requiredRole="admin"><LabMaster /></ProtectedRoute>} />
          <Route path="/process-stages" element={<ProtectedRoute requiredRole="admin"><ProcessStageMaster /></ProtectedRoute>} />
          <Route path="/brands" element={<ProtectedRoute requiredRole="admin"><BrandMaster /></ProtectedRoute>} />
          <Route path="/chemical-usage" element={<ProtectedRoute requiredRole="admin"><ChemicalUsage /></ProtectedRoute>} />
          <Route path="/rate-calculator" element={<ProtectedRoute requiredRole="admin"><RateCalculator /></ProtectedRoute>} />
          <Route path="/dyeing/*" element={<DyeingApp />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="*"
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}
