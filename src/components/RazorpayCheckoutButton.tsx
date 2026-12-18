import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Heart, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { donationService } from '../services/donation.service';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: unknown) => void) => void;
    };
  }
}

interface RazorpayCheckoutButtonProps {
  campaignId: string;
  campaignTitle: string;
  amount: number;
  donorMessage?: string;
  label?: string;
  className?: string;
  onSuccess?: (receiptNumber: string) => void;
}

export const RazorpayCheckoutButton: React.FC<RazorpayCheckoutButtonProps> = ({
  campaignId,
  campaignTitle,
  amount,
  donorMessage,
  label = 'Donate Now',
  className = '',
  onSuccess,
}) => {
  const { profile, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  const handleCheckout = async () => {
    setError(null);
    setReceipt(null);

    if (!isAuthenticated || !profile) {
      navigate('/login', { state: { from: `/campaigns/${campaignId}` } });
      return;
    }

    if (!Number.isFinite(amount) || amount < 1) {
      setError('Please enter an amount of at least ₹1.');
      return;
    }

    if (!window.Razorpay) {
      setError('Razorpay checkout script is still loading. Please try again.');
      return;
    }

    setLoading(true);
    try {
      const order = await donationService.createRazorpayOrder({
        campaignId,
        amount,
        donorMessage,
      });

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'HopeSphere',
        description: `Donation to ${campaignTitle}`,
        order_id: order.orderId,
        prefill: {
          name: profile.full_name,
          email: profile.email,
          contact: profile.phone || undefined,
        },
        theme: {
          color: '#7629D9',
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await donationService.verifyRazorpayPayment(response);
            setReceipt(verified.receipt_number);
            onSuccess?.(verified.receipt_number);
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment verification failed on server.'
            );
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },
      });

      rzp.on('payment.failed', async (resp: unknown) => {
        const reason =
          (resp as { error?: { description?: string } })?.error?.description ||
          'Payment failed at Razorpay';
        try {
          await donationService.recordFailedPayment(order.orderId, reason);
        } catch {
          // ignore secondary logging error
        }
        setError(reason);
        setLoading(false);
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate payment');
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleCheckout}
        disabled={loading}
        className={`inline-flex w-full items-center justify-center gap-2 rounded-xl hope-gradient-btn px-5 py-3.5 text-sm font-bold text-white shadow-hope-glow transition disabled:opacity-60 ${className}`}
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Processing...
          </>
        ) : (
          <>
            <Heart className="h-4 w-4" />
            {label}
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      {receipt && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Donation verified! Receipt: <span className="font-mono">{receipt}</span>
        </div>
      )}
    </div>
  );
};
