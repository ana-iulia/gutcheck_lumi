interface Badge {
  id: string;
  label: string;
  description: string;
  icon: string;
  unlocked: boolean;
}

interface BadgeCardProps {
  badge: Badge;
}

export default function BadgeCard({ badge }: BadgeCardProps) {
  return (
    <div
      className={`flex flex-col items-center gap-1 p-3 rounded-xl text-center transition-all
        ${badge.unlocked
          ? "shadow-sm scale-100"
          : "opacity-40 grayscale"
        }`}
      style={{
        backgroundColor: badge.unlocked ? "#FFFFFF" : "#F3F4F6",
        border: badge.unlocked ? "1.5px solid #89CFF0" : "1.5px solid #E5E7EB",
        minWidth: "72px",
      }}
      title={badge.description}
    >
      <span className="text-2xl">{badge.icon}</span>
      <span className="text-[11px] font-semibold text-[#1A1A2E] leading-tight">{badge.label}</span>
      {!badge.unlocked && (
        <span className="text-[9px] text-[#6B7280]">Locked</span>
      )}
    </div>
  );
}
