import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore } from "../store/auth";
import { TasksPage } from "./Tasks";

describe("tasks page", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("omits closed tasks and searches the remaining task content", async () => {
    vi.spyOn(api, "get").mockResolvedValue({
      data: [
        {
          id: "open-task",
          display_id: 1,
          title: "Сайт",
          description: "Нужен frontend",
          status: "open",
          author_id: 2,
          responses_count: 3
        },
        {
          id: "closed-task",
          display_id: 2,
          title: "Закрытая задача",
          status: "closed",
          author_id: 2
        }
      ]
    } as never);

    render(
      <MemoryRouter>
        <TasksPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole("link", { name: "Сайт" })).toHaveAttribute("href", "/tasks/open-task");
    expect(screen.queryByText("Закрытая задача")).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Поиск по задачам и навыкам"), {
      target: { value: "frontend" }
    });

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Сайт" })).toBeInTheDocument();
    });
    expect(api.get).toHaveBeenCalledWith("/tasks");
  });

  it("filters tasks to the current user and sorts them by difficulty", async () => {
    useAuthStore.setState({
      user: {
        id: 7,
        email: "worker@example.test",
        role: "specialist",
        verification_status: "verified",
        is_superuser: false,
        can_moderate_companies: false
      },
      loading: false,
      error: null
    });
    vi.spyOn(api, "get").mockResolvedValue({
      data: [
        {
          id: "hard",
          display_id: 1,
          title: "Hard task",
          status: "open",
          author_id: 2,
          assigned_to_id: 7,
          difficulty: "hard",
          reward: 30
        },
        {
          id: "medium",
          display_id: 2,
          title: "Medium task",
          status: "open",
          author_id: 7,
          difficulty: "medium",
          reward: 10
        },
        {
          id: "other",
          display_id: 3,
          title: "Other task",
          status: "open",
          author_id: 9,
          difficulty: "easy",
          reward: 5
        }
      ]
    } as never);

    render(
      <MemoryRouter>
        <TasksPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole("link", { name: "Hard task" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Мои задачи" }));
    expect(screen.queryByRole("link", { name: "Other task" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Фильтр/ }));
    fireEvent.click(await screen.findByText("По сложности"));

    const taskLinks = screen.getAllByRole("link").map((link) => link.textContent);
    expect(taskLinks.indexOf("Medium task")).toBeLessThan(taskLinks.indexOf("Hard task"));
  });
});
