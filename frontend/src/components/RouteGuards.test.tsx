import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { RequireAdmin, RequireAuth, RequireRole } from "./RouteGuards";
import { useAuthStore, type User } from "../store/auth";

const specialist: User = {
  id: 3,
  email: "specialist@example.test",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

function renderGuard(guard: ReactNode, initialPath = "/protected") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<p>Home page</p>} />
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/protected" element={guard} />
      </Routes>
    </MemoryRouter>
  );
}

describe("route guards", () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
  });

  it("redirects unauthenticated users to login", () => {
    renderGuard(<RequireAuth><p>Private page</p></RequireAuth>);

    expect(screen.getByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Private page")).not.toBeInTheDocument();
  });

  it("redirects users with the wrong role to home", () => {
    useAuthStore.setState({ user: specialist, loading: false, error: null });
    renderGuard(<RequireRole role="company"><p>Company page</p></RequireRole>);

    expect(screen.getByText("Home page")).toBeInTheDocument();
    expect(screen.queryByText("Company page")).not.toBeInTheDocument();
  });

  it("allows a moderator to access admin-protected routes", () => {
    useAuthStore.setState({
      user: { ...specialist, can_moderate_companies: true },
      loading: false,
      error: null
    });
    renderGuard(<RequireAdmin><p>Moderation page</p></RequireAdmin>);

    expect(screen.getByText("Moderation page")).toBeInTheDocument();
  });

  it("allows a signed-in user through an auth guard", () => {
    useAuthStore.setState({ user: specialist, loading: false, error: null });
    renderGuard(<RequireAuth><p>Private page</p></RequireAuth>);

    expect(screen.getByText("Private page")).toBeInTheDocument();
  });

  it("allows a superuser through the admin guard", () => {
    useAuthStore.setState({
      user: { ...specialist, is_superuser: true },
      loading: false,
      error: null
    });
    renderGuard(<RequireAdmin><p>Admin page</p></RequireAdmin>);

    expect(screen.getByText("Admin page")).toBeInTheDocument();
  });

  it("shows loading state before checking an auth guard", () => {
    useAuthStore.setState({ user: null, loading: true, error: null });
    const { container } = renderGuard(<RequireAuth><p>Private page</p></RequireAuth>);

    expect(container.querySelector(".ant-spin")).toBeInTheDocument();
  });

  it("shows loading state before checking role and admin guards", () => {
    useAuthStore.setState({ user: null, loading: true, error: null });
    const roleGuard = renderGuard(<RequireRole role="company"><p>Company page</p></RequireRole>);
    expect(roleGuard.container.querySelector(".ant-spin")).toBeInTheDocument();
    roleGuard.unmount();

    const adminGuard = renderGuard(<RequireAdmin><p>Admin page</p></RequireAdmin>);
    expect(adminGuard.container.querySelector(".ant-spin")).toBeInTheDocument();
  });

  it("redirects an unauthenticated role-guarded user to login", () => {
    renderGuard(<RequireRole role="company"><p>Company page</p></RequireRole>);

    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  it("redirects unauthenticated users from admin routes to login", () => {
    renderGuard(<RequireAdmin><p>Admin page</p></RequireAdmin>);

    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  it("redirects non-moderators away from admin routes", () => {
    useAuthStore.setState({ user: specialist, loading: false, error: null });
    renderGuard(<RequireAdmin><p>Admin page</p></RequireAdmin>);

    expect(screen.getByText("Home page")).toBeInTheDocument();
  });
});
