# Problem-Fix AI 🛠️🤖
> **Piattaforma Intelligente di Triage Tecnico Conversazionale & Property Management**  
> Progetto per il corso di *Business and Project Management*.

Problem-Fix AI rivoluziona il mercato del **Property Management & Home Services** interponendosi tra la domanda (proprietari e inquilini) e l'offerta (idraulici, elettricisti, fabbri, tecnici della manutenzione) attraverso un **Triage Tecnico Intelligente** basato su **Google Gemini 3.8 Flash** e un **Dynamic Reputation System meritocratico**.

---

## 📑 Indice
1. [Il Problema e il Product-Market Fit](#il-problema-e-il-product-market-fit)
2. [La Soluzione Abilitata dall'IA](#la-soluzione-abilitata-dallia)
3. [Funzionalità Chiave](#funzionalità-chiave)
   - [Triage Conversazionale, Catalogo jobs.json Token-Optimized & Generazione Ticket](#1-triage-conversazionale-catalogo-jobsjson-token-optimized--generazione-ticket)
   - [Eliminazione Uscite a Vuoto (Zero Dry Runs)](#2-eliminazione-uscite-a-vuoto-zero-dry-runs)
   - [Dynamic Reputation System & Algoritmo di Ranking](#3-dynamic-reputation-system--algoritmo-di-ranking)
   - [Strategia di Lancio & Profilazione Geografica Pilota](#4-strategia-di-lancio--profilazione-geografica-pilota)
4. [Schermate e Portali](#schermate-e-portali)
   - [Portale Homeowner (Privato & Inquilino)](#-portale-homeowner-privato--inquilino)
   - [Schermata Profilo Utente Completa](#-schermata-profilo-utente-profile-modal)
   - [Dashboard del Professionista](#-dashboard-del-professionista-pro-dashboard)
   - [Gestione Amministrativa](#%EF%B8%8F-gestione-amministrativa-admin)
5. [Architettura Tecnica & Modello Dati](#architettura-tecnica--modello-dati)
   - [Archiviazione Veloce & Token-Optimized dei Lavori](#archiviazione-veloce--token-optimized-dei-lavori-jsonsjobsjson)
   - [Endpoint REST API Principali](#-endpoint-rest-api-principali)
   - [Struttura del Progetto](#-struttura-del-progetto)
   - [Schema Database SQLite](#schema-database-sqlite-databasedb)
6. [Installazione e Avvio Rapido](#installazione-e-avvio-rapido)
7. [Account Demo di Test](#account-demo-di-test)

---

## 🔍 Il Problema e il Product-Market Fit

Storicamente, il mercato della manutenzione domestica è afflitto da profonde asimmetrie informative, attriti di comunicazione e inefficienze logistiche:

* **Lato B2C (Utenti & Inquilini):** Di fronte a un'emergenza domestica (perdita d'acqua, corto circuito, caldaia in blocco), l'utente medio prova forte ansia e stress (*phone call anxiety* tipica di Millennials e Gen-Z). Fatica a descrivere il guasto in termini tecnici oggettivi, ricorrendo a formulazioni generiche o confuse.
* **Lato B2B (Artigiani & PMI di Manutenzione):** Piccole imprese e liberi professionisti ricevono messaggi frammentari che non consentono di diagnosticare l'entità del guasto. Questo provoca gravi inefficienze logistiche: orari disorganizzati e soprattutto un elevato tasso di **"dry runs" (uscite a vuoto)**. Arrivare sul posto e scoprire di non avere il ricambio corretto comporta danni economici e azzera la marginalità giornaliera.
* **Inadeguatezza delle Soluzioni Esistenti:** Portali tradizionali (Pagine Gialle, ProntoPro) costringono l'utente non esperto a compilare lunghi form rigidi di auto-diagnosi, senza abbattere la barriera linguistica tra il gergo comune del cliente e il gergo tecnico del manutentore.

---

## 💡 La Soluzione Abilitata dall'IA

Problem-Fix AI automatizza e ottimizza l'intero processo di qualificazione del problema e assegnazione dell'intervento:

1. **Comprensione del Linguaggio Naturale & Traduzione Semantica:** L'utente invia un messaggio di testo informale o una nota vocale registrata direttamente in chat. L'IA interpreta il contesto, pone domande di approfondimento empatiche e traduce il panico dell'utente in un **Ticket Tecnico Standardizzato**.
2. **Zero Dry Runs:** L'IA estrae una stima del guasto e redige l'elenco dei **ricambi e attrezzi necessari**, consentendo al tecnico di arrivare sul posto equipaggiato con tutto l'occorrente fin dal primo viaggio.
3. **Smart Scheduling Meritocratico:** L'algoritmo distribuisce le commesse dando priorità ai professionisti con il più alto punteggio di affidabilità (*Reliability Score*), garantendo la presa in carico entro 5 minuti nell'area pilota.

---

## 🚀 Funzionalità Chiave

### 1. Triage Conversazionale, Catalogo `jobs.json` Token-Optimized & Generazione Ticket
- Integrazione nativa con **Google Gemini (SDK ufficiale `google-genai`)** con supporto multi-turn e fallback automatico ad alta resilienza (`gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-2.5-flash`).
- **Catalogo Dinamico `jobs.json` Compresso nei Token:** Il prompt di triage include una sintesi ultra-compatta dei lavori e servizi disponibili in tempo reale (ID, categoria, diagnosi, ricambi ed urgenza) limitata a soli ~250 token per minimizzare i costi di inferenza e azzerare le latenze.
- **Workflow Interattivo:**
  1. **Messaggio Utente:** Invio del guasto tramite testo o registrazione vocale audio (*MediaRecorder / Web Audio API*).
  2. **Elaborazione AI & Controllo:** Se i dettagli sono vaghi, l'IA pone 1-2 domande mirate di controllo tecnico + istruzioni di sicurezza immediate.
  3. **Abbinamento Lavoro & Richiesta Conferma:** L'IA formula la diagnosi, abbina il guasto al `job_id` corrispondente da `jobs.json` e mostra nella chat la **Scheda Ticket Interattiva** con la lista dei lavori disponibili in quel momento, pulsante per visualizzare il JSON grezzo e pulsante **"Conferma Ticket"**.
  4. **Registrazione in Bacheca Utente:** Alla conferma, il ticket viene salvato in SQLite (`tickets`) e sincronizzato in `jobs.json`.
- **Tabella Dedicata "I Miei Ticket" per l'Utente:** Accessibile direttamente dal menu a tendina del profilo (cliccando sull'avatar in alto a destra, con badge numerico dinamico dei ticket attivi) e dalle schede ticket in chat. Permette di consultare in tempo reale lo stato dei propri ordini di lavoro (In attesa, Confermato, In Corso, Completato), i ricambi raccomandati, l'urgenza e i dettagli del professionista assegnato.

### 2. Eliminazione Uscite a Vuoto (Zero Dry Runs)
- Generazione automatica di Work Orders contenenti:
  - **Diagnosi Tecnica Preliminare**
  - **Job ID & Titolo Lavoro Associato** dal catalogo `jobs.json`
  - **Ricambi e Attrezzatura Consigliata** (es. *Valvola a molla 3 bar 1/2", Guarnizioni aramidiche, Manometro 0-4 bar*)
  - Livello di Urgenza (*Alta < 2h*, *Media < 24h*, *Standard*)
  - Dati cliente e indirizzo georeferenziato.

### 3. Dynamic Reputation System & Algoritmo di Ranking
Non potendo vincolare i fornitori con contratti da dipendenti, la piattaforma sfrutta meritocrazia e visibilità come leve di allineamento:

$$\text{Reliability Score} = (\text{Qualità} \times 0.6) + (\text{Puntualità} \times 0.4) - \text{Penalità Rifiuti}$$

* **Qualità della Riparazione (60%):** Media ponderata delle valutazioni fornite dai clienti sulla perizia tecnica e risoluzione definitiva.
* **Puntualità & Rispetto SLA (40%):** Media del rispetto della finestra temporale e della rapidità di intervento.
* **Penalità Rifiuti:** `-0.20 punti` per ogni ticket rifiutato dal professionista (fino a max `-2.0 punti`). I fornitori inaffidabili o che non rispettano gli impegni subiscono una riduzione del ranking fino all'esclusione silenziosa dall'algoritmo di dispatching.
* **Cold Start & Incentivi:** Punteggio iniziale promozionale a `5.00 / 5.0` per i nuovi tecnici per azzerare lo svantaggio durante il periodo di onboarding.

### 4. Strategia di Lancio & Profilazione Geografica Pilota
- **Area Pilota Circoscritta:** **Milano Centro (CAP 20121 - Duomo, Brera, Cairoli, Cordusio)**.
- **SLA Garantito:** Intervento assegnato a un professionista disponibile entro 5 minuti dalla richiesta. Nessuna espansione verso altre zone fino alla saturazione del contingente locale.
- **Incentivo Supply-Side:** **1° Mese Gratuito** (zero commissioni di piattaforma per i tecnici affiliati).

---

## 🖥️ Schermate e Portali

### 👤 Portale Homeowner (Privato & Inquilino)
- **Pulsante "New Ticket" & Triage Guidato**:
  - Posizionato sia nella barra laterale sinistra (`#new-ticket-btn`) che nell'header della finestra *"I Miei Ticket"* (`#modal-new-ticket-btn`).
  - Avvia immediatamente una nuova sessione di diagnosi tecnica con 4 preset rapidi (*Perdita d'Acqua, Caldaia / Riscaldamento, Guasto Elettrico, Serratura / Fabbro*) e predispone l'input per la descrizione libera o la registrazione vocale.
- **Chat di Conversational Technical Triage**: interazione in linguaggio naturale o vocale con Gemini per l'inquadramento del guasto.
- **Registratore Vocale Web Audio**: invio nativo di note vocali con animazione live delle onde sonore, timer e player audio custom.
- **Scheda Ticket Interattiva & Catalogo Lavori in Chat**:
  - Diagnosi tecnica preliminare e badge di urgenza (*Emergenza < 2h*, *Urgente 24h*, *Programmabile*).
  - Materiali e ricambi raccomandati con attrezzi consigliati (Zero Dry-Runs).
  - **Catalogo Lavori Disponibili (jobs.json)**: visualizzazione dei lavori correlati disponibili in tempo reale con badge *🎯 Lavoro Abbinato (Consigliato)*.
  - **Pulsante "Conferma Ticket"**: registrazione con 1 click nel database SQLite e nell'archivio `jobs.json`, con auto-assegnazione al professionista leader per Reliability Score.
  - **Viewer JSON integrato**: pulsante per espandere/collassare il payload JSON grezzo per trasparenza tecnica.
- **Tabella Dedicata "I Miei Ticket & Ordini di Lavoro" (`#user-tickets-modal`)**:
  - Accessibile tramite voce dedicata nel menu a tendina dell'icona profilo (`I miei Ticket` con badge numerico dei ticket attivi) e dalle schede di conferma ticket in chat.
  - Tabella completa e responsive con ID, timestamp, Categoria & Job ID associato da `jobs.json`, Diagnosi, Ricambi, Urgenza, Stato in tempo reale (*Confermato, In attesa, In corso, Completato*) e dettagli del tecnico incaricato (nome, ditta, telefono).
- **Directory Professionisti**: filtri per mestiere (*Idraulico, Elettricista, Fabbro, Imbianchino, Giardiniere, Muratore, Tecnico TV*), badge di affidabilità e visualizzazione della reperibilità garantita entro 5 minuti.
- **Modal di Valutazione Intervento a Doppia Metrica**: voto separato a 5 stelle per Qualità (60%) e Puntualità (40%), con calcolo dinamico live dell'impatto sul Reliability Score.
- **Gestione Preferiti**: salvataggio rapido dei professionisti di fiducia con icona a cuore.

### 👤 Schermata Profilo Utente (`#profile-modal`)
- **Accessibilità Universale**: accessibile con 1 click sia dalla barra di navigazione del cliente sia dall'header della dashboard del professionista (`#pro-profile-btn`).
- **Identificativo & Avatar Dinamico**: iniziali stilizzate dinamiche (o della ditta), badge del ruolo (*Cliente Residenziale*, *Professionista Affiliato*, *Amministratore*), `@username` e hub pilota (*Milano Centro*).
- **Barra Statistiche Live (`#prof-stats-bar`)**:
  - *Cliente*: conteggio ticket inviati, interventi completati e tecnici preferiti.
  - *Professionista*: Reliability Score live, medie di qualità/puntualità, totale lavori e penalità.
  - *Amministratore*: totale utenti registrati e totale ticket nel sistema.
- **Gestione Dati Anagrafici & Recapiti**: visualizzazione e modifica di Nome/Ditta, Telefono, Indirizzo, Città, Zona e Partita IVA.
- **Sicurezza & Credenziali**: aggiornamento opzionale della password con hashing crittografico SHA-256 e verifica di conferma.
- **Danger Zone**: eliminazione definitiva dell'account con rimozione sincronizzata in SQLite e `jsons/jobs.json`.

### 🧰 Dashboard del Professionista (`#pro-dashboard`)
- **Header Professionista con Dati Ditta & Profilo**: visualizzazione del nome ditta/professionista, pulsante rapido per la **Schermata Profilo** (`#pro-profile-btn`) e Logout rapido.
- **Widget Dynamic Reputation System**: indicatore del Reliability Score (es. 4.87 / 5.0), scomposizione Qualità (60%) vs Puntualità (40%), contatore penalità rifiuti e badge di priorità assegnazione.
- **Sezione Ordini di Lavoro (Work Orders & Triage AI)**:
  - Visualizzazione ticket con diagnosi tecnica qualificata da Gemini e **box ricambi consigliati**.
  - Pulsanti operativi: *Accetta Intervento*, *Rifiuta (-0.2 penale)* con conferma guidata, *Segna come Completato*.
- **Storico Interventi & Recensioni**: dettaglio di ogni lavoro completato con voto di qualità, voto di puntualità e feedback testuale del cliente.

### ⚙️ Gestione Amministrativa (Admin)
- Ispezione e gestione degli utenti registrati nel database SQLite locale (`database.db`) tramite endpoint REST protetto (`/admin/users`).
- Visualizzazione e verifica del ruolo (*admin, homeowner, professional*), recapiti, partita IVA e zona di competenza.

---

## 🏗️ Architettura Tecnica & Modello Dati

### Stack Tecnologico
* **Backend:** Python 3, Flask, SQLite3, `jsons/jobs.json` Fast Storage & In-Memory Cache, `google-genai` (Gemini 3.8 Flash), Flask-CORS, python-dotenv.
* **Frontend:** Single-Page Application (SPA) reattiva in HTML5, Vanilla JavaScript (ES6+), Tailwind CSS, Font Awesome.
* **Audio:** Web Audio API, `MediaRecorder` API per messaggi e note vocali utente.

### Archiviazione Veloce & Token-Optimized dei Lavori (`jsons/jobs.json`)
Per garantire la massima velocità (*low-latency I/O*), minimizzare il consumo di memoria e **abbattere drasticamente l'impronta di token** per i modelli di intelligenza artificiale:
- Tutti i lavori (ordini di lavoro / tickets e interventi completati con recensioni) vengono archiviati esclusivamente nel file dedicato **`jsons/jobs.json`**.
- **Ottimizzazione Token Estrema (>70% risparmio token):**
  - **Minificazione continua:** JSON compresso su riga singola senza ritorni a capo o spaziature (`separators=(',', ':')`).
  - **Chiavi condensate:** `t` (tipo: `'i'` intervento, `'t'` ticket), `st` (stato: `'comp'`, `'pend'`, `'prog'`, `'rej'`), `pid` (professional_id), `uid` (user_id), `name` (client_name), `dt` (timestamp senza microsecondi), `cat` (category), `desc` (description), `diag` (diagnosis), `parts` (suggested_parts), `urg` (urgency), `r` (rating), `q` (quality), `p` (punctuality), `rel` (reliability score), `tid` (ticket_id).
  - **Zero valori null o ridondanti:** I campi opzionali o privi di valore (es. rating per ticket pendenti) vengono completamente omessi dal file JSON, risparmiando decine di token per record.
  - **Normalizzazione trasparente:** Nel backend Python (`backend/backend.py`) e nelle risposte API per il frontend (`/dashboard/<prof_id>`, `/api/tickets`, `/interventions`), i dati vengono espansi al volo con le chiavi canoniche estese per una compatibilità totale al 100%.
- L'algoritmo del **Dynamic Reputation System** (Reliability Score: qualità 60%, puntualità 40%, penalità rifiuti) e il caricamento della dashboard del professionista operano direttamente sulla cache veloce in memoria alimentata da `jsons/jobs.json`, azzerando i tempi di roundtrip al database relazionale.
- Endpoint dedicati:
  - `GET /api/jobs`: consultazione rapida dei lavori con filtri opzionali (`professional_id`, `user_id`, `status`, `type`), con parametro `?compact=true` per ricevere la forma condensata a token minimi.
  - `POST /api/jobs`: salvataggio diretto di un nuovo lavoro in `jsons/jobs.json` (accetta sia formato esteso che ultra-compatto).

### 🔌 Endpoint REST API Principali

| Metodo | Rotta | Descrizione |
|---|---|---|
| `POST` | `/api/chat` | Triage conversazionale testo e audio vocale (WebM base64) con Gemini. Inietta il catalogo `jobs.json` compresso e restituisce la diagnosi, il blocco `ticket` strutturato e la lista `available_jobs`. |
| `POST` | `/api/tickets` | Conferma e creazione del ticket. Salva in SQLite (`tickets`) e sincronizza il work order in `jobs.json`, auto-assegnando il professionista migliore dell'Area Pilota. |
| `GET` | `/api/tickets` | Elenco ticket e ordini di lavoro. Con `?user_id=...` interroga i ticket dell'homeowner con join sui recapiti del professionista; con `?professional_id=...` filtra le commesse assegnate. |
| `PUT` | `/api/tickets/<id>/status` | Aggiornamento stato ticket (*accepted*, *rejected*, *completed*). L'azione *rejected* applica la penalità `-0.20` al Reliability Score del professionista. |
| `GET` | `/professionals` | Directory dei professionisti verificati nell'Area Pilota, filtrabile per `service_type` (*plumber, electrician, carpenter, painter, gardener, mason, tv_technician*), con punteggi di qualità e puntualità. |
| `POST` | `/interventions` | Registrazione intervento completato con votazione separata su Qualità e Puntualità e ricalcolo automatico del Reliability Score. |
| `GET` | `/dashboard/<prof_id>` | Metriche in tempo reale del professionista (score, statistiche lavori, work orders e recensioni lette dalla cache veloce). |
| `GET` | `/profile/<user_id>` | Recupero profilo (tramite ID UUID o username) con metriche di attività e reputazione contestuali (ticket e preferiti per clienti; Reliability Score per professionisti; conteggi per admin). |
| `PUT` | `/profile/<user_id>` | Modifica dei dati anagrafici, recapiti telefonici, indirizzo, sede ditta e cambio password con cifratura crittografica SHA-256. |
| `DELETE` | `/profile/<user_id>` | Eliminazione sicura dell'account con rimozione sincronizzata a cascata in SQLite (`users`, `tickets`, `interventions`, `favorites`, `chats`) e in `jsons/jobs.json`. |
| `GET` | `/favorites/<user_id>` | Elenco degli ID dei professionisti salvati tra i preferiti dall'utente. |
| `POST` | `/favorites/<user_id>` | Aggiunta o rimozione (toggle) di un professionista dai preferiti dell'utente. |
| `GET` | `/api/jobs` | Consultazione dei lavori e ticket archiviati in `jsons/jobs.json` con filtri opzionali (`user_id`, `professional_id`, `status`, `type`) e parametro `?compact=true` per formato compresso ultra-ridotto. |
| `POST` | `/api/jobs` | Registrazione diretta di un lavoro nel file `jsons/jobs.json` (accetta sia formato canonico che compresso). |
| `GET/DELETE` | `/api/chat/history/<user_id>` | Consultazione o cancellazione della cronologia chat salvata in SQLite. |


### 📁 Struttura del Progetto
```text
General-Purpose-AI/
├── backend/
│   ├── backend.py        # Server Flask, routing REST, cache e sincronizzazione DB/JSON
│   └── ai.py             # Integrazione Google Gemini 3.8 Flash, audio triage e prompt
├── frontend/
│   └── ui.html           # Single-Page Application (Chat vocale, Dashboard Pro, Profilo, Admin)
├── jsons/
│   └── jobs.json         # Archivio rapido token-optimized per lavori e ticket
├── database.db           # Database relazionale SQLite locale
├── main.py               # Entrypoint principale per avviare il server
├── requirements.txt      # Dipendenze Python
├── start_mac.command     # Script di avvio rapido per macOS
├── start_windows.bat     # Script di avvio rapido per Windows
└── README.md             # Documentazione completa del progetto
```

### Schema Database SQLite (`database.db`)
```sql
-- Utenti (Privati, Professionisti, Admin)
CREATE TABLE users (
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
);

-- Ticket / Ordini di Lavoro qualificati dall'IA
CREATE TABLE tickets (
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
);

-- Interventi completati e valutazioni
CREATE TABLE interventions (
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
);

-- Cronologia Conversazioni
CREATE TABLE chats (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    messages TEXT,
    updated_at TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
);

-- Professionisti Preferiti
CREATE TABLE favorites (
    user_id TEXT NOT NULL,
    professional_id TEXT NOT NULL,
    PRIMARY KEY (user_id, professional_id)
);
```

---

## ⚡ Installazione e Avvio Rapido

### 1. Prerequisiti
- Python 3.10 o superiore.
- Chiave API di Google Gemini ([Google AI Studio](https://aistudio.google.com/)).

### 2. Configurazione Ambiente
Clona il repository ed entra nella cartella di progetto:
```bash
git clone https://github.com/apepe11/General-Purpose-AI.git
cd General-Purpose-AI
```

Crea e attiva l'ambiente virtuale:
```bash
# macOS / Linux
python3 -m venv venv
source venv/bin/activate

# Windows
python -m venv venv
venv\Scripts\activate
```

Installa le dipendenze:
```bash
pip install -r requirements.txt
```

Crea o verifica il file `.env` nella cartella principale con la tua chiave Gemini:
```env
GEMINI_API_KEY=tua_chiave_gemini_api
PORT=5050
```

### 3. Avvio del Server
Puoi avviare l'applicazione con uno dei seguenti comandi:

```bash
# Metodo Standard
python main.py

# Oppure tramite gli script dedicati
./start_mac.command     # macOS
start_windows.bat       # Windows
```

Apri il browser su: **`http://localhost:5050`**

---

## 👥 Account Demo di Test

Il database viene inizializzato automaticamente con utenti e ticket pre-configurati nell'Area Pilota di Milano Centro:

| Ruolo | Username | Password | Profilo & Dati |
|---|---|---|---|
| **Professionista (Idraulico)** | `pro` | `pro123` | *Mario Impianti & Termoidraulica Rapida* (Plumber, Milano Centro, CAP 20121). Include Reliability Score attivo, storico recensioni e Work Orders con diagnosi AI e ricambi suggeriti. |
| **Professionista (Giardiniere)** | `giardiniere_pro` | `giardino123` | *Verde Vivo & Giardini Milano Centro* (Gardener, Milano Centro). Potatura siepi, alberi da frutto, riparazione impianti irrigazione automatica. |
| **Professionista (Muratore)** | `muratore_pro` | `muratore123` | *Edilizia & Ristrutturazioni Duomo* (Mason, Milano Centro). Trattamento intonaco antiumido, rasatura, chiusura tracce e piastrellatura. |
| **Professionista (Tecnico TV)** | `tecnico_tv_pro` | `tv123456` | *Antenne DVB-T2 & Smart TV Express* (TV Technician, Milano Centro). Puntamento antenna/satellite, amplificatori da palo, staffe a parete VESA. |
| **Homeowner (Cliente)** | `mario_rossi` | `mario123` | *Mario Rossi* (Milano Centro). Può inviare messaggi di testo e vocali a Gemini, consultare i tecnici e inviare recensioni separate su Qualità e Puntualità. |
| **Amministratore** | `admin` | `admin123` | *Administrator System*. Accesso al pannello generale di consultazione e gestione del database SQLite. |
| **Ospite (Guest)** | - | - | Accesso immediato senza credenziali cliccando su *"Continua come Ospite"*. |

---

Manca da aggiungere la prenotazione dell'ticket per l'utente.

## 🎓 Contesto del Progetto
Sviluppato per il corso universitario di **Business and Project Management**.  
Progettato per dimostrare la fattibilità tecnica ed economica di un modello di disintermediazione intelligente tramite LLM multimodali verticali, analizzando la sostenibilità economica, il ROI dell'abbattimento dei *dry runs* e la reputazione meritocratica nel mercato B2B/B2C.
