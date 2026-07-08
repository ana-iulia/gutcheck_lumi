import { useEffect, useState } from "react";
import Mascot from "../components/Mascot";
import { api, type SummaryResponse, type HistoryEntry, type StatsResponse } from "../api/client";
import { getUser } from "../hooks/useUser";
import { mockSummary, mockHistory, mockStats } from "../mock/data";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function buildPDF(
  summary: SummaryResponse,
  history: HistoryEntry[],
  stats: StatsResponse
) {
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const historyRows = history.map((log, i) => `
    <tr style="background:${i % 2 === 0 ? "#FAFAFA" : "#FFFFFF"}">
      <td style="padding:8px 10px;font-size:12px;border-bottom:1px solid #E5E7EB;color:#6B7280">${formatDate(log.created_at)}</td>
      <td style="padding:8px 10px;font-size:12px;border-bottom:1px solid #E5E7EB">${log.symptoms.map(s => `<span style="background:#FFF8CC;border:1px solid #FFD600;border-radius:20px;padding:2px 8px;font-size:11px;margin-right:4px">${s}</span>`).join("")}</td>
      <td style="padding:8px 10px;font-size:12px;border-bottom:1px solid #E5E7EB;text-align:center">
        <span style="background:${["","#6BCB77","#A8E063","#FFD600","#FF9800","#FF6B6B"][log.severity] ?? "#E5E7EB"};border-radius:20px;padding:2px 10px;font-size:11px;font-weight:600">${log.severity}/5</span>
      </td>
      <td style="padding:8px 10px;font-size:12px;border-bottom:1px solid #E5E7EB;color:#6B7280">${log.notes || "—"}</td>
    </tr>`).join("");

  const questionRows = summary.questions.map((q, i) => `
    <tr>
      <td style="padding:10px 12px;vertical-align:top;width:28px">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;background:#89CFF0;border-radius:50%;font-size:11px;font-weight:700;color:#1A1A2E">${i + 1}</span>
      </td>
      <td style="padding:10px 12px;font-size:13px;color:#1A1A2E;line-height:1.5">${q}</td>
    </tr>`).join("");

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>Lumi — Doctor Summary</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Helvetica Neue',Arial,sans-serif;color:#1A1A2E;background:#FFF}
  @page{margin:20mm 18mm;size:A4}
  @media print{.no-print{display:none!important}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  .page{max-width:750px;margin:0 auto;padding:24px}
  .header{display:flex;align-items:center;justify-content:space-between;padding-bottom:16px;border-bottom:3px solid #FFD600;margin-bottom:24px}
  .logo{font-size:28px;font-weight:900;color:#1A1A2E;letter-spacing:-1px}
  .logo span{color:#FFD600}
  .meta{text-align:right;font-size:12px;color:#6B7280;line-height:1.6}
  .section-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:#6B7280;margin-bottom:8px}
  .summary-box{background:#FFF8CC;border:1.5px solid #FFD600;border-radius:12px;padding:16px 20px;margin-bottom:24px}
  .summary-box p{font-size:13px;line-height:1.7;color:#1A1A2E}
  .stats-row{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:24px}
  .stat-box{background:#D6EFFA;border:1.5px solid #89CFF0;border-radius:12px;padding:12px;text-align:center}
  .stat-box .number{font-size:22px;font-weight:900;color:#1A1A2E}
  .stat-box .label{font-size:10px;color:#6B7280;font-weight:600;text-transform:uppercase;margin-top:2px}
  .table-wrap{margin-bottom:28px}
  table{width:100%;border-collapse:collapse}
  th{background:#1A1A2E;color:#FFF;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;padding:9px 10px;text-align:left}
  .questions-table{border:1.5px solid #D6EFFA;border-radius:12px;overflow:hidden;margin-bottom:24px}
  .advocacy{background:#D6EFFA;border:1.5px solid #89CFF0;border-radius:12px;padding:14px 18px;margin-bottom:24px}
  .advocacy p{font-size:12px;color:#1A1A2E;line-height:1.6}
  .footer{border-top:1px solid #E5E7EB;padding-top:12px;display:flex;justify-content:space-between;font-size:10px;color:#9CA3AF}
  .print-btn{display:block;margin:24px auto 0;padding:12px 32px;background:#FFD600;border:none;border-radius:10px;font-size:14px;font-weight:700;color:#1A1A2E;cursor:pointer}
</style></head>
<body><div class="page">
  <div class="header">
    <div><div class="logo">lu<span>m</span>i</div><div style="font-size:11px;color:#6B7280;margin-top:2px">Health Companion — Appointment Summary</div></div>
    <div class="meta"><div>Generated: ${today}</div><div>Period: last ${summary.period_weeks} weeks</div><div style="color:#FF6B6B;font-weight:600;margin-top:4px">Not a medical document</div></div>
  </div>
  <div class="section-label">At a glance</div>
  <div class="stats-row">
    <div class="stat-box"><div class="number">${stats.total_logs}</div><div class="label">Total logs</div></div>
    <div class="stat-box"><div class="number">${stats.streak}</div><div class="label">Day streak</div></div>
    <div class="stat-box"><div class="number">${stats.level_name}</div><div class="label">Level</div></div>
  </div>
  <div class="section-label">Health narrative</div>
  <div class="summary-box"><p>${summary.narrative}</p></div>
  <div class="section-label">Detailed symptom log</div>
  <div class="table-wrap"><table><thead><tr><th>Date</th><th>Symptoms</th><th style="text-align:center;width:70px">Severity</th><th>Notes</th></tr></thead><tbody>${historyRows}</tbody></table></div>
  <div class="section-label">Suggested questions for your GP</div>
  <div class="questions-table"><table><tbody>${questionRows}</tbody></table></div>
  <div class="advocacy"><p><strong>💬 You have the right to be heard.</strong> Research shows symptoms in South Asian and Black women are more often dismissed. If your concerns aren't addressed, ask: <em>"What tests would you recommend to rule out X?"</em> You deserve thorough, equitable care.</p></div>
  <div class="footer"><span>Generated by Lumi — lumi.health</span><span>This document is for personal use only and is not a clinical record.</span></div>
  <button class="no-print print-btn" onclick="window.print()">Save as PDF</button>
</div></body></html>`;
}

function Skeleton({ h = "h-4", w = "w-full" }: { h?: string; w?: string }) {
  return <div className={`${h} ${w} rounded-lg bg-gray-200 animate-pulse`} />;
}

export default function DoctorSummary() {
  const user   = getUser();
  const userId = user?.user_id ?? "demo-user-1";

  const [summary,   setSummary]   = useState<SummaryResponse | null>(null);
  const [history,   setHistory]   = useState<HistoryEntry[] | null>(null);
  const [stats,     setStats]     = useState<StatsResponse | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [usingMock, setUsingMock] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      if (import.meta.env.VITE_MOCK === 'true') {
        if (!cancelled) {
          setSummary(mockSummary);
          setHistory(mockHistory);
          setStats({ ...mockStats, user_id: userId });
          setLoading(false);
        }
        return;
      }
      try {
        const [s, h, st] = await Promise.all([
          api.summary(userId),
          api.history(userId),
          api.stats(userId),
        ]);
        if (!cancelled) { setSummary(s); setHistory(h); setStats(st); }
      } catch {
        if (!cancelled) {
          setSummary(mockSummary);
          setHistory(mockHistory);
          setStats({ ...mockStats, user_id: userId });
          setUsingMock(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [userId]);

  function exportToPDF() {
    if (!summary || !history || !stats) return;
    const html = buildPDF(summary, history, stats);
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 600);
  }

  function copyToClipboard() {
    if (!summary) return;
    const text = `APPOINTMENT SUMMARY (${summary.period_weeks} weeks)\n\n${summary.narrative}\n\nSuggested questions for your GP:\n${summary.questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}`;
    navigator.clipboard.writeText(text).catch(() => null);
  }

  return (
    <div className="flex flex-col gap-5">

      <div className="flex items-center gap-3 pt-2">
        <Mascot mood="encouraging" size={52} />
        <div>
          <h1 className="text-xl font-extrabold text-[#1A1A2E]">Doctor Summary</h1>
          <p className="text-xs text-[#6B7280]">
            {summary ? `Your ${summary.period_weeks}-week appointment prep` : "Loading your summary…"}
          </p>
        </div>
      </div>

      {usingMock && import.meta.env.VITE_MOCK !== 'true' && (
        <div className="rounded-xl px-3 py-2 text-xs text-center"
          style={{ backgroundColor: "#FEF3C7", border: "1px solid #F59E0B", color: "#92400E" }}>
          Backend offline — showing demo data.
        </div>
      )}

      {/* Narrative */}
      {loading ? <div className="rounded-2xl p-4" style={{ backgroundColor: "#FFF8CC" }}><Skeleton h="h-24" /></div> : (
        <div className="rounded-2xl p-4 shadow-sm" style={{ backgroundColor: "#FFF8CC", border: "1.5px solid #FFD600" }}>
          <p className="text-xs font-bold text-[#6B7280] uppercase tracking-wide mb-2">Health narrative</p>
          <p className="text-sm text-[#1A1A2E] leading-relaxed">{summary?.narrative}</p>
        </div>
      )}

      {/* Questions */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">
          Suggested questions for your GP
        </h2>
        {loading ? <Skeleton h="h-32" /> : (
          <div className="flex flex-col gap-2">
            {(summary?.questions ?? []).map((q, i) => (
              <div key={i} className="flex items-start gap-3 rounded-xl px-3 py-2.5 shadow-sm"
                style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #D6EFFA" }}>
                <div className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold text-[#1A1A2E]"
                  style={{ backgroundColor: "#89CFF0" }}>{i + 1}</div>
                <p className="text-sm text-[#1A1A2E] leading-snug">{q}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Advocacy */}
      <div className="rounded-2xl p-4 shadow-sm" style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}>
        <p className="text-sm font-bold text-[#1A1A2E] mb-1">You have the right to be heard</p>
        <p className="text-xs text-[#1A1A2E]/80 leading-relaxed">
          Research shows symptoms in South Asian and Black women are dismissed more often. If your concerns aren't addressed, ask: <em>"What tests would you recommend to rule out X?"</em> You deserve thorough care.
        </p>
      </div>

      <button onClick={copyToClipboard} disabled={loading}
        className="w-full py-3 rounded-xl font-bold text-[#1A1A2E] hover:opacity-80 disabled:opacity-40"
        style={{ backgroundColor: "#FFD600" }}>
        Copy summary to clipboard
      </button>

      <button onClick={exportToPDF} disabled={loading}
        className="w-full py-3 rounded-xl font-bold hover:opacity-80 disabled:opacity-40"
        style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #89CFF0", color: "#1A1A2E" }}>
        Export to PDF
      </button>
    </div>
  );
}

