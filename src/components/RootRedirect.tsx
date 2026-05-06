import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Dashboard } from '@/pages/DyeingDashboard';

/**
 * Smart redirect component for the root path.
 * Renders the dashboard if allowed, or redirects the user to the first 
 * module they have 'read' access for.
 */
export default function RootRedirect() {
  const { hasPermission, isAuthenticated, isLoading } = useAuth();

  if (isLoading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  // Landing priorities
  if (hasPermission('DyeingOverview', 'read')) return <Dashboard />;
  if (hasPermission('Orders', 'read')) return <Navigate to="/orders" replace />;
  if (hasPermission('Masters', 'read')) return <Navigate to="/customers" replace />;
  if (hasPermission('User', 'read')) return <Navigate to="/user-management" replace />;
  if (hasPermission('Lab', 'read')) return <Navigate to="/chemical-usage" replace />;
  if (hasPermission('RateCalculator', 'read')) return <Navigate to="/rate-calculator" replace />;

  // Fallback
  return (
    <div className="min-h-screen flex items-center justify-center p-8 text-center">
      <div>
        <h2 className="text-xl font-bold text-gray-800 mb-2">No Modules Assigned</h2>
        <p className="text-gray-600">Please contact your administrator to assign permissions to your role.</p>
      </div>
    </div>
  );
}
