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

# Baseline standard jobs se jobs.json è vuoto o non contiene categorie specifiche
DEFAULT_TECHNICAL_JOBS = [
    {
        'id': 'job-idr-caldaia-3bar',
        'category': 'Idraulica',
        'diagnosis': 'Anomalia valvola di sicurezza pressione caldaia e trafilamento acqua sotto collettore.',
        'suggested_parts': 'Valvola di sicurezza 3 bar 1/2", Guarnizioni aramidiche, Manometro radiale 0-4 bar',
        'urgency': 'Emergenza < 2h'
    },
    {
        'id': 'job-idr-miscelatore-doccia',
        'category': 'Idraulica',
        'diagnosis': 'Sostituzione cartuccia miscelatore doccia con trafilamento continuo e calcare accumulato.',
        'suggested_parts': 'Cartuccia ceramica 35mm universale, Set O-ring EPDM, Chiave a brugola 3mm',
        'urgency': 'Urgente 24h'
    },
    {
        'id': 'job-ele-magnetotermico',
        'category': 'Elettricità',
        'diagnosis': 'Sostituzione interruttore magnetotermico o differenziale scattato quadro generale.',
        'suggested_parts': 'Interruttore magnetotermico 16A/25A bticino, Cacciavite cercafase isolato 1000V',
        'urgency': 'Emergenza < 2h'
    },
    {
        'id': 'job-ris-sfiato-termosifone',
        'category': 'Riscaldamento',
        'diagnosis': 'Pressione circuito a zero e perdita valvola di sfiato termosifone.',
        'suggested_parts': 'Valvolina di sfiato manuale 1/8", Chiavetta sfiato, Teflon liquido',
        'urgency': 'Programmabile'
    },
    {
        'id': 'job-fab-cilindro-europeo',
        'category': 'Fabbro',
        'diagnosis': 'Blocco serratura porta blindata o sostituzione con cilindro europeo di sicurezza.',
        'suggested_parts': 'Cilindro europeo alta sicurezza anti-bumping, Defender coniche, Viti di fissaggio',
        'urgency': 'Emergenza < 2h'
    },
    {
        'id': 'job-elt-lavatrice-scarico',
        'category': 'Elettrodomestici',
        'diagnosis': 'Blocco pompa di scarico lavatrice con acqua stagnante nel cestello.',
        'suggested_parts': 'Elettropompa di scarico magnetica universale, Fascette stringitubo 30mm',
        'urgency': 'Urgente 24h'
    },
    {
        'id': 'job-giard-potatura-siepi',
        'category': 'Giardinaggio',
        'diagnosis': 'Potatura siepi condominiali e rami secchi ad alto fusto con triturazione e smaltimento sfalci.',
        'suggested_parts': 'Cesoie telescopiche bypass, Telo raccolta rinforzato 3x3m, Motosega da potatura a batteria',
        'urgency': 'Programmabile'
    },
    {
        'id': 'job-giard-irrigazione-perdita',
        'category': 'Giardinaggio',
        'diagnosis': 'Riparazione perdita impianto irrigazione a goccia con elettrovalvola bloccata aperta.',
        'suggested_parts': 'Elettrovalvola bistabile 1" 24V, Raccordi a compressione 20mm, Filtro a dischi',
        'urgency': 'Urgente 24h'
    },
    {
        'id': 'job-mur-intonaco-umidita',
        'category': 'Muratura',
        'diagnosis': 'Ripristino intonaco ammalorato da umidità e infiltrazione con rasatura traspirante.',
        'suggested_parts': 'Intonaco deumidificante macroporoso, Rete in fibra di vetro antifessura, Spatola inox',
        'urgency': 'Programmabile'
    },
    {
        'id': 'job-mur-chiusura-tracce',
        'category': 'Muratura',
        'diagnosis': 'Chiusura tracce impiantistiche a parete, rasatura civile e ripristino piastrelle ceramica.',
        'suggested_parts': 'Malta rapida per tracce, Colla cementizia C2TE, Stucco fughe antimuffa',
        'urgency': 'Media (< 24 ore)'
    },
    {
        'id': 'job-tv-dvbt2-antenna-segnale',
        'category': 'Antenna & TV',
        'diagnosis': 'Assenza segnale canali DVB-T2 / Satellite con sostituzione amplificatore e puntamento antenna.',
        'suggested_parts': 'Amplificatore antenna DVB-T2 30dB, Partitore segnale 4 uscite, Connettori F schermati',
        'urgency': 'Urgente 24h'
    },
    {
        'id': 'job-tv-staffa-parete-smarttv',
        'category': 'Antenna & TV',
        'diagnosis': 'Installazione a parete Smart TV con staffa VESA regolabile e passaggio cavi a scomparsa.',
        'suggested_parts': 'Staffa a muro VESA 400x400 estendibile, Tasselli nylon DUOPOWER 10x80, Canalina coprifili',
        'urgency': 'Programmabile'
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
    """Costruisce il system prompt di Problem-Fix AI arricchito dal catalogo jobs compresso."""
    return (
        "Sei 'Problem-Fix AI', il consulente esperto di Conversational Technical Triage per riparazioni "
        "e manutenzione domestica nell'Area Pilota di Milano Centro (idraulica, elettricità, riscaldamento, fabbro, elettrodomestici, giardinaggio, muratura, antenne e TV).\n\n"
        "CATALOGO LAVORI & SERVIZI DISPONIBILI IN TEMPO REALE (da jobs.json):\n"
        f"{jobs_catalog_text}\n\n"
        "Il tuo compito è guidare il cliente verso una qualificazione tecnica precisa del guasto per eliminare "
        "le uscite a vuoto ('dry runs') dei professionisti e permettere l'abbinamento al miglior lavoro disponibile.\n\n"
        "SEGUI RIGOROSAMENTE QUESTO PROTOCOLLO A 3 FASI:\n\n"
        "1. ASCOLTO E CONTROLLO TECNICO:\n"
        "- Se le informazioni fornite dall'utente sono insufficienti per determinare con certezza la causa del guasto o per specificare i ricambi esatti, "
        "NON generare subito il ticket. Rispondi con empatia ponendo 1 o 2 DOMANDE MIRATE DI CONTROLLO TECNICO (es. bar del manometro, odore di bruciato, differenziale scattato, gocciolamento continuo o intermittente).\n"
        "- Fornisci sempre una prima istruzione di sicurezza immediata (chiudere rubinetto generale, disattivare interruttore, bacinella di raccolta).\n\n"
        "2. DIAGNOSI, SCELTA DAL CATALOGO E SCHEDA TICKET (AI CORE):\n"
        "- Quando la diagnosi tecnica è chiara, confronta il guasto con il CATALOGO LAVORI DISPONIBILI sopra riportato e seleziona il 'job_id' più idoneo.\n"
        "- Genera OBBLIGATORIAMENTE il blocco JSON strutturato racchiuso tra i tag ```ticket_json e ``` con questi campi esatti:\n\n"
        "```ticket_json\n"
        "{\n"
        "  \"job_id\": \"ID del lavoro scelto dal catalogo jobs.json (es. a39a9f21-dbba-48aa-aeb6-c68d52ae8c9f)\",\n"
        "  \"category\": \"Idraulica\" | \"Elettricità\" | \"Riscaldamento\" | \"Fabbro\" | \"Elettrodomestici\" | \"Muratura\",\n"
        "  \"technical_diagnosis\": \"Descrizione tecnica oggettiva del guasto per il professionista\",\n"
        "  \"urgency\": \"Emergenza < 2h\" | \"Urgente 24h\" | \"Programmabile\",\n"
        "  \"suggested_parts\": \"Elenco specifico dei materiali e ricambi raccomandati con misure/tipologia\",\n"
        "  \"suggested_tools\": \"Attrezzatura raccomandata per l'intervento\",\n"
        "  \"zone\": \"Milano Centro\",\n"
        "  \"matched_job_title\": \"Titolo sintetico del lavoro corrispondente dal catalogo\"\n"
        "}\n"
        "```\n\n"
        "3. CHIEDI ESPLICITAMENTE LA CONFERMA DEL TICKET:\n"
        "- Nel corpo della risposta, spiega la diagnosi tecnica, menziona il tipo di lavoro abbinato dal catalogo e i ricambi pronti per l'intervento.\n"
        "- Concludi CHIEDENDO ESPLICITAMENTE ALL'UTENTE DI CONFERMARE IL TICKET: invitalo a verificare i dati nella Scheda Ticket comparsa sotto e a premere il pulsante 'Conferma Ticket' per registrarlo nella propria bacheca e inoltrarlo ai professionisti verificati dell'Area Pilota.\n\n"
        "Regole di Stile: Rispondi sempre in italiano, con autorevolezza tecnica, chiarezza ed empatia."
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
            # Rimuove eventuale header data:audio/...;base64,
            if ',' in audio_base64:
                audio_base64 = audio_base64.split(',', 1)[1]
            raw_audio_bytes = base64.b64decode(audio_base64)
            if not raw_audio_bytes or len(raw_audio_bytes) < 50:
                raise ValueError("Il file audio decodificato è vuoto o incompleto.")
            current_parts.append(types.Part.from_bytes(data=raw_audio_bytes, mime_type=clean_mime))
        except Exception as e:
            logger.warning(f"Errore decodifica base64 audio: {e}")
            raise ValueError(f"Impossibile elaborare la registrazione vocale: {e}")
            
        if message:
            current_parts.append(types.Part.from_text(text=message))
        else:
            current_parts.append(types.Part.from_text(text="Ascolta questa registrazione vocale in cui descrivo il guasto domestico e guidami nel triage."))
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
            logger.warning(f"Modello {model_name} fallito o quota esaurita: {err}. Tentativo con modello successivo...")
            last_error = err
            continue
            
    # Se tutti i modelli della lista hanno fallito, rilancia l'ultimo errore
    logger.error(f"Tutti i modelli candidati hanno fallito: {last_error}")
    raise last_error or RuntimeError("Impossibile contattare i modelli Gemini.")
