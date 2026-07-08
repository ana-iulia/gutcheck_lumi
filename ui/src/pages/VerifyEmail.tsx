import { useState } from "react";
import Mascot from "../components/Mascot";
import { getSupabase } from "../lib/supabase";

interface VerifyEmailProps {
  email: string;
  onBack: () => void;
}

export default function VerifyEmail({ email, onBack }: VerifyEmailProps) {
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState("");

  async function handleResend() {
    setResending(true);
    setError("");
    try {
      const { error: err } = await getSupabase().auth.resend({
        type: "signup",
        email,
      });
      if (err) throw err;
      setResent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to resend. Try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6"
      style={{ backgroundColor: "#FFFDF0" }}
    >
      <div className="w-full max-w-sm flex flex-col items-center gap-6">

        <Mascot mood="encouraging" size={90} />

        <div className="text-center flex flex-col gap-2">
          <h1 className="text-2xl font-extrabold" style={{ color: "#1A1A2E" }}>
            Check your email
          </h1>
          <p className="text-sm" style={{ color: "#6B7280" }}>
            We sent a confirmation link to
          </p>
          <p className="text-sm font-bold" style={{ color: "#1A1A2E" }}>
            {email}
          </p>
          <p className="text-xs mt-1" style={{ color: "#9CA3AF" }}>
            Click the link in that email to activate your account, then come
            back here and sign in.
          </p>
        </div>

        {/* Resend */}
        <div className="w-full flex flex-col gap-3">
          {resent ? (
            <div
              className="rounded-xl px-4 py-3 text-sm text-center"
              style={{ backgroundColor: "#D1FAE5", color: "#065F46" }}
            >
              Confirmation email resent!
            </div>
          ) : (
            <button
              onClick={handleResend}
              disabled={resending}
              className="w-full rounded-xl py-3 text-sm font-bold transition-opacity disabled:opacity-50"
              style={{
                backgroundColor: "#FFD600",
                color: "#1A1A2E",
                border: "none",
              }}
            >
              {resending ? "Sending…" : "Resend confirmation email"}
            </button>
          )}

          {error && (
            <p className="text-xs text-center" style={{ color: "#EF4444" }}>
              {error}
            </p>
          )}

          <button
            onClick={onBack}
            className="w-full rounded-xl py-3 text-sm font-semibold transition-opacity"
            style={{
              backgroundColor: "transparent",
              color: "#6B7280",
              border: "1.5px solid #D1D5DB",
            }}
          >
            Back to sign in
          </button>
        </div>

        {/* Supabase dashboard reminder (dev only) */}
        {import.meta.env.DEV && (
          <p className="text-xs text-center" style={{ color: "#9CA3AF" }}>
            Dev tip: in Supabase Dashboard → Authentication → URL Configuration,
            set Site URL to <code>http://localhost:5173</code>
          </p>
        )}
      </div>
    </div>
  );
}
