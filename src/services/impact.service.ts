import { getSupabaseClient, STORAGE_BUCKETS, validateUploadFile } from '../lib/supabase';
import { impactReportSchema } from '../lib/validation';
import type { ImpactReport } from '../types/database';

export const impactService = {
  async listCampaignImpactReports(campaignId: string): Promise<ImpactReport[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('impact_reports')
      .select('*, ngos(id, organization_name, logo_url), campaigns(id, title)')
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as ImpactReport[];
  },

  async listNgoImpactReports(ngoId: string): Promise<ImpactReport[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('impact_reports')
      .select('*, campaigns(id, title)')
      .eq('ngo_id', ngoId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as ImpactReport[];
  },

  async publishImpactReport(input: {
    ngo_id: string;
    campaign_id: string;
    title: string;
    description: string;
    distribution_details?: string;
    amount_utilized: number;
    image_url?: string | null;
  }): Promise<ImpactReport> {
    const parsed = impactReportSchema.parse(input);
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from('impact_reports')
      .insert({
        ...parsed,
        image_url: input.image_url ?? null,
        verification_badge: 'NGO Reported',
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as ImpactReport;
  },

  async uploadImpactImage(ngoId: string, file: File): Promise<string> {
    validateUploadFile(file, ['image/jpeg', 'image/png', 'image/webp'], 5 * 1024 * 1024);
    const supabase = getSupabaseClient();
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `${ngoId}/impact-${Date.now()}.${ext}`;

    const { error } = await supabase.storage
      .from(STORAGE_BUCKETS.IMPACT_REPORT_IMAGES)
      .upload(path, file, { upsert: true });

    if (error) throw error;

    const { data: urlData } = supabase.storage
      .from(STORAGE_BUCKETS.IMPACT_REPORT_IMAGES)
      .getPublicUrl(path);

    return urlData.publicUrl;
  },
};
