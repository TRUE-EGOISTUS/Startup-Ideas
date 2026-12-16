import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { TaskChatPage } from "./TaskChat";

const author: User = {
  id: 7,
  email: "author@example.test",
  username: "author",
  role: "company",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

class TestWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static instances: TestWebSocket[] = [];
  readyState = TestWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  sent: string[] = [];
  constructor() {
    TestWebSocket.instances.push(this);
  }
  open() {
    this.readyState = TestWebSocket.OPEN;
    this.onopen?.();
  }
  receive(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
  send(value: string) {
    this.sent.push(value);
  }
  close() {
    this.readyState = 3;
  }
}

const task = {
  id: "task-1",
  display_id: 14,
  title: "Тестирование чата",
  description: "Обсудить ход работы",
  status: "open",
  author_id: 7,
  author_email: "author@example.test",
  reward: 500,
  execution_mode: "open"
};

const firstMessage = {
  id: 51,
  task_id: "task-1",
  user_id: 9,
  sender_name: "Executor",
  text: "Готово: https://example.test",
  created_at: "2025-01-01T10:00:00Z",
  reactions: []
};

function renderTaskChat() {
  return render(
    <MemoryRouter initialEntries={["/tasks/task-1/chat"]}>
      <Routes>
        <Route path="/tasks/:taskId/chat" element={<TaskChatPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("task chat", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    TestWebSocket.instances = [];
    Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  });

  it("sends a message using HTTP while the websocket connects", async () => {
    useAuthStore.setState({ user: author, loading: false, error: null });
    vi.stubGlobal("WebSocket", TestWebSocket);
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: vi.fn()
    });
    vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/tasks/task-1") return Promise.resolve({ data: task }) as never;
      if (path === "/tasks/task-1/messages") return Promise.resolve({ data: [firstMessage] }) as never;
      return Promise.resolve({ data: [] }) as never;
    });
    const post = vi.spyOn(api, "post").mockImplementation((path) => {
      if (path === "/tasks/task-1/messages/") {
        return Promise.resolve({
          data: {
            id: 53,
            task_id: "task-1",
            user_id: 7,
            text: "Проверю",
            created_at: "2025-01-01T10:02:00Z"
          }
        }) as never;
      }
      return Promise.resolve({ data: {} }) as never;
    });

    renderTaskChat();

    expect(await screen.findByRole("heading", { name: /Тестирование чата/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://example.test" })).toHaveAttribute(
      "href",
      "https://example.test"
    );

    fireEvent.change(screen.getByPlaceholderText("Напишите сообщение"), {
      target: { value: "Проверю" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/tasks/task-1/messages/", {
        text: "Проверю",
        reply_to_id: undefined
      });
    });
    expect(await screen.findByText("Проверю")).toBeInTheDocument();
  });

  it("keeps the task conversation hidden from unrelated users", async () => {
    useAuthStore.setState({
      user: { ...author, id: 30 },
      loading: false,
      error: null
    });
    vi.stubGlobal("WebSocket", TestWebSocket);
    vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/tasks/task-1") return Promise.resolve({ data: task }) as never;
      return Promise.resolve({ data: [] }) as never;
    });
    vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);

    renderTaskChat();

    expect(await screen.findByText("Чат доступен только автору задачи и назначенному исполнителю.")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Напишите сообщение")).not.toBeInTheDocument();
  });
});
