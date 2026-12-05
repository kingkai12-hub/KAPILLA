'use client';

import React, { useState, useEffect } from 'react';
import { User, Mail, Camera, Save, Lock, Fingerprint } from 'lucide-react';
import { useRouter } from 'next/navigation';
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

type StaffProfile = {
  id: string;
  name?: string;
  email?: string;
  workId?: string;
  phoneNumber?: string;
  image?: string;
  [key: string]: unknown;
};

export default function ProfilePage() {
  const [user, setUser] = useState<StaffProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const router = useRouter();

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [workId, setWorkId] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [image, setImage] = useState(''); // Base64 string

  // Biometric sign-in (Android app only)
  const [bioAvailable, setBioAvailable] = useState<BiometricAvailability | null>(null);
  const [bioEnrolled, setBioEnrolled] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioMessage, setBioMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    const storedUser = localStorage.getItem('kapilla_user');
    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);
        setName(parsedUser.name || '');
        setEmail(parsedUser.email || '');
        setWorkId(parsedUser.workId || '');
        setPhoneNumber(parsedUser.phoneNumber || '');
        setImage(parsedUser.image || '');
      } catch (error) {
        console.error('Failed to parse user data:', error);
        localStorage.removeItem('kapilla_user');
        router.push('/staff/login');
      }
    } else {
      router.push('/staff/login');
    }
  }, [router]);

  // Only the Android shell can do biometrics; the web profile stays unchanged.
  useEffect(() => {
    if (!isNativeShell()) return;
    let cancelled = false;
    (async () => {
      const [availability, enrolled] = await Promise.all([
        checkBiometricAvailability(),
        hasStoredDeviceToken(),
      ]);
      if (cancelled) return;
      setBioAvailable(availability);
      setBioEnrolled(enrolled);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const enableBiometric = async () => {
    setBioBusy(true);
    setBioMessage(null);
    try {
      const confirmed = await authenticateBiometric('Enable biometric sign-in');
      if (!confirmed) return;

      const res = await fetch('/api/auth/device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: 'Android device' }),
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Could not enable biometric sign-in');
      const { token } = await res.json();
      if (!token) throw new Error('Could not enable biometric sign-in');

      await storeDeviceToken(token);
      setBioEnrolled(true);
      setBioMessage({ type: 'success', text: 'Biometric sign-in enabled on this device.' });
    } catch (error) {
      setBioMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not enable biometric sign-in',
      });
    } finally {
      setBioBusy(false);
    }
  };

  const disableBiometric = async () => {
    setBioBusy(true);
    setBioMessage(null);
    try {
      const token = await getStoredDeviceToken();
      await fetch('/api/auth/device', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token || '' }),
        credentials: 'include',
      });
      await clearDeviceToken();
      setBioEnrolled(false);
      setBioMessage({ type: 'success', text: 'Biometric sign-in disabled.' });
    } catch (error) {
      setBioMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not disable biometric sign-in',
      });
    } finally {
      setBioBusy(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 500000) {
        // Limit to 500KB for base64
        setMessage({ type: 'error', text: 'Image too large. Max 500KB.' });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setLoading(true);
    setMessage(null);

    try {
      const res = await fetch('/api/staff/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: user.id,
          name,
          email,
          password: password || undefined, // Only send if changed
          image,
          workId,
          phoneNumber,
        }),
      });

      if (res.ok) {
        const updatedUser = await res.json();
        // Update local storage
        localStorage.setItem('kapilla_user', JSON.stringify({ ...user, ...updatedUser }));
        setUser({ ...user, ...updatedUser });
        setMessage({ type: 'success', text: 'Profile updated successfully!' });
        setPassword(''); // Clear password field
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update profile');
      }
    } catch (error) {
      setMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to update profile',
      });
    } finally {
      setLoading(false);
    }
  };

  if (!user) return <div>Loading...</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">My Profile</h1>
        <p className="text-slate-500 dark:text-slate-400 mt-1">
          Manage your account details and preferences.
        </p>
      </div>

      <div className="glass rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-8">
          <form onSubmit={handleUpdate} className="space-y-6">
            {/* Profile Image */}
            <div className="flex flex-col items-center gap-4 mb-8">
              <div className="relative group">
                <div className="w-32 h-32 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-700 border-4 border-white dark:border-slate-600 shadow-lg">
                  {image ? (
                    <img src={image} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <User className="w-16 h-16" />
                    </div>
                  )}
                </div>
                <label className="absolute bottom-0 right-0 p-2 bg-blue-600 rounded-full text-white cursor-pointer shadow-lg hover:bg-blue-700 transition-colors">
                  <Camera className="w-5 h-5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageUpload}
                  />
                </label>
              </div>
              <p className="text-sm text-slate-500">Click camera icon to upload</p>
            </div>

            {message && (
              <div
                className={`p-4 rounded-lg text-sm font-medium ${
                  message.type === 'success'
                    ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                    : 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400'
                }`}
              >
                {message.text}
              </div>
            )}

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) =>
                      setName(e.target.value.replace(/\b\w/g, (c) => c.toUpperCase()))
                    }
                    className="w-full pl-10 pr-4 py-3 rounded-xl glass-input text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    placeholder="John Doe"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Work ID
                </label>
                <div className="relative">
                  <div className="absolute left-3 top-2.5 h-5 w-5 text-slate-400 flex items-center justify-center font-bold text-xs border border-slate-400 rounded">
                    ID
                  </div>
                  <input
                    type="text"
                    value={workId}
                    onChange={(e) =>
                      setWorkId(e.target.value.replace(/\b\w/g, (c) => c.toUpperCase()))
                    }
                    className="w-full pl-10 pr-4 py-3 rounded-xl glass-input text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    placeholder="EMP-001"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Phone Number
                </label>
                <div className="relative">
                  <div className="absolute left-3 top-2.5 h-5 w-5 text-slate-400 flex items-center justify-center font-bold text-xs">
                    📞
                  </div>
                  <input
                    type="text"
                    value={phoneNumber}
                    onChange={(e) =>
                      setPhoneNumber(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))
                    }
                    className="w-full pl-10 pr-4 py-3 rounded-xl glass-input text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    placeholder="0xxxxxxxxx"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-xl glass-input text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    placeholder="john@example.com"
                    disabled // Email usually shouldn't be changed easily by user
                  />
                </div>
              </div>

              <div className="space-y-2 md:col-span-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  New Password (Optional)
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-xl glass-input text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    placeholder="Leave blank to keep current password"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 focus:ring-4 focus:ring-blue-500/20 disabled:opacity-50 transition-all"
              >
                {loading ? (
                  <>Saving...</>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {bioAvailable?.available && (
        <div className="glass rounded-2xl overflow-hidden">
          <div className="p-5 sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400">
                <Fingerprint className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Biometric sign-in
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Sign in with {bioAvailable.label} instead of typing your password each time. Your
                  password is never stored on this device.
                </p>

                {bioMessage && (
                  <div
                    className={`mt-3 p-3 rounded-lg text-sm font-medium ${
                      bioMessage.type === 'success'
                        ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400'
                        : 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400'
                    }`}
                  >
                    {bioMessage.text}
                  </div>
                )}

                <div className="mt-4">
                  {bioEnrolled ? (
                    <button
                      type="button"
                      onClick={disableBiometric}
                      disabled={bioBusy}
                      className="flex items-center gap-2 px-5 py-2.5 bg-white border border-slate-300 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 disabled:opacity-50 transition-all dark:bg-slate-800 dark:border-slate-600 dark:text-slate-200"
                    >
                      {bioBusy ? 'Please wait...' : 'Turn off biometric sign-in'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={enableBiometric}
                      disabled={bioBusy}
                      className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-all"
                    >
                      <Fingerprint className="w-4 h-4" />
                      {bioBusy ? 'Please wait...' : 'Enable biometric sign-in'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
