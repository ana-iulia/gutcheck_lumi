import { NavLink } from "react-router-dom";

const nav = [
  { to: "/",         label: "Home",     icon: "🏠" },
  { to: "/log",      label: "Log",      icon: "✍️" },
  { to: "/chat",     label: "Chat",     icon: "💬" },
  { to: "/trends",   label: "Trends",   icon: "📈" },
  { to: "/doctor",   label: "Doctor",   icon: "🩺" },
];

export default function NavBar() {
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
    </nav>
  );
}
