import { Lock, Stethoscope, UserRound, X } from 'lucide-react';
import { useState } from 'react';
import {
  formatAuthFriendlyError,
  signInWithEmailRole,
  signInWithGoogleRole,
  signUpWithEmailRole,
} from '../lib/clinicService';
import type { UserRole } from '../types/clinic';

interface AuthModalProps {
  initialRole: UserRole;
  initialMode?: 'signin' | 'signup';
  contextMessage?: string | null;
  onClose: () => void;
  onAuthSuccess: (role: UserRole) => void;
}

export function AuthModal({
  initialRole,
  initialMode = 'signin',
  contextMessage,
  onClose,
  onAuthSuccess,
}: AuthModalProps) {
  const [portalRole, setPortalRole] = useState<UserRole>(initialRole);
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'signup') {
        await signUpWithEmailRole({
          role: portalRole,
          name: fullName,
          email,
          password,
        });
      } else {
        await signInWithEmailRole({
          expectedRole: portalRole,
          email,
          password,
        });
      }
      onAuthSuccess(portalRole);
    } catch (err) {
      setError(formatAuthFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogleRole(portalRole);
      onAuthSuccess(portalRole);
    } catch (err) {
      setError(formatAuthFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const isPatient = portalRole === 'patient';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 sm:p-8 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-semibold text-slate-900">
              {isPatient ? 'Patient Portal Access' : 'Clinic Staff Access'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {isPatient
                ? 'Sign in or create a patient account to book slots and manage appointments.'
                : 'Sign in or register a Clinic Reception account to manage doctors, slots, and payments.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Portal Role Switcher */}
        <div
          role="group"
          aria-label="Select account portal"
          className="mt-5 grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg"
        >
          <button
            type="button"
            onClick={() => {
              setPortalRole('patient');
              setError(null);
            }}
            aria-pressed={isPatient}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors ${
              isPatient
                ? 'bg-white text-teal-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Patient Portal</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPortalRole('staff');
              setError(null);
            }}
            aria-pressed={!isPatient}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors ${
              !isPatient
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clinic Console</span>
          </button>
        </div>

        {contextMessage && (
          <div className="mt-4 p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-950">
            {contextMessage}
          </div>
        )}

        {/* Mode Tabs: Sign In / Sign Up */}
        <div className="mt-5 flex border-b border-slate-200 text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`flex-1 pb-2.5 border-b-2 transition-colors ${
              mode === 'signin'
                ? 'border-teal-700 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {isPatient ? 'Patient Sign In' : 'Clinic Sign In'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`flex-1 pb-2.5 border-b-2 transition-colors ${
              mode === 'signup'
                ? 'border-teal-700 text-slate-900 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {isPatient ? 'Patient Sign Up' : 'Clinic Sign Up'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'signup' && (
            <div>
              <label
                htmlFor="auth-full-name"
                className="block text-xs font-medium text-slate-700"
              >
                {isPatient ? 'Patient Full Name' : 'Staff Full Name'}
              </label>
              <input
                id="auth-full-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={isPatient ? 'e.g., Jordan Rivera' : 'e.g., Priya Nair'}
                className="mt-1 w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-slate-700"
            >
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={isPatient ? 'patient@example.com' : 'reception@sereneclinic.org'}
              className="mt-1 w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-slate-700"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="mt-1 w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-900 leading-relaxed"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`w-full px-4 py-2.5 text-sm font-medium text-white rounded-lg transition-colors disabled:opacity-60 ${
              isPatient
                ? 'bg-teal-700 hover:bg-teal-800'
                : 'bg-slate-900 hover:bg-slate-800'
            }`}
          >
            {submitting
              ? 'Please wait...'
              : mode === 'signup'
              ? isPatient
                ? 'Create Patient Account'
                : 'Create Clinic Staff Account'
              : isPatient
              ? 'Sign In as Patient'
              : 'Sign In to Clinic Console'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-200 space-y-3">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting}
            className="w-full px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-60"
          >
            {isPatient
              ? 'Continue with Google (Patient)'
              : 'Continue with Google (Clinic Staff)'}
          </button>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Guest booking is disabled. Account role is enforced by Firestore.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
