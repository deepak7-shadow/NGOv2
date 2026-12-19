import { getSupabaseClient, validateUploadFile } from '../lib/supabase';
import type {
  ContributionStatus,
  CoordinationAlert,
  FulfilmentEvidence,
  NgoRequirement,
  RedistributionRecommendation,
  RedistributionRequest,
  RequirementContribution,
  RequirementStatus,
  RequirementUrgency,
} from '../types/coordination';
import type { DeliveryMethod, ItemCategory } from '../types/database';

export const FULFILMENT_EVIDENCE_BUCKET = 'fulfilment-evidence';

export const coordinationService = {
  async listPublicRequirements(filters?: {
    category?: ItemCategory;
    urgency?: RequirementUrgency;
    search?: string;
  }): Promise<NgoRequirement[]> {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('ngo_requirements')
      .select('*, ngos(id, organization_name, city, state, verification_status)')
      .in('status', ['Active', 'Partially Fulfilled', 'Fulfilled'])
      .order('required_by', { ascending: true });

    if (filters?.category) query = query.eq('category', filters.category);
    if (filters?.urgency) query = query.eq('urgency', filters.urgency);
    if (filters?.search) query = query.ilike('title', `%${filters.search}%`);

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as NgoRequirement[];
  },

  async listNgoRequirements(ngoId: string): Promise<NgoRequirement[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ngo_requirements')
      .select('*')
      .eq('ngo_id', ngoId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as NgoRequirement[];
  },

  async listAllRequirements(): Promise<NgoRequirement[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ngo_requirements')
      .select('*, ngos(id, organization_name, city, state, verification_status)')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as NgoRequirement[];
  },

  async createRequirement(input: {
    ngo_id: string;
    title: string;
    resource_name: string;
    category: ItemCategory;
    description: string;
    required_quantity: number;
    urgency: RequirementUrgency;
    location: string;
    required_by: string;
    status: Extract<RequirementStatus, 'Draft' | 'Active'>;
  }): Promise<NgoRequirement> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ngo_requirements')
      .insert({
        ...input,
        committed_quantity: 0,
        received_quantity: 0,
        distributed_quantity: 0,
      })
      .select('*')
      .single();

    if (error) throw error;
    return data as NgoRequirement;
  },

  async updateRequirement(
    requirementId: string,
    updates: Partial<
      Pick<
        NgoRequirement,
        'title' | 'resource_name' | 'description' | 'required_quantity' | 'urgency' | 'location' | 'required_by' | 'status'
      >
    >
  ): Promise<NgoRequirement> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('ngo_requirements')
      .update(updates)
      .eq('id', requirementId)
      .select('*')
      .single();

    if (error) throw error;
    return data as NgoRequirement;
  },

  async submitContribution(input: {
    requirementId: string;
    offeredQuantity: number;
    deliveryMethod: DeliveryMethod;
    notes?: string;
  }) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<{
      contribution: RequirementContribution;
      remaining_needed: number;
      excess_quantity: number;
      alerts: Array<{ alert_type: string; description: string; excess_quantity?: number }>;
    }>('coordination-engine', {
      body: {
        action: 'contribute',
        ...input,
      },
    });
    if (error) throw error;
    return data!;
  },

  async listMyContributions(): Promise<RequirementContribution[]> {
    const supabase = getSupabaseClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return [];

    const { data, error } = await supabase
      .from('requirement_contributions')
      .select('*, ngo_requirements(*, ngos(id, organization_name, city, state, verification_status))')
      .eq('donor_id', userRes.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as RequirementContribution[];
  },

  async listRequirementContributions(requirementIds: string[]): Promise<RequirementContribution[]> {
    if (requirementIds.length === 0) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('requirement_contributions')
      .select('*, ngo_requirements(id, title, resource_name, ngo_id)')
      .in('requirement_id', requirementIds)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as RequirementContribution[];
  },

  async recommendRedistribution(requirementId: string, excessQuantity: number) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<{
      recommendations: RedistributionRecommendation[];
      scoring_mode: string;
    }>('coordination-engine', {
      body: {
        action: 'recommend_redistribution',
        requirementId,
        excessQuantity,
      },
    });
    if (error) throw error;
    return data!;
  },

  async suggestRedistribution(input: {
    originalRequirementId: string;
    targetRequirementId: string;
    contributionId: string;
    proposedQuantity: number;
    matchScore: number;
    matchExplanation: string;
  }) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<{ redistribution: RedistributionRequest }>(
      'coordination-engine',
      {
        body: {
          action: 'suggest_redistribution',
          ...input,
        },
      }
    );
    if (error) throw error;
    return data!.redistribution;
  },

  async respondRedistribution(redistributionId: string, decision: 'Approved' | 'Declined') {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<{ redistribution: RedistributionRequest }>(
      'coordination-engine',
      {
        body: {
          action: 'respond_redistribution',
          redistributionId,
          decision,
        },
      }
    );
    if (error) throw error;
    return data!.redistribution;
  },

  async listRedistributionRequests(): Promise<RedistributionRequest[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('redistribution_requests')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as RedistributionRequest[];
  },

  async updateFulfilment(input: {
    contributionId: string;
    newStatus: ContributionStatus;
    confirmedQuantity?: number;
    description?: string;
    evidencePath?: string;
  }) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('coordination-engine', {
      body: {
        action: 'update_fulfilment',
        ...input,
      },
    });
    if (error) throw error;
    return data;
  },

  async uploadFulfilmentEvidence(ngoId: string, contributionId: string, file: File): Promise<string> {
    validateUploadFile(
      file,
      ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
      10 * 1024 * 1024
    );
    const supabase = getSupabaseClient();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${ngoId}/${contributionId}/${Date.now()}-${safeName}`;

    const { error } = await supabase.storage
      .from(FULFILMENT_EVIDENCE_BUCKET)
      .upload(path, file, { upsert: false });

    if (error) throw error;
    return path;
  },

  async getSignedEvidenceUrl(storagePath: string): Promise<string> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.storage
      .from(FULFILMENT_EVIDENCE_BUCKET)
      .createSignedUrl(storagePath, 300);
    if (error) throw error;
    return data.signedUrl;
  },

  async listFulfilmentEvidence(contributionId: string): Promise<FulfilmentEvidence[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('fulfilment_evidence')
      .select('*')
      .eq('contribution_id', contributionId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data ?? []) as FulfilmentEvidence[];
  },

  async listCoordinationAlerts(): Promise<CoordinationAlert[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('coordination_alerts')
      .select('*, ngo_requirements(id, title, resource_name, ngo_id)')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data ?? []) as CoordinationAlert[];
  },

  async evaluateAlerts() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke('coordination-engine', {
      body: { action: 'evaluate_alerts' },
    });
    if (error) throw error;
    return data;
  },
};
