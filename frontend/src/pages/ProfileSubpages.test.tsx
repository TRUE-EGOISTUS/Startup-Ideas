import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { ProfileAccountPage } from "./ProfileAccount";
import { ProfileAvatarPage } from "./ProfileAvatar";
import { ProfilePasswordPage } from "./ProfilePassword";

const user: User = {
  id: 8,
  email: "worker@example.test",
  username: "worker",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

describe("profile subpages", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("updates account details and can refresh the session", async () => {
    const refresh = vi.fn().mockResolvedValue(undefined);
    const loadMe = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ user, loading: false, error: null, refresh, loadMe } as never);
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);

    render(<MemoryRouter><ProfileAccountPage /></MemoryRouter>);

    fireEvent.change(await screen.findByPlaceholderText("name@example.com"), {
      target: { value: "new@example.test" }
    });
    fireEvent.change(screen.getByPlaceholderText("Например, anna.dev"), {
      target: { value: "new-name" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));
    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/users/me", {
        email: "new@example.test",
        username: "new-name"
      });
      expect(loadMe).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByRole("button", { name: "Обновить сессию" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("updates an account without changing email and changes its password", async () => {
    const loadMe = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ user, loading: false, error: null, loadMe } as never);
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);

    render(<MemoryRouter><ProfileAccountPage /></MemoryRouter>);
    fireEvent.change(await screen.findByPlaceholderText("Например, anna.dev"), {
      target: { value: "updated-worker" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/users/me", {
        email: user.email,
        username: "updated-worker"
      });
    });

    fireEvent.change(screen.getByLabelText("Текущий пароль"), {
      target: { value: "old-password" }
    });
    fireEvent.change(screen.getByLabelText("Новый пароль"), {
      target: { value: "new-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Сменить" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/users/me/change-password", {
        old_password: "old-password",
        new_password: "new-password"
      });
    });
    expect(loadMe).toHaveBeenCalled();
  });

  it("submits a new password from the standalone password page", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);

    render(<MemoryRouter><ProfilePasswordPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText("Текущий пароль"), {
      target: { value: "old-password" }
    });
    fireEvent.change(screen.getByLabelText("Новый пароль (мин. 8 символов)"), {
      target: { value: "new-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Сменить пароль" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/users/me/change-password", {
        old_password: "old-password",
        new_password: "new-password"
      });
    });
  });

  it("uploads a selected profile image using multipart form data", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { image_url: "/uploads/avatar.png" } } as never);

    render(<MemoryRouter><ProfileAvatarPage /></MemoryRouter>);

    const input = document.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    const file = new File(["image"], "avatar.png", { type: "image/png" });
    fireEvent.change(input as HTMLInputElement, { target: { files: [file] } });

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith(
        "/users/me/avatar",
        expect.any(FormData),
        { headers: { "Content-Type": "multipart/form-data" } }
      );
    });
  });
});
