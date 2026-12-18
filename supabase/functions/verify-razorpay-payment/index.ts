import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { verifyRazorpayPaymentSignature } from '../_shared/razorpay.ts';
import { requireAuth } from '../_shared/supabase.ts';

interface VerifyPaymentBody {
  razorpay_order_id: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
  status?: 'failed';
  failure_reason?: string;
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
    const body = (await req.json()) as VerifyPaymentBody;

    const orderId = body.razorpay_order_id?.trim();
    if (!orderId) {
      return errorResponse('razorpay_order_id is required', 400);
    }

    // Fetch payment and verify ownership
    const { data: payment, error: paymentErr } = await adminClient
      .from('payments')
      .select('id, donation_id, amount, currency, payment_status, donations!inner(id, donor_id, campaign_id)')
      .eq('gateway_order_id', orderId)
      .single();

    if (paymentErr || !payment) {
      return errorResponse('Payment order not found', 404);
    }

    const donation = (payment as unknown as { donations: { id: string; donor_id: string; campaign_id: string } }).donations;
    if (donation.donor_id !== profile.id && profile.role !== 'ADMIN') {
      return errorResponse('Forbidden: you do not own this payment', 403);
    }

    // Handle explicit failure reported by checkout modal
    if (body.status === 'failed') {
      if (payment.payment_status === 'Captured') {
        return errorResponse('Payment is already captured and cannot be marked failed', 409);
      }

      const reason = body.failure_reason?.trim() || 'Payment cancelled or failed at gateway';
      await adminClient
        .from('payments')
        .update({
          payment_status: 'Failed',
          failure_reason: reason,
        })
        .eq('id', payment.id);

      await adminClient
        .from('donations')
        .update({ status: 'Failed' })
        .eq('id', donation.id);

      await adminClient.from('notifications').insert({
        user_id: donation.donor_id,
        title: 'Payment Failed',
        message: `Your donation of ${payment.currency} ${payment.amount} could not be completed. Reason: ${reason}`,
        notification_type: 'PAYMENT_FAILED',
        metadata: { donation_id: donation.id, order_id: orderId },
      });

      return jsonResponse({ status: 'Failed', donationId: donation.id, reason });
    }

    // Verify Razorpay signature on server
    const paymentId = body.razorpay_payment_id?.trim();
    const signature = body.razorpay_signature?.trim();
    if (!paymentId || !signature) {
      return errorResponse('razorpay_payment_id and razorpay_signature are required', 400);
    }

    const secret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!secret) {
      return errorResponse('Payment secret not configured', 500);
    }

    const isValid = await verifyRazorpayPaymentSignature({
      orderId,
      paymentId,
      signature,
      secret,
    });

    if (!isValid) {
      await adminClient
        .from('payments')
        .update({
          gateway_payment_id: paymentId,
          payment_status: 'Failed',
          signature_verified: false,
          failure_reason: 'Invalid Razorpay signature',
        })
        .eq('id', payment.id);

      await adminClient
        .from('donations')
        .update({ status: 'Failed' })
        .eq('id', donation.id);

      return errorResponse('Invalid payment signature', 400);
    }

    // Atomically settle payment, update donation, increment campaign total, and notify
    const { data: settlement, error: settleErr } = await adminClient.rpc('process_verified_payment', {
      p_gateway_order_id: orderId,
      p_gateway_payment_id: paymentId,
      p_signature_verified: true,
      p_raw_payload: body,
    });

    if (settleErr) {
      return errorResponse('Failed to settle verified payment', 500, settleErr.message);
    }

    return jsonResponse(settlement);
  } catch (err) {
    if (err instanceof Response) {
      return new Response(err.body, { status: err.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    return errorResponse(err instanceof Error ? err.message : 'Unexpected server error', 500);
  }
});
