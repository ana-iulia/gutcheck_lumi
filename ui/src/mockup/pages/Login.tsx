import { useState } from "react";
import Mascot from "../components/Mascot";

interface LoginProps {
  onLogin: (name: string, isNew: boolean) => void;
}

export default function Login({ onLogin }: LoginProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  function handleContinue() {
    const trimmed = name.trim();
    if (!trimmed) { setError("Please enter your name to continue."); return; }
    // Check if user exists in localStorage
    const existing = localStorage.getItem("lumi_user");
    if (existing) {
      const parsed = JSON.parse(existing);
      if (parsed.name?.toLowerCase() === trimmed.toLowerCase()) {
        onLogin(trimmed, false);
        return;
      }
    }
    onLogin(trimmed, true);
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter") handleContinue();
  }

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-6"
      style={{ backgroundColor: "#FFFDF0" }}
    >
      <div className="w-full max-w-sm flex flex-col items-center gap-6">

        {/* Logo + mascot */}
        <div className="flex flex-col items-center gap-3">
          <Mascot mood="happy" size={90} />
          <h1
            className="text-4xl font-black tracking-tight"
            style={{ color: "#1A1A2E" }}
          >
            lumi
          </h1>
          <p className="text-sm text-center" style={{ color: "#6B7280" }}>
            your personal health companion
          </p>
        </div>

        {/* Card */}
        <div
          className="w-full rounded-2xl p-6 shadow-sm flex flex-col gap-4"
          style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}
        >
          <div>
            <h2 className="text-lg font-extrabold" style={{ color: "#1A1A2E" }}>
              Welcome 👋
            </h2>
            <p className="text-sm mt-0.5" style={{ color: "#6B7280" }}>
              Enter your name to get started
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold uppercase tracking-wide" style={{ color: "#6B7280" }}>
              Your name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => { setName(e.target.value); setError(""); }}
              onKeyDown={handleKey}
              placeholder="e.g. Priya, Amara, Maya…"
              className="w-full rounded-xl px-4 py-3 text-sm outline-none"
              style={{
                border: error ? "1.5px solid #FF6B6B" : "1.5px solid #D1D5DB",
                backgroundColor: "#FAFAFA",
                color: "#1A1A2E",
              }}
              autoFocus
            />
            {error && (
              <p className="text-xs mt-0.5" style={{ color: "#FF6B6B" }}>{error}</p>
            )}
          </div>

          <button
            onClick={handleContinue}
            className="w-full py-3 rounded-xl font-bold transition-opacity hover:opacity-85"
            style={{ backgroundColor: "#FFD600", color: "#1A1A2E" }}
          >
            Continue →
          </button>
        </div>

        {/* Safe space note */}
        <div
          className="w-full rounded-xl px-4 py-3 text-center"
          style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}
        >
          <p className="text-xs" style={{ color: "#1A1A2E" }}>
            🔒 Your data stays on your device during this demo. Lumi never shares your health information.
          </p>
        </div>

        <p className="text-[11px] text-center" style={{ color: "#9CA3AF" }}>
          Not a medical service. Always consult your GP.
        </p>
      </div>
    </div>
  );
}
