import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Heart, Loader2, ShieldCheck } from 'lucide-react';
import { getSupabaseClient } from '../lib/supabase';
import { authService, getDashboardRouteForRole } from '../services/auth.service';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authService.login(email, password);
      navigate(res.redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="hope-hero-bg flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#EBD5FF] bg-white p-8 shadow-hope">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl hope-gradient-btn">
            <Heart className="h-5 w-5 fill-white text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[#191322]">Welcome Back</h1>
            <p className="text-xs text-[#645A75]">Sign in to your HopeSphere account</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#191322]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-[#191322]">Password</label>
              <Link to="/forgot-password" className="text-xs font-semibold text-[#7629D9] hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl hope-gradient-btn py-3 text-sm font-bold text-white shadow-hope-glow disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign In
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#645A75]">
          New to HopeSphere?{' '}
          <Link to="/register" className="font-bold text-[#7629D9] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'NGO' ? 'NGO' : 'DONOR';

  const [role, setRole] = useState<'DONOR' | 'NGO'>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      await authService.register({ fullName, email, phone, password, role });
      setSuccess(
        'Registration successful! Please check your email inbox to verify your account before signing in.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="hope-hero-bg flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#EBD5FF] bg-white p-8 shadow-hope">
        <h1 className="text-2xl font-extrabold text-[#191322]">Join HopeSphere</h1>
        <p className="mt-1 text-xs text-[#645A75]">
          Register as a Donor or an NGO partner. Admin accounts are provisioned separately.
        </p>

        {/* Role Selector (DONOR / NGO only) */}
        <div className="mt-5 grid grid-cols-2 rounded-xl bg-[#F3E8FF]/70 p-1">
          <button
            type="button"
            onClick={() => setRole('DONOR')}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              role === 'DONOR' ? 'bg-white text-[#7629D9] shadow-sm' : 'text-[#645A75]'
            }`}
          >
            Donor
          </button>
          <button
            type="button"
            onClick={() => setRole('NGO')}
            className={`rounded-lg py-2 text-xs font-bold transition ${
              role === 'NGO' ? 'bg-white text-[#7629D9] shadow-sm' : 'text-[#645A75]'
            }`}
          >
            NGO Partner
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#191322]">
              {role === 'NGO' ? 'Representative Full Name' : 'Full Name'}
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Aarav Sharma"
              className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#191322]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#191322]">Phone (optional)</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#191322]">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars, 1 uppercase, 1 number"
              className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}
          {success && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl hope-gradient-btn py-3 text-sm font-bold text-white shadow-hope-glow disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Create {role === 'NGO' ? 'NGO' : 'Donor'} Account
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#645A75]">
          Already registered?{' '}
          <Link to="/login" className="font-bold text-[#7629D9] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    setError(null);
    try {
      await authService.forgotPassword(email);
      setMsg('Password reset link sent! Check your email inbox.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset link');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="hope-hero-bg flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#EBD5FF] bg-white p-8 shadow-hope">
        <h1 className="text-2xl font-extrabold text-[#191322]">Forgot Password</h1>
        <p className="mt-1 text-xs text-[#645A75]">
          Enter your email and we will send you a secure reset link.
        </p>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
          />
          {msg && <p className="text-xs font-semibold text-emerald-700">{msg}</p>}
          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl hope-gradient-btn py-3 text-sm font-bold text-white shadow-hope-glow"
          >
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await authService.resetPassword(password);
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="hope-hero-bg flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#EBD5FF] bg-white p-8 shadow-hope">
        <h1 className="text-2xl font-extrabold text-[#191322]">Set New Password</h1>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="New strong password"
            className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
          />
          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl hope-gradient-btn py-3 text-sm font-bold text-white shadow-hope-glow"
          >
            {loading ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const AuthCallbackPage: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        const supabase = getSupabaseClient();
        await supabase.auth.getSession();
        const profile = await authService.getCurrentProfile();
        if (profile) {
          navigate(getDashboardRouteForRole(profile.role), { replace: true });
        } else {
          navigate('/login', { replace: true });
        }
      } catch {
        navigate('/login', { replace: true });
      }
    })();
  }, [navigate]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
      <ShieldCheck className="h-10 w-10 text-[#7629D9]" />
      <p className="text-sm font-semibold text-[#645A75]">Completing verification...</p>
    </div>
  );
};
