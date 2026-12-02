import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { getDashboardPathForRole, useAuth } from '../context/AuthContext';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isAuthenticated && user && !submitting) {
      navigate(getDashboardPathForRole(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate, submitting]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await login({
        email: email.trim(),
        password,
      });
      const fallbackDashboard = getDashboardPathForRole(response.user.role);
      const fromPath = location.state?.from?.pathname;
      const target =
        fromPath && fromPath !== '/login' && fromPath !== '/register'
          ? fromPath
          : fallbackDashboard;
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-14 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#133A2E] text-[#E6D5B4] shadow-sm">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421]">
            Sign in to RentTrust
          </h1>
          <p className="mt-1.5 text-sm text-[#525D59]">
            Access your tenant or property owner workspace
          </p>
        </div>

        <Card className="mt-8 p-6 sm:p-8">
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-[#2E3834]">
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8682]" />
                <input
                  id="login-email"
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
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-sm font-medium text-[#2E3834]">
                  Password
                </label>
                <span className="text-xs text-[#6B7773]">Protected cookie session</span>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8682]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  disabled={submitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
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

            <Button type="submit" size="lg" className="w-full mt-2" disabled={submitting}>
              {submitting ? 'Signing In...' : 'Sign In'}
            </Button>
          </form>

          <div className="mt-6 border-t border-[#ECEFED] pt-5 text-center text-sm text-[#525D59]">
            New to RentTrust?{' '}
            <Link to="/register" className="font-semibold text-[#133A2E] hover:underline">
              Create an account
            </Link>
          </div>
        </Card>

        <div className="mt-6 text-center">
          <Badge tone="neutral">Protected HttpOnly Cookie Session</Badge>
        </div>
      </div>
    </div>
  );
}
