import { getSupabaseClient, STORAGE_BUCKETS, validateUploadFile } from '../lib/supabase';
import { loginSchema, registerSchema } from '../lib/validation';
import type { Profile, UserRole } from '../types/database';

export interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  role?: 'DONOR' | 'NGO';
}

export function getDashboardRouteForRole(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return '/admin/dashboard';
    case 'NGO':
      return '/ngo/dashboard';
    case 'DONOR':
    default:
      return '/donor/dashboard';
  }
}

export const authService = {
  async register(input: RegisterInput) {
    const parsed = registerSchema.parse(input);
    const supabase = getSupabaseClient();

    const { data, error } = await supabase.auth.signUp({
      email: parsed.email,
      password: parsed.password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          full_name: parsed.fullName,
          phone: parsed.phone || null,
          // Never allow ADMIN registration from client
          requested_role: parsed.role === 'NGO' ? 'NGO' : 'DONOR',
        },
      },
    });

    if (error) throw error;
    return data;
  },

  async login(email: string, password: string) {
    const parsed = loginSchema.parse({ email, password });
    const supabase = getSupabaseClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.email,
      password: parsed.password,
    });

    if (error) throw error;

    const profile = await this.getCurrentProfile();
    if (profile && !profile.is_active) {
      await supabase.auth.signOut();
      throw new Error('Your account has been suspended. Please contact support.');
    }

    return {
      session: data.session,
      user: data.user,
      profile,
      redirectTo: getDashboardRouteForRole(profile?.role ?? 'DONOR'),
    };
  },

  async logout() {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  async forgotPassword(email: string) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });
    if (error) throw error;
  },

  async resetPassword(newPassword: string) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    return data;
  },

  async resendVerificationEmail(email: string) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
    });
    if (error) throw error;
  },

  async getSession() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session;
  },

  async getCurrentProfile(): Promise<Profile | null> {
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userRes.user.id)
      .single();

    if (error) throw error;
    return data as Profile;
  },

  async updateProfile(updates: Partial<Pick<Profile, 'full_name' | 'phone' | 'address' | 'avatar_url'>>) {
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userRes.user.id)
      .select('*')
      .single();

    if (error) throw error;
    return data as Profile;
  },

  async uploadAvatar(file: File): Promise<string> {
    validateUploadFile(file, ['image/jpeg', 'image/png', 'image/webp'], 2 * 1024 * 1024);
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const ext = file.name.split('.').pop() || 'png';
    const path = `${userRes.user.id}/avatar-${Date.now()}.${ext}`;

    const { error } = await supabase.storage
      .from(STORAGE_BUCKETS.USER_AVATARS)
      .upload(path, file, { upsert: true });

    if (error) throw error;

    const { data: urlData } = supabase.storage
      .from(STORAGE_BUCKETS.USER_AVATARS)
      .getPublicUrl(path);

    await this.updateProfile({ avatar_url: urlData.publicUrl });
    return urlData.publicUrl;
  },
};
