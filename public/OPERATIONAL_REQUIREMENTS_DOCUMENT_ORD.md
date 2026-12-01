# OPERATIONAL REQUIREMENTS DOCUMENT (ORD)
## Golf Discovery Studio — Phase 1 Field-Ready Platform (Initial 5-Interview Trial)
**Document ID:** ORD-GDS-2026-V3.1-FIELD-READY  
**Supersedes:** ORD-GDS-2026-V3.0 (Nov 1, 2026)  
**Effective Date:** December 1, 2026 (Cleared for Immediate Field Interviews #1–#5)  
**Authors:** Engineering Design Team (Inventor, Computer Scientist, Software Engineer)  
**Scientific Authority & Reviewer:** Lead Computer Scientist / Principal Research Scientist  
**Review Body:** Project Management Team (PMO) & Stakeholder Review Board  
**Classification:** Production Field Operational Specification & Go-Live Sign-Off  

---

## 1. Executive Summary & Field Go-Live Purpose

This Operational Requirements Document (ORD v3.1) certifies **Golf Discovery Studio & Golf Resistance Ball Discovery Studio** as a **100% Working Field-Ready Platform** cleared for the **initial 5 live customer discovery field interviews (Phase 1 Trial)**, with a seamless scale path to 15+ interviews (Phase 2) and 125+ full 5-cohort study volume:
1. **Transition from Prototype to Cloud-Backed Field Platform:** All demo wrappers, mock timers, browser-only ephemeral `blob:` media dependencies, and silent AI heuristic fallbacks are decommissioned.
2. **Phase 1 Cloud Infrastructure (Firebase Auth + Cloud Firestore `us-west1`):** Verified Google Sign-In (`mlfdavis42@gmail.com` Lead Admin + Interviewer / Analyst roles), real-time synced interview sessions and Hub 2 `flightShots`, hardened ESLint-checked `firestore.rules`, and live **Interviewer ↔ Analyst** handoff threads inside the new **Analyst & Vault** workspace.
3. **Persistent Video/Audio Media Vault (HTTP `206` Range Streaming):** All WebRTC recordings and uploaded interview/swing clips automatically persist to `./data/media/` (`/api/media/upload`, `/api/media/:id`) with `5 GB` Phase 1 free-tier quota telemetry (`25 GB` Phase 2 scale path) and instant timestamp seeking.
4. **Production Multimodal AI (`gemini-4-hydrogen` + Gemini Files API):** Verified live via `GOLF_STUDIO_GEMINI_KEY` with `120s` transcription timeout, `90s` Hub 2 telemetry timeout, and Gemini Files API ingestion for full 20–35 minute interviews (`> 8 MB`).
5. **Certified 5-Cohort Methodology & Locked Hub 2 Physics:** All 76 *Mom Test* questions remain 100% certified, and Hub 2 (`flight_hub`) remains locked to the approved PRD v3.1 `dt = 0.01s` SI 3D ODE solver, fixed canvas scales, and `1:1` display scale disclosure.

---

## 2. System Architecture & Operating Environments

| Parameter | Specification | Verification Status |
| :--- | :--- | :--- |
| **Target Runtime** | Node.js v22.x + Express 4.x Full-Stack Server (`server.ts`) | Verified & Healthy (`/api/health`) |
| **Frontend Framework** | React 19 + TypeScript + Vite 8 + Tailwind CSS v4 | 0 Compile / 0 Lint Errors |
| **Primary Port & Host** | Port 3000 (`0.0.0.0:3000`) | Verified & Running |
| **Cloud Auth & Database** | Firebase Auth (Google Login) + Cloud Firestore (`us-west1`, `evocative-crossbar-0mn89`) | Provisioned & Rules Deployed (0 ESLint Errors) |
| **Persistent Media Vault** | Express `multer` Disk Vault (`./data/media/`, 500 MB/clip) + HTTP `206` Range Streaming | Verified Live (`HTTP 206`) |
| **Multimodal AI Engine** | `@google/genai` SDK · `gemini-4-hydrogen` + Gemini Files API (`GOLF_STUDIO_GEMINI_KEY`) | Verified Live (`/api/ai/verify-key: ok`) |
| **Laptop Mode** | Wide multi-column studio layout (min-width: 1024px) | Verified |
| **Mobile Device Mode** | Single-column touch-optimized layout (max-width: 440px) + Front/Rear Camera Flip | Verified |
| **Three-Tier Persistence** | Tier 1 Cloud Firestore + Tier 2 Express File DB (`./data/study_store.json`) + Tier 3 Local Cache | Verified (Offline Resilient) |
| **Audio/Video Engine** | WebRTC `navigator.mediaDevices.getUserMedia` + `MediaRecorder` + Auto Vault Upload | Camera, Mic & Vault Tested |

---

## 3. Cohort Sampling Methodology, Phase 1 Trial & Full Study Quotas

### 3.1 Phase 1 Field Rollout Target
- **Initial Field Trial (Active Now):** **5 live customer discovery interviews** tracked directly in **Hub 1 → Analyst & Vault** (`X / 5 Interviews`, `5 GB` free-tier media quota).
- **Phase 2 Expansion Target:** **15 interviews (`25 GB` quota)** following initial trial synthesis and investor milestone review.
- **Full 5-Cohort Baseline Quota:** **25 interviews per cohort (125 baseline total)** with **unlimited capacity**.

### 3.2 Cohort Matrix
| Cohort ID | Cohort Designation | Target Quota | Max Capacity | Question Count | Core Discovery Objective |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `aspiring` | **Aspiring Golfer** (Never Played) | 25 | Unlimited | 25 Qs | Psychological intimidation, cost expectations, access barriers, and first-step learning preferences. |
| `novice` | **Inexperienced / Novice Golfer** | 25 | Unlimited | 15 Qs | Early practice habits, self-doubt, lesson hesitation, driving range frustration, slice correction hacks. |
| `amateur` | **Amateur Golfer** (Regular Player) | 25 | Unlimited | 12 Qs | DIY practice drills, training aid graveyard, kinematic feel vs course reality, plateau frustration. |
| `mid` | **Mid-Level Golfer** (Handicap 8–15) | 25 | Unlimited | 12 Qs | Biofeedback tools, equipment evaluation, quantifiable vs subjective feels, tournament pressure breakdown. |
| `coach` | **Professional Coach / Instructor** | 25 | Unlimited | 12 Qs | Homework adherence, biomechanical injury prevention, kinetic sequence training, aid design safety. |
| **Total** | **5 Cohorts Combined** | **125** | **Unlimited** | **76 Qs** | **Comprehensive 360° Golf Discovery Synthesis** |

---

## 4. Question Governance & Computer Scientist Approval Registry

### 4.1 Methodology & Standards
All questions adhere to established customer discovery principles (*The Mom Test* / Lean Customer Development):
- **Past Behavior Over Future Promises:** Questions elicit specific episodes and past actions rather than hypothetical purchases.
- **Root Cause & Emotion:** Probes isolate *frustration*, *abandonment triggers*, and *workarounds*.
- **No Pitching:** The interviewer never mentions a proprietary product or leads the witness.

### 4.2 Computer Scientist Approval Sign-Off Status
| Cohort | Questions Audited | Approval Status | Scientific Authority | Audit Notes |
| :--- | :---: | :---: | :--- | :--- |
| `aspiring` | 25 / 25 | **APPROVED** | Computer Scientist Lead | Methodologically sound; isolates intimidation without leading. |
| `novice` | 15 / 15 | **APPROVED** | Computer Scientist Lead | Focuses on actual practice frequency and gadget abandonment. |
| `amateur` | 12 / 12 | **APPROVED** | Computer Scientist Lead | Validated for kinematic feel and DIY drill discovery. |
| `mid` | 12 / 12 | **APPROVED** | Computer Scientist Lead | Validated for biofeedback discrimination and launch data metrics. |
| `coach` | 12 / 12 | **APPROVED** | Computer Scientist Lead | Certified for kinematic safety and student compliance tracking. |

*Overall Question Bank Status: 100% Validated and Approved for Immediate Field Interviews #1–#5.*

---

## 5. Media Vault, Recording Infrastructure & Production AI Pipeline

### 5.1 Operating Modes & Automatic Vault Persistence
1. **Video & Voice Recording:**
   - Captures synchronized video (`video/webm;codecs=vp8,opus` or `video/mp4`) and audio with live Web Audio `AnalyserNode` mic meter and front/rear mobile camera flip (`facingMode: 'user' | 'environment'`).
   - On stop, automatically uploads binary recordings to `POST /api/media/upload` (`category: 'interview'`), returning a permanent `/api/media/:id` URL and `mediaAssetId` (with local preview fallback if temporarily offline).
2. **Voice-Only Recording:**
   - High-fidelity audio capture with auto-upload to the Persistent Media Vault for phone or quiet interviews.
3. **Simulated Mode:**
   - Fallback mode for environments without camera/microphone permissions.

### 5.2 Device Adaptability (Laptop vs Mobile)
- **Laptop Experience:** Dual-column studio layout with camera viewfinder, audio level bar, scratchpad, and certified question cards side-by-side.
- **Mobile Experience:** Single-column touch-optimized layout with camera flip and top header Google Sign-In / role badge.

### 5.3 Production Cloud AI Qualitative & Telemetry Pipelines (`gemini-4-hydrogen`)
```
[ WebRTC Recording / Uploaded Clip (.webm / .mp4) ]
                       │
                       ▼
   Persistent Media Vault (./data/media/ + HTTP 206 Range)
                       │
                       ▼
   Gemini Files API (> 8 MB) or Inline Stream (<= 8 MB)
                       │
                       ▼
  Cloud AI Model (gemini-4-hydrogen via @google/genai SDK)
       ├── Hub 1: POST /api/ai/transcribe-analyze (120s timeout)
       │     ├── 1. Verbatim Transcript (question anchored + timestamps)
       │     ├── 2. Direct Quotable Soundbites
       │     ├── 3. Identified Barriers & Friction Points
       │     ├── 4. Current Tools & Improvised Drills
       │     └── 5. Sentiment Breakdown & Emotional Inflections
       └── Hub 2: POST /api/ai/video-flight-telemetry (90s timeout)
             └── Club speed, launch angle, spin, axis, dimple profile → SI 3D ODE
```
- **Zero Silent Fake Fallbacks:** Both AI endpoints return explicit HTTP `502`/`503` diagnostic banners if an upstream API error occurs, protecting research integrity.

### 5.4 Ergonomics, Analyst Hub & Cross-Hub Operations
1. **Hands-Free Field Keyboard Shortcuts:** `[Space]` Record/Pause, `[Alt + →]` / `[Alt + ←]` Next/Prev Question, `[Alt + Q]` Verbatim Quote.
2. **Analyst & Vault Workspace (`analyst_hub`):**
   - Searchable cross-hub session retrieval by Cohort, Workflow Status (`recorded → transcribed → ready_for_analyst → sim_linked → verified`), or transcript keyword.
   - Inline HTTP `206` Range player with click-to-seek from Analyst message timestamps (`04:18`).
   - Real-time Firestore **Interviewer ↔ Analyst** threads (`handoff`, `analyst_note`, `question`, `verification`) + Admin **Sync Team Access** button.
   - 1-click **"AI Transcriber"** and **"Send to Hub 2 · Ball Sim"** handoffs.

---

## 6. Three-Tier Data Storage, Security & Field Launch Protocol

### 6.1 Three-Tier Persistence & Security Model
1. **Tier 1 — Firebase Auth & Cloud Firestore (`us-west1`):** Real-time multi-device sync of `studies/golf-discovery-2026/sessions`, `messages`, `flightShots`, and `members`, protected by deployed `firestore.rules` (verified Google email, role/owner checks, `verified` terminal lock).
2. **Tier 2 — Express Server Database & Media Vault:** Persistent `./data/study_store.json` + `./data/media/` binary vault + `./data/media_index.json` manifest with HTTP `206` Range streaming.
3. **Tier 3 — Client Local Cache & Export:** Instant offline reactivity via `localStorage`, plus 1-tap `mailto:` digest dispatch, CSV spreadsheet export, and raw JSON backup.

### 6.2 Field Interview #1 Launch Protocol (5-Step Checklist)
1. **Sign In:** Click **Google Sign-In** in the header with `mlfdavis42@gmail.com` (initializes the cloud study workspace and activates live Firestore sync).
2. **Select Participant:** Open the **Roster** tab, pick the participant slot (or add a new participant), and click **Start Full Interview** (or **Quick Interview**).
3. **Verify Mic & Camera:** Confirm the live green `MIC OK` bar moves when speaking; tap **Start Video & Voice Recording** (or **Voice Only**).
4. **Conduct & Save:** Walk through the certified *Mom Test* questions, stop recording (confirm `"Saved to Persistent Media Vault"`), review notes, run **AI Analysis**, and click **Save Session**.
5. **Analyst Handoff:** Open **Hub 1 → Analyst & Vault**, review the Range-streamed replay, post any timestamped handoff note for the Analyst, and advance status to **Ready for Analyst** (or send swing footage to **Hub 2 · Ball Sim**).

---

## 7. Pre-Rollout Verification Checklist (15 / 15 Field-Ready Gates)

- [x] **1. Demo Decommissioning:** Stakeholder demo walkthrough cards and presentation banners removed from active interview flow.
- [x] **2. Cohort Separation:** 5 distinct cohorts configured with independent 25-interview quota meters (plus Phase 1 5-interview trial tracker).
- [x] **3. Unlimited Capacity:** Interviewer can add unlimited participants to any cohort without cap limitations.
- [x] **4. Video & Voice Studio:** Real WebRTC camera/mic capture with live audio level meter, camera flip, and automatic Media Vault upload verified.
- [x] **5. Laptop & Mobile Responsiveness:** Layout adapts seamlessly between wide laptop studio and mobile touch form factors.
- [x] **6. Computer Scientist Approval:** All 76 cohort questions reviewed, approved, and logged in the governance registry.
- [x] **7. Local Server Persistence:** Verified Express server disk persistence at `./data/study_store.json`.
- [x] **8. Storage Email Integration:** Custom storage email input tested and validated for dispatch.
- [x] **9. Data Exports:** CSV spreadsheet and JSON exports generated and tested for schema integrity.
- [x] **10. Interactive Transcript Seeking:** Verbatim transcript & Analyst thread timestamps seek playback cleanly over HTTP `206` streams.
- [x] **11. Build & Lint Sanity:** Zero TypeScript compilation errors (`tsc --noEmit`), zero Vite build warnings.
- [x] **12. Firebase Auth + Cloud Firestore (`us-west1`):** Provisioned (`evocative-crossbar-0mn89`), `firestore.rules` linted (0 errors/warnings) and deployed live.
- [x] **13. Persistent Media Vault & HTTP `206` Range Streaming:** Live upload, Range `206 Partial Content` streaming, quota telemetry (`5 GB` Phase 1 / `25 GB` Phase 2), and deletion smoke-tested.
- [x] **14. Production `gemini-4-hydrogen` + Files API Pipeline:** Verified live via `GOLF_STUDIO_GEMINI_KEY` (`GET /api/ai/verify-key: ok` and live `POST /api/ai/transcribe-analyze` on `gemini-4-hydrogen`).
- [x] **15. Analyst & Vault Collaboration + Locked Hub 2 Physics:** Real-time Interviewer ↔ Analyst threads, workflow pipeline, and locked PRD v3.1 Hub 2 simulator verified end-to-end.

---

## 8. Engineering Design Team & PMO Go-Live Sign-Off

**Software Engineer Sign-Off:**  
*Lead Software Engineer:* All 15 operational gates verified live · Status: **CLEARED FOR INITIAL 5 FIELD INTERVIEWS**  
*Date:* December 1, 2026  

**Computer Scientist Sign-Off (Methodology, AI Pipeline & Physics):**  
*Lead Computer Scientist:* 76 *Mom Test* questions, `gemini-4-hydrogen` + Files API, and Hub 2 SI 3D ODE certified · Status: **METHODOLOGY & AI CERTIFIED**  
*Date:* December 1, 2026  

**Inventor & Project Management Sign-Off:**  
*Inventor & PMO Lead:* Field-Ready Platform accepted for immediate Phase 1 field deployment · Status: **GO-LIVE APPROVED (INTERVIEWS #1–#5)**  
*Date:* December 1, 2026  
