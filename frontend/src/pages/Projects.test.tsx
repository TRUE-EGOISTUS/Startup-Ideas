import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { ProjectsPage } from "./Projects";

const user: User = {
  id: 7,
  email: "worker@example.test",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

describe("projects page", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("accepts a project invitation and removes it from the list", async () => {
    useAuthStore.setState({ user, loading: false, error: null });
    vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/ideas/projects/invitations/my") {
        return Promise.resolve({
          data: [{
            id: 12,
            project_id: "project-1",
            user_id: user.id,
            role: "Дизайнер",
            status: "pending",
            created_at: "2025-01-01T00:00:00Z",
            project_name: "Новый продукт",
            inviter_username: "Автор"
          }]
        }) as never;
      }
      return Promise.resolve({ data: [] }) as never;
    });
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);

    render(
      <MemoryRouter>
        <ProjectsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText(/приглашает вас в проект «Новый продукт»/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Принять" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/ideas/projects/project-1/invite/12/accept");
    });
    await waitFor(() => {
      expect(screen.queryByText(/приглашает вас в проект «Новый продукт»/)).not.toBeInTheDocument();
    });
  });

  it("filters to the signed-in user's projects and searches project details", async () => {
    useAuthStore.setState({ user, loading: false, error: null });
    vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/ideas/projects/invitations/my") {
        return Promise.resolve({ data: [] }) as never;
      }
      return Promise.resolve({
        data: [
          {
            id: "mine",
            display_id: 1,
            name: "Alpha",
            description: "Design a website",
            tags: "web",
            roles_needed: "Designer",
            created_by: user.id,
            created_at: "2025-01-01T00:00:00Z"
          },
          {
            id: "other",
            display_id: 2,
            name: "Beta",
            description: "Build a mobile app",
            tags: "mobile",
            roles_needed: "Developer",
            created_by: 8,
            created_at: "2025-02-01T00:00:00Z"
          }
        ]
      }) as never;
    });

    render(
      <MemoryRouter>
        <ProjectsPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole("link", { name: "Alpha" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Beta" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Мои проекты" }));

    expect(screen.getByRole("link", { name: "Alpha" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Beta" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Поиск по проектам"), {
      target: { value: "website" }
    });
    expect(screen.getByRole("link", { name: "Alpha" })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Поиск по проектам"), {
      target: { value: "mobile" }
    });
    expect(screen.queryByRole("link", { name: "Alpha" })).not.toBeInTheDocument();
  });
});
