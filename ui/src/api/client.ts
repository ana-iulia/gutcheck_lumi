// ---------------------------------------------------------------------------
// Lumi API client — maps every FastAPI endpoint to a typed TS function.
// The Vite proxy forwards /api/* → http://127.0.0.1:8000 in dev.
// ---------------------------------------------------------------------------

const API_ROOT = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
const BASE = API_ROOT ? `${API_ROOT}/api` : "/api";

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

// ---- Types (matching FastAPI response shapes) ----------------------------

export interface GreetingResponse {
  headline: string;
  subtext: string;
  tone: string;
}

export interface Badge {
  id: string;
  label: string;
  description: string;
  icon: string;
  unlocked: boolean;
}

export interface StatsResponse {
  user_id: string;
  total_logs: number;
  streak: number;
  points: number;
  level_name: string;
  level_number: number;
  points_to_next: number;
  badges: Badge[];
}

export interface Insight {
  type: string;
  message: string;
  action: string;
}

export interface InsightsResponse {
  insights: Insight[];
}

export interface TrendsResponse {
  narration: string;
  highlights: string[];
}

export interface HistoryEntry {
  created_at: string;
  symptoms: string[];
  severity: number;
  notes: string;
}

export interface CommunityImpactResponse {
  [key: string]: unknown;
}

export interface PatternsRequest {
  symptoms: string[];
  ethnicity: string;
  gender: string;
}

export interface PatternsResponse {
  total_community: number;
  similar_symptom_reports: number;
  percentage: number;
  symptoms: string[];
}

export interface SummaryResponse {
  narrative: string;
  questions: string[];
  period_weeks: number;
}

export interface ChatRequest {
  question: string;
  history: { role: string; content: string }[];
  demographic: string;
}

export interface ChatResponse {
  answer: string;
  sources: string[];
}

export interface SymptomLogRequest {
  user_id: string;
  symptoms: string[];
  severity: number;
  notes: string;
  age: number;
  ethnicity: string;
  gender: string;
}

export interface ProfileRequest {
  user_id: string;
  name: string;
  age: number;
  ethnicity: string;
  gender: string;
  focus_areas: string[];
}

// ---- API functions -------------------------------------------------------

export const api = {
  getProfile: async (userId: string): Promise<ProfileRequest | null> => {
    const res = await fetch(`${BASE}/profile/${userId}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GET /profile/${userId} failed: ${res.status}`);
    return res.json() as Promise<ProfileRequest>;
  },
  greeting:        (userId: string)                    => get<GreetingResponse>(`/greeting/${userId}`),
  stats:           (userId: string)                    => get<StatsResponse>(`/stats/${userId}`),
  insights:        (userId: string)                    => get<InsightsResponse>(`/insights/${userId}`),
  history:         (userId: string)                    => get<HistoryEntry[]>(`/history/${userId}`),
  trends:          (userId: string)                    => get<TrendsResponse>(`/trends/${userId}`),
  summary:         (userId: string, weeks = 8)         => get<SummaryResponse>(`/summary/${userId}?weeks=${weeks}`),
  communityImpact: ()                                  => get<CommunityImpactResponse>("/community-impact"),
  patterns:        (body: PatternsRequest)             => post<PatternsResponse>("/patterns", body),
  logSymptom:      (body: SymptomLogRequest)           => post<{ status: string }>("/symptoms", body),
  saveProfile:     (body: ProfileRequest)              => post<{ status: string }>("/profile", body),
  chat:            (body: ChatRequest)                 => post<ChatResponse>("/chat", body),
};
