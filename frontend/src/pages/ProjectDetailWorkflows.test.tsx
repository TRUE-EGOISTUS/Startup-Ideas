import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Modal } from "antd";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { ProjectDetailPage } from "./ProjectDetail";

const owner: User = {
  id: 4,
  email: "owner@example.test",
  role: "company",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

const project = {
  id: "project-1",
  display_id: 1,
  name: "Team project",
  description: "Build a product",
  roles_needed: "Designer, Developer",
  roles_specialists: "Designer, Developer",
  roles_companies: "Partner",
  tags: "web",
  created_by: owner.id,
  created_at: "2025-01-01T00:00:00Z"
};

const members = [{
  id: 12,
  project_id: project.id,
  user_id: 9,
  username: "Member",
  user_role: "specialist" as const,
  role: "Developer",
  joined_at: "2025-01-01T00:00:00Z"
}];

function renderProjectDetail(isMember = true) {
  useAuthStore.setState({ user: owner, loading: false, error: null });
  vi.spyOn(api, "get").mockImplementation((path) => {
    if (path.endsWith("/members")) {
      return isMember
        ? Promise.resolve({ data: members }) as never
        : Promise.reject(new Error("not a member")) as never;
    }
    return Promise.resolve({ data: project }) as never;
  });

  return render(
    <MemoryRouter initialEntries={["/projects/project-1"]}>
      <Routes>
        <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
        <Route path="/projects" element={<p>Projects list</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("project detail workflows", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("allows an author to remove a project member after confirmation", async () => {
    let confirmation: Parameters<typeof Modal.confirm>[0] | undefined;
    vi.spyOn(Modal, "confirm").mockImplementation((config) => {
      confirmation = config;
      return { destroy: vi.fn(), update: vi.fn() };
    });
    const remove = vi.spyOn(api, "delete").mockResolvedValue({} as never);
    renderProjectDetail();

    fireEvent.click(await screen.findByRole("tab", { name: "Участники" }));
    expect(await screen.findByText("Member")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Кикнуть с проекта" }));

    expect(confirmation?.title).toBe("Удалить участника?");
    await confirmation?.onOk?.();

    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith("/ideas/projects/project-1/members/9");
    });
  });

  it("offers member-only tabs only when the membership request succeeds", async () => {
    renderProjectDetail(false);

    expect(await screen.findByRole("heading", { name: "Team project" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Участники" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Чат" })).not.toBeInTheDocument();
  });

  it("leaves a project only after confirmation", async () => {
    let confirmation: Parameters<typeof Modal.confirm>[0] | undefined;
    vi.spyOn(Modal, "confirm").mockImplementation((config) => {
      confirmation = config;
      return { destroy: vi.fn(), update: vi.fn() };
    });
    const remove = vi.spyOn(api, "delete").mockResolvedValue({} as never);
    renderProjectDetail();

    fireEvent.click(await screen.findByRole("tab", { name: "Настройки" }));
    fireEvent.click(screen.getByRole("button", { name: "Покинуть проект" }));

    expect(confirmation?.title).toBe("Покинуть проект?");
    await confirmation?.onOk?.();

    expect(await screen.findByText("Projects list")).toBeInTheDocument();
    expect(remove).toHaveBeenCalledWith("/ideas/projects/project-1/members/me");
  });

  it("deletes a project role after confirmation", async () => {
    let confirmation: Parameters<typeof Modal.confirm>[0] | undefined;
    vi.spyOn(Modal, "confirm").mockImplementation((config) => {
      confirmation = config;
      return { destroy: vi.fn(), update: vi.fn() };
    });
    const remove = vi.spyOn(api, "delete").mockResolvedValue({} as never);
    renderProjectDetail();

    await screen.findByRole("heading", { name: "Team project" });
    fireEvent.click(screen.getAllByRole("img", { name: "Close" })[0]);

    expect(confirmation?.title).toBe("Удалить роль?");
    await confirmation?.onOk?.();

    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith("/ideas/projects/project-1/roles", {
        params: { role: "Designer", account_type: "specialist" }
      });
    });
  });
});
