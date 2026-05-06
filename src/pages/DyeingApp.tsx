import { Routes, Route, Navigate } from 'react-router-dom';
import { DyeingOverview } from './DyeingOverview';
import { Dashboard } from './DyeingDashboard';
import { Config } from './DyeingConfig';
import { UserManagement } from './UserManagement';
import { ProtectedRoute } from '@/components/ProtectedRoute';

export default function DyeingApp() {
  return (
    <Routes>
      <Route path="/" element={<ProtectedRoute module="DyeingOverview" action="read"><DyeingOverview /></ProtectedRoute>} />
      <Route path="/dashboard" element={<Navigate to="/" replace />} />
      <Route path="/config" element={<ProtectedRoute module="Masters" action="read"><Config /></ProtectedRoute>} />
      <Route path="/users" element={<ProtectedRoute module="User" action="read"><UserManagement /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
