import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  MapPin,
  Package,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { coordinationService } from '../../services/coordination.service';
import type {
  NgoRequirement,
  RedistributionRecommendation,
  RedistributionRequest,
  RequirementContribution,
  RequirementUrgency,
} from '../../types/coordination';
import type { DeliveryMethod, ItemCategory } from '../../types/database';

export const ExploreNeedsPage: React.FC = () => {
  const { isAuthenticated, profile } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'explore' | 'contributions' | 'redistribution'>('explore');
  const [requirements, setRequirements] = useState<NgoRequirement[]>([]);
  const [contributions, setContributions] = useState<RequirementContribution[]>([]);
  const [redistributions, setRedistributions] = useState<RedistributionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ItemCategory | ''>('');
  const [urgency, setUrgency] = useState<RequirementUrgency | ''>('');

  // Contribution Modal State
  const [activeReq, setActiveReq] = useState<NgoRequirement | null>(null);
  const [offeredQty, setOfferedQty] = useState(10);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('Drop-off');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitAlerts, setSubmitAlerts] = useState<
    Array<{ alert_type: string; description: string; excess_quantity?: number }>
  >([]);
  const [lastContributionId, setLastContributionId] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<RedistributionRecommendation[]>([]);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const reqs = await coordinationService.listPublicRequirements({
        search: search || undefined,
        category: category || undefined,
        urgency: urgency || undefined,
      });
      setRequirements(reqs);
      if (isAuthenticated) {
        const [myContribs, myRedirs] = await Promise.all([
          coordinationService.listMyContributions(),
          coordinationService.listRedistributionRequests(),
        ]);
        setContributions(myContribs);
        setRedistributions(myRedirs);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [search, category, urgency, isAuthenticated]);

  const openContributeModal = (req: NgoRequirement) => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: '/coordination/needs' } });
      return;
    }
    setActiveReq(req);
    setOfferedQty(Math.max(1, Math.min(50, req.required_quantity - req.committed_quantity || 10)));
    setSubmitError(null);
    setSubmitAlerts([]);
    setRecommendations([]);
    setLastContributionId(null);
    setFeedbackMsg(null);
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReq) return;
    setSubmitting(true);
    setSubmitError(null);
    setSubmitAlerts([]);
    setRecommendations([]);
    try {
      const res = await coordinationService.submitContribution({
        requirementId: activeReq.id,
        offeredQuantity: offeredQty,
        deliveryMethod,
        notes,
      });
      setSubmitAlerts(res.alerts || []);
      setLastContributionId(res.contribution.id);
      setFeedbackMsg('Contribution submitted to the NGO pool!');

      if (res.excess_quantity > 0) {
        const recRes = await coordinationService.recommendRedistribution(
          activeReq.id,
          res.excess_quantity
        );
        setRecommendations(recRes.recommendations || []);
      }
      await loadData();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit contribution');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSuggestRedistribution = async (rec: RedistributionRecommendation) => {
    if (!activeReq || !lastContributionId) return;
    try {
      await coordinationService.suggestRedistribution({
        originalRequirementId: activeReq.id,
        targetRequirementId: rec.requirement.id,
        contributionId: lastContributionId,
        proposedQuantity: rec.recommended_quantity,
        matchScore: rec.match_score,
        matchExplanation: rec.explanation,
      });
      setFeedbackMsg(
        `Redistribution request sent to ${rec.requirement.ngos?.organization_name ?? 'target NGO'} for acceptance!`
      );
      await loadData();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not create redistribution request');
    }
  };

  const handleDonorDecision = async (id: string, decision: 'Approved' | 'Declined') => {
    await coordinationService.respondRedistribution(id, decision);
    await loadData();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD5FF] bg-white px-3 py-1 text-[11px] font-bold text-[#7629D9]">
            <Sparkles className="h-3.5 w-3.5" />
            AI-POWERED COMMUNITY NEED COORDINATION
          </span>
          <h1 className="mt-2 text-3xl font-extrabold text-[#191322]">Explore Community Needs</h1>
          <p className="mt-1 text-sm text-[#645A75]">
            Pool resources with other donors, detect surplus automatically, and track end-to-end fulfilment.
          </p>
        </div>

        {isAuthenticated && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['explore', 'Explore Needs'],
                ['contributions', `My Contributions (${contributions.length})`],
                ['redistribution', `Suggested Needs (${redistributions.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                  tab === key
                    ? 'hope-gradient-btn text-white shadow-hope-sm'
                    : 'border border-[#EBD5FF] bg-white text-[#4B4458]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'explore' && (
        <>
          <div className="mt-6 flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-3 h-4 w-4 text-[#645A75]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search community requirements..."
                className="w-full rounded-xl border border-[#EBD5FF] bg-white py-2.5 pl-9 pr-4 text-sm focus:border-[#7629D9] focus:outline-none"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ItemCategory | '')}
              className="rounded-xl border border-[#EBD5FF] bg-white px-4 py-2.5 text-sm"
            >
              <option value="">All Resources</option>
              <option>Clothes</option>
              <option>Food</option>
              <option>Books</option>
              <option>Educational Supplies</option>
              <option>Medicines</option>
              <option>Blankets</option>
              <option>Other Essentials</option>
            </select>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as RequirementUrgency | '')}
              className="rounded-xl border border-[#EBD5FF] bg-white px-4 py-2.5 text-sm"
            >
              <option value="">All Urgencies</option>
              <option>Critical</option>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
          </div>

          {loading ? (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-72 animate-pulse rounded-3xl bg-[#F3E8FF]/60" />
              ))}
            </div>
          ) : requirements.length === 0 ? (
            <div className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-10 text-center text-sm text-[#645A75]">
              No active community requirements match your filter.
            </div>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {requirements.map((req) => {
                const remaining = Math.max(0, req.required_quantity - req.committed_quantity);
                const commitPct = Math.min(
                  100,
                  Math.round((req.committed_quantity / req.required_quantity) * 100)
                );
                const receivedPct = Math.min(
                  100,
                  Math.round((req.received_quantity / req.required_quantity) * 100)
                );
                return (
                  <div
                    key={req.id}
                    className="flex flex-col rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm transition hover:shadow-hope"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-full bg-[#F3E8FF] px-3 py-1 text-xs font-bold text-[#7629D9]">
                        {req.urgency} Urgency
                      </span>
                      <StatusBadge status={req.status} />
                    </div>

                    <h3 className="mt-3 text-lg font-extrabold text-[#191322]">{req.title}</h3>
                    <p className="text-xs font-semibold text-[#7629D9]">
                      {req.ngos?.organization_name ?? 'Verified NGO'}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs text-[#645A75]">{req.description}</p>

                    <div className="mt-4 space-y-1.5 text-xs text-[#4B4458]">
                      <p className="flex items-center gap-1.5">
                        <Package className="h-3.5 w-3.5 text-[#7629D9]" />
                        Resource: <strong>{req.resource_name}</strong> ({req.category})
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#7629D9]" />
                        {req.location}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#7629D9]" />
                        Required by: {req.required_by}
                      </p>
                    </div>

                    {/* Pooled Progress */}
                    <div className="mt-4 space-y-2 rounded-2xl bg-[#FBF7FF] p-3 text-xs">
                      <div className="flex justify-between font-bold">
                        <span>Committed: {req.committed_quantity} / {req.required_quantity}</span>
                        <span className="text-[#7629D9]">Remaining: {remaining}</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EBD5FF]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#7629D9] to-[#A855F7]"
                          style={{ width: `${commitPct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-[#645A75]">
                        <span>Physically Received: {req.received_quantity} ({receivedPct}%)</span>
                        <span>Distributed: {req.distributed_quantity}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openContributeModal(req)}
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl hope-gradient-btn py-2.5 text-xs font-bold text-white shadow-hope-sm"
                    >
                      Contribute to This Need
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'contributions' && (
        <div className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
          <h2 className="text-lg font-extrabold text-[#191322]">My Pooled Contributions</h2>
          {contributions.length === 0 ? (
            <p className="py-6 text-sm text-[#645A75]">You haven't contributed to any community requirements yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {contributions.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3E8FF] p-4">
                  <div>
                    <p className="font-bold text-[#191322]">{c.ngo_requirements?.title || 'Requirement'}</p>
                    <p className="text-xs text-[#645A75]">
                      Offered: {c.offered_quantity} · Accepted: {c.accepted_quantity} · Received: {c.received_quantity} · Distributed: {c.distributed_quantity}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={c.status} />
                    <Link
                      to={`/coordination/fulfilment/${c.id}`}
                      className="rounded-xl border border-[#EBD5FF] px-3 py-1.5 text-xs font-bold text-[#7629D9] hover:bg-[#FBF7FF]"
                    >
                      Fulfilment Tracking →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'redistribution' && (
        <div className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
          <h2 className="text-lg font-extrabold text-[#191322]">Smart Resource Redistribution Requests</h2>
          <p className="mt-1 text-xs text-[#645A75]">
            Excess resources are only redirected when both you and the receiving NGO approve.
          </p>
          {redistributions.length === 0 ? (
            <p className="py-6 text-sm text-[#645A75]">No redistribution requests right now.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {redistributions.map((r) => (
                <div key={r.id} className="rounded-2xl border border-[#F3E8FF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#191322]">
                      Proposed Quantity: {r.proposed_quantity} · Match Score: {r.match_score}%
                    </span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#4B4458]">{r.match_explanation}</p>
                  <p className="mt-1 text-[11px] text-[#645A75]">
                    Donor: {r.donor_approval_status} · Receiving NGO: {r.receiving_ngo_approval_status}
                  </p>
                  {r.status === 'Pending Approval' &&
                    r.donor_id === profile?.id &&
                    r.donor_approval_status === 'Pending' && (
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDonorDecision(r.id, 'Approved')}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                        >
                          Approve Redirection
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDonorDecision(r.id, 'Declined')}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                        >
                          Decline (Keep Original)
                        </button>
                      </div>
                    )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Contribution Modal with Automatic Surplus & Duplicate Detection */}
      {activeReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope">
            <div className="flex items-center justify-between border-b border-[#F3E8FF] pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#191322]">Contribute to This Need</h3>
                <p className="text-xs text-[#645A75]">
                  {activeReq.title} · {activeReq.ngos?.organization_name}
                </p>
              </div>
              <button type="button" onClick={() => setActiveReq(null)} className="rounded-xl p-2 hover:bg-[#FBF7FF]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl bg-[#FBF7FF] p-3 text-xs text-[#4B168C]">
              Required: <strong>{activeReq.required_quantity}</strong> · Committed:{' '}
              <strong>{activeReq.committed_quantity}</strong> · Remaining needed:{' '}
              <strong>{Math.max(0, activeReq.required_quantity - activeReq.committed_quantity)}</strong>
            </div>

            <form onSubmit={handleContribute} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#191322]">Quantity ({activeReq.resource_name})</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={offeredQty}
                    onChange={(e) => setOfferedQty(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#191322]">Delivery Method</label>
                  <select
                    value={deliveryMethod}
                    onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
                    className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm"
                  >
                    <option value="Drop-off">Drop-off</option>
                    <option value="Pickup Requested">Pickup Requested</option>
                    <option value="Courier">Courier</option>
                  </select>
                </div>
              </div>

              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional pickup/delivery notes..."
                className="w-full rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm"
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl hope-gradient-btn py-3 text-sm font-bold text-white shadow-hope-sm disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Confirm Contribution'}
              </button>
            </form>

            {submitError && (
              <p className="mt-3 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-700">{submitError}</p>
            )}
            {feedbackMsg && (
              <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {feedbackMsg}
              </p>
            )}

            {/* Surplus / Duplicate Alerts */}
            {submitAlerts.length > 0 && (
              <div className="mt-4 space-y-2">
                {submitAlerts.map((a, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-bold">{a.alert_type.replaceAll('_', ' ')}</p>
                      <p className="mt-0.5">{a.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Smart Resource Redistribution Recommendations */}
            {recommendations.length > 0 && (
              <div className="mt-5 border-t border-[#F3E8FF] pt-4">
                <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-[#191322]">
                  <Sparkles className="h-4 w-4 text-[#7629D9]" />
                  Smart Resource Redistribution Recommendations
                </h4>
                <div className="mt-3 space-y-2.5">
                  {recommendations.map((rec) => (
                    <div key={rec.requirement.id} className="rounded-2xl border border-[#EBD5FF] bg-[#FBF7FF] p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-[#191322]">
                          {rec.requirement.ngos?.organization_name} — {rec.requirement.title}
                        </span>
                        <span className="rounded-full bg-[#7629D9] px-2.5 py-0.5 text-[11px] font-bold text-white">
                          {rec.match_score}% match
                        </span>
                      </div>
                      <p className="mt-1 text-[#4B4458]">{rec.explanation}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSuggestRedistribution(rec)}
                          className="rounded-lg hope-gradient-btn px-3 py-1.5 text-[11px] font-bold text-white"
                        >
                          Suggest Redistribution ({rec.recommended_quantity} units)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
