import { describe, expect, it } from "vitest";
import { router } from "./router";

describe("application router", () => {
  it("declares the main user workflows and a not-found route", () => {
    const paths = router.routes[0].children?.map((route) => route.path);

    expect(paths).toContain("tasks");
    expect(paths).toContain("ideas/:ideaId");
    expect(paths).toContain("projects/:projectId/chat");
    expect(paths).toContain("profile/password");
    expect(paths).toContain("*");
  });
});
