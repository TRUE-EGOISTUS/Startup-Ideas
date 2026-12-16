import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { TaskChatPage } from "./TaskChat";

const author: User = {
  id: 7,
  email: "author@example.test",
  username: "Author",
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
  close() {
    this.readyState = 3;
  }
  send(value: string) {
    this.sent.push(value);
  }
}

const task = {
  id: "task-1",
  display_id: 14,
  title: "Test conversation",
  status: "open",
  author_id: author.id,
  author_email: author.email,
  execution_mode: "open"
};

const message = {
  id: 51,
  task_id: "task-1",
  user_id: 9,
  sender_name: "Executor",
  text: "Please review this",
  created_at: "2025-01-01T10:00:00Z",
  reactions: [] as { emoji: string; count: number; user_ids: number[] }[]
};

function renderTaskChat(
  messages: typeof message[] = [message],
  olderMessages: typeof message[] = [],
  currentUser: User = author
) {
  useAuthStore.setState({ user: currentUser, loading: false, error: null });
  if (!vi.isMockFunction(api.post)) {
    vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
  }
  vi.stubGlobal("WebSocket", TestWebSocket);
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value: vi.fn()
  });
  vi.spyOn(api, "get").mockImplementation((path, config) => {
    if (path === "/tasks/task-1") return Promise.resolve({ data: task }) as never;
    if (path === "/tasks/task-1/messages") {
      const params = config?.params as Record<string, unknown> | undefined;
      if (params?.search) {
        return Promise.resolve({
          data: [{ ...message, id: 53, text: "Release notes are ready" }]
        }) as never;
      }
      if (params?.before_id) {
        return Promise.resolve({ data: olderMessages }) as never;
      }
      return Promise.resolve({ data: messages }) as never;
    }
    return Promise.resolve({ data: [] }) as never;
  });
  return render(
    <MemoryRouter initialEntries={["/tasks/task-1/chat"]}>
      <Routes>
        <Route path="/tasks/:taskId/chat" element={<TaskChatPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("task chat workflows", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    TestWebSocket.instances = [];
    Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  });

  it("sends a reply linked to the selected message", async () => {
    const post = vi.spyOn(api, "post").mockImplementation((path) =>
      Promise.resolve({
        data: path.endsWith("/messages/")
          ? {
              id: 52,
              task_id: "task-1",
              user_id: author.id,
              text: "Reply",
              reply_to_id: 51,
              created_at: "2025-01-01T10:01:00Z"
            }
          : {}
      }) as never
    );
    renderTaskChat();

    expect(await screen.findByText("Please review this")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "↩" }));
    fireEvent.change(screen.getByPlaceholderText("Напишите сообщение"), {
      target: { value: "Reply" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/tasks/task-1/messages/", {
        text: "Reply",
        reply_to_id: 51
      });
    });
    expect(await screen.findByText("Ответ на сообщение #51")).toBeInTheDocument();
  });

  it("restores a failed draft so it can be sent again", async () => {
    let messageAttempts = 0;
    const post = vi.spyOn(api, "post").mockImplementation((path) => {
      if (path === "/tasks/task-1/messages/" && messageAttempts++ === 0) {
        return Promise.reject(new Error("Network error")) as never;
      }
      if (path === "/tasks/task-1/messages/") {
        return Promise.resolve({
          data: {
            id: 54,
            task_id: "task-1",
            user_id: author.id,
            text: "Retry this draft",
            created_at: "2025-01-01T10:01:00Z"
          }
        }) as never;
      }
      return Promise.resolve({ data: {} }) as never;
    });
    renderTaskChat([]);

    await screen.findByRole("heading", { name: /Test conversation/ });
    fireEvent.change(screen.getByPlaceholderText("Напишите сообщение"), {
      target: { value: "Retry this draft" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));
    fireEvent.click(await screen.findByRole("button", { name: "Повторить" }));

    expect(screen.getByPlaceholderText("Напишите сообщение")).toHaveValue("Retry this draft");
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/tasks/task-1/messages/", {
        text: "Retry this draft",
        reply_to_id: undefined
      });
    });
    expect(await screen.findByText("Retry this draft")).toBeInTheDocument();
  });

  it("can cancel a reply without clearing the drafted text", async () => {
    renderTaskChat();

    await screen.findByText("Please review this");
    fireEvent.click(screen.getByRole("button", { name: "↩" }));
    const composer = screen.getByPlaceholderText("Напишите сообщение");
    expect(composer).toHaveValue("> @Executor wrote:\nPlease review this\n\n");

    fireEvent.click(screen.getByRole("button", { name: "✕" }));

    expect(screen.queryByText(/Ответ на/)).not.toBeInTheDocument();
    expect(composer).toHaveValue("> @Executor wrote:\nPlease review this\n\n");
  });

  it("adds a reaction optimistically and persists it", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
    renderTaskChat();

    await screen.findByText("Please review this");
    fireEvent.click(screen.getByRole("button", { name: "👍 0" }));

    expect(await screen.findByRole("button", { name: "👍 1" })).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(
      "/tasks/task-1/messages/51/reactions",
      { emoji: "👍" }
    );
  });

  it("removes the current user's existing reaction", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
    renderTaskChat([{
      ...message,
      reactions: [{ emoji: "👍", count: 1, user_ids: [author.id] }]
    }]);

    await screen.findByText("Please review this");
    fireEvent.click(screen.getByRole("button", { name: "👍 1" }));

    expect(await screen.findByRole("button", { name: "👍 0" })).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(
      "/tasks/task-1/messages/51/reactions",
      { emoji: "👍" }
    );
  });

  it("denies access to users who are neither task author nor executor", async () => {
    renderTaskChat([message], [], { ...author, id: 8, role: "specialist" });

    expect(await screen.findByText(
      "Чат доступен только автору задачи и назначенному исполнителю."
    )).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Напишите сообщение")).not.toBeInTheDocument();
  });

  it("updates reactions from websocket events and sends socket messages", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
    renderTaskChat();

    expect(await screen.findByText("Please review this")).toBeInTheDocument();
    const socket = TestWebSocket.instances[0];
    socket.open();
    socket.receive({
      type: "reaction",
      message_id: 51,
      emoji: "👍",
      user_id: author.id,
      active: true
    });
    expect(await screen.findByRole("button", { name: "👍 1" })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Напишите сообщение"), {
      target: { value: "Live reply" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(socket.sent).toHaveLength(1);
      const payload = JSON.parse(socket.sent[0]);
      expect(payload.text).toBe("Live reply");
      expect(payload).not.toHaveProperty("reply_to_id");
    });
    expect(post).toHaveBeenCalledWith("/tasks/task-1/messages/read");
  });

  it("searches the chat history and displays server matches", async () => {
    const get = vi.spyOn(api, "get");
    renderTaskChat();

    await screen.findByText("Please review this");
    fireEvent.change(screen.getByPlaceholderText("Поиск по истории"), {
      target: { value: "release notes" }
    });
    fireEvent.click(screen.getByRole("button", { name: "search" }));

    expect(await screen.findByText("Release notes are ready")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/tasks/task-1/messages", {
      params: { search: "release notes", limit: 200 }
    });
  });

  it("loads the previous page when older messages are available", async () => {
    const firstPage = Array.from({ length: 50 }, (_, index) => ({
      ...message,
      id: 100 + index,
      text: `Message ${index}`
    }));
    const older = {
      ...message,
      id: 99,
      text: "Older message"
    };
    const get = vi.spyOn(api, "get");
    renderTaskChat(firstPage, [older]);

    expect(await screen.findByText("Message 0")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Загрузить предыдущие сообщения" }));

    expect(await screen.findByText("Older message")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/tasks/task-1/messages", {
      params: { before_id: 100, limit: 50 }
    });
  }, 30000);

  it("uploads a selected file after creating the chat message", async () => {
    const file = new File(["report"], "report.pdf", { type: "application/pdf" });
    const post = vi.spyOn(api, "post").mockImplementation((path) => {
      if (path === "/tasks/task-1/messages/") {
        return Promise.resolve({
          data: {
            id: 52,
            task_id: "task-1",
            user_id: author.id,
            text: "See attached",
            created_at: "2025-01-01T10:01:00Z"
          }
        }) as never;
      }
      if (path === "/tasks/task-1/messages/52/attachment") {
        return Promise.resolve({
          data: {
            id: 52,
            task_id: "task-1",
            user_id: author.id,
            text: "See attached",
            attachment_url: "/uploads/report.pdf",
            attachment_name: "report.pdf",
            created_at: "2025-01-01T10:01:00Z"
          }
        }) as never;
      }
      return Promise.resolve({ data: {} }) as never;
    });
    const { container } = renderTaskChat();

    await screen.findByText("Please review this");
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [file] }
    });
    fireEvent.change(screen.getByPlaceholderText("Напишите сообщение"), {
      target: { value: "See attached" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    expect(await screen.findByRole("link", { name: /report\.pdf/ })).toHaveAttribute(
      "href",
      "http://localhost:8000/uploads/report.pdf"
    );
    expect(post).toHaveBeenCalledWith(
      "/tasks/task-1/messages/52/attachment",
      expect.any(FormData)
    );
  });
});
