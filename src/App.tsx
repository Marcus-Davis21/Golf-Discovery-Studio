import React, { useState, useEffect } from 'react';
import {
  CohortId,
  TabType,
  PostInterviewSubTab,
  SavedSession,
  Participant,
  StorageConfig,
  QuestionResponse,
  RecordingMediaType,
  AIQualitativeAnalysis,
  FlightShotTelemetry,
} from './types';
import {
  COHORTS_DATA,
  FOLLOW_UP_PROBES,
  INITIAL_ALL_COHORTS_PARTICIPANTS,
  DEFAULT_STORAGE_CONFIG,
} from './data/researchData';
import { Header } from './components/Header';
import { NavigationTabs } from './components/NavigationTabs';
import { ParticipantsView } from './components/ParticipantsView';
import { InterviewView } from './components/InterviewView';
import { ReviewView } from './components/ReviewView';
import { PostInterviewHub } from './components/PostInterviewHub';
import { BallFlightSimulatorHub } from './components/BallFlightSimulatorHub';
import { useFirebaseAuth } from './contexts/FirebaseAuthContext';
import { extractMediaAssetIdFromUrl } from './firebase';

export default function App() {
  const {
    cloudReady,
    cloudSessions,
    saveSessionToCloud,
    updateSessionInCloud,
    deleteSessionFromCloud,
    saveFlightShotToCloud,
  } = useFirebaseAuth();

  // Navigation & Viewport State
  const [activeTab, setActiveTab] = useState<TabType>('participants');
  const [postInterviewSubTab, setPostInterviewSubTab] = useState<PostInterviewSubTab>('analyst_hub');
  const [selectedCohortId, setSelectedCohortId] = useState<CohortId>('aspiring');
  const [isFullInterview, setIsFullInterview] = useState<boolean>(true);

  // Unified navigation handler supporting both primary tabs and direct second-screen routing
  const handleTabChange = (tab: TabType) => {
    if (
      tab === 'analyst_hub' ||
      tab === 'transcribe' ||
      tab === 'dashboard' ||
      tab === 'storage' ||
      tab === 'ord' ||
      tab === 'mid_market_validation' ||
      tab === 'memorandum' ||
      tab === 'executive_review'
    ) {
      setPostInterviewSubTab(tab);
      setActiveTab('post_interview');
    } else {
      setActiveTab(tab);
    }
  };

  // Laptop vs Mobile phone viewport toggle
  const [isFramed, setIsFramed] = useState<boolean>(() => {
    try {
      return window.innerWidth < 768;
    } catch {
      return false;
    }
  });

  // Storage & Email Configuration
  const [storageConfig, setStorageConfig] = useState<StorageConfig>(() => {
    try {
      const saved = localStorage.getItem('gdsStorageConfig_v2');
      return saved ? JSON.parse(saved) : DEFAULT_STORAGE_CONFIG;
    } catch {
      return DEFAULT_STORAGE_CONFIG;
    }
  });

  // Participants Roster (25 per cohort = 125 default slots, unlimited additions)
  const [participants, setParticipants] = useState<Participant[]>(() => {
    try {
      const saved = localStorage.getItem('gdsParticipants_v2');
      return saved ? JSON.parse(saved) : INITIAL_ALL_COHORTS_PARTICIPANTS;
    } catch {
      return INITIAL_ALL_COHORTS_PARTICIPANTS;
    }
  });

  // Active Participant being interviewed
  const [activeParticipant, setActiveParticipant] = useState<Participant | null>(null);

  // Active Interview State
  const [questions, setQuestions] = useState<string[]>(COHORTS_DATA['aspiring'].questions);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [currentProbe, setCurrentProbe] = useState<string>(FOLLOW_UP_PROBES[0]);
  const [interviewNotes, setInterviewNotes] = useState<string>('');
  const [responses, setResponses] = useState<Record<number, QuestionResponse>>({});

  // Computer Scientist Cloud AI Pipeline State
  const [aiAnalysis, setAiAnalysis] = useState<any | undefined>(undefined);
  const [isLoadingAIAnalysis, setIsLoadingAIAnalysis] = useState<boolean>(false);

  // Video & Voice Media Recording State
  const [mediaType, setMediaType] = useState<RecordingMediaType>('video_voice');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [recordedSeconds, setRecordedSeconds] = useState<number>(0);
  const [mediaBlobUrl, setMediaBlobUrl] = useState<string>('');
  const [mediaAssetId, setMediaAssetId] = useState<string | undefined>(undefined);
  const [mediaSizeKb, setMediaSizeKb] = useState<number>(0);

  // Saved Sessions Persistence
  const [savedSessions, setSavedSessions] = useState<SavedSession[]>(() => {
    try {
      const saved = localStorage.getItem('gdsSavedSessions_v2');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Hub 2: Ball Flight Simulator Shots & Hub 1 Video Handoff State
  const [flightShots, setFlightShots] = useState<FlightShotTelemetry[]>(() => {
    try {
      const saved = localStorage.getItem('gdsFlightShots_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [handoffVideoUrl, setHandoffVideoUrl] = useState<string | undefined>(undefined);
  const [handoffVideoLabel, setHandoffVideoLabel] = useState<string | undefined>(undefined);

  // Sync with Backend Server on Initial Load
  useEffect(() => {
    async function loadFromServer() {
      try {
        const res = await fetch('/api/study');
        if (res.ok) {
          const data = await res.json();
          if (data.storageConfig) {
            setStorageConfig((prev) => ({ ...prev, ...data.storageConfig }));
          }
          if (Array.isArray(data.participants) && data.participants.length >= 100) {
            setParticipants(data.participants);
            localStorage.setItem('gdsParticipants_v2', JSON.stringify(data.participants));
          } else {
            await fetch('/api/participants', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(INITIAL_ALL_COHORTS_PARTICIPANTS),
            });
            setParticipants(INITIAL_ALL_COHORTS_PARTICIPANTS);
            localStorage.setItem('gdsParticipants_v2', JSON.stringify(INITIAL_ALL_COHORTS_PARTICIPANTS));
          }
          if (Array.isArray(data.sessions) && data.sessions.length > 0) {
            setSavedSessions(data.sessions);
            localStorage.setItem('gdsSavedSessions_v2', JSON.stringify(data.sessions));
          }
        }
        const shotsRes = await fetch('/api/flight-shots');
        if (shotsRes.ok) {
          const shotsData = await shotsRes.json();
          if (Array.isArray(shotsData) && shotsData.length > 0) {
            setFlightShots(shotsData);
            localStorage.setItem('gdsFlightShots_v1', JSON.stringify(shotsData));
          }
        }
      } catch (e) {
        console.warn('Backend sync unavailable, using local client storage:', e);
      }
    }
    loadFromServer();
  }, []);

  // Merge live Cloud Firestore sessions with local/server sessions whenever cloudSessions updates
  useEffect(() => {
    if (!cloudReady || cloudSessions.length === 0) return;
    setSavedSessions((prev) => {
      const mergedMap = new Map<string, SavedSession>();
      for (const localS of prev) {
        mergedMap.set(localS.id, localS);
      }
      for (const cloudS of cloudSessions) {
        const existing = mergedMap.get(cloudS.id);
        mergedMap.set(cloudS.id, {
          ...existing,
          ...cloudS,
          mediaBlobUrl: cloudS.mediaUrl || cloudS.mediaBlobUrl || existing?.mediaBlobUrl,
        });
      }
      const merged = Array.from(mergedMap.values()).sort((a, b) => b.timestamp - a.timestamp);
      try {
        localStorage.setItem('gdsSavedSessions_v2', JSON.stringify(merged));
      } catch {}
      return merged;
    });
  }, [cloudReady, cloudSessions]);

  // Sync Helper
  const handleSyncNow = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/study');
      if (res.ok) {
        const data = await res.json();
        if (data.storageConfig) setStorageConfig((prev) => ({ ...prev, ...data.storageConfig }));
        if (Array.isArray(data.participants)) setParticipants(data.participants);
        if (Array.isArray(data.sessions)) setSavedSessions(data.sessions);
      }
    } catch (err) {
      console.warn('Manual sync error:', err);
    } finally {
      setTimeout(() => setIsSyncing(false), 500);
    }
  };

  // Recording Timer
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isRecording && !isPaused) {
      interval = setInterval(() => {
        setRecordedSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRecording, isPaused]);

  // Cohort Change
  const handleCohortChange = (id: CohortId) => {
    setSelectedCohortId(id);
    const cohortData = COHORTS_DATA[id];
    setQuestions(cohortData.questions);
    setCurrentIndex(0);
    setCurrentProbe(FOLLOW_UP_PROBES[0]);
    setAiAnalysis(undefined);
  };

  // Start Interview with specific participant
  const handleStartInterview = (isFull: boolean, participant?: Participant) => {
    setIsRecording(false);
    setIsPaused(false);
    setRecordedSeconds(0);
    setMediaBlobUrl('');
    setMediaAssetId(undefined);
    setMediaSizeKb(0);
    setAiAnalysis(undefined);
    setIsLoadingAIAnalysis(false);

    const targetCohort = participant ? participant.cohortId : selectedCohortId;
    setSelectedCohortId(targetCohort);
    setActiveParticipant(participant || null);

    setIsFullInterview(isFull);
    const cohortData = COHORTS_DATA[targetCohort];
    const qs = isFull ? cohortData.questions : cohortData.questions.slice(0, Math.min(8, cohortData.questions.length));
    setQuestions(qs);
    setCurrentIndex(0);
    setCurrentProbe(FOLLOW_UP_PROBES[0]);
    setInterviewNotes('');
    setResponses({});
    setActiveTab('interview');
  };

  // Save specific question response
  const handleSaveQuestionResponse = (index: number, responseUpdates: Partial<QuestionResponse>) => {
    setResponses((prev) => {
      const existing = prev[index] || {
        questionIndex: index,
        questionText: questions[index] || '',
        answer: '',
      };
      return {
        ...prev,
        [index]: {
          ...existing,
          ...responseUpdates,
        },
      };
    });
  };

  // Jump to Question
  const handleJumpToQuestion = (idx: number) => {
    if (idx >= 0 && idx < questions.length) {
      setCurrentIndex(idx);
      setCurrentProbe(FOLLOW_UP_PROBES[idx % FOLLOW_UP_PROBES.length]);
    }
  };

  // Next / Prev Question
  const handleNextQuestion = () => {
    if (currentIndex < questions.length - 1) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      setCurrentProbe(FOLLOW_UP_PROBES[nextIdx % FOLLOW_UP_PROBES.length]);
    } else {
      setActiveTab('review');
    }
  };

  const handlePrevQuestion = () => {
    if (currentIndex > 0) {
      const prevIdx = currentIndex - 1;
      setCurrentIndex(prevIdx);
      setCurrentProbe(FOLLOW_UP_PROBES[prevIdx % FOLLOW_UP_PROBES.length]);
    }
  };

  // Media Recording Action Triggers
  const handleStartRecording = () => {
    setIsRecording(true);
    setIsPaused(false);
  };

  const handlePauseRecording = () => {
    setIsPaused(true);
  };

  const handleResumeRecording = () => {
    setIsPaused(false);
  };

  const handleStopRecording = () => {
    setIsRecording(false);
    setIsPaused(false);
  };

  const handleMediaRecorded = (blobUrl: string, sizeKb: number, assetId?: string) => {
    setMediaBlobUrl(blobUrl);
    setMediaSizeKb(sizeKb);
    setMediaAssetId(assetId || extractMediaAssetIdFromUrl(blobUrl));
  };

  // Computer Scientist Cloud AI Qualitative Extraction Pipeline
  const handleRunAIAnalysis = async () => {
    setIsLoadingAIAnalysis(true);
    try {
      let audioBase64: string | undefined = undefined;
      let mimeType = mediaType === 'video_voice' ? 'video/webm' : 'audio/webm';
      const resolvedAssetId = mediaAssetId || extractMediaAssetIdFromUrl(mediaBlobUrl);

      if (!resolvedAssetId && mediaBlobUrl) {
        try {
          const blobRes = await fetch(mediaBlobUrl);
          const blob = await blobRes.blob();
          mimeType = blob.type || mimeType;

          // Convert blob to base64
          const reader = new FileReader();
          audioBase64 = await new Promise<string>((resolve, reject) => {
            reader.onloadend = () => {
              const res = reader.result as string;
              resolve(res);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        } catch (blobErr) {
          console.warn('Could not read media blob, proceeding with metadata analysis:', blobErr);
        }
      }

      const res = await fetch('/api/ai/transcribe-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaAssetId: resolvedAssetId,
          audioBase64,
          mimeType,
          cohortName: COHORTS_DATA[selectedCohortId].name,
          participantName: activeParticipant?.name || 'Ad-Hoc Participant',
          questions,
          notes: interviewNotes,
          responses,
        }),
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setAiAnalysis(json.data);
        }
      }
    } catch (err) {
      console.error('Error invoking Computer Scientist AI analysis pipeline:', err);
    } finally {
      setIsLoadingAIAnalysis(false);
    }
  };

  // Update session with new transcription / AI analysis
  const handleUpdateSessionAnalysis = async (sessionId: string, analysis: AIQualitativeAnalysis) => {
    setSavedSessions((prev) => {
      const updated = prev.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              aiAnalysis: analysis,
              workflowStatus: (s.workflowStatus === 'verified' ? 'verified' : 'transcribed') as 'verified' | 'transcribed',
            }
          : s
      );
      try {
        localStorage.setItem('gdsSavedSessions_v2', JSON.stringify(updated));
      } catch (e) {
        console.warn('Local storage write error:', e);
      }
      return updated;
    });

    try {
      const existingSession = savedSessions.find((s) => s.id === sessionId);
      if (existingSession) {
        const nextStatus = existingSession.workflowStatus === 'verified' ? 'verified' : 'transcribed';
        await fetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...existingSession, aiAnalysis: analysis, workflowStatus: nextStatus }),
        });
        if (cloudReady) {
          await updateSessionInCloud(sessionId, { aiAnalysis: analysis, workflowStatus: nextStatus });
        }
      }
    } catch (err) {
      console.error('Failed to sync updated session analysis to backend:', err);
    }
  };

  // Update session workflow, analyst summary, or linked vault media
  const handleUpdateSessionMeta = async (
    sessionId: string,
    updates: Partial<
      Pick<
        SavedSession,
        'workflowStatus' | 'analystSummary' | 'mediaAssetId' | 'mediaUrl' | 'mediaBlobUrl' | 'simVideoAssetId' | 'simVideoUrl'
      >
    >
  ) => {
    const existingSession = savedSessions.find((s) => s.id === sessionId);
    setSavedSessions((prev) => {
      const updated = prev.map((s) => (s.id === sessionId ? { ...s, ...updates } : s));
      try {
        localStorage.setItem('gdsSavedSessions_v2', JSON.stringify(updated));
      } catch {}
      return updated;
    });

    try {
      if (existingSession) {
        await fetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...existingSession, ...updates }),
        });
      }
      if (cloudReady) {
        await updateSessionInCloud(sessionId, updates);
      }
    } catch (err) {
      console.warn('Failed to sync session metadata update:', err);
    }
  };

  // Submit Session with optional Email Dispatch
  const handleSubmitSession = async (dispatchEmail: boolean = false) => {
    const sessionId = 'session-' + Date.now();
    const answeredCount = Object.values(responses).filter((r) => r.answer?.trim()).length || currentIndex + 1;

    const permanentMediaUrl = mediaBlobUrl.startsWith('/api/media/')
      ? mediaBlobUrl
      : mediaAssetId
      ? `/api/media/${mediaAssetId}`
      : undefined;

    const newSession: SavedSession = {
      id: sessionId,
      participantId: activeParticipant?.id,
      participantName: activeParticipant?.name || 'Ad-Hoc Participant',
      participantEmail: activeParticipant?.email,
      cohortId: selectedCohortId,
      cohortName: COHORTS_DATA[selectedCohortId].name,
      mode: isFullInterview ? 'full' : 'quick',
      modeName: isFullInterview ? 'Full Interview' : 'Quick Interview',
      questionsAnswered: answeredCount,
      totalQuestions: questions.length,
      recordedSeconds,
      mediaType,
      mediaBlobUrl: permanentMediaUrl || mediaBlobUrl,
      mediaAssetId: mediaAssetId || extractMediaAssetIdFromUrl(permanentMediaUrl),
      mediaUrl: permanentMediaUrl,
      mediaSizeKb,
      notes: interviewNotes,
      responses,
      aiAnalysis,
      workflowStatus: aiAnalysis ? 'transcribed' : 'recorded',
      timestamp: Date.now(),
      syncedToStorageEmail: storageConfig.storageEmail,
    };

    const updatedSessions = [newSession, ...savedSessions.filter((s) => s.id !== sessionId)];
    setSavedSessions(updatedSessions);
    try {
      localStorage.setItem('gdsSavedSessions_v2', JSON.stringify(updatedSessions));
    } catch (e) {
      console.warn('Storage error', e);
    }

    if (activeParticipant) {
      const updatedParticipants = participants.map((p) =>
        p.id === activeParticipant.id ? { ...p, status: 'completed' as const, sessionId } : p
      );
      setParticipants(updatedParticipants);
      try {
        localStorage.setItem('gdsParticipants_v2', JSON.stringify(updatedParticipants));
      } catch (e) {
        console.warn('Storage error', e);
      }

      try {
        await fetch('/api/participants', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedParticipants),
        });
      } catch (err) {
        console.warn('Backend update failed:', err);
      }
    }

    try {
      await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSession),
      });
    } catch (err) {
      console.warn('Backend session write error:', err);
    }

    if (cloudReady) {
      await saveSessionToCloud(newSession);
    }

    setIsRecording(false);
    setIsPaused(false);

    if (dispatchEmail && storageConfig.storageEmail) {
      const subject = encodeURIComponent(
        `[Golf Discovery Interview] ${newSession.participantName} (${newSession.cohortName})`
      );
      let bodyText = `Participant: ${newSession.participantName} (${newSession.participantId || 'N/A'})\n`;
      bodyText += `Cohort: ${newSession.cohortName} - ${newSession.modeName}\n`;
      bodyText += `Media: ${newSession.mediaType} (${Math.floor(newSession.recordedSeconds / 60)}m ${newSession.recordedSeconds % 60}s)\n`;
      bodyText += `Questions Answered: ${newSession.questionsAnswered}/${newSession.totalQuestions}\n\n`;
      if (newSession.notes) {
        bodyText += `OBSERVATIONS:\n${newSession.notes}\n\n`;
      }
      bodyText += `QUESTION RESPONSES:\n`;
      Object.values(responses).forEach((r) => {
        if (r.answer?.trim()) {
          bodyText += `- Q${r.questionIndex + 1}: ${r.questionText}\n  Answer: "${r.answer}"\n`;
          if (r.quote) bodyText += `  Quote: "${r.quote}"\n`;
        }
      });
      bodyText += `\n[Stored in 5-Cohort Golf Discovery Study Database]`;

      window.location.href = `mailto:${encodeURIComponent(storageConfig.storageEmail)}?subject=${subject}&body=${encodeURIComponent(
        bodyText.slice(0, 1800)
      )}`;
    }

    setActiveTab('dashboard');
  };

  // Update Storage Config
  const handleUpdateStorageConfig = async (newConfig: StorageConfig) => {
    setStorageConfig(newConfig);
    try {
      localStorage.setItem('gdsStorageConfig_v2', JSON.stringify(newConfig));
      await fetch('/api/storage/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig),
      });
    } catch (e) {
      console.warn('Storage update error', e);
    }
  };

  // Update Participant
  const handleUpdateParticipant = async (updated: Participant) => {
    const nextList = participants.map((p) => (p.id === updated.id ? updated : p));
    setParticipants(nextList);
    try {
      localStorage.setItem('gdsParticipants_v2', JSON.stringify(nextList));
      await fetch('/api/participants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextList),
      });
    } catch (e) {
      console.warn('Error saving participant', e);
    }
  };

  // Add Participant
  const handleAddParticipant = async (newP: Participant) => {
    const nextList = [...participants, newP];
    setParticipants(nextList);
    try {
      localStorage.setItem('gdsParticipants_v2', JSON.stringify(nextList));
      await fetch('/api/participants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextList),
      });
    } catch (e) {
      console.warn('Error adding participant', e);
    }
  };

  // Delete Individual Session
  const handleDeleteSession = async (id: string) => {
    const updated = savedSessions.filter((s) => s.id !== id);
    setSavedSessions(updated);
    try {
      localStorage.setItem('gdsSavedSessions_v2', JSON.stringify(updated));
      await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
      if (cloudReady) {
        await deleteSessionFromCloud(id);
      }
    } catch (e) {
      console.warn('Error deleting session', e);
    }
  };

  // Clear all sessions
  const handleClearSessions = async () => {
    if (window.confirm('Reset all saved discovery session records across all cohorts?')) {
      setSavedSessions([]);
      const resetParticipants = participants.map((p) => ({
        ...p,
        status: 'not_started' as const,
        sessionId: undefined,
      }));
      setParticipants(resetParticipants);
      try {
        localStorage.removeItem('gdsSavedSessions_v2');
        localStorage.setItem('gdsParticipants_v2', JSON.stringify(resetParticipants));
        await fetch('/api/sessions/clear', { method: 'POST' });
      } catch (e) {
        console.warn('Storage clear error', e);
      }
    }
  };

  // Hub 2 Flight Shot Persistence Handlers
  const handleSaveFlightShot = async (shot: FlightShotTelemetry) => {
    setFlightShots((prev) => {
      const next = [shot, ...prev].slice(0, 200);
      try {
        localStorage.setItem('gdsFlightShots_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
    try {
      await fetch('/api/flight-shots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shot),
      });
      if (cloudReady) {
        await saveFlightShotToCloud(shot);
      }
    } catch (e) {
      console.warn('Error saving flight shot', e);
    }
  };

  const handleClearFlightShots = async () => {
    setFlightShots([]);
    try {
      localStorage.removeItem('gdsFlightShots_v1');
      await fetch('/api/flight-shots/clear', { method: 'POST' });
    } catch (e) {
      console.warn('Error clearing flight shots', e);
    }
  };

  const handleSendVideoToFlightSim = (videoUrl?: string, label?: string) => {
    setHandoffVideoUrl(videoUrl);
    setHandoffVideoLabel(label);
    setActiveTab('flight_hub');
  };

  const activeCohortCompletedCount = savedSessions.filter((s) => s.cohortId === selectedCohortId).length;

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-800 flex justify-center selection:bg-emerald-100 selection:text-emerald-900 font-sans antialiased">
      {/* Responsive Viewport Container: Adapts between Laptop wide layout and Mobile phone frame */}
      <div
        className={`w-full bg-white min-h-screen shadow-xl border-x border-slate-200/80 flex flex-col transition-all duration-300 ${
          isFramed ? 'max-w-[440px]' : 'max-w-6xl'
        }`}
      >
        {/* Header — Title: "Golf Discovery Studio" */}
        <Header
          isFramed={isFramed}
          onToggleFrame={() => setIsFramed(!isFramed)}
          storageEmail={storageConfig.storageEmail}
          onNavigateToStorage={() => handleTabChange('storage')}
          onNavigateToAnalystHub={() => handleTabChange('analyst_hub')}
          sessionCount={savedSessions.length}
          totalTargetCount={storageConfig.totalTargetCount || 125}
          activeCohortName={COHORTS_DATA[selectedCohortId].name}
        />

        {/* Navigation Tabs — 5 Clean Spacious Tabs (Roster, Interview, Review, Hub 1, Hub 2) */}
        <NavigationTabs
          activeTab={activeTab}
          onTabChange={handleTabChange}
          isRecording={isRecording}
          cohortCompletedCount={activeCohortCompletedCount}
          cohortTargetCount={storageConfig.targetCountPerCohort || 25}
          totalCompletedCount={savedSessions.length}
          flightShotCount={flightShots.length}
        />

        {/* Main Content Area */}
        <main className="p-3.5 sm:p-5 pb-24 flex-1">
          {/* Tab 1: Cohort Roster (25 Target / Cohort + Unlimited) */}
          {activeTab === 'participants' && (
            <ParticipantsView
              selectedCohortId={selectedCohortId}
              onCohortChange={handleCohortChange}
              onStartInterview={handleStartInterview}
              participants={participants}
              onUpdateParticipant={handleUpdateParticipant}
              onAddParticipant={handleAddParticipant}
            />
          )}

          {/* Tab 2: Live Video & Voice Interview View */}
          {activeTab === 'interview' && (
            <InterviewView
              cohortName={COHORTS_DATA[selectedCohortId].name}
              modeName={isFullInterview ? 'Full Interview' : 'Quick Interview'}
              questions={questions}
              currentIndex={currentIndex}
              currentProbe={currentProbe}
              onSelectProbe={setCurrentProbe}
              onNextQuestion={handleNextQuestion}
              onPrevQuestion={handlePrevQuestion}
              onGoToReview={() => setActiveTab('review')}
              onJumpToQuestion={handleJumpToQuestion}
              activeParticipant={activeParticipant}
              mediaType={mediaType}
              onMediaTypeChange={setMediaType}
              isRecording={isRecording}
              isPaused={isPaused}
              recordedSeconds={recordedSeconds}
              onStartRecording={handleStartRecording}
              onPauseRecording={handlePauseRecording}
              onResumeRecording={handleResumeRecording}
              onStopRecording={handleStopRecording}
              mediaBlobUrl={mediaBlobUrl}
              onMediaRecorded={handleMediaRecorded}
              responses={responses}
              onSaveQuestionResponse={handleSaveQuestionResponse}
              notes={interviewNotes}
              onNotesChange={setInterviewNotes}
            />
          )}

          {/* Tab 3: Review & Verification */}
          {activeTab === 'review' && (
            <ReviewView
              cohortName={COHORTS_DATA[selectedCohortId].name}
              modeName={isFullInterview ? 'Full Interview' : 'Quick Interview'}
              questionsCovered={currentIndex + 1}
              totalQuestions={questions.length}
              recordedSeconds={recordedSeconds}
              isRecording={isRecording}
              isPaused={isPaused}
              mediaType={mediaType}
              mediaBlobUrl={mediaBlobUrl}
              mediaSizeKb={mediaSizeKb}
              notes={interviewNotes}
              responses={responses}
              activeParticipant={activeParticipant}
              storageEmail={storageConfig.storageEmail}
              aiAnalysis={aiAnalysis}
              onRunAIAnalysis={handleRunAIAnalysis}
              isLoadingAIAnalysis={isLoadingAIAnalysis}
              onSaveSession={handleSubmitSession}
              onReturnToInterview={() => setActiveTab('interview')}
              onNavigateToTranscribe={() => handleTabChange('transcribe')}
            />
          )}

          {/* Tab 4: Second Screen — Post-Interview Research Hub */}
          {(activeTab === 'post_interview' ||
            activeTab === 'analyst_hub' ||
            activeTab === 'transcribe' ||
            activeTab === 'dashboard' ||
            activeTab === 'storage' ||
            activeTab === 'ord' ||
            activeTab === 'mid_market_validation' ||
            activeTab === 'memorandum' ||
            activeTab === 'executive_review') && (
            <PostInterviewHub
              activeSubTab={postInterviewSubTab}
              onSubTabChange={setPostInterviewSubTab}
              savedSessions={savedSessions}
              activeRecordingBlobUrl={mediaBlobUrl}
              activeRecordingType={mediaType}
              activeRecordingSeconds={recordedSeconds}
              activeParticipantName={activeParticipant?.name}
              activeCohortId={selectedCohortId}
              onUpdateSessionAnalysis={handleUpdateSessionAnalysis}
              onUpdateSessionMeta={handleUpdateSessionMeta}
              onNavigateToInterview={() => setActiveTab('interview')}
              sessionCount={savedSessions.length}
              activeCohortName={COHORTS_DATA[selectedCohortId].name}
              participants={participants}
              storageEmail={storageConfig.storageEmail}
              targetCountPerCohort={storageConfig.targetCountPerCohort || 25}
              onClearSessions={handleClearSessions}
              onDeleteSession={handleDeleteSession}
              onNavigateToStorage={() => {
                setPostInterviewSubTab('storage');
                setActiveTab('post_interview');
              }}
              storageConfig={storageConfig}
              onUpdateStorageConfig={handleUpdateStorageConfig}
              onSyncNow={handleSyncNow}
              isSyncing={isSyncing}
              onSendVideoToFlightSim={handleSendVideoToFlightSim}
              onNavigateToHub2={() => setActiveTab('flight_hub')}
            />
          )}

          {/* Tab 5: Hub 2 — Golf Resistance Ball Discovery Studio (Google Stitch + Video Telemetry + Aerodynamics MVP) */}
          {activeTab === 'flight_hub' && (
            <BallFlightSimulatorHub
              savedSessions={savedSessions}
              activeRecordingBlobUrl={mediaBlobUrl}
              activeRecordingType={mediaType}
              activeParticipantName={activeParticipant?.name}
              activeCohortId={selectedCohortId}
              handoffVideoUrl={handoffVideoUrl}
              handoffVideoLabel={handoffVideoLabel}
              onNavigateToHub1Transcriber={() => handleTabChange('transcribe')}
              flightShots={flightShots}
              onSaveFlightShot={handleSaveFlightShot}
              onClearFlightShots={handleClearFlightShots}
            />
          )}
        </main>

        {/* Clean Operational Footer */}
        <footer className="sticky bottom-0 z-20 w-full px-4 py-2 bg-white/95 backdrop-blur-sm border-t border-slate-200 text-[11px] text-center text-slate-500 font-medium flex items-center justify-between">
          <span className="font-semibold text-slate-700">Golf Discovery Studio · Field-Ready Platform</span>
          <span className="font-mono text-emerald-800 font-semibold truncate max-w-[200px]">
            Target: {storageConfig.storageEmail}
          </span>
        </footer>
      </div>
    </div>
  );
}
