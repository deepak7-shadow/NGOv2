import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAdmin } from '../_shared/supabase.ts';

type AdminAction =
  | {
      action: 'verify_ngo';
      ngoId: string;
      status: 'Verified' | 'Rejected' | 'Additional Information Required' | 'Pending';
      rejectionReason?: string;
    }
  | {
      action: 'review_campaign';
      campaignId: string;
      status: 'Active' | 'Rejected' | 'Suspended' | 'Completed';
      reason?: string;
    }
  | {
      action: 'manage_user';
      userId: string;
      isActive?: boolean;
      role?: 'DONOR' | 'NGO' | 'ADMIN';
    }
  | {
      action: 'resolve_complaint';
      complaintId: string;
      status: 'Under Review' | 'Resolved' | 'Dismissed';
      adminNotes?: string;
    }
  | {
      action: 'verify_impact_report';
      reportId: string;
    };

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const { profile: admin, adminClient } = await requireAdmin(req);
    const payload = (await req.json()) as AdminAction;

    switch (payload.action) {
      case 'verify_ngo': {
        const { ngoId, status, rejectionReason } = payload;
        if (!ngoId || !status) return errorResponse('ngoId and status are required', 400);
        if ((status === 'Rejected' || status === 'Additional Information Required') && !rejectionReason?.trim()) {
          return errorResponse('rejectionReason is required when rejecting or requesting additional information', 400);
        }

        const updateData: Record<string, unknown> = {
          verification_status: status,
          rejection_reason: status === 'Verified' ? null : rejectionReason?.trim() || null,
          verified_at: status === 'Verified' ? new Date().toISOString() : null,
          verified_by: status === 'Verified' ? admin.id : null,
        };

        const { data: ngo, error } = await adminClient
          .from('ngos')
          .update(updateData)
          .eq('id', ngoId)
          .select('id, owner_id, organization_name, verification_status')
          .single();

        if (error || !ngo) return errorResponse('NGO not found or update failed', 404, error?.message);

        if (status === 'Verified') {
          await adminClient
            .from('ngo_documents')
            .update({ verification_status: 'Verified' })
            .eq('ngo_id', ngoId)
            .eq('verification_status', 'Pending');
        }

        await adminClient.from('notifications').insert({
          user_id: ngo.owner_id,
          title: `NGO Verification: ${status}`,
          message:
            status === 'Verified'
              ? `Congratulations! "${ngo.organization_name}" is now verified and can publish campaigns.`
              : `Verification status for "${ngo.organization_name}" updated to ${status}. ${rejectionReason || ''}`.trim(),
          notification_type: 'NGO_VERIFICATION',
          metadata: { ngo_id: ngo.id, status },
        });

        await adminClient.from('admin_audit_logs').insert({
          admin_id: admin.id,
          action: 'VERIFY_NGO',
          target_type: 'ngo',
          target_id: ngo.id,
          details: { status, rejection_reason: rejectionReason || null },
        });

        return jsonResponse({ ngo });
      }

      case 'review_campaign': {
        const { campaignId, status, reason } = payload;
        if (!campaignId || !status) return errorResponse('campaignId and status are required', 400);

        const { data: campaign, error } = await adminClient
          .from('campaigns')
          .update({ status })
          .eq('id', campaignId)
          .select('id, title, status, ngos!inner(owner_id)')
          .single();

        if (error || !campaign) return errorResponse('Campaign update failed', 400, error?.message);

        const ownerId = (campaign as unknown as { ngos: { owner_id: string } }).ngos.owner_id;
        await adminClient.from('notifications').insert({
          user_id: ownerId,
          title: `Campaign ${status}`,
          message: `Your campaign "${campaign.title}" status is now ${status}.${reason ? ` Note: ${reason}` : ''}`,
          notification_type: 'CAMPAIGN_UPDATE',
          metadata: { campaign_id: campaign.id, status },
        });

        await adminClient.from('admin_audit_logs').insert({
          admin_id: admin.id,
          action: 'REVIEW_CAMPAIGN',
          target_type: 'campaign',
          target_id: campaign.id,
          details: { status, reason: reason || null },
        });

        return jsonResponse({ campaign });
      }

      case 'manage_user': {
        const { userId, isActive, role } = payload;
        if (!userId) return errorResponse('userId is required', 400);
        if (userId === admin.id && (isActive === false || (role && role !== 'ADMIN'))) {
          return errorResponse('Admins cannot suspend or demote their own account', 400);
        }

        const updates: Record<string, unknown> = {};
        if (typeof isActive === 'boolean') updates.is_active = isActive;
        if (role) updates.role = role;
        if (Object.keys(updates).length === 0) return errorResponse('No updates provided', 400);

        const { data: updatedUser, error } = await adminClient
          .from('profiles')
          .update(updates)
          .eq('id', userId)
          .select('id, full_name, email, role, is_active')
          .single();

        if (error || !updatedUser) return errorResponse('User update failed', 400, error?.message);

        await adminClient.from('admin_audit_logs').insert({
          admin_id: admin.id,
          action: 'MANAGE_USER',
          target_type: 'profile',
          target_id: userId,
          details: updates,
        });

        return jsonResponse({ user: updatedUser });
      }

      case 'resolve_complaint': {
        const { complaintId, status, adminNotes } = payload;
        if (!complaintId || !status) return errorResponse('complaintId and status are required', 400);

        const { data: complaint, error } = await adminClient
          .from('complaints')
          .update({
            status,
            admin_notes: adminNotes?.trim() || null,
            resolved_by: admin.id,
          })
          .eq('id', complaintId)
          .select('id, user_id, subject, status')
          .single();

        if (error || !complaint) return errorResponse('Complaint not found', 404, error?.message);

        await adminClient.from('notifications').insert({
          user_id: complaint.user_id,
          title: `Complaint ${status}`,
          message: `Your complaint "${complaint.subject}" has been marked as ${status}.`,
          notification_type: 'SYSTEM',
          metadata: { complaint_id: complaint.id, status },
        });

        await adminClient.from('admin_audit_logs').insert({
          admin_id: admin.id,
          action: 'RESOLVE_COMPLAINT',
          target_type: 'complaint',
          target_id: complaint.id,
          details: { status, admin_notes: adminNotes || null },
        });

        return jsonResponse({ complaint });
      }

      case 'verify_impact_report': {
        const { reportId } = payload;
        if (!reportId) return errorResponse('reportId is required', 400);

        const { data: report, error } = await adminClient
          .from('impact_reports')
          .update({
            verification_badge: 'Independently Verified',
            verified_by: admin.id,
          })
          .eq('id', reportId)
          .select('id, title, verification_badge')
          .single();

        if (error || !report) return errorResponse('Impact report not found', 404, error?.message);

        await adminClient.from('admin_audit_logs').insert({
          admin_id: admin.id,
          action: 'VERIFY_IMPACT_REPORT',
          target_type: 'impact_report',
          target_id: report.id,
          details: { verification_badge: 'Independently Verified' },
        });

        return jsonResponse({ report });
      }

      default:
        return errorResponse('Unsupported admin action', 400);
    }
  } catch (err) {
    if (err instanceof Response) {
      return new Response(err.body, { status: err.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    return errorResponse(err instanceof Error ? err.message : 'Unexpected server error', 500);
  }
});
