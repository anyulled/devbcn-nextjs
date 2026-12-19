"use client";

import { useState, type FormEvent } from "react";

export const FLICKR_PER_PAGE_OPTIONS = [24, 50, 100, 200] as const;

export type PaginationItem = number | "ellipsis-start" | "ellipsis-end";

interface FlickrPaginationControlsProps {
  page: number;
  pages: number;
  total: number;
  perPage: number;
  loading: boolean;
  onPageChange: (nextPage: number) => void;
  onPerPageChange: (nextPerPage: number) => void;
}

function computeInnerBounds(currentPage: number, totalPages: number): { start: number; end: number } {
  if (currentPage <= 4) {
    return { start: 2, end: Math.min(totalPages - 1, 6) };
  }
  if (currentPage >= totalPages - 3) {
    return { start: Math.max(2, totalPages - 5), end: totalPages - 1 };
  }
  return { start: currentPage - 2, end: currentPage + 2 };
}

export function buildPaginationItems(currentPage: number, totalPages: number): PaginationItem[] {
  if (totalPages <= 0) {
    return [];
  }
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const { start, end } = computeInnerBounds(safePage, totalPages);
  const leading: PaginationItem[] = start === 3 ? [2] : start > 3 ? ["ellipsis-start"] : [];
  const middle: PaginationItem[] = Array.from({ length: end - start + 1 }, (_, index) => start + index);
  const trailing: PaginationItem[] = end === totalPages - 2 ? [totalPages - 1] : end < totalPages - 2 ? ["ellipsis-end"] : [];

  return [1, ...leading, ...middle, ...trailing, totalPages];
}

export function FlickrPaginationControls({ page, pages, total, perPage, loading, onPageChange, onPerPageChange }: Readonly<FlickrPaginationControlsProps>) {
  const [jumpValue, setJumpValue] = useState("");
  const items = buildPaginationItems(page, pages);
  const isFirst = page <= 1;
  const isLast = page >= pages;

  const handleJumpSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const numeric = Number.parseInt(jumpValue, 10);
    if (Number.isNaN(numeric) || pages <= 0) {
      return;
    }
    const clamped = Math.min(Math.max(1, numeric), pages);
    setJumpValue("");
    if (clamped !== page) {
      onPageChange(clamped);
    }
  };

  return (
    <nav className="flickr-pagination-bar" aria-label="Flickr gallery pagination">
      {pages > 1 && (
        <div className="flickr-pagination-buttons">
          <button type="button" className="flickr-page-button" onClick={() => onPageChange(1)} disabled={loading || isFirst} aria-label="First page">
            &laquo; First
          </button>
          <button type="button" className="flickr-page-button" onClick={() => onPageChange(page - 1)} disabled={loading || isFirst} aria-label="Previous page">
            &lsaquo; Prev
          </button>

          {items.map((item) =>
            typeof item === "number" ? (
              <button
                key={item}
                type="button"
                className={`flickr-page-button ${item === page ? "flickr-page-button--active" : ""}`}
                onClick={() => onPageChange(item)}
                disabled={loading || item === page}
                aria-current={item === page ? "page" : undefined}
              >
                {item}
              </button>
            ) : (
              <span key={item} className="flickr-page-ellipsis" aria-hidden="true">
                &hellip;
              </span>
            )
          )}

          <button type="button" className="flickr-page-button" onClick={() => onPageChange(page + 1)} disabled={loading || isLast} aria-label="Next page">
            Next &rsaquo;
          </button>
          <button type="button" className="flickr-page-button" onClick={() => onPageChange(pages)} disabled={loading || isLast} aria-label="Last page">
            Last &raquo;
          </button>
        </div>
      )}

      <div className="flickr-pagination-meta">
        <span className="flickr-pagination-summary">
          Page {page} of {Math.max(1, pages)} &middot; {total} photos
        </span>

        <label className="flickr-per-page-control" htmlFor="flickr-per-page-select">
          <span>Per page</span>
          <select
            id="flickr-per-page-select"
            aria-label="Items per page"
            value={perPage}
            disabled={loading}
            onChange={(event) => onPerPageChange(Number(event.target.value))}
          >
            {FLICKR_PER_PAGE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        {pages > 1 && (
          <form className="flickr-jump-form" onSubmit={handleJumpSubmit}>
            <input
              type="number"
              min={1}
              max={pages}
              value={jumpValue}
              placeholder="Page #"
              aria-label="Jump to page"
              disabled={loading}
              onChange={(event) => setJumpValue(event.target.value)}
            />
            <button type="submit" className="flickr-page-button" disabled={loading || jumpValue.trim().length === 0}>
              Go
            </button>
          </form>
        )}
      </div>
    </nav>
  );
}
