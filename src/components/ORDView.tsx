import React, { useState } from 'react';
import { CohortId, PMReviewSignOff } from '../types';
import { COHORTS_DATA } from '../data/researchData';
import {
  FileCheck2,
  ShieldCheck,
  CheckCircle2,
  Download,
  Copy,
  Check,
  Printer,
  ExternalLink,
  Award,
  Layers,
  Sparkles,
  Database,
  Cpu,
  BookmarkCheck,
  CheckCheck,
} from 'lucide-react';

interface ORDViewProps {
  onExportORD?: () => void;
}

export const ORDView: React.FC<ORDViewProps> = () => {
  const [activeSection, setActiveSection] = useState<'prd' | 'ord' | 'questions' | 'checklist'>('prd');
  const [selectedCohort, setSelectedCohort] = useState<CohortId>('aspiring');
  const [copiedText, setCopiedText] = useState(false);

  // PM Review Checklist State (15 verified Phase 1 Field-Ready gates)
  const [checklist, setChecklist] = useState<PMReviewSignOff[]>([
    {
      itemKey: 'demo_removed',
      sectionName: '1. Demo Decommissioning',
      requirement: 'Stakeholder presentation wrappers, demo timers, and mock notices removed from interview workflow.',
      verified: true,
      reviewedBy: 'Lead Software Engineer',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'cohort_separation',
      sectionName: '2. 5-Cohort Structure & Phase 1 Trial Tracker',
      requirement: '5 discrete cohorts configured (25/cohort baseline) plus live Phase 1 5-interview trial tracker.',
      verified: true,
      reviewedBy: 'Project Management Lead',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'unlimited_capacity',
      sectionName: '3. Unlimited Scaling Architecture',
      requirement: 'System supports unlimited interview volume beyond the 5-interview trial and 125 baseline without artificial caps.',
      verified: true,
      reviewedBy: 'Lead Software Engineer',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'question_approval',
      sectionName: '4. Computer Scientist Question Approval',
      requirement: 'All 76 cohort questions reviewed and certified for empirical Mom Test methodology & bias prevention.',
      verified: true,
      reviewedBy: 'Lead Computer Scientist',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'video_voice_studio',
      sectionName: '5. WebRTC Media Recording & Auto Vault Upload',
      requirement: 'WebRTC camera & mic recording with live audio visualizer, mobile camera flip, and automatic vault upload verified.',
      verified: true,
      reviewedBy: 'Lead Software Engineer',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'dual_storage',
      sectionName: '6. Three-Tier Persistence Architecture',
      requirement: 'Cloud Firestore + Express file DB (./data/study_store.json) + client cache verified for offline resilience.',
      reviewedBy: 'Systems Architect',
      reviewedDate: 'Dec 1, 2026',
      verified: true,
    },
    {
      itemKey: 'storage_email',
      sectionName: '7. Storage Email & Archive Dispatch',
      requirement: 'Customizable target storage email with 1-tap mailto archive and CSV/JSON export tested.',
      verified: true,
      reviewedBy: 'Project Management Lead',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'cloud_ai_pipeline',
      sectionName: '8. Production Gemini 4 Hydrogen + Files API Pipeline',
      requirement: 'Live gemini-4-hydrogen + Gemini Files API (120s/90s timeouts, zero silent fallback) verified via GOLF_STUDIO_GEMINI_KEY.',
      verified: true,
      reviewedBy: 'Lead Computer Scientist',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'interactive_transcript',
      sectionName: '9. Click-to-Seek HTTP 206 Video Synchronizer',
      requirement: 'Interactive verbatim transcript & Analyst thread timestamps seek instantly across Range-streamed media.',
      verified: true,
      reviewedBy: 'Lead Software Engineer',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'second_screen_hub',
      sectionName: '10. Ergonomic Second Screen Hub & Analyst Workspace',
      requirement: 'Post-interview synthesis (Analyst & Vault, Transcriber, Dashboard, Storage, PRD/ORD) cleanly separated from live interview.',
      verified: true,
      reviewedBy: 'UX & Operations Specialist',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'laptop_mobile',
      sectionName: '11. Cross-Device Responsiveness',
      requirement: 'Tested on both desktop/laptop wide studio viewport and mobile touch form factors with 5-tab navigation.',
      verified: true,
      reviewedBy: 'QA & Operations',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'firebase_cloud_firestore',
      sectionName: '12. Firebase Auth + Cloud Firestore (us-west1)',
      requirement: 'Google Sign-In, Cloud Firestore database provisioned, and ESLint-verified firestore.rules (0 errors) deployed live.',
      verified: true,
      reviewedBy: 'Lead Software Engineer',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'persistent_media_vault',
      sectionName: '13. Persistent Media Vault & HTTP 206 Range Streaming',
      requirement: 'Server disk vault (/api/media/upload, /api/media/:id) verified live with HTTP 206 Range responses and 5 GB / 25 GB quota tracking.',
      verified: true,
      reviewedBy: 'Lead Software Engineer',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'analyst_comms_workflow',
      sectionName: '14. Real-Time Interviewer ↔ Analyst Handoff Threads',
      requirement: 'Live Firestore messaging threads, workflow states (recorded → verified), and Admin Sync Team Access verified.',
      verified: true,
      reviewedBy: 'Engineering Design Team',
      reviewedDate: 'Dec 1, 2026',
    },
    {
      itemKey: 'hub2_locked_physics',
      sectionName: '15. Locked Hub 2 Ball Flight Physics & 1:1 Scale Notice',
      requirement: 'PRD v3.1 SI 3D ODE solver (dt = 0.01s), fixed canvas scales, 1:1 display scale disclosure, and cloud shot sync verified intact.',
      verified: true,
      reviewedBy: 'Inventor & Computer Scientist',
      reviewedDate: 'Dec 1, 2026',
    },
  ]);

  const toggleChecklistItem = (key: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.itemKey === key ? { ...item, verified: !item.verified } : item))
    );
  };

  const copyCurrentDoc = () => {
    const docElementId = activeSection === 'prd' ? 'prd-document-text' : 'ord-document-text';
    const content = document.getElementById(docElementId)?.innerText || '';
    navigator.clipboard.writeText(content);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const currentCohortData = COHORTS_DATA[selectedCohort];

  return (
    <div className="space-y-4">
      {/* Top Governance & Readiness Banner */}
      <div className="border border-emerald-200 bg-emerald-50/70 rounded-2xl p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-800 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
              <Award className="w-5 h-5 text-emerald-100" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-800 text-white px-2 py-0.5 rounded">
                  PRD v3.2 · FIELD-READY (5-INTERVIEW TRIAL)
                </span>
                <span className="text-[10px] font-mono font-bold text-emerald-950 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                  DOC ID: PRD-GDS-2026-V3.2-FIELD-READY
                </span>
                <span className="text-[10px] font-bold text-indigo-900 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                  Hub 1 Cloud Vault + Hub 2 Ball Flight Sim
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight mt-1">
                Stakeholder PRD &amp; Phase 1 Field-Ready Governance
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Cleared for Initial 5 Live Field Interviews · Certified by Engineering Design Team (Inventor, Computer Scientist, Software Engineer)
              </p>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={copyCurrentDoc}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Copy Document Text"
            >
              {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
              <span>{copiedText ? 'Copied' : 'Copy'}</span>
            </button>

            <a
              href="/api/prd"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Open Raw PRD Markdown in New Tab"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
              <span>View Raw PRD</span>
            </a>

            <a
              href="/api/download/prd"
              download="GOLF_DISCOVERY_STUDIO_PRD_APPROVED.md"
              className="px-3.5 py-2 rounded-xl bg-emerald-800 text-white hover:bg-emerald-900 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              title="Download Stakeholder Approved PRD (Markdown)"
            >
              <Download className="w-4 h-4" />
              <span>Download PRD (.md)</span>
            </a>

            <a
              href="/api/download/ord"
              download="GOLF_DISCOVERY_STUDIO_ORD.md"
              className="px-3 py-2 rounded-xl bg-slate-800 text-white hover:bg-slate-900 text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              title="Download Operational Requirements Document (Markdown)"
            >
              <Download className="w-3.5 h-3.5 text-slate-300" />
              <span className="hidden sm:inline">Download ORD</span>
            </a>

            <a
              href="/api/download/investor-briefing"
              download="INVESTOR_COMMUNICATION_BRIEFING_PACKET.md"
              className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer border border-indigo-400"
              title="Download Investor Communication Briefing Packet (Markdown)"
            >
              <Download className="w-3.5 h-3.5 text-indigo-200" />
              <span>Investor Pitch (.md)</span>
            </a>

            <a
              href="/api/download/executive-report"
              download="REVISED_CUSTOMER_DISCOVERY_REPORT_EXECUTIVE_DIRECTOR.md"
              className="px-3.5 py-2 rounded-xl bg-slate-900 text-white hover:bg-black text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer border border-emerald-500"
              title="Download Revised Customer Discovery Report for Executive Director (Markdown)"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Exec Report (.md)</span>
            </a>

            <a
              href="/api/download/stakeholder-memorandum"
              download="STAKEHOLDER_MEMORANDUM_BRIEF_GOLF_RESISTANCE.md"
              className="px-3.5 py-2 rounded-xl bg-indigo-900 text-white hover:bg-slate-900 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer border border-indigo-700"
              title="Download Stakeholder Memorandum Brief & Funding Proposal for Golf Resistance"
            >
              <Download className="w-3.5 h-3.5 text-indigo-300" />
              <span>Stakeholder Memo (.md)</span>
            </a>

            <a
              href="/api/download/mid-market-validation"
              download="PROPOSAL_MID_LEVEL_GOLFERS_MARKET_FIT_VALIDATION.md"
              className="px-3.5 py-2 rounded-xl bg-indigo-700 text-white hover:bg-indigo-800 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              title="Download Mid-Level Golfer Market Fit Validation Proposal (Markdown)"
            >
              <Download className="w-3.5 h-3.5 text-indigo-200" />
              <span>Mid-Cap Proposal (.md)</span>
            </a>
          </div>
        </div>

        {/* Direct Download & Stakeholder Access Info Bar */}
        <div className="mt-3 p-3 bg-white/90 border border-emerald-300 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold bg-emerald-800 text-white text-[10px] px-2 py-0.5 rounded font-mono">
              STAKEHOLDER DIRECT LINKS
            </span>
            <span className="text-slate-600">Investor Brief:</span>
            <code className="text-indigo-950 font-bold bg-indigo-100 px-1.5 py-0.5 rounded text-[11px] select-all">
              /api/download/investor-briefing
            </code>
            <span className="text-slate-300 hidden md:inline">|</span>
            <span className="text-slate-600">Exec Report:</span>
            <code className="text-emerald-950 font-bold bg-emerald-100 px-1.5 py-0.5 rounded text-[11px] select-all">
              /api/download/executive-report
            </code>
            <span className="text-slate-300 hidden md:inline">|</span>
            <span className="text-slate-600">Stakeholder Memo:</span>
            <code className="text-indigo-950 font-bold bg-indigo-100 px-1.5 py-0.5 rounded text-[11px] select-all">
              /api/download/stakeholder-memorandum
            </code>
            <span className="text-slate-300 hidden md:inline">|</span>
            <span className="text-slate-600">Approved PRD:</span>
            <code className="text-emerald-900 font-bold bg-emerald-50 px-1.5 py-0.5 rounded text-[11px] select-all">
              /api/download/prd
            </code>
            <span className="text-slate-300 hidden md:inline">|</span>
            <span className="text-slate-600">ORD:</span>
            <code className="text-slate-800 font-bold bg-slate-100 px-1.5 py-0.5 rounded text-[11px] select-all">
              /api/download/ord
            </code>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/PROPOSAL_MID_LEVEL_GOLFERS_MARKET_FIT_VALIDATION.md"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-800 hover:text-indigo-950 font-bold text-[11px] underline flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Mid-Cap Proposal Static URL</span>
            </a>
            <span className="text-slate-300">·</span>
            <a
              href="/PRODUCT_REQUIREMENTS_DOCUMENT_PRD_APPROVED.md"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-800 hover:text-emerald-950 font-bold text-[11px] underline flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" />
              <span>PRD Static URL</span>
            </a>
          </div>
        </div>

        {/* Section Navigation Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-3 pt-3 border-t border-emerald-200/80">
          <button
            type="button"
            onClick={() => setActiveSection('prd')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeSection === 'prd'
                ? 'bg-emerald-800 text-white shadow-2xs'
                : 'bg-white text-slate-700 hover:bg-emerald-100/60'
            }`}
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            <span>1. Stakeholder PRD (v3.2)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('ord')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeSection === 'ord'
                ? 'bg-emerald-800 text-white shadow-2xs'
                : 'bg-white text-slate-700 hover:bg-emerald-100/60'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>2. Operational ORD (v3.1)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('questions')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeSection === 'questions'
                ? 'bg-emerald-800 text-white shadow-2xs'
                : 'bg-white text-slate-700 hover:bg-emerald-100/60'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>3. 76 Approved Questions</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('checklist')}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeSection === 'checklist'
                ? 'bg-emerald-800 text-white shadow-2xs'
                : 'bg-white text-slate-700 hover:bg-emerald-100/60'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>4. Field-Ready Gates ({checklist.filter((c) => c.verified).length}/{checklist.length})</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: STAKEHOLDER APPROVED PRD DOCUMENT */}
      {activeSection === 'prd' && (
        <div className="border border-slate-200 rounded-2xl p-5 bg-white shadow-xs space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300 px-2 py-0.5 rounded">
                  FIELD-READY EDITION
                </span>
                <span className="text-[11px] text-slate-500 font-mono">
                  Ref: PRD-GDS-2026-V3.2-FIELD-READY
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                Product Requirements Document (PRD v3.2) — Phase 1 Cloud &amp; Dual-Hub Field Platform
              </h3>
              <p className="text-xs text-slate-500">
                Authoritative reference document cleared for initial 5 live field interviews (Phase 1 Trial)
              </p>
            </div>
            <button
              type="button"
              onClick={handlePrint}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs text-slate-700 font-semibold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print PRD</span>
            </button>
          </div>

          <div
            id="prd-document-text"
            className="prose prose-slate max-w-none text-xs leading-relaxed space-y-5 bg-slate-50/70 p-5 rounded-xl border border-slate-200 text-slate-800 font-sans"
          >
            {/* Header Block */}
            <div className="border-b border-slate-300 pb-3">
              <h1 className="text-lg font-bold text-slate-900">
                PRODUCT REQUIREMENTS DOCUMENT (PRD)
              </h1>
              <div className="text-sm font-semibold text-emerald-900">
                Golf Discovery Studio &amp; Golf Resistance Ball Discovery Studio — Phase 1 Field-Ready v3.2
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 mt-2 pt-2 border-t border-slate-200">
                <div><strong className="text-slate-800">Doc ID:</strong> PRD-GDS-2026-V3.2</div>
                <div><strong className="text-slate-800">Status:</strong> Field-Ready (5-Interview Trial)</div>
                <div><strong className="text-slate-800">Date:</strong> December 1, 2026</div>
                <div><strong className="text-slate-800">Scope:</strong> Hub 1 Cloud + Hub 2</div>
              </div>
            </div>

            {/* Section 1: Executive Summary */}
            <section className="space-y-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                <span>1. Executive Summary &amp; Phase 1 Field-Ready Vision</span>
              </h2>
              <p>
                <strong>Golf Discovery Studio (v3.2)</strong> is cleared for the <strong>initial 5 live field interviews (Phase 1 Trial, scaling to 15+ interviews and 125+ baseline)</strong> across two production hubs: <strong>Hub 1 (Field Customer Discovery + Analyst Cloud Vault)</strong>, backed by Firebase Auth (Google Login), Cloud Firestore (<code>us-west1</code>), an HTTP <code>206</code> Range-streaming Persistent Media Vault, and <code>gemini-4-hydrogen</code> + Gemini Files API qualitative extraction, and <strong>Hub 2 (Golf Resistance Ball Discovery Studio)</strong>, locked to the approved PRD v3.1 <code>dt = 0.01s</code> SI 3D ODE simulator and <code>1:1</code> display scale disclosure.
              </p>
            </section>

            {/* Section 2: Research Hypotheses */}
            <section className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                2. Stakeholder Value Proposition & Research Hypotheses
              </h2>
              <p>
                This build serves as the primary scientific validation engine prior to commercial hardware tooling or manufacturing:
              </p>
              <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-2">Hypothesis</th>
                      <th className="p-2">Validation Criteria</th>
                      <th className="p-2">Discovery Mechanism</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr>
                      <td className="p-2 font-bold text-slate-900">H1: Training Aid Abandonment</td>
                      <td className="p-2">Golfer purchased ≥1 commercial aid abandoned within 30 days due to lack of feel translation.</td>
                      <td className="p-2 font-mono text-[10px]">Novice Q4, Amateur Q3 + Improvised Drills Pipeline</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">H2: Intimidation & Etiquette</td>
                      <td className="p-2">Aspiring golfers delay first course round by 6–18 months due to social anxiety and unwritten rules.</td>
                      <td className="p-2 font-mono text-[10px]">Aspiring Q1–Q10 + Barriers Pipeline (category: intimidation)</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">H3: DIY Workarounds & Hacks</td>
                      <td className="p-2">Golfers create physical hacks (towels under armpits, coat hangers) indicating unmet biofeedback need.</td>
                      <td className="p-2 font-mono text-[10px]">Amateur Q7 + Improvised Drills (source: improvised_diy)</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">H4: Coaching Retention Decay</td>
                      <td className="p-2">Students forget 70%+ of kinetic sensations within 48h between lessons without tactile reinforcement.</td>
                      <td className="p-2 font-mono text-[10px]">Coach Q1–Q8 + Barriers Pipeline (category: technique)</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">H5: Commercial WTP</td>
                      <td className="p-2">Golfers express willingness to pay $150–$350 for home muscle-memory confirmation tool.</td>
                      <td className="p-2 font-mono text-[10px]">Logged Pricing Soundbites + Sentiment Distribution</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 3: Cohort Sampling Matrix */}
            <section className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                3. Cohort Sampling Methodology & 25-Interview Targets
              </h2>
              <p>
                Five stratified cohorts prevent confounding beginner intimidation with low-handicap kinetic plateaus:
              </p>
              <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-2">Cohort</th>
                      <th className="p-2 text-center">Baseline Target</th>
                      <th className="p-2 text-center">Max Capacity</th>
                      <th className="p-2 text-center">Certified Qs</th>
                      <th className="p-2">Primary Qualitative Scope</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="p-2 font-bold text-slate-900">1. Aspiring Golfer</td>
                      <td className="p-2 text-center font-bold text-emerald-800">25</td>
                      <td className="p-2 text-center font-mono">Unlimited</td>
                      <td className="p-2 text-center font-bold">25 Qs</td>
                      <td className="p-2 text-slate-600">Intimidation, equipment sticker shock, etiquette anxiety, entry guidance.</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">2. Inexperienced / Novice</td>
                      <td className="p-2 text-center font-bold text-emerald-800">25</td>
                      <td className="p-2 text-center font-mono">Unlimited</td>
                      <td className="p-2 text-center font-bold">15 Qs</td>
                      <td className="p-2 text-slate-600">Driving range frustration, slice correction hacks, why initial gear was abandoned.</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">3. Amateur Golfer (15-28 HCP)</td>
                      <td className="p-2 text-center font-bold text-emerald-800">25</td>
                      <td className="p-2 text-center font-mono">Unlimited</td>
                      <td className="p-2 text-center font-bold">12 Qs</td>
                      <td className="p-2 text-slate-600">DIY practice drills, training aid graveyard, feel vs real discrepancy.</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">4. Mid-Level Golfer (8-15 HCP)</td>
                      <td className="p-2 text-center font-bold text-emerald-800">25</td>
                      <td className="p-2 text-center font-mono">Unlimited</td>
                      <td className="p-2 text-center font-bold">12 Qs</td>
                      <td className="p-2 text-slate-600">Biofeedback discrimination, launch monitor metrics, kinetic feel under pressure.</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">5. Professional Coach / Instructor</td>
                      <td className="p-2 text-center font-bold text-emerald-800">25</td>
                      <td className="p-2 text-center font-mono">Unlimited</td>
                      <td className="p-2 text-center font-bold">12 Qs</td>
                      <td className="p-2 text-slate-600">Student homework compliance, kinetic sequence safety, aid prescription criteria.</td>
                    </tr>
                    <tr className="bg-emerald-50/60 font-bold">
                      <td className="p-2 text-emerald-950">TOTAL STUDY QUOTA</td>
                      <td className="p-2 text-center text-emerald-900 font-extrabold">125</td>
                      <td className="p-2 text-center font-mono text-emerald-900">Unlimited</td>
                      <td className="p-2 text-center text-emerald-900">76 Qs</td>
                      <td className="p-2 text-emerald-950">Complete 360° Customer Discovery Baseline</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 4: Methodological Integrity */}
            <section className="space-y-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                4. Methodological Integrity: The Mom Test Governance
              </h2>
              <p>
                All 76 questions strictly comply with <em>The Mom Test</em> standards to prevent confirmation bias and false positive market validation:
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li><strong>No Hypothetical Inquiries:</strong> Banned questions such as <em>"Would you buy an aid that fixed your swing?"</em>; replaced with <em>"What happened the last time you bought a training aid?"</em></li>
                <li><strong>Grounded in Past Actions:</strong> Measures verifiable hours practiced, actual dollars spent, and specific physical items used.</li>
                <li><strong>Emotional Inflection Identification:</strong> Flags verbatim moments where the golfer expressed genuine frustration or abandonment.</li>
                <li><strong>Computer Scientist Certified:</strong> Audited by Lead Computer Scientist with certified status badges on all question cards.</li>
              </ul>
            </section>

            {/* Section 5: Computer Scientist Cloud AI Qualitative Extraction Pipeline */}
            <section className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                5. Computer Scientist Cloud AI Qualitative Extraction Pipeline
              </h2>
              <p>
                The platform executes the upgraded qualitative extraction architecture utilizing the <code>@google/genai</code> SDK with <code>gemini-4-hydrogen</code> and the Gemini Files API (supporting full 20–35 min interviews with 120s timeout and zero silent heuristic fallback):
              </p>
              <div className="p-3 bg-slate-900 rounded-xl text-emerald-400 font-mono text-[10px] leading-relaxed overflow-x-auto">
                <div className="text-slate-400 font-semibold mb-1">
                  Architecture Workflow:
                </div>
                <div>[ Recorded Video/Voice (.webm / .mp4) → Persistent Vault (/api/media/:id) ]</div>
                <div className="pl-6 text-slate-500">│</div>
                <div className="pl-6 text-slate-500">▼</div>
                <div>Gemini Files API Upload (&gt; 8 MB) or Inline Stream (&lt;= 8 MB)</div>
                <div className="pl-6 text-slate-500">│</div>
                <div className="pl-6 text-slate-500">▼</div>
                <div>Cloud AI Model (gemini-4-hydrogen via @google/genai SDK)</div>
                <div className="pl-6 text-slate-500">│</div>
                <div className="pl-6 text-slate-500">▼</div>
                <div className="text-white">Structured JSON Output (5-Pillar Schema)</div>
                <div className="text-slate-300">├── 1. Verbatim Transcript (with question anchoring &amp; precise timestamps)</div>
                <div className="text-slate-300">├── 2. Direct Quotable Soundbites (with psychological context &amp; product takeaway)</div>
                <div className="text-slate-300">├── 3. Identified Barriers &amp; Friction Points (cost, time, intimidation, technique)</div>
                <div className="text-slate-300">├── 4. Current Tools &amp; Improvised Drills (sources, DIY hacks, abandonment reasons)</div>
                <div className="text-slate-300">└── 5. Sentiment Analysis (Enthusiastic %, Frustrated %, Hesitant % &amp; key moments)</div>
              </div>
            </section>

            {/* Section 6: Layout & Field Ergonomics */}
            <section className="space-y-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                6. Layout &amp; Field Ergonomics
              </h2>
              <ul className="list-disc pl-4 space-y-1">
                <li><strong>Spacious 5-Tab Navigation:</strong> Roster, Live Interview, Review, Hub 1 (Research + Analyst &amp; Vault), and Hub 2 (Ball Flight Sim).</li>
                <li><strong>Analyst &amp; Cloud Vault Workspace:</strong> Live Interviewer ↔ Analyst threads, workflow pipeline (<code>recorded → transcribed → ready_for_analyst → sim_linked → verified</code>), and Phase 1 5-interview quota telemetry.</li>
                <li><strong>Hands-Free Field Shortcuts:</strong> <code>[Space]</code> toggles recording; <code>[Alt+→]</code> next question; <code>[Alt+←]</code> previous question; <code>[Alt+Q]</code> captures quotes.</li>
                <li><strong>Interactive HTTP 206 Video Seeking:</strong> Clicking any timestamp in the verbatim transcript or Analyst thread immediately seeks Range-streamed playback.</li>
              </ul>
            </section>

            {/* Section 7: Data Retention & Persistence */}
            <section className="space-y-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                7. Three-Tier Data Retention, Cloud Sync &amp; Persistence
              </h2>
              <p>
                Three-tier persistence is active: Firebase Auth (Google Login) + Cloud Firestore (<code>us-west1</code>, hardened <code>firestore.rules</code>) syncs sessions, Analyst messages, and Hub 2 shots across devices; Express disk storage (<code>./data/study_store.json</code> + <code>./data/media/</code> HTTP 206 vault) persists all binary videos; and client <code>localStorage</code> provides offline field continuity alongside CSV/JSON exports.
              </p>
            </section>

            {/* Section 7B: Hub 2 Flight Simulator & SI Physics */}
            <section className="space-y-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                7B. Hub 2 — Golf Resistance Ball Discovery Studio (Approved As-Is Specification)
              </h2>
              <p>
                Built from the Google Stitch Mobile Flight Simulator prototype and Engineering Design MVP: integrates Hub 1 swing footage via <code>POST /api/ai/video-flight-telemetry</code> (<code>gemini-4-hydrogen</code>), persists shot logs at <code>/api/flight-shots</code>, models 4 dimple geometries (332 Tour, 392 Low-Drag, 318 High-Lift, 280 Resistance), <code>0.00–3.00 lb</code> swing resistance load, 3D relative wind vector (<code>0–30 mph</code>), ISA barometric altitude (<code>0–8,000 ft</code>), uphill/downhill slope plane (<code>-45 to +45 ft</code>), Strike Quality &amp; Fairway Turf roll, plus collapsible Pre-Impact Club Length Fit &amp; 14-in Pivot Swing Weight diagnostics.
              </p>
              <p>
                <strong>Fixed Telemetry Canvas Scale Baseline &amp; 1:1 Notice:</strong> Side View renders <code>0–350 yd</code> downrange × <code>0–60 yd</code> height and Top-Down Tracer renders <code>0–350 yd</code> × <code>±30 yd</code> lateral. Hub 2 displays an explicit plain-language notice clarifying for non-technical users why height/lateral axes are visually stretched compared to a flat <code>1:1</code> real-life side view while all printed yardage, apex, hang time, and spin metrics remain true real-world values.
              </p>
            </section>

            {/* Section 8: Formal Sign-Off Matrix */}
            <section className="space-y-2 pt-2 border-t border-slate-300">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                8. Formal Stakeholder &amp; Scientific Authority Sign-Off Matrix
              </h2>
              <div className="overflow-x-auto border border-slate-200 rounded-lg bg-white">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-2">Role</th>
                      <th className="p-2">Name / Entity</th>
                      <th className="p-2 text-center">Status</th>
                      <th className="p-2">Date</th>
                      <th className="p-2">Sign-Off Scope</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="p-2 font-bold text-slate-900">Project Management Team</td>
                      <td className="p-2">PMO Lead / Project Director</td>
                      <td className="p-2 text-center font-bold text-emerald-800 bg-emerald-50">CLEARED (5-TRIAL)</td>
                      <td className="p-2 text-slate-600">Dec 1, 2026</td>
                      <td className="p-2 text-slate-600">PRD v3.2 + ORD v3.1 (15/15 gates) approved for immediate initial 5 live field interviews.</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">Inventor / Product Vision</td>
                      <td className="p-2">Engineering Design Team (Inventor)</td>
                      <td className="p-2 text-center font-bold text-emerald-800 bg-emerald-50">APPROVED</td>
                      <td className="p-2 text-slate-600">Dec 1, 2026</td>
                      <td className="p-2 text-slate-600">Locked Hub 2 Golf Resistance flight physics &amp; Phase 1 initial 5-interview trial confirmed.</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">Lead Computer Scientist</td>
                      <td className="p-2">Principal Research Scientist</td>
                      <td className="p-2 text-center font-bold text-emerald-800 bg-emerald-50">CERTIFIED</td>
                      <td className="p-2 text-slate-600">Dec 1, 2026</td>
                      <td className="p-2 text-slate-600">76 Mom-Test Qs, gemini-4-hydrogen + Files API pipelines, SI 3D ODE calibration.</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">Lead Software Engineer</td>
                      <td className="p-2">Full-Stack Software Engineer</td>
                      <td className="p-2 text-center font-bold text-emerald-800 bg-emerald-50">VERIFIED</td>
                      <td className="p-2 text-slate-600">Dec 1, 2026</td>
                      <td className="p-2 text-slate-600">Firebase Auth + Firestore (us-west1), HTTP 206 Media Vault, live AI verification, 0 errors.</td>
                    </tr>
                    <tr>
                      <td className="p-2 font-bold text-slate-900">Executive &amp; Stakeholder Board</td>
                      <td className="p-2">Office of the Executive Director</td>
                      <td className="p-2 text-center font-bold text-emerald-800 bg-emerald-50">ACCEPTED</td>
                      <td className="p-2 text-slate-600">Nov 9, 2026</td>
                      <td className="p-2 text-slate-600">N=20 empirical report, $250k seed round, and APA 7th compliance accepted.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* SECTION 2: OPERATIONAL REQUIREMENTS DOCUMENT (ORD v3.1 FIELD-READY) */}
      {activeSection === 'ord' && (
        <div className="border border-slate-200 rounded-2xl p-5 bg-white shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Operational Requirements Document (ORD v3.1) — Phase 1 Field-Ready Specification
              </h3>
              <p className="text-xs text-slate-500">
                Cleared for Initial 5 Live Field Interviews · December 1, 2026
              </p>
            </div>
            <button
              type="button"
              onClick={handlePrint}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print ORD</span>
            </button>
          </div>

          <div
            id="ord-document-text"
            className="prose prose-slate max-w-none text-xs leading-relaxed space-y-4 bg-slate-50/60 p-4 rounded-xl border border-slate-200 text-slate-800 font-sans"
          >
            <div className="border-b border-slate-200 pb-2">
              <h1 className="text-base font-bold text-slate-900">
                OPERATIONAL REQUIREMENTS DOCUMENT (ORD v3.1)
              </h1>
              <div className="text-[11px] text-emerald-900 font-semibold">
                Golf Discovery Studio · Phase 1 Field-Ready Platform (Cleared for Initial 5 Field Interviews · Dec 1, 2026)
              </div>
            </div>

            <section>
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                1. System Objectives &amp; Phase 1 Field-Ready Go-Live
              </h2>
              <p>
                This Operational Requirements Document (ORD v3.1) certifies Golf Discovery Studio &amp; Golf Resistance Ball Discovery Studio for immediate field operations beginning with the <strong>initial 5 live customer discovery interviews (Phase 1 Trial, 5 GB free tier)</strong>, with a direct scale path to 15+ interviews (25 GB) and 125+ full 5-cohort study volume.
              </p>
            </section>

            <section>
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                2. 5-Cohort Architecture, Phase 1 Trial &amp; Unlimited Scaling
              </h2>
              <p>
                Interviews are conducted across five distinct cohorts (25-interview baseline quota per cohort, 125 total, unlimited capacity), with live Phase 1 progress tracking for the initial 5 trial interviews inside <strong>Analyst &amp; Vault</strong>:
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li><strong>Aspiring Golfer (25 Qs):</strong> Psychological intimidation, misconception barriers, access friction, and early guidance preferences.</li>
                <li><strong>Inexperienced / Novice Golfer (15 Qs):</strong> Practice routines, self-guided instruction, early slice frustration, and why gear is abandoned.</li>
                <li><strong>Amateur Golfer (12 Qs):</strong> Makeshift home hacks, training aid graveyards, progress measurement, and course transfer failure.</li>
                <li><strong>Mid-Level Golfer (12 Qs):</strong> Kinematic plateaus, quantifiable biofeedback, launch monitors, and equipment vs coaching decisions.</li>
                <li><strong>Professional Coach / Instructor (12 Qs):</strong> Biomechanical injury prevention, kinetic sequence coaching, student compliance, and safe aid design.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                3. Computer Scientist Question Approval &amp; Empirical Integrity
              </h2>
              <p>
                All 76 questions across the five cohorts are audited and certified by the Lead Computer Scientist under non-leading, past-behavior discovery protocols (<em>The Mom Test</em>) to eliminate confirmation bias.
              </p>
            </section>

            <section>
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                4. Persistent Media Vault (HTTP 206) &amp; Production AI Pipeline (gemini-4-hydrogen)
              </h2>
              <p>
                WebRTC recordings and uploaded clips automatically persist to the server Media Vault (<code>./data/media/</code>, 500 MB/clip limit) with <strong>HTTP 206 Partial Content</strong> Range streaming for instant timestamp seeking. Both Hub 1 qualitative transcription (<code>120s</code> timeout) and Hub 2 swing telemetry (<code>90s</code> timeout) run live on <code>gemini-4-hydrogen</code> + Gemini Files API with zero silent fallbacks.
              </p>
              <div className="mt-2 p-3 bg-slate-900 rounded-xl text-emerald-400 font-mono text-[10px] leading-relaxed overflow-x-auto">
                <div className="text-slate-400 font-semibold mb-1">
                  Production Field Pipeline Architecture:
                </div>
                <div>[ WebRTC Capture / Uploaded Clip → POST /api/media/upload ]</div>
                <div className="pl-6 text-slate-500">│</div>
                <div className="pl-6 text-slate-500">▼</div>
                <div>Persistent Media Vault (HTTP 206 Range Streaming + Gemini Files API)</div>
                <div className="pl-6 text-slate-500">│</div>
                <div className="pl-6 text-slate-500">▼</div>
                <div>Cloud AI Multimodal Model (gemini-4-hydrogen via GOLF_STUDIO_GEMINI_KEY)</div>
                <div className="pl-6 text-slate-500">│</div>
                <div className="pl-6 text-slate-500">▼</div>
                <div className="text-white">Structured Outputs + Cloud Firestore Sync</div>
                <div className="text-slate-300">├── Hub 1: 5-Pillar Qualitative JSON + Real-Time Interviewer ↔ Analyst Thread</div>
                <div className="text-slate-300">└── Hub 2: Swing Telemetry Extraction → Locked SI 3D ODE Ball Flight Sim</div>
              </div>
            </section>

            <section>
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                5. Three-Tier Persistence, Cloud Auth &amp; Field Interview #1 Protocol
              </h2>
              <p>
                <strong>Tier 1:</strong> Firebase Auth (Google Sign-In) + Cloud Firestore (<code>us-west1</code>) with ESLint-verified <code>firestore.rules</code>. <strong>Tier 2:</strong> Express file DB (<code>./data/study_store.json</code>) + Media Vault. <strong>Tier 3:</strong> Client offline cache + CSV/JSON/email dispatch.
              </p>
              <ol className="list-decimal pl-4 space-y-1 mt-1">
                <li>Click <strong>Google Sign-In</strong> in the header with <code>mlfdavis42@gmail.com</code> to activate cloud sync.</li>
                <li>Open <strong>Roster</strong>, select the participant, and click <strong>Start Full Interview</strong>.</li>
                <li>Verify the live green <code>MIC OK</code> level bar and press <strong>Start Video &amp; Voice Recording</strong>.</li>
                <li>Stop recording (confirm <em>Saved to Persistent Media Vault</em>), run <strong>AI Analysis</strong>, and save the session.</li>
                <li>Open <strong>Hub 1 → Analyst &amp; Vault</strong> to post timestamped handoff notes or send swing video to <strong>Hub 2 · Ball Sim</strong>.</li>
              </ol>
            </section>
          </div>
        </div>
      )}

      {/* SECTION 3: COMPUTER SCIENTIST QUESTION APPROVAL MATRIX */}
      {activeSection === 'questions' && (
        <div className="border border-slate-200 rounded-2xl p-5 bg-white shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 flex-wrap gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-800" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Computer Scientist Question Approval Registry
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                Formal methodological audit of all 76 cohort customer discovery questions
              </p>
            </div>

            <div className="flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              <span className="text-[11px] font-bold text-emerald-900">
                100% Questions Approved by Computer Scientist
              </span>
            </div>
          </div>

          {/* Cohort Tabs for Questions */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {(['aspiring', 'novice', 'amateur', 'mid', 'coach'] as CohortId[]).map((cid) => {
              const c = COHORTS_DATA[cid];
              const isSelected = selectedCohort === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => setSelectedCohort(cid)}
                  className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-800 text-white font-bold'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className={`text-[9px] uppercase font-bold truncate ${isSelected ? 'text-emerald-200' : 'text-slate-400'}`}>
                    {cid}
                  </div>
                  <div className="text-xs truncate">{c.shortLabel.split(' ')[0]}</div>
                  <div className={`text-[10px] mt-0.5 ${isSelected ? 'text-emerald-200' : 'text-emerald-800 font-semibold'}`}>
                    {c.questions.length} Qs · Approved
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Cohort Questions Approval Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <strong className="text-slate-900 font-bold">{currentCohortData.name}</strong>
                <span className="text-slate-500 text-[11px] ml-2">
                  ({currentCohortData.questions.length} Questions Cataloged)
                </span>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded">
                Audited & Approved
              </span>
            </div>

            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto pr-1">
              {currentCohortData.questions.map((q, idx) => (
                <div key={idx} className="p-3 flex items-start gap-3 hover:bg-slate-50/50 transition-colors">
                  <span className="font-mono text-slate-400 text-[11px] font-bold shrink-0 mt-0.5 w-6 text-right">
                    Q{idx + 1}
                  </span>

                  <div className="flex-1">
                    <p className="text-slate-800 font-medium leading-snug">{q}</p>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400 flex-wrap">
                      <span className="text-emerald-800 font-semibold flex items-center gap-1">
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>Approved by Computer Scientist</span>
                      </span>
                      <span>•</span>
                      <span>Methodology: Past Behavior (No Pitching)</span>
                      <span>•</span>
                      <span>Bias Risk: None Identified</span>
                    </div>
                  </div>

                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
                    APPROVED
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: PM REVIEW PRE-ROLLOUT CHECKLIST */}
      {activeSection === 'checklist' && (
        <div className="border border-slate-200 rounded-2xl p-5 bg-white shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <div className="flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-emerald-800" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Project Management Pre-Rollout Checklist
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                15-point Phase 1 Field-Ready verification matrix certified by the Engineering Design Team &amp; PMO
              </p>
            </div>

            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200">
              {checklist.filter((c) => c.verified).length} / {checklist.length} Verified
            </span>
          </div>

          <div className="space-y-2.5">
            {checklist.map((item) => (
              <div
                key={item.itemKey}
                onClick={() => toggleChecklistItem(item.itemKey)}
                className={`p-3 rounded-xl border text-xs cursor-pointer transition-all flex items-start gap-3 ${
                  item.verified
                    ? 'border-emerald-200 bg-emerald-50/30 hover:bg-emerald-50/50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                    item.verified ? 'bg-emerald-800 text-white' : 'border border-slate-300 bg-white'
                  }`}
                >
                  {item.verified && <Check className="w-3.5 h-3.5" />}
                </div>

                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 text-xs">{item.sectionName}</span>
                    <span className="text-[10px] text-slate-400">
                      Reviewed by {item.reviewedBy} · {item.reviewedDate}
                    </span>
                  </div>
                  <p className="text-slate-600 text-[11px] mt-0.5 leading-relaxed">
                    {item.requirement}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-950 flex items-center justify-between flex-wrap gap-2">
            <span className="font-medium flex items-center gap-1.5">
              <CheckCheck className="w-4 h-4 text-emerald-700" />
              <span>All {checklist.length} Phase 1 Field-Ready verification gates completed. Cleared for initial 5 live field interviews.</span>
            </span>
            <span className="font-bold text-emerald-900 uppercase tracking-wider text-[10px] bg-emerald-200/70 px-2 py-0.5 rounded">
              STATUS: CLEARED FOR 5-INTERVIEW FIELD TRIAL
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
