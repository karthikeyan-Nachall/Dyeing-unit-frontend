import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { rbacService } from '@/services/api';
import { useToast } from '@/components/Toast';
import Header from '@/components/Header';
import Modal from '@/components/Modal';
import LoadingSpinner from '@/components/LoadingSpinner';
import {
  Plus, Trash2, Pencil, Users, Shield, ShieldCheck,
  AlertCircle, Eye, EyeOff, Search, ChevronLeft,
  ChevronRight, Copy, RotateCcw, Save, X, Check,
} from 'lucide-react';
import type { UserRole, CreateUserData } from '@/types/user';
import { Select } from "@/components/ui/select";


/* ─── Types ─── */
interface Role {
  id: number;
  name: string;
  description?: string;
  createdAt?: string;
}

interface ModulePermissions {
  module: string;
  permissions: Record<string, boolean>;
}

const PERMISSION_TYPES = ['create', 'read', 'update', 'delete'] as const;

function mapApiRole(raw: Record<string, unknown>): Role {
  const id = Number(raw.id ?? raw.roleId);
  const name = String(raw.name ?? raw.roleName ?? '').trim();
  return {
    id,
    name,
    description: typeof raw.description === 'string' ? raw.description : undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
  };
}

/** Supports `{ success, data }`, bare arrays, or `{ data: Role[] }` from the API */
function normalizeRolesResponse(raw: unknown): Role[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((r) => mapApiRole(r as Record<string, unknown>))
      .filter((r) => r.name.length > 0 && !Number.isNaN(r.id));
  }
  if (typeof raw === 'object') {
    const o = raw as { success?: boolean; data?: unknown; roles?: unknown };
    const arr =
      (o.success === true && Array.isArray(o.data) && o.data) ||
      (Array.isArray(o.data) && o.data) ||
      (Array.isArray(o.roles) && o.roles) ||
      null;
    if (Array.isArray(arr)) {
      return arr
        .map((r) => mapApiRole(r as Record<string, unknown>))
        .filter((r) => r.name.length > 0 && !Number.isNaN(r.id));
    }
  }
  console.warn('[UserManagement] Unexpected roles API shape:', raw);
  return [];
}

export function UserManagement() {
  const navigate = useNavigate();
  const { users, createUser, deleteUser, updateUserRole, isAdmin, hasPermission } = useAuth();
  const { addToast } = useToast();

  const canCreate = hasPermission('User', 'create');
  const canUpdate = hasPermission('User', 'update');
  const canDelete = hasPermission('User', 'delete');

  /* ─── User Grid State ─── */
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<string | null>(null);
  const [formData, setFormData] = useState<CreateUserData>({
    username: '', password: '', email: '', role: '',
  });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const USERS_PER_PAGE = 8;

  /* ─── Role & Permission State ─── */
  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [modulePermissions, setModulePermissions] = useState<ModulePermissions[]>([]);
  const [originalPermissions, setOriginalPermissions] = useState<ModulePermissions[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [permissionsLoading, setPermissionsLoading] = useState(false);
  const [savingPermissions, setSavingPermissions] = useState(false);
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [roleForm, setRoleForm] = useState({ name: '', description: '' });
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const permPanelRef = useRef<HTMLDivElement>(null);

  /* ─── Computed ─── */
  const hasChanges = JSON.stringify(modulePermissions) !== JSON.stringify(originalPermissions);

  const filteredUsers = users.filter((u) =>
    u.username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.role?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * USERS_PER_PAGE,
    currentPage * USERS_PER_PAGE,
  );

  /* ─── Fetch Roles ─── */
  const fetchRoles = useCallback(async () => {
    setRolesLoading(true);
    try {
      const res = await rbacService.getRoles();
      console.log('[UserManagement] GET /api/roles response:', res);
      const roleList = normalizeRolesResponse(res);
      console.log('[UserManagement] Normalized roles:', roleList);
      setRoles(roleList);
      setSelectedRole((sel) => {
        if (sel && roleList.some((r) => r.id === sel.id)) return sel;
        return roleList[0] ?? null;
      });
      if (roleList.length === 0 && res && typeof res === 'object' && 'success' in res && (res as { success?: boolean }).success === false) {
        addToast('error', (res as { message?: string }).message || 'Failed to fetch roles');
      }
    } catch (e) {
      console.error('[UserManagement] Failed to fetch roles:', e);
      addToast('error', 'Failed to fetch roles');
    } finally {
      setRolesLoading(false);
    }
  }, [addToast]);

  /* ─── Fetch Role Permissions ─── */
  const fetchPermissions = useCallback(async (roleId: number) => {
    setPermissionsLoading(true);
    try {
      const res = await rbacService.getRolePermissions(roleId);
      if (res.success) {
        const mods: ModulePermissions[] = res.data.modules;
        setModulePermissions(JSON.parse(JSON.stringify(mods)));
        setOriginalPermissions(JSON.parse(JSON.stringify(mods)));
      } else {
        addToast('error', res.message || 'Failed to fetch permissions');
      }
    } catch {
      addToast('error', 'Failed to fetch permissions');
    } finally {
      setPermissionsLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchRoles(); }, [fetchRoles]);

  useEffect(() => {
    if (!userDialogOpen || editingUser || roles.length === 0) return;
    setFormData((prev) => {
      if (roles.some((r) => r.name === prev.role)) return prev;
      return { ...prev, role: roles[0].name };
    });
  }, [roles, userDialogOpen, editingUser]);

  useEffect(() => {
    if (selectedRole?.id) {
      fetchPermissions(selectedRole.id);
    }
  }, [selectedRole, fetchPermissions]);

  /* ─── Permission Toggles ─── */
  const togglePermission = (moduleIdx: number, permType: string) => {
    setModulePermissions((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      next[moduleIdx].permissions[permType] = !next[moduleIdx].permissions[permType];
      return next;
    });
  };

  const toggleModuleRow = (moduleIdx: number) => {
    setModulePermissions((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const allEnabled = PERMISSION_TYPES.every((p) => next[moduleIdx].permissions[p]);
      PERMISSION_TYPES.forEach((p) => {
        next[moduleIdx].permissions[p] = !allEnabled;
      });
      return next;
    });
  };

  const toggleFullAccess = () => {
    setModulePermissions((prev) => {
      const allEnabled = prev.every((m) =>
        PERMISSION_TYPES.every((p) => m.permissions[p])
      );
      return prev.map((m) => ({
        ...m,
        permissions: Object.fromEntries(
          PERMISSION_TYPES.map((p) => [p, !allEnabled])
        ),
      }));
    });
  };

  const resetPermissions = () => {
    setModulePermissions(JSON.parse(JSON.stringify(originalPermissions)));
  };

  const savePermissions = async () => {
    if (!selectedRole) return;
    setSavingPermissions(true);
    try {
      const res = await rbacService.updateRolePermissions(selectedRole.id, modulePermissions);
      if (res.success) {
        addToast('success', 'Permissions saved successfully');
        setOriginalPermissions(JSON.parse(JSON.stringify(res.data.modules)));
        setModulePermissions(JSON.parse(JSON.stringify(res.data.modules)));
      } else {
        addToast('error', res.message || 'Failed to save permissions');
      }
    } catch {
      addToast('error', 'Failed to save permissions');
    } finally {
      setSavingPermissions(false);
    }
  };

  /* ─── Role CRUD ─── */
  const openRoleDialog = (role?: Role) => {
    if (role) {
      setEditingRole(role);
      setRoleForm({ name: role.name, description: role.description || '' });
    } else {
      setEditingRole(null);
      setRoleForm({ name: '', description: '' });
    }
    setRoleDialogOpen(true);
  };

  const handleRoleSubmit = async () => {
    if (!roleForm.name.trim()) {
      addToast('error', 'Role name is required');
      return;
    }
    try {
      if (editingRole) {
        const res = await rbacService.updateRole(editingRole.id, {
          name: roleForm.name.trim(),
          description: roleForm.description.trim(),
        });
        if (res.success) {
          addToast('success', 'Role updated successfully');
          setSelectedRole(res.data);
        } else {
          addToast('error', res.message || 'Failed to update role');
          return;
        }
      } else {
        const res = await rbacService.createRole({
          name: roleForm.name.trim(),
          description: roleForm.description.trim(),
        });
        if (res.success) {
          addToast('success', 'Role created successfully');
          setSelectedRole(res.data);
        } else {
          addToast('error', res.message || 'Failed to create role');
          return;
        }
      }
      setRoleDialogOpen(false);
      fetchRoles();
    } catch {
      addToast('error', 'Failed to save role');
    }
  };

  const handleDeleteRole = async (role: Role) => {
    if (role.name === 'Admin') {
      addToast('error', 'Cannot delete the Admin role');
      return;
    }
    if (!confirm(`Delete role "${role.name}"? This will remove all its permission assignments.`)) return;
    try {
      const res = await rbacService.deleteRole(role.id);
      if (res.success) {
        addToast('success', `Role "${role.name}" deleted`);
        if (selectedRole?.id === role.id) setSelectedRole(null);
        fetchRoles();
      } else {
        addToast('error', res.message || 'Failed to delete role');
      }
    } catch {
      addToast('error', 'Failed to delete role');
    }
  };

  const duplicateRole = async () => {
    if (!selectedRole) return;
    const newName = `${selectedRole.name} (Copy)`;
    try {
      const createRes = await rbacService.createRole({
        name: newName,
        description: selectedRole.description || '',
      });
      if (createRes.success) {
        // Copy permissions
        await rbacService.updateRolePermissions(createRes.data.id, modulePermissions);
        addToast('success', `Role duplicated as "${newName}"`);
        fetchRoles();
        setSelectedRole(createRes.data);
      } else {
        addToast('error', createRes.message || 'Failed to duplicate role');
      }
    } catch {
      addToast('error', 'Failed to duplicate role');
    }
  };

  /* ─── User CRUD ─── */
  const openUserDialog = (user?: typeof users[0]) => {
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
      const defaultRole = roles[0]?.name ?? '';
      setFormData({ username: '', password: '', email: '', role: defaultRole });
    }
    setFormError('');
    setShowPassword(false);
    setUserDialogOpen(true);
  };

  const closeUserDialog = () => {
    setUserDialogOpen(false);
    setEditingUser(null);
    setFormError('');
    setShowPassword(false);
  };

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setIsSubmitting(true);
    try {
      const roleNames = new Set(roles.map((r) => r.name));
      if (!formData.role || !roleNames.has(formData.role)) {
        setFormError(
          roles.length === 0
            ? 'Roles could not be loaded. Refresh the page or check that /api/roles returns data.'
            : 'Choose a valid role from the list.'
        );
        setIsSubmitting(false);
        return;
      }

      if (editingUser) {
        const res = await updateUserRole(editingUser, formData.role);
        if (res.success) {
          closeUserDialog();
          addToast('success', 'User updated');
        } else {
          setFormError(res.message || 'Failed to update user');
        }
      } else {
        if (!formData.username || !formData.password) {
          setFormError('Username and password are required');
          setIsSubmitting(false);
          return;
        }
        const res = await createUser(formData);
        if (res.success) {
          closeUserDialog();
          addToast('success', 'User created');
        } else {
          setFormError(res.message || 'Could not create user');
        }
      }
    } catch {
      setFormError('An error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteUser = async (userId: string, username: string) => {
    const user = users.find((u) => u.id === userId);
    if (user?.role === 'admin' && users.filter((u) => u.role === 'admin').length === 1) {
      addToast('error', 'Cannot delete the last admin account');
      return;
    }
    if (!confirm(`Delete user "${username}"?`)) return;
    const res = await deleteUser(userId);
    if (res.success) {
      addToast('success', `User "${username}" deleted`);
    } else {
      addToast('error', res.message || 'Failed to delete user');
    }
  };

  const handleInlineRoleChange = async (userId: string, newRole: UserRole) => {
    const roleNames = new Set(roles.map((r) => r.name));
    if (!roleNames.has(newRole)) {
      addToast('error', 'Invalid role selected.');
      return;
    }
    const res = await updateUserRole(userId, newRole);
    if (res.success) addToast('success', 'Role updated');
    else addToast('error', res.message || 'Failed to update role');
  };

  /* ─── Guard ─── */
  if (!hasPermission('User', 'read')) {
    return (
      <div className="page-content" style={{ paddingTop: 'calc(var(--header-height) + 60px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '16px', background: '#ffebee', border: '1px solid #ffcdd2', borderRadius: '8px', color: '#c62828' }}>
          <AlertCircle size={20} />
          <p>Access denied. User module permission required.</p>
        </div>
      </div>
    );
  }

  /* ─── Full-Access Computed ─── */
  const allFullAccess = modulePermissions.length > 0 && modulePermissions.every((m) =>
    PERMISSION_TYPES.every((p) => m.permissions[p])
  );

  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'User Management', active: true },
        ]}
        showSearch={false}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Users size={14} /> {users.length} Users
            </span>
            {canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => openUserDialog()}>
                <Plus size={18} style={{ marginRight: '8px' }} />
                Add User
              </button>
            )}
          </>
        }
      />

      <div className="page-content" style={{ maxWidth: '1600px' }}>
        {/* Page Title */}
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
          <div>
            <h1 className="page-title" style={{ fontSize: '24px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Shield size={28} style={{ color: 'var(--color-primary)' }} />
              User Management & RBAC
            </h1>
            <p className="page-subtitle" style={{ color: '#6b7280', fontSize: '13px', marginTop: '4px' }}>
              Manage users, roles, and module-level permissions
            </p>
          </div>
        </div>

        {/* ═══ Split Layout ═══ */}
        <div className="rbac-layout">
          {/* ─── LEFT: User Grid ─── */}
          <div className="rbac-left-panel">
            <div className="rbac-panel-card">
              {/* Panel Header */}
              <div className="rbac-panel-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div className="rbac-icon-badge" style={{ background: 'var(--color-primary-lighter)', color: 'var(--color-primary)' }}>
                    <Users size={18} />
                  </div>
                  <div>
                    <h3 className="rbac-panel-title">Users</h3>
                    <span className="rbac-panel-subtitle">{filteredUsers.length} total</span>
                  </div>
                </div>
              </div>

              {/* Search */}
              <div style={{ padding: '0 20px 16px' }}>
                <div className="rbac-search-bar">
                  <Search size={16} />
                  <input
                    placeholder="Search users..."
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', display: 'flex' }}>
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              {/* User Table */}
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th style={{ width: '80px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="empty-state" style={{ textAlign: 'center', padding: '40px 20px', color: '#9ca3af' }}>
                          {searchQuery ? 'No users match your search.' : 'No users found.'}
                        </td>
                      </tr>
                    ) : (
                      paginatedUsers.map((user) => (
                        <tr
                          key={user.id}
                          className={selectedUserId === user.id ? 'rbac-row-selected' : ''}
                          onClick={() => setSelectedUserId(user.id === selectedUserId ? null : user.id)}
                          style={{ cursor: 'pointer' }}
                        >
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div className="rbac-user-avatar">
                                {user.username.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div style={{ fontWeight: 600, fontSize: '13px', color: '#1a1a2e' }}>{user.username}</div>
                                <div style={{ fontSize: '11px', color: '#9ca3af' }}>{user.email || '—'}</div>
                              </div>
                            </div>
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <Select
                              value={user.role}
                              onValueChange={(val) => handleInlineRoleChange(user.id, val as UserRole)}
                              disabled={!canUpdate}
                              transparent
                              className="h-8 border-none shadow-none ring-0 focus:ring-0 px-2 rounded-sm font-medium"
                              options={roles.map(r => ({ value: r.name, label: r.name }))}
                            />

                          </td>

                          <td>
                            <span className="rbac-status-badge active">Active</span>
                          </td>
                          <td style={{ fontSize: '12px', color: '#6b7280' }}>
                            {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div className="action-btns">
                              {canUpdate && (
                                <button className="action-btn" title="Edit" onClick={() => openUserDialog(user)}>
                                  <Pencil size={14} />
                                </button>
                              )}
                              {canDelete && (
                                <button className="action-btn danger" title="Delete" onClick={() => handleDeleteUser(user.id, user.username)}>
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="rbac-pagination">
                  <span style={{ fontSize: '12px', color: '#6b7280' }}>
                    Page {currentPage} of {totalPages}
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '6px 10px', fontSize: '12px' }}
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => p - 1)}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '6px 10px', fontSize: '12px' }}
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => p + 1)}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ─── RIGHT: Roles & Permissions Panel ─── */}
          <div className="rbac-right-panel" ref={permPanelRef}>
            {/* Role Tabs */}
            <div className="rbac-panel-card" style={{ marginBottom: '16px' }}>
              <div className="rbac-panel-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div className="rbac-icon-badge" style={{ background: '#ede9fe', color: '#7c3aed' }}>
                    <ShieldCheck size={18} />
                  </div>
                  <div>
                    <h3 className="rbac-panel-title">Roles & Permissions</h3>
                    <span className="rbac-panel-subtitle">Module-level access control</span>
                  </div>
                </div>
                {canCreate && (
                  <button className="btn btn-primary" style={{ fontSize: '13px', padding: '8px 14px' }} onClick={() => openRoleDialog()}>
                    <Plus size={15} /> New Role
                  </button>
                )}
              </div>

              {/* Role Chips */}
              <div className="rbac-role-chips">
                {rolesLoading ? (
                  <div style={{ padding: '12px', textAlign: 'center', width: '100%' }}>
                    <LoadingSpinner />
                  </div>
                ) : roles.length === 0 ? (
                  <div style={{ padding: '12px 20px', color: '#9ca3af', fontSize: '13px' }}>No roles defined yet.</div>
                ) : (
                  roles.map((role) => (
                    <div
                      key={role.id}
                      className={`rbac-role-chip ${selectedRole?.id === role.id ? 'selected' : ''}`}
                      onClick={() => setSelectedRole(role)}
                    >
                      <Shield size={14} />
                      <span>{role.name}</span>
                      {role.name !== 'Admin' && (
                        <div className="rbac-role-chip-actions">
                          {canUpdate && (
                            <button title="Edit" onClick={(e) => { e.stopPropagation(); openRoleDialog(role); }}>
                              <Pencil size={12} />
                            </button>
                          )}
                          {canDelete && (
                            <button title="Delete" onClick={(e) => { e.stopPropagation(); handleDeleteRole(role); }}>
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Permission Matrix */}
            {selectedRole && (
              <div className="rbac-panel-card">
                {/* Selected Role Info */}
                <div className="rbac-role-info-bar">
                  <div>
                    <div style={{ fontSize: '15px', fontWeight: 700, color: '#1a1a2e' }}>
                      {selectedRole.name}
                    </div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '2px' }}>
                      {selectedRole.description || 'No description'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {canCreate && (
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: '12px', padding: '6px 12px' }}
                        onClick={duplicateRole}
                        title="Duplicate Role"
                      >
                        <Copy size={14} /> Duplicate
                      </button>
                    )}
                  </div>
                </div>

                {/* Full Access Toggle */}
                <div className="rbac-full-access-bar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <ShieldCheck size={16} style={{ color: allFullAccess ? '#2e7d32' : '#9ca3af' }} />
                    <span style={{ fontSize: '13px', fontWeight: 600 }}>Full Access</span>
                    <span style={{ fontSize: '11px', color: '#9ca3af' }}>Toggle all permissions</span>
                  </div>
                  <label className="rbac-toggle">
                    <input
                      type="checkbox"
                      checked={allFullAccess}
                      onChange={toggleFullAccess}
                      disabled={!isAdmin && !hasPermission('Masters', 'update')}
                    />
                    <span className="rbac-toggle-slider"></span>
                  </label>
                </div>

                {/* Permission Grid */}
                {permissionsLoading ? (
                  <div style={{ padding: '40px', textAlign: 'center' }}>
                    <LoadingSpinner />
                  </div>
                ) : (
                  <div className="rbac-permission-grid">
                    <table className="rbac-matrix-table">
                      <thead>
                        <tr>
                          <th style={{ width: '200px' }}>Module</th>
                          {PERMISSION_TYPES.map((p) => (
                            <th key={p} style={{ textAlign: 'center', width: '100px' }}>
                              {p.charAt(0).toUpperCase() + p.slice(1)}
                            </th>
                          ))}
                          <th style={{ textAlign: 'center', width: '80px' }}>All</th>
                        </tr>
                      </thead>
                      <tbody>
                        {modulePermissions.map((mod, idx) => {
                          const allOn = PERMISSION_TYPES.every((p) => mod.permissions[p]);
                          return (
                            <tr key={mod.module}>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <div className="rbac-module-dot" style={{
                                    background: allOn ? '#2e7d32' : '#e2e8f0',
                                  }} />
                                  <span style={{ fontWeight: 600, fontSize: '13px' }}>{mod.module}</span>
                                </div>
                              </td>
                              {PERMISSION_TYPES.map((p) => (
                                <td key={p} style={{ textAlign: 'center' }}>
                                  <label className="rbac-toggle rbac-toggle-sm">
                                    <input
                                      type="checkbox"
                                      checked={!!mod.permissions[p]}
                                      onChange={() => togglePermission(idx, p)}
                                      disabled={!canUpdate}
                                    />
                                    <span className="rbac-toggle-slider"></span>
                                  </label>
                                </td>
                              ))}
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  className={`rbac-select-all-btn ${allOn ? 'active' : ''}`}
                                  onClick={() => toggleModuleRow(idx)}
                                  title={allOn ? 'Revoke all' : 'Grant all'}
                                  disabled={!canUpdate}
                                >
                                  <Check size={14} />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="rbac-actions-bar">
                  <button
                    className="btn btn-secondary"
                    style={{ fontSize: '13px' }}
                    onClick={resetPermissions}
                    disabled={!hasChanges || savingPermissions}
                  >
                    <RotateCcw size={14} /> Reset
                  </button>
                  <button
                    className="btn btn-primary"
                    style={{ fontSize: '13px' }}
                    onClick={savePermissions}
                    disabled={!hasChanges || savingPermissions}
                  >
                    <Save size={14} /> {savingPermissions ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ═══ Add / Edit User Modal ═══ */}
      <Modal
        isOpen={userDialogOpen}
        onClose={closeUserDialog}
        title={editingUser ? 'Edit User' : 'Add New User'}
        subtitle="Manage user account details"
        footer={
          <>
            <button className="btn btn-secondary" onClick={closeUserDialog} disabled={isSubmitting}>Cancel</button>
            <button className="btn btn-primary" onClick={handleUserSubmit as any} disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingUser ? 'Update User' : 'Create User'}
            </button>
          </>
        }
      >
        <form onSubmit={handleUserSubmit}>
          {formError && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', background: '#ffebee', color: '#c62828', borderRadius: '8px', fontSize: '13px', marginBottom: '16px' }}>
              <AlertCircle size={16} />
              {formError}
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
              <div style={{ position: 'relative' }}>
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
                  style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'none', cursor: 'pointer', color: '#9ca3af', display: 'flex' }}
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
            <label className="form-label">Role *</label>
            <Select
              value={formData.role}
              onValueChange={(val) => setFormData({ ...formData, role: val as UserRole })}
              disabled={rolesLoading || roles.length === 0}
              placeholder={rolesLoading ? 'Loading roles…' : 'Select a role'}
              options={roles.map(r => ({ value: r.name, label: r.name }))}
            />

          </div>

        </form>
      </Modal>

      {/* ═══ Add / Edit Role Modal ═══ */}
      <Modal
        isOpen={roleDialogOpen}
        onClose={() => setRoleDialogOpen(false)}
        title={editingRole ? 'Edit Role' : 'Create New Role'}
        subtitle="Define a role and assign permissions later"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setRoleDialogOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleRoleSubmit}>
              {editingRole ? 'Update Role' : 'Create Role'}
            </button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Role Name *</label>
          <input
            className="form-input"
            placeholder="e.g. Supervisor, Viewer"
            value={roleForm.name}
            onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
            disabled={editingRole?.name === 'Admin'}
          />
        </div>
        <div className="form-group">
          <label className="form-label">Description</label>
          <textarea
            className="form-input"
            placeholder="Brief description of this role's purpose"
            style={{ minHeight: '80px', resize: 'vertical' }}
            value={roleForm.description}
            onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
          />
        </div>
      </Modal>
    </>
  );
}
