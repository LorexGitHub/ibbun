# Sudachi, the Japanese word splitter the automatic checks call. Its image comes from docker/sudachi.
# Only an IAM-signed call reaches the function URL. The repository must exist before the image can be
# pushed, and the image before the function: see docs/infrastructure.md for the first apply.
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
}

variable "name" {
  description = "Prefixes every resource, e.g. `ibbun-showcase`."
  type        = string
}

data "aws_caller_identity" "current" {}

resource "aws_ecr_repository" "sudachi" {
  name         = "${var.name}-sudachi"
  force_delete = true
}

resource "aws_ecr_lifecycle_policy" "sudachi" {
  repository = aws_ecr_repository.sudachi.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the two newest images"
      selection    = { tagStatus = "any", countType = "imageCountMoreThan", countNumber = 2 }
      action       = { type = "expire" }
    }]
  })
}

resource "aws_ecr_repository_policy" "sudachi" {
  repository = aws_ecr_repository.sudachi.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"]
      Condition = { StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.current.account_id } }
    }]
  })
}

data "aws_ecr_image" "sudachi" {
  repository_name = aws_ecr_repository.sudachi.name
  image_tag       = "latest"
}

resource "aws_cloudwatch_log_group" "sudachi" {
  name              = "/aws/lambda/${var.name}-sudachi"
  retention_in_days = 14
}

resource "aws_iam_role" "sudachi" {
  name = "${var.name}-sudachi"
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

resource "aws_iam_role_policy" "sudachi" {
  role = aws_iam_role.sudachi.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.sudachi.arn}:*" },
    ]
  })
}

resource "aws_lambda_function" "sudachi" {
  function_name = "${var.name}-sudachi"
  role          = aws_iam_role.sudachi.arn
  package_type  = "Image"
  image_uri     = "${aws_ecr_repository.sudachi.repository_url}@${data.aws_ecr_image.sudachi.image_digest}"
  architectures = ["x86_64"]
  memory_size   = 1024
  timeout       = 30

  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.sudachi.name
  }

  depends_on = [aws_iam_role_policy.sudachi, aws_ecr_repository_policy.sudachi]
}

resource "aws_lambda_function_url" "sudachi" {
  function_name      = aws_lambda_function.sudachi.function_name
  authorization_type = "AWS_IAM"
}

output "function_arn" {
  value = aws_lambda_function.sudachi.arn
}

output "function_url" {
  value = aws_lambda_function_url.sudachi.function_url
}

output "repository_url" {
  value = aws_ecr_repository.sudachi.repository_url
}
