resource "aws_db_instance" "tickets" {
  identifier        = "tickets"
  engine            = "postgres"
  engine_version    = "18"
  instance_class    = "db.t4g.medium"
  allocated_storage = 20
  db_name           = "shop"
  username          = "shop"

  manage_master_user_password = true
  storage_encrypted           = true
  multi_az                    = true
  backup_retention_period     = 7
  deletion_protection         = true
  final_snapshot_identifier   = "tickets-final"

  enabled_cloudwatch_logs_exports = ["postgresql"]

  db_subnet_group_name   = aws_db_subnet_group.private.name
  vpc_security_group_ids = [aws_security_group.database.id]
}

resource "aws_security_group" "database" {
  name   = "shop-database"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.machines.id]
  }
}

resource "aws_db_subnet_group" "private" {
  name       = "shop-private"
  subnet_ids = aws_subnet.private[*].id
}
