import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  collection,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  SavedSession,
  CohortId,
  SessionWorkflowStatus,
  TeamRole,
  MessageType,
  SessionMessage,
  MediaAssetRecord,
  MediaVaultQuota,
} from '../types';
import { COHORTS_DATA } from '../data/researchData';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  db,
  STUDY_ID,
  OperationType,
  handleFirestoreError,
  sanitizeId,
} from '../firebase';
import {
  Cloud,
  Users,
  Video,
  Mic,
  Upload,
  Trash2,
  Search,
  Send,
  Clock,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Lock,
  HardDrive,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  LogIn,
  AlertCircle,
  Film,
} from 'lucide-react';

interface AnalystCommsHubProps {
  savedSessions: SavedSession[];
  onUpdateSessionMeta: (
    sessionId: string,
    updates: Partial<Pick<SavedSession, 'workflowStatus' | 'analystSummary' | 'mediaAssetId' | 'mediaUrl' | 'mediaBlobUrl' | 'simVideoAssetId' | 'simVideoUrl'>>
  ) => Promise<void> | void;
  onOpenInTranscriber: (sessionId?: string) => void;
  onSendVideoToFlightSim?: (videoUrl?: string, label?: string) => void;
}

const WORKFLOW_STEPS: { id: SessionWorkflowStatus; label: string; color: string }[] = [
  { id: 'recorded', label: 'Recorded', color: 'bg-slate-100 text-slate-700 border-slate-300' },
  { id: 'transcribed', label: 'Transcribed', color: 'bg-indigo-100 text-indigo-800 border-indigo-300' },
  { id: 'ready_for_analyst', label: 'Ready for Analyst', color: 'bg-amber-100 text-amber-900 border-amber-300' },
  { id: 'sim_linked', label: 'Sim Linked', color: 'bg-cyan-100 text-cyan-900 border-cyan-300' },
  { id: 'verified', label: 'Verified', color: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
];

const MESSAGE_TYPE_LABELS: Record<MessageType, { label: string; badge: string }> = {
  handoff: { label: 'Handoff', badge: 'bg-amber-100 text-amber-900 border-amber-200' },
  analyst_note: { label: 'Analyst Note', badge: 'bg-indigo-100 text-indigo-900 border-indigo-200' },
  question: { label: 'Question', badge: 'bg-blue-100 text-blue-900 border-blue-200' },
  verification: { label: 'Verification', badge: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
};

export const AnalystCommsHub: React.FC<AnalystCommsHubProps> = ({
  savedSessions,
  onUpdateSessionMeta,
  onOpenInTranscriber,
  onSendVideoToFlightSim,
}) => {
  const {
    user,
    authReady,
    cloudReady,
    isAdmin,
    memberRole,
    teamMembers,
    cloudSessions,
    cloudFlightShots,
    authError,
    cloudStatusMessage,
    isSigningIn,
    signInWithGoogle,
    updateMemberRole,
    saveSessionToCloud,
    postSessionMessage,
    deleteSessionMessage,
    syncTeamAccessToAllSessions,
  } = useFirebaseAuth();

  // Media Vault state
  const [vaultAssets, setVaultAssets] = useState<MediaAssetRecord[]>([]);
  const [vaultQuota, setVaultQuota] = useState<MediaVaultQuota | null>(null);
  const [isLoadingVault, setIsLoadingVault] = useState<boolean>(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const [vaultMessage, setVaultMessage] = useState<string | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [showVaultAssets, setShowVaultAssets] = useState<boolean>(true);
  const [uploadCategory, setUploadCategory] = useState<'interview' | 'simulation'>('interview');

  // Filter & Selection state
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterCohort, setFilterCohort] = useState<CohortId | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<SessionWorkflowStatus | 'all'>('all');
  const [selectedSessionId, setSelectedSessionId] = useState<string>(savedSessions[0]?.id || '');

  // Selected session collaboration state
  const [analystSummaryDraft, setAnalystSummaryDraft] = useState<string>('');
  const [isSavingSummary, setIsSavingSummary] = useState<boolean>(false);
  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const [messageBody, setMessageBody] = useState<string>('');
  const [messageType, setMessageType] = useState<MessageType>('handoff');
  const [timestampRef, setTimestampRef] = useState<string>('');
  const [isSendingMessage, setIsSendingMessage] = useState<boolean>(false);
  const [teamActionStatus, setTeamActionStatus] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaPlayerRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);

  const fetchMediaVault = useCallback(async () => {
    setIsLoadingVault(true);
    setVaultError(null);
    try {
      const res = await fetch('/api/media');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setVaultAssets(Array.isArray(data.assets) ? data.assets : []);
      setVaultQuota(data.quota || null);
    } catch (err: any) {
      setVaultError(err?.message || 'Unable to load persistent media vault.');
    } finally {
      setIsLoadingVault(false);
    }
  }, []);

  useEffect(() => {
    void fetchMediaVault();
  }, [fetchMediaVault]);

  // Keep selected session valid when sessions list updates
  useEffect(() => {
    if (savedSessions.length > 0 && !savedSessions.some((s) => s.id === selectedSessionId)) {
      setSelectedSessionId(savedSessions[0].id);
    }
  }, [savedSessions, selectedSessionId]);

  const selectedSession = savedSessions.find((s) => s.id === selectedSessionId) || null;

  useEffect(() => {
    setAnalystSummaryDraft(selectedSession?.analystSummary || '');
  }, [selectedSession?.id, selectedSession?.analystSummary]);

  // Real-time Firestore listener for selected session's Interviewer <-> Analyst thread
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !cloudReady || !selectedSession) {
      setMessages([]);
      return;
    }

    const safeSessionId = sanitizeId(selectedSession.id, 'session');
    const isInCloud = cloudSessions.some((cs) => sanitizeId(cs.id, 'session') === safeSessionId);
    if (!isInCloud) {
      setMessages([]);
      return;
    }

    const msgsPath = `studies/${STUDY_ID}/sessions/${safeSessionId}/messages`;
    const isBootstrappedAdmin = user.email?.toLowerCase() === 'mlfdavis42@gmail.com';
    const msgsQuery = isBootstrappedAdmin
      ? collection(db, 'studies', STUDY_ID, 'sessions', safeSessionId, 'messages')
      : query(
          collection(db, 'studies', STUDY_ID, 'sessions', safeSessionId, 'messages'),
          where('sharedWithUids', 'array-contains', user.uid)
        );

    const unsubscribe = onSnapshot(
      msgsQuery,
      (snapshot) => {
        const list: SessionMessage[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            const createdMs =
              data.createdAt && typeof data.createdAt.toMillis === 'function'
                ? data.createdAt.toMillis()
                : Date.now();
            return {
              id: String(data.id || d.id),
              studyId: String(data.studyId || STUDY_ID),
              sessionId: String(data.sessionId || safeSessionId),
              authorId: String(data.authorId || ''),
              ownerId: String(data.ownerId || ''),
              authorName: String(data.authorName || 'Team Member'),
              authorRole: (data.authorRole as TeamRole) || 'analyst',
              messageType: (data.messageType as MessageType) || 'analyst_note',
              body: String(data.body || ''),
              timestampRef: data.timestampRef,
              sharedWithUids: Array.isArray(data.sharedWithUids) ? data.sharedWithUids : [],
              createdAtMs: createdMs,
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setMessages(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, msgsPath, { rethrow: false });
      }
    );

    return () => unsubscribe();
  }, [authReady, user, cloudReady, selectedSession, cloudSessions]);

  // Filter sessions across cohorts, status, and transcript/notes keywords
  const filteredSessions = savedSessions.filter((s) => {
    if (filterCohort !== 'all' && s.cohortId !== filterCohort) return false;
    const status = s.workflowStatus || (s.aiAnalysis ? 'transcribed' : 'recorded');
    if (filterStatus !== 'all' && status !== filterStatus) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const inParticipant = (s.participantName || '').toLowerCase().includes(q);
      const inCohort = (s.cohortName || '').toLowerCase().includes(q);
      const inNotes = (s.notes || '').toLowerCase().includes(q);
      const inSummary = (s.analystSummary || '').toLowerCase().includes(q);
      const inTranscript = (s.aiAnalysis?.verbatimTranscript || []).some((t) =>
        t.text.toLowerCase().includes(q)
      );
      if (!inParticipant && !inCohort && !inNotes && !inSummary && !inTranscript) {
        return false;
      }
    }
    return true;
  });

  // Upload media file directly to persistent /api/media/upload vault
  const handleVaultFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingMedia(true);
    setVaultError(null);
    setVaultMessage(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('category', uploadCategory);
      formData.append('mimeType', file.type || 'video/webm');
      if (selectedSession) {
        formData.append('sessionId', selectedSession.id);
        formData.append('participantName', selectedSession.participantName || 'Participant');
        formData.append('cohortId', selectedSession.cohortId);
      }

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.asset) {
        throw new Error(json.error || `Upload failed (HTTP ${res.status})`);
      }

      const asset: MediaAssetRecord = json.asset;
      setVaultMessage(`Stored "${asset.originalName}" (${asset.sizeMb} MB) in Persistent Vault.`);

      // Attach to currently selected session if applicable
      if (selectedSession) {
        if (uploadCategory === 'interview') {
          await onUpdateSessionMeta(selectedSession.id, {
            mediaAssetId: asset.id,
            mediaUrl: asset.url,
            mediaBlobUrl: asset.url,
          });
        } else {
          await onUpdateSessionMeta(selectedSession.id, {
            simVideoAssetId: asset.id,
            simVideoUrl: asset.url,
            workflowStatus: 'sim_linked',
          });
        }
      }

      await fetchMediaVault();
    } catch (err: any) {
      setVaultError(err?.message || 'Failed to upload media asset.');
    } finally {
      setIsUploadingMedia(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteVaultAsset = async (assetId: string) => {
    setVaultError(null);
    try {
      const res = await fetch(`/api/media/${assetId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setVaultMessage('Removed media asset from vault.');
      await fetchMediaVault();
    } catch (err: any) {
      setVaultError(err?.message || 'Unable to delete media asset.');
    }
  };

  const handleSeekMedia = (ts: string) => {
    if (!mediaPlayerRef.current) return;
    const parts = ts.split(':').map(Number);
    let secs = 0;
    if (parts.length === 2 && !parts.some(isNaN)) {
      secs = parts[0] * 60 + parts[1];
    } else if (parts.length === 3 && !parts.some(isNaN)) {
      secs = parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    mediaPlayerRef.current.currentTime = secs;
    mediaPlayerRef.current.play().catch(() => {});
  };

  const handleWorkflowChange = async (newStatus: SessionWorkflowStatus) => {
    if (!selectedSession) return;
    await onUpdateSessionMeta(selectedSession.id, { workflowStatus: newStatus });
  };

  const handleSaveSummary = async () => {
    if (!selectedSession) return;
    setIsSavingSummary(true);
    try {
      await onUpdateSessionMeta(selectedSession.id, { analystSummary: analystSummaryDraft });
      setTeamActionStatus('Analyst summary saved.');
      setTimeout(() => setTeamActionStatus(null), 2500);
    } finally {
      setIsSavingSummary(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession || !messageBody.trim()) return;
    setIsSendingMessage(true);
    try {
      // Ensure session exists in cloud before posting a subcollection message
      const safeId = sanitizeId(selectedSession.id, 'session');
      const existsInCloud = cloudSessions.some((cs) => sanitizeId(cs.id, 'session') === safeId);
      if (!existsInCloud) {
        await saveSessionToCloud(selectedSession);
      }
      const ok = await postSessionMessage({
        sessionId: selectedSession.id,
        sessionOwnerId: selectedSession.ownerId || user?.uid || '',
        sessionSharedWithUids: selectedSession.sharedWithUids,
        messageType,
        body: messageBody.trim(),
        timestampRef: timestampRef.trim() || undefined,
      });
      if (ok) {
        setMessageBody('');
        setTimestampRef('');
      }
    } finally {
      setIsSendingMessage(false);
    }
  };

  const handleSyncTeamAccess = async () => {
    const count = await syncTeamAccessToAllSessions();
    setTeamActionStatus(
      count > 0
        ? `Synced team access across ${count} cloud session(s).`
        : 'All cloud sessions already include active team members.'
    );
    setTimeout(() => setTeamActionStatus(null), 3500);
  };

  const handlePushLocalSessionsToCloud = async () => {
    if (!cloudReady) return;
    let pushed = 0;
    for (const s of savedSessions) {
      const safeId = sanitizeId(s.id, 'session');
      if (!cloudSessions.some((cs) => sanitizeId(cs.id, 'session') === safeId)) {
        const ok = await saveSessionToCloud(s);
        if (ok) pushed += 1;
      }
    }
    setTeamActionStatus(
      pushed > 0
        ? `Synced ${pushed} local session(s) to Cloud Firestore.`
        : 'All local sessions are already synced to Cloud Firestore.'
    );
    setTimeout(() => setTeamActionStatus(null), 3500);
  };

  const selectedMediaUrl =
    selectedSession?.mediaUrl ||
    selectedSession?.mediaBlobUrl ||
    (selectedSession?.mediaAssetId ? `/api/media/${selectedSession.mediaAssetId}` : undefined);

  const selectedWorkflow: SessionWorkflowStatus =
    selectedSession?.workflowStatus || (selectedSession?.aiAnalysis ? 'transcribed' : 'recorded');

  const isLockedVerified = selectedWorkflow === 'verified' && !isAdmin;

  const phase1InterviewsCompleted = Math.max(savedSessions.length, vaultQuota?.interviewCount || 0);
  const phase1ProgressPct = Math.min(100, Math.round((phase1InterviewsCompleted / 5) * 100));

  return (
    <div className="space-y-4">
      {/* 1. Phase 1 Cloud Identity & Engineering Design Team Command Bar */}
      <div className="border border-slate-200 rounded-2xl p-4 bg-white shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900">
                  Phase 1 Cloud Workspace · Interviewer ↔ Analyst Hub
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {cloudReady ? 'Firestore Live (us-west1)' : 'Local Mode'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                5-Interview Trial (Free Tier) · Persistent Range-Streaming Media Vault · Real-Time Handoff Threads
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!user ? (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={isSigningIn}
                className="px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{isSigningIn ? 'Signing In...' : 'Sign In with Google'}</span>
              </button>
            ) : (
              <>
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
                  <span className="text-slate-500 font-medium">Role:</span>
                  <select
                    value={memberRole}
                    onChange={(e) => updateMemberRole(e.target.value as TeamRole)}
                    className="bg-transparent font-bold text-slate-900 focus:outline-none cursor-pointer"
                  >
                    <option value="interviewer">Interviewer</option>
                    <option value="analyst">Analyst</option>
                    {isAdmin && <option value="admin">Admin (Lead)</option>}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handlePushLocalSessionsToCloud}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Sync Local to Cloud</span>
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleSyncTeamAccess}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Sync Team Access</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {(authError || cloudStatusMessage || teamActionStatus) && (
          <div className="space-y-1.5">
            {authError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}
            {cloudStatusMessage && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{cloudStatusMessage}</span>
              </div>
            )}
            {teamActionStatus && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{teamActionStatus}</span>
              </div>
            )}
          </div>
        )}

        {/* Quick Phase 1 Telemetry Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Phase 1 Trial Target</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {phase1InterviewsCompleted} <span className="text-xs font-normal text-slate-500">/ 5 Interviews</span>
            </div>
            <div className="w-full h-1.5 bg-slate-200 rounded-full mt-1.5 overflow-hidden">
              <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${phase1ProgressPct}%` }} />
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Persistent Media Vault</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {vaultQuota ? `${vaultQuota.totalMb.toFixed(1)} MB` : '0.0 MB'}{' '}
              <span className="text-xs font-normal text-slate-500">/ 5 GB Free</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-1">
              Phase 2 Scale Path: 15 interviews (25 GB)
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Cloud Synced Records</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {cloudSessions.length}{' '}
              <span className="text-xs font-normal text-slate-500">
                Sessions · {cloudFlightShots.length} Shots
              </span>
            </div>
            <div className="text-[10px] text-slate-500 mt-1">
              {user ? `Signed in as ${user.displayName || user.email}` : 'Sign in to enable live sync'}
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Active Team Members</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {teamMembers.length || (user ? 1 : 0)}{' '}
              <span className="text-xs font-normal text-slate-500">Authorized</span>
            </div>
            <div className="text-[10px] text-slate-500 mt-1 truncate">
              {teamMembers.length > 0
                ? teamMembers.map((m) => `${m.displayName.split(' ')[0]} (${m.role})`).join(', ')
                : 'Interviewer · Analyst · Admin'}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Persistent Media Vault Bar (Range-Streaming Video/Audio Storage) */}
      <div className="border border-slate-200 rounded-2xl p-4 bg-white shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-emerald-800" />
            <h4 className="text-xs sm:text-sm font-bold text-slate-900">
              Persistent Video &amp; Audio Vault ({vaultAssets.length} Assets · HTTP 206 Range Streaming)
            </h4>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setUploadCategory('interview');
                fileInputRef.current?.click();
              }}
              disabled={isUploadingMedia}
              className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isUploadingMedia && uploadCategory === 'interview' ? 'Uploading...' : 'Upload Interview Video'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUploadCategory('simulation');
                fileInputRef.current?.click();
              }}
              disabled={isUploadingMedia}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Film className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isUploadingMedia && uploadCategory === 'simulation' ? 'Uploading...' : 'Upload Hub 2 Swing Clip'}</span>
            </button>

            <button
              type="button"
              onClick={fetchMediaVault}
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              title="Refresh Media Vault"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingVault ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setShowVaultAssets((prev) => !prev)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
            >
              {showVaultAssets ? 'Hide Assets' : 'Show Assets'}
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*,audio/*,.webm,.mp4,.mov,.m4a,.wav,.mp3"
          onChange={handleVaultFileUpload}
          className="hidden"
        />

        {vaultMessage && (
          <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{vaultMessage}</span>
          </div>
        )}
        {vaultError && (
          <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{vaultError}</span>
          </div>
        )}

        {showVaultAssets && (
          vaultAssets.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
              No video or audio assets stored yet. Record an interview in the Live Interview tab or upload a clip above — assets persist across reloads and devices.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
              {vaultAssets.map((asset) => (
                <div
                  key={asset.id}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          asset.category === 'simulation'
                            ? 'bg-cyan-100 text-cyan-900'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {asset.category === 'simulation' ? 'Hub 2 Sim' : 'Interview'}
                      </span>
                      <span className="font-semibold text-slate-900 truncate">{asset.originalName}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                      {asset.sizeMb} MB · {asset.participantName || 'Unassigned'} · {new Date(asset.createdAt).toLocaleDateString()}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {onSendVideoToFlightSim && (
                      <button
                        type="button"
                        onClick={() => onSendVideoToFlightSim(asset.url, asset.originalName)}
                        className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-cyan-300 text-[10px] font-bold cursor-pointer"
                        title="Open this clip in Hub 2 Ball Flight Simulator"
                      >
                        Hub 2
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteVaultAsset(asset.id)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete asset"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* 3. Main Two-Column Cross-Hub Retrieval + Live Interviewer <-> Analyst Thread */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Searchable Cross-Hub Session Retrieval */}
        <div className="lg:col-span-5 border border-slate-200 rounded-2xl p-4 bg-white shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs sm:text-sm font-bold text-slate-900">
              Cross-Hub Session Retrieval ({filteredSessions.length})
            </h4>
            <span className="text-[10px] text-slate-500 font-medium">Click to inspect &amp; message</span>
          </div>

          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search participant, notes, summary, or transcript..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={filterCohort}
                onChange={(e) => setFilterCohort(e.target.value as CohortId | 'all')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50 text-slate-800 font-medium"
              >
                <option value="all">All 5 Cohorts</option>
                {(Object.keys(COHORTS_DATA) as CohortId[]).map((cid) => (
                  <option key={cid} value={cid}>
                    {COHORTS_DATA[cid].shortLabel}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as SessionWorkflowStatus | 'all')}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50 text-slate-800 font-medium"
              >
                <option value="all">All Statuses</option>
                {WORKFLOW_STEPS.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {filteredSessions.length === 0 ? (
              <div className="p-6 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                No matching interview sessions yet. Record and save a session in the Interview tab to start Analyst review.
              </div>
            ) : (
              filteredSessions.map((session) => {
                const isSelected = session.id === selectedSession?.id;
                const status = session.workflowStatus || (session.aiAnalysis ? 'transcribed' : 'recorded');
                const stepMeta = WORKFLOW_STEPS.find((w) => w.id === status) || WORKFLOW_STEPS[0];
                const hasPermanentMedia = Boolean(
                  session.mediaUrl?.startsWith('/api/media/') ||
                    session.mediaBlobUrl?.startsWith('/api/media/') ||
                    session.mediaAssetId
                );

                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => setSelectedSessionId(session.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-500/30'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {session.participantName || 'Ad-Hoc Participant'}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {session.cohortName} · {Math.floor(session.recordedSeconds / 60)}m {session.recordedSeconds % 60}s
                        </div>
                      </div>
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded border shrink-0 ${stepMeta.color}`}>
                        {stepMeta.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
                      <span className="flex items-center gap-1">
                        {hasPermanentMedia ? (
                          <span className="text-emerald-700 font-semibold">Vault Media Ready</span>
                        ) : session.mediaBlobUrl ? (
                          <span className="text-amber-700 font-semibold">Local Media</span>
                        ) : (
                          <span>Notes Only</span>
                        )}
                        {session.aiAnalysis && <span>· AI Transcribed</span>}
                      </span>
                      <span>{new Date(session.timestamp).toLocaleDateString()}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Selected Session Player, Workflow Pipeline & Real-Time Comms Thread */}
        <div className="lg:col-span-7 space-y-4">
          {!selectedSession ? (
            <div className="border border-slate-200 rounded-2xl p-10 bg-white text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">Select an Interview Session</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Choose a saved interview from the retrieval list on the left to play back Range-streamed media, update its handoff status, or chat with the Analyst in real time.
              </p>
            </div>
          ) : (
            <>
              {/* Session Header, Player & Workflow Pipeline */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-white shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-slate-900">
                        {selectedSession.participantName || 'Participant'}
                      </h4>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {selectedSession.cohortName}
                      </span>
                      {isLockedVerified && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Verified Lock
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Session ID: <span className="font-mono">{selectedSession.id}</span> · {selectedSession.questionsAnswered}/{selectedSession.totalQuestions} Questions
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onOpenInTranscriber(selectedSession.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>AI Transcriber</span>
                    </button>
                    {onSendVideoToFlightSim && (
                      <button
                        type="button"
                        onClick={() =>
                          onSendVideoToFlightSim(
                            selectedSession.simVideoUrl || selectedMediaUrl,
                            `${selectedSession.participantName || 'Participant'} (${selectedSession.cohortName})`
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-cyan-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span>Send to Hub 2</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline HTTP 206 Range-Streaming Player */}
                {selectedMediaUrl ? (
                  <div className="bg-slate-950 rounded-xl p-2 space-y-1.5">
                    {selectedSession.mediaType === 'voice_only' ? (
                      <div className="py-4 px-3 flex flex-col items-center gap-2 text-white">
                        <Mic className="w-6 h-6 text-emerald-400" />
                        <audio ref={mediaPlayerRef as any} src={selectedMediaUrl} controls className="w-full" />
                      </div>
                    ) : (
                      <video
                        ref={mediaPlayerRef as any}
                        src={selectedMediaUrl}
                        controls
                        className="w-full max-h-56 rounded-lg bg-black object-contain"
                      />
                    )}
                    <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                      <span>Click any timestamp pill in the Analyst thread below to seek instantly.</span>
                      <span className="font-mono text-emerald-400">
                        {selectedMediaUrl.startsWith('/api/media/') ? 'Persistent Vault Stream' : 'Local Preview'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-slate-400" />
                      <span>No persistent video linked to this session yet.</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadCategory('interview');
                        fileInputRef.current?.click();
                      }}
                      className="text-emerald-800 font-bold underline cursor-pointer shrink-0"
                    >
                      Attach Video
                    </button>
                  </div>
                )}

                {/* Workflow Status Pipeline */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                    Interviewer → Analyst Workflow Status
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {WORKFLOW_STEPS.map((step) => {
                      const active = selectedWorkflow === step.id;
                      return (
                        <button
                          key={step.id}
                          type="button"
                          disabled={isLockedVerified}
                          onClick={() => handleWorkflowChange(step.id)}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {step.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Analyst Summary Box */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                      Analyst Verification Summary
                    </label>
                    <button
                      type="button"
                      disabled={isSavingSummary || isLockedVerified}
                      onClick={handleSaveSummary}
                      className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 underline cursor-pointer disabled:opacity-50"
                    >
                      {isSavingSummary ? 'Saving...' : 'Save Summary'}
                    </button>
                  </div>
                  <textarea
                    value={analystSummaryDraft}
                    disabled={isLockedVerified}
                    onChange={(e) => setAnalystSummaryDraft(e.target.value)}
                    placeholder="Summarize key validated friction points, ball resistance cues, and Hub 2 simulation takeaways..."
                    className="w-full min-h-[68px] p-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-700 disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Real-Time Interviewer <-> Analyst Communication Thread */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-white shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-indigo-700" />
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                      Real-Time Interviewer ↔ Analyst Thread
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500">
                    {cloudReady ? `${messages.length} synced message(s)` : 'Sign in to post'}
                  </span>
                </div>

                {!user ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
                    <p className="text-xs text-slate-600">
                      Sign in with Google to exchange live timestamped handoff notes and verification questions with the Analyst.
                    </p>
                    <button
                      type="button"
                      onClick={signInWithGoogle}
                      className="px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Sign In with Google</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {messages.length === 0 ? (
                        <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                          No handoff messages yet. Post a note below (optionally tagged with a video timestamp like <span className="font-mono">02:15</span>).
                        </div>
                      ) : (
                        messages.map((msg) => {
                          const typeMeta = MESSAGE_TYPE_LABELS[msg.messageType] || MESSAGE_TYPE_LABELS.analyst_note;
                          const canDelete = isAdmin || msg.authorId === user.uid;
                          return (
                            <div
                              key={msg.id}
                              className="p-3 rounded-xl bg-slate-50 border border-slate-200/90 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-slate-900">{msg.authorName}</span>
                                  <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                                    {msg.authorRole}
                                  </span>
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${typeMeta.badge}`}>
                                    {typeMeta.label}
                                  </span>
                                  {msg.timestampRef && (
                                    <button
                                      type="button"
                                      onClick={() => handleSeekMedia(msg.timestampRef!)}
                                      className="text-[10px] font-mono font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-1.5 py-0.5 rounded flex items-center gap-0.5 cursor-pointer"
                                      title="Jump video player to this timestamp"
                                    >
                                      <Clock className="w-2.5 h-2.5" />
                                      <span>{msg.timestampRef}</span>
                                    </button>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-[10px] text-slate-400">
                                  <span>{new Date(msg.createdAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                  {canDelete && (
                                    <button
                                      type="button"
                                      onClick={() => deleteSessionMessage(selectedSession.id, msg.id)}
                                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                      title="Delete message"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                              <p className="text-slate-800 leading-relaxed whitespace-pre-wrap">{msg.body}</p>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <form onSubmit={handleSendMessage} className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-2 flex-wrap">
                        <select
                          value={messageType}
                          onChange={(e) => setMessageType(e.target.value as MessageType)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50 font-semibold text-slate-800"
                        >
                          <option value="handoff">Handoff</option>
                          <option value="analyst_note">Analyst Note</option>
                          <option value="question">Question</option>
                          <option value="verification">Verification</option>
                        </select>

                        <input
                          type="text"
                          value={timestampRef}
                          onChange={(e) => setTimestampRef(e.target.value)}
                          placeholder="Video time (e.g. 04:18)"
                          className="w-36 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-600"
                        />
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={messageBody}
                          onChange={(e) => setMessageBody(e.target.value)}
                          placeholder="Write a handoff note, question, or verification update for the team..."
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-600"
                        />
                        <button
                          type="submit"
                          disabled={isSendingMessage || !messageBody.trim() || !cloudReady}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{isSendingMessage ? 'Sending...' : 'Send'}</span>
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
