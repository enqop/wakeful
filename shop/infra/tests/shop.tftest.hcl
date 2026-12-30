# terraform test
# Runs against a pretend AWS: no account, no bill.
mock_provider "aws" {}

run "one_network_per_zone" {
  command = plan
  assert {
    condition     = length(aws_subnet.private) == 3
    error_message = "There should be one private network in each zone."
  }
}

run "the_database_survives_losing_a_zone" {
  command = plan
  assert {
    condition     = aws_db_instance.tickets.multi_az && aws_db_instance.tickets.deletion_protection
    error_message = "The database needs a second copy, and must be hard to delete."
  }
}

run "two_machines_are_too_few" {
  command = plan
  variables {
    node_count = 2
  }
  expect_failures = [var.node_count]
}
