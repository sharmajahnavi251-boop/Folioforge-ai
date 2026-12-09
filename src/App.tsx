import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { LandingView } from './components/LandingView';
import { PortfolioRenderer } from './components/PortfolioRenderer';
import { StudioWorkspace } from './components/StudioWorkspace';
import { auth, signOutUser } from './lib/firebase';
import {
  fetchOwnerPortfolio,
  fetchPublicPortfolioDetailBySlug,
  initializePortfolioFromDraft,
  publishUpdatedSnapshotTransaction,
  setPortfolioPublishedTransaction,
  syncUserAccount,
  trackPublicEngagementEvent,
  type PublicPortfolioLookupResult,
} from './lib/portfolioService';
import { applyRouteSeo } from './lib/seo';
import {
  createDefaultGuestDraft,
  type PortfolioData,
  type PublicUser,
} from './types/portfolio';

const GUEST_DRAFT_STORAGE_KEY = 'fpb_guest_draft_v1';

function loadGuestDraft(): PortfolioData {
  try {
    const raw = window.localStorage.getItem(GUEST_DRAFT_STORAGE_KEY);
    if (!raw) return createDefaultGuestDraft();
    const parsed = JSON.parse(raw) as PortfolioData;
    if (parsed && parsed.profile && Array.isArray(parsed.projects) && Array.isArray(parsed.skills)) {
      return {
        ...parsed,
        projects: parsed.projects.map((p) => ({
          ...p,
          skillIds: Array.isArray(p.skillIds) ? p.skillIds : [],
          evidenceImages: Array.isArray(p.evidenceImages) ? p.evidenceImages : [],
        })),
        githubEvidence: Array.isArray(parsed.githubEvidence) ? parsed.githubEvidence : [],
      };
    }
  } catch {
    // ignore corrupted local draft
  }
  return createDefaultGuestDraft();
}

function mapFirebaseUser(u: User): PublicUser {
  return {
    id: u.uid,
    name: u.displayName || u.email?.split('@')[0] || 'Creator',
    email: u.email || '',
    photoUrl: u.photoURL || undefined,
  };
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [studioPortfolio, setStudioPortfolio] = useState<PortfolioData>(() => loadGuestDraft());
  const [loadingOwnerPortfolio, setLoadingOwnerPortfolio] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Public portfolio view state (/p/:slug)
  const [publicResult, setPublicResult] = useState<PublicPortfolioLookupResult | null>(null);
  const [publicLoading, setPublicLoading] = useState(false);
  const [publicError, setPublicError] = useState<string | null>(null);

  // Auth modal state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authContextMsg, setAuthContextMsg] = useState<string | undefined>(undefined);
  const pendingActionRef = useRef<'save' | 'publish' | null>(null);
  const syncingUidRef = useRef<string | null>(null);
  const recordedViewKeyRef = useRef<string | null>(null);

  const navigate = useCallback((nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncAuthenticatedWorkspace = useCallback(async (firebaseUser: User) => {
    setSyncError(null);
    setLoadingOwnerPortfolio(true);
    try {
      await syncUserAccount(firebaseUser);
      let ownerPortfolio = await fetchOwnerPortfolio(firebaseUser.uid);
      if (!ownerPortfolio) {
        ownerPortfolio = await initializePortfolioFromDraft(firebaseUser, loadGuestDraft());
      }
      const action = pendingActionRef.current;
      pendingActionRef.current = null;
      if (action === 'publish') {
        ownerPortfolio = await setPortfolioPublishedTransaction(
          firebaseUser.uid,
          ownerPortfolio.slug,
          true,
        );
      }
      setStudioPortfolio(ownerPortfolio);
    } catch (err) {
      syncingUidRef.current = null;
      const msg =
        err instanceof Error ? err.message : 'Unable to sync your workspace with Cloud Firestore.';
      setSyncError(msg);
      console.error('Error syncing authenticated workspace:', err);
    } finally {
      setLoadingOwnerPortfolio(false);
    }
  }, []);

  // Single serialized Auth Readiness Gate (onAuthStateChanged)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        syncingUidRef.current = null;
        setSyncError(null);
        setUser(null);
        setAuthReady(true);
        return;
      }

      if (syncingUidRef.current === firebaseUser.uid) {
        setAuthReady(true);
        return;
      }
      syncingUidRef.current = firebaseUser.uid;

      const publicUser = mapFirebaseUser(firebaseUser);
      setUser(publicUser);
      setAuthReady(true);
      await syncAuthenticatedWorkspace(firebaseUser);
    });

    return unsubscribe;
  }, [syncAuthenticatedWorkspace]);

  // Persist guest draft locally until signed in
  useEffect(() => {
    if (user) return;
    try {
      window.localStorage.setItem(GUEST_DRAFT_STORAGE_KEY, JSON.stringify(studioPortfolio));
    } catch {
      // ignore storage quota error
    }
  }, [studioPortfolio, user]);

  // Load public portfolio when visiting /p/:slug (no login required)
  const publicMatch = /^\/p\/([^/]+)\/?$/.exec(pathname);
  const publicSlug = publicMatch ? decodeURIComponent(publicMatch[1]) : null;

  useEffect(() => {
    if (!publicSlug) {
      setPublicResult(null);
      setPublicError(null);
      recordedViewKeyRef.current = null;
      return;
    }

    let cancelled = false;
    setPublicLoading(true);
    setPublicError(null);
    fetchPublicPortfolioDetailBySlug(publicSlug)
      .then((data) => {
        if (!cancelled) {
          if (!data) {
            setPublicResult(null);
            setPublicError('This portfolio is unpublished or does not exist.');
          } else {
            setPublicResult(data);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPublicResult(null);
          setPublicError(
            err instanceof Error ? err.message : 'This portfolio could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setPublicLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [publicSlug]);

  // Apply dynamic per-route SEO metadata & JSON-LD
  useEffect(() => {
    if (publicSlug) {
      if (publicLoading) return;
      if (publicResult) {
        applyRouteSeo({
          mode: 'public',
          portfolio: publicResult.portfolio,
          isTailored: publicResult.isTailored,
          opportunityTitle: publicResult.tailoredMeta?.opportunityTitle,
        });
      } else {
        applyRouteSeo({ mode: 'notfound' });
      }
      return;
    }
    if (pathname.startsWith('/studio')) {
      applyRouteSeo({ mode: 'studio' });
      return;
    }
    applyRouteSeo({ mode: 'landing' });
  }, [pathname, publicSlug, publicLoading, publicResult]);

  // Record a genuine public portfolio view once auth state settles (excluding owner visits)
  useEffect(() => {
    if (!authReady || !publicResult || !publicSlug) return;
    const target = publicResult.portfolio;
    const isOwner = Boolean(user && target.ownerId === user.id);
    if (isOwner || !target.published) return;

    const viewKey = `${target.ownerId}:${target.slug}:${publicResult.tailoredMeta?.tailoredId || ''}`;
    if (recordedViewKeyRef.current === viewKey) return;
    recordedViewKeyRef.current = viewKey;

    void trackPublicEngagementEvent({
      portfolioOwnerId: target.ownerId,
      portfolioSlug: target.slug,
      tailoredId: publicResult.tailoredMeta?.tailoredId,
      eventType: 'portfolio_view',
      targetId: target.slug,
      targetLabel: publicResult.isTailored
        ? `Tailored: ${publicResult.tailoredMeta?.opportunityTitle || target.slug}`
        : target.profile.fullName,
    });
  }, [authReady, publicResult, publicSlug, user]);

  const handleSignInSuccess = () => {
    setAuthModalOpen(false);
    navigate('/studio');
  };

  const handleSignOut = async () => {
    await signOutUser();
    syncingUidRef.current = null;
    setUser(null);
    setStudioPortfolio(loadGuestDraft());
    navigate('/');
  };

  const handlePublishUpdatedSnapshot = async () => {
    if (!user) return studioPortfolio;
    const updated = await publishUpdatedSnapshotTransaction(user.id, studioPortfolio.slug);
    setStudioPortfolio(updated);
    return updated;
  };

  // Route 1: Public Portfolio (/p/:slug)
  if (publicSlug) {
    if (publicLoading) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] flex flex-col items-center justify-center gap-3 text-zinc-600">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <p className="text-sm">Loading portfolio...</p>
        </div>
      );
    }

    if (publicError || !publicResult) {
      return (
        <div className="min-h-screen bg-[#FAF9F6] flex flex-col items-center justify-center px-6 text-center">
          <div className="max-w-md rounded-2xl border border-zinc-200 bg-white p-8 space-y-4">
            <h1 className="font-display text-2xl font-semibold text-zinc-900">
              Portfolio Unavailable
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              {publicError || 'This portfolio is either set to private draft or does not exist.'}
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-300 text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back Home</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/studio')}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer"
              >
                Open Studio
              </button>
            </div>
          </div>
        </div>
      );
    }

    const publicPortfolio = publicResult.portfolio;
    const isOwnerViewing = Boolean(user && publicPortfolio.ownerId === user.id);

    return (
      <PortfolioRenderer
        portfolio={publicPortfolio}
        tailoredMeta={publicResult.tailoredMeta}
        onBackToBuilder={isOwnerViewing ? () => navigate('/studio') : undefined}
        onTrackEvent={
          isOwnerViewing
            ? undefined
            : (eventType, targetId, targetLabel) => {
                void trackPublicEngagementEvent({
                  portfolioOwnerId: publicPortfolio.ownerId,
                  portfolioSlug: publicPortfolio.slug,
                  tailoredId: publicResult.tailoredMeta?.tailoredId,
                  eventType,
                  targetId,
                  targetLabel,
                });
              }
        }
      />
    );
  }

  // Route 2: Private Studio (/studio)
  if (pathname.startsWith('/studio')) {
    if (!authReady || loadingOwnerPortfolio) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center gap-3 text-zinc-600">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <p className="text-sm">Loading your Studio workspace...</p>
        </div>
      );
    }

    return (
      <>
        {syncError && (
          <div
            role="alert"
            className="bg-red-50 border-b border-red-200 px-4 py-2.5 text-xs text-red-800 flex items-center justify-between gap-3"
          >
            <span className="truncate">
              Workspace sync issue: {syncError}
            </span>
            {auth.currentUser && (
              <button
                type="button"
                onClick={() => {
                  if (auth.currentUser) {
                    syncingUidRef.current = auth.currentUser.uid;
                    void syncAuthenticatedWorkspace(auth.currentUser);
                  }
                }}
                className="shrink-0 rounded border border-red-300 bg-white px-2.5 py-1 font-medium text-red-700 hover:bg-red-100 cursor-pointer"
              >
                Retry Sync
              </button>
            )}
          </div>
        )}
        <StudioWorkspace
          user={user}
          portfolio={studioPortfolio}
          onChangePortfolio={setStudioPortfolio}
          onPortfolioSaved={setStudioPortfolio}
          onPublishUpdatedSnapshot={handlePublishUpdatedSnapshot}
          onRequireAuth={(msg, action) => {
            setAuthContextMsg(msg);
            pendingActionRef.current = action || null;
            setAuthModalOpen(true);
          }}
          onSignOut={handleSignOut}
          onNavigate={navigate}
        />
        <AuthModal
          open={authModalOpen}
          contextMessage={authContextMsg}
          onClose={() => {
            setAuthModalOpen(false);
            pendingActionRef.current = null;
          }}
          onAuthenticated={handleSignInSuccess}
        />
      </>
    );
  }

  // Route 3: Landing View (/)
  return (
    <>
      <LandingView
        user={user}
        onNavigate={navigate}
        onOpenAuth={() => {
          setAuthContextMsg(undefined);
          pendingActionRef.current = null;
          setAuthModalOpen(true);
        }}
      />
      <AuthModal
        open={authModalOpen}
        contextMessage={authContextMsg}
        onClose={() => {
          setAuthModalOpen(false);
          pendingActionRef.current = null;
        }}
        onAuthenticated={handleSignInSuccess}
      />
    </>
  );
}
