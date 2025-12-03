export type UserRole = 'admin' | 'data_entry';

export interface User {
  id: string;
  username: string;
  email?: string;
  role: UserRole;
  createdAt?: string;
}

export interface CreateUserData {
  username: string;
  password: string;
  email?: string;
  role: UserRole;
}

