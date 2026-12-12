import { GetParametersByPathCommand, type SSMClient } from "@aws-sdk/client-ssm";
import { z } from "zod";
import type { Env } from "./api.ts";

export type ReadParameters = (path: string) => Promise<{ name: string; value: string }[]>;

const SsmPath = z.string().regex(/^\/[A-Za-z0-9_.\-/]{0,1010}$/, "SSM_PARAMETER_PATH must be an absolute SSM path");
const SsmParameter = z.strictObject({
  Name: z.string().regex(/^\/[A-Za-z0-9_.\-/]*\/[A-Z][A-Z0-9_]*$/, "SSM parameter name must end in an upper-case variable name"),
  Value: z.string().min(1).max(8192),
});

export const withSecrets = async (env: Env, read: ReadParameters): Promise<Env> => {
  if (env.SSM_PARAMETER_PATH === undefined) return env;
  const path = SsmPath.safeParse(env.SSM_PARAMETER_PATH);
  if (!path.success) throw new Error(z.prettifyError(path.error));
  const parameters = await read(path.data);
  return { ...env, ...Object.fromEntries(parameters.map(({ name, value }) => [name.slice(name.lastIndexOf("/") + 1), value])) };
};

export const ssmParameters =
  (ssm: Pick<SSMClient, "send">): ReadParameters =>
  async (path) => {
    const found: { name: string; value: string }[] = [];
    let NextToken: string | undefined;
    do {
      const page = await ssm.send(new GetParametersByPathCommand({ Path: path, WithDecryption: true, NextToken }));
      const { Parameters: parameters = [] } = page;
      for (const parameter of parameters) {
        const parsed = SsmParameter.safeParse({ Name: parameter.Name, Value: parameter.Value });
        if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
        found.push({ name: parsed.data.Name, value: parsed.data.Value });
      }
      NextToken = page.NextToken;
    } while (NextToken);
    return found;
  };
