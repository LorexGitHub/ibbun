# Infrastructure

The AWS stack is Terraform, in `infra/` ([ADR 0018](adr/0018-terraform-for-the-aws-stack.md)). It replaced the Alchemy stack of [ADR 0015](adr/0015-serverless-on-aws.md), whose history is in git. Only the showcase stage ([ADR 0017](adr/0017-showcase-stage-on-aws.md)) is ported so far; with the queue, worker and Sudachi function that write Batch Texts ([#602](https://github.com/LorexGitHub/ibbun/issues/602)). The full stage's Scheduler entries, imports and SES are not. VOICEVOX is not ported: Sentence Audio went with Listening ([ADR 0020](adr/0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md)).

## Decided and built

The online database is Aurora DSQL ([ADR 0030](adr/0030-aurora-dsql-as-the-one-online-database.md)). It was chosen without a trial, and it is written in Terraform but nothing about it has been measured.

| | Decided (ADR 0030) | In the code today |
| --- | --- | --- |
| Database | One Aurora DSQL cluster in eu-north-1 | `infra/modules/database`, with deletion protection. Check AWS or the Terraform state for whether it is applied |
| Schema and migrations | Run on DSQL | Written to DSQL's documented rules ([#547](https://github.com/LorexGitHub/ibbun/issues/547)) and run on local Postgres only, never on DSQL |
| Content | Written straight to the online database, and visible once approved | As decided. See [How content reaches the showcase](#how-content-reaches-the-showcase) |
| Recovery | Point-in-time recovery for 7 days | `RecoveryPeriodInDays = 7` on the cluster |
| Cost guard | Email when the database passes $5 in a month, action at $10, project limit at $20 | A budget on the DSQL service that emails at $5 and $10. A $10 budget for the whole project and the $20 project limit are set outside Terraform |

The rest of this page describes what is built.

## How content reaches the showcase

The Supervisor's tools write to the online database from their own machine, with `--online` and `DATABASE_URL` pointed at it ([getting-started.md](getting-started.md)): `pnpm content:import`, `pnpm content:generate` and `pnpm content:samples`. Records are corrected in place and keep their ids, so Learners keep their Reviews. Approved content is visible at once. There is no publish step.

`pnpm content:publish` is not part of this. It copies approved content from the local database and matches records by id, so it only fits an empty database or one that it filled from the same local database. Every import makes new ids, so a database that had its own import holds the same content under other ids. The command compares the source keys and the Kanji first, and refuses such a target before it migrates or writes anything ([#660](https://github.com/LorexGitHub/ibbun/issues/660)). The showcase is such a target.

## Layout

| Path | What it holds |
| --- | --- |
| `infra/bootstrap` | The S3 bucket for every stage's Terraform state. Applied once by hand, with local state. |
| `infra/showcase` | The showcase stage. Its state is `showcase/terraform.tfstate` in that bucket, locked with an S3 lock file. |
| `infra/modules/database` | The Aurora DSQL cluster (a CloudFormation stack, because `aws_dsql_cluster` cannot set the recovery period), the migration role, and the cost emails. |
| `infra/modules/storage` | The web bucket. |
| `infra/modules/api` | The API Lambda, its `AWS_IAM` function URL, its role, and the `AUTH_SECRET` SSM parameter. |
| `infra/modules/stories` | The job queue and its dead-letter queue, the worker Lambda (a zip) and its role, the dead-letter alarm, and the AI cost emails at $2 and $5 a month. |
| `infra/modules/sudachi` | Sudachi as a container Lambda behind an `AWS_IAM` function URL, and its image repository. |
| `infra/modules/cdn` | CloudFront: the web bucket by default, `/api/*` to the function URL (signed with origin access control), and the viewer-IP and single-page functions. |

The region is eu-north-1. Terraform takes the API bundle and the web build as inputs; Node scripts in `scripts/infra/` make them.

## Deploy the showcase stage

Read the plan before applying. The first apply of this module destroys the old Aurora database, its backups and its master password parameter. A stopped Aurora cluster cannot be deleted: wait until it is running.

From the repository root, with AWS credentials for the project in the environment and the address for the cost emails in `TF_VAR_cost_email` (never commit it):

```sh
pnpm gen                              # writes the slice list the apps import
pnpm stack:build:api                  # bundles apps/api/src/lambda.ts into apps/api/dist/lambda
pnpm stack:build:worker               # the same for apps/worker, with the review rubrics
cd infra/showcase
terraform init
terraform plan                        # read it before applying
terraform apply
cd ../..
pnpm stack:deploy:web                 # builds the web app in showcase mode, uploads it, invalidates index.html
```

`stack:deploy:web` reads the bucket and distribution from `terraform output` in `infra/showcase`. The browser reads `SHOWCASE=1` at build time, which the script sets. Run it straight after the apply: the web app refuses an API answer with a field it does not know, so an old page fails against a newer API until it is reloaded.

Migrate before the first request. The database is empty until then, and `DATABASE_APP_ROLE_ARN` is what lets the API sign in. In Git Bash, from the repository root:

```sh
(
  out() { terraform -chdir=infra/showcase output -raw "$1"; }
  export DATABASE_URL="$(out database_admin_url)" DATABASE_APP_ROLE_ARN="$(out api_role_arn)" DATABASE_IAM_REGION=eu-north-1
  read -r id secret token <<< "$(aws sts assume-role --role-arn "$(out database_migrate_role_arn)" --role-session-name migrate \
    --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken]' --output text)"
  AWS_ACCESS_KEY_ID="$id" AWS_SECRET_ACCESS_KEY="$secret" AWS_SESSION_TOKEN="$token" pnpm db:migrate --online
)
```

The migration role can do one thing: sign in to this cluster as `admin`. The API's role can only sign in as `ibbun_app`, which reads and writes rows and cannot change the schema. Loading content is [#552](https://github.com/LorexGitHub/ibbun/issues/552). Open Cost Explorer after the first day.

### Batch Texts

The first apply needs Sudachi's image, and the image needs its repository. Create the repository alone, push, then plan and apply the rest:

```sh
cd infra/showcase
terraform apply -target=module.sudachi.aws_ecr_repository.sudachi
repo=$(terraform output -raw sudachi_repository_url)
aws ecr get-login-password --region eu-north-1 | docker login --username AWS --password-stdin "${repo%%/*}"
docker build --platform linux/amd64 --provenance=false -t "$repo:latest" ../../docker/sudachi   # Lambda refuses an image with provenance
docker push "$repo:latest"
```

After that apply, run the migration block above once more with `DATABASE_APP_ROLE_ARN="$(out worker_role_arn)"`. Without it the worker cannot sign in to the database. Then follow the confirmation link AWS emails for the alarm.

Stories are on since 2027-01-01 ([#615](https://github.com/LorexGitHub/ibbun/issues/615)): the `stories` variable defaults to `true`, which sets `SHOWCASE_STORIES=1` on the API. People with an account get them; guests never do. To switch them off, run `terraform apply -var stories=false`; to keep them off, also change the default, because the next apply without the variable switches them on again. The worker spends at most `daily_token_budget` tokens a day, half of it on stories. A story that meets a spent budget is not written later: nothing runs `resumePaused`.

`bash apps/worker/smoke/smoke.sh` runs the worker's zip locally, in AWS's Lambda image, with stubbed models.

To remove the stage, first turn off the cluster's deletion protection, then run `terraform destroy` in `infra/showcase`.

## Run the app locally

Locally the app runs on `docker compose`, not on AWS. See [getting-started](getting-started.md).

## Scripts in `scripts/infra/`

- `build-function.mjs` and `bundle.mjs`: bundle the API (and the worker's zip) for Lambda.
- `build.mjs` and `deploy-web.mjs`: build and upload the web app.
- `schedules.mjs` and `cron.ts`: read the worker's schedules from the slices and turn them into EventBridge cron expressions. The full stage will use them.
