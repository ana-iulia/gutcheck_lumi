import Mascot from "../components/Mascot";
import { mockTrends, mockHistory, mockCommunity } from "../mock/data";

const SEVERITY_COLOURS = ["", "#6BCB77", "#A8E063", "#FFD600", "#FF9800", "#FF6B6B"];

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function Trends() {
  return (
    <div className="flex flex-col gap-5">

      {/* Header */}
      <div className="flex items-center gap-3 pt-2">
        <Mascot mood="thinking" size={52} />
        <div>
          <h1 className="text-xl font-extrabold text-[#1A1A2E]">Your Patterns</h1>
          <p className="text-xs text-[#6B7280]">Trends & community insights</p>
        </div>
      </div>

      {/* Trend narration */}
      <div
        className="rounded-2xl p-4 shadow-sm"
        style={{ backgroundColor: "#FFF8CC", border: "1.5px solid #FFD600" }}
      >
        <p className="text-sm font-bold text-[#1A1A2E] mb-2">Pattern Detective</p>
        <p className="text-sm text-[#1A1A2E]/80 leading-relaxed">{mockTrends.narration}</p>
        <ul className="mt-3 flex flex-col gap-1">
          {mockTrends.highlights.map((h, i) => (
            <li key={i} className="text-xs text-[#1A1A2E] flex items-start gap-1.5">
              <span className="mt-0.5">•</span><span>{h}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* History log */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">Recent logs</h2>
        <div className="flex flex-col gap-2">
          {mockHistory.map((log, i) => (
            <div
              key={i}
              className="rounded-xl px-3 py-2.5 flex items-center gap-3 shadow-sm"
              style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}
            >
              {/* Severity dot */}
              <div
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: SEVERITY_COLOURS[log.severity] }}
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-[#1A1A2E] truncate">
                  {log.symptoms.join(", ")}
                </p>
                {log.notes && (
                  <p className="text-[11px] text-[#6B7280] truncate">{log.notes}</p>
                )}
              </div>
              <span className="text-[11px] text-[#6B7280] shrink-0">{formatDate(log.created_at)}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Community Mirror */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">
          Community mirror <span className="text-[#6B7280] normal-case font-normal text-xs">({mockCommunity.total_logs.toLocaleString()} logs)</span>
        </h2>
        <div
          className="rounded-2xl p-4 shadow-sm"
          style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}
        >
          <p className="text-xs text-[#1A1A2E]/70 mb-3">Most reported symptoms across Lumi users</p>
          <div className="flex flex-col gap-2">
            {mockCommunity.top_symptoms.map((s) => (
              <div key={s.symptom}>
                <div className="flex justify-between text-xs text-[#1A1A2E] mb-0.5">
                  <span className="font-medium capitalize">{s.symptom}</span>
                  <span className="text-[#6B7280]">{s.percentage}%</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: "#B8E0F7" }}>
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${s.percentage}%`, backgroundColor: "#5BAFD6" }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Demographics donut-style */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">Who's logging</h2>
        <div
          className="rounded-2xl p-4 shadow-sm grid grid-cols-2 gap-2"
          style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}
        >
          {Object.entries(mockCommunity.demographics).map(([group, pct]) => (
            <div key={group} className="flex items-center gap-2">
              <div
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: "#FFD600" }}
              />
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
