import { getSupabaseClient } from '../lib/supabase';
import type {
  AdminAuditLog,
  Campaign,
  CampaignStatus,
  Complaint,
  ComplaintStatus,
  Donation,
  Ngo,
  Payment,
  Profile,
  UserRole,
  VerificationStatus,
} from '../types/database';

export interface PlatformStats {
  totalUsers: number;
  totalNgos: number;
  pendingNgos: number;
  activeCampaigns: number;
  totalDonationsAmount: number;
  successfulDonationsCount: number;
  openComplaints: number;
}

export const adminService = {
  async getPlatformStats(): Promise<PlatformStats> {
    const supabase = getSupabaseClient();

    const [
      { count: totalUsers },
      { count: totalNgos },
      { count: pendingNgos },
      { count: activeCampaigns },
      { data: successfulDonations },
      { count: openComplaints },
    ] = await Promise.all([
      supabase.from('profiles').select('*', { count: 'exact', head: true }),
      supabase.from('ngos').select('*', { count: 'exact', head: true }),
      supabase.from('ngos').select('*', { count: 'exact', head: true }).eq('verification_status', 'Pending'),
      supabase.from('campaigns').select('*', { count: 'exact', head: true }).eq('status', 'Active'),
      supabase.from('donations').select('amount').eq('status', 'Successful'),
      supabase.from('complaints').select('*', { count: 'exact', head: true }).eq('status', 'Open'),
    ]);

    const totalDonationsAmount = (successfulDonations ?? []).reduce(
      (sum, row) => sum + Number((row as { amount: number }).amount || 0),
      0
    );

    return {
      totalUsers: totalUsers ?? 0,
      totalNgos: totalNgos ?? 0,
      pendingNgos: pendingNgos ?? 0,
      activeCampaigns: activeCampaigns ?? 0,
      totalDonationsAmount,
      successfulDonationsCount: successfulDonations?.length ?? 0,
      openComplaints: openComplaints ?? 0,
    };
  },

  async listUsers(): Promise<Profile[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as Profile[];
  },

  async listAllNgos(status?: VerificationStatus): Promise<Ngo[]> {
    const supabase = getSupabaseClient();
    let query = supabase.from('ngos').select('*').order('created_at', { ascending: false });
    if (status) query = query.eq('verification_status', status);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as Ngo[];
  },

  async listAllCampaigns(status?: CampaignStatus): Promise<Campaign[]> {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('campaigns')
      .select('*, ngos(id, organization_name, verification_status)')
      .order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as Campaign[];
  },

  async listAllDonations(): Promise<Donation[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('donations')
      .select('*, campaigns(id, title), payments(*)')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as Donation[];
  },

  async listAllPayments(): Promise<Payment[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('payments')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as Payment[];
  },

  async listAllComplaints(): Promise<Complaint[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('complaints')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as Complaint[];
  },

  async listAuditLogs(limit = 100): Promise<AdminAuditLog[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as AdminAuditLog[];
  },

  async verifyNgo(ngoId: string, status: VerificationStatus, rejectionReason?: string) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-actions', {
      body: { action: 'verify_ngo', ngoId, status, rejectionReason },
    });
    if (error) throw error;
    return data;
  },

  async reviewCampaign(
    campaignId: string,
    status: Extract<CampaignStatus, 'Active' | 'Rejected' | 'Suspended' | 'Completed'>,
    reason?: string
  ) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-actions', {
      body: { action: 'review_campaign', campaignId, status, reason },
    });
    if (error) throw error;
    return data;
  },

  async manageUser(userId: string, updates: { isActive?: boolean; role?: UserRole }) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-actions', {
      body: { action: 'manage_user', userId, ...updates },
    });
    if (error) throw error;
    return data;
  },

  async resolveComplaint(
    complaintId: string,
    status: Extract<ComplaintStatus, 'Under Review' | 'Resolved' | 'Dismissed'>,
    adminNotes?: string
  ) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-actions', {
      body: { action: 'resolve_complaint', complaintId, status, adminNotes },
    });
    if (error) throw error;
    return data;
  },

  async verifyImpactReport(reportId: string) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('admin-actions', {
      body: { action: 'verify_impact_report', reportId },
    });
    if (error) throw error;
    return data;
  },
};
