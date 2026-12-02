import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext';

const ROLES = [
  {
    id: 'tenant',
    title: 'Tenant',
    subtitle: 'Find verified homes & apply directly',
    description:
      'Complete digital tenant onboarding, schedule visits, and connect directly with property owners.',
    icon: User,
  },
  {
    id: 'owner',
    title: 'Property Owner',
    subtitle: 'List properties & verify tenants',
    description:
      'Submit property evidence for verification, publish listings, and review verified tenant applications.',
    icon: Building2,
  },
];

function validatePassword(password) {
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(password)) return 'Password must include at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must include at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must include at least one number.';
  return '';
}

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'owner' ? 'owner' : 'tenant';

  const navigate = useNavigate();
  const { user, isAuthenticated, register } = useAuth();

  const [role, setRole] = useState(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (isAuthenticated && user && !submitting && !successMessage) {
      navigate(getDashboardPathForRole(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate, submitting, successMessage]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError('');
    setSuccessMessage('');

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!trimmedEmail) {
      setError('Please enter a valid email address.');
      return;
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await register({
        full_name: trimmedName,
        email: trimmedEmail,
        password,
        role,
      });
      setSuccessMessage('Account created! Redirecting to your dashboard...');
      const target = getDashboardPathForRole(response.user.role);
      setTimeout(() => navigate(target, { replace: true }), 500);
    } catch (err) {
      setError(err.message || 'Unable to create account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#133A2E] text-[#E6D5B4] shadow-sm">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
          Create Your RentTrust Account
        </h1>
        <p className="mt-1.5 text-sm text-[#525D59]">
          Select your role and create your account to begin onboarding
        </p>
      </div>

      <Card className="mt-8 p-6 sm:p-8">
        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="mb-6 flex items-start gap-2.5 rounded-xl border border-[#C8DBD2] bg-[#E7F0EC] p-3.5 text-sm text-[#133A2E]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {/* Role Selection */}
          <div>
            <span className="block text-sm font-semibold text-[#1C2421]">
              1. Choose Your Account Role
            </span>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {ROLES.map((item) => {
                const Icon = item.icon;
                const selected = role === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => setRole(item.id)}
                    className={`relative flex flex-col items-start rounded-xl border p-4 text-left transition-all duration-150 cursor-pointer disabled:opacity-60 ${
                      selected
                        ? 'border-[#133A2E] bg-[#E7F0EC]/55 ring-2 ring-[#133A2E]/15'
                        : 'border-[#DCE2DC] bg-[#FAF9F6] hover:border-[#B6C4BC]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                          selected ? 'bg-[#133A2E] text-[#E6D5B4]' : 'bg-[#EAECE9] text-[#454E4B]'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      {selected && <CheckCircle2 className="h-5 w-5 text-[#133A2E]" />}
                    </div>
                    <p className="mt-3 font-['Plus_Jakarta_Sans'] text-base font-semibold text-[#1C2421]">
                      {item.title}
                    </p>
                    <p className="text-xs font-medium text-[#236B62]">{item.subtitle}</p>
                    <p className="mt-2 text-xs leading-relaxed text-[#525D59]">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account Details */}
          <div>
            <span className="block text-sm font-semibold text-[#1C2421]">
              2. Account Details
            </span>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="reg-name" className="block text-sm font-medium text-[#2E3834]">
                  Full Name
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8682]" />
                  <input
                    id="reg-name"
                    type="text"
                    required
                    disabled={submitting}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full legal name"
                    className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] py-2.5 pl-10 pr-3.5 text-sm text-[#1C2421] placeholder:text-[#8A9490] focus:border-[#133A2E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#133A2E]/15"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="reg-email" className="block text-sm font-medium text-[#2E3834]">
                  Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8682]" />
                  <input
                    id="reg-email"
                    type="email"
                    required
                    disabled={submitting}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] py-2.5 pl-10 pr-3.5 text-sm text-[#1C2421] placeholder:text-[#8A9490] focus:border-[#133A2E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#133A2E]/15"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-sm font-medium text-[#2E3834]">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8682]" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    disabled={submitting}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="8+ chars, A-Z, a-z, 0-9"
                    className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] py-2.5 pl-10 pr-10 text-sm text-[#1C2421] placeholder:text-[#8A9490] focus:border-[#133A2E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#133A2E]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7773] hover:text-[#1C2421]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-sm font-medium text-[#2E3834]"
                >
                  Confirm Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8682]" />
                  <input
                    id="reg-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    disabled={submitting}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-[#D4DDD8] bg-[#FAF9F6] py-2.5 pl-10 pr-10 text-sm text-[#1C2421] placeholder:text-[#8A9490] focus:border-[#133A2E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#133A2E]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7773] hover:text-[#1C2421]"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs text-[#5D6965]">
              Password must be at least 8 characters and include uppercase, lowercase, and a number.
            </p>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting
              ? 'Creating Account...'
              : `Create ${role === 'owner' ? 'Property Owner' : 'Tenant'} Account`}
          </Button>
        </form>

        <div className="mt-6 border-t border-[#ECEFED] pt-5 text-center text-sm text-[#525D59]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#133A2E] hover:underline">
            Sign in
          </Link>
        </div>
      </Card>
    </div>
  );
}
