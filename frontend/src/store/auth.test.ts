import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { useAuthStore, type User } from "./auth";

const user: User = {
  id: 7,
  email: "worker@example.test",
  role: "specialist",
  verification_status: "verified",
  is_superuser: false,
  can_moderate_companies: false
};

describe("authentication store", () => {
  let get = vi.spyOn(api, "get");
  let post = vi.spyOn(api, "post");

  beforeEach(() => {
    useAuthStore.setState({ user: null, loading: false, error: null });
    get = vi.spyOn(api, "get").mockReset();
    post = vi.spyOn(api, "post").mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads the current user and clears loading state", async () => {
    get.mockResolvedValueOnce({ data: user } as never);

    await useAuthStore.getState().loadMe();

    expect(get).toHaveBeenCalledWith("/users/me");
    expect(useAuthStore.getState()).toMatchObject({ user, loading: false, error: null });
  });

  it("completes login by loading the user after authentication", async () => {
    post.mockResolvedValueOnce({ data: {} } as never);
    get.mockResolvedValueOnce({ data: user } as never);

    await useAuthStore.getState().login(user.email, "secret");

    expect(post).toHaveBeenCalledWith(
      "/auth/login",
      expect.any(URLSearchParams),
      expect.objectContaining({
        headers: { "Content-Type": "application/x-www-form-urlencoded" }
      })
    );
    expect(get).toHaveBeenCalledWith("/users/me");
    expect(useAuthStore.getState()).toMatchObject({ user, loading: false, error: null });
  });

  it("clears the user even when logout request fails", async () => {
    useAuthStore.setState({ user, loading: false, error: null });
    post.mockRejectedValueOnce(new Error("network unavailable"));

    await expect(useAuthStore.getState().logout()).rejects.toThrow("network unavailable");

    expect(useAuthStore.getState()).toMatchObject({ user: null, loading: false });
  });

  it("clears the current user when loading the session fails", async () => {
    get.mockRejectedValueOnce(new Error("not authenticated"));

    await useAuthStore.getState().loadMe();

    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      loading: false,
      error: null
    });
  });

  it("registers an account and leaves the user signed out", async () => {
    post.mockResolvedValueOnce({ data: {} } as never);

    await useAuthStore.getState().register({
      email: user.email,
      username: "worker",
      password: "secret",
      role: "specialist"
    });

    expect(post).toHaveBeenCalledWith("/auth/register", {
      email: user.email,
      username: "worker",
      password: "secret",
      role: "specialist"
    });
    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      loading: false,
      error: null
    });
  });

  it("records registration errors and rethrows the request failure", async () => {
    post.mockRejectedValueOnce(new Error("email already used"));

    await expect(useAuthStore.getState().register({
      email: user.email,
      username: "worker",
      password: "secret",
      role: "specialist"
    })).rejects.toThrow("email already used");

    expect(useAuthStore.getState()).toMatchObject({
      loading: false,
      error: "Registration failed"
    });
  });

  it("refreshes the session and reloads the current user", async () => {
    post.mockResolvedValueOnce({ data: {} } as never);
    get.mockResolvedValueOnce({ data: user } as never);

    await useAuthStore.getState().refresh();

    expect(post).toHaveBeenCalledWith("/auth/refresh");
    expect(get).toHaveBeenCalledWith("/users/me");
    expect(useAuthStore.getState()).toMatchObject({
      user,
      loading: false,
      error: null
    });
  });

  it("records refresh failures and rethrows the request error", async () => {
    post.mockRejectedValueOnce(new Error("refresh unavailable"));

    await expect(useAuthStore.getState().refresh()).rejects.toThrow("refresh unavailable");

    expect(useAuthStore.getState()).toMatchObject({
      loading: false,
      error: "Token refresh failed"
    });
  });
});
