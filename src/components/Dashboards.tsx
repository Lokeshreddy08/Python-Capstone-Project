import { useState, useEffect, type FormEvent } from 'react';
import {
  Bell,
  Check,
  Clock,
  History,
  LayoutDashboard,
  MapPin,
  Package,
  Truck,
  User as UserIcon,
  CheckCircle2,
  AlertCircle,
  Trash2,
  BarChart3,
  Trophy,
  Award,
} from 'lucide-react';
import { apiRequest, formatDateTime, formatRemainingTime } from '../lib/api';
import {
  DonationStatus,
  RequestStatus,
  UserRole,
  type AppNotification,
  type ChampionsLeaderboardResponse,
  type DonationHistoryRecord,
  type FoodDonation,
  type FoodRequest,
  type UserImpactStats,
  type UserProfile,
  type VolunteerBadge,
  type VolunteerBadgesResponse,
} from '../types';
import { ImpactSection } from './ImpactSection';
import { CommunityChampions } from './CommunityChampions';
import { VolunteerBadges } from './VolunteerBadges';
import type { PageView } from './Navbar';

interface DashboardsProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNavigate: (page: PageView) => void;
  onRefreshGlobal: () => void;
  onNotify?: (toast: {
    type: 'success' | 'error' | 'info';
    title: string;
    message: string;
    meta?: string;
  }) => void;
}

type WorkspaceSection = 'main' | 'badges' | 'impact' | 'champions' | 'notifications' | 'history' | 'profile';

interface AdminOverview {
  total_users: number;
  total_donors: number;
  total_ngos: number;
  total_volunteers: number;
  total_donations: number;
  pending_requests: number;
  approved_requests: number;
  completed_donations: number;
}

function StatusText({ status }: { status: string }) {
  const colorMap: Record<string, string> = {
    Available: 'text-emerald-800',
    Pending: 'text-amber-700',
    Accepted: 'text-emerald-800',
    'Volunteer Assigned': 'text-emerald-800',
    'Pickup in Progress': 'text-[#EA580C]',
    Delivered: 'text-emerald-800',
    Completed: 'text-emerald-900 font-semibold',
    Rejected: 'text-red-700',
    Cancelled: 'text-red-700',
    Requested: 'text-amber-700',
    Assigned: 'text-[#EA580C]',
  };
  return <span className={`font-medium ${colorMap[status] || 'text-[#3B5246]'}`}>{status}</span>;
}

export function Dashboards({ user, onUserUpdated, onNavigate, onRefreshGlobal, onNotify }: DashboardsProps) {
  const [section, setSection] = useState<WorkspaceSection>('main');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [history, setHistory] = useState<DonationHistoryRecord[]>([]);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Donor state
  const [donorDonations, setDonorDonations] = useState<FoodDonation[]>([]);
  const [donorRequests, setDonorRequests] = useState<FoodRequest[]>([]);

  // NGO state
  const [ngoRequests, setNgoRequests] = useState<FoodRequest[]>([]);

  // Volunteer state
  const [availablePickups, setAvailablePickups] = useState<FoodRequest[]>([]);
  const [myTasks, setMyTasks] = useState<FoodRequest[]>([]);
  const [claimingRequestId, setClaimingRequestId] = useState<number | null>(null);
  const [volunteerBadges, setVolunteerBadges] = useState<VolunteerBadgesResponse | null>(null);
  const [badgesLoading, setBadgesLoading] = useState(false);

  // Impact & Leaderboard state
  const [impact, setImpact] = useState<UserImpactStats | null>(null);
  const [impactLoading, setImpactLoading] = useState(true);
  const [leaderboard, setLeaderboard] = useState<ChampionsLeaderboardResponse | null>(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);

  // Admin state
  const [adminTab, setAdminTab] = useState<'requests' | 'listings' | 'users'>('requests');
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminRequests, setAdminRequests] = useState<FoodRequest[]>([]);
  const [adminDonations, setAdminDonations] = useState<FoodDonation[]>([]);

  // Profile form state
  const [profileName, setProfileName] = useState(user.name);
  const [profileOrg, setProfileOrg] = useState(user.organization_name);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [profileAddress, setProfileAddress] = useState(user.address);

  const showMessage = (type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 5000);
  };

  const loadNotificationsAndHistory = async () => {
    try {
      const [notifRes, histRes, impactRes, leaderboardRes] = await Promise.all([
        apiRequest<{ notifications: AppNotification[]; unreadCount: number }>('/api/notifications'),
        apiRequest<{ history: DonationHistoryRecord[] }>('/api/history'),
        apiRequest<UserImpactStats>('/api/impact'),
        apiRequest<ChampionsLeaderboardResponse>('/api/volunteers/leaderboard'),
      ]);
      setNotifications(notifRes.notifications);
      setUnreadCount(notifRes.unreadCount);
      setHistory(histRes.history);
      setImpact(impactRes);
      setLeaderboard(leaderboardRes);
    } catch {
      // silent
    } finally {
      setImpactLoading(false);
      setLeaderboardLoading(false);
    }
  };

  const loadRoleData = async () => {
    try {
      if (user.role === UserRole.Donor) {
        const res = await apiRequest<{ donations: FoodDonation[]; requests: FoodRequest[] }>('/api/donor/donations');
        setDonorDonations(res.donations);
        setDonorRequests(res.requests);
      } else if (user.role === UserRole.NGO) {
        const res = await apiRequest<{ requests: FoodRequest[] }>('/api/ngo/requests');
        setNgoRequests(res.requests);
      } else if (user.role === UserRole.Volunteer) {
        const [assignRes, badgesRes] = await Promise.all([
          apiRequest<{ availablePickups: FoodRequest[]; myTasks: FoodRequest[] }>('/api/volunteer/assignments'),
          apiRequest<VolunteerBadgesResponse>('/api/volunteer/badges'),
        ]);
        setAvailablePickups(assignRes.availablePickups);
        setMyTasks(assignRes.myTasks);
        setVolunteerBadges(badgesRes);
        setBadgesLoading(false);
      } else if (user.role === UserRole.Admin) {
        const [ov, usersRes, reqRes, donRes] = await Promise.all([
          apiRequest<AdminOverview>('/api/admin/overview'),
          apiRequest<{ users: UserProfile[] }>('/api/admin/users'),
          apiRequest<{ requests: FoodRequest[] }>('/api/admin/requests'),
          apiRequest<{ donations: FoodDonation[] }>('/api/donations?all=true'),
        ]);
        setAdminOverview(ov);
        setAdminUsers(usersRes.users);
        setAdminRequests(reqRes.requests);
        setAdminDonations(donRes.donations);
      }
    } catch (err) {
      setBadgesLoading(false);
      showMessage('error', err instanceof Error ? err.message : 'Unable to load dashboard data.');
    }
  };

  useEffect(() => {
    setImpactLoading(true);
    if (user.role === UserRole.Volunteer) {
      setBadgesLoading(true);
    } else {
      setVolunteerBadges(null);
      setBadgesLoading(false);
    }
    loadRoleData();
    loadNotificationsAndHistory();
  }, [user.id, user.role]);

  useEffect(() => {
    if (user.role !== UserRole.Volunteer) return;
    const interval = setInterval(() => {
      loadRoleData();
      loadNotificationsAndHistory();
    }, 15000);
    return () => clearInterval(interval);
  }, [user.id, user.role]);

  // Actions
  const handleDonorDecision = async (requestId: number, decision: RequestStatus.Accepted | RequestStatus.Rejected) => {
    try {
      await apiRequest(`/api/requests/${requestId}/donor-decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      showMessage('success', `Request marked as ${decision}.`);
      loadRoleData();
      loadNotificationsAndHistory();
      onRefreshGlobal();
    } catch (err) {
      showMessage('error', err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleDonationStatus = async (donationId: number, status: DonationStatus) => {
    try {
      await apiRequest(`/api/donations/${donationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showMessage('success', `Listing updated to ${status}.`);
      loadRoleData();
      loadNotificationsAndHistory();
      onRefreshGlobal();
    } catch (err) {
      showMessage('error', err instanceof Error ? err.message : 'Unable to update listing.');
    }
  };

  const handleNgoConfirmCompleted = async (requestId: number) => {
    try {
      await apiRequest(`/api/requests/${requestId}/ngo-confirm`, {
        method: 'PATCH',
      });
      showMessage('success', 'Delivery confirmed and marked Completed.');
      loadRoleData();
      loadNotificationsAndHistory();
      onRefreshGlobal();
    } catch (err) {
      showMessage('error', err instanceof Error ? err.message : 'Unable to confirm delivery.');
    }
  };

  const handleVolunteerClaim = async (item: FoodRequest) => {
    if (claimingRequestId !== null) return;
    setClaimingRequestId(item.id);
    try {
      const res = await apiRequest<{ success: boolean; task?: FoodRequest }>(
        `/api/volunteer/claim/${item.id}`,
        { method: 'POST' }
      );
      setAvailablePickups((prev) => prev.filter((p) => p.id !== item.id));
      if (res.task) {
        setMyTasks((prev) => [res.task!, ...prev]);
      }
      onNotify?.({
        type: 'success',
        title: 'Food Donation Claimed',
        message: `${item.food_name || 'Surplus food'}${item.servings ? ` (${item.servings} servings)` : ''} is now assigned to you.`,
        meta: `Pickup: ${item.pickup_location} → Deliver: ${item.delivery_location}`,
      });
      showMessage('success', 'Pickup assignment claimed! Check your Assigned Tasks below.');
      loadRoleData();
      loadNotificationsAndHistory();
    } catch (err) {
      const errorText = err instanceof Error ? err.message : 'Unable to claim pickup.';
      onNotify?.({
        type: 'error',
        title: 'Could Not Claim Pickup',
        message: errorText,
      });
      showMessage('error', errorText);
      loadRoleData();
    } finally {
      setClaimingRequestId(null);
    }
  };

  const handleVolunteerStatus = async (task: FoodRequest, status: RequestStatus) => {
    try {
      const res = await apiRequest<{
        success: boolean;
        status: RequestStatus;
        newly_awarded?: VolunteerBadge[];
      }>(`/api/volunteer/status/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify?.({
        type: status === RequestStatus.Completed ? 'success' : 'info',
        title: `Pickup Status: ${status}`,
        message: `${task.food_name || 'Assignment'} updated to ${status}.`,
        meta:
          status === RequestStatus.PickupInProgress
            ? `Heading to ${task.pickup_location}`
            : `Destination: ${task.delivery_location}`,
      });
      if (res.newly_awarded && res.newly_awarded.length > 0) {
        for (const badge of res.newly_awarded) {
          onNotify?.({
            type: 'success',
            title: `Milestone Badge Unlocked: ${badge.name}`,
            message: badge.description,
            meta: badge.progress_label,
          });
        }
      }
      showMessage('success', `Task updated to ${status}.`);
      loadRoleData();
      loadNotificationsAndHistory();
      onRefreshGlobal();
    } catch (err) {
      const errorText = err instanceof Error ? err.message : 'Unable to update status.';
      onNotify?.({
        type: 'error',
        title: 'Status Update Failed',
        message: errorText,
      });
      showMessage('error', errorText);
    }
  };

  const handleAdminRequestUpdate = async (requestId: number, payload: { status?: string; volunteer_id?: number | null }) => {
    try {
      await apiRequest(`/api/admin/requests/${requestId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showMessage('success', 'Request assignment updated.');
      loadRoleData();
      loadNotificationsAndHistory();
      onRefreshGlobal();
    } catch (err) {
      showMessage('error', err instanceof Error ? err.message : 'Unable to update request.');
    }
  };

  const handleAdminDeleteDonation = async (donationId: number) => {
    try {
      await apiRequest(`/api/admin/donations/${donationId}`, { method: 'DELETE' });
      showMessage('success', 'Donation listing removed.');
      loadRoleData();
      onRefreshGlobal();
    } catch (err) {
      showMessage('error', err instanceof Error ? err.message : 'Unable to delete listing.');
    }
  };

  const handleAdminToggleVerify = async (targetUser: UserProfile) => {
    try {
      await apiRequest(`/api/admin/users/${targetUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_verified: !targetUser.is_verified }),
      });
      showMessage('success', `Updated verification for ${targetUser.name}.`);
      loadRoleData();
    } catch (err) {
      showMessage('error', err instanceof Error ? err.message : 'Unable to update user.');
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: profileName,
          organization_name: profileOrg,
          phone: profilePhone,
          address: profileAddress,
        }),
      });
      onUserUpdated(res.user);
      showMessage('success', 'Profile saved.');
    } catch (err) {
      showMessage('error', err instanceof Error ? err.message : 'Profile update failed.');
    }
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    loadNotificationsAndHistory();
  };

  const roleLabels: Record<UserRole, string> = {
    [UserRole.Donor]: 'Food Donor Dashboard',
    [UserRole.NGO]: 'NGO Distribution Dashboard',
    [UserRole.Volunteer]: 'Volunteer Dispatch Dashboard',
    [UserRole.Admin]: 'Platform Administration',
  };

  const volunteersList = adminUsers.filter((u) => u.role === UserRole.Volunteer);

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Sidebar */}
        <aside className="lg:col-span-3 space-y-6">
          <div className="bg-white border border-emerald-950/10 rounded-xl p-5">
            <p className="text-xs font-semibold text-emerald-800 mb-1">
              {user.role.toUpperCase()} ACCOUNT
            </p>
            <h2 className="font-display text-lg font-bold text-[#0F2419] truncate">{user.name}</h2>
            <p className="text-xs text-[#3B5246] truncate">{user.organization_name || user.email}</p>
          </div>

          <nav className="bg-white border border-emerald-950/10 rounded-xl p-2 space-y-1">
            <button
              type="button"
              onClick={() => setSection('main')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                section === 'main' ? 'bg-emerald-700 text-white' : 'text-[#3B5246] hover:bg-emerald-50 hover:text-[#0F2419]'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>{roleLabels[user.role]}</span>
            </button>

            {user.role === UserRole.Volunteer && (
              <button
                type="button"
                onClick={() => setSection('badges')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  section === 'badges' ? 'bg-emerald-700 text-white' : 'text-[#3B5246] hover:bg-emerald-50 hover:text-[#0F2419]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Award className="w-4 h-4 shrink-0" />
                  <span>My Badges</span>
                </span>
                {volunteerBadges && (
                  <span className="font-mono-num text-xs font-semibold">
                    {volunteerBadges.earned_count}/{volunteerBadges.total_count}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSection('impact')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                section === 'impact' ? 'bg-emerald-700 text-white' : 'text-[#3B5246] hover:bg-emerald-50 hover:text-[#0F2419]'
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span>Impact Statistics</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('champions')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                section === 'champions' ? 'bg-emerald-700 text-white' : 'text-[#3B5246] hover:bg-emerald-50 hover:text-[#0F2419]'
              }`}
            >
              <Trophy className="w-4 h-4 shrink-0" />
              <span>Community Champions</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('notifications')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                section === 'notifications' ? 'bg-emerald-700 text-white' : 'text-[#3B5246] hover:bg-emerald-50 hover:text-[#0F2419]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Bell className="w-4 h-4 shrink-0" />
                <span>Notifications</span>
              </span>
              {unreadCount > 0 && (
                <span className="font-mono-num text-xs font-semibold">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSection('history')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                section === 'history' ? 'bg-emerald-700 text-white' : 'text-[#3B5246] hover:bg-emerald-50 hover:text-[#0F2419]'
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              <span>Donation History</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('profile')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                section === 'profile' ? 'bg-emerald-700 text-white' : 'text-[#3B5246] hover:bg-emerald-50 hover:text-[#0F2419]'
              }`}
            >
              <UserIcon className="w-4 h-4 shrink-0" />
              <span>Profile Settings</span>
            </button>
          </nav>
        </aside>

        {/* Main Workspace Viewport */}
        <main className="lg:col-span-9 space-y-6">
          {banner && (
            <div
              className={`p-4 rounded-xl text-sm flex items-start gap-2.5 ${
                banner.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-700/20'
                  : 'bg-red-50 text-red-900 border border-red-700/20'
              }`}
            >
              {banner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              )}
              <span>{banner.text}</span>
            </div>
          )}

          {/* ---------- DONOR WORKSPACE ---------- */}
          {section === 'main' && user.role === UserRole.Donor && (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#0F2419]">
                    Food Donor Workspace
                  </h1>
                  <p className="text-sm text-[#3B5246]">
                    Manage your active food listings and respond to NGO pickup requests.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('donate')}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  + Donate Surplus Food
                </button>
              </div>

              {/* Incoming NGO Requests */}
              <section className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-emerald-950/10 flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#0F2419]">
                    Incoming NGO Requests
                  </h2>
                  <span className="text-xs font-mono-num text-[#3B5246]">
                    {donorRequests.length} total
                  </span>
                </div>
                {donorRequests.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#3B5246]">
                    No NGO requests received yet. Active listings appear on the Available Food page for NGOs to request.
                  </div>
                ) : (
                  <div className="divide-y divide-emerald-950/10">
                    {donorRequests.map((req) => (
                      <div key={req.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-[#0F2419]">
                            {req.food_name} — <span className="text-emerald-800">{req.ngo_org || req.ngo_name}</span>
                          </p>
                          <p className="text-xs text-[#3B5246]">
                            Delivery: {req.delivery_location} · Contact: <span className="font-mono-num">{req.ngo_phone}</span>
                          </p>
                          {req.notes && <p className="text-xs text-[#3B5246]">Note: {req.notes}</p>}
                          <p className="text-xs">
                            Status: <StatusText status={req.status} />
                            {req.volunteer_name && ` · Volunteer: ${req.volunteer_name}`}
                          </p>
                        </div>

                        {req.status === RequestStatus.Pending && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDonorDecision(req.id, RequestStatus.Accepted)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDonorDecision(req.id, RequestStatus.Rejected)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-red-700 border border-red-700/20 hover:bg-red-50 rounded-lg cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* My Donations Table */}
              <section className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-emerald-950/10">
                  <h2 className="font-display text-base font-semibold text-[#0F2419]">
                    My Food Donations
                  </h2>
                </div>
                {donorDonations.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#3B5246]">
                    You haven&apos;t listed any surplus food yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#F8FAF9] border-b border-emerald-950/10 text-xs text-[#3B5246]">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Food Item</th>
                          <th className="py-3 px-4 font-semibold">Qty / Servings</th>
                          <th className="py-3 px-4 font-semibold">Expiry Window</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-950/10">
                        {donorDonations.map((d) => {
                          const timing = formatRemainingTime(d.expires_at);
                          return (
                            <tr key={d.id} className="hover:bg-[#F8FAF9]/60">
                              <td className="py-3.5 px-4 font-medium text-[#0F2419]">
                                <div>{d.food_name}</div>
                                <div className="text-xs text-[#3B5246]">{d.category}</div>
                              </td>
                              <td className="py-3.5 px-4 font-mono-num text-xs text-[#3B5246]">
                                {d.quantity} ({d.servings} ppl)
                              </td>
                              <td className="py-3.5 px-4 font-mono-num text-xs">
                                <span className={timing.isUrgent ? 'text-[#EA580C] font-semibold' : 'text-[#3B5246]'}>
                                  {timing.label}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-xs">
                                <StatusText status={d.status} />
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                {d.status === DonationStatus.Available && (
                                  <button
                                    type="button"
                                    onClick={() => handleDonationStatus(d.id, DonationStatus.Cancelled)}
                                    className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                                  >
                                    Cancel Listing
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ---------- NGO WORKSPACE ---------- */}
          {section === 'main' && user.role === UserRole.NGO && (
            <div className="space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#0F2419]">
                    NGO Distribution Workspace
                  </h1>
                  <p className="text-sm text-[#3B5246]">
                    Track requested surplus food, volunteer assignments, and completed community deliveries.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('available')}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Find Available Food
                </button>
              </div>

              <section className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-emerald-950/10 flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#0F2419]">
                    Submitted Requests & Tracking
                  </h2>
                  <span className="text-xs font-mono-num text-[#3B5246]">{ngoRequests.length} requests</span>
                </div>

                {ngoRequests.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#3B5246]">
                    <p className="mb-4">Your organization has not submitted any food collection requests yet.</p>
                    <button
                      type="button"
                      onClick={() => onNavigate('available')}
                      className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
                    >
                      Browse Available Food
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-emerald-950/10">
                    {ngoRequests.map((req) => (
                      <div key={req.id} className="p-6 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <h3 className="font-display text-base font-semibold text-[#0F2419]">
                              {req.food_name}
                            </h3>
                            <p className="text-xs text-[#3B5246] mt-0.5">
                              From {req.donor_org || req.donor_name} · {req.quantity} ({req.servings} servings)
                            </p>
                          </div>
                          <div className="text-xs">
                            <StatusText status={req.status} />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#3B5246] pt-1">
                          <p className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>Pickup: {req.pickup_location}</span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                            <span>Delivery: {req.delivery_location}</span>
                          </p>
                        </div>

                        {req.volunteer_name && (
                          <p className="text-xs text-[#3B5246]">
                            <strong className="text-[#0F2419]">Assigned Volunteer:</strong> {req.volunteer_name} ({req.volunteer_phone})
                          </p>
                        )}

                        {(req.status === RequestStatus.Delivered || req.status === RequestStatus.PickupInProgress) && (
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => handleNgoConfirmCompleted(req.id)}
                              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                            >
                              Confirm Received & Mark Completed
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ---------- VOLUNTEER WORKSPACE ---------- */}
          {section === 'main' && user.role === UserRole.Volunteer && (
            <div className="space-y-8">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F2419]">
                  Volunteer Pickup & Delivery
                </h1>
                <p className="text-sm text-[#3B5246]">
                  Claim approved pickups and update live transport progress from donor kitchen to NGO shelter.
                </p>
              </div>

              {/* Open Pickup Queue */}
              <section className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-emerald-950/10 flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#0F2419]">
                    Available Pickup Assignments
                  </h2>
                  <span className="text-xs font-mono-num text-[#3B5246]">
                    {availablePickups.length} open
                  </span>
                </div>
                {availablePickups.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#3B5246]">
                    No unassigned approved pickups right now. Check back shortly.
                  </div>
                ) : (
                  <div className="divide-y divide-emerald-950/10">
                    {availablePickups.map((item) => (
                      <div key={item.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-[#0F2419]">
                            {item.food_name} · <span className="font-mono-num">{item.servings} servings</span>
                          </p>
                          <p className="text-xs text-[#3B5246]">
                            <strong className="text-[#0F2419]">Pickup:</strong> {item.pickup_location} ({item.donor_contact})
                          </p>
                          <p className="text-xs text-[#3B5246]">
                            <strong className="text-[#0F2419]">Deliver to:</strong> {item.ngo_org} — {item.delivery_location}
                          </p>
                          {item.expires_at && (
                            <p className="text-xs text-[#EA580C] font-medium inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {formatRemainingTime(item.expires_at).label}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={claimingRequestId === item.id}
                          onClick={() => handleVolunteerClaim(item)}
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          {claimingRequestId === item.id ? 'Claiming...' : 'Claim Pickup'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* My Assigned Tasks */}
              <section className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-emerald-950/10">
                  <h2 className="font-display text-base font-semibold text-[#0F2419]">
                    My Assigned Tasks
                  </h2>
                </div>
                {myTasks.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#3B5246]">
                    You have not claimed any pickup tasks yet.
                  </div>
                ) : (
                  <div className="divide-y divide-emerald-950/10">
                    {myTasks.map((task) => (
                      <div key={task.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F2419]">
                            <Truck className="w-4 h-4 text-emerald-700" />
                            <span>{task.food_name}</span>
                          </div>
                          <p className="text-xs text-[#3B5246]">
                            Pickup: {task.pickup_location} → Deliver: {task.delivery_location}
                          </p>
                          <p className="text-xs text-[#3B5246]">
                            NGO Contact: {task.ngo_org} (<span className="font-mono-num">{task.ngo_phone}</span>)
                          </p>
                          <p className="text-xs">
                            Current Status: <StatusText status={task.status} />
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {task.status === RequestStatus.VolunteerAssigned && (
                            <button
                              type="button"
                              onClick={() => handleVolunteerStatus(task, RequestStatus.PickupInProgress)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg cursor-pointer"
                            >
                              Start Pickup
                            </button>
                          )}
                          {task.status === RequestStatus.PickupInProgress && (
                            <button
                              type="button"
                              onClick={() => handleVolunteerStatus(task, RequestStatus.Delivered)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                            >
                              Mark Delivered
                            </button>
                          )}
                          {task.status === RequestStatus.Delivered && (
                            <button
                              type="button"
                              onClick={() => handleVolunteerStatus(task, RequestStatus.Completed)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-700/20 hover:bg-emerald-100 rounded-lg cursor-pointer"
                            >
                              Mark Completed
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Volunteer Milestone Badges */}
              <div className="pt-2">
                <VolunteerBadges data={volunteerBadges} loading={badgesLoading} />
              </div>
            </div>
          )}

          {/* ---------- ADMIN WORKSPACE ---------- */}
          {section === 'main' && user.role === UserRole.Admin && (
            <div className="space-y-8">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F2419]">
                  Platform Administration
                </h1>
                <p className="text-sm text-[#3B5246]">
                  Monitor platform metrics, approve NGO requests, assign volunteers, and audit users.
                </p>
              </div>

              {/* 8-Stat Overview Grid */}
              {adminOverview && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: 'Total Users', val: adminOverview.total_users },
                    { label: 'Food Donors', val: adminOverview.total_donors },
                    { label: 'Partner NGOs', val: adminOverview.total_ngos },
                    { label: 'Volunteers', val: adminOverview.total_volunteers },
                    { label: 'Total Donations', val: adminOverview.total_donations },
                    { label: 'Pending Requests', val: adminOverview.pending_requests },
                    { label: 'Approved Requests', val: adminOverview.approved_requests },
                    { label: 'Completed Donations', val: adminOverview.completed_donations },
                  ].map((stat) => (
                    <div key={stat.label} className="bg-white border border-emerald-950/10 rounded-xl p-4">
                      <p className="text-xs text-[#3B5246] mb-1">{stat.label}</p>
                      <p className="text-2xl font-bold font-mono-num text-[#0F2419]">{stat.val}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Admin Sub-Tabs */}
              <div className="flex items-center gap-2 border-b border-emerald-950/10 pb-3">
                {[
                  { id: 'requests' as const, label: 'NGO Requests & Volunteers' },
                  { id: 'listings' as const, label: 'Food Listings' },
                  { id: 'users' as const, label: 'Registered Users' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAdminTab(t.id)}
                    className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg cursor-pointer ${
                      adminTab === t.id
                        ? 'bg-emerald-700 text-white'
                        : 'text-[#3B5246] hover:bg-emerald-50 hover:text-[#0F2419]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {adminTab === 'requests' && (
                <div className="bg-white border border-emerald-950/10 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAF9] border-b border-emerald-950/10 text-xs text-[#3B5246]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Food & Donor</th>
                        <th className="py-3 px-4 font-semibold">NGO</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Assign Volunteer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-950/10">
                      {adminRequests.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-[#3B5246]">
                            No requests recorded yet.
                          </td>
                        </tr>
                      ) : (
                        adminRequests.map((r) => (
                          <tr key={r.id}>
                            <td className="py-3.5 px-4">
                              <div className="font-medium text-[#0F2419]">{r.food_name}</div>
                              <div className="text-xs text-[#3B5246]">{r.donor_org || r.donor_name}</div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#3B5246]">
                              {r.ngo_org || r.ngo_name}
                            </td>
                            <td className="py-3.5 px-4">
                              <select
                                value={r.status}
                                onChange={(e) => handleAdminRequestUpdate(r.id, { status: e.target.value })}
                                aria-label={`Status for request ${r.id}`}
                                className="text-xs border border-emerald-950/20 rounded-md px-2 py-1.5 bg-white"
                              >
                                {Object.values(RequestStatus).map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3.5 px-4">
                              <select
                                value={r.volunteer_id || ''}
                                onChange={(e) =>
                                  handleAdminRequestUpdate(r.id, {
                                    volunteer_id: e.target.value ? Number(e.target.value) : null,
                                  })
                                }
                                aria-label={`Volunteer for request ${r.id}`}
                                className="text-xs border border-emerald-950/20 rounded-md px-2 py-1.5 bg-white"
                              >
                                <option value="">Unassigned</option>
                                {volunteersList.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {adminTab === 'listings' && (
                <div className="bg-white border border-emerald-950/10 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAF9] border-b border-emerald-950/10 text-xs text-[#3B5246]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Food Item</th>
                        <th className="py-3 px-4 font-semibold">Donor</th>
                        <th className="py-3 px-4 font-semibold">Servings</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-950/10">
                      {adminDonations.map((d) => (
                        <tr key={d.id}>
                          <td className="py-3.5 px-4 font-medium text-[#0F2419]">
                            <div>{d.food_name}</div>
                            <div className="text-xs text-[#3B5246]">{d.category}</div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#3B5246]">{d.donor_org || d.donor_name}</td>
                          <td className="py-3.5 px-4 font-mono-num text-xs">{d.servings}</td>
                          <td className="py-3.5 px-4 text-xs">
                            <StatusText status={d.status} />
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleAdminDeleteDonation(d.id)}
                              className="p-1.5 text-red-700 hover:bg-red-50 rounded cursor-pointer"
                              title="Delete listing"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {adminTab === 'users' && (
                <div className="bg-white border border-emerald-950/10 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAF9] border-b border-emerald-950/10 text-xs text-[#3B5246]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Name & Org</th>
                        <th className="py-3 px-4 font-semibold">Email</th>
                        <th className="py-3 px-4 font-semibold">Role</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Toggle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-950/10">
                      {adminUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-[#0F2419]">{u.name}</div>
                            <div className="text-xs text-[#3B5246]">{u.organization_name}</div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#3B5246]">{u.email}</td>
                          <td className="py-3.5 px-4 text-xs font-semibold uppercase text-emerald-800">
                            {u.role}
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            {u.is_verified ? 'Verified' : 'Suspended'}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {u.id !== user.id && (
                              <button
                                type="button"
                                onClick={() => handleAdminToggleVerify(u)}
                                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                              >
                                {u.is_verified ? 'Suspend' : 'Verify'}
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
          )}

          {/* ---------- EMBEDDED IMPACT & CHAMPIONS IN MAIN VIEW ---------- */}
          {section === 'main' && (
            <div className="space-y-8">
              <div className="pt-4 border-t border-emerald-950/10">
                <ImpactSection
                  role={user.role}
                  impact={impact}
                  loading={impactLoading}
                  onNavigate={onNavigate}
                />
              </div>
              <div className="pt-4 border-t border-emerald-950/10">
                <CommunityChampions
                  role={user.role}
                  leaderboard={leaderboard}
                  loading={leaderboardLoading}
                />
              </div>
            </div>
          )}

          {/* ---------- STANDALONE VOLUNTEER BADGES ---------- */}
          {section === 'badges' && user.role === UserRole.Volunteer && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F2419]">
                  Volunteer Badges &amp; Milestones
                </h1>
                <p className="text-sm text-[#3B5246]">
                  Track your cumulative food rescue achievements and unlock new community recognition badges.
                </p>
              </div>
              <VolunteerBadges data={volunteerBadges} loading={badgesLoading} />
            </div>
          )}

          {/* ---------- STANDALONE IMPACT STATISTICS ---------- */}
          {section === 'impact' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F2419]">
                  Impact Statistics
                </h1>
                <p className="text-sm text-[#3B5246]">
                  Visual breakdown of rescued food weight, meals shared, and estimated carbon emissions prevented.
                </p>
              </div>
              <ImpactSection
                role={user.role}
                impact={impact}
                loading={impactLoading}
                onNavigate={onNavigate}
              />
            </div>
          )}

          {/* ---------- STANDALONE COMMUNITY CHAMPIONS ---------- */}
          {section === 'champions' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0F2419]">
                  Community Champions Leaderboard
                </h1>
                <p className="text-sm text-[#3B5246]">
                  Celebrating our top volunteer couriers rescuing surplus food across local neighborhoods.
                </p>
              </div>
              <CommunityChampions
                role={user.role}
                leaderboard={leaderboard}
                loading={leaderboardLoading}
              />
            </div>
          )}

          {/* ---------- NOTIFICATIONS ---------- */}
          {section === 'notifications' && (
            <div className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-emerald-950/10 flex items-center justify-between">
                <h1 className="font-display text-lg font-bold text-[#0F2419]">
                  Notifications
                </h1>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs font-semibold text-emerald-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#3B5246]">
                  No notifications yet. Request updates and status changes will appear here.
                </div>
              ) : (
                <div className="divide-y divide-emerald-950/10">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-5 flex items-start justify-between gap-4 ${n.is_read ? 'bg-white' : 'bg-emerald-50/50'}`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#0F2419]">{n.title}</p>
                        <p className="text-sm text-[#3B5246] mt-0.5">{n.message}</p>
                        <p className="text-xs text-[#3B5246] font-mono-num mt-1.5">
                          {formatDateTime(n.created_at)}
                        </p>
                      </div>
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
                            loadNotificationsAndHistory();
                          }}
                          className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ---------- DONATION HISTORY ---------- */}
          {section === 'history' && (
            <div className="bg-white border border-emerald-950/10 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-emerald-950/10">
                <h1 className="font-display text-lg font-bold text-[#0F2419]">
                  Donation & Redistribution History
                </h1>
              </div>
              {history.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#3B5246]">
                  No historical redistribution events recorded for your account yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F8FAF9] border-b border-emerald-950/10 text-xs text-[#3B5246]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Timestamp</th>
                        <th className="py-3 px-4 font-semibold">Food Listing</th>
                        <th className="py-3 px-4 font-semibold">Action</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-950/10">
                      {history.map((h) => (
                        <tr key={h.id}>
                          <td className="py-3 px-4 text-xs font-mono-num text-[#3B5246] whitespace-nowrap">
                            {formatDateTime(h.created_at)}
                          </td>
                          <td className="py-3 px-4 font-medium text-[#0F2419]">
                            {h.food_name}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#3B5246]">{h.action}</td>
                          <td className="py-3 px-4 text-xs">
                            <StatusText status={h.status_snapshot} />
                          </td>
                          <td className="py-3 px-4 text-xs text-[#3B5246]">{h.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ---------- PROFILE SETTINGS ---------- */}
          {section === 'profile' && (
            <form
              onSubmit={handleProfileSave}
              className="bg-white border border-emerald-950/10 rounded-xl p-6 sm:p-8 space-y-5"
            >
              <h1 className="font-display text-lg font-bold text-[#0F2419]">
                Profile Management
              </h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                    Organization Name
                  </label>
                  <input
                    type="text"
                    value={profileOrg}
                    onChange={(e) => setProfileOrg(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono-num border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F2419] mb-1.5">
                    Address
                  </label>
                  <input
                    type="text"
                    value={profileAddress}
                    onChange={(e) => setProfileAddress(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-950/20 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Save Profile Changes
                </button>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
