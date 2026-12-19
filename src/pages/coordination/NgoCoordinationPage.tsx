import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Plus, Sparkles, Upload } from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { coordinationService } from '../../services/coordination.service';
import { ngoService } from '../../services/ngo.service';
import type {
  ContributionStatus,
  CoordinationAlert,
  NgoRequirement,
  RedistributionRecommendation,
  RedistributionRequest,
  RequirementContribution,
  RequirementUrgency,
} from '../../types/coordination';
import type { ItemCategory, Ngo } from '../../types/database';

export const NgoCoordinationPage: React.FC = () => {
  const [ngo, setNgo] = useState<Ngo | null>(null);
  const [requirements, setRequirements] = useState<NgoRequirement[]>([]);
  const [contributions, setContributions] = useState<RequirementContribution[]>([]);
  const [alerts, setAlerts] = useState<CoordinationAlert[]>([]);
  const [redistributions, setRedistributions] = useState<RedistributionRequest[]>([]);
  const [recs, setRecs] = useState<Record<string, RedistributionRecommendation[]>>({});
  const [tab, setTab] = useState<'requirements' | 'pool' | 'alerts' | 'fulfilment'>('requirements');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    resource_name: '',
    category: 'Blankets' as ItemCategory,
    description: '',
    required_quantity: 100,
    urgency: 'High' as RequirementUrgency,
    location: '',
    required_by: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
  });

  const [evidencePaths, setEvidencePaths] = useState<Record<string, string>>({});

  const loadAll = async () => {
    try {
      const myNgo = await ngoService.getMyNgo();
      setNgo(myNgo);
      if (myNgo) {
        const reqs = await coordinationService.listNgoRequirements(myNgo.id);
        setRequirements(reqs);
        const [contribs, alertRows, redirRows] = await Promise.all([
          coordinationService.listRequirementContributions(reqs.map((r) => r.id)),
          coordinationService.listCoordinationAlerts(),
          coordinationService.listRedistributionRequests(),
        ]);
        setContributions(contribs);
        setAlerts(alertRows);
        setRedistributions(redirRows);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load NGO coordination workspace');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ngo) return;
    setErr(null);
    setMsg(null);
    try {
      await coordinationService.createRequirement({
        ngo_id: ngo.id,
        ...form,
        location: form.location || `${ngo.city}, ${ngo.state}`,
        status: ngo.verification_status === 'Verified' ? 'Active' : 'Draft',
      });
      setMsg('Community requirement published!');
      setForm({ ...form, title: '', resource_name: '', description: '' });
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create requirement');
    }
  };

  const handleStatusUpdate = async (contribId: string, newStatus: ContributionStatus, qty?: number) => {
    setErr(null);
    setMsg(null);
    try {
      await coordinationService.updateFulfilment({
        contributionId: contribId,
        newStatus,
        confirmedQuantity: qty,
        evidencePath: evidencePaths[contribId],
      });
      setMsg(`Contribution updated to ${newStatus}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to update contribution');
    }
  };

  const handleEvidenceUpload = async (contribId: string, file?: File) => {
    if (!file || !ngo) return;
    try {
      const path = await coordinationService.uploadFulfilmentEvidence(ngo.id, contribId, file);
      setEvidencePaths((prev) => ({ ...prev, [contribId]: path }));
      setMsg('Evidence file uploaded! Click a fulfilment stage button to attach it.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Evidence upload failed');
    }
  };

  const handleFindAlternatives = async (alert: CoordinationAlert) => {
    if (!alert.excess_quantity) return;
    const res = await coordinationService.recommendRedistribution(
      alert.requirement_id,
      alert.excess_quantity
    );
    setRecs((prev) => ({ ...prev, [alert.id]: res.recommendations || [] }));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD5FF] bg-white px-3 py-1 text-[11px] font-bold text-[#7629D9]">
            <Sparkles className="h-3.5 w-3.5" />
            COMMUNITY NEED COORDINATION
          </span>
          <h1 className="mt-2 text-3xl font-extrabold text-[#191322]">NGO Coordination Hub</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['requirements', 'Requirement Management'],
              ['pool', `Contribution Pool (${contributions.length})`],
              ['alerts', `Surplus Alerts (${alerts.length})`],
              ['fulfilment', 'Fulfilment Management'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                tab === k ? 'hope-gradient-btn text-white' : 'border border-[#EBD5FF] bg-white text-[#4B4458]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && <p className="mt-4 rounded-2xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="mt-4 rounded-2xl bg-rose-50 p-3 text-xs font-semibold text-rose-700">{err}</p>}

      {tab === 'requirements' && (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <form onSubmit={handleCreateRequirement} className="rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm lg:col-span-5">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#191322]">
              <Plus className="h-5 w-5 text-[#7629D9]" />
              Publish Live Requirement
            </h2>
            <div className="mt-4 space-y-3">
              <input required placeholder="Requirement Title (e.g. Blankets for children)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
              <input required placeholder="Resource Name (e.g. Blankets)" value={form.resource_name} onChange={(e) => setForm({ ...form, resource_name: e.target.value })} className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ItemCategory })} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-xs">
                  <option>Blankets</option>
                  <option>Clothes</option>
                  <option>Food</option>
                  <option>Books</option>
                  <option>Educational Supplies</option>
                  <option>Medicines</option>
                  <option>Other Essentials</option>
                </select>
                <select value={form.urgency} onChange={(e) => setForm({ ...form, urgency: e.target.value as RequirementUrgency })} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-xs">
                  <option>Critical</option>
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="number" min={1} required value={form.required_quantity} onChange={(e) => setForm({ ...form, required_quantity: Number(e.target.value) })} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm" placeholder="Required Qty" />
                <input type="date" required value={form.required_by} onChange={(e) => setForm({ ...form, required_by: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-xs" />
              </div>
              <input placeholder="Location (City, State)" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
              <textarea required rows={2} placeholder="Requirement description..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
              <button type="submit" className="w-full rounded-xl hope-gradient-btn py-2.5 text-xs font-bold text-white">
                Create Requirement
              </button>
            </div>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {requirements.map((r) => (
              <div key={r.id} className="rounded-3xl border border-[#EBD5FF] bg-white p-5 shadow-hope-sm">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-[#191322]">{r.title}</h3>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-1 text-xs text-[#645A75]">
                  Required: {r.required_quantity} · Committed: {r.committed_quantity} · Received: {r.received_quantity} · Remaining to receive: {Math.max(0, r.required_quantity - r.received_quantity)}
                </p>
                {r.status !== 'Fulfilled' && (
                  <button
                    type="button"
                    onClick={() => void coordinationService.updateRequirement(r.id, { status: 'Fulfilled' }).then(loadAll)}
                    className="mt-3 rounded-lg border border-[#EBD5FF] px-3 py-1 text-xs font-bold text-[#7629D9]"
                  >
                    Mark Fulfilled
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(tab === 'pool' || tab === 'fulfilment') && (
        <div className="mt-8 space-y-3 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
          {contributions.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3E8FF] p-4">
              <div>
                <p className="font-bold text-[#191322]">
                  {c.ngo_requirements?.title} — Offered: {c.offered_quantity}
                </p>
                <p className="text-xs text-[#645A75]">
                  Accepted: {c.accepted_quantity} · Received: {c.received_quantity} · Distributed: {c.distributed_quantity}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={c.status} />
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#EBD5FF] px-2.5 py-1 text-xs font-semibold text-[#4B168C]">
                  <Upload className="h-3.5 w-3.5" />
                  {evidencePaths[c.id] ? 'Evidence Ready' : 'Upload Evidence'}
                  <input type="file" accept="image/*,.pdf" onChange={(e) => void handleEvidenceUpload(c.id, e.target.files?.[0])} className="hidden" />
                </label>
                {c.status === 'Submitted' && (
                  <>
                    <button type="button" onClick={() => void handleStatusUpdate(c.id, 'Accepted', c.offered_quantity)} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white">Accept</button>
                    <button type="button" onClick={() => void handleStatusUpdate(c.id, 'Rejected')} className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white">Reject</button>
                  </>
                )}
                {c.status === 'Accepted' && (
                  <button type="button" onClick={() => void handleStatusUpdate(c.id, 'Collection Scheduled', c.accepted_quantity)} className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white">Schedule Collection</button>
                )}
                {(c.status === 'Accepted' || c.status === 'Collection Scheduled') && (
                  <button type="button" onClick={() => void handleStatusUpdate(c.id, 'Received', c.accepted_quantity)} className="rounded-lg bg-[#7629D9] px-3 py-1 text-xs font-bold text-white">Confirm Received</button>
                )}
                {c.status === 'Received' && (
                  <button type="button" onClick={() => void handleStatusUpdate(c.id, 'Distributed', c.received_quantity)} className="rounded-lg bg-purple-800 px-3 py-1 text-xs font-bold text-white">Mark Distributed</button>
                )}
                {c.status === 'Distributed' && (
                  <button type="button" onClick={() => void handleStatusUpdate(c.id, 'Fulfilment Confirmed', c.distributed_quantity)} className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white">Confirm Fulfilment</button>
                )}
                <Link to={`/coordination/fulfilment/${c.id}`} className="text-xs font-bold text-[#7629D9] hover:underline">
                  Timeline
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'alerts' && (
        <div className="mt-8 space-y-4">
          {alerts.map((a) => (
            <div key={a.id} className="rounded-3xl border border-amber-200 bg-white p-5 shadow-hope-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-extrabold text-amber-800">
                  <AlertTriangle className="h-4 w-4" />
                  {a.alert_type.replaceAll('_', ' ')}
                </span>
                <StatusBadge status={a.status} />
              </div>
              <p className="mt-1 text-xs text-[#4B4458]">{a.description}</p>
              {a.excess_quantity > 0 && (
                <button
                  type="button"
                  onClick={() => void handleFindAlternatives(a)}
                  className="mt-3 rounded-lg hope-gradient-btn px-3 py-1.5 text-xs font-bold text-white"
                >
                  Find Alternative NGOs ({a.excess_quantity} excess)
                </button>
              )}
              {recs[a.id]?.map((rec) => (
                <div key={rec.requirement.id} className="mt-2 rounded-xl bg-[#FBF7FF] p-3 text-xs">
                  <strong>{rec.requirement.ngos?.organization_name}</strong> ({rec.match_score}% match) — {rec.explanation}
                </div>
              ))}
            </div>
          ))}

          {redistributions.length > 0 && (
            <div className="rounded-3xl border border-[#EBD5FF] bg-white p-6">
              <h3 className="text-base font-extrabold text-[#191322]">Incoming & Outgoing Redistribution Requests</h3>
              <div className="mt-3 space-y-2">
                {redistributions.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F3E8FF] p-3 text-xs">
                    <span>{r.proposed_quantity} units · {r.match_explanation}</span>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={r.status} />
                      {r.status === 'Pending Approval' && (
                        <>
                          <button type="button" onClick={() => void coordinationService.respondRedistribution(r.id, 'Approved').then(loadAll)} className="rounded bg-emerald-600 px-2.5 py-1 font-bold text-white">Accept</button>
                          <button type="button" onClick={() => void coordinationService.respondRedistribution(r.id, 'Declined').then(loadAll)} className="rounded bg-rose-600 px-2.5 py-1 font-bold text-white">Decline</button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
