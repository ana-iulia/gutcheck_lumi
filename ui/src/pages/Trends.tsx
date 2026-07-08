import { useEffect, useState } from "react";
import Mascot from "../components/Mascot";
import { api, type TrendsResponse, type HistoryEntry, type CommunityImpactResponse } from "../api/client";
import { getUser } from "../hooks/useUser";
import { mockTrends, mockHistory, mockCommunity } from "../mock/data";

const SEVERITY_COLOURS = ["", "#6BCB77", "#A8E063", "#FFD600", "#FF9800", "#FF6B6B"];

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function Skeleton({ h = "h-4", w = "w-full" }: { h?: string; w?: string }) {
  return <div className={`${h} ${w} rounded-lg bg-gray-200 animate-pulse`} />;
}

export default function Trends() {
  const user   = getUser();
  const userId = user?.user_id ?? "demo-user-1";

  const [trends,    setTrends]    = useState<TrendsResponse | null>(null);
  const [history,   setHistory]   = useState<HistoryEntry[] | null>(null);
  const [community, setCommunity] = useState<CommunityImpactResponse | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [usingMock, setUsingMock] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      if (import.meta.env.VITE_MOCK === 'true') {
        if (!cancelled) {
          setTrends(mockTrends);
          setHistory(mockHistory);
          setCommunity(mockCommunity as unknown as CommunityImpactResponse);
          setLoading(false);
        }
        return;
      }
      try {
        const [t, h, c] = await Promise.all([
          api.trends(userId),
          api.history(userId),
          api.communityImpact(),
        ]);
        if (!cancelled) { setTrends(t); setHistory(h); setCommunity(c); }
      } catch {
        if (!cancelled) {
          setTrends(mockTrends);
          setHistory(mockHistory);
          setCommunity(mockCommunity as unknown as CommunityImpactResponse);
          setUsingMock(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [userId]);

  // Normalise community data — real API may differ from mock shape
  const topSymptoms: { symptom: string; count: number; percentage: number }[] =
    (community as { top_symptoms?: { symptom: string; count: number; percentage: number }[] })?.top_symptoms ?? mockCommunity.top_symptoms;
  const totalLogs: number =
    (community as { total_logs?: number })?.total_logs ?? mockCommunity.total_logs;
  const demographics: Record<string, number> =
    (community as { demographics?: Record<string, number> })?.demographics ?? mockCommunity.demographics;

  return (
    <div className="flex flex-col gap-5">

      <div className="flex items-center gap-3 pt-2">
        <Mascot mood="thinking" size={52} />
        <div>
          <h1 className="text-xl font-extrabold text-[#1A1A2E]">Your Patterns</h1>
          <p className="text-xs text-[#6B7280]">Trends & community insights</p>
        </div>
      </div>

      {usingMock && import.meta.env.VITE_MOCK !== 'true' && (
        <div className="rounded-xl px-3 py-2 text-xs text-center"
          style={{ backgroundColor: "#FEF3C7", border: "1px solid #F59E0B", color: "#92400E" }}>
          Backend offline — showing demo data.
        </div>
      )}

      {/* Trend narration */}
      {loading ? <div className="rounded-2xl p-4" style={{ backgroundColor: "#FFF8CC" }}><Skeleton h="h-24" /></div> : (
        <div className="rounded-2xl p-4 shadow-sm" style={{ backgroundColor: "#FFF8CC", border: "1.5px solid #FFD600" }}>
          <p className="text-sm font-bold text-[#1A1A2E] mb-2">Pattern Detective</p>
          <p className="text-sm text-[#1A1A2E]/80 leading-relaxed">{trends?.narration}</p>
          <ul className="mt-3 flex flex-col gap-1">
            {(trends?.highlights ?? []).map((h, i) => (
              <li key={i} className="text-xs text-[#1A1A2E] flex items-start gap-1.5">
                <span className="mt-0.5">•</span><span>{h}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* History */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">Recent logs</h2>
        {loading ? <Skeleton h="h-32" /> : (
          <div className="flex flex-col gap-2">
            {(history ?? []).slice(0, 10).map((log, i) => (
              <div key={i} className="rounded-xl px-3 py-2.5 flex items-center gap-3 shadow-sm"
                style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}>
                <div className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: SEVERITY_COLOURS[log.severity] ?? "#E5E7EB" }} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[#1A1A2E] truncate">{log.symptoms.join(", ")}</p>
                  {log.notes && <p className="text-[11px] text-[#6B7280] truncate">{log.notes}</p>}
                </div>
                <span className="text-[11px] text-[#6B7280] shrink-0">{formatDate(log.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Community mirror */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">
          Community mirror <span className="text-[#6B7280] normal-case font-normal text-xs">({totalLogs.toLocaleString()} logs)</span>
        </h2>
        <div className="rounded-2xl p-4 shadow-sm" style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}>
          <p className="text-xs text-[#1A1A2E]/70 mb-3">Most reported symptoms across Lumi users</p>
          <div className="flex flex-col gap-2">
            {topSymptoms.map(s => (
              <div key={s.symptom}>
                <div className="flex justify-between text-xs text-[#1A1A2E] mb-0.5">
                  <span className="font-medium capitalize">{s.symptom}</span>
                  <span className="text-[#6B7280]">{s.percentage}%</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: "#B8E0F7" }}>
                  <div className="h-full rounded-full" style={{ width: `${s.percentage}%`, backgroundColor: "#5BAFD6" }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Demographics */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">Who's logging</h2>
        <div className="rounded-2xl p-4 shadow-sm grid grid-cols-2 gap-2"
          style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}>
          {Object.entries(demographics).map(([group, pct]) => (
            <div key={group} className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: "#FFD600" }} />
              <div>
                <p className="text-xs font-semibold text-[#1A1A2E]">{pct}%</p>
                <p className="text-[11px] text-[#6B7280] leading-tight">{group}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

