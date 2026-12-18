-- =============================================================================
-- HOPE SPHERE - MIGRATION 002: ROW LEVEL SECURITY (RLS) & STORAGE POLICIES
-- =============================================================================

-- Restrict privileged RPC execution strictly to service_role
REVOKE ALL ON FUNCTION public.process_verified_payment(TEXT, TEXT, BOOLEAN, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_verified_payment(TEXT, TEXT, BOOLEAN, JSONB)
  TO service_role;

-- =============================================================================
-- SECURITY DEFINER HELPER FUNCTIONS FOR RLS
-- =============================================================================
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'ADMIN' AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_ngo_owner(p_ngo_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.ngos
    WHERE id = p_ngo_id AND owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.owns_campaign(p_campaign_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.campaigns c
    JOIN public.ngos n ON n.id = c.ngo_id
    WHERE c.id = p_campaign_id AND n.owner_id = auth.uid()
  );
$$;

-- Safe UUID cast helper for storage path checks
CREATE OR REPLACE FUNCTION public.try_uuid(p_text TEXT)
RETURNS UUID
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  RETURN p_text::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

-- =============================================================================
-- ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ngos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ngo_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.impact_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- A. PROFILES POLICIES
-- =============================================================================
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT
  USING (id = auth.uid() OR public.is_admin());

CREATE POLICY profiles_update_own_safe ON public.profiles
  FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid())
  );

CREATE POLICY profiles_admin_update ON public.profiles
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- B. NGOS POLICIES
-- =============================================================================
CREATE POLICY ngos_select_verified_or_owner_or_admin ON public.ngos
  FOR SELECT
  USING (
    verification_status = 'Verified'
    OR owner_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY ngos_insert_ngo_user ON public.ngos
  FOR INSERT
  WITH CHECK (
    owner_id = auth.uid()
    AND public.current_user_role() = 'NGO'
    AND verification_status = 'Pending'
    AND verified_at IS NULL
    AND verified_by IS NULL
  );

CREATE POLICY ngos_update_owner_safe ON public.ngos
  FOR UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (
    owner_id = auth.uid()
    AND verification_status = (SELECT n.verification_status FROM public.ngos n WHERE n.id = ngos.id)
    AND verified_at IS NOT DISTINCT FROM (SELECT n.verified_at FROM public.ngos n WHERE n.id = ngos.id)
    AND verified_by IS NOT DISTINCT FROM (SELECT n.verified_by FROM public.ngos n WHERE n.id = ngos.id)
    AND rejection_reason IS NOT DISTINCT FROM (SELECT n.rejection_reason FROM public.ngos n WHERE n.id = ngos.id)
  );

CREATE POLICY ngos_admin_update ON public.ngos
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- C. NGO DOCUMENTS POLICIES (PRIVATE)
-- =============================================================================
CREATE POLICY ngo_documents_select_owner_or_admin ON public.ngo_documents
  FOR SELECT
  USING (public.is_ngo_owner(ngo_id) OR public.is_admin());

CREATE POLICY ngo_documents_insert_owner ON public.ngo_documents
  FOR INSERT
  WITH CHECK (
    public.is_ngo_owner(ngo_id)
    AND verification_status = 'Pending'
  );

CREATE POLICY ngo_documents_delete_owner_or_admin ON public.ngo_documents
  FOR DELETE
  USING (
    (public.is_ngo_owner(ngo_id) AND verification_status IN ('Pending', 'Rejected', 'Additional Information Required'))
    OR public.is_admin()
  );

CREATE POLICY ngo_documents_admin_update ON public.ngo_documents
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- D. CAMPAIGNS POLICIES
-- =============================================================================
CREATE POLICY campaigns_select_public_or_owner_or_admin ON public.campaigns
  FOR SELECT
  USING (
    status IN ('Active', 'Completed')
    OR public.is_ngo_owner(ngo_id)
    OR public.is_admin()
  );

CREATE POLICY campaigns_insert_owner ON public.campaigns
  FOR INSERT
  WITH CHECK (
    public.is_ngo_owner(ngo_id)
    AND amount_raised = 0.00
  );

CREATE POLICY campaigns_update_owner_safe ON public.campaigns
  FOR UPDATE
  USING (public.is_ngo_owner(ngo_id))
  WITH CHECK (
    public.is_ngo_owner(ngo_id)
    AND amount_raised = (SELECT c.amount_raised FROM public.campaigns c WHERE c.id = campaigns.id)
  );

CREATE POLICY campaigns_delete_draft_or_admin ON public.campaigns
  FOR DELETE
  USING (
    (public.is_ngo_owner(ngo_id) AND status = 'Draft')
    OR public.is_admin()
  );

CREATE POLICY campaigns_admin_update ON public.campaigns
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- E. DONATIONS POLICIES
-- =============================================================================
CREATE POLICY donations_select_donor_ngo_admin ON public.donations
  FOR SELECT
  USING (
    donor_id = auth.uid()
    OR public.owns_campaign(campaign_id)
    OR public.is_admin()
  );

CREATE POLICY donations_insert_donor ON public.donations
  FOR INSERT
  WITH CHECK (
    donor_id = auth.uid()
    AND status = 'Initiated'
  );

CREATE POLICY donations_admin_update ON public.donations
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- F. ITEM REQUESTS POLICIES
-- =============================================================================
CREATE POLICY item_requests_select_public_or_owner_or_admin ON public.item_requests
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = campaign_id AND c.status IN ('Active', 'Completed')
    )
    OR public.owns_campaign(campaign_id)
    OR public.is_admin()
  );

CREATE POLICY item_requests_insert_owner ON public.item_requests
  FOR INSERT
  WITH CHECK (
    public.owns_campaign(campaign_id)
    AND received_quantity = 0
  );

CREATE POLICY item_requests_update_owner_or_admin ON public.item_requests
  FOR UPDATE
  USING (public.owns_campaign(campaign_id) OR public.is_admin())
  WITH CHECK (public.owns_campaign(campaign_id) OR public.is_admin());

CREATE POLICY item_requests_delete_owner_or_admin ON public.item_requests
  FOR DELETE
  USING (public.owns_campaign(campaign_id) OR public.is_admin());

-- =============================================================================
-- G. ITEM DONATIONS POLICIES
-- =============================================================================
CREATE POLICY item_donations_select_donor_ngo_admin ON public.item_donations
  FOR SELECT
  USING (
    donor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.item_requests ir
      WHERE ir.id = item_request_id AND public.owns_campaign(ir.campaign_id)
    )
    OR public.is_admin()
  );

CREATE POLICY item_donations_insert_donor ON public.item_donations
  FOR INSERT
  WITH CHECK (
    donor_id = auth.uid()
    AND status = 'Submitted'
  );

CREATE POLICY item_donations_update_ngo_or_admin ON public.item_donations
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.item_requests ir
      WHERE ir.id = item_request_id AND public.owns_campaign(ir.campaign_id)
    )
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.item_requests ir
      WHERE ir.id = item_request_id AND public.owns_campaign(ir.campaign_id)
    )
    OR public.is_admin()
  );

-- =============================================================================
-- H. PAYMENTS POLICIES (WRITE-LOCKED TO SERVICE ROLE ONLY)
-- =============================================================================
CREATE POLICY payments_select_donor_ngo_admin ON public.payments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.donations d
      WHERE d.id = donation_id
        AND (d.donor_id = auth.uid() OR public.owns_campaign(d.campaign_id))
    )
    OR public.is_admin()
  );

-- =============================================================================
-- I. IMPACT REPORTS POLICIES
-- =============================================================================
CREATE POLICY impact_reports_select_public_or_owner_or_admin ON public.impact_reports
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.campaigns c
      WHERE c.id = campaign_id AND c.status IN ('Active', 'Completed')
    )
    OR public.is_ngo_owner(ngo_id)
    OR public.is_admin()
  );

CREATE POLICY impact_reports_insert_owner ON public.impact_reports
  FOR INSERT
  WITH CHECK (
    public.is_ngo_owner(ngo_id)
    AND public.owns_campaign(campaign_id)
    AND verification_badge = 'NGO Reported'
    AND verified_by IS NULL
  );

CREATE POLICY impact_reports_update_owner_safe ON public.impact_reports
  FOR UPDATE
  USING (public.is_ngo_owner(ngo_id))
  WITH CHECK (
    public.is_ngo_owner(ngo_id)
    AND verification_badge = (SELECT ir.verification_badge FROM public.impact_reports ir WHERE ir.id = impact_reports.id)
    AND verified_by IS NOT DISTINCT FROM (SELECT ir.verified_by FROM public.impact_reports ir WHERE ir.id = impact_reports.id)
  );

CREATE POLICY impact_reports_admin_update ON public.impact_reports
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY impact_reports_delete_owner_or_admin ON public.impact_reports
  FOR DELETE
  USING (public.is_ngo_owner(ngo_id) OR public.is_admin());

-- =============================================================================
-- J. NOTIFICATIONS POLICIES
-- =============================================================================
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY notifications_admin_insert ON public.notifications
  FOR INSERT
  WITH CHECK (public.is_admin());

-- =============================================================================
-- K. REVIEWS POLICIES
-- =============================================================================
CREATE POLICY reviews_select_public ON public.reviews
  FOR SELECT
  USING (TRUE);

CREATE POLICY reviews_insert_donor ON public.reviews
  FOR INSERT
  WITH CHECK (
    donor_id = auth.uid()
    AND public.current_user_role() = 'DONOR'
  );

CREATE POLICY reviews_update_own_or_admin ON public.reviews
  FOR UPDATE
  USING (donor_id = auth.uid() OR public.is_admin())
  WITH CHECK (donor_id = auth.uid() OR public.is_admin());

CREATE POLICY reviews_delete_own_or_admin ON public.reviews
  FOR DELETE
  USING (donor_id = auth.uid() OR public.is_admin());

-- =============================================================================
-- L. COMPLAINTS POLICIES
-- =============================================================================
CREATE POLICY complaints_select_own_or_admin ON public.complaints
  FOR SELECT
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY complaints_insert_user ON public.complaints
  FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'Open'
    AND resolved_by IS NULL
  );

CREATE POLICY complaints_admin_update ON public.complaints
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- M. DONATION STATUS HISTORY POLICIES (READ-ONLY FOR CLIENTS)
-- =============================================================================
CREATE POLICY donation_status_history_select ON public.donation_status_history
  FOR SELECT
  USING (
    public.is_admin()
    OR (
      entity_type = 'MONETARY'
      AND EXISTS (
        SELECT 1 FROM public.donations d
        WHERE d.id = entity_id AND (d.donor_id = auth.uid() OR public.owns_campaign(d.campaign_id))
      )
    )
    OR (
      entity_type = 'ITEM'
      AND EXISTS (
        SELECT 1 FROM public.item_donations idon
        JOIN public.item_requests ir ON ir.id = idon.item_request_id
        WHERE idon.id = entity_id AND (idon.donor_id = auth.uid() OR public.owns_campaign(ir.campaign_id))
      )
    )
  );

-- =============================================================================
-- N. ADMIN AUDIT LOGS POLICIES (ADMIN READ ONLY)
-- =============================================================================
CREATE POLICY admin_audit_logs_select_admin ON public.admin_audit_logs
  FOR SELECT
  USING (public.is_admin());

-- =============================================================================
-- STORAGE BUCKETS & ACCESS POLICIES
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('ngo-documents', 'ngo-documents', FALSE, 10485760, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
  ('campaign-images', 'campaign-images', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('ngo-logos', 'ngo-logos', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('impact-report-images', 'impact-report-images', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('user-avatars', 'user-avatars', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 1. NGO DOCUMENTS (PRIVATE: Owning NGO + Admins only)
CREATE POLICY storage_ngo_docs_select ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'ngo-documents'
    AND (
      public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1)))
      OR public.is_admin()
    )
  );

CREATE POLICY storage_ngo_docs_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'ngo-documents'
    AND public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1)))
  );

CREATE POLICY storage_ngo_docs_delete ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'ngo-documents'
    AND (
      public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1)))
      OR public.is_admin()
    )
  );

-- 2. CAMPAIGN IMAGES (PUBLIC READ, NGO OWNER / ADMIN WRITE)
CREATE POLICY storage_campaign_images_select ON storage.objects
  FOR SELECT USING (bucket_id = 'campaign-images');

CREATE POLICY storage_campaign_images_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'campaign-images'
    AND (public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1))) OR public.is_admin())
  );

CREATE POLICY storage_campaign_images_update ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'campaign-images'
    AND (public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1))) OR public.is_admin())
  );

CREATE POLICY storage_campaign_images_delete ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'campaign-images'
    AND (public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1))) OR public.is_admin())
  );

-- 3. NGO LOGOS (PUBLIC READ, NGO OWNER / ADMIN WRITE)
CREATE POLICY storage_ngo_logos_select ON storage.objects
  FOR SELECT USING (bucket_id = 'ngo-logos');

CREATE POLICY storage_ngo_logos_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'ngo-logos'
    AND (public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1))) OR public.is_admin())
  );

CREATE POLICY storage_ngo_logos_update ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'ngo-logos'
    AND (public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1))) OR public.is_admin())
  );

CREATE POLICY storage_ngo_logos_delete ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'ngo-logos'
    AND (public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1))) OR public.is_admin())
  );

-- 4. IMPACT REPORT IMAGES (PUBLIC READ, NGO OWNER / ADMIN WRITE)
CREATE POLICY storage_impact_images_select ON storage.objects
  FOR SELECT USING (bucket_id = 'impact-report-images');

CREATE POLICY storage_impact_images_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'impact-report-images'
    AND (public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1))) OR public.is_admin())
  );

CREATE POLICY storage_impact_images_delete ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'impact-report-images'
    AND (public.is_ngo_owner(public.try_uuid(split_part(name, '/', 1))) OR public.is_admin())
  );

-- 5. USER AVATARS (PUBLIC READ, OWN USER WRITE)
CREATE POLICY storage_user_avatars_select ON storage.objects
  FOR SELECT USING (bucket_id = 'user-avatars');

CREATE POLICY storage_user_avatars_insert ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'user-avatars'
    AND split_part(name, '/', 1) = auth.uid()::text
  );

CREATE POLICY storage_user_avatars_update ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'user-avatars'
    AND split_part(name, '/', 1) = auth.uid()::text
  );

CREATE POLICY storage_user_avatars_delete ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'user-avatars'
    AND split_part(name, '/', 1) = auth.uid()::text
  );
