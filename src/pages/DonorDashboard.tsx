import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye, Heart, Package, Sparkles, User } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { TrackingModal } from '../components/TrackingModal';
import { useAuth } from '../hooks/useAuth';
import { useCampaigns } from '../hooks/useCampaigns';
import { useDonations } from '../hooks/useDonations';
import { authService } from '../services/auth.service';
import type { Donation } from '../types/database';

export const DonorDashboard: React.FC = () => {
  const { profile, refreshProfile } = useAuth();
  const { monetaryDonations, itemDonations, loading, error } = useDonations();
  const { campaigns } = useCampaigns();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [trackingTarget, setTrackingTarget] = useState<{
    type: 'MONETARY' | 'ITEM';
    id: string;
    title: string;
  } | null>(null);

  const successfulDonations = monetaryDonations.filter((d) => d.status === 'Successful');
  const totalDonated = successfulDonations.reduce((sum, d) => sum + Number(d.amount), 0);
  const supportedCampaignCount = new Set(successfulDonations.map((d) => d.campaign_id)).size;

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    try {
      await authService.updateProfile({
        full_name: fullName,
        phone: phone || null,
        address: address || null,
      });
      await refreshProfile();
      setProfileMsg('Profile updated successfully.');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Failed to update profile');
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await authService.uploadAvatar(file);
      await refreshProfile();
      setProfileMsg('Avatar updated!');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Avatar upload failed');
    }
  };

  const downloadReceipt = (donation: Donation) => {
    const text = [
      'HOPESPHERE DONATION RECEIPT',
      '===========================',
      `Receipt Number: ${donation.receipt_number || 'PENDING'}`,
      `Donation ID: ${donation.id}`,
      `Donor: ${profile?.full_name} (${profile?.email})`,
      `Campaign: ${donation.campaigns?.title || donation.campaign_id}`,
      `Amount: ${donation.currency} ${Number(donation.amount).toLocaleString('en-IN')}`,
      `Status: ${donation.status}`,
      `Date: ${new Date(donation.created_at).toLocaleString()}`,
    ].join('\n');

    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${donation.receipt_number || donation.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[#191322]">
            Welcome, <span className="text-[#7629D9]">{profile?.full_name}</span>
          </h1>
          <p className="text-sm text-[#645A75]">Donor Dashboard · Track your impact and receipts</p>
        </div>
        <Link
          to="/campaigns"
          className="inline-flex items-center gap-2 rounded-xl hope-gradient-btn px-5 py-2.5 text-sm font-bold text-white shadow-hope-sm"
        >
          <Heart className="h-4 w-4" />
          Explore Campaigns
        </Link>
      </div>

      {/* Stats */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Donated', value: `₹${totalDonated.toLocaleString('en-IN')}`, icon: Heart },
          { label: 'Monetary Donations', value: monetaryDonations.length, icon: Sparkles },
          { label: 'Item Donations', value: itemDonations.length, icon: Package },
          { label: 'Supported Campaigns', value: supportedCampaignCount, icon: User },
        ].map((stat) => (
          <div key={stat.label} className="rounded-3xl border border-[#EBD5FF] bg-white p-5 shadow-hope-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#645A75]">{stat.label}</span>
              <stat.icon className="h-4 w-4 text-[#7629D9]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#191322]">{stat.value}</p>
          </div>
        ))}
      </div>

      {error && <p className="mt-6 rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}

      {/* Monetary Donation History */}
      <div className="mt-10 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
        <h2 className="text-lg font-extrabold text-[#191322]">Monetary Donation History</h2>
        {loading ? (
          <p className="py-6 text-sm text-[#645A75]">Loading donations...</p>
        ) : monetaryDonations.length === 0 ? (
          <p className="py-6 text-sm text-[#645A75]">You haven't made any monetary donations yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#F3E8FF] text-xs text-[#645A75]">
                <tr>
                  <th className="py-3 pr-4">Campaign</th>
                  <th className="py-3 pr-4">Amount</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3E8FF]">
                {monetaryDonations.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3 pr-4 font-semibold text-[#191322]">
                      <Link to={`/campaigns/${d.campaign_id}`} className="hover:text-[#7629D9]">
                        {d.campaigns?.title || d.campaign_id}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 font-bold">
                      ₹{Number(d.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#645A75]">
                      {new Date(d.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() =>
                          setTrackingTarget({
                            type: 'MONETARY',
                            id: d.id,
                            title: d.campaigns?.title || 'Monetary Donation',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#EBD5FF] px-2.5 py-1 text-xs font-semibold text-[#4B168C] hover:bg-[#FBF7FF]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Track
                      </button>
                      {d.status === 'Successful' && (
                        <button
                          type="button"
                          onClick={() => downloadReceipt(d)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F3E8FF] px-2.5 py-1 text-xs font-semibold text-[#7629D9] hover:bg-[#EBD5FF]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Receipt
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Item Donations */}
      <div className="mt-8 rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
        <h2 className="text-lg font-extrabold text-[#191322]">Essential Item Donations</h2>
        {itemDonations.length === 0 ? (
          <p className="py-6 text-sm text-[#645A75]">No physical item donations submitted yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#F3E8FF] text-xs text-[#645A75]">
                <tr>
                  <th className="py-3 pr-4">Item</th>
                  <th className="py-3 pr-4">Quantity</th>
                  <th className="py-3 pr-4">Delivery</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Track</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3E8FF]">
                {itemDonations.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 pr-4 font-semibold text-[#191322]">{item.item_name}</td>
                    <td className="py-3 pr-4">{item.quantity} ({item.item_condition})</td>
                    <td className="py-3 pr-4 text-xs text-[#645A75]">{item.delivery_method}</td>
                    <td className="py-3 pr-4"><StatusBadge status={item.status} /></td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setTrackingTarget({
                            type: 'ITEM',
                            id: item.id,
                            title: `${item.quantity}x ${item.item_name}`,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#EBD5FF] px-2.5 py-1 text-xs font-semibold text-[#4B168C]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Track
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Profile Management & Recommended Campaigns */}
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <form onSubmit={handleProfileSave} className="rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
          <h2 className="text-lg font-extrabold text-[#191322]">Profile Settings</h2>
          <div className="mt-4 flex items-center gap-4">
            <img
              src={
                profile?.avatar_url ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.full_name || 'U')}&background=7629D9&color=fff`
              }
              alt="Avatar"
              className="h-14 w-14 rounded-2xl object-cover"
            />
            <label className="cursor-pointer rounded-xl border border-[#EBD5FF] px-3 py-2 text-xs font-bold text-[#7629D9] hover:bg-[#FBF7FF]">
              Upload Avatar
              <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
            </label>
          </div>
          <div className="mt-4 space-y-3">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone"
              className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm"
            />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Address"
              className="w-full rounded-xl border border-[#EBD5FF] px-4 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl hope-gradient-btn px-5 py-2.5 text-xs font-bold text-white"
            >
              Save Changes
            </button>
            {profileMsg && <p className="text-xs font-semibold text-[#7629D9]">{profileMsg}</p>}
          </div>
        </form>

        <div className="rounded-3xl border border-[#EBD5FF] bg-white p-6 shadow-hope-sm">
          <h2 className="text-lg font-extrabold text-[#191322]">Recommended Campaigns</h2>
          <div className="mt-4 space-y-3">
            {campaigns.slice(0, 3).map((c) => (
              <Link
                key={c.id}
                to={`/campaigns/${c.id}`}
                className="flex items-center justify-between rounded-2xl border border-[#F3E8FF] p-3 hover:bg-[#FBF7FF]"
              >
                <div>
                  <p className="text-sm font-bold text-[#191322]">{c.title}</p>
                  <p className="text-xs text-[#645A75]">{c.category}</p>
                </div>
                <span className="text-xs font-bold text-[#7629D9]">Donate →</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {trackingTarget && (
        <TrackingModal
          entityType={trackingTarget.type}
          entityId={trackingTarget.id}
          title={trackingTarget.title}
          onClose={() => setTrackingTarget(null)}
        />
      )}
    </div>
  );
};
