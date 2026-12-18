import { getSupabaseClient } from '../lib/supabase';
import { complaintSchema } from '../lib/validation';
import type { Complaint, Review } from '../types/database';

export const engagementService = {
  async listNgoReviews(ngoId: string): Promise<Review[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('reviews')
      .select('*')
      .eq('ngo_id', ngoId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as Review[];
  },

  async submitReview(input: { ngo_id: string; rating: number; comment?: string }): Promise<Review> {
    if (input.rating < 1 || input.rating > 5) {
      throw new Error('Rating must be between 1 and 5');
    }
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('reviews')
      .upsert(
        {
          donor_id: userRes.user.id,
          ngo_id: input.ngo_id,
          rating: input.rating,
          comment: input.comment?.trim() || null,
        },
        { onConflict: 'donor_id,ngo_id' }
      )
      .select('*')
      .single();

    if (error) throw error;
    return data as Review;
  },

  async submitComplaint(input: {
    campaign_id?: string | null;
    subject: string;
    description: string;
  }): Promise<Complaint> {
    const parsed = complaintSchema.parse(input);
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('complaints')
      .insert({
        user_id: userRes.user.id,
        campaign_id: parsed.campaign_id ?? null,
        subject: parsed.subject,
        description: parsed.description,
        status: 'Open',
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as Complaint;
  },

  async listMyComplaints(): Promise<Complaint[]> {
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('complaints')
      .select('*')
      .eq('user_id', userRes.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as Complaint[];
  },
};
