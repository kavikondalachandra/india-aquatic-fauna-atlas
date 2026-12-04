@echo off
title Bharatiya Jalajeev Atlas - Direct Web Deployment Launcher
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel% neq 0 (
    echo Python 3 is required to run the web deployment launcher.
    pause
    exit /b 1
)
python web_deploy_launcher.py
pause
