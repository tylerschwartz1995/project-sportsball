# ECS fetches the image and secrets. Only full imports receive application
# credentials for the existing raw archive. Neither role can access backups.
resource "aws_iam_role" "ecs" {
  for_each = toset(["execution", "archive"])
  name     = "sportsball-fargate-${each.key}"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect = "Allow", Action = "sts:AssumeRole", Principal = { Service = "ecs-tasks.amazonaws.com" },
    Condition = {
      StringEquals = { "aws:SourceAccount" = local.account }
      ArnLike      = { "aws:SourceArn" = "arn:aws:ecs:${local.region}:${local.account}:*" }
    }
  }] })
  depends_on = [terraform_data.approval]
}
resource "aws_iam_role_policy" "execution" {
  name = "sportsball-container-start"
  role = aws_iam_role.ecs["execution"].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = ["ecr:GetAuthorizationToken"], Resource = "*" },
    { Effect = "Allow", Action = ["ecr:BatchCheckLayerAvailability", "ecr:GetDownloadUrlForLayer", "ecr:BatchGetImage"], Resource = aws_ecr_repository.pipeline.arn },
    { Effect = "Allow", Action = ["ssm:GetParameters"], Resource = values(local.params) },
    { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.pipeline.arn}:*" }
  ] })
}
resource "aws_iam_role_policy" "archive" {
  name = "sportsball-source-objects"
  role = aws_iam_role.ecs["archive"].id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect = "Allow", Action = ["s3:GetObject", "s3:GetObjectVersion", "s3:PutObject"], Resource = "arn:aws:s3:::${local.archive}/raw/*"
  }] })
}
resource "aws_iam_role" "scheduler" {
  name = "sportsball-fargate-scheduler"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect    = "Allow", Action = "sts:AssumeRole", Principal = { Service = "scheduler.amazonaws.com" },
    Condition = { StringEquals = { "aws:SourceAccount" = local.account, "aws:SourceArn" = aws_scheduler_schedule_group.pipeline.arn } }
  }] })
}
resource "aws_iam_role_policy" "scheduler" {
  count = var.image_digest == null ? 0 : 1
  name  = "sportsball-run-approved-tasks"
  role  = aws_iam_role.scheduler.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [
    { Effect = "Allow", Action = ["ecs:RunTask"], Resource = [for name, task in aws_ecs_task_definition.pipeline : task.arn if name != "preview"],
    Condition = { ArnEquals = { "ecs:cluster" = aws_ecs_cluster.pipeline.arn } } },
    { Effect = "Allow", Action = ["iam:PassRole"], Resource = [for role in aws_iam_role.ecs : role.arn],
    Condition = { StringEquals = { "iam:PassedToService" = "ecs-tasks.amazonaws.com" } } },
    { Effect = "Allow", Action = ["sqs:SendMessage"], Resource = aws_sqs_queue.failures.arn }
  ] })
}
