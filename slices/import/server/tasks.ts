import { ECSClient, ListTasksCommand, RunTaskCommand } from "@aws-sdk/client-ecs";
import { z } from "zod";
import type { Dataset } from "@ibbun/content-graph/authoring";

export type Home = "lambda" | "fargate";

export type TaskRequest = { dataset: Dataset; release: boolean };

export type ImportTasks = { start(request: TaskRequest): Promise<"started" | "already running"> };

export const TASK_ENV = { dataset: "IMPORT_DATASET", release: "IMPORT_RELEASE" } as const;

const TaskEnv = (known: readonly [Dataset, ...Dataset[]]) =>
  z.strictObject({ [TASK_ENV.dataset]: z.enum(known), [TASK_ENV.release]: z.enum(["true", "false"]).optional() });

export const taskRequestFromEnv = (env: Record<string, string | undefined>, known: readonly [Dataset, ...Dataset[]]): TaskRequest => {
  const result = TaskEnv(known).safeParse({ [TASK_ENV.dataset]: env[TASK_ENV.dataset], [TASK_ENV.release]: env[TASK_ENV.release] });
  if (!result.success) throw new Error(`import task environment: ${z.prettifyError(result.error)}`);
  return { dataset: result.data[TASK_ENV.dataset], release: result.data[TASK_ENV.release] === "true" };
};

export type EcsTaskConfig = {
  readonly cluster: string;
  readonly taskDefinition: string;
  readonly container: string;
  readonly subnets: readonly string[];
  readonly securityGroups: readonly string[];
};

type Send = Pick<ECSClient, "send">["send"];

export const ecsImportTasks = (client: { send: Send }, config: EcsTaskConfig): ImportTasks => ({
  async start({ dataset, release }) {
    const { cluster } = config;
    const startedBy = `import.${dataset}`;
    const { taskArns = [] } = await client.send(new ListTasksCommand({ cluster, startedBy, desiredStatus: "RUNNING" }));
    if (taskArns.length > 0) return "already running";
    const environment = [
      { name: TASK_ENV.dataset, value: dataset },
      { name: TASK_ENV.release, value: String(release) },
    ];
    const { failures = [] } = await client.send(
      new RunTaskCommand({
        cluster,
        taskDefinition: config.taskDefinition,
        launchType: "FARGATE",
        count: 1,
        startedBy,
        networkConfiguration: { awsvpcConfiguration: { subnets: [...config.subnets], securityGroups: [...config.securityGroups], assignPublicIp: "ENABLED" } },
        overrides: { containerOverrides: [{ name: config.container, environment }] },
      }),
    );
    if (failures.length > 0) throw new Error(`import.${dataset}: ECS did not start the task: ${failures.map((f) => `${f.arn || "task"} ${f.reason}`).join("; ")}`);
    return "started";
  },
});

const list = (value: string | undefined) => (value ? value.split(",").filter(Boolean) : []);

export const importTasksFromEnv = (env: Record<string, string | undefined>, client: { send: Send } = new ECSClient({})): ImportTasks | null => {
  const { IMPORT_TASK_CLUSTER: cluster, IMPORT_TASK_DEFINITION: taskDefinition, IMPORT_TASK_CONTAINER: container = "import" } = env;
  if (!cluster) return null;
  if (!taskDefinition) throw new Error("IMPORT_TASK_CLUSTER is set but IMPORT_TASK_DEFINITION is not");
  const subnets = list(env.IMPORT_TASK_SUBNETS);
  if (subnets.length === 0) throw new Error("IMPORT_TASK_CLUSTER is set but IMPORT_TASK_SUBNETS is not");
  return ecsImportTasks(client, { cluster, taskDefinition, container, subnets, securityGroups: list(env.IMPORT_TASK_SECURITY_GROUPS) });
};
