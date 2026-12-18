import { createClient, SupabaseClient } from '@supabase/supabase-js';

function getEnvVar(name: string): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const fromVite = metaEnv?.[name];
  const fromProcess = typeof process !== 'undefined' ? process.env[name] : undefined;
  return fromVite || fromProcess || '';
}

const supabaseUrl = getEnvVar('VITE_SUPABASE_URL');
const supabaseAnonKey = getEnvVar('VITE_SUPABASE_ANON_KEY');

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (cachedClient) return cachedClient;
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Configure them in your .env file.'
    );
  }
  cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}

export const STORAGE_BUCKETS = {
  NGO_DOCUMENTS: 'ngo-documents',
  CAMPAIGN_IMAGES: 'campaign-images',
  NGO_LOGOS: 'ngo-logos',
  IMPACT_REPORT_IMAGES: 'impact-report-images',
  USER_AVATARS: 'user-avatars',
} as const;

export function validateUploadFile(
  file: File,
  allowedMimeTypes: string[],
  maxBytes: number
): void {
  if (!allowedMimeTypes.includes(file.type)) {
    throw new Error(`Unsupported file type: ${file.type}. Allowed: ${allowedMimeTypes.join(', ')}`);
  }
  if (file.size > maxBytes) {
    const maxMb = (maxBytes / (1024 * 1024)).toFixed(1);
    throw new Error(`File size exceeds maximum limit of ${maxMb} MB`);
  }
}
