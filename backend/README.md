# Todo List Backend Service (`backend`)

The core REST API backend for the Kubernetes OAuth demonstration stack, developed with **Kotlin**, **Spring Boot 3**, **Spring Data JPA**, and **MySQL**.

---

## 🏗 Architecture & Design

- **Kotlin & Spring Boot 3**: Clean, concise, null-safe Kotlin domain models and idiomatic Spring Boot service layers.
- **Spring Data JPA & Hibernate**: Entity mapping and persistence with automatic schema updates.
- **RESTful Endpoints**: Simple controllers with validation annotations (`@Validated`, `@NotBlank`, `@NotNull`).
- **Global Exception Handling**: Centralized controller advice for uniform JSON error responses.

---

## 🔌 API Endpoints

### 1. User Management (`/user`)

| Method | Endpoint | Description | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/user` | List all registered users | None | `List<UserData>` |
| `POST` | `/user` | Create or update user by username | `{"username": "...", "name": "...", "email": "..."}` | `Int` (User ID) |

### 2. Task Management (`/todo`)

| Method | Endpoint | Description | Query Parameters / Body | Response |
|---|---|---|---|---|
| `GET` | `/todo` | Retrieve tasks for a user | `?username={username}&completed={bool}` | `List<TaskData>` |
| `POST` | `/todo` | Create a new task | `{"task": "...", "dueTo": "YYYY-MM-DD", "completed": false, "userId": 1}` | `Int` (Task ID) |

---

## 📁 Project Structure

```
backend/
├── src/main/kotlin/com/dersommer/todolist/
│   ├── TodoListApplication.kt           # Spring Boot entrypoint
│   ├── config/
│   │   └── GlobalExceptionHandler.kt    # @ControllerAdvice error responses
│   ├── controllers/
│   │   ├── TaskController.kt            # /todo endpoints
│   │   └── UserController.kt            # /user endpoints
│   ├── entities/
│   │   ├── Task.kt                      # JPA entity for tasks
│   │   └── User.kt                      # JPA entity for users
│   ├── repositories/
│   │   ├── TaskRepository.kt            # Spring Data JPA repository for tasks
│   │   └── UserRepository.kt            # Spring Data JPA repository for users
│   ├── services/
│   │   ├── TodoService.kt               # Task business logic
│   │   └── UserService.kt               # User lookup & provisioning
│   └── types/
│       ├── TaskData.kt                  # DTO with validation annotations
│       └── UserData.kt                  # DTO for user payload
└── src/test/kotlin/                     # Unit and integration test suites
```

---

## ⚙️ Configuration & Database

Configuration is defined in `src/main/resources/application.properties`:
- **Database Driver**: MySQL Connector (`com.mysql.cj.jdbc.Driver`)
- **Connection URL**: Configured via Spring DataSource URL (`jdbc:mysql://mysql-server:3306/todolist`) or local environment.
- **JPA / Hibernate**: Automatically creates/validates entity tables (`spring.jpa.hibernate.ddl-auto=update`).

---

## 💻 Local Development & Testing

### Build and Run Tests
```bash
# Windows
.\gradlew test

# Linux / macOS
./gradlew test
```

### Run Application Locally
```bash
# Windows
.\gradlew bootRun

# Linux / macOS
./gradlew bootRun
```
The server starts on port `8080` by default.

---

## 🐳 Docker Deployment

Build the container image using the included multi-stage Dockerfile:

```bash
# Build executable jar first
./gradlew bootJar

# Build container image
docker build -t kretz71/todo-backend:latest .
```

Run container:
```bash
docker run -p 8080:8080 \
  -e SPRING_DATASOURCE_URL="jdbc:mysql://host.docker.internal:3306/todolist?createDatabaseIfNotExist=true" \
  -e SPRING_DATASOURCE_USERNAME="root" \
  -e SPRING_DATASOURCE_PASSWORD="password" \
  kretz71/todo-backend:latest
```
