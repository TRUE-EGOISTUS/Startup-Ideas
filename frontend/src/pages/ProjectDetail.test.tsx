import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { ProjectDetailPage } from "./ProjectDetail";

const member: User = {
  id: 7,
  email: "worker@example.test",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

function renderProjectDetail() {
  return render(
    <MemoryRouter initialEntries={["/projects/project-1"]}>
      <Routes>
        <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("project detail page", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("shows member-only collaboration tools and project members", async () => {
    useAuthStore.setState({ user: member, loading: false, error: null });
    vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/ideas/projects/project-1") {
        return Promise.resolve({
          data: {
            id: "project-1",
            name: "Командный проект",
            description: "Рабочее пространство",
            created_by: 2,
            creator_email: "author@example.test",
            roles_specialists: "Frontend"
          }
        }) as never;
      }
      if (path === "/ideas/projects/project-1/members") {
        return Promise.resolve({
          data: [{
            id: 1,
            project_id: "project-1",
            user_id: 7,
            username: "worker",
            role: "Frontend",
            user_role: "specialist"
          }]
        }) as never;
      }
      return Promise.resolve({ data: [] }) as never;
    });

    renderProjectDetail();

    expect(await screen.findByRole("heading", { name: "Командный проект" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Чат" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Участники" }));
    expect(await screen.findByText("Участников: 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "worker" })).toHaveAttribute("href", "/profile/7");
  });

  it("does not expose member tabs when membership cannot be loaded", async () => {
    vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/ideas/projects/project-1") {
        return Promise.resolve({ data: { id: "project-1", name: "Открытый проект", created_by: 2 } }) as never;
      }
      return Promise.reject(new Error("not a member")) as never;
    });

    renderProjectDetail();

    expect(await screen.findByRole("heading", { name: "Открытый проект" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Чат" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Участники" })).not.toBeInTheDocument();
  });
});
