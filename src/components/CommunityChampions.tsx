import { Award, Medal, Trophy, Truck, Leaf } from 'lucide-react';
import { UserRole, type ChampionsLeaderboardResponse } from '../types';

interface CommunityChampionsProps {
  role: UserRole;
  leaderboard: ChampionsLeaderboardResponse | null;
  loading?: boolean;
}

export function CommunityChampions({
  role,
  leaderboard,
  loading,
}: CommunityChampionsProps) {
  if (loading && !leaderboard) {
    return (
      <section className="space-y-4">
        <div className="h-8 w-64 bg-emerald-950/10 rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-emerald-950/10 rounded-xl h-36 animate-pulse" />
          ))}
        </div>
        <div className="bg-white border border-emerald-950/10 rounded-xl h-64 animate-pulse" />
      </section>
    );
  }

  if (!leaderboard) {
    return null;
  }

  const { champions, current_user_entry, total_volunteers } = leaderboard;
  const topThree = champions.slice(0, 3);
  const maxPounds = Math.max(1, ...champions.map((c) => c.pounds_rescued));

  // Calculate gap to next rank above if signed-in user is a volunteer
  let nextRankTarget: { name: string; diffLbs: number; nextRank: number } | null = null;
  if (current_user_entry && current_user_entry.rank > 1) {
    const above = champions.find((c) => c.rank === current_user_entry.rank - 1);
    if (above) {
      nextRankTarget = {
        name: above.name,
        diffLbs: Number(Math.max(0.1, above.pounds_rescued - current_user_entry.pounds_rescued).toFixed(1)),
        nextRank: above.rank,
      };
    }
  }

  return (
    <section aria-labelledby="champions-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="champions-heading" className="font-display text-xl font-bold text-[#0F2419] flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#EA580C]" />
            <span>Community Champions</span>
          </h2>
          <p className="text-sm text-[#3B5246] mt-0.5">
            Top community volunteers ranked by verified pounds of surplus food rescued and delivered.
          </p>
        </div>
        <span className="text-xs font-mono-num text-[#3B5246] bg-white border border-emerald-950/10 px-3 py-1.5 rounded-lg">
          {total_volunteers} active {total_volunteers === 1 ? 'volunteer' : 'volunteers'}
        </span>
      </div>

      {/* Volunteer Standing Motivation Callout */}
      {role === UserRole.Volunteer && current_user_entry && (
        <div className="bg-emerald-50/70 border border-emerald-700/20 border-l-4 border-l-emerald-700 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#0F2419]">
              Your Current Standing: <span className="font-mono-num text-emerald-800">#{current_user_entry.rank}</span> of {total_volunteers}
            </p>
            <p className="text-xs text-[#3B5246]">
              {current_user_entry.rank === 1 ? (
                <>You are currently leading the Community Champions board with <strong className="font-mono-num text-[#0F2419]">{current_user_entry.pounds_rescued.toLocaleString()} lbs</strong> rescued!</>
              ) : nextRankTarget ? (
                <>
                  You have rescued <strong className="font-mono-num text-[#0F2419]">{current_user_entry.pounds_rescued.toLocaleString()} lbs</strong>. Rescue{' '}
                  <strong className="font-mono-num text-[#EA580C]">{nextRankTarget.diffLbs} more lbs</strong> to move into{' '}
                  <strong>#{nextRankTarget.nextRank}</strong> ahead of {nextRankTarget.name}.
                </>
              ) : (
                <>Complete your next pickup delivery to climb the Community Champions standings.</>
              )}
            </p>
          </div>
          {current_user_entry.active_deliveries > 0 && (
            <span className="text-xs font-semibold text-[#EA580C] font-mono-num">
              +{current_user_entry.active_pounds.toLocaleString()} lbs in transit ({current_user_entry.active_deliveries} active)
            </span>
          )}
        </div>
      )}

      {/* Top 3 Podium Cards */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((champ) => {
            const isFirst = champ.rank === 1;
            const isSecond = champ.rank === 2;
            return (
              <div
                key={champ.id}
                className={`bg-white rounded-xl p-5 flex flex-col justify-between transition-colors ${
                  isFirst
                    ? 'border border-orange-500/40 border-t-4 border-t-[#EA580C]'
                    : isSecond
                      ? 'border border-emerald-700/30 border-t-4 border-t-emerald-700'
                      : 'border border-emerald-950/15 border-t-4 border-t-emerald-900/40'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold font-mono-num ${
                        isFirst
                          ? 'bg-[#EA580C] text-white'
                          : isSecond
                            ? 'bg-emerald-700 text-white'
                            : 'bg-[#F8FAF9] text-[#0F2419] border border-emerald-950/15'
                      }`}
                    >
                      {isFirst ? (
                        <Trophy className="w-3.5 h-3.5" />
                      ) : isSecond ? (
                        <Award className="w-3.5 h-3.5" />
                      ) : (
                        <Medal className="w-3.5 h-3.5" />
                      )}
                      <span>Rank #{champ.rank}</span>
                    </span>

                    {champ.is_current_user && (
                      <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-700/20 px-2 py-0.5 rounded">
                        You
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-base font-bold text-[#0F2419] truncate">
                    {champ.name}
                  </h3>
                  <p className="text-xs text-[#3B5246] truncate mb-4">
                    {champ.organization_name || 'Independent Volunteer Courier'}
                  </p>
                </div>

                <div className="pt-3 border-t border-emerald-950/10 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-2xl font-bold font-mono-num text-[#0F2419]">
                      {champ.pounds_rescued.toLocaleString()}{' '}
                      <span className="text-xs font-semibold text-[#3B5246]">lbs</span>
                    </p>
                    <p className="text-[11px] text-[#3B5246] font-mono-num">
                      {champ.completed_deliveries}{' '}
                      {champ.completed_deliveries === 1 ? 'delivery' : 'deliveries'} ·{' '}
                      {champ.total_servings.toLocaleString()} meals
                    </p>
                  </div>
                  <span className="text-[11px] font-mono-num font-semibold text-emerald-800 inline-flex items-center gap-1">
                    <Leaf className="w-3 h-3" />
                    {champ.co2_kg_prevented.toLocaleString()} kg CO₂e
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Leaderboard Standings */}
      <div className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-emerald-950/10 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-[#0F2419]">
            Volunteer Rescue Standings
          </h3>
          <span className="text-xs text-[#3B5246]">
            Ranked by completed rescue weight (lbs)
          </span>
        </div>

        {champions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#3B5246]">
            No volunteer rescues recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8FAF9] border-b border-emerald-950/10 text-xs text-[#3B5246]">
                <tr>
                  <th className="py-3 px-4 font-semibold w-16">Rank</th>
                  <th className="py-3 px-4 font-semibold">Volunteer</th>
                  <th className="py-3 px-4 font-semibold">Deliveries</th>
                  <th className="py-3 px-4 font-semibold">Meals</th>
                  <th className="py-3 px-4 font-semibold">CO₂e Prevented</th>
                  <th className="py-3 px-4 font-semibold min-w-[190px]">Food Rescued</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-950/10">
                {champions.map((c) => {
                  const pct = Math.min(100, Math.round((c.pounds_rescued / maxPounds) * 100));
                  return (
                    <tr
                      key={c.id}
                      className={c.is_current_user ? 'bg-emerald-50/50' : 'hover:bg-[#F8FAF9]/60'}
                    >
                      <td className="py-3.5 px-4 font-mono-num font-bold text-[#0F2419]">
                        #{c.rank}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[#0F2419]">{c.name}</span>
                          {c.is_current_user && (
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#3B5246]">
                          {c.organization_name || 'Community Volunteer'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono-num text-[#3B5246]">
                        <span>{c.completed_deliveries}</span>
                        {c.active_deliveries > 0 && (
                          <span className="ml-1.5 text-[#EA580C] inline-flex items-center gap-0.5">
                            <Truck className="w-3 h-3" />+{c.active_deliveries}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono-num text-[#3B5246]">
                        {c.total_servings.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono-num text-emerald-800 font-medium">
                        {c.co2_kg_prevented.toLocaleString()} kg
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-between gap-2 text-xs mb-1">
                          <span className="font-mono-num font-bold text-[#0F2419]">
                            {c.pounds_rescued.toLocaleString()} lbs
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-emerald-950/10 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              c.rank === 1 ? 'bg-[#EA580C]' : 'bg-emerald-700'
                            }`}
                            style={{ width: `${Math.max(c.pounds_rescued > 0 ? 6 : 0, pct)}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
