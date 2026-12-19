import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Clock, ExternalLink, ShieldCheck } from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { coordinationService } from '../../services/coordination.service';
import type { FulfilmentEvidence, FulfilmentStage } from '../../types/coordination';

const STAGES: FulfilmentStage[] = [
  'Requirement Published',
  'Contribution Submitted',
  'Contribution Accepted',
  'Collection Scheduled',
  'Resource Received',
  'Resource Distributed',
  'Fulfilment Confirmed',
];

export const FulfilmentTrackingPage: React.FC = () => {
  const { contributionId } = useParams<{ contributionId: string }>();
  const [evidence, setEvidence] = useState<FulfilmentEvidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!contributionId) return;
    let active = true;
    (async () => {
      try {
        const rows = await coordinationService.listFulfilmentEvidence(contributionId);
        if (active) setEvidence(rows);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load fulfilment timeline');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [contributionId]);

  const handleOpenEvidence = async (path: string) => {
    try {
      const url = await coordinationService.getSignedEvidenceUrl(path);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open evidence file');
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-[#EBD5FF] bg-white p-8 shadow-hope-sm">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-7 w-7 text-[#7629D9]" />
          <div>
            <h1 className="text-2xl font-extrabold text-[#191322]">End-to-End Fulfilment Tracking</h1>
            <p className="text-xs text-[#645A75]">
              Contribution ID: <span className="font-mono">{contributionId}</span>
            </p>
          </div>
        </div>

        {error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-700">{error}</p>}

        {loading ? (
          <p className="py-8 text-center text-sm text-[#645A75]">Loading fulfilment timeline...</p>
        ) : (
          <ol className="mt-8 space-y-6 border-l-2 border-[#EBD5FF] pl-6">
            {STAGES.map((stage) => {
              const entry = evidence.find((e) => e.fulfilment_stage === stage);
              const reached = Boolean(entry) || stage === 'Requirement Published';

              return (
                <li key={stage} className="relative">
                  <span
                    className={`absolute -left-[33px] top-1 flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-[#FBF7FF] ${
                      reached ? 'bg-[#7629D9] text-white' : 'bg-[#EBD5FF] text-[#645A75]'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className={`text-sm font-extrabold ${reached ? 'text-[#191322]' : 'text-[#9A8FB0]'}`}>
                      {stage}
                    </h3>
                    {entry && <StatusBadge status={entry.verification_status} />}
                  </div>

                  {entry ? (
                    <div className="mt-1.5 rounded-2xl bg-[#FBF7FF] p-3 text-xs text-[#4B4458]">
                      <p className="font-semibold">Confirmed Quantity: {entry.quantity_confirmed}</p>
                      {entry.description && <p className="mt-1">{entry.description}</p>}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#645A75]">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(entry.created_at).toLocaleString()}
                        </span>
                        {entry.evidence_storage_path && (
                          <button
                            type="button"
                            onClick={() => void handleOpenEvidence(entry.evidence_storage_path!)}
                            className="inline-flex items-center gap-1 font-bold text-[#7629D9] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            View Supporting Evidence
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-[#9A8FB0]">
                      {stage === 'Requirement Published' ? 'Verified NGO requirement opened for pooling.' : 'Pending'}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
};
