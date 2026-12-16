import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { NotificationsPage } from "./Notifications";

describe("notifications page", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("marks a notification read before navigating to its link", async () => {
    const get = vi.spyOn(api, "get");
    get.mockResolvedValueOnce({
      data: [{
        id: 8,
        title: "Новое сообщение",
        message: "Есть ответ",
        link: "/tasks/task-1",
        is_read: false,
        created_at: "2025-01-01T00:00:00Z"
      }],
      headers: { "x-total-count": "1" }
    } as never);
    get.mockResolvedValueOnce({ data: { total: 1, unread: 1 } } as never);
    const patch = vi.spyOn(api, "patch").mockResolvedValue({} as never);

    render(
      <MemoryRouter>
        <NotificationsPage />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole("button", { name: "Открыть" }));

    await waitFor(() => {
      expect(patch).toHaveBeenCalledWith("/notifications/8/read");
    });
    expect(screen.queryByText("Новое")).not.toBeInTheDocument();
  });

  it("marks all notifications read in the all filter", async () => {
    const get = vi.spyOn(api, "get");
    get.mockResolvedValueOnce({
      data: [{
        id: 9,
        title: "Приглашение",
        message: "Вас пригласили",
        is_read: false,
        created_at: "2025-01-01T00:00:00Z"
      }],
      headers: { "x-total-count": "1" }
    } as never);
    get.mockResolvedValueOnce({ data: { total: 1, unread: 1 } } as never);
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);

    render(<MemoryRouter><NotificationsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByText("Прочитать все"));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/notifications/read-all");
      expect(screen.queryByText("Новое")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Приглашение")).toBeInTheDocument();
  });

  it("clears the notification list after confirmation", async () => {
    const get = vi.spyOn(api, "get");
    get.mockResolvedValueOnce({
      data: [{
        id: 10,
        title: "Старое уведомление",
        message: "Текст",
        is_read: true,
        created_at: "2025-01-01T00:00:00Z"
      }],
      headers: { "x-total-count": "1" }
    } as never);
    get.mockResolvedValueOnce({ data: { total: 1, unread: 0 } } as never);
    const remove = vi.spyOn(api, "delete").mockResolvedValue({} as never);

    render(<MemoryRouter><NotificationsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByText("Очистить список"));
    fireEvent.click(await screen.findByText("Очистить"));

    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith("/notifications");
      expect(screen.getByText("Уведомлений пока нет")).toBeInTheDocument();
    });
  });

  it("appends the next notification page without reloading totals", async () => {
    const get = vi.spyOn(api, "get");
    get.mockResolvedValueOnce({
      data: [{
        id: 11,
        title: "Первая страница",
        message: "Первое сообщение",
        is_read: true,
        created_at: "2025-01-01T00:00:00Z"
      }],
      headers: { "x-total-count": "2" }
    } as never);
    get.mockResolvedValueOnce({ data: { total: 2, unread: 0 } } as never);
    get.mockResolvedValueOnce({
      data: [{
        id: 12,
        title: "Вторая страница",
        message: "Второе сообщение",
        is_read: true,
        created_at: "2025-01-02T00:00:00Z"
      }],
      headers: { "x-total-count": "2" }
    } as never);

    render(<MemoryRouter><NotificationsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Загрузить ещё" }));

    expect(await screen.findByText("Вторая страница")).toBeInTheDocument();
    expect(get).toHaveBeenLastCalledWith("/notifications", {
      params: { skip: 1, limit: 50, unread_only: false }
    });
    expect(screen.getByText("Первая страница")).toBeInTheDocument();
  });
});
