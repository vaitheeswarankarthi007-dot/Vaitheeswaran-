import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  Fingerprint,
  KeyRound,
  Laptop,
  LogOut,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { apiFetch, type UserRole } from '../lib/api';

interface SecurityOverviewResponse {
  mfaEnabled: boolean;
  mfaMandatory: boolean;
  biometricEnabled: boolean;
  privacyHideContact: boolean;
  securityAlertsEnabled: boolean;
  maskedMobile: string;
  currentSessionId: string | null;
  sessions: Array<{
    session_id: string;
    device_id: string;
    device_name: string;
    device_type: string;
    app_version: string;
    is_trusted: number;
    status: string;
    created_at: number;
    expires_at: number;
    last_active_at: number;
    isCurrent: boolean;
  }>;
  trustedDevices: Array<{
    id: number;
    device_id: string;
    device_name: string;
    device_type: string;
    verified_at: string;
    status: string;
  }>;
  loginHistory: Array<{
    id: number;
    role: string;
    login_date: string;
    login_time: string;
    device_type: string;
    device_name: string;
    app_version: string;
    auth_result: string;
    security_event: string | null;
  }>;
}

interface SecuritySettingsPanelProps {
  role: UserRole;
  userName: string;
  onLogout: () => void;
}

export function SecuritySettingsPanel({ role, userName, onLogout }: SecuritySettingsPanelProps) {
  const [overview, setOverview] = useState<SecurityOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  async function loadSecurity() {
    setError(null);
    try {
      const data = await apiFetch<SecurityOverviewResponse>('/api/security/overview');
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSecurity();
  }, []);

  async function handleTogglePreference(
    key: 'mfaEnabled' | 'biometricEnabled' | 'privacyHideContact' | 'securityAlertsEnabled',
    nextVal: boolean
  ) {
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/security/preferences', {
        method: 'PUT',
        body: JSON.stringify({ [key]: nextVal }),
      });
      setNotice('Security preference updated.');
      await loadSecurity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update preference.');
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!oldPassword || newPassword.length < 6) {
      setError('Enter your current password and a new password (min 6 characters).');
      return;
    }
    setPwBusy(true);
    try {
      await apiFetch('/api/auth/password/change', {
        method: 'POST',
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      setOldPassword('');
      setNewPassword('');
      setNotice('Password updated cleanly. Other active device sessions have been revoked.');
      await loadSecurity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setPwBusy(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/security/sessions/${encodeURIComponent(sessionId)}/revoke`, {
        method: 'POST',
      });
      setNotice('Session revoked.');
      await loadSecurity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke session.');
    }
  }

  async function handleDeviceAction(deviceId: string, action: 'trust' | 'revoke') {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/security/devices/${action}`, {
        method: 'POST',
        body: JSON.stringify({ deviceId }),
      });
      setNotice(action === 'revoke' ? 'Trusted device revoked.' : 'Device marked as trusted.');
      await loadSecurity();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Device update failed.');
    }
  }

  async function handleLogoutAllDevices() {
    setError(null);
    try {
      await apiFetch('/api/security/logout-all', { method: 'POST' });
      onLogout();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign out all devices.');
    }
  }

  if (loading) {
    return (
      <div className="sb-card p-6 text-sm text-slate-500 dark:text-slate-400">
        Loading account security controls...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Password Change */}
        <section className="lg:col-span-5 sb-card p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#172B4D] dark:text-white">Change Password</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Signed in as <strong className="text-[#172B4D] dark:text-slate-200">{userName}</strong> ({role.toUpperCase()}). Updating your password revokes other active sessions.
          </p>
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label htmlFor="sec-old-pw" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Current Password
              </label>
              <input
                id="sec-old-pw"
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                className="w-full px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="sec-new-pw" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                New Password (min 6 chars)
              </label>
              <input
                id="sec-new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={pwBusy}
              className="px-4 py-2 rounded-xl bg-brand-gradient text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {pwBusy ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </section>

        {/* Security & Privacy Toggles */}
        <section className="lg:col-span-7 sb-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#172B4D] dark:text-white">Security & Privacy Preferences</h2>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Mobile: {overview?.maskedMobile}
            </span>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-[#172B4D] dark:text-slate-100">
                  Two-Factor Authentication (MFA OTP)
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {overview?.mfaMandatory
                    ? 'Mandatory for College Admin accounts and cannot be disabled.'
                    : 'Require 6-digit OTP verification when signing in.'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(overview?.mfaEnabled)}
                disabled={Boolean(overview?.mfaMandatory)}
                onChange={(e) => handleTogglePreference('mfaEnabled', e.target.checked)}
              />
            </label>

            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div className="flex items-start gap-2.5">
                <Fingerprint className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-[#172B4D] dark:text-slate-100">
                    Biometric Unlock Preference
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Enable fingerprint or device biometric prompt on supported Android / iOS builds.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(overview?.biometricEnabled)}
                onChange={(e) => handleTogglePreference('biometricEnabled', e.target.checked)}
              />
            </label>

            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div className="flex items-start gap-2.5">
                <EyeOff className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-[#172B4D] dark:text-slate-100">
                    Privacy: Hide Personal Contact Details
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Mask personal phone/email visibility across peer directory summaries.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(overview?.privacyHideContact)}
                onChange={(e) => handleTogglePreference('privacyHideContact', e.target.checked)}
              />
            </label>

            <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div className="flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-[#172B4D] dark:text-slate-100">
                    Security Alert Notifications
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Alert on unrecognized logins, password updates, and account status changes.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(overview?.securityAlertsEnabled)}
                onChange={(e) => handleTogglePreference('securityAlertsEnabled', e.target.checked)}
              />
            </label>
          </div>
        </section>
      </div>

      {/* Active Sessions & Remote Revocation */}
      <section className="sb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#172B4D] dark:text-white">Active Device Sessions</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monitor signed-in browsers and mobile devices. Revoke individual sessions or sign out everywhere.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleLogoutAllDevices}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Logout All Devices</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th className="text-left py-2 px-3">Device</th>
                <th className="text-left py-2 px-3">Type</th>
                <th className="text-left py-2 px-3">Last Active</th>
                <th className="text-left py-2 px-3">Status</th>
                <th className="text-right py-2 px-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.sessions ?? []).map((s) => (
                <tr key={s.session_id} className="text-xs">
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-[#172B4D] dark:text-slate-100 flex items-center gap-2">
                      <Laptop className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                      <span>{s.device_name}</span>
                      {s.isCurrent && (
                        <span className="text-[11px] font-bold text-[#16A34A]">· Current Session</span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      ID: {s.session_id.slice(0, 8)} · v{s.app_version}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{s.device_type}</td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {new Date(s.last_active_at).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`font-bold uppercase ${
                        s.status === 'active'
                          ? 'text-[#16A34A]'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {s.status === 'active' && !s.isCurrent ? (
                      <button
                        type="button"
                        onClick={() => handleRevokeSession(s.session_id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Revoke</span>
                      </button>
                    ) : (
                      <span className="text-slate-400 text-[11px]">
                        {s.isCurrent ? 'Active here' : 'Ended'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Trusted Devices & Login History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 sb-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#172B4D] dark:text-white">Trusted Devices</h3>
          </div>
          {(overview?.trustedDevices ?? []).length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No trusted devices registered yet.</p>
          ) : (
            <div className="space-y-2.5">
              {(overview?.trustedDevices ?? []).map((dev) => (
                <div
                  key={dev.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#172B4D] dark:text-slate-100 truncate">
                      {dev.device_name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {dev.device_type} · {dev.status.toUpperCase()}
                    </div>
                  </div>
                  {dev.status === 'trusted' ? (
                    <button
                      type="button"
                      onClick={() => handleDeviceAction(dev.device_id, 'revoke')}
                      className="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-semibold cursor-pointer shrink-0"
                    >
                      Revoke
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDeviceAction(dev.device_id, 'trust')}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-[#2563EB] dark:text-blue-300 font-semibold cursor-pointer shrink-0"
                    >
                      Trust
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 sb-card p-5 space-y-3">
          <h3 className="text-base font-bold text-[#172B4D] dark:text-white">Login History</h3>
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th className="text-left py-2 px-2">Date / Time</th>
                  <th className="text-left py-2 px-2">Device</th>
                  <th className="text-left py-2 px-2">Result</th>
                  <th className="text-left py-2 px-2">Event</th>
                </tr>
              </thead>
              <tbody>
                {(overview?.loginHistory ?? []).map((lh) => (
                  <tr key={lh.id} className="text-xs">
                    <td className="py-2 px-2 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {lh.login_date} {lh.login_time}
                    </td>
                    <td className="py-2 px-2 text-[#172B4D] dark:text-slate-100">
                      {lh.device_name} · {lh.device_type}
                    </td>
                    <td className="py-2 px-2 font-semibold">
                      <span
                        className={
                          lh.auth_result.startsWith('SUCCESS')
                            ? 'text-[#16A34A]'
                            : 'text-[#DC2626]'
                        }
                      >
                        {lh.auth_result}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-slate-500 dark:text-slate-400">
                      {lh.security_event || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
