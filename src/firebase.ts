import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  SavedSession,
  FlightShotTelemetry,
  TeamRole,
  MessageType,
  SessionWorkflowStatus,
} from './types';

// Initialize Firebase SDK with explicit provisioned Firestore database ID
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const STUDY_ID = 'golf-discovery-2026';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'mlfdavis42@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  options?: { rethrow?: boolean }
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (options?.rethrow !== false) {
    throw new Error(JSON.stringify(errInfo));
  }
  return errInfo;
}

// Validate Firestore connection on startup (per Firebase SDK reliability standard)
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: Firestore client reported offline.');
    }
    // Permission errors on test/connection are expected when default-deny rules are active.
  }
}
void testConnection();

// ============================================================================
// STRICT FIRESTORE PAYLOAD SANITIZERS (MATCH firestore.rules VERBATIM)
// ============================================================================

export function sanitizeId(raw: string, fallbackPrefix = 'rec'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 128);
  return cleaned.length >= 1 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
}

export function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

export function stripUndefinedDeep<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedDeep(item)).filter((item) => item !== undefined) as unknown as T;
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return input;
}

export function buildSharedUidList(ownerUid: string, extraUids: string[] = []): string[] {
  const set = new Set<string>();
  if (ownerUid) set.add(ownerUid);
  for (const uid of extraUids) {
    if (uid && uid.length <= 128) set.add(uid);
    if (set.size >= 10) break;
  }
  return Array.from(set).slice(0, 10);
}

const VALID_COHORTS = ['aspiring', 'novice', 'amateur', 'mid', 'coach'] as const;
const VALID_MODES = ['quick', 'full'] as const;
const VALID_MEDIA_TYPES = ['video_voice', 'voice_only', 'simulated'] as const;
const VALID_WORKFLOW_STATUSES: SessionWorkflowStatus[] = [
  'recorded',
  'transcribed',
  'ready_for_analyst',
  'sim_linked',
  'verified',
];

export function resolvePermanentMediaUrl(session: SavedSession): string | undefined {
  if (session.mediaUrl && session.mediaUrl.startsWith('/api/media/')) {
    return session.mediaUrl.slice(0, 512);
  }
  if (session.mediaBlobUrl && session.mediaBlobUrl.startsWith('/api/media/')) {
    return session.mediaBlobUrl.slice(0, 512);
  }
  if (session.mediaAssetId) {
    return `/api/media/${sanitizeId(session.mediaAssetId, 'media')}`.slice(0, 512);
  }
  return undefined;
}

export function extractMediaAssetIdFromUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const match = url.match(/^\/api\/media\/([a-zA-Z0-9_\-]+)$/);
  return match ? match[1] : undefined;
}

export function buildSessionCreatePayload(
  session: SavedSession,
  ownerUid: string,
  teamUids: string[]
): Record<string, unknown> {
  const sessionId = sanitizeId(session.id, 'session');
  const cohortId = VALID_COHORTS.includes(session.cohortId as any) ? session.cohortId : 'aspiring';
  const mode = VALID_MODES.includes(session.mode as any) ? session.mode : 'full';
  const mediaType = VALID_MEDIA_TYPES.includes(session.mediaType as any) ? session.mediaType : 'video_voice';
  const workflowStatus: SessionWorkflowStatus = VALID_WORKFLOW_STATUSES.includes(
    session.workflowStatus as SessionWorkflowStatus
  )
    ? (session.workflowStatus as SessionWorkflowStatus)
    : session.aiAnalysis
    ? 'transcribed'
    : 'recorded';

  const mediaUrl = resolvePermanentMediaUrl(session);
  const mediaAssetId =
    session.mediaAssetId || extractMediaAssetIdFromUrl(mediaUrl);

  const payload: Record<string, unknown> = {
    id: sessionId,
    studyId: STUDY_ID,
    ownerId: ownerUid,
    participantName: String(session.participantName || 'Ad-Hoc Participant').trim().slice(0, 120) || 'Participant',
    cohortId,
    cohortName: String(session.cohortName || 'Aspiring Golfer').trim().slice(0, 120) || 'Aspiring Golfer',
    mode,
    modeName: String(session.modeName || (mode === 'full' ? 'Full Interview' : 'Quick Interview'))
      .trim()
      .slice(0, 64),
    questionsAnswered: clampNumber(session.questionsAnswered, 0, 200, 0),
    totalQuestions: clampNumber(session.totalQuestions, 0, 200, 15),
    recordedSeconds: clampNumber(session.recordedSeconds, 0, 36000, 0),
    mediaType,
    notes: String(session.notes || '').slice(0, 20000),
    workflowStatus,
    sharedWithUids: buildSharedUidList(ownerUid, [...(session.sharedWithUids || []), ...teamUids]),
    timestamp: typeof session.timestamp === 'number' && Number.isFinite(session.timestamp) ? session.timestamp : Date.now(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (session.participantId) {
    payload.participantId = String(session.participantId).slice(0, 64);
  }
  if (mediaAssetId) {
    payload.mediaAssetId = String(mediaAssetId).slice(0, 128);
  }
  if (mediaUrl) {
    payload.mediaUrl = mediaUrl;
  }
  if (typeof session.mediaSizeKb === 'number' && Number.isFinite(session.mediaSizeKb)) {
    payload.mediaSizeKb = clampNumber(session.mediaSizeKb, 0, 2000000, 0);
  }
  if (session.simVideoAssetId) {
    payload.simVideoAssetId = String(session.simVideoAssetId).slice(0, 128);
  }
  if (session.simVideoUrl && session.simVideoUrl.startsWith('/api/media/')) {
    payload.simVideoUrl = session.simVideoUrl.slice(0, 512);
  }
  if (session.responses && typeof session.responses === 'object') {
    payload.responses = stripUndefinedDeep(session.responses);
  }
  if (session.aiAnalysis && typeof session.aiAnalysis === 'object') {
    payload.aiAnalysis = stripUndefinedDeep(session.aiAnalysis);
  }
  if (session.analystSummary !== undefined) {
    payload.analystSummary = String(session.analystSummary).slice(0, 5000);
  }

  return payload;
}

export function buildMessageCreatePayload(params: {
  id: string;
  sessionId: string;
  authorId: string;
  ownerId: string;
  authorName: string;
  authorRole: TeamRole;
  messageType: MessageType;
  body: string;
  timestampRef?: string;
  sharedWithUids: string[];
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: sanitizeId(params.id, 'msg'),
    studyId: STUDY_ID,
    sessionId: sanitizeId(params.sessionId, 'session'),
    authorId: params.authorId,
    ownerId: params.ownerId,
    authorName: String(params.authorName || 'Team Member').trim().slice(0, 120) || 'Team Member',
    authorRole: params.authorRole,
    messageType: params.messageType,
    body: String(params.body || '').trim().slice(0, 2000),
    sharedWithUids: buildSharedUidList(params.ownerId, [params.authorId, ...params.sharedWithUids]),
    createdAt: serverTimestamp(),
  };

  if (params.timestampRef && params.timestampRef.trim()) {
    payload.timestampRef = params.timestampRef.trim().slice(0, 24);
  }

  return payload;
}

const VALID_CLUBS = ['driver', 'wood3', 'iron7', 'wedge'] as const;
const VALID_DIMPLES = ['tour_332', 'low_drag_392', 'high_lift_318', 'resistance_flow_280'] as const;

export function buildFlightShotCreatePayload(
  shot: FlightShotTelemetry,
  ownerUid: string,
  teamUids: string[],
  sessionId?: string
): Record<string, unknown> {
  const shotId = sanitizeId(shot.id, 'shot');
  const clubKey = VALID_CLUBS.includes(shot.clubKey as any) ? shot.clubKey : 'driver';
  const dimpleProfile = VALID_DIMPLES.includes(shot.dimpleProfile as any) ? shot.dimpleProfile : 'tour_332';

  const payload: Record<string, unknown> = {
    id: shotId,
    studyId: STUDY_ID,
    ownerId: ownerUid,
    clubKey,
    clubName: String(shot.clubName || 'Driver').trim().slice(0, 64) || 'Driver',
    clubSpeed: clampNumber(shot.clubSpeed, 30, 180, 100),
    ballSpeed: clampNumber(shot.ballSpeed, 30, 250, 145),
    launchAngle: clampNumber(shot.launchAngle, 0, 65, 13.5),
    spinRate: clampNumber(shot.spinRate, 500, 15000, 2600),
    swingResistanceLbs: clampNumber(shot.swingResistanceLbs, 0, 10, 0),
    dimpleProfile,
    carry: clampNumber(shot.carry, 0, 500, 220),
    total: clampNumber(shot.total, 0, 550, 240),
    apex: clampNumber(shot.apex, 0, 200, 30),
    lateralYds: clampNumber(shot.lateralYds, -200, 200, 0),
    flightShape: String(shot.flightShape || 'Straight').trim().slice(0, 64) || 'Straight',
    source: shot.source === 'video_ai' ? 'video_ai' : 'manual',
    sharedWithUids: buildSharedUidList(ownerUid, teamUids),
    timestamp: typeof shot.timestamp === 'number' && Number.isFinite(shot.timestamp) ? shot.timestamp : Date.now(),
    createdAt: serverTimestamp(),
  };

  if (sessionId) {
    payload.sessionId = sanitizeId(sessionId, 'session');
  }
  if (shot.sourceLabel) {
    payload.sourceLabel = String(shot.sourceLabel).slice(0, 160);
  }

  return payload;
}
