#!/bin/bash
# PriceFighter — Launcher Script
# Starts backend + frontend and opens in browser

export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"

APP_DIR="/home/gad770/CascadeProjects/PriceFighter"
BACKEND_PORT=3000
FRONTEND_PORT=8081

# 1. Check if PostgreSQL is already reachable (port 5432)
if ! ss -tlnp | grep -q ':5432' 2>/dev/null; then
  if docker ps >/dev/null 2>&1; then
    DOCKER_CMD="docker"
  elif sudo -n docker ps >/dev/null 2>&1; then
    DOCKER_CMD="sudo docker"
  else
    DOCKER_CMD="sudo docker"
  fi

  if $DOCKER_CMD ps -a --format '{{.Names}}' 2>/dev/null | grep -q "pricefighter-db"; then
    $DOCKER_CMD start pricefighter-db
  else
    $DOCKER_CMD run -d --name pricefighter-db \
      -e POSTGRES_USER=postgres \
      -e POSTGRES_PASSWORD=postgres \
      -e POSTGRES_DB=pricefighter \
      -p 5432:5432 \
      postgres:16-alpine
  fi
  sleep 3
fi

# 2. Check if backend already running
if ! lsof -i :$BACKEND_PORT >/dev/null 2>&1; then
  cd "$APP_DIR/backend"
  node src/index.js &
fi

# 3. Check if frontend already running
if ! lsof -i :$FRONTEND_PORT >/dev/null 2>&1; then
  cd "$APP_DIR/frontend"
  npx expo start --web &
fi

# 4. Wait for frontend to be ready
for i in $(seq 1 20); do
  if curl -s "http://localhost:$FRONTEND_PORT" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

# 5. Open in browser
xdg-open "http://localhost:$FRONTEND_PORT" &
