import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "../store/auth";
import { ProfileDetailsPage } from "./ProfileDetails";

const specialist: User = {
  id: 7,
  email: "worker@example.test",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

describe("profile details page", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("loads specialist profile data and saves it to the specialist endpoint", async () => {
    useAuthStore.setState({ user: specialist, loading: false, error: null });
    vi.spyOn(api, "get").mockResolvedValue({
      data: { bio: "Изначально", skills: "React" }
    } as never);
    const put = vi.spyOn(api, "put").mockResolvedValue({} as never);

    render(
      <MemoryRouter>
        <ProfileDetailsPage />
      </MemoryRouter>
    );

    const bio = await screen.findByLabelText("О себе");
    expect(bio).toHaveValue("Изначально");
    fireEvent.change(bio, { target: { value: "Обновлённое описание" } });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith("/users/me/profile/specialist", {
        bio: "Обновлённое описание",
        skills: "React"
      });
    });
  });
});
