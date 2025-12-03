import { BrowserRouter, Routes, Route } from "react-router-dom"
import { AuthProvider } from "./contexts/AuthContext"
import { ProtectedRoute } from "./components/ProtectedRoute"
import { Layout } from "./components/Layout"
import { Login } from "./components/Login"
import { DyeingOverview } from "./components/DyeingOverview"
import { Dashboard } from "./components/Dashboard"
import { Config } from "./components/Config"
import { UserManagement } from "./components/UserManagement"
import "./App.css"

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            {/* Overview - accessible to both admin and data_entry */}
            <Route index element={<DyeingOverview />} />
            {/* Dashboard - admin only */}
            <Route 
              path="dashboard" 
              element={
                <ProtectedRoute requiredRole="admin">
                  <Dashboard />
                </ProtectedRoute>
              } 
            />
            {/* Config - admin only */}
            <Route 
              path="config" 
              element={
                <ProtectedRoute requiredRole="admin">
                  <Config />
                </ProtectedRoute>
              } 
            />
            {/* User Management - admin only */}
            <Route 
              path="users" 
              element={
                <ProtectedRoute requiredRole="admin">
                  <UserManagement />
                </ProtectedRoute>
              } 
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App

