-- =============================================================================
-- HOPE SPHERE - MIGRATION 001: INITIAL DATABASE SCHEMA, TRIGGERS & FUNCTIONS
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- HELPER TRIGGER FUNCTION: updated_at
-- =============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- A. PROFILES
-- =============================================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'DONOR' CHECK (role IN ('DONOR', 'NGO', 'ADMIN')),
  avatar_url TEXT,
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_profiles_role ON public.profiles(role);
CREATE INDEX idx_profiles_email ON public.profiles(email);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- SECURE USER SIGNUP TRIGGER
-- Never allow self-registration as ADMIN. Only DONOR or NGO can be selected at
-- signup; any other or missing value defaults strictly to DONOR.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  requested_role TEXT;
  assigned_role TEXT;
  user_full_name TEXT;
BEGIN
  requested_role := upper(coalesce(NEW.raw_user_meta_data->>'requested_role', 'DONOR'));

  -- Strict server-side role assignment: ADMIN can NEVER be self-assigned
  IF requested_role = 'NGO' THEN
    assigned_role := 'NGO';
  ELSE
    assigned_role := 'DONOR';
  END IF;

  user_full_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(coalesce(NEW.email, 'User'), '@', 1)
  );

  INSERT INTO public.profiles (id, full_name, email, phone, role)
  VALUES (
    NEW.id,
    user_full_name,
    NEW.email,
    nullif(trim(NEW.raw_user_meta_data->>'phone'), ''),
    assigned_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- B. NGOS
-- =============================================================================
CREATE TABLE public.ngos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_name TEXT NOT NULL CHECK (char_length(trim(organization_name)) >= 2),
  registration_number TEXT NOT NULL UNIQUE,
  description TEXT,
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL CHECK (pincode ~ '^[0-9]{5,10}$'),
  logo_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (verification_status IN (
      'Pending',
      'Verified',
      'Rejected',
      'Additional Information Required'
    )),
  rejection_reason TEXT,
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ngos_owner_id ON public.ngos(owner_id);
CREATE INDEX idx_ngos_verification_status ON public.ngos(verification_status);
CREATE INDEX idx_ngos_city_state ON public.ngos(city, state);

CREATE TRIGGER trg_ngos_updated_at
  BEFORE UPDATE ON public.ngos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- C. NGO DOCUMENTS
-- =============================================================================
CREATE TABLE public.ngo_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngo_id UUID NOT NULL REFERENCES public.ngos(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (document_type IN (
    'Registration Certificate',
    '80G Certificate',
    '12A Certificate',
    'PAN Card',
    'Trust Deed / MOA',
    'Annual Report',
    'Bank Proof',
    'Other'
  )),
  storage_path TEXT NOT NULL UNIQUE,
  verification_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (verification_status IN (
      'Pending',
      'Verified',
      'Rejected',
      'Additional Information Required'
    )),
  rejection_reason TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ngo_documents_ngo_id ON public.ngo_documents(ngo_id);
CREATE INDEX idx_ngo_documents_status ON public.ngo_documents(verification_status);

-- =============================================================================
-- D. CAMPAIGNS
-- =============================================================================
CREATE TABLE public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngo_id UUID NOT NULL REFERENCES public.ngos(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 10),
  category TEXT NOT NULL CHECK (category IN (
    'Education',
    'Healthcare',
    'Food and Hunger',
    'Child Welfare',
    'Environment',
    'Disaster Relief',
    'Animal Welfare',
    'Other'
  )),
  target_amount NUMERIC(12, 2) NOT NULL CHECK (target_amount > 0),
  amount_raised NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (amount_raised >= 0),
  image_url TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL CHECK (end_date >= start_date),
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN (
    'Draft',
    'Pending Review',
    'Active',
    'Completed',
    'Suspended',
    'Rejected'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_campaigns_ngo_id ON public.campaigns(ngo_id);
CREATE INDEX idx_campaigns_status ON public.campaigns(status);
CREATE INDEX idx_campaigns_category ON public.campaigns(category);
CREATE INDEX idx_campaigns_dates ON public.campaigns(start_date, end_date);

CREATE TRIGGER trg_campaigns_updated_at
  BEFORE UPDATE ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enforce that only Verified NGOs can create or publish non-Draft campaigns
CREATE OR REPLACE FUNCTION public.enforce_verified_ngo_campaign()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  ngo_status TEXT;
BEGIN
  SELECT verification_status INTO ngo_status
  FROM public.ngos
  WHERE id = NEW.ngo_id;

  IF ngo_status IS NULL THEN
    RAISE EXCEPTION 'NGO not found';
  END IF;

  IF NEW.status IN ('Pending Review', 'Active', 'Completed') AND ngo_status <> 'Verified' THEN
    RAISE EXCEPTION 'Only verified NGOs can publish or activate campaigns (current NGO status: %)', ngo_status;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_campaigns_verified_ngo
  BEFORE INSERT OR UPDATE ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_ngo_campaign();

-- =============================================================================
-- E. DONATIONS
-- =============================================================================
CREATE TABLE public.donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE RESTRICT,
  donation_type TEXT NOT NULL DEFAULT 'MONETARY' CHECK (donation_type IN ('MONETARY', 'ITEM')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
  status TEXT NOT NULL DEFAULT 'Initiated' CHECK (status IN (
    'Initiated',
    'Pending Payment',
    'Successful',
    'Failed',
    'Refunded'
  )),
  donor_message TEXT,
  receipt_number TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_donations_donor_id ON public.donations(donor_id);
CREATE INDEX idx_donations_campaign_id ON public.donations(campaign_id);
CREATE INDEX idx_donations_status ON public.donations(status);
CREATE INDEX idx_donations_created_at ON public.donations(created_at DESC);

-- =============================================================================
-- F. ITEM REQUESTS
-- =============================================================================
CREATE TABLE public.item_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL CHECK (char_length(trim(item_name)) >= 2),
  item_category TEXT NOT NULL DEFAULT 'Other Essentials' CHECK (item_category IN (
    'Clothes',
    'Food',
    'Books',
    'Educational Supplies',
    'Medicines',
    'Blankets',
    'Other Essentials'
  )),
  description TEXT,
  required_quantity INTEGER NOT NULL CHECK (required_quantity > 0),
  received_quantity INTEGER NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN (
    'Open',
    'Partially Fulfilled',
    'Fulfilled',
    'Closed'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_item_requests_campaign_id ON public.item_requests(campaign_id);
CREATE INDEX idx_item_requests_status ON public.item_requests(status);

-- =============================================================================
-- G. ITEM DONATIONS
-- =============================================================================
CREATE TABLE public.item_donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  item_request_id UUID NOT NULL REFERENCES public.item_requests(id) ON DELETE RESTRICT,
  item_name TEXT NOT NULL CHECK (char_length(trim(item_name)) >= 2),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  item_condition TEXT NOT NULL CHECK (item_condition IN ('New', 'Like New', 'Gently Used')),
  delivery_method TEXT NOT NULL CHECK (delivery_method IN ('Drop-off', 'Pickup Requested', 'Courier')),
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN (
    'Submitted',
    'Accepted',
    'Rejected',
    'Collection Scheduled',
    'Received',
    'Distributed'
  )),
  collection_scheduled_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  distributed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_item_donations_donor_id ON public.item_donations(donor_id);
CREATE INDEX idx_item_donations_request_id ON public.item_donations(item_request_id);
CREATE INDEX idx_item_donations_status ON public.item_donations(status);

-- =============================================================================
-- H. PAYMENTS
-- =============================================================================
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE RESTRICT,
  payment_gateway TEXT NOT NULL DEFAULT 'razorpay',
  gateway_order_id TEXT NOT NULL UNIQUE,
  gateway_payment_id TEXT UNIQUE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
  payment_status TEXT NOT NULL DEFAULT 'Created' CHECK (payment_status IN (
    'Created',
    'Authorized',
    'Captured',
    'Failed',
    'Refunded'
  )),
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  idempotency_key TEXT UNIQUE,
  failure_reason TEXT,
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_donation_id ON public.payments(donation_id);
CREATE INDEX idx_payments_gateway_order_id ON public.payments(gateway_order_id);
CREATE INDEX idx_payments_status ON public.payments(payment_status);

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- I. IMPACT REPORTS
-- =============================================================================
CREATE TABLE public.impact_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngo_id UUID NOT NULL REFERENCES public.ngos(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 10),
  distribution_details TEXT,
  image_url TEXT,
  amount_utilized NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (amount_utilized >= 0),
  verification_badge TEXT NOT NULL DEFAULT 'NGO Reported'
    CHECK (verification_badge IN ('NGO Reported', 'Independently Verified')),
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_impact_reports_ngo_id ON public.impact_reports(ngo_id);
CREATE INDEX idx_impact_reports_campaign_id ON public.impact_reports(campaign_id);

-- =============================================================================
-- J. NOTIFICATIONS
-- =============================================================================
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL CHECK (notification_type IN (
    'DONATION_SUCCESS',
    'PAYMENT_FAILED',
    'NGO_VERIFICATION',
    'CAMPAIGN_UPDATE',
    'ITEM_ACCEPTED',
    'ITEM_COLLECTION_SCHEDULED',
    'ITEM_RECEIVED',
    'IMPACT_REPORT',
    'SYSTEM'
  )),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX idx_notifications_unread ON public.notifications(user_id, is_read) WHERE is_read = FALSE;

-- =============================================================================
-- K. REVIEWS
-- =============================================================================
CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ngo_id UUID NOT NULL REFERENCES public.ngos(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (donor_id, ngo_id)
);

CREATE INDEX idx_reviews_ngo_id ON public.reviews(ngo_id);

-- =============================================================================
-- L. COMPLAINTS
-- =============================================================================
CREATE TABLE public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
  subject TEXT NOT NULL CHECK (char_length(trim(subject)) >= 3),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 10),
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN (
    'Open',
    'Under Review',
    'Resolved',
    'Dismissed'
  )),
  admin_notes TEXT,
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_complaints_user_id ON public.complaints(user_id);
CREATE INDEX idx_complaints_status ON public.complaints(status);

CREATE TRIGGER trg_complaints_updated_at
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- M. DONATION STATUS HISTORY (AUDIT TRAIL)
-- =============================================================================
CREATE TABLE public.donation_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('MONETARY', 'ITEM')),
  entity_id UUID NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_donation_status_history_entity ON public.donation_status_history(entity_type, entity_id);

-- Automatically log monetary donation status changes
CREATE OR REPLACE FUNCTION public.log_monetary_donation_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.donation_status_history (entity_type, entity_id, previous_status, new_status, changed_by)
    VALUES (
      'MONETARY',
      NEW.id,
      CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END,
      NEW.status,
      auth.uid()
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_donations_status_history
  AFTER INSERT OR UPDATE OF status ON public.donations
  FOR EACH ROW EXECUTE FUNCTION public.log_monetary_donation_status();

-- Automatically log item donation status changes & update received_quantity ONLY on 'Received'
CREATE OR REPLACE FUNCTION public.log_item_donation_status_and_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  req_record RECORD;
  new_received INTEGER;
BEGIN
  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.donation_status_history (entity_type, entity_id, previous_status, new_status, changed_by)
    VALUES (
      'ITEM',
      NEW.id,
      CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END,
      NEW.status,
      auth.uid()
    );
  END IF;

  -- Only increment item_requests.received_quantity when NGO confirms actual receipt
  IF TG_OP = 'UPDATE'
     AND OLD.status <> 'Received'
     AND OLD.status <> 'Distributed'
     AND NEW.status = 'Received' THEN

    UPDATE public.item_requests
    SET received_quantity = received_quantity + NEW.quantity
    WHERE id = NEW.item_request_id
    RETURNING required_quantity, received_quantity INTO req_record;

    IF FOUND THEN
      new_received := req_record.received_quantity;
      UPDATE public.item_requests
      SET status = CASE
        WHEN new_received >= req_record.required_quantity THEN 'Fulfilled'
        WHEN new_received > 0 THEN 'Partially Fulfilled'
        ELSE 'Open'
      END
      WHERE id = NEW.item_request_id AND status <> 'Closed';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_item_donations_status_history
  AFTER INSERT OR UPDATE OF status ON public.item_donations
  FOR EACH ROW EXECUTE FUNCTION public.log_item_donation_status_and_sync();

-- =============================================================================
-- N. ADMIN AUDIT LOGS
-- =============================================================================
CREATE TABLE public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_admin_audit_logs_admin_id ON public.admin_audit_logs(admin_id);
CREATE INDEX idx_admin_audit_logs_target ON public.admin_audit_logs(target_type, target_id);
CREATE INDEX idx_admin_audit_logs_created_at ON public.admin_audit_logs(created_at DESC);

-- =============================================================================
-- ATOMIC SERVER-SIDE PAYMENT SETTLEMENT RPC (Idempotent)
-- Called ONLY by Edge Functions using service_role.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.process_verified_payment(
  p_gateway_order_id TEXT,
  p_gateway_payment_id TEXT,
  p_signature_verified BOOLEAN,
  p_raw_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment RECORD;
  v_donation RECORD;
  v_campaign RECORD;
  v_ngo RECORD;
  v_receipt TEXT;
BEGIN
  -- Lock payment row to prevent concurrent duplicate processing
  SELECT * INTO v_payment
  FROM public.payments
  WHERE gateway_order_id = p_gateway_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment order not found: %', p_gateway_order_id;
  END IF;

  -- Idempotency guard: if already captured, return immediately without double-counting
  IF v_payment.payment_status = 'Captured' THEN
    SELECT * INTO v_donation FROM public.donations WHERE id = v_payment.donation_id;
    RETURN jsonb_build_object(
      'idempotent', true,
      'payment_id', v_payment.id,
      'donation_id', v_payment.donation_id,
      'receipt_number', v_donation.receipt_number,
      'status', 'Successful'
    );
  END IF;

  IF NOT p_signature_verified THEN
    RAISE EXCEPTION 'Cannot settle payment without verified signature';
  END IF;

  -- Lock donation row
  SELECT * INTO v_donation
  FROM public.donations
  WHERE id = v_payment.donation_id
  FOR UPDATE;

  v_receipt := coalesce(
    v_donation.receipt_number,
    'HS-' || to_char(NOW(), 'YYYYMMDD') || '-' || upper(substr(replace(v_donation.id::text, '-', ''), 1, 8))
  );

  -- Update payment
  UPDATE public.payments
  SET
    gateway_payment_id = p_gateway_payment_id,
    payment_status = 'Captured',
    signature_verified = TRUE,
    raw_payload = p_raw_payload
  WHERE id = v_payment.id;

  -- Update donation
  UPDATE public.donations
  SET
    status = 'Successful',
    receipt_number = v_receipt
  WHERE id = v_donation.id;

  -- Atomically increment campaign amount_raised
  UPDATE public.campaigns
  SET amount_raised = amount_raised + v_payment.amount
  WHERE id = v_donation.campaign_id
  RETURNING * INTO v_campaign;

  -- Fetch NGO owner for notification
  SELECT * INTO v_ngo FROM public.ngos WHERE id = v_campaign.ngo_id;

  -- Notify Donor
  INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
  VALUES (
    v_donation.donor_id,
    'Donation Successful',
    format('Thank you! Your donation of %s %s to "%s" has been confirmed. Receipt: %s',
      v_payment.currency, v_payment.amount, v_campaign.title, v_receipt),
    'DONATION_SUCCESS',
    jsonb_build_object('donation_id', v_donation.id, 'campaign_id', v_campaign.id, 'receipt_number', v_receipt)
  );

  -- Notify NGO Owner
  IF v_ngo.owner_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
    VALUES (
      v_ngo.owner_id,
      'New Donation Received',
      format('Your campaign "%s" received a verified donation of %s %s.',
        v_campaign.title, v_payment.currency, v_payment.amount),
      'DONATION_SUCCESS',
      jsonb_build_object('donation_id', v_donation.id, 'campaign_id', v_campaign.id)
    );
  END IF;

  RETURN jsonb_build_object(
    'idempotent', false,
    'payment_id', v_payment.id,
    'donation_id', v_donation.id,
    'receipt_number', v_receipt,
    'campaign_amount_raised', v_campaign.amount_raised,
    'status', 'Successful'
  );
END;
$$;
