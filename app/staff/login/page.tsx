'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Lock, Mail, ArrowRight, Fingerprint } from 'lucide-react';
import Image from 'next/image';
import { isNativeShell } from '@/lib/native-file';
import {
  checkBiometricAvailability,
  authenticateBiometric,
  getStoredDeviceToken,
  hasStoredDeviceToken,
  storeDeviceToken,
  clearDeviceToken,
  type BiometricAvailability,
} from '@/lib/biometric';

export default function StaffLogin() {
  const [loading, setLoading] = useState(false);
  const [biometric, setBiometric] = useState<BiometricAvailability | null>(null);
  const [hasEnrolled, setHasEnrolled] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Discover biometric support only inside the app shell, so the web login is
  // untouched even though it shares this page.
  useEffect(() => {
    if (!isNativeShell()) return;
    let cancelled = false;
    (async () => {
      const [availability, enrolled] = await Promise.all([
        checkBiometricAvailability(),
        hasStoredDeviceToken(),
      ]);
      if (cancelled) return;
      setBiometric(availability);
      setHasEnrolled(enrolled);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Fingerprint path: unlock the stored device token, then trade it for a session.
  const handleBiometricLogin = async () => {
    setBioLoading(true);
    try {
      const confirmed = await authenticateBiometric('Sign in to Kapilla');
      if (!confirmed) return;

      const token = await getStoredDeviceToken();
      if (!token) {
        setHasEnrolled(false);
        alert('No saved sign-in on this device. Please sign in with your password.');
        return;
      }

      const res = await fetch('/api/auth/device-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
        credentials: 'include',
      });

      if (res.ok) {
        const userData = await res.json();
        localStorage.setItem('kapilla_user', JSON.stringify(userData));
        window.location.href = '/staff/dashboard';
        return;
      }

      // Token rejected — forget it so the button doesn't linger, and fall back
      // to the password form.
      await clearDeviceToken();
      setHasEnrolled(false);
      const data = await res.json().catch(() => ({}));
      alert(data.error || 'Biometric sign-in failed. Please sign in with your password.');
    } catch (error) {
      console.error(error);
      alert('Biometric sign-in failed. Please sign in with your password.');
    } finally {
      setBioLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const email = emailRef.current?.value || '';
    const password = passwordRef.current?.value || '';

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        credentials: 'include', // Important: include cookies
      });

      if (res.ok) {
        const userData = await res.json();

        // Offer fingerprint sign-in next time if the user asked for it.
        if (rememberDevice && biometric?.available) {
          try {
            const enrollRes = await fetch('/api/auth/device', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ label: 'Android device' }),
              credentials: 'include',
            });
            if (enrollRes.ok) {
              const { token } = await enrollRes.json();
              if (token) await storeDeviceToken(token);
            }
          } catch (enrollError) {
            console.error('Device enrolment failed', enrollError);
          }
        }

        // Store user in localStorage so the portal layout can read it immediately
        localStorage.setItem('kapilla_user', JSON.stringify(userData));
        window.location.href = '/staff/dashboard';
      } else {
        const data = await res.json();
        alert(data.error || 'Login failed');
        setLoading(false);
      }
    } catch (error) {
      console.error(error);
      alert('Network error during login');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      {/* Background Image - Full Screen */}
      <Image
        src="/background.jpg"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover opacity-10"
      />
      <div className="absolute inset-0 bg-white/40" />

      {/* Content */}
      <div className="relative z-10 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <Image
            src="/logo.png"
            alt="Kapilla Logo"
            width={96}
            height={96}
            className="w-40 h-40 object-contain"
            priority
          />
        </div>
        <h1 className="mt-8 text-center text-3xl font-bold text-navy-900 tracking-tight">
          Staff Portal
        </h1>
      </div>

      <div className="relative z-10 mt-10 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="glass-strong py-10 px-6 rounded-2xl sm:px-10">
          {/* Biometric shortcut — only shown once this device has been enrolled. */}
          {biometric?.available && hasEnrolled && (
            <div className="mb-6">
              <button
                type="button"
                onClick={handleBiometricLogin}
                disabled={bioLoading || loading}
                className="w-full flex justify-center items-center py-3.5 px-6 rounded-md text-base font-semibold text-navy-900 bg-white border border-navy-200 hover:bg-navy-50 disabled:opacity-60 transition-colors"
              >
                <Fingerprint className="mr-3 h-5 w-5" />
                {bioLoading ? 'Verifying...' : `Sign in with ${biometric.label}`}
              </button>
              <div className="mt-6 flex items-center gap-4">
                <div className="h-px flex-1 bg-navy-200/60" />
                <span className="text-xs font-medium text-charcoal-muted uppercase tracking-wide">
                  or
                </span>
                <div className="h-px flex-1 bg-navy-200/60" />
              </div>
            </div>
          )}

          <form className="space-y-6" onSubmit={handleLogin}>
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-navy-900">
                Email address
              </label>
              <div className="mt-2 relative rounded-md">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Mail className="h-5 w-5 text-charcoal-muted" />
                </div>
                <input
                  ref={emailRef}
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  defaultValue=""
                  className="glass-input block w-full pl-12 text-base rounded-md py-3.5 text-charcoal placeholder:text-charcoal-muted focus:border-navy-500 focus:outline-none"
                  placeholder="staff@kapillagroup.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-navy-900">
                Password
              </label>
              <div className="mt-2 relative rounded-md">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Lock className="h-5 w-5 text-charcoal-muted" />
                </div>
                <input
                  ref={passwordRef}
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  defaultValue=""
                  className="glass-input block w-full pl-12 text-base rounded-md py-3.5 text-charcoal placeholder:text-charcoal-muted focus:border-navy-500 focus:outline-none"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {/* Offer enrolment the first time, inside the app shell only. */}
            {biometric?.available && !hasEnrolled && (
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberDevice}
                  onChange={(e) => setRememberDevice(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-navy-300 text-navy-700 focus:ring-navy-500"
                />
                <span className="text-sm text-charcoal">
                  Enable {biometric.label} sign-in on this device
                </span>
              </label>
            )}

            <div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center py-3.5 px-6 rounded-md text-base font-semibold text-navy-900 bg-accent hover:bg-accent-dark disabled:opacity-60 transition-colors"
              >
                {loading ? 'Signing in...' : 'Sign in'}
                {!loading && <ArrowRight className="ml-3 h-5 w-5" />}
              </button>
            </div>
          </form>
        </div>
        <div className="mt-8 text-center text-[10px] font-mono text-navy-500 font-bold tracking-widest">
          DEVELOPED BY KAISI
        </div>
      </div>
    </div>
  );
}
