"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { MediaPoolView } from "@/components/admin/social-planner/MediaPoolView";
import { PlannerCalendarView } from "@/components/admin/social-planner/PlannerCalendarView";
import { PlannerSettingsView } from "@/components/admin/social-planner/PlannerSettingsView";
import { ProviderMetricsView } from "@/components/admin/social-planner/ProviderMetricsView";
import { ReviewQueueView } from "@/components/admin/social-planner/ReviewQueueView";
import type { PlannerSnapshot, PlannerTabId, ProviderMetricRow, SyncRunSnapshot } from "@/lib/shared/social-planner-types";
import { getProviderMetricsAction, getSyncRunStatusAction, triggerSyncAction } from "@/lib/social-planner/actions/sync";

const SYNC_POLL_BACKOFF_MS = [5_000, 8_000, 12_000] as const;

interface SocialPlannerShellProps {
  initialSnapshot: PlannerSnapshot;
}

interface TabOption {
  id: PlannerTabId;
  label: string;
  iconClass: string;
}

const PLANNER_TABS: readonly TabOption[] = [
  { id: "calendar", label: "Calendar", iconClass: "fas fa-calendar-week" },
  { id: "review", label: "Review Queue", iconClass: "fas fa-clipboard-check" },
  { id: "media", label: "Media Pool", iconClass: "fas fa-images" },
  { id: "settings", label: "Settings", iconClass: "fas fa-sliders-h" },
  { id: "metrics", label: "AI Metrics", iconClass: "fas fa-chart-bar" },
];

function getInitialNotificationState(): NotificationPermission | "unsupported" {
  if (globalThis.Notification === undefined) {
    return "unsupported";
  }

  return globalThis.Notification.permission;
}

function formatSyncBadge(latestSyncRun: SyncRunSnapshot | null): string {
  if (!latestSyncRun) {
    return "No sync runs recorded yet";
  }

  if (latestSyncRun.status === "running") {
    return `Sync running (${latestSyncRun.triggerSource})`;
  }

  if (latestSyncRun.status === "failed") {
    return `Last sync failed: ${latestSyncRun.errorMessage ?? "Unknown error"}`;
  }

  return `Last sync completed (${latestSyncRun.slotsCreated} slots, ${latestSyncRun.postsCreated} drafts)`;
}

function renderNotificationLabel(permission: NotificationPermission | "unsupported"): string {
  if (permission === "unsupported") {
    return "Browser alerts unavailable";
  }

  if (permission === "granted") {
    return "Browser alerts enabled";
  }

  if (permission === "denied") {
    return "Browser alerts blocked";
  }

  return "Enable browser alerts";
}

function notifyBrowserIfGranted(title: string, body: string): void {
  if (globalThis.Notification?.permission === "granted") {
    const notification = new globalThis.Notification(title, { body });
    notification.onclick = () => {
      globalThis.focus();
      notification.close();
    };
  }
}

function renderOverviewTab(
  activeTab: PlannerTabId,
  snapshot: PlannerSnapshot,
  metricsState: { rows: ProviderMetricRow[]; loading: boolean; onRefresh: () => void },
  onToast: (message: string) => void,
  onMutated: () => void,
  onSelectTab: (tab: PlannerTabId) => void
) {
  if (activeTab === "calendar") {
    return <PlannerCalendarView edition={snapshot.edition} slots={snapshot.slots} onToast={onToast} onJumpToReview={() => onSelectTab("review")} />;
  }

  if (activeTab === "media") {
    return (
      <MediaPoolView
        edition={snapshot.edition}
        defaultFlickrYear={snapshot.settings.flickrSourceYear}
        imageProvider={snapshot.imageProvider}
        mediaAssets={snapshot.mediaAssets}
        onToast={onToast}
        onMutated={onMutated}
      />
    );
  }

  if (activeTab === "review") {
    return <ReviewQueueView slots={snapshot.slots} channels={snapshot.channels} mediaAssets={snapshot.mediaAssets} onToast={onToast} onMutated={onMutated} />;
  }

  if (activeTab === "settings") {
    return <PlannerSettingsView settings={snapshot.settings} channels={snapshot.channels} onToast={onToast} onMutated={onMutated} />;
  }

  return (
    <ProviderMetricsView
      fallbackAiProvider={snapshot.fallbackAiProvider}
      imageProvider={snapshot.imageProvider}
      metrics={metricsState.rows}
      loading={metricsState.loading}
      onRefresh={metricsState.onRefresh}
    />
  );
}

export function SocialPlannerShell({ initialSnapshot }: Readonly<SocialPlannerShellProps>) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PlannerTabId>("calendar");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">(getInitialNotificationState);
  const [latestSyncRun, setLatestSyncRun] = useState<SyncRunSnapshot | null>(initialSnapshot.latestSyncRun);
  const [activeRunId, setActiveRunId] = useState<string | null>(initialSnapshot.latestSyncRun?.status === "running" ? initialSnapshot.latestSyncRun.id : null);
  const [startingSync, setStartingSync] = useState(false);
  const [metricsRows, setMetricsRows] = useState<ProviderMetricRow[]>(initialSnapshot.metrics);
  const [metricsLoaded, setMetricsLoaded] = useState(initialSnapshot.metrics.length > 0);
  const [loadingMetrics, setLoadingMetrics] = useState(false);

  const loadMetrics = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      const res = await getProviderMetricsAction();
      if (!res.ok) {
        setToastMessage(res.error);
        return;
      }
      setMetricsRows(res.value);
      setMetricsLoaded(true);
    } catch (error) {
      setToastMessage(error instanceof Error ? error.message : "Failed to load AI provider metrics.");
    } finally {
      setLoadingMetrics(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "metrics" && !metricsLoaded && !loadingMetrics) {
      void loadMetrics();
    }
  }, [activeTab, loadingMetrics, loadMetrics, metricsLoaded]);

  useEffect(() => {
    if (!activeRunId) {
      return undefined;
    }

    const pollState = {
      cancelled: false,
      attempt: 0,
      timeoutId: null as ReturnType<typeof setTimeout> | null,
    };

    const scheduleNext = () => {
      if (pollState.cancelled || document.hidden) {
        return;
      }
      const delay = SYNC_POLL_BACKOFF_MS[Math.min(pollState.attempt, SYNC_POLL_BACKOFF_MS.length - 1)];
      pollState.attempt += 1;
      pollState.timeoutId = setTimeout(() => {
        void poll();
      }, delay);
    };

    const poll = async () => {
      if (pollState.cancelled || document.hidden) {
        return;
      }
      const res = await getSyncRunStatusAction(activeRunId);
      if (pollState.cancelled) {
        return;
      }
      if (!res.ok) {
        scheduleNext();
        return;
      }

      setLatestSyncRun(res.value);
      if (res.value.status === "running") {
        scheduleNext();
        return;
      }

      setActiveRunId(null);
      const summary =
        res.value.status === "completed"
          ? `7-day sync completed (${res.value.slotsCreated} slots, ${res.value.postsCreated} drafts).`
          : `7-day sync failed: ${res.value.errorMessage ?? "Unknown error"}`;
      setToastMessage(summary);
      notifyBrowserIfGranted("DevBcn Social Planner", summary);
      router.refresh();
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && !pollState.cancelled) {
        if (pollState.timeoutId) {
          clearTimeout(pollState.timeoutId);
          pollState.timeoutId = null;
        }
        void poll();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    scheduleNext();

    return () => {
      pollState.cancelled = true;
      if (pollState.timeoutId) {
        clearTimeout(pollState.timeoutId);
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [activeRunId, router]);

  const handleEnableNotifications = async () => {
    if (globalThis.Notification === undefined) {
      setToastMessage("Browser notifications are not supported in this browser.");
      return;
    }

    const nextPermission = await globalThis.Notification.requestPermission();
    setNotificationPermission(nextPermission);
    setToastMessage(nextPermission === "granted" ? "Browser sync completion alerts enabled." : "Browser notification permission was not granted.");
  };

  const handleTriggerSync = async () => {
    setStartingSync(true);
    try {
      const result = await triggerSyncAction({ edition: initialSnapshot.edition });

      if (!result.ok) {
        setToastMessage(result.error);
        return;
      }

      setActiveRunId(result.value.runId);
      setToastMessage(result.message ?? "7-day draft sync running in background.");
    } catch (error) {
      setToastMessage(error instanceof Error ? error.message : "Failed to start 7-day draft sync.");
    } finally {
      setStartingSync(false);
    }
  };

  return (
    <section className="social-planner-workspace" aria-label="Social Media Community Manager">
      <header className="planner-header">
        <div>
          <span className="planner-kicker">Edition {initialSnapshot.edition}</span>
          <h2>Social Media Community Manager</h2>
          <p className="planner-meta">
            Copy fallback: <strong>{initialSnapshot.fallbackAiProvider}</strong> · Image provider: <strong>{initialSnapshot.imageProvider}</strong> ·{" "}
            {formatSyncBadge(latestSyncRun)}
          </p>
        </div>

        <div className="planner-header-actions">
          <button type="button" className="planner-primary-button" onClick={handleTriggerSync} disabled={startingSync || activeRunId !== null}>
            <i className="fas fa-sync-alt" aria-hidden="true"></i>
            <span>{activeRunId ? "Sync Running..." : "Sync Now"}</span>
          </button>

          <button
            type="button"
            className="planner-alert-button"
            onClick={handleEnableNotifications}
            disabled={notificationPermission === "unsupported" || notificationPermission === "granted" || notificationPermission === "denied"}
          >
            <i className="fas fa-bell" aria-hidden="true"></i>
            <span>{renderNotificationLabel(notificationPermission)}</span>
          </button>
        </div>
      </header>

      {initialSnapshot.loadWarning && (
        <div className="planner-warning-banner" role="alert">
          <i className="fas fa-exclamation-triangle" aria-hidden="true"></i>
          <span>{initialSnapshot.loadWarning}</span>
        </div>
      )}

      {initialSnapshot.missingAssets.length > 0 && (
        <div className="planner-warning-banner planner-warning-banner--assets" role="alert" aria-label="Missing cover-maker assets">
          <i className="fas fa-exclamation-triangle" aria-hidden="true"></i>
          <div>
            <strong>Missing cover-maker assets:</strong> {initialSnapshot.missingAssets.map((item) => item.label).join(" · ")}
          </div>
          <a href="https://github.com/dev-bcn/cover-maker/actions/workflows/generate-cards.yml" target="_blank" rel="noreferrer">
            Open cover-maker Actions
          </a>
          <button type="button" className="planner-assets-refresh" onClick={() => router.refresh()}>
            Refresh
          </button>
        </div>
      )}

      <div className="planner-toast-region" role="status" aria-live="polite">
        {toastMessage && (
          <div className="planner-toast">
            <span>{toastMessage}</span>
            <button type="button" onClick={() => setToastMessage(null)} aria-label="Dismiss notification">
              &times;
            </button>
          </div>
        )}
      </div>

      <nav className="planner-tabs" role="tablist" aria-label="Social Planner views">
        {PLANNER_TABS.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={`panel-${tab.id}`}
              className={`planner-tab-button ${isSelected ? "planner-tab-button--active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <i className={tab.iconClass} aria-hidden="true"></i>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <div role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`} className="planner-tab-panel">
        {renderOverviewTab(
          activeTab,
          initialSnapshot,
          { rows: metricsRows, loading: loadingMetrics, onRefresh: () => void loadMetrics() },
          setToastMessage,
          () => router.refresh(),
          setActiveTab
        )}
      </div>
    </section>
  );
}
