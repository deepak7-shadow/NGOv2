import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

function computeHmac(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

describe('Razorpay Signature & Webhook Verification', () => {
  const keySecret = 'test_razorpay_secret_12345';
  const webhookSecret = 'test_webhook_secret_67890';

  it('verifies a valid Razorpay payment signature', () => {
    const orderId = 'order_Pj8abc12345';
    const paymentId = 'pay_Pj8xyz67890';
    const validSignature = computeHmac(keySecret, `${orderId}|${paymentId}`);

    const recomputed = computeHmac(keySecret, `${orderId}|${paymentId}`);
    expect(timingSafeEqualHex(recomputed, validSignature)).toBe(true);
  });

  it('rejects a tampered Razorpay payment signature', () => {
    const orderId = 'order_Pj8abc12345';
    const paymentId = 'pay_Pj8xyz67890';
    const validSignature = computeHmac(keySecret, `${orderId}|${paymentId}`);
    const tampered = validSignature.slice(0, -2) + '00';

    expect(timingSafeEqualHex(validSignature, tampered)).toBe(false);
  });

  it('verifies a valid Razorpay webhook payload signature', () => {
    const rawBody = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_123', order_id: 'order_123' } } },
    });
    const webhookSig = computeHmac(webhookSecret, rawBody);
    const recomputed = computeHmac(webhookSecret, rawBody);

    expect(timingSafeEqualHex(recomputed, webhookSig)).toBe(true);
    expect(timingSafeEqualHex(recomputed, 'invalid_sig')).toBe(false);
  });
});
