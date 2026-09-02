# Kubernetes Full-Stack Architecture: Angular, Kotlin, and Traefik OAuth Validation

This repository is a complete reference architecture showcasing a modern full-stack application running on Kubernetes (optimized for **Rancher Desktop**). It demonstrates how to leverage **Kubernetes Ingress as an API Gateway** using **Traefik**, with authentication enforced at the cluster edge through a dedicated **ForwardAuth JWT validation service** and **Keycloak** identity provider.

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph Client
        Browser["Web Browser (Angular SPA)"]
    end

    subgraph Kubernetes["Kubernetes Cluster (Rancher Desktop / k3s)"]
        subgraph Traefik["Traefik Ingress Controller"]
            IngressRoute["IngressRoute (*.localdev.me)"]
            Middlewares["Middlewares:
            - strip-api-prefix (/api)
            - cors-policy
            - jwt-validator (ForwardAuth)"]
        end

        subgraph EdgeAuth["Edge Authentication Layer"]
            JWTService["jwt-validator-service
            (Python/Flask + Waitress)"]
        end

        subgraph IAM["Identity & Access Management"]
            Keycloak["Keycloak (v24+)
            Realm: myrealm | Client: todo"]
        end

        subgraph AppServices["Application Workloads"]
            Backend["Backend API
            (Kotlin / Spring Boot 3)"]
            Frontend["Frontend Web Server
            (Angular 17 / Nginx)"]
        end

        subgraph Database["Persistence"]
            MySQL["MySQL 8.0
            (Stateful Data Volume)"]
        end
    end

    Browser -->|"1. User Authentication (Resource Owner Password)"| IngressRoute
    IngressRoute -->|"Route /realms/*"| Keycloak
    Keycloak -->|"JWT Access Token (RS256)"| Browser

    Browser -->|"2. API Requests (/api/todo with Bearer Token)"| IngressRoute
    IngressRoute -->|"ForwardAuth Check"| Middlewares
    Middlewares -->|"Inspect Authorization Header"| JWTService
    JWTService -->|"Fetch JWKS Public Keys (/certs)"| Keycloak
    JWTService -->|"200 OK + X-User header (or 401 Unauthorized)"| Middlewares

    Middlewares -->|"3. Authorized Request (Stripped /api)"| Backend
    Backend -->|"JPA / Hibernate Queries"| MySQL
    Browser -->|"4. Static Assets"| Frontend
```

---

## Key Highlights & Design Patterns

### 1. Ingress-Level Token Validation (Traefik ForwardAuth)
Rather than delegating JWT validation and cryptographic signature verification to individual microservice backends, token validation is centralized at the **Traefik Ingress Layer**:
- **Traefik ForwardAuth Middleware** intercepts all incoming requests destined for `/api/*`.
- The request headers (including `Authorization: Bearer <token>`) are forwarded to the lightweight `jwt-validator-service`.
- The validator validates the token's RS256 signature against Keycloak's public JWKS endpoint, validates token claims (expiry, audience), and responds with `HTTP 200 OK`.
- Upon successful validation, the validator injects an `X-User` header containing the validated username into the request stream.
- Unauthorized or expired tokens are rejected immediately with `HTTP 401 Unauthorized` at the gateway, shielding backend services from unauthorized traffic.

### 2. Zero-Config Local DNS with `*.localdev.me`
The project uses the `localdev.me` wildcard domain. Any subdomain (e.g., `traefik.todo.localdev.me`, `traefik.auth.localdev.me`) automatically resolves to `127.0.0.1` via public DNS. **No manual modification of `/etc/hosts` or `C:\Windows\System32\drivers\etc\hosts` is needed!**

### 3. Rancher Desktop Integration
- Uses **Rancher Desktop** with the **Moby (Docker)** runtime.
- Leverages Rancher Desktop's built-in **Traefik Ingress Controller** (no need to manually install an ingress controller).
- Free and open-source, ideal for enterprise and local development.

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
├── jwt-validator-service/    # Traefik ForwardAuth validation middleware
│   ├── app.py                # Python Flask + Waitress JWT JWKS validator
│   ├── requirements.txt      # Python dependencies (PyJWT, cryptography, etc.)
│   └── Dockerfile            # Lightweight Python 3.12 container
│
└── kubernetes/               # Kubernetes resource manifests
    ├── traefik-ingress.yaml  # IngressRoute, Middlewares (ForwardAuth, CORS, StripPrefix)
    ├── jwt-validate.yaml     # Validator Deployment & Service
    ├── keycloak.yaml         # Keycloak Deployment & Service
    ├── backend.yaml          # Kotlin Spring Boot Deployment & Service
    ├── frontend.yaml         # Angular Nginx Deployment & Service
    ├── mysql.yaml            # MySQL Deployment & Service
    ├── mysql-local-volume.yaml # PV & PVC definitions
    ├── db-secret.yaml        # Database credentials
    └── tls-secret.yaml       # Ingress TLS certificates
```

---

## Prerequisites

Before getting started, make sure you have installed:
- [Rancher Desktop](https://rancherdesktop.io/) (Recommended settings: Kubernetes enabled, Container Engine: `dockerd (moby)`, Traefik enabled).
- [kubectl](https://kubernetes.io/docs/tasks/tools/) configured to target your local cluster (`kubectl config current-context`).
- [Node.js](https://nodejs.org/) (v18+ or v20+) and `npm` for the frontend.
- [Java JDK 17+](https://adoptium.net/) for the backend.
- [Docker CLI](https://docs.docker.com/) (configured by Rancher Desktop).

---

## Step-by-Step Deployment Guide

### Step 1: Create Namespace and Secrets

Create the `todo` namespace and configure required secrets:

```bash
# Create namespace
kubectl create namespace todo

# Apply database credentials secret
kubectl apply -f kubernetes/db-secret.yaml

# Apply TLS certificate secret for HTTPS
kubectl apply -f kubernetes/tls-secret.yaml
```

### Step 2: Deploy Persistence and Keycloak

```bash
# Deploy MySQL storage and database
kubectl apply -f kubernetes/mysql-local-volume.yaml
kubectl apply -f kubernetes/mysql.yaml

# Wait for MySQL to become ready
kubectl wait --namespace todo --for=condition=ready pod -l app=mysql-server --timeout=120s

# Deploy Keycloak Identity Provider
kubectl apply -f kubernetes/keycloak.yaml

# Wait for Keycloak to initialize
kubectl wait --namespace todo --for=condition=ready pod -l app=keycloak-app --timeout=180s
```

### Step 3: Configure Keycloak Realm and Client

1. Open your browser and navigate to the Keycloak admin console:
   **http://traefik.auth.localdev.me** (or via port-forward: `kubectl port-forward -n todo svc/keycloak-svc 8080:80`).
2. Log in with admin credentials (from `kubernetes/keycloak.yaml`):
   - **Username**: `root`
   - **Password**: `PASSWORD`
3. Create a Realm named **`myrealm`**.
4. In `myrealm`, create an OpenID Connect Client:
   - **Client ID**: `todo`
   - **Client Authentication**: `Off` (Public Client)
   - **Standard Flow**: `Enabled`
   - **Direct Access Grants (Password)**: `Enabled`
   - **Valid Redirect URIs**: `*` or `http://traefik.todo.localdev.me/*`
   - **Web Origins**: `*`
5. Create a user for testing:
   - **Username**: `ajkret` (or your preferred username)
   - Set password under **Credentials** (e.g. `password123`, uncheck *Temporary*).
   - Set user email and name (e.g., `Adriano Kretschmer`, `ajkret@gmail.com`).

### Step 4: Build and Deploy Application Components

Build the Docker images locally using Rancher Desktop's Docker daemon:

```bash
# 1. Build Token Validator Service
cd jwt-validator-service
docker build -t kretz71/jwt-validator-service:latest .
cd ..

# 2. Build Kotlin Backend
cd backend
./gradlew bootJar
docker build -t kretz71/todo-backend:latest .
cd ..

# 3. Build Angular Frontend
cd todo-list-app
docker build -t kretz71/todo-frontend:latest .
cd ..
```

Apply the application manifests:

```bash
# Deploy Token Validator Service
kubectl apply -f kubernetes/jwt-validate.yaml

# Deploy Backend API
kubectl apply -f kubernetes/backend.yaml

# Deploy Frontend Web App
kubectl apply -f kubernetes/frontend.yaml
```

### Step 5: Configure Traefik Ingress and ForwardAuth Middlewares

Apply the Traefik IngressRoute and custom middlewares:

```bash
kubectl apply -f kubernetes/traefik-ingress.yaml
```

Verify all pods are running in the `todo` namespace:

```bash
kubectl get pods -n todo
```

You should see pods for:
- `mysql-server-...`
- `keycloak-...`
- `jwt-validate-...`
- `todo-list-...` (Backend)
- `todo-list-web-...` (Frontend)

---

## Testing and Verification

### 1. Web Application Flow
1. Open your browser and navigate to:
   **http://traefik.todo.localdev.me**
2. You will be redirected to `/auth`. Sign in using your Keycloak credentials (`ajkret` / `password123`).
3. Upon successful authentication, your token is parsed, your user profile is registered with the backend, and you are redirected to the `/todo` dashboard.
4. Add new tasks with due dates, view tasks, and mark them completed.

### 2. Validating Traefik ForwardAuth at the CLI

Test accessing the protected backend endpoint without a token (should return `401 Unauthorized` directly from Traefik):

```bash
curl -i http://traefik.todo.localdev.me/api/todo?username=ajkret
# HTTP/1.1 401 Unauthorized
```

Obtain a token from Keycloak:

```bash
TOKEN=$(curl -s -X POST "http://traefik.auth.localdev.me/realms/myrealm/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=password" \
  -d "client_id=todo" \
  -d "username=ajkret" \
  -d "password=password123" | jq -r .access_token)
```

Access the protected endpoint with the token:

```bash
curl -i http://traefik.todo.localdev.me/api/todo?username=ajkret \
  -H "Authorization: Bearer $TOKEN"
# HTTP/1.1 200 OK
```

---

## Local Development Mode

You can run individual services outside Kubernetes for local development:

### Running Frontend Locally
```bash
cd todo-list-app
npm install
npm start
# Available at http://localhost:4200/
```

### Running Backend Locally
```bash
cd backend
./gradlew bootRun
# REST API available at http://localhost:8080/
```

### Running Token Validator Locally
```bash
cd jwt-validator-service
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate
pip install -r requirements.txt
python app.py
# Server listening on http://localhost:5000/
```

---

## Security Architecture Details

1. **Defense in Depth at Ingress**:
   - Ingress acts as the single entry point and policy enforcement point.
   - Traffic never reaches backend business logic unless the JWT signature matches Keycloak's cryptographic public key.
2. **Stateless Scalability**:
   - The validation service caches public keys using Keycloak's JWKS endpoint (`/certs`), minimizing roundtrips to Keycloak to only when key rotation occurs (`kid` mismatch).
3. **CORS and Path Stripping**:
   - CORS middleware handles preflight `OPTIONS` requests uniformly.
   - `strip-api-prefix` ensures clean separation between the external routing convention (`/api/*`) and internal service path mappings.
