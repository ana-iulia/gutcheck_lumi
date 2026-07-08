import { useState } from "react";
import Mascot from "../components/Mascot";

const USE_MOCK = import.meta.env.VITE_MOCK === "true";

interface LoginProps {
  // Mock mode: name-only flow
  onMockLogin: (name: string, isNew: boolean) => void;
  // Real mode: email confirmed → App.tsx listens via onAuthStateChange
  onVerifyEmailPending: (email: string) => void;
}

// ── Mock mode (name only) ─────────────────────────────────────────────────

function MockLogin({ onMockLogin }: { onMockLogin: LoginProps["onMockLogin"] }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  function handleContinue() {
    const trimmed = name.trim();
    if (!trimmed) { setError("Please enter your name to continue."); return; }
    const existing = localStorage.getItem("lumi_user");
    if (existing) {
      const parsed = JSON.parse(existing);
      if (parsed.name?.toLowerCase() === trimmed.toLowerCase()) {
        onMockLogin(trimmed, false);
        return;
      }
    }
    onMockLogin(trimmed, true);
  }

  return (
    <div
      className="w-full rounded-2xl p-6 shadow-sm flex flex-col gap-4"
      style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}
    >
      <div>
        <h2 className="text-lg font-extrabold" style={{ color: "#1A1A2E" }}>Welcome</h2>
        <p className="text-sm mt-0.5" style={{ color: "#6B7280" }}>Enter your name to get started (demo mode)</p>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-bold uppercase tracking-wide" style={{ color: "#6B7280" }}>Your name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => { setName(e.target.value); setError(""); }}
          onKeyDown={(e) => e.key === "Enter" && handleContinue()}
          placeholder="e.g. Priya, Amara, Maya…"
          className="w-full rounded-xl px-4 py-3 text-sm outline-none"
          style={{ border: error ? "1.5px solid #FF6B6B" : "1.5px solid #D1D5DB", backgroundColor: "#FAFAFA", color: "#1A1A2E" }}
          autoFocus
        />
        {error && <p className="text-xs mt-0.5" style={{ color: "#FF6B6B" }}>{error}</p>}
      </div>
      <button onClick={handleContinue} className="w-full py-3 rounded-xl font-bold transition-opacity hover:opacity-85" style={{ backgroundColor: "#FFD600", color: "#1A1A2E" }}>
        Continue →
      </button>
    </div>
  );
}

// ── Real mode (email + password) ──────────────────────────────────────────

function RealLogin({ onVerifyEmailPending }: { onVerifyEmailPending: LoginProps["onVerifyEmailPending"] }) {
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSignIn() {
    if (!email.trim() || !password) { setError("Please enter your email and password."); return; }
    setLoading(true); setError("");
    try {
      const { getSupabase } = await import("../lib/supabase");
      const { error: err } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
      if (err) throw err;
      // onAuthStateChange in App.tsx handles the rest
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed. Check your email and password.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignUp() {
    if (!name.trim()) { setError("Please enter your name."); return; }
    if (!email.trim()) { setError("Please enter your email."); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    setLoading(true); setError("");
    try {
      const { getSupabase } = await import("../lib/supabase");
      const { error: err } = await getSupabase().auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { name: name.trim() },
          emailRedirectTo: window.location.origin,
        },
      });
      if (err) throw err;
      onVerifyEmailPending(email.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign up failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter") tab === "signin" ? handleSignIn() : handleSignUp();
  }

  return (
    <div
      className="w-full rounded-2xl shadow-sm flex flex-col"
      style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}
    >
      {/* Tabs */}
      <div className="flex border-b" style={{ borderColor: "#E5E7EB" }}>
        {(["signin", "signup"] as const).map((t) => (
          <button
            key={t}
            onClick={() => { setTab(t); setError(""); }}
            className="flex-1 py-3 text-sm font-bold transition-colors"
            style={{
              color: tab === t ? "#1A1A2E" : "#9CA3AF",
              borderBottom: tab === t ? "2.5px solid #FFD600" : "2.5px solid transparent",
              backgroundColor: "transparent",
            }}
          >
            {t === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <div className="p-6 flex flex-col gap-4">
        {tab === "signup" && (
          <Field label="Your name" type="text" value={name} onChange={setName} placeholder="Priya Sharma" onKeyDown={handleKey} />
        )}
        <Field label="Email" type="email" value={email} onChange={setEmail} placeholder="you@example.com" onKeyDown={handleKey} />
        <Field label="Password" type="password" value={password} onChange={setPassword} placeholder={tab === "signup" ? "At least 6 characters" : "••••••••"} onKeyDown={handleKey} />

        {error && <p className="text-xs" style={{ color: "#EF4444" }}>{error}</p>}

        <button
          onClick={tab === "signin" ? handleSignIn : handleSignUp}
          disabled={loading}
          className="w-full py-3 rounded-xl font-bold transition-opacity hover:opacity-85 disabled:opacity-50"
          style={{ backgroundColor: "#FFD600", color: "#1A1A2E" }}
        >
          {loading ? "Please wait…" : tab === "signin" ? "Sign in →" : "Create account →"}
        </button>
      </div>
    </div>
  );
}

function Field({
  label, type, value, onChange, placeholder, onKeyDown,
}: {
  label: string; type: string; value: string;
  onChange: (v: string) => void; placeholder: string;
  onKeyDown: (e: React.KeyboardEvent) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-bold uppercase tracking-wide" style={{ color: "#6B7280" }}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        className="w-full rounded-xl px-4 py-3 text-sm outline-none"
        style={{ border: "1.5px solid #D1D5DB", backgroundColor: "#FAFAFA", color: "#1A1A2E" }}
      />
    </div>
  );
}

// ── Shell ─────────────────────────────────────────────────────────────────

export default function Login({ onMockLogin, onVerifyEmailPending }: LoginProps) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6" style={{ backgroundColor: "#FFFDF0" }}>
      <div className="w-full max-w-sm flex flex-col items-center gap-6">

        {/* Logo */}
        <div className="flex flex-col items-center gap-3">
          <Mascot mood="happy" size={90} />
          <h1 className="text-4xl font-black tracking-tight" style={{ color: "#1A1A2E" }}>lumi</h1>
          <p className="text-sm text-center" style={{ color: "#6B7280" }}>your personal health companion</p>
        </div>

        {USE_MOCK
          ? <MockLogin onMockLogin={onMockLogin} />
          : <RealLogin onVerifyEmailPending={onVerifyEmailPending} />
        }

        {/* Trust note */}
        <div className="w-full rounded-xl px-4 py-3 text-center" style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}>
          <p className="text-xs" style={{ color: "#1A1A2E" }}>
            Your health data is private and never shared. Not a medical service — always consult your GP.
          </p>
        </div>
      </div>
    </div>
  );
}
