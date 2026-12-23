import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
const refresh = vi.fn();
const searchParamsGet = vi.fn(() => "/devices/dev-1");

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
  useSearchParams: () => ({ get: searchParamsGet }),
}));

vi.mock("../lib/api", () => ({
  api: vi.fn(),
}));

import LoginPage from "../app/login/page";
import { api } from "../lib/api";

describe("owner sign-in page", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("posts credentials and redirects only to a local path", async () => {
    vi.mocked(api).mockResolvedValueOnce({ authenticated: true });
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "owner@example.com" } });
    fireEvent.change(screen.getByLabelText(/Owner password/), { target: { value: "a-secure-owner-passphrase-of-32-chars" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "owner@example.com",
        password: "a-secure-owner-passphrase-of-32-chars",
      }),
    }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/devices/dev-1"));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("shows failed sign-in results without revealing submitted credentials", async () => {
    vi.mocked(api).mockRejectedValueOnce(new Error("Email or password is incorrect."));
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "owner@example.com" } });
    fireEvent.change(screen.getByLabelText(/Owner password/), { target: { value: "a-secure-owner-passphrase-of-32-chars" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect.");
    expect(screen.queryByText("a-secure-owner-passphrase-of-32-chars")).not.toBeInTheDocument();
  });

  it("falls back to the dashboard for an external redirect target", async () => {
    searchParamsGet.mockReturnValueOnce("//attacker.example");
    vi.mocked(api).mockResolvedValueOnce({ authenticated: true });
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "owner@example.com" } });
    fireEvent.change(screen.getByLabelText(/Owner password/), {
      target: { value: "a-secure-owner-passphrase-of-32-chars" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });
});
