import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Modal } from "antd";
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

const company: User = {
  id: 2,
  email: "company@example.test",
  role: "company",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

function renderTaskDetail(user: User, task: Record<string, unknown>, solutions: unknown[] = []) {
  useAuthStore.setState({ user, loading: false, error: null });
  vi.spyOn(api, "get").mockImplementation((url) =>
    Promise.resolve({
      data: url.endsWith("/solutions") ? solutions : task
    } as never)
  );

  return render(
    <MemoryRouter initialEntries={["/tasks/task-1"]}>
      <Routes>
        <Route path="/tasks/:taskId" element={<TaskDetailPage />} />
        <Route path="/tasks" element={<p>Task list</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("task detail workflows", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("lets a specialist respond to an available classic task", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);
    renderTaskDetail(specialist, {
      id: "task-1",
      title: "Classic task",
      status: "open",
      execution_mode: "classic",
      author_id: company.id,
      responses_count: 0
    });

    fireEvent.click(await screen.findByRole("tab", { name: "Отклик" }));
    fireEvent.change(screen.getByLabelText("Сообщение"), {
      target: { value: "Хочу выполнить задачу" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/tasks/task-1/responses", {
        message: "Хочу выполнить задачу"
      });
    });
  });

  it("allows open-task solutions before the submission deadline", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);
    renderTaskDetail(specialist, {
      id: "task-1",
      title: "Open task",
      status: "open",
      execution_mode: "open",
      deadline: new Date(Date.now() + 60_000).toISOString(),
      author_id: company.id
    });

    fireEvent.click(await screen.findByRole("tab", { name: "Решение" }));
    fireEvent.change(screen.getByLabelText("Ссылка на решение"), {
      target: { value: "https://example.com/solution" }
    });
    fireEvent.change(screen.getByLabelText("Комментарий"), {
      target: { value: "Completed" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/tasks/task-1/open-solution", {
        solution_url: "https://example.com/solution",
        comment: "Completed"
      });
    });
  });

  it("does not offer open-task submission after its deadline", async () => {
    renderTaskDetail(specialist, {
      id: "task-1",
      title: "Expired open task",
      status: "open",
      execution_mode: "open",
      deadline: new Date(Date.now() - 60_000).toISOString(),
      author_id: company.id
    });

    expect(await screen.findByRole("heading", { name: "Expired open task" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Решение" })).not.toBeInTheDocument();
  });

  it("lets the company author accept an active response", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    renderTaskDetail(company, {
      id: "task-1",
      title: "Task with response",
      status: "open",
      execution_mode: "classic",
      author_id: company.id,
      responses_count: 1,
      responses: [{
        id: 12,
        user_id: specialist.id,
        user_nickname: "Worker",
        message: "Available",
        status: "pending"
      }]
    });

    fireEvent.click(await screen.findByRole("tab", { name: "Отклики" }));
    fireEvent.click(await screen.findByRole("button", { name: "Назначить" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/tasks/task-1/responses/12/accept");
    });
  });

  it("lets the company author review a classic task submission", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);
    renderTaskDetail(company, {
      id: "task-1",
      title: "Task for review",
      status: "awaiting_review",
      execution_mode: "classic",
      author_id: company.id,
      assigned_to_id: specialist.id,
      executions: [{
        id: 21,
        user_id: specialist.id,
        status: "submitted",
        solution_url: "https://example.com/solution",
        comment: "Done"
      }]
    });

    fireEvent.click(await screen.findByRole("tab", { name: "Выполнение" }));
    fireEvent.click(screen.getByRole("button", { name: "Оставить ревью" }));
    fireEvent.change(screen.getByLabelText("Оценка"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Комментарий"), {
      target: { value: "Отличная работа" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/tasks/task-1/review", {
        rating: 5,
        feedback: "Отличная работа"
      });
    });
  });

  it("confirms rejection of a pending open-task solution", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    let confirmation: Parameters<typeof Modal.confirm>[0] | undefined;
    vi.spyOn(Modal, "confirm").mockImplementation((config) => {
      confirmation = config;
      return { destroy: vi.fn(), update: vi.fn() };
    });
    renderTaskDetail(
      company,
      {
        id: "task-1",
        title: "Open task",
        status: "open",
        execution_mode: "open",
        deadline: new Date(Date.now() + 60_000).toISOString(),
        author_id: company.id
      },
      [{
        id: 31,
        user_id: specialist.id,
        status: "pending",
        solution_url: "https://example.com/solution",
        comment: "Done"
      }]
    );

    fireEvent.click(await screen.findByRole("tab", { name: "Решения" }));
    fireEvent.click(await screen.findByRole("button", { name: "Отклонить" }));
    expect(confirmation?.title).toBe("Отклонить решение?");
    await confirmation?.onOk?.();

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/tasks/task-1/solutions/31/reject");
    });
  });

  it("accepts a submitted open-task solution with a rating", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    renderTaskDetail(
      company,
      {
        id: "task-1",
        title: "Open task",
        status: "open",
        execution_mode: "open",
        author_id: company.id
      },
      [{
        id: 32,
        user_id: specialist.id,
        status: "pending",
        solution_url: "https://example.com/solution",
        comment: "Done"
      }]
    );

    fireEvent.click(await screen.findByRole("tab", { name: "Решения" }));
    fireEvent.change(screen.getByLabelText("ID решения"), { target: { value: "32" } });
    fireEvent.change(screen.getByLabelText("Оценка"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Принять" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith(
        "/tasks/task-1/solutions/32/accept",
        null,
        { params: { rating: 5, feedback: undefined } }
      );
    });
  });

  it("confirms closing a task and returns to the task list", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    let confirmation: Parameters<typeof Modal.confirm>[0] | undefined;
    vi.spyOn(Modal, "confirm").mockImplementation((config) => {
      confirmation = config;
      return { destroy: vi.fn(), update: vi.fn() };
    });
    renderTaskDetail(company, {
      id: "task-1",
      title: "Task to close",
      status: "open",
      execution_mode: "classic",
      author_id: company.id
    });

    fireEvent.click(await screen.findByRole("tab", { name: "Закрыть" }));
    fireEvent.click(screen.getByRole("button", { name: /Закрыть задачу/ }));

    expect(confirmation?.title).toBe("Точно закрыть задачу?");
    await confirmation?.onOk?.();

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/tasks/task-1/close");
      expect(screen.getByText("Task list")).toBeInTheDocument();
    });
  });

  it("keeps response actions disabled when the task already has an executor", async () => {
    renderTaskDetail(company, {
      id: "task-1",
      title: "Assigned task",
      status: "in_progress",
      execution_mode: "classic",
      author_id: company.id,
      assigned_to_id: specialist.id,
      responses: [{
        id: 12,
        user_id: 8,
        message: "Available",
        status: "pending"
      }]
    });

    fireEvent.click(await screen.findByRole("tab", { name: "Отклики" }));

    expect(await screen.findByText("У задачи уже есть исполнитель")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Назначить" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Отклонить" })).toBeDisabled();
  });
});
