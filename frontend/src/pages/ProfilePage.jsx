import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Mail,
  Phone,
  ShieldAlert,
  User,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext';

export function ProfilePage() {
  const { user, updateProfile } = useAuth();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phone_number || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || '');
      setPhoneNumber(user.phone_number || '');
    }
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    setError('');
    setSuccess('');

    const cleanedName = fullName.trim();
    if (cleanedName.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        full_name: cleanedName,
        phone_number: phoneNumber.trim() || null,
      });
      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(err.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to={getDashboardPathForRole(user?.role)}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#236B62] hover:text-[#133A2E]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
            Profile Settings
          </h1>
          <p className="mt-1 text-sm text-[#525D59]">
            Update your contact details and review your onboarding status.
          </p>
        </div>
        <Badge tone={user?.email_verified ? 'emerald' : 'gold'}>
          <ShieldAlert className="h-3.5 w-3.5" />
          {user?.email_verified ? 'Email Verified' : 'Email Not Verified (Phase 3)'}
        </Badge>
      </div>

      <Card className="mt-6 p-6 sm:p-8">
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3.5 text-sm text-[#133A2E]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label htmlFor="profile-name" className="block text-sm font-medium text-[#2E3834]">
              Full Name
            </label>
            <div className="relative mt-1.5">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8682]" />
              <input
                id="profile-name"
                type="text"
                required
                disabled={saving}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] py-2.5 pl-10 pr-3.5 text-sm text-[#1C2421] focus:border-[#133A2E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#133A2E]/15"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-email" className="block text-sm font-medium text-[#2E3834]">
              Email Address <span className="text-xs font-normal text-[#6B7773]">(read-only)</span>
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8682]" />
              <input
                id="profile-email"
                type="email"
                readOnly
                value={user?.email || ''}
                className="w-full rounded-lg border border-[#E4E7E3] bg-[#F2F4F1] py-2.5 pl-10 pr-3.5 text-sm text-[#525D59] cursor-not-allowed"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-phone" className="block text-sm font-medium text-[#2E3834]">
              Phone Number
            </label>
            <div className="relative mt-1.5">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8682]" />
              <input
                id="profile-phone"
                type="tel"
                disabled={saving}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] py-2.5 pl-10 pr-3.5 text-sm text-[#1C2421] placeholder:text-[#8A9490] focus:border-[#133A2E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#133A2E]/15"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-role" className="block text-sm font-medium text-[#2E3834]">
              Account Role <span className="text-xs font-normal text-[#6B7773]">(read-only)</span>
            </label>
            <input
              id="profile-role"
              type="text"
              readOnly
              value={
                user?.role === 'owner'
                  ? 'Property Owner'
                  : user?.role === 'reviewer' || user?.role === 'admin'
                    ? 'Authorized Reviewer'
                    : 'Tenant'
              }
              className="mt-1.5 w-full rounded-lg border border-[#E4E7E3] bg-[#F2F4F1] px-3.5 py-2.5 text-sm text-[#525D59] cursor-not-allowed"
            />
          </div>

          <div className="pt-2">
            <Button type="submit" size="lg" disabled={saving}>
              {saving ? 'Saving Changes...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

