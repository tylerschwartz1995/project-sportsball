mock_provider "aws" {
  mock_data "aws_subnet" {
    defaults = { vpc_id = "vpc-12345678" }
  }
  mock_resource "aws_ecs_cluster" {
    defaults = { arn = "arn:aws:ecs:us-west-2:989240880464:cluster/sportsball-ingestion" }
  }
  mock_resource "aws_ecs_task_definition" {
    defaults = { arn = "arn:aws:ecs:us-west-2:989240880464:task-definition/sportsball-ingestion:1" }
  }
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::989240880464:role/example" }
  }
  mock_resource "aws_sqs_queue" {
    defaults = { arn = "arn:aws:sqs:us-west-2:989240880464:sportsball-scheduler-failures" }
  }
  mock_resource "aws_ecr_repository" {
    defaults = { repository_url = "989240880464.dkr.ecr.us-west-2.amazonaws.com/sportsball-ingestion" }
  }
}

variables {
  public_subnets        = ["subnet-12345678"]
  provisioning_approved = true
}

run "require_approval" {
  command = plan
  variables { provisioning_approved = false }
  expect_failures = [terraform_data.approval]
}
run "registry_only" {
  command = plan
  assert {
    condition     = length(aws_scheduler_schedule.pipeline) == 0 && length(aws_ecs_task_definition.pipeline) == 0
    error_message = "Never create runnable tasks before the image exists."
  }
}
run "reject_tag" {
  command = plan
  variables { image_digest = "latest" }
  expect_failures = [var.image_digest]
}
run "require_rehearsal" {
  command = plan
  variables {
    image_digest      = "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    schedules_enabled = true
  }
  expect_failures = [terraform_data.approval]
}
run "disabled_rehearsal" {
  command = apply
  variables { image_digest = "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" }
  assert {
    condition     = length(aws_scheduler_schedule.pipeline) == 6 && alltrue([for s in aws_scheduler_schedule.pipeline : s.state == "DISABLED"])
    error_message = "Rehearsals must be manual."
  }
  assert {
    condition     = length(aws_security_group.pipeline.ingress) == 0 && alltrue([for rule in aws_security_group.pipeline.egress : contains([443, 5432], rule.to_port) && rule.from_port == rule.to_port])
    error_message = "Allow only outbound HTTPS and PostgreSQL."
  }
  assert {
    condition = alltrue([for key, task in aws_ecs_task_definition.pipeline :
      strcontains(jsondecode(task.container_definitions)[0].image, var.image_digest)
      && length(jsondecode(task.container_definitions)[0].secrets) == (key == "preview" ? 1 : 2)
      && alltrue([for item in jsondecode(task.container_definitions)[0].secrets : startswith(item.valueFrom, "arn:aws:ssm:")])
    ])
    error_message = "Tasks must pin an image, and use parameter references only."
  }
  assert {
    condition     = aws_ecs_task_definition.pipeline["completed"].task_role_arn == null && aws_ecs_task_definition.pipeline["preview"].task_role_arn == null && !strcontains(aws_iam_role_policy.archive.policy, "DeleteObject")
    error_message = "Completed games do not need AWS data access. Never grant archive deletion."
  }
}
run "approved_times" {
  command = plan
  variables {
    image_digest      = "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    rehearsed_digest  = "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    schedules_enabled = true
  }
  assert {
    condition = alltrue([for s in aws_scheduler_schedule.pipeline : s.state == "ENABLED" && s.schedule_expression_timezone == "America/Vancouver" && s.flexible_time_window[0].mode == "OFF"]) && {
      for name, s in aws_scheduler_schedule.pipeline : name => s.schedule_expression
      } == {
      weekend   = "cron(0,30 10-12 ? * SAT,SUN *)"
      daytime   = "cron(0,30 13-15 * * ? *)"
      evening   = "cron(0,15,30,45 16-23 * * ? *)"
      late      = "cron(0,30 0-1 * * ? *)"
      overnight = "cron(15 2 * * ? *)"
      morning   = "cron(15 9 * * ? *)"
    }
    error_message = "The approved Pacific windows must remain exact and non-overlapping."
  }
  assert {
    condition     = alltrue([for name in ["weekend", "daytime", "evening", "late"] : local.schedules[name].task == "completed"])
    error_message = "All game checks must use the completed-games worker."
  }
}
