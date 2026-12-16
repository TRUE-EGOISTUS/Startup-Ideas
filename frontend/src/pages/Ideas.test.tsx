import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore } from "../store/auth";
import { IdeasPage } from "./Ideas";

describe("ideas page", () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("filters ideas using the searchable title and description", async () => {
    vi.spyOn(api, "get").mockResolvedValue({
      data: [
        {
          id: "idea-match",
          display_id: 1,
          title: "Платформа",
          short_description: "Для обучения",
          author_id: 1,
          status: "open",
          created_at: "2025-01-01T00:00:00Z",
          responses_count: 0,
          team_count: 1
        },
        {
          id: "idea-other",
          display_id: 2,
          title: "Маркетплейс",
          short_description: "Для покупок",
          author_id: 2,
          status: "open",
          created_at: "2025-01-02T00:00:00Z",
          responses_count: 0,
          team_count: 1
        }
      ]
    } as never);

    render(
      <MemoryRouter>
        <IdeasPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole("link", { name: "Платформа" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Маркетплейс" })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Поиск по идеям"), {
      target: { value: "обучения" }
    });

    expect(screen.getByRole("link", { name: "Платформа" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Маркетплейс" })).not.toBeInTheDocument();
  });
});
