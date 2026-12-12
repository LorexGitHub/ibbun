import type { Mail } from "./mail.ts";
import { parseMessage, type Message } from "./templates.ts";

export interface FakeMail extends Mail {
  sent(): Message[];
  last(to: string): Message | undefined;
}

export const createFakeMail = (): FakeMail => {
  const sent: Message[] = [];
  return {
    async send(message) {
      sent.push(parseMessage(message));
    },
    sent: () => [...sent],
    last: (to) => sent.findLast((m) => m.to === to),
  };
};
