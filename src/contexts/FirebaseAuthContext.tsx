import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  STUDY_ID,
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  handleFirestoreError,
  sanitizeId,
  buildSharedUidList,
  buildSessionCreatePayload,
  buildMessageCreatePayload,
  buildFlightShotCreatePayload,
  stripUndefinedDeep,
} from '../firebase';
import {
  SavedSession,
  FlightShotTelemetry,
  TeamRole,
  StudyMember,
  SessionWorkflowStatus,
  MessageType,
} from '../types';

export interface CloudFlightShotSummary {
  id: string;
  studyId: string;
  ownerId: string;
  sessionId?: string;
  clubKey: FlightShotTelemetry['clubKey'];
  clubName: string;
  clubSpeed: number;
  ballSpeed: number;
  launchAngle: number;
  spinRate: number;
  swingResistanceLbs: number;
  dimpleProfile: FlightShotTelemetry['dimpleProfile'];
  carry: number;
  total: number;
  apex: number;
  lateralYds: number;
  flightShape: string;
  source: 'manual' | 'video_ai';
  sourceLabel?: string;
  sharedWithUids: string[];
  timestamp: number;
}

interface FirebaseAuthContextValue {
  user: User | null;
  authReady: boolean;
  cloudReady: boolean;
  isAdmin: boolean;
  memberRole: TeamRole;
  teamMembers: StudyMember[];
  cloudSessions: SavedSession[];
  cloudFlightShots: CloudFlightShotSummary[];
  authError: string | null;
  cloudStatusMessage: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateMemberRole: (newRole: TeamRole) => Promise<void>;
  saveSessionToCloud: (session: SavedSession) => Promise<boolean>;
  updateSessionInCloud: (
    sessionId: string,
    updates: Partial<Pick<SavedSession, 'notes' | 'responses' | 'aiAnalysis' | 'mediaAssetId' | 'mediaUrl' | 'mediaSizeKb' | 'simVideoAssetId' | 'simVideoUrl' | 'workflowStatus' | 'analystSummary' | 'sharedWithUids'>>
  ) => Promise<boolean>;
  deleteSessionFromCloud: (sessionId: string) => Promise<boolean>;
  saveFlightShotToCloud: (shot: FlightShotTelemetry, sessionId?: string) => Promise<boolean>;
  postSessionMessage: (params: {
    sessionId: string;
    sessionOwnerId: string;
    sessionSharedWithUids?: string[];
    messageType: MessageType;
    body: string;
    timestampRef?: string;
  }) => Promise<boolean>;
  deleteSessionMessage: (sessionId: string, messageId: string) => Promise<boolean>;
  syncTeamAccessToAllSessions: () => Promise<number>;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export const FirebaseAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudReady, setCloudReady] = useState<boolean>(false);
  const [memberRole, setMemberRole] = useState<TeamRole>('interviewer');
  const [teamMembers, setTeamMembers] = useState<StudyMember[]>([]);
  const [cloudSessions, setCloudSessions] = useState<SavedSession[]>([]);
  const [cloudFlightShots, setCloudFlightShots] = useState<CloudFlightShotSummary[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudStatusMessage, setCloudStatusMessage] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);

  const isBootstrappedAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );

  const isAdmin = isBootstrappedAdmin || memberRole === 'admin';

  // 1. Observe Firebase Auth State
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setCloudReady(false);
        setTeamMembers([]);
        setCloudSessions([]);
        setCloudFlightShots([]);
        setMemberRole('interviewer');
        setCloudStatusMessage(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // 2. Bootstrap User Profile, Default Study (if Admin), and Study Membership
  useEffect(() => {
    if (!authReady || !user) return;
    if (!user.emailVerified) {
      setAuthError('Your Google account email must be verified to sync with Cloud Firestore.');
      return;
    }

    let cancelled = false;

    async function bootstrapWorkspace() {
      if (!user) return;
      setAuthError(null);
      const displayName = (user.displayName || user.email?.split('@')[0] || 'Researcher').slice(0, 120);
      const email = (user.email || 'user@example.com').slice(0, 254);
      const defaultRole: TeamRole = isBootstrappedAdmin ? 'admin' : 'analyst';

      try {
        // 2a. Ensure private user profile exists
        const profilePath = `users/${user.uid}/private/profile`;
        const profileRef = doc(db, 'users', user.uid, 'private', 'profile');
        try {
          const profileSnap = await getDoc(profileRef);
          if (!profileSnap.exists()) {
            await setDoc(profileRef, {
              uid: user.uid,
              email,
              displayName,
              preferredRole: defaultRole,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            const pData = profileSnap.data();
            if (pData?.preferredRole && !cancelled) {
              setMemberRole(pData.preferredRole as TeamRole);
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, profilePath, { rethrow: false });
        }

        // 2b. Ensure default study document exists (Admin creates if missing)
        const studyPath = `studies/${STUDY_ID}`;
        const studyRef = doc(db, 'studies', STUDY_ID);
        let studyExists = false;
        try {
          const studySnap = await getDoc(studyRef);
          studyExists = studySnap.exists();
        } catch {
          // Non-member might get permission-denied before joining; handle below
          studyExists = false;
        }

        if (!studyExists && isBootstrappedAdmin) {
          try {
            await setDoc(studyRef, {
              studyId: STUDY_ID,
              title: 'Golf Discovery Studio — Phase 1 Engineering Design Trial',
              ownerId: user.uid,
              phase: 'phase1_trial_5',
              targetInterviews: 5,
              storageQuotaGb: 5,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            studyExists = true;
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, studyPath, { rethrow: false });
          }
        }

        // 2c. Ensure study membership record exists for this user
        const memberPath = `studies/${STUDY_ID}/members/${user.uid}`;
        const memberRef = doc(db, 'studies', STUDY_ID, 'members', user.uid);
        try {
          const memberSnap = await getDoc(memberRef);
          if (!memberSnap.exists()) {
            await setDoc(memberRef, {
              uid: user.uid,
              studyId: STUDY_ID,
              displayName,
              role: defaultRole,
              active: true,
              joinedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            if (!cancelled) setMemberRole(defaultRole);
          } else {
            const mData = memberSnap.data();
            if (mData?.role && !cancelled) {
              setMemberRole(mData.role as TeamRole);
            }
          }
          if (!cancelled) {
            setCloudReady(true);
            setCloudStatusMessage(null);
          }
        } catch (err: any) {
          handleFirestoreError(err, OperationType.WRITE, memberPath, { rethrow: false });
          if (!cancelled) {
            setCloudStatusMessage(
              'Waiting for Lead Admin (mlfdavis42@gmail.com) to initialize the study workspace.'
            );
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setAuthError(err?.message || 'Unable to initialize cloud study workspace.');
        }
      }
    }

    void bootstrapWorkspace();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, isBootstrappedAdmin]);

  // 3. Attach Real-Time Firestore Listeners ONLY after authReady && user && cloudReady
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !cloudReady) return;

    const membersPath = `studies/${STUDY_ID}/members`;
    const membersQuery = isBootstrappedAdmin
      ? collection(db, 'studies', STUDY_ID, 'members')
      : query(collection(db, 'studies', STUDY_ID, 'members'), where('uid', '==', user.uid));

    const unsubMembers = onSnapshot(
      membersQuery,
      (snapshot) => {
        const list: StudyMember[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            studyId: String(data.studyId || STUDY_ID),
            displayName: String(data.displayName || 'Team Member'),
            role: (data.role as TeamRole) || 'analyst',
            active: Boolean(data.active),
          };
        });
        setTeamMembers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, membersPath, { rethrow: false });
      }
    );

    const sessionsPath = `studies/${STUDY_ID}/sessions`;
    const sessionsQuery = isBootstrappedAdmin
      ? collection(db, 'studies', STUDY_ID, 'sessions')
      : query(
          collection(db, 'studies', STUDY_ID, 'sessions'),
          where('sharedWithUids', 'array-contains', user.uid)
        );

    const unsubSessions = onSnapshot(
      sessionsQuery,
      (snapshot) => {
        const list: SavedSession[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            const permanentUrl = data.mediaUrl || (data.mediaAssetId ? `/api/media/${data.mediaAssetId}` : undefined);
            return {
              id: String(data.id || d.id),
              participantId: data.participantId,
              participantName: data.participantName || 'Participant',
              cohortId: data.cohortId || 'aspiring',
              cohortName: data.cohortName || 'Aspiring Golfer',
              mode: data.mode || 'full',
              modeName: data.modeName || 'Full Interview',
              questionsAnswered: Number(data.questionsAnswered || 0),
              totalQuestions: Number(data.totalQuestions || 0),
              recordedSeconds: Number(data.recordedSeconds || 0),
              mediaType: data.mediaType || 'video_voice',
              mediaBlobUrl: permanentUrl,
              mediaAssetId: data.mediaAssetId,
              mediaUrl: permanentUrl,
              mediaSizeKb: data.mediaSizeKb,
              simVideoAssetId: data.simVideoAssetId,
              simVideoUrl: data.simVideoUrl,
              notes: String(data.notes || ''),
              responses: data.responses || {},
              aiAnalysis: data.aiAnalysis,
              workflowStatus: (data.workflowStatus as SessionWorkflowStatus) || 'recorded',
              analystSummary: data.analystSummary || '',
              ownerId: data.ownerId,
              sharedWithUids: Array.isArray(data.sharedWithUids) ? data.sharedWithUids : [],
              timestamp: Number(data.timestamp || Date.now()),
            } as SavedSession;
          })
          .sort((a, b) => b.timestamp - a.timestamp);
        setCloudSessions(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, sessionsPath, { rethrow: false });
      }
    );

    const shotsPath = `studies/${STUDY_ID}/flightShots`;
    const shotsQuery = isBootstrappedAdmin
      ? collection(db, 'studies', STUDY_ID, 'flightShots')
      : query(
          collection(db, 'studies', STUDY_ID, 'flightShots'),
          where('sharedWithUids', 'array-contains', user.uid)
        );

    const unsubShots = onSnapshot(
      shotsQuery,
      (snapshot) => {
        const list: CloudFlightShotSummary[] = snapshot.docs
          .map((d) => d.data() as CloudFlightShotSummary)
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        setCloudFlightShots(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, shotsPath, { rethrow: false });
      }
    );

    return () => {
      unsubMembers();
      unsubSessions();
      unsubShots();
    };
  }, [authReady, user, cloudReady, isBootstrappedAdmin]);

  // 4. Auth Actions
  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setAuthError(err?.message || 'Google Sign-In failed. Please try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const updateMemberRole = useCallback(
    async (newRole: TeamRole) => {
      if (!user || !cloudReady) return;
      const effectiveRole: TeamRole = newRole === 'admin' && !isAdmin ? 'analyst' : newRole;
      const memberPath = `studies/${STUDY_ID}/members/${user.uid}`;
      try {
        await updateDoc(doc(db, 'studies', STUDY_ID, 'members', user.uid), {
          role: effectiveRole,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'users', user.uid, 'private', 'profile'), {
          preferredRole: effectiveRole,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        setMemberRole(effectiveRole);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, memberPath, { rethrow: false });
        setAuthError('Could not update role. Only Admin can assign Admin role.');
      }
    },
    [user, cloudReady, isAdmin]
  );

  // 5. Cloud Session CRUD
  const saveSessionToCloud = useCallback(
    async (session: SavedSession): Promise<boolean> => {
      if (!user || !cloudReady) return false;
      const sessionId = sanitizeId(session.id, 'session');
      const sessionPath = `studies/${STUDY_ID}/sessions/${sessionId}`;
      const sessionRef = doc(db, 'studies', STUDY_ID, 'sessions', sessionId);
      const activeTeamUids = teamMembers.filter((m) => m.active).map((m) => m.uid);

      try {
        const existingSnap = await getDoc(sessionRef);
        if (!existingSnap.exists()) {
          const payload = buildSessionCreatePayload(session, user.uid, activeTeamUids);
          await setDoc(sessionRef, payload);
        } else {
          const updatePatch: Record<string, unknown> = {
            notes: String(session.notes || '').slice(0, 20000),
            updatedAt: serverTimestamp(),
          };
          if (session.responses) updatePatch.responses = stripUndefinedDeep(session.responses);
          if (session.aiAnalysis) updatePatch.aiAnalysis = stripUndefinedDeep(session.aiAnalysis);
          if (session.mediaAssetId) updatePatch.mediaAssetId = session.mediaAssetId.slice(0, 128);
          if (session.mediaUrl && session.mediaUrl.startsWith('/api/media/')) {
            updatePatch.mediaUrl = session.mediaUrl.slice(0, 512);
          }
          if (typeof session.mediaSizeKb === 'number') {
            updatePatch.mediaSizeKb = Math.max(0, Math.min(2000000, session.mediaSizeKb));
          }
          if (session.workflowStatus) {
            updatePatch.workflowStatus = session.workflowStatus;
          }
          await updateDoc(sessionRef, updatePatch);
        }
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, sessionPath, { rethrow: false });
        return false;
      }
    },
    [user, cloudReady, teamMembers]
  );

  const updateSessionInCloud = useCallback(
    async (
      sessionId: string,
      updates: Partial<
        Pick<
          SavedSession,
          | 'notes'
          | 'responses'
          | 'aiAnalysis'
          | 'mediaAssetId'
          | 'mediaUrl'
          | 'mediaSizeKb'
          | 'simVideoAssetId'
          | 'simVideoUrl'
          | 'workflowStatus'
          | 'analystSummary'
          | 'sharedWithUids'
        >
      >
    ): Promise<boolean> => {
      if (!user || !cloudReady) return false;
      const safeId = sanitizeId(sessionId, 'session');
      const sessionPath = `studies/${STUDY_ID}/sessions/${safeId}`;
      const sessionRef = doc(db, 'studies', STUDY_ID, 'sessions', safeId);

      try {
        const patch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (updates.notes !== undefined) patch.notes = String(updates.notes).slice(0, 20000);
        if (updates.responses !== undefined) patch.responses = stripUndefinedDeep(updates.responses);
        if (updates.aiAnalysis !== undefined) patch.aiAnalysis = stripUndefinedDeep(updates.aiAnalysis);
        if (updates.mediaAssetId !== undefined) patch.mediaAssetId = String(updates.mediaAssetId).slice(0, 128);
        if (updates.mediaUrl !== undefined && updates.mediaUrl.startsWith('/api/media/')) {
          patch.mediaUrl = updates.mediaUrl.slice(0, 512);
        }
        if (updates.mediaSizeKb !== undefined) {
          patch.mediaSizeKb = Math.max(0, Math.min(2000000, updates.mediaSizeKb));
        }
        if (updates.simVideoAssetId !== undefined) {
          patch.simVideoAssetId = String(updates.simVideoAssetId).slice(0, 128);
        }
        if (updates.simVideoUrl !== undefined && updates.simVideoUrl.startsWith('/api/media/')) {
          patch.simVideoUrl = updates.simVideoUrl.slice(0, 512);
        }
        if (updates.workflowStatus !== undefined) patch.workflowStatus = updates.workflowStatus;
        if (updates.analystSummary !== undefined) {
          patch.analystSummary = String(updates.analystSummary).slice(0, 5000);
        }
        if (updates.sharedWithUids !== undefined) {
          patch.sharedWithUids = updates.sharedWithUids.slice(0, 10);
        }

        await updateDoc(sessionRef, patch);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, sessionPath, { rethrow: false });
        return false;
      }
    },
    [user, cloudReady]
  );

  const deleteSessionFromCloud = useCallback(
    async (sessionId: string): Promise<boolean> => {
      if (!user || !cloudReady) return false;
      const safeId = sanitizeId(sessionId, 'session');
      const sessionPath = `studies/${STUDY_ID}/sessions/${safeId}`;
      try {
        await deleteDoc(doc(db, 'studies', STUDY_ID, 'sessions', safeId));
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, sessionPath, { rethrow: false });
        return false;
      }
    },
    [user, cloudReady]
  );

  // 6. Hub 2 Flight Shot Cloud Persistence
  const saveFlightShotToCloud = useCallback(
    async (shot: FlightShotTelemetry, sessionId?: string): Promise<boolean> => {
      if (!user || !cloudReady) return false;
      const shotId = sanitizeId(shot.id, 'shot');
      const shotPath = `studies/${STUDY_ID}/flightShots/${shotId}`;
      const activeTeamUids = teamMembers.filter((m) => m.active).map((m) => m.uid);
      try {
        const payload = buildFlightShotCreatePayload(shot, user.uid, activeTeamUids, sessionId);
        await setDoc(doc(db, 'studies', STUDY_ID, 'flightShots', shotId), payload);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, shotPath, { rethrow: false });
        return false;
      }
    },
    [user, cloudReady, teamMembers]
  );

  // 7. Real-Time Interviewer <-> Analyst Messaging
  const postSessionMessage = useCallback(
    async (params: {
      sessionId: string;
      sessionOwnerId: string;
      sessionSharedWithUids?: string[];
      messageType: MessageType;
      body: string;
      timestampRef?: string;
    }): Promise<boolean> => {
      if (!user || !cloudReady || !params.body.trim()) return false;
      const safeSessionId = sanitizeId(params.sessionId, 'session');
      const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const msgPath = `studies/${STUDY_ID}/sessions/${safeSessionId}/messages/${msgId}`;
      const activeTeamUids = teamMembers.filter((m) => m.active).map((m) => m.uid);
      const authorName = (user.displayName || user.email?.split('@')[0] || 'Researcher').slice(0, 120);
      const effectiveRole: TeamRole = memberRole === 'admin' && !isAdmin ? 'analyst' : memberRole;

      try {
        const payload = buildMessageCreatePayload({
          id: msgId,
          sessionId: safeSessionId,
          authorId: user.uid,
          ownerId: params.sessionOwnerId || user.uid,
          authorName,
          authorRole: effectiveRole,
          messageType: params.messageType,
          body: params.body,
          timestampRef: params.timestampRef,
          sharedWithUids: buildSharedUidList(params.sessionOwnerId || user.uid, [
            user.uid,
            ...(params.sessionSharedWithUids || []),
            ...activeTeamUids,
          ]),
        });
        await setDoc(doc(db, 'studies', STUDY_ID, 'sessions', safeSessionId, 'messages', msgId), payload);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, msgPath, { rethrow: false });
        return false;
      }
    },
    [user, cloudReady, teamMembers, memberRole, isAdmin]
  );

  const deleteSessionMessage = useCallback(
    async (sessionId: string, messageId: string): Promise<boolean> => {
      if (!user || !cloudReady) return false;
      const safeSessionId = sanitizeId(sessionId, 'session');
      const safeMsgId = sanitizeId(messageId, 'msg');
      const msgPath = `studies/${STUDY_ID}/sessions/${safeSessionId}/messages/${safeMsgId}`;
      try {
        await deleteDoc(doc(db, 'studies', STUDY_ID, 'sessions', safeSessionId, 'messages', safeMsgId));
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, msgPath, { rethrow: false });
        return false;
      }
    },
    [user, cloudReady]
  );

  // 8. Admin Helper: Sync all active study member UIDs onto existing sessions
  const syncTeamAccessToAllSessions = useCallback(async (): Promise<number> => {
    if (!user || !cloudReady || !isAdmin) return 0;
    const activeUids = teamMembers.filter((m) => m.active).map((m) => m.uid);
    if (activeUids.length === 0 || cloudSessions.length === 0) return 0;

    const batch = writeBatch(db);
    let updatedCount = 0;

    for (const s of cloudSessions) {
      const merged = buildSharedUidList(s.ownerId || user.uid, [...(s.sharedWithUids || []), ...activeUids]);
      const current = s.sharedWithUids || [];
      const changed = merged.length !== current.length || merged.some((u) => !current.includes(u));
      if (changed) {
        const ref = doc(db, 'studies', STUDY_ID, 'sessions', sanitizeId(s.id, 'session'));
        batch.update(ref, {
          sharedWithUids: merged,
          updatedAt: serverTimestamp(),
        });
        updatedCount += 1;
      }
    }

    if (updatedCount > 0) {
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `studies/${STUDY_ID}/sessions`, { rethrow: false });
        return 0;
      }
    }
    return updatedCount;
  }, [user, cloudReady, isAdmin, teamMembers, cloudSessions]);

  return (
    <FirebaseAuthContext.Provider
      value={{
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
        signOutUser,
        updateMemberRole,
        saveSessionToCloud,
        updateSessionInCloud,
        deleteSessionFromCloud,
        saveFlightShotToCloud,
        postSessionMessage,
        deleteSessionMessage,
        syncTeamAccessToAllSessions,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
};

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used within a FirebaseAuthProvider');
  }
  return ctx;
}
