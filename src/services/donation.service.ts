import { getSupabaseClient } from '../lib/supabase';
import { monetaryDonationSchema } from '../lib/validation';
import type { Donation, DonationStatusHistory } from '../types/database';

export interface CreateOrderResponse {
  idempotent: boolean;
  donationId: string;
  orderId: string;
  amount: number; // in paise
  currency: string;
  keyId: string;
  campaignTitle?: string;
  ngoName?: string;
}

export interface VerifyPaymentResponse {
  idempotent: boolean;
  payment_id: string;
  donation_id: string;
  receipt_number: string;
  campaign_amount_raised?: number;
  status: 'Successful' | 'Failed';
}

export const donationService = {
  async createRazorpayOrder(input: {
    campaignId: string;
    amount: number;
    donorMessage?: string;
    idempotencyKey?: string;
  }): Promise<CreateOrderResponse> {
    const parsed = monetaryDonationSchema.parse(input);
    const supabase = getSupabaseClient();

    const idempotencyKey =
      input.idempotencyKey || `${parsed.campaignId}-${Date.now()}-${crypto.randomUUID()}`;

    const { data, error } = await supabase.functions.invoke<CreateOrderResponse>(
      'create-razorpay-order',
      {
        body: {
          campaignId: parsed.campaignId,
          amount: parsed.amount,
          currency: 'INR',
          donorMessage: parsed.donorMessage,
          idempotencyKey,
        },
        headers: {
          'x-idempotency-key': idempotencyKey,
        },
      }
    );

    if (error) throw error;
    if (!data) throw new Error('Empty response from create-razorpay-order');
    return data;
  },

  async verifyRazorpayPayment(payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }): Promise<VerifyPaymentResponse> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<VerifyPaymentResponse>(
      'verify-razorpay-payment',
      { body: payload }
    );

    if (error) throw error;
    if (!data) throw new Error('Empty response from verify-razorpay-payment');
    return data;
  },

  async recordFailedPayment(orderId: string, failureReason: string) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('verify-razorpay-payment', {
      body: {
        razorpay_order_id: orderId,
        status: 'failed',
        failure_reason: failureReason,
      },
    });
    if (error) throw error;
    return data;
  },

  async getMyDonations(): Promise<Donation[]> {
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) throw new Error('Not authenticated');

    const { data, error } = await supabase
      .from('donations')
      .select('*, campaigns(id, title, ngo_id, image_url), payments(*)')
      .eq('donor_id', userRes.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as Donation[];
  },

  async getCampaignDonations(campaignId: string): Promise<Donation[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('donations')
      .select('*, payments(*)')
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as Donation[];
  },

  async getDonationStatusHistory(
    entityType: 'MONETARY' | 'ITEM',
    entityId: string
  ): Promise<DonationStatusHistory[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('donation_status_history')
      .select('*')
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data ?? []) as DonationStatusHistory[];
  },
};
