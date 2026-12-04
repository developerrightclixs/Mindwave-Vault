export type ItemType = "website" | "account";
export type Item = {
  id: string; type: ItemType; title: string; username: string; password: string; url: string;
  notes: string; favorite: boolean; createdAt: number; updatedAt: number;
  // website-only
  status?: string; changedAt?: string; expiresAt?: string; hostingId?: string;
  // account-only
  kind?: string;
};
export const KINDS = ["Hosting", "Email", "Service", "Other"];
export const STATUSES = ["Password Changed", "Pending", "Active", "Expired"];
