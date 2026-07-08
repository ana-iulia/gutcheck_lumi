import Mascot from "../components/Mascot";
import { mockSummary, mockHistory, mockStats } from "../mock/data";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function exportToPDF() {
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const historyRows = mockHistory.map((log, i) => `
    <tr style="background:${i % 2 === 0 ? "#FAFAFA" : "#FFFFFF"}">
      <td style="padding:8px 10px; font-size:12px; border-bottom:1px solid #E5E7EB; color:#6B7280">${formatDate(log.created_at)}</td>
      <td style="padding:8px 10px; font-size:12px; border-bottom:1px solid #E5E7EB">${log.symptoms.map(s => `<span style="background:#FFF8CC; border:1px solid #FFD600; border-radius:20px; padding:2px 8px; font-size:11px; margin-right:4px">${s}</span>`).join("")}</td>
      <td style="padding:8px 10px; font-size:12px; border-bottom:1px solid #E5E7EB; text-align:center">
        <span style="background:${["","#6BCB77","#A8E063","#FFD600","#FF9800","#FF6B6B"][log.severity]}; border-radius:20px; padding:2px 10px; font-size:11px; font-weight:600">${log.severity}/5</span>
      </td>
      <td style="padding:8px 10px; font-size:12px; border-bottom:1px solid #E5E7EB; color:#6B7280">${log.notes || "—"}</td>
    </tr>`).join("");

  const questionRows = mockSummary.questions.map((q, i) => `
    <tr>
      <td style="padding:10px 12px; vertical-align:top; width:28px">
        <span style="display:inline-flex; align-items:center; justify-content:center; width:22px; height:22px; background:#89CFF0; border-radius:50%; font-size:11px; font-weight:700; color:#1A1A2E">${i + 1}</span>
      </td>
      <td style="padding:10px 12px; font-size:13px; color:#1A1A2E; line-height:1.5">${q}</td>
    </tr>`).join("");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <title>Lumi — Doctor Summary</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #1A1A2E; background: #FFFFFF; }
    @page { margin: 20mm 18mm; size: A4; }
    @media print {
      .no-print { display: none !important; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
    .page { max-width: 750px; margin: 0 auto; padding: 24px; }

    /* Header */
    .header { display:flex; align-items:center; justify-content:space-between; padding-bottom:16px; border-bottom:3px solid #FFD600; margin-bottom:24px; }
    .logo { font-size:28px; font-weight:900; color:#1A1A2E; letter-spacing:-1px; }
    .logo span { color:#FFD600; }
    .meta { text-align:right; font-size:12px; color:#6B7280; line-height:1.6; }

    /* Section label */
    .section-label { font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:1.5px; color:#6B7280; margin-bottom:8px; }

    /* Summary box */
    .summary-box { background:#FFF8CC; border:1.5px solid #FFD600; border-radius:12px; padding:16px 20px; margin-bottom:24px; }
    .summary-box p { font-size:13px; line-height:1.7; color:#1A1A2E; }

    /* Stats row */
    .stats-row { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin-bottom:24px; }
    .stat-box { background:#D6EFFA; border:1.5px solid #89CFF0; border-radius:12px; padding:12px; text-align:center; }
    .stat-box .number { font-size:22px; font-weight:900; color:#1A1A2E; }
    .stat-box .label { font-size:10px; color:#6B7280; font-weight:600; text-transform:uppercase; margin-top:2px; }

    /* Symptoms table */
    .table-wrap { margin-bottom:28px; }
    table { width:100%; border-collapse:collapse; }
    th { background:#1A1A2E; color:#FFFFFF; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; padding:9px 10px; text-align:left; }

    /* Questions table */
    .questions-table { border:1.5px solid #D6EFFA; border-radius:12px; overflow:hidden; margin-bottom:24px; }
    .questions-table table { width:100%; }

    /* Advocacy */
    .advocacy { background:#D6EFFA; border:1.5px solid #89CFF0; border-radius:12px; padding:14px 18px; margin-bottom:24px; }
    .advocacy p { font-size:12px; color:#1A1A2E; line-height:1.6; }
    .advocacy strong { font-weight:700; }

    /* Footer */
    .footer { border-top:1px solid #E5E7EB; padding-top:12px; display:flex; justify-content:space-between; font-size:10px; color:#9CA3AF; }

    /* Print button */
    .print-btn { no-print; display:block; margin:24px auto 0; padding:12px 32px; background:#FFD600; border:none; border-radius:10px; font-size:14px; font-weight:700; color:#1A1A2E; cursor:pointer; }
  </style>
</head>
<body>
<div class="page">

  <!-- Header -->
  <div class="header">
    <div>
      <div class="logo">lu<span>m</span>i</div>
      <div style="font-size:11px; color:#6B7280; margin-top:2px">Health Companion — Appointment Summary</div>
    </div>
    <div class="meta">
      <div>Generated: ${today}</div>
      <div>Period: last ${mockSummary.period_weeks} weeks</div>
      <div style="color:#FF6B6B; font-weight:600; margin-top:4px">Not a medical document</div>
    </div>
  </div>

  <!-- Stats -->
  <div class="section-label">At a glance</div>
  <div class="stats-row">
    <div class="stat-box">
      <div class="number">${mockStats.total_logs}</div>
      <div class="label">Total logs</div>
    </div>
    <div class="stat-box">
      <div class="number">${mockStats.streak}</div>
      <div class="label">Day streak</div>
    </div>
    <div class="stat-box">
      <div class="number">${mockStats.level_name}</div>
      <div class="label">Level</div>
    </div>
  </div>

  <!-- Narrative summary -->
  <div class="section-label">Health narrative</div>
  <div class="summary-box">
    <p>${mockSummary.narrative}</p>
  </div>

  <!-- Symptom history table -->
  <div class="section-label">Detailed symptom log</div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Symptoms</th>
          <th style="text-align:center; width:70px">Severity</th>
          <th>Notes</th>
        </tr>
      </thead>
      <tbody>${historyRows}</tbody>
    </table>
  </div>

  <!-- GP questions -->
  <div class="section-label">Suggested questions for your GP</div>
  <div class="questions-table">
    <table><tbody>${questionRows}</tbody></table>
  </div>

  <!-- Advocacy -->
  <div class="advocacy">
    <p><strong>💬 You have the right to be heard.</strong> Research shows symptoms in South Asian and Black women are more often dismissed. If your concerns aren't addressed, ask: <em>"What tests would you recommend to rule out X?"</em> You deserve thorough, equitable care.</p>
  </div>

  <!-- Footer -->
  <div class="footer">
    <span>Generated by Lumi — lumi.health</span>
    <span>This document is for personal use only and is not a clinical record.</span>
  </div>

  <button class="no-print print-btn" onclick="window.print()">Save as PDF</button>
</div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 600);
}

export default function DoctorSummary() {
  function copyToClipboard() {
    const text = `APPOINTMENT SUMMARY (${mockSummary.period_weeks} weeks)\n\n${mockSummary.narrative}\n\nSuggested questions for your GP:\n${mockSummary.questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}`;
    navigator.clipboard.writeText(text).catch(() => null);
  }

  return (
    <div className="flex flex-col gap-5">

      {/* Header */}
      <div className="flex items-center gap-3 pt-2">
        <Mascot mood="encouraging" size={52} />
        <div>
          <h1 className="text-xl font-extrabold text-[#1A1A2E]">Doctor Summary</h1>
          <p className="text-xs text-[#6B7280]">Your {mockSummary.period_weeks}-week appointment prep</p>
        </div>
      </div>

      {/* GP note */}
      <div
        className="rounded-2xl p-4 shadow-sm"
        style={{ backgroundColor: "#FFF8CC", border: "1.5px solid #FFD600" }}
      >
        <p className="text-xs font-bold text-[#6B7280] uppercase tracking-wide mb-2">Health narrative</p>
        <p className="text-sm text-[#1A1A2E] leading-relaxed">{mockSummary.narrative}</p>
      </div>

      {/* Questions */}
      <section>
        <h2 className="text-sm font-bold text-[#1A1A2E] mb-2 uppercase tracking-wide">
          Suggested questions for your GP
        </h2>
        <div className="flex flex-col gap-2">
          {mockSummary.questions.map((q, i) => (
            <div
              key={i}
              className="flex items-start gap-3 rounded-xl px-3 py-2.5 shadow-sm"
              style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #D6EFFA" }}
            >
              <div
                className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold text-[#1A1A2E]"
                style={{ backgroundColor: "#89CFF0" }}
              >
                {i + 1}
              </div>
              <p className="text-sm text-[#1A1A2E] leading-snug">{q}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Advocacy tip */}
      <div
        className="rounded-2xl p-4 shadow-sm"
        style={{ backgroundColor: "#D6EFFA", border: "1.5px solid #89CFF0" }}
      >
        <p className="text-sm font-bold text-[#1A1A2E] mb-1">💬 You have the right to be heard</p>
        <p className="text-xs text-[#1A1A2E]/80 leading-relaxed">
          Research shows symptoms in South Asian and Black women are dismissed more often. If your concerns aren't addressed, ask: <em>"What tests would you recommend to rule out X?"</em> You deserve thorough care.
        </p>
      </div>

      {/* Action buttons */}
      <button
        onClick={copyToClipboard}
        className="w-full py-3 rounded-xl font-bold text-[#1A1A2E] transition-opacity hover:opacity-80"
        style={{ backgroundColor: "#FFD600" }}
      >
        📋 Copy summary to clipboard
      </button>

      <button
        onClick={exportToPDF}
        className="w-full py-3 rounded-xl font-bold transition-opacity hover:opacity-80"
        style={{ backgroundColor: "#FFFFFF", border: "1.5px solid #89CFF0", color: "#1A1A2E" }}
      >
        📄 Export to PDF
      </button>

    </div>
  );
}

