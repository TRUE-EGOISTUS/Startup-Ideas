import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { IdeasCreatePage } from "./IdeasCreate";

describe("idea creation page", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("submits a valid idea with its optional roles and tags", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({} as never);
    render(
      <MemoryRouter>
        <IdeasCreatePage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText("Название"), {
      target: { value: "Учебный проект" }
    });
    fireEvent.change(screen.getByLabelText("Короткое описание"), {
      target: { value: "Помогает студентам учиться" }
    });
    fireEvent.change(screen.getByLabelText("Роли специалистов (через запятую)"), {
      target: { value: "Frontend, Backend" }
    });
    fireEvent.change(screen.getByLabelText("Теги"), {
      target: { value: "education, ai" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Создать" }));

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/ideas", {
        title: "Учебный проект",
        short_description: "Помогает студентам учиться",
        roles_specialists: "Frontend, Backend",
        tags: "education, ai"
      });
    });
  });
});
