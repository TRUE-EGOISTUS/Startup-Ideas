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

describe("admin company verification", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("approves a pending company", async () => {
    useAuthStore.setState({ user: admin, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({
      data: [{
        id: 24,
        email: "company@example.test",
        username: "startup",
        is_active: true,
        verification_status: "pending",
        company_profile: {
          company_name: "ТехСтарт",
          description: "Новая компания",
          contact_info: "hello@example.test"
        }
      }]
    } as never);
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);

    render(
      <MemoryRouter>
        <AdminCompanyVerificationsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText("ТехСтарт")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Подтвердить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/users/admin/company-verifications/24/approve");
    });
  }, 20_000);
});
