import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { VerifyEmailPage } from "./VerifyEmail";

describe("email verification page", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("waits for explicit confirmation before posting the token", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({
      data: { message: "Email verified successfully" }
    } as never);
    render(
      <MemoryRouter initialEntries={["/verify-email?token=sample-token"]}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Подтвердить почту" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith(
        "/auth/verify-email",
        null,
        { params: { token: "sample-token" } }
      );
    });
    expect(await screen.findByText("Почта подтверждена")).toBeInTheDocument();
  });

  it("shows a clear error when the link has no token", () => {
    render(
      <MemoryRouter initialEntries={["/verify-email"]}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("Ссылка для подтверждения не содержит токен")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Подтвердить почту" })).not.toBeInTheDocument();
  });

  it("shows the updated-email success state after confirming a change", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({
      data: { message: "Email updated successfully" }
    } as never);

    render(
      <MemoryRouter initialEntries={["/verify-email?token=email-change-token"]}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/" element={<p>Home page</p>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Подтвердить почту" }));

    expect(await screen.findByText("Адрес электронной почты изменён")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Вернуться на сайт" })).toHaveAttribute("href", "/");
    expect(post).toHaveBeenCalledWith(
      "/auth/verify-email",
      null,
      { params: { token: "email-change-token" } }
    );
  });

  it("allows retry after an email verification request fails", async () => {
    const post = vi.spyOn(api, "post")
      .mockRejectedValueOnce(new Error("Expired token"))
      .mockResolvedValueOnce({ data: { message: "Email verified successfully" } } as never);

    render(
      <MemoryRouter initialEntries={["/verify-email?token=sample-token"]}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: "Подтвердить почту" }));
    fireEvent.click(await screen.findByRole("button", { name: "Повторить" }));

    expect(await screen.findByText("Почта подтверждена")).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
  });
});
