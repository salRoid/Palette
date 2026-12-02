#!/bin/bash
# Palette – stop.sh
PROJECT="Palette"
PORT=4010

stop_port() {
  local PID=$(lsof -ti:$1 2>/dev/null)
  [ -z "$PID" ] && return 1
  local PPID=$(ps -o ppid= -p $PID 2>/dev/null | tr -d ' ')
  kill -9 $PID 2>/dev/null
  if [ -n "$PPID" ] && [ "$PPID" -gt "1" ]; then
    local PCMD=$(ps -o comm= -p $PPID 2>/dev/null)
    [[ "$PCMD" =~ node|nodemon|npm ]] && kill -9 $PPID 2>/dev/null
  fi
  return 0
}

if stop_port $PORT; then
  echo "$PROJECT stopped (:$PORT)"
else
  echo "$PROJECT not running on :$PORT"
fi
