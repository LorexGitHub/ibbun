locals {
  endpoint = aws_cloudformation_stack.database.outputs["Endpoint"]
}

output "url" {
  description = "DATABASE_URL for the app. No password: it signs in with an IAM token."
  value       = "postgres://ibbun_app@${local.endpoint}:5432/postgres"
}

output "admin_url" {
  description = "DATABASE_URL for migrations, run with the migration role."
  value       = "postgres://admin@${local.endpoint}:5432/postgres"
}

output "cluster_arn" {
  value = aws_cloudformation_stack.database.outputs["Arn"]
}

output "migrate_role_arn" {
  value = aws_iam_role.migrate.arn
}
