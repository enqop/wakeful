# Terraform without a cloud. The "infrastructure" is a file on your own computer,
# so you can try plan, apply and drift for free.

variable "node_count" {
  type    = number
  default = 3
}

resource "local_file" "machine" {
  count    = var.node_count
  filename = "${path.module}/machines/machine-${count.index + 1}.txt"
  content  = "I am machine ${count.index + 1} and I run the shop.\n"
}

output "machines" {
  value = local_file.machine[*].filename
}
