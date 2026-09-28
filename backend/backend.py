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
    
    # Migrazione colonne interventions
    cursor.execute("PRAGMA table_info(interventions)")
    int_cols = [c[1] for c in cursor.fetchall()]
    if 'punctuality_rating' not in int_cols:
        cursor.execute("ALTER TABLE interventions ADD COLUMN punctuality_rating INTEGER DEFAULT 5")
    if 'quality_rating' not in int_cols:
        cursor.execute("ALTER TABLE interventions ADD COLUMN quality_rating INTEGER DEFAULT 5")
    if 'reliability_score' not in int_cols:
        cursor.execute("ALTER TABLE interventions ADD COLUMN reliability_score REAL DEFAULT 5.0")
    if 'app_service_rating' not in int_cols:
        cursor.execute("ALTER TABLE interventions ADD COLUMN app_service_rating INTEGER DEFAULT 5")

    # Nuova tabella app_feedbacks per valutazione diretta del servizio applicazione (solo utenti)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS app_feedbacks (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            service_rating INTEGER NOT NULL,
            ai_accuracy_rating INTEGER DEFAULT 5,
            ease_of_use_rating INTEGER DEFAULT 5,
            feedback_text TEXT,
            created_at TIMESTAMP NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
    ''')

    # Nuova tabella tickets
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
    
    # Migrazione colonne tickets
    cursor.execute("PRAGMA table_info(tickets)")
    t_cols = [c[1] for c in cursor.fetchall()]
    if 'job_id' not in t_cols:
        cursor.execute("ALTER TABLE tickets ADD COLUMN job_id TEXT")
    if 'suggested_tools' not in t_cols:
        cursor.execute("ALTER TABLE tickets ADD COLUMN suggested_tools TEXT")
    if 'scheduled_date' not in t_cols:
        cursor.execute("ALTER TABLE tickets ADD COLUMN scheduled_date TEXT")
    if 'scheduled_slot' not in t_cols:
        cursor.execute("ALTER TABLE tickets ADD COLUMN scheduled_slot TEXT")

    # Nuova tabella per gli orari e disponibilità lavorativa dei professionisti
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS pro_working_hours (
            professional_id TEXT PRIMARY KEY,
            days TEXT NOT NULL DEFAULT '["Mon","Tue","Wed","Thu","Fri","Sat"]',
            start_hour TEXT NOT NULL DEFAULT '08:00',
            end_hour TEXT NOT NULL DEFAULT '18:00',
            slot_duration INTEGER NOT NULL DEFAULT 2,
            FOREIGN KEY(professional_id) REFERENCES users(id)
        )
    ''')

    # Nuova tabella per gli slot impegnati/prenotati nell'agenda
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS pro_schedules (
            id TEXT PRIMARY KEY,
            professional_id TEXT NOT NULL,
            date TEXT NOT NULL,
            time_slot TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'busy',
            ticket_id TEXT,
            client_name TEXT,
            client_phone TEXT,
            notes TEXT,
            created_at TIMESTAMP NOT NULL,
            FOREIGN KEY(professional_id) REFERENCES users(id),
            FOREIGN KEY(ticket_id) REFERENCES tickets(id)
        )
    ''')
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_pro_schedules_p_d ON pro_schedules(professional_id, date)")

    # Creazione account admin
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
            admin_id, 'admin', 'Administrator', 'System', 'System Headquarters',
            admin_user, hash_password(admin_pass), 'Milano Centro', 'Milano'
        ))

    # Creazione account professional demo di default
    default_pros = [
        {
            'id': 'a38b86bb-c99f-47c3-bf3b-77ce11deb02a',
            'username': 'pro',
            'password': 'pro123',
            'company_name': 'Mario Impianti & Termoidraulica Rapida',
            'service_type': 'plumber',
            'vat_number': 'IT01234567890',
            'address': 'Via Monte Napoleone 8, Milano Centro',
            'phone_number': '+39 02 7600123',
            'zone': 'Milano Centro',
            'city': 'Milano'
        },
        {
            'id': 'b49c97cc-d00f-48d4-ca4c-88df22efc13b',
            'username': 'professional',
            'password': 'pro123',
            'company_name': 'Servizi Professionali Milano',
            'service_type': 'electrician',
            'vat_number': 'IT09876543210',
            'address': 'Corso Buenos Aires 15, Milano Centro',
            'phone_number': '+39 02 8900456',
            'zone': 'Milano Centro',
            'city': 'Milano'
        },
        {
            'id': '6b81f54e-876b-411e-b6d5-7fb9b86a0de1',
            'username': 'giardiniere_pro',
            'password': 'giardino123',
            'company_name': 'Verde Vivo & Giardini Milano Centro',
            'service_type': 'gardener',
            'vat_number': 'IT08823456781',
            'address': 'Via Brera 14, Milano Centro',
            'phone_number': '+39 02 8845120',
            'zone': 'Milano Centro',
            'city': 'Milano'
        },
        {
            'id': 'ff3d72b6-cc69-4bfa-94bb-e41b439a505d',
            'username': 'muratore_pro',
            'password': 'muratore123',
            'company_name': 'Edilizia & Ristrutturazioni Duomo',
            'service_type': 'mason',
            'vat_number': 'IT09934567892',
            'address': 'Corso Magenta 22, Milano Centro',
            'phone_number': '+39 02 8654321',
            'zone': 'Milano Centro',
            'city': 'Milano'
        },
        {
            'id': '32f646e5-b493-40e9-a021-496a940013db',
            'username': 'tecnico_tv_pro',
            'password': 'tv123456',
            'company_name': 'Antenne DVB-T2 & Smart TV Express',
            'service_type': 'tv_technician',
            'vat_number': 'IT07712345673',
            'address': 'Via Meravigli 7, Milano Centro',
            'phone_number': '+39 02 8712399',
            'zone': 'Milano Centro',
            'city': 'Milano'
        }
    ]

    for dp in default_pros:
        cursor.execute("SELECT id FROM users WHERE username = ?", (dp['username'],))
        if not cursor.fetchone():
            cursor.execute("""
                INSERT INTO users (id, account_type, company_name, vat_number, service_type, address, phone_number, username, password_hash, zone, city)
                VALUES (?, 'professional', ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                dp['id'], dp['company_name'], dp['vat_number'], dp['service_type'],
                dp['address'], dp['phone_number'], dp['username'], hash_password(dp['password']),
                dp['zone'], dp['city']
            ))

    # Creazione account homeowner demo di default
    cursor.execute("SELECT id FROM users WHERE username = 'mario_rossi'")
    if not cursor.fetchone():
        cursor.execute("""
            INSERT INTO users (id, account_type, first_name, last_name, address, phone_number, username, password_hash, zone, city)
            VALUES (?, 'homeowner', 'Mario', 'Rossi', 'Via Dante 12, Milano Centro', '+39 02 8912345', 'mario_rossi', ?, 'Milano Centro', 'Milano')
        """, ('d57d7f86-bfee-41bf-9f80-9278288565be', hash_password('mario123')))
    
    cursor.execute("UPDATE users SET zone = 'Milano Centro' WHERE zone IS NULL OR zone = ''")
    cursor.execute("UPDATE users SET city = 'Milano' WHERE city IS NULL OR city = ''")
    
    conn.commit()
    conn.close()
    init_jobs_file()

# Mapping stati per la minimizzazione dei token nel file jobs.json
STATUS_MAP_TO_COMPACT = {'completed': 'comp', 'pending': 'pend', 'in_progress': 'prog', 'rejected': 'rej', 'accepted': 'acc'}
STATUS_MAP_FROM_COMPACT = {v: k for k, v in STATUS_MAP_TO_COMPACT.items()}

def to_compact_job(j):
    if not isinstance(j, dict): return j
    c = {'id': j.get('id')}
    t = j.get('type') or j.get('job_type') or ('i' if j.get('t') == 'i' else 't')
    is_int = (t in ('intervention', 'i'))
    c['t'] = 'i' if is_int else 't'
    raw_st = j.get('st') or j.get('status') or ('comp' if is_int else 'pend')
    c['st'] = STATUS_MAP_TO_COMPACT.get(raw_st, raw_st)
    pid = j.get('pid') or j.get('professional_id')
    if pid: c['pid'] = pid
    uid = j.get('uid') or j.get('homeowner_id') or j.get('user_id')
    if uid: c['uid'] = uid
    name = j.get('name') or j.get('client_name')
    if name and name != 'Cliente': c['name'] = name
    dt = j.get('dt') or j.get('job_date') or j.get('created_at') or j.get('date') or ''
    if hasattr(dt, 'isoformat'): dt = dt.isoformat()
    if isinstance(dt, str) and '.' in dt: dt = dt.split('.')[0]
    if dt: c['dt'] = dt
    cat = j.get('cat') or j.get('category')
    if cat and cat != 'Manutenzione': c['cat'] = cat
    zone = j.get('zone')
    if zone and zone != 'Milano Centro': c['zone'] = zone
    desc = j.get('desc') or j.get('description') or ''
    diag = j.get('diag') or j.get('diagnosis') or ''
    if desc: c['desc'] = desc
    if diag and diag != desc: c['diag'] = diag
    elif diag and not desc: c['desc'] = diag
    parts = j.get('parts') or j.get('suggested_parts')
    if parts: c['parts'] = parts
    urg = j.get('urg') or j.get('urgency')
    if urg and urg != 'standard': c['urg'] = urg
    r = j.get('r') if 'r' in j else j.get('rating')
    if r is not None: c['r'] = r
    q = j.get('q') if 'q' in j else j.get('quality_rating')
    if q is not None: c['q'] = q
    p = j.get('p') if 'p' in j else j.get('punctuality_rating')
    if p is not None: c['p'] = p
    rel = j.get('rel') if 'rel' in j else j.get('reliability_score')
    if rel is not None: c['rel'] = round(float(rel), 2)
    tid = j.get('tid') or j.get('ticket_id')
    if tid: c['tid'] = tid
    s_date = j.get('scheduled_date') or j.get('s_date') or j.get('scheduledDate')
    if s_date: c['sd'] = s_date
    s_slot = j.get('scheduled_slot') or j.get('s_slot') or j.get('scheduledSlot')
    if s_slot: c['ss'] = s_slot
    return c

def normalize_job_from_compact(c):
    if not isinstance(c, dict): return c
    if 'job_type' in c and 'homeowner_id' in c: return c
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
    s_date = c.get('sd') or c.get('scheduled_date') or c.get('scheduledDate') or ''
    s_slot = c.get('ss') or c.get('scheduled_slot') or c.get('scheduledSlot') or ''
    return {
        'id': c.get('id', ''), 'type': 'intervention' if is_int else 'ticket',
        'job_type': 'intervention' if is_int else 'work_order', 'status': status,
        'professional_id': pid, 'homeowner_id': uid, 'user_id': uid, 'client_name': name,
        'job_date': dt, 'created_at': dt, 'date': dt, 'rating': r, 'quality_rating': q,
        'punctuality_rating': p, 'reliability_score': round(float(rel), 2) if rel is not None else None,
        'description': desc, 'category': cat, 'zone': zone, 'diagnosis': diag,
        'suggested_parts': parts, 'urgency': urg, 'ticket_id': tid,
        'scheduled_date': s_date, 'scheduled_slot': s_slot,
        'scheduledDate': s_date, 'scheduledSlot': s_slot
    }

def save_jobs_to_file(jobs_list):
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
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT i.id, i.professional_id, i.homeowner_id, i.job_date, i.rating, i.description,
               i.punctuality_rating, i.quality_rating, i.reliability_score,
               u.first_name, u.last_name, u.zone, u.city, p.service_type, i.app_service_rating
        FROM interventions i LEFT JOIN users u ON i.homeowner_id = u.id LEFT JOIN users p ON i.professional_id = p.id
        ORDER BY i.job_date DESC
    """)
    int_rows = cursor.fetchall()
    cursor.execute("""
        SELECT t.id, t.user_id, t.professional_id, t.category, t.zone, t.diagnosis,
               t.suggested_parts, t.urgency, t.status, t.created_at, u.first_name, u.last_name,
               t.scheduled_date, t.scheduled_slot, u.phone_number, u.address
        FROM tickets t LEFT JOIN users u ON t.user_id = u.id
        ORDER BY t.created_at DESC
    """)
    ticket_rows = cursor.fetchall()
    conn.close()
    
    st_category_map = {
        'plumber': 'Idraulica', 'electrician': 'Elettricità', 'gardener': 'Giardinaggio',
        'mason': 'Muratura', 'tv_technician': 'Antenna & TV', 'carpenter': 'Fabbro', 'painter': 'Tinteggiatura'
    }
    jobs = []
    for r in int_rows:
        client_name = f"{r[9] or ''} {r[10] or ''}".strip() or 'Cliente'
        assigned_cat = st_category_map.get(r[13]) or 'Manutenzione'
        app_sr = r[14] if (len(r) > 14 and r[14] is not None) else 5
        jobs.append({
            'id': r[0], 'type': 'intervention', 'job_type': 'intervention', 'status': 'completed',
            'professional_id': r[1], 'homeowner_id': r[2], 'user_id': r[2], 'client_name': client_name,
            'job_date': r[3], 'created_at': r[3], 'date': r[3], 'rating': r[4], 'description': r[5] or '',
            'punctuality_rating': r[6] if r[6] is not None else 5, 'quality_rating': r[7] if r[7] is not None else 5,
            'reliability_score': round(r[8], 2) if r[8] is not None else 5.0, 'category': assigned_cat, 'zone': r[11] or 'Milano Centro',
            'app_service_rating': app_sr
        })
    for t in ticket_rows:
        client_name = f"{t[10] or ''} {t[11] or ''}".strip() or 'Cliente'
        if not any(j['id'] == t[0] for j in jobs):
            jobs.append({
                'id': t[0], 'type': 'ticket', 'job_type': 'work_order', 'status': t[8] or 'pending',
                'professional_id': t[2], 'homeowner_id': t[1], 'user_id': t[1], 'client_name': client_name,
                'job_date': t[9], 'created_at': t[9], 'date': t[9], 'category': t[3] or 'Manutenzione',
                'zone': t[4] or 'Milano Centro', 'diagnosis': t[5] or '', 'suggested_parts': t[6] or '',
                'urgency': t[7] or 'standard', 'description': t[5] or '', 'rating': None,
                'punctuality_rating': None, 'quality_rating': None, 'reliability_score': None,
                'scheduled_date': t[12] or '', 'scheduled_slot': t[13] or '',
                'scheduledDate': t[12] or '', 'scheduledSlot': t[13] or '',
                'client_phone': t[14] or '', 'client_address': t[15] or (t[4] or 'Milano Centro')
            })
    save_jobs_to_file(jobs)
    return load_jobs_from_file()

def load_jobs_from_file():
    global _jobs_cache
    if _jobs_cache is not None: return list(_jobs_cache)
    with _jobs_lock:
        if _jobs_cache is not None: return list(_jobs_cache)
        if os.path.exists(JOBS_FILE) and os.path.getsize(JOBS_FILE) > 0:
            try:
                with open(JOBS_FILE, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        _jobs_cache = [normalize_job_from_compact(j) for j in data]
                        return list(_jobs_cache)
            except Exception as e: print(f"[Storage] Errore lettura jobs.json: {e}")
        _jobs_cache = sync_jobs_with_db()
        return list(_jobs_cache)

def save_job(job_dict):
    jobs = load_jobs_from_file()
    norm_dict = normalize_job_from_compact(job_dict) if ('t' in job_dict and 'job_type' not in job_dict) else dict(job_dict)
    job_id = norm_dict.get('id')
    updated = False
    for i, j in enumerate(jobs):
        if j.get('id') == job_id:
            jobs[i] = {**j, **norm_dict}
            updated = True
            break
    if not updated: jobs.insert(0, norm_dict)
    save_jobs_to_file(jobs)
    return norm_dict

def update_job_status(job_id, new_status, professional_id=None):
    jobs = load_jobs_from_file()
    target_job = None
    for j in jobs:
        if j.get('id') == job_id:
            j['status'] = new_status
            if professional_id: j['professional_id'] = professional_id
            target_job = j
            break
    if target_job: save_jobs_to_file(jobs)
    return target_job

def update_job_schedule(job_id, scheduled_date, scheduled_slot, professional_id=None):
    jobs = load_jobs_from_file()
    target_job = None
    for j in jobs:
        if j.get('id') == job_id:
            j['scheduled_date'] = scheduled_date
            j['scheduled_slot'] = scheduled_slot
            j['scheduledDate'] = scheduled_date
            j['scheduledSlot'] = scheduled_slot
            if professional_id: j['professional_id'] = professional_id
            target_job = j
            break
    if target_job: save_jobs_to_file(jobs)
    return target_job

def delete_jobs_for_user(user_id):
    jobs = load_jobs_from_file()
    filtered = [j for j in jobs if j.get('homeowner_id') != user_id and j.get('user_id') != user_id and j.get('professional_id') != user_id]
    save_jobs_to_file(filtered)

def init_jobs_file():
    os.makedirs(JSONS_DIR, exist_ok=True)
    if not os.path.exists(JOBS_FILE) or os.path.getsize(JOBS_FILE) == 0:
        sync_jobs_with_db()
    else:
        load_jobs_from_file()

def calculate_reliability_score(prof_id, conn=None):
    jobs = load_jobs_from_file()
    pro_completed = [j for j in jobs if j.get('professional_id') == prof_id and (j.get('status') == 'completed' or j.get('type') == 'intervention') and j.get('quality_rating') is not None]
    total_jobs = len(pro_completed)
    if total_jobs > 0:
        avg_quality = sum(float(j['quality_rating']) for j in pro_completed) / total_jobs
        avg_punctuality = sum(float(j['punctuality_rating']) for j in pro_completed) / total_jobs
        base_score = (avg_quality * 0.6) + (avg_punctuality * 0.4)
    else:
        avg_quality, avg_punctuality, base_score = 5.0, 5.0, 5.0
    rejected_count = sum(1 for j in jobs if j.get('professional_id') == prof_id and j.get('status') == 'rejected')
    penalty = min(2.0, rejected_count * 0.2)
    final_score = round(max(1.0, min(5.0, base_score - penalty)), 2)
    return {
        'reliabilityScore': final_score, 'avgQuality': round(avg_quality, 1),
        'avgPunctuality': round(avg_punctuality, 1), 'penalty': round(penalty, 2),
        'rejectedCount': rejected_count, 'totalJobs': total_jobs
    }

init_db()

@app.route('/')
def index():
    frontend_dir = os.path.join(PROJECT_ROOT, 'frontend')
    return send_from_directory(frontend_dir, 'ui.html')

@app.route('/<path:filename>')
def serve_static(filename):
    frontend_dir = os.path.join(PROJECT_ROOT, 'frontend')
    filepath = os.path.join(frontend_dir, filename)
    if os.path.isfile(filepath):
        return send_from_directory(frontend_dir, filename)
    return jsonify({'error': 'Not found'}), 404

@app.route('/signup', methods=['POST'])
def signup():
    # ... Invariato ...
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
            """, (user_id, acc_type, data.get('firstName'), data.get('lastName'), data.get('dob'), data.get('address') or '', username, hash_password(password), zone, city))
        elif acc_type == 'professional':
            cursor.execute("""
                INSERT INTO users (id, account_type, company_name, vat_number, service_type, address, phone_number, username, password_hash, zone, city) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (user_id, acc_type, data.get('companyName'), data.get('vatNumber'), data.get('serviceType'), data.get('address') or '', data.get('phoneNumber'), username, hash_password(password), zone, city))
        elif acc_type == 'admin':
            cursor.execute("""
                INSERT INTO users (id, account_type, first_name, last_name, address, username, password_hash, zone, city) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (user_id, acc_type, data.get('firstName', 'Admin'), data.get('lastName', 'User'), data.get('address', 'System'), username, hash_password(password), zone, city))
        else:
            return jsonify({'error': f'Tipo di account non valido: {acc_type}'}), 400
            
        conn.commit()
        return jsonify({'message': 'Utente creato con successo', 'userId': user_id, 'accountType': acc_type, 'username': username, 'zone': zone, 'city': city}), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Username già in uso'}), 400
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/login', methods=['POST'])
def login():
    data = request.json or {}
    username = data.get('username')
    password = data.get('password')
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, account_type, username, zone, city FROM users WHERE username=? AND password_hash=?", (username, hash_password(password)))
    user = cursor.fetchone()
    conn.close()
    if user:
        return jsonify({'message': 'Login effettuato', 'userId': user[0], 'accountType': user[1], 'username': user[2], 'zone': user[3] or 'Milano Centro', 'city': user[4] or 'Milano'}), 200
    return jsonify({'error': 'Credenziali non valide'}), 401

@app.route('/profile/<user_id>', methods=['GET'])
def get_profile(user_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, account_type, first_name, last_name, dob, company_name, vat_number, service_type, address, phone_number, username, zone, city FROM users WHERE id=? OR username=?", (user_id, user_id))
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
        'id': user[0], 'accountType': user[1], 'firstName': user[2] or '', 'lastName': user[3] or '',
        'dob': user[4] or '', 'companyName': user[5] or '', 'vatNumber': user[6] or '', 'serviceType': user[7] or '',
        'address': user[8] or '', 'phoneNumber': user[9] or '', 'username': user[10] or '',
        'zone': user[11] or 'Milano Centro', 'city': user[12] or 'Milano', 'stats': stats
    }), 200

@app.route('/profile/<user_id>', methods=['PUT', 'DELETE'])
def manage_profile(user_id):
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
                    cursor.execute("UPDATE users SET first_name=?, last_name=?, dob=?, address=?, phone_number=?, username=?, zone=?, city=?, password_hash=? WHERE id=?", (data.get('firstName'), data.get('lastName'), data.get('dob'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, hash_password(new_password), actual_user_id))
                else:
                    cursor.execute("UPDATE users SET first_name=?, last_name=?, dob=?, address=?, phone_number=?, username=?, zone=?, city=? WHERE id=?", (data.get('firstName'), data.get('lastName'), data.get('dob'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, actual_user_id))
            elif acc_type == 'admin':
                if new_password:
                    cursor.execute("UPDATE users SET first_name=?, last_name=?, address=?, phone_number=?, username=?, zone=?, city=?, password_hash=? WHERE id=?", (data.get('firstName'), data.get('lastName'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, hash_password(new_password), actual_user_id))
                else:
                    cursor.execute("UPDATE users SET first_name=?, last_name=?, address=?, phone_number=?, username=?, zone=?, city=? WHERE id=?", (data.get('firstName'), data.get('lastName'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, actual_user_id))
            else:
                if new_password:
                    cursor.execute("UPDATE users SET company_name=?, vat_number=?, service_type=?, address=?, phone_number=?, username=?, zone=?, city=?, password_hash=? WHERE id=?", (data.get('companyName'), data.get('vatNumber'), data.get('serviceType'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, hash_password(new_password), actual_user_id))
                else:
                    cursor.execute("UPDATE users SET company_name=?, vat_number=?, service_type=?, address=?, phone_number=?, username=?, zone=?, city=? WHERE id=?", (data.get('companyName'), data.get('vatNumber'), data.get('serviceType'), data.get('address'), data.get('phoneNumber'), data.get('username'), zone, city, actual_user_id))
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
            delete_jobs_for_user(actual_user_id)
            return jsonify({'message': 'Account eliminato con successo'}), 200
        except Exception as e:
            return jsonify({'error': str(e)}), 500
        finally:
            conn.close()

@app.route('/professionals', methods=['GET'])
@app.route('/api/professionals', methods=['GET'])
def get_professionals():
    service_type = request.args.get('service_type')
    zone = request.args.get('zone')
    conn = get_db_connection()
    cursor = conn.cursor()
    query = "SELECT u.id, u.company_name, u.service_type, u.address, u.phone_number, u.zone, u.city FROM users u WHERE u.account_type = 'professional'"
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
        score_data = calculate_reliability_score(p[0], conn)
        result.append({
            'id': p[0], 'companyName': p[1], 'serviceType': p[2], 'address': p[3], 'phoneNumber': p[4],
            'zone': p[5] or 'Milano Centro', 'city': p[6] or 'Milano', 'reliabilityScore': score_data['reliabilityScore'],
            'avgQuality': score_data['avgQuality'], 'avgPunctuality': score_data['avgPunctuality'],
            'penalty': score_data['penalty'], 'rejectedCount': score_data['rejectedCount'],
            'reviewCount': score_data['totalJobs'], 'avgRating': score_data['reliabilityScore']
        })
    conn.close()
    result.sort(key=lambda x: (x['reliabilityScore'], x['reviewCount']), reverse=True)
    return jsonify(result), 200

@app.route('/favorites/<user_id>', methods=['GET', 'POST', 'DELETE'])
def manage_favorites(user_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    if request.method == 'GET':
        cursor.execute("SELECT u.id, u.company_name, u.service_type, u.address, u.phone_number, u.zone, u.city FROM favorites f JOIN users u ON f.professional_id = u.id WHERE f.user_id = ?", (user_id,))
        favs = cursor.fetchall()
        result = []
        for p in favs:
            score_data = calculate_reliability_score(p[0], conn)
            result.append({
                'id': p[0], 'companyName': p[1], 'serviceType': p[2], 'address': p[3],
                'phoneNumber': p[4], 'zone': p[5] or 'Milano Centro', 'city': p[6] or 'Milano',
                'reliabilityScore': score_data['reliabilityScore'], 'avgRating': score_data['reliabilityScore'],
                'reviewCount': score_data['totalJobs']
            })
        conn.close()
        return jsonify(result), 200
    elif request.method == 'POST':
        data = request.json or {}
        try:
            cursor.execute("INSERT INTO favorites (user_id, professional_id) VALUES (?, ?)", (user_id, data.get('professionalId')))
            conn.commit()
            return jsonify({'message': 'Aggiunto ai preferiti'}), 201
        except sqlite3.IntegrityError:
            return jsonify({'message': 'Già presente nei preferiti'}), 200
        finally:
            conn.close()
    elif request.method == 'DELETE':
        data = request.json or {}
        cursor.execute("DELETE FROM favorites WHERE user_id=? AND professional_id=?", (user_id, data.get('professionalId')))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Rimosso dai preferiti'}), 200

@app.route('/interventions', methods=['POST'])
def add_intervention():
    data = request.json or {}
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        int_id = str(uuid.uuid4())
        prof_id = data.get('professionalId')
        home_id = data.get('homeownerId')
        
        if not home_id:
            conn.close()
            return jsonify({'error': 'Identificativo utente mancante'}), 400

        # Verifica rigorosa: solo gli utenti con account 'homeowner' possono valutare interventi e servizio
        cursor.execute("SELECT id, first_name, last_name, zone, account_type FROM users WHERE id = ? OR username = ?", (home_id, home_id))
        u_row = cursor.fetchone()
        if not u_row or u_row[4] != 'homeowner':
            conn.close()
            return jsonify({
                'error': 'Accesso negato: solo i clienti privati (homeowner) possono valutare l\'intervento e il servizio dell\'applicazione.'
            }), 403

        actual_home_id = u_row[0]
        client_name = f"{u_row[1] or ''} {u_row[2] or ''}".strip() or 'Cliente'
        client_zone = u_row[3] if u_row[3] else 'Milano Centro'

        quality_rating = max(1, min(5, int(data.get('qualityRating') or data.get('rating') or 5)))
        punctuality_rating = max(1, min(5, int(data.get('punctualityRating') or data.get('rating') or 5)))
        app_service_rating = max(1, min(5, int(data.get('appServiceRating') or data.get('serviceRating') or 5)))
        
        rel_score = round((quality_rating * 0.6) + (punctuality_rating * 0.4), 2)
        overall_rating = round((quality_rating + punctuality_rating) / 2)
        now_iso = datetime.now().isoformat()
        desc = data.get('description', '')
        ticket_id = data.get('ticketId')
        
        cursor.execute("""
            INSERT INTO interventions (id, professional_id, homeowner_id, job_date, rating, description, punctuality_rating, quality_rating, reliability_score, app_service_rating) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (int_id, prof_id, actual_home_id, now_iso, overall_rating, desc, punctuality_rating, quality_rating, rel_score, app_service_rating))
        
        if ticket_id:
            cursor.execute("UPDATE tickets SET status = 'completed' WHERE id = ?", (ticket_id,))
        
        conn.commit()
        conn.close()
        
        job_record = {
            'id': int_id, 'type': 'intervention', 'job_type': 'intervention', 'status': 'completed',
            'professional_id': prof_id, 'homeowner_id': actual_home_id, 'user_id': actual_home_id, 'client_name': client_name,
            'job_date': now_iso, 'created_at': now_iso, 'date': now_iso, 'rating': overall_rating,
            'quality_rating': quality_rating, 'punctuality_rating': punctuality_rating, 'reliability_score': rel_score,
            'app_service_rating': app_service_rating,
            'description': desc, 'category': data.get('category', 'Manutenzione'), 'zone': client_zone, 'ticket_id': ticket_id
        }
        save_job(job_record)
        
        if ticket_id:
            update_job_status(ticket_id, 'completed')
        
        new_score = calculate_reliability_score(prof_id)
        return jsonify({
            'message': 'Intervento e valutazione del servizio salvati con successo',
            'interventionId': int_id,
            'jobId': int_id,
            'reliabilityScore': new_score['reliabilityScore'],
            'appServiceRating': app_service_rating,
            'scoreData': new_score
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/app-feedback', methods=['GET', 'POST'])
def manage_app_feedback():
    conn = get_db_connection()
    cursor = conn.cursor()
    if request.method == 'POST':
        data = request.json or {}
        user_id = data.get('userId') or data.get('homeownerId')
        if not user_id:
            conn.close()
            return jsonify({'error': 'ID utente richiesto'}), 400
        
        # Verifica ruolo: solo homeowner può valutare il servizio dell'app
        cursor.execute("SELECT id, account_type, first_name, last_name FROM users WHERE id = ? OR username = ?", (user_id, user_id))
        u_info = cursor.fetchone()
        if not u_info or u_info[1] != 'homeowner':
            conn.close()
            return jsonify({'error': 'Accesso negato: solo i clienti (homeowner) possono valutare il servizio dell\'applicazione.'}), 403
        
        fb_id = str(uuid.uuid4())
        actual_user_id = u_info[0]
        service_rating = max(1, min(5, int(data.get('serviceRating') or 5)))
        ai_accuracy = max(1, min(5, int(data.get('aiAccuracyRating') or data.get('aiAccuracy') or 5)))
        ease_of_use = max(1, min(5, int(data.get('easeOfUseRating') or data.get('easeOfUse') or 5)))
        feedback_text = (data.get('feedbackText') or data.get('description') or '').strip()
        now_iso = datetime.now().isoformat()
        
        cursor.execute("""
            INSERT INTO app_feedbacks (id, user_id, service_rating, ai_accuracy_rating, ease_of_use_rating, feedback_text, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (fb_id, actual_user_id, service_rating, ai_accuracy, ease_of_use, feedback_text, now_iso))
        conn.commit()
        conn.close()
        return jsonify({
            'message': 'Grazie! La tua valutazione del servizio Problem-Fix AI è stata registrata con successo.',
            'feedbackId': fb_id,
            'serviceRating': service_rating,
            'aiAccuracyRating': ai_accuracy,
            'easeOfUseRating': ease_of_use
        }), 201
    else:
        user_id = request.args.get('user_id')
        if user_id:
            cursor.execute("SELECT id, user_id, service_rating, ai_accuracy_rating, ease_of_use_rating, feedback_text, created_at FROM app_feedbacks WHERE user_id = ? ORDER BY created_at DESC", (user_id,))
        else:
            cursor.execute("SELECT id, user_id, service_rating, ai_accuracy_rating, ease_of_use_rating, feedback_text, created_at FROM app_feedbacks ORDER BY created_at DESC")
        rows = cursor.fetchall()
        conn.close()
        feedbacks = [{
            'id': r[0], 'userId': r[1], 'serviceRating': r[2], 'aiAccuracyRating': r[3],
            'easeOfUseRating': r[4], 'feedbackText': r[5] or '', 'createdAt': r[6]
        } for r in rows]
        return jsonify(feedbacks), 200

@app.route('/dashboard/<prof_id>', methods=['GET'])
def get_dashboard(prof_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT company_name, service_type, address, phone_number, zone, city, username FROM users WHERE id = ?", (prof_id,))
    user_row = cursor.fetchone()
    conn.close()
    
    profile_info = {
        'companyName': user_row[0] if user_row else 'Professionista', 'serviceType': user_row[1] if user_row else 'Generale',
        'address': user_row[2] if user_row else '', 'phoneNumber': user_row[3] if user_row else '',
        'zone': user_row[4] if (user_row and user_row[4]) else 'Milano Centro',
        'city': user_row[5] if (user_row and user_row[5]) else 'Milano', 'username': user_row[6] if user_row else ''
    }
    
    score_data = calculate_reliability_score(prof_id)
    all_jobs = load_jobs_from_file()
    
    pro_interventions = [j for j in all_jobs if j.get('professional_id') == prof_id and (j.get('status') == 'completed' or j.get('type') == 'intervention') and j.get('quality_rating') is not None]
    pro_interventions.sort(key=lambda x: x.get('job_date') or x.get('created_at') or '', reverse=True)
    
    pro_tickets = [j for j in all_jobs if (j.get('type') in ('ticket', 'work_order') or j.get('diagnosis')) and (j.get('professional_id') == prof_id or (not j.get('professional_id') and j.get('zone') == profile_info['zone']))]
    status_order = {'pending': 1, 'in_progress': 2, 'accepted': 3, 'completed': 4, 'rejected': 5}
    pro_tickets.sort(key=lambda t: (status_order.get(t.get('status', 'pending'), 4), t.get('created_at') or ''), reverse=False)
    
    tickets_formatted = [{
        'id': t.get('id'), 'userId': t.get('user_id') or t.get('homeowner_id'), 'category': t.get('category', 'Manutenzione'),
        'zone': t.get('zone', profile_info['zone']), 'diagnosis': t.get('diagnosis', t.get('description', '')),
        'suggestedParts': t.get('suggested_parts', ''), 'urgency': t.get('urgency', 'standard'), 'status': t.get('status', 'pending'),
        'createdAt': t.get('created_at') or t.get('job_date'), 'clientName': t.get('client_name') or 'Cliente',
        'clientPhone': t.get('client_phone') or 'N/D', 'clientAddress': t.get('client_address') or (t.get('zone') or 'Area Pilota Milano'),
        'scheduledDate': t.get('scheduled_date') or t.get('scheduledDate') or '',
        'scheduledSlot': t.get('scheduled_slot') or t.get('scheduledSlot') or ''
    } for t in pro_tickets]
    
    history_formatted = [{
        'date': h.get('job_date') or h.get('created_at'), 'rating': h.get('rating', 5), 'qualityRating': h.get('quality_rating', 5),
        'punctualityRating': h.get('punctuality_rating', 5), 'reliabilityScore': round(h.get('reliability_score', 5.0), 2),
        'description': h.get('description', ''), 'clientName': h.get('client_name') or 'Cliente'
    } for h in pro_interventions]
    
    return jsonify({
        'reliability': score_data, 'avgRating': score_data['reliabilityScore'], 'totalJobs': score_data['totalJobs'],
        'profile': profile_info, 'tickets': tickets_formatted, 'history': history_formatted
    }), 200

@app.route('/api/tickets', methods=['GET', 'POST'])
def handle_tickets():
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
        status = data.get('status', 'confirmed') 
        scheduled_date = data.get('scheduledDate') or data.get('scheduled_date') or ''
        scheduled_slot = data.get('scheduledSlot') or data.get('scheduled_slot') or ''
        created_at = datetime.now().isoformat()
        
        conn = get_db_connection()
        cursor = conn.cursor()
        
        prof_name = 'In attesa di assegnazione'
        if not prof_id:
            cursor.execute("SELECT id FROM users WHERE account_type = 'professional' AND zone = ?", (zone,))
            candidates = [r[0] for r in cursor.fetchall()]
            if candidates:
                best_id = None
                best_score = -1.0
                for cand in candidates:
                    sc = calculate_reliability_score(cand)['reliabilityScore']
                    if sc > best_score:
                        best_score, best_id = sc, cand
                prof_id = best_id

        if prof_id:
            cursor.execute("SELECT first_name, last_name, company_name FROM users WHERE id = ?", (prof_id,))
            p_row = cursor.fetchone()
            if p_row: prof_name = f"{p_row[0] or ''} {p_row[1] or ''}".strip() or p_row[2] or 'Professionista Assegnato'

        cursor.execute("SELECT first_name, last_name, phone_number, address FROM users WHERE id = ?", (user_id,))
        u_row = cursor.fetchone()
        client_name = f"{u_row[0] or ''} {u_row[1] or ''}".strip() if u_row else 'Cliente'
        client_phone = u_row[2] if u_row and u_row[2] else ''
        client_addr = u_row[3] if u_row and u_row[3] else zone
        
        cursor.execute("""
            INSERT INTO tickets (id, user_id, professional_id, category, zone, diagnosis, suggested_parts, suggested_tools, job_id, urgency, status, created_at, scheduled_date, scheduled_slot)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (ticket_id, user_id, prof_id, category, zone, diagnosis, suggested_parts, suggested_tools, job_id, urgency, status, created_at, scheduled_date, scheduled_slot))
        
        if scheduled_date and scheduled_slot and prof_id:
            cursor.execute("""
                INSERT INTO pro_schedules (id, professional_id, date, time_slot, status, ticket_id, client_name, client_phone, notes, created_at)
                VALUES (?, ?, ?, ?, 'booked', ?, ?, ?, ?, ?)
            """, (str(uuid.uuid4()), prof_id, scheduled_date, scheduled_slot, ticket_id, client_name, client_phone, diagnosis, created_at))
            
        conn.commit()
        conn.close()
        
        job_ticket = {
            'id': ticket_id, 'job_id': job_id, 'type': 'ticket', 'job_type': 'work_order', 'status': status,
            'professional_id': prof_id, 'professional_name': prof_name, 'homeowner_id': user_id, 'user_id': user_id,
            'client_name': client_name, 'client_phone': client_phone, 'client_address': client_addr,
            'job_date': created_at, 'created_at': created_at, 'date': created_at,
            'category': category, 'zone': zone, 'diagnosis': diagnosis, 'suggested_parts': suggested_parts,
            'suggested_tools': suggested_tools, 'urgency': urgency, 'description': diagnosis, 'rating': None,
            'punctuality_rating': None, 'quality_rating': None, 'reliability_score': None,
            'scheduled_date': scheduled_date, 'scheduled_slot': scheduled_slot,
            'scheduledDate': scheduled_date, 'scheduledSlot': scheduled_slot
        }
        save_job(job_ticket)
        
        return jsonify({
            'message': 'Ticket confermato', 'ticketId': ticket_id,
            'ticket': {'id': ticket_id, 'jobId': job_id, 'userId': user_id, 'clientName': client_name, 'professionalId': prof_id, 'professionalName': prof_name, 'category': category, 'zone': zone, 'diagnosis': diagnosis, 'suggestedParts': suggested_parts, 'suggestedTools': suggested_tools, 'urgency': urgency, 'status': status, 'createdAt': created_at, 'scheduledDate': scheduled_date, 'scheduledSlot': scheduled_slot},
            'assignedProfessionalId': prof_id, 'status': status, 'scheduledDate': scheduled_date, 'scheduledSlot': scheduled_slot
        }), 201
        
    elif request.method == 'GET':
        prof_id = request.args.get('professional_id')
        user_id = request.args.get('user_id')
        status = request.args.get('status')
        zone = request.args.get('zone')
        
        if user_id:
            conn = get_db_connection()
            cursor = conn.cursor()
            cursor.execute("""
                SELECT t.id, t.user_id, t.professional_id, t.category, t.zone, t.diagnosis,
                       t.suggested_parts, t.urgency, t.status, t.created_at, t.job_id, t.suggested_tools,
                       p.first_name, p.last_name, p.company_name, p.phone_number,
                       t.scheduled_date, t.scheduled_slot
                FROM tickets t LEFT JOIN users p ON t.professional_id = p.id WHERE t.user_id = ? ORDER BY t.created_at DESC
            """, (user_id,))
            rows = cursor.fetchall()
            conn.close()
            
            user_tickets = []
            for r in rows:
                p_name = (f"{r[12] or ''} {r[13] or ''}".strip() or r[14]) if r[2] else 'In attesa di assegnazione'
                user_tickets.append({
                    'id': r[0], 'user_id': r[1], 'homeowner_id': r[1], 'professional_id': r[2], 'category': r[3],
                    'zone': r[4], 'diagnosis': r[5], 'description': r[5], 'suggested_parts': r[6], 'urgency': r[7],
                    'status': r[8], 'created_at': r[9], 'date': r[9], 'job_id': r[10], 'suggested_tools': r[11],
                    'professional_name': p_name, 'professional_phone': r[15] or '',
                    'scheduled_date': r[16] or '', 'scheduled_slot': r[17] or '',
                    'scheduledDate': r[16] or '', 'scheduledSlot': r[17] or ''
                })
            return jsonify(user_tickets), 200
        
        all_jobs = load_jobs_from_file()
        tickets = [j for j in all_jobs if j.get('type') in ('ticket', 'work_order') or j.get('diagnosis')]
        if prof_id: tickets = [t for t in tickets if t.get('professional_id') == prof_id]
        if status: tickets = [t for t in tickets if t.get('status') == status]
        if zone: tickets = [t for t in tickets if t.get('zone') == zone]
            
        tickets.sort(key=lambda x: x.get('created_at') or '', reverse=True)
        return jsonify(tickets), 200

@app.route('/api/tickets/<ticket_id>/status', methods=['PUT'])
def update_ticket_status(ticket_id):
    data = request.json or {}
    new_status = data.get('status')
    prof_id = data.get('professionalId')

    if not new_status: return jsonify({'error': 'Stato obbligatorio'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, professional_id, status FROM tickets WHERE id = ?", (ticket_id,))
    ticket = cursor.fetchone()
    if not ticket:
        conn.close()
        return jsonify({'error': 'Ticket non trovato'}), 404
        
    target_prof_id = prof_id or ticket[1]
    if target_prof_id:
        cursor.execute("UPDATE tickets SET status = ?, professional_id = ? WHERE id = ?", (new_status, target_prof_id, ticket_id))
    else:
        cursor.execute("UPDATE tickets SET status = ? WHERE id = ?", (new_status, ticket_id))
        
    conn.commit()
    conn.close()
    
    update_job_status(ticket_id, new_status, target_prof_id)
    score_data = calculate_reliability_score(target_prof_id) if target_prof_id else None
    
    return jsonify({
        'message': f'Stato ticket aggiornato a {new_status} in jobs.json', 'ticketId': ticket_id, 'status': new_status, 'updatedReliability': score_data
    }), 200

# ==========================================
# GESTIONE ORARI & PRENOTAZIONI PROFESSIONISTI
# ==========================================

def get_pro_working_hours(prof_id, conn=None):
    close_conn = False
    if conn is None:
        conn = get_db_connection()
        close_conn = True
    cursor = conn.cursor()
    cursor.execute("SELECT days, start_hour, end_hour, slot_duration FROM pro_working_hours WHERE professional_id = ?", (prof_id,))
    row = cursor.fetchone()
    if close_conn:
        conn.close()
    if row:
        try:
            days = json.loads(row[0]) if isinstance(row[0], str) else row[0]
        except Exception:
            days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        return {
            'professionalId': prof_id,
            'days': days,
            'startHour': row[1] or "08:00",
            'endHour': row[2] or "18:00",
            'slotDuration': row[3] or 2
        }
    return {
        'professionalId': prof_id,
        'days': ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
        'startHour': "08:00",
        'endHour': "18:00",
        'slotDuration': 2
    }

def generate_slots_for_hours(start_hour="08:00", end_hour="18:00", duration=2):
    slots = []
    try:
        sh = int(start_hour.split(':')[0])
        eh = int(end_hour.split(':')[0])
        curr = sh
        while curr < eh:
            nxt = min(curr + duration, 24)
            slots.append(f"{curr:02d}:00 - {nxt:02d}:00")
            curr = nxt
    except Exception:
        slots = ["08:00 - 10:00", "10:00 - 12:00", "12:00 - 14:00", "14:00 - 16:00", "16:00 - 18:00"]
    return slots

@app.route('/api/professionals/<prof_id>/working-hours', methods=['GET', 'POST'])
def manage_pro_working_hours(prof_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    if request.method == 'GET':
        wh = get_pro_working_hours(prof_id, conn)
        conn.close()
        return jsonify(wh), 200
    elif request.method == 'POST':
        data = request.json or {}
        days = data.get('days') or ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        start_hour = data.get('startHour') or "08:00"
        end_hour = data.get('endHour') or "18:00"
        slot_duration = int(data.get('slotDuration') or 2)
        days_json = json.dumps(days)

        cursor.execute("SELECT professional_id FROM pro_working_hours WHERE professional_id = ?", (prof_id,))
        if cursor.fetchone():
            cursor.execute("""
                UPDATE pro_working_hours 
                SET days = ?, start_hour = ?, end_hour = ?, slot_duration = ?
                WHERE professional_id = ?
            """, (days_json, start_hour, end_hour, slot_duration, prof_id))
        else:
            cursor.execute("""
                INSERT INTO pro_working_hours (professional_id, days, start_hour, end_hour, slot_duration)
                VALUES (?, ?, ?, ?, ?)
            """, (prof_id, days_json, start_hour, end_hour, slot_duration))
        conn.commit()
        conn.close()
        return jsonify({
            'message': 'Orari lavorativi aggiornati con successo',
            'workingHours': {
                'professionalId': prof_id,
                'days': days,
                'startHour': start_hour,
                'endHour': end_hour,
                'slotDuration': slot_duration
            }
        }), 200

@app.route('/api/professionals/<prof_id>/schedule', methods=['GET'])
def get_pro_schedule(prof_id):
    date_str = request.args.get('date')
    if not date_str:
        date_str = datetime.now().strftime("%Y-%m-%d")

    conn = get_db_connection()
    cursor = conn.cursor()

    working_hours = get_pro_working_hours(prof_id, conn)
    std_slots = generate_slots_for_hours(working_hours['startHour'], working_hours['endHour'], working_hours['slotDuration'])

    try:
        d_obj = datetime.strptime(date_str, "%Y-%m-%d")
        day_abbr_en = d_obj.strftime("%a")
        day_abbr_it_map = {'Mon': 'Lun', 'Tue': 'Mar', 'Wed': 'Mer', 'Thu': 'Gio', 'Fri': 'Ven', 'Sat': 'Sab', 'Sun': 'Dom'}
        day_it_name_map = {'Mon': 'Lunedì', 'Tue': 'Martedì', 'Wed': 'Mercoledì', 'Thu': 'Giovedì', 'Fri': 'Venerdì', 'Sat': 'Sabato', 'Sun': 'Domenica'}
        day_abbr_it = day_abbr_it_map.get(day_abbr_en, day_abbr_en)
        day_name_it = day_it_name_map.get(day_abbr_en, day_abbr_en)
        is_working_day = (day_abbr_en in working_hours['days']) or (day_abbr_it in working_hours['days'])
    except Exception:
        is_working_day = True
        day_name_it = ''

    # Slot bloccati o registrati direttamente
    cursor.execute("""
        SELECT id, time_slot, status, ticket_id, client_name, client_phone, notes 
        FROM pro_schedules 
        WHERE professional_id = ? AND date = ?
    """, (prof_id, date_str))
    sched_rows = cursor.fetchall()
    sched_map = {r[1]: {'id': r[0], 'timeSlot': r[1], 'status': r[2], 'ticketId': r[3], 'clientName': r[4], 'clientPhone': r[5], 'notes': r[6]} for r in sched_rows}

    # Ticket assegnati con data e ora
    cursor.execute("""
        SELECT t.id, t.scheduled_slot, t.category, t.diagnosis, t.status, t.urgency,
               u.first_name, u.last_name, u.phone_number, u.address
        FROM tickets t LEFT JOIN users u ON t.user_id = u.id
        WHERE t.professional_id = ? AND t.scheduled_date = ? AND t.status NOT IN ('rejected', 'cancelled')
    """, (prof_id, date_str))
    ticket_rows = cursor.fetchall()
    ticket_map = {}
    for tr in ticket_rows:
        if tr[1]:
            c_name = f"{tr[6] or ''} {tr[7] or ''}".strip() or 'Cliente'
            ticket_map[tr[1]] = {
                'ticketId': tr[0], 'timeSlot': tr[1], 'category': tr[2] or 'Manutenzione', 'diagnosis': tr[3] or '',
                'ticketStatus': tr[4] or 'pending', 'urgency': tr[5] or 'standard', 'clientName': c_name,
                'clientPhone': tr[8] or '', 'clientAddress': tr[9] or 'Milano'
            }

    conn.close()

    slots_result = []
    all_slot_times = list(std_slots)
    for st in sched_map.keys():
        if st and st not in all_slot_times: all_slot_times.append(st)
    for st in ticket_map.keys():
        if st and st not in all_slot_times: all_slot_times.append(st)

    for slot in all_slot_times:
        if slot in sched_map:
            sc = sched_map[slot]
            if sc['status'] == 'busy':
                slots_result.append({
                    'slot': slot, 'status': 'busy', 'notes': sc['notes'] or 'Impegnato / Bloccato', 'scheduleId': sc['id']
                })
            elif sc['status'] == 'booked':
                t_info = ticket_map.get(slot, {})
                slots_result.append({
                    'slot': slot, 'status': 'booked', 'scheduleId': sc['id'],
                    'ticketId': sc['ticketId'] or t_info.get('ticketId', ''),
                    'clientName': sc['clientName'] or t_info.get('clientName', 'Cliente'),
                    'clientPhone': sc['clientPhone'] or t_info.get('clientPhone', ''),
                    'clientAddress': t_info.get('clientAddress', ''),
                    'category': t_info.get('category', 'Manutenzione'),
                    'diagnosis': t_info.get('diagnosis', ''),
                    'urgency': t_info.get('urgency', 'standard'),
                    'ticketStatus': t_info.get('ticketStatus', 'confirmed'),
                    'notes': sc['notes'] or ''
                })
        elif slot in ticket_map:
            t_info = ticket_map[slot]
            slots_result.append({
                'slot': slot, 'status': 'booked',
                'ticketId': t_info['ticketId'],
                'clientName': t_info['clientName'],
                'clientPhone': t_info['clientPhone'],
                'clientAddress': t_info['clientAddress'],
                'category': t_info['category'],
                'diagnosis': t_info['diagnosis'],
                'urgency': t_info['urgency'],
                'ticketStatus': t_info['ticketStatus'],
                'notes': ''
            })
        else:
            slots_result.append({
                'slot': slot, 'status': 'available', 'notes': ''
            })

    total = len(slots_result)
    available = sum(1 for s in slots_result if s['status'] == 'available')
    booked = sum(1 for s in slots_result if s['status'] == 'booked')
    busy = sum(1 for s in slots_result if s['status'] == 'busy')

    return jsonify({
        'date': date_str,
        'dayName': day_name_it,
        'isWorkingDay': is_working_day,
        'workingHours': working_hours,
        'stats': {
            'total': total,
            'available': available,
            'booked': booked,
            'busy': busy
        },
        'slots': slots_result
    }), 200

@app.route('/api/professionals/<prof_id>/schedule/toggle-slot', methods=['POST'])
def toggle_pro_slot(prof_id):
    data = request.json or {}
    date_str = data.get('date')
    time_slot = data.get('timeSlot') or data.get('slot')
    target_status = data.get('status')
    notes = data.get('notes', '')

    if not date_str or not time_slot or not target_status:
        return jsonify({'error': 'Campi obbligatori mancanti (date, timeSlot, status)'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    if target_status == 'busy':
        cursor.execute("SELECT id FROM pro_schedules WHERE professional_id = ? AND date = ? AND time_slot = ? AND status = 'booked'", (prof_id, date_str, time_slot))
        if cursor.fetchone():
            conn.close()
            return jsonify({'error': 'Lo slot è già prenotato per un intervento con un cliente'}), 400
        
        cursor.execute("SELECT id FROM tickets WHERE professional_id = ? AND scheduled_date = ? AND scheduled_slot = ? AND status NOT IN ('rejected', 'cancelled')", (prof_id, date_str, time_slot))
        if cursor.fetchone():
            conn.close()
            return jsonify({'error': 'Lo slot è già assegnato a un ticket attivo'}), 400

        cursor.execute("DELETE FROM pro_schedules WHERE professional_id = ? AND date = ? AND time_slot = ?", (prof_id, date_str, time_slot))
        sched_id = str(uuid.uuid4())
        cursor.execute("""
            INSERT INTO pro_schedules (id, professional_id, date, time_slot, status, notes, created_at)
            VALUES (?, ?, ?, ?, 'busy', ?, ?)
        """, (sched_id, prof_id, date_str, time_slot, notes or 'Impegnato / Bloccato', datetime.now().isoformat()))
        conn.commit()
        conn.close()
        return jsonify({'message': f'Slot {time_slot} bloccato con successo', 'status': 'busy', 'slot': time_slot, 'date': date_str}), 200

    elif target_status == 'available':
        cursor.execute("DELETE FROM pro_schedules WHERE professional_id = ? AND date = ? AND time_slot = ? AND status = 'busy'", (prof_id, date_str, time_slot))
        conn.commit()
        conn.close()
        return jsonify({'message': f'Slot {time_slot} reso disponibile', 'status': 'available', 'slot': time_slot, 'date': date_str}), 200
    
    conn.close()
    return jsonify({'error': 'Stato non valido'}), 400

@app.route('/api/tickets/<ticket_id>/schedule', methods=['POST'])
def schedule_ticket(ticket_id):
    data = request.json or {}
    date_str = data.get('date')
    time_slot = data.get('timeSlot') or data.get('slot')
    prof_id = data.get('professionalId')
    notes = data.get('notes', '')

    if not date_str or not time_slot:
        return jsonify({'error': 'Data e fascia oraria sono obbligatori'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id, user_id, professional_id, category, diagnosis, status FROM tickets WHERE id = ?", (ticket_id,))
    ticket_row = cursor.fetchone()
    if not ticket_row:
        conn.close()
        return jsonify({'error': 'Ticket non trovato'}), 404

    target_prof = prof_id or ticket_row[2]
    if not target_prof:
        conn.close()
        return jsonify({'error': 'Nessun professionista assegnato al ticket'}), 400

    user_id = ticket_row[1]
    cursor.execute("SELECT first_name, last_name, phone_number FROM users WHERE id = ?", (user_id,))
    u_row = cursor.fetchone()
    client_name = f"{u_row[0] or ''} {u_row[1] or ''}".strip() if u_row else 'Cliente'
    client_phone = u_row[2] if u_row and u_row[2] else ''

    cursor.execute("""
        SELECT id, ticket_id, status FROM pro_schedules 
        WHERE professional_id = ? AND date = ? AND time_slot = ?
    """, (target_prof, date_str, time_slot))
    existing_sched = cursor.fetchone()
    if existing_sched:
        if existing_sched[2] == 'busy':
            conn.close()
            return jsonify({'error': f'Lo slot {time_slot} del {date_str} è contrassegnato come occupato/bloccato dal professionista'}), 409
        elif existing_sched[2] == 'booked' and existing_sched[1] != ticket_id:
            conn.close()
            return jsonify({'error': f'Lo slot {time_slot} del {date_str} è già prenotato per un altro intervento'}), 409

    new_status = 'accepted' if ticket_row[5] == 'pending' else ticket_row[5]
    cursor.execute("""
        UPDATE tickets 
        SET scheduled_date = ?, scheduled_slot = ?, professional_id = ?, status = ?
        WHERE id = ?
    """, (date_str, time_slot, target_prof, new_status, ticket_id))

    cursor.execute("DELETE FROM pro_schedules WHERE ticket_id = ?", (ticket_id,))
    cursor.execute("DELETE FROM pro_schedules WHERE professional_id = ? AND date = ? AND time_slot = ?", (target_prof, date_str, time_slot))
    
    sched_id = str(uuid.uuid4())
    cursor.execute("""
        INSERT INTO pro_schedules (id, professional_id, date, time_slot, status, ticket_id, client_name, client_phone, notes, created_at)
        VALUES (?, ?, ?, ?, 'booked', ?, ?, ?, ?, ?)
    """, (sched_id, target_prof, date_str, time_slot, ticket_id, client_name, client_phone, notes or ticket_row[4], datetime.now().isoformat()))

    conn.commit()
    conn.close()

    update_job_schedule(ticket_id, date_str, time_slot, target_prof)
    if new_status != ticket_row[5]:
        update_job_status(ticket_id, new_status, target_prof)

    return jsonify({
        'message': f'Intervento programmato per il {date_str} ({time_slot})',
        'ticketId': ticket_id,
        'scheduledDate': date_str,
        'scheduledSlot': time_slot,
        'professionalId': target_prof,
        'status': new_status
    }), 200

@app.route('/api/tickets/<ticket_id>/schedule', methods=['DELETE'])
def cancel_ticket_schedule(ticket_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE tickets SET scheduled_date = NULL, scheduled_slot = NULL WHERE id = ?", (ticket_id,))
    cursor.execute("DELETE FROM pro_schedules WHERE ticket_id = ?", (ticket_id,))
    conn.commit()
    conn.close()
    update_job_schedule(ticket_id, '', '')
    return jsonify({'message': 'Programmazione intervento annullata', 'ticketId': ticket_id}), 200

@app.route('/api/professionals/<prof_id>/appointments', methods=['GET'])
def get_professional_appointments(prof_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    today_str = datetime.now().strftime('%Y-%m-%d')
    
    cursor.execute("""
        SELECT ps.id, ps.date, ps.time_slot, ps.status, ps.ticket_id, ps.client_name, ps.client_phone, ps.notes,
               t.category, t.diagnosis, t.suggested_parts, t.suggested_tools, t.urgency, t.status,
               u.address, u.first_name, u.last_name, u.phone_number
        FROM pro_schedules ps
        LEFT JOIN tickets t ON ps.ticket_id = t.id
        LEFT JOIN users u ON t.user_id = u.id
        WHERE ps.professional_id = ? AND ps.status = 'booked'
        ORDER BY ps.date ASC, ps.time_slot ASC
    """, (prof_id,))
    
    rows = cursor.fetchall()
    appointments = []
    seen_ticket_ids = set()
    
    for r in rows:
        t_id = r[4] or ''
        if t_id:
            seen_ticket_ids.add(t_id)
        c_name = f"{r[15] or ''} {r[16] or ''}".strip() if (r[15] or r[16]) else (r[5] or 'Cliente')
        c_phone = r[17] or r[6] or 'N/D'
        c_addr = r[14] or 'Milano Centro'
        apt_date = r[1] or ''
        appointments.append({
            'scheduleId': r[0],
            'date': apt_date,
            'timeSlot': r[2] or '',
            'status': r[3],
            'ticketId': t_id,
            'clientName': c_name,
            'clientPhone': c_phone,
            'clientAddress': c_addr,
            'notes': r[7] or '',
            'category': r[8] or 'Manutenzione',
            'diagnosis': r[9] or r[7] or 'Intervento programmato',
            'suggestedParts': r[10] or '',
            'suggestedTools': r[11] or '',
            'urgency': r[12] or 'standard',
            'ticketStatus': r[13] or 'confirmed',
            'isPast': apt_date < today_str if apt_date else False
        })
    
    cursor.execute("""
        SELECT t.id, t.scheduled_date, t.scheduled_slot, t.category, t.diagnosis, t.suggested_parts, t.suggested_tools, t.urgency, t.status,
               u.address, u.first_name, u.last_name, u.phone_number
        FROM tickets t
        LEFT JOIN users u ON t.user_id = u.id
        WHERE t.professional_id = ? AND t.scheduled_date IS NOT NULL AND t.scheduled_date != ''
          AND t.status NOT IN ('rejected', 'cancelled')
        ORDER BY t.scheduled_date ASC, t.scheduled_slot ASC
    """, (prof_id,))
    for tr in cursor.fetchall():
        if tr[0] not in seen_ticket_ids:
            seen_ticket_ids.add(tr[0])
            c_name = f"{tr[10] or ''} {tr[11] or ''}".strip() if (tr[10] or tr[11]) else 'Cliente'
            apt_date = tr[1] or ''
            appointments.append({
                'scheduleId': '',
                'date': apt_date,
                'timeSlot': tr[2] or '',
                'status': 'booked',
                'ticketId': tr[0],
                'clientName': c_name,
                'clientPhone': tr[12] or 'N/D',
                'clientAddress': tr[9] or 'Milano Centro',
                'notes': '',
                'category': tr[3] or 'Manutenzione',
                'diagnosis': tr[4] or 'Intervento programmato',
                'suggestedParts': tr[5] or '',
                'suggestedTools': tr[6] or '',
                'urgency': tr[7] or 'standard',
                'ticketStatus': tr[8] or 'confirmed',
                'isPast': apt_date < today_str if apt_date else False
            })
            
    conn.close()
    appointments.sort(key=lambda x: (x.get('date', ''), x.get('timeSlot', '')))
    
    upcoming = [a for a in appointments if not a['isPast']]
    past = [a for a in appointments if a['isPast']]
    
    return jsonify({
        'total': len(appointments),
        'upcomingCount': len(upcoming),
        'pastCount': len(past),
        'appointments': appointments,
        'upcoming': upcoming,
        'past': past
    }), 200

@app.route('/api/bookings/direct', methods=['POST'])
def direct_booking():
    data = request.json or {}
    user_id = data.get('userId')
    prof_id = data.get('professionalId')
    date_str = data.get('date')
    time_slot = data.get('timeSlot')
    category = data.get('category', 'Manutenzione')
    diagnosis = data.get('diagnosis') or data.get('description') or data.get('problemDescription') or 'Richiesta intervento a domicilio'
    suggested_parts = data.get('suggestedParts', '')
    suggested_tools = data.get('suggestedTools', '')
    urgency = data.get('urgency', 'standard')
    notes = data.get('notes', '')

    if not user_id or not prof_id or not date_str or not time_slot:
        return jsonify({'error': 'userId, professionalId, date e timeSlot sono obbligatori'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT id, status FROM pro_schedules WHERE professional_id = ? AND date = ? AND time_slot = ?", (prof_id, date_str, time_slot))
    existing = cursor.fetchone()
    if existing:
        conn.close()
        return jsonify({'error': f'Lo slot {time_slot} del {date_str} non è più disponibile'}), 409

    cursor.execute("SELECT id FROM tickets WHERE professional_id = ? AND scheduled_date = ? AND scheduled_slot = ? AND status NOT IN ('rejected', 'cancelled')", (prof_id, date_str, time_slot))
    if cursor.fetchone():
        conn.close()
        return jsonify({'error': f'Lo slot {time_slot} del {date_str} è già occupato'}), 409

    cursor.execute("SELECT first_name, last_name, phone_number, address, zone FROM users WHERE id = ?", (user_id,))
    u_row = cursor.fetchone()
    client_name = f"{u_row[0] or ''} {u_row[1] or ''}".strip() if u_row else 'Cliente'
    client_phone = u_row[2] if u_row and u_row[2] else ''
    client_zone = u_row[4] if u_row and u_row[4] else 'Milano Centro'
    client_addr = u_row[3] if u_row and u_row[3] else client_zone

    cursor.execute("SELECT company_name, first_name, last_name FROM users WHERE id = ?", (prof_id,))
    p_row = cursor.fetchone()
    prof_name = p_row[0] or f"{p_row[1] or ''} {p_row[2] or ''}".strip() if p_row else 'Professionista Assegnato'

    ticket_id = str(uuid.uuid4())
    created_at = datetime.now().isoformat()
    status = 'confirmed'

    cursor.execute("""
        INSERT INTO tickets (id, user_id, professional_id, category, zone, diagnosis, suggested_parts, suggested_tools, urgency, status, created_at, scheduled_date, scheduled_slot)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (ticket_id, user_id, prof_id, category, client_zone, diagnosis, suggested_parts, suggested_tools, urgency, status, created_at, date_str, time_slot))

    sched_id = str(uuid.uuid4())
    cursor.execute("""
        INSERT INTO pro_schedules (id, professional_id, date, time_slot, status, ticket_id, client_name, client_phone, notes, created_at)
        VALUES (?, ?, ?, ?, 'booked', ?, ?, ?, ?, ?)
    """, (sched_id, prof_id, date_str, time_slot, ticket_id, client_name, client_phone, notes or diagnosis, created_at))

    conn.commit()
    conn.close()

    job_ticket = {
        'id': ticket_id, 'type': 'ticket', 'job_type': 'work_order', 'status': status,
        'professional_id': prof_id, 'professional_name': prof_name, 'homeowner_id': user_id, 'user_id': user_id,
        'client_name': client_name, 'client_phone': client_phone, 'client_address': client_addr,
        'job_date': created_at, 'created_at': created_at, 'date': created_at,
        'category': category, 'zone': client_zone, 'diagnosis': diagnosis, 'suggested_parts': suggested_parts,
        'suggested_tools': suggested_tools, 'urgency': urgency, 'description': diagnosis, 'rating': None,
        'punctuality_rating': None, 'quality_rating': None, 'reliability_score': None,
        'scheduled_date': date_str, 'scheduled_slot': time_slot,
        'scheduledDate': date_str, 'scheduledSlot': time_slot
    }
    save_job(job_ticket)

    return jsonify({
        'message': f'Prenotazione confermata per il {date_str} ({time_slot})!',
        'ticketId': ticket_id,
        'scheduledDate': date_str,
        'scheduledSlot': time_slot,
        'professionalId': prof_id,
        'professionalName': prof_name,
        'status': status
    }), 201

@app.route('/api/user-profile-summary/<user_id>', methods=['GET'])
def get_user_profile_summary(user_id):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, account_type, first_name, last_name, dob, address, phone_number, username, zone, city
        FROM users WHERE id=? OR username=?
    """, (user_id, user_id))
    user_row = cursor.fetchone()
    if not user_row:
        cursor.execute("SELECT id, company_name, service_type, address, phone_number, zone, city, first_name, last_name FROM users WHERE account_type = 'professional'")
        pros_rows = cursor.fetchall()
        rec_pros = []
        for op in pros_rows[:4]:
            sc = calculate_reliability_score(op[0], conn)
            c_name = op[1] or f"{op[7] or ''} {op[8] or ''}".strip() or 'Professionista'
            rec_pros.append({
                'id': op[0], 'companyName': c_name, 'serviceType': op[2] or 'Idraulico',
                'address': op[3] or '', 'phoneNumber': op[4] or '', 'zone': op[5] or 'Milano Centro',
                'city': op[6] or 'Milano', 'reliabilityScore': sc['reliabilityScore'],
                'avgQuality': sc['avgQuality'], 'avgPunctuality': sc['avgPunctuality'],
                'totalJobs': sc['totalJobs'], 'lastInteraction': '', 'isRecommended': True
            })
        conn.close()
        return jsonify({
            'user': {
                'id': user_id, 'username': user_id, 'firstName': 'Ospite', 'lastName': '',
                'accountType': 'homeowner', 'zone': 'Milano Centro', 'city': 'Milano',
                'address': 'Milano Centro (Pilota)', 'phoneNumber': ''
            },
            'currentTickets': [],
            'oldTickets': [],
            'recentProfessionals': rec_pros,
            'stats': {'activeTickets': 0, 'completedTickets': 0, 'recentPros': len(rec_pros), 'totalPros': len(rec_pros), 'avgRatingGiven': 5.0}
        }), 200

    actual_user_id = user_row[0]
    user_data = {
        'id': user_row[0],
        'accountType': user_row[1],
        'firstName': user_row[2] or '',
        'lastName': user_row[3] or '',
        'dob': user_row[4] or '',
        'address': user_row[5] or '',
        'phoneNumber': user_row[6] or '',
        'username': user_row[7] or '',
        'zone': user_row[8] or 'Milano Centro',
        'city': user_row[9] or 'Milano'
    }

    cursor.execute("""
        SELECT t.id, t.user_id, t.professional_id, t.category, t.zone, t.diagnosis,
               t.suggested_parts, t.urgency, t.status, t.created_at, t.job_id, t.suggested_tools,
               p.first_name, p.last_name, p.company_name, p.phone_number, p.service_type,
               t.scheduled_date, t.scheduled_slot
        FROM tickets t LEFT JOIN users p ON t.professional_id = p.id
        WHERE t.user_id = ?
        ORDER BY t.created_at DESC
    """, (actual_user_id,))
    ticket_rows = cursor.fetchall()

    current_tickets = []
    old_tickets = []
    involved_prof_ids = set()
    prof_last_interaction = {}

    for r in ticket_rows:
        p_name = (f"{r[12] or ''} {r[13] or ''}".strip() or r[14]) if r[2] else 'In attesa di assegnazione'
        t_obj = {
            'id': r[0], 'userId': r[1], 'professionalId': r[2], 'category': r[3] or 'Manutenzione',
            'zone': r[4] or 'Milano Centro', 'diagnosis': r[5] or '', 'suggestedParts': r[6] or '',
            'urgency': r[7] or 'Standard', 'status': r[8] or 'pending', 'createdAt': r[9],
            'jobId': r[10] or r[0], 'suggestedTools': r[11] or '',
            'professionalName': p_name, 'professionalPhone': r[15] or '',
            'serviceType': r[16] or '',
            'scheduledDate': r[17] or '',
            'scheduledSlot': r[18] or ''
        }
        if r[2]:
            involved_prof_ids.add(r[2])
            if r[2] not in prof_last_interaction or (r[9] and r[9] > prof_last_interaction[r[2]]):
                prof_last_interaction[r[2]] = r[9]

        if (r[8] or '').lower() in ('completed', 'rejected'):
            old_tickets.append(t_obj)
        else:
            current_tickets.append(t_obj)


    cursor.execute("""
        SELECT i.id, i.professional_id, i.homeowner_id, i.job_date, i.rating, i.description,
               i.punctuality_rating, i.quality_rating, i.reliability_score,
               p.first_name, p.last_name, p.company_name, p.phone_number, p.service_type,
               i.app_service_rating
        FROM interventions i LEFT JOIN users p ON i.professional_id = p.id
        WHERE i.homeowner_id = ?
        ORDER BY i.job_date DESC
    """, (actual_user_id,))
    int_rows = cursor.fetchall()

    st_category_map = {
        'plumber': 'Idraulica', 'electrician': 'Elettricità', 'gardener': 'Giardinaggio',
        'mason': 'Muratura', 'tv_technician': 'Antenna & TV', 'carpenter': 'Fabbro', 'painter': 'Tinteggiatura'
    }

    user_ratings = []
    for r in int_rows:
        prof_id = r[1]
        p_name = (f"{r[9] or ''} {r[10] or ''}".strip() or r[11]) if prof_id else 'Tecnico Specializzato'
        if prof_id:
            involved_prof_ids.add(prof_id)
            if prof_id not in prof_last_interaction or (r[3] and r[3] > prof_last_interaction[prof_id]):
                prof_last_interaction[prof_id] = r[3]

        cat_display = st_category_map.get(r[13]) or (r[13] or 'Manutenzione').capitalize()
        if r[4]:
            user_ratings.append(r[4])

        app_sr = r[14] if (len(r) > 14 and r[14] is not None) else 5
        old_tickets.append({
            'id': r[0],
            'type': 'intervention',
            'professionalId': prof_id,
            'professionalName': p_name,
            'professionalPhone': r[12] or '',
            'serviceType': r[13] or 'Manutenzione',
            'category': cat_display,
            'createdAt': r[3],
            'rating': r[4],
            'description': r[5] or 'Intervento completato con successo.',
            'diagnosis': r[5] or 'Intervento tecnico eseguito a domicilio.',
            'punctualityRating': r[6],
            'qualityRating': r[7],
            'reliabilityScore': r[8],
            'appServiceRating': app_sr,
            'status': 'completed'
        })

    old_tickets.sort(key=lambda x: x.get('createdAt') or '', reverse=True)

    # Recupera i feedback sul servizio applicazione rilasciati dall'utente
    cursor.execute("""
        SELECT id, service_rating, ai_accuracy_rating, ease_of_use_rating, feedback_text, created_at
        FROM app_feedbacks WHERE user_id = ? ORDER BY created_at DESC
    """, (actual_user_id,))
    fb_rows = cursor.fetchall()
    app_feedbacks = [{
        'id': fb[0], 'serviceRating': fb[1], 'aiAccuracyRating': fb[2],
        'easeOfUseRating': fb[3], 'feedbackText': fb[4] or '', 'createdAt': fb[5]
    } for fb in fb_rows]

    recent_pros = []
    for p_id in involved_prof_ids:
        cursor.execute("SELECT id, company_name, service_type, address, phone_number, zone, city, first_name, last_name FROM users WHERE id = ?", (p_id,))
        p_row = cursor.fetchone()
        if p_row:
            score_data = calculate_reliability_score(p_id, conn)
            c_name = p_row[1] or f"{p_row[7] or ''} {p_row[8] or ''}".strip() or 'Professionista'
            recent_pros.append({
                'id': p_row[0],
                'companyName': c_name,
                'serviceType': p_row[2] or 'Idraulico',
                'address': p_row[3] or '',
                'phoneNumber': p_row[4] or '',
                'zone': p_row[5] or 'Milano Centro',
                'city': p_row[6] or 'Milano',
                'reliabilityScore': score_data['reliabilityScore'],
                'avgQuality': score_data['avgQuality'],
                'avgPunctuality': score_data['avgPunctuality'],
                'totalJobs': score_data['totalJobs'],
                'lastInteraction': prof_last_interaction.get(p_id, '')
            })

    recent_pros.sort(key=lambda x: x.get('lastInteraction') or '', reverse=True)

    if len(recent_pros) < 3:
        cursor.execute("SELECT id, company_name, service_type, address, phone_number, zone, city, first_name, last_name FROM users WHERE account_type = 'professional'")
        other_pros = cursor.fetchall()
        for op in other_pros:
            if op[0] not in involved_prof_ids:
                sc = calculate_reliability_score(op[0], conn)
                c_name = op[1] or f"{op[7] or ''} {op[8] or ''}".strip() or 'Professionista'
                recent_pros.append({
                    'id': op[0],
                    'companyName': c_name,
                    'serviceType': op[2] or 'Idraulico',
                    'address': op[3] or '',
                    'phoneNumber': op[4] or '',
                    'zone': op[5] or 'Milano Centro',
                    'city': op[6] or 'Milano',
                    'reliabilityScore': sc['reliabilityScore'],
                    'avgQuality': sc['avgQuality'],
                    'avgPunctuality': sc['avgPunctuality'],
                    'totalJobs': sc['totalJobs'],
                    'lastInteraction': '',
                    'isRecommended': True
                })
                if len(recent_pros) >= 4:
                    break

    conn.close()

    avg_rat = round(sum(user_ratings) / len(user_ratings), 1) if user_ratings else 5.0
    app_ratings_list = [r[14] for r in int_rows if (len(r) > 14 and r[14] is not None)] + [fb['serviceRating'] for fb in app_feedbacks]
    avg_app_rating = round(sum(app_ratings_list) / len(app_ratings_list), 1) if app_ratings_list else 5.0

    return jsonify({
        'user': user_data,
        'currentTickets': current_tickets,
        'oldTickets': old_tickets,
        'recentProfessionals': recent_pros,
        'appFeedbacks': app_feedbacks,
        'stats': {
            'activeTickets': len(current_tickets),
            'completedTickets': len(old_tickets),
            'recentPros': len([p for p in recent_pros if not p.get('isRecommended')]),
            'totalPros': len(recent_pros),
            'avgRatingGiven': avg_rat,
            'avgAppServiceRating': avg_app_rating,
            'appFeedbacksCount': len(app_feedbacks)
        }
    }), 200

@app.route('/admin/users', methods=['GET'])
def get_admin_users():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, account_type, username, first_name, last_name, company_name, vat_number, service_type, address, phone_number, zone, city FROM users ORDER BY account_type, username")
    users = cursor.fetchall()
    conn.close()
    result = [{'id': u[0], 'accountType': u[1], 'username': u[2], 'firstName': u[3], 'lastName': u[4], 'companyName': u[5], 'vatNumber': u[6], 'serviceType': u[7], 'address': u[8], 'phoneNumber': u[9], 'zone': u[10] or 'Milano Centro', 'city': u[11] or 'Milano'} for u in users]
    return jsonify(result), 200
    
def get_available_jobs_for_chat(category=None, matched_job_id=None):
    all_jobs = load_jobs_from_file()
    available = []
    seen = set()
    for j in all_jobs:
        j_id = j.get('id')
        if not j_id or j_id in seen: continue
        diag = j.get('diagnosis') or j.get('description') or ''
        if len(diag) < 15 or 'ottimo intervento' in diag.lower() or 'puntuale' in diag.lower() or 'test lavoro' in diag.lower(): continue
        cat = j.get('category') or 'Manutenzione'
        is_matched = bool(matched_job_id and (j_id == matched_job_id or matched_job_id in j_id))
        if category and not is_matched and cat.lower() != category.lower(): continue
        seen.add(j_id)
        available.append({
            'id': j_id, 'category': cat, 'title': diag[:90], 'suggested_parts': j.get('suggested_parts') or '',
            'suggested_tools': j.get('suggested_tools') or '', 'urgency': j.get('urgency') or 'Standard',
            'zone': j.get('zone') or 'Milano Centro', 'status': j.get('status') or 'available', 'is_matched': is_matched
        })
        if len(available) >= 5: break
    available.sort(key=lambda x: (not x['is_matched']))
    return available

# -------------------------------------------------------------
# LOGICA DI CHAT AGGIORNATA PER SUPPORTARE SESSIONI MULTIPLE
# -------------------------------------------------------------
@app.route('/api/chat', methods=['POST'])
def chat_with_gemini():
    data = request.json or {}
    message = data.get('message')
    audio_base64 = data.get('audio')
    mime_type = data.get('mimeType')
    user_id = data.get('userId')
    interaction_id = data.get('interactionId')

    if message and isinstance(message, str):
        message = message.strip() or None
    if audio_base64 and isinstance(audio_base64, str):
        audio_base64 = audio_base64.strip() or None

    if not message and not audio_base64:
        return jsonify({'error': 'Nessun messaggio di testo o registrazione vocale valida ricevuta.'}), 400

    chat_history = []
    chat_row_id = interaction_id
    
    # Se viene passato un interaction_id, cerchiamo di caricare la sessione di chat esistente
    if user_id and chat_row_id:
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            cursor.execute("SELECT messages FROM chats WHERE id = ? AND user_id = ?", (chat_row_id, user_id))
            chat_row = cursor.fetchone()
            conn.close()
            if chat_row and chat_row[0]:
                chat_history = json.loads(chat_row[0])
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
        available_jobs = get_available_jobs_for_chat(category=category, matched_job_id=matched_job_id)
        
        # ID della chat appena creata o esistente
        new_interaction_id = result.get('interactionId')

        if user_id:
            try:
                conn = get_db_connection()
                cursor = conn.cursor()
                now_iso = datetime.now().isoformat()
                chat_history.append({'role': 'user', 'text': message if message else 'Messaggio Vocale', 'isVoice': bool(audio_base64), 'timestamp': now_iso})
                chat_history.append({'role': 'assistant', 'text': result['text'], 'ticket': ticket_data, 'available_jobs': available_jobs, 'timestamp': now_iso})
                serialized = json.dumps(chat_history)
                
                cursor.execute("SELECT id FROM chats WHERE id = ?", (new_interaction_id,))
                exists = cursor.fetchone()
                if exists:
                    cursor.execute("UPDATE chats SET messages = ?, updated_at = ? WHERE id = ?", (serialized, now_iso, new_interaction_id))
                else:
                    cursor.execute("INSERT INTO chats (id, user_id, messages, updated_at) VALUES (?, ?, ?, ?)", (new_interaction_id, user_id, serialized, now_iso))
                conn.commit()
                conn.close()
            except Exception as db_err:
                print(f"[SQLite Chat History Save Error]: {db_err}")

        return jsonify({
            'response': result['text'], 'ticket': ticket_data, 'available_jobs': available_jobs, 'interactionId': new_interaction_id
        }), 200

    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/chat/history/<user_id>', methods=['GET', 'DELETE'])
def manage_chat_history(user_id):
    """Recupera la lista delle chat distinte per l'utente, oppure le elimina tutte."""
    conn = get_db_connection()
    cursor = conn.cursor()
    
    if request.method == 'GET':
        cursor.execute("SELECT id, messages, updated_at FROM chats WHERE user_id = ? ORDER BY updated_at DESC", (user_id,))
        rows = cursor.fetchall()
        conn.close()
        chats = []
        for r in rows:
            try:
                msgs = json.loads(r[1]) if r[1] else []
            except:
                msgs = []
            chats.append({'id': r[0], 'messages': msgs, 'updatedAt': r[2]})
        return jsonify({'chats': chats}), 200
        
    elif request.method == 'DELETE':
        cursor.execute("DELETE FROM chats WHERE user_id = ?", (user_id,))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Cronologia chat cancellata con successo'}), 200

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5050))
    app.run(debug=False, port=port)