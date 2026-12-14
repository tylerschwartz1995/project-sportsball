locals {
  schedules = var.image_digest == null ? {} : {
    weekend   = { expression = "cron(0,30 10-12 ? * SAT,SUN *)", task = "completed" }
    daytime   = { expression = "cron(0,30 13-15 * * ? *)", task = "completed" }
    evening   = { expression = "cron(0,15,30,45 16-23 * * ? *)", task = "completed" }
    late      = { expression = "cron(0,30 0-1 * * ? *)", task = "completed" }
    overnight = { expression = "cron(15 2 * * ? *)", task = "ingestion" }
    morning   = { expression = "cron(15 9 * * ? *)", task = "corrections" }
  }
}
resource "aws_scheduler_schedule_group" "pipeline" {
  name       = local.name
  depends_on = [terraform_data.approval]
}
resource "aws_sqs_queue" "failures" {
  name                      = "sportsball-scheduler-failures"
  message_retention_seconds = 1209600
  sqs_managed_sse_enabled   = true
  depends_on                = [terraform_data.approval]
}
resource "aws_scheduler_schedule" "pipeline" {
  for_each                     = local.schedules
  name                         = "sportsball-${each.key}"
  group_name                   = aws_scheduler_schedule_group.pipeline.name
  state                        = var.schedules_enabled ? "ENABLED" : "DISABLED"
  schedule_expression          = each.value.expression
  schedule_expression_timezone = "America/Vancouver"
  flexible_time_window { mode = "OFF" }
  target {
    arn      = aws_ecs_cluster.pipeline.arn
    role_arn = aws_iam_role.scheduler.arn
    dead_letter_config { arn = aws_sqs_queue.failures.arn }
    retry_policy {
      maximum_event_age_in_seconds = each.value.task == "completed" ? 300 : 1800
      maximum_retry_attempts       = 2
    }
    ecs_parameters {
      launch_type         = "FARGATE"
      platform_version    = "1.4.0"
      task_count          = 1
      task_definition_arn = aws_ecs_task_definition.pipeline[each.value.task].arn
      network_configuration {
        assign_public_ip = true
        security_groups  = [aws_security_group.pipeline.id]
        subnets          = var.public_subnets
      }
    }
  }
  depends_on = [aws_iam_role_policy.scheduler, aws_iam_role_policy.execution, aws_iam_role_policy.archive]
}
