variable "zones" {
  description = "Data centres to spread over. Three, so that losing one leaves two."
  type        = list(string)
  default     = ["eu-central-1a", "eu-central-1b", "eu-central-1c"]
}

variable "node_count" {
  description = "Machines for the shop to run on."
  type        = number
  default     = 3

  validation {
    condition     = var.node_count >= 3
    error_message = "Fewer than three machines cannot survive the loss of one."
  }
}
