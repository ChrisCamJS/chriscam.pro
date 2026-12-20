// src/pages/AuthPage.jsx
import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Mail, Lock, User, ArrowRight, Loader2, Code2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const REMEMBER_EMAIL_KEY = 'chriscam_remembered_email';

export default function AuthPage() {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return true;
    }
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { login, register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/account';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // ignore storage errors
      }

      const user =
        mode === 'login'
          ? await login(email, password, rememberMe)
          : await register(name, email, password, rememberMe);

      addToast(
        mode === 'login' ? `Welcome back, ${user.name}!` : 'Account created! Complete your branding profile.',
        'success'
      );
      if (user.role === 'admin' && !location.state?.from) {
        navigate('/admin', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-12 sm:py-16 px-4 sm:px-6 bg-body grow flex items-center justify-center">
      <div className="w-full max-w-md md:max-w-sm bg-surface rounded-2xl shadow-lg border border-border overflow-hidden">
        <div className="p-6 pb-5 text-center border-b border-border bg-slate-50/70">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-blue-50 text-primary mb-3">
            <Code2 className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-text-main">
            {mode === 'login' ? 'Welcome Back' : 'Create Your Account'}
          </h1>
          <p className="text-sm text-text-muted mt-1">
            {mode === 'login'
              ? 'Sign in to manage your branding profile, preview your site, or checkout.'
              : 'Set up your business profile, upload brand assets, and order your site.'}
          </p>
        </div>

        {/* Tab switcher */}
        <div className="grid grid-cols-2 border-b border-border bg-white">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-3 text-sm font-semibold transition-colors ${
              mode === 'login'
                ? 'text-primary border-b-2 border-primary bg-blue-50/40'
                : 'text-text-muted hover:text-text-main'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`py-3 text-sm font-semibold transition-colors ${
              mode === 'register'
                ? 'text-primary border-b-2 border-primary bg-blue-50/40'
                : 'text-text-muted hover:text-text-main'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          {mode === 'register' && (
            <div>
              <label className="block text-sm font-medium text-text-main mb-1.5">Full Name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jane Doe"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-text-main mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-text-main mb-1.5">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="password"
                name="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : '••••••••'}
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-border bg-white focus:ring-2 focus:ring-primary outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
            />
            <span className="text-sm text-text-muted">Remember me on this device</span>
          </label>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-primary text-white font-bold flex items-center justify-center gap-2 hover:bg-primary-hover transition-colors disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                {mode === 'login' ? 'Sign In' : 'Create Account'}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <p className="text-center text-xs text-text-muted pt-2">
            <Link to="/" className="hover:text-primary transition-colors">
              ← Back to ChrisCam.pro
            </Link>
          </p>
        </form>
      </div>
    </section>
  );
}
