<#
.SYNOPSIS
    Creates (or removes) demo kubeconfig contexts for `todo-developer` and `todo-admin`
    using short-lived Kubernetes ServiceAccount tokens (`kubectl create token`).

.EXAMPLE
    .\kubernetes\scripts\setup-rbac-contexts.ps1
    .\kubernetes\scripts\setup-rbac-contexts.ps1 -Duration 2h
    .\kubernetes\scripts\setup-rbac-contexts.ps1 -Cleanup
#>
param(
    [string]$Duration = "8h",
    [switch]$Cleanup
)

$ErrorActionPreference = "Stop"

if ($Cleanup) {
    Write-Host "Removing demo kubeconfig contexts and users..." -ForegroundColor Yellow
    kubectl config delete-context todo-developer 2>$null
    kubectl config delete-context todo-admin 2>$null
    kubectl config delete-user todo-developer-user 2>$null
    kubectl config delete-user todo-admin-user 2>$null
    Write-Host "Done." -ForegroundColor Green
    exit 0
}

$currentContext = (kubectl config current-context).Trim()
$clusterName = (kubectl config view -o jsonpath="{.contexts[?(@.name=='$currentContext')].context.cluster}").Trim()

if (-not $clusterName) {
    throw "Could not determine cluster name from current context '$currentContext'."
}

Write-Host "Using cluster '$clusterName' (active context '$currentContext' will remain unchanged)." -ForegroundColor Cyan

$devToken = (kubectl create token todo-developer-user -n todo --duration=$Duration).Trim()
$adminToken = (kubectl create token todo-admin-user -n todo --duration=$Duration).Trim()

kubectl config set-credentials todo-developer-user --token="$devToken" | Out-Null
kubectl config set-context todo-developer --cluster="$clusterName" --user=todo-developer-user --namespace=todo | Out-Null

kubectl config set-credentials todo-admin-user --token="$adminToken" | Out-Null
kubectl config set-context todo-admin --cluster="$clusterName" --user=todo-admin-user --namespace=todo | Out-Null

Write-Host "`nCreated demo contexts (tokens valid for $Duration):" -ForegroundColor Green
Write-Host "  - todo-developer (namespace: todo)"
Write-Host "  - todo-admin     (namespace: todo)"

Write-Host "`nTry these verification commands:" -ForegroundColor Cyan
Write-Host "  # Developer ALLOWED:"
Write-Host "  kubectl --context=todo-developer get pods,deployments,httproutes"
Write-Host "  kubectl --context=todo-developer get gateway,securitypolicy"
Write-Host ""
Write-Host "  # Developer DENIED (Forbidden):"
Write-Host "  kubectl --context=todo-developer get secrets"
Write-Host "  kubectl --context=todo-developer delete securitypolicy todo-api-jwt-policy --dry-run=server"
Write-Host "  kubectl --context=todo-developer delete gateway todo-gateway --dry-run=server"
Write-Host "  kubectl --context=todo-developer get pods -n kube-system"
Write-Host ""
Write-Host "  # Admin ALLOWED (in todo), DENIED outside todo:"
Write-Host "  kubectl --context=todo-admin get secrets,gateway,securitypolicy"
Write-Host "  kubectl --context=todo-admin get pods -n kube-system"
