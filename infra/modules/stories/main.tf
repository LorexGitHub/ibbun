# Batch Texts (ADR 0026): the job queue and the worker that writes, checks and reviews each story.
# `pnpm stack:build:worker` builds the worker. It gets no secrets: the models, Sudachi and the database
# all take its IAM role.
terraform {
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.0" }
    archive = { source = "hashicorp/archive", version = "~> 2.7" }
  }
}

data "aws_region" "current" {}
data "aws_caller_identity" "current" {}

locals {
  # The three below match apps/worker/src/lambda-config.ts and docker/elasticmq/elasticmq.conf.
  timeout_seconds    = 900
  visibility_seconds = 6 * local.timeout_seconds
  max_receives       = 3
}

data "archive_file" "worker" {
  type        = "zip"
  source_dir  = var.build_dir
  output_path = "${path.root}/.build/worker.zip"
  excludes    = ["**/*.map"]
}

resource "aws_sqs_queue" "dead_letters" {
  name                      = "${var.name}-jobs-dead-letters"
  message_retention_seconds = 1209600
}

resource "aws_sqs_queue" "jobs" {
  name                       = "${var.name}-jobs"
  visibility_timeout_seconds = local.visibility_seconds
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dead_letters.arn
    maxReceiveCount     = local.max_receives
  })
}

resource "aws_cloudwatch_log_group" "worker" {
  name              = "/aws/lambda/${var.name}-worker"
  retention_in_days = 14
}

resource "aws_iam_role" "worker" {
  name = "${var.name}-worker"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
      Condition = { StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.current.account_id } }
    }]
  })
}

resource "aws_iam_role_policy" "worker" {
  role = aws_iam_role.worker.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.worker.arn}:*" },
      {
        Effect   = "Allow"
        Action   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes", "sqs:SendMessage"]
        Resource = aws_sqs_queue.jobs.arn
      },
      { Effect = "Allow", Action = ["dsql:DbConnect"], Resource = var.database_cluster_arn },
      {
        Effect    = "Allow"
        Action    = ["bedrock-mantle:CreateInference"]
        Resource  = "arn:aws:bedrock-mantle:${data.aws_region.current.region}:${data.aws_caller_identity.current.account_id}:project/default"
        Condition = { StringEquals = { "bedrock-mantle:Model" = [var.generator_model, var.reviewer_model] } }
      },
      # A function URL call needs both actions.
      { Effect = "Allow", Action = ["lambda:InvokeFunctionUrl", "lambda:InvokeFunction"], Resource = var.sudachi_function_arn },
    ]
  })
}

resource "aws_lambda_function" "worker" {
  function_name    = "${var.name}-worker"
  role             = aws_iam_role.worker.arn
  filename         = data.archive_file.worker.output_path
  source_code_hash = data.archive_file.worker.output_base64sha256
  handler          = "app/index.handler"
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  memory_size      = 1024
  timeout          = local.timeout_seconds

  environment {
    variables = {
      NODE_ENV            = "production"
      SHOWCASE            = "1"
      DATABASE_URL        = var.database_url
      DATABASE_POOL_MAX   = "2"
      DATABASE_IAM_REGION = data.aws_region.current.region
      JOBS_QUEUE_URL      = aws_sqs_queue.jobs.url
      SUDACHI_URL         = var.sudachi_function_url
      LLM_PROVIDER        = "mantle"
      MANTLE_REGION       = data.aws_region.current.region
      LLM_GENERATOR_MODEL = var.generator_model
      LLM_REVIEWER_MODEL  = var.reviewer_model
      DAILY_TOKEN_BUDGET  = tostring(var.daily_token_budget)
    }
  }

  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.worker.name
  }

  depends_on = [aws_iam_role_policy.worker]
}

# Capped here, not with reserved concurrency: the project may run 10 functions at once in all, and
# Lambda refuses a reservation that leaves too few for the rest.
resource "aws_lambda_event_source_mapping" "jobs" {
  event_source_arn        = aws_sqs_queue.jobs.arn
  function_name           = aws_lambda_function.worker.arn
  batch_size              = 1
  function_response_types = ["ReportBatchItemFailures"]

  scaling_config {
    maximum_concurrency = 2
  }
}

resource "aws_sns_topic" "alerts" {
  name = "${var.name}-alerts"
}

# AWS sends a confirmation link first; no alert arrives until somebody follows it.
resource "aws_sns_topic_subscription" "alerts" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

resource "aws_cloudwatch_metric_alarm" "dead_letters" {
  alarm_name          = "${var.name}-jobs-dead-letters"
  alarm_description   = "A story job failed ${local.max_receives} times. Read the worker's log, then redrive or delete the message."
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = aws_sqs_queue.dead_letters.name }
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}

resource "aws_budgets_budget" "models" {
  name         = "${var.name}-ai-models"
  budget_type  = "COST"
  limit_amount = "5"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "Service"
    values = ["Amazon Bedrock"]
  }

  dynamic "notification" {
    for_each = [2, 5]
    content {
      comparison_operator        = "GREATER_THAN"
      notification_type          = "ACTUAL"
      threshold                  = notification.value
      threshold_type             = "ABSOLUTE_VALUE"
      subscriber_email_addresses = [var.alert_email]
    }
  }
}
