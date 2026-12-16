import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InternalAxiosRequestConfig } from "axios";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { IdeaDetailPage } from "./IdeaDetail";

api.defaults.adapter = (async (config: InternalAxiosRequestConfig) => ({
  data: [],
  status: 200,
  statusText: "OK",
  headers: {},
  config
})) as never;

const specialist: User = {
  id: 7,
  email: "worker@example.test",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

const idea = {
  id: "idea-1",
  display_id: 1,
  title: "Новая платформа",
  short_description: "Описание идеи",
  author_id: 2,
  author_email: "author@example.test",
  status: "open",
  roles_needed: "",
  responses_count: 0,
  created_at: "2025-01-01T00:00:00Z"
};

function renderIdeaDetail() {
  return render(
    <MemoryRouter initialEntries={["/ideas/idea-1"]}>
      <Routes>
        <Route path="/ideas/:ideaId" element={<IdeaDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("idea detail page", () => {
  afterEach(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("lets an eligible specialist submit a response with the selected role", async () => {
    useAuthStore.setState({ user: specialist, loading: false, error: null });
    const get = vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/ideas/idea-1") return Promise.resolve({ data: idea }) as never;
      if (path === "/ideas/projects/my") return Promise.resolve({ data: [] }) as never;
      return Promise.resolve({ data: [] }) as never;
    });
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);

    renderIdeaDetail();
    fireEvent.click(await screen.findByRole("tab", { name: "Откликнуться" }));
    fireEvent.change(screen.getByPlaceholderText("Например: frontend, designer, маркетолог"), {
      target: { value: "  Frontend  " }
    });
    fireEvent.change(screen.getByLabelText("Сообщение"), {
      target: { value: "Готов помочь с интерфейсом" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/ideas/idea-1/interest", {
        role: "Frontend",
        message: "Готов помочь с интерфейсом"
      });
    });
    await waitFor(() => {
      expect(get.mock.calls.filter(([path]) => path === "/ideas/idea-1")).toHaveLength(2);
    });
  });

  it("lets the idea author accept a pending response", async () => {
    useAuthStore.setState({
      user: { ...specialist, id: 2, email: "author@example.test" },
      loading: false,
      error: null
    });
    const get = vi.spyOn(api, "get").mockImplementation((path) => {
      if (path === "/ideas/idea-1") return Promise.resolve({ data: idea }) as never;
      if (path === "/ideas/idea-1/responses") {
        return Promise.resolve({
          data: [{
            id: 19,
            user_id: 7,
            user_nickname: "FrontendDev",
            role: "Frontend",
            message: "Могу присоединиться",
            status: "pending"
          }]
        }) as never;
      }
      if (path === "/ideas/projects/my") return Promise.resolve({ data: [] }) as never;
      return Promise.resolve({ data: [] }) as never;
    });
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);

    renderIdeaDetail();
    fireEvent.click(await screen.findByRole("tab", { name: "Отклики" }));
    fireEvent.click(screen.getByText("Новые"));
    expect(await screen.findByText("Могу присоединиться")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Принять" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/ideas/idea-1/responses/19/accept");
      expect(get.mock.calls.filter(([path]) => path === "/ideas/idea-1/responses")).toHaveLength(2);
    });
  });
});
