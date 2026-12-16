import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { ProjectChatPage } from "./ProjectChat";

const owner: User = {
  id: 2,
  email: "owner@example.test",
  username: "Owner",
  role: "company",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

class ConnectingWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static instances: ConnectingWebSocket[] = [];
  readyState = ConnectingWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  constructor() {
    ConnectingWebSocket.instances.push(this);
  }
  open() {
    this.readyState = ConnectingWebSocket.OPEN;
    this.onopen?.();
  }
  receive(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
  close() {
    this.readyState = 3;
  }
  send() {}
}

const firstMessage = {
  id: 41,
  project_id: "project-1",
  user_id: 9,
  sender_name: "Member",
  text: "Hello project",
  created_at: "2025-01-01T10:00:00Z",
  channel: "general",
  reactions: [] as { emoji: string; count: number; user_ids: number[] }[]
};

function renderProjectChat(messages: typeof firstMessage[] = []) {
  useAuthStore.setState({ user: owner, loading: false, error: null });
  if (!vi.isMockFunction(api.post)) {
    vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
  }
  if (!vi.isMockFunction(api.post)) {
    vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
  }
  ConnectingWebSocket.instances = [];
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value: vi.fn()
  });
  vi.stubGlobal("WebSocket", ConnectingWebSocket);
  vi.spyOn(api, "get").mockImplementation((path, config) => {
    if (path === "/ideas/projects/project-1") {
      return Promise.resolve({
        data: {
          id: "project-1",
          display_id: 3,
          name: "Team project",
          created_by: owner.id
        }
      }) as never;
    }
    if (path === "/projects/project-1/announcements") {
      return Promise.resolve({
        data: [{
          id: 81,
          project_id: "project-1",
          user_id: owner.id,
          text: "Existing announcement",
          created_at: "2025-01-01T10:00:00Z",
          is_pinned: false
        }]
      }) as never;
    }
    if (path === "/projects/project-1/messages") {
      const params = config?.params as Record<string, unknown> | undefined;
      if (params?.search) {
        return Promise.resolve({
          data: [{ ...firstMessage, id: 42, text: "Release notes are ready" }]
        }) as never;
      }
      return Promise.resolve({ data: messages }) as never;
    }
    return Promise.resolve({ data: [] }) as never;
  });

  return render(
    <MemoryRouter initialEntries={["/projects/project-1/chat"]}>
      <Routes>
        <Route path="/projects/:projectId/chat" element={<ProjectChatPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("project chat workflows", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    ConnectingWebSocket.instances = [];
    Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  });

  it("publishes and pins a project announcement", async () => {
    vi.spyOn(api, "post").mockImplementation((path) => {
      if (path === "/projects/project-1/messages/announce") {
        return Promise.resolve({
          data: {
            id: 82,
            project_id: "project-1",
            user_id: owner.id,
            text: "Schedule update",
            created_at: "2025-01-01T11:00:00Z",
            is_pinned: false
          }
        }) as never;
      }
      if (path === "/projects/project-1/messages/81/pin") {
        return Promise.resolve({
          data: { id: 81, is_pinned: true }
        }) as never;
      }
      return Promise.resolve({ data: {} }) as never;
    });
    renderProjectChat();

    expect(await screen.findByText("Existing announcement")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Например: созвон сегодня в 19:00"), {
      target: { value: "  Schedule update  " }
    });
    fireEvent.click(screen.getByRole("button", { name: "Опубликовать" }));

    expect(await screen.findByText("Schedule update")).toBeInTheDocument();
    const pinButtons = screen.getAllByRole("button", { name: "Закрепить" });
    fireEvent.click(pinButtons[pinButtons.length - 1]);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/projects/project-1/messages/81/pin"
      );
    });
    expect(await screen.findByRole("button", { name: "Открепить" })).toBeInTheDocument();
  });

  it("searches project messages and displays matching results", async () => {
    const get = vi.spyOn(api, "get");
    renderProjectChat([firstMessage]);

    expect(await screen.findByText("Hello project")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Поиск по истории"), {
      target: { value: "release notes" }
    });
    fireEvent.click(screen.getByRole("button", { name: "search" }));

    expect(await screen.findByText("Release notes are ready")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/projects/project-1/messages", {
      params: { search: "release notes", limit: 200, channel: "general" }
    });
  });

  it("adds a reaction to a project message", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
    renderProjectChat([firstMessage]);

    await screen.findByText("Hello project");
    fireEvent.click(screen.getByRole("button", { name: "👍 0" }));

    expect(await screen.findByRole("button", { name: "👍 1" })).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(
      "/projects/project-1/messages/41/reactions",
      { emoji: "👍" }
    );
  });

  it("removes the current user's existing project reaction", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} } as never);
    renderProjectChat([{
      ...firstMessage,
      reactions: [{ emoji: "👍", count: 1, user_ids: [owner.id] }]
    }]);

    await screen.findByText("Hello project");
    fireEvent.click(screen.getByRole("button", { name: "👍 1" }));

    expect(await screen.findByRole("button", { name: "👍 0" })).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith(
      "/projects/project-1/messages/41/reactions",
      { emoji: "👍" }
    );
  });

  it("adds live announcements and messages received on the websocket", async () => {
    renderProjectChat();
    expect(await screen.findByText("Existing announcement")).toBeInTheDocument();

    const socket = ConnectingWebSocket.instances[0];
    act(() => {
      socket.open();
      socket.receive({
        type: "announcement",
        id: 90,
        project_id: "project-1",
        user_id: owner.id,
        text: "Live announcement",
        created_at: "2025-01-01T12:00:00Z"
      });
      socket.receive({
        type: "message",
        id: 91,
        project_id: "project-1",
        user_id: 9,
        sender_name: "Member",
        text: "Live chat message",
        created_at: "2025-01-01T12:01:00Z",
        channel: "general"
      });
      socket.receive({
        type: "reaction",
        message_id: 91,
        emoji: "👍",
        user_id: owner.id,
        active: true,
        channel: "general"
      });
      socket.receive({
        type: "pin_update",
        id: 91,
        is_pinned: true
      });
    });

    expect(await screen.findByText("Live announcement")).toBeInTheDocument();
    expect(await screen.findByText("Live chat message")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "👍 1" })).toBeInTheDocument();
    expect(screen.getByText("Закреплённое объявление")).toBeInTheDocument();
  });

  it("sends a regular project message through the API when the socket is connecting", async () => {
    const post = vi.spyOn(api, "post").mockImplementation((path) => {
      if (path === "/projects/project-1/messages") {
        return Promise.resolve({
          data: {
            id: 44,
            project_id: "project-1",
            user_id: owner.id,
            text: "REST message",
            channel: "general",
            created_at: "2025-01-01T10:00:00Z"
          }
        }) as never;
      }
      return Promise.resolve({ data: {} }) as never;
    });
    renderProjectChat();

    await screen.findByRole("heading", { name: /Team project/ });
    fireEvent.change(screen.getByPlaceholderText("Напишите сообщение"), {
      target: { value: "REST message" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => expect(post).toHaveBeenCalledWith(
      "/projects/project-1/messages",
      { text: "REST message", channel: "general" }
    ));
    expect(await screen.findByText("REST message")).toBeInTheDocument();
  });

  it("marks a failed project message and lets the user retry it", async () => {
    let attempts = 0;
    const post = vi.spyOn(api, "post").mockImplementation((path) => {
      if (path === "/projects/project-1/messages" && attempts++ === 0) {
        return Promise.reject(new Error("Network error")) as never;
      }
      if (path === "/projects/project-1/messages") {
        return Promise.resolve({
          data: {
            id: 45,
            project_id: "project-1",
            user_id: owner.id,
            text: "Retry message",
            channel: "general",
            created_at: "2025-01-01T10:00:00Z"
          }
        }) as never;
      }
      return Promise.resolve({ data: {} }) as never;
    });
    renderProjectChat();

    await screen.findByRole("heading", { name: /Team project/ });
    fireEvent.change(screen.getByPlaceholderText("Напишите сообщение"), {
      target: { value: "Retry message" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));
    fireEvent.click(await screen.findByRole("button", { name: "Повторить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledTimes(3);
      expect(screen.queryByText("Ошибка")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Retry message")).toBeInTheDocument();
  });

  it("uploads a selected file after creating a project message", async () => {
    const file = new File(["design"], "design.pdf", { type: "application/pdf" });
    const post = vi.spyOn(api, "post").mockImplementation((path) => {
      if (path === "/projects/project-1/messages") {
        return Promise.resolve({
          data: {
            id: 43,
            project_id: "project-1",
            user_id: owner.id,
            text: "Design attached",
            channel: "general",
            created_at: "2025-01-01T10:00:00Z"
          }
        }) as never;
      }
      if (path === "/projects/project-1/messages/43/attachment") {
        return Promise.resolve({
          data: {
            id: 43,
            project_id: "project-1",
            user_id: owner.id,
            text: "Design attached",
            channel: "general",
            attachment_url: "/uploads/design.pdf",
            attachment_name: "design.pdf",
            created_at: "2025-01-01T10:00:00Z"
          }
        }) as never;
      }
      return Promise.resolve({ data: {} }) as never;
    });
    const { container } = renderProjectChat();

    await screen.findByRole("heading", { name: /Team project/ });
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [file] }
    });
    fireEvent.change(screen.getByPlaceholderText("Напишите сообщение"), {
      target: { value: "Design attached" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    expect(await screen.findByRole("link", { name: /design\.pdf/ })).toHaveAttribute(
      "href",
      "http://localhost:8000/uploads/design.pdf"
    );
    expect(post).toHaveBeenCalledWith(
      "/projects/project-1/messages/43/attachment",
      expect.any(FormData)
    );
  });
});
