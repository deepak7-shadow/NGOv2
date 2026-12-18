import { createClient, SupabaseClient, User } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export interface AuthContext {
  user: User;
  profile: {
    id: string;
    role: 'DONOR' | 'NGO' | 'ADMIN';
    is_active: boolean;
    full_name: string;
    email: string;
  };
  userClient: SupabaseClient;
  adminClient: SupabaseClient;
}

export function createAdminClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireAuth(req: Request): Promise<AuthContext> {
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !anonKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_ANON_KEY');
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Response(JSON.stringify({ error: 'Missing or invalid Authorization header' }), { status: 401 });
  }

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    throw new Response(JSON.stringify({ error: 'Unauthorized: invalid or expired session' }), { status: 401 });
  }

  const adminClient = createAdminClient();
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('id, role, is_active, full_name, email')
    .eq('id', userData.user.id)
    .single();

  if (profileError || !profile) {
    throw new Response(JSON.stringify({ error: 'User profile not found' }), { status: 403 });
  }

  if (!profile.is_active) {
    throw new Response(JSON.stringify({ error: 'Account is suspended' }), { status: 403 });
  }

  return {
    user: userData.user,
    profile,
    userClient,
    adminClient,
  };
}

export async function requireAdmin(req: Request): Promise<AuthContext> {
  const ctx = await requireAuth(req);
  if (ctx.profile.role !== 'ADMIN') {
    throw new Response(JSON.stringify({ error: 'Forbidden: Admin privileges required' }), { status: 403 });
  }
  return ctx;
}
