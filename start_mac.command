#!/bin/bash
# Script di avvio per macOS
cd "$(dirname "$0")"

echo "========================================"
echo "         Problem-Fix AI (macOS)         "
echo "========================================"
echo ""

# Verifica se esiste la cartella venv, altrimenti la crea
if [ ! -d "venv" ]; then
    echo "[1/3] Creazione del virtual environment 'venv'..."
    python3 -m venv venv
    ./venv/bin/pip install --upgrade pip
    ./venv/bin/pip install -r requirements.txt
else
    echo "[1/3] Virtual environment trovato."
fi

# Attiva il virtual environment
source venv/bin/activate

# Assicura che le dipendenze siano installate
echo "[2/3] Verifica dipendenze..."
pip install -r requirements.txt -q

# Apre il browser automaticamente dopo un breve ritardo
echo "[3/3] Apertura dell'applicazione nel browser (http://localhost:5050)..."
(sleep 2 && open "http://localhost:5050") &

# Avvia l'applicazione Flask tramite main.py
echo ""
echo "Server avviato! Premi CTRL+C nella finestra per arrestarlo."
echo "----------------------------------------"
python main.py
