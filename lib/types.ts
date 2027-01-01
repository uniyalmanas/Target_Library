export type SubscriptionType = "full_day" | "half_day";
export type ShiftType = "morning" | "evening" | null;

export interface Member {
  student_id: number;
  name: string;
  phone: string | null;
  aadhar_no?: string | null;
  aadhar_image?: string | null;
  date_of_joining: string;
  created_at: string;
}

export interface Seat {
  seat_id: number;
  seat_number: number;
}

export interface Receipt {
  receipt_no: number;
  student_id: number;
  seat_id: number;
  subscription_type: SubscriptionType;
  shift_type: ShiftType;
  has_sheet: boolean;
  amount_paid: number;
  payment_mode?: "cash" | "online";
  start_date: string;
  end_date: string;
  is_vacated?: boolean;
  is_cancelled?: boolean;
  deleted_at?: string | null;
  created_at: string;
}

// Joined shape used for the seat grid
export interface SeatWithOccupant {
  seat_id: number;
  seat_number: number;
  occupied: boolean;
  is_overdue?: boolean;
  is_double_shift?: boolean;
  can_accommodate_another?: boolean;
  available_shifts?: any[];
  status?: string;
  receipt?: Receipt;
  member?: Member;
}

// Pricing table — single source of truth for suggested amounts
export const PRICING = {
  full_day: { base: 900, with_sheet: 1200 },
  half_day: { base: 600, with_sheet: 900 },
} as const;

export function suggestedAmount(type: SubscriptionType, hasSheet: boolean) {
  return hasSheet ? PRICING[type].with_sheet : PRICING[type].base;
}

export function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

// Multi-Tenant SaaS Types
export interface ShiftConfig {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  base_price: number;
  sheet_price: number;
}

export interface Library {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  phone: string | null;
  address: string | null;
  logo_url: string | null;
  owner_email?: string | null;
  upi_id: string | null;
  upi_name: string | null;
  monthly_fee: number;
  discount_code: string | null;
  is_lifetime_fixed: boolean;
  subscription_status: "trial" | "active" | "past_due" | "suspended";
  trial_ends_at: string | null;
  subscription_ends_at: string | null;
  subdomain?: string | null;
  custom_domain?: string | null;
  custom_domain_verified?: boolean;
  created_at: string;
  updated_at: string;
}

export type SeatUiStyle = "classic" | "cubicles" | "minimal" | "capsules";

export interface SectionConfig {
  id: string;
  name: string;
  from_seat: number;
  to_seat: number;
  color?: string; // "emerald" | "blue" | "purple" | "rose" | "amber" | "indigo"
  restart_numbering?: boolean; // When true, displays seats as 1..N within this hall
}

export type WebsiteTemplateId =
  | "modern_minimal"
  | "dark_focus"
  | "warm_classic"
  | "emerald_campus";

export interface WebsiteTestimonial {
  name: string;
  exam: string;
  quote: string;
}

export interface WebsiteFaqItem {
  q: string;
  a: string;
}

export interface PremiumSeatTier {
  id: string;
  name: string;
  seat_range?: string;
  price: number;
  description?: string;
  badge?: string;
}

export interface WebsiteConfig {
  enabled?: boolean;
  template_id?: WebsiteTemplateId;
  hero_style?: "gradient" | "photo";
  hero_image?: string;
  accent_color?: string;
  target_students?: string;
  selling_point?: string;
  primary_cta?: string;
  tagline?: string;
  about?: string;
  timings?: string;
  landmark?: string;
  amenities?: string[];
  photos?: string[];
  testimonials?: WebsiteTestimonial[];
  faqs?: WebsiteFaqItem[];
  google_maps_url?: string;
  whatsapp_number?: string;
  landline_number?: string;
  social_links?: {
    instagram?: string;
    youtube?: string;
    facebook?: string;
    x?: string;
    linkedin?: string;
    telegram?: string;
  };
  latitude?: number | null;
  longitude?: number | null;
  show_shift_pricing?: boolean;
  show_premium_seats?: boolean;
  premium_seats_title?: string;
  premium_seats?: PremiumSeatTier[];
}

export interface LibrarySettings {
  seat_ui_style?: SeatUiStyle;
  library_id: string;
  total_seats: number;
  shifts_config: ShiftConfig[];
  sections_config?: SectionConfig[];
  has_sheet_enabled: boolean;
  sheet_price_monthly: number;
  price_protection_enabled?: boolean;
  require_aadhar: boolean;
  allow_student_self_registration: boolean;
  website_config?: WebsiteConfig | null;
  updated_at: string;
}

export interface LibraryUser {
  id: string;
  library_id: string;
  username: string;
  role: "owner" | "staff";
  full_name: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AdmissionRequest {
  id: string;
  library_id: string;
  student_name: string;
  student_phone: string;
  aadhar_no?: string | null;
  aadhar_image?: string | null;
  subscription_type: "full_day" | "half_day";
  shift_type: string | null;
  has_sheet: boolean;
  amount_paid: number;
  payment_mode: "online" | "cash";
  utr_number?: string | null;
  status: "pending" | "approved" | "rejected";
  assigned_seat_id?: number | null;
  assigned_receipt_no?: number | null;
  created_at: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
}

export interface SubscriptionRequest {
  id: string;
  library_id: string;
  library_slug: string;
  library_name: string;
  amount: number;
  plan_name: string;
  billing_period_days: number;
  screenshot_url: string;
  utr_number?: string | null;
  notes?: string | null;
  status: "pending" | "approved" | "rejected";
  rejection_reason?: string | null;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  created_at: string;
  updated_at: string;
}

export function toISODate(d: Date) {
  const year = d.getFullYear(); const month = String(d.getMonth() + 1).padStart(2, "0"); const day = String(d.getDate()).padStart(2, "0"); return `${year}-${month}-${day}`;
}
