/**
 * @jest-environment jsdom
 */

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import "@testing-library/jest-dom/jest-globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mockReplace = jest.fn();
const mockRefresh = jest.fn();
const mockSearchGet = jest.fn<(key: string) => string | null>();
const mockSignInWithPassword = jest.fn<(credentials: { email: string; password: string }) => Promise<{ error: { message: string } | null }>>();
const mockSignInWithOAuth = jest.fn<(params: { provider: string; options?: { redirectTo?: string } }) => Promise<{ error: { message: string } | null }>>();

jest.mock("next/navigation", () => ({
  __esModule: true,
  useRouter: () => ({
    replace: mockReplace,
    refresh: mockRefresh,
  }),
  useSearchParams: () => ({
    get: mockSearchGet,
  }),
}));

jest.mock("@/lib/supabase/client", () => ({
  __esModule: true,
  createClient: () => ({
    auth: {
      signInWithPassword: mockSignInWithPassword,
      signInWithOAuth: mockSignInWithOAuth,
    },
  }),
}));

describe("AdminLoginForm", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSignInWithPassword.mockResolvedValue({ error: null });
    mockSignInWithOAuth.mockResolvedValue({ error: null });
    mockSearchGet.mockReturnValue(null);
  });

  it("renders unauthorized error message from query params", async () => {
    mockSearchGet.mockImplementation((key: string) => (key === "error" ? "unauthorized" : null));
    const { AdminLoginForm } = await import("@/components/admin/AdminLoginForm");

    render(<AdminLoginForm />);

    expect(screen.getByRole("alert")).toHaveTextContent("This account is not authorized to access the DevBcn admin portal.");
  });

  it("initiates Google OAuth with sanitized admin next destination", async () => {
    mockSearchGet.mockImplementation((key: string) => (key === "next" ? "/admin/social-planner" : null));
    const { AdminLoginForm } = await import("@/components/admin/AdminLoginForm");

    render(<AdminLoginForm />);
    fireEvent.click(screen.getByRole("button", { name: /sign in with google/i }));

    await waitFor(() => {
      expect(mockSignInWithOAuth).toHaveBeenCalledWith({
        provider: "google",
        options: {
          redirectTo: `${globalThis.location.origin}/auth/callback?next=%2Fadmin%2Fsocial-planner`,
        },
      });
    });
  });

  it("rejects open-redirect next values and falls back to /admin", async () => {
    mockSearchGet.mockImplementation((key: string) => (key === "next" ? "//evil.com" : null));
    const { AdminLoginForm } = await import("@/components/admin/AdminLoginForm");

    render(<AdminLoginForm />);
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "admin@devbcn.com" } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: /enter admin/i }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/admin");
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    });
  });
});
