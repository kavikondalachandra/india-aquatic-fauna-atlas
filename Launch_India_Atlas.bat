@echo off
title Bharatiya Jalajeev Atlas - Desktop Launcher
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel% neq 0 (
    echo Python 3 is required to run the launcher.
    pause
    exit /b 1
)
python launcher.py
pause
