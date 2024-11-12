# Kubernetes Project

This project is my personal take into Kubernetes (and Kotlin, lovely language). I personally develop the application here, 
so pardon me by the poor implementation. The application is not important, or what it does more specifically.

I was interested in deploying and securing it using Kubernetes and understand what we can do using Kubernetes Ingres. 

# What this project does

It has a front-end application written in Angular and a back-end written in Kotlin and Spring Boot. It includes Login using Keycloack/OAuth and token validation in the Ingres layer, using plugins and Traefik for routing, making K8S ingress the Api Gateway, but using a small Python
for token validation (ChatGPT for the rescue).

## Rancher Desktop

I recommend you to use Rancher Desktop using Moby (Docker) to deploy this project because: 
- it includes Traefik (NGINX or other LB can be used, but I wanted to focus on Traefik)
- It is free, get rid of the "business license"
- It now has an extensive Cluster Dashboard

# How to compile 

# Front End

Go to `todo-list-app` folder and type:

    npm install
    npm run build
