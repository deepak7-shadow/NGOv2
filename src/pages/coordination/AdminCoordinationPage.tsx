import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { coordinationService } from '../../services/coordination.service';
import type {
  CoordinationAlert,
  NgoRequirement,
  RedistributionRequest,
} from '../../types/coordination';

export const AdminCoordinationPage: React.FC = () => {
  const [requirements, setRequirements] = useState<NgoRequirement[]>([]);
  const [alerts, setAlerts] = useState<CoordinationAlert[]>([]);
  const [redistributions, setRedistributions] = useState<RedistributionRequest[]>([]);
  const [tab, setTab] = useState<'overview' | 'requirements' | 'alerts' | 'redistributions'>('overview');

  const loadAll = async () => {
    const [reqs, alertRows, redirRows] = await Promise.all([
      coordinationService.listAllRequirements(),
      coordinationService.listCoordinationAlerts(),
      coordinationService.listRedistributionRequests(),
    ]);
    setRequirements(reqs);
    setAlerts(alertRows);
    setRedistributions(redirRows);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const totalRequested = requirements.reduce((s, r) => s + r.required_quantity, 0);
  const totalCommitted = requirements.reduce((s, r) => s + r.committed_quantity, 0);
  const totalReceived = requirements.reduce((s, r) => s + r.received_quantity, 0);
  const totalDistributed = requirements.reduce((s, r) => s + r.distributed_quantity, 0);
  const fulfilledCount = requirements.filter((r) => r.status === 'Fulfilled').length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-8 w-8 text-[#7629D9]" />
          <div>
            <h1 className="text-3xl font-extrabold text-[#191322]">Community Coordination Analytics</h1>
            <p className="text-sm text-[#645A75]">Platform-wide NGO requirements, surplus alerts & redistribution oversight</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void coordinationService.evaluateAlerts().then(loadAll)}
          className="inline-flex items-center gap-2 rounded-xl hope-gradient-btn px-4 py-2 text-xs font-bold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Scan Deadlines & Alerts
        </button>
      </div>

      {/* Analytics Cards */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Active Requirements', value: requirements.filter((r) => r.status === 'Active' || r.status === 'Partially Fulfilled').length },
          { label: 'Resources Requested', value: totalRequested },
          { label: 'Committed / Accepted', value: totalCommitted },
          { label: 'Received / Distributed', value: `${totalReceived} / ${totalDistributed}` },
          { label: 'Fulfilled / Surplus Alerts', value: `${fulfilledCount} / ${alerts.length}` },
        ].map((card) => (
          <div key={card.label} className="rounded-3xl border border-[#EBD5FF] bg-white p-5 shadow-hope-sm">
            <p className="text-xs font-bold text-[#645A75]">{card.label}</p>
            <p className="mt-1 text-2xl font-extrabold text-[#191322]">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        {(['overview', 'requirements', 'alerts', 'redistributions'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2 text-xs font-bold capitalize ${
              tab === t ? 'hope-gradient-btn text-white' : 'border border-[#EBD5FF] bg-white text-[#4B4458]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-6 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
        {(tab === 'overview' || tab === 'requirements') && (
          <div className="space-y-3">
            {requirements.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F3E8FF] p-4 text-xs">
                <div>
                  <p className="text-sm font-bold text-[#191322]">{r.title}</p>
                  <p className="text-[#645A75]">{r.ngos?.organization_name} · {r.location} · Urgency: {r.urgency}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span>{r.committed_quantity}/{r.required_quantity} committed</span>
                  <StatusBadge status={r.status} />
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'alerts' && (
          <div className="space-y-3">
            {alerts.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/50 p-4 text-xs">
                <div>
                  <p className="font-bold text-amber-900">{a.alert_type}</p>
                  <p className="text-[#4B4458]">{a.description}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            ))}
          </div>
        )}

        {tab === 'redistributions' && (
          <div className="space-y-3">
            {redistributions.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F3E8FF] p-4 text-xs">
                <div>
                  <p className="font-bold text-[#191322]">Qty: {r.proposed_quantity} · Match: {r.match_score}%</p>
                  <p className="text-[#645A75]">{r.match_explanation}</p>
                </div>
                <StatusBadge status={r.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
