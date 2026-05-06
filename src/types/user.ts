export type UserRole = string; // Supports dynamic roles like 'admin', 'data_entry', 'supervisor', etc.

export interface User {
  id: string;
  username: string;
  email?: string;
  role: UserRole;
  permissions: Record<string, Record<string, boolean>>;
  createdAt: string;
}

export interface CreateUserData {
  username: string;
  password?: string;
  email?: string;
  role: UserRole;
}
