import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { AwsClient } from "aws4fetch";
import { z } from "zod";
import { assertText, NlpError, type Nlp, type Token } from "./nlp.ts";

const UNSET = "*";
const FIELD_MAX = 200;
const TOKENS_MAX = 20_000;

const Field = z.string().min(1).max(FIELD_MAX);

// why: Sudachi's six part-of-speech fields are four POS levels, then 活用型 and 活用形, "*" for unused
const SidecarToken = z
  .strictObject({
    // why: Sudachi normalizes … into three ．, and two of them cover no text
    surface: z.string().max(FIELD_MAX),
    lemma: Field,
    reading: Field,
    pos: z.tuple([Field, Field, Field, Field, Field, Field]),
  })
  .transform(
    ({ pos, ...rest }): Token => ({
      ...rest,
      partOfSpeech: pos.slice(0, 4).filter((level) => level !== UNSET),
      conjugation: pos[4] === UNSET ? null : { type: pos[4], form: pos[5] },
    }),
  );

// why: Sudachi reads 何時 as いつ in every sentence, but written in kanji it is なんじ
const withClockReading = (token: Token): Token => (token.surface === "何時" && token.reading === "イツ" ? { ...token, reading: "ナンジ" } : token);

const SidecarResponse = z.strictObject({ tokens: z.array(SidecarToken).max(TOKENS_MAX) });

const parseResponse = (body: unknown, text: string): Token[] => {
  const parsed = SidecarResponse.safeParse(body);
  if (!parsed.success) throw new NlpError(`Sudachi sidecar answered an invalid body: ${z.prettifyError(parsed.error)}`);
  if (text.trim() !== "" && parsed.data.tokens.length === 0) throw new NlpError("Sudachi sidecar answered no tokens for non-empty text");
  return parsed.data.tokens.filter((token) => token.surface !== "").map(withClockReading);
};

export type AwsCredentials = { readonly accessKeyId: string; readonly secretAccessKey: string; readonly sessionToken?: string };

export type SudachiOptions = {
  readonly url: string;
  readonly fetch?: typeof fetch;
  readonly credentials?: () => Promise<AwsCredentials>;
};

// why: a Lambda function URL's host names its region: <id>.lambda-url.<region>.on.aws
const FUNCTION_URL_HOST = /\.lambda-url\.([a-z0-9-]+)\.on\.aws$/;

const signerFor = (url: string, credentials: () => Promise<AwsCredentials>) => {
  const region = FUNCTION_URL_HOST.exec(new URL(url).hostname)?.[1];
  if (!region) return null;
  return async (endpoint: URL, init: RequestInit): Promise<RequestInit> => {
    const { accessKeyId, secretAccessKey, sessionToken } = await credentials().catch((cause: unknown) => {
      throw new NlpError(`Sudachi at ${url} needs AWS credentials to sign its calls`, { cause });
    });
    const signed = await new AwsClient({ accessKeyId, secretAccessKey, sessionToken, service: "lambda", region }).sign(String(endpoint), init);
    return { ...init, headers: Object.fromEntries(signed.headers) };
  };
};

export const createSudachiNlp = ({ url, fetch: send = fetch, credentials = fromNodeProviderChain() }: SudachiOptions): Nlp => {
  const sign = signerFor(url, credentials);
  return {
    async tokenize(text) {
      assertText(text);
      const endpoint = new URL("/tokenize", url);
      const init: RequestInit = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) };
      const response = await send(endpoint, sign ? await sign(endpoint, init) : init);
      if (!response.ok) throw new NlpError(`Sudachi sidecar answered ${response.status}: ${await response.text()}`);
      const raw = await response.text();
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch (cause) {
        throw new NlpError("Sudachi sidecar answered a body that is not JSON", { cause });
      }
      return parseResponse(body, text);
    },
  };
};
