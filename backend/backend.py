from flask import Flask, request, jsonify
from flask_cors import CORS
import sqlite3
import hashlib
import uuid
from datetime import datetime

app = Flask(__name__)
CORS(app)

def init_db():
    conn = sqlite3.connect('database.db')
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
            address TEXT NOT NULL,
            phone_number TEXT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL
        )
    ''')
    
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
    
    # Nuova tabella per gli interventi e i rating
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS interventions (
            id TEXT PRIMARY KEY,
            professional_id TEXT NOT NULL,
            homeowner_id TEXT NOT NULL,
            job_date TIMESTAMP NOT NULL,
            rating INTEGER NOT NULL,
            description TEXT,
            FOREIGN KEY(professional_id) REFERENCES users(id),
            FOREIGN KEY(homeowner_id) REFERENCES users(id)
        )
    ''')
    
    conn.commit()
    conn.close()

init_db()

def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()

@app.route('/signup', methods=['POST'])
def signup():
    data = request.json
    try:
        conn = sqlite3.connect('database.db')
        cursor = conn.cursor()
        user_id = str(uuid.uuid4())
        acc_type = data.get('accountType')
        
        if acc_type == 'homeowner':
            cursor.execute("""
                INSERT INTO users (id, account_type, first_name, last_name, dob, address, username, password_hash) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (user_id, acc_type, data.get('firstName'), data.get('lastName'), data.get('dob'), data.get('address'), data.get('username'), hash_password(data.get('password'))))
        else:
            cursor.execute("""
                INSERT INTO users (id, account_type, company_name, vat_number, service_type, address, phone_number, username, password_hash) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (user_id, acc_type, data.get('companyName'), data.get('vatNumber'), data.get('serviceType'), data.get('address'), data.get('phoneNumber'), data.get('username'), hash_password(data.get('password'))))
            
        conn.commit()
        return jsonify({'message': 'User created successfully', 'userId': user_id, 'accountType': acc_type}), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Username already exists'}), 400
    finally:
        conn.close()

@app.route('/login', methods=['POST'])
def login():
    data = request.json
    conn = sqlite3.connect('database.db')
    cursor = conn.cursor()
    cursor.execute("SELECT id, account_type FROM users WHERE username=? AND password_hash=?", (data['username'], hash_password(data['password'])))
    user = cursor.fetchone()
    conn.close()

    if user:
        return jsonify({'message': 'Login successful', 'userId': user[0], 'accountType': user[1]}), 200
    return jsonify({'error': 'Invalid credentials'}), 401

@app.route('/profile/<user_id>', methods=['GET'])
def get_profile(user_id):
    conn = sqlite3.connect('database.db')
    cursor = conn.cursor()
    cursor.execute("SELECT account_type, first_name, last_name, dob, company_name, vat_number, service_type, address, phone_number, username FROM users WHERE id=?", (user_id,))
    user = cursor.fetchone()
    conn.close()

    if user:
        return jsonify({
            'accountType': user[0], 'firstName': user[1], 'lastName': user[2], 'dob': user[3],
            'companyName': user[4], 'vatNumber': user[5], 'serviceType': user[6], 'address': user[7],
            'phoneNumber': user[8], 'username': user[9]
        }), 200
    return jsonify({'error': 'User not found'}), 404

@app.route('/profile/<user_id>', methods=['PUT', 'DELETE'])
def manage_profile(user_id):
    conn = sqlite3.connect('database.db')
    cursor = conn.cursor()
    
    if request.method == 'PUT':
        data = request.json
        acc_type = data.get('accountType')
        try:
            if acc_type == 'homeowner':
                cursor.execute("UPDATE users SET first_name=?, last_name=?, dob=?, address=?, username=? WHERE id=?", 
                               (data.get('firstName'), data.get('lastName'), data.get('dob'), data.get('address'), data.get('username'), user_id))
            else:
                cursor.execute("UPDATE users SET company_name=?, vat_number=?, service_type=?, address=?, phone_number=?, username=? WHERE id=?", 
                               (data.get('companyName'), data.get('vatNumber'), data.get('serviceType'), data.get('address'), data.get('phoneNumber'), data.get('username'), user_id))
            conn.commit()
            return jsonify({'message': 'Profile updated'}), 200
        except sqlite3.IntegrityError:
            return jsonify({'error': 'Username already in use'}), 400
        finally:
            conn.close()
            
    elif request.method == 'DELETE':
        try:
            cursor.execute("DELETE FROM chats WHERE user_id=?", (user_id,))
            cursor.execute("DELETE FROM favorites WHERE user_id=? OR professional_id=?", (user_id, user_id))
            cursor.execute("DELETE FROM interventions WHERE professional_id=? OR homeowner_id=?", (user_id, user_id))
            cursor.execute("DELETE FROM users WHERE id=?", (user_id,))
            conn.commit()
            return jsonify({'message': 'Account deleted'}), 200
        except Exception as e:
            return jsonify({'error': str(e)}), 500
        finally:
            conn.close()

@app.route('/professionals', methods=['GET'])
def get_professionals():
    service_type = request.args.get('service_type')
    conn = sqlite3.connect('database.db')
    cursor = conn.cursor()
    
    query = """
        SELECT u.id, u.company_name, u.service_type, u.address, u.phone_number,
               COALESCE(AVG(i.rating), 0) as avg_rating, COUNT(i.id) as review_count
        FROM users u
        LEFT JOIN interventions i ON u.id = i.professional_id
        WHERE u.account_type = 'professional'
    """
    params = []
    if service_type:
        query += " AND u.service_type = ?"
        params.append(service_type)
        
    query += " GROUP BY u.id"
    cursor.execute(query, params)
    pros = cursor.fetchall()
    conn.close()
    
    result = [{'id': p[0], 'companyName': p[1], 'serviceType': p[2], 'address': p[3], 'phoneNumber': p[4], 'avgRating': round(p[5], 1), 'reviewCount': p[6]} for p in pros]
    return jsonify(result), 200

@app.route('/favorites/<user_id>', methods=['GET', 'POST', 'DELETE'])
def manage_favorites(user_id):
    conn = sqlite3.connect('database.db')
    cursor = conn.cursor()
    
    if request.method == 'GET':
        cursor.execute("""
            SELECT u.id, u.company_name, u.service_type, u.address, u.phone_number, COALESCE(AVG(i.rating), 0), COUNT(i.id)
            FROM favorites f 
            JOIN users u ON f.professional_id = u.id 
            LEFT JOIN interventions i ON u.id = i.professional_id
            WHERE f.user_id = ?
            GROUP BY u.id
        """, (user_id,))
        favs = cursor.fetchall()
        conn.close()
        return jsonify([{'id': p[0], 'companyName': p[1], 'serviceType': p[2], 'address': p[3], 'phoneNumber': p[4], 'avgRating': round(p[5],1), 'reviewCount': p[6]} for p in favs]), 200
        
    elif request.method == 'POST':
        prof_id = request.json.get('professionalId')
        try:
            cursor.execute("INSERT INTO favorites (user_id, professional_id) VALUES (?, ?)", (user_id, prof_id))
            conn.commit()
            return jsonify({'message': 'Added to favorites'}), 201
        except sqlite3.IntegrityError:
            return jsonify({'message': 'Already in favorites'}), 200
        finally:
            conn.close()
            
    elif request.method == 'DELETE':
        prof_id = request.json.get('professionalId')
        cursor.execute("DELETE FROM favorites WHERE user_id=? AND professional_id=?", (user_id, prof_id))
        conn.commit()
        conn.close()
        return jsonify({'message': 'Removed from favorites'}), 200

@app.route('/interventions', methods=['POST'])
def add_intervention():
    data = request.json
    try:
        conn = sqlite3.connect('database.db')
        cursor = conn.cursor()
        int_id = str(uuid.uuid4())
        
        cursor.execute("""
            INSERT INTO interventions (id, professional_id, homeowner_id, job_date, rating, description) 
            VALUES (?, ?, ?, ?, ?, ?)
        """, (int_id, data['professionalId'], data['homeownerId'], datetime.now().isoformat(), data['rating'], data['description']))
        
        conn.commit()
        return jsonify({'message': 'Rating submitted successfully'}), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

@app.route('/dashboard/<prof_id>', methods=['GET'])
def get_dashboard(prof_id):
    conn = sqlite3.connect('database.db')
    cursor = conn.cursor()
    
    # Get basic stats
    cursor.execute("""
        SELECT COALESCE(AVG(rating), 0), COUNT(id) FROM interventions WHERE professional_id = ?
    """, (prof_id,))
    stats = cursor.fetchone()
    
    # Get history
    cursor.execute("""
        SELECT i.job_date, i.rating, i.description, u.first_name, u.last_name
        FROM interventions i
        JOIN users u ON i.homeowner_id = u.id
        WHERE i.professional_id = ?
        ORDER BY i.job_date DESC
    """, (prof_id,))
    history = cursor.fetchall()
    conn.close()
    
    return jsonify({
        'avgRating': round(stats[0], 1),
        'totalJobs': stats[1],
        'history': [{
            'date': h[0],
            'rating': h[1],
            'description': h[2],
            'clientName': f"{h[3]} {h[4]}"
        } for h in history]
    }), 200

if __name__ == '__main__':
    app.run(debug=True, port=5000)