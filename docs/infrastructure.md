# Infrastructure

The AWS stack is Terraform, in `infra/` ([ADR 0018](adr/0018-terraform-for-the-aws-stack.md)). It replaced the Alchemy stack of [ADR 0015](adr/0015-serverless-on-aws.md), whose history is in git. Only the showcase stage ([ADR 0017](adr/0017-showcase-stage-on-aws.md)) is ported so far; the full stage's jobs side (queue, worker, Scheduler entries, the Sudachi function, imports, SES) is not. VOICEVOX is not ported: Sentence Audio went with Listening ([ADR 0020](adr/0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md)).

## Decided and built

The online database is decided but not built. [ADR 0030](adr/0030-aurora-dsql-as-the-one-online-database.md) chose Aurora DSQL without a trial, so nothing about it has been measured.

| | Decided (ADR 0030) | Built today |
| --- | --- | --- |
| Database | One Aurora DSQL cluster in eu-north-1 | `infra/modules/database` still describes Aurora Serverless v2, until [#551](https://github.com/LorexGitHub/ibbun/issues/551) |
| Schema and migrations | Run on DSQL | Written to DSQL's documented rules ([#547](https://github.com/LorexGitHub/ibbun/issues/547)) and run on local Postgres only, never on DSQL |
| Content | Written straight to the online database, and visible once approved | `pnpm content:publish` copies approved content from the local database |
| Recovery | Point-in-time recovery for 7 days | Aurora's automated backups, kept for 7 days |
| Cost guard | Email when the database passes $5 in a month, action at $10, project limit at $20 | A $10 budget alert for the whole project and the $20 project limit, both set outside Terraform |

The rest of this page describes what is built.

## Layout

| Path | What it holds |
| --- | --- |
| `infra/bootstrap` | The S3 bucket for every stage's Terraform state. Applied once by hand, with local state. |
| `infra/showcase` | The showcase stage. Its state is `showcase/terraform.tfstate` in that bucket, locked with an S3 lock file. |
| `infra/modules/database` | Aurora Serverless v2 for PostgreSQL, in the default VPC, with IAM authentication. To be replaced by Aurora DSQL (#551). |
| `infra/modules/storage` | The web bucket. |
| `infra/modules/api` | The API Lambda, its `AWS_IAM` function URL, its role, and the `AUTH_SECRET` SSM parameter. |
| `infra/modules/cdn` | CloudFront: the web bucket by default, `/api/*` to the function URL (signed with origin access control), and the viewer-IP and single-page functions. |

The region is eu-north-1. Terraform takes the API bundle and the web build as inputs; Node scripts in `scripts/infra/` make them.

## Deploy the showcase stage

These steps still create Aurora Serverless v2, which ADR 0030 replaces. Do not deploy the stage before #551 is done.

From the repository root, with AWS credentials for the project in the environment:

```sh
pnpm stack:build:api                  # bundles apps/api/src/lambda.ts into apps/api/dist/lambda
cd infra/showcase
terraform init
terraform plan                        # read it before applying
terraform apply
cd ../..
pnpm stack:deploy:web                 # builds the web app in showcase mode, uploads it, invalidates index.html
```

`stack:deploy:web` reads the bucket and distribution from `terraform output` in `infra/showcase`. The browser reads `SHOWCASE=1` at build time, which the script sets.

Run `pnpm db:migrate` against Aurora with the owner's password (the SSM parameter named by the database module's `master_password_parameter` output) before the first request, and publish the content ([#284](https://github.com/LorexGitHub/ibbun/issues/284)); the database is empty until then. Open Cost Explorer after the first day.

To remove the stage, run `terraform destroy` in `infra/showcase`.

## Run the app locally

Locally the app runs on `docker compose`, not on AWS. See [getting-started](getting-started.md).

## Scripts in `scripts/infra/`

- `build-function.mjs` and `bundle.mjs`: bundle the API (and the worker's zip) for Lambda.
- `build.mjs` and `deploy-web.mjs`: build and upload the web app.
- `schedules.mjs` and `cron.ts`: read the worker's schedules from the slices and turn them into EventBridge cron expressions. The full stage will use them.
