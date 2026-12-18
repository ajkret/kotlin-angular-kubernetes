# Kubernetes Full-Stack Architecture: Angular, Kotlin, Gateway API, Envoy Gateway & RBAC

This repository is a modern full-stack Kubernetes reference architecture (optimized for **Rancher Desktop / k3s**). It showcases migrating from legacy Kubernetes `Ingress` + Traefik `IngressRoute` + custom ForwardAuth middleware to the **Kubernetes Gateway API (`v1`)**, **Envoy Gateway** native JWKS JWT authentication (`SecurityPolicy`), and least-privilege **Kubernetes RBAC** (`todo-developer` vs. `todo-admin` profiles plus hardened workload `ServiceAccount`s).

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph Client
        Browser["Web Browser (Angular SPA)"]
    end

    subgraph Kubernetes["Kubernetes Cluster (Rancher Desktop / k3s)"]
        subgraph GatewayLayer["Kubernetes Gateway API (Envoy Gateway v1.10+)"]
            GW["Gateway: todo-gateway (ns: todo)
            HTTP :8080 | HTTPS :8443 (TLS Terminate)"]
            Routes["HTTPRoutes:
            - todo-api-route (/api -> URLRewrite + CORS)
            - todo-frontend-route (/)
            - keycloak-route (auth.localtest.me)"]
            SecPol["SecurityPolicy: todo-api-jwt-policy
            Native RS256 JWKS Validation
            Claims -> X-User, X-User-Email"]
        end

        subgraph IAM["Identity & Access Management"]
            Keycloak["Keycloak
            Realm: myrealm | Client: todo"]
        end

        subgraph AppServices["Application Workloads (Dedicated ServiceAccounts, automount: false)"]
            Backend["Backend API
            (Kotlin / Spring Boot 3)"]
            Frontend["Frontend Web Server
            (Angular 17 / Nginx)"]
        end

        subgraph Database["Persistence"]
            MySQL["MySQL 8.0
            (Retained Local Volume)"]
        end
    end

    Browser -->|"1. User Authentication (Resource Owner Password)"| GW
    GW -->|"keycloak-route (auth.localtest.me)"| Keycloak
    Keycloak -->|"JWT Access Token (RS256)"| Browser

    Browser -->|"2. API Requests (/api/todo with Bearer Token)"| GW
    GW -->|"Matches /api"| Routes
    Routes -.->|"Policy Attachment"| SecPol
    SecPol -->|"Fetch & Cache JWKS (/certs)"| Keycloak
    SecPol -->|"401/403 on invalid JWT, or inject X-User"| Backend

    Backend -->|"JPA / Hibernate Queries"| MySQL
    Browser -->|"3. Static Assets (todo.localtest.me)"| Routes
    Routes -->|"/"| Frontend
```

---

## Key Highlights & Design Patterns

### 1. Kubernetes Gateway API + Envoy Gateway (Replacing Legacy `Ingress`)
Instead of vendor-specific `Ingress` annotations, Traefik `IngressRoute`, and a separate Python `jwt-validator-service` pod:
- **`GatewayClass` (`eg`) & `Gateway` (`todo-gateway`)**: Define the infrastructure entry points (`HTTP :8080`, `HTTPS :8443` with TLS termination via `todo-tls-secret`), running cleanly alongside Rancher Desktop's built-in Traefik (`:80` / `:443`).
- **`HTTPRoute`s**: Portable, per-service routing with built-in path precedence (`/api` over `/`) and standard Gateway API Extended filters:
  - **`URLRewrite`** (`ReplacePrefixMatch: /`) replaces the old Traefik `strip-api-prefix` middleware.
  - **`CORS`** natively handles browser preflight `OPTIONS` requests before authentication runs.
- **Native JWT Validation via `SecurityPolicy`**: Envoy Proxy fetches Keycloak's JWKS keys directly (`http://keycloak-svc.todo.svc.cluster.local/realms/myrealm/protocol/openid-connect/certs`), verifies the RS256 signature, expiry, and audience (`account`), rejects invalid/missing tokens at the edge (`401`/`403`), and injects `X-User` (`preferred_username`) and `X-User-Email` (`email`) upstream. The custom Python `jwt-validator-service` pod is no longer needed in Kubernetes!

### 2. Kubernetes RBAC: Developer vs. Admin Profiles + Pod Least Privilege
Gateway API's role-oriented resource split pairs naturally with RBAC in [`kubernetes/rbac.yaml`](./kubernetes/rbac.yaml):
- **`todo-developer`**: Can deploy/restart app workloads, view logs, port-forward, and manage `HTTPRoute`s in `todo`. Has **read-only** access to `Gateway`, `GatewayClass`, `SecurityPolicy`, and `PVC`. **Denied** access to `Secret`s (`db-secret`, `todo-tls-secret`), write access to `Gateway`/`SecurityPolicy`, RBAC resources (`Role`/`RoleBinding`), and all other namespaces.
- **`todo-admin`**: Full control over `todo` (including `Secret`s, `Gateway`, `SecurityPolicy`, RBAC, and storage) plus cluster-level `GatewayClass` and `PersistentVolume` management—while still scoped out of unrelated namespaces like `kube-system` and `envoy-gateway-system`.
- **Workload Identity**: Every Deployment uses a dedicated `ServiceAccount` (`todo-backend-sa`, `todo-frontend-sa`, `keycloak-sa`, `mysql-sa`) with `automountServiceAccountToken: false`.

### 3. Local DNS with `*.localtest.me`
Any subdomain of `localtest.me` (`todo.localtest.me`, `auth.localtest.me`) resolves to `127.0.0.1` via public DNS. If your router or ISP enforces **DNS rebinding protection** (blocking public DNS records that point to `127.0.0.1`), add these two lines to your `hosts` file (`C:\Windows\System32\drivers\etc\hosts` on Windows or `/etc/hosts` on Linux/macOS):

```
127.0.0.1 todo.localtest.me
127.0.0.1 auth.localtest.me
```

---

## Repository Structure

```
kotlin-angular-kubernetes/
├── backend/                  # Kotlin & Spring Boot 3 REST API
│   ├── src/                  # Controllers, Entities, Repositories, Services
│   ├── build.gradle.kts      # Gradle build configuration
│   └── Dockerfile            # Container build for backend
│
├── todo-list-app/            # Angular 17 Single Page Application
│   ├── src/app/              # Components (Tasks, Auth, Header), Services, Interceptors
│   ├── Dockerfile            # Multi-stage Docker build (Node.js -> Nginx)
│   └── nginx.conf            # Nginx SPA fallback configuration
│
├── jwt-validator-service/    # [Legacy] Former Python ForwardAuth service (replaced by Envoy SecurityPolicy)
│
└── kubernetes/               # Modern Kubernetes Gateway API & RBAC manifests
    ├── namespace.yaml        # `todo` namespace
    ├── rbac.yaml             # Workload ServiceAccounts + todo-developer & todo-admin RBAC
    ├── gateway.yaml          # GatewayClass (`eg`) & Gateway (`todo-gateway` on :8080 / :8443)
    ├── httproutes.yaml       # HTTPRoutes (URLRewrite, CORS, frontend, Keycloak)
    ├── security-policy.yaml  # Envoy Gateway native JWKS JWT SecurityPolicy
    ├── db-secret.yaml        # Database credentials
    ├── tls-secret.yaml       # Self-signed SAN TLS certificate for *.localtest.me
    ├── mysql-local-volume.yaml # PV & PVC definitions
    ├── mysql.yaml            # MySQL Deployment & Service
    ├── keycloak.yaml         # Keycloak Deployment & Service
    ├── backend.yaml          # Kotlin Spring Boot Deployment (RollingUpdate + Actuator probes) & Service
    ├── frontend.yaml         # Angular Nginx Deployment (RollingUpdate + probes) & Service
    ├── hpa.yaml              # HorizontalPodAutoscalers (2-4 replicas for backend & frontend)
    ├── pdb.yaml              # PodDisruptionBudgets (minAvailable: 1)
    └── scripts/
        └── setup-rbac-contexts.ps1 # Helper to create demo kubeconfig contexts
```

---

## Prerequisites

- [Rancher Desktop](https://rancherdesktop.io/) (Kubernetes enabled, Container Engine: `dockerd (moby)`).
- [kubectl](https://kubernetes.io/docs/tasks/tools/) and [Helm](https://helm.sh/) v3/v4.
- [Node.js](https://nodejs.org/) (v18+/v20+), [Java JDK 21](https://adoptium.net/), and Docker CLI (configured by Rancher Desktop).

---

## Step-by-Step Deployment Guide

See [`kubernetes/README.md`](./kubernetes/README.md) for the complete deployment walkthrough, including:
1. Installing **Envoy Gateway** alongside Rancher Desktop's built-in Traefik (without Gateway API CRD conflicts).
2. Applying Namespace, RBAC, Secrets, MySQL (or reclaiming a retained PV), Keycloak, Backend, and Frontend.
3. Applying `gateway.yaml`, `httproutes.yaml`, and `security-policy.yaml`.
4. Testing HTTP/HTTPS routing, CORS preflight, native JWT validation, and live `todo-developer` vs. `todo-admin` RBAC contexts.

### Quick Access URLs (Once Deployed)

| Service | HTTP URL | HTTPS URL |
|---|---|---|
| **Todo Web App** | `http://todo.localtest.me:8080` | `https://todo.localtest.me:8443` |
| **Protected API** | `http://todo.localtest.me:8080/api/todo` | `https://todo.localtest.me:8443/api/todo` |
| **Keycloak Console** | `http://auth.localtest.me:8080` | `https://auth.localtest.me:8443` |

### Quick Verification (CLI)

```powershell
# 1. Protected API without token -> 401 Unauthorized (enforced natively by Envoy)
curl.exe -i "http://todo.localtest.me:8080/api/todo?username=ajkret"

# 2. Obtain JWT from Keycloak
$token = (curl.exe -s -X POST "http://auth.localtest.me:8080/realms/myrealm/protocol/openid-connect/token" `
  -H "Content-Type: application/x-www-form-urlencoded" `
  -d "grant_type=password" -d "client_id=todo" -d "username=ajkret" -d "password=password123" | ConvertFrom-Json).access_token

# 3. Call API with valid JWT -> 200 OK
curl.exe -i "http://todo.localtest.me:8080/api/todo?username=ajkret" -H "Authorization: Bearer $token"

# 4. Create demo RBAC kubeconfig contexts and test Developer vs Admin permissions
.\kubernetes\scripts\setup-rbac-contexts.ps1
kubectl --context=todo-developer get pods,httproutes,gateway,securitypolicy   # Allowed
kubectl --context=todo-developer get secrets                                 # Forbidden!
kubectl --context=todo-admin get secrets,gateway,securitypolicy              # Allowed
```

---

## Local Development Mode

You can still run individual services outside Kubernetes for local development:

```bash
# Frontend (http://localhost:4200/)
cd todo-list-app && npm install && npm start

# Backend (http://localhost:8080/)
cd backend && ./gradlew bootRun
```
