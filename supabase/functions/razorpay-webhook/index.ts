import { errorResponse, jsonResponse } from '../_shared/cors.ts';
import { verifyRazorpayWebhookSignature } from '../_shared/razorpay.ts';
import { createAdminClient } from '../_shared/supabase.ts';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
    if (!webhookSecret) {
      return errorResponse('Webhook secret not configured', 500);
    }

    const signature = req.headers.get('x-razorpay-signature');
    if (!signature) {
      return errorResponse('Missing x-razorpay-signature header', 401);
    }

    const rawBody = await req.text();
    const isValid = await verifyRazorpayWebhookSignature({
      rawBody,
      signature,
      webhookSecret,
    });

    if (!isValid) {
      return errorResponse('Invalid webhook signature', 401);
    }

    const event = JSON.parse(rawBody);
    const eventType = event.event as string;
    const adminClient = createAdminClient();

    if (eventType === 'payment.captured') {
      const entity = event.payload?.payment?.entity;
      if (!entity?.order_id || !entity?.id) {
        return errorResponse('Malformed payment.captured payload', 400);
      }

      const { data: settlement, error } = await adminClient.rpc('process_verified_payment', {
        p_gateway_order_id: entity.order_id,
        p_gateway_payment_id: entity.id,
        p_signature_verified: true,
        p_raw_payload: event,
      });

      if (error) {
        return errorResponse('Failed to process captured webhook', 500, error.message);
      }

      return jsonResponse({ received: true, event: eventType, settlement });
    }

    if (eventType === 'payment.failed') {
      const entity = event.payload?.payment?.entity;
      if (!entity?.order_id) {
        return errorResponse('Malformed payment.failed payload', 400);
      }

      const { data: payment } = await adminClient
        .from('payments')
        .select('id, donation_id, payment_status, amount, currency, donations!inner(donor_id)')
        .eq('gateway_order_id', entity.order_id)
        .maybeSingle();

      if (payment && payment.payment_status !== 'Captured') {
        const reason = entity.error_description || 'Payment failed at gateway';
        await adminClient
          .from('payments')
          .update({
            gateway_payment_id: entity.id || null,
            payment_status: 'Failed',
            failure_reason: reason,
            raw_payload: event,
          })
          .eq('id', payment.id);

        await adminClient
          .from('donations')
          .update({ status: 'Failed' })
          .eq('id', payment.donation_id);

        const donorId = (payment as unknown as { donations: { donor_id: string } }).donations.donor_id;
        await adminClient.from('notifications').insert({
          user_id: donorId,
          title: 'Payment Failed',
          message: `Your donation of ${payment.currency} ${payment.amount} failed: ${reason}`,
          notification_type: 'PAYMENT_FAILED',
          metadata: { donation_id: payment.donation_id, order_id: entity.order_id },
        });
      }

      return jsonResponse({ received: true, event: eventType });
    }

    if (eventType === 'refund.processed') {
      const entity = event.payload?.refund?.entity;
      const paymentId = entity?.payment_id;
      if (paymentId) {
        const { data: payment } = await adminClient
          .from('payments')
          .select('id, donation_id, amount, payment_status, donations!inner(campaign_id, donor_id)')
          .eq('gateway_payment_id', paymentId)
          .maybeSingle();

        if (payment && payment.payment_status === 'Captured') {
          await adminClient
            .from('payments')
            .update({ payment_status: 'Refunded', raw_payload: event })
            .eq('id', payment.id);

          await adminClient
            .from('donations')
            .update({ status: 'Refunded' })
            .eq('id', payment.donation_id);

          const donationInfo = (payment as unknown as { donations: { campaign_id: string; donor_id: string } }).donations;
          const { data: camp } = await adminClient
            .from('campaigns')
            .select('amount_raised')
            .eq('id', donationInfo.campaign_id)
            .single();

          if (camp) {
            const newAmount = Math.max(0, Number(camp.amount_raised) - Number(payment.amount));
            await adminClient
              .from('campaigns')
              .update({ amount_raised: newAmount })
              .eq('id', donationInfo.campaign_id);
          }
        }
      }

      return jsonResponse({ received: true, event: eventType });
    }

    return jsonResponse({ received: true, ignored: eventType });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'Webhook error', 500);
  }
});
