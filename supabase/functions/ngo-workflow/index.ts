import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuth } from '../_shared/supabase.ts';

type ItemDonationStatus =
  | 'Submitted'
  | 'Accepted'
  | 'Rejected'
  | 'Collection Scheduled'
  | 'Received'
  | 'Distributed';

const ALLOWED_TRANSITIONS: Record<ItemDonationStatus, ItemDonationStatus[]> = {
  Submitted: ['Accepted', 'Rejected'],
  Accepted: ['Collection Scheduled', 'Received', 'Rejected'],
  'Collection Scheduled': ['Received', 'Rejected'],
  Received: ['Distributed'],
  Rejected: [],
  Distributed: [],
};

interface UpdateItemStatusBody {
  action: 'update_item_donation_status';
  itemDonationId: string;
  newStatus: ItemDonationStatus;
  collectionScheduledAt?: string;
  notes?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const { profile, adminClient } = await requireAuth(req);
    const body = (await req.json()) as UpdateItemStatusBody;

    if (body.action !== 'update_item_donation_status') {
      return errorResponse('Unsupported action', 400);
    }

    const { itemDonationId, newStatus, collectionScheduledAt, notes } = body;
    if (!itemDonationId || !newStatus) {
      return errorResponse('itemDonationId and newStatus are required', 400);
    }

    const { data: itemDonation, error: fetchErr } = await adminClient
      .from('item_donations')
      .select('id, donor_id, item_name, quantity, status, item_requests!inner(id, campaign_id, campaigns!inner(id, title, ngos!inner(id, owner_id)))')
      .eq('id', itemDonationId)
      .single();

    if (fetchErr || !itemDonation) {
      return errorResponse('Item donation not found', 404);
    }

    const ownerId = (itemDonation as unknown as {
      item_requests: { campaigns: { ngos: { owner_id: string } } };
    }).item_requests.campaigns.ngos.owner_id;

    if (ownerId !== profile.id && profile.role !== 'ADMIN') {
      return errorResponse('Forbidden: you do not own this campaign', 403);
    }

    const currentStatus = itemDonation.status as ItemDonationStatus;
    const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(newStatus)) {
      return errorResponse(`Invalid status transition from "${currentStatus}" to "${newStatus}"`, 400);
    }

    if (newStatus === 'Collection Scheduled' && !collectionScheduledAt) {
      return errorResponse('collectionScheduledAt is required when scheduling collection', 400);
    }

    const updates: Record<string, unknown> = {
      status: newStatus,
      ...(notes ? { notes: notes.trim() } : {}),
    };

    if (newStatus === 'Collection Scheduled') {
      updates.collection_scheduled_at = collectionScheduledAt;
    } else if (newStatus === 'Received') {
      updates.received_at = new Date().toISOString();
    } else if (newStatus === 'Distributed') {
      updates.distributed_at = new Date().toISOString();
    }

    const { data: updated, error: updateErr } = await adminClient
      .from('item_donations')
      .update(updates)
      .eq('id', itemDonationId)
      .select('*')
      .single();

    if (updateErr || !updated) {
      return errorResponse('Failed to update item donation status', 500, updateErr?.message);
    }

    const notifMap: Partial<Record<ItemDonationStatus, { type: string; title: string; msg: string }>> = {
      Accepted: {
        type: 'ITEM_ACCEPTED',
        title: 'Item Donation Accepted',
        msg: `Your donation of ${itemDonation.quantity}x ${itemDonation.item_name} has been accepted.`,
      },
      'Collection Scheduled': {
        type: 'ITEM_COLLECTION_SCHEDULED',
        title: 'Collection Scheduled',
        msg: `Collection for ${itemDonation.quantity}x ${itemDonation.item_name} is scheduled for ${collectionScheduledAt}.`,
      },
      Received: {
        type: 'ITEM_RECEIVED',
        title: 'Item Donation Received',
        msg: `The NGO has confirmed receipt of your ${itemDonation.quantity}x ${itemDonation.item_name}. Thank you!`,
      },
      Distributed: {
        type: 'IMPACT_REPORT',
        title: 'Item Donation Distributed',
        msg: `Your donated ${itemDonation.quantity}x ${itemDonation.item_name} has been distributed to beneficiaries.`,
      },
      Rejected: {
        type: 'SYSTEM',
        title: 'Item Donation Update',
        msg: `Your item donation (${itemDonation.item_name}) could not be accepted.${notes ? ` Reason: ${notes}` : ''}`,
      },
    };

    const notif = notifMap[newStatus];
    if (notif) {
      await adminClient.from('notifications').insert({
        user_id: itemDonation.donor_id,
        title: notif.title,
        message: notif.msg,
        notification_type: notif.type,
        metadata: { item_donation_id: itemDonation.id, status: newStatus },
      });
    }

    return jsonResponse({ itemDonation: updated });
  } catch (err) {
    if (err instanceof Response) {
      return new Response(err.body, { status: err.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    return errorResponse(err instanceof Error ? err.message : 'Unexpected server error', 500);
  }
});
