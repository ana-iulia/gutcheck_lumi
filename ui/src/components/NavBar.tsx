import { NavLink } from "react-router-dom";

const nav = [
  { to: "/",         label: "Home",     icon: "🏠" },
  { to: "/log",      label: "Log",      icon: "✍️" },
  { to: "/chat",     label: "Chat",     icon: "💬" },
  { to: "/trends",   label: "Trends",   icon: "📈" },
  { to: "/doctor",   label: "Doctor",   icon: "🩺" },
];

interface NavBarProps {
  onLogout: () => void;
}

export default function NavBar({ onLogout }: NavBarProps) {
  return (
    <nav
      style={{ backgroundColor: "#FFD600" }}
      className="fixed bottom-0 left-0 right-0 z-50 flex justify-around items-center px-2 py-2 shadow-[0_-2px_12px_rgba(0,0,0,0.08)]"
    >
      {nav.map(({ to, label, icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          className={({ isActive }) =>
            `flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-xs font-semibold transition-all
             ${isActive
               ? "bg-white text-[#1A1A2E] shadow scale-105"
               : "text-[#1A1A2E]/70 hover:text-[#1A1A2E]"
             }`
          }
        >
          <span className="text-lg leading-none">{icon}</span>
          <span>{label}</span>
        </NavLink>
      ))}

      {/* Logout */}
      <button
        onClick={onLogout}
        className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-xs font-semibold text-[#1A1A2E]/60 hover:text-[#1A1A2E] transition-all"
        title="Sign out"
      >
        {/* Exit / logout SVG icon */}
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
        <span>Out</span>
      </button>
    </nav>
  );
}
