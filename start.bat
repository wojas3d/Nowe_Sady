@echo off
cd /d "%~dp0"
echo Serwer: http://localhost:8099/  (zamknij okno aby zakonczyc)
start "" http://localhost:8099/
python -m http.server 8099
