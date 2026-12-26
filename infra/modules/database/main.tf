# Aurora DSQL (ADR 0030). The app signs in as `ibbun_app`, mapped to its Lambda role. Migrations sign
# in as `admin`, which only the migration role below may do: DSQL lets only `admin` manage `public`.
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
}

data "aws_caller_identity" "current" {}

# why: aws_dsql_cluster cannot set the recovery period; CloudFormation can
resource "aws_cloudformation_stack" "database" {
  name = "${var.name}-database"
  template_body = jsonencode({
    Resources = {
      Cluster = {
        Type = "AWS::DSQL::Cluster"
        Properties = {
          DeletionProtectionEnabled = true
          RecoveryPeriodInDays      = 7
          Tags                      = [{ Key = "Name", Value = var.name }]
        }
      }
    }
    Outputs = {
      Arn      = { Value = { "Fn::GetAtt" = ["Cluster", "ResourceArn"] } }
      Endpoint = { Value = { "Fn::GetAtt" = ["Cluster", "Endpoint"] } }
    }
  })
}

resource "aws_iam_role" "migrate" {
  name = "${var.name}-database-migrate"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { AWS = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy" "migrate" {
  role = aws_iam_role.migrate.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["dsql:DbConnectAdmin"], Resource = aws_cloudformation_stack.database.outputs["Arn"] },
    ]
  })
}

resource "aws_budgets_budget" "database" {
  name         = "${var.name}-database"
  budget_type  = "COST"
  limit_amount = "10"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # why: the price list names the service "Aurora DSQL", Cost Explorer may prefix "Amazon"
  cost_filter {
    name   = "Service"
    values = ["Aurora DSQL", "Amazon Aurora DSQL"]
  }

  dynamic "notification" {
    for_each = [5, 10]
    content {
      comparison_operator        = "GREATER_THAN"
      notification_type          = "ACTUAL"
      threshold                  = notification.value
      threshold_type             = "ABSOLUTE_VALUE"
      subscriber_email_addresses = [var.cost_email]
    }
  }
}
