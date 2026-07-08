// Reads the user profile saved during onboarding from localStorage.
// Returns a stable object — safe to use as a dependency in useEffect.

export interface StoredUser {
  user_id: string;   // slugified name, e.g. "priya-demo"
  name: string;
  age: number;
  ethnicity: string;
  gender: string;
  focusAreas: string[];
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "") + "-lumi";
}

export function getUser(): StoredUser | null {
  const raw = localStorage.getItem("lumi_user");
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  if (!parsed.onboarded) return null;
  return {
    user_id:    parsed.user_id ?? slugify(parsed.name ?? "user"),
    name:       parsed.name       ?? "User",
    age:        parsed.age        ?? 30,
    ethnicity:  parsed.ethnicity  ?? "",
    gender:     parsed.gender     ?? "",
    focusAreas: parsed.focusAreas ?? [],
  };
}

export function getDemographic(user: StoredUser): string {
  const parts = [];
  if (user.ethnicity) parts.push(user.ethnicity);
  if (user.gender)    parts.push(user.gender.toLowerCase());
  if (user.age)       parts.push(`age ${user.age}`);
  return parts.join(", ");
}
