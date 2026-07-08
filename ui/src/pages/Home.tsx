import { useEffect, useState } from "react";
import Mascot from "../components/Mascot";
import StreakBar from "../components/StreakBar";
import BadgeCard from "../components/BadgeCard";
import InsightCard from "../components/InsightCard";
import { api, type GreetingResponse, type StatsResponse, type InsightsResponse } from "../api/client";
import { getUser } from "../hooks/useUser";
import { mockGreeting, mockStats, mockInsights } from "../mock/data";

function Skeleton({ h = "h-4", w = "w-full" }: { h?: string; w?: string }) {
  return <div className={`${h} ${w} rounded-lg bg-gray-200 animate-pulse`} />;
}

export default function Home() {
  const user = getUser();
  const userId = user?.user_id ?? "demo-user-1";
  const firstName = user?.name?.split(" ")[0] ?? "there";

  const [greeting, setGreeting]   = useState<GreetingResponse | null>(null);
  const [stats, setStats]         = useState<StatsResponse | null>(null);
  const [insights, setInsights]   = useState<InsightsResponse | null>(null);
  const [loading, setLoading]     = useState(true);
  const [usingMock, setUsingMock] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      if (import.meta.env.VITE_MOCK === 'true') {
        if (!cancelled) {
          setGreeting(mockGreeting);
          setStats({ ...mockStats, user_id: userId });
          setInsights(mockInsights);
          setLoading(false);
        }
        return;
      }
      try {
        const [g, s, i] = await Promise.all([
          api.greeting(userId),
          api.stats(userId),
          api.insights(userId),
        ]);
        if (!cancelled) { setGreeting(g); setStats(s); setInsights(i); }
      } catch {
        if (!cancelled) {
          setGreeting(mockGreeting);
          setStats({ ...mockStats, user_id: userId });
          setInsights(mockInsights);
          setUsingMock(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [userId]);

  const tone = greeting?.tone ?? "encouraging";
  const mascotMood =
    tone === "celebratory" ? "celebration" :
    tone === "reflective"  ? "thinking"    : "encouraging";

  return (
    <div className="flex flex-col gap-5">

      {/* Header */}
      <div className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1A1A2E] leading-tight">
            Hi, {firstName} 👋
          </h1>
          <p className="text-xs text-[#6B7280]">your health companion</p>
        </div>
        <Mascot mood={mascotMood} size={64} />
      </div>

      {/* Offline banner */}
      {usingMock && import.meta.env.VITE_MOCK !== 'true' && (
        <div className="rounded-xl px-3 py-2 text-xs text-center"
          style={{ backgroundColor: "#FEF3C7", border: "1px solid #F59E0B", color: "#92400E" }}>
          Backend offline — showing demo data. Start the FastAPI server to see your real data.
        </div>
      )}

      {/* Greeting card */}
      {loading ? (
        <div className="rounded-2xl p-4" style={{ backgroundColor: "#FFF8CC" }}>
          <Skeleton h="h-5" w="w-3/4" /><div className="mt-2"><Skeleton h="h-4" w="w-full" /></div>
        </div>
      ) : (
        <div className="rounded-2xl p-4 shadow-sm" style={{ backgroundColor: "#FFD600", border: "1.5px solid #E6C000" }}>
          <p className="font-bold text-[#1A1A2E] text-base leading-snug">{greeting?.headline}</p>
          <p className="text-sm text-[#1A1A2E]/80 mt-1 leading-snug">{greeting?.subtext}</p>
        </div>
      )}

      {/* Streak bar */}
      {loading ? (
        <div className="rounded-2xl p-4" style={{ backgroundColor: "#FFF8CC" }}><Skeleton h="h-8" /></div>
      ) : stats && (
        <StreakBar streak={stats.streak} points={stats.points} levelName={stats.level_name} pointsToNext={stats.points_to_next} />
      )}

      {/* Insights */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">Your insights</h2>
        {loading ? (
          <div className="flex flex-col gap-3">
            {[0,1,2].map(i => <div key={i} className="rounded-2xl p-4" style={{ backgroundColor: "#F3F4F6" }}><Skeleton h="h-12" /></div>)}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {(insights?.insights ?? []).map((insight, i) => <InsightCard key={i} {...insight} />)}
          </div>
        )}
      </section>

      {/* Badges */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">Badges</h2>
        {loading ? <Skeleton h="h-16" /> : (
          <div className="flex flex-wrap gap-2">
            {(stats?.badges ?? []).map(b => <BadgeCard key={b.id} badge={b} />)}
          </div>
        )}
      </section>

      {/* Stats summary */}
      {!loading && stats && (
        <div className="rounded-2xl p-4 shadow-sm grid grid-cols-3 gap-2 text-center"
          style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}>
          <div><p className="text-2xl font-extrabold text-[#1A1A2E]">{stats.total_logs}</p><p className="text-[11px] text-[#6B7280] font-medium">logs</p></div>
          <div><p className="text-2xl font-extrabold text-[#1A1A2E]">{stats.streak}</p><p className="text-[11px] text-[#6B7280] font-medium">day streak</p></div>
          <div><p className="text-2xl font-extrabold text-[#1A1A2E]">{stats.points}</p><p className="text-[11px] text-[#6B7280] font-medium">points</p></div>
        </div>
      )}
    </div>
  );
}

