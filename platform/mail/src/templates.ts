import { z } from "zod";
import { SingleLine, urlOf } from "./schemas.ts";


export const Address = SingleLine.pipe(z.email().max(254));
const Url = urlOf(["http:", "https:"]);

const Schemas = {
  "verify-email": z.strictObject({ url: Url }),
  "already-registered": z.strictObject({ resetUrl: Url }),
  "reset-password": z.strictObject({ url: Url }),
  "email-changed": z.strictObject({ newEmail: Address }),
  "account-deleted": z.strictObject({}),
};

export type Templates = { [T in keyof typeof Schemas]: z.infer<(typeof Schemas)[T]> };
export type TemplateName = keyof Templates;

const message = <T extends TemplateName>(template: T) =>
  z.strictObject({ to: Address, template: z.literal(template), data: Schemas[template] });

export const MessageSchema = z.discriminatedUnion("template", [
  message("verify-email"),
  message("already-registered"),
  message("reset-password"),
  message("email-changed"),
  message("account-deleted"),
]);

export type Message = z.infer<typeof MessageSchema>;

const RenderedSchema = z.strictObject({ subject: SingleLine.min(1).max(200), text: z.string().min(1).max(10_000) });
export type Rendered = z.infer<typeof RenderedSchema>;

const templates: { [T in TemplateName]: (data: Templates[T]) => Rendered } = {
  "verify-email": ({ url }) => ({
    subject: "Verify your email for ibbun",
    text: `Open this link to verify your email and finish signing up:\n\n${url}\n\nThe link works once and expires in 24 hours. If you didn't sign up, ignore this mail.`,
  }),
  "already-registered": ({ resetUrl }) => ({
    subject: "You already have a ibbun account",
    text: `Someone tried to sign up with this address, but it already has an account.\n\nForgot your password? Reset it here:\n\n${resetUrl}\n\nIf this wasn't you, ignore this mail.`,
  }),
  "reset-password": ({ url }) => ({
    subject: "Reset your ibbun password",
    text: `Open this link to choose a new password:\n\n${url}\n\nThe link works once and expires in 1 hour. Resetting logs you out everywhere. If you didn't ask for this, ignore this mail.`,
  }),
  "email-changed": ({ newEmail }) => ({
    subject: "Your ibbun email was changed",
    text: `Your account now uses ${newEmail}. This address no longer logs in.\n\nIf you didn't make this change, reset your password at once.`,
  }),
  "account-deleted": () => ({
    subject: "Your ibbun account was deleted",
    text: "Your account and everything you studied in ibbun have been deleted. Thank you for learning with us.",
  }),
};

export const parseMessage = (input: unknown): Message => {
  const parsed = MessageSchema.safeParse(input);
  if (!parsed.success) throw new Error(`invalid mail: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
};

export const render = (input: Message): Rendered => {
  const message = parseMessage(input);
  const rendered = (templates[message.template] as (data: Message["data"]) => Rendered)(message.data);
  const checked = RenderedSchema.safeParse(rendered);
  if (!checked.success) throw new Error(`invalid rendered mail: ${z.prettifyError(checked.error)}`);
  return checked.data;
};
