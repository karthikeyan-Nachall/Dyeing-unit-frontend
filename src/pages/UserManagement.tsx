import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Plus, Trash2, Edit, Users, AlertCircle, Eye, EyeOff } from 'lucide-react';
import type { UserRole, CreateUserData } from '@/types/user';
import Modal from '@/components/Modal';
import Header from '@/components/Header';

export function UserManagement() {
  const { users, createUser, deleteUser, updateUserRole, isAdmin } = useAuth();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<string | null>(null);
  const [formData, setFormData] = useState<CreateUserData>({
    username: '',
    password: '',
    email: '',
    role: 'data_entry',
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (!isAdmin) {
    return (
      <div className="w-full">
        <div className="flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          <AlertCircle className="w-5 h-5" />
          <p>Access denied. Admin privileges required.</p>
        </div>
      </div>
    );
  }

  const handleOpenDialog = (user?: typeof users[0]) => {
    if (user) {
      setEditingUser(user.id);
      setFormData({
        username: user.username,
        password: '',
        email: user.email || '',
        role: user.role,
      });
    } else {
      setEditingUser(null);
      setFormData({
        username: '',
        password: '',
        email: '',
        role: 'data_entry',
      });
    }
    setError('');
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingUser(null);
    setFormData({
      username: '',
      password: '',
      email: '',
      role: 'data_entry',
    });
    setError('');
    setShowPassword(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      if (editingUser) {
        const success = await updateUserRole(editingUser, formData.role);
        if (success) handleCloseDialog();
        else setError('Failed to update user');
      } else {
        if (!formData.username || !formData.password) {
          setError('Username and password are required');
          setIsSubmitting(false);
          return;
        }
        const success = await createUser(formData);
        if (success) handleCloseDialog();
        else setError('Username already exists');
      }
    } catch (err) {
      setError('An error occurred. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (userId: string, username: string) => {
    const user = users.find(u => u.id === userId);
    if (user?.role === 'admin' && users.filter(u => u.role === 'admin').length === 1) {
      alert('Cannot delete the last admin account.');
      return;
    }
    if (!window.confirm(`Delete user "${username}"?`)) return;
    const res = await deleteUser(userId);
    if (!res.success) alert(res.message || 'Failed to delete user.');
  };

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    const success = await updateUserRole(userId, newRole);
    if (!success) alert('Failed to update user role');
  };

  return (
    <div className="w-full pb-10">
      <Header
        title="Ganapathy process"
        breadcrumbs={[{ label: 'Dyeing' }, { label: 'User Management', active: true }]}
        showSearch={false}
      />
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
          <div>
            <h1 className="page-title" style={{ fontSize: '28px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Users size={32} />
              User Management
            </h1>
            <p className="page-subtitle" style={{ color: '#6b7280', fontSize: '14px', marginTop: '4px' }}>Manage user accounts and roles</p>
          </div>
          <div className="header-actions">
            <button className="btn btn-primary" onClick={() => handleOpenDialog()}>
              <Plus size={18} style={{ marginRight: '8px' }} />
              Add User
            </button>
          </div>
        </div>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Email</th>
                <th>Role</th>
                <th>Created</th>
                <th className="text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-gray-400 italic">No users found</td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id}>
                    <td className="font-medium">{user.username}</td>
                    <td className="text-gray-500">{user.email || '-'}</td>
                    <td>
                      <select
                        className="form-select"
                        style={{ width: '130px', padding: '4px 8px' }}
                        value={user.role}
                        onChange={(e) => handleRoleChange(user.id, e.target.value as UserRole)}
                      >
                        <option value="admin">Admin</option>
                        <option value="data_entry">Data Entry</option>
                      </select>
                    </td>
                    <td className="text-gray-500">
                      {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '-'}
                    </td>
                    <td className="text-left">
                      <div className="flex justify-start gap-2">
                        <button className="btn btn-sm" onClick={() => handleOpenDialog(user)}>
                          <Edit size={14} className="text-blue-600" />
                        </button>
                        <button className="btn btn-sm" onClick={() => handleDelete(user.id, user.username)}>
                          <Trash2 size={14} className="text-red-600" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Modal
          isOpen={isDialogOpen}
          onClose={handleCloseDialog}
          title={editingUser ? 'Edit User' : 'Add New User'}
        >
          <form onSubmit={handleSubmit} className="space-y-4" style={{ padding: '10px 0' }}>
            {error && (
              <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-100 mb-4 flex gap-2 items-center">
                <AlertCircle size={16} />
                {error}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Username *</label>
              <input
                className="form-input"
                value={formData.username}
                onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                placeholder="Enter username"
                required
                disabled={!!editingUser}
              />
            </div>

            {!editingUser && (
              <div className="form-group">
                <label className="form-label">Password *</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-input"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Enter password"
                    required
                    style={{ paddingRight: '40px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', cursor: 'pointer', color: '#9ca3af' }}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Email (Optional)</label>
              <input
                type="email"
                className="form-input"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="Enter email address"
              />
            </div>

            <div className="form-group">
              <label className="form-label">User Role *</label>
              <select
                className="form-select"
                value={formData.role}
                onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
              >
                <option value="admin">Admin</option>
                <option value="data_entry">Data Entry</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '30px' }}>
              <button type="button" className="btn btn-secondary" onClick={handleCloseDialog} disabled={isSubmitting}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : (editingUser ? 'Update User' : 'Create User')}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </div>
  );
}
