// ---------------------------------------------------------------------------
// LOCAL MOCK DATA — used when API is not running.
// Swap these with real API calls once the FastAPI backend is up.
// ---------------------------------------------------------------------------

export const MOCK_USER_ID = "demo-user-1";

export const mockGreeting = {
  headline: "Welcome back, you showed up for yourself today 🌸",
  subtext: "You've logged 5 days in a row. Your consistency is building a picture that matters.",
  tone: "celebratory",
};

export const mockStats = {
  user_id: MOCK_USER_ID,
  total_logs: 23,
  streak: 5,
  points: 390,
  level_name: "🌸 Bloom",
  level_number: 3,
  points_to_next: 310,
  badges: [
    { id: "first_step",       label: "First Step",        description: "Logged your first symptom", icon: "🌱", unlocked: true  },
    { id: "consistent",       label: "Consistent",        description: "Logged 3 days in a row",    icon: "🔥", unlocked: true  },
    { id: "dedicated",        label: "Dedicated",         description: "Logged 7 days in a row",    icon: "💪", unlocked: false },
    { id: "pioneer",          label: "Pioneer",           description: "Helped community science",  icon: "🔬", unlocked: true  },
    { id: "week_warrior",     label: "Week Warrior",      description: "7-day streak achieved",     icon: "⚡", unlocked: false },
    { id: "fortnight",        label: "Fortnight",         description: "14-day streak achieved",    icon: "🌙", unlocked: false },
    { id: "monthly",          label: "Monthly",           description: "30-day streak achieved",    icon: "🏆", unlocked: false },
    { id: "storyteller",      label: "Storyteller",       description: "Added notes 10+ times",     icon: "📖", unlocked: true  },
    { id: "detail_oriented",  label: "Detail Oriented",   description: "Always fills severity",     icon: "🎯", unlocked: true  },
  ],
};

export const mockInsights = {
  insights: [
    {
      type: "day_pattern",
      message: "You tend to feel worse on Mondays and Tuesdays.",
      action: "Try logging how you feel Sunday evening to spot the trigger early.",
    },
    {
      type: "severity_trend",
      message: "Your average severity has dropped from 3.8 to 2.4 over the last two weeks.",
      action: "Something is helping — keep noting what you do differently on better days.",
    },
    {
      type: "frequency",
      message: "Fatigue and brain fog appear together in 78% of your logs.",
      action: "Mention this pattern to your GP — it could indicate an underlying connection.",
    },
  ],
};

export const mockTrends = {
  narration:
    "Over the past 4 weeks, fatigue has been your most consistent symptom, appearing in 87% of logs. " +
    "Brain fog follows closely at 65%. Your severity scores are slightly higher mid-week. " +
    "The good news: you've had 3 consecutive low-severity days this week.",
  highlights: [
    "Fatigue in 87% of logs",
    "Brain fog co-occurs with fatigue 78% of the time",
    "Mid-week severity peaks (Wed–Thu)",
    "3 consecutive low-severity days this week 🎉",
  ],
};

export const mockHistory = [
  { created_at: "2026-07-05T09:12:00", symptoms: ["fatigue", "brain fog"], severity: 3, notes: "Felt okay after morning walk" },
  { created_at: "2026-07-04T18:45:00", symptoms: ["fatigue", "headache"], severity: 4, notes: "" },
  { created_at: "2026-07-03T10:00:00", symptoms: ["fatigue"], severity: 2, notes: "Good day overall" },
  { created_at: "2026-07-02T21:00:00", symptoms: ["brain fog", "sleep issues"], severity: 3, notes: "Could not concentrate at work" },
  { created_at: "2026-07-01T08:30:00", symptoms: ["fatigue", "nausea"], severity: 3, notes: "" },
];

export const mockSummary = {
  period_weeks: 8,
  narrative:
    "Over the past 8 weeks, this patient has consistently reported fatigue (87% of logs), " +
    "brain fog (65%), and occasional headaches (34%). Severity averages 3.1 out of 5. " +
    "Symptoms appear more severe mid-week. No red-flag symptoms such as chest pain or unexplained weight loss were reported. " +
    "Patient notes improvement after physical activity.",
  questions: [
    "Could my fatigue and brain fog be related to iron deficiency or thyroid function?",
    "As a South Asian woman, am I at higher risk for conditions that cause these symptoms?",
    "Should I track my menstrual cycle alongside these symptoms?",
    "Are there lifestyle changes that could reduce mid-week severity spikes?",
    "What blood tests would be most relevant given this pattern?",
  ],
};

export const mockCommunity = {
  total_logs: 1284,
  top_symptoms: [
    { symptom: "fatigue",     count: 1017, percentage: 79 },
    { symptom: "brain fog",   count: 834,  percentage: 65 },
    { symptom: "headache",    count: 642,  percentage: 50 },
    { symptom: "sleep issues",count: 578,  percentage: 45 },
    { symptom: "nausea",      count: 385,  percentage: 30 },
  ],
  demographics: {
    "South Asian": 38,
    "Black / African Caribbean": 31,
    "Mixed heritage": 14,
    "Other": 17,
  },
};

export const mockChatHistory: { role: "user" | "lumi"; text: string }[] = [
  {
    role: "lumi",
    text: "Hi, I'm Lumi 🌸 I'm here to help you understand your health better. What's on your mind today?",
  },
];
