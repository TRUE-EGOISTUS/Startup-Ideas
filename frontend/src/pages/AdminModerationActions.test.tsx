import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { AdminCompanyVerificationsPage } from "./AdminCompanyVerifications";

const admin: User = {
  id: 1,
  email: "admin@example.test",
  username: "admin",
  role: "specialist",
  verification_status: "verified",
  is_superuser: true,
  can_moderate_companies: true
};

describe("admin account and moderator actions", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("blocks an account from the admin account list", async () => {
    useAuthStore.setState({ user: admin, loading: false, error: null });
    const get = vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/users/admin/company-verifications") return Promise.resolve({ data: [] }) as never;
      if (path === "/users/admin/accounts") {
        return Promise.resolve({
          data: [{
            id: 25,
            email: "inactive@example.test",
            username: "target",
            role: "specialist",
            is_active: true,
            is_superuser: false,
            verification_status: "verified"
          }]
        }) as never;
      }
      return Promise.resolve({ data: [] }) as never;
    });
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);

    render(<MemoryRouter><AdminCompanyVerificationsPage /></MemoryRouter>);

    fireEvent.click(screen.getByRole("tab", { name: "Аккаунты" }));
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith("/users/admin/accounts", expect.anything());
      expect(screen.getByText("target")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Заблокировать" }));
    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/users/admin/accounts/25/block");
    });
  }, 20_000);
});
