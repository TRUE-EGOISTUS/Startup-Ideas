import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { AdminCompanyVerificationsPage } from "./AdminCompanyVerifications";

const admin: User = {
  id: 1,
  email: "admin@example.test",
  role: "specialist",
  verification_status: "verified",
  is_superuser: true,
  can_moderate_companies: true
};

const company = {
  id: 12,
  email: "company@example.test",
  username: "company",
  is_active: true,
  verification_status: "pending" as const,
  company_profile: {
    company_name: "Example Company",
    description: "Builds software",
    contact_info: "contact@example.test"
  }
};

function renderAdminPage() {
  useAuthStore.setState({ user: admin, loading: false, error: null });
  vi.spyOn(api, "get").mockImplementation((path) => {
    if (path === "/users/admin/company-verifications") {
      return Promise.resolve({ data: [company] }) as never;
    }
    if (path === "/users/admin/moderators") {
      return Promise.resolve({
        data: {
          moderators: [{
            id: 20,
            email: "moderator@example.test",
            username: "moderator",
            is_active: true,
            created_at: "2025-01-01T00:00:00Z"
          }],
          invitations: [{
            id: 21,
            email: "invitee@example.test",
            expires_at: "2025-01-05T00:00:00Z",
            expired: false
          }]
        }
      }) as never;
    }
    return Promise.resolve({ data: [] }) as never;
  });
  return render(
    <MemoryRouter>
      <AdminCompanyVerificationsPage />
    </MemoryRouter>
  );
}

describe("admin company verification workflows", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("requires a reason and submits company rejection", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
    renderAdminPage();

    expect(await screen.findByText("Example Company")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Отклонить" }));
    fireEvent.change(screen.getByPlaceholderText("Например: заполните описание компании и контактные данные"), {
      target: { value: "Missing contact details" }
    });
    const rejectButtons = screen.getAllByRole("button", { name: "Отклонить" });
    fireEvent.click(rejectButtons[rejectButtons.length - 1]);

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith(
        "/users/admin/company-verifications/12/reject",
        null,
        { params: { reason: "Missing contact details" } }
      );
    });
  });

  it("invites, resends, and revokes moderator access", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
    const remove = vi.spyOn(api, "delete").mockResolvedValue({ data: {} } as never);
    renderAdminPage();

    fireEvent.click(await screen.findByRole("tab", { name: "Модераторы" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Пригласить нового сотрудника" }));
    fireEvent.change(screen.getByPlaceholderText("employee@example.com"), {
      target: { value: "  new@example.test  " }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить приглашение" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/users/admin/moderator-invitations", null, {
        params: { email: "new@example.test" }
      });
    });

    fireEvent.click(await screen.findByRole("button", { name: "Отправить повторно" }));
    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/users/admin/moderator-invitations/21/resend");
    });
    fireEvent.click(screen.getByRole("button", { name: "Отозвать" }));
    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith("/users/admin/moderator-invitations/21");
    });
    fireEvent.click(screen.getByRole("button", { name: "Отозвать права" }));
    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/users/admin/moderators/20/revoke");
    });
  }, 30000);
});
