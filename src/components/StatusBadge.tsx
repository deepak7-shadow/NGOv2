import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  // Positive / Verified / Active
  Verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Successful: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Captured: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Received: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Distributed: 'bg-purple-50 text-[#7629D9] border-[#EBD5FF]',
  Completed: 'bg-purple-50 text-[#7629D9] border-[#EBD5FF]',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Fulfilled: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Independently Verified': 'bg-emerald-50 text-emerald-700 border-emerald-200',

  // Pending / In Progress
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  'Pending Review': 'bg-amber-50 text-amber-700 border-amber-200',
  'Pending Payment': 'bg-amber-50 text-amber-700 border-amber-200',
  Initiated: 'bg-slate-50 text-slate-700 border-slate-200',
  Submitted: 'bg-amber-50 text-amber-700 border-amber-200',
  Accepted: 'bg-sky-50 text-sky-700 border-sky-200',
  'Collection Scheduled': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Additional Information Required': 'bg-orange-50 text-orange-700 border-orange-200',
  'Under Review': 'bg-amber-50 text-amber-700 border-amber-200',
  'Partially Fulfilled': 'bg-sky-50 text-sky-700 border-sky-200',
  Open: 'bg-amber-50 text-amber-700 border-amber-200',
  Draft: 'bg-slate-100 text-slate-600 border-slate-200',
  'NGO Reported': 'bg-purple-50 text-[#7629D9] border-[#EBD5FF]',

  // Negative / Failed / Rejected
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Failed: 'bg-rose-50 text-rose-700 border-rose-200',
  Suspended: 'bg-rose-50 text-rose-700 border-rose-200',
  Refunded: 'bg-slate-100 text-slate-700 border-slate-200',
  Dismissed: 'bg-slate-100 text-slate-600 border-slate-200',
  Closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const StatusBadge: React.FC<{ status: string; className?: string }> = ({
  status,
  className = '',
}) => {
  const style = STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style} ${className}`}
    >
      {status}
    </span>
  );
};
