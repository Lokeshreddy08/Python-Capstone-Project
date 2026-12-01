import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Leaf, Scale, Utensils, Car } from 'lucide-react';
import { UserRole, type UserImpactStats } from '../types';
import type { PageView } from './Navbar';

interface ImpactSectionProps {
  role: UserRole;
  impact: UserImpactStats | null;
  loading?: boolean;
  onNavigate: (page: PageView) => void;
}

const SHORT_CATEGORY_LABELS: Record<string, string> = {
  'Cooked Meals': 'Prepared',
  'Fresh Produce': 'Produce',
  'Bakery & Bread': 'Bakery',
  'Packaged Groceries': 'Groceries',
  'Dairy & Beverages': 'Dairy',
};

export function ImpactSection({ role, impact, loading, onNavigate }: ImpactSectionProps) {
  if (loading && !impact) {
    return (
      <section className="space-y-4">
        <div className="h-8 w-56 bg-emerald-950/10 rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-white border border-emerald-950/10 rounded-xl h-28 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-emerald-950/10 rounded-xl h-80 animate-pulse" />
          <div className="bg-white border border-emerald-950/10 rounded-xl h-80 animate-pulse" />
        </div>
      </section>
    );
  }

  if (!impact) {
    return null;
  }

  const { summary, by_category, timeline } = impact;
  const drivingMilesEquivalent = Math.round(summary.co2_kg_prevented / 0.404);
  const hasActivity = summary.total_pounds_rescued > 0;

  const categoryChartData = by_category.map((row) => ({
    ...row,
    shortCategory: SHORT_CATEGORY_LABELS[row.category] || row.category,
  }));

  const roleSubtitle: Record<UserRole, string> = {
    [UserRole.Donor]: 'Cumulative surplus food weight shared and estimated landfill carbon emissions prevented by your donations.',
    [UserRole.NGO]: 'Total rescued food weight received or requested and estimated emissions avoided through your shelter distributions.',
    [UserRole.Volunteer]: 'Total rescued food transported and estimated carbon footprint prevented across your pickup runs.',
    [UserRole.Admin]: 'Platform-wide surplus food weight rescued and estimated greenhouse gas emissions prevented.',
  };

  return (
    <section aria-labelledby="impact-section-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="impact-section-heading" className="font-display text-xl font-bold text-[#0F2419]">
            Impact &amp; Sustainability Statistics
          </h2>
          <p className="text-sm text-[#3B5246] mt-0.5">
            {roleSubtitle[role]}
          </p>
        </div>
        <span className="text-[11px] font-mono-num text-[#3B5246] bg-white border border-emerald-950/10 px-3 py-1.5 rounded-lg">
          Basis: ~1.2 lbs/serving · ~1.72 kg CO₂e prevented per lb rescued
        </span>
      </div>

      {/* 4-Card Impact KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-emerald-950/10 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#3B5246] mb-2">
            <span>Total Food Rescued</span>
            <Scale className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold font-mono-num text-[#0F2419]">
            {summary.total_pounds_rescued.toLocaleString()} <span className="text-sm font-semibold">lbs</span>
          </p>
          <p className="text-[11px] text-[#3B5246] mt-1 font-mono-num">
            {summary.completed_pounds_rescued.toLocaleString()} lbs delivered · {summary.active_pounds_pipeline.toLocaleString()} lbs active
          </p>
        </div>

        <div className="bg-white border border-emerald-950/10 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#3B5246] mb-2">
            <span>Carbon Emissions Prevented</span>
            <Leaf className="w-4 h-4 text-[#EA580C]" />
          </div>
          <p className="text-2xl font-bold font-mono-num text-[#EA580C]">
            {summary.co2_kg_prevented.toLocaleString()} <span className="text-sm font-semibold">kg CO₂e</span>
          </p>
          <p className="text-[11px] text-[#3B5246] mt-1 font-mono-num">
            ~{summary.co2_lbs_prevented.toLocaleString()} lbs CO₂e avoided
          </p>
        </div>

        <div className="bg-white border border-emerald-950/10 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#3B5246] mb-2">
            <span>Meals / Servings Impact</span>
            <Utensils className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold font-mono-num text-[#0F2419]">
            {summary.total_servings.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#3B5246] mt-1 font-mono-num">
            {summary.completed_rescues} completed · {summary.active_rescues} in progress
          </p>
        </div>

        <div className="bg-white border border-emerald-950/10 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#3B5246] mb-2">
            <span>Driving Emissions Offset</span>
            <Car className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold font-mono-num text-emerald-800">
            ~{drivingMilesEquivalent.toLocaleString()} <span className="text-sm font-semibold">mi</span>
          </p>
          <p className="text-[11px] text-[#3B5246] mt-1">
            Equivalent passenger car miles avoided
          </p>
        </div>
      </div>

      {!hasActivity && (
        <div className="bg-emerald-50/70 border border-emerald-700/20 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#0F2419]">
              Start tracking your personal rescue impact
            </p>
            <p className="text-xs text-[#3B5246] mt-0.5">
              {role === UserRole.Donor
                ? 'Publish your first surplus food listing to see pounds rescued and carbon emissions avoided here.'
                : role === UserRole.NGO
                  ? 'Request available food donations to measure pounds received and emissions prevented.'
                  : 'Claim an open pickup assignment above to track your rescued food weight and carbon offset.'}
            </p>
          </div>
          {role === UserRole.Donor && (
            <button
              type="button"
              onClick={() => onNavigate('donate')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Donate Surplus Food
            </button>
          )}
          {role === UserRole.NGO && (
            <button
              type="button"
              onClick={() => onNavigate('available')}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Browse Available Food
            </button>
          )}
        </div>
      )}

      {/* Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Food Rescued & CO2e Prevented Trend */}
        <div className="bg-white border border-emerald-950/10 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-[#0F2419]">
              6-Month Rescue &amp; Carbon Offset Trend
            </h3>
            <p className="text-xs text-[#3B5246]">
              Monthly pounds of food rescued alongside estimated kg CO₂e prevented
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeline} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="foodRescuedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#047857" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#047857" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="co2PreventedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EA580C" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#EA580C" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 11, fill: '#3B5246' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#3B5246' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: 'rgba(6, 78, 59, 0.15)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#0F2419',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Area
                  type="monotone"
                  dataKey="pounds_rescued"
                  name="Food Rescued (lbs)"
                  stroke="#047857"
                  strokeWidth={2.5}
                  fill="url(#foodRescuedGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="co2_kg_prevented"
                  name="CO₂e Prevented (kg)"
                  stroke="#EA580C"
                  strokeWidth={2.5}
                  fill="url(#co2PreventedGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Impact Breakdown */}
        <div className="bg-white border border-emerald-950/10 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-[#0F2419]">
              Impact by Food Category
            </h3>
            <p className="text-xs text-[#3B5246]">
              Distribution of rescued food weight and avoided emissions across food types
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortCategory"
                  tick={{ fontSize: 11, fill: '#3B5246' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#3B5246' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: 'rgba(6, 78, 59, 0.15)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#0F2419',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar
                  dataKey="pounds_rescued"
                  name="Food Rescued (lbs)"
                  fill="#047857"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="co2_kg_prevented"
                  name="CO₂e Prevented (kg)"
                  fill="#EA580C"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
