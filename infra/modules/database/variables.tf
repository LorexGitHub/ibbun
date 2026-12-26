variable "name" {
  description = "Prefixes every resource, e.g. `ibbun-showcase`."
  type        = string
}

variable "cost_email" {
  description = "Gets an email when the database passes $5 and $10 in a month. Pass it as TF_VAR_cost_email; never commit it."
  type        = string
  sensitive   = true
  validation {
    condition     = can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.cost_email))
    error_message = "cost_email must be one email address."
  }
}
