import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sprout,
  Sunrise,
  Truck,
  Zap,
} from 'lucide-react';
import { formatDateTime } from '../lib/api';
import type { VolunteerBadge, VolunteerBadgesResponse } from '../types';

interface VolunteerBadgesProps {
  data: VolunteerBadgesResponse | null;
  loading?: boolean;
}

type BadgeFilter = 'all' | 'earned' | 'locked';

const CATEGORY_LABELS: Record<VolunteerBadge['category'], string> = {
  weight: 'Weight Milestone',
  timing: 'Timing & Speed',
  consistency: 'Rescue Consistency',
};

function renderBadgeIcon(badgeId: string, earned: boolean) {
  const iconClass = earned ? 'w-5 h-5' : 'w-5 h-5 text-[#3B5246]/60';
  switch (badgeId) {
    case 'first_rescue':
      return <Sprout className={iconClass} />;
    case 'early_bird':
      return <Sunrise className={iconClass} />;
    case '100lb_hero':
      return <Award className={iconClass} />;
    case 'rapid_responder':
      return <Zap className={iconClass} />;
    case 'five_deliveries':
      return <Truck className={iconClass} />;
    case '250lb_guardian':
      return <ShieldCheck className={iconClass} />;
    default:
      return <Award className={iconClass} />;
  }
}

function getMedallionStyle(badge: VolunteerBadge): string {
  if (!badge.earned) {
    return 'bg-[#F8FAF9] border border-emerald-950/10 text-[#3B5246]/60';
  }
  if (badge.category === 'timing') {
    return 'bg-orange-50 border border-[#EA580C]/25 text-[#EA580C]';
  }
  if (badge.category === 'weight') {
    return 'bg-emerald-700 border border-emerald-800 text-white';
  }
  return 'bg-emerald-50 border border-emerald-700/25 text-emerald-800';
}

export function VolunteerBadges({ data, loading }: VolunteerBadgesProps) {
  const [filter, setFilter] = useState<BadgeFilter>('all');

  if (loading && !data) {
    return (
      <section className="space-y-4">
        <div className="h-8 w-64 bg-emerald-950/10 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="bg-white border border-emerald-950/10 rounded-xl h-40 animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  if (!data) {
    return null;
  }

  const { badges, earned_count, total_count } = data;
  const completionPct = total_count > 0 ? Math.round((earned_count / total_count) * 100) : 0;

  const visibleBadges = badges.filter((badge) => {
    if (filter === 'earned') return badge.earned;
    if (filter === 'locked') return !badge.earned;
    return true;
  });

  return (
    <section aria-labelledby="volunteer-badges-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="volunteer-badges-heading" className="font-display text-xl font-bold text-[#0F2419] flex items-center gap-2">
            <Award className="w-5 h-5 text-[#EA580C]" />
            <span>Volunteer Milestone Badges</span>
          </h2>
          <p className="text-sm text-[#3B5246] mt-0.5">
            Earn digital recognition automatically as you complete cumulative food rescue milestones.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-white border border-emerald-950/10 rounded-lg px-3.5 py-2 flex items-center gap-3">
            <div>
              <p className="text-[11px] font-medium text-[#3B5246]">Badges Unlocked</p>
              <p className="text-sm font-bold font-mono-num text-[#0F2419]">
                {earned_count} <span className="text-[#3B5246] font-normal">/ {total_count}</span>
              </p>
            </div>
            <div className="w-20 h-2 bg-emerald-950/10 rounded overflow-hidden">
              <div
                className="h-full bg-emerald-700 transition-all duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Filter Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all' as const, label: `All Badges (${total_count})` },
          { id: 'earned' as const, label: `Unlocked (${earned_count})` },
          { id: 'locked' as const, label: `In Progress (${total_count - earned_count})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white text-[#3B5246] border-emerald-950/10 hover:bg-emerald-50 hover:text-[#0F2419]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleBadges.length === 0 ? (
        <div className="bg-white border border-emerald-950/10 rounded-xl p-8 text-center text-sm text-[#3B5246]">
          {filter === 'earned'
            ? 'No badges unlocked yet. Complete your first pickup and delivery to unlock your first milestone!'
            : 'Every volunteer badge has been unlocked—incredible work!'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleBadges.map((badge) => {
            const pct =
              badge.progress_target > 0
                ? Math.min(100, Math.round((badge.progress_current / badge.progress_target) * 100))
                : 0;

            return (
              <div
                key={badge.id}
                className={`bg-white rounded-xl p-5 flex flex-col justify-between transition-colors ${
                  badge.earned
                    ? badge.category === 'timing'
                      ? 'border border-[#EA580C]/25 border-l-4 border-l-[#EA580C]'
                      : 'border border-emerald-700/25 border-l-4 border-l-emerald-700'
                    : 'border border-emerald-950/10 bg-white/80'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${getMedallionStyle(
                          badge
                        )}`}
                      >
                        {renderBadgeIcon(badge.id, badge.earned)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#3B5246]">
                          {CATEGORY_LABELS[badge.category]}
                        </p>
                        <h3 className="font-display text-base font-bold text-[#0F2419] truncate">
                          {badge.name}
                        </h3>
                      </div>
                    </div>

                    {badge.earned ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-700/20 px-2 py-0.5 rounded shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Unlocked</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3B5246] bg-[#F8FAF9] border border-emerald-950/10 px-2 py-0.5 rounded shrink-0">
                        <Lock className="w-3 h-3" />
                        <span>Locked</span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#3B5246] leading-relaxed mb-4">
                    {badge.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-emerald-950/10 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono-num font-semibold text-[#0F2419]">
                      {badge.progress_label}
                    </span>
                    <span className="font-mono-num text-[#3B5246]">
                      {badge.earned && badge.awarded_at
                        ? `Earned ${formatDateTime(badge.awarded_at)}`
                        : `${pct}%`}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-emerald-950/10 rounded overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        badge.earned
                          ? badge.category === 'timing'
                            ? 'bg-[#EA580C]'
                            : 'bg-emerald-700'
                          : 'bg-emerald-700/50'
                      }`}
                      style={{ width: `${Math.max(badge.progress_current > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
