import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { ProfilePage } from "./Profile";

const company: User = {
  id: 2,
  email: "company@example.test",
  role: "company",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

const specialist: User = {
  id: 7,
  email: "specialist@example.test",
  username: "specialist",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

describe("public profile workflows", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("shows specialist information and only links to safe external URLs", async () => {
    useAuthStore.setState({ user: company, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({
      data: {
        id: 99,
        username: "Public specialist",
        role: "specialist",
        is_active: true,
        verification_status: "verified",
        created_at: "2025-01-01T00:00:00Z",
        updated_at: null,
        specialist_profile: {
          id: 4,
          user_id: 99,
          skills: "React, TypeScript",
          bio: "Frontend developer",
          rating: 4.7,
          github_url: "https://github.com/example",
          portfolio: "javascript:alert(1)",
          avatar_url: null,
          cover_url: null
        }
      }
    } as never);

    render(
      <MemoryRouter initialEntries={["/profile/99"]}>
        <Routes>
          <Route path="/profile/:userId" element={<ProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: "Public specialist" })).toBeInTheDocument();
    expect(screen.getByText("Frontend developer")).toBeInTheDocument();
    expect(screen.getByText("4.7")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Открыть GitHub/ })).toHaveAttribute(
      "href",
      "https://github.com/example"
    );
    expect(screen.queryByRole("link", { name: "Открыть портфолио" })).not.toBeInTheDocument();
    expect(screen.getByText("javascript:alert(1)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Пригласить в проект" })).toBeInTheDocument();
  });

  it("saves a company's profile through the company-specific endpoint", async () => {
    useAuthStore.setState({ user: company, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({
      data: {
        company_name: "Old name",
        description: "Old description",
        contact_info: "old@example.com"
      }
    } as never);
    const put = vi.spyOn(api, "put").mockResolvedValue({
      data: {
        company_name: "New name",
        description: "New description",
        contact_info: "new@example.com"
      }
    } as never);

    render(
      <MemoryRouter initialEntries={["/profile"]}>
        <Routes>
          <Route path="/profile" element={<ProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(await screen.findByLabelText("Название компании"), {
      target: { value: "New name" }
    });
    fireEvent.change(screen.getByLabelText("Контакты"), {
      target: { value: "new@example.com" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Сохранить профиль/ }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/users/me/profile/company", {
        company_name: "New name",
        description: "Old description",
        contact_info: "new@example.com"
      });
    });
  });

  it("saves a specialist profile through the specialist-specific endpoint", async () => {
    useAuthStore.setState({ user: specialist, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({
      data: {
        skills: "React",
        bio: "Frontend developer",
        rating: 4.7,
        github_url: "",
        portfolio: ""
      }
    } as never);
    const put = vi.spyOn(api, "put").mockResolvedValue({
      data: { skills: "React, TypeScript", bio: "Frontend developer", rating: 4.7 }
    } as never);

    render(
      <MemoryRouter initialEntries={["/profile"]}>
        <Routes>
          <Route path="/profile" element={<ProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(await screen.findByLabelText("Навыки"), {
      target: { value: "React, TypeScript" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Сохранить профиль/ }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith(
        "/users/me/profile/specialist",
        expect.objectContaining({ skills: "React, TypeScript" })
      );
    });
    expect(screen.getByText("4.7")).toBeInTheDocument();
  });

  it("saves account information and reloads the signed-in user", async () => {
    const loadMe = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ user: company, loading: false, error: null, loadMe });
    vi.spyOn(api, "get").mockResolvedValue({
      data: { company_name: "Example", description: "", contact_info: "" }
    } as never);
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);

    render(
      <MemoryRouter initialEntries={["/profile"]}>
        <Routes>
          <Route path="/profile" element={<ProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(await screen.findByLabelText("Имя пользователя"), {
      target: { value: "new-name" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Сохранить изменения/ }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/users/me", {
        email: company.email,
        username: "new-name"
      });
    });
    expect(loadMe).toHaveBeenCalledOnce();
  });

  it("loads projects, chooses a role, and sends a project invitation", async () => {
    useAuthStore.setState({ user: company, loading: false, error: null });
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);
    const project = {
      id: "project-1",
      display_id: 1,
      name: "Team project",
      created_by: company.id,
      roles_specialists: "Designer, Developer",
      roles_companies: null,
      roles_needed: null,
      created_at: "2025-01-01T00:00:00Z"
    };
    const get = vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/ideas/projects/my") return Promise.resolve({ data: [project] }) as never;
      return Promise.resolve({
        data: {
          id: 99,
          username: "Public specialist",
          role: "specialist",
          is_active: true,
          created_at: "2025-01-01T00:00:00Z",
          updated_at: null,
          specialist_profile: null
        }
      }) as never;
    });

    render(
      <MemoryRouter initialEntries={["/profile/99"]}>
        <Routes>
          <Route path="/profile/:userId" element={<ProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole("button", { name: "Пригласить в проект" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Тип приглашаемого участника: Специалист")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/ideas/projects/my");
    fireEvent.mouseDown(screen.getAllByRole("combobox")[0]);
    fireEvent.click(await screen.findByText("Team project (#1)"));
    fireEvent.click(screen.getByRole("button", { name: "Отправить приглашение" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith(
        "/ideas/projects/project-1/invite/99",
        null,
        { params: { role: "Designer" } }
      );
    });
  });
});
