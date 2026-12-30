import React, { useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../lib/api';
import type { AppRoute, User } from '../lib/types';

interface SettingsPageProps {
  user: User;
  onUserUpdated: (user: User) => void;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  user,
  onUserUpdated,
  onNavigate,
  onLogout,
}) => {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMessage('');
    setProfileError('');
    try {
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, email }),
      });
      onUserUpdated(res.user);
      setProfileMessage('Profile details updated.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage('');
    setPasswordError('');

    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPasswordMessage(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <DashboardLayout
      currentRoute="/settings"
      onNavigate={onNavigate}
      user={user}
      onLogout={onLogout}
      title="Settings"
      subtitle="Manage your profile details, security credentials, and active session."
    >
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Profile Card */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-xl border border-[#303640] bg-[#191D25] p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-[#F5F5F5]">Account Profile</h2>
              <p className="text-xs text-[#A5AAB4] mt-0.5">Update your display name and email address.</p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-name" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                  Full Name
                </label>
                <input
                  id="set-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="set-email" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                  Email Address
                </label>
                <input
                  id="set-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                />
              </div>
            </div>

            {profileMessage && <p className="text-xs text-[#A7E8D2]">{profileMessage}</p>}
            {profileError && <p className="text-xs text-rose-300">{profileError}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={profileSaving}
                className="rounded-lg bg-[#A7E8D2] px-5 py-2.5 text-sm font-semibold text-[#101216] hover:bg-[#b8f0dc] disabled:opacity-60 cursor-pointer"
              >
                {profileSaving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>

          {/* Change Password Card */}
          <form
            onSubmit={handleChangePassword}
            className="rounded-xl border border-[#303640] bg-[#191D25] p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-[#F5F5F5]">Change Password</h2>
              <p className="text-xs text-[#A5AAB4] mt-0.5">
                Passwords are salted and hashed server-side using scrypt.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="pwd-current" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                  Current Password
                </label>
                <input
                  id="pwd-current"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pwd-new" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                    New Password
                  </label>
                  <input
                    id="pwd-new"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pwd-confirm" className="block text-xs font-medium text-[#A5AAB4] mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    id="pwd-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    className="w-full rounded-lg border border-[#303640] bg-[#101216] px-4 py-2.5 text-sm text-[#F5F5F5] focus:border-[#A7E8D2] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {passwordMessage && <p className="text-xs text-[#A7E8D2]">{passwordMessage}</p>}
            {passwordError && <p className="text-xs text-rose-300">{passwordError}</p>}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={passwordSaving}
                className="rounded-lg border border-[#303640] bg-[#222833] px-5 py-2.5 text-sm font-medium text-[#F5F5F5] hover:border-[#A7E8D2]/50 hover:text-[#A7E8D2] disabled:opacity-60 cursor-pointer"
              >
                {passwordSaving ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>

        {/* Account Summary Sidebar */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-[#303640] bg-[#191D25] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#222833] text-[#A7E8D2]">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-semibold text-[#F5F5F5]">Account Information</h2>
                <p className="text-xs text-[#A5AAB4]">Active session details</p>
              </div>
            </div>

            <dl className="pt-3 border-t border-[#303640] space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[#A5AAB4]">Account ID</dt>
                <dd className="font-mono text-xs text-[#F5F5F5] tabular-nums">#{user.id}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#A5AAB4]">Access Role</dt>
                <dd className="font-medium text-[#A7E8D2] capitalize">
                  {user.role === 'admin' ? 'Administrator' : 'Student'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#A5AAB4]">Member Since</dt>
                <dd className="font-mono text-xs text-[#F5F5F5] tabular-nums">
                  {user.created_at.slice(0, 10)}
                </dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-[#303640]">
              <button
                type="button"
                onClick={onLogout}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Sign Out of SCHOLARA
              </button>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};
