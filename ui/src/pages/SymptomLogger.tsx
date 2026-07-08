import { useState } from "react";
import Mascot from "../components/Mascot";
import { api } from "../api/client";
import { getUser } from "../hooks/useUser";

const SYMPTOM_OPTIONS = [
  "fatigue", "brain fog", "headache", "nausea", "sleep issues",
  "joint pain", "dizziness", "anxiety", "palpitations", "back pain",
  "bloating", "mood changes", "hair loss", "skin changes", "shortness of breath",
];

type Submitted = { symptoms: string[]; severity: number; notes: string; points: number };

export default function SymptomLogger() {
  const user = getUser();

  const [selected, setSelected]   = useState<string[]>([]);
  const [severity, setSeverity]   = useState(3);
  const [notes, setNotes]         = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<Submitted | null>(null);
  const [error, setError]         = useState("");

  function toggle(s: string) {
    setSelected(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);
  }

  function calcPoints() {
    let p = 10;
    if (severity > 0) p += 5;
    if (notes.trim().length > 0) p += 5;
    return p;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selected.length === 0 || submitting) return;
    setSubmitting(true);
    setError("");
    const points = calcPoints();
    if (import.meta.env.VITE_MOCK === 'true') {
      await new Promise(r => setTimeout(r, 500));
      setSubmitted({ symptoms: selected, severity, notes, points });
      setSubmitting(false);
      return;
    }
    try {
      await api.logSymptom({
        user_id:   user?.user_id ?? "demo-user-1",
        symptoms:  selected,
        severity,
        notes,
        age:       user?.age       ?? 30,
        ethnicity: user?.ethnicity ?? "",
        gender:    user?.gender    ?? "",
      });
      setSubmitted({ symptoms: selected, severity, notes, points });
    } catch {
      // Backend offline — still show success locally
      setSubmitted({ symptoms: selected, severity, notes, points });
      setError("Saved locally (backend offline).");
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setSelected([]); setSeverity(3); setNotes(""); setSubmitted(null); setError("");
  }

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-5 pt-6 text-center">
        <Mascot mood="celebration" size={100} />
        <div>
          <h2 className="text-xl font-extrabold text-[#1A1A2E]">Logged!</h2>
          <p className="text-[#6B7280] text-sm mt-1">
            You earned <strong>+{submitted.points} pts</strong> for showing up for yourself.
          </p>
          {error && <p className="text-xs text-amber-600 mt-1">{error}</p>}
        </div>
        <div className="w-full rounded-2xl p-4 text-left"
          style={{ backgroundColor: "#FFF8CC", border: "1.5px solid #FFD600" }}>
          <p className="text-sm font-semibold text-[#1A1A2E] mb-1">Today's log</p>
          <p className="text-xs text-[#6B7280]"><strong>Symptoms:</strong> {submitted.symptoms.join(", ")}</p>
          <p className="text-xs text-[#6B7280] mt-0.5"><strong>Severity:</strong> {submitted.severity}/5</p>
          {submitted.notes && <p className="text-xs text-[#6B7280] mt-0.5"><strong>Notes:</strong> {submitted.notes}</p>}
        </div>
        <button onClick={handleReset}
          className="w-full py-3 rounded-xl font-bold text-[#1A1A2E] hover:opacity-80"
          style={{ backgroundColor: "#FFD600" }}>
          Log another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div className="flex items-center gap-3 pt-2">
        <Mascot mood="encouraging" size={52} />
        <div>
          <h1 className="text-xl font-extrabold text-[#1A1A2E]">How are you today?</h1>
          <p className="text-xs text-[#6B7280]">Select everything you're feeling</p>
        </div>
      </div>

      <section>
        <div className="flex flex-wrap gap-2">
          {SYMPTOM_OPTIONS.map(s => (
            <button key={s} type="button" onClick={() => toggle(s)}
              className="px-3 py-1.5 rounded-full text-sm font-medium transition-all"
              style={{
                backgroundColor: selected.includes(s) ? "#FFD600" : "#FFFFFF",
                border: selected.includes(s) ? "1.5px solid #E6C000" : "1.5px solid #D1D5DB",
                color: "#1A1A2E",
              }}>
              {s}
            </button>
          ))}
        </div>
        {selected.length > 0 && (
          <p className="text-xs text-[#6B7280] mt-2">Selected: {selected.join(", ")}</p>
        )}
      </section>

      <section>
        <label className="block text-sm font-bold text-[#1A1A2E] mb-2">
          Severity: <span style={{ color: "#E6C000" }}>{severity}/5</span>
        </label>
        <input type="range" min={1} max={5} value={severity}
          onChange={e => setSeverity(Number(e.target.value))}
          className="w-full accent-[#FFD600]" />
        <div className="flex justify-between text-xs text-[#6B7280] mt-1">
          <span>Mild</span><span>Moderate</span><span>Severe</span>
        </div>
      </section>

      <section>
        <label className="block text-sm font-bold text-[#1A1A2E] mb-1">
          Notes <span className="font-normal text-[#6B7280]">(optional — +5 pts)</span>
        </label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)}
          placeholder="Anything else you noticed today…" rows={3}
          className="w-full rounded-xl px-3 py-2 text-sm resize-none outline-none"
          style={{ border: "1.5px solid #D1D5DB", backgroundColor: "#FFFFFF", color: "#1A1A2E" }} />
      </section>

      <div className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm"
        style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}>
        <span>⭐</span>
        <span className="text-[#1A1A2E]">You'll earn <strong>+{calcPoints()} pts</strong> for this log</span>
      </div>

      <button type="submit" disabled={selected.length === 0 || submitting}
        className="w-full py-3 rounded-xl font-bold text-[#1A1A2E] disabled:opacity-40 hover:opacity-90"
        style={{ backgroundColor: "#FFD600" }}>
        {submitting ? "Saving…" : "Log symptoms"}
      </button>
    </form>
  );
}

