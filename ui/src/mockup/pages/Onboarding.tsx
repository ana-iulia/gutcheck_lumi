import { useState } from "react";
import Mascot from "../components/Mascot";

interface OnboardingProps {
  name: string;
  onComplete: (profile: OnboardingProfile) => void;
}

export interface OnboardingProfile {
  name: string;
  age: number;
  ethnicity: string;
  gender: string;
  focusAreas: string[];
}

const ETHNICITIES = [
  "South Asian",
  "Black / African Caribbean",
  "Mixed heritage",
  "East Asian",
  "White",
  "Middle Eastern",
  "Other / prefer not to say",
];

const GENDERS = [
  "Woman",
  "Non-binary",
  "Man",
  "Prefer not to say",
];

const FOCUS_AREAS = [
  { label: "Fatigue & energy",        icon: "😴" },
  { label: "Hormonal & menstrual",    icon: "🌙" },
  { label: "Metabolic & weight",      icon: "⚖️" },
  { label: "Mental health & mood",    icon: "🧠" },
  { label: "Cardiovascular",          icon: "❤️" },
  { label: "Gut & digestive",         icon: "🫁" },
  { label: "Skin & hair",             icon: "✨" },
  { label: "Pain & inflammation",     icon: "🩹" },
];

const TOTAL_STEPS = 4;

export default function Onboarding({ name, onComplete }: OnboardingProps) {
  const [step, setStep] = useState(1);
  const [age, setAge] = useState(30);
  const [ethnicity, setEthnicity] = useState("");
  const [gender, setGender] = useState("");
  const [focusAreas, setFocusAreas] = useState<string[]>([]);

  function toggleFocus(label: string) {
    setFocusAreas((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  }

  function canAdvance() {
    if (step === 2) return !!ethnicity;
    if (step === 3) return !!gender;
    if (step === 4) return focusAreas.length > 0;
    return true;
  }

  function next() {
    if (step < TOTAL_STEPS) { setStep((s) => s + 1); return; }
    onComplete({ name, age, ethnicity, gender, focusAreas });
  }

  const progress = (step / TOTAL_STEPS) * 100;

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-start px-6 pt-10 pb-8"
      style={{ backgroundColor: "#FFFDF0" }}
    >
      <div className="w-full max-w-sm flex flex-col gap-6">

        {/* Progress bar */}
        <div>
          <div className="flex justify-between text-xs mb-1.5" style={{ color: "#6B7280" }}>
            <span>Step {step} of {TOTAL_STEPS}</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: "#E5E7EB" }}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${progress}%`, backgroundColor: "#FFD600" }}
            />
          </div>
        </div>

        {/* Step 1 — Age */}
        {step === 1 && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col items-center gap-3">
              <Mascot mood="encouraging" size={70} />
              <h2 className="text-xl font-extrabold text-center" style={{ color: "#1A1A2E" }}>
                Nice to meet you, {name}! 🌸
              </h2>
              <p className="text-sm text-center" style={{ color: "#6B7280" }}>
                Let's set up your profile so Lumi can give you personalised insights.
              </p>
            </div>

            <div
              className="rounded-2xl p-5"
              style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}
            >
              <label className="block text-sm font-bold mb-4" style={{ color: "#1A1A2E" }}>
                How old are you?
              </label>
              <div className="flex items-center justify-center mb-4">
                <span
                  className="text-5xl font-black"
                  style={{ color: "#1A1A2E" }}
                >
                  {age}
                </span>
              </div>
              <input
                type="range"
                min={16}
                max={80}
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full accent-[#FFD600]"
              />
              <div className="flex justify-between text-xs mt-1" style={{ color: "#9CA3AF" }}>
                <span>16</span><span>80</span>
              </div>
            </div>
          </div>
        )}

        {/* Step 2 — Ethnicity */}
        {step === 2 && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col items-center gap-2">
              <Mascot mood="thinking" size={60} />
              <h2 className="text-xl font-extrabold text-center" style={{ color: "#1A1A2E" }}>
                What is your ethnicity?
              </h2>
              <p className="text-sm text-center" style={{ color: "#6B7280" }}>
                This helps Lumi surface health research most relevant to you.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {ETHNICITIES.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEthnicity(e)}
                  className="px-3 py-2 rounded-full text-sm font-medium transition-all"
                  style={{
                    backgroundColor: ethnicity === e ? "#FFD600" : "#FFFFFF",
                    border: ethnicity === e ? "1.5px solid #E6C000" : "1.5px solid #D1D5DB",
                    color: "#1A1A2E",
                  }}
                >
                  {e}
                </button>
              ))}
            </div>

            <div
              className="rounded-xl px-4 py-3"
              style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}
            >
              <p className="text-xs" style={{ color: "#1A1A2E" }}>
                💙 Lumi was built specifically to address health inequalities faced by South Asian and Black women. All backgrounds are welcome and valued.
              </p>
            </div>
          </div>
        )}

        {/* Step 3 — Gender */}
        {step === 3 && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col items-center gap-2">
              <Mascot mood="happy" size={60} />
              <h2 className="text-xl font-extrabold text-center" style={{ color: "#1A1A2E" }}>
                How do you identify?
              </h2>
              <p className="text-sm text-center" style={{ color: "#6B7280" }}>
                Gender affects how symptoms present and how they're often perceived by clinicians.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {GENDERS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className="px-4 py-2.5 rounded-full text-sm font-medium transition-all"
                  style={{
                    backgroundColor: gender === g ? "#FFD600" : "#FFFFFF",
                    border: gender === g ? "1.5px solid #E6C000" : "1.5px solid #D1D5DB",
                    color: "#1A1A2E",
                  }}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 4 — Focus areas */}
        {step === 4 && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col items-center gap-2">
              <Mascot mood="encouraging" size={60} />
              <h2 className="text-xl font-extrabold text-center" style={{ color: "#1A1A2E" }}>
                What brings you to Lumi?
              </h2>
              <p className="text-sm text-center" style={{ color: "#6B7280" }}>
                Select all health areas you'd like to track. You can change this later.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {FOCUS_AREAS.map(({ label, icon }) => {
                const selected = focusAreas.includes(label);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleFocus(label)}
                    className="flex items-center gap-2 px-3 py-3 rounded-xl text-sm font-medium text-left transition-all"
                    style={{
                      backgroundColor: selected ? "#FFF8CC" : "#FFFFFF",
                      border: selected ? "1.5px solid #FFD600" : "1.5px solid #E5E7EB",
                      color: "#1A1A2E",
                    }}
                  >
                    <span className="text-lg">{icon}</span>
                    <span className="text-xs font-semibold leading-tight">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Nav buttons */}
        <div className="flex gap-3">
          {step > 1 && (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="flex-1 py-3 rounded-xl font-bold transition-opacity hover:opacity-80"
              style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB", color: "#6B7280" }}
            >
              ← Back
            </button>
          )}
          <button
            onClick={next}
            disabled={!canAdvance()}
            className="flex-1 py-3 rounded-xl font-bold transition-opacity hover:opacity-85 disabled:opacity-40"
            style={{ backgroundColor: "#FFD600", color: "#1A1A2E" }}
          >
            {step === TOTAL_STEPS ? "Let's start 🌸" : "Next →"}
          </button>
        </div>

      </div>
    </div>
  );
}
