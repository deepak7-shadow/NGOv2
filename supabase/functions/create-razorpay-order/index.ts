import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuth } from '../_shared/supabase.ts';

interface CreateOrderBody {
  campaignId: string;
  amount: number;
  currency?: string;
  donorMessage?: string;
  idempotencyKey?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const { profile, adminClient } = await requireAuth(req);
    const body = (await req.json()) as CreateOrderBody;

    const campaignId = body.campaignId?.trim();
    const amount = Number(body.amount);
    const currency = (body.currency || 'INR').toUpperCase();
    const donorMessage = body.donorMessage?.trim() || null;
    const idempotencyKey =
      req.headers.get('x-idempotency-key')?.trim() || body.idempotencyKey?.trim() || null;

    if (!campaignId) {
      return errorResponse('campaignId is required', 400);
    }
    if (!Number.isFinite(amount) || amount < 1 || amount > 10_000_000) {
      return errorResponse('Amount must be between 1 and 10,000,000', 400);
    }
    if (currency !== 'INR') {
      return errorResponse('Only INR currency is supported', 400);
    }

    // Idempotency check: if an order already exists for this idempotencyKey, return it
    if (idempotencyKey) {
      const { data: existingPayment } = await adminClient
        .from('payments')
        .select('id, donation_id, gateway_order_id, amount, currency, payment_status')
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle();

      if (existingPayment) {
        const keyId = Deno.env.get('RAZORPAY_KEY_ID');
        return jsonResponse({
          idempotent: true,
          donationId: existingPayment.donation_id,
          orderId: existingPayment.gateway_order_id,
          amount: Math.round(Number(existingPayment.amount) * 100),
          currency: existingPayment.currency,
          keyId,
        });
      }
    }

    // Verify campaign exists, is Active, and belongs to a Verified NGO
    const { data: campaign, error: campaignError } = await adminClient
      .from('campaigns')
      .select('id, title, status, ngo_id, ngos!inner(id, organization_name, verification_status)')
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      return errorResponse('Campaign not found', 404);
    }

    const ngo = (campaign as unknown as { ngos: { verification_status: string; organization_name: string } }).ngos;
    if (campaign.status !== 'Active' || ngo.verification_status !== 'Verified') {
      return errorResponse('Campaign is not open for donations', 400);
    }

    const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
    const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!razorpayKeyId || !razorpayKeySecret) {
      return errorResponse('Payment gateway is not configured on the server', 500);
    }

    // 1. Create donation record (Initiated)
    const { data: donation, error: donationError } = await adminClient
      .from('donations')
      .insert({
        donor_id: profile.id,
        campaign_id: campaign.id,
        donation_type: 'MONETARY',
        amount,
        currency,
        status: 'Initiated',
        donor_message: donorMessage,
      })
      .select('id')
      .single();

    if (donationError || !donation) {
      return errorResponse('Failed to initialize donation record', 500, donationError?.message);
    }

    // 2. Create Razorpay Order (amount in paise)
    const amountInPaise = Math.round(amount * 100);
    const basicAuth = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency,
        receipt: donation.id,
        notes: {
          donation_id: donation.id,
          campaign_id: campaign.id,
          donor_id: profile.id,
        },
      }),
    });

    if (!rzpRes.ok) {
      const errText = await rzpRes.text();
      await adminClient.from('donations').update({ status: 'Failed' }).eq('id', donation.id);
      return errorResponse('Failed to create Razorpay order', 502, errText);
    }

    const rzpOrder = await rzpRes.json();

    // 3. Store payment record & move donation to Pending Payment
    const { error: paymentError } = await adminClient.from('payments').insert({
      donation_id: donation.id,
      payment_gateway: 'razorpay',
      gateway_order_id: rzpOrder.id,
      amount,
      currency,
      payment_status: 'Created',
      signature_verified: false,
      idempotency_key: idempotencyKey,
      raw_payload: rzpOrder,
    });

    if (paymentError) {
      await adminClient.from('donations').update({ status: 'Failed' }).eq('id', donation.id);
      return errorResponse('Failed to store payment order', 500, paymentError.message);
    }

    await adminClient
      .from('donations')
      .update({ status: 'Pending Payment' })
      .eq('id', donation.id);

    return jsonResponse({
      idempotent: false,
      donationId: donation.id,
      orderId: rzpOrder.id,
      amount: amountInPaise,
      currency,
      keyId: razorpayKeyId,
      campaignTitle: campaign.title,
      ngoName: ngo.organization_name,
    });
  } catch (err) {
    if (err instanceof Response) {
      return new Response(err.body, { status: err.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    return errorResponse(err instanceof Error ? err.message : 'Unexpected server error', 500);
  }
});
