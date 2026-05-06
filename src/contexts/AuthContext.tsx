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
  createUser: (data: CreateUserData) => Promise<boolean>;
  deleteUser: (id: string) => Promise<{success: boolean, message?: string}>;
  updateUserRole: (id: string, role: UserRole) => Promise<boolean>;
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

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') {
      fetchUsers();
    }
  }, [isAuthenticated, user]);

  const fetchUsers = async () => {
    try {
      console.log('fetching users');
      const { data } = await api.get('/api/users');
      console.log('users fetched', data);
      if (data.success) {
        // Filter to only show active users if that's the desired behavior, 
        // or show all since they are manageable
        setUsers(data.data.filter((u: any) => u.isActive !== false));
      }
    } catch (error) {
      console.error('Failed to fetch users:', error);
    }
  };

  const createUser = async (data: CreateUserData) => {
    try {
      const response = await api.post('/api/users', data);
      if (response.data.success) {
        await fetchUsers();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Failed to create user:', error);
      return false;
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
      const response = await api.put(`/api/users/${id}`, { role });
      if (response.data.success) {
        await fetchUsers();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Failed to update user role:', error);
      return false;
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

