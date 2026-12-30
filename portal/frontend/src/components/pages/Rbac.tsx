'use client';

import React, { FormEvent, useState } from 'react';
import { api, useApi } from '../../lib/api';
import { useI18n } from '../../lib/i18n';
import { Badge, Button, Empty, ErrorBox, Field, Loading, Panel, Select, Stat, Table, inputClass } from '../ui';

interface MeResp {
  username: string;
  role: 'admin' | 'editor' | 'viewer';
  permissions: string[];
}

interface MatrixRow {
  area: string;
  feature: string;
  admin: boolean;
  editor: boolean;
  viewer: boolean;
}

interface RbacUser {
  id: number;
  username: string;
  display_name: string;
  role: 'admin' | 'editor' | 'viewer';
  enabled: number;
}

export default function Rbac() {
  const { t } = useI18n();
  const me = useApi<MeResp>('/rbac/me', []);
  const matrix = useApi<{ matrix: MatrixRow[] }>('/rbac/matrix', []);
  const isAdmin = me.data?.role === 'admin';
  const users = useApi<{ users: RbacUser[] }>(isAdmin ? '/rbac/users' : null, [isAdmin]);

  const [role, setRole] = useState<'admin' | 'editor' | 'viewer'>('viewer');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const createUser = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const f = new FormData(e.currentTarget);
    try {
      await api('/rbac/users', {
        method: 'POST',
        json: {
          username: f.get('username'),
          display_name: f.get('display_name'),
          role,
          password: f.get('password'),
        },
      });
      e.currentTarget.reset();
      setMsg(t('User created and recorded in audit trail.', 'Pengguna dibuat dan tercatat di log audit.'));
      users.reload();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to create user');
    }
  };

  const changeRole = async (id: number, nextRole: string) => {
    setErr(null);
    try {
      await api(`/rbac/users/${id}`, { method: 'PATCH', json: { role: nextRole } });
      users.reload();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to update role');
    }
  };

  const removeUser = async (id: number) => {
    setErr(null);
    try {
      await api(`/rbac/users/${id}`, { method: 'DELETE' });
      users.reload();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : 'Failed to delete user');
    }
  };

  return (
    <div className="space-y-6">
      {me.error && <ErrorBox message={me.error} />}
      {err && <ErrorBox message={err} />}
      {msg && (
        <div className="rounded-xl border border-status-ok/40 bg-status-ok/10 px-4 py-3 text-sm font-semibold text-status-ok">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat label={t('Signed-in User', 'Pengguna Aktif')} value={me.data?.username || '—'} sub={t('Current session', 'Sesi saat ini')} />
        <Stat
          label={t('Your Role', 'Peran Anda')}
          value={me.data?.role ? me.data.role.toUpperCase() : '—'}
          tone={me.data?.role === 'admin' ? 'ok' : 'info'}
          sub="RBAC"
        />
        <Stat
          label={t('Effective Permissions', 'Hak Akses Aktif')}
          value={me.data ? me.data.permissions.length : '—'}
          sub={t('Enforced server-side', 'Ditegakkan di server')}
        />
      </div>

      <Panel
        title={t('Role Permission Matrix', 'Matriks Hak Akses Peran')}
        subtitle={t('Access control enforced consistently across every API endpoint and UI view.', 'Kontrol akses ditegakkan konsisten di seluruh endpoint API dan tampilan UI.')}
      >
        {matrix.loading ? <Loading /> : (
          <Table head={[t('Area', 'Area'), t('Capabilities', 'Kapabilitas'), 'Admin', 'Editor', 'Viewer']} empty={false}>
            {(matrix.data?.matrix || []).map((r, i) => (
              <tr key={i} className="border-t border-border-subtle">
                <td className="px-3 py-2 text-xs font-semibold">{r.area}</td>
                <td className="px-3 py-2 text-xs text-text-secondary">{r.feature}</td>
                <td className="px-3 py-2 text-xs"><Badge tone={r.admin ? 'ok' : 'neutral'} icon={false}>{r.admin ? 'Yes' : 'No'}</Badge></td>
                <td className="px-3 py-2 text-xs"><Badge tone={r.editor ? 'ok' : 'neutral'} icon={false}>{r.editor ? 'Yes' : 'No'}</Badge></td>
                <td className="px-3 py-2 text-xs"><Badge tone={r.viewer ? 'ok' : 'neutral'} icon={false}>{r.viewer ? 'Yes' : 'No'}</Badge></td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      {isAdmin ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Panel
            title={t('Managed Users', 'Daftar Pengguna')}
            subtitle={t('Admin-only directory. Passwords are stored with PBKDF2-SHA256.', 'Khusus admin. Kata sandi di-hash dengan PBKDF2-SHA256.')}
          >
            {users.loading ? <Loading /> : (users.data?.users?.length || 0) === 0 ? (
              <Empty>{t('No managed users yet. Add one using the form.', 'Belum ada pengguna tambahan.')}</Empty>
            ) : (
              <Table head={[t('User', 'Pengguna'), t('Role', 'Peran'), t('Actions', 'Aksi')]} empty={false}>
                {(users.data?.users || []).map(u => (
                  <tr key={u.id} className="border-t border-border-subtle">
                    <td className="px-3 py-2 text-xs">
                      <div className="font-semibold">{u.display_name || u.username}</div>
                      <div className="text-text-tertiary font-mono">{u.username}</div>
                    </td>
                    <td className="px-3 py-2 text-xs w-36">
                      <Select
                        label=""
                        value={u.role}
                        onChange={v => changeRole(u.id, v)}
                        options={[['admin', 'admin'], ['editor', 'editor'], ['viewer', 'viewer']]}
                      />
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <Button variant="danger" onClick={() => removeUser(u.id)}>{t('Delete', 'Hapus')}</Button>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>

          <Panel
            title={t('Add User', 'Tambah Pengguna')}
            subtitle={t('Assign least-privilege role (viewer by default).', 'Berikan peran sesuai kebutuhan (bawaan viewer).')}
          >
            <form onSubmit={createUser} className="space-y-4">
              <Field label={t('Username / Email', 'Username / Email')}>
                <input name="username" required className={inputClass} placeholder="user@ioh.co.id" />
              </Field>
              <Field label={t('Display Name', 'Nama Tampilan')}>
                <input name="display_name" className={inputClass} placeholder="Nama Lengkap" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('Role', 'Peran')}>
                  <Select
                    label=""
                    value={role}
                    onChange={v => setRole(v as 'admin' | 'editor' | 'viewer')}
                    options={[['viewer', 'viewer'], ['editor', 'editor'], ['admin', 'admin']]}
                  />
                </Field>
                <Field label={t('Password (min 8)', 'Kata Sandi (min 8)')}>
                  <input name="password" type="password" minLength={8} required className={inputClass} />
                </Field>
              </div>
              <Button type="submit" variant="primary">{t('Create User', 'Buat Pengguna')}</Button>
            </form>
          </Panel>
        </div>
      ) : (
        <Panel title={t('Admin User Management', 'Manajemen Pengguna Admin')}>
          <Empty>{t('Your current role is read-only for RBAC administration. Contact an admin to request role changes.', 'Peran Anda saat ini tidak memiliki akses manajemen RBAC. Hubungi admin untuk perubahan peran.')}</Empty>
        </Panel>
      )}
    </div>
  );
}
