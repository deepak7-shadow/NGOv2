import React, { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import { donationService } from '../services/donation.service';
import type { DonationStatusHistory } from '../types/database';
import { StatusBadge } from './StatusBadge';

interface TrackingModalProps {
  entityType: 'MONETARY' | 'ITEM';
  entityId: string;
  title: string;
  onClose: () => void;
}

export const TrackingModal: React.FC<TrackingModalProps> = ({
  entityType,
  entityId,
  title,
  onClose,
}) => {
  const [history, setHistory] = useState<DonationStatusHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rows = await donationService.getDonationStatusHistory(entityType, entityId);
        if (active) setHistory(rows);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load history');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [entityType, entityId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope">
        <div className="flex items-center justify-between border-b border-[#F3E8FF] pb-4">
          <div>
            <h3 className="text-lg font-bold text-[#191322]">Donation Tracking</h3>
            <p className="text-xs text-[#645A75]">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[#645A75] hover:bg-[#FBF7FF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 max-h-80 overflow-y-auto">
          {loading ? (
            <p className="py-6 text-center text-sm text-[#645A75]">Loading status history...</p>
          ) : error ? (
            <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>
          ) : history.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#645A75]">No status transitions recorded yet.</p>
          ) : (
            <ol className="relative ml-3 space-y-5 border-l-2 border-[#EBD5FF] pl-6">
              {history.map((item) => (
                <li key={item.id} className="relative">
                  <span className="absolute -left-[31px] top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#7629D9] ring-4 ring-[#FBF7FF]" />
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.new_status} />
                    {item.previous_status && (
                      <span className="text-xs text-[#645A75]">from {item.previous_status}</span>
                    )}
                  </div>
                  {item.reason && <p className="mt-1 text-xs text-[#4B4458]">{item.reason}</p>}
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-[#9A8FB0]">
                    <Clock className="h-3 w-3" />
                    {new Date(item.created_at).toLocaleString()}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
};
