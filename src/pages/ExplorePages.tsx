import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin, Package, Search, ShieldCheck, Star } from 'lucide-react';
import { RazorpayCheckoutButton } from '../components/RazorpayCheckoutButton';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { useCampaigns } from '../hooks/useCampaigns';
import { campaignService } from '../services/campaign.service';
import { engagementService } from '../services/engagement.service';
import { impactService } from '../services/impact.service';
import { itemDonationService } from '../services/itemDonation.service';
import { ngoService } from '../services/ngo.service';
import type {
  Campaign,
  CampaignCategory,
  DeliveryMethod,
  ImpactReport,
  ItemCondition,
  ItemRequest,
  Ngo,
  Review,
} from '../types/database';

const CATEGORIES: CampaignCategory[] = [
  'Education',
  'Healthcare',
  'Food and Hunger',
  'Child Welfare',
  'Environment',
  'Disaster Relief',
  'Animal Welfare',
  'Other',
];

export const ExploreNgosPage: React.FC = () => {
  const [ngos, setNgos] = useState<Ngo[]>([]);
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const list = await ngoService.listVerifiedNgos({
          search: search || undefined,
          city: city || undefined,
        });
        if (active) setNgos(list);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load NGOs');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [search, city]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[#191322]">Verified NGOs</h1>
          <p className="mt-1 text-sm text-[#645A75]">
            Every listed organization has been verified by HopeSphere administrators.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-[#645A75]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search NGO name..."
              className="rounded-xl border border-[#EBD5FF] bg-white py-2.5 pl-9 pr-4 text-sm focus:border-[#7629D9] focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Filter by city..."
            className="rounded-xl border border-[#EBD5FF] bg-white px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-3xl bg-[#F3E8FF]/60" />
          ))}
        </div>
      ) : error ? (
        <p className="mt-8 rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>
      ) : ngos.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-10 text-center text-sm text-[#645A75]">
          No verified NGOs match your filter.
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {ngos.map((ngo) => (
            <Link
              key={ngo.id}
              to={`/ngos/${ngo.id}`}
              className="rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm transition hover:-translate-y-1 hover:shadow-hope"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={
                      ngo.logo_url ||
                      `https://ui-avatars.com/api/?name=${encodeURIComponent(ngo.organization_name)}&background=7629D9&color=fff`
                    }
                    alt={ngo.organization_name}
                    className="h-12 w-12 rounded-2xl object-cover"
                  />
                  <div>
                    <h3 className="font-extrabold text-[#191322]">{ngo.organization_name}</h3>
                    <p className="flex items-center gap-1 text-xs text-[#645A75]">
                      <MapPin className="h-3.5 w-3.5 text-[#7629D9]" />
                      {ngo.city}, {ngo.state}
                    </p>
                  </div>
                </div>
                <StatusBadge status={ngo.verification_status} />
              </div>
              <p className="mt-4 line-clamp-3 text-xs leading-relaxed text-[#645A75]">
                {ngo.description || 'Verified community organization on HopeSphere.'}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export const NgoDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const [ngo, setNgo] = useState<Ngo | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);
  const { campaigns } = useCampaigns({ ngoId: id });

  useEffect(() => {
    if (!id) return;
    void ngoService.getNgoById(id).then(setNgo);
    void engagementService.listNgoReviews(id).then(setReviews);
  }, [id]);

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await engagementService.submitReview({ ngo_id: id, rating, comment });
      setReviewMsg('Review submitted!');
      setComment('');
      setReviews(await engagementService.listNgoReviews(id));
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : 'Could not submit review');
    }
  };

  if (!ngo) {
    return <div className="p-12 text-center text-sm text-[#645A75]">Loading NGO profile...</div>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-[#EBD5FF] bg-white p-8 shadow-hope-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={
                ngo.logo_url ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(ngo.organization_name)}&background=7629D9&color=fff`
              }
              alt={ngo.organization_name}
              className="h-16 w-16 rounded-2xl object-cover"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-[#191322]">{ngo.organization_name}</h1>
                <ShieldCheck className="h-5 w-5 text-[#7629D9]" />
              </div>
              <p className="text-xs text-[#645A75]">
                Reg: {ngo.registration_number} · {ngo.city}, {ngo.state}
              </p>
            </div>
          </div>
          <StatusBadge status={ngo.verification_status} />
        </div>
        <p className="mt-5 text-sm leading-relaxed text-[#4B4458]">{ngo.description}</p>
      </div>

      <h2 className="mt-10 text-xl font-extrabold text-[#191322]">Campaigns by {ngo.organization_name}</h2>
      <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {campaigns.map((c) => (
          <Link
            key={c.id}
            to={`/campaigns/${c.id}`}
            className="rounded-3xl border border-[#EBD5FF] bg-white p-5 shadow-hope-sm hover:shadow-hope"
          >
            <StatusBadge status={c.status} />
            <h3 className="mt-2 font-bold text-[#191322]">{c.title}</h3>
            <p className="mt-1 line-clamp-2 text-xs text-[#645A75]">{c.description}</p>
            <p className="mt-3 text-xs font-bold text-[#7629D9]">
              ₹{Number(c.amount_raised).toLocaleString('en-IN')} / ₹{Number(c.target_amount).toLocaleString('en-IN')}
            </p>
          </Link>
        ))}
      </div>

      {/* Reviews */}
      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#EBD5FF] bg-white p-6">
          <h3 className="text-lg font-extrabold text-[#191322]">Donor Reviews ({reviews.length})</h3>
          <div className="mt-4 space-y-3">
            {reviews.length === 0 ? (
              <p className="text-xs text-[#645A75]">No reviews yet.</p>
            ) : (
              reviews.map((r) => (
                <div key={r.id} className="rounded-2xl bg-[#FBF7FF] p-4">
                  <div className="flex items-center gap-1 text-amber-500">
                    {Array.from({ length: r.rating }).map((_, idx) => (
                      <Star key={idx} className="h-3.5 w-3.5 fill-amber-400" />
                    ))}
                  </div>
                  {r.comment && <p className="mt-1.5 text-xs text-[#191322]">{r.comment}</p>}
                </div>
              ))
            )}
          </div>
        </div>

        {profile?.role === 'DONOR' && (
          <form onSubmit={handleReview} className="rounded-3xl border border-[#EBD5FF] bg-white p-6">
            <h3 className="text-lg font-extrabold text-[#191322]">Leave a Review</h3>
            <div className="mt-3 flex items-center gap-2">
              <label className="text-xs font-bold text-[#191322]">Rating:</label>
              <select
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="rounded-xl border border-[#EBD5FF] px-3 py-1.5 text-sm"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} Stars</option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your experience with this NGO..."
              className="mt-3 w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
            />
            <button
              type="submit"
              className="mt-3 rounded-xl hope-gradient-btn px-5 py-2.5 text-xs font-bold text-white"
            >
              Submit Review
            </button>
            {reviewMsg && <p className="mt-2 text-xs font-semibold text-[#7629D9]">{reviewMsg}</p>}
          </form>
        )}
      </div>
    </div>
  );
};

export const ExploreCampaignsPage: React.FC = () => {
  const [category, setCategory] = useState<CampaignCategory | ''>('');
  const [search, setSearch] = useState('');
  const { campaigns, loading, error } = useCampaigns({
    category: category || undefined,
    search: search || undefined,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[#191322]">Explore Campaigns</h1>
          <p className="mt-1 text-sm text-[#645A75]">
            Support active, verified fundraising & essential item drives across India.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-[#645A75]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search campaigns..."
              className="rounded-xl border border-[#EBD5FF] bg-white py-2.5 pl-9 pr-4 text-sm focus:border-[#7629D9] focus:outline-none"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CampaignCategory | '')}
            className="rounded-xl border border-[#EBD5FF] bg-white px-4 py-2.5 text-sm focus:border-[#7629D9] focus:outline-none"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-3xl bg-[#F3E8FF]/60" />
          ))}
        </div>
      ) : error ? (
        <p className="mt-8 rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>
      ) : campaigns.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-10 text-center text-sm text-[#645A75]">
          No campaigns found matching your criteria.
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {campaigns.map((c) => {
            const pct = Math.min(100, Math.round((Number(c.amount_raised) / Number(c.target_amount)) * 100));
            return (
              <Link
                key={c.id}
                to={`/campaigns/${c.id}`}
                className="flex flex-col overflow-hidden rounded-3xl border border-[#EBD5FF] bg-white shadow-hope-sm transition hover:-translate-y-1 hover:shadow-hope"
              >
                <img
                  src={
                    c.image_url ||
                    'https://images.unsplash.com/photo-1532629345422-7515f3d16bb6?auto=format&fit=crop&w=800&q=80'
                  }
                  alt={c.title}
                  className="h-44 w-full object-cover"
                />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#7629D9]">{c.category}</span>
                    <StatusBadge status={c.status} />
                  </div>
                  <h3 className="mt-2 font-extrabold text-[#191322]">{c.title}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-[#645A75]">{c.description}</p>
                  <div className="mt-auto pt-4">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3E8FF]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#7629D9] to-[#A855F7]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex justify-between text-xs font-bold">
                      <span>₹{Number(c.amount_raised).toLocaleString('en-IN')}</span>
                      <span className="text-[#645A75]">Target ₹{Number(c.target_amount).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const CampaignDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [itemRequests, setItemRequests] = useState<ItemRequest[]>([]);
  const [reports, setReports] = useState<ImpactReport[]>([]);

  // Monetary donation state
  const [amount, setAmount] = useState(500);
  const [message, setMessage] = useState('');

  // Item donation state
  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [itemCondition, setItemCondition] = useState<ItemCondition>('New');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('Drop-off');
  const [itemNotes, setItemNotes] = useState('');
  const [itemStatusMsg, setItemStatusMsg] = useState<string | null>(null);

  const loadData = async () => {
    if (!id) return;
    const [c, reqs, reps] = await Promise.all([
      campaignService.getCampaignById(id),
      itemDonationService.listOpenItemRequests(id),
      impactService.listCampaignImpactReports(id),
    ]);
    setCampaign(c);
    setItemRequests(reqs);
    if (reqs.length > 0 && !selectedRequestId) setSelectedRequestId(reqs[0].id);
    setReports(reps);
  };

  useEffect(() => {
    void loadData();
  }, [id]);

  const handleItemDonate = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemStatusMsg(null);
    const req = itemRequests.find((r) => r.id === selectedRequestId);
    if (!req) return;
    try {
      await itemDonationService.submitItemDonation({
        item_request_id: req.id,
        item_name: req.item_name,
        quantity: itemQty,
        item_condition: itemCondition,
        delivery_method: deliveryMethod,
        notes: itemNotes,
      });
      setItemStatusMsg('Item donation submitted! Track its status in your Donor Dashboard.');
      setItemNotes('');
    } catch (err) {
      setItemStatusMsg(err instanceof Error ? err.message : 'Please login as a donor to donate items.');
    }
  };

  if (!campaign) {
    return <div className="p-12 text-center text-sm text-[#645A75]">Loading campaign details...</div>;
  }

  const pct = Math.min(100, Math.round((Number(campaign.amount_raised) / Number(campaign.target_amount)) * 100));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left Details */}
        <div className="space-y-6 lg:col-span-7">
          <img
            src={
              campaign.image_url ||
              'https://images.unsplash.com/photo-1532629345422-7515f3d16bb6?auto=format&fit=crop&w=1000&q=80'
            }
            alt={campaign.title}
            className="h-72 w-full rounded-3xl object-cover shadow-hope-sm"
          />

          <div className="rounded-3xl border border-[#EBD5FF] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[#F3E8FF] px-3 py-1 text-xs font-bold text-[#7629D9]">
                {campaign.category}
              </span>
              <StatusBadge status={campaign.status} />
            </div>
            <h1 className="mt-3 text-3xl font-extrabold text-[#191322]">{campaign.title}</h1>
            <p className="mt-1 text-xs font-semibold text-[#7629D9]">
              Organized by {campaign.ngos?.organization_name} ({campaign.ngos?.city})
            </p>
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-[#4B4458]">
              {campaign.description}
            </p>
          </div>

          {/* Item Requests & Item Donation Form */}
          <div className="rounded-3xl border border-[#EBD5FF] bg-white p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#191322]">
              <Package className="h-5 w-5 text-[#7629D9]" />
              Essential Item Requests
            </h2>
            {itemRequests.length === 0 ? (
              <p className="mt-3 text-xs text-[#645A75]">No physical item requests for this campaign.</p>
            ) : (
              <form onSubmit={handleItemDonate} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {itemRequests.map((req) => (
                    <label
                      key={req.id}
                      className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                        selectedRequestId === req.id
                          ? 'border-[#7629D9] bg-[#FBF7FF]'
                          : 'border-[#EBD5FF]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="itemRequest"
                        value={req.id}
                        checked={selectedRequestId === req.id}
                        onChange={() => setSelectedRequestId(req.id)}
                        className="sr-only"
                      />
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#191322]">{req.item_name}</span>
                        <StatusBadge status={req.status} />
                      </div>
                      <p className="mt-1 text-xs text-[#645A75]">
                        {req.received_quantity} / {req.required_quantity} received
                      </p>
                    </label>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-bold text-[#191322]">Quantity</label>
                    <input
                      type="number"
                      min={1}
                      value={itemQty}
                      onChange={(e) => setItemQty(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#191322]">Condition</label>
                    <select
                      value={itemCondition}
                      onChange={(e) => setItemCondition(e.target.value as ItemCondition)}
                      className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm"
                    >
                      <option value="New">New</option>
                      <option value="Like New">Like New</option>
                      <option value="Gently Used">Gently Used</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#191322]">Delivery</label>
                    <select
                      value={deliveryMethod}
                      onChange={(e) => setDeliveryMethod(e.target.value as DeliveryMethod)}
                      className="mt-1 w-full rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm"
                    >
                      <option value="Drop-off">Drop-off</option>
                      <option value="Pickup Requested">Pickup Requested</option>
                      <option value="Courier">Courier</option>
                    </select>
                  </div>
                </div>

                <input
                  type="text"
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  placeholder="Optional pickup address or notes..."
                  className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm"
                />

                <button
                  type="submit"
                  className="rounded-xl border border-[#7629D9] bg-[#FBF7FF] px-5 py-2.5 text-sm font-bold text-[#7629D9] transition hover:bg-[#F3E8FF]"
                >
                  Donate Essential Items
                </button>
                {itemStatusMsg && (
                  <p className="text-xs font-semibold text-[#4B168C]">{itemStatusMsg}</p>
                )}
              </form>
            )}
          </div>

          {/* Impact Reports */}
          <div className="rounded-3xl border border-[#EBD5FF] bg-white p-6">
            <h2 className="text-lg font-extrabold text-[#191322]">Impact Reports ({reports.length})</h2>
            {reports.length === 0 ? (
              <p className="mt-2 text-xs text-[#645A75]">No impact reports published for this campaign yet.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {reports.map((rep) => (
                  <div key={rep.id} className="rounded-2xl border border-[#EBD5FF] bg-[#FBF7FF] p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-[#191322]">{rep.title}</h3>
                      <StatusBadge status={rep.verification_badge} />
                    </div>
                    <p className="mt-1 text-xs text-[#4B4458]">{rep.description}</p>
                    <p className="mt-2 text-xs font-bold text-[#7629D9]">
                      Amount Utilized: ₹{Number(rep.amount_utilized).toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Monetary Donation Card */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope">
            <h2 className="text-xl font-extrabold text-[#191322]">Support This Campaign</h2>
            <div className="mt-4">
              <div className="flex justify-between text-sm font-bold">
                <span className="text-[#7629D9]">₹{Number(campaign.amount_raised).toLocaleString('en-IN')}</span>
                <span className="text-[#645A75]">of ₹{Number(campaign.target_amount).toLocaleString('en-IN')}</span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[#F3E8FF]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7629D9] to-[#A855F7]"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="mt-1 text-right text-xs font-semibold text-[#645A75]">{pct}% funded</p>
            </div>

            <div className="mt-5 grid grid-cols-4 gap-2">
              {[250, 500, 1000, 2500].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmount(v)}
                  className={`rounded-xl border py-2 text-xs font-bold ${
                    amount === v
                      ? 'border-[#7629D9] bg-[#7629D9] text-white'
                      : 'border-[#EBD5FF] bg-white text-[#191322]'
                  }`}
                >
                  ₹{v}
                </button>
              ))}
            </div>

            <input
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="mt-3 w-full rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm font-bold"
              placeholder="Custom amount (INR)"
            />

            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Optional message of encouragement..."
              className="mt-3 w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm"
            />

            <div className="mt-4">
              <RazorpayCheckoutButton
                campaignId={campaign.id}
                campaignTitle={campaign.title}
                amount={amount}
                donorMessage={message}
                onSuccess={() => void loadData()}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
