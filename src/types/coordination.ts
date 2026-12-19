import type { DeliveryMethod, ItemCategory } from './database';

export type RequirementUrgency = 'Low' | 'Medium' | 'High' | 'Critical';
export type RequirementStatus = 'Draft' | 'Active' | 'Partially Fulfilled' | 'Fulfilled' | 'Closed';

export type ContributionStatus =
  | 'Submitted'
  | 'Accepted'
  | 'Rejected'
  | 'Collection Scheduled'
  | 'Received'
  | 'Distributed'
  | 'Fulfilment Confirmed';

export type FulfilmentStage =
  | 'Requirement Published'
  | 'Contribution Submitted'
  | 'Contribution Accepted'
  | 'Collection Scheduled'
  | 'Resource Received'
  | 'Resource Distributed'
  | 'Fulfilment Confirmed';

export type AlertType =
  | 'POTENTIAL_SURPLUS'
  | 'DUPLICATE_CONTRIBUTION'
  | 'ALREADY_FULFILLED'
  | 'OVERCOMMITMENT_PREVENTED'
  | 'DEADLINE_APPROACHING'
  | 'NO_CONTRIBUTIONS';

export interface NgoRequirement {
  id: string;
  ngo_id: string;
  campaign_id: string | null;
  title: string;
  resource_name: string;
  category: ItemCategory;
  description: string;
  required_quantity: number;
  committed_quantity: number;
  received_quantity: number;
  distributed_quantity: number;
  urgency: RequirementUrgency;
  location: string;
  required_by: string;
  image_url: string | null;
  status: RequirementStatus;
  created_at: string;
  updated_at: string;
  ngos?: {
    id: string;
    organization_name: string;
    city: string;
    state: string;
    verification_status: string;
  };
}

export interface RequirementContribution {
  id: string;
  requirement_id: string;
  donor_id: string;
  offered_quantity: number;
  accepted_quantity: number;
  received_quantity: number;
  distributed_quantity: number;
  delivery_method: DeliveryMethod;
  notes: string | null;
  status: ContributionStatus;
  created_at: string;
  updated_at: string;
  ngo_requirements?: NgoRequirement;
}

export interface RedistributionRecommendation {
  requirement: NgoRequirement;
  remaining_needed: number;
  recommended_quantity: number;
  match_score: number;
  explanation: string;
}

export interface RedistributionRequest {
  id: string;
  original_requirement_id: string;
  target_requirement_id: string;
  contribution_id: string | null;
  donor_id: string;
  proposed_quantity: number;
  match_score: number;
  match_explanation: string;
  donor_approval_status: 'Pending' | 'Approved' | 'Declined';
  original_ngo_approval_status: 'Pending' | 'Approved' | 'Declined' | 'Not Required';
  receiving_ngo_approval_status: 'Pending' | 'Approved' | 'Declined';
  status: 'Pending Approval' | 'Approved & Redirected' | 'Declined' | 'Cancelled';
  created_at: string;
}

export interface FulfilmentEvidence {
  id: string;
  contribution_id: string;
  fulfilment_stage: FulfilmentStage;
  description: string | null;
  evidence_storage_path: string | null;
  quantity_confirmed: number;
  submitted_by: string | null;
  verification_status: 'Platform Recorded' | 'NGO Reported' | 'Independently Verified';
  created_at: string;
}

export interface CoordinationAlert {
  id: string;
  requirement_id: string;
  contribution_id: string | null;
  alert_type: AlertType;
  description: string;
  excess_quantity: number;
  status: 'Open' | 'Acknowledged' | 'Resolved';
  created_at: string;
  ngo_requirements?: Pick<NgoRequirement, 'id' | 'title' | 'resource_name' | 'ngo_id'>;
}
