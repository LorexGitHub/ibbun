# The showcase stage (ADR 0017): the Learner side only. Its state lives in the bucket from
# `infra/bootstrap`, under its own key, locked with an S3 lock file.
terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
  backend "s3" {
    bucket       = "ibbun-terraform-state-641127253699"
    key          = "showcase/terraform.tfstate"
    region       = "eu-north-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Project = "ibbun", Stage = "showcase", ManagedBy = "terraform" }
  }
}

variable "region" {
  type    = string
  default = "eu-north-1"
}

variable "cost_email" {
  type      = string
  sensitive = true
}

variable "stories" {
  description = "Switches Batch Texts on for everybody with an account. Each one costs AI money."
  type        = bool
  default     = false
}

module "database" {
  source     = "../modules/database"
  name       = "ibbun-showcase"
  cost_email = var.cost_email
}

module "storage" {
  source = "../modules/storage"
  name   = "ibbun-showcase"
}

module "api" {
  source               = "../modules/api"
  name                 = "ibbun-showcase"
  build_dir            = "${path.root}/../../apps/api/dist/lambda"
  ssm_path             = "/ibbun-showcase/app"
  database_url         = module.database.url
  database_cluster_arn = module.database.cluster_arn
  jobs_queue_arn       = module.stories.queue_arn
  jobs_queue_url       = module.stories.queue_url
  stories              = var.stories
}

module "sudachi" {
  source = "../modules/sudachi"
  name   = "ibbun-showcase"
}

module "stories" {
  source               = "../modules/stories"
  name                 = "ibbun-showcase"
  build_dir            = "${path.root}/../../apps/worker/dist/lambda"
  database_url         = module.database.url
  database_cluster_arn = module.database.cluster_arn
  sudachi_function_arn = module.sudachi.function_arn
  sudachi_function_url = module.sudachi.function_url
  alert_email          = var.cost_email
}

module "cdn" {
  source            = "../modules/cdn"
  name              = "ibbun-showcase"
  web_bucket        = module.storage.web
  api_function_name = module.api.function_name
  api_function_url  = module.api.function_url
}

# In SSM rather than the API's environment: the distribution needs the function URL first, and the
# API reads this at its next cold start.
resource "aws_ssm_parameter" "app_url" {
  name  = "/ibbun-showcase/app/APP_URL"
  type  = "String"
  value = module.cdn.url
}

output "url" {
  description = "The showcase's link."
  value       = module.cdn.url
}

output "distribution_id" {
  value = module.cdn.distribution_id
}

output "web_bucket" {
  value = module.storage.web.bucket
}

output "database_url" {
  value = module.database.url
}

output "database_admin_url" {
  value = module.database.admin_url
}

output "database_migrate_role_arn" {
  value = module.database.migrate_role_arn
}

output "api_role_arn" {
  description = "Goes to migrations as DATABASE_APP_ROLE_ARN."
  value       = module.api.role_arn
}

output "worker_role_arn" {
  description = "Goes to migrations as DATABASE_APP_ROLE_ARN, in a second run."
  value       = module.stories.worker_role_arn
}

output "sudachi_repository_url" {
  value = module.sudachi.repository_url
}

output "jobs_queue_url" {
  value = module.stories.queue_url
}
