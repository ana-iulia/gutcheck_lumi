import { useState, useRef, useEffect } from "react";
import Mascot from "../components/Mascot";
import { mockChatHistory } from "../mock/data";

type Message = { role: "user" | "lumi"; text: string };

const MOCK_RESPONSES: Record<string, string> = {
  default:
    "That's a really important question. Based on the health research for women like you, fatigue combined with brain fog can sometimes signal iron deficiency anaemia or thyroid imbalance — both more common in South Asian and Black women. I'd encourage you to bring this pattern to your GP and ask specifically about a full blood count and thyroid function test. Remember, you deserve thorough answers. 🌸",
  fatigue:
    "Fatigue is one of the most under-investigated symptoms in women, especially South Asian and Black women. Research shows it's often dismissed as stress. Common causes worth checking: iron deficiency anaemia, vitamin D deficiency, hypothyroidism, and PCOS. Tracking the pattern (time of day, menstrual cycle correlation) can really help your GP take it seriously.",
  diabetes:
    "South Asian women have up to 6x higher risk of type 2 diabetes compared to white European women. Early symptoms can be subtle — increased thirst, fatigue, blurred vision. If you have a family history, please ask your GP for an HbA1c test. You're entitled to that screening.",
};

function getMockReply(question: string): string {
  const q = question.toLowerCase();
  if (q.includes("fatigue") || q.includes("tired")) return MOCK_RESPONSES.fatigue;
  if (q.includes("diabetes") || q.includes("blood sugar")) return MOCK_RESPONSES.diabetes;
  return MOCK_RESPONSES.default;
}

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>(mockChatHistory);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send() {
    const q = input.trim();
    if (!q || loading) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setLoading(true);

    // Simulate API delay with mock response
    await new Promise((r) => setTimeout(r, 900));
    const reply = getMockReply(q);
    setMessages((prev) => [...prev, { role: "lumi", text: reply }]);
    setLoading(false);
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-10rem)]">

      {/* Header */}
      <div className="flex items-center gap-3 pb-3 pt-2 border-b border-[#E5E7EB]">
        <Mascot mood="happy" size={44} />
        <div>
          <h1 className="text-lg font-extrabold text-[#1A1A2E]">Chat with Lumi</h1>
          <p className="text-xs text-[#6B7280]">Health awareness, not medical advice</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto py-3 flex flex-col gap-3">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            {m.role === "lumi" && (
              <Mascot mood="thinking" size={28} className="mr-2 mt-1 shrink-0" />
            )}
            <div
              className="max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed"
              style={{
                backgroundColor: m.role === "user" ? "#FFD600" : "#FFFFFF",
                border: m.role === "lumi" ? "1.5px solid #E5E7EB" : "none",
                color: "#1A1A2E",
                borderRadius: m.role === "user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
              }}
            >
              {m.text}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2">
            <Mascot mood="thinking" size={28} className="shrink-0" />
            <div
              className="rounded-2xl px-4 py-2.5 text-sm"
              style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}
            >
              <span className="animate-pulse text-[#6B7280]">Lumi is thinking…</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Disclaimer */}
      <p className="text-[10px] text-[#6B7280] text-center pb-1">
        Lumi raises awareness only. Always consult your GP. Call 999 in emergencies.
      </p>

      {/* Input */}
      <div
        className="flex items-end gap-2 p-2 rounded-2xl"
        style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #E5E7EB" }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Ask about your symptoms…"
          rows={1}
          className="flex-1 resize-none outline-none text-sm bg-transparent text-[#1A1A2E] placeholder-[#9CA3AF] leading-relaxed"
          style={{ maxHeight: "80px" }}
        />
        <button
          onClick={send}
          disabled={!input.trim() || loading}
          className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center font-bold text-[#1A1A2E] transition-opacity disabled:opacity-30"
          style={{ backgroundColor: "#FFD600" }}
        >
          ↑
        </button>
      </div>
    </div>
  );
}
