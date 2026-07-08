// Lumi mascot — an irregular organic blob in baby blue with a smiley face.
// Mood variants change the expression.
type MascotMood = "happy" | "thinking" | "encouraging" | "celebration";

interface MascotProps {
  mood?: MascotMood;
  size?: number;
  className?: string;
}

const expressions: Record<MascotMood, React.ReactNode> = {
  happy: (
    <>
      {/* eyes */}
      <ellipse cx="38" cy="46" rx="5" ry="6" fill="#1A1A2E" />
      <ellipse cx="62" cy="46" rx="5" ry="6" fill="#1A1A2E" />
      {/* eye shine */}
      <circle cx="40" cy="44" r="1.5" fill="white" />
      <circle cx="64" cy="44" r="1.5" fill="white" />
      {/* smile */}
      <path d="M 34 60 Q 50 74 66 60" stroke="#1A1A2E" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* cheeks */}
      <ellipse cx="28" cy="60" rx="7" ry="5" fill="#FFD6E0" opacity="0.6" />
      <ellipse cx="72" cy="60" rx="7" ry="5" fill="#FFD6E0" opacity="0.6" />
    </>
  ),
  thinking: (
    <>
      <ellipse cx="38" cy="46" rx="5" ry="5" fill="#1A1A2E" />
      <ellipse cx="62" cy="46" rx="5" ry="5" fill="#1A1A2E" />
      <circle cx="40" cy="44" r="1.5" fill="white" />
      <circle cx="64" cy="44" r="1.5" fill="white" />
      {/* neutral mouth */}
      <path d="M 38 63 Q 50 60 62 63" stroke="#1A1A2E" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* thought dots */}
      <circle cx="74" cy="32" r="3" fill="#5BAFD6" opacity="0.7" />
      <circle cx="80" cy="25" r="4.5" fill="#5BAFD6" opacity="0.7" />
      <circle cx="87" cy="16" r="6" fill="#5BAFD6" opacity="0.7" />
    </>
  ),
  encouraging: (
    <>
      <ellipse cx="38" cy="46" rx="5" ry="7" fill="#1A1A2E" />
      <ellipse cx="62" cy="46" rx="5" ry="7" fill="#1A1A2E" />
      <circle cx="40" cy="43" r="1.5" fill="white" />
      <circle cx="64" cy="43" r="1.5" fill="white" />
      <path d="M 32 62 Q 50 78 68 62" stroke="#1A1A2E" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <ellipse cx="28" cy="60" rx="7" ry="5" fill="#FFD6E0" opacity="0.6" />
      <ellipse cx="72" cy="60" rx="7" ry="5" fill="#FFD6E0" opacity="0.6" />
      {/* SVG sparkle */}
      <path d="M 76 28 L 77.2 32 L 81 33 L 77.2 34 L 76 38 L 74.8 34 L 71 33 L 74.8 32 Z" fill="#FFD600" />
    </>
  ),
  celebration: (
    <>
      <ellipse cx="38" cy="44" rx="5" ry="4" fill="#1A1A2E" />
      <ellipse cx="62" cy="44" rx="5" ry="4" fill="#1A1A2E" />
      <circle cx="40" cy="43" r="1.5" fill="white" />
      <circle cx="64" cy="43" r="1.5" fill="white" />
      {/* big grin */}
      <path d="M 30 60 Q 50 80 70 60" stroke="#1A1A2E" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      {/* party confetti — pure SVG */}
      <circle cx="18" cy="24" r="3" fill="#FFD600" />
      <circle cx="24" cy="18" r="2" fill="#FF6B6B" />
      <rect x="14" y="30" width="4" height="4" rx="1" fill="#89CFF0" transform="rotate(20 16 32)" />
      <rect x="26" y="14" width="3" height="3" rx="1" fill="#6BCB77" transform="rotate(-15 27 15)" />
      {/* SVG star sparkle */}
      <path d="M 72 24 L 73.2 28 L 77 29 L 73.2 30 L 72 34 L 70.8 30 L 67 29 L 70.8 28 Z" fill="#FF6B6B" />
      <ellipse cx="28" cy="60" rx="7" ry="5" fill="#FFD6E0" opacity="0.7" />
      <ellipse cx="72" cy="60" rx="7" ry="5" fill="#FFD6E0" opacity="0.7" />
    </>
  ),
};

export default function Mascot({ mood = "happy", size = 100, className = "" }: MascotProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Lumi mascot"
    >
      {/* Irregular blob — baby blue */}
      <path
        d="M 50 8
           C 68 6, 88 18, 90 36
           C 93 52, 84 70, 72 80
           C 60 90, 38 94, 24 84
           C 10 74, 6 54, 10 38
           C 14 22, 32 10, 50 8 Z"
        fill="#89CFF0"
        stroke="#5BAFD6"
        strokeWidth="2"
      />
      {/* Inner highlight */}
      <path
        d="M 50 14 C 62 12, 76 22, 78 34 C 80 44, 74 52, 66 56 C 58 60, 44 60, 36 54 C 28 48, 26 36, 30 26 C 34 16, 44 16, 50 14 Z"
        fill="#B8E0F7"
        opacity="0.4"
      />
      {expressions[mood]}
    </svg>
  );
}
