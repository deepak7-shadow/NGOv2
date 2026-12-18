import { getSupabaseClient } from '../lib/supabase';
import { itemDonationSchema } from '../lib/validation';
import type {
  DeliveryMethod,
  ItemCategory,
  ItemCondition,
  ItemDonation,
  ItemDonationStatus,
  ItemRequest,
} from '../types/database';

export const itemDonationService = {
  async listOpenItemRequests(campaignId?: string): Promise<ItemRequest[]> {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('item_requests')
      .select('*, campaigns(id, title, ngo_id)')
      .in('status', ['Open', 'Partially Fulfilled'])
      .order('created_at', { ascending: false });

    if (campaignId) {
      query = query.eq('campaign_id', campaignId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as ItemRequest[];
  },

  async createItemRequest(input: {
    campaign_id: string;
    item_name: string;
    item_category: ItemCategory;
    description?: string;
    required_quantity: number;
  }): Promise<ItemRequest> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('item_requests')
      .insert({
        ...input,
        received_quantity: 0,
        status: 'Open',
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as ItemRequest;
  },

  async submitItemDonation(input: {
    item_request_id: string;
    item_name: string;
    quantity: number;
    item_condition: ItemCondition;
    delivery_method: DeliveryMethod;
    notes?: string;
  }): Promise<ItemDonation> {
    const parsed = itemDonationSchema.parse(input);
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('item_donations')
      .insert({
        ...parsed,
        donor_id: userRes.user.id,
        status: 'Submitted',
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as ItemDonation;
  },

  async getMyItemDonations(): Promise<ItemDonation[]> {
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('item_donations')
      .select('*, item_requests(*, campaigns(id, title, ngo_id))')
      .eq('donor_id', userRes.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as ItemDonation[];
  },

  async getCampaignItemDonations(campaignId: string): Promise<ItemDonation[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('item_donations')
      .select('*, item_requests!inner(*)')
      .eq('item_requests.campaign_id', campaignId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as ItemDonation[];
  },

  async updateItemDonationStatus(params: {
    itemDonationId: string;
    newStatus: ItemDonationStatus;
    collectionScheduledAt?: string;
    notes?: string;
  }): Promise<ItemDonation> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<{ itemDonation: ItemDonation }>(
      'ngo-workflow',
      {
        body: {
          action: 'update_item_donation_status',
          ...params,
        },
      }
    );

    if (error) throw error;
    if (!data?.itemDonation) throw new Error('Failed to update item donation status');
    return data.itemDonation;
  },
};
