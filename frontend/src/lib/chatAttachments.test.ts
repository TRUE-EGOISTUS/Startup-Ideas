import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { uploadMessageAttachment } from "./chatAttachments";

describe("chat attachment upload", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uploads the file to the existing message attachment endpoint", async () => {
    const response = { data: { id: 12, attachment_name: "notes.txt" } };
    const post = vi.spyOn(api, "post").mockResolvedValue(response as never);
    const file = new File(["message attachment"], "notes.txt", { type: "text/plain" });

    const result = await uploadMessageAttachment("/tasks/task-1/messages", 12, file);

    expect(post).toHaveBeenCalledWith(
      "/tasks/task-1/messages/12/attachment",
      expect.any(FormData)
    );
    const formData = post.mock.calls[0][1] as FormData;
    expect(formData.get("file")).toBe(file);
    expect(result).toEqual(response.data);
  });
});
