interface StreakBarProps {
  streak: number;
  points: number;
  levelName: string;
  pointsToNext: number;
}

export default function StreakBar({ streak, points, levelName, pointsToNext }: StreakBarProps) {
  const total = points + pointsToNext;
  const pct = Math.round((points / total) * 100);

  return (
    <div className="rounded-2xl p-4 shadow-sm" style={{ backgroundColor: "#FFF8CC", border: "1.5px solid #FFD600" }}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-2xl">🔥</span>
          <div>
            <p className="font-bold text-[#1A1A2E] text-sm leading-none">{streak}-day streak</p>
            <p className="text-xs text-[#6B7280] mt-0.5">{points} pts total</p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-bold text-sm text-[#1A1A2E]">{levelName}</p>
          <p className="text-xs text-[#6B7280]">{pointsToNext} pts to next</p>
        </div>
      </div>
      {/* Progress bar */}
      <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: "#E6C000" }}>
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, backgroundColor: "#FFD600" }}
        />
      </div>
    </div>
  );
}
