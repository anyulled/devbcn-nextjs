"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, RotateCcw, Search } from "lucide-react";
import BadgeActionButtons from "@/components/scanner/BadgeActionButtons";
import PrinterStatusBar from "@/components/scanner/PrinterStatusBar";
import { useBadgeOutput, type BadgeAction } from "@/hooks/scanner/useBadgeOutput";
import { createCheckInApiClient } from "@/lib/scanner/api-client";
import { formatPartialTicketId } from "@/lib/scanner/qr-payload";
import type { CheckInTicket } from "@/types/scanner";

const MAX_VISIBLE_ATTENDEES = 50;
const MIN_SEARCH_CHARS = 3;

type TicketAction = BadgeAction | "check-in" | "revert";

export default function ScannerAttendeesPage() {
  const apiClient = useMemo(() => createCheckInApiClient(), []);
  const { outputBadge } = useBadgeOutput();

  const [query, setQuery] = useState<string>("");
  const [attendees, setAttendees] = useState<readonly CheckInTicket[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const pendingActionsRef = useRef(new Map<string, TicketAction>());
  const [pendingActions, setPendingActions] = useState<ReadonlyMap<string, TicketAction>>(() => new Map());
  const [actionError, setActionError] = useState<string | null>(null);

  const latestQueryRef = useRef<string>("");
  const searchRequestIdRef = useRef<number>(0);

  const visibleAttendees = useMemo(() => attendees.slice(0, MAX_VISIBLE_ATTENDEES), [attendees]);

  const loadAttendees = useCallback(
    async (searchText: string) => {
      if (searchText.trim().length < MIN_SEARCH_CHARS) {
        searchRequestIdRef.current += 1;
        setAttendees([]);
        setLoading(false);
        return;
      }

      searchRequestIdRef.current += 1;
      const requestId = searchRequestIdRef.current;
      setLoading(true);
      setActionError(null);
      try {
        const rows = await apiClient.searchAttendees(searchText);
        if (searchRequestIdRef.current !== requestId || latestQueryRef.current !== searchText) {
          return;
        }
        setAttendees(rows);
      } catch (error) {
        if (searchRequestIdRef.current === requestId && latestQueryRef.current === searchText) {
          setActionError(error instanceof Error ? error.message : "Failed to load attendees");
        }
      } finally {
        if (searchRequestIdRef.current === requestId) {
          setLoading(false);
        }
      }
    },
    [apiClient]
  );

  useEffect(() => {
    latestQueryRef.current = query;
    if (query.trim().length < MIN_SEARCH_CHARS) {
      searchRequestIdRef.current += 1;
      setAttendees([]);
      setLoading(false);
      return;
    }
    const timer = setTimeout(() => {
      void loadAttendees(query);
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  }, [loadAttendees, query]);

  const runTicketAction = useCallback(async (ticketId: string, action: TicketAction, run: () => Promise<void>, fallbackError: string) => {
    const activeActions = pendingActionsRef.current;
    if (activeActions.has(ticketId)) {
      return;
    }
    activeActions.set(ticketId, action);
    setPendingActions(new Map(activeActions));
    setActionError(null);
    try {
      await run();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : fallbackError);
    } finally {
      activeActions.delete(ticketId);
      setPendingActions(new Map(activeActions));
    }
  }, []);

  const handleBadge = (ticket: CheckInTicket, action: BadgeAction) =>
    runTicketAction(
      ticket.uuid,
      action,
      async () => {
        const badge = (await apiClient.getBadgeContent(ticket.uuid)) ?? {
          fullName: ticket.fullName,
          jobTitle: ticket.jobTitle ?? "",
          company: ticket.company ?? "",
          categoryName: ticket.ticketCategory.name,
          tshirtSize: ticket.tshirtSize ?? "",
          qrPayload: ticket.uuid,
        };
        await outputBadge(badge, action);
      },
      "Failed to prepare badge"
    );

  const handleManualCheckIn = (ticket: CheckInTicket) =>
    runTicketAction(
      ticket.uuid,
      "check-in",
      async () => {
        if (!(await apiClient.manualCheckIn(ticket.uuid))) {
          throw new Error(`Could not check in ${ticket.fullName}`);
        }
        await loadAttendees(latestQueryRef.current);
      },
      "Failed to check in attendee"
    );

  const handleRevert = (ticket: CheckInTicket) =>
    runTicketAction(
      ticket.uuid,
      "revert",
      async () => {
        if (!(await apiClient.revertCheckIn(ticket.uuid))) {
          throw new Error(`Could not revert check-in for ${ticket.fullName}`);
        }
        await loadAttendees(latestQueryRef.current);
      },
      "Failed to revert check-in"
    );

  return (
    <>
      <PrinterStatusBar />

      <section className="scanner-card" aria-label="Attendee search">
        <label className="d-flex align-items-center gap-2 mb-0" htmlFor="attendee-search-input">
          <Search size={18} aria-hidden="true" />
          <strong>Search DevBcn Attendees</strong>
        </label>
        <input
          id="attendee-search-input"
          type="search"
          className="scanner-input"
          placeholder="Name, email, category, or ticket UUID"
          value={query}
          onChange={(event) => {
            const nextQuery = event.target.value;
            latestQueryRef.current = nextQuery;
            setQuery(nextQuery);
          }}
        />
      </section>

      {actionError ? (
        <div className="scanner-error-banner" role="alert">
          {actionError}
        </div>
      ) : null}

      <section className="scanner-card" aria-label="Attendee results">
        {loading ? <div className="scanner-muted">Searching attendees...</div> : null}

        {!loading && query.trim().length < MIN_SEARCH_CHARS ? (
          <div className="scanner-muted">Type at least {MIN_SEARCH_CHARS} characters to search attendees.</div>
        ) : null}

        {!loading && query.trim().length >= MIN_SEARCH_CHARS && attendees.length === 0 ? (
          <div className="scanner-muted">No matching attendees found.</div>
        ) : null}

        {!loading && attendees.length > MAX_VISIBLE_ATTENDEES ? (
          <div className="scanner-muted">
            Showing first {MAX_VISIBLE_ATTENDEES} of {attendees.length} matching attendees. Type to narrow results.
          </div>
        ) : null}

        <div className="scanner-attendee-list">
          {visibleAttendees.map((ticket) => {
            const isCheckedIn = ticket.status === "CHECKED_IN";
            const isReady = ticket.status === "ACQUIRED";
            const pendingAction = pendingActions.get(ticket.uuid);
            const isRowBusy = pendingAction !== undefined;
            const categoryLabel = ticket.ticketCategory?.name ?? "Attendee";

            return (
              <div key={ticket.uuid} className="scanner-attendee-row" data-testid={`attendee-row-${ticket.uuid}`}>
                <div>
                  <div className="fw-bold">{ticket.fullName}</div>
                  <div className="scanner-muted">
                    {categoryLabel} · {ticket.email}
                  </div>
                  <div className="scanner-muted">
                    Status: {ticket.status} · ID: {formatPartialTicketId(ticket.uuid)}
                  </div>
                </div>

                <div className="scanner-controls-row">
                  {isReady ? (
                    <button type="button" className="scanner-btn scanner-btn--success" onClick={() => void handleManualCheckIn(ticket)} disabled={isRowBusy}>
                      <CheckCircle2 size={16} aria-hidden="true" />
                      Check In
                    </button>
                  ) : null}

                  {isCheckedIn ? (
                    <>
                      <BadgeActionButtons
                        disabled={isRowBusy}
                        printing={pendingAction === "print"}
                        onPrint={() => void handleBadge(ticket, "print")}
                        onDownload={() => void handleBadge(ticket, "download")}
                      />
                      <button type="button" className="scanner-btn scanner-btn--secondary" onClick={() => void handleRevert(ticket)} disabled={isRowBusy}>
                        <RotateCcw size={16} aria-hidden="true" />
                        Revert
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
