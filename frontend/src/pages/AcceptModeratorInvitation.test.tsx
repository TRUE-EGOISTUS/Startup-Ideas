import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { AcceptModeratorInvitationPage } from "./AcceptModeratorInvitation";

describe("moderator invitation acceptance", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("creates the moderator account using the invitation token", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);

    render(
      <MemoryRouter initialEntries={["/accept-moderator?token=invite-token"]}>
        <Routes>
          <Route path="/accept-moderator" element={<AcceptModeratorInvitationPage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("Имя пользователя"), {
      target: { value: "new-moderator" }
    });
    fireEvent.change(screen.getByLabelText("Пароль"), {
      target: { value: "secure-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Создать аккаунт модератора" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith(
        "/users/accept-moderator-invitation",
        { username: "new-moderator", password: "secure-password" },
        { params: { token: "invite-token" } }
      );
    });
    expect(await screen.findByText("Приглашение принято")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Войти" })).toHaveAttribute("href", "/login");
  });

  it("does not submit when the invitation token is missing", async () => {
    const post = vi.spyOn(api, "post");

    render(
      <MemoryRouter initialEntries={["/accept-moderator"]}>
        <Routes>
          <Route path="/accept-moderator" element={<AcceptModeratorInvitationPage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("Имя пользователя"), {
      target: { value: "new-moderator" }
    });
    fireEvent.change(screen.getByLabelText("Пароль"), {
      target: { value: "secure-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Создать аккаунт модератора" }));

    await waitFor(() => {
      expect(post).not.toHaveBeenCalled();
      expect(screen.getByText("Приглашение модератора")).toBeInTheDocument();
    });
  });
});
