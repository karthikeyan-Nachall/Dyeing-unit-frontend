import { Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import CustomerMaster from './pages/CustomerMaster';
import OrderManagement from './pages/OrderManagement';
import ChemicalMaster from './pages/ChemicalMaster';
import DyeMaster from './pages/DyeMaster';
import ColorMaster from './pages/ColorMaster';
import ProcessStageMaster from './pages/ProcessStageMaster';
import ChemicalUsage from './pages/ChemicalUsage';
import BrandMaster from './pages/BrandMaster';
import RateCalculator from './pages/RateCalculator';
import DyeingApp from './pages/DyeingApp';
import FabricMaster from './pages/FabricMaster';
import MachineMasterPage from './pages/MachineMaster';
import LightSourceMaster from './pages/LightSourceMaster';
import { UserManagement } from './pages/UserManagement';
import ProcessRouteMaster from './pages/ProcessRouteMaster';
import FinishRouteMaster from './pages/FinishRouteMaster';
import CustomDashboard from './pages/CustomDashboard';
import LabCardManagement from './pages/LabCardManagement';
import CompanySettingsPage from './pages/CompanySettings';
import { ProtectedRoute } from './components/ProtectedRoute';
import EnquiryManagement from './pages/EnquiryManagement';
import QuotationManagement from './pages/QuotationManagement';
import QuotationWorkflow from './pages/QuotationWorkflow';
import PublicEnquiry from './pages/PublicEnquiry';
import LotManagement from './pages/LotManagement';
import JobSection from './pages/JobSection';
import BatchDetails from './pages/BatchDetails';
import { Login } from './modules/dyeing-module/components/Login';
import RootRedirect from './components/RootRedirect';
import EnquiryListPage from './pages/workflow/EnquiryListPage';
import EnquirySubIdsPage from './pages/workflow/EnquirySubIdsPage';
import EnquiryWorkflowPage from './pages/workflow/EnquiryWorkflowPage';
import NewEnquiryPage from './pages/workflow/NewEnquiryPage';
import ProductionHubPage from './pages/workflow/ProductionHubPage';
import DeliveryHubPage from './pages/workflow/DeliveryHubPage';
import ReportsHubPage from './pages/workflow/ReportsHubPage';
import SettingsHubPage from './pages/workflow/SettingsHubPage';
import { useState } from 'react';
import './App.css';

function MainLayout() {
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <div className={`app-layout ${isCollapsed ? 'collapsed' : ''}`}>
      <Sidebar isCollapsed={isCollapsed} onToggle={() => setIsCollapsed(!isCollapsed)} />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/custom-dashboard" element={<ProtectedRoute module="DyeingOverview" action="read"><CustomDashboard /></ProtectedRoute>} />

          {/* Workflow navigation */}
          <Route path="/enquiry" element={<ProtectedRoute module="Enquiry" action="read"><EnquiryListPage /></ProtectedRoute>} />
          <Route path="/enquiry/new" element={<ProtectedRoute module="Enquiry" action="create"><NewEnquiryPage /></ProtectedRoute>} />
          <Route path="/enquiry/:enquiryId/items/:itemId" element={<ProtectedRoute module="Enquiry" action="read"><EnquiryWorkflowPage /></ProtectedRoute>} />
          <Route path="/enquiry/:enquiryId" element={<ProtectedRoute module="Enquiry" action="read"><EnquirySubIdsPage /></ProtectedRoute>} />
          <Route path="/production" element={<ProtectedRoute module="Orders" action="read"><ProductionHubPage /></ProtectedRoute>} />
          <Route path="/delivery" element={<ProtectedRoute module="Orders" action="read"><DeliveryHubPage /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute module="DyeingOverview" action="read"><ReportsHubPage /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute module="Masters" action="read"><SettingsHubPage /></ProtectedRoute>} />

          <Route path="/orders" element={<ProtectedRoute module="Orders" action="read"><OrderManagement /></ProtectedRoute>} />
          <Route path="/batch-details/:batchId" element={<ProtectedRoute module="Orders" action="read"><BatchDetails /></ProtectedRoute>} />

          {/* Legacy routes — preserved for bookmarks / deep links */}
          <Route path="/enquiry-management" element={<Navigate to="/enquiry" replace />} />
          <Route path="/rate-calculator" element={<ProtectedRoute module="RateCalculator" action="read"><RateCalculator /></ProtectedRoute>} />
          <Route path="/lab-cards" element={<ProtectedRoute module="Lab" action="read"><LabCardManagement /></ProtectedRoute>} />
          <Route path="/quotation-queue" element={<ProtectedRoute module="Orders" action="read"><QuotationManagement /></ProtectedRoute>} />
          <Route path="/quotation-workflow" element={<ProtectedRoute module="Orders" action="read"><QuotationWorkflow /></ProtectedRoute>} />
          <Route path="/job-section" element={<Navigate to="/production" replace />} />
          <Route path="/lot-management" element={<ProtectedRoute module="Enquiry" action="read"><LotManagement /></ProtectedRoute>} />

          <Route path="/company-settings" element={<ProtectedRoute module="Masters" action="read"><CompanySettingsPage /></ProtectedRoute>} />
          <Route path="/customers" element={<ProtectedRoute module="Masters" action="read"><CustomerMaster /></ProtectedRoute>} />
          <Route path="/chemicals" element={<ProtectedRoute module="Masters" action="read"><ChemicalMaster /></ProtectedRoute>} />
          <Route path="/dyes" element={<ProtectedRoute module="Masters" action="read"><DyeMaster /></ProtectedRoute>} />
          <Route path="/colors" element={<ProtectedRoute module="Masters" action="read"><ColorMaster /></ProtectedRoute>} />
          <Route path="/process-stages" element={<ProtectedRoute module="Masters" action="read"><ProcessStageMaster /></ProtectedRoute>} />
          <Route path="/brands" element={<ProtectedRoute module="Masters" action="read"><BrandMaster /></ProtectedRoute>} />
          <Route path="/fabrics" element={<ProtectedRoute module="Masters" action="read"><FabricMaster /></ProtectedRoute>} />
          <Route path="/machines" element={<ProtectedRoute module="Masters" action="read"><MachineMasterPage /></ProtectedRoute>} />
          <Route path="/light-sources" element={<ProtectedRoute module="Masters" action="read"><LightSourceMaster /></ProtectedRoute>} />
          <Route path="/process-routes" element={<ProtectedRoute module="Masters" action="read"><ProcessRouteMaster /></ProtectedRoute>} />
          <Route path="/finish-routes" element={<ProtectedRoute module="Masters" action="read"><FinishRouteMaster /></ProtectedRoute>} />
          <Route path="/chemical-usage" element={<ProtectedRoute module="Lab" action="read"><ChemicalUsage /></ProtectedRoute>} />
          <Route path="/user-management" element={<ProtectedRoute module="User" action="read"><UserManagement /></ProtectedRoute>} />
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
      <Route path="/public-enquiry" element={<PublicEnquiry />} />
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
