import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Modal } from "antd";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { IdeaDetailPage } from "./IdeaDetail";

const author: User = {
  id: 4,
  email: "author@example.test",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

const specialist: User = {
  ...author,
  id: 7,
  email: "worker@example.test"
};

const idea = {
  id: "idea-1",
  display_id: 1,
  title: "Shared idea",
  short_description: "A useful product",
  author_id: author.id,
  status: "open",
  created_at: "2025-01-01T00:00:00Z",
  responses_count: 1,
  team_count: 0,
  roles_needed: "Designer, Developer",
  roles_specialists: "Designer, Developer",
  roles_companies: "Partner",
  tags: "web"
};

function renderIdeaDetail(user: User, responses: Record<string, unknown>[] = [], ideaData = idea) {
  useAuthStore.setState({ user, loading: false, error: null });
  vi.spyOn(api, "get").mockImplementation((path) => {
    if (path === "/ideas/projects/my") return Promise.resolve({ data: [] }) as never;
    if (path.endsWith("/responses")) return Promise.resolve({ data: responses }) as never;
    return Promise.resolve({ data: ideaData }) as never;
  });

  return render(
    <MemoryRouter initialEntries={["/ideas/idea-1"]}>
      <Routes>
        <Route path="/ideas/:ideaId" element={<IdeaDetailPage />} />
        <Route path="/ideas" element={<p>Ideas list</p>} />
        <Route path="/projects/:projectId" element={<p>Converted project</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("idea detail workflows", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("lets the author edit idea details", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    renderIdeaDetail(author);

    fireEvent.click(await screen.findByRole("tab", { name: "Редактировать" }));
    fireEvent.change(screen.getByLabelText("Название"), {
      target: { value: "Updated idea" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith(
        "/ideas/idea-1",
        expect.objectContaining({ title: "Updated idea" })
      );
    });
  });

  it("lets the author pause an open idea", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    renderIdeaDetail(author);

    fireEvent.click(await screen.findByRole("tab", { name: "Статус и роли" }));
    fireEvent.click(screen.getByRole("button", { name: "Приостановить" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/ideas/idea-1/status", null, {
        params: { status: "paused" }
      });
    });
  });

  it("lets an unaffiliated specialist send a role-based response", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);
    renderIdeaDetail(specialist, [], { ...idea, roles_needed: "" });

    fireEvent.click(await screen.findByRole("tab", { name: "Откликнуться" }));
    fireEvent.change(screen.getByPlaceholderText("Например: frontend, designer, маркетолог"), {
      target: { value: "  UX designer  " }
    });
    fireEvent.change(screen.getByLabelText("Сообщение"), {
      target: { value: "I would like to join" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/ideas/idea-1/interest", {
        role: "UX designer",
        message: "I would like to join"
      });
    });
  });

  it("lets the author accept a pending response", async () => {
    const response = {
      id: 31,
      idea_id: idea.id,
      user_id: specialist.id,
      user_nickname: "Worker",
      role: "Developer",
      message: "Interested",
      status: "pending",
      created_at: "2025-01-02T00:00:00Z"
    };
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    renderIdeaDetail(author, [response]);

    fireEvent.click(await screen.findByRole("tab", { name: "Отклики" }));
    fireEvent.click(screen.getByText("Новые"));
    fireEvent.click(await screen.findByRole("button", { name: "Принять" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/ideas/idea-1/responses/31/accept");
    });
  });

  it("lets the author reject a pending response", async () => {
    const response = {
      id: 33,
      idea_id: idea.id,
      user_id: specialist.id,
      user_nickname: "Worker",
      role: "Developer",
      message: "Interested",
      status: "pending",
      created_at: "2025-01-02T00:00:00Z"
    };
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    renderIdeaDetail(author, [response]);

    fireEvent.click(await screen.findByRole("tab", { name: "Отклики" }));
    fireEvent.click(screen.getByText("Новые"));
    fireEvent.click(await screen.findByRole("button", { name: "Отклонить" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/ideas/idea-1/responses/33/reject");
    });
  });

  it("converts an idea to a project after confirmation", async () => {
    let confirmation: Parameters<typeof Modal.confirm>[0] | undefined;
    vi.spyOn(Modal, "confirm").mockImplementation((config) => {
      confirmation = config;
      return { destroy: vi.fn(), update: vi.fn() };
    });
    const post = vi.spyOn(api, "post").mockResolvedValue({
      data: { id: "project-2" }
    } as never);
    renderIdeaDetail(author);

    fireEvent.click(await screen.findByRole("tab", { name: "Статус и роли" }));
    fireEvent.click(screen.getByRole("button", { name: "Превратить идею в проект" }));

    expect(confirmation?.title).toBe("Превратить идею в проект?");
    await confirmation?.onOk?.();

    expect(await screen.findByText("Converted project")).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith("/ideas/idea-1/convert-to-project");
  });

  it("deletes an idea after confirmation", async () => {
    let confirmation: Parameters<typeof Modal.confirm>[0] | undefined;
    vi.spyOn(Modal, "confirm").mockImplementation((config) => {
      confirmation = config;
      return { destroy: vi.fn(), update: vi.fn() };
    });
    const remove = vi.spyOn(api, "delete").mockResolvedValue({} as never);
    renderIdeaDetail(author);

    fireEvent.click(await screen.findByRole("tab", { name: "Удаление" }));
    fireEvent.click(screen.getByRole("button", { name: "Удалить" }));

    expect(confirmation?.title).toBe("Удалить идею?");
    await confirmation?.onOk?.();

    expect(await screen.findByText("Ideas list")).toBeInTheDocument();
    expect(remove).toHaveBeenCalledWith("/ideas/idea-1");
  });

  it("returns an accepted response to pending", async () => {
    const response = {
      id: 32,
      idea_id: idea.id,
      user_id: specialist.id,
      user_nickname: "Worker",
      role: "Designer",
      message: "Interested",
      status: "accepted",
      created_at: "2025-01-02T00:00:00Z"
    };
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    renderIdeaDetail(author, [response]);

    fireEvent.click(await screen.findByRole("tab", { name: "Отклики" }));
    fireEvent.click(screen.getByText("Принятые"));
    fireEvent.click(await screen.findByRole("button", { name: "Отменить принятие" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/ideas/idea-1/responses/32/unaccept");
    });
  });
});
