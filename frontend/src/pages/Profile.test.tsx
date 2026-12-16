import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { ProfilePage } from "./Profile";

const specialist: User = {
  id: 7,
  email: "worker@example.test",
  username: "worker",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

describe("profile page", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("saves the signed-in specialist's profile to the specialist endpoint", async () => {
    useAuthStore.setState({ user: specialist, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({
      data: { bio: "Изначально", skills: "React", github_url: "", portfolio: "" }
    } as never);
    const put = vi.spyOn(api, "put").mockResolvedValue({
      data: { bio: "Новое описание", skills: "React, TypeScript" }
    } as never);

    render(
      <MemoryRouter initialEntries={["/profile"]}>
        <Routes>
          <Route path="/profile" element={<ProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    const bio = await screen.findByLabelText("О себе");
    fireEvent.change(bio, { target: { value: "Новое описание" } });
    fireEvent.change(screen.getByLabelText("Навыки"), {
      target: { value: "React, TypeScript" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Сохранить профиль/ }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/users/me/profile/specialist", {
        bio: "Новое описание",
        skills: "React, TypeScript",
        github_url: "",
        portfolio: ""
      });
    });
  });
});
