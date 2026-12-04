#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
python3 web_deploy_launcher.py "$@"
