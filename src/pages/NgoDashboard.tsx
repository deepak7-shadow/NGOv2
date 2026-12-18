import React, { useEffect, useState } from 'react';
import { FileText, Plus, ShieldAlert, Upload } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { campaignService } from '../services/campaign.service';
import { donationService } from '../services/donation.service';
import { impactService } from '../services/impact.service';
import { itemDonationService } from '../services/itemDonation.service';
import { ngoService } from '../services/ngo.service';
import type {
  Campaign,
  CampaignCategory,
  Donation,
  ImpactReport,
  ItemCategory,
  ItemDonation,
  ItemDonationStatus,
  Ngo,
  NgoDocument,
  NgoDocumentType,
} from '../types/database';

export const NgoDashboard: React.FC = () => {
  const [ngo, setNgo] = useState<Ngo | null>(null);
  const [documents, setDocuments] = useState<NgoDocument[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [itemDonations, setItemDonations] = useState<ItemDonation[]>([]);
  const [impactReports, setImpactReports] = useState<ImpactReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // NGO Registration form state
  const [orgForm, setOrgForm] = useState({
    organization_name: '',
    registration_number: '',
    description: '',
    contact_email: '',
    contact_phone: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
  });

  // Document upload
  const [docType, setDocType] = useState<NgoDocumentType>('Registration Certificate');

  // New Campaign form
  const [campForm, setCampForm] = useState({
    title: '',
    description: '',
    category: 'Education' as CampaignCategory,
    target_amount: 50000,
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });
  const [campImageUrl, setCampImageUrl] = useState<string | null>(null);

  // New Item Request form
  const [reqCampaignId, setReqCampaignId] = useState('');
  const [reqItemName, setReqItemName] = useState('');
  const [reqCategory, setReqCategory] = useState<ItemCategory>('Clothes');
  const [reqQty, setReqQty] = useState(50);

  // New Impact Report form
  const [repCampaignId, setRepCampaignId] = useState('');
  const [repTitle, setRepTitle] = useState('');
  const [repDesc, setRepDesc] = useState('');
  const [repAmount, setRepAmount] = useState(0);

  const loadAll = async () => {
    setLoading(true);
    try {
      const myNgo = await ngoService.getMyNgo();
      setNgo(myNgo);
      if (myNgo) {
        const [docs, camps, reps] = await Promise.all([
          ngoService.listDocuments(myNgo.id),
          campaignService.listNgoCampaigns(myNgo.id),
          impactService.listNgoImpactReports(myNgo.id),
        ]);
        setDocuments(docs);
        setCampaigns(camps);
        setImpactReports(reps);
        if (camps.length > 0) {
          setReqCampaignId(camps[0].id);
          setRepCampaignId(camps[0].id);
          const [monDons, itmDons] = await Promise.all([
            Promise.all(camps.map((c) => donationService.getCampaignDonations(c.id))),
            Promise.all(camps.map((c) => itemDonationService.getCampaignItemDonations(c.id))),
          ]);
          setDonations(monDons.flat());
          setItemDonations(itmDons.flat());
        }
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load NGO workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateNgo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await ngoService.createNgoProfile(orgForm);
      setMsg('Organization profile created! Please upload verification documents.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create NGO profile');
    }
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !ngo) return;
    setErr(null);
    try {
      await ngoService.uploadVerificationDocument(ngo.id, docType, file);
      setMsg('Verification document uploaded securely.');
      setDocuments(await ngoService.listDocuments(ngo.id));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Document upload failed');
    }
  };

  const handleCampaignImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !ngo) return;
    try {
      const url = await campaignService.uploadCampaignImage(ngo.id, file);
      setCampImageUrl(url);
      setMsg('Campaign image uploaded.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Image upload failed');
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ngo) return;
    setErr(null);
    try {
      await campaignService.createCampaign({
        ngo_id: ngo.id,
        ...campForm,
        image_url: campImageUrl,
        status: ngo.verification_status === 'Verified' ? 'Active' : 'Draft',
      });
      setMsg(
        ngo.verification_status === 'Verified'
          ? 'Campaign published!'
          : 'Campaign saved as Draft (only Verified NGOs can publish).'
      );
      setCampForm({ ...campForm, title: '', description: '' });
      setCampImageUrl(null);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Campaign creation failed');
    }
  };

  const handleCreateItemRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqCampaignId) return;
    try {
      await itemDonationService.createItemRequest({
        campaign_id: reqCampaignId,
        item_name: reqItemName,
        item_category: reqCategory,
        required_quantity: reqQty,
      });
      setMsg('Item request added to campaign.');
      setReqItemName('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create item request');
    }
  };

  const handleItemStatusChange = async (id: string, newStatus: ItemDonationStatus) => {
    setErr(null);
    try {
      await itemDonationService.updateItemDonationStatus({
        itemDonationId: id,
        newStatus,
        collectionScheduledAt:
          newStatus === 'Collection Scheduled' ? new Date(Date.now() + 86400000).toISOString() : undefined,
      });
      setMsg(`Item donation marked as ${newStatus}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Status transition failed');
    }
  };

  const handlePublishImpact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ngo || !repCampaignId) return;
    try {
      await impactService.publishImpactReport({
        ngo_id: ngo.id,
        campaign_id: repCampaignId,
        title: repTitle,
        description: repDesc,
        amount_utilized: repAmount,
      });
      setMsg('Impact report published!');
      setRepTitle('');
      setRepDesc('');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to publish impact report');
    }
  };

  if (loading) return <div className="p-12 text-center text-sm text-[#645A75]">Loading NGO workspace...</div>;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[#191322]">NGO Partner Dashboard</h1>
          <p className="text-sm text-[#645A75]">
            Manage verification documents, fundraising campaigns, item requests, and impact reports.
          </p>
        </div>
        {ngo && <StatusBadge status={ngo.verification_status} />}
      </div>

      {msg && <p className="mt-4 rounded-2xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="mt-4 rounded-2xl bg-rose-50 p-3 text-xs font-semibold text-rose-700">{err}</p>}

      {!ngo ? (
        <form onSubmit={handleCreateNgo} className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-8 shadow-hope-sm">
          <h2 className="text-xl font-extrabold text-[#191322]">Complete Organization Profile</h2>
          <p className="mt-1 text-xs text-[#645A75]">
            Submit your organization details to begin the verification workflow.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <input required placeholder="Organization Name" value={orgForm.organization_name} onChange={(e) => setOrgForm({ ...orgForm, organization_name: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm" />
            <input required placeholder="Registration Number" value={orgForm.registration_number} onChange={(e) => setOrgForm({ ...orgForm, registration_number: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm" />
            <input required type="email" placeholder="Contact Email" value={orgForm.contact_email} onChange={(e) => setOrgForm({ ...orgForm, contact_email: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm" />
            <input required placeholder="Contact Phone" value={orgForm.contact_phone} onChange={(e) => setOrgForm({ ...orgForm, contact_phone: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm" />
            <input required placeholder="Street Address" value={orgForm.address} onChange={(e) => setOrgForm({ ...orgForm, address: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm sm:col-span-2" />
            <input required placeholder="City" value={orgForm.city} onChange={(e) => setOrgForm({ ...orgForm, city: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm" />
            <input required placeholder="State" value={orgForm.state} onChange={(e) => setOrgForm({ ...orgForm, state: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm" />
            <input required placeholder="Pincode (e.g. 560038)" value={orgForm.pincode} onChange={(e) => setOrgForm({ ...orgForm, pincode: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm" />
            <textarea placeholder="Mission & Description" value={orgForm.description} onChange={(e) => setOrgForm({ ...orgForm, description: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-4 py-2.5 text-sm sm:col-span-2" />
          </div>
          <button type="submit" className="mt-5 rounded-xl hope-gradient-btn px-6 py-3 text-sm font-bold text-white">
            Submit Organization Profile
          </button>
        </form>
      ) : (
        <>
          {ngo.verification_status !== 'Verified' && (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">Verification Status: {ngo.verification_status}</p>
                <p className="mt-0.5">
                  Only verified NGOs can publish public campaigns. Upload your registration & tax
                  documents below for admin review.
                  {ngo.rejection_reason && ` Note: ${ngo.rejection_reason}`}
                </p>
              </div>
            </div>
          )}

          {/* Documents + Create Campaign */}
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <div className="rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#191322]">
                <FileText className="h-5 w-5 text-[#7629D9]" />
                Verification Documents (Private Storage)
              </h2>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as NgoDocumentType)}
                  className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-xs font-semibold"
                >
                  <option>Registration Certificate</option>
                  <option>80G Certificate</option>
                  <option>12A Certificate</option>
                  <option>PAN Card</option>
                  <option>Trust Deed / MOA</option>
                  <option>Bank Proof</option>
                </select>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl hope-gradient-btn px-4 py-2 text-xs font-bold text-white">
                  <Upload className="h-3.5 w-3.5" />
                  Upload PDF / Image
                  <input type="file" accept=".pdf,image/*" onChange={handleDocUpload} className="hidden" />
                </label>
              </div>
              <div className="mt-4 space-y-2">
                {documents.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between rounded-xl bg-[#FBF7FF] px-3 py-2 text-xs">
                    <span className="font-semibold text-[#191322]">{doc.document_type}</span>
                    <StatusBadge status={doc.verification_status} />
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateCampaign} className="rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#191322]">
                <Plus className="h-5 w-5 text-[#7629D9]" />
                Create Campaign
              </h2>
              <div className="mt-4 space-y-3">
                <input required placeholder="Campaign Title" value={campForm.title} onChange={(e) => setCampForm({ ...campForm, title: e.target.value })} className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
                <textarea required rows={2} placeholder="Campaign Description" value={campForm.description} onChange={(e) => setCampForm({ ...campForm, description: e.target.value })} className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-3">
                  <select value={campForm.category} onChange={(e) => setCampForm({ ...campForm, category: e.target.value as CampaignCategory })} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-xs font-semibold">
                    <option>Education</option>
                    <option>Healthcare</option>
                    <option>Food and Hunger</option>
                    <option>Child Welfare</option>
                    <option>Environment</option>
                    <option>Disaster Relief</option>
                    <option>Animal Welfare</option>
                    <option>Other</option>
                  </select>
                  <input type="number" min={100} required value={campForm.target_amount} onChange={(e) => setCampForm({ ...campForm, target_amount: Number(e.target.value) })} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm" placeholder="Target INR" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input type="date" required value={campForm.start_date} onChange={(e) => setCampForm({ ...campForm, start_date: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-xs" />
                  <input type="date" required value={campForm.end_date} onChange={(e) => setCampForm({ ...campForm, end_date: e.target.value })} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-xs" />
                </div>
                <div className="flex items-center justify-between">
                  <label className="cursor-pointer text-xs font-bold text-[#7629D9] hover:underline">
                    {campImageUrl ? '✓ Image Uploaded' : '+ Upload Campaign Image'}
                    <input type="file" accept="image/*" onChange={handleCampaignImage} className="hidden" />
                  </label>
                  <button type="submit" className="rounded-xl hope-gradient-btn px-5 py-2 text-xs font-bold text-white">
                    {ngo.verification_status === 'Verified' ? 'Publish Campaign' : 'Save as Draft'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* Item Requests & Item Donations Workflow */}
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <form onSubmit={handleCreateItemRequest} className="rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
              <h2 className="text-lg font-extrabold text-[#191322]">Add Item Request to Campaign</h2>
              <div className="mt-4 space-y-3">
                <select value={reqCampaignId} onChange={(e) => setReqCampaignId(e.target.value)} className="w-full rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm">
                  {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
                <input required placeholder="Item Name (e.g. Winter Blankets)" value={reqItemName} onChange={(e) => setReqItemName(e.target.value)} className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-3">
                  <select value={reqCategory} onChange={(e) => setReqCategory(e.target.value as ItemCategory)} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-xs">
                    <option>Clothes</option>
                    <option>Food</option>
                    <option>Books</option>
                    <option>Educational Supplies</option>
                    <option>Medicines</option>
                    <option>Blankets</option>
                    <option>Other Essentials</option>
                  </select>
                  <input type="number" min={1} value={reqQty} onChange={(e) => setReqQty(Number(e.target.value))} className="rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm" />
                </div>
                <button type="submit" className="rounded-xl hope-gradient-btn px-4 py-2 text-xs font-bold text-white">
                  Create Item Request
                </button>
              </div>
            </form>

            <form onSubmit={handlePublishImpact} className="rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
              <h2 className="text-lg font-extrabold text-[#191322]">Publish Impact Report ({impactReports.length})</h2>
              <div className="mt-4 space-y-3">
                <select value={repCampaignId} onChange={(e) => setRepCampaignId(e.target.value)} className="w-full rounded-xl border border-[#EBD5FF] px-3 py-2 text-sm">
                  {campaigns.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
                <input required placeholder="Report Title" value={repTitle} onChange={(e) => setRepTitle(e.target.value)} className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
                <textarea required rows={2} placeholder="Impact & distribution summary (no beneficiary PII)" value={repDesc} onChange={(e) => setRepDesc(e.target.value)} className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
                <input type="number" min={0} value={repAmount} onChange={(e) => setRepAmount(Number(e.target.value))} placeholder="Amount Utilized (INR)" className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm" />
                <button type="submit" className="rounded-xl hope-gradient-btn px-4 py-2 text-xs font-bold text-white">
                  Publish Report
                </button>
              </div>
            </form>
          </div>

          {/* Incoming Item Donations */}
          <div className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
            <h2 className="text-lg font-extrabold text-[#191322]">Incoming Item Donations ({itemDonations.length})</h2>
            <div className="mt-4 space-y-3">
              {itemDonations.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3E8FF] p-4">
                  <div>
                    <p className="font-bold text-[#191322]">{item.quantity}x {item.item_name} ({item.item_condition})</p>
                    <p className="text-xs text-[#645A75]">Delivery: {item.delivery_method}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.status} />
                    {item.status === 'Submitted' && (
                      <>
                        <button type="button" onClick={() => void handleItemStatusChange(item.id, 'Accepted')} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white">Accept</button>
                        <button type="button" onClick={() => void handleItemStatusChange(item.id, 'Rejected')} className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white">Reject</button>
                      </>
                    )}
                    {item.status === 'Accepted' && (
                      <button type="button" onClick={() => void handleItemStatusChange(item.id, 'Collection Scheduled')} className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-bold text-white">Schedule Collection</button>
                    )}
                    {(item.status === 'Accepted' || item.status === 'Collection Scheduled') && (
                      <button type="button" onClick={() => void handleItemStatusChange(item.id, 'Received')} className="rounded-lg bg-[#7629D9] px-3 py-1 text-xs font-bold text-white">Confirm Receipt</button>
                    )}
                    {item.status === 'Received' && (
                      <button type="button" onClick={() => void handleItemStatusChange(item.id, 'Distributed')} className="rounded-lg bg-purple-800 px-3 py-1 text-xs font-bold text-white">Mark Distributed</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Received Monetary Donations */}
          <div className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
            <h2 className="text-lg font-extrabold text-[#191322]">Received Monetary Donations ({donations.length})</h2>
            <div className="mt-4 space-y-2">
              {donations.map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded-xl bg-[#FBF7FF] px-4 py-2.5 text-xs">
                  <span className="font-bold text-[#191322]">₹{Number(d.amount).toLocaleString('en-IN')}</span>
                  <StatusBadge status={d.status} />
                  <span className="text-[#645A75]">{new Date(d.created_at).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
