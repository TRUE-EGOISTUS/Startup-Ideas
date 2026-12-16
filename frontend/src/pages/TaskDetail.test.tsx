import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { TaskDetailPage } from "./TaskDetail";

const specialist: User = {
  id: 7,
  email: "worker@example.test",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

function renderTaskDetail() {
  return render(
    <MemoryRouter initialEntries={["/tasks/task-1"]}>
      <Routes>
        <Route path="/tasks/:taskId" element={<TaskDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("task detail page", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("allows a specialist to submit an open-task solution before its deadline", async () => {
    useAuthStore.setState({ user: specialist, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({
      data: {
        id: "task-1",
        display_id: 1,
        title: "Тест открытой задачи",
        description: "Описание",
        status: "open",
        execution_mode: "open",
        deadline: new Date(Date.now() + 60_000).toISOString(),
        author_id: 2,
        responses_count: 0
      }
    } as never);
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);

    renderTaskDetail();
    fireEvent.click(await screen.findByRole("tab", { name: "Решение" }));
    fireEvent.change(screen.getByLabelText("Комментарий"), {
      target: { value: "Готово" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/tasks/task-1/open-solution", {
        comment: "Готово"
      });
    });
  });

  it("does not offer open-solution submission after the deadline", async () => {
    useAuthStore.setState({ user: specialist, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({
      data: {
        id: "task-1",
        display_id: 1,
        title: "Задача с истекшим сроком",
        status: "open",
        execution_mode: "open",
        deadline: "2000-01-01T00:00:00Z",
        author_id: 2,
        responses_count: 0
      }
    } as never);

    renderTaskDetail();

    expect(await screen.findByRole("heading", { name: "Задача с истекшим сроком" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Решение" })).not.toBeInTheDocument();
  });
});
