'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ArrowLeft, Award, Loader2 } from 'lucide-react';
import { ApplicationRecord } from '@/lib/store';

const RecruitmentCharts = dynamic(() => import('@/components/admin/RecruitmentCharts'), {
  ssr: false,
  loading: () => (
    <div className="h-72 glass-panel rounded-3xl border border-gold-300 flex items-center justify-center text-xs text-gray-500">
      <Loader2 className="w-5 h-5 animate-spin text-gold-600 mr-2" /> Loading interactive charts...
    </div>
  ),
});

export default function RecruitmentAnalyticsPage() {
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState('');

  useEffect(() => {
    fetch('/api/admin/applications')
      .then((res) => res.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) setApplications(json.data);
        else throw Error('Unable to load application data.');
      }).catch(()=>setError('Unable to load recruitment data. Refresh to retry.')).finally(()=>setLoading(false));
  }, []);

  // Compute Metrics
  const total = applications.length;
  const hired = applications.filter((a) => ['SELECTED','HIRED'].includes(a.status)).length;
  const shortlisted = applications.filter((a) => a.status === 'INTERVIEW_SCHEDULED' || a.status === 'REVIEWED').length;
  const rejected = applications.filter((a) => a.status === 'REJECTED').length;

  // City Data Aggregation
  const cityCounts: Record<string, number> = {};
  applications.forEach((a) => {
    cityCounts[a.city] = (cityCounts[a.city] || 0) + 1;
  });
  const cityData = Object.keys(cityCounts).map((city) => ({
    name: city,
    applications: cityCounts[city],
  }));

  // Aggregate real records by calendar month in India.
  const monthlyCounts = new Map<string,number>();
  for (const app of applications) {
    const date = new Date(app.createdAt);
    if (!Number.isFinite(+date)) continue;
    const key = new Date(+date+330*60000).toISOString().slice(0,7);
    monthlyCounts.set(key,(monthlyCounts.get(key)||0)+1);
  }
  const monthlyData = [...monthlyCounts.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,count])=>({month:new Date(key+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'short',year:'2-digit',timeZone:'UTC'}),count}));
  // Current statuses, not a fabricated historical conversion funnel.
  const funnelData = [
    { stage: 'Selected / hired', count: hired },
    { stage: 'Under review / interview', count: shortlisted },
    { stage: 'Rejected', count: rejected },
    { stage: 'Other statuses', count: total - hired - shortlisted - rejected },
  ];

  const COLORS = ['#D8A64F', '#B6852F', '#8F6321', '#2E2E2E', '#10B981', '#F43F5E'];

  return (
    <div className="min-h-screen bg-cream-bg p-6 sm:p-10 space-y-8">
      {/* Header */}
      <div className="max-w-7xl mx-auto space-y-4">
        <Link href="/admin/recruitment" className="text-xs font-semibold text-gold-600 hover:underline inline-flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to applicants
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-serif font-bold text-charcoal">Hiring analytics</h1>
            <p className="text-xs text-gray-600">Visual performance metrics, city demographics, and hiring conversion rates.</p>
          </div>
        </div>

        {loading?<div role="status" className="rounded-xl bg-white p-5">Loading hiring data…</div>:error?<div role="alert" className="rounded-xl bg-amber-50 p-5">{error}</div>:<>
        {/* Core Metric Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="glass-panel p-5 rounded-2xl border border-gold-300">
            <p className="text-xs text-gray-500 font-semibold">Total Applications</p>
            <p className="text-3xl font-bold text-charcoal mt-1">{total}</p>
          </div>
          <div className="glass-panel p-5 rounded-2xl border border-gold-300">
            <p className="text-xs text-gray-500 font-semibold">Review / interview rate</p>
            <p className="text-3xl font-bold text-amber-600 mt-1">{total > 0 ? Math.round((shortlisted / total) * 100) : 0}%</p>
          </div>
          <div className="glass-panel p-5 rounded-2xl border border-gold-300">
            <p className="text-xs text-gray-500 font-semibold">Selected / hired</p>
            <p className="text-3xl font-bold text-emerald-600 mt-1">{hired}</p>
          </div>
          <div className="glass-panel p-5 rounded-2xl border border-gold-300">
            <p className="text-xs text-gray-500 font-semibold">Conversion Rate</p>
            <p className="text-3xl font-bold text-gold-600 mt-1">{total > 0 ? Math.round((hired / total) * 100) : 0}%</p>
          </div>
        </div>

        {/* Dynamically Loaded Charts Component */}
        <RecruitmentCharts monthlyData={monthlyData} cityData={cityData} colors={COLORS} />

        {/* Hiring Funnel Stage breakdown */}
        <div className="glass-panel p-6 rounded-3xl border border-gold-300 mt-8">
          <h3 className="text-lg font-serif font-bold text-charcoal mb-6 flex items-center gap-2">
            <Award className="w-5 h-5 text-gold-600" /> Current application statuses
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {funnelData.map((stage) => (
              <div key={stage.stage} className="bg-gold-50/70 p-5 rounded-2xl border border-gold-200 text-center relative">
                <p className="text-sm font-semibold text-charcoal mt-1">{stage.stage}</p>
                <p className="text-2xl font-bold text-gold-600 mt-2">{stage.count} <span className="text-xs text-gray-500 font-normal">candidates</span></p>
              </div>
            ))}
          </div>
        </div>
      </>}
      </div>
    </div>
  );
}

