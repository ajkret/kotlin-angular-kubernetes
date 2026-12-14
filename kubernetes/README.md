# Kubernetes Manifests & Deployment Reference

This directory contains all Kubernetes resource definitions required to deploy the complete stack on a local Kubernetes cluster such as **Rancher Desktop** (k3s with Traefik).

---

## 📄 Manifest Files Overview

| Manifest File | Kind(s) | Description |
|---|---|---|
| [`db-secret.yaml`](./db-secret.yaml) | `Secret` | Contains base64-encoded MySQL root credentials (`password`). |
| [`tls-secret.yaml`](./tls-secret.yaml) | `Secret` (TLS) | Local self-signed SSL/TLS certificate and key for HTTPS on `*.localdev.me`. |
| [`mysql-local-volume.yaml`](./mysql-local-volume.yaml) | `PersistentVolume`, `PersistentVolumeClaim` | Local hostPath volume and PVC for MySQL persistence. |
| [`mysql.yaml`](./mysql.yaml) | `Deployment`, `Service` | MySQL 8.0 server with init script and ClusterIP service on port 3306. |
| [`keycloak.yaml`](./keycloak.yaml) | `Deployment`, `Service` | Keycloak Identity Provider configured with MySQL backend in dev mode. |
| [`jwt-validate.yaml`](./jwt-validate.yaml) | `Deployment`, `Service` | Python Flask + Waitress ForwardAuth token verification service. |
| [`backend.yaml`](./backend.yaml) | `Deployment`, `Service` | Kotlin / Spring Boot 3 REST API backend service (`todo-list`). |
| [`frontend.yaml`](./frontend.yaml) | `Deployment`, `Service` | Angular 17 SPA served via Nginx (`todo-list-web`). |
| [`traefik-ingress.yaml`](./traefik-ingress.yaml) | `Middleware`, `IngressRoute`, `Ingress` | Traefik ForwardAuth, CORS, Prefix Stripping, and routing rules. |

---

## 🚦 Recommended Deployment Sequence

To avoid race conditions and service startup dependencies, apply resources in this order:

```bash
# 1. Create the target namespace
kubectl create namespace todo

# 2. Apply Secrets (Credentials & TLS)
kubectl apply -f db-secret.yaml
kubectl apply -f tls-secret.yaml

# 3. Provision Database Storage & Service
kubectl apply -f mysql-local-volume.yaml
kubectl apply -f mysql.yaml

# Wait for MySQL to be ready
kubectl wait --namespace todo --for=condition=ready pod -l app=mysql-server --timeout=120s

# 4. Deploy Keycloak
kubectl apply -f keycloak.yaml

# Wait for Keycloak pod ready
kubectl wait --namespace todo --for=condition=ready pod -l app=keycloak-app --timeout=180s

# 5. Deploy Workloads (Token Validator, Backend, Frontend)
kubectl apply -f jwt-validate.yaml
kubectl apply -f backend.yaml
kubectl apply -f frontend.yaml

# 6. Apply Ingress & Traefik Middlewares
kubectl apply -f traefik-ingress.yaml
```

## Undeploying the Application

The application resources are all in the `todo` namespace. Confirm that `kubectl` is pointed at the intended cluster, then delete the namespace:

```bash
kubectl config current-context
kubectl delete namespace todo
```

Deleting the namespace removes the application's deployments, services, secrets, and ingress resources. It does not remove cluster-wide resources such as Traefik.

The MySQL PersistentVolume (`todo-mysql-local-volume`) is cluster-scoped and has a `Retain` reclaim policy. It remains after the namespace is deleted, and the database files are preserved. The PV will typically show as `Released` because its claim was deleted; deleting the PV object alone does not erase the local database files.

Check the namespace and retained volume after deletion:

```bash
kubectl get namespace todo
kubectl get pv todo-mysql-local-volume
```

---

## 🌐 Network Routing & Middlewares

Traefik custom resource definitions (**CRDs**) are used to configure the ingress pipeline:

### 1. Middlewares (`traefik.containo.us/v1alpha1`)
- **`strip-api-prefix`**: Strips `/api` prefix from requests so `/api/todo` arrives at backend as `/todo`.
- **`cors-policy`**: Injects Access-Control-Allow-* headers for browser cross-origin requests.
- **`jwt-validator`**: Traefik ForwardAuth middleware targeting `http://jwt-validate-svc.todo.svc.cluster.local/validate`. Passes `X-User` header to backend.

### 2. IngressRoute (`traefik.containo.us/v1alpha1`)
Routes traffic matching:
```
Host(`traefik.todo.localdev.me`) && PathPrefix(`/api`)
```
Through middlewares `[strip-api-prefix, cors-policy, jwt-validator]` directly to `todo-list-svc:80`.

### 3. Ingress (`networking.k8s.io/v1`)
Routes:
- `traefik.auth.localdev.me` -> `keycloak-svc:80`
- TLS termination with `todo-tls-secret` for both domains.
