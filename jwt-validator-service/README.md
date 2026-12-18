# Traefik ForwardAuth JWT Validation Service

Notice: this is a simple demonstration service and not intended for production use. It is *discontinued* and has been replaced by the [Kubernetes API Gateway](https://kubernetes.io/docs/concepts/services-networking/gateway/).


This microservice acts as an authentication gatekeeper for Traefik Ingress. It implements a token verification endpoint designed specifically to work with Traefik's **ForwardAuth** middleware, offloading cryptographic JWT signature verification and authorization checks from backend microservices to the cluster ingress edge.

---

## 🔍 How Traefik ForwardAuth Works

```mermaid
sequenceDiagram
    autonumber
    actor Client as User / Browser
    participant Traefik as Traefik Ingress
    participant Validator as jwt-validator-service
    participant Keycloak as Keycloak JWKS
    participant Backend as Backend API

    Client->>Traefik: Request (GET /api/todo) with Bearer JWT
    Traefik->>Validator: ForwardAuth Check (POST /validate) with headers
    Note over Validator: Extract token & read 'kid' from header
    Validator->>Keycloak: Fetch Public Keys (/certs) if not cached
    Keycloak-->>Validator: Return JWKS (RSA Public Key)
    Note over Validator: Verify RS256 signature, exp, audience
    alt Token Valid
        Validator-->>Traefik: 200 OK + Header (X-User: <username>)
        Traefik->>Backend: Forward original request + injected X-User header
        Backend-->>Traefik: 200 OK Response
        Traefik-->>Client: 200 OK Response
    else Token Invalid or Expired
        Validator-->>Traefik: 401 Unauthorized
        Traefik-->>Client: 401 Unauthorized (Backend never called!)
    end
```

---

## ⚙️ Architecture & Features

1. **Cryptographic Signature Verification**:
   - Validates JSON Web Tokens signed using the **RS256** (RSA Signature with SHA-256) asymmetric algorithm.
   - Extracts the `kid` (Key ID) from the unverified JWT header.
   - Dynamically pulls public keys in JWK format from Keycloak's standard OpenID Connect certs endpoint:
     `http://keycloak-svc/realms/myrealm/protocol/openid-connect/certs`
   - Converts the JWK into an RSA public key using `cryptography`.

2. **JWKS Key Caching**:
   - Caches public keys in memory keyed by `kid`. Keycloak only needs to be queried on cold start or when key rotation occurs, keeping ForwardAuth validation sub-millisecond fast.

3. **Identity Injection (`X-User`)**:
   - Upon successful verification, extracts `preferred_username` from the JWT claims and attaches it to the response header `X-User`.
   - Traefik intercepts this response header and injects it into the forwarded request arriving at the backend.

4. **Production WSGI Server**:
   - Uses **Waitress**, a production-grade pure-Python WSGI server suitable for containerized deployment.

---

## 📦 Dependencies

The service uses standard Python security and networking libraries:
- **`Flask`** (v3.0+): Lightweight HTTP routing and request processing.
- **`PyJWT`** (v2.8+): JWT decoding, header extraction, and claim validation.
- **`cryptography`** (v42.0+): Low-level cryptographic primitives and RSA key handling from JWK.
- **`requests`** (v2.31+): HTTP client for fetching Keycloak JWKS certificates.
- **`waitress`** (v3.0+): Production WSGI application server.

Install via `requirements.txt`:
```bash
pip install -r requirements.txt
```

---

## 🛠 Traefik Middleware Definition

In Kubernetes, Traefik uses a custom `Middleware` CRD to attach this validation service:

```yaml
apiVersion: traefik.containo.us/v1alpha1
kind: Middleware
metadata:
  name: jwt-validator
  namespace: todo
spec:
  forwardAuth:
    address: http://jwt-validate-svc.todo.svc.cluster.local/validate
    trustForwardHeader: true
    authResponseHeadersRegex: ^X-
```

- **`address`**: Cluster DNS address pointing to the `jwt-validate-svc` Kubernetes service on port 80 (mapped to container port 5000).
- **`trustForwardHeader`**: Forwards original client IP and protocol headers.
- **`authResponseHeadersRegex: ^X-`**: Instructs Traefik to forward all headers starting with `X-` (such as `X-User`) returned by the validator to the upstream backend.

---

## 🚀 Running Locally

### 1. Local Environment Setup

```bash
# Create virtual environment
python -m venv venv

# Activate (Windows PowerShell)
.\venv\Scripts\Activate.ps1

# Activate (Linux / macOS)
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure Keycloak URL (if testing against local Keycloak)
export KEYCLOAK_CERTS_URL="http://traefik.auth.localdev.me/realms/myrealm/protocol/openid-connect/certs"

# Run service
python app.py
```

The service will start listening on `http://0.0.0.0:5000`.

### 2. Manual Testing with curl

```bash
# Test without token (Expect 401)
curl -i http://localhost:5000/validate

# Test with token
curl -i http://localhost:5000/validate \
  -H "Authorization: Bearer <YOUR_JWT_TOKEN>"
```

---

## 🐳 Docker Container Build

Build and tag the container:

```bash
docker build -t kretz71/jwt-validator-service:latest .
```

Run container standalone:

```bash
docker run -p 5000:5000 \
  -e KEYCLOAK_CERTS_URL="http://host.docker.internal/realms/myrealm/protocol/openid-connect/certs" \
  kretz71/jwt-validator-service:latest
```
