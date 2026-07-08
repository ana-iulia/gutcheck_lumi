import Mascot from "../components/Mascot";
import StreakBar from "../components/StreakBar";
import BadgeCard from "../components/BadgeCard";
import InsightCard from "../components/InsightCard";
import { mockGreeting, mockStats, mockInsights } from "../mock/data";

export default function Home() {
  const { headline, subtext, tone } = mockGreeting;
  const mascotMood =
    tone === "celebratory" ? "celebration" :
    tone === "reflective"  ? "thinking" :
    "encouraging";

  return (
    <div className="flex flex-col gap-5">

      {/* Header */}
      <div className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1A1A2E] leading-tight">lumi</h1>
          <p className="text-xs text-[#6B7280]">your health companion</p>
        </div>
        <Mascot mood={mascotMood} size={64} />
      </div>

      {/* Greeting card */}
      <div
        className="rounded-2xl p-4 shadow-sm"
        style={{ backgroundColor: "#FFD600", border: "1.5px solid #E6C000" }}
      >
        <p className="font-bold text-[#1A1A2E] text-base leading-snug">{headline}</p>
        <p className="text-sm text-[#1A1A2E]/80 mt-1 leading-snug">{subtext}</p>
      </div>

      {/* Streak + level bar */}
      <StreakBar
        streak={mockStats.streak}
        points={mockStats.points}
        levelName={mockStats.level_name}
        pointsToNext={mockStats.points_to_next}
      />

      {/* Proactive insights */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">Your insights</h2>
        <div className="flex flex-col gap-3">
          {mockInsights.insights.map((insight, i) => (
            <InsightCard key={i} {...insight} />
          ))}
        </div>
      </section>

      {/* Badges */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">Badges</h2>
        <div className="flex flex-wrap gap-2">
          {mockStats.badges.map((b) => (
            <BadgeCard key={b.id} badge={b} />
          ))}
        </div>
      </section>

      {/* Stats summary */}
      <div
        className="rounded-2xl p-4 shadow-sm grid grid-cols-3 gap-2 text-center"
        style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}
      >
        <div>
          <p className="text-2xl font-extrabold text-[#1A1A2E]">{mockStats.total_logs}</p>
          <p className="text-[11px] text-[#6B7280] font-medium">logs</p>
        </div>
        <div>
          <p className="text-2xl font-extrabold text-[#1A1A2E]">{mockStats.streak}</p>
          <p className="text-[11px] text-[#6B7280] font-medium">day streak</p>
        </div>
        <div>
          <p className="text-2xl font-extrabold text-[#1A1A2E]">{mockStats.points}</p>
          <p className="text-[11px] text-[#6B7280] font-medium">points</p>
        </div>
      </div>

    </div>
  );
}
