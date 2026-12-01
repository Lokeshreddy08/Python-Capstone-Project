import { useState, useEffect, type FormEvent } from 'react';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { UserRole, type UserProfile } from '../types';

interface AuthPageProps {
  onAuthSuccess: (user: UserProfile, token: string) => void;
}

type AuthTab = 'login' | 'register' | 'claim-admin';

export function AuthPage({ onAuthSuccess }: AuthPageProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [hasAdmin, setHasAdmin] = useState(true);
  const [hasEnvAdminPasscode, setHasEnvAdminPasscode] = useState(false);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [role, setRole] = useState<UserRole>(UserRole.Donor);
  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');

  // Claim Admin fields
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminOrg, setAdminOrg] = useState('FoodBridge Operations');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ hasAdmin: boolean; hasEnvAdminPasscode: boolean }>('/api/auth/status')
      .then((res) => {
        setHasAdmin(res.hasAdmin);
        setHasEnvAdminPasscode(res.hasEnvAdminPasscode);
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: UserProfile; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      onAuthSuccess(data.user, data.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: UserProfile; token: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          organization_name: organizationName,
          phone,
          address,
        }),
      });
      onAuthSuccess(data.user, data.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await apiRequest<{ user: UserProfile; token: string }>('/api/auth/claim-admin', {
        method: 'POST',
        body: JSON.stringify({
          name: adminName,
          email: adminEmail,
          organization_name: adminOrg,
          phone: adminPhone,
          password: adminPassword,
        }),
      });
      onAuthSuccess(data.user, data.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const showAdminSetup = !hasAdmin && !hasEnvAdminPasscode;

  return (
    <div className="max-w-xl mx-auto px-6 py-12">
      <div className="mb-8 text-center">
        <h1 className="font-display text-3xl font-bold text-[#0F2419] tracking-tight mb-2">
          {tab === 'login'
            ? 'Sign in to your account'
            : tab === 'register'
              ? 'Create a community account'
              : 'Initialize Platform Admin'}
        </h1>
        <p className="text-sm text-[#3B5246]">
          Access your Food Donor, NGO, Volunteer, or Administration dashboard.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="flex items-center gap-1 p-1 bg-emerald-950/5 rounded-lg mb-6">
        <button
          type="button"
          onClick={() => {
            setError('');
            setTab('login');
          }}
          className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'login' ? 'bg-white text-[#0F2419] shadow-sm' : 'text-[#3B5246] hover:text-[#0F2419]'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setError('');
            setTab('register');
          }}
          className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'register' ? 'bg-white text-[#0F2419] shadow-sm' : 'text-[#3B5246] hover:text-[#0F2419]'
          }`}
        >
          Register
        </button>
        {showAdminSetup && (
          <button
            type="button"
            onClick={() => {
              setError('');
              setTab('claim-admin');
            }}
            className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer ${
              tab === 'claim-admin' ? 'bg-white text-[#0F2419] shadow-sm' : 'text-[#3B5246] hover:text-[#0F2419]'
            }`}
          >
            Admin Setup
          </button>
        )}
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-700/20 text-red-900 text-sm flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'login' && (
        <form
          onSubmit={handleLogin}
          className="bg-white border border-emerald-950/10 rounded-xl p-6 sm:p-8 space-y-5"
        >
          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="you@organization.org"
              className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>

          {showAdminSetup && (
            <p className="text-xs text-[#3B5246] pt-2 border-t border-emerald-950/10 text-center">
              First time setting up this platform? Switch to the{' '}
              <button
                type="button"
                onClick={() => setTab('claim-admin')}
                className="font-semibold text-emerald-800 underline cursor-pointer"
              >
                Admin Setup
              </button>{' '}
              tab to claim administrator access.
            </p>
          )}
        </form>
      )}

      {tab === 'register' && (
        <form
          onSubmit={handleRegister}
          className="bg-white border border-emerald-950/10 rounded-xl p-6 sm:p-8 space-y-5"
        >
          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-2">
              Select Your Role
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: UserRole.Donor, label: 'Food Donor' },
                { value: UserRole.NGO, label: 'NGO / Shelter' },
                { value: UserRole.Volunteer, label: 'Volunteer' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRole(opt.value)}
                  className={`py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    role === opt.value
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-[#F8FAF9] text-[#3B5246] border-emerald-950/15 hover:text-[#0F2419]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                {role === UserRole.Donor
                  ? 'Restaurant / Organization Name'
                  : role === UserRole.NGO
                    ? 'NGO / Charity Name'
                    : 'Volunteer Group (Optional)'}
              </label>
              <input
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder={role === UserRole.Volunteer ? 'Independent Courier' : 'Organization name'}
                className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.org"
                className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                required
                minLength={6}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 012-3456"
                className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              {role === UserRole.Donor
                ? 'Default Pickup Address'
                : role === UserRole.NGO
                  ? 'NGO Delivery Address'
                  : 'Operating Neighborhood / Address'}
            </label>
            <input
              type="text"
              required
              minLength={4}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street address, city"
              className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Password (minimum 6 characters)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a secure password"
              className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {submitting ? 'Creating Account...' : 'Create Account & Continue'}
          </button>
        </form>
      )}

      {tab === 'claim-admin' && showAdminSetup && (
        <form
          onSubmit={handleClaimAdmin}
          className="bg-white border border-emerald-950/10 rounded-xl p-6 sm:p-8 space-y-5"
        >
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-700/20 text-xs text-emerald-900 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>
              One-time bootstrap: Claim the primary Admin account for this Food Donation and Redistribution instance. Once claimed, this setup form locks automatically.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                Admin Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="Administrator name"
                className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@foodbridge.org"
                className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                Organization Name
              </label>
              <input
                type="text"
                value={adminOrg}
                onChange={(e) => setAdminOrg(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                Contact Phone (Optional)
              </label>
              <input
                type="tel"
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                placeholder="+1 (555) 000-0000"
                className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
              Admin Password (minimum 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="Choose a strong admin password"
              className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {submitting ? 'Claiming Admin Access...' : 'Claim Admin Account'}
          </button>
        </form>
      )}
    </div>
  );
}
