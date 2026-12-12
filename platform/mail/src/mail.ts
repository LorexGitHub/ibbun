import type { Message } from "./templates.ts";

export interface Mail {
  send(message: Message): Promise<void>;
}
