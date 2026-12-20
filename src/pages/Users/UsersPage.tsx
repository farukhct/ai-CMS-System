import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, ShieldCheck, Trash2, Users } from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateTimeDMY } from '../../shared/dates';
import type { PermissionName, RoleRecord, UserPublic } from '../../shared/types';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';

const ALL_PERM_LIST: PermissionName[] = [
  'dashboard.view',
  'court_dairy.view',
  'court_dairy.create',
  'court_dairy.edit',
  'court_dairy.delete',
  'volume_book.view',
  'volume_book.create',
  'volume_book.edit',
  'volume_book.delete',
  'justice_schedule.view',
  'justice_schedule.create',
  'justice_schedule.edit',
  'justice_schedule.delete',
  'reports.view',
  'reports.export',
  'users.manage',
  'logs.view',
  'settings.manage',
  'backup.manage',
];

export const UsersPage: React.FC = () => {
  const { user: currentUser, settings } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'users' | 'roles'>('users');
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserPublic | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState(3);
  const [password, setPassword] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<UserPublic | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ users: UserPublic[]; roles: RoleRecord[] }>('/api/users');
      setUsers(data.users);
      setRoles(data.roles);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load users.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setUsername('');
    setEmail('');
    setRoleId(3);
    setPassword('');
    setIsActive(true);
    setFormOpen(true);
  };

  const openEdit = (u: UserPublic) => {
    setEditing(u);
    setFullName(u.fullName);
    setUsername(u.username);
    setEmail(u.email);
    setRoleId(u.roleId);
    setPassword('');
    setIsActive(u.isActive);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim().toLowerCase(),
            roleId: Number(roleId),
            isActive,
            ...(password.trim() ? { resetPassword: password } : {}),
          }),
        });
        showToast(`Updated user "${editing.username}".`, 'success');
      } else {
        await apiFetch('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            username: username.trim().toLowerCase(),
            email: email.trim().toLowerCase(),
            password,
            roleId: Number(roleId),
            isActive,
          }),
        });
        showToast(`Created user "${username.trim().toLowerCase()}".`, 'success');
      }
      setFormOpen(false);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/users/${deleting.id}`, { method: 'DELETE' });
      showToast(`Deleted user "${deleting.username}".`, 'success');
      setDeleting(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const toggleRolePermission = async (role: RoleRecord, perm: PermissionName) => {
    if (role.roleName === 'Super Admin') return;
    const has = role.permissions.includes(perm);
    const nextPerms = has
      ? role.permissions.filter((p) => p !== perm)
      : [...role.permissions, perm];
    if (nextPerms.length === 0) {
      showToast('A role must retain at least one permission.', 'warning');
      return;
    }
    try {
      const updated = await apiFetch<RoleRecord>(`/api/roles/${role.id}`, {
        method: 'PUT',
        body: JSON.stringify({ permissions: nextPerms }),
      });
      setRoles((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      showToast(`Updated permissions for ${role.roleName}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update role.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'users' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Accounts ({users.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
              tab === 'roles' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Roles &amp; Permissions</span>
          </button>
        </div>

        {tab === 'users' && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-4 py-2 text-sm font-medium whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add User</span>
          </button>
        )}
      </div>

      {tab === 'users' ? (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading user accounts...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50/75 dark:bg-slate-800/45 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200/80 dark:border-slate-800/80">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Full Name</th>
                    <th className="px-4 py-3 font-semibold">Username</th>
                    <th className="px-4 py-3 font-semibold">Email</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Last Login</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-brand-50/35 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">{u.fullName}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">{u.username}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">{u.email}</td>
                      <td className="px-4 py-3 text-xs font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap">{u.roleName}</td>
                      <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                        <span className={u.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTimeDMY(u.lastLogin, settings.timeFormat)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {!(u.roleName === 'Super Admin' && currentUser?.roleName !== 'Super Admin') ? (
                            <button
                              type="button"
                              onClick={() => openEdit(u)}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-500/15 dark:hover:text-brand-200"
                              title="Edit user"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          ) : (
                            <span
                              className="text-[11px] text-slate-400 dark:text-slate-500 px-1.5"
                              title="Only a Super Admin can manage this account"
                            >
                              Protected
                            </span>
                          )}
                          {u.id !== currentUser?.id &&
                            !(u.roleName === 'Super Admin' && currentUser?.roleName !== 'Super Admin') && (
                              <button
                                type="button"
                                onClick={() => setDeleting(u)}
                                className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                title="Delete user"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
            Super Admin permissions are locked to preserve system access. Changes apply immediately on server routes.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/75 dark:bg-slate-800/45 border-b border-slate-200/80 dark:border-slate-800/80">
                <tr>
                  <th className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-200">Permission</th>
                  {roles.map((r) => (
                    <th key={r.id} className="px-4 py-3 font-semibold text-center text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {r.roleName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ALL_PERM_LIST.map((perm) => (
                  <tr key={perm}>
                    <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-300">{perm}</td>
                    {roles.map((role) => (
                      <td key={role.id} className="px-4 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={role.permissions.includes(perm)}
                          disabled={role.roleName === 'Super Admin'}
                          onChange={() => toggleRolePermission(role, perm)}
                          aria-label={`${role.roleName} ${perm}`}
                          className="rounded border-slate-300 text-brand-600 accent-brand-600 focus:ring-brand-500/30 disabled:opacity-50"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* User Form Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit User (${editing.username})` : 'Create New User Account'}
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 px-4 py-2 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="cms-user-form"
              disabled={saving}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-4 py-2 text-sm font-medium disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Update Account' : 'Create Account'}
            </button>
          </>
        }
      >
        <form id="cms-user-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Username</label>
              <input
                type="text"
                required
                disabled={Boolean(editing)}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm disabled:opacity-60"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Official Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Assigned Role</label>
              <select
                value={roleId}
                onChange={(e) => setRoleId(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
              >
                {roles.map((r) => (
                  <option
                    key={r.id}
                    value={r.id}
                    disabled={r.roleName === 'Super Admin' && currentUser?.roleName !== 'Super Admin'}
                  >
                    {r.roleName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">
              {editing ? 'Reset Password (leave blank to keep current)' : 'Initial Password (min 8 characters)'}
            </label>
            <input
              type="password"
              required={!editing}
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-brand-600"
            />
            <span>Account is active</span>
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete User Account"
        message={`Delete account "${deleting?.username}" (${deleting?.fullName})?`}
        confirmLabel="Delete Account"
        danger
        busy={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => {
          if (!deleteBusy) setDeleting(null);
        }}
      />
    </div>
  );
};
