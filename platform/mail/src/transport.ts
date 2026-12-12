import { SendEmailCommand, SESv2Client } from "@aws-sdk/client-sesv2";
import nodemailer from "nodemailer";
import type { Mail } from "./mail.ts";
import { z } from "zod";
import { urlOf } from "./schemas.ts";
import { Address, render } from "./templates.ts";

export type MailConfig =
  | { transport: "smtp"; from: string; url: string }
  | { transport: "ses"; from: string; region?: string; endpoint?: string };

const DEFAULT_SMTP_URL = "smtp://localhost:1025";
const DEFAULT_FROM = "ibbun <noreply@ibbun.test>";

const From = z
  .string()
  .max(320)
  .refine((v) => {
    const named = /^[^<>\r\n"]+ <([^<>\s]+)>$/.exec(v);
    return Address.safeParse(named ? named[1] : v).success;
  }, "must be an address or Name <address>");

const MailEnv = z.strictObject({
  MAIL_TRANSPORT: z.enum(["smtp", "ses"]).optional(),
  MAIL_FROM: From.optional(),
  SMTP_URL: urlOf(["smtp:", "smtps:"]).optional(),
  AWS_REGION: z.string().regex(/^[a-z]{2}(-[a-z]+)+-\d$/).optional(),
  SES_ENDPOINT: urlOf(["http:", "https:"]).optional(),
});

export const mailConfigFromEnv = (env: Record<string, string | undefined>): MailConfig => {
  const parsed = MailEnv.safeParse({
    MAIL_TRANSPORT: env.MAIL_TRANSPORT,
    MAIL_FROM: env.MAIL_FROM,
    SMTP_URL: env.SMTP_URL,
    AWS_REGION: env.AWS_REGION,
    SES_ENDPOINT: env.SES_ENDPOINT,
  });
  if (!parsed.success) throw new Error(`invalid mail config: ${z.prettifyError(parsed.error)}`);
  const { MAIL_TRANSPORT, MAIL_FROM: from = DEFAULT_FROM, SMTP_URL: url = DEFAULT_SMTP_URL, AWS_REGION, SES_ENDPOINT } = parsed.data;
  if (MAIL_TRANSPORT === "ses") return { transport: "ses", from, region: AWS_REGION, endpoint: SES_ENDPOINT };
  return { transport: "smtp", from, url };
};

export const createMail = (config: MailConfig): Mail => {
  const transport =
    config.transport === "smtp"
      ? nodemailer.createTransport(config.url)
      : nodemailer.createTransport({
          SES: { sesClient: new SESv2Client({ region: config.region, endpoint: config.endpoint }), SendEmailCommand },
        });
  return {
    async send(message) {
      await transport.sendMail({ from: config.from, to: message.to, ...render(message) });
    },
  };
};
