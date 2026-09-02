# Todo List Angular Application (`todo-list-app`)

The frontend application for the Kubernetes OAuth demonstration stack. Built with **Angular 17**, **Bootstrap 5**, and **RxJS**, it provides an intuitive user interface for task management with Keycloak authentication and Traefik Ingress routing.

---

## 🚀 Key Features

1. **OAuth2 / OIDC Authentication with Keycloak**:
   - Authenticates directly against Keycloak via Direct Access Grants (Resource Owner Password Credentials flow).
   - Extracts and decodes JWT claims using `jwt-decode` to identify the logged-in user (`preferred_username`, `name`, `email`).
   - Automatically synchronizes user profile information with the backend database upon login.

2. **Automatic Sign-In & Session Persistence**:
   - Securely caches the user session in `localStorage`.
   - On page refresh or app reload, `AuthService.autoSignin()` restores credentials, verifies token expiration, and re-provisions user database state.

3. **HTTP Interceptor (`AuthInterceptorService`)**:
   - Transparently intercepts all outbound HTTP requests to the backend API.
   - Attaches `Authorization: Bearer <token>` when a valid, non-expired JWT is active.
   - Avoids appending empty or invalid headers during login or unauthenticated requests.

4. **Functional Route Guards (`CreateAuthGuard`)**:
   - Protects the `/todo` dashboard using modern Angular functional guards.
   - Redirects unauthenticated visitors to `/auth` while preserving application state.

5. **Reactive State Management with RxJS**:
   - Uses `BehaviorSubject<LoggedUser | null>` in `AuthService` to broadcast authentication state to components (e.g., dynamic username display in `HeaderComponent`).

6. **Task Management UI**:
   - Add new tasks with due date selection.
   - Due dates are formatted cleanly without JavaScript 0-indexed month off-by-one errors.
   - Visual overdue indicators (red badge) for overdue tasks.
   - Checkbox toggle for completed status with strike-through styling.
   - Delete tasks with immediate list updates.
   - Responsive Bootstrap 5 layout with animated loading spinners and accessible forms.

---

## 📁 Project Structure

```
src/
├── app/
│   ├── auth/
│   │   ├── auth.component.ts         # Sign-in form component
│   │   ├── auth.component.html       # Sign-in template
│   │   ├── auth.guard.ts             # Route guard for protected pages
│   │   ├── auth.service.ts           # Authentication logic & token management
│   │   └── auth-interceptor.service.ts# Outbound HTTP JWT interceptor
│   ├── header/
│   │   ├── header.component.ts       # Navbar with user badge & logout
│   │   └── header.component.html     # Header template
│   ├── models/
│   │   ├── logger-user.model.ts      # LoggedUser model & JSON deserializer
│   │   ├── task.model.ts             # Task data model
│   │   └── user.model.ts             # User data model
│   ├── shared/
│   │   ├── loading-spinner/          # CSS spinner component
│   │   └── page-not-found/           # 404 handler component
│   ├── task/
│   │   ├── task.component.ts         # Task creation form & container
│   │   ├── task.component.html       # Task container template
│   │   ├── task.service.ts           # API service for task endpoints
│   │   └── task-list/                # Task list display & action buttons
│   ├── app-routing.module.ts         # Route definitions
│   └── app.module.ts                 # Root NgModule
├── environments/
│   ├── environment.ts                # Local development URLs
│   └── environment.prod.ts           # Production / Ingress URLs
└── index.html                        # Application HTML shell
```

---

## ⚙️ Environment Configuration

| Setting | Development (`environment.ts`) | Production (`environment.prod.ts`) |
|---|---|---|
| `apiUrl` | `http://traefik.todo.localdev.me/api` | `https://traefik.todo.localdev.me/api` |
| `authenticationUrl` | `http://traefik.auth.localdev.me/realms/myrealm/protocol/openid-connect/token` | `https://traefik.auth.localdev.me/realms/myrealm/protocol/openid-connect/token` |

---

## 💻 Local Development

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Development Server
```bash
npm start
# Server runs at http://localhost:4200/
```

### 3. Run Unit Tests
Unit tests run using Karma and Headless Chrome:
```bash
npm test
# Or headless:
npx ng test --watch=false --browsers=ChromeHeadless
```

### 4. Build for Production
```bash
npm run build-prod
# Compiled artifacts saved to dist/todo-list-app/browser/
```

---

## 🐳 Docker Deployment

The application includes a multi-stage `Dockerfile`:
1. **Stage 1 (Builder)**: Uses `node:18-alpine` to install packages and compile the production bundle.
2. **Stage 2 (Runtime)**: Uses `nginx:alpine` to serve static HTML/JS/CSS assets with SPA fallback routing enabled in `nginx.conf`.

Build the image:
```bash
docker build -t kretz71/todo-frontend:latest .
```

Run container locally:
```bash
docker run -p 80:80 kretz71/todo-frontend:latest
```
