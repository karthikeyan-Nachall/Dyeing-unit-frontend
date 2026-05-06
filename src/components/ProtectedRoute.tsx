import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import type { UserRole } from '@/types/user';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: UserRole;
  module?: string;
  action?: string;
}

export function ProtectedRoute({ children, requiredRole, module, action }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, user, hasRole, hasPermission } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Redirect to login page, saving the attempted location
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check role if required (legacy support, ideally everything should be module-based now)
  if (requiredRole && !hasRole(requiredRole)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="text-center max-w-md">
          <div className="text-red-600 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h2>
          <p className="text-gray-600 mb-4">
            You don't have permission to access this page. Specific role requirements are not met.
          </p>
          <p className="text-sm text-gray-500">
            Current role: <span className="font-semibold">{user?.role || 'Unknown'}</span>
          </p>
        </div>
      </div>
    );
  }

  // Check module permission if required
  if (module && action && !hasPermission(module, action)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="text-center max-w-md">
          <div className="text-red-600 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h2>
          <p className="text-gray-600 mb-4">
            You don't have permission to access the <strong>{module}</strong> module.
          </p>
          <div className="p-4 bg-gray-50 rounded-lg border border-gray-100 text-left mb-4">
            <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Details</h4>
            <div className="flex flex-col gap-1 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Required Module:</span>
                <span className="font-medium">{module}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Required Action:</span>
                <span className="font-medium">{action}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Your Role:</span>
                <span className="font-medium capitalize">{user?.role || 'Unknown'}</span>
              </div>
            </div>
          </div>
          <button 
            onClick={() => window.history.back()}
            className="text-blue-600 hover:text-blue-800 font-medium text-sm"
          >
            &larr; Go Back
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

