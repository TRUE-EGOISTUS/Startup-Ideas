import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { HomePage } from "./Home";

const company: User = {
  id: 4,
  email: "company@example.test",
  role: "company",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

describe("home page", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("searches tasks and specialists from their respective home views", async () => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    const get = vi.spyOn(api, "get").mockImplementation((path, config) => {
      if (path === "/tasks") {
        const search = (config as { params?: { search?: string } } | undefined)?.params?.search;
        if (search) {
          return Promise.resolve({
            data: [{
              id: "task-react",
              display_id: 3,
              title: "React interface",
              description: "Build a dashboard",
              status: "open",
              author_id: 8,
              reward: 300,
              required_skills: " React, react "
            }]
          }) as never;
        }
        return Promise.resolve({
          data: [
            {
              id: "task-open",
              display_id: 1,
              title: "Open frontend task",
              description: "Create a page",
              status: "open",
              author_id: 8,
              reward: 200,
              required_skills: "React, TypeScript, react"
            },
            {
              id: "task-closed",
              display_id: 2,
              title: "Closed task",
              status: "closed",
              author_id: 8,
              required_skills: "Python"
            }
          ]
        }) as never;
      }
      return Promise.resolve({
        data: [{
          id: 11,
          username: "designer",
          skills: ["Figma", "React"],
          avatar_url: null,
          weekly_activity: 5,
          weekly_rating: 4.8
        }]
      }) as never;
    });

    render(<MemoryRouter><HomePage /></MemoryRouter>);

    expect(await screen.findByRole("link", { name: /Open frontend task/ })).toHaveAttribute("href", "/tasks/task-open");
    expect(screen.queryByText("Closed task")).not.toBeInTheDocument();
    const reactSkill = screen.getByText("react").closest('[role="button"]');
    expect(reactSkill).toHaveTextContent("1 задач");
    fireEvent.click(reactSkill!);
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith("/tasks", { params: { search: "react" } });
    });
    expect(await screen.findByRole("link", { name: /React interface/ })).toHaveAttribute("href", "/tasks/task-react");

    fireEvent.click(screen.getByRole("button", { name: "Работодателям" }));
    fireEvent.change(screen.getByPlaceholderText("Поиск специалистов и навыков"), {
      target: { value: "  figma  " }
    });
    fireEvent.click(screen.getByRole("button", { name: "Поиск" }));
    const specialistLinks = await screen.findAllByRole("link", { name: /designer/ });
    expect(specialistLinks[0]).toHaveAttribute("href", "/profile/11");
    expect(get).toHaveBeenCalledWith("/users/specialists/home", {
      params: { search: "figma" }
    });
    expect(screen.getByText("Рейтинг: 4.8")).toBeInTheDocument();
  });

  it("opens the employer view by default for a company account", async () => {
    useAuthStore.setState({ user: company, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({ data: [] } as never);

    render(<MemoryRouter><HomePage /></MemoryRouter>);

    expect(await screen.findByText("Специалисты пока не найдены")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Поиск специалистов и навыков")).toBeInTheDocument();
  });
});
