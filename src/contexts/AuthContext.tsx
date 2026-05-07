import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { User, CreateUserData, UserRole } from '@/types/user';
import api from '@/services/api';

interface AuthContextType {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: User | null;
  hasRole: (role: UserRole) => boolean;
  login: (username?: string, password?: string) => Promise<boolean>;
  logout: () => void;
  users: User[];
  createUser: (data: CreateUserData) => Promise<{ success: boolean; message?: string }>;
  deleteUser: (id: string) => Promise<{success: boolean, message?: string}>;
  updateUserRole: (id: string, role: UserRole) => Promise<{ success: boolean; message?: string }>;
  hasPermission: (module: string, action: string) => boolean;
  isAdmin: boolean;
}

export const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const CURRENT_USER_KEY = 'dyeing_user';
const TOKEN_KEY = 'dyeing_token';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Initialize current session
    const storedUser = localStorage.getItem(CURRENT_USER_KEY);
    const storedToken = localStorage.getItem(TOKEN_KEY);
    
    if (storedUser && storedToken) {
      const parsedUser = JSON.parse(storedUser);
      setUser(parsedUser);
      setIsAuthenticated(true);
    } else {
      // Clear legacy state if token is missing
      localStorage.removeItem(CURRENT_USER_KEY);
      localStorage.removeItem(TOKEN_KEY);
    }
    setIsLoading(false);
  }, []);

  const login = async (username?: string, password?: string) => {
    try {
      const response = await api.post('/api/auth/login', { username, password });
      
      if (response.data.success) {
        const { user: userData, token } = response.data.data;
        
        setUser(userData);
        setIsAuthenticated(true);
        
        localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(userData));
        localStorage.setItem(TOKEN_KEY, token);
        
        return true;
      }
      return false;
    } catch (error) {
      console.error('Login failed:', error);
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    setIsAuthenticated(false);
    localStorage.removeItem(CURRENT_USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
    window.location.href = '/login';
  };

  const hasRole = (role: UserRole) => {
    if (!user) return false;
    // Admin role always has all permissions implicitly in this system, 
    // but we check permission map specifically for other roles.
    if (user.role === 'admin') return true;
    return user.role === role;
  };

  const hasPermission = (module: string, action: string) => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    
    const modulePerms = user.permissions?.[module];
    if (!modulePerms) return false;
    
    return !!modulePerms[action];
  };

  const canFetchUserDirectory = (u: User | null) => {
    if (!u) return false;
    if (u.role === 'admin') return true;
    return !!u.permissions?.User?.read;
  };

  useEffect(() => {
    if (isAuthenticated && canFetchUserDirectory(user)) {
      fetchUsers();
    }
  }, [isAuthenticated, user]);

  const axiosErrMessage = (error: unknown): string => {
    const err = error as { response?: { data?: { message?: string; error?: { message?: string } } }; message?: string };
    return (
      err?.response?.data?.message ||
      err?.response?.data?.error?.message ||
      err?.message ||
      'Request failed'
    );
  };

  const normalizeUsersPayload = (payload: unknown): User[] => {
    if (Array.isArray(payload)) return payload as User[];
    if (!payload || typeof payload !== 'object') return [];
    const p = payload as { success?: boolean; data?: unknown };
    if (p.success === true && Array.isArray(p.data)) return p.data as User[];
    if (Array.isArray(p.data)) return p.data as User[];
    console.warn('[AuthContext] Unexpected /api/users response shape:', payload);
    return [];
  };

  const fetchUsers = async () => {
    try {
      console.log('[AuthContext] GET /api/users');
      const { data } = await api.get<unknown>('/api/users');
      console.log('[AuthContext] /api/users response:', data);
      const list = normalizeUsersPayload(data);
      setUsers(list.filter((u) => (u as { isActive?: boolean }).isActive !== false));
    } catch (error) {
      console.error('[AuthContext] Failed to fetch users:', error);
      console.error('[AuthContext] Error detail:', axiosErrMessage(error));
    }
  };

  const createUser = async (data: CreateUserData) => {
    try {
      console.log('[AuthContext] POST /api/users', { ...data, password: data.password ? '***' : undefined });
      const response = await api.post('/api/users', data);
      console.log('[AuthContext] POST /api/users response:', response.data);
      if (response.data?.success) {
        await fetchUsers();
        return { success: true };
      }
      const msg = response.data?.message || 'Could not create user';
      return { success: false, message: msg };
    } catch (error) {
      console.error('[AuthContext] Failed to create user:', error);
      const message = axiosErrMessage(error);
      return { success: false, message };
    }
  };

  const deleteUser = async (id: string) => {
    try {
      const response = await api.delete(`/api/users/${id}`);
      if (response.data.success) {
        await fetchUsers();
        return { success: true };
      }
      return { success: false, message: response.data.message };
    } catch (error: any) {
      console.error('Failed to delete user:', error);
      return { 
        success: false, 
        message: error.response?.data?.message || 'An error occurred while deleting the user.' 
      };
    }
  };

  const updateUserRole = async (id: string, role: UserRole) => {
    try {
      console.log('[AuthContext] PUT /api/users/:id role', { id, role });
      const response = await api.put(`/api/users/${id}`, { role });
      console.log('[AuthContext] PUT /api/users response:', response.data);
      if (response.data?.success) {
        await fetchUsers();
        return { success: true };
      }
      return { success: false, message: response.data?.message || 'Could not update role' };
    } catch (error) {
      console.error('[AuthContext] Failed to update user role:', error);
      return { success: false, message: axiosErrMessage(error) };
    }
  };


  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider value={{
      isAuthenticated,
      isLoading,
      user,
      hasRole,
      login,
      logout,
      users,
      createUser,
      deleteUser,
      updateUserRole,
      hasPermission,
      isAdmin
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

