# Kubernetes Manifests: Gateway API, Envoy Gateway & RBAC Reference

This directory contains all Kubernetes manifests to deploy the Todo stack on **Rancher Desktop (k3s)** using the **Kubernetes Gateway API (`v1`)**, **Envoy Gateway** native JWKS JWT authentication, and **Developer vs. Admin RBAC**.

---

## Manifest Files Overview

| Manifest File | Kind(s) | Owner Profile | Description |
|---|---|---|---|
| [`namespace.yaml`](./namespace.yaml) | `Namespace` | Admin | Creates the `todo` namespace. |
| [`rbac.yaml`](./rbac.yaml) | `ServiceAccount`, `Role`, `ClusterRole`, `RoleBinding`, `ClusterRoleBinding` | Admin | Least-privilege pod ServiceAccounts (`automountServiceAccountToken: false`) + `todo-developer` and `todo-admin` profiles. |
| [`db-secret.yaml`](./db-secret.yaml) | `Secret` | Admin | MySQL root credentials (`password`). |
| [`tls-secret.yaml`](./tls-secret.yaml) | `Secret` (`kubernetes.io/tls`) | Admin | Self-signed SAN-enabled TLS cert for `*.localtest.me`. |
| [`mysql-local-volume.yaml`](./mysql-local-volume.yaml) | `PersistentVolume`, `PersistentVolumeClaim` | Admin | Retained local PV & PVC for MySQL persistence. |
| [`mysql.yaml`](./mysql.yaml) | `Deployment`, `Service` | Dev/Admin | MySQL 8.0 database (`mysql-sa`). |
| [`keycloak.yaml`](./keycloak.yaml) | `Deployment`, `Service` | Dev/Admin | Keycloak Identity Provider (`keycloak-sa`). |
| [`backend.yaml`](./backend.yaml) | `Deployment`, `Service` | Developer | Kotlin / Spring Boot 3 REST API (`todo-backend-sa`), `RollingUpdate` (`maxUnavailable: 0, maxSurge: 1`), Actuator health probes, graceful shutdown. |
| [`frontend.yaml`](./frontend.yaml) | `Deployment`, `Service` | Developer | Angular 17 SPA via Nginx (`todo-frontend-sa`), `RollingUpdate` (`maxUnavailable: 0, maxSurge: 1`), HTTP health probes, preStop drain. |
| [`hpa.yaml`](./hpa.yaml) | `HorizontalPodAutoscaler` | Developer | Autoscaling (`autoscaling/v2`) for `todo-list` and `todo-list-web` (2–4 replicas at 60% CPU utilization). |
| [`pdb.yaml`](./pdb.yaml) | `PodDisruptionBudget` | Admin | Guarantees `minAvailable: 1` for backend and frontend during voluntary disruptions. |
| [`gateway.yaml`](./gateway.yaml) | `GatewayClass`, `Gateway` | Admin | Envoy Gateway `GatewayClass` (`eg`) and `Gateway` (`todo-gateway`) on ports `8080` (HTTP) and `8443` (HTTPS). |
| [`httproutes.yaml`](./httproutes.yaml) | `HTTPRoute` | Developer | Routes for `/api` (native `URLRewrite` + `CORS`), `/` (frontend), and `auth.localtest.me` (Keycloak). |
| [`security-policy.yaml`](./security-policy.yaml) | `SecurityPolicy` | Admin | Envoy Gateway native JWKS JWT validation + `X-User`/`X-User-Email` claim header injection (replaces `jwt-validator-service`). |
| [`scripts/setup-rbac-contexts.ps1`](./scripts/setup-rbac-contexts.ps1) | PowerShell script | Demo | Creates (or cleans up) `todo-developer` and `todo-admin` kubeconfig contexts using short-lived `kubectl create token` credentials. |

---

## Step 1: Install Envoy Gateway Alongside Rancher Desktop Traefik

Rancher Desktop's built-in k3s Traefik already installs the standard **Gateway API CRDs** (`traefik-crd`) and uses host ports `80` and `443`. To install **Envoy Gateway** cleanly alongside Traefik without CRD ownership conflicts:

```powershell
# 1. Install ONLY Envoy Gateway's own CRDs (reuse existing Gateway API CRDs from k3s)
helm template eg-crds oci://docker.io/envoyproxy/gateway-crds-helm --version v1.10.1 `
  --set crds.envoyGateway.enabled=true `
  --set crds.gatewayAPI.enabled=false | kubectl apply --server-side -f -

# 2. Install the Envoy Gateway controller (skip CRDs since they are already installed)
helm upgrade --install eg oci://docker.io/envoyproxy/gateway-helm --version v1.10.1 `
  -n envoy-gateway-system --create-namespace `
  --skip-crds --set crds.enabled=false --wait --timeout 5m
```

Verify Envoy Gateway is running:

```powershell
kubectl get pods -n envoy-gateway-system
```

---

## Step 2: Deploy the Application Stack

```powershell
# 1. Namespace, RBAC & Secrets
kubectl apply -f kubernetes/namespace.yaml
kubectl apply -f kubernetes/rbac.yaml
kubectl apply -f kubernetes/db-secret.yaml
kubectl apply -f kubernetes/tls-secret.yaml

# (Optional) If re-deploying and `todo-mysql-local-volume` shows STATUS=Released, clear its stale claimRef first:
# kubectl patch pv todo-mysql-local-volume -p '{\"spec\":{\"claimRef\":null}}'

# 2. Persistence & Database
kubectl apply -f kubernetes/mysql-local-volume.yaml
kubectl apply -f kubernetes/mysql.yaml
kubectl wait --namespace todo --for=condition=ready pod -l app=mysql-app --timeout=120s

# 3. Identity Provider (Keycloak)
kubectl apply -f kubernetes/keycloak.yaml
kubectl wait --namespace todo --for=condition=ready pod -l app=keycloak-app --timeout=180s

# 4. Application Workloads, HPA & PDB (build images first if not already cached locally)
kubectl apply -f kubernetes/backend.yaml
kubectl apply -f kubernetes/frontend.yaml
kubectl apply -f kubernetes/hpa.yaml
kubectl apply -f kubernetes/pdb.yaml

# 5. Gateway API Infrastructure, Routes & Native JWT SecurityPolicy
kubectl apply -f kubernetes/gateway.yaml
kubectl apply -f kubernetes/httproutes.yaml
kubectl apply -f kubernetes/security-policy.yaml

# Wait for Envoy Gateway to program the data plane
kubectl wait --namespace todo --for=condition=Programmed gateway/todo-gateway --timeout=120s
```

---

## How Gateway API Works Here (Learning Walkthrough)

1. **`GatewayClass` (`eg`)** — Cluster-scoped pointer telling Kubernetes that Envoy Gateway reconciles `Gateway` resources specifying `gatewayClassName: eg`.
2. **`Gateway` (`todo-gateway`)** — Admin-owned infrastructure definition:
   - Exposes `http` on port `8080` and `https` on port `8443` (avoiding port `80`/`443` conflicts with Traefik).
   - Terminates TLS using `todo-tls-secret` (`*.localtest.me`).
   - Restricts route attachment to the same namespace (`allowedRoutes.namespaces.from: Same`).
   - Envoy Gateway automatically provisions an Envoy Proxy Deployment and `LoadBalancer` Service in `envoy-gateway-system`.
3. **`HTTPRoute`s (`todo-api-route`, `todo-frontend-route`, `keycloak-route`)** — Developer-owned routing:
   - Longest path-prefix precedence (`/api` over `/`) is guaranteed by the Gateway API spec (no manual priority numbers needed).
   - Uses standard Gateway API **Extended** filters:
     - `CORS`: responds directly to preflight `OPTIONS` requests with `Access-Control-Allow-*` headers before JWT authentication runs.
     - `URLRewrite` (`ReplacePrefixMatch: /`): strips `/api` so `/api/todo` reaches the backend as `/todo`.
4. **`SecurityPolicy` (`todo-api-jwt-policy`)** — Gateway API **Policy Attachment** pattern:
   - Attaches externally via `targetRefs` to `HTTPRoute/todo-api-route`.
   - Envoy fetches and caches Keycloak's JWKS keys directly from `keycloak-svc:80` (`/realms/myrealm/protocol/openid-connect/certs`), validates RS256 signatures, expiry, and `aud: account`, and injects `X-User` and `X-User-Email` headers upstream.
   - Because `SecurityPolicy` is a separate resource owned by `todo-admin`, developers can update routes without being able to disable or weaken JWT authentication.

---

## Autoscaling (HPA) & Zero-Downtime Rolling Updates

Both stateless tiers (`todo-list` backend and `todo-list-web` frontend) run with:
- **HPA (`autoscaling/v2`)**: Maintains `2–4` replicas targeting `60%` average CPU utilization (`resources.requests.cpu`).
- **Zero-Downtime `RollingUpdate`**: `maxUnavailable: 0, maxSurge: 1` combined with `startupProbe`, `readinessProbe`, `livenessProbe`, `preStop` sleep (`5s`), and Spring Boot `server.shutdown: graceful`.
- **PodDisruptionBudget (`policy/v1`)**: Keeps `minAvailable: 1` during voluntary node drains.

Watch HPA and trigger a live zero-downtime rolling update:

```powershell
# Inspect HPA status and live pod metrics
kubectl get hpa,pdb -n todo
kubectl top pods -n todo

# Trigger a live zero-downtime rolling update
kubectl rollout restart deployment/todo-list -n todo
kubectl rollout status deployment/todo-list -n todo
```

---

## Testing RBAC Profiles (`todo-developer` vs. `todo-admin`)

### Permission Matrix

| Action / Resource | `todo-developer` | `todo-admin` |
|---|:---:|:---:|
| `Deployments`, `Services`, `ConfigMaps`, `HPA` (`todo`) | Full CRUD | Full CRUD |
| `Pods`, `pods/log`, `pods/portforward`, `Events` (`todo`) | Debug + Restart | Full |
| `HTTPRoute` (`todo`) | Full CRUD | Full CRUD |
| `Gateway`, `SecurityPolicy`, `PVC`, `PDB` (`todo`) & `GatewayClass` | **Read-only** | Full CRUD |
| `Secret` (`db-secret`, `todo-tls-secret`) | **DENIED** | Full CRUD |
| `Role`, `RoleBinding`, `ServiceAccount` (`todo`) | **DENIED** | Full CRUD |
| Other namespaces (`kube-system`, `envoy-gateway-system`, etc.) | **DENIED** | **DENIED** |

### Option A: Demo `kubeconfig` Contexts (Short-Lived Tokens)

```powershell
# Create `todo-developer` and `todo-admin` contexts (active context stays unchanged)
.\kubernetes\scripts\setup-rbac-contexts.ps1

# Developer: allowed
kubectl --context=todo-developer get pods,deployments,httproutes
kubectl --context=todo-developer get gateway,securitypolicy

# Developer: denied (Forbidden)
kubectl --context=todo-developer get secrets
kubectl --context=todo-developer delete securitypolicy todo-api-jwt-policy --dry-run=server
kubectl --context=todo-developer delete gateway todo-gateway --dry-run=server

# Admin: allowed in `todo`, denied outside `todo`
kubectl --context=todo-admin get secrets,gateway,securitypolicy
kubectl --context=todo-admin get pods -n kube-system

# Remove demo contexts when finished
.\kubernetes\scripts\setup-rbac-contexts.ps1 -Cleanup
```

### Option B: Kubernetes Impersonation (Group-Based, Matches Production OIDC)

```powershell
kubectl --as=alice --as-group=todo-developers auth can-i get secrets -n todo          # no
kubectl --as=alice --as-group=todo-developers auth can-i update httproutes -n todo   # yes
kubectl --as=bob   --as-group=todo-admins     auth can-i get secrets -n todo          # yes
```

---

## Undeploying the Application

```powershell
# Remove demo kubeconfig contexts (if created)
.\kubernetes\scripts\setup-rbac-contexts.ps1 -Cleanup

# Delete application namespace and cluster-scoped RBAC/GatewayClass
kubectl delete namespace todo
kubectl delete -f kubernetes/rbac.yaml --ignore-not-found
kubectl delete gatewayclass eg --ignore-not-found
```

> **Note:** `todo-mysql-local-volume` has `persistentVolumeReclaimPolicy: Retain`, so your MySQL & Keycloak data on disk is preserved after deleting the `todo` namespace. To uninstall Envoy Gateway completely, run `helm uninstall eg -n envoy-gateway-system` and delete the `envoy-gateway-system` namespace.
