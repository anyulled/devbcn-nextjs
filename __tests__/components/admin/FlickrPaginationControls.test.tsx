/**
 * @jest-environment jsdom
 */

import { describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen } from "@testing-library/react";

import { FlickrPaginationControls, buildPaginationItems } from "@/components/admin/social-planner/FlickrPaginationControls";

describe("buildPaginationItems", () => {
  it("handles empty and small page counts without ellipses", () => {
    expect(buildPaginationItems(1, 0)).toEqual([]);
    expect(buildPaginationItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPaginationItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("inserts ellipses appropriately at start, middle, and end edges", () => {
    expect(buildPaginationItems(2, 20)).toEqual([1, 2, 3, 4, 5, 6, "ellipsis-end", 20]);
    expect(buildPaginationItems(10, 63)).toEqual([1, "ellipsis-start", 8, 9, 10, 11, 12, "ellipsis-end", 63]);
    expect(buildPaginationItems(19, 20)).toEqual([1, "ellipsis-start", 15, 16, 17, 18, 19, 20]);
  });
});

describe("FlickrPaginationControls", () => {
  it("supports First, Last, page number clicks, items per page changes, and direct page jump", () => {
    const onPageChange = jest.fn();
    const onPerPageChange = jest.fn();

    render(
      <FlickrPaginationControls page={10} pages={63} total={3112} perPage={50} loading={false} onPageChange={onPageChange} onPerPageChange={onPerPageChange} />
    );

    expect(screen.getByText(/Page 10 of 63 · 3112 photos/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "10" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(screen.getByRole("button", { name: "First page" }));
    expect(onPageChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole("button", { name: "12" }));
    expect(onPageChange).toHaveBeenCalledWith(12);

    fireEvent.click(screen.getByRole("button", { name: "Last page" }));
    expect(onPageChange).toHaveBeenCalledWith(63);

    fireEvent.change(screen.getByLabelText("Items per page"), { target: { value: "100" } });
    expect(onPerPageChange).toHaveBeenCalledWith(100);

    fireEvent.change(screen.getByLabelText("Jump to page"), { target: { value: "42" } });
    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(onPageChange).toHaveBeenCalledWith(42);
  });
});
