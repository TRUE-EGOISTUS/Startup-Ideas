import { api } from "./api";
import type { Message } from "../types";

export async function uploadMessageAttachment(
  messagesPath: string,
  messageId: number,
  file: File
): Promise<Message> {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await api.post<Message>(`${messagesPath}/${messageId}/attachment`, formData);
  return data;
}
