interface InsightCardProps {
  type: string;
  message: string;
  action: string;
}

const typeStyles: Record<string, { icon: string; color: string }> = {
  day_pattern:     { icon: "📅", color: "#D6EFFA" },
  severity_trend:  { icon: "📉", color: "#D1FAE5" },
  frequency:       { icon: "🔁", color: "#FEF3C7" },
};

export default function InsightCard({ type, message, action }: InsightCardProps) {
  const style = typeStyles[type] ?? { icon: "💡", color: "#FFF8CC" };
  return (
    <div
      className="rounded-2xl p-4 shadow-sm"
      style={{ backgroundColor: style.color, border: "1.5px solid rgba(0,0,0,0.06)" }}
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl mt-0.5">{style.icon}</span>
        <div>
          <p className="text-sm font-semibold text-[#1A1A2E] leading-snug">{message}</p>
          <p className="text-xs text-[#6B7280] mt-1 leading-snug">💬 {action}</p>
        </div>
      </div>
    </div>
  );
}
