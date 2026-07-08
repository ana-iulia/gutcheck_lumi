import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import NavBar from "./components/NavBar";
import Home from "./pages/Home";
import SymptomLogger from "./pages/SymptomLogger";
import Chat from "./pages/Chat";
import Trends from "./pages/Trends";
import DoctorSummary from "./pages/DoctorSummary";
import Login from "./pages/Login";
import Onboarding, { type OnboardingProfile } from "./pages/Onboarding";
import VerifyEmail from "./pages/VerifyEmail";

const USE_MOCK = import.meta.env.VITE_MOCK === "true";

type Phase = "loading" | "login" | "verify-email" | "onboarding" | "app";

// ── Mock helpers (name + localStorage only) ───────────────────────────────
function mockLoadPhase(): Phase {
  const raw = localStorage.getItem("lumi_user");
  if (!raw) return "login";
  const user = JSON.parse(raw) as { onboarded?: boolean };
  return user.onboarded ? "app" : "onboarding";
}
function mockLoadName(): string {
  const raw = localStorage.getItem("lumi_user");
  if (!raw) return "";
  return (JSON.parse(raw) as { name?: string }).name ?? "";
}

export default function App() {
  const [phase, setPhase] = useState<Phase>(USE_MOCK ? mockLoadPhase() : "loading");
  const [pendingName,  setPendingName]  = useState(USE_MOCK ? mockLoadName() : "");
  const [pendingEmail, setPendingEmail] = useState("");

  // ── Supabase auth init (real mode only) ──────────────────────────────────
  useEffect(() => {
    if (USE_MOCK) return;

    let unsubscribe: (() => void) | null = null;

    async function init() {
      try {
        const { getSupabase } = await import("./lib/supabase");
        const sb = getSupabase();

        // Handle the current session (including email-confirmation redirects,
        // which Supabase resolves automatically via detectSessionInUrl)
        const { data: { session } } = await sb.auth.getSession();
        if (session) {
          await resolveAfterSession(session.user.id, session.user.user_metadata?.name as string ?? "");
        } else {
          setPhase("login");
        }

        // Listen for future sign-in / sign-out events
        const { data: { subscription } } = sb.auth.onAuthStateChange(async (_event, sess) => {
          if (!sess) {
            localStorage.removeItem("lumi_user");
            setPhase("login");
            return;
          }
          await resolveAfterSession(sess.user.id, sess.user.user_metadata?.name as string ?? "");
        });
        unsubscribe = () => subscription.unsubscribe();
      } catch (e) {
        // Supabase credentials not configured yet — fall back to name-only login
        console.warn("Supabase not configured:", e instanceof Error ? e.message : e);
        setPhase("login");
      }
    }

    init();
    return () => { unsubscribe?.(); };
  }, []);

  async function resolveAfterSession(userId: string, name: string) {
    try {
      const { api } = await import("./api/client");
      const profile = await api.getProfile(userId);
      if (profile) {
        const record = { ...profile, user_id: userId, name: profile.name || name, onboarded: true };
        localStorage.setItem("lumi_user", JSON.stringify(record));
        setPhase("app");
        return;
      }
      // No profile in Supabase means this is a brand-new account.
      localStorage.removeItem("lumi_user");
    } catch {
      // If Supabase is temporarily unavailable, fall back to the last cached profile.
      const raw = localStorage.getItem("lumi_user");
      if (raw) {
        const parsed = JSON.parse(raw) as { user_id?: string; onboarded?: boolean };
        if (parsed.user_id === userId && parsed.onboarded) {
          setPhase("app");
          return;
        }
      }
    }

    setPendingName(name);
    setPhase("onboarding");
  }

  // ── Event handlers ────────────────────────────────────────────────────────

  function handleMockLogin(name: string, isNew: boolean) {
    if (isNew) {
      localStorage.setItem("lumi_user", JSON.stringify({ name, onboarded: false }));
      setPendingName(name);
      setPhase("onboarding");
    } else {
      setPhase("app");
    }
  }

  function handleVerifyEmailPending(email: string) {
    setPendingEmail(email);
    setPhase("verify-email");
  }

  async function handleOnboardingComplete(profile: OnboardingProfile) {
    if (USE_MOCK) {
      const user_id =
        profile.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "") + "-lumi";
      localStorage.setItem("lumi_user", JSON.stringify({ ...profile, user_id, onboarded: true }));
      setPhase("app");
      return;
    }
    // Real mode — get Supabase UUID and save profile
    const { getSupabase } = await import("./lib/supabase");
    const { data } = await getSupabase().auth.getUser();
    const uid = data.user?.id ?? "unknown";
    const record = { ...profile, user_id: uid, onboarded: true };
    // Also persist to DB
    try {
      const { api } = await import("./api/client");
      await api.saveProfile({
        user_id: uid,
        name: profile.name,
        age: profile.age,
        ethnicity: profile.ethnicity,
        gender: profile.gender,
        focus_areas: profile.focusAreas,
      });
      localStorage.setItem("lumi_user", JSON.stringify(record));
    } catch { /* non-critical — profile saved locally */ }
    setPhase("app");
  }

  async function handleLogout() {
    if (USE_MOCK) {
      localStorage.removeItem("lumi_user");
      setPhase("login");
      return;
    }
    const { getSupabase } = await import("./lib/supabase");
    await getSupabase().auth.signOut();
    localStorage.removeItem("lumi_user");
    // onAuthStateChange will fire and set phase to "login"
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (phase === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "#FFFDF0" }}>
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-4 border-t-transparent animate-spin" style={{ borderColor: "#FFD600", borderTopColor: "transparent" }} />
          <p className="text-sm" style={{ color: "#6B7280" }}>Loading…</p>
        </div>
      </div>
    );
  }

  if (phase === "login") {
    return (
      <Login
        onMockLogin={handleMockLogin}
        onVerifyEmailPending={handleVerifyEmailPending}
      />
    );
  }

  if (phase === "verify-email") {
    return <VerifyEmail email={pendingEmail} onBack={() => setPhase("login")} />;
  }

  if (phase === "onboarding") {
    return <Onboarding name={pendingName} onComplete={handleOnboardingComplete} />;
  }

  return (
    <BrowserRouter>
      <div className="flex flex-col min-h-screen max-w-md mx-auto">
        <main className="flex-1 overflow-y-auto pb-24 px-4 pt-4">
          <Routes>
            <Route path="/"        element={<Home />} />
            <Route path="/log"     element={<SymptomLogger />} />
            <Route path="/chat"    element={<Chat />} />
            <Route path="/trends"  element={<Trends />} />
            <Route path="/doctor"  element={<DoctorSummary />} />
          </Routes>
        </main>
        <NavBar onLogout={handleLogout} />
      </div>
    </BrowserRouter>
  );
}

