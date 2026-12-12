import { GetParametersByPathCommand, type SSMClient } from "@aws-sdk/client-ssm";
import { z } from "zod";
import { SsmPath } from "./config.ts";

type Env = Record<string, string | undefined>;

export type ReadParameters = (path: string) => Promise<{ name: string; value: string }[]>;

const Parameter = z.looseObject({ Name: z.string().min(1).max(1011), Value: z.string().min(1).max(8192) });
const VariableName = z.string().regex(/^[A-Z][A-Z0-9_]{0,127}$/);

// why: copy of apps/api/src/secrets.ts, apps do not import each other
export const withSecrets = async (env: Env, read: ReadParameters): Promise<Env> => {
  if (env.SSM_PARAMETER_PATH === undefined) return env;
  const path = SsmPath.safeParse(env.SSM_PARAMETER_PATH);
  if (!path.success) throw new Error(`invalid SSM_PARAMETER_PATH:\n${z.prettifyError(path.error)}`);
  const parameters = await read(path.data);
  const entries = parameters.map(({ name, value }) => {
    const variable = VariableName.safeParse(name.slice(name.lastIndexOf("/") + 1));
    if (!variable.success) throw new Error(`SSM parameter ${name} does not end in an environment variable name`);
    return [variable.data, value] as const;
  });
  return { ...env, ...Object.fromEntries(entries) };
};

export const ssmParameters =
  (ssm: Pick<SSMClient, "send">): ReadParameters =>
  async (path) => {
    const found: { name: string; value: string }[] = [];
    let NextToken: string | undefined;
    do {
      const { Parameters: parameters = [], NextToken: next } = await ssm.send(new GetParametersByPathCommand({ Path: path, WithDecryption: true, NextToken }));
      for (const raw of parameters) {
        const parameter = Parameter.safeParse(raw);
        if (!parameter.success) throw new Error(`invalid SSM parameter under ${path}:\n${z.prettifyError(parameter.error)}`);
        found.push({ name: parameter.data.Name, value: parameter.data.Value });
      }
      NextToken = next;
    } while (NextToken);
    return found;
  };
