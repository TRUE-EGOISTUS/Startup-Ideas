import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { ProjectChatPage } from "./ProjectChat";

const member: User = {
  id: 7,
  email: "worker@example.test",
  username: "worker",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

class ConnectingWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  readyState = ConnectingWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  close() {
    this.readyState = 3;
  }
  send() {}
}

describe("project chat", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
  });

  it("sends a non-empty message through the HTTP fallback when the socket is connecting", async () => {
    useAuthStore.setState({ user: member, loading: false, error: null });
    vi.stubGlobal("WebSocket", ConnectingWebSocket);
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: vi.fn()
    });
    vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/ideas/projects/project-1") {
        return Promise.resolve({
          data: { id: "project-1", display_id: 3, name: "Командный чат", created_by: 2 }
        }) as never;
      }
      if (path === "/projects/project-1/messages") return Promise.resolve({ data: [] }) as never;
      return Promise.resolve({ data: [] }) as never;
    });
    const post = vi.spyOn(api, "post").mockImplementation((path) => {
      if (path === "/projects/project-1/messages") {
        return Promise.resolve({
          data: {
            id: 31,
            project_id: "project-1",
            user_id: 7,
            text: "Готово к обсуждению",
            created_at: "2025-01-01T10:00:00Z",
            channel: "general"
          }
        }) as never;
      }
      return Promise.resolve({ data: {} }) as never;
    });

    render(
      <MemoryRouter initialEntries={["/projects/project-1/chat"]}>
        <Routes>
          <Route path="/projects/:projectId/chat" element={<ProjectChatPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole("heading", { name: /Командный чат/ })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Напишите сообщение"), {
      target: { value: "  Готово к обсуждению  " }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/projects/project-1/messages", {
        text: "Готово к обсуждению",
        channel: "general"
      });
    });
    expect(await screen.findByText("Готово к обсуждению")).toBeInTheDocument();
  });
});
