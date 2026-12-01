export enum UserRole {
  Donor = 'donor',
  NGO = 'ngo',
  Volunteer = 'volunteer',
  Admin = 'admin',
}

export enum FoodCategory {
  CookedMeals = 'Cooked Meals',
  BakeryBread = 'Bakery & Bread',
  FreshProduce = 'Fresh Produce',
  PackagedGroceries = 'Packaged Groceries',
  DairyBeverages = 'Dairy & Beverages',
}

export enum DonationStatus {
  Available = 'Available',
  Requested = 'Requested',
  Assigned = 'Assigned',
  Completed = 'Completed',
  Cancelled = 'Cancelled',
}

export enum RequestStatus {
  Pending = 'Pending',
  Accepted = 'Accepted',
  Rejected = 'Rejected',
  VolunteerAssigned = 'Volunteer Assigned',
  PickupInProgress = 'Pickup in Progress',
  Delivered = 'Delivered',
  Completed = 'Completed',
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  organization_name: string;
  phone: string;
  address: string;
  is_verified: number;
  created_at: string;
}

export interface FoodDonation {
  id: number;
  donor_id: number;
  donor_name?: string;
  donor_org?: string;
  food_name: string;
  category: FoodCategory;
  description: string;
  quantity: string;
  servings: number;
  prepared_at: string;
  expires_at: string;
  image_url: string;
  pickup_location: string;
  latitude?: number | null;
  longitude?: number | null;
  distance_km?: number | null;
  donor_contact: string;
  safety_notes: string;
  status: DonationStatus;
  created_at: string;
  request_count?: number;
}

export interface FoodRequest {
  id: number;
  donation_id: number;
  ngo_id: number;
  volunteer_id: number | null;
  notes: string;
  status: RequestStatus;
  pickup_location: string;
  delivery_location: string;
  created_at: string;
  updated_at: string;
  food_name?: string;
  category?: string;
  quantity?: string;
  servings?: number;
  expires_at?: string;
  image_url?: string;
  donor_name?: string;
  donor_org?: string;
  donor_contact?: string;
  ngo_name?: string;
  ngo_org?: string;
  ngo_phone?: string;
  volunteer_name?: string;
  volunteer_phone?: string;
}

export interface AppNotification {
  id: number;
  user_id: number;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface DonationHistoryRecord {
  id: number;
  donation_id: number;
  request_id: number | null;
  actor_id: number | null;
  actor_name?: string;
  food_name?: string;
  servings?: number;
  donor_name?: string;
  ngo_org?: string;
  action: string;
  status_snapshot: string;
  notes: string;
  created_at: string;
}

export interface PlatformStats {
  total_donations: number;
  active_listings: number;
  meals_served: number;
  completed_donations: number;
  total_donors: number;
  total_ngos: number;
  total_volunteers: number;
}

export interface ImpactCategoryBreakdown {
  category: string;
  pounds_rescued: number;
  co2_kg_prevented: number;
  servings: number;
  listings_count: number;
}

export interface ImpactTimelinePoint {
  period: string;
  pounds_rescued: number;
  co2_kg_prevented: number;
  servings: number;
}

export interface UserImpactStats {
  role: UserRole;
  summary: {
    total_pounds_rescued: number;
    completed_pounds_rescued: number;
    active_pounds_pipeline: number;
    co2_kg_prevented: number;
    co2_lbs_prevented: number;
    total_servings: number;
    completed_rescues: number;
    active_rescues: number;
  };
  by_category: ImpactCategoryBreakdown[];
  timeline: ImpactTimelinePoint[];
}

export interface VolunteerChampion {
  rank: number;
  id: number;
  name: string;
  organization_name: string;
  pounds_rescued: number;
  active_pounds: number;
  co2_kg_prevented: number;
  completed_deliveries: number;
  active_deliveries: number;
  total_servings: number;
  is_current_user: boolean;
}

export interface ChampionsLeaderboardResponse {
  champions: VolunteerChampion[];
  current_user_entry: VolunteerChampion | null;
  total_volunteers: number;
}

export interface VolunteerBadge {
  id: string;
  name: string;
  description: string;
  category: 'weight' | 'timing' | 'consistency';
  earned: boolean;
  awarded_at: string | null;
  progress_current: number;
  progress_target: number;
  progress_label: string;
}

export interface VolunteerBadgesResponse {
  badges: VolunteerBadge[];
  earned_count: number;
  total_count: number;
}
