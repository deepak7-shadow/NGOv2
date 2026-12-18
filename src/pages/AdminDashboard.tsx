import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, ShieldCheck, XCircle } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { adminService, type PlatformStats } from '../services/admin.service';
import { ngoService } from '../services/ngo.service';
import type {
  AdminAuditLog,
  Campaign,
  Complaint,
  Donation,
  Ngo,
  Payment,
  Profile,
} from '../types/database';

export const AdminDashboard: React.FC = () => {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [ngos, setNgos] = useState<Ngo[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [tab, setTab] = useState<'ngos' | 'campaigns' | 'users' | 'payments' | 'complaints' | 'audit'>('ngos');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [s, n, c, u, d, p, comp, logs] = await Promise.all([
        adminService.getPlatformStats(),
        adminService.listAllNgos(),
        adminService.listAllCampaigns(),
        adminService.listUsers(),
        adminService.listAllDonations(),
        adminService.listAllPayments(),
        adminService.listAllComplaints(),
        adminService.listAuditLogs(),
      ]);
      setStats(s);
      setNgos(n);
      setCampaigns(c);
      setUsers(u);
      setDonations(d);
      setPayments(p);
      setComplaints(comp);
      setAuditLogs(logs);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load admin data');
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleVerifyNgo = async (ngoId: string, status: 'Verified' | 'Rejected') => {
    setErr(null);
    try {
      await adminService.verifyNgo(
        ngoId,
        status,
        status === 'Rejected' ? 'Verification requirements not met' : undefined
      );
      setMsg(`NGO marked as ${status}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to verify NGO');
    }
  };

  const handleViewNgoDocs = async (ngoId: string) => {
    try {
      const docs = await ngoService.listDocuments(ngoId);
      if (docs.length === 0) {
        setMsg('No documents uploaded by this NGO yet.');
        return;
      }
      const signedUrl = await ngoService.getSignedDocumentUrl(docs[0].storage_path);
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not open private document');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-8 w-8 text-[#7629D9]" />
        <div>
          <h1 className="text-3xl font-extrabold text-[#191322]">Admin Control Center</h1>
          <p className="text-sm text-[#645A75]">Server-authorized NGO verification, campaigns, payments & audit logs</p>
        </div>
      </div>

      {msg && <p className="mt-4 rounded-2xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="mt-4 rounded-2xl bg-rose-50 p-3 text-xs font-semibold text-rose-700">{err}</p>}

      {stats && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-3xl border border-[#EBD5FF] bg-white p-5">
            <p className="text-xs font-bold text-[#645A75]">Total Users</p>
            <p className="mt-1 text-2xl font-extrabold">{stats.totalUsers}</p>
          </div>
          <div className="rounded-3xl border border-[#EBD5FF] bg-white p-5">
            <p className="text-xs font-bold text-[#645A75]">Pending NGOs</p>
            <p className="mt-1 text-2xl font-extrabold text-[#7629D9]">{stats.pendingNgos}</p>
          </div>
          <div className="rounded-3xl border border-[#EBD5FF] bg-white p-5">
            <p className="text-xs font-bold text-[#645A75]">Active Campaigns</p>
            <p className="mt-1 text-2xl font-extrabold">{stats.activeCampaigns}</p>
          </div>
          <div className="rounded-3xl border border-[#EBD5FF] bg-white p-5">
            <p className="text-xs font-bold text-[#645A75]">Verified Donations</p>
            <p className="mt-1 text-2xl font-extrabold">₹{stats.totalDonationsAmount.toLocaleString('en-IN')}</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2">
        {(['ngos', 'campaigns', 'users', 'payments', 'complaints', 'audit'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2 text-xs font-bold capitalize transition ${
              tab === t
                ? 'hope-gradient-btn text-white'
                : 'border border-[#EBD5FF] bg-white text-[#4B4458]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-6 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
        {tab === 'ngos' && (
          <div className="space-y-3">
            {ngos.map((n) => (
              <div key={n.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3E8FF] p-4">
                <div>
                  <p className="font-bold text-[#191322]">{n.organization_name}</p>
                  <p className="text-xs text-[#645A75]">Reg: {n.registration_number} · {n.city}, {n.state}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={n.verification_status} />
                  <button type="button" onClick={() => void handleViewNgoDocs(n.id)} className="inline-flex items-center gap-1 rounded-lg border border-[#EBD5FF] px-3 py-1 text-xs font-bold text-[#4B168C]">
                    <ExternalLink className="h-3.5 w-3.5" /> View Doc
                  </button>
                  <button type="button" onClick={() => void handleVerifyNgo(n.id, 'Verified')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button type="button" onClick={() => void handleVerifyNgo(n.id, 'Rejected')} className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white">
                    <XCircle className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'campaigns' && (
          <div className="space-y-3">
            {campaigns.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3E8FF] p-4">
                <div>
                  <p className="font-bold text-[#191322]">{c.title}</p>
                  <p className="text-xs text-[#645A75]">₹{Number(c.amount_raised).toLocaleString('en-IN')} / ₹{Number(c.target_amount).toLocaleString('en-IN')}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={c.status} />
                  <button type="button" onClick={() => void adminService.reviewCampaign(c.id, 'Active').then(loadAll)} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white">Activate</button>
                  <button type="button" onClick={() => void adminService.reviewCampaign(c.id, 'Suspended', 'Policy review').then(loadAll)} className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white">Suspend</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'users' && (
          <div className="space-y-3">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3E8FF] p-4">
                <div>
                  <p className="font-bold text-[#191322]">{u.full_name} ({u.role})</p>
                  <p className="text-xs text-[#645A75]">{u.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void adminService.manageUser(u.id, { isActive: !u.is_active }).then(loadAll)}
                  className={`rounded-lg px-3 py-1 text-xs font-bold text-white ${u.is_active ? 'bg-rose-600' : 'bg-emerald-600'}`}
                >
                  {u.is_active ? 'Suspend' : 'Activate'}
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'payments' && (
          <div className="space-y-3">
            <p className="text-xs font-bold text-[#645A75]">Donations ({donations.length}) · Payments ({payments.length})</p>
            {payments.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3E8FF] p-4 text-xs">
                <div>
                  <p className="font-bold text-[#191322]">Order: {p.gateway_order_id}</p>
                  <p className="text-[#645A75]">Payment ID: {p.gateway_payment_id || 'Pending'}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold">₹{Number(p.amount).toLocaleString('en-IN')}</span>
                  <StatusBadge status={p.payment_status} />
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'complaints' && (
          <div className="space-y-3">
            {complaints.map((comp) => (
              <div key={comp.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3E8FF] p-4">
                <div>
                  <p className="font-bold text-[#191322]">{comp.subject}</p>
                  <p className="text-xs text-[#645A75]">{comp.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={comp.status} />
                  <button type="button" onClick={() => void adminService.resolveComplaint(comp.id, 'Resolved', 'Resolved by Admin').then(loadAll)} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white">Resolve</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'audit' && (
          <div className="space-y-2">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between rounded-xl bg-[#FBF7FF] px-4 py-2 text-xs">
                <span className="font-bold text-[#4B168C]">{log.action}</span>
                <span className="text-[#645A75]">{log.target_type}: {log.target_id}</span>
                <span className="text-[#9A8FB0]">{new Date(log.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
