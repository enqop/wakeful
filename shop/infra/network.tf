resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
}

# One private network per zone. Nothing on the internet can reach these directly.
resource "aws_subnet" "private" {
  count             = length(var.zones)
  vpc_id            = aws_vpc.main.id
  availability_zone = var.zones[count.index]
  cidr_block        = cidrsubnet(aws_vpc.main.cidr_block, 8, count.index)
}

# The machines may ask anybody. Nobody may ask them: there is no ingress here yet.
resource "aws_security_group" "machines" {
  name   = "shop-machines"
  vpc_id = aws_vpc.main.id

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# To keep this short, the way in and the way out are missing: a load balancer for visitors,
# and a NAT gateway, without which these machines cannot download anything.
