data "aws_ssm_parameter" "linux" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_launch_template" "machine" {
  name                   = "shop-machine"
  image_id               = data.aws_ssm_parameter.linux.value
  instance_type          = "t4g.medium"
  vpc_security_group_ids = [aws_security_group.machines.id]
}

# Not three machines, but the wish to have three. If one dies, AWS starts another.
resource "aws_autoscaling_group" "machines" {
  name                = "shop-machines"
  min_size            = var.node_count
  max_size            = var.node_count * 2
  desired_capacity    = var.node_count
  vpc_zone_identifier = aws_subnet.private[*].id

  launch_template {
    id      = aws_launch_template.machine.id
    version = aws_launch_template.machine.latest_version
  }
}
