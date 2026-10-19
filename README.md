# Problem-Fix AI 🛠️🤖
> **Piattaforma Intelligente di Triage Tecnico Conversazionale & Property Management**  
> Progetto per il corso di *Business and Project Management*.  
> **Autori:** Antonio Pepe (Mat. 665417), Martina Iacoponi (Mat. 635527)  
> **Docenti di Riferimento:** Prof. Andrea Bonaccorsi, Prof. Filippo Chiarello, Prof. Paola Falchi  
> **Repository Ufficiale:** [github.com/apepe11/General-Purpose-AI](https://github.com/apepe11/General-Purpose-AI)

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
   - [4.2 Giustificazione dei Parametri (Domanda classica del Prof. Bonaccorsi)](#42-giustificazione-dei-parametri-domanda-classica-del-prof-bonaccorsi)
   - [4.3 Dimensionamento del Mercato: TAM, SAM, SOM](#43-dimensionamento-del-mercato-tam-sam-som)
4. [Metodologia di Validazione Lean & Ipotesi Critiche di Liquidità](#-metodologia-di-validazione-lean--ipotesi-critiche-di-liquidità)
   - [Scala di Validazione in 5 Step](#scala-di-validazione-in-5-step)
   - [Tre Ipotesi Critiche di Liquidità (H1, H2, H3)](#tre-ipotesi-critiche-di-liquidità)
5. [Gestione del Rischio e Matrice Pre-Mortem](#%EF%B8%8F-gestione-del-rischio-e-matrice-pre-mortem)
   - [6.1 Hardcoded Safety Rejection Filter](#61-hardcoded-safety-rejection-filter)
   - [6.2 Data Minimization & Ephemeral Storage (GDPR)](#62-data-minimization--ephemeral-storage-gdpr)
   - [6.3 Supply Hacking (Liquidity Failure)](#63-supply-hacking-liquidity-failure)
   - [6.4 Platform Leakage & Disintermediazione: Garanzia Digitale & Libretto Sanitario Casa](#64-platform-leakage--disintermediazione-garanzia-digitale--libretto-sanitario-casa)
   - [6.5 Professional Churn & SaaS Pivot (19 €/mese)](#65-professional-churn--saas-pivot-19-mese)
6. [Schermate e Portali](#schermate-e-portali)
   - [Portale Homeowner (Privato & Inquilino)](#-portale-homeowner-privato--inquilino)
   - [Dossier Strategico Ricevimento Bonaccorsi & Libretto Sanitario Casa](#-dossier-strategico-ricevimento-bonaccorsi--libretto-sanitario-della-casa)
   - [Schermata Profilo Utente Completa](#-schermata-profilo-utente-profile-modal)
   - [Dashboard del Professionista](#-dashboard-del-professionista-pro-dashboard)
   - [Gestione Amministrativa](#%EF%B8%8F-gestione-amministrativa-admin)
7. [Architettura Tecnica & Modello Dati](#architettura-tecnica--modello-dati)
   - [Archiviazione Veloce & Token-Optimized dei Lavori (jsons/jobs.json)](#archiviazione-veloce--token-optimized-dei-lavori-jsonsjobsjson)
   - [Endpoint REST API Principali](#-endpoint-rest-api-principali)
   - [Struttura del Progetto](#-struttura-del-progetto)
   - [Schema Database SQLite](#schema-database-sqlite-databasedb)
8. [Domande Trabocchetto del Prof. Andrea Bonaccorsi & Risposte Chiave](#-domande-trabocchetto-del-prof-andrea-bonaccorsi--risposte-chiave)
9. [Installazione e Avvio Rapido](#installazione-e-avvio-rapido)
10. [Account Demo di Test](#account-demo-di-test)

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

### 4.2 Giustificazione dei Parametri (domanda classica del Prof. Bonaccorsi)

Nel modello di business di **Problem-Fix AI**, la remunerazione della piattaforma è strutturata interamente **lato B2B** tramite una **Lead Fee** applicata ai professionisti e alle PMI di manutenzione per ogni commessa qualificata e accettata.

#### 1. Frequenza e Domanda Annua: 8 Ticket/Anno per Famiglia Attiva
La piattaforma copre emergenze e manutenzione stagionale/ordinaria, quindi la domanda annua di una famiglia attiva si divide in due tier:
* **Manutenzione stagionale e ordinaria (5 ticket/anno):**
  * **Giardinaggio:** minimo 3 ticket nella stagione estiva (sfalcio periodico, potatura siepi perimetrali, controllo/riparazione impianto di irrigazione).
  * **Controllo caldaia / climatizzazione:** 2 ticket/anno (check-up pre-invernale fumi/pressione caldaia + pulizia/sanificazione filtri split estivi).
  * **Sub-totale Ordinario = 5 ticket.**
* **Interventi tecnici e di emergenza (4 ticket/anno):**
  * **Guasti idraulici:** 2 ticket/anno (perdite tubature sotto lavello, rottura valvola di sicurezza 3 bar, flessibili o sifoni intasati).
  * **Riparazioni elettriche:** 2 ticket/anno (scatto salvavita/differenziale, sostituzione interruttore magnetotermico, prese o corto circuiti).
  * **Sub-totale Emergenze = 4 ticket.**
* **Totale potenziale:** compreso tra **7 e 10 ticket/anno** per nucleo familiare. È stata scelta una **media conservativa ponderata di 8 ticket/anno per famiglia attiva**.

---

#### 2. Ricavo Medio per Ticket / Blended Lead Fee = 8 € (Value-Based Pricing)
Applicando il principio economico del **Value-Based Pricing**, le tariffe di intermediazione riflettono l'effettivo valore generato e la marginalità economica del professionista:

* **I ticket di emergenza ad alto valore (idraulica/elettricità urgente):** pagano una **fee premium di 15 €**. Il valore generato dall'intervento immediato e dal risparmio del dry run (grazie alla diagnosi e all'elenco ricambi qualificati da Gemini) giustifica pienamente una commissione più elevata per commesse con ticket medio tipicamente superiore a 120-250 €.
* **I micro-task ordinari (giardinaggio, piccoli lavori):** pagano una **fee ridotta di 4 €** specificamente concepita per proteggere i margini più stretti del lavoratore su interventi a tariffa oraria contenuta.
* **Media Ponderata (Blended Lead Fee):** la media ponderata tra le due tipologie di intervento risulta pari a **8 € per ticket accettato**.

$$\text{Ricavo Annuo per Famiglia Attiva} = 8 \text{ ticket/anno} \times 8 \text{ € (Blended Lead Fee)} = \mathbf{64 \text{ € / anno}}$$

| Tipologia di Domanda | Volume Annuo Stimato | Ambito Operativo | Value-Based Lead Fee (B2B) | Note di Marginalità |
|---|:---:|---|:---:|---|
| **Manutenzione Stagionale & Ordinaria** | **5 ticket/anno** | Giardinaggio estivo (min 3) + Caldaia/Clima (2) | **4 €** (Fee Ridotta) | Protegge i margini più stretti dell'artigiano su interventi ordinari |
| **Interventi Tecnici & di Emergenza** | **4 ticket/anno** | Guasti idraulici (2) + Elettricità urgente (2) | **15 €** (Fee Premium) | Commesse ad alto valore aggiunto con azzeramento dei *dry runs* |
| **Sintesi Ponderata (Famiglia Attiva)** | **8 ticket/anno** | **Totale potenziale: 7 - 10 ticket/anno** | **8 €** (Blended Lead Fee) | **64 € di ricavo annuo per famiglia attiva** ($8 \times 8 \text{ €}$) |

---

#### 3. Incentivo Supply-Side & Cold Start: 1° Mese Gratuito
Per superare il problema del *two-sided market chicken-and-egg* e stimolare l'adesione della supply-side nell'**Area Pilota di Milano Centro (CAP 20121)**:
* Il **1° Mese è completamente gratuito** (zero lead fees di piattaforma addebitate per i tecnici affiliati).
* I professionisti possono accettare ordini di lavoro qualificati, azzerare le uscite a vuoto e sperimentare il servizio senza alcun rischio economico iniziale.

---

### 4.3 Dimensionamento del Mercato: TAM, SAM, SOM

Seguendo il framework analitico insegnato dal **Prof. Andrea Bonaccorsi**, il dimensionamento del mercato per una piattaforma two-sided di intermediazione tecnica con monetizzazione a transazione si calcola con la formula fondamentale:

$$\text{Market Size} = (\text{Numero di Famiglie}) \times (\text{Ticket annui per Famiglia}) \times (\text{Ricavo medio per Ticket / Blended Lead Fee})$$

Assumendo i parametri consolidati: **8 ticket/anno** per famiglia attiva e una **Blended Lead Fee di 8 € per ticket** (pari a un **ARPU B2B di 64 €/anno** per nucleo attivo):

| Livello di Mercato | Perimetro di Analisi | Bacino Nuclei Familiari | Calcolo Economico | Valore Stimato | Razionale Strategico |
|---|---|:---:|:---:|:---:|---|
| **TAM (Total Addressable Market)** | Globale / Mondo | ~2.000.000.000 famiglie | $2\text{ Mrd} \times 8 \times 8\text{ €}$ | **128 Miliardi di €** | Scalabilità asintotica globale dell'architettura Cloud/LLM multilingua ($MC \approx 0$). |
| **SAM (Serviceable Available Market)** | Italia (Nazionale) | ~25.000.000 famiglie | $25\text{ Mln} \times 8 \times 8\text{ €}$ | **1,6 Miliardi di €** | Calcolato sui 25 milioni di nuclei familiari censiti dall'ISTAT nel mercato domestico italiano. |
| **SOM (Serviceable Obtainable Market)** | **Dual-City Pilota (Milano + Napoli)** — Target Anno 3 | **1.130.000 famiglie** (Milano 750k + Napoli 380k) con penetrazione del **2,12% (~2,1%)** = **24.000 famiglie attive** | $24.000 \times 8 \times 8\text{ €}$ | **1.536.000 € / anno** *(~1,54 Mln €)* | Conquista di una quota locale ultra-conservativa del 2,12% con 192.000 transazioni annue intermediate. |

#### Perché la Strategia Dual-City Milano + Napoli nel SOM?
Il piano di lancio adotta volutamente due aree metropolitane con caratteristiche socio-economiche speculari per stress-testare la resilienza del modello:
1. **Milano (750.000 nuclei familiari):** Alta densità abitativa verticale, elevato reddito disponibile, spiccata digital adoption, ma mercato dell'offerta artigianale frammentato e tariffe di pronto intervento tra le più alte d'Europa.
2. **Napoli (380.000 nuclei familiari):** Fortissimo tessuto di artigianato locale e micro-imprese a conduzione familiare, alta densità urbana e passaparola rapido: ideale per testare la penetrazione organica e la tenuta delle commissioni B2B in mercati a pricing più competitivo.

---

## 🧪 Metodologia di Validazione Lean & Ipotesi Critiche di Liquidità

Per evitare sprechi di capitale e garantire il raggiungimento del Product-Market Fit prima dello scale-up, il progetto applica la metodologia **Lean Startup** attraverso una scala di validazione a 5 livelli e la formulazione di 3 ipotesi falsificabili di liquidità.

### Scala di Validazione in 5 Step

```mermaid
flowchart LR
    S1["1. NLP Recensioni Competitor\n(Scraping & Sentiment)"] --> S2["2. Interviste Esplorative\n(10 Pro + 30 Homeowner)"]
    S2 --> S3["3. Survey Strutturate\n(50 Pro + 150 Homeowner)"]
    S3 --> S4["4. Smoke Test Website\n(300 Visite, CR ≥ 2%)"]
    S4 --> S5["5. Pilot Project MVP\n(8 Pro Milano Centro, 8 Sett.)"]
```

1. **Step 1 — Analisi NLP Quantitativa su Recensioni Esistenti:** Web scraping e text mining su centinaia di recensioni negative di competitor (es. ProntoPro, TaskRabbit, Pagine Gialle) per mappare statisticamente i "pain point": uscite a vuoto, diagnosi errate al telefono e tempi d'attesa indefiniti.
2. **Step 2 — Interviste Esplorative Qualitative:** Somministrate a 10 professionisti e 30 proprietari. *Soglia di successo:* almeno il **30%** degli intervistati convalida spontaneamente la gravità del problema dei dry-runs e l'ansia da chiamata.
3. **Step 3 — Survey Quantitative:** Distribuzione a 50 professionisti e 150 proprietari nell'area target. *Soglia di successo:* $\ge 30\%$ dichiara forte intenzione d'uso di un servizio con triage tecnico assistito da IA.
4. **Step 4 — Pre-sale Website (Smoke Test):** Landing page con video dimostrativo del triage Gemini e modulo di adesione in lista d'attesa. *Target:* 300 visite uniche in 8 settimane. *Soglia di successo:* Conversion Rate $\ge 2\%$ (almeno 6 contatti B2B/B2C ad alta intenzionalità).
5. **Step 5 — Pilot Project (MVP Reale):** Test sul campo nel CAP 20121 Milano Centro con **8 professionisti affiliati per 8 settimane**. *Soglia di successo:* retention di almeno **5 professionisti su 8 (62,5%)** al termine della sperimentazione.

---

### Tre Ipotesi Critiche di Liquidità

Nelle piattaforme two-sided, la liquidità locale è la metrica di vita o di morte. Il modello valida sperimentalmente 3 ipotesi cardine:

| Ipotesi | Assunzione Fondamentale | Indicatore Chiave (KPI) | Criterio Decisionale (Falsificazione vs Validazione) |
|---|---|---|---|
| **H1: B2B Acquisition via Subsidy** | Offrire il **"1° Mese Gratuito"** (zero commissioni di piattaforma) azzera la resistenza iniziale dell'artigiano e garantisce un rapido onboarding della supply-side nel perimetro pilota. | *Conversion Rate* della campagna di acquisizione locale B2B. | **< 5%:** Ipotesi rigettata (barriera tecnologica o disallineamento di valore).<br>**≥ 5%:** Ipotesi validata (basso CAC e attrattività confermata). |
| **H2: Critical Mass & SLA Enforcement** | Concentrare l'offerta in una micro-zona geografica (**Geofencing CAP 20121 Milano Centro**) crea liquidità sufficiente per assegnare le emergenze entro uno SLA garantito di 5 minuti. | *Fill Rate* (% ticket assegnati con successo) e *Time-to-Match* (tempo medio di presa in carico). | **Fill Rate < 70%** o **Time-to-Match > 15 min:** Ipotesi rigettata (densità insufficiente).<br>**≥ 80% ticket assegnati in < 5 min:** Validata (si autorizza l'apertura del CAP limitrofo). |
| **H3: Retention & Willingness to Pay** | Dopo il mese gratuito, l'azzeramento dei dry runs e la qualificazione dei ricambi convincono i tecnici a corrispondere la lead fee (testata a **10 €** nel pilota per le riparazioni tecniche). | *30-Day Churn Rate* e *Free-to-Paid Conversion Rate* dei professionisti. | **Churn > 50%:** Ipotesi rigettata (resistenza al pagamento per commessa).<br>**Conversione a Paganti > 60%:** Validata (modello di monetizzazione economicamente sostenibile). |

---

## 🛡️ Gestione del Rischio e Matrice Pre-Mortem

Un'analisi preventiva dei rischi (*Pre-Mortem Analysis*) ha permesso di blindare architettura software e modello operativo contro i 5 scenari critici di fallimento:

```mermaid
graph TD
    R1["6.1 AI Misclassification Hazard"] --> M1["Hardcoded Safety Rejection (Blocco Deterministico + 112/115)"]
    R2["6.2 Violazione Privacy / GDPR"] --> M2["Data Minimization & Ephemeral Audio Storage"]
    R3["6.3 Liquidity Failure"] --> M3["Supply Hacking (Accordi diretti Facility Management)"]
    R4["6.4 Platform Leakage / Disintermediazione"] --> M4["Garanzia Digitale 12 Mesi + Libretto Sanitario Casa + Rejection Penalty"]
    R5["6.5 Professional Churn"] --> M5["SaaS Pivot a Canone Fisso (19 €/mese flat per ordinari)"]
```

### 6.1 Hardcoded Safety Rejection Filter
* **Rischio:** L'LLM fraintende un'emergenza pericolosa per la vita (es. fuga di gas metano, fumo denso da quadro elettrico, scintille vive) e tenta di schedulare un normale intervento ordinario per il giorno successivo.
* **Early Warning:** Segnalazioni utente di guasti ad alto rischio gestiti con ritardo.
* **Mitigazione Implementata:** **Filtro deterministico hardcoded** implementato in [`backend/backend.py`](file:///Users/antonio/Desktop/General-Purpose-AI/backend/backend.py) (`check_safety_hazard()`) tramite espressione regolare compilata (`gas`, `fumo`, `scintille`, `incendio`, `esplosione`, `bruciato`). Il filtro intercetta sia la chat (`POST /api/chat`) sia il salvataggio dei ticket (`POST /api/tickets`), restituendo immediatamente uno stato **403 Forbidden** e bloccando sul nascere l'assegnazione: l'utente riceve nella UI un box d'emergenza rosso lampeggiante con pulsanti diretti di chiamata ai numeri di soccorso (`tel:112` Numero Unico Emergenze e `tel:115` Vigili del Fuoco).

### 6.2 Data Minimization & Ephemeral Storage (GDPR)
* **Rischio:** Sanzioni per violazione della privacy nella gestione di registrazioni vocali, note audio e dati geolocalizzati dei privati.
* **Early Warning:** Richieste di cancellazione dati o contestazioni legali.
* **Mitigazione Implementata:** I flussi audio WebM vengono decodificati in memoria, elaborati per la trascrizione e la diagnosi con Gemini e non vengono mai salvati in chiaro sul disco a tempo indeterminato; i log nel file rapido `jsons/jobs.json` archiviano un payload purificato privo di coordinate geografiche grezze non necessarie.

### 6.3 Supply Hacking (Liquidity Failure)
* **Rischio:** Rallentamento della domanda o scarsità di tecnici disponibili nelle ore di punta (stallo del modello two-sided).
* **Early Warning:** Fill Rate $< 70\%$ o tempi di attesa superiori a 15 minuti.
* **Mitigazione:** Meccanismo di **Supply Hacking**: sospensione temporanea del budget marketing B2C e stipula di partnership dirette B2B con cooperative e agenzie di facility management per imbarcare contingenti di 10-15 manutentori qualificati in blocco, garantendo loro un volume minimo di uscite sussidiate.

### 6.4 Platform Leakage & Disintermediazione: Garanzia Digitale & Libretto Sanitario Casa
* **Rischio:** Utente e tecnico si scambiano il numero di telefono durante il primo sopralluogo per eludere la lead fee sui lavori futuri (rischio analogo a quello riscontrato da TaskRabbit).
* **Early Warning:** Elevata acquisizione di nuovi clienti ma tasso di riordino a 12 mesi prossimo allo 0%.
* **Mitigazione Implementata:**
  1. **Garanzia Digitale di 12 Mesi sull'Intervento:** Il cliente gode della copertura di garanzia e assistenza sul lavoro svolto unicamente se il ticket viene convalidato e chiuso all'interno della piattaforma ([`GET /api/tickets/<id>/home-health-report`](file:///Users/antonio/Desktop/General-Purpose-AI/backend/backend.py)).
  2. **Libretto Sanitario della Casa (Home Health Passport):** Ogni intervento certificato dall'IA aggiorna automaticamente lo storico manutentivo dell'immobile ([`GET /api/user/<id>/home-health-passport`](file:///Users/antonio/Desktop/General-Purpose-AI/backend/backend.py)), incrementando il valore di mercato e la tracciabilità dell'immobile in caso di compravendita o locazione.
  3. **Penalità Rejection Penalty sul Professionista:** Qualsiasi tentativo del tecnico di rifiutare una commessa assegnata comporta una decurtazione di `-0,20 punti` dal proprio *Reliability Score*, penalizzandone la visibilità algoritmica nel dispatching futuro.

### 6.5 Professional Churn & SaaS Pivot (19 €/mese)
* **Rischio:** Resistenza psicologica dei professionisti al modello di pagamento per singolo lead dopo il periodo promozionale gratuito.
* **Early Warning:** Free-to-Paid Conversion $< 10\%$ dopo i 30 giorni promozionali.
* **Mitigazione:** Architettura già predisposta per il **Pivot a Modello SaaS Ibrido**: introduzione di un abbonamento mensile flat da **19 €/mese** per ricevere lead ordinari illimitati (giardinaggio, piccole riparazioni), mantenendo la lead fee a consumo esclusivamente sui ticket di emergenza ad alto valore (15 €).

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

### 🛡️ Dossier Strategico Ricevimento Bonaccorsi & Libretto Sanitario della Casa
- **Pulsanti di Accesso Rapido Dedicati**:
  - Pulsante **"📋 Dossier Bonaccorsi"** (`#open-dossier-btn`) e **"🏠 Libretto Casa"** (`#open-home-health-btn`) posizionati nella barra di navigazione superiore per i clienti e nel menu a tendina dell'icona profilo.
  - Pulsante **"📋 Dossier Ricevimento"** (`#pro-open-dossier-btn`) disponibile anche nell'header della **Dashboard del Professionista**.
- **Modal Interattivo Dossier Bonaccorsi (`#dossier-bonaccorsi-modal`)**:
  - Articolato in 4 tab interattive navigabili con 1 click:
    1. *Economics & TAM/SAM/SOM*: scomposizione dinamica dei volumi (8 ticket/anno = 5 ordinari + 4 emergenze ponderati), matrice Value-Based Pricing (15 € emergenze, 4 € microtask, 8 € blended fee), e calcolo TAM (128 Mrd €), SAM (1,6 Mrd €) e SOM (1,54 Mln € con 24.000 famiglie al 2,12% su Milano e Napoli).
    2. *Validazione Lean & Liquidità*: ladder di validazione a 5 step e monitoraggio delle 3 ipotesi critiche di liquidità (H1 B2B subsidy, H2 geofencing SLA < 5 min, H3 test willingness to pay a 10 €).
    3. *Matrice Rischi Pre-Mortem*: sintesi dei 5 vettori di rischio (misclassification AI, GDPR, liquidity failure, platform leakage, churn) con le rispettive contromisure tecniche native.
    4. *Domande Trabocchetto & Unit Economics*: le 3 risposte formulate per sostenere il contraddittorio con il docente, con focus su $v < 0,05\text{ €}$, $p = 8\text{ €}$ e *Contribution Margin* $> 99\%$.
- **Modal Libretto Sanitario & Garanzia Digitale (`#home-health-report-modal`)**:
  - Generazione in tempo reale dell'**Home Health Passport** dell'immobile tramite endpoint dedicato [`GET /api/user/<id>/home-health-passport`](file:///Users/antonio/Desktop/General-Purpose-AI/backend/backend.py).
  - Punteggio globale di salute dell'abitazione (*Home Health Score* fino a 100/100) con indicatori di stato per impianto idraulico, termico/caldaia, impianto elettrico e giardinaggio.
  - Visualizzazione dell'attestato di **Garanzia Digitale 12 Mesi** con timbro crittografico di certificazione AI dell'intervento, consultabile per ogni ticket completato anche dal pulsante dedicato *"🛡️ Garanzia & Libretto"* presente nella tabella "I Miei Ticket".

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
| `POST` | `/api/chat` | Triage conversazionale testo e audio vocale (WebM base64) con Gemini. Inietta il catalogo `jobs.json` compresso e restituisce la diagnosi, il blocco `ticket` strutturato e la lista `available_jobs`. Dotato di **Hardcoded Safety Rejection** per bloccare all'istante fughe di gas, fumi o incendi. |
| `POST` | `/api/tickets` | Conferma e creazione del ticket. Salva in SQLite (`tickets`) e sincronizza il work order in `jobs.json`, auto-assegnando il professionista leader per Reliability Score. Blocca con `403 Forbidden` eventuali pericoli vitali. |
| `GET` | `/api/tickets` | Elenco ticket e ordini di lavoro. Con `?user_id=...` interroga i ticket dell'homeowner con join sui recapiti del professionista; con `?professional_id=...` filtra le commesse assegnate. Supporta `?compact=true` per output a token ridotti. |
| `PUT` | `/api/tickets/<id>/status` | Aggiornamento stato ticket (*accepted*, *rejected*, *completed*). L'azione *rejected* applica la penalità `-0.20` al Reliability Score del professionista. |
| `GET` | `/api/b2b/remuneration-model` | Restituisce il modello analitico completo del Prof. Bonaccorsi: parametri di domanda (8 ticket/anno), Value-Based Pricing (15 € emergenze, 4 € microtask, 8 € blended fee, 64 € ricavo annuo/famiglia), TAM/SAM/SOM, Lean funnel a 5 step, 3 ipotesi di liquidità H1-H3, matrice Pre-Mortem e Unit Economics. |
| `GET` | `/api/b2b/professional/<prof_id>/economics` | Prospetto economico e liquidazione B2B del singolo professionista affiliato, con dettaglio delle commesse accettate per fascia di valore, stima del risparmio da uscite a vuoto (*zero dry-runs*) e applicazione dell'incentivo *1° Mese Gratuito*. |
| `GET` | `/api/tickets/<ticket_id>/home-health-report` | Certificato di Garanzia Digitale 12 Mesi sull'intervento specifico con timbro crittografico anti-disintermediazione e riepilogo ricambi verificati. |
| `GET` | `/api/user/<user_id>/home-health-passport` | **Libretto Sanitario della Casa (Home Health Passport)**: stato diagnostico complessivo dell'immobile, indice globale di salute (0-100), storico interventi suddiviso per impianto e interventi raccomandati. |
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

## 🎯 Domande Trabocchetto del Prof. Andrea Bonaccorsi & Risposte Chiave

Durante la discussione accademica, il **Prof. Andrea Bonaccorsi** pone tipicamente questioni mirate a testare la solidità micro-economica, la coerenza delle assunzioni e la protezione contro i fallimenti noti dei marketplace bilaterali. Di seguito la formulazione e la linea difensiva progettuale per ciascun quesito:

---

### ❓ Domanda 1: "Perché nella sezione 4.3 parlate di una fee media di 8 €, mentre nell'Ipotesi 3 e nella disintermediazione parlate di 10 €?"

> **Risposta Chiave del Team:**  
> **10 €** è il prezzo puntuale e standardizzato fissato per il **test pilota (MVP)** dell'Ipotesi H3, circoscritto ai soli interventi tecnici urgenti (idraulica ed elettricità) per misurare la pura *Willingness to Pay* e validare la tenuta post-mese gratuito contro il churn.  
> Nel **Capitolo 4**, modellando il mercato a regime sull'intero anno (TAM, SAM, SOM), l'analisi incorpora il paniere completo dei consumi di una famiglia attiva: non solo guasti critici (tariffati a valore con fee premium di **15 €**), ma anche interventi ordinari e stagionali a marginalità più compressa come giardinaggio e pulizia filtri (tutelati da una fee ridotta di **4 €**).  
> Applicando la media ponderata sui volumi annui:
>
> $$\text{Blended Lead Fee} = \frac{(4 \text{ emergenze} \times 15\text{ €}) + (5 \text{ ordinari} \times 4\text{ €})}{9 \text{ ticket totali}} = \frac{60 + 20}{9} \approx 8,88\text{ €} \longrightarrow \mathbf{8,00\text{ € (prudenziale)}}$$
>
> La cifra di 8 € rappresenta quindi una **stima conservativa e ponderata su scala annuale**, mentre 10 € è il punto di test pilota su singola commessa tecnica.

---

### ❓ Domanda 2: "Cosa impedisce all'idraulico e alla famiglia di scambiarsi il numero di cellulare e accordarsi in privato dal secondo lavoro in poi?"

> **Risposta Chiave del Team:**  
> È il classico fenomeno di **Platform Leakage / Disintermediazione**, fatale per piattaforme come TaskRabbit. Abbiamo affrontato il problema creando incentivi strutturali asimmetrici e non aggirabili su entrambi i lati del mercato:
> 
> 1. **Lato B2C (Homeowner):**  
>    - **Garanzia Digitale 12 Mesi:** La copertura assicurativa e la garanzia post-riparazione sul lavoro eseguito si attivano solo se la commessa è registrata e chiusa tramite piattaforma (`GET /api/tickets/<id>/home-health-report`).
>    - **Libretto Sanitario della Casa (Home Health Passport):** Ogni intervento intermediato incrementa il punteggio diagnostico e certifica lo storico manutentivo dell'immobile, un asset decisivo per preservare il valore catastale e commerciale della casa (`GET /api/user/<id>/home-health-passport`). Bypassare la piattaforma significa perdere la tracciabilità e la garanzia.
> 
> 2. **Lato B2B (Professionista):**  
>    - **Rejection Penalty & Ranking Algoritmico:** Rifiutare lavori assegnati o eludere il tracciamento comporta una penalità immediata di `-0,20 punti` sul *Reliability Score* (fino a max `-2,0 punti`), degradando il posizionamento e azzerando l'assegnazione automatica di nuove commesse ad alto valore nell'area pilota.
>    - **SaaS Subscription Pivot di Fallback:** Qualora la perdita di gettito superasse la soglia critica, è già architettato il passaggio al modello flat da **19 €/mese** per lead ordinari illimitati, trasformando la piattaforma in un gestionale indispensabile per l'artigiano.

---

### ❓ Domanda 3: "Qual è la vostra struttura dei costi e come difendete la marginalità se aumentano le chiamate API di Gemini?"

> **Risposta Chiave del Team:**  
> Il modello poggia su **Unit Economics asintoticamente scalabili** tipiche dei software abilitati da Large Language Models:
> 
> * **Costo Variabile Unitario ($v$):** $< \mathbf{0,05\text{ € per ticket}}$  
>   Abbiamo ingegnerizzato una pipeline di **Token-Optimized Job Storage** (`jsons/jobs.json` con compressione su riga singola, chiavi condensate di 1-4 lettere e rimozione totale di chiavi nulle) abbinata a modelli veloci ed economici (**Gemini 3.5 Flash-Lite** e **Gemini 3.8 Flash**). Un ciclo completo di triage multi-turn consuma meno di 1.500 token, per un costo computazionale di frazioni di millesimo di euro.
> * **Prezzo Medio / Ricavo Unitario ($p$):** $\mathbf{8,00\text{ € per ticket}}$ (Blended Lead Fee).
> * **Margine di Contribuzione ($CM$):**
>
> $$CM = \frac{p - v}{p} = \frac{8,00 - 0,05}{8,00} = \mathbf{99,37\%} > 99\%$$
>
> Con un margine di contribuzione superiore al 99%, la quasi totalità del ricavo B2B concorre alla copertura dei costi fissi (sviluppo software e marketing locale), permettendo di raggiungere il **Break-Even Point (BEP)** con volumi di utenza drasticamente inferiori rispetto alle 24.000 famiglie attive previste al 3° anno.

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

## 🎓 Contesto del Progetto
Sviluppato per il corso universitario di **Business and Project Management**.  
Progettato per dimostrare la fattibilità tecnica ed economica di un modello di disintermediazione intelligente tramite LLM multimodali verticali, analizzando la sostenibilità economica, il ROI dell'abbattimento dei *dry runs* e la reputazione meritocratica nel mercato B2B/B2C.
