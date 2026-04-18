export type UserRole = "consultant" | "admin";

export type ClaimStatus = "pending" | "approved" | "rejected";

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
};

export type Consultant = {
  id: string;
  profile_id: string;
  display_name: string | null;
};

export type Balance = {
  id: string;
  consultant_id: string;
  current_balance_cents: number;
  updated_at: string;
};

export type Claim = {
  id: string;
  consultant_id: string;
  amount_cents: number;
  category: string;
  note: string | null;
  file_path: string | null;
  status: ClaimStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};
