# A showcase stage on AWS

- Status: Partly superseded by [ADR 0030](0030-aurora-dsql-as-the-one-online-database.md) (the database, the publish step and the content export). The stage design is also changed by [ADR 0018](0018-terraform-for-the-aws-stack.md) and [ADR 0019](0019-grammar-points-are-the-only-study-item.md). See "What changed since".
- Date: 2026-11-14

> **Changed 2026-11-30** by [ADR 0019](0019-grammar-points-are-the-only-study-item.md) and [ADR 0020](0020-batch-texts-are-the-main-flow-and-are-read-not-reviewed.md): listening Practice Texts and Sentence Audio are gone, so the showcase stage needs no audio bucket and publishes no audio.

[ADR 0015](0015-serverless-on-aws.md) defines the whole app as an AWS stack: API, worker, jobs, Sudachi, VOICEVOX, imports, mail. The first deploy has a hard budget of €20 a month, and ibbun is a showcase that mostly sits idle. Most of that stack exists to run work that no Learner needs while they study.

A Learner's own requests touch only the API, Postgres and audio. Three actions reach anything else: a Batch Text after a Learn batch, a reading Practice Text and a listening Practice Text. Every other job, such as content generation, review, Content Approval and imports, is Supervisor work.

The first deploy is a **showcase stage** that runs the Learner side only. The Supervisor side runs on the Supervisor's machine with `docker compose`, as it does today.

## What the showcase stage deploys

CloudFront, three S3 buckets (web app, audio, exported content), one API Lambda, Aurora Serverless v2 in the default VPC's public subnets, and SSM for `AUTH_SECRET`. It has no queue, worker, Scheduler entries, container images, Fargate task, SES or custom domain. The code for those stays in the repo, and a full stage can still deploy it.

## What the app does differently

- **`SHOWCASE=1` turns off the actions that cost money per Learner.** Batch Texts and Practice Texts show "not available in this showcase" and queue nothing. The Supervisor pages are hidden. Credits is public, because the licences of the content need it ([licensing.md](../licensing.md)). Nothing calls Claude from AWS, so `ANTHROPIC_API_KEY` never goes there.
- **A guest login replaces open sign-up.** "Try it" creates a throwaway Learner with no email, so the stage needs no SES and no verification. A guest request deletes guests older than a set age, so the stage needs no Scheduler. This replaces [ADR 0012](0012-open-sign-up-bounded-by-token-quotas.md) for the showcase stage. ADR 0012 still holds for any stage with sign-up.
- **Read-only content is served from S3.** Levels, Words, Kanji, Grammar Points and Reading Passages change only at an import or an Approval Decision. They are exported as static JSON, cached by CloudFront, and the API reads Postgres only for per-Learner state. Browsing and reading then don't wake Aurora.
- **The Supervisor publishes from their machine.** A command copies approved content to Aurora and the generated audio to S3.

## Cost

Estimated, not measured. The prices are the eu-central-1 list prices behind `scripts/cost-model.mjs`.

| Item | Per month |
| --- | --- |
| Public IPv4 address for Aurora | about $3.65, paused or not |
| Aurora storage, 1.6 GB | about $0.20 |
| S3 and CloudFront | under $1, inside the always-free allowances at this size |
| Aurora while awake | $0.14 an hour |

Idle cost is about $5. Aurora's awake hours are the only cost that grows with use, and the content export is there to keep them low. There is no Claude cost on AWS, and none from Learners, because their Claude features are off. The Supervisor's own generation cost is separate; it moves to the Message Batches API, with prompt caching and a cheaper model for simple steps. A budget alert at $10 comes first, well before the $20 limit pauses the project.

## What changed since

- **ADR 0018 (Terraform).** The stage is Terraform in `infra/showcase`, not Alchemy, and its region is eu-north-1, not eu-central-1. The prices above are eu-central-1 list prices. Aurora and the IPv4 address cost the same in both regions, so the estimate stands. "Checked locally by `alchemy dev`" no longer applies: `alchemy dev` is gone, and the stack is checked by `terraform plan` and the smoke test against a deployed stage ([infrastructure.md](../infrastructure.md)).
- **ADR 0019 (no audio).** The audio bucket is gone, so the stage has two S3 buckets (web app, exported content), not three. The stage publishes no audio. The listening Practice Text no longer exists, so a Learner's own requests touch only the API and Postgres, and the actions that reach anything else are the Batch Text after a Learn batch and the reading Practice Text.
- **ADR 0030 (Aurora DSQL).** [ADR 0030](0030-aurora-dsql-as-the-one-online-database.md) replaces Aurora Serverless v2 and its costs, and the rejection of DSQL under Considered Options. Drafts and live content share one database, so the Supervisor no longer copies approved content to a separate one, and an Approval Decision reaches Learners without a publish. The content export to S3 is dropped; it was never built ([measurement](../research/content-export-measurement.md)). The 15 s wait was Aurora Serverless v2's; the wait on an idle DSQL cluster is not measured.
- **Accounts beside guests (2026-12-30).** People with an account can log in on the showcase. The Supervisor creates accounts with a command; sign-up stays off, because the stage sends no email.
- **Batch Texts for accounts (2026-12-30, [#602](https://github.com/LorexGitHub/ibbun/issues/602)).** The stage now has the queue, the worker and Sudachi. `SHOWCASE_STORIES=1` since 2027-01-01 (#615), so people with an account get Batch Texts. Guests do not, because anybody can open a guest session and each text costs AI money. The models are Kimi K2.5 and DeepSeek V3.2 on Bedrock ([ADR 0026](0026-batch-text-generation-on-bedrock-mantle.md)), so there is still no Claude key on AWS. A daily token budget and an AI cost alert bound the spending. Practice Texts stay off.
- **Sample stories for guests (2027-01-02, [#641](https://github.com/LorexGitHub/ibbun/issues/641)).** A guest finds two finished stories in Read. They are fixed content, the same for every guest and written for this purpose, never taken from a Learner, so they cost no AI money and `SHOWCASE_STORIES` does not hide them. They are approved Reading Passages loaded with `pnpm content:samples`. A guest still gets no Batch Texts, and the page says that personal stories need an account.
- **Unchanged.** The Learner-side-only showcase, `SHOWCASE=1`, the guest login, the $20 budget and the $10 alert.

## Considered Options

- **Deploy the full ADR 0015 stack.** It costs more to set up and to run, and no showcase visitor needs the extra work it does.
- **A shared demo account.** It is the simplest, but visitors would see each other's progress.
- **Aurora DSQL.** It could bring the database near zero, but the schema's foreign keys and the migration runner's advisory lock don't work on it. It stays a later option if Aurora is still the largest cost.
- **Keep Batch Texts on, with a daily cap.** It is the best demo, but it needs the queue, the worker, a Claude key on AWS and a daily spend limit, for one feature.

## Consequences

- A visitor sees the Learner side only. Batch Texts, Practice Texts and the Supervisor tools can't be tried in the showcase.
- Anyone can create guest rows in the database, so guest creation is rate limited.
- The first request after Aurora pauses waits about 15 s, as in ADR 0015. A guest's first click is the likeliest one to hit it.
- Content in the showcase is as fresh as the last publish. A new import or Approval Decision reaches it only when the Supervisor publishes.
- The pieces ADR 0015 built and this stage doesn't deploy are tested only by `alchemy dev`, not by a real deploy.
