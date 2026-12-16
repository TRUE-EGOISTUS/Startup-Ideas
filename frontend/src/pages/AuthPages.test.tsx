import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "./Login";
import { RegisterPage } from "./Register";
import { useAuthStore } from "../store/auth";

function LocationOutput() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}${location.hash}`}</p>;
}

describe("authentication forms", () => {
  afterEach(() => {
    cleanup();
    useAuthStore.setState({ user: null, loading: false, error: null });
    vi.restoreAllMocks();
  });

  it("logs in and returns to the originally requested URL", async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ login, loading: false, error: null } as never);

    render(
      <MemoryRouter initialEntries={[{
        pathname: "/login",
        state: { from: { pathname: "/projects", search: "?tab=mine", hash: "#active" } }
      }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/projects" element={<LocationOutput />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText("name@example.com"), {
      target: { value: "worker@example.test" }
    });
    fireEvent.change(screen.getByLabelText("Пароль"), {
      target: { value: "secret123" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Войти/ }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith("worker@example.test", "secret123");
      expect(screen.getByTestId("location")).toHaveTextContent("/projects?tab=mine#active");
    });
  });

  it("requires an account type before registering", async () => {
    const register = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ register, loading: false, error: null } as never);

    render(
      <MemoryRouter initialEntries={["/register"]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LocationOutput />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText("name@example.com"), {
      target: { value: "new@example.test" }
    });
    fireEvent.change(screen.getByPlaceholderText("Например, anna.dev"), {
      target: { value: "new-user" }
    });
    fireEvent.change(screen.getByLabelText("Пароль"), {
      target: { value: "secret123" }
    });
    fireEvent.click(screen.getByRole("button", { name: /Создать аккаунт/ }));

    await waitFor(() => {
      expect(screen.getByLabelText("Роль").closest(".ant-form-item")).toHaveClass("ant-form-item-has-error");
    });
    expect(register).not.toHaveBeenCalled();
  });

  it("registers an account and returns to login with the original destination", async () => {
    const register = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ register, loading: false, error: null } as never);

    render(
      <MemoryRouter initialEntries={[{
        pathname: "/register",
        state: { from: { pathname: "/ideas", search: "?sort=new" } }
      }]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LocationOutput />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText("name@example.com"), {
      target: { value: "new@example.test" }
    });
    fireEvent.change(screen.getByPlaceholderText("Например, anna.dev"), {
      target: { value: "new-user" }
    });
    fireEvent.change(screen.getByLabelText("Пароль"), {
      target: { value: "secret123" }
    });
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(await screen.findByText("Специалист"));
    fireEvent.click(screen.getByRole("button", { name: /Создать аккаунт/ }));

    await waitFor(() => {
      expect(register).toHaveBeenCalledWith({
        email: "new@example.test",
        username: "new-user",
        password: "secret123",
        role: "specialist"
      });
      expect(screen.getByTestId("location")).toHaveTextContent("/login");
    });
  });

  it("keeps the registration form open when account creation fails", async () => {
    const register = vi.fn().mockRejectedValue(new Error("Registration failed"));
    useAuthStore.setState({ register, loading: false, error: null } as never);

    render(<MemoryRouter><RegisterPage /></MemoryRouter>);
    fireEvent.change(screen.getByPlaceholderText("name@example.com"), {
      target: { value: "new@example.test" }
    });
    fireEvent.change(screen.getByPlaceholderText("Например, anna.dev"), {
      target: { value: "new-user" }
    });
    fireEvent.change(screen.getByLabelText("Пароль"), {
      target: { value: "secret123" }
    });
    fireEvent.mouseDown(screen.getByRole("combobox"));
    fireEvent.click(await screen.findByText("Компания"));
    fireEvent.click(screen.getByRole("button", { name: /Создать аккаунт/ }));

    await waitFor(() => expect(register).toHaveBeenCalled());
    expect(screen.getByText("Регистрация")).toBeInTheDocument();
  });
});
