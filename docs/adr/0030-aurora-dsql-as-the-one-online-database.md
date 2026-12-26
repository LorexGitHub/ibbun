# ADR 0030: Aurora DSQL as the one online database

- Status: Accepted without the planned trial. Nothing has been measured on DSQL, and nothing is built on AWS yet.
- Date: 2026-12-25
- Decided in: [#542](https://github.com/LorexGitHub/ibbun/issues/542#issuecomment-8058758598)
- Partly supersedes: [ADR 0015](0015-serverless-on-aws.md), [ADR 0017](0017-showcase-stage-on-aws.md) and [ADR 0018](0018-terraform-for-the-aws-stack.md), in the parts named below

## Context

ibbun should cost next to nothing when idle, and the Supervisor works on content from two machines. Aurora Serverless v2 bills a public IPv4 address while it is paused or stopped, about $3.65 a month, and takes 15 seconds or more to wake. The old showcase database cost about $10.29 a month while it ran, projected from its December use ([#543](https://github.com/LorexGitHub/ibbun/issues/543)).

## Decision

One Aurora DSQL cluster in eu-north-1 holds the Content Graph, drafts, accounts and progress.

- **Authoring.** Only the Supervisor edits content, with tools that run on their own machines and write to the online database. The hosted app stays Learner-only.
- **Publishing.** Drafts and live content share the database. Approval is what makes content visible to Learners, so there is no separate publish step.
- **Simultaneous edits.** A content save or an Approval Decision is refused if the item changed since it was loaded. One import or link rebuild runs at a time across both machines. Learner progress is unchanged.
- **Local work.** Local development stays on Postgres, and tools use the local database unless the online one is chosen. Changes that touch the database are tested on local Postgres only. On 2026-12-26 the owner dropped the planned tests on a DSQL cluster ([#550](https://github.com/LorexGitHub/ibbun/issues/550)), so the first run on DSQL is with real content ([#552](https://github.com/LorexGitHub/ibbun/issues/552)).
- **Existing data.** Content is imported fresh from the original sources. Nothing is migrated from the old databases.
- **Recovery and cost.** Point-in-time recovery covers 7 days. An email goes out when the database passes $5 in a month. At $10 the Supervisor acts. The $20 project limit is the final stop.

## Decided without a trial

[#545](https://github.com/LorexGitHub/ibbun/issues/545) was to run eight checks on a temporary cluster before this decision was accepted. AWS refused to create the cluster, and on 2026-12-25 the owner chose to go ahead without it. **The trial was skipped, not passed.** #545 stays open. A rehearsal on local Postgres says nothing about DSQL.

So this ADR rests on AWS's documentation, read on 2026-12-25 and 2026-12-26:

| Topic | What the documentation says |
| --- | --- |
| Foreign keys, PL/pgSQL, triggers | Supported |
| Array columns | Not supported. Arrays work only inside queries |
| DDL | One statement per transaction, not mixed with data changes |
| One transaction | At most 3,000 changed rows, 10 MiB of changes and 5 minutes |
| Conflicting transactions | Fail with SQLSTATE 40001, and the client retries |
| Idle clusters | Scale to zero. The first connection afterwards is slower, with no figure given |
| Advisory locks, `WITH RECURSIVE` | Not mentioned. The migration runner uses the first and the provenance query the second |

The list prices in eu-north-1 are $9.50 per million DPUs and $0.36 per GB-month, after 100,000 DPUs and 1 GB free each month. Recovery storage is $0.11 per GB-month with nothing free. A normal month is estimated, not measured, at under $1.

**What would reverse this decision:** something ibbun needs that still does not work on DSQL after one fix of up to a day, or a normal month above $10. The choice then returns to the owner. Aurora Serverless v2 is the first fallback to consider.

## What this replaces

- **ADR 0015:** Aurora Serverless v2 as the database, the section "How the Lambdas reach the database", the database's part of the cost estimate, and the rejection of DSQL. DSQL now supports foreign keys. The serverless shape and SQS stay.
- **ADR 0017:** Aurora Serverless v2 and its costs, copying approved content from the Supervisor's machine to a separate database, and the rejection of DSQL. The export of read-only content to S3 is dropped. It was never built, because almost every route reads the database anyway ([measurement](../research/content-export-measurement.md)). The Learner-only showcase, the guest login and the $20 limit stay.
- **ADR 0018:** only the Aurora database and its prices. Terraform and eu-north-1 stay.

## Considered Options

- **DynamoDB with published files.** It would mean rewriting most of the database code, for a saving estimated at cents a month at most.
- **Neon.** It is real Postgres and needs fewer code changes, but it is a second vendor.
- **Aurora Serverless v2.** It needs no code changes, but keeps the address charge and the slow wake-up.
- **Separate authoring and live databases.** They protect Learners from a bad bulk change, but every schema change and approved record has to reach both. Reconsider this with many regular Learners.

## Consequences

- Array columns become JSON or tables. Migrations run one DDL statement per transaction and need a lock that is not an advisory lock ([#547](https://github.com/LorexGitHub/ibbun/issues/547)).
- Transactions that conflict must be retried. Content saves carry a version and are refused when it is stale ([#548](https://github.com/LorexGitHub/ibbun/issues/548)).
- Large imports are split into resumable steps, so an interrupted one can be partly visible until it resumes ([#549](https://github.com/LorexGitHub/ibbun/issues/549)).
- Imported records arrive approved, so a bad import reaches Learners at once. Bulk changes are tried locally first.
- Restoring to an earlier time creates a new cluster, and also rolls back Learner progress if the app switches to it.
- Authoring on shared content needs an internet connection.
- A problem that only DSQL shows can surface late, after the code has been changed for it. The first real check is when a cluster exists.
- Terraform still describes Aurora Serverless v2 until [#551](https://github.com/LorexGitHub/ibbun/issues/551) replaces it. [infrastructure.md](../infrastructure.md) keeps what is decided apart from what is built.
