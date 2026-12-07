#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
RUN="$ROOT/.run"
BACKEND_PID="$RUN/backend.pid"
FRONTEND_PID="$RUN/frontend.pid"
BACKEND_LOG="$RUN/backend.log"
FRONTEND_LOG="$RUN/frontend.log"
BACKEND_PORT=8000
FRONTEND_PORT=3000

usage() {
  echo "Usage: $0 start|stop|restart"
  exit 1
}

is_running() {
  local pid_file="$1"
  [[ -f "$pid_file" ]] || return 1
  local pid
  pid="$(cat "$pid_file")"
  kill -0 "$pid" 2>/dev/null
}

stop_pidfile() {
  local pid_file="$1"
  if [[ -f "$pid_file" ]]; then
    local pid
    pid="$(cat "$pid_file")"
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
      sleep 0.3
      kill -0 "$pid" 2>/dev/null && kill -9 "$pid" 2>/dev/null || true
    fi
    rm -f "$pid_file"
  fi
}

stop_port() {
  local port="$1"
  local pids
  pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "$pids" ]]; then
    kill $pids 2>/dev/null || true
    sleep 0.3
    pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
    [[ -n "$pids" ]] && kill -9 $pids 2>/dev/null || true
  fi
}

start_backend() {
  local uvicorn="$ROOT/backend/venv/bin/uvicorn"
  if [[ ! -x "$uvicorn" ]]; then
    echo "Missing backend venv. From backend/: python3 -m venv venv && ./venv/bin/pip install -r requirements.txt"
    exit 1
  fi
  (
    cd "$ROOT/backend"
    nohup "$uvicorn" app.main:app --reload --host 0.0.0.0 --port "$BACKEND_PORT" \
      >"$BACKEND_LOG" 2>&1 &
    echo $! >"$BACKEND_PID"
  )
}

start_frontend() {
  if [[ ! -d "$ROOT/frontend/node_modules" ]]; then
    echo "Missing frontend/node_modules. From frontend/: npm install"
    exit 1
  fi
  (
    cd "$ROOT/frontend"
    nohup npm run dev >"$FRONTEND_LOG" 2>&1 &
    echo $! >"$FRONTEND_PID"
  )
}

cmd_start() {
  mkdir -p "$RUN"
  if is_running "$BACKEND_PID" || is_running "$FRONTEND_PID"; then
    echo "Already running. Use: $0 restart"
    exit 1
  fi
  start_backend
  start_frontend
  echo "Backend  http://localhost:$BACKEND_PORT  (pid $(cat "$BACKEND_PID"))"
  echo "Frontend http://localhost:$FRONTEND_PORT  (pid $(cat "$FRONTEND_PID"))"
  echo "Logs: $BACKEND_LOG  $FRONTEND_LOG"
}

cmd_stop() {
  stop_pidfile "$BACKEND_PID"
  stop_pidfile "$FRONTEND_PID"
  stop_port "$BACKEND_PORT"
  stop_port "$FRONTEND_PORT"
  echo "Stopped backend and frontend."
}

cmd_restart() {
  cmd_stop
  cmd_start
}

[[ $# -eq 1 ]] || usage
mkdir -p "$RUN"

case "$1" in
  start) cmd_start ;;
  stop) cmd_stop ;;
  restart) cmd_restart ;;
  *) usage ;;
esac
