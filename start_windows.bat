@echo off
:: Script di avvio per Windows
cd /d "%~dp0"
title Problem-Fix AI
cls

echo ========================================
echo        Problem-Fix AI (Windows)         
echo ========================================
echo.

:: Verifica se Python e' installato
where python >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERRORE] Python non e' installato o non e' stato aggiunto al PATH di sistema.
    echo Scarica e installa Python da: https://www.python.org/
    echo Assicurati di spuntare "Add python.exe to PATH" durante l'installazione.
    echo.
    pause
    exit /b 1
)

:: Verifica la presenza dell'ambiente virtuale venv
if not exist "venv\Scripts\activate.bat" (
    echo [1/3] Creazione dell'ambiente virtuale venv...
    python -m venv venv
    if %errorlevel% neq 0 (
        echo [ERRORE] Creazione dell'ambiente virtuale fallita.
        pause
        exit /b 1
    )
    call venv\Scripts\activate.bat
    echo Installazione dipendenze in corso...
    python -m pip install --upgrade pip
    pip install -r requirements.txt
) else (
    echo [1/3] Attivazione ambiente virtuale venv...
    call venv\Scripts\activate.bat
)

:: Verifica dipendenze
echo [2/3] Verifica aggiornamento dipendenze...
pip install -r requirements.txt -q

:: Apertura del browser
echo [3/3] Apertura del browser su http://localhost:5050...
start http://localhost:5050

:: Avvio del server Flask
echo.
echo Server avviato! Premi CTRL+C nella finestra per arrestarlo.
echo ----------------------------------------
python main.py

pause
