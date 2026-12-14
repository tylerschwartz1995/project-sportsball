#!/usr/bin/env bash
# Launch exactly one task from the approved Terraform deployment and wait for exit.
set -euo pipefail
export AWS_REGION=us-west-2 AWS_PAGER=""
mode=${1:-preview}
case "$mode" in
  preview) ;;
  completed|ingestion|corrections)
    if [[ ${2:-} != --publish ]]; then
      echo "A production write requires --publish" >&2
      exit 2
    fi
    ;;
  *) echo "Expected preview, completed, ingestion or corrections" >&2; exit 2 ;;
esac

[[ $(aws sts get-caller-identity --query Account --output text) == 989240880464 ]] || {
  echo "Wrong AWS account" >&2
  exit 1
}
outputs=$(terraform -chdir=infra/ingestion output -json)
cluster=$(jq -er '.cluster.value' <<<"$outputs")
definition=$(jq -er --arg mode "$mode" '.tasks.value[$mode]' <<<"$outputs")
network=$(jq -ec '.network.value' <<<"$outputs")
[[ "$cluster" == arn:aws:ecs:us-west-2:989240880464:cluster/sportsball-ingestion ]]
[[ "$definition" == arn:aws:ecs:us-west-2:989240880464:task-definition/sportsball-"$mode":* ]]
launch=$(aws ecs run-task --cluster "$cluster" --task-definition "$definition" \
  --launch-type FARGATE --platform-version 1.4.0 --network-configuration "$network" \
  --count 1 --started-by sportsball-rehearsal --output json)
task=$(jq -er 'if (.failures|length)>0 then error(.failures|tostring) else .tasks[0].taskArn end' <<<"$launch")
echo "Watching $task"
# The standard AWS waiter expires before a full import can finish.
for ((i=0; i<420; i++)); do
  state=$(aws ecs describe-tasks --cluster "$cluster" --tasks "$task" --output json)
  if [[ $(jq -r '.tasks[0].lastStatus' <<<"$state") == STOPPED ]]; then
    jq '.tasks[0] | {taskArn,taskDefinitionArn,stopCode,stoppedReason,startedAt,stoppedAt,containers:[.containers[] | {name,imageDigest,exitCode,reason}]}' <<<"$state"
    jq -e '.tasks[0] | (.containers | length) == 1 and .containers[0].exitCode == 0' <<<"$state" >/dev/null
    exit
  fi
  sleep 15
done
echo "Wait expired. Inspect $task before submitting another run." >&2
exit 1
