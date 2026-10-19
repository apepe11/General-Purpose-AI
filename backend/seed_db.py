import sqlite3
import uuid
import random
import hashlib
import os
from datetime import datetime, timedelta

# Impostazioni di base
DB_PATH = 'database.db'
NUM_HOMEOWNERS = 100
NUM_PROFESSIONALS = 100
NUM_INTERVENTIONS = 400
NUM_TICKETS = 200

# Dati base per la generazione causale
nomi = ["Marco", "Giuseppe", "Giovanni", "Luigi", "Matteo", "Andrea", "Luca", "Alessandro", "Davide", "Francesco", "Antonio", "Lorenzo", "Simone", "Paolo", "Stefano", "Roberto", "Maria", "Anna", "Giuseppina", "Rosa", "Angela", "Giovanna", "Teresa", "Lucia", "Carmela", "Caterina", "Francesca", "Antonella", "Elena", "Rita", "Chiara", "Silvia"]
cognomi = ["Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Colombo", "Ricci", "Marino", "Greco", "Bruno", "Gallo", "Conti", "De Luca", "Mancini", "Costa", "Giordano", "Rizzo", "Lombardi", "Moretti", "Barbieri", "Fontana", "Santoro", "Mariani", "Rinaldi", "Caruso", "Ferrara", "Galli", "Martini", "Leone"]
citta_zone = {
    "Milano": ["Milano Centro", "Milano Nord", "Milano Sud", "Milano Est", "Milano Ovest"],
    "Roma": ["Roma Centro", "Roma Nord", "Roma Sud", "Roma Eur", "Roma Tuscolana"],
    "Torino": ["Torino Centro", "Torino Lingotto", "Torino Crocetta", "Torino Mirafiori"],
    "Napoli": ["Napoli Centro", "Napoli Vomero", "Napoli Posillipo", "Napoli Fuorigrotta"]
}
servizi = ["electrician", "plumber", "carpenter", "painter", "mason", "tv_technician", "gardener"]
indirizzi_vie = ["Via Roma", "Corso Garibaldi", "Via Mazzini", "Via Dante", "Piazza Cavour", "Via Verdi", "Viale Vittorio Veneto", "Via Garibaldi", "Piazza della Repubblica"]

def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()

def random_date(start_days_ago, end_days_ago):
    start_date = datetime.now() - timedelta(days=start_days_ago)
    random_days = random.randint(0, start_days_ago - end_days_ago)
    return (start_date + timedelta(days=random_days)).isoformat()

def seed_database():
    print(f"Avvio seeding database: {DB_PATH}")
    
    # Crea il DB se non esiste e ottieni connessione
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # Assicurati che le tabelle esistano (struttura semplificata dal tuo backend)
    cursor.executescript('''
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY, account_type TEXT NOT NULL, first_name TEXT, last_name TEXT,
            dob TEXT, company_name TEXT, vat_number TEXT, service_type TEXT, address TEXT,
            phone_number TEXT, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, zone TEXT, city TEXT
        );
        CREATE TABLE IF NOT EXISTS interventions (
            id TEXT PRIMARY KEY, professional_id TEXT NOT NULL, homeowner_id TEXT NOT NULL,
            job_date TIMESTAMP NOT NULL, rating INTEGER NOT NULL, description TEXT,
            punctuality_rating INTEGER DEFAULT 5, quality_rating INTEGER DEFAULT 5, reliability_score REAL DEFAULT 5.0,
            app_service_rating INTEGER DEFAULT 5,
            FOREIGN KEY(professional_id) REFERENCES users(id), FOREIGN KEY(homeowner_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS app_feedbacks (
            id TEXT PRIMARY KEY, user_id TEXT NOT NULL, service_rating INTEGER NOT NULL,
            ai_accuracy_rating INTEGER DEFAULT 5, ease_of_use_rating INTEGER DEFAULT 5,
            feedback_text TEXT, created_at TIMESTAMP NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS tickets (
            id TEXT PRIMARY KEY, user_id TEXT NOT NULL, professional_id TEXT, category TEXT NOT NULL,
            zone TEXT NOT NULL, diagnosis TEXT NOT NULL, suggested_parts TEXT, suggested_tools TEXT,
            job_id TEXT, urgency TEXT NOT NULL DEFAULT 'standard', status TEXT NOT NULL DEFAULT 'pending', created_at TIMESTAMP NOT NULL,
            scheduled_date TEXT, scheduled_slot TEXT,
            lead_fee REAL DEFAULT 8.0, fee_tier TEXT DEFAULT 'blended_standard',
            FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(professional_id) REFERENCES users(id)
        );
        CREATE TABLE IF NOT EXISTS favorites (
            user_id TEXT NOT NULL, professional_id TEXT NOT NULL, PRIMARY KEY (user_id, professional_id),
            FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(professional_id) REFERENCES users(id)
        );
    ''')

    # Assicura account admin e professional demo di riferimento
    cursor.execute("""
        INSERT OR IGNORE INTO users (id, account_type, first_name, last_name, address, username, password_hash, zone, city)
        VALUES ('2e6a1fb3-0bbe-4451-b8cd-7604cb73df54', 'admin', 'Administrator', 'System', 'System Headquarters', 'admin', ?, 'Milano Centro', 'Milano')
    """, (hash_password("admin123"),))

    cursor.execute("""
        INSERT OR IGNORE INTO users (id, account_type, company_name, vat_number, service_type, address, phone_number, username, password_hash, zone, city)
        VALUES ('a38b86bb-c99f-47c3-bf3b-77ce11deb02a', 'professional', 'Mario Impianti & Termoidraulica Rapida', 'IT01234567890', 'plumber', 'Via Monte Napoleone 8, Milano Centro', '+39 02 7600123', 'pro', ?, 'Milano Centro', 'Milano')
    """, (hash_password("pro123"),))

    cursor.execute("""
        INSERT OR IGNORE INTO users (id, account_type, company_name, vat_number, service_type, address, phone_number, username, password_hash, zone, city)
        VALUES ('b49c97cc-d00f-48d4-ca4c-88df22efc13b', 'professional', 'Servizi Professionali Milano', 'IT09876543210', 'electrician', 'Corso Buenos Aires 15, Milano Centro', '+39 02 8900456', 'professional', ?, 'Milano Centro', 'Milano')
    """, (hash_password("pro123"),))

    # Liste per memorizzare gli ID generati
    homeowners = []
    professionals = ['a38b86bb-c99f-47c3-bf3b-77ce11deb02a', 'b49c97cc-d00f-48d4-ca4c-88df22efc13b']

    print(f"Generazione di {NUM_HOMEOWNERS} Homeowners...")
    for i in range(NUM_HOMEOWNERS):
        user_id = str(uuid.uuid4())
        nome = random.choice(nomi)
        cognome = random.choice(cognomi)
        citta = random.choice(list(citta_zone.keys()))
        zona = random.choice(citta_zone[citta])
        username = f"ho_{nome.lower()}_{cognome.lower()}_{i}"
        
        cursor.execute("""
            INSERT OR IGNORE INTO users (id, account_type, first_name, last_name, address, phone_number, username, password_hash, zone, city)
            VALUES (?, 'homeowner', ?, ?, ?, ?, ?, ?, ?, ?)
        """, (user_id, nome, cognome, f"{random.choice(indirizzi_vie)} {random.randint(1,100)}", f"333{random.randint(1000000,9999999)}", username, hash_password("password123"), zona, citta))
        homeowners.append(user_id)

    print(f"Generazione di {NUM_PROFESSIONALS} Service Professionals...")
    for i in range(NUM_PROFESSIONALS):
        pro_id = str(uuid.uuid4())
        nome = random.choice(nomi)
        cognome = random.choice(cognomi)
        citta = random.choice(list(citta_zone.keys()))
        zona = random.choice(citta_zone[citta])
        servizio = random.choice(servizi)
        company = f"Ditta {cognome} {servizio.capitalize()}"
        username = f"pro_{cognome.lower()}_{i}"
        
        cursor.execute("""
            INSERT OR IGNORE INTO users (id, account_type, company_name, vat_number, service_type, address, phone_number, username, password_hash, zone, city)
            VALUES (?, 'professional', ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (pro_id, company, f"IT{random.randint(10000000000, 99999999999)}", servizio, f"{random.choice(indirizzi_vie)} {random.randint(1,100)}", f"340{random.randint(1000000,9999999)}", username, hash_password("pro123"), zona, citta))
        professionals.append(pro_id)

    print(f"Generazione di {NUM_INTERVENTIONS} Interventi (Storico Lavori Completati)...")
    for i in range(NUM_INTERVENTIONS):
        pro_id = random.choice(professionals)
        home_id = random.choice(homeowners)
        q_rating = random.randint(3, 5)
        p_rating = random.randint(2, 5)
        rel_score = round((q_rating * 0.6) + (p_rating * 0.4), 2)
        overall = round((q_rating + p_rating) / 2)
        
        cursor.execute("""
            INSERT INTO interventions (id, professional_id, homeowner_id, job_date, rating, description, punctuality_rating, quality_rating, reliability_score, app_service_rating)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (str(uuid.uuid4()), pro_id, home_id, random_date(365, 5), overall, f"Lavoro completato con successo. Voto: {overall}/5", p_rating, q_rating, rel_score, random.randint(4, 5)))

    print(f"Generazione di {NUM_TICKETS} Tickets attivi e storici...")
    stati = ['pending', 'in_progress', 'completed', 'rejected']
    urgenze = ['Standard', 'Media (< 24 ore)', 'Alta (< 2 ore)', 'Emergenza Immediata']
    
    for i in range(NUM_TICKETS):
        home_id = random.choice(homeowners)
        pro_id = random.choice(professionals) if random.random() > 0.3 else None # 30% dei ticket non sono ancora assegnati
        stato = random.choice(stati)
        citta = random.choice(list(citta_zone.keys()))
        zona = random.choice(citta_zone[citta])
        
        cat = random.choice(servizi).capitalize()
        urg = random.choice(urgenze)
        is_emerg = ('Alta' in urg or 'Emergenza' in urg)
        is_high = cat in ['Electrician', 'Plumber', 'Idraulica', 'Elettricità']
        if is_high and is_emerg:
            fee = 15.0
            tier = 'emergency_high_value'
        elif cat in ['Gardener', 'Mason', 'Giardinaggio', 'Muratura']:
            fee = 4.0
            tier = 'ordinary_microtask'
        else:
            fee = 8.0
            tier = 'blended_standard'

        cursor.execute("""
            INSERT INTO tickets (id, user_id, professional_id, category, zone, diagnosis, suggested_parts, urgency, status, created_at, lead_fee, fee_tier)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (str(uuid.uuid4()), home_id, pro_id, cat, zona, "Richiesta assistenza generata tramite seeding.", "Ricambi standard vari.", urg, stato, random_date(60, 0), fee, tier))

    print("Generazione Preferiti casuali...")
    for home_id in homeowners:
        if random.random() > 0.5: # Il 50% degli homeowner ha dei preferiti
            num_favs = random.randint(1, 3)
            favs = random.sample(professionals, num_favs)
            for pro_id in favs:
                cursor.execute("INSERT OR IGNORE INTO favorites (user_id, professional_id) VALUES (?, ?)", (home_id, pro_id))

    conn.commit()
    conn.close()
    
    # Se esiste il file jobs.json (l'archivio rapido per la cache), lo eliminiamo
    # così il backend lo rigenererà pulito alla prossima accensione basandosi sui nuovi dati
    jsons_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'jsons')
    jobs_file = os.path.join(jsons_dir, 'jobs.json')
    if os.path.exists(jobs_file):
        os.remove(jobs_file)
        print(f"File di cache {jobs_file} eliminato per permettere la sincronizzazione.")

    print("\n✅ Seeding completato con successo!")
    print(f"   Utenti totali: {NUM_HOMEOWNERS + NUM_PROFESSIONALS}")
    print(f"   Interventi salvati: {NUM_INTERVENTIONS}")
    print(f"   Tickets generati: {NUM_TICKETS}")
    print("--------------------------------------------------")
    print("Credenziali Test Homeowner: (Qualsiasi username che inizia con 'ho_...'), Password: password123")
    print("Credenziali Test Professional: (Qualsiasi username che inizia con 'pro_...'), Password: pro123")

if __name__ == '__main__':
    seed_database()