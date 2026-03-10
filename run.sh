#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[instagulp]${NC} $1"; }
warn() { echo -e "${YELLOW}[instagulp]${NC} $1"; }
err()  { echo -e "${RED}[instagulp]${NC} $1"; }

# 1. Check .env
if [ ! -f .env ]; then
  err ".env file not found. Copying from .env.example..."
  cp .env.example .env
  warn "Please fill in your credentials in .env and re-run."
  exit 1
fi

# 2. Install node deps if needed
if [ ! -d node_modules ]; then
  log "Installing dependencies..."
  npm install
fi

# 3. Ensure Redis is running
redis_running() {
  command -v redis-cli &>/dev/null && redis-cli ping &>/dev/null 2>&1
}

docker_works() {
  docker info &>/dev/null 2>&1
}

start_redis() {
  # Already running locally?
  if redis_running; then
    log "Redis is already running"
    return 0
  fi

  # Try Docker if the daemon is actually reachable
  if command -v docker &>/dev/null; then
    if ! docker_works; then
      # Docker command exists but daemon isn't running — try starting Colima
      if command -v colima &>/dev/null; then
        log "Docker daemon not running. Starting Colima..."
        colima start
      else
        warn "Docker is installed but the daemon is not running."
        warn "Skipping Docker, will try Homebrew Redis instead."
      fi
    fi

    if docker_works; then
      if docker ps --format '{{.Names}}' | grep -q '^instagulp-redis$'; then
        log "Redis already running (instagulp-redis container)"
        return 0
      elif docker ps -a --format '{{.Names}}' | grep -q '^instagulp-redis$'; then
        log "Starting existing instagulp-redis container..."
        docker start instagulp-redis
        return 0
      else
        log "Starting Redis via Docker..."
        docker run -d -p 6379:6379 --name instagulp-redis redis
        return 0
      fi
    fi
  fi

  # Try Homebrew redis-server
  if command -v brew &>/dev/null; then
    if brew list redis &>/dev/null 2>&1; then
      log "Starting Redis via Homebrew..."
      brew services start redis
      return 0
    else
      log "Installing Redis via Homebrew..."
      brew install redis
      brew services start redis
      return 0
    fi
  fi

  err "Could not start Redis. Options:"
  err "  1. Start Colima:  colima start"
  err "  2. Install Redis: brew install redis && brew services start redis"
  exit 1
}

start_redis

# Wait for Redis to accept connections
log "Waiting for Redis to be ready..."
for i in $(seq 1 15); do
  if redis_running; then
    log "Redis is ready"
    break
  fi
  if [ "$i" -eq 15 ]; then
    err "Redis did not become ready in time"
    exit 1
  fi
  sleep 1
done

# 4. Start dev servers
log "Starting Express API (port 3001) + Vite dev server (port 5173)..."
log "Open http://localhost:5173 in your browser"
echo ""
npm run dev
