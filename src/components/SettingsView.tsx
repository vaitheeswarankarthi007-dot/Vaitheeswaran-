import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { saveStaffSetup, type AppUserProfile } from '../lib/firestoreStore';
import { PortalSettingsPanel } from './PortalVisuals';

interface SettingsViewProps {
  profile: AppUserProfile;
  firebaseUser?: User | null;
  onProfileUpdated?: (next: AppUserProfile) => void;
  onOpenProfile?: () => void;
  onOpenSecurity?: () => void;
  onLogout: () => void;
}

export function SettingsView({
  profile,
  firebaseUser,
  onProfileUpdated,
  onOpenProfile,
  onOpenSecurity,
  onLogout,
}: SettingsViewProps) {
  const [name, setName] = useState(profile.name);
  const [staffId, setStaffId] = useState(profile.staffId ?? '');
  const [collegeName, setCollegeName] = useState(profile.collegeName ?? '');
  const [department, setDepartment] = useState(profile.department ?? '');
  const [hodName, setHodName] = useState(profile.hodName ?? '');
  const [advisorName, setAdvisorName] = useState(profile.advisorName ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleUpdateDepartment(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    setSuccess(null);
    if (!name.trim() || !staffId.trim() || !collegeName.trim() || !department.trim() || !hodName.trim() || !advisorName.trim()) {
      setError('All college, department, HOD, and class advisor fields are required.');
      return;
    }
    setBusy(true);
    try {
      const updated = await saveStaffSetup(firebaseUser, {
        name,
        staffId,
        collegeName,
        department,
        hodName,
        advisorName,
      });
      onProfileUpdated?.(updated);
      setSuccess('Department and HOD details updated across your roster.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setBusy(false);
    }
  }

  const roleLabel =
    profile.role === 'staff' ? 'Faculty' : profile.role === 'admin' ? 'College Admin' : 'Student';

  const extraSection = (
    <div className="space-y-4">
      <section className="sb-card p-5">
        <h2 className="text-sm font-bold text-[#172554] dark:text-white">Google Cloud Account</h2>
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <div className="text-xs text-[#5B6B88] dark:text-slate-400">Signed in as</div>
            <div className="font-semibold text-[#172554] dark:text-white mt-0.5">{profile.name}</div>
          </div>
          <div>
            <div className="text-xs text-[#5B6B88] dark:text-slate-400">Email</div>
            <div className="font-mono text-xs text-[#5B6B88] dark:text-slate-300 mt-1 break-all">{profile.email || '-'}</div>
          </div>
          <div>
            <div className="text-xs text-[#5B6B88] dark:text-slate-400">Portal role</div>
            <div className="font-semibold text-[#172554] dark:text-white mt-0.5">{roleLabel}</div>
          </div>
        </div>
      </section>

      {profile.role === 'staff' && firebaseUser && (
        <section className="sb-card p-5">
          <h2 className="text-sm font-bold text-[#172554] dark:text-white">
            College, Department, HOD &amp; Class Advisor
          </h2>
          <p className="mt-1 text-xs text-[#5B6B88] dark:text-slate-400">
            Updating these values synchronizes the verification fields for all students in your roster.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-3 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300"
            >
              {error}
            </div>
          )}
          {success && (
            <div className="mt-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
              {success}
            </div>
          )}

          <form onSubmit={handleUpdateDepartment} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-name" className="block text-xs font-medium text-[#5B6B88] dark:text-slate-300 mb-1">
                  Faculty Name
                </label>
                <input
                  id="set-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-sid" className="block text-xs font-medium text-[#5B6B88] dark:text-slate-300 mb-1">
                  Staff ID
                </label>
                <input
                  id="set-sid"
                  type="text"
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label htmlFor="set-col" className="block text-xs font-medium text-[#5B6B88] dark:text-slate-300 mb-1">
                College Name
              </label>
              <input
                id="set-col"
                type="text"
                value={collegeName}
                onChange={(e) => setCollegeName(e.target.value)}
                className="w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="set-dept" className="block text-xs font-medium text-[#5B6B88] dark:text-slate-300 mb-1">
                  Department
                </label>
                <input
                  id="set-dept"
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-hod" className="block text-xs font-medium text-[#5B6B88] dark:text-slate-300 mb-1">
                  HOD Name
                </label>
                <input
                  id="set-hod"
                  type="text"
                  value={hodName}
                  onChange={(e) => setHodName(e.target.value)}
                  className="w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-adv" className="block text-xs font-medium text-[#5B6B88] dark:text-slate-300 mb-1">
                  Class Advisor
                </label>
                <input
                  id="set-adv"
                  type="text"
                  value={advisorName}
                  onChange={(e) => setAdvisorName(e.target.value)}
                  className="w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-xs font-bold text-white bg-role-faculty hover:opacity-95 disabled:opacity-60 rounded-xl cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save Department Details'}
            </button>
          </form>
        </section>
      )}
    </div>
  );

  return (
    <PortalSettingsPanel
      name={profile.name}
      subtitle={profile.department || profile.email || 'Cloud Firestore Sync'}
      roleLabel={roleLabel}
      onOpenProfile={onOpenProfile}
      onOpenSecurity={onOpenSecurity}
      onLogout={onLogout}
      extraSection={extraSection}
    />
  );
}
