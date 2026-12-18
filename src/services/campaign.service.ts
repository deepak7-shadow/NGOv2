import { getSupabaseClient, STORAGE_BUCKETS, validateUploadFile } from '../lib/supabase';
import { campaignSchema } from '../lib/validation';
import type { Campaign, CampaignCategory, CampaignStatus } from '../types/database';

export const campaignService = {
  async listPublicCampaigns(filters?: {
    category?: CampaignCategory;
    search?: string;
    ngoId?: string;
  }): Promise<Campaign[]> {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('campaigns')
      .select('*, ngos(id, organization_name, city, state, logo_url, verification_status)')
      .in('status', ['Active', 'Completed'])
      .order('created_at', { ascending: false });

    if (filters?.category) query = query.eq('category', filters.category);
    if (filters?.ngoId) query = query.eq('ngo_id', filters.ngoId);
    if (filters?.search) query = query.ilike('title', `%${filters.search}%`);

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as Campaign[];
  },

  async listNgoCampaigns(ngoId: string): Promise<Campaign[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('campaigns')
      .select('*')
      .eq('ngo_id', ngoId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as Campaign[];
  },

  async getCampaignById(campaignId: string): Promise<Campaign> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('campaigns')
      .select('*, ngos(id, organization_name, city, state, logo_url, verification_status)')
      .eq('id', campaignId)
      .single();

    if (error) throw error;
    return data as Campaign;
  },

  async createCampaign(input: {
    ngo_id: string;
    title: string;
    description: string;
    category: CampaignCategory;
    target_amount: number;
    start_date: string;
    end_date: string;
    status?: Extract<CampaignStatus, 'Draft' | 'Pending Review' | 'Active'>;
    image_url?: string | null;
  }): Promise<Campaign> {
    const parsed = campaignSchema.parse(input);
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from('campaigns')
      .insert({
        ...parsed,
        image_url: input.image_url ?? null,
        amount_raised: 0,
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as Campaign;
  },

  async updateCampaign(
    campaignId: string,
    updates: Partial<
      Pick<Campaign, 'title' | 'description' | 'category' | 'target_amount' | 'start_date' | 'end_date' | 'status' | 'image_url'>
    >
  ): Promise<Campaign> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('campaigns')
      .update(updates)
      .eq('id', campaignId)
      .select('*')
      .single();

    if (error) throw error;
    return data as Campaign;
  },

  async deleteDraftCampaign(campaignId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('campaigns')
      .delete()
      .eq('id', campaignId)
      .eq('status', 'Draft');

    if (error) throw error;
  },

  async uploadCampaignImage(ngoId: string, file: File): Promise<string> {
    validateUploadFile(file, ['image/jpeg', 'image/png', 'image/webp'], 5 * 1024 * 1024);
    const supabase = getSupabaseClient();
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `${ngoId}/campaign-${Date.now()}.${ext}`;

    const { error } = await supabase.storage
      .from(STORAGE_BUCKETS.CAMPAIGN_IMAGES)
      .upload(path, file, { upsert: true });

    if (error) throw error;

    const { data: urlData } = supabase.storage
      .from(STORAGE_BUCKETS.CAMPAIGN_IMAGES)
      .getPublicUrl(path);

    return urlData.publicUrl;
  },
};
