import { useCallback, useEffect, useState } from 'react';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import { authService, getDashboardRouteForRole } from '../services/auth.service';
import type { Profile } from '../types/database';

export function useAuth() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshProfile = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const current = await authService.getCurrentProfile();
      setProfile(current);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile');
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    void refreshProfile();
    const supabase = getSupabaseClient();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setProfile(null);
        setLoading(false);
      } else {
        void refreshProfile();
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [refreshProfile]);

  return {
    profile,
    role: profile?.role ?? null,
    isAuthenticated: Boolean(profile),
    dashboardRoute: profile ? getDashboardRouteForRole(profile.role) : '/login',
    loading,
    error,
    refreshProfile,
    logout: authService.logout,
  };
}
