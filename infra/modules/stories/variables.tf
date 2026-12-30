variable "name" {
  description = "Prefixes every resource, e.g. `ibbun-showcase`."
  type        = string
}

variable "build_dir" {
  description = "The bundle from `pnpm stack:build:worker`."
  type        = string
}

variable "database_url" {
  type = string
}

variable "database_cluster_arn" {
  type = string
}

variable "sudachi_function_arn" {
  type = string
}

variable "sudachi_function_url" {
  type = string
}

variable "alert_email" {
  type      = string
  sensitive = true
}

variable "daily_token_budget" {
  description = "Tokens a day. Learners' stories may use half; the other half is for other content, which nothing asks for here."
  type        = number
  default     = 200000
}

variable "generator_model" {
  type    = string
  default = "moonshotai.kimi-k2.5"
}

variable "reviewer_model" {
  type    = string
  default = "deepseek.v3.2"
}
