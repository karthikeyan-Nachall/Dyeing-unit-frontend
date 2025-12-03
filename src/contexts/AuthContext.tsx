import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { User, UserRole, CreateUserData } from '../types/user';
import { API_BASE_URL } from '../lib/constants';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  isLoading: boolean;
  // User management (admin only)
  users: User[];
  loadUsers: () => Promise<void>;
  createUser: (userData: CreateUserData) => Promise<boolean>;
  deleteUser: (userId: string) => Promise<{ success: boolean; message?: string }>;
  updateUserRole: (userId: string, role: UserRole) => Promise<boolean>;
  hasRole: (role: UserRole) => boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Load users from backend API
  const loadUsers = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/users`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          setUsers(result.data);
        }
      }
    } catch (error) {
      console.error('Error loading users:', error);
    }
  };

  // Check for existing session on mount
  useEffect(() => {
    const storedUser = localStorage.getItem('dyeing_unit_user');
    const storedToken = localStorage.getItem('dyeing_unit_token');
    
    // Load users from backend
    loadUsers();
    
    if (storedUser && storedToken) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (error) {
        console.error('Error parsing stored user:', error);
        localStorage.removeItem('dyeing_unit_user');
        localStorage.removeItem('dyeing_unit_token');
      }
    }
    
    setIsLoading(false);
  }, []);

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      setIsLoading(true);
      
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        setIsLoading(false);
        return false;
      }

      const result = await response.json();
      
      if (result.success && result.data) {
        setUser(result.data.user);
        localStorage.setItem('dyeing_unit_user', JSON.stringify(result.data.user));
        localStorage.setItem('dyeing_unit_token', result.data.token);
        
        // Reload users list after login
        await loadUsers();
        
        setIsLoading(false);
        return true;
      }
      
      setIsLoading(false);
      return false;
    } catch (error) {
      console.error('Login error:', error);
      setIsLoading(false);
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('dyeing_unit_user');
    localStorage.removeItem('dyeing_unit_token');
  };

  const createUser = async (userData: CreateUserData): Promise<boolean> => {
    try {
      const response = await fetch(`${API_BASE_URL}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: userData.username,
          email: userData.email,
          password: userData.password,
          role: userData.role || 'data_entry',
        }),
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success) {
          // Reload users list
          await loadUsers();
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('Error creating user:', error);
      return false;
    }
  };

  const deleteUser = async (userId: string): Promise<{ success: boolean; message?: string }> => {
    try {
      // Prevent deleting the current user
      if (user?.id === userId) {
        return { success: false, message: 'You cannot delete your own account' };
      }
      
      const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success) {
          // Reload users list
          await loadUsers();
          return { success: true };
        } else {
          return { success: false, message: result.message || 'Failed to delete user' };
        }
      } else {
        const result = await response.json();
        return { success: false, message: result.message || 'Failed to delete user' };
      }
    } catch (error) {
      console.error('Error deleting user:', error);
      return { success: false, message: 'An error occurred while deleting the user' };
    }
  };

  const updateUserRole = async (userId: string, role: UserRole): Promise<boolean> => {
    try {
      const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role }),
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success) {
          // Reload users list
          await loadUsers();
          
          // Update current user if it's them
          if (user?.id === userId) {
            const updatedUser = { ...user, role };
            setUser(updatedUser);
            localStorage.setItem('dyeing_unit_user', JSON.stringify(updatedUser));
          }
          
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('Error updating user role:', error);
      return false;
    }
  };

  const hasRole = (role: UserRole): boolean => {
    return user?.role === role;
  };

  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        login,
        logout,
        isLoading,
        users,
        loadUsers,
        createUser,
        deleteUser,
        updateUserRole,
        hasRole,
        isAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
