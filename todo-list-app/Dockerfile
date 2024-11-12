# Use a lightweight Node.js base image
FROM node:18-alpine as builder

# Set the working directory inside the container
WORKDIR /app

# Copy package.json and package-lock.json for dependency management
COPY package*.json /app

# Install dependencies
RUN npm ci

# Copy the rest of the application source code
COPY . /app

# Build the Angular application for production
RUN npm run build-prod

# Use a smaller base image for the final runtime environment
FROM nginx:alpine

# Copy the built Angular application from the builder stage
COPY --from=builder /app/dist/todo-list-app/browser /usr/share/nginx/html
COPY --from=builder /app/nginx.conf /etc/nginx/conf.d/default.conf

# Expose port 80 for Nginx
EXPOSE 80

# Start Nginx
CMD ["nginx", "-g", "daemon off;"]