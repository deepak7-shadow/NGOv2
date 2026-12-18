import { getSupabaseClient, STORAGE_BUCKETS, validateUploadFile } from '../lib/supabase';
import { ngoProfileSchema } from '../lib/validation';
import type { Ngo, NgoDocument, NgoDocumentType } from '../types/database';

export const ngoService = {
  async listVerifiedNgos(filters?: { city?: string; search?: string }): Promise<Ngo[]> {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('ngos')
      .select('*')
      .eq('verification_status', 'Verified')
      .order('organization_name', { ascending: true });

    if (filters?.city) {
      query = query.ilike('city', `%${filters.city}%`);
    }
    if (filters?.search) {
      query = query.ilike('organization_name', `%${filters.search}%`);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as Ngo[];
  },

  async getNgoById(ngoId: string): Promise<Ngo> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ngos')
      .select('*')
      .eq('id', ngoId)
      .single();

    if (error) throw error;
    return data as Ngo;
  },

  async getMyNgo(): Promise<Ngo | null> {
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('ngos')
      .select('*')
      .eq('owner_id', userRes.user.id)
      .maybeSingle();

    if (error) throw error;
    return data as Ngo | null;
  },

  async createNgoProfile(input: Omit<Ngo, 'id' | 'owner_id' | 'verification_status' | 'rejection_reason' | 'verified_at' | 'verified_by' | 'created_at' | 'updated_at' | 'logo_url'>): Promise<Ngo> {
    const parsed = ngoProfileSchema.parse(input);
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('ngos')
      .insert({
        ...parsed,
        owner_id: userRes.user.id,
        verification_status: 'Pending',
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as Ngo;
  },

  async updateNgoProfile(ngoId: string, updates: Partial<Omit<Ngo, 'id' | 'owner_id' | 'verification_status' | 'verified_at' | 'verified_by' | 'rejection_reason'>>): Promise<Ngo> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ngos')
      .update(updates)
      .eq('id', ngoId)
      .select('*')
      .single();

    if (error) throw error;
    return data as Ngo;
  },

  async uploadLogo(ngoId: string, file: File): Promise<string> {
    validateUploadFile(file, ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'], 2 * 1024 * 1024);
    const supabase = getSupabaseClient();
    const ext = file.name.split('.').pop() || 'png';
    const path = `${ngoId}/logo-${Date.now()}.${ext}`;

    const { error } = await supabase.storage
      .from(STORAGE_BUCKETS.NGO_LOGOS)
      .upload(path, file, { upsert: true });

    if (error) throw error;

    const { data: urlData } = supabase.storage
      .from(STORAGE_BUCKETS.NGO_LOGOS)
      .getPublicUrl(path);

    await this.updateNgoProfile(ngoId, { logo_url: urlData.publicUrl });
    return urlData.publicUrl;
  },

  async uploadVerificationDocument(
    ngoId: string,
    documentType: NgoDocumentType,
    file: File
  ): Promise<NgoDocument> {
    validateUploadFile(
      file,
      ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
      10 * 1024 * 1024
    );

    const supabase = getSupabaseClient();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${ngoId}/${Date.now()}-${safeName}`;

    const { error: uploadErr } = await supabase.storage
      .from(STORAGE_BUCKETS.NGO_DOCUMENTS)
      .upload(storagePath, file, { upsert: false });

    if (uploadErr) throw uploadErr;

    const { data, error } = await supabase
      .from('ngo_documents')
      .insert({
        ngo_id: ngoId,
        document_type: documentType,
        storage_path: storagePath,
        verification_status: 'Pending',
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as NgoDocument;
  },

  async listDocuments(ngoId: string): Promise<NgoDocument[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ngo_documents')
      .select('*')
      .eq('ngo_id', ngoId)
      .order('uploaded_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as NgoDocument[];
  },

  async getSignedDocumentUrl(storagePath: string, expiresInSeconds = 300): Promise<string> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.NGO_DOCUMENTS)
      .createSignedUrl(storagePath, expiresInSeconds);

    if (error) throw error;
    return data.signedUrl;
  },
};
