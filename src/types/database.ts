export type UserRole = 'DONOR' | 'NGO' | 'ADMIN';

export type VerificationStatus =
  | 'Pending'
  | 'Verified'
  | 'Rejected'
  | 'Additional Information Required';

export type NgoDocumentType =
  | 'Registration Certificate'
  | '80G Certificate'
  | '12A Certificate'
  | 'PAN Card'
  | 'Trust Deed / MOA'
  | 'Annual Report'
  | 'Bank Proof'
  | 'Other';

export type CampaignCategory =
  | 'Education'
  | 'Healthcare'
  | 'Food and Hunger'
  | 'Child Welfare'
  | 'Environment'
  | 'Disaster Relief'
  | 'Animal Welfare'
  | 'Other';

export type CampaignStatus =
  | 'Draft'
  | 'Pending Review'
  | 'Active'
  | 'Completed'
  | 'Suspended'
  | 'Rejected';

export type DonationType = 'MONETARY' | 'ITEM';

export type MonetaryDonationStatus =
  | 'Initiated'
  | 'Pending Payment'
  | 'Successful'
  | 'Failed'
  | 'Refunded';

export type ItemCategory =
  | 'Clothes'
  | 'Food'
  | 'Books'
  | 'Educational Supplies'
  | 'Medicines'
  | 'Blankets'
  | 'Other Essentials';

export type ItemCondition = 'New' | 'Like New' | 'Gently Used';
export type DeliveryMethod = 'Drop-off' | 'Pickup Requested' | 'Courier';

export type ItemDonationStatus =
  | 'Submitted'
  | 'Accepted'
  | 'Rejected'
  | 'Collection Scheduled'
  | 'Received'
  | 'Distributed';

export type PaymentStatus = 'Created' | 'Authorized' | 'Captured' | 'Failed' | 'Refunded';

export type NotificationType =
  | 'DONATION_SUCCESS'
  | 'PAYMENT_FAILED'
  | 'NGO_VERIFICATION'
  | 'CAMPAIGN_UPDATE'
  | 'ITEM_ACCEPTED'
  | 'ITEM_COLLECTION_SCHEDULED'
  | 'ITEM_RECEIVED'
  | 'IMPACT_REPORT'
  | 'SYSTEM';

export type ComplaintStatus = 'Open' | 'Under Review' | 'Resolved' | 'Dismissed';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  avatar_url: string | null;
  address: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Ngo {
  id: string;
  owner_id: string;
  organization_name: string;
  registration_number: string;
  description: string | null;
  contact_email: string;
  contact_phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  logo_url: string | null;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  verified_at: string | null;
  verified_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface NgoDocument {
  id: string;
  ngo_id: string;
  document_type: NgoDocumentType;
  storage_path: string;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  uploaded_at: string;
}

export interface Campaign {
  id: string;
  ngo_id: string;
  title: string;
  description: string;
  category: CampaignCategory;
  target_amount: number;
  amount_raised: number;
  image_url: string | null;
  start_date: string;
  end_date: string;
  status: CampaignStatus;
  created_at: string;
  updated_at: string;
  ngos?: Pick<Ngo, 'id' | 'organization_name' | 'city' | 'state' | 'logo_url' | 'verification_status'>;
}

export interface Donation {
  id: string;
  donor_id: string;
  campaign_id: string;
  donation_type: DonationType;
  amount: number;
  currency: string;
  status: MonetaryDonationStatus;
  donor_message: string | null;
  receipt_number: string | null;
  created_at: string;
  campaigns?: Pick<Campaign, 'id' | 'title' | 'ngo_id' | 'image_url'>;
  payments?: Payment[];
}

export interface ItemRequest {
  id: string;
  campaign_id: string;
  item_name: string;
  item_category: ItemCategory;
  description: string | null;
  required_quantity: number;
  received_quantity: number;
  status: 'Open' | 'Partially Fulfilled' | 'Fulfilled' | 'Closed';
  created_at: string;
  campaigns?: Pick<Campaign, 'id' | 'title' | 'ngo_id'>;
}

export interface ItemDonation {
  id: string;
  donor_id: string;
  item_request_id: string;
  item_name: string;
  quantity: number;
  item_condition: ItemCondition;
  delivery_method: DeliveryMethod;
  status: ItemDonationStatus;
  collection_scheduled_at: string | null;
  received_at: string | null;
  distributed_at: string | null;
  notes: string | null;
  created_at: string;
  item_requests?: ItemRequest;
}

export interface Payment {
  id: string;
  donation_id: string;
  payment_gateway: string;
  gateway_order_id: string;
  gateway_payment_id: string | null;
  amount: number;
  currency: string;
  payment_status: PaymentStatus;
  signature_verified: boolean;
  idempotency_key: string | null;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface ImpactReport {
  id: string;
  ngo_id: string;
  campaign_id: string;
  title: string;
  description: string;
  distribution_details: string | null;
  image_url: string | null;
  amount_utilized: number;
  verification_badge: 'NGO Reported' | 'Independently Verified';
  verified_by: string | null;
  created_at: string;
  ngos?: Pick<Ngo, 'id' | 'organization_name' | 'logo_url'>;
  campaigns?: Pick<Campaign, 'id' | 'title'>;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  notification_type: NotificationType;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Review {
  id: string;
  donor_id: string;
  ngo_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface Complaint {
  id: string;
  user_id: string;
  campaign_id: string | null;
  subject: string;
  description: string;
  status: ComplaintStatus;
  admin_notes: string | null;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DonationStatusHistory {
  id: string;
  entity_type: DonationType;
  entity_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  reason: string | null;
  created_at: string;
}

export interface AdminAuditLog {
  id: string;
  admin_id: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
  created_at: string;
}
