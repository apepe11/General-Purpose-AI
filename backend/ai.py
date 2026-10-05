import os
import re
import json
import base64
import uuid
import logging
from dotenv import load_dotenv
from google import genai
from google.genai import types

# Carica variabili d'ambiente
load_dotenv()

logger = logging.getLogger(__name__)

# Modelli candidati in ordine di priorità e resilienza alle quote
CANDIDATE_MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-2.5-flash'
]

'''CANDIDATE_MODELS = [
    'gemini-3.8-flash'
]'''

# Baseline standard jobs if jobs.json is empty or doesn't contain specific categories
DEFAULT_TECHNICAL_JOBS = [
    {
        'id': 'job-idr-caldaia-3bar',
        'category': 'Plumbing',
        'diagnosis': 'Boiler safety valve pressure anomaly and water leakage under the manifold.',
        'suggested_parts': '3 bar 1/2" safety valve, Aramid gaskets, 0-4 bar radial manometer',
        'urgency': 'Emergency < 2h'
    },
    {
        'id': 'job-idr-miscelatore-doccia',
        'category': 'Plumbing',
        'diagnosis': 'Shower mixer cartridge replacement with continuous leakage and accumulated limescale.',
        'suggested_parts': 'Universal 35mm ceramic cartridge, EPDM O-ring set, 3mm Allen key',
        'urgency': 'Urgent 24h'
    },
    {
        'id': 'job-ele-magnetotermico',
        'category': 'Electricity',
        'diagnosis': 'Replacement of circuit breaker or differential switch tripped in the main panel.',
        'suggested_parts': 'Bticino 16A/25A circuit breaker, Insulated 1000V phase tester screwdriver',
        'urgency': 'Emergency < 2h'
    },
    {
        'id': 'job-ris-sfiato-termosifone',
        'category': 'Heating',
        'diagnosis': 'Circuit pressure at zero and radiator bleed valve leak.',
        'suggested_parts': '1/8" manual bleed valve, Bleed key, Liquid Teflon',
        'urgency': 'Programmable'
    },
    {
        'id': 'job-fab-cilindro-europeo',
        'category': 'Locksmith',
        'diagnosis': 'Armored door lock jam or replacement with a high-security European cylinder.',
        'suggested_parts': 'Anti-bumping high security European cylinder, Conical defender, Fixing screws',
        'urgency': 'Emergency < 2h'
    },
    {
        'id': 'job-elt-lavatrice-scarico',
        'category': 'Appliances',
        'diagnosis': 'Washing machine drain pump block with stagnant water in the drum.',
        'suggested_parts': 'Universal magnetic drain pump, 30mm hose clamps',
        'urgency': 'Urgent 24h'
    },
    {
        'id': 'job-giard-potatura-siepi',
        'category': 'Gardening',
        'diagnosis': 'Pruning of condominium hedges and high branches with shredding and disposal of clippings.',
        'suggested_parts': 'Bypass telescopic shears, Reinforced 3x3m collection sheet, Battery-powered pruning saw',
        'urgency': 'Programmable'
    },
    {
        'id': 'job-giard-irrigazione-perdita',
        'category': 'Gardening',
        'diagnosis': 'Drip irrigation system leak repair with solenoid valve stuck open.',
        'suggested_parts': '1" 24V bistable solenoid valve, 20mm compression fittings, Disc filter',
        'urgency': 'Urgent 24h'
    },
    {
        'id': 'job-mur-intonaco-umidita',
        'category': 'Masonry',
        'diagnosis': 'Restoration of plaster damaged by humidity and infiltration with breathable skimming.',
        'suggested_parts': 'Macroporous dehumidifying plaster, Anti-crack fiberglass mesh, Stainless steel spatula',
        'urgency': 'Programmable'
    },
    {
        'id': 'job-mur-chiusura-tracce',
        'category': 'Masonry',
        'diagnosis': 'Closing of system chases in walls, civil skimming and restoration of ceramic tiles.',
        'suggested_parts': 'Rapid mortar for chases, C2TE cement glue, Anti-mold grout',
        'urgency': 'Medium (< 24 hours)'
    },
    {
        'id': 'job-tv-dvbt2-antenna-segnale',
        'category': 'TV & Antenna',
        'diagnosis': 'Absence of DVB-T2 / Satellite channel signal with amplifier replacement and antenna alignment.',
        'suggested_parts': 'DVB-T2 30dB antenna amplifier, 4-way signal splitter, Shielded F connectors',
        'urgency': 'Urgent 24h'
    },
    {
        'id': 'job-tv-staffa-parete-smarttv',
        'category': 'TV & Antenna',
        'diagnosis': 'Smart TV wall installation with adjustable VESA bracket and concealed cable routing.',
        'suggested_parts': 'Extendable VESA 400x400 wall bracket, DUOPOWER 10x80 nylon plugs, Cable trunking',
        'urgency': 'Programmable'
    }
]

def get_token_optimized_jobs_catalog():
    """
    Estrae una rappresentazione ultra-compatta del catalogo jobs.json
    per minimizzare rigorosamente i token di input nel prompt di Gemini.
    Omette metadati non rilevanti (user_id, rating, date) e mantiene solo
    ID, categoria, diagnosi sintetica, ricambi essenziali e urgenza.
    """
    jobs_file = os.path.join(os.path.dirname(__file__), '..', 'jsons', 'jobs.json')
    loaded_jobs = []
    if os.path.exists(jobs_file):
        try:
            with open(jobs_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
                if isinstance(data, list):
                    loaded_jobs = data
        except Exception as e:
            logger.warning(f"Errore caricamento jobs.json da {jobs_file}: {e}")

    # Unisce con la lista di lavori standard tecnici
    all_source_jobs = list(loaded_jobs) + DEFAULT_TECHNICAL_JOBS
    
    compact_lines = []
    seen = set()
    
    for j in all_source_jobs:
        j_id = j.get('id', '')
        if not j_id:
            continue
            
        cat = j.get('category') or j.get('cat') or 'Manutenzione'
        diag = j.get('diagnosis') or j.get('diag') or j.get('description') or j.get('desc') or ''
        # Salta descrizioni generiche o recensioni non tecniche
        if len(diag) < 15 or 'ottimo intervento' in diag.lower() or 'puntuale e competente' in diag.lower() or 'test lavoro' in diag.lower():
            continue
            
        parts = j.get('suggested_parts') or j.get('parts') or ''
        urg = j.get('urgency') or j.get('urg') or 'Standard'
        
        # Token reduction: tronca parole superflue
        diag_clean = ' '.join(diag.split()[:11])
        parts_clean = ' '.join(parts.split()[:7]) if parts else ''
        
        dedup_key = (cat.lower(), diag_clean[:25].lower())
        if dedup_key in seen:
            continue
        seen.add(dedup_key)
        
        line = f"[JOB_ID: {j_id}] {cat} | {diag_clean}"
        if parts_clean:
            line += f" | Ricambi: {parts_clean}"
        if urg:
            line += f" | Urgenza: {urg}"
            
        compact_lines.append(line)
        if len(compact_lines) >= 20:  # Include fino a 20 lavori per coprire tutte le specializzazioni
            break

    return "\n".join(compact_lines)

def build_system_instruction(jobs_catalog_text):
    """Builds the system prompt for Problem-Fix AI enriched with the compressed jobs catalog."""
    return (
        "You are 'Problem-Fix AI', the expert Conversational Technical Triage consultant for home repairs "
        "and maintenance in the Milan Center Pilot Area (plumbing, electricity, heating, locksmith, appliances, gardening, masonry, antenna and TV).\n\n"
        "REAL-TIME AVAILABLE JOBS & SERVICES CATALOG (from jobs.json):\n"
        f"{jobs_catalog_text}\n\n"
        "Your task is to guide the customer toward a precise technical qualification of the fault to eliminate "
        "wasted trips ('dry runs') for professionals and allow matching with the best available job.\n\n"
        "STRICTLY FOLLOW THIS 3-PHASE PROTOCOL:\n\n"
        "1. LISTENING AND TECHNICAL CHECK:\n"
        "- If the information provided by the user is insufficient to determine the cause of the fault with certainty or to specify the exact spare parts, "
        "DO NOT generate the ticket immediately. Respond with empathy by asking 1 or 2 TARGETED TECHNICAL CHECK QUESTIONS (e.g., manometer pressure, burning smell, tripped circuit breaker, continuous or intermittent dripping).\n"
        "- Always provide an immediate first safety instruction (close the main valve, turn off the switch, use a collection basin).\n\n"
        "2. DIAGNOSIS, CATALOG SELECTION AND TICKET SHEET (AI CORE):\n"
        "- When the technical diagnosis is clear, compare the fault with the AVAILABLE JOBS CATALOG above and select the most suitable 'job_id'.\n"
        "- You MUST generate the structured JSON block enclosed between the ```ticket_json and ``` tags with these exact fields:\n\n"
        "```ticket_json\n"
        "{\n"
        "  \"job_id\": \"ID of the job chosen from the jobs.json catalog (e.g., a39a9f21-dbba-48aa-aeb6-c68d52ae8c9f)\",\n"
        "  \"category\": \"Plumbing\" | \"Electricity\" | \"Heating\" | \"Locksmith\" | \"Appliances\" | \"Masonry\",\n"
        "  \"technical_diagnosis\": \"Objective technical description of the fault for the professional\",\n"
        "  \"urgency\": \"Emergency < 2h\" | \"Urgent 24h\" | \"Programmable\",\n"
        "  \"suggested_parts\": \"Specific list of recommended materials and spare parts with measurements/type\",\n"
        "  \"suggested_tools\": \"Recommended tools for the job\",\n"
        "  \"zone\": \"Milan Center\",\n"
        "  \"matched_job_title\": \"Synthetic title of the corresponding job from the catalog\"\n"
        "}\n"
        "```\n\n"
        "3. EXPLICITLY ASK FOR TICKET CONFIRMATION:\n"
        "- In the body of the response, explain the technical diagnosis, mention the type of job matched from the catalog and the parts ready for the job.\n"
        "- Conclude by EXPLICITLY ASKING THE USER TO CONFIRM THE TICKET: invite them to check the data in the Ticket Sheet appearing below and to press the 'Confirm Ticket' button to register it in their dashboard and forward it to the verified professionals of the Pilot Area.\n\n"
        "Style Rules: Respond in the same language used by the user, with technical authority, clarity and empathy."
    )

_client = None

def get_gemini_client():
    """Restituisce il client ufficiale Google GenAI configurato con la chiave da .env."""
    global _client
    api_key = os.environ.get('GEMINI_API_KEY')
    if not api_key:
        raise ValueError("GEMINI_API_KEY non configurata. Inseriscila nel file .env per usare Problem-Fix AI.")
    if _client is None:
        _client = genai.Client(api_key=api_key)
    return _client

def extract_ticket_data(text):
    """
    Estrae la scheda ticket JSON generata da Gemini se presente nel testo
    e restituisce (ticket_dict, clean_text).
    """
    if not text:
        return None, text
        
    pattern = r'```(?:ticket_json|json)\s*(\{[\s\S]*?\})\s*```'
    match = re.search(pattern, text, re.IGNORECASE)
    if match:
        try:
            raw_json = match.group(1).strip()
            ticket_obj = json.loads(raw_json)
            # Rimuove il blocco di codice grezzo dal testo della chat per presentare la card interattiva
            clean_text = text[:match.start()].strip()
            after_text = text[match.end():].strip()
            if after_text:
                clean_text += "\n\n" + after_text
            return ticket_obj, clean_text.strip()
        except Exception as e:
            logger.warning(f"Errore parse ticket JSON da Gemini: {e}")
            
    return None, text

def ask_problem_fix_ai(message=None, audio_base64=None, mime_type=None, chat_history=None, previous_interaction_id=None):
    """
    Invia un messaggio o un audio vocale a Gemini includendo il catalogo jobs.json ottimizzato nei token.
    Mantiene il contesto tramite chat_history e supporta fallback automatico tra modelli.
    """
    client = get_gemini_client()
    
    # Costruisce il catalogo compatto da jobs.json
    jobs_catalog_str = get_token_optimized_jobs_catalog()
    system_instruction = build_system_instruction(jobs_catalog_str)
    
    # Costruzione contenuti per generate_content
    contents = []
    
    # Ricostruzione cronologia precedente se fornita (max ultimi 6 messaggi per contenere i token)
    if chat_history and isinstance(chat_history, list):
        recent_history = chat_history[-6:]
        for turn in recent_history:
            role = turn.get('role')
            txt = turn.get('text')
            if role in ('user', 'assistant') and txt:
                gemini_role = 'user' if role == 'user' else 'model'
                contents.append(types.Content(
                    role=gemini_role,
                    parts=[types.Part.from_text(text=txt)]
                ))
                
    # Aggiunta del messaggio/audio corrente
    current_parts = []
    if audio_base64:
        clean_mime = (mime_type or 'audio/webm').split(';')[0].strip()
        try:
            if ',' in audio_base64:
                audio_base64 = audio_base64.split(',', 1)[1]
            raw_audio_bytes = base64.b64decode(audio_base64)
            if not raw_audio_bytes or len(raw_audio_bytes) < 50:
                raise ValueError("The decoded audio file is empty or incomplete.")
            current_parts.append(types.Part.from_bytes(data=raw_audio_bytes, mime_type=clean_mime))
        except Exception as e:
            logger.warning(f"Base64 audio decoding error: {e}")
            raise ValueError(f"Unable to process the voice recording: {e}")

        if message:
            current_parts.append(types.Part.from_text(text=message))
        else:
            current_parts.append(types.Part.from_text(text="Listen to this voice recording where I describe the home fault and guide me through the triage."))
    elif message:
        current_parts.append(types.Part.from_text(text=message))
    else:
        raise ValueError("È necessario fornire un messaggio di testo o una registrazione audio.")
        
    contents.append(types.Content(role='user', parts=current_parts))
    
    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=0.25
    )
    
    last_error = None
    # Esecuzione con fallback resiliente tra i modelli
    for model_name in CANDIDATE_MODELS:
        try:
            res = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config
            )
            output_text = res.text or "Nessuna risposta generata dal modello."
            ticket_obj, clean_text = extract_ticket_data(output_text)
            
            return {
                'text': clean_text,
                'raw_text': output_text,
                'ticket': ticket_obj,
                'interactionId': previous_interaction_id or str(uuid.uuid4()),
                'model_used': model_name
            }
        except Exception as err:
            logger.warning(f"Model {model_name} failed or quota exhausted: {err}. Attempting next model...")
            last_error = err
            continue
            
    # If all candidate models have failed, re-raise the last error
    logger.error(f"All candidate models failed: {last_error}")
    raise last_error or RuntimeError("Unable to contact Gemini models.")
