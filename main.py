import os
import sys

# Aggiunge la directory corrente a sys.path
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from backend.backend import app, init_db

if __name__ == '__main__':
    # Inizializza il database SQLite locale e le relative tabelle
    init_db()
    port = int(os.environ.get('PORT', 5050))
    print("========================================")
    print(f"  Problem-Fix AI - Server Avviato!")
    print(f"  Indirizzo: http://127.0.0.1:{port}")
    print("  Premi CTRL+C per arrestare il server")
    print("========================================")
    app.run(debug=False, port=port)
