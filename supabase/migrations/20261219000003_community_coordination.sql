-- =============================================================================
-- HOPE SPHERE - MIGRATION 003: AI-POWERED COMMUNITY NEED COORDINATION ENGINE
-- Extends the existing schema without altering existing tables/data.
-- =============================================================================

-- Extend notifications.notification_type check constraint safely
ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_notification_type_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_notification_type_check
  CHECK (notification_type IN (
    'DONATION_SUCCESS',
    'PAYMENT_FAILED',
    'NGO_VERIFICATION',
    'CAMPAIGN_UPDATE',
    'ITEM_ACCEPTED',
    'ITEM_COLLECTION_SCHEDULED',
    'ITEM_RECEIVED',
    'IMPACT_REPORT',
    'SYSTEM',
    'COORDINATION_ALERT',
    'REDISTRIBUTION_REQUEST',
    'FULFILMENT_UPDATE'
  ));

-- =============================================================================
-- 1. NGO REQUIREMENTS (LIVE REQUIREMENT RECORDS)
-- =============================================================================
CREATE TABLE public.ngo_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngo_id UUID NOT NULL REFERENCES public.ngos(id) ON DELETE CASCADE,
  campaign_id UUID REFERENCES public.campaigns(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  resource_name TEXT NOT NULL CHECK (char_length(trim(resource_name)) >= 2),
  category TEXT NOT NULL DEFAULT 'Other Essentials' CHECK (category IN (
    'Clothes',
    'Food',
    'Books',
    'Educational Supplies',
    'Medicines',
    'Blankets',
    'Other Essentials'
  )),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 5),
  required_quantity INTEGER NOT NULL CHECK (required_quantity > 0),
  committed_quantity INTEGER NOT NULL DEFAULT 0 CHECK (committed_quantity >= 0),
  received_quantity INTEGER NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  distributed_quantity INTEGER NOT NULL DEFAULT 0 CHECK (distributed_quantity >= 0),
  urgency TEXT NOT NULL DEFAULT 'Medium' CHECK (urgency IN ('Low', 'Medium', 'High', 'Critical')),
  location TEXT NOT NULL CHECK (char_length(trim(location)) >= 2),
  required_by DATE NOT NULL,
  image_url TEXT,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN (
    'Draft',
    'Active',
    'Partially Fulfilled',
    'Fulfilled',
    'Closed'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ngo_requirements_ngo_id ON public.ngo_requirements(ngo_id);
CREATE INDEX idx_ngo_requirements_status ON public.ngo_requirements(status);
CREATE INDEX idx_ngo_requirements_urgency ON public.ngo_requirements(urgency);
CREATE INDEX idx_ngo_requirements_required_by ON public.ngo_requirements(required_by);

CREATE TRIGGER trg_ngo_requirements_updated_at
  BEFORE UPDATE ON public.ngo_requirements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enforce that only Verified NGOs can publish public requirements
CREATE OR REPLACE FUNCTION public.enforce_verified_ngo_requirement()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_ngo_status TEXT;
BEGIN
  SELECT verification_status INTO v_ngo_status
  FROM public.ngos
  WHERE id = NEW.ngo_id;

  IF v_ngo_status IS NULL THEN
    RAISE EXCEPTION 'NGO not found';
  END IF;

  IF NEW.status IN ('Active', 'Partially Fulfilled', 'Fulfilled') AND v_ngo_status <> 'Verified' THEN
    RAISE EXCEPTION 'Only verified NGOs can publish public requirements (current NGO status: %)', v_ngo_status;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ngo_requirements_verified_ngo
  BEFORE INSERT OR UPDATE ON public.ngo_requirements
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_ngo_requirement();

-- =============================================================================
-- 2. REQUIREMENT CONTRIBUTIONS (MULTI-DONOR CONTRIBUTION POOLING)
-- =============================================================================
CREATE TABLE public.requirement_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requirement_id UUID NOT NULL REFERENCES public.ngo_requirements(id) ON DELETE CASCADE,
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  offered_quantity INTEGER NOT NULL CHECK (offered_quantity > 0),
  accepted_quantity INTEGER NOT NULL DEFAULT 0 CHECK (accepted_quantity >= 0),
  received_quantity INTEGER NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  distributed_quantity INTEGER NOT NULL DEFAULT 0 CHECK (distributed_quantity >= 0),
  delivery_method TEXT NOT NULL DEFAULT 'Drop-off' CHECK (delivery_method IN ('Drop-off', 'Pickup Requested', 'Courier')),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN (
    'Submitted',
    'Accepted',
    'Rejected',
    'Collection Scheduled',
    'Received',
    'Distributed',
    'Fulfilment Confirmed'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_req_contributions_req_id ON public.requirement_contributions(requirement_id);
CREATE INDEX idx_req_contributions_donor_id ON public.requirement_contributions(donor_id);
CREATE INDEX idx_req_contributions_status ON public.requirement_contributions(status);

CREATE TRIGGER trg_req_contributions_updated_at
  BEFORE UPDATE ON public.requirement_contributions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 3. REDISTRIBUTION REQUESTS (INTELLIGENT REDIRECTION APPROVAL WORKFLOW)
-- =============================================================================
CREATE TABLE public.redistribution_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_requirement_id UUID NOT NULL REFERENCES public.ngo_requirements(id) ON DELETE CASCADE,
  target_requirement_id UUID NOT NULL REFERENCES public.ngo_requirements(id) ON DELETE CASCADE,
  contribution_id UUID REFERENCES public.requirement_contributions(id) ON DELETE SET NULL,
  donor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  proposed_quantity INTEGER NOT NULL CHECK (proposed_quantity > 0),
  match_score NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (match_score >= 0 AND match_score <= 100),
  match_explanation TEXT NOT NULL,
  donor_approval_status TEXT NOT NULL DEFAULT 'Pending' CHECK (donor_approval_status IN ('Pending', 'Approved', 'Declined')),
  original_ngo_approval_status TEXT NOT NULL DEFAULT 'Pending' CHECK (original_ngo_approval_status IN ('Pending', 'Approved', 'Declined', 'Not Required')),
  receiving_ngo_approval_status TEXT NOT NULL DEFAULT 'Pending' CHECK (receiving_ngo_approval_status IN ('Pending', 'Approved', 'Declined')),
  status TEXT NOT NULL DEFAULT 'Pending Approval' CHECK (status IN (
    'Pending Approval',
    'Approved & Redirected',
    'Declined',
    'Cancelled'
  )),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (original_requirement_id <> target_requirement_id)
);

CREATE INDEX idx_redistribution_donor_id ON public.redistribution_requests(donor_id);
CREATE INDEX idx_redistribution_orig_req ON public.redistribution_requests(original_requirement_id);
CREATE INDEX idx_redistribution_target_req ON public.redistribution_requests(target_requirement_id);
CREATE INDEX idx_redistribution_status ON public.redistribution_requests(status);

CREATE TRIGGER trg_redistribution_requests_updated_at
  BEFORE UPDATE ON public.redistribution_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 4. FULFILMENT EVIDENCE (7-STAGE END-TO-END AUDIT TRAIL)
-- =============================================================================
CREATE TABLE public.fulfilment_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contribution_id UUID NOT NULL REFERENCES public.requirement_contributions(id) ON DELETE CASCADE,
  fulfilment_stage TEXT NOT NULL CHECK (fulfilment_stage IN (
    'Requirement Published',
    'Contribution Submitted',
    'Contribution Accepted',
    'Collection Scheduled',
    'Resource Received',
    'Resource Distributed',
    'Fulfilment Confirmed'
  )),
  description TEXT,
  evidence_storage_path TEXT,
  quantity_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (quantity_confirmed >= 0),
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verification_status TEXT NOT NULL DEFAULT 'Platform Recorded' CHECK (verification_status IN (
    'Platform Recorded',
    'NGO Reported',
    'Independently Verified'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_fulfilment_evidence_contrib_id ON public.fulfilment_evidence(contribution_id);
CREATE INDEX idx_fulfilment_evidence_stage ON public.fulfilment_evidence(fulfilment_stage);

-- =============================================================================
-- 5. COORDINATION ALERTS (SURPLUS, DUPLICATE, OVERCOMMITMENT & DEADLINES)
-- =============================================================================
CREATE TABLE public.coordination_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requirement_id UUID NOT NULL REFERENCES public.ngo_requirements(id) ON DELETE CASCADE,
  contribution_id UUID REFERENCES public.requirement_contributions(id) ON DELETE SET NULL,
  alert_type TEXT NOT NULL CHECK (alert_type IN (
    'POTENTIAL_SURPLUS',
    'DUPLICATE_CONTRIBUTION',
    'ALREADY_FULFILLED',
    'OVERCOMMITMENT_PREVENTED',
    'DEADLINE_APPROACHING',
    'NO_CONTRIBUTIONS'
  )),
  description TEXT NOT NULL,
  excess_quantity INTEGER NOT NULL DEFAULT 0 CHECK (excess_quantity >= 0),
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Acknowledged', 'Resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_coordination_alerts_req_id ON public.coordination_alerts(requirement_id);
CREATE INDEX idx_coordination_alerts_status ON public.coordination_alerts(status);

-- =============================================================================
-- HELPER FUNCTION FOR OWNERSHIP
-- =============================================================================
CREATE OR REPLACE FUNCTION public.owns_requirement(p_requirement_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.ngo_requirements r
    JOIN public.ngos n ON n.id = r.ngo_id
    WHERE r.id = p_requirement_id AND n.owner_id = auth.uid()
  );
$$;

-- =============================================================================
-- ATOMIC SERVER-SIDE CONTRIBUTION SUBMISSION WITH SURPLUS & DUPLICATE DETECTION
-- =============================================================================
CREATE OR REPLACE FUNCTION public.submit_requirement_contribution(
  p_requirement_id UUID,
  p_donor_id UUID,
  p_offered_quantity INTEGER,
  p_delivery_method TEXT DEFAULT 'Drop-off',
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req RECORD;
  v_ngo RECORD;
  v_remaining INTEGER;
  v_excess INTEGER := 0;
  v_duplicate_count INTEGER := 0;
  v_contrib RECORD;
  v_alerts JSONB := '[]'::jsonb;
  v_alert_msg TEXT;
BEGIN
  IF p_offered_quantity IS NULL OR p_offered_quantity <= 0 THEN
    RAISE EXCEPTION 'Offered quantity must be greater than zero';
  END IF;

  -- Lock requirement row to prevent concurrent overcommitment races
  SELECT * INTO v_req
  FROM public.ngo_requirements
  WHERE id = p_requirement_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Requirement not found';
  END IF;

  IF v_req.status IN ('Draft', 'Closed') THEN
    RAISE EXCEPTION 'Requirement is not open for contributions';
  END IF;

  SELECT * INTO v_ngo FROM public.ngos WHERE id = v_req.ngo_id;
  IF v_ngo.verification_status <> 'Verified' THEN
    RAISE EXCEPTION 'Cannot contribute to unverified NGO requirement';
  END IF;

  v_remaining := GREATEST(0, v_req.required_quantity - v_req.committed_quantity);

  -- Check duplicate submission (same donor, same requirement, same quantity in last 24h)
  SELECT COUNT(*) INTO v_duplicate_count
  FROM public.requirement_contributions
  WHERE requirement_id = p_requirement_id
    AND donor_id = p_donor_id
    AND offered_quantity = p_offered_quantity
    AND status IN ('Submitted', 'Accepted')
    AND created_at >= NOW() - INTERVAL '24 hours';

  -- Insert contribution (remains 'Submitted' until NGO accepts; does NOT increment received_quantity)
  INSERT INTO public.requirement_contributions (
    requirement_id, donor_id, offered_quantity, delivery_method, notes, status
  )
  VALUES (
    p_requirement_id, p_donor_id, p_offered_quantity, coalesce(p_delivery_method, 'Drop-off'), p_notes, 'Submitted'
  )
  RETURNING * INTO v_contrib;

  -- Record Platform-recorded fulfilment timeline stages
  INSERT INTO public.fulfilment_evidence (contribution_id, fulfilment_stage, description, quantity_confirmed, submitted_by, verification_status)
  VALUES (
    v_contrib.id,
    'Contribution Submitted',
    format('Donor offered %s %s.', p_offered_quantity, v_req.resource_name),
    p_offered_quantity,
    p_donor_id,
    'Platform Recorded'
  );

  -- Duplicate alert
  IF v_duplicate_count > 0 THEN
    v_alert_msg := format(
      'Duplicate contribution detected: donor already submitted %s %s for "%s" within 24 hours.',
      p_offered_quantity, v_req.resource_name, v_req.title
    );
    INSERT INTO public.coordination_alerts (requirement_id, contribution_id, alert_type, description, excess_quantity)
    VALUES (p_requirement_id, v_contrib.id, 'DUPLICATE_CONTRIBUTION', v_alert_msg, 0);
    v_alerts := v_alerts || jsonb_build_object('alert_type', 'DUPLICATE_CONTRIBUTION', 'description', v_alert_msg);
  END IF;

  -- Already fulfilled or Potential surplus alert
  IF v_remaining = 0 THEN
    v_excess := p_offered_quantity;
    v_alert_msg := format(
      'Requirement "%s" is already fulfilled (%s/%s committed). All %s offered %s represent potential surplus available for Smart Resource Redistribution.',
      v_req.title, v_req.committed_quantity, v_req.required_quantity, v_excess, v_req.resource_name
    );
    INSERT INTO public.coordination_alerts (requirement_id, contribution_id, alert_type, description, excess_quantity)
    VALUES (p_requirement_id, v_contrib.id, 'ALREADY_FULFILLED', v_alert_msg, v_excess);
    v_alerts := v_alerts || jsonb_build_object('alert_type', 'ALREADY_FULFILLED', 'description', v_alert_msg, 'excess_quantity', v_excess);
  ELSIF p_offered_quantity > v_remaining THEN
    v_excess := p_offered_quantity - v_remaining;
    v_alert_msg := format(
      'Potential surplus detected. This requirement needs only %s additional %s. We recommend allocating the remaining %s to another NGO with an unmet requirement.',
      v_remaining, v_req.resource_name, v_excess
    );
    INSERT INTO public.coordination_alerts (requirement_id, contribution_id, alert_type, description, excess_quantity)
    VALUES (p_requirement_id, v_contrib.id, 'POTENTIAL_SURPLUS', v_alert_msg, v_excess);
    v_alerts := v_alerts || jsonb_build_object('alert_type', 'POTENTIAL_SURPLUS', 'description', v_alert_msg, 'excess_quantity', v_excess, 'remaining_needed', v_remaining);
  END IF;

  -- Notify NGO owner
  INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
  VALUES (
    v_ngo.owner_id,
    'New Community Contribution Offered',
    format('A donor offered %s %s for "%s". Review and accept in Contribution Pool.',
      p_offered_quantity, v_req.resource_name, v_req.title),
    'COORDINATION_ALERT',
    jsonb_build_object('requirement_id', v_req.id, 'contribution_id', v_contrib.id, 'excess_quantity', v_excess)
  );

  -- Notify Donor if surplus detected
  IF v_excess > 0 THEN
    INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
    VALUES (
      p_donor_id,
      'Potential Surplus Detected',
      v_alert_msg,
      'COORDINATION_ALERT',
      jsonb_build_object('requirement_id', v_req.id, 'contribution_id', v_contrib.id, 'excess_quantity', v_excess)
    );
  END IF;

  RETURN jsonb_build_object(
    'contribution', to_jsonb(v_contrib),
    'remaining_needed', v_remaining,
    'excess_quantity', v_excess,
    'alerts', v_alerts
  );
END;
$$;

-- =============================================================================
-- ATOMIC SERVER-SIDE FULFILMENT & QUANTITY PROGRESSION RPC
-- Prevents overcommitment and keeps committed / received / distributed separate.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.update_contribution_fulfilment(
  p_contribution_id UUID,
  p_actor_id UUID,
  p_new_status TEXT,
  p_confirmed_quantity INTEGER DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_evidence_path TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contrib RECORD;
  v_req RECORD;
  v_ngo RECORD;
  v_remaining INTEGER;
  v_qty INTEGER;
  v_stage TEXT;
  v_verif_status TEXT := 'Platform Recorded';
BEGIN
  SELECT * INTO v_contrib
  FROM public.requirement_contributions
  WHERE id = p_contribution_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contribution not found';
  END IF;

  SELECT * INTO v_req
  FROM public.ngo_requirements
  WHERE id = v_contrib.requirement_id
  FOR UPDATE;

  SELECT * INTO v_ngo FROM public.ngos WHERE id = v_req.ngo_id;

  v_qty := coalesce(p_confirmed_quantity, v_contrib.offered_quantity);

  IF p_new_status = 'Accepted' THEN
    IF v_contrib.status <> 'Submitted' THEN
      RAISE EXCEPTION 'Only Submitted contributions can be accepted';
    END IF;
    v_remaining := GREATEST(0, v_req.required_quantity - v_req.committed_quantity);
    IF v_qty > v_remaining THEN
      INSERT INTO public.coordination_alerts (requirement_id, contribution_id, alert_type, description, excess_quantity)
      VALUES (
        v_req.id,
        v_contrib.id,
        'OVERCOMMITMENT_PREVENTED',
        format('Overcommitment prevented: attempted to accept %s %s when only %s remain.', v_qty, v_req.resource_name, v_remaining),
        v_qty - v_remaining
      );
      RAISE EXCEPTION 'Cannot accept % units: only % remaining for this requirement', v_qty, v_remaining;
    END IF;

    UPDATE public.requirement_contributions
    SET status = 'Accepted', accepted_quantity = v_qty
    WHERE id = v_contrib.id;

    UPDATE public.ngo_requirements
    SET committed_quantity = committed_quantity + v_qty,
        status = CASE
          WHEN committed_quantity + v_qty >= required_quantity THEN status
          ELSE 'Partially Fulfilled'
        END
    WHERE id = v_req.id;

    v_stage := 'Contribution Accepted';

  ELSIF p_new_status = 'Rejected' THEN
    IF v_contrib.status NOT IN ('Submitted', 'Accepted') THEN
      RAISE EXCEPTION 'Cannot reject contribution in status %', v_contrib.status;
    END IF;
    IF v_contrib.status = 'Accepted' THEN
      UPDATE public.ngo_requirements
      SET committed_quantity = GREATEST(0, committed_quantity - v_contrib.accepted_quantity)
      WHERE id = v_req.id;
    END IF;
    UPDATE public.requirement_contributions
    SET status = 'Rejected', accepted_quantity = 0
    WHERE id = v_contrib.id;

    INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
    VALUES (
      v_contrib.donor_id,
      'Contribution Update',
      format('Your contribution for "%s" was declined.%s', v_req.title, coalesce(' ' || p_description, '')),
      'FULFILMENT_UPDATE',
      jsonb_build_object('contribution_id', v_contrib.id, 'status', 'Rejected')
    );

    RETURN jsonb_build_object('contribution_id', v_contrib.id, 'status', 'Rejected');

  ELSIF p_new_status = 'Collection Scheduled' THEN
    IF v_contrib.status <> 'Accepted' THEN
      RAISE EXCEPTION 'Contribution must be Accepted before scheduling collection';
    END IF;
    UPDATE public.requirement_contributions SET status = 'Collection Scheduled' WHERE id = v_contrib.id;
    v_stage := 'Collection Scheduled';

  ELSIF p_new_status = 'Received' THEN
    IF v_contrib.status NOT IN ('Accepted', 'Collection Scheduled') THEN
      RAISE EXCEPTION 'Contribution must be Accepted or Collection Scheduled before confirming receipt';
    END IF;
    v_qty := LEAST(v_qty, v_contrib.accepted_quantity);
    UPDATE public.requirement_contributions
    SET status = 'Received', received_quantity = v_qty
    WHERE id = v_contrib.id;

    UPDATE public.ngo_requirements
    SET received_quantity = received_quantity + v_qty,
        status = CASE
          WHEN received_quantity + v_qty >= required_quantity THEN 'Fulfilled'
          ELSE 'Partially Fulfilled'
        END
    WHERE id = v_req.id;

    v_stage := 'Resource Received';
    IF p_evidence_path IS NOT NULL THEN v_verif_status := 'NGO Reported'; END IF;

  ELSIF p_new_status = 'Distributed' THEN
    IF v_contrib.status <> 'Received' THEN
      RAISE EXCEPTION 'Resources must be Received before marking Distributed';
    END IF;
    v_qty := LEAST(v_qty, v_contrib.received_quantity);
    UPDATE public.requirement_contributions
    SET status = 'Distributed', distributed_quantity = v_qty
    WHERE id = v_contrib.id;

    UPDATE public.ngo_requirements
    SET distributed_quantity = distributed_quantity + v_qty
    WHERE id = v_req.id;

    v_stage := 'Resource Distributed';
    IF p_evidence_path IS NOT NULL THEN v_verif_status := 'NGO Reported'; END IF;

  ELSIF p_new_status = 'Fulfilment Confirmed' THEN
    IF v_contrib.status <> 'Distributed' THEN
      RAISE EXCEPTION 'Resources must be Distributed before confirming final fulfilment';
    END IF;
    UPDATE public.requirement_contributions SET status = 'Fulfilment Confirmed' WHERE id = v_contrib.id;
    v_stage := 'Fulfilment Confirmed';
    IF p_evidence_path IS NOT NULL THEN v_verif_status := 'NGO Reported'; END IF;

  ELSE
    RAISE EXCEPTION 'Unsupported fulfilment status: %', p_new_status;
  END IF;

  INSERT INTO public.fulfilment_evidence (
    contribution_id, fulfilment_stage, description, evidence_storage_path, quantity_confirmed, submitted_by, verification_status
  )
  VALUES (
    v_contrib.id, v_stage, p_description, p_evidence_path, v_qty, p_actor_id, v_verif_status
  );

  INSERT INTO public.notifications (user_id, title, message, notification_type, metadata)
  VALUES (
    v_contrib.donor_id,
    format('Fulfilment Update: %s', v_stage),
    format('Your contribution of %s %s for "%s" reached stage: %s.', v_qty, v_req.resource_name, v_req.title, v_stage),
    'FULFILMENT_UPDATE',
    jsonb_build_object('contribution_id', v_contrib.id, 'stage', v_stage)
  );

  RETURN jsonb_build_object('contribution_id', v_contrib.id, 'status', p_new_status, 'stage', v_stage, 'quantity_confirmed', v_qty);
END;
$$;

-- =============================================================================
-- ROW LEVEL SECURITY FOR COORDINATION TABLES & EVIDENCE STORAGE
-- =============================================================================
ALTER TABLE public.ngo_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requirement_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.redistribution_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulfilment_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coordination_alerts ENABLE ROW LEVEL SECURITY;

-- NGO REQUIREMENTS
CREATE POLICY ngo_requirements_select ON public.ngo_requirements
  FOR SELECT
  USING (
    status IN ('Active', 'Partially Fulfilled', 'Fulfilled')
    OR public.is_ngo_owner(ngo_id)
    OR public.is_admin()
  );

CREATE POLICY ngo_requirements_insert ON public.ngo_requirements
  FOR INSERT
  WITH CHECK (
    public.is_ngo_owner(ngo_id)
    AND committed_quantity = 0
    AND received_quantity = 0
    AND distributed_quantity = 0
  );

CREATE POLICY ngo_requirements_update ON public.ngo_requirements
  FOR UPDATE
  USING (public.is_ngo_owner(ngo_id) OR public.is_admin())
  WITH CHECK (public.is_ngo_owner(ngo_id) OR public.is_admin());

CREATE POLICY ngo_requirements_delete ON public.ngo_requirements
  FOR DELETE
  USING ((public.is_ngo_owner(ngo_id) AND status = 'Draft') OR public.is_admin());

-- REQUIREMENT CONTRIBUTIONS
CREATE POLICY req_contributions_select ON public.requirement_contributions
  FOR SELECT
  USING (
    donor_id = auth.uid()
    OR public.owns_requirement(requirement_id)
    OR public.is_admin()
  );

-- REDISTRIBUTION REQUESTS
CREATE POLICY redistribution_select ON public.redistribution_requests
  FOR SELECT
  USING (
    donor_id = auth.uid()
    OR public.owns_requirement(original_requirement_id)
    OR public.owns_requirement(target_requirement_id)
    OR public.is_admin()
  );

-- FULFILMENT EVIDENCE
CREATE POLICY fulfilment_evidence_select ON public.fulfilment_evidence
  FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.requirement_contributions rc
      WHERE rc.id = contribution_id
        AND (rc.donor_id = auth.uid() OR public.owns_requirement(rc.requirement_id))
    )
  );

-- COORDINATION ALERTS
CREATE POLICY coordination_alerts_select ON public.coordination_alerts
  FOR SELECT
  USING (
    public.is_admin()
    OR public.owns_requirement(requirement_id)
    OR EXISTS (
      SELECT 1 FROM public.requirement_contributions rc
      WHERE rc.id = contribution_id AND rc.donor_id = auth.uid()
    )
  );

CREATE POLICY coordination_alerts_update ON public.coordination_alerts
  FOR UPDATE
  USING (public.is_admin() OR public.owns_requirement(requirement_id))
  WITH CHECK (public.is_admin() OR public.owns_requirement(requirement_id));

-- Restrict privileged RPCs to service_role only
REVOKE ALL ON FUNCTION public.submit_requirement_contribution(UUID, UUID, INTEGER, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_requirement_contribution(UUID, UUID, INTEGER, TEXT, TEXT)
  TO service_role;

REVOKE ALL ON FUNCTION public.update_contribution_fulfilment(UUID, UUID, TEXT, INTEGER, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_contribution_fulfilment(UUID, UUID, TEXT, INTEGER, TEXT, TEXT)
  TO service_role;

-- STORAGE BUCKET: FULFILMENT EVIDENCE (Private to donor, owning NGO, and admins)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'fulfilment-evidence',
  'fulfilment-evidence',
  FALSE,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY storage_fulfilment_evidence_select ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'fulfilment-evidence'
    AND (
      public.is_admin()
      OR public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1)))
      OR EXISTS (
        SELECT 1 FROM public.fulfilment_evidence fe
        JOIN public.requirement_contributions rc ON rc.id = fe.contribution_id
        WHERE fe.evidence_storage_path = name AND rc.donor_id = auth.uid()
      )
    )
  );

CREATE POLICY storage_fulfilment_evidence_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'fulfilment-evidence'
    AND (
      public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1)))
      OR public.is_admin()
    )
  );
