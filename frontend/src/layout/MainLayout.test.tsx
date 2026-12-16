import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { useThemeStore } from "../store/theme";
import { MainLayout } from "./MainLayout";

const moderator: User = {
  id: 8,
  email: "moderator@example.test",
  username: "moderator",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: true
};

function CurrentPath() {
  const { pathname } = useLocation();
  return <p data-testid="path">{pathname}</p>;
}

describe("main layout", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    useThemeStore.setState({ dark: false });
    vi.restoreAllMocks();
  });

  it("loads notifications, marks one read, and navigates to its target", async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    const loadMe = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ user: moderator, loading: false, error: null, logout, loadMe } as never);
    const get = vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/notifications") {
        return Promise.resolve({
          data: [{
            id: 31,
            title: "Новое сообщение",
            message: "В проекте есть ответ",
            link: "/tasks",
            is_read: false,
            created_at: "2025-01-01T10:00:00Z"
          }]
        }) as never;
      }
      if (path === "/notifications/counts") return Promise.resolve({ data: { total: 1, unread: 1 } }) as never;
      return Promise.resolve({ data: {} }) as never;
    });
    const patch = vi.spyOn(api, "patch").mockResolvedValue({} as never);

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route index element={<><p>Home content</p><Outlet /></>} />
            <Route path="tasks" element={<p>Tasks content</p>} />
            <Route path="admin/company-verifications" element={<p>Moderation content</p>} />
          </Route>
        </Routes>
        <CurrentPath />
      </MemoryRouter>
    );

    expect(await screen.findByText("moderator@example.test")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/notifications");
    expect(get).toHaveBeenCalledWith("/notifications/counts");
    expect(screen.getByRole("link", { name: "Модерация" })).toHaveAttribute("href", "/admin/company-verifications");

    fireEvent.click(screen.getByRole("button", { name: "Уведомления" }));
    fireEvent.click(await screen.findByText("Новое сообщение"));
    await waitFor(() => {
      expect(patch).toHaveBeenCalledWith("/notifications/31/read");
      expect(screen.getByTestId("path")).toHaveTextContent("/tasks");
    });
  });

  it("supports anonymous access, mobile navigation, theme toggling, and logout", async () => {
    const loadMe = vi.fn().mockResolvedValue(undefined);
    const logout = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ user: null, loading: false, error: null, loadMe, logout } as never);
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: {} } as never);

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route index element={<p>Home content</p>} />
            <Route path="tasks" element={<p>Tasks content</p>} />
            <Route path="login" element={<p>Login content</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole("link", { name: "Войти" })).toHaveAttribute("href", "/login");
    expect(get).not.toHaveBeenCalledWith("/notifications");
    expect(loadMe).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Включить темную тему" }));
    expect(useThemeStore.getState().dark).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: /menu/i }));
    fireEvent.click(screen.getAllByRole("link", { name: "Задачи" }).slice(-1)[0]);
    expect(await screen.findByText("Tasks content")).toBeInTheDocument();
  });

  it("shows company verification states and a rejection reason", async () => {
    const company: User = {
      ...moderator,
      role: "company",
      verification_status: "pending",
      can_moderate_companies: false
    };
    const loadMe = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ user: company, loading: false, error: null, loadMe } as never);
    vi.spyOn(api, "get").mockImplementation((path) =>
      Promise.resolve({
        data: path === "/notifications/counts" ? { total: 0, unread: 0 } : []
      }) as never
    );

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<MainLayout />}>
            <Route index element={<p>Home content</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Профиль компании ожидает проверки")).toBeInTheDocument();
    useAuthStore.setState({
      user: {
        ...company,
        verification_status: "rejected",
        verification_rejection_reason: "Нужно добавить контактные данные"
      }
    });

    expect(await screen.findByText("Нужно добавить контактные данные")).toBeInTheDocument();
  });
});
