import logging
import os
import requests
import jwt
from flask import Flask, Response, request

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("jwt-validator")

app = Flask(__name__)

# Check in http://traefik.auth.localdev.me/realms/myrealm/.well-known/openid-configuration
KEYCLOAK_URL = os.getenv(
    "KEYCLOAK_CERTS_URL",
    "http://keycloak-svc/realms/myrealm/protocol/openid-connect/certs"
)
PUBLIC_KEYS = {}

def get_public_key(kid):
    """Fetch and cache the public key from Keycloak's JWKS endpoint."""
    if kid in PUBLIC_KEYS:
        return PUBLIC_KEYS[kid]

    try:
        jwks_response = requests.get(KEYCLOAK_URL, timeout=5)
        jwks_response.raise_for_status()
        jwks = jwks_response.json()

        for key in jwks.get("keys", []):
            if key.get("kid") == kid:
                public_key = jwt.algorithms.RSAAlgorithm.from_jwk(key)
                PUBLIC_KEYS[kid] = public_key
                return public_key
    except Exception as e:
        logger.error(f"Failed to retrieve JWKS from {KEYCLOAK_URL}: {e}")

    return None

@app.route("/validate", methods=["POST", "GET", "PUT"])
def validate_jwt():
    """Validate the JWT token from the Authorization header."""
    auth_header = request.headers.get("Authorization")
    if not auth_header:
        return "Authorization header is missing", 401

    parts = auth_header.split(" ")
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return "Invalid Authorization header format. Expected 'Bearer <token>'", 401

    token = parts[1]
    try:
        # Decode the token header without verification to fetch the `kid`
        unverified_header = jwt.get_unverified_header(token)
        kid = unverified_header.get("kid")
        if not kid:
            return "Token missing 'kid' in header", 401

        public_key = get_public_key(kid)
        if not public_key:
            return "Public key not found for kid", 401

        # Verify the token
        decoded = jwt.decode(token, public_key, algorithms=["RS256"], audience="account")

        # Pass authenticated username back to Traefik via response header
        username = decoded.get("preferred_username", "")
        response = Response("Authorized", status=200)
        if username:
            response.headers["X-User"] = username
        return response
    except jwt.PyJWTError as e:
        logger.warning(f"Token validation failed: {e}")
        return str(e), 401
    except Exception as e:
        logger.error(f"Unexpected error validating token: {e}")
        return "Internal validation error", 500

if __name__ == "__main__":
    from waitress import serve
    logger.info("Starting JWT validation service on port 5000...")
    serve(app, host="0.0.0.0", port=5000)
