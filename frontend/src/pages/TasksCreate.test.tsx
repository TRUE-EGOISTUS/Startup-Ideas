import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { TasksCreatePage } from "./TasksCreate";

const company: User = {
  id: 4,
  email: "company@example.test",
  role: "company",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

describe("task creation page", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("restricts task creation to companies", () => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({ data: [] } as never);

    render(<MemoryRouter><TasksCreatePage /></MemoryRouter>);

    expect(screen.getByText("Создание задач доступно только компаниям.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Создать задачу" })).not.toBeInTheDocument();
  });

  it("creates a task and refreshes only the company's tasks", async () => {
    useAuthStore.setState({ user: company, loading: false, error: null });
    const get = vi.spyOn(api, "get").mockResolvedValue({
      data: [
        { id: "own", display_id: 1, title: "Моя задача", status: "open", author_id: 4, execution_mode: "open" },
        { id: "other", display_id: 2, title: "Чужая задача", status: "open", author_id: 9, execution_mode: "classic" }
      ]
    } as never);
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);

    render(<MemoryRouter><TasksCreatePage /></MemoryRouter>);

    expect(await screen.findByText("Моя задача")).toBeInTheDocument();
    expect(screen.queryByText("Чужая задача")).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Например, собрать лендинг"), {
      target: { value: "React task" }
    });

    fireEvent.click(screen.getByRole("button", { name: "Создать задачу" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/tasks", expect.objectContaining({
        title: "React task",
        execution_mode: "classic",
        visibility: "public"
      }));
      expect(get).toHaveBeenCalledTimes(2);
    });
  }, 20000);
});
