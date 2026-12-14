terraform {
  required_version = ">= 1.10, < 2.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
  backend "s3" {}
}

provider "aws" {
  region              = local.region
  allowed_account_ids = [local.account]
  default_tags { tags = { Project = "sportsball", ManagedBy = "terraform" } }
}

variable "provisioning_approved" {
  type    = bool
  default = false
}

variable "schedules_enabled" {
  type    = bool
  default = false
}

variable "image_digest" {
  description = "Leave null for the registry bootstrap. Pin the reviewed Linux x86 image before a rehearsal."
  type        = string
  default     = null
  validation {
    condition     = var.image_digest == null || can(regex("^sha256:[a-f0-9]{64}$", var.image_digest))
    error_message = "Use an immutable ECR digest, never a tag."
  }
}

variable "rehearsed_digest" {
  description = "Set to the manually verified release digest for activation."
  type        = string
  default     = null
}

variable "public_subnets" {
  description = "Existing public subnets in one Oregon VPC with an Internet Gateway route."
  type        = set(string)
  validation {
    condition     = length(var.public_subnets) > 0 && length(var.public_subnets) <= 16 && alltrue([for id in var.public_subnets : can(regex("^subnet-[0-9a-f]+$", id))])
    error_message = "Specify 1-16 public subnet IDs."
  }
}

locals {
  account = "989240880464"
  region  = "us-west-2"
  name    = "sportsball-ingestion"
  archive = "sportsball-${local.account}-${local.region}-archives"
  params = {
    SPORTSBALL_DATABASE_URL       = "arn:aws:ssm:${local.region}:${local.account}:parameter/sportsball/ingestion/database-url"
    SPORTSBALL_REVALIDATION_TOKEN = "arn:aws:ssm:${local.region}:${local.account}:parameter/sportsball/ingestion/revalidation-token"
  }
  # A separate read-only rehearsal uses the same runner as the scheduled tasks.
  tasks = var.image_digest == null ? {} : {
    preview     = { cpu = 512, memory = 2048, timeout = "5m" }
    completed   = { cpu = 512, memory = 2048, timeout = "12m" }
    ingestion   = { cpu = 1024, memory = 6144, timeout = "90m" }
    corrections = { cpu = 1024, memory = 6144, timeout = "90m" }
  }
}
data "aws_subnet" "public" {
  for_each = var.public_subnets
  id       = each.value
}

resource "terraform_data" "approval" {
  lifecycle {
    precondition {
      condition     = var.provisioning_approved
      error_message = "Provisioning requires approval."
    }
    precondition {
      condition     = !var.schedules_enabled || (var.image_digest != null && var.rehearsed_digest == var.image_digest)
      error_message = "Activate only a rehearsed, approved release."
    }
    precondition {
      condition     = length(toset([for subnet in data.aws_subnet.public : subnet.vpc_id])) == 1
      error_message = "All subnets must belong to a single VPC."
    }
  }
}

resource "aws_ecr_repository" "pipeline" {
  name                 = local.name
  image_tag_mutability = "IMMUTABLE"
  force_delete         = false
  lifecycle { prevent_destroy = true }
  depends_on = [terraform_data.approval]
}

resource "aws_ecs_cluster" "pipeline" {
  name       = local.name
  depends_on = [terraform_data.approval]
}

resource "aws_cloudwatch_log_group" "pipeline" {
  name              = "/sportsball/ingestion"
  retention_in_days = 14
  depends_on        = [terraform_data.approval]
}

# No inbound rules, load balancers, NAT gateways, or always-running services.
resource "aws_security_group" "pipeline" {
  name        = local.name
  description = "Outbound HTTPS and direct Neon PostgreSQL only"
  vpc_id      = data.aws_subnet.public[sort(tolist(var.public_subnets))[0]].vpc_id
  ingress     = []
  dynamic "egress" {
    for_each = [443, 5432]
    content {
      protocol    = "tcp"
      from_port   = egress.value
      to_port     = egress.value
      cidr_blocks = ["0.0.0.0/0"]
    }
  }
  depends_on = [terraform_data.approval]
}

resource "aws_ecs_task_definition" "pipeline" {
  for_each                 = local.tasks
  family                   = "sportsball-${each.key}"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = each.value.cpu
  memory                   = each.value.memory
  execution_role_arn       = aws_iam_role.ecs["execution"].arn
  task_role_arn            = contains(["ingestion", "corrections"], each.key) ? aws_iam_role.ecs["archive"].arn : null
  runtime_platform {
    cpu_architecture        = "X86_64"
    operating_system_family = "LINUX"
  }
  container_definitions = jsonencode([{
    name      = local.name
    image     = "${aws_ecr_repository.pipeline.repository_url}@${var.image_digest}"
    essential = true
    user      = "10001:10001"
    command   = [each.value.timeout, "python", "scripts/hosted/run-job.py"]
    environment = [for k, v in merge({
      HOSTED_JOBS_ENABLED = "true"
      JOB_MODE            = each.key
      SPORTSBALL_WEB_URL  = "https://sportsball-iota.vercel.app"
      }, contains(["ingestion", "corrections"], each.key) ? {
      SPORTSBALL_ARTIFACT_S3_BUCKET = local.archive
      AWS_ROLE_CONFIGURED           = aws_iam_role.ecs["archive"].arn
    } : {}) : { name = k, value = v }]
    secrets = [for k, v in local.params : { name = k, valueFrom = v } if each.key != "preview" || k == "SPORTSBALL_DATABASE_URL"]
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.pipeline.name
        awslogs-region        = local.region
        awslogs-stream-prefix = each.key
      }
    }
  }])
  lifecycle { create_before_destroy = true }
}

output "repository" { value = aws_ecr_repository.pipeline.repository_url }
output "cluster" { value = aws_ecs_cluster.pipeline.arn }
output "tasks" { value = { for k, v in aws_ecs_task_definition.pipeline : k => v.arn } }
output "network" {
  value = { awsvpcConfiguration = { subnets = sort(tolist(var.public_subnets)), securityGroups = [aws_security_group.pipeline.id], assignPublicIp = "ENABLED" } }
}
