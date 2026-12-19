import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuth } from '../_shared/supabase.ts';

interface RequirementRow {
  id: string;
  ngo_id: string;
  title: string;
  resource_name: string;
  category: string;
  required_quantity: number;
  committed_quantity: number;
  urgency: 'Low' | 'Medium' | 'High' | 'Critical';
  location: string;
  required_by: string;
  status: string;
  ngos?: { id: string; organization_name: string; city: string; state: string; verification_status: string };
}

const URGENCY_SCORE: Record<string, number> = {
  Critical: 100,
  High: 85,
  Medium: 60,
  Low: 35,
};

function scoreAlternativeRequirement(source: RequirementRow, candidate: RequirementRow, excessQty: number) {
  const remainingNeed = Math.max(0, candidate.required_quantity - candidate.committed_quantity);

  // 1. Resource compatibility (35%)
  const srcName = source.resource_name.toLowerCase();
  const candName = candidate.resource_name.toLowerCase();
  let resourceScore = 0;
  if (srcName === candName) resourceScore = 100;
  else if (srcName.includes(candName) || candName.includes(srcName)) resourceScore = 85;
  else if (source.category === candidate.category) resourceScore = 70;
  else resourceScore = 20;

  // 2. Urgency (25%)
  const urgencyScore = URGENCY_SCORE[candidate.urgency] ?? 50;

  // 3. Location suitability (20%)
  const srcLoc = source.location.toLowerCase();
  const candLoc = candidate.location.toLowerCase();
  let locationScore = 45;
  if (srcLoc === candLoc) locationScore = 100;
  else if (srcLoc.split(',')[0].trim() === candLoc.split(',')[0].trim()) locationScore = 85;

  // 4. Deadline suitability (10%)
  const daysLeft = Math.max(
    0,
    Math.ceil((new Date(candidate.required_by).getTime() - Date.now()) / 86400000)
  );
  const deadlineScore = daysLeft <= 7 ? 100 : daysLeft <= 21 ? 80 : 60;

  // 5. Remaining need fit (10%)
  const needRatio = Math.min(1, remainingNeed / Math.max(1, excessQty));
  const needScore = Math.round(needRatio * 100);

  const totalScore = Number(
    (
      resourceScore * 0.35 +
      urgencyScore * 0.25 +
      locationScore * 0.2 +
      deadlineScore * 0.1 +
      needScore * 0.1
    ).toFixed(2)
  );

  const explanation =
    `${candidate.ngos?.organization_name ?? 'Verified NGO'} needs ${remainingNeed} ${candidate.resource_name} ` +
    `(${candidate.urgency} urgency, ${candidate.location}, due ${candidate.required_by}). ` +
    `Match breakdown: Resource ${resourceScore}%, Urgency ${urgencyScore}%, Location ${locationScore}%.`;

  return {
    requirement: candidate,
    remaining_needed: remainingNeed,
    recommended_quantity: Math.min(excessQty, remainingNeed),
    match_score: totalScore,
    explanation,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405);

  try {
    const { profile, adminClient } = await requireAuth(req);
    const body = await req.json();

    switch (body.action) {
      case 'contribute': {
        const { requirementId, offeredQuantity, deliveryMethod, notes } = body;
        if (!requirementId || !Number.isInteger(Number(offeredQuantity)) || Number(offeredQuantity) <= 0) {
          return errorResponse('Valid requirementId and positive offeredQuantity are required', 400);
        }

        const { data, error } = await adminClient.rpc('submit_requirement_contribution', {
          p_requirement_id: requirementId,
          p_donor_id: profile.id,
          p_offered_quantity: Number(offeredQuantity),
          p_delivery_method: deliveryMethod || 'Drop-off',
          p_notes: notes?.trim() || null,
        });

        if (error) return errorResponse(error.message, 400);
        return jsonResponse(data);
      }

      case 'recommend_redistribution': {
        const { requirementId, excessQuantity } = body;
        const qty = Number(excessQuantity);
        if (!requirementId || !Number.isFinite(qty) || qty <= 0) {
          return errorResponse('requirementId and positive excessQuantity are required', 400);
        }

        const { data: source, error: srcErr } = await adminClient
          .from('ngo_requirements')
          .select('*, ngos(id, organization_name, city, state, verification_status)')
          .eq('id', requirementId)
          .single();

        if (srcErr || !source) return errorResponse('Source requirement not found', 404);

        const { data: candidates, error: candErr } = await adminClient
          .from('ngo_requirements')
          .select('*, ngos!inner(id, organization_name, city, state, verification_status)')
          .neq('id', requirementId)
          .in('status', ['Active', 'Partially Fulfilled'])
          .eq('ngos.verification_status', 'Verified');

        if (candErr) return errorResponse(candErr.message, 500);

        const ranked = ((candidates ?? []) as RequirementRow[])
          .filter((c) => c.required_quantity - c.committed_quantity > 0)
          .map((c) => scoreAlternativeRequirement(source as RequirementRow, c, qty))
          .sort((a, b) => b.match_score - a.match_score)
          .slice(0, 5);

        return jsonResponse({ recommendations: ranked, scoring_mode: 'deterministic_v1' });
      }

      case 'suggest_redistribution': {
        const {
          originalRequirementId,
          targetRequirementId,
          contributionId,
          proposedQuantity,
          matchScore,
          matchExplanation,
        } = body;

        if (!originalRequirementId || !targetRequirementId || !contributionId || Number(proposedQuantity) <= 0) {
          return errorResponse('Missing required redistribution fields', 400);
        }

        const { data: contrib } = await adminClient
          .from('requirement_contributions')
          .select('id, donor_id')
          .eq('id', contributionId)
          .single();

        if (!contrib) return errorResponse('Contribution not found', 404);

        const { data: targetReq } = await adminClient
          .from('ngo_requirements')
          .select('id, title, ngo_id, ngos!inner(owner_id, organization_name)')
          .eq('id', targetRequirementId)
          .single();

        if (!targetReq) return errorResponse('Target requirement not found', 404);

        const { data: origReq } = await adminClient
          .from('ngo_requirements')
          .select('id, title, ngo_id, ngos!inner(owner_id)')
          .eq('id', originalRequirementId)
          .single();

        const isDonorCaller = contrib.donor_id === profile.id;
        const { data: redir, error: insErr } = await adminClient
          .from('redistribution_requests')
          .insert({
            original_requirement_id: originalRequirementId,
            target_requirement_id: targetRequirementId,
            contribution_id: contributionId,
            donor_id: contrib.donor_id,
            proposed_quantity: Number(proposedQuantity),
            match_score: Number(matchScore) || 0,
            match_explanation: matchExplanation || 'Recommended alternative unmet NGO requirement',
            donor_approval_status: isDonorCaller ? 'Approved' : 'Pending',
            original_ngo_approval_status:
              (origReq as unknown as { ngos?: { owner_id: string } })?.ngos?.owner_id === profile.id
                ? 'Approved'
                : 'Not Required',
            receiving_ngo_approval_status: 'Pending',
            status: 'Pending Approval',
            created_by: profile.id,
          })
          .select('*')
          .single();

        if (insErr) return errorResponse(insErr.message, 400);

        const targetOwnerId = (targetReq as unknown as { ngos: { owner_id: string } }).ngos.owner_id;
        await adminClient.from('notifications').insert([
          {
            user_id: contrib.donor_id,
            title: 'Redistribution Recommendation',
            message: `Smart Resource Redistribution proposed redirecting ${proposedQuantity} excess units to "${targetReq.title}". Your approval is required.`,
            notification_type: 'REDISTRIBUTION_REQUEST',
            metadata: { redistribution_id: redir.id },
          },
          {
            user_id: targetOwnerId,
            title: 'Incoming Redistribution Request',
            message: `An excess contribution of ${proposedQuantity} units has been recommended for "${targetReq.title}". Review & accept in Surplus Alerts.`,
            notification_type: 'REDISTRIBUTION_REQUEST',
            metadata: { redistribution_id: redir.id },
          },
        ]);

        return jsonResponse({ redistribution: redir });
      }

      case 'respond_redistribution': {
        const { redistributionId, decision } = body;
        if (!redistributionId || !['Approved', 'Declined'].includes(decision)) {
          return errorResponse('redistributionId and decision (Approved|Declined) are required', 400);
        }

        const { data: redir, error: rErr } = await adminClient
          .from('redistribution_requests')
          .select('*')
          .eq('id', redistributionId)
          .single();

        if (rErr || !redir) return errorResponse('Redistribution request not found', 404);
        if (redir.status !== 'Pending Approval') {
          return errorResponse(`Redistribution is already ${redir.status}`, 409);
        }

        const { data: targetReq } = await adminClient
          .from('ngo_requirements')
          .select('id, title, ngos!inner(owner_id)')
          .eq('id', redir.target_requirement_id)
          .single();

        const { data: origReq } = await adminClient
          .from('ngo_requirements')
          .select('id, title, ngos!inner(owner_id)')
          .eq('id', redir.original_requirement_id)
          .single();

        const targetOwner = (targetReq as unknown as { ngos: { owner_id: string } })?.ngos?.owner_id;
        const origOwner = (origReq as unknown as { ngos: { owner_id: string } })?.ngos?.owner_id;

        const updates: Record<string, string> = {};
        if (redir.donor_id === profile.id) updates.donor_approval_status = decision;
        if (targetOwner === profile.id) updates.receiving_ngo_approval_status = decision;
        if (origOwner === profile.id) updates.original_ngo_approval_status = decision;

        if (Object.keys(updates).length === 0 && profile.role !== 'ADMIN') {
          return errorResponse('Forbidden: you are not a party to this redistribution request', 403);
        }

        const nextDonor = updates.donor_approval_status ?? redir.donor_approval_status;
        const nextRecv = updates.receiving_ngo_approval_status ?? redir.receiving_ngo_approval_status;
        const nextOrig = updates.original_ngo_approval_status ?? redir.original_ngo_approval_status;

        if (decision === 'Declined') {
          updates.status = 'Declined';
        } else if (
          nextDonor === 'Approved' &&
          nextRecv === 'Approved' &&
          (nextOrig === 'Approved' || nextOrig === 'Not Required')
        ) {
          // Both donor and receiving NGO approved: create contribution on target requirement
          const { error: contribErr } = await adminClient.rpc('submit_requirement_contribution', {
            p_requirement_id: redir.target_requirement_id,
            p_donor_id: redir.donor_id,
            p_offered_quantity: redir.proposed_quantity,
            p_delivery_method: 'Drop-off',
            p_notes: `Redirected excess from requirement ${redir.original_requirement_id}`,
          });
          if (contribErr) return errorResponse(contribErr.message, 400);
          updates.status = 'Approved & Redirected';
        }

        const { data: updated, error: updErr } = await adminClient
          .from('redistribution_requests')
          .update(updates)
          .eq('id', redistributionId)
          .select('*')
          .single();

        if (updErr) return errorResponse(updErr.message, 500);
        return jsonResponse({ redistribution: updated });
      }

      case 'update_fulfilment': {
        const { contributionId, newStatus, confirmedQuantity, description, evidencePath } = body;
        if (!contributionId || !newStatus) {
          return errorResponse('contributionId and newStatus are required', 400);
        }

        const { data: contrib } = await adminClient
          .from('requirement_contributions')
          .select('id, ngo_requirements!inner(ngo_id, ngos!inner(owner_id))')
          .eq('id', contributionId)
          .single();

        if (!contrib) return errorResponse('Contribution not found', 404);
        const ownerId = (contrib as unknown as {
          ngo_requirements: { ngos: { owner_id: string } };
        }).ngo_requirements.ngos.owner_id;

        if (ownerId !== profile.id && profile.role !== 'ADMIN') {
          return errorResponse('Forbidden: only the owning NGO or Admin can update fulfilment', 403);
        }

        const { data, error } = await adminClient.rpc('update_contribution_fulfilment', {
          p_contribution_id: contributionId,
          p_actor_id: profile.id,
          p_new_status: newStatus,
          p_confirmed_quantity: confirmedQuantity ? Number(confirmedQuantity) : null,
          p_description: description?.trim() || null,
          p_evidence_path: evidencePath?.trim() || null,
        });

        if (error) return errorResponse(error.message, 400);
        return jsonResponse(data);
      }

      case 'evaluate_alerts': {
        // Scan active requirements for approaching deadlines (<= 5 days) & zero-contribution alerts
        const fiveDaysFromNow = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
        const { data: reqs } = await adminClient
          .from('ngo_requirements')
          .select('id, title, required_by, committed_quantity, status')
          .in('status', ['Active', 'Partially Fulfilled']);

        let createdCount = 0;
        for (const r of reqs ?? []) {
          if (r.required_by <= fiveDaysFromNow) {
            const { data: existing } = await adminClient
              .from('coordination_alerts')
              .select('id')
              .eq('requirement_id', r.id)
              .eq('alert_type', 'DEADLINE_APPROACHING')
              .eq('status', 'Open')
              .maybeSingle();

            if (!existing) {
              await adminClient.from('coordination_alerts').insert({
                requirement_id: r.id,
                alert_type: 'DEADLINE_APPROACHING',
                description: `Requirement "${r.title}" deadline (${r.required_by}) is approaching.`,
                excess_quantity: 0,
              });
              createdCount++;
            }
          }
          if (r.committed_quantity === 0) {
            const { data: existingZero } = await adminClient
              .from('coordination_alerts')
              .select('id')
              .eq('requirement_id', r.id)
              .eq('alert_type', 'NO_CONTRIBUTIONS')
              .eq('status', 'Open')
              .maybeSingle();

            if (!existingZero) {
              await adminClient.from('coordination_alerts').insert({
                requirement_id: r.id,
                alert_type: 'NO_CONTRIBUTIONS',
                description: `Requirement "${r.title}" currently has no donor contributions.`,
                excess_quantity: 0,
              });
              createdCount++;
            }
          }
        }
        return jsonResponse({ evaluated: reqs?.length ?? 0, alerts_created: createdCount });
      }

      default:
        return errorResponse('Unsupported coordination-engine action', 400);
    }
  } catch (err) {
    if (err instanceof Response) {
      return new Response(err.body, {
        status: err.status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return errorResponse(err instanceof Error ? err.message : 'Unexpected server error', 500);
  }
});
