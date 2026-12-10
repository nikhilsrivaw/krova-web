"use client";

import { PlanBanner } from "@/components/shell/PlanBanner";
import { useSessionWatch } from "@/lib/useSessionWatch";
import React, { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle, Menu } from "lucide-react";
import { AppSidebar } from "./AppSidebar";
import { CommandPalette } from "./CommandPalette";
import { BuddyBubble } from "@/components/help/BuddyBubble";
import { useWorkspaceNavigation } from "./useWorkspaceNavigation";
import { WorkspaceDesign } from "../ui/WorkspaceDesign";
import { WorkspaceContent } from "./WorkspaceContent";
import { WorkspacePageIntro } from "./WorkspacePageIntro";
import {
  account,
  approvals,
  NotAuthenticated,
  type AutonomyLevel,
  type UserProfile,
} from "@/lib/api";
import { isSignedIn, clearSession, getUserId } from "@/lib/auth";

// Every page renders its own AppLayout, so moving between pages mounts a new one. The profile is kept here for the
// life of the tab so the next page opens at once (no full-screen spinner) and is refreshed quietly behind it.
// It belongs to one signed-in user: another sign-in in the same tab never sees it.
let cachedProfile: UserProfile | null = null;
let cachedFor: string | null = null;

function profileFromCache(): UserProfile | null {
  return cachedProfile && cachedFor && cachedFor === getUserId() ? cachedProfile : null;
}

interface AppLayoutProps {
  appearance?: "default" | "refined";
  showPageIntro?: boolean;
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AppLayout({
  appearance = "refined",
  showPageIntro = true,
  title,
  subtitle,
  actions,
  children,
}: AppLayoutProps) {
  useSessionWatch();
  const router = useRouter();
  const pathname = usePathname();
  const navigation = useWorkspaceNavigation(appearance === "refined");
  const [profile, setProfile] = useState<UserProfile | null>(profileFromCache);
  const [autonomy, setAutonomy] = useState<AutonomyLevel>(() => profileFromCache()?.autonomy ?? "draft");
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(() => !profileFromCache());
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    const hadProfile = !!profileFromCache();
    if (!hadProfile) setIsLoading(true);
    setLoadError(null);
    try {
      const data = await account.profile();
      cachedProfile = data;
      cachedFor = getUserId();
      setProfile(data);
      if (data.autonomy) setAutonomy(data.autonomy);
    } catch (err) {
      if (err instanceof NotAuthenticated) {
        cachedProfile = null;
        clearSession();
        router.replace("/login");
        return;
      }
      // With a profile already on screen, a failed background refresh keeps the page as it is.
      if (!hadProfile) {
        setLoadError(
          err instanceof Error ? err.message : "Could not load your profile.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (!isSignedIn()) {
      router.replace("/login");
      return;
    }
    loadProfile();
  }, [router, loadProfile]);

  const handleSetAutonomy = useCallback(async (level: AutonomyLevel) => {
    const previous = autonomy;
    setAutonomy(level);
    try {
      await approvals.setAutonomy(level);
    } catch {
      // The write failed - reflect the level the server actually holds,
      // not the one the user clicked, so the UI never claims a setting
      // that never took effect.
      setAutonomy(previous);
    }
  }, [autonomy]);

  if (isLoading) {
    return (
      <div className={`min-h-screen flex items-center justify-center ${appearance === "refined" ? "workspace-refined" : "bg-[#030712]"}`}>
        <div className="h-8 w-8 rounded-full border-2 border-white/20 border-t-white animate-spin" />
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div className={`min-h-screen text-white flex items-center justify-center p-6 ${appearance === "refined" ? "workspace-refined" : "bg-[#030712]"}`}>
        <div className="flex flex-col items-center text-center max-w-sm">
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 mb-4">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h4 className="text-base font-semibold mb-1.5">
            Couldn&apos;t load your account
          </h4>
          <p className="text-xs text-os-text-dim leading-relaxed mb-6">
            {loadError || "Something went wrong."}
          </p>
          <button
            type="button"
            onClick={() => loadProfile()}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-white text-black hover:bg-white/90 active:scale-95 transition-all shadow-md"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <WorkspaceDesign.Provider value={appearance}>
    <div className={`min-h-screen text-white flex ${appearance === "refined" ? "workspace-refined" : "bg-[#030712]"}`}>
      {appearance === "refined" && navigation.isOpen && (
        <button type="button" tabIndex={-1} aria-label="Close navigation backdrop" onClick={navigation.close} className="fixed inset-0 z-50 bg-black/75 lg:hidden" />
      )}
      {/* Persistent App Sidebar */}
      <AppSidebar
        appearance={appearance}
        navigationOpen={navigation.isOpen}
        onCloseNavigation={navigation.close}
        businessName={profile?.business_name || "KROVA Business"}
        vertical={profile?.vertical || "General"}
        capabilities={profile?.capabilities || []}
        role={profile?.role ?? null}
        lockedFeatures={profile?.locked_features ?? []}
        memoryAi={profile?.memory_ai !== false}
        autonomy={autonomy}
        onAutonomyClick={() => { navigation.close(); setIsCommandOpen(true); }}
      />

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* The top bar (title, search, autonomy pill) is gone on every page.
            Refined mode still needs a way to open navigation on phones, so
            that one button floats on its own. */}
        {appearance === "refined" && (
          <button type="button" aria-label="Open navigation" aria-controls="workspace-navigation" aria-expanded={navigation.isOpen} onClick={navigation.open} className="fixed left-4 top-4 z-40 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#030712]/80 text-os-ink backdrop-blur hover:bg-white/5 lg:hidden"><Menu className="h-4 w-4" aria-hidden="true" /></button>
        )}

        <main id={appearance === "refined" ? "workspace-content" : undefined} className={appearance === "refined" ? "flex-1 min-w-0 px-4 py-6 sm:px-7 sm:py-8 xl:px-9" : "flex-1 p-6 overflow-y-auto"}>
          {appearance === "refined" ? <div className="mx-auto max-w-[1440px]">
            {showPageIntro && title && <WorkspacePageIntro title={title} subtitle={subtitle} actions={actions} />}
            {!showPageIntro && actions && <div className="workspace-page-actions mb-5 flex flex-wrap gap-2">{actions}</div>}
            <PlanBanner />
            <WorkspaceContent route={pathname}>{children}</WorkspaceContent>
          </div> : <>{actions && <div className="mb-5 flex flex-wrap gap-2">{actions}</div>}<PlanBanner />{children}</>}
        </main>
      </div>

      {/* Universal ⌘K Command Palette */}
      <CommandPalette
        appearance={appearance}
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        onOpen={appearance === "refined" ? () => setIsCommandOpen(true) : undefined}
        onSetAutonomy={handleSetAutonomy}
        role={profile?.role ?? null}
      />

      {/* KROVA Buddy in the corner - owner and admins */}
      <BuddyBubble />
    </div>
    </WorkspaceDesign.Provider>
  );
}
