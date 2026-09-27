import os
import sys
import uuid
import json
import hashlib
import sqlite3
import threading
from datetime import datetime
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from dotenv import load_dotenv

# Carica variabili d'ambiente da .env
load_dotenv()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, '..'))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

try:
    from backend.ai import ask_problem_fix_ai
except (ImportError, ModuleNotFoundError):
    from ai import ask_problem_fix_ai

app = Flask(__name__)
CORS(app)

# Configurazione percorsi e database SQLite locale
DB_PATH = os.environ.get('DATABASE_PATH', os.path.join(PROJECT_ROOT, 'database.db'))

# Configurazione percorso jobs.json (Archiviazione veloce e token-optimized nella cartella jsons/)
JSONS_DIR = os.path.join(PROJECT_ROOT, 'jsons')
JOBS_FILE = os.environ.get('JOBS_JSON_PATH', os.path.join(JSONS_DIR, 'jobs.json'))
_jobs_lock = threading.Lock()
_jobs_cache = None

def get_db_connection():
    """Restituisce una connessione al database SQLite locale."""
    return sqlite3.connect(DB_PATH)

def hash_password(password):
    """Crea l'hash SHA256 della password."""
    return hashlib.sha256(password.encode()).hexdigest()

def init_db():
    """Inizializza le tabelle SQLite, applica migrazioni e assicura l'utente admin di default."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            account_type TEXT NOT NULL,
            first_name TEXT,
            last_name TEXT,
            dob TEXT,
            company_name TEXT,
            vat_number TEXT,
            service_type TEXT,
            address TEXT,
            phone_number TEXT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            zone TEXT,
            city TEXT
        )
    ''')
    
    # Migrazione colonne users (zone, city)
    cursor.execute("PRAGMA table_info(users)")
    user_cols = [c[1] for c in cursor.fetchall()]
    if 'zone' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN zone TEXT")
    if 'city' not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN city TEXT")

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS chats (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            messages TEXT,
            updated_at TIMESTAMP,
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
    ''')

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS favorites (
            user_id TEXT NOT NULL,
            professional_id TEXT NOT NULL,
            PRIMARY KEY (user_id, professional_id),
            FOREIGN KEY(user_id) REFERENCES users(id),
            FOREIGN KEY(professional_id) REFERENCES users(id)
        )
    ''')
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS interventions (
            id TEXT PRIMARY KEY,
            professional_id TEXT NOT NULL,
            homeowner_id TEXT NOT NULL,
            job_date TIMESTAMP NOT NULL,
            rating INTEGER NOT NULL,
            description TEXT,
            punctuality_rating INTEGER DEFAULT 5,
            quality_rating INTEGER DEFAULT 5,
            reliability_score REAL DEFAULT 5.0,
            FOREIGN KEY(professional_id) REFERENCES users(id),
            FOREIGN KEY(homeowner_id) REFERENCES users(id)
        )
    ''')
    
    # Migrazione colonne interventions (punctuality_rating, quality_rating, reliability_score)
    cursor.execute("PRAGMA table_info(interventions)")
    int_cols = [c[1] for c in cursor.fetchall()]
    if 'punctuality_rating' not in int_cols:
        cursor.execute("ALTER TABLE interventions ADD COLUMN punctuality_rating INTEGER DEFAULT 5")
    if 'quality_rating' not in int_cols:
        cursor.execute("ALTER TABLE interventions ADD COLUMN quality_rating INTEGER DEFAULT 5")
    if 'reliability_score' not in int_cols:
        cursor.execute("ALTER TABLE interventions ADD COLUMN reliability_score REAL DEFAULT 5.0")

    # Nuova tabella tickets per la gestione dei Work Orders con diagnosi tecnica e ricambi
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS tickets (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            professional_id TEXT,
            category TEXT NOT NULL,
            zone TEXT NOT NULL,
            diagnosis TEXT NOT NULL,
            suggested_parts TEXT,
            suggested_tools TEXT,
            job_id TEXT,
            urgency TEXT NOT NULL DEFAULT 'standard',
            status TEXT NOT NULL DEFAULT 'pending',
            created_at TIMESTAMP NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id),
            FOREIGN KEY(professional_id) REFERENCES users(id)
        )
    ''')
    
    # Migrazione colonne tickets (job_id, suggested_tools)
    cursor.execute("PRAGMA table_info(tickets)")
    t_cols = [c[1] for c in cursor.fetchall()]
    if 'job_id' not in t_cols:
        cursor.execute("ALTER TABLE tickets ADD COLUMN job_id TEXT")
    if 'suggested_tools' not in t_cols:
        cursor.execute("ALTER TABLE tickets ADD COLUMN suggested_tools TEXT")

    
    # Creazione account admin se non esistente
    cursor.execute("SELECT id FROM users WHERE username = ?", ('admin',))
    admin_row = cursor.fetchone()
    if not admin_row:
        admin_id = str(uuid.uuid4())
        admin_user = os.environ.get('ADMIN_USERNAME', 'admin')
        admin_pass = os.environ.get('ADMIN_PASSWORD', 'admin123')
        cursor.execute("""
            INSERT INTO users (id, account_type, first_name, last_name, address, username, password_hash, zone, city)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            admin_id,
            'admin',
            'Administrator',
            'System',
            'System Headquarters',
            admin_user,
            hash_password(admin_pass),
            'Milano Centro',
            'Milano'
        ))
        print(f"[SQLite] Creato account admin di default -> username: '{admin_user}', password: '{admin_pass}'")
    
    # Aggiorna utenti senza zona/città (es. area pilota Milano Centro)
    cursor.execute("UPDATE users SET zone = 'Milano Centro' WHERE zone IS NULL OR zone = ''")
    cursor.execute("UPDATE users SET city = 'Milano' WHERE city IS NULL OR city = ''")
    
    # Creazione professionisti specializzati demo se non esistenti (Giardiniere, Muratore, Tecnico TV)
    default_pros = [
        {
            'username': 'giardiniere_pro',
            'password': 'giardino123',
            'company_name': 'Verde Vivo & Giardini Milano Centro',
            'service_type': 'gardener',
            'address': 'Via Brera 14, Milano Centro',
            'phone_number': '+39 02 8845120',
            'vat_number': 'IT08823456781',
            'cat': 'Giardinaggio',
            'ticket_diag': 'Potatura siepi perimetrali condominio e rami secchi con triturazione e smaltimento sfalci.',
            'ticket_parts': 'Cesoie telescopiche bypass, Telo raccolta rinforzato 3x3m, Motosega da potatura',
            'int_diag': 'Riparazione perdita impianto irrigazione a goccia con sostituzione elettrovalvola bloccata.',
            'review': 'Giardiniere eccezionale! Ha risolto la perdita dell\'irrigazione e potato le siepi a regola d\'arte.'
        },
        {
            'username': 'muratore_pro',
            'password': 'muratore123',
            'company_name': 'Edilizia & Ristrutturazioni Duomo',
            'service_type': 'mason',
            'address': 'Corso Magenta 22, Milano Centro',
            'phone_number': '+39 02 8654321',
            'vat_number': 'IT09934567892',
            'cat': 'Muratura',
            'ticket_diag': 'Trattamento intonaco ammalorato da umidità e infiltrazione con rasatura traspirante.',
            'ticket_parts': 'Intonaco deumidificante macroporoso, Rete in fibra di vetro, Spatola inox',
            'int_diag': 'Chiusura tracce a parete post-impianto idraulico e posa piastrelle coordinate.',
            'review': 'Lavoro di muratura impeccabile. Tracce chiuse perfettamente e piastrelle riposizionate a filo.'
        },
        {
            'username': 'tecnico_tv_pro',
            'password': 'tv123456',
            'company_name': 'Antenne DVB-T2 & Smart TV Express',
            'service_type': 'tv_technician',
            'address': 'Via Meravigli 7, Milano Centro',
            'phone_number': '+39 02 8712399',
            'vat_number': 'IT07712345673',
            'cat': 'Antenna & TV',
            'ticket_diag': 'Assenza segnale canali DVB-T2 con puntamento antenna e sostituzione amplificatore da palo.',
            'ticket_parts': 'Amplificatore antenna DVB-T2 30dB, Partitore segnale 4 uscite, Connettori F',
            'int_diag': 'Installazione a parete Smart TV 65 pollici con staffa VESA orientabile e canalina a scomparsa.',
            'review': 'Tecnico TV professionale e puntualissimo. Ha regolato l\'antenna e montato la TV in 40 minuti.'
        }
    ]

    cursor.execute("SELECT id FROM users WHERE username = 'mario_rossi' AND account_type = 'homeowner'")
    home_user_row = cursor.fetchone()
    home_id_demo = home_user_row[0] if home_user_row else None

    for dp in default_pros:
        cursor.execute("SELECT id FROM users WHERE username = ?", (dp['username'],))
        row = cursor.fetchone()
        if not row:
            pro_uuid = str(uuid.uuid4())
            cursor.execute("""
                INSERT INTO users (id, account_type, company_name, vat_number, service_type, address, phone_number, username, password_hash, zone, city)
                VALUES (?, 'professional', ?, ?, ?, ?, ?, ?, ?, 'Milano Centro', 'Milano')
            """, (
                pro_uuid,
                dp['company_name'],
                dp['vat_number'],
                dp['service_type'],
                dp['address'],
                dp['phone_number'],
                dp['username'],
                hash_password(dp['password'])
            ))
            print(f"[SQLite] Creato professionista demo -> username: '{dp['username']}', ditta: '{dp['company_name']}'")
            
            if home_id_demo:
                now_iso = datetime.now().isoformat()
                cursor.execute("""
                    INSERT INTO interventions (id, professional_id, homeowner_id, job_date, rating, description, punctuality_rating, quality_rating, reliability_score)
                    VALUES (?, ?, ?, ?, 5, ?, 5, 5, 5.0)
                """, (str(uuid.uuid4()), pro_uuid, home_id_demo, now_iso, dp['review']))
                
                cursor.execute("""
                    INSERT INTO tickets (id, user_id, professional_id, category, zone, diagnosis, suggested_parts, urgency, status, created_at)
                    VALUES (?, ?, ?, ?, 'Milano Centro', ?, ?, 'Urgente 24h', 'in_progress', ?)
                """, (str(uuid.uuid4()), home_id_demo, pro_uuid, dp['cat'], dp['ticket_diag'], dp['ticket_parts'], now_iso))

    # Inserimento ticket di esempio per il professionista idraulico se la tabella tickets è vuota
    cursor.execute("SELECT COUNT(*) FROM tickets")
    if cursor.fetchone()[0] == 0:
        cursor.execute("SELECT id FROM users WHERE username = 'pro' AND account_type = 'professional'")
        pro_user = cursor.fetchone()
        
        if pro_user and home_id_demo:
            pro_id = pro_user[0]
            now_iso = datetime.now().isoformat()
            
            cursor.execute("""
                INSERT INTO tickets (id, user_id, professional_id, category, zone, diagnosis, suggested_parts, urgency, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                str(uuid.uuid4()), home_id_demo, pro_id, 'Idraulica', 'Milano Centro (Duomo - Brera)',
                'Anomalia valvola di sicurezza pressione caldaia e perdita attiva sotto collettore. Pressione circuito a 2.8 bar con gocciolamento continuo.',
                'Valvola di sicurezza a molla 3 bar (1/2" M-F), Guarnizioni in fibra aramidica alta temp, Manometro radiale 0-4 bar, Chiave a rullino 250mm',
                'Alta (< 2 ore)', 'pending', now_iso
            ))
            
            cursor.execute("""
                INSERT INTO tickets (id, user_id, professional_id, category, zone, diagnosis, suggested_parts, urgency, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                str(uuid.uuid4()), home_id_demo, pro_id, 'Idraulica', 'Milano Centro (Cairoli - Cordusio)',
                'Sostituzione cartuccia miscelatore doccia con trafilamento continuo e calcare accumulato su testina termostatica.',
                'Cartuccia ceramica 35mm ricambio universale, Chiave esagonale 3mm, Set O-ring EPDM',
                'Media (< 24 ore)', 'in_progress', now_iso
            ))
            print("[SQLite] Inseriti ticket dimostrativi per il professionista 'pro'")
            
    conn.commit()
    conn.close()
    # Inizializza o sincronizza l'archivio rapido jobs.json
    init_jobs_file()

# =====================================================================
# GESTIONE JOBS IN JSON (jobs.json per massima velocità di I/O e cache)
# =====================================================================

# Mapping stati per la minimizzazione dei token nel file jobs.json
STATUS_MAP_TO_COMPACT = {'completed': 'comp', 'pending': 'pend', 'in_progress': 'prog', 'rejected': 'rej', 'accepted': 'acc'}
STATUS_MAP_FROM_COMPACT = {v: k for k, v in STATUS_MAP_TO_COMPACT.items()}

def to_compact_job(j):
    """
    Converte un dizionario lavoro nel formato ultra-compatto a token minimi per jobs.json.
    Elimina chiavi duplicate, valori nulli/predefiniti e spaziature inutili.
    """
    if not isinstance(j, dict):
        return j
        
    c = {'id': j.get('id')}
    t = j.get('type') or j.get('job_type') or ('i' if j.get('t') == 'i' else 't')
    is_int = (t in ('intervention', 'i'))
    c['t'] = 'i' if is_int else 't'
    
    raw_st = j.get('st') or j.get('status') or ('comp' if is_int else 'pend')
    c['st'] = STATUS_MAP_TO_COMPACT.get(raw_st, raw_st)
    
    pid = j.get('pid') or j.get('professional_id')
    if pid:
        c['pid'] = pid
        
    uid = j.get('uid') or j.get('homeowner_id') or j.get('user_id')
    if uid:
        c['uid'] = uid
        
    name = j.get('name') or j.get('client_name')
    if name and name != 'Cliente':
        c['name'] = name
        
    dt = j.get('dt') or j.get('job_date') or j.get('created_at') or j.get('date') or ''
    if hasattr(dt, 'isoformat'):
        dt = dt.isoformat()
    if isinstance(dt, str) and '.' in dt:
        dt = dt.split('.')[0]
    if dt:
        c['dt'] = dt
        
    cat = j.get('cat') or j.get('category')
    if cat and cat != 'Manutenzione':
        c['cat'] = cat
        
    zone = j.get('zone')
    if zone and zone != 'Milano Centro':
        c['zone'] = zone
        
    desc = j.get('desc') or j.get('description') or ''
    diag = j.get('diag') or j.get('diagnosis') or ''
    
    if desc:
        c['desc'] = desc
    if diag and diag != desc:
        c['diag'] = diag
    elif diag and not desc:
        c['desc'] = diag
        
    parts = j.get('parts') or j.get('suggested_parts')
    if parts:
        c['parts'] = parts
        
    urg = j.get('urg') or j.get('urgency')
    if urg and urg != 'standard':
        c['urg'] = urg
        
    r = j.get('r') if 'r' in j else j.get('rating')
    if r is not None:
        c['r'] = r
        
    q = j.get('q') if 'q' in j else j.get('quality_rating')
    if q is not None:
        c['q'] = q
        
    p = j.get('p') if 'p' in j else j.get('punctuality_rating')
    if p is not None:
        c['p'] = p
        
    rel = j.get('rel') if 'rel' in j else j.get('reliability_score')
    if rel is not None:
        c['rel'] = round(float(rel), 2)
        
    tid = j.get('tid') or j.get('ticket_id')
    if tid:
        c['tid'] = tid
        
    return c

def normalize_job_from_compact(c):
    """
    Espande un record compatte nel formato standard ricco con tutte le chiavi canoniche.
    Garantisce il 100% di compatibilità con tutte le API, filtri e frontend.
    """
    if not isinstance(c, dict):
        return c
    # Se ha già la struttura ricca completa, restituiscila
    if 'job_type' in c and 'homeowner_id' in c:
        return c
        
    is_int = (c.get('t') == 'i' or c.get('type') == 'intervention')
    raw_st = c.get('st') or c.get('status') or ('comp' if is_int else 'pend')
    status = STATUS_MAP_FROM_COMPACT.get(raw_st, raw_st)
    
    dt = c.get('dt') or c.get('job_date') or c.get('created_at') or c.get('date') or ''
    cat = c.get('cat') or c.get('category') or 'Manutenzione'
    zone = c.get('zone') or 'Milano Centro'
    desc = c.get('desc') or c.get('description') or ''
    diag = c.get('diag') or c.get('diagnosis') or (desc if not is_int else '')
    uid = c.get('uid') or c.get('homeowner_id') or c.get('user_id')
    pid = c.get('pid') or c.get('professional_id')
    name = c.get('name') or c.get('client_name') or 'Cliente'
    
    r = c.get('r') if 'r' in c else c.get('rating')
    q = c.get('q') if 'q' in c else c.get('quality_rating')
    p = c.get('p') if 'p' in c else c.get('punctuality_rating')
    rel = c.get('rel') if 'rel' in c else c.get('reliability_score')
    tid = c.get('tid') or c.get('ticket_id')
    parts = c.get('parts') or c.get('suggested_parts') or ''
    urg = c.get('urg') or c.get('urgency') or 'standard'

    return {
        'id': c.get('id', ''),
        'type': 'intervention' if is_int else 'ticket',
        'job_type': 'intervention' if is_int else 'work_order',
        'status': status,
        'professional_id': pid,
        'homeowner_id': uid,
        'user_id': uid,
        'client_name': name,
        'job_date': dt,
        'created_at': dt,
        'date': dt,
        'rating': r,
        'quality_rating': q,
        'punctuality_rating': p,
        'reliability_score': round(float(rel), 2) if rel is not None else None,
        'description': desc,
        'category': cat,
        'zone': zone,
        'diagnosis': diag,
        'suggested_parts': parts,
        'urgency': urg,
        'ticket_id': tid
    }

def save_jobs_to_file(jobs_list):
    """
    Salva la lista di lavori in jobs.json con il minimo consumo di token:
    chiavi compatte, niente valori null/ridondanti, separatori minificati senza spazi.
    """
    global _jobs_cache
    os.makedirs(JSONS_DIR, exist_ok=True)
    compact_list = [to_compact_job(j) for j in jobs_list]
    normalized_list = [normalize_job_from_compact(c) for c in compact_list]
    
    with _jobs_lock:
        _jobs_cache = normalized_list
        tmp_file = JOBS_FILE + '.tmp'
        with open(tmp_file, 'w', encoding='utf-8') as f:
            json.dump(compact_list, f, separators=(',', ':'), ensure_ascii=False)
        os.replace(tmp_file, JOBS_FILE)

def sync_jobs_with_db():
    """Sincronizza e popola jobs.json con tutti i record di interventi e tickets esistenti in SQLite."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("""
        SELECT i.id, i.professional_id, i.homeowner_id, i.job_date, i.rating, i.description,
               i.punctuality_rating, i.quality_rating, i.reliability_score,
               u.first_name, u.last_name, u.zone, u.city,
               p.service_type
        FROM interventions i
        LEFT JOIN users u ON i.homeowner_id = u.id
        LEFT JOIN users p ON i.professional_id = p.id
        ORDER BY i.job_date DESC
    """)
    int_rows = cursor.fetchall()
    
    cursor.execute("""
        SELECT t.id, t.user_id, t.professional_id, t.category, t.zone, t.diagnosis,
               t.suggested_parts, t.urgency, t.status, t.created_at,
               u.first_name, u.last_name
        FROM tickets t
        LEFT JOIN users u ON t.user_id = u.id
        ORDER BY t.created_at DESC
    """)
    ticket_rows = cursor.fetchall()
    conn.close()
    
    st_category_map = {
        'plumber': 'Idraulica',
        'electrician': 'Elettricità',
        'gardener': 'Giardinaggio',
        'mason': 'Muratura',
        'tv_technician': 'Antenna & TV',
        'carpenter': 'Fabbro',
        'painter': 'Tinteggiatura'
    }
    
    jobs = []
    
    # Interventi (lavori completati e valutati)
    for r in int_rows:
        client_name = f"{r[9] or ''} {r[10] or ''}".strip() or 'Cliente'
        assigned_cat = st_category_map.get(r[13]) or 'Manutenzione'
        jobs.append({
            'id': r[0],
            'type': 'intervention',
            'job_type': 'intervention',
            'status': 'completed',
            'professional_id': r[1],
            'homeowner_id': r[2],
            'user_id': r[2],
            'client_name': client_name,
            'job_date': r[3],
            'created_at': r[3],
            'date': r[3],
            'rating': r[4],
            'description': r[5] or '',
            'punctuality_rating': r[6] if r[6] is not None else 5,
            'quality_rating': r[7] if r[7] is not None else 5,
            'reliability_score': round(r[8], 2) if r[8] is not None else 5.0,
            'category': assigned_cat,
            'zone': r[11] or 'Milano Centro'
        })
        
    # Tickets (ordini di lavoro)
    for t in ticket_rows:
        client_name = f"{t[10] or ''} {t[11] or ''}".strip() or 'Cliente'
        if not any(j['id'] == t[0] for j in jobs):
            jobs.append({
                'id': t[0],
                'type': 'ticket',
                'job_type': 'work_order',
                'status': t[8] or 'pending',
                'professional_id': t[2],
                'homeowner_id': t[1],
                'user_id': t[1],
                'client_name': client_name,
                'job_date': t[9],
                'created_at': t[9],
                'date': t[9],
                'category': t[3] or 'Manutenzione',
                'zone': t[4] or 'Milano Centro',
                'diagnosis': t[5] or '',
                'suggested_parts': t[6] or '',
                'urgency': t[7] or 'standard',
                'description': t[5] or '',
                'rating': None,
                'punctuality_rating': None,
                'quality_rating': None,
                'reliability_score': None
            })
            
    save_jobs_to_file(jobs)
    return load_jobs_from_file()

def load_jobs_from_file():
    """Carica i lavori dal file jobs.json (con cache in-memory per velocità massima e token minimi)."""
    global _jobs_cache
    if _jobs_cache is not None:
        return list(_jobs_cache)
        
    with _jobs_lock:
        if _jobs_cache is not None:
            return list(_jobs_cache)
            
        if os.path.exists(JOBS_FILE) and os.path.getsize(JOBS_FILE) > 0:
            try:
                with open(JOBS_FILE, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        _jobs_cache = [normalize_job_from_compact(j) for j in data]
                        return list(_jobs_cache)
            except Exception as e:
                print(f"[Storage] Errore lettura jobs.json: {e}")
                
        _jobs_cache = sync_jobs_with_db()
        return list(_jobs_cache)

def save_job(job_dict):
    """Aggiunge o aggiorna un lavoro nel file jobs.json con normalizzazione e serializzazione compatta."""
    jobs = load_jobs_from_file()
    norm_dict = normalize_job_from_compact(job_dict) if ('t' in job_dict and 'job_type' not in job_dict) else dict(job_dict)
    job_id = norm_dict.get('id')
    
    updated = False
    for i, j in enumerate(jobs):
        if j.get('id') == job_id:
            jobs[i] = {**j, **norm_dict}
            updated = True
            break
            
    if not updated:
        jobs.insert(0, norm_dict)
        
    save_jobs_to_file(jobs)
    return norm_dict

def update_job_status(job_id, new_status, professional_id=None):
    """Aggiorna lo stato di un lavoro nel file jobs.json."""
    jobs = load_jobs_from_file()
    target_job = None
    for j in jobs:
        if j.get('id') == job_id:
            j['status'] = new_status
            if professional_id:
                j['professional_id'] = professional_id
            target_job = j
            break
    if target_job:
        save_jobs_to_file(jobs)
    return target_job

def delete_jobs_for_user(user_id):
    """Elimina i lavori associati a un utente da jobs.json."""
    jobs = load_jobs_from_file()
    filtered = [
        j for j in jobs 
        if j.get('homeowner_id') != user_id and j.get('user_id') != user_id and j.get('professional_id') != user_id
    ]
    save_jobs_to_file(filtered)

def init_jobs_file():
    """Inizializza jobs.json sincronizzandolo con SQLite se vuoto o non esistente."""
    os.makedirs(JSONS_DIR, exist_ok=True)
    if not os.path.exists(JOBS_FILE) or os.path.getsize(JOBS_FILE) == 0:
        print(f"[Storage] Inizializzazione archivio rapido lavori: {JOBS_FILE}")
        sync_jobs_with_db()
    else:
        load_jobs_from_file()

def calculate_reliability_score(prof_id, conn=None):
    """
    Calcola il Dynamic Reliability Score per un professionista secondo la formula:
    Score = (Qualità * 0.6) + (Puntualità * 0.4) - Penalità Rifiuti
    I dati vengono elaborati a velocità massima tramite l'archivio cache jobs.json.
    """
    jobs = load_jobs_from_file()
    
    pro_completed = [
        j for j in jobs 
        if j.get('professional_id') == prof_id 
        and (j.get('status') == 'completed' or j.get('type') == 'intervention')
        and j.get('quality_rating') is not None
    ]
    
    total_jobs = len(pro_completed)
    if total_jobs > 0:
        avg_quality = sum(float(j['quality_rating']) for j in pro_completed) / total_jobs
        avg_punctuality = sum(float(j['punctuality_rating']) for j in pro_completed) / total_jobs
        base_score = (avg_quality * 0.6) + (avg_punctuality * 0.4)
    else:
        avg_quality = 5.0
        avg_punctuality = 5.0
        base_score = 5.0
        
    rejected_count = sum(
        1 for j in jobs 
        if j.get('professional_id') == prof_id and j.get('status') == 'rejected'
    )
    
    # Penalità per rifiuti/cancellazioni (0.2 punti ciascuno, max 2.0)
    penalty = min(2.0, rejected_count * 0.2)
    final_score = round(max(1.0, min(5.0, base_score - penalty)), 2)
    
    return {
        'reliabilityScore': final_score,
        'avgQuality': round(avg_quality, 1),
        'avgPunctuality': round(avg_punctuality, 1),
        'penalty': round(penalty, 2),
        'rejectedCount': rejected_count,
        'totalJobs': total_jobs
    }

# Inizializza il DB all'avvio
init_db()

@app.route('/')
def index():
    """Serve la pagina frontend ui.html direttamente."""
    frontend_dir = os.path.join(PROJECT_ROOT, 'frontend')
    return send_from_directory(frontend_dir, 'ui.html')

@app.route('/<path:filename>')
def serve_static(filename):
    """Serve file statici (css, js, immagini) dalla cartella frontend."""
    frontend_dir = os.path.join(PROJECT_ROOT, 'frontend')
    filepath = os.path.join(frontend_dir, filename)
    if os.path.isfile(filepath):
        return send_from_directory(frontend_dir, filename)
    return jsonify({'error': 'Not found'}), 404

@app.route('/signup', methods=['POST'])
def signup():
    """Registrazione nuovo utente (homeowner, professional o admin) in SQLite con profilo geografico."""
    data = request.json or {}
    username = data.get('username')
    password = data.get('password')
    acc_type = data.get('accountType', 'homeowner')
    zone = data.get('zone') or 'Milano Centro'
    city = data.get('city') or 'Milano'

    if not username or not password:
        return jsonify({'error': 'Username e password sono obbligatori'}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        user_id = str(uuid.uuid4())
        
        if acc_type == 'homeowner':
            cursor.execute("""
                INSERT INTO users (id, account_type, first_name, last_name, dob, address, username, password_hash, zone, city) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                user_id, acc_type,
                data.get('firstName'), data.get('lastName'),
                data.get('dob'), data.get('address') or '',
                username, hash_password(password),
                zone, city
            ))
        elif acc_type == 'professional':
            cursor.execute("""
                INSERT INTO users (id, account_type, company_name, vat_number, service_type, address, phone_number, username, password_hash, zone, city) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                user_id, acc_type,
                data.get('companyName'), data.get('vatNumber'),
                data.get('serviceType'), data.get('address') or '',
                data.get('phoneNumber'), username, hash_password(password),
                zone, city
            ))
        elif acc_type == 'admin':
            cursor.execute("""
                INSERT INTO users (id, account_type, first_name, last_name, address, username, password_hash, zone, city) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                user_id, acc_type,
                data.get('firstName', 'Admin'), data.get('lastName', 'User'),
                data.get('address', 'System'), username, hash_password(password),
                zone, city
            ))
        else:
            return jsonify({'error': f'Tipo di account non valido: {acc_type}'}), 400
            
        conn.commit()
        return jsonify({
            'message': 'Utente creato con successo',
            'userId': user_id,
            'accountType': acc_type,
            'username': username,
            'zone': zone,
            'city': city
        }), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Username già in uso'}), 400
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/login', methods=['POST'])
def login():
    """Autenticazione utente con verifica credenziali su SQLite."""
    data = request.json or {}
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({'error': 'Username e password sono obbligatori'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, account_type, username, zone, city FROM users WHERE username=? AND password_hash=?",
        (username, hash_password(password))
    )
    user = cursor.fetchone()
    conn.close()

    if user:
        return jsonify({
            'message': 'Login effettuato con successo',
            'userId': user[0],
            'accountType': user[1],
            'username': user[2],
            'zone': user[3] or 'Milano Centro',
            'city': user[4] or 'Milano'
        }), 200
    return jsonify({'error': 'Credenziali non valide'}), 401

@app.route('/profile/<user_id>', methods=['GET'])
def get_profile(user_id):
    """Recupera il profilo di un utente con dettagli geografici e metriche di attività."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, account_type, first_name, last_name, dob, company_name, vat_number, service_type, address, phone_number, username, zone, city FROM users WHERE id=? OR username=?",
        (user_id, user_id)
    )
    user = cursor.fetchone()
    
    if not user:
        conn.close()
        return jsonify({'error': 'Utente non trovato'}), 404

    actual_user_id = user[0]
    acc_type = user[1]
    stats = {}
    
    if acc_type == 'homeowner':
        cursor.execute("SELECT COUNT(*) FROM tickets WHERE user_id = ?", (actual_user_id,))
        stats['totalTickets'] = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM interventions WHERE homeowner_id = ?", (actual_user_id,))
        stats['totalInterventions'] = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM favorites WHERE user_id = ?", (actual_user_id,))
        stats['totalFavorites'] = cursor.fetchone()[0]
    elif acc_type == 'professional':
        stats = calculate_reliability_score(actual_user_id)
    elif acc_type == 'admin':
        cursor.execute("SELECT COUNT(*) FROM users")
        stats['totalUsers'] = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM tickets")
        stats['totalTickets'] = cursor.fetchone()[0]

    conn.close()

    return jsonify({
        'id': user[0],
        'accountType': user[1],
        'firstName': user[2] or '',
        'lastName': user[3] or '',
        'dob': user[4] or '',
        'companyName': user[5] or '',
        'vatNumber': user[6] or '',
        'serviceType': user[7] or '',
        'address': user[8] or '',
        'phoneNumber': user[9] or '',
        'username': user[10] or '',
        'zone': user[11] or 'Milano Centro',
        'city': user[12] or 'Milano',
        'stats': stats
    }), 200

@app.route('/profile/<user_id>', methods=['PUT', 'DELETE'])
def manage_profile(user_id):
    """Aggiorna o elimina un utente."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT id FROM users WHERE id=? OR username=?", (user_id, user_id))
    user_row = cursor.fetchone()
    if not user_row:
        conn.close()
        return jsonify({'error': 'Utente non trovato'}), 404
    actual_user_id = user_row[0]
    
    if request.method == 'PUT':
        data = request.json or {}
        acc_type = data.get('accountType')
        zone = data.get('zone') or 'Milano Centro'
        city = data.get('city') or 'Milano'
        new_password = data.get('password')
        try:
            if acc_type == 'homeowner':
                if new_password:
                    cursor.execute(
                        "UPDATE users SET first_name=?, last_name=?, dob=?, address=?, phone_number=?, username=?, zone=?, city=?, password_hash=? WHERE id=?", 
                        (data.get('firstName'), data.get('lastName'), data.get('dob'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, hash_password(new_password), actual_user_id)
                    )
                else:
                    cursor.execute(
                        "UPDATE users SET first_name=?, last_name=?, dob=?, address=?, phone_number=?, username=?, zone=?, city=? WHERE id=?", 
                        (data.get('firstName'), data.get('lastName'), data.get('dob'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, actual_user_id)
                    )
            elif acc_type == 'admin':
                if new_password:
                    cursor.execute(
                        "UPDATE users SET first_name=?, last_name=?, address=?, phone_number=?, username=?, zone=?, city=?, password_hash=? WHERE id=?", 
                        (data.get('firstName'), data.get('lastName'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, hash_password(new_password), actual_user_id)
                    )
                else:
                    cursor.execute(
                        "UPDATE users SET first_name=?, last_name=?, address=?, phone_number=?, username=?, zone=?, city=? WHERE id=?", 
                        (data.get('firstName'), data.get('lastName'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, actual_user_id)
                    )
            else:
                if new_password:
                    cursor.execute(
                        "UPDATE users SET company_name=?, vat_number=?, service_type=?, address=?, phone_number=?, username=?, zone=?, city=?, password_hash=? WHERE id=?", 
                        (data.get('companyName'), data.get('vatNumber'), data.get('serviceType'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, hash_password(new_password), actual_user_id)
                    )
                else:
                    cursor.execute(
                        "UPDATE users SET company_name=?, vat_number=?, service_type=?, address=?, phone_number=?, username=?, zone=?, city=? WHERE id=?", 
                        (data.get('companyName'), data.get('vatNumber'), data.get('serviceType'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, actual_user_id)
                    )
            conn.commit()
            return jsonify({'message': 'Profilo aggiornato con successo'}), 200
        except sqlite3.IntegrityError:
            return jsonify({'error': 'Username già in uso'}), 400
        finally:
            conn.close()
            
    elif request.method == 'DELETE':
        try:
            cursor.execute("DELETE FROM chats WHERE user_id=?", (actual_user_id,))
            cursor.execute("DELETE FROM favorites WHERE user_id=? OR professional_id=?", (actual_user_id, actual_user_id))
            cursor.execute("DELETE FROM interventions WHERE professional_id=? OR homeowner_id=?", (actual_user_id, actual_user_id))
            cursor.execute("DELETE FROM tickets WHERE user_id=? OR professional_id=?", (actual_user_id, actual_user_id))
            cursor.execute("DELETE FROM users WHERE id=?", (actual_user_id,))
            conn.commit()
            # Rimuove anche i record associati in jobs.json
            delete_jobs_for_user(actual_user_id)
            return jsonify({'message': 'Account eliminato con successo'}), 200
        except Exception as e:
            return jsonify({'error': str(e)}), 500
        finally:
            conn.close()

@app.route('/professionals', methods=['GET'])
def get_professionals():
    """
    Recupera i professionisti ordinati per Dynamic Reliability Score decrescente.
    Score = (Qualità * 0.6) + (Puntualità * 0.4) - Penalità Rifiuti.
    """
    service_type = request.args.get('service_type')
    zone = request.args.get('zone')
    conn = get_db_connection()
    cursor = conn.cursor()
    
    query = """
        SELECT u.id, u.company_name, u.service_type, u.address, u.phone_number, u.zone, u.city
        FROM users u
        WHERE u.account_type = 'professional'
    """
    params = []
    if service_type:
        query += " AND u.service_type = ?"
        params.append(service_type)
    if zone:
        query += " AND u.zone = ?"
        params.append(zone)
        
    cursor.execute(query, params)
    pros = cursor.fetchall()
    
    result = []
    for p in pros:
        prof_id = p[0]
        score_data = calculate_reliability_score(prof_id, conn)
        result.append({
            'id': p[0],
            'companyName': p[1],
            'serviceType': p[2],
            'address': p[3],
            'phoneNumber': p[4],
            'zone': p[5] or 'Milano Centro',
            'city': p[6] or 'Milano',
            'reliabilityScore': score_data['reliabilityScore'],
            'avgQuality': score_data['avgQuality'],
            'avgPunctuality': score_data['avgPunctuality'],
            'penalty': score_data['penalty'],
            'rejectedCount': score_data['rejectedCount'],
            'reviewCount': score_data['totalJobs'],
            'avgRating': score_data['reliabilityScore']
        })
    
    conn.close()
    
    # Ordinamento per Dynamic Reliability Score meritocratico
    result.sort(key=lambda x: (x['reliabilityScore'], x['reviewCount']), reverse=True)
    return jsonify(result), 200

@app.route('/favorites/<user_id>', methods=['GET', 'POST', 'DELETE'])
def manage_favorites(user_id):
    """Gestione dei professionisti preferiti da un homeowner."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    if request.method == 'GET':
        cursor.execute("""
            SELECT u.id, u.company_name, u.service_type, u.address, u.phone_number, u.zone, u.city
            FROM favorites f 
            JOIN users u ON f.professional_id = u.id 
            WHERE f.user_id = ?
        """, (user_id,))
        favs = cursor.fetchall()
        
        result = []
        for p in favs:
            score_data = calculate_reliability_score(p[0], conn)
            result.append({
                'id': p[0], 'companyName': p[1], 'serviceType': p[2], 'address': p[3],
                'phoneNumber': p[4], 'zone': p[5] or 'Milano Centro', 'city': p[6] or 'Milano',
                'reliabilityScore': score_data['reliabilityScore'],
                'avgRating': score_data['reliabilityScore'],
                'reviewCount': score_data['totalJobs']
            })
        conn.close()
        return jsonify(result), 200
        
    elif request.method == 'POST':
        data = request.json or {}
        prof_id = data.get('professionalId')
        try:
            cursor.execute("INSERT INTO favorites (user_id, professional_id) VALUES (?, ?)", (user_id, prof_id))
            conn.commit()
            return jsonify({'message': 'Aggiunto ai preferiti'}), 201
        except sqlite3.IntegrityError:
            return jsonify({'message': 'Già presente nei preferiti'}), 200
        finally:
            conn.close()
            
    elif request.method == 'DELETE':
        data = request.json or {}
        prof_id = data.get('professionalId')
        cursor.execute("DELETE FROM favorites WHERE user_id=? AND professional_id=?", (user_id, prof_id))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Rimosso dai preferiti'}), 200

@app.route('/interventions', methods=['POST'])
def add_intervention():
    """
    Aggiunge una recensione o registrazione intervento valutando Qualità e Puntualità.
    Salva il lavoro nel file jobs.json per massima velocità di I/O e aggiorna SQLite.
    Formula: Score = (Qualità * 0.6) + (Puntualità * 0.4)
    """
    data = request.json or {}
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        int_id = str(uuid.uuid4())
        
        prof_id = data.get('professionalId')
        home_id = data.get('homeownerId')
        quality_rating = int(data.get('qualityRating') or data.get('rating') or 5)
        punctuality_rating = int(data.get('punctualityRating') or data.get('rating') or 5)
        rel_score = round((quality_rating * 0.6) + (punctuality_rating * 0.4), 2)
        overall_rating = round((quality_rating + punctuality_rating) / 2)
        now_iso = datetime.now().isoformat()
        desc = data.get('description', '')
        ticket_id = data.get('ticketId')
        
        cursor.execute("""
            INSERT INTO interventions (id, professional_id, homeowner_id, job_date, rating, description, punctuality_rating, quality_rating, reliability_score) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            int_id, 
            prof_id, 
            home_id, 
            now_iso, 
            overall_rating, 
            desc,
            punctuality_rating,
            quality_rating,
            rel_score
        ))
        
        cursor.execute("SELECT first_name, last_name, zone FROM users WHERE id = ?", (home_id,))
        u_row = cursor.fetchone()
        client_name = f"{u_row[0] or ''} {u_row[1] or ''}".strip() if u_row else 'Cliente'
        client_zone = u_row[2] if u_row and u_row[2] else 'Milano Centro'
        
        if ticket_id:
            cursor.execute("UPDATE tickets SET status = 'completed' WHERE id = ?", (ticket_id,))
        
        conn.commit()
        conn.close()
        
        # Salva il lavoro nel file jobs.json per persistenza rapida
        job_record = {
            'id': int_id,
            'type': 'intervention',
            'job_type': 'intervention',
            'status': 'completed',
            'professional_id': prof_id,
            'homeowner_id': home_id,
            'user_id': home_id,
            'client_name': client_name,
            'job_date': now_iso,
            'created_at': now_iso,
            'date': now_iso,
            'rating': overall_rating,
            'quality_rating': quality_rating,
            'punctuality_rating': punctuality_rating,
            'reliability_score': rel_score,
            'description': desc,
            'category': data.get('category', 'Manutenzione'),
            'zone': client_zone,
            'ticket_id': ticket_id
        }
        save_job(job_record)
        
        if ticket_id:
            update_job_status(ticket_id, 'completed')
        
        new_score = calculate_reliability_score(prof_id)
        return jsonify({
            'message': 'Lavoro e recensione salvati con successo in jobs.json',
            'interventionId': int_id,
            'jobId': int_id,
            'reliabilityScore': new_score['reliabilityScore'],
            'scoreData': new_score
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/dashboard/<prof_id>', methods=['GET'])
def get_dashboard(prof_id):
    """
    Restituisce metriche avanzate del Dynamic Reputation System, Profilo Geografico,
    Work Orders / Tickets e cronologia interventi letti da jobs.json per massima velocità.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Dati profilo del professionista
    cursor.execute("""
        SELECT company_name, service_type, address, phone_number, zone, city, username
        FROM users WHERE id = ?
    """, (prof_id,))
    user_row = cursor.fetchone()
    conn.close()
    
    profile_info = {
        'companyName': user_row[0] if user_row else 'Professionista',
        'serviceType': user_row[1] if user_row else 'Generale',
        'address': user_row[2] if user_row else '',
        'phoneNumber': user_row[3] if user_row else '',
        'zone': user_row[4] if (user_row and user_row[4]) else 'Milano Centro',
        'city': user_row[5] if (user_row and user_row[5]) else 'Milano',
        'username': user_row[6] if user_row else ''
    }
    
    # Calcolo metriche ultra-rapido da jobs.json
    score_data = calculate_reliability_score(prof_id)
    all_jobs = load_jobs_from_file()
    
    # Cronologia interventi per questo professionista
    pro_interventions = [
        j for j in all_jobs
        if j.get('professional_id') == prof_id 
        and (j.get('status') == 'completed' or j.get('type') == 'intervention')
        and j.get('quality_rating') is not None
    ]
    pro_interventions.sort(key=lambda x: x.get('job_date') or x.get('created_at') or '', reverse=True)
    
    # Tickets assegnati o disponibili per la zona del professionista
    pro_tickets = [
        j for j in all_jobs
        if (j.get('type') in ('ticket', 'work_order') or j.get('diagnosis')) and
           (j.get('professional_id') == prof_id or (not j.get('professional_id') and j.get('zone') == profile_info['zone']))
    ]
    status_order = {'pending': 1, 'in_progress': 2, 'accepted': 3, 'completed': 4, 'rejected': 5}
    pro_tickets.sort(key=lambda t: (status_order.get(t.get('status', 'pending'), 4), t.get('created_at') or ''), reverse=False)
    
    tickets_formatted = [{
        'id': t.get('id'),
        'userId': t.get('user_id') or t.get('homeowner_id'),
        'category': t.get('category', 'Manutenzione'),
        'zone': t.get('zone', profile_info['zone']),
        'diagnosis': t.get('diagnosis', t.get('description', '')),
        'suggestedParts': t.get('suggested_parts', ''),
        'urgency': t.get('urgency', 'standard'),
        'status': t.get('status', 'pending'),
        'createdAt': t.get('created_at') or t.get('job_date'),
        'clientName': t.get('client_name') or 'Cliente',
        'clientPhone': 'N/D',
        'clientAddress': t.get('zone') or 'Area Pilota Milano'
    } for t in pro_tickets]
    
    history_formatted = [{
        'date': h.get('job_date') or h.get('created_at'),
        'rating': h.get('rating', 5),
        'qualityRating': h.get('quality_rating', 5),
        'punctualityRating': h.get('punctuality_rating', 5),
        'reliabilityScore': round(h.get('reliability_score', 5.0), 2),
        'description': h.get('description', ''),
        'clientName': h.get('client_name') or 'Cliente'
    } for h in pro_interventions]
    
    return jsonify({
        'reliability': score_data,
        'avgRating': score_data['reliabilityScore'],
        'totalJobs': score_data['totalJobs'],
        'profile': profile_info,
        'tickets': tickets_formatted,
        'history': history_formatted
    }), 200

@app.route('/api/tickets', methods=['GET', 'POST'])
def handle_tickets():
    """Creazione e consultazione ticket / work orders con salvataggio nel file jobs.json e SQLite."""
    if request.method == 'POST':
        data = request.json or {}
        ticket_id = str(uuid.uuid4())
        user_id = data.get('userId')
        prof_id = data.get('professionalId')
        job_id = data.get('jobId')
        category = data.get('category', 'Manutenzione')
        zone = data.get('zone', 'Milano Centro')
        diagnosis = data.get('diagnosis', '')
        suggested_parts = data.get('suggestedParts', '')
        suggested_tools = data.get('suggestedTools', '')
        urgency = data.get('urgency', 'standard')
        status = data.get('status', 'confirmed')  # Default confermato dall'utente
        created_at = datetime.now().isoformat()
        
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Se non è specificato un professionista, auto-assegna al professionista con Reliability Score più alto
        prof_name = 'In attesa di assegnazione'
        if not prof_id:
            cursor.execute("""
                SELECT id FROM users
                WHERE account_type = 'professional' AND zone = ?
            """, (zone,))
            candidates = [r[0] for r in cursor.fetchall()]
            if candidates:
                best_id = None
                best_score = -1.0
                for cand in candidates:
                    sc = calculate_reliability_score(cand)['reliabilityScore']
                    if sc > best_score:
                        best_score = sc
                        best_id = cand
                prof_id = best_id

        if prof_id:
            cursor.execute("SELECT first_name, last_name, company_name FROM users WHERE id = ?", (prof_id,))
            p_row = cursor.fetchone()
            if p_row:
                prof_name = f"{p_row[0] or ''} {p_row[1] or ''}".strip() or p_row[2] or 'Professionista Assegnato'

        cursor.execute("SELECT first_name, last_name FROM users WHERE id = ?", (user_id,))
        u_row = cursor.fetchone()
        client_name = f"{u_row[0] or ''} {u_row[1] or ''}".strip() if u_row else 'Cliente'
        
        cursor.execute("""
            INSERT INTO tickets (id, user_id, professional_id, category, zone, diagnosis, suggested_parts, suggested_tools, job_id, urgency, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (ticket_id, user_id, prof_id, category, zone, diagnosis, suggested_parts, suggested_tools, job_id, urgency, status, created_at))
        conn.commit()
        conn.close()
        
        # Salva l'ordine di lavoro nel file jobs.json
        job_ticket = {
            'id': ticket_id,
            'job_id': job_id,
            'type': 'ticket',
            'job_type': 'work_order',
            'status': status,
            'professional_id': prof_id,
            'professional_name': prof_name,
            'homeowner_id': user_id,
            'user_id': user_id,
            'client_name': client_name,
            'job_date': created_at,
            'created_at': created_at,
            'date': created_at,
            'category': category,
            'zone': zone,
            'diagnosis': diagnosis,
            'suggested_parts': suggested_parts,
            'suggested_tools': suggested_tools,
            'urgency': urgency,
            'description': diagnosis,
            'rating': None,
            'quality_rating': None,
            'punctuality_rating': None,
            'reliability_score': None
        }
        save_job(job_ticket)
        
        return jsonify({
            'message': 'Ticket confermato e registrato con successo nella bacheca utente e in jobs.json',
            'ticketId': ticket_id,
            'ticket': {
                'id': ticket_id,
                'jobId': job_id,
                'userId': user_id,
                'clientName': client_name,
                'professionalId': prof_id,
                'professionalName': prof_name,
                'category': category,
                'zone': zone,
                'diagnosis': diagnosis,
                'suggestedParts': suggested_parts,
                'suggestedTools': suggested_tools,
                'urgency': urgency,
                'status': status,
                'createdAt': created_at
            },
            'assignedProfessionalId': prof_id,
            'status': status
        }), 201
        
    elif request.method == 'GET':
        prof_id = request.args.get('professional_id')
        user_id = request.args.get('user_id')
        status = request.args.get('status')
        zone = request.args.get('zone')
        
        # Se richiesta specifica per un utente (homeowner), interroga SQLite con join professionale
        if user_id:
            conn = get_db_connection()
            cursor = conn.cursor()
            cursor.execute("""
                SELECT t.id, t.user_id, t.professional_id, t.category, t.zone, t.diagnosis,
                       t.suggested_parts, t.urgency, t.status, t.created_at, t.job_id, t.suggested_tools,
                       p.first_name, p.last_name, p.company_name, p.phone_number
                FROM tickets t
                LEFT JOIN users p ON t.professional_id = p.id
                WHERE t.user_id = ?
                ORDER BY t.created_at DESC
            """, (user_id,))
            rows = cursor.fetchall()
            conn.close()
            
            user_tickets = []
            for r in rows:
                p_name = (f"{r[12] or ''} {r[13] or ''}".strip() or r[14]) if r[2] else 'In attesa di assegnazione'
                user_tickets.append({
                    'id': r[0],
                    'user_id': r[1],
                    'homeowner_id': r[1],
                    'professional_id': r[2],
                    'category': r[3],
                    'zone': r[4],
                    'diagnosis': r[5],
                    'description': r[5],
                    'suggested_parts': r[6],
                    'urgency': r[7],
                    'status': r[8],
                    'created_at': r[9],
                    'date': r[9],
                    'job_id': r[10],
                    'suggested_tools': r[11],
                    'professional_name': p_name,
                    'professional_phone': r[15] or ''
                })
            return jsonify(user_tickets), 200
        
        all_jobs = load_jobs_from_file()
        tickets = [
            j for j in all_jobs 
            if j.get('type') in ('ticket', 'work_order') or j.get('diagnosis')
        ]
        
        if prof_id:
            tickets = [t for t in tickets if t.get('professional_id') == prof_id]
        if status:
            tickets = [t for t in tickets if t.get('status') == status]
        if zone:
            tickets = [t for t in tickets if t.get('zone') == zone]
            
        tickets.sort(key=lambda x: x.get('created_at') or '', reverse=True)
        return jsonify(tickets), 200

@app.route('/api/tickets/<ticket_id>/status', methods=['PUT'])
def update_ticket_status(ticket_id):
    """
    Aggiorna lo stato del ticket in SQLite e nel file jobs.json.
    Se lo stato è 'rejected', l'algoritmo Reliability Score applica una penalità.
    """
    data = request.json or {}
    new_status = data.get('status')
    prof_id = data.get('professionalId')

    if not new_status:
        return jsonify({'error': 'Stato obbligatorio'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    
    cursor.execute("SELECT id, professional_id, status FROM tickets WHERE id = ?", (ticket_id,))
    ticket = cursor.fetchone()
    if not ticket:
        conn.close()
        return jsonify({'error': 'Ticket non trovato'}), 404
        
    target_prof_id = prof_id or ticket[1]
    
    if target_prof_id:
        cursor.execute("""
            UPDATE tickets 
            SET status = ?, professional_id = ?
            WHERE id = ?
        """, (new_status, target_prof_id, ticket_id))
    else:
        cursor.execute("""
            UPDATE tickets 
            SET status = ?
            WHERE id = ?
        """, (new_status, ticket_id))
        
    conn.commit()
    conn.close()
    
    # Aggiorna anche nell'archivio jobs.json
    update_job_status(ticket_id, new_status, target_prof_id)
    
    score_data = calculate_reliability_score(target_prof_id) if target_prof_id else None
    
    return jsonify({
        'message': f'Stato ticket aggiornato a {new_status} in jobs.json',
        'ticketId': ticket_id,
        'status': new_status,
        'updatedReliability': score_data
    }), 200

@app.route('/api/jobs', methods=['GET', 'POST'])
def manage_jobs():
    """
    Endpoint rapido per consultare e salvare i lavori direttamente dal file jobs.json.
    Supporta filtri per professional_id, user_id, status e type.
    """
    if request.method == 'GET':
        jobs = load_jobs_from_file()
        prof_id = request.args.get('professional_id')
        user_id = request.args.get('user_id')
        status = request.args.get('status')
        job_type = request.args.get('type')
        compact_mode = request.args.get('compact', '').lower() in ('true', '1', 'yes')
        
        if prof_id:
            jobs = [j for j in jobs if j.get('professional_id') == prof_id]
        if user_id:
            jobs = [j for j in jobs if j.get('user_id') == user_id or j.get('homeowner_id') == user_id]
        if status:
            jobs = [j for j in jobs if j.get('status') == status]
        if job_type:
            jobs = [j for j in jobs if j.get('job_type') == job_type or j.get('type') == job_type]
            
        if compact_mode:
            return jsonify([to_compact_job(j) for j in jobs]), 200
        return jsonify(jobs), 200
        
    elif request.method == 'POST':
        data = request.json or {}
        # Se i dati inviati sono già nel formato ultra-compatto, normalizza prima
        if 't' in data and 'job_type' not in data:
            job_record = normalize_job_from_compact(data)
            if not job_record.get('id'):
                job_record['id'] = str(uuid.uuid4())
            if not job_record.get('created_at'):
                now_iso = datetime.now().isoformat()
                job_record['created_at'] = now_iso
                job_record['job_date'] = now_iso
                job_record['date'] = now_iso
        else:
            job_id = data.get('id') or str(uuid.uuid4())
            now_iso = datetime.now().isoformat()
            job_record = {
                'id': job_id,
                'type': data.get('type', 'intervention'),
                'job_type': data.get('job_type', 'intervention'),
                'status': data.get('status', 'completed'),
                'professional_id': data.get('professional_id') or data.get('professionalId'),
                'homeowner_id': data.get('homeowner_id') or data.get('homeownerId') or data.get('userId'),
                'user_id': data.get('user_id') or data.get('userId') or data.get('homeownerId'),
                'client_name': data.get('client_name') or data.get('clientName', 'Cliente'),
                'job_date': data.get('job_date') or data.get('jobDate') or now_iso,
                'created_at': data.get('created_at') or now_iso,
                'date': data.get('date') or now_iso,
                'rating': data.get('rating'),
                'quality_rating': data.get('quality_rating') or data.get('qualityRating'),
                'punctuality_rating': data.get('punctuality_rating') or data.get('punctualityRating'),
                'reliability_score': data.get('reliability_score') or data.get('reliabilityScore'),
                'description': data.get('description', ''),
                'category': data.get('category', 'Manutenzione'),
                'zone': data.get('zone', 'Milano Centro'),
                'suggested_parts': data.get('suggested_parts') or data.get('suggestedParts', ''),
                'diagnosis': data.get('diagnosis', ''),
                'urgency': data.get('urgency', 'standard')
            }
        
        save_job(job_record)
        return jsonify({
            'message': 'Lavoro salvato con successo nel file jobs.json',
            'job': job_record,
            'compactJob': to_compact_job(job_record)
        }), 201

@app.route('/admin/users', methods=['GET'])
def get_admin_users():
    """Restituisce tutti gli utenti registrati nel database SQLite (per pannello admin)."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, account_type, username, first_name, last_name, company_name, vat_number, service_type, address, phone_number, zone, city
        FROM users
        ORDER BY account_type, username
    """)
    users = cursor.fetchall()
    conn.close()
    
    result = [{
        'id': u[0],
        'accountType': u[1],
        'username': u[2],
        'firstName': u[3],
        'lastName': u[4],
        'companyName': u[5],
        'vatNumber': u[6],
        'serviceType': u[7],
        'address': u[8],
        'phoneNumber': u[9],
        'zone': u[10] or 'Milano Centro',
        'city': u[11] or 'Milano'
    } for u in users]
    return jsonify(result), 200
    
def get_available_jobs_for_chat(category=None, matched_job_id=None):
    """
    Restituisce la lista dei lavori disponibili in tempo reale da jobs.json
    (e dai template tecnici standard) per la categoria del guasto,
    evidenziando il lavoro abbinato dall'AI.
    """
    all_jobs = load_jobs_from_file()
    available = []
    seen = set()
    
    # Scansiona tutti i lavori registrati
    for j in all_jobs:
        j_id = j.get('id')
        if not j_id or j_id in seen:
            continue
        diag = j.get('diagnosis') or j.get('description') or ''
        # Salta recensioni non tecniche
        if len(diag) < 15 or 'ottimo intervento' in diag.lower() or 'puntuale' in diag.lower() or 'test lavoro' in diag.lower():
            continue
            
        cat = j.get('category') or 'Manutenzione'
        is_matched = bool(matched_job_id and (j_id == matched_job_id or matched_job_id in j_id))
        
        # Filtra per categoria se specificata, a meno che non sia il lavoro abbinato
        if category and not is_matched and cat.lower() != category.lower():
            continue
            
        seen.add(j_id)
        available.append({
            'id': j_id,
            'category': cat,
            'title': diag[:90],
            'suggested_parts': j.get('suggested_parts') or '',
            'suggested_tools': j.get('suggested_tools') or '',
            'urgency': j.get('urgency') or 'Standard',
            'zone': j.get('zone') or 'Milano Centro',
            'status': j.get('status') or 'available',
            'is_matched': is_matched
        })
        if len(available) >= 5:
            break
            
    # Ordina mettendo per primo il lavoro matched dall'AI
    available.sort(key=lambda x: (not x['is_matched']))
    return available

@app.route('/api/chat', methods=['POST'])
def chat_with_gemini():
    """
    Riceve messaggi di testo e/o messaggi vocali (audio base64) e interagisce con Gemini
    utilizzando il catalogo jobs.json ottimizzato per i token di ingresso.
    Mantiene il contesto conversazionale multi-turn e restituisce il ticket con la lista dei jobs disponibili.
    """
    data = request.json or {}
    message = data.get('message')
    audio_base64 = data.get('audio')
    mime_type = data.get('mimeType')
    user_id = data.get('userId')
    interaction_id = data.get('interactionId')

    if not message and not audio_base64:
        return jsonify({'error': 'Nessun messaggio o audio fornito'}), 400

    # Recupera la cronologia precedente dell'utente per il contesto multi-turn
    chat_history = []
    chat_row_id = None
    if user_id:
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            cursor.execute("SELECT id, messages FROM chats WHERE user_id = ?", (user_id,))
            chat_row = cursor.fetchone()
            conn.close()
            if chat_row:
                chat_row_id = chat_row[0]
                if chat_row[1]:
                    try:
                        chat_history = json.loads(chat_row[1])
                    except Exception:
                        chat_history = []
        except Exception as e:
            print(f"[SQLite Chat History Load Error]: {e}")

    try:
        result = ask_problem_fix_ai(
            message=message,
            audio_base64=audio_base64,
            mime_type=mime_type,
            chat_history=chat_history,
            previous_interaction_id=interaction_id
        )

        ticket_data = result.get('ticket')
        matched_job_id = ticket_data.get('job_id') if ticket_data else None
        category = ticket_data.get('category') if ticket_data else None

        # Ricava la lista dei lavori disponibili in tempo reale da jobs.json
        available_jobs = get_available_jobs_for_chat(category=category, matched_job_id=matched_job_id)

        # Salva la chat nel database SQLite se associata a un utente
        if user_id:
            try:
                conn = get_db_connection()
                cursor = conn.cursor()

                now_iso = datetime.now().isoformat()
                chat_history.append({
                    'role': 'user',
                    'text': message if message else 'Messaggio Vocale',
                    'isVoice': bool(audio_base64),
                    'timestamp': now_iso
                })
                chat_history.append({
                    'role': 'assistant',
                    'text': result['text'],
                    'ticket': ticket_data,
                    'available_jobs': available_jobs,
                    'timestamp': now_iso
                })

                serialized = json.dumps(chat_history)
                if chat_row_id:
                    cursor.execute("UPDATE chats SET messages = ?, updated_at = ? WHERE id = ?", (serialized, now_iso, chat_row_id))
                else:
                    new_id = str(uuid.uuid4())
                    cursor.execute("INSERT INTO chats (id, user_id, messages, updated_at) VALUES (?, ?, ?, ?)", (new_id, user_id, serialized, now_iso))

                conn.commit()
                conn.close()
            except Exception as db_err:
                print(f"[SQLite Chat History Save Error]: {db_err}")

        return jsonify({
            'response': result['text'],
            'ticket': ticket_data,
            'available_jobs': available_jobs,
            'interactionId': result.get('interactionId')
        }), 200

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/chat/history/<user_id>', methods=['GET', 'DELETE'])
def manage_chat_history(user_id):
    """Recupera o cancella la cronologia delle chat per un utente."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    if request.method == 'GET':
        cursor.execute("SELECT messages, updated_at FROM chats WHERE user_id = ?", (user_id,))
        row = cursor.fetchone()
        conn.close()
        
        messages = []
        if row and row[0]:
            try:
                messages = json.loads(row[0])
            except Exception:
                messages = []
        return jsonify({'messages': messages, 'updatedAt': row[1] if row else None}), 200
        
    elif request.method == 'DELETE':
        cursor.execute("DELETE FROM chats WHERE user_id = ?", (user_id,))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Cronologia chat cancellata con successo'}), 200

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5050))
    app.run(debug=False, port=port)