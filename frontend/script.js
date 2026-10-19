let currentUser = null;
let currentAccountType = null;
let isAuthModeLogin = true;
let userFavorites = [];
let ratingTargetId = null;
let currentRating = 0;
const BACKEND_URL = (window.location.origin && window.location.origin.startsWith('http')) ? window.location.origin : 'http://localhost:5050';

// Nuova variabile per supportare sessioni multiple
let allUserChats = [];

// DOM Elements setup
const landingPage = document.getElementById('landing-page');
const appContainer = document.getElementById('app-container');
const proDashboard = document.getElementById('pro-dashboard');
const authModal = document.getElementById('auth-modal');
const authForm = document.getElementById('auth-form');

document.getElementById('start-chatting-btn').addEventListener('click', () => {
    const errDiv = document.getElementById('auth-error');
    if (errDiv) errDiv.classList.add('hidden');
    authModal.classList.remove('hidden');
});
document.getElementById('close-modal-btn').addEventListener('click', () => {
    const errDiv = document.getElementById('auth-error');
    if (errDiv) errDiv.classList.add('hidden');
    authModal.classList.add('hidden');
});

// Guest Access Handler
const enterAsGuest = () => {
    currentUser = 'guest_' + Math.floor(Math.random() * 100000);
    currentAccountType = 'homeowner';
    landingPage.classList.add('hidden');
    authModal.classList.add('hidden');
    appContainer.classList.remove('hidden');
};
const guestLandingBtn = document.getElementById('landing-guest-btn');
if (guestLandingBtn) guestLandingBtn.addEventListener('click', enterAsGuest);
const guestAuthBtn = document.getElementById('guest-auth-btn');
if (guestAuthBtn) guestAuthBtn.addEventListener('click', enterAsGuest);

// Toggle Login / Signup 
document.getElementById('auth-toggle-btn').addEventListener('click', () => {
    isAuthModeLogin = !isAuthModeLogin;
    const errDiv = document.getElementById('auth-error');
    if (errDiv) errDiv.classList.add('hidden');
    
    document.getElementById('auth-title').textContent = isAuthModeLogin ? "Login" : "Register";
    document.getElementById('auth-submit-btn').textContent = isAuthModeLogin ? "Sign In" : "Sign Up";
    document.getElementById('auth-toggle-text').textContent = isAuthModeLogin ? "Don't have an account?" : "Already have an account?";
    document.getElementById('auth-toggle-btn').textContent = isAuthModeLogin ? "Sign Up" : "Sign In";
    
    document.getElementById('signup-fields').classList.toggle('hidden', isAuthModeLogin);
    document.getElementById('account-type-selector').classList.toggle('hidden', isAuthModeLogin);
});

// Account Type radio toggle
document.getElementsByName('account_type').forEach(radio => {
    radio.addEventListener('change', (e) => {
        const isHome = e.target.value === 'homeowner';
        document.getElementById('homeowner-fields').classList.toggle('hidden', !isHome);
        document.getElementById('professional-fields').classList.toggle('hidden', isHome);
    });
});

// Auth Submit
authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errDiv = document.getElementById('auth-error');
    if (errDiv) errDiv.classList.add('hidden');

    const payload = { username: document.getElementById('username-input').value, password: document.getElementById('password-input').value };
    
    if (!isAuthModeLogin) {
        const type = document.querySelector('input[name="account_type"]:checked').value;
        payload.accountType = type;
        if(type === 'homeowner'){
            payload.firstName = document.getElementById('reg-nome').value; 
            payload.lastName = document.getElementById('reg-cognome').value;
            payload.dob = document.getElementById('reg-data').value; 
            payload.address = document.getElementById('reg-indirizzo-home').value;
            payload.zone = document.getElementById('reg-zone-home')?.value || 'Milano Centro';
            payload.city = document.getElementById('reg-city-home')?.value || 'Milano';
        } else {
            payload.companyName = document.getElementById('reg-company').value; 
            payload.vatNumber = document.getElementById('reg-vat').value;
            payload.phoneNumber = document.getElementById('reg-phone').value; 
            payload.serviceType = document.getElementById('reg-service-type').value;
            payload.address = document.getElementById('reg-indirizzo-pro').value;
            payload.zone = document.getElementById('reg-zone-pro')?.value || 'Milano Centro';
            payload.city = document.getElementById('reg-city-pro')?.value || 'Milano';
        }
    }

    try {
        const res = await fetch(`${BACKEND_URL}${isAuthModeLogin ? '/login' : '/signup'}`, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Autenticazione fallita');
        
        currentUser = data.userId;
        currentAccountType = data.accountType;
        
        landingPage.classList.add('hidden');
        authModal.classList.add('hidden');
        
        const openAdminPanelBtn = document.getElementById('open-admin-panel-btn');
        if (openAdminPanelBtn) openAdminPanelBtn.classList.toggle('hidden', currentAccountType !== 'admin');

        if (currentAccountType === 'professional') {
            proDashboard.classList.remove('hidden');
            loadProDashboard();
        } else if (currentAccountType === 'admin') {
            appContainer.classList.remove('hidden');
            if (adminModal) adminModal.classList.remove('hidden');
            loadAdminUsers();
            loadChatHistory();
            loadUserTickets();
        } else {
            appContainer.classList.remove('hidden');
            loadChatHistory();
            loadUserTickets();
        }
        
        authForm.reset();
    } catch (err) {
        if (errDiv) {
            errDiv.textContent = err.message;
            errDiv.classList.remove('hidden');
        } else {
            alert(err.message);
        }
    }
});

const handleLogout = () => {
    currentUser = null; currentAccountType = null;
    const openAdminPanelBtn = document.getElementById('open-admin-panel-btn');
    if (openAdminPanelBtn) openAdminPanelBtn.classList.add('hidden');
    if (typeof cancelRecording === 'function') cancelRecording();
    document.querySelectorAll('.voice-audio-element').forEach(a => a.pause());
    appContainer.classList.add('hidden'); proDashboard.classList.add('hidden');
    const adminModal = document.getElementById('admin-modal');
    if (adminModal) adminModal.classList.add('hidden');
    const hoDashboard = document.getElementById('ho-dashboard');
    if (hoDashboard) hoDashboard.classList.add('hidden');
    const proSchedulePage = document.getElementById('pro-schedule-page');
    if (proSchedulePage) proSchedulePage.classList.add('hidden');
    landingPage.classList.remove('hidden');
};

const adminModal = document.getElementById('admin-modal');
const closeAdminBtn = document.getElementById('close-admin-btn');
const refreshAdminBtn = document.getElementById('refresh-admin-users-btn');

async function loadAdminUsers() {
    const tableBody = document.getElementById('admin-users-table-body');
    const countLabel = document.getElementById('admin-user-count');
    if (!tableBody) return;
    tableBody.innerHTML = '<tr><td colspan="6" class="px-4 py-4 text-center text-slate-500">Loading users from SQLite...</td></tr>';
    try {
        const res = await fetch(`${BACKEND_URL}/admin/users`);
        const users = await res.json();
        countLabel.textContent = `${users.length} users registered in SQLite (database.db)`;
        tableBody.innerHTML = '';
        users.forEach(u => {
            const badgeColor = u.accountType === 'admin' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 
                               (u.accountType === 'professional' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-green-500/20 text-green-400 border border-green-500/30');
            const name = u.accountType === 'professional' ? (u.companyName || '-') : `${u.firstName || ''} ${u.lastName || ''}`.trim() || '-';
            const detail = u.accountType === 'professional' ? `${u.serviceType || '-'} (VAT: ${u.vatNumber || '-'})` : '-';
            tableBody.innerHTML += `
                <tr class="hover:bg-slate-800/50">
                    <td class="px-4 py-3"><span class="px-2 py-0.5 rounded text-xs uppercase font-bold ${badgeColor}">${u.accountType}</span></td>
                    <td class="px-4 py-3 font-mono font-medium text-white">${u.username}</td>
                    <td class="px-4 py-3">${name}</td>
                    <td class="px-4 py-3">${detail}</td>
                    <td class="px-4 py-3 text-slate-400">${u.address || '-'}</td>
                    <td class="px-4 py-3 text-slate-400">${u.phoneNumber || '-'}</td>
                </tr>
            `;
        });
    } catch (err) {
        tableBody.innerHTML = `<tr><td colspan="6" class="px-4 py-4 text-center text-red-400">Error loading users: ${err.message}</td></tr>`;
    }
}

if (closeAdminBtn) closeAdminBtn.addEventListener('click', () => adminModal.classList.add('hidden'));
if (refreshAdminBtn) refreshAdminBtn.addEventListener('click', loadAdminUsers);
const logoutBtn = document.getElementById('logout-btn');
if(logoutBtn) logoutBtn.addEventListener('click', handleLogout);
const proLogoutBtn = document.getElementById('pro-logout-btn');
if(proLogoutBtn) proLogoutBtn.addEventListener('click', handleLogout);
const proScheduleLogoutBtn = document.getElementById('pro-schedule-logout-btn');
if(proScheduleLogoutBtn) proScheduleLogoutBtn.addEventListener('click', handleLogout);

const profileMenuBtn = document.getElementById('profile-menu-btn');
const profileDropdown = document.getElementById('profile-dropdown');
const menuUserProfileBtn = document.getElementById('menu-user-profile-btn');
const openProfileBtn = document.getElementById('open-profile-btn');
const profileModal = document.getElementById('profile-modal');
const profileForm = document.getElementById('profile-form');

if (profileMenuBtn) {
    profileMenuBtn.addEventListener('click', (e) => { e.stopPropagation(); profileDropdown.classList.toggle('hidden'); });
    document.addEventListener('click', (e) => { if (!profileMenuBtn.contains(e.target) && !profileDropdown.contains(e.target)) profileDropdown.classList.add('hidden'); });
}

if (menuUserProfileBtn) {
    menuUserProfileBtn.addEventListener('click', () => {
        if (profileDropdown) profileDropdown.classList.add('hidden');
        openUserProfilePage();
    });
}

const openAdminPanelBtn = document.getElementById('open-admin-panel-btn');
if (openAdminPanelBtn) {
    openAdminPanelBtn.addEventListener('click', () => {
        if (profileDropdown) profileDropdown.classList.add('hidden');
        if (adminModal) adminModal.classList.remove('hidden');
        loadAdminUsers();
    });
}

async function openUserProfileModal() {
    if (profileDropdown) profileDropdown.classList.add('hidden'); 
    if (!currentUser) return;
    const profileMsg = document.getElementById('profile-msg');
    if (profileMsg) profileMsg.classList.add('hidden');

    try {
        const res = await fetch(`${BACKEND_URL}/profile/${currentUser}`);
        const data = await res.json();
        if (res.ok) {
            const isHome = data.accountType === 'homeowner';
            const isPro = data.accountType === 'professional';
            const isAdmin = data.accountType === 'admin';

            const avatarCircle = document.getElementById('prof-avatar-circle');
            const displayNameEl = document.getElementById('prof-display-name');
            const accountBadge = document.getElementById('prof-account-badge');
            const usernameTag = document.getElementById('prof-username-tag');
            const zoneCityBadge = document.getElementById('prof-zone-city-badge');

            let displayName = ''; let initials = '';

            if (isHome) {
                displayName = `${data.firstName || ''} ${data.lastName || ''}`.trim() || data.username || 'Cliente';
                initials = (data.firstName ? data.firstName[0] : '') + (data.lastName ? data.lastName[0] : '');
                accountBadge.textContent = 'Cliente Residenziale';
                accountBadge.className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
            } else if (isPro) {
                displayName = data.companyName || 'Professionista Affiliato';
                initials = data.companyName ? data.companyName[0] : 'P';
                accountBadge.textContent = `Professionista (${data.serviceType || 'Specializzato'})`;
                accountBadge.className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-orange-500/20 text-orange-400 border border-orange-500/30';
            } else {
                displayName = 'Administrator System'; initials = 'A'; accountBadge.textContent = 'Amministratore';
                accountBadge.className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-sky-500/20 text-sky-400 border border-sky-500/30';
            }

            if (displayNameEl) displayNameEl.textContent = displayName;
            if (avatarCircle) avatarCircle.innerHTML = initials ? initials.toUpperCase() : '<i class="fa-solid fa-user"></i>';
            if (usernameTag) usernameTag.textContent = `@${data.username}`;
            if (zoneCityBadge) zoneCityBadge.textContent = `${data.zone || 'Milano Centro'}, ${data.city || 'Milano'}`;

            document.getElementById('prof-homeowner-fields').classList.toggle('hidden', !isHome);
            document.getElementById('prof-professional-fields').classList.toggle('hidden', !isPro);
            const hoDashBtn = document.getElementById('open-ho-dashboard-btn');
            if (hoDashBtn) hoDashBtn.classList.toggle('hidden', isPro);

            const st = data.stats || {};
            const col1Label = document.getElementById('stat-col1-label'); const col1Val = document.getElementById('stat-col1-val');
            const col2Label = document.getElementById('stat-col2-label'); const col2Val = document.getElementById('stat-col2-val');
            const col3Label = document.getElementById('stat-col3-label'); const col3Val = document.getElementById('stat-col3-val');

            if (isHome) {
                col1Label.textContent = 'Richieste / Ticket'; col1Val.textContent = st.totalTickets ?? 0;
                col2Label.textContent = 'Lavori Eseguiti'; col2Val.textContent = st.totalInterventions ?? 0;
                col3Label.textContent = 'Tecnici Preferiti'; col3Val.textContent = st.totalFavorites ?? 0;
            } else if (isPro) {
                col1Label.textContent = 'Reliability Score'; col1Val.textContent = `${(st.reliabilityScore ?? 5.0).toFixed(2)} ★`;
                col2Label.textContent = 'Qualità (60%)'; col2Val.textContent = `${(st.avgQuality ?? 5.0).toFixed(1)} ★`;
                col3Label.textContent = 'Lavori Totali'; col3Val.textContent = st.totalJobs ?? 0;
            } else {
                col1Label.textContent = 'Utenti nel DB'; col1Val.textContent = st.totalUsers ?? 0;
                col2Label.textContent = 'Ticket Totali'; col2Val.textContent = st.totalTickets ?? 0;
                col3Label.textContent = 'Database'; col3Val.textContent = 'SQLite';
            }

            if (isHome) {
                document.getElementById('prof-nome').value = data.firstName || '';
                document.getElementById('prof-cognome').value = data.lastName || '';
                document.getElementById('prof-data').value = data.dob || '';
                document.getElementById('prof-phone-home').value = data.phoneNumber || '';
                document.getElementById('prof-indirizzo-home').value = data.address || '';
            } else if (isPro) {
                document.getElementById('prof-company').value = data.companyName || '';
                document.getElementById('prof-vat').value = data.vatNumber || '';
                document.getElementById('prof-phone-pro').value = data.phoneNumber || '';
                document.getElementById('prof-service-type').value = data.serviceType || 'plumber';
                document.getElementById('prof-indirizzo-pro').value = data.address || '';
            }

            document.getElementById('prof-zone').value = data.zone || 'Milano Centro';
            document.getElementById('prof-city').value = data.city || 'Milano';
            document.getElementById('prof-username').value = data.username || '';
            document.getElementById('prof-password').value = '';
            document.getElementById('prof-password-confirm').value = '';

            profileModal.classList.remove('hidden');
        } else {
            alert(data.error || "Impossibile caricare il profilo.");
        }
    } catch (e) {
        console.error("Errore profilo:", e);
        alert("Errore durante il caricamento del profilo.");
    }
}

if (openProfileBtn) openProfileBtn.addEventListener('click', openUserProfileModal);
const proProfileBtn = document.getElementById('pro-profile-btn');
if (proProfileBtn) proProfileBtn.addEventListener('click', openUserProfileModal);

document.getElementById('close-profile-btn').addEventListener('click', () => profileModal.classList.add('hidden'));

profileForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const profileMsg = document.getElementById('profile-msg');
    const pwd = document.getElementById('prof-password').value;
    const pwdConf = document.getElementById('prof-password-confirm').value;

    if (pwd && pwd !== pwdConf) {
        profileMsg.className = "p-3.5 rounded-xl text-xs text-center font-medium bg-red-950/60 text-red-300 border border-red-500/40 block";
        profileMsg.textContent = "Le password non coincidono. Riprova.";
        return;
    }

    const payload = {
        accountType: currentAccountType,
        username: document.getElementById('prof-username').value.trim(),
        zone: document.getElementById('prof-zone').value.trim(),
        city: document.getElementById('prof-city').value.trim()
    };
    if (pwd) payload.password = pwd;

    if (currentAccountType === 'homeowner') {
        payload.firstName = document.getElementById('prof-nome').value.trim();
        payload.lastName = document.getElementById('prof-cognome').value.trim();
        payload.dob = document.getElementById('prof-data').value;
        payload.phoneNumber = document.getElementById('prof-phone-home').value.trim();
        payload.address = document.getElementById('prof-indirizzo-home').value.trim();
    } else if (currentAccountType === 'professional') {
        payload.companyName = document.getElementById('prof-company').value.trim();
        payload.vatNumber = document.getElementById('prof-vat').value.trim();
        payload.phoneNumber = document.getElementById('prof-phone-pro').value.trim();
        payload.serviceType = document.getElementById('prof-service-type').value;
        payload.address = document.getElementById('prof-indirizzo-pro').value.trim();
    }

    const saveBtn = document.getElementById('save-profile-btn');
    const originalBtnHtml = saveBtn.innerHTML;
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Salvataggio...';

    try {
        const res = await fetch(`${BACKEND_URL}/profile/${currentUser}`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
        });
        const resData = await res.json();
        if (res.ok) {
            profileMsg.className = "p-3.5 rounded-xl text-xs text-center font-medium bg-emerald-950/60 text-emerald-300 border border-emerald-500/40 block";
            profileMsg.textContent = "Profilo aggiornato con successo!";
            setTimeout(() => { 
                profileModal.classList.add('hidden'); 
                profileMsg.classList.add('hidden'); 
                if (typeof loadUserProfilePage === 'function') loadUserProfilePage();
            }, 1400);
        } else {
            profileMsg.className = "p-3.5 rounded-xl text-xs text-center font-medium bg-red-950/60 text-red-300 border border-red-500/40 block";
            profileMsg.textContent = resData.error || "Errore durante il salvataggio.";
        }
    } catch (err) {
        profileMsg.className = "p-3.5 rounded-xl text-xs text-center font-medium bg-red-950/60 text-red-300 border border-red-500/40 block";
        profileMsg.textContent = "Errore di connessione al server.";
    } finally {
        saveBtn.disabled = false; saveBtn.innerHTML = originalBtnHtml;
    }
});

document.getElementById('delete-account-btn').addEventListener('click', async () => {
    if (!confirm("Sei assolutamente sicuro di voler eliminare il tuo account? Questa azione è irreversibile e rimuoverà tutti i tuoi ticket e chat.")) return;
    profileModal.classList.add('hidden');
    try {
        const res = await fetch(`${BACKEND_URL}/profile/${currentUser}`, { method: 'DELETE' });
        if (res.ok) handleLogout();
    } catch (e) { alert("Errore durante l'eliminazione dell'account."); }
});


// --- HOMEOWNER: Find Professionals & Favorites Tabs ---
const prosModal = document.getElementById('pros-modal');

document.getElementById('open-pros-btn').addEventListener('click', () => {
    prosModal.classList.remove('hidden'); 
    loadFavorites().then(() => {
        loadProfessionals();
        renderFavsList();
    });
});

document.getElementById('close-pros-btn').addEventListener('click', () => prosModal.classList.add('hidden'));

const tabSearch = document.getElementById('tab-search');
const tabFavs = document.getElementById('tab-favs');
const contentSearch = document.getElementById('pros-content-search');
const contentFavs = document.getElementById('pros-content-favs');

if (tabSearch && tabFavs) {
    tabSearch.addEventListener('click', () => {
        contentSearch.classList.remove('hidden');
        contentFavs.classList.add('hidden');
        tabSearch.className = "flex-1 py-3 text-center font-semibold text-orange-500 border-b-2 border-orange-500 bg-slate-800/50";
        tabFavs.className = "flex-1 py-3 text-center font-semibold text-slate-400 border-b-2 border-transparent hover:text-slate-200";
    });

    tabFavs.addEventListener('click', () => {
        contentFavs.classList.remove('hidden');
        contentSearch.classList.add('hidden');
        tabFavs.className = "flex-1 py-3 text-center font-semibold text-orange-500 border-b-2 border-orange-500 bg-slate-800/50";
        tabSearch.className = "flex-1 py-3 text-center font-semibold text-slate-400 border-b-2 border-transparent hover:text-slate-200";
        renderFavsList();
    });
}

function renderFavsList() {
    const container = document.getElementById('favs-list');
    if (!container) return;
    container.innerHTML = '';
    if (userFavorites.length === 0) {
        container.innerHTML = '<p class="text-slate-500 col-span-2 text-center py-8">Nessun professionista aggiunto ai preferiti.</p>';
        return;
    }
    renderProsList(userFavorites, container);
}

async function loadFavorites() {
    try { const res = await fetch(`${BACKEND_URL}/favorites/${currentUser}`); userFavorites = await res.json() || []; } 
    catch (e) { userFavorites = []; }
}

async function loadProfessionals() {
    const filter = document.getElementById('pros-filter').value;
    try {
        const res = await fetch(`${BACKEND_URL}/professionals${filter ? '?service_type='+filter : ''}`);
        renderProsList(await res.json(), document.getElementById('pros-list'));
    } catch (e) { }
}

document.getElementById('pros-filter').addEventListener('change', loadProfessionals);

function renderProsList(pros, container) {
    container.innerHTML = '';
    if (pros.length === 0) { 
        container.innerHTML = `<p class="text-slate-500 col-span-2 text-center py-8">Nessun professionista trovato nell'Area Pilota selezionata.</p>`; 
        return; 
    }
    
    pros.forEach(p => {
        const isFav = userFavorites.some(f => f.id === p.id);
        const card = document.createElement('div');
        card.className = "bg-slate-800 border border-slate-700/80 hover:border-orange-500/50 rounded-xl p-4 flex flex-col justify-between gap-3 relative transition-all shadow-md";
        
        const score = (p.reliabilityScore ?? 5.0).toFixed(2);
        const qual = (p.avgQuality ?? 5.0).toFixed(1);
        const punct = (p.avgPunctuality ?? 5.0).toFixed(1);
        const escapedName = (p.companyName || 'Professionista').replace(/'/g, "\\'");

        card.innerHTML = `
            <div>
                <div class="flex justify-between items-start mb-1">
                    <div>
                        <h3 class="text-lg font-bold text-white">${p.companyName}</h3>
                        <span class="text-xs text-orange-400 font-semibold uppercase tracking-wider">${p.serviceType}</span>
                    </div>
                    <div class="flex items-center gap-2">
                        ${currentAccountType === 'homeowner' ? `<button onclick="openRatingModal('${p.id}', '${escapedName}')" class="text-xs bg-orange-600/20 text-orange-400 border border-orange-500/30 px-2.5 py-1 rounded-lg hover:bg-orange-600 hover:text-white transition-colors font-medium">Valuta</button>` : ''}
                        <button onclick="toggleFavorite('${p.id}')" class="text-lg transition-colors ${isFav ? 'text-red-500' : 'text-slate-500 hover:text-red-400'}"><i class="fa-${isFav ? 'solid' : 'regular'} fa-heart"></i></button>
                    </div>
                </div>

                <div class="bg-slate-900/80 border border-slate-700/60 rounded-lg p-2.5 my-2">
                    <div class="flex items-center justify-between mb-1">
                        <span class="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                            <i class="fa-solid fa-shield-halved text-orange-500"></i> Reliability Score
                        </span>
                        <span class="text-sm font-bold text-orange-400 font-mono">${score} / 5.0</span>
                    </div>
                    <div class="flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-800 pt-1 mt-1">
                        <span>Qualità: <strong class="text-slate-200">${qual}★</strong></span>
                        <span>Puntualità: <strong class="text-slate-200">${punct}★</strong></span>
                        <span>(${p.reviewCount || 0} lavori)</span>
                    </div>
                </div>

                <div class="space-y-1 text-xs text-slate-400">
                    <p class="flex items-center gap-1.5"><i class="fa-solid fa-location-dot text-orange-500 w-4 text-center"></i> ${p.address || p.zone || 'Milano Centro'}</p>
                    <p class="flex items-center gap-1.5"><i class="fa-solid fa-phone text-slate-500 w-4 text-center"></i> ${p.phoneNumber || 'N/D'}</p>
                </div>
            </div>

            <div class="pt-2 border-t border-slate-700/50 flex flex-col gap-2">
                <div class="flex items-center justify-between text-[11px]">
                    <span class="text-emerald-400 font-medium flex items-center gap-1">
                        <i class="fa-solid fa-bolt"></i> Reperibilità &lt; 5 min garantita
                    </span>
                    <span class="text-slate-500 uppercase tracking-wider font-semibold">${p.zone || 'Milano Centro'}</span>
                </div>
                <button type="button" onclick="openBookingModal('${p.id}', '${escapedName}', '${p.serviceType}')" class="w-full py-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow active:scale-95">
                    <i class="fa-solid fa-calendar-check"></i> Prenota Appuntamento / Orario
                </button>
            </div>
        `;
        container.appendChild(card);
    });
}

window.toggleFavorite = async function(profId) {
    const isFav = userFavorites.some(f => f.id === profId);
    try {
        const res = await fetch(`${BACKEND_URL}/favorites/${currentUser}`, {
            method: isFav ? 'DELETE' : 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ professionalId: profId })
        });
        if (res.ok) { 
            await loadFavorites(); 
            loadProfessionals(); 
            renderFavsList();    
        }
    } catch (e) { console.error("Errore aggiornamento preferiti", e); }
};


// --- HOMEOWNER: I Miei Ticket ---
const userTicketsModal = document.getElementById('user-tickets-modal');
const openUserTicketsBtn = document.getElementById('open-user-tickets-btn');
const closeUserTicketsBtn = document.getElementById('close-user-tickets-btn');
const refreshUserTicketsBtn = document.getElementById('refresh-user-tickets-btn');

if (openUserTicketsBtn) {
    openUserTicketsBtn.addEventListener('click', () => {
        if (profileDropdown) profileDropdown.classList.add('hidden');
        if (userTicketsModal) userTicketsModal.classList.remove('hidden');
        loadUserTickets();
    });
}
if (closeUserTicketsBtn) {
    closeUserTicketsBtn.addEventListener('click', () => {
        if (userTicketsModal) userTicketsModal.classList.add('hidden');
    });
}
if (refreshUserTicketsBtn) refreshUserTicketsBtn.addEventListener('click', loadUserTickets);

async function loadUserTickets() {
    if (!currentUser) return;
    const tableBody = document.getElementById('user-tickets-table-body');
    const emptyEl = document.getElementById('user-tickets-empty');
    const containerEl = document.getElementById('user-tickets-table-container');
    const badgeEl = document.getElementById('user-tickets-badge');

    try {
        const res = await fetch(`${BACKEND_URL}/api/tickets?user_id=${currentUser}`);
        if (!res.ok) return;
        const tickets = await res.json() || [];

        if (badgeEl) {
            const activeCount = tickets.filter(t => t.status !== 'completed' && t.status !== 'rejected').length;
            badgeEl.textContent = activeCount;
        }

        if (!tableBody) return;
        tableBody.innerHTML = '';

        if (tickets.length === 0) {
            if (emptyEl) emptyEl.classList.remove('hidden');
            if (containerEl) containerEl.classList.add('hidden');
            return;
        }

        if (emptyEl) emptyEl.classList.add('hidden');
        if (containerEl) containerEl.classList.remove('hidden');

        tickets.forEach(t => {
            const dateStr = t.created_at ? new Date(t.created_at).toLocaleDateString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';
            let urgBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">Urgente</span>';
            const urg = (t.urgency || '').toLowerCase();
            if (urg.includes('emergenza') || urg.includes('2h')) {
                urgBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/30">Emergenza &lt;2h</span>';
            } else if (urg.includes('programmabile')) {
                urgBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">Programmabile</span>';
            }

            let statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">In attesa</span>';
            const st = (t.status || '').toLowerCase();
            if (st === 'confirmed') statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Confermato</span>';
            else if (st === 'in_progress') statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">In Corso</span>';
            else if (st === 'completed') statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">Completato</span>';

            const shortId = t.id ? t.id.slice(0, 8) : 'T-NEW';
            const jobIdStr = t.job_id ? `<span class="text-[10px] text-sky-400 font-mono block">Job: ${escapeHtml(t.job_id.slice(0, 14))}</span>` : '';

            const row = document.createElement('tr');
            row.className = "hover:bg-slate-800/40 transition-colors";
            row.innerHTML = `
                <td class="p-3.5 whitespace-nowrap">
                    <span class="font-mono text-orange-400 font-bold">#${shortId}</span>
                    <span class="text-[11px] text-slate-400 block">${dateStr}</span>
                </td>
                <td class="p-3.5 whitespace-nowrap">
                    <span class="font-semibold text-white block">${escapeHtml(t.category || 'Manutenzione')}</span>
                    ${jobIdStr}
                    <span class="text-[11px] text-slate-400">${escapeHtml(t.zone || 'Milano Centro')}</span>
                </td>
                <td class="p-3.5 max-w-xs">
                    <p class="text-xs text-slate-200 line-clamp-2 leading-relaxed" title="${escapeHtml(t.diagnosis || '')}">${escapeHtml(t.diagnosis || '-')}</p>
                </td>
                <td class="p-3.5 max-w-xs">
                    <span class="text-[11px] text-amber-300/90 font-mono block truncate" title="${escapeHtml(t.suggested_parts || '')}">${escapeHtml(t.suggested_parts || 'Non specificati')}</span>
                    ${t.suggested_tools ? `<span class="text-[10px] text-slate-400 block truncate">Attrezzi: ${escapeHtml(t.suggested_tools)}</span>` : ''}
                </td>
                <td class="p-3.5 whitespace-nowrap">${urgBadge}</td>
                <td class="p-3.5 whitespace-nowrap">${statusBadge}</td>
                <td class="p-3.5 whitespace-nowrap">
                    <span class="font-medium text-slate-200 block">${escapeHtml(t.professional_name || 'In attesa')}</span>
                    ${t.professional_phone ? `<span class="text-[11px] text-slate-400 font-mono">${escapeHtml(t.professional_phone)}</span>` : ''}
                    ${t.scheduled_date && t.scheduled_slot ? `<span class="text-[11px] font-bold text-sky-400 block mt-1"><i class="fa-solid fa-calendar-check mr-1"></i>${t.scheduled_date} (${t.scheduled_slot})</span>` : ''}
                </td>
                <td class="p-3.5 text-right whitespace-nowrap">
                    ${st === 'completed' ? `
                        <button onclick="openHomeHealthReport('${t.id}')" class="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-[11px] font-bold transition-all inline-flex items-center gap-1 shadow-sm">
                            <i class="fa-solid fa-shield-heart text-emerald-400 text-[10px]"></i> Garanzia &amp; Libretto
                        </button>
                    ` : (t.professional_id ? `
                        <button onclick="openBookingModal('${t.professional_id}', '${escapeHtml(t.professional_name || 'Professionista')}', '${escapeHtml(t.category || '')}')" class="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[11px] font-semibold transition-all inline-flex items-center gap-1 shadow">
                            <i class="fa-solid fa-clock text-[10px]"></i> ${t.scheduled_date ? 'Cambia Orario' : 'Fissa Orario'}
                        </button>
                    ` : `
                        <button onclick="openProsWithCategory('${escapeHtml(t.category || '')}')" class="px-2.5 py-1 bg-orange-600/80 hover:bg-orange-600 text-white rounded-lg text-[11px] font-semibold transition-all inline-flex items-center gap-1 shadow">
                            <i class="fa-solid fa-user-plus text-[10px]"></i> Assegna
                        </button>
                    `)}
                </td>
            `;
            tableBody.appendChild(row);
        });
    } catch (err) { console.error("Errore caricamento ticket utente:", err); }
}


const ratingModal = document.getElementById('rating-modal');
let currentQualityRating = 5;
let currentPunctualityRating = 5;
let currentAppServiceRating = 5;
let currentRatingTicketId = null;

function updateRatingPreview() {
    const qualBadge = document.getElementById('quality-score-badge');
    const punctBadge = document.getElementById('punctuality-score-badge');
    const appServiceBadge = document.getElementById('app-service-score-badge');
    const liveScore = document.getElementById('live-calc-score');

    if (qualBadge) qualBadge.textContent = `${currentQualityRating}.0 ★`;
    if (punctBadge) punctBadge.textContent = `${currentPunctualityRating}.0 ★`;
    if (appServiceBadge) appServiceBadge.textContent = `${currentAppServiceRating}.0 ★`;

    const score = ((currentQualityRating * 0.6) + (currentPunctualityRating * 0.4)).toFixed(2);
    if (liveScore) liveScore.textContent = score;

    document.querySelectorAll('#star-quality-container i').forEach(s => {
        if (parseInt(s.dataset.value) <= currentQualityRating) {
            s.classList.add('text-orange-500'); s.classList.remove('text-slate-600');
        } else {
            s.classList.remove('text-orange-500'); s.classList.add('text-slate-600');
        }
    });

    document.querySelectorAll('#star-punctuality-container i').forEach(s => {
        if (parseInt(s.dataset.value) <= currentPunctualityRating) {
            s.classList.add('text-orange-500'); s.classList.remove('text-slate-600');
        } else {
            s.classList.remove('text-orange-500'); s.classList.add('text-slate-600');
        }
    });

    document.querySelectorAll('#star-app-service-container i').forEach(s => {
        if (parseInt(s.dataset.value) <= currentAppServiceRating) {
            s.classList.add('text-purple-400'); s.classList.remove('text-slate-600');
        } else {
            s.classList.remove('text-purple-400'); s.classList.add('text-slate-600');
        }
    });
}

window.openRatingModal = function(profId, profName, ticketId = null) {
    if (currentAccountType !== 'homeowner') {
        alert("Accesso negato: solo i clienti (homeowner) possono valutare l'intervento e il servizio dell'applicazione.");
        return;
    }
    ratingTargetId = profId;
    currentRatingTicketId = ticketId;
    currentQualityRating = 5;
    currentPunctualityRating = 5;
    currentAppServiceRating = 5;
    
    const targetNameEl = document.getElementById('rating-target-name');
    if (targetNameEl) targetNameEl.textContent = profName ? `Tecnico: ${profName}` : 'Professionista Affiliato';
    const descEl = document.getElementById('rating-desc');
    if (descEl) descEl.value = '';
    
    updateRatingPreview();
    if (ratingModal) ratingModal.classList.remove('hidden');
};

const closeRatingBtn = document.getElementById('close-rating-btn');
if (closeRatingBtn && ratingModal) {
    closeRatingBtn.addEventListener('click', () => ratingModal.classList.add('hidden'));
}

document.querySelectorAll('#star-quality-container i').forEach(star => {
    star.addEventListener('click', (e) => { currentQualityRating = parseInt(e.target.dataset.value); updateRatingPreview(); });
});

document.querySelectorAll('#star-punctuality-container i').forEach(star => {
    star.addEventListener('click', (e) => { currentPunctualityRating = parseInt(e.target.dataset.value); updateRatingPreview(); });
});

document.querySelectorAll('#star-app-service-container i').forEach(star => {
    star.addEventListener('click', (e) => { currentAppServiceRating = parseInt(e.target.dataset.value); updateRatingPreview(); });
});

const submitRatingBtn = document.getElementById('submit-rating-btn');
if (submitRatingBtn) {
    submitRatingBtn.addEventListener('click', async () => {
        if (currentAccountType !== 'homeowner') {
            alert("Operazione non consentita: solo i clienti possono inviare recensioni.");
            return;
        }
        if (!ratingTargetId) return;
        const desc = document.getElementById('rating-desc') ? document.getElementById('rating-desc').value.trim() : '';
        
        try {
            const res = await fetch(`${BACKEND_URL}/interventions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    professionalId: ratingTargetId,
                    homeownerId: currentUser,
                    qualityRating: currentQualityRating,
                    punctualityRating: currentPunctualityRating,
                    appServiceRating: currentAppServiceRating,
                    description: desc,
                    ticketId: currentRatingTicketId
                })
            });
            const data = await res.json();
            if (res.ok) { 
                if (ratingModal) ratingModal.classList.add('hidden'); 
                alert("Grazie! Le tue valutazioni sull'intervento e sul servizio dell'applicazione sono state registrate con successo.");
                loadProfessionals(); 
                if (typeof loadUserProfilePage === 'function') loadUserProfilePage();
            } else {
                alert(data.error || "Errore nell'invio della recensione");
            }
        } catch (e) {
            alert("Errore invio valutazione: " + e.message);
        }
    });
}

// ==========================================
// VALUTAZIONE DIRETTA SERVIZIO APPLICAZIONE
// ==========================================
const appFeedbackModal = document.getElementById('app-feedback-modal');
let currentAppStandaloneRating = 5;
let currentAiAccRating = 5;
let currentEaseRating = 5;

function updateAppFeedbackPreview() {
    const appBadge = document.getElementById('app-standalone-score-badge');
    const aiBadge = document.getElementById('ai-acc-score-badge');
    const easeBadge = document.getElementById('ease-score-badge');

    if (appBadge) appBadge.textContent = `${currentAppStandaloneRating}.0 ★`;
    if (aiBadge) aiBadge.textContent = `${currentAiAccRating}.0 ★`;
    if (easeBadge) easeBadge.textContent = `${currentEaseRating}.0 ★`;

    document.querySelectorAll('#star-app-standalone-container i').forEach(s => {
        if (parseInt(s.dataset.value) <= currentAppStandaloneRating) {
            s.classList.add('text-purple-400'); s.classList.remove('text-slate-600');
        } else {
            s.classList.remove('text-purple-400'); s.classList.add('text-slate-600');
        }
    });

    document.querySelectorAll('#star-ai-acc-container i').forEach(s => {
        if (parseInt(s.dataset.value) <= currentAiAccRating) {
            s.classList.add('text-amber-400'); s.classList.remove('text-slate-600');
        } else {
            s.classList.remove('text-amber-400'); s.classList.add('text-slate-600');
        }
    });

    document.querySelectorAll('#star-ease-container i').forEach(s => {
        if (parseInt(s.dataset.value) <= currentEaseRating) {
            s.classList.add('text-emerald-400'); s.classList.remove('text-slate-600');
        } else {
            s.classList.remove('text-emerald-400'); s.classList.add('text-slate-600');
        }
    });
}

window.openAppFeedbackModal = function() {
    if (currentAccountType !== 'homeowner') {
        alert("Accesso negato: solo i clienti privati (homeowner) possono valutare il servizio dell'applicazione.");
        return;
    }
    currentAppStandaloneRating = 5;
    currentAiAccRating = 5;
    currentEaseRating = 5;
    const txt = document.getElementById('app-feedback-text');
    if (txt) txt.value = '';
    updateAppFeedbackPreview();
    if (appFeedbackModal) appFeedbackModal.classList.remove('hidden');
};

const closeAppFeedbackBtn = document.getElementById('close-app-feedback-btn');
if (closeAppFeedbackBtn && appFeedbackModal) {
    closeAppFeedbackBtn.addEventListener('click', () => appFeedbackModal.classList.add('hidden'));
}

document.querySelectorAll('#star-app-standalone-container i').forEach(star => {
    star.addEventListener('click', (e) => {
        currentAppStandaloneRating = parseInt(e.target.dataset.value);
        updateAppFeedbackPreview();
    });
});

document.querySelectorAll('#star-ai-acc-container i').forEach(star => {
    star.addEventListener('click', (e) => {
        currentAiAccRating = parseInt(e.target.dataset.value);
        updateAppFeedbackPreview();
    });
});

document.querySelectorAll('#star-ease-container i').forEach(star => {
    star.addEventListener('click', (e) => {
        currentEaseRating = parseInt(e.target.dataset.value);
        updateAppFeedbackPreview();
    });
});

const submitAppFeedbackBtn = document.getElementById('submit-app-feedback-btn');
if (submitAppFeedbackBtn) {
    submitAppFeedbackBtn.addEventListener('click', async () => {
        if (currentAccountType !== 'homeowner') {
            alert("Operazione non consentita: solo i clienti possono inviare recensioni sul servizio dell'applicazione.");
            return;
        }
        const text = document.getElementById('app-feedback-text') ? document.getElementById('app-feedback-text').value.trim() : '';

        try {
            const res = await fetch(`${BACKEND_URL}/api/app-feedback`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: currentUser,
                    serviceRating: currentAppStandaloneRating,
                    aiAccuracyRating: currentAiAccRating,
                    easeOfUseRating: currentEaseRating,
                    feedbackText: text
                })
            });
            const data = await res.json();
            if (res.ok) {
                if (appFeedbackModal) appFeedbackModal.classList.add('hidden');
                alert("Grazie per il tuo prezioso parere! La tua valutazione del servizio Problem-Fix AI è stata registrata.");
                if (typeof loadUserProfilePage === 'function') loadUserProfilePage();
            } else {
                alert(data.error || "Errore durante l'invio della valutazione");
            }
        } catch (e) {
            alert("Errore invio valutazione app: " + e.message);
        }
    });
}

window.updateTicketStatus = async function(ticketId, newStatus, feeVal) {
    if (newStatus === 'rejected') {
        const ok = confirm("Attenzione: rifiutare un ordine di lavoro applica una penalità di -0.2 punti al tuo Reliability Score, riducendo la visibilità e le assegnazioni future. Confermi il rifiuto?");
        if (!ok) return;
    }
    
    try {
        const res = await fetch(`${BACKEND_URL}/api/tickets/${ticketId}/status`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus, professionalId: currentUser })
        });
        if (res.ok) { 
            const resData = await res.json();
            if (newStatus === 'in_progress' || newStatus === 'accepted') {
                const fInfo = resData.leadFeeInfo || {};
                const feeApplied = fInfo.fee ?? (feeVal || 8.0);
                const toastMsg = `Intervento preso in carico con successo!\n• Lead Fee Piattaforma: ${feeApplied} € (${fInfo.tierName || 'Value-Based Pricing'})\n• Promo Supply-Side (1° Mese Gratuito): 0.00 € addebitati (Sconto 100% Onboarding)`;
                alert(toastMsg);
            }
            await loadProDashboard(); 
        } 
        else { alert("Errore aggiornamento stato ticket"); }
    } catch (e) { alert("Errore di connessione: " + e.message); }
};

const proRefreshBtn = document.getElementById('pro-refresh-btn');
if (proRefreshBtn) proRefreshBtn.addEventListener('click', loadProDashboard);

async function loadProDashboard() {
    if (!currentUser) return;
    try {
        const res = await fetch(`${BACKEND_URL}/dashboard/${currentUser}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Errore caricamento');
        
        const prof = data.profile || {};
        const compEl = document.getElementById('pro-dash-company-name');
        if (compEl) compEl.textContent = prof.companyName || prof.username || 'Pro Dashboard';
        const catEl = document.getElementById('pro-dash-category-badge');
        if (catEl) catEl.textContent = prof.serviceType || 'Specialista Tecnico';
        const cityEl = document.getElementById('pro-dash-city-label');
        if (cityEl) cityEl.innerHTML = `<i class="fa-solid fa-location-dot text-orange-500"></i> Area Pilota: <strong class="text-slate-200">${prof.zone || 'Milano Centro'} (${prof.city || 'Milano'})</strong>`;

        const rel = data.reliability || {};
        const scoreVal = (rel.reliabilityScore ?? 5.0).toFixed(2);
        const scoreEl = document.getElementById('dash-reliability-score');
        if (scoreEl) scoreEl.textContent = scoreVal;
        
        const qualEl = document.getElementById('dash-avg-quality');
        if (qualEl) qualEl.textContent = (rel.avgQuality ?? 5.0).toFixed(1);
        
        const punctEl = document.getElementById('dash-avg-punctuality');
        if (punctEl) punctEl.textContent = (rel.avgPunctuality ?? 5.0).toFixed(1);
        
        const rejEl = document.getElementById('dash-rejected-count');
        if (rejEl) rejEl.textContent = rel.rejectedCount ?? 0;

        const penEl = document.getElementById('dash-penalty');
        if (penEl) {
            const pVal = rel.penalty ?? 0.0;
            penEl.textContent = pVal > 0 ? `-${pVal.toFixed(2)} pts` : '-0.00 pts';
            penEl.className = pVal > 0 ? 'text-lg font-mono font-bold text-red-400' : 'text-lg font-mono font-bold text-emerald-400';
        }

        const jobsEl = document.getElementById('dash-total-jobs');
        if (jobsEl) jobsEl.textContent = rel.totalJobs ?? 0;

        const prioEl = document.getElementById('dash-priority-status');
        if (prioEl) {
            const sc = rel.reliabilityScore ?? 5.0;
            if (sc >= 4.5) {
                prioEl.className = "px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5";
                prioEl.innerHTML = '<i class="fa-solid fa-circle-check"></i> Priorità Assegnazione: Massima (Top Rank)';
            } else if (sc >= 3.5) {
                prioEl.className = "px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center gap-1.5";
                prioEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Priorità Assegnazione: Standard';
            } else {
                prioEl.className = "px-3 py-1 rounded-full text-xs font-semibold bg-red-500/20 text-red-400 border border-red-500/30 flex items-center gap-1.5";
                prioEl.innerHTML = '<i class="fa-solid fa-ban"></i> Attenzione: Ranking Basso (Rischio Esclusione)';
            }
        }

        const b2b = data.b2bEconomics || {};
        const pMetrics = b2b.professionalMetrics || {};
        const accLeadsEl = document.getElementById('pro-accepted-leads-count');
        if (accLeadsEl) accLeadsEl.textContent = pMetrics.totalAcceptedTickets ?? 0;
        const nomValueEl = document.getElementById('pro-nominal-leads-value');
        if (nomValueEl) nomValueEl.textContent = `${(pMetrics.grossLeadFeeValue ?? 0.0).toFixed(2)} €`;
        const actValueEl = document.getElementById('pro-actual-billed-value');
        if (actValueEl) actValueEl.textContent = `${(pMetrics.actualFeesBilled ?? 0.0).toFixed(2)} €`;
        const savingsEl = document.getElementById('pro-promo-savings');
        if (savingsEl) savingsEl.textContent = `${(pMetrics.promoSavingsFirstMonth ?? 0.0).toFixed(2)} €`;

        const tickets = data.tickets || [];
        const countBadge = document.getElementById('dash-ticket-count-badge');
        const activeTickets = tickets.filter(t => t.status === 'pending' || t.status === 'in_progress');
        if (countBadge) countBadge.textContent = `${activeTickets.length} Attivi`;

        const scheduledTickets = tickets.filter(t => t.scheduledDate);
        const navAptBadge = document.getElementById('pro-nav-appointments-badge');
        if (navAptBadge) {
            navAptBadge.textContent = scheduledTickets.length;
            navAptBadge.classList.toggle('hidden', scheduledTickets.length === 0);
        }

        const ticketsList = document.getElementById('dash-tickets-list');
        ticketsList.innerHTML = '';
        
        if (tickets.length === 0) {
            ticketsList.innerHTML = `
                <div class="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-500">
                    <i class="fa-solid fa-inbox text-3xl mb-2 text-slate-600 block"></i>
                    Nessun ordine di lavoro attualmente presente nell'Area Pilota.
                </div>
            `;
        } else {
            tickets.forEach(t => {
                const dateStr = new Date(t.createdAt).toLocaleString('it-IT');
                let statusBadge = ''; let actionButtons = '';

                const leadFee = Number(t.leadFee ?? (t.category === 'Gardening' || t.category === 'Giardinaggio' || t.category === 'Masonry' || t.category === 'Muratura' ? 4 : ((t.urgency && t.urgency.toLowerCase().includes('emerg')) ? 15 : 8)));
                const isEmergencyFee = leadFee >= 15;
                const isMicrotaskFee = leadFee <= 4;
                const feeBadgeClass = isEmergencyFee 
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' 
                    : (isMicrotaskFee ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30');
                const feeTierLabel = isEmergencyFee ? 'Emergenza (15 €)' : (isMicrotaskFee ? 'Micro-task (4 €)' : 'Blended (8 €)');
                const leadFeeBadge = `
                    <span class="px-2.5 py-0.5 rounded text-xs font-bold ${feeBadgeClass} border flex items-center gap-1.5 shadow-sm" title="Value-Based Pricing (Sez. 4.2 Prof. Bonaccorsi): Lead Fee ${leadFee} €">
                        <i class="fa-solid fa-coins text-[11px]"></i>
                        <span>Lead Fee B2B: <strong>${leadFee} €</strong></span>
                        <span class="text-[10px] font-normal opacity-90 hidden sm:inline">(${feeTierLabel})</span>
                        <span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 ml-0.5">Promo: 0 €</span>
                    </span>
                `;

                if (t.status === 'pending') {
                    statusBadge = '<span class="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center gap-1"><i class="fa-solid fa-hourglass-start"></i> In Attesa di Accettazione</span>';
                    actionButtons = `
                        <button onclick="updateTicketStatus('${t.id}', 'in_progress', ${leadFee})" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all flex items-center gap-1.5" title="Accetta commessa (Lead Fee: ${leadFee} € - Azzerata con promo 1° Mese Gratuito)">
                            <i class="fa-solid fa-check"></i> Accetta Intervento (Lead Fee: ${leadFee}€ &rarr; 0€ Promo)
                        </button>
                        <button onclick="updateTicketStatus('${t.id}', 'rejected')" class="px-3 py-2 bg-red-950/40 hover:bg-red-900/60 text-red-400 rounded-lg text-xs font-semibold border border-red-500/30 transition-all flex items-center gap-1.5">
                            <i class="fa-solid fa-xmark"></i> Rifiuta (-0.2 Penale)
                        </button>
                    `;
                } else if (t.status === 'in_progress' || t.status === 'accepted') {
                    statusBadge = '<span class="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center gap-1"><i class="fa-solid fa-spinner animate-spin"></i> In Corso</span>';
                    actionButtons = `
                        <button onclick="updateTicketStatus('${t.id}', 'completed')" class="px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-xs font-semibold shadow-[0_0_12px_rgba(234,88,12,0.3)] transition-all flex items-center gap-1.5">
                            <i class="fa-solid fa-flag-checkered"></i> Segna come Completato
                        </button>
                    `;
                } else if (t.status === 'completed') {
                    statusBadge = '<span class="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1"><i class="fa-solid fa-check-double"></i> Intervento Concluso</span>';
                    actionButtons = '<span class="text-xs text-emerald-400 font-semibold"><i class="fa-solid fa-circle-check mr-1"></i>Lavoro completato con successo</span>';
                } else if (t.status === 'rejected') {
                    statusBadge = '<span class="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/30 flex items-center gap-1"><i class="fa-solid fa-ban"></i> Rifiutato dal Professionista</span>';
                    actionButtons = '<span class="text-xs text-red-400 font-mono"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Penalità applicata al Reliability Score</span>';
                }

                let scheduleBadge = '';
                if (t.scheduledDate && t.scheduledSlot) {
                    scheduleBadge = `<span class="px-2.5 py-0.5 rounded text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center gap-1"><i class="fa-solid fa-calendar-check"></i> ${t.scheduledDate} (${t.scheduledSlot})</span>`;
                } else {
                    scheduleBadge = `<span class="px-2.5 py-0.5 rounded text-xs font-semibold bg-slate-800 text-slate-400 border border-slate-700 flex items-center gap-1"><i class="fa-solid fa-clock"></i> Orario da fissare</span>`;
                }

                const schedActionBtn = `
                    <button type="button" onclick="openScheduleTicketModal('${t.id}', '${escapeHtml(t.clientName || 'Cliente')}', '${escapeHtml(t.diagnosis || '')}', '${t.scheduledDate || ''}', '${t.scheduledSlot || ''}')" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-sky-400 rounded-lg text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition-all shadow">
                        <i class="fa-solid fa-calendar-days"></i> ${t.scheduledDate ? 'Modifica Orario' : 'Pianifica Orario'}
                    </button>
                `;

                const partsHtml = t.suggestedParts ? `
                    <div class="bg-amber-950/20 border border-amber-500/30 rounded-xl p-3.5 mt-3">
                        <div class="flex items-center gap-2 mb-1.5 text-amber-400 text-xs font-bold uppercase tracking-wider">
                            <i class="fa-solid fa-screwdriver-wrench text-amber-400"></i>
                            <span>Ricambi & Attrezzatura Consigliata (Eliminazione Dry Runs)</span>
                        </div>
                        <p class="text-xs text-amber-100/90 font-mono leading-relaxed bg-black/30 p-2.5 rounded-lg border border-amber-500/20">
                            ${t.suggestedParts}
                        </p>
                    </div>
                ` : '';

                ticketsList.innerHTML += `
                    <div class="bg-slate-900 border border-slate-800 hover:border-slate-700/80 rounded-2xl p-6 transition-all shadow-lg flex flex-col gap-4">
                        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                            <div class="flex flex-wrap items-center gap-2">
                                ${statusBadge}
                                ${scheduleBadge}
                                <span class="px-2.5 py-0.5 rounded text-xs font-bold bg-orange-600/20 text-orange-400 border border-orange-500/30 uppercase tracking-wider">${t.category}</span>
                                <span class="px-2.5 py-0.5 rounded text-xs font-bold bg-red-500/20 text-red-400 border border-red-500/30 flex items-center gap-1">
                                    <i class="fa-solid fa-fire"></i> Urgenza: ${t.urgency}
                                </span>
                                ${leadFeeBadge}
                            </div>
                            <span class="text-xs text-slate-500 font-mono">${dateStr}</span>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div class="md:col-span-2">
                                <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                                    <div class="flex items-center gap-2 text-xs font-bold text-orange-400 uppercase tracking-wider mb-2">
                                        <i class="fa-solid fa-wand-magic-sparkles text-orange-500"></i>
                                        <span>Diagnosi Tecnica Preliminare (Problem-Fix AI)</span>
                                    </div>
                                    <p class="text-sm text-slate-200 leading-relaxed font-sans">${t.diagnosis}</p>
                                </div>
                                ${partsHtml}
                            </div>

                            <div class="bg-slate-950/50 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
                                <div>
                                    <span class="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">Cliente & Indirizzo</span>
                                    <div class="space-y-1.5 text-xs text-slate-300">
                                        <p class="font-semibold text-white text-sm"><i class="fa-solid fa-user text-orange-500 mr-2 w-4 text-center"></i> ${t.clientName}</p>
                                        <p><i class="fa-solid fa-map-pin text-orange-500 mr-2 w-4 text-center"></i> ${t.clientAddress || t.zone}</p>
                                        <p><i class="fa-solid fa-city text-slate-500 mr-2 w-4 text-center"></i> Area: <strong class="text-slate-200">${t.zone}</strong></p>
                                        <p><i class="fa-solid fa-phone text-slate-500 mr-2 w-4 text-center"></i> ${t.clientPhone || 'N/D'}</p>
                                    </div>
                                </div>
                                <div class="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center gap-2">
                                    ${actionButtons}
                                    ${schedActionBtn}
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            });
        }

        const historyList = document.getElementById('dash-history-list');
        historyList.innerHTML = '';
        
        const history = data.history || [];
        if (history.length === 0) {
            historyList.innerHTML = '<p class="text-slate-500 py-6 text-center">Nessun intervento ancora registrato nello storico.</p>';
        } else {
            history.forEach(h => {
                const date = new Date(h.date).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
                historyList.innerHTML += `
                    <div class="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow">
                        <div class="flex flex-wrap justify-between items-start gap-2 mb-3">
                            <div>
                                <h4 class="text-white font-semibold text-base"><i class="fa-solid fa-user-check text-orange-500 mr-2"></i> ${h.clientName}</h4>
                                <p class="text-slate-400 text-xs mt-0.5"><i class="fa-regular fa-calendar mr-1"></i> ${date}</p>
                            </div>
                            <div class="flex items-center gap-2">
                                <div class="bg-blue-500/10 border border-blue-500/20 px-2.5 py-1 rounded text-xs text-blue-400 font-semibold">
                                    Qualità: <strong>${h.qualityRating}★</strong> <span class="text-[10px] text-slate-400">(60%)</span>
                                </div>
                                <div class="bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded text-xs text-amber-400 font-semibold">
                                    Puntualità: <strong>${h.punctualityRating}★</strong> <span class="text-[10px] text-slate-400">(40%)</span>
                                </div>
                                <div class="bg-orange-500/20 border border-orange-500/30 px-3 py-1 rounded text-xs text-orange-400 font-bold font-mono">
                                    Score: ${h.reliabilityScore}★
                                </div>
                            </div>
                        </div>
                        ${h.description ? `<p class="text-slate-300 text-sm bg-slate-950/60 p-3 rounded-lg border border-slate-800/80 italic">"${h.description}"</p>` : ''}
                    </div>
                `;
            });
        }

        // Carica automaticamente anche l'agenda oraria del professionista
        if (typeof loadProAgenda === 'function') {
            loadProAgenda();
        }
    } catch (e) { console.error("Error loading pro dashboard:", e); }
}

const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const micBtn = document.getElementById('mic-btn');
const normalInputBar = document.getElementById('normal-input-bar');
const recordingBar = document.getElementById('recording-bar');
const recordingTimerEl = document.getElementById('recording-timer');
const cancelRecordingBtn = document.getElementById('cancel-recording-btn');
const sendRecordingBtn = document.getElementById('send-recording-btn');
const emptyState = document.getElementById('empty-state');
const messagesContainer = document.getElementById('messages-container');
const newChatBtn = document.getElementById('new-chat-btn');
const clearHistoryBtn = document.getElementById('clear-history-btn');

let mediaRecorder = null;
let mediaStream = null;
let recordedChunks = [];
let recordingTimerInterval = null;
let recordingStartTime = 0;
let recordingDurationSec = 0;
let isCancelingRecord = false;
let activeAudioMimeType = '';
let currentInteractionId = null;

function formatTime(seconds) {
    const s = Math.floor(seconds || 0); const m = Math.floor(s / 60); const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function escapeHtml(text) {
    const div = document.createElement('div'); div.textContent = text || ''; return div.innerHTML;
}

function formatMarkdown(text) {
    if (!text) return '';
    let s = escapeHtml(text);
    s = s.replace(/```([\s\S]*?)```/g, '<pre class="bg-black/40 border border-slate-700/60 p-3 rounded-lg text-xs font-mono my-2 overflow-x-auto text-amber-300"><code>$1</code></pre>');
    s = s.replace(/`([^`]+)`/g, '<code class="bg-black/30 px-1.5 py-0.5 rounded text-xs font-mono text-orange-300">$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-white">$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em class="italic text-slate-200">$1</em>');
    s = s.replace(/^### (.*$)/gim, '<h4 class="font-bold text-base text-orange-400 mt-2 mb-1">$1</h4>');
    s = s.replace(/^## (.*$)/gim, '<h3 class="font-bold text-lg text-orange-400 mt-3 mb-1">$1</h3>');
    s = s.replace(/^\s*[\-\*]\s+(.*)$/gim, '<li class="ml-4 list-disc text-slate-200">$1</li>');
    s = s.replace(/^\s*(\d+)\.\s+(.*)$/gim, '<li class="ml-4 list-decimal text-slate-200" value="$1">$2</li>');
    s = s.replace(/\n\n+/g, '<div class="h-2"></div>');
    s = s.replace(/\n/g, '<br>');
    return s;
}

function speakText(text) { /* TTS removed */ }

function showAiLoading(customText = "Problem-Fix AI sta analizzando...") {
    removeAiLoading();
    if (emptyState) emptyState.style.display = 'none';
    const loadingHtml = `
        <div id="ai-loading-bubble" class="flex justify-start animate-fade-in">
            <div class="max-w-[80%] px-5 py-3.5 rounded-2xl shadow-sm chat-bubble-ai flex items-center gap-3">
                <i class="fa-solid fa-toolbox text-orange-400 text-sm animate-pulse"></i>
                <span class="text-sm text-slate-300">${escapeHtml(customText)}</span>
                <span class="flex gap-1 ml-1">
                    <span class="w-1.5 h-1.5 bg-orange-500 rounded-full animate-bounce" style="animation-delay: 0s"></span>
                    <span class="w-1.5 h-1.5 bg-orange-500 rounded-full animate-bounce" style="animation-delay: 0.15s"></span>
                    <span class="w-1.5 h-1.5 bg-orange-500 rounded-full animate-bounce" style="animation-delay: 0.3s"></span>
                </span>
            </div>
        </div>
    `;
    messagesContainer.insertAdjacentHTML('beforeend', loadingHtml);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function removeAiLoading() {
    const el = document.getElementById('ai-loading-bubble');
    if (el) el.remove();
}

window.toggleJsonView = function(cardId) {
    const el = document.getElementById('json-' + cardId);
    if (el) el.classList.toggle('hidden');
};

window.openProsWithCategory = function(category) {
    let serviceFilter = ''; const catLower = (category || '').toLowerCase();
    if (catLower.includes('idraul')) serviceFilter = 'plumber';
    else if (catLower.includes('elettr')) serviceFilter = 'electrician';
    else if (catLower.includes('giardin') || catLower.includes('verde') || catLower.includes('siep') || catLower.includes('prat')) serviceFilter = 'gardener';
    else if (catLower.includes('murat') || catLower.includes('edil') || catLower.includes('intonac')) serviceFilter = 'mason';
    else if (catLower.includes('tv') || catLower.includes('antenn') || catLower.includes('smart tv') || catLower.includes('satellite')) serviceFilter = 'tv_technician';
    else if (catLower.includes('falegn') || catLower.includes('fabbro')) serviceFilter = 'carpenter';
    else if (catLower.includes('tinteg') || catLower.includes('pittur')) serviceFilter = 'painter';

    const prosFilterEl = document.getElementById('pros-filter');
    if (prosFilterEl && serviceFilter) prosFilterEl.value = serviceFilter;

    const userTicketsModal = document.getElementById('user-tickets-modal');
    if (userTicketsModal) userTicketsModal.classList.add('hidden');
    if (prosModal) { prosModal.classList.remove('hidden'); loadFavorites().then(() => loadProfessionals()); }
};

window.confirmUserTicket = async function(cardId, encodedTicketJson) {
    if (!currentUser) { alert("Effettua il login per confermare e registrare il ticket."); return; }
    const cardEl = document.getElementById(cardId);
    const btn = cardEl ? cardEl.querySelector('.confirm-ticket-btn') : null;
    let ticket = null;
    try { ticket = JSON.parse(decodeURIComponent(encodedTicketJson)); } 
    catch (e) { alert("Errore lettura dati del ticket."); return; }

    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner animate-spin"></i> Registrazione in corso...'; }

    try {
        const res = await fetch(`${BACKEND_URL}/api/tickets`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: currentUser, jobId: ticket.job_id || null, category: ticket.category || 'Manutenzione',
                zone: ticket.zone || 'Milano Centro', diagnosis: ticket.technical_diagnosis || 'Intervento qualificato via triage AI',
                suggestedParts: ticket.suggested_parts || '', suggestedTools: ticket.suggested_tools || '',
                urgency: ticket.urgency || 'Standard', status: 'confirmed'
            })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Errore nella creazione del ticket");
        const ticketId = data.ticketId || (data.ticket && data.ticket.id) || 'OK';
        const shortId = ticketId.slice(0, 8);

        if (btn) {
            const actionContainer = btn.parentElement;
            actionContainer.innerHTML = `
                <div class="w-full flex flex-col sm:flex-row items-center justify-between gap-3 p-3 bg-emerald-950/70 border border-emerald-500/40 rounded-xl">
                    <span class="text-xs font-bold text-emerald-300 flex items-center gap-2">
                        <i class="fa-solid fa-circle-check text-emerald-400 text-base"></i> Ticket #${shortId} Confermato & Aggiunto!
                    </span>
                    <div class="flex items-center gap-2 w-full sm:w-auto">
                        <button onclick="openProsWithCategory('${escapeHtml(ticket.category || '')}')" class="flex-1 sm:flex-initial px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg shadow transition-all flex items-center justify-center gap-1.5">
                            <i class="fa-solid fa-magnifying-glass"></i> Trova Tecnico (&lt; 5 min)
                        </button>
                        <button onclick="document.getElementById('open-user-tickets-btn').click()" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition-colors">I miei Ticket</button>
                    </div>
                </div>
            `;
        }
        await loadUserTickets();
    } catch (err) {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Riprova Conferma Ticket'; }
        alert("Errore durante la registrazione: " + err.message);
    }
};

window.confirmAndDispatchTicket = window.confirmUserTicket;

function appendAiMessage(text, shouldSpeak = true, ticket = null, availableJobs = [], isSafetyHazard = false) {
    removeAiLoading();

    const isSafety = isSafetyHazard || (typeof text === 'string' && (text.includes('PROTOCOLLO DETERMINISTICO DI SICUREZZA') || text.includes('Hardcoded Safety Rejection') || text.includes('EMERGENZA DI SICUREZZA')));

    if (isSafety) {
        ticket = null;
    } else if (!ticket && typeof text === 'string') {
        const jsonMatch = text.match(/```(?:ticket_json|json)?\s*(\{[\s\S]*?\})\s*```/i);
        if (jsonMatch) {
            try {
                const parsed = JSON.parse(jsonMatch[1]);
                if (parsed.category || parsed.technical_diagnosis || parsed.urgency) {
                    ticket = parsed; text = (text.slice(0, jsonMatch.index) + '\n\n' + text.slice(jsonMatch.index + jsonMatch[0].length)).trim();
                }
            } catch (e) {}
        }
    }

    const formatted = formatMarkdown(text);
    let ticketCardHtml = '';

    if (isSafety) {
        ticketCardHtml = `
            <div class="mt-4 bg-gradient-to-br from-red-950 via-slate-900 to-red-950 border-2 border-red-500 rounded-2xl p-5 shadow-[0_0_30px_rgba(239,68,68,0.35)] text-left relative overflow-hidden">
                <div class="flex items-center gap-3 border-b border-red-500/30 pb-3 mb-3">
                    <span class="w-10 h-10 rounded-xl bg-red-600/30 text-red-400 flex items-center justify-center text-xl border border-red-500/40">
                        <i class="fa-solid fa-triangle-exclamation"></i>
                    </span>
                    <div>
                        <h4 class="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 text-red-400">
                            Blocco Deterministico di Sicurezza (Cap. 6.1)
                        </h4>
                        <span class="text-xs text-red-300 font-semibold">Scheduling Ticket BLOCCATO per potenziale pericolo vitale</span>
                    </div>
                </div>
                <p class="text-xs text-slate-200 mb-4 leading-relaxed font-sans">
                    Rilevato grave rischio di incolumità (gas, fumo, scintille o principio di incendio). A termini del protocollo di Risk Management e governance AI (Prof. Falchi - Cap. 6.1), la procedura di assegnazione tecnica è determinatamente sospesa. Evacuare immediatamente l'immobile.
                </p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-red-500/20">
                    <a href="tel:112" class="px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-[0_0_15px_rgba(239,68,68,0.5)] transition-all flex items-center justify-center gap-2 text-center">
                        <i class="fa-solid fa-phone"></i> Chiama Emergenza 112
                    </a>
                    <a href="tel:115" class="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-red-300 border border-red-500/30 font-bold text-xs uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 text-center">
                        <i class="fa-solid fa-fire-extinguisher"></i> Vigili del Fuoco 115
                    </a>
                </div>
            </div>
        `;
    } else if (ticket) {
        let urgencyBadgeClass = "bg-amber-500/20 text-amber-400 border border-amber-500/30";
        const urg = (ticket.urgency || '').toLowerCase();
        if (urg.includes('emergenza') || urg.includes('2h')) urgencyBadgeClass = "bg-red-500/20 text-red-400 border border-red-500/30";
        else if (urg.includes('programmabile')) urgencyBadgeClass = "bg-blue-500/20 text-blue-400 border border-blue-500/30";

        const ticketIdAttr = 'ticket-card-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
        const encodedJson = encodeURIComponent(JSON.stringify(ticket));

        let jobsSectionHtml = '';
        const jobListToRender = (availableJobs && availableJobs.length > 0) ? availableJobs : [];
        if (jobListToRender.length === 0 && (ticket.job_id || ticket.matched_job_title)) {
            jobListToRender.push({ id: ticket.job_id || 'catalog-matched', title: ticket.matched_job_title || ticket.technical_diagnosis, category: ticket.category || 'Manutenzione', urgency: ticket.urgency || 'Standard', is_matched: true });
        }

        if (jobListToRender.length > 0) {
            const jobsCardsHtml = jobListToRender.map(j => {
                const isMatched = j.is_matched || (ticket.job_id && (j.id === ticket.job_id || (ticket.job_id && ticket.job_id.includes(j.id))));
                if (isMatched) {
                    return `
                        <div class="p-3 rounded-xl border border-sky-500/50 bg-sky-950/40 flex items-start justify-between gap-3 shadow-sm">
                            <div class="flex-1">
                                <div class="flex items-center gap-2 mb-1">
                                    <span class="text-[10px] font-bold uppercase tracking-wider text-sky-300 bg-sky-500/20 border border-sky-400/30 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                                        <i class="fa-solid fa-crosshairs text-sky-400"></i> Lavoro Abbinato (Consigliato)
                                    </span>
                                    <span class="text-[10px] text-slate-400 font-mono">ID: ${escapeHtml(j.id ? j.id.slice(0, 10) : '')}</span>
                                </div>
                                <p class="text-xs font-semibold text-white leading-snug">${escapeHtml(j.title || '')}</p>
                                ${j.suggested_parts ? `<p class="text-[11px] text-amber-200/80 font-mono mt-1">Ricambi: ${escapeHtml(j.suggested_parts)}</p>` : ''}
                            </div>
                            <span class="text-[10px] font-bold text-sky-300 bg-sky-900/60 px-2 py-1 rounded-lg border border-sky-700/50 whitespace-nowrap">Disponibile</span>
                        </div>
                    `;
                } else {
                    return `
                        <div class="p-2.5 rounded-lg border border-slate-800 bg-slate-900/60 hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-2 text-xs">
                            <div class="flex items-center gap-2 overflow-hidden">
                                <i class="fa-solid fa-wrench text-slate-500 text-xs flex-shrink-0"></i>
                                <span class="text-slate-300 font-medium truncate">${escapeHtml(j.title || '')}</span>
                            </div>
                            <span class="text-[10px] text-slate-400 font-mono flex-shrink-0 bg-slate-800 px-2 py-0.5 rounded">${escapeHtml(j.category || '')}</span>
                        </div>
                    `;
                }
            }).join('');

            jobsSectionHtml = `
                <div class="mb-4">
                    <span class="text-xs font-semibold text-sky-400 uppercase tracking-wider block mb-2 flex items-center justify-between">
                        <span class="flex items-center gap-1.5"><i class="fa-solid fa-list-check text-sky-400"></i> Catalogo Lavori Disponibili (jobs.json):</span>
                        <span class="text-[10px] text-slate-400 font-mono">tempo reale</span>
                    </span>
                    <div class="space-y-2 max-h-44 overflow-y-auto pr-1">${jobsCardsHtml}</div>
                </div>
            `;
        }

        ticketCardHtml = `
            <div id="${ticketIdAttr}" class="mt-4 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-orange-500/50 rounded-2xl p-5 shadow-2xl text-left relative overflow-hidden">
                <div class="absolute -right-6 -bottom-6 text-8xl text-orange-500/5 select-none pointer-events-none"><i class="fa-solid fa-clipboard-check"></i></div>
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-3">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-lg bg-orange-600/20 text-orange-500 flex items-center justify-center text-sm border border-orange-500/30 shadow"><i class="fa-solid fa-clipboard-check"></i></span>
                        <div>
                            <h4 class="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">Riepilogo Scheda Ticket (Triage AI)</h4>
                            <span class="text-[11px] text-orange-400 font-semibold">${escapeHtml(ticket.category || 'Manutenzione')} • Area: <strong class="text-slate-200">${escapeHtml(ticket.zone || 'Milano Centro')}</strong></span>
                        </div>
                    </div>
                    <div><span class="px-2.5 py-1 rounded-full text-xs font-bold border ${urgencyBadgeClass} flex items-center gap-1"><i class="fa-solid fa-fire"></i> ${escapeHtml(ticket.urgency || 'Standard')}</span></div>
                </div>
                <div class="mb-3">
                    <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1"><i class="fa-solid fa-stethoscope text-orange-500 mr-1"></i> Diagnosi Tecnica Presunta:</span>
                    <p class="text-sm text-slate-100 font-medium bg-slate-800/70 p-3 rounded-xl border border-slate-700/60 leading-relaxed font-sans">${escapeHtml(ticket.technical_diagnosis || '')}</p>
                </div>
                <div class="mb-4">
                    <span class="text-xs font-semibold text-amber-400 uppercase tracking-wider block mb-1"><i class="fa-solid fa-screwdriver-wrench mr-1"></i> Ricambi & Materiali Raccomandati (Zero Dry Runs):</span>
                    <div class="bg-amber-950/20 border border-amber-500/30 p-3.5 rounded-xl">
                        <p class="text-xs font-mono text-amber-200 leading-relaxed">${escapeHtml(ticket.suggested_parts || 'Ricambi standard per la categoria')}</p>
                        ${ticket.suggested_tools ? `<p class="text-[11px] font-mono text-slate-300 mt-2 pt-2 border-t border-amber-500/20"><strong class="text-amber-400">Attrezzatura consigliata:</strong> ${escapeHtml(ticket.suggested_tools)}</p>` : ''}
                    </div>
                </div>
                ${jobsSectionHtml}
                <div class="pt-3 border-t border-slate-800 flex flex-col gap-2">
                    <div class="flex flex-col sm:flex-row items-center justify-between gap-3">
                        <div class="text-[11px] text-slate-400 flex items-center gap-1.5"><i class="fa-solid fa-bolt text-emerald-400"></i><span>Reperibilità garantita &lt; 5 min nell'Area Pilota</span></div>
                        <div class="flex items-center gap-2 w-full sm:w-auto">
                            <button type="button" onclick="toggleJsonView('${ticketIdAttr}')" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center gap-1.5"><i class="fa-solid fa-code text-orange-400"></i> JSON</button>
                            <button type="button" onclick="confirmUserTicket('${ticketIdAttr}', '${encodedJson}')" class="confirm-ticket-btn flex-1 sm:flex-initial px-5 py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 active:scale-95 text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-[0_0_18px_rgba(234,88,12,0.4)] transition-all flex items-center justify-center gap-2"><i class="fa-solid fa-circle-check"></i><span>Conferma Ticket</span></button>
                        </div>
                    </div>
                    <pre id="json-${ticketIdAttr}" class="hidden mt-2 p-3 bg-slate-950 border border-slate-800 rounded-xl text-[11px] font-mono text-emerald-400 overflow-x-auto select-all leading-relaxed">${escapeHtml(JSON.stringify({ ticket, available_jobs: jobListToRender }, null, 2))}</pre>
                </div>
            </div>
        `;
    }

    const aiBubble = `
        <div class="flex justify-start">
            <div class="max-w-[85%] sm:max-w-[75%] px-5 py-4 rounded-2xl shadow-sm chat-bubble-ai flex flex-col gap-2">
                <span class="flex items-center gap-2 text-orange-400 text-xs font-semibold uppercase tracking-wider"><i class="fa-solid fa-toolbox"></i> Problem-Fix AI (Conversational Triage)</span>
                <div class="text-slate-100 text-sm leading-relaxed">${formatted}</div>
                ${ticketCardHtml}
            </div>
        </div>
    `;
    messagesContainer.insertAdjacentHTML('beforeend', aiBubble);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    if (shouldSpeak) speakText(text);
}

function appendVoiceMessage(audioUrl, durationSec, durationFormatted) {
    if (emptyState) emptyState.style.display = 'none';
    const messageId = 'voice-msg-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    const timeNow = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

    const bubbleHtml = `
        <div class="flex justify-end" id="${messageId}">
            <div class="max-w-[85%] sm:max-w-[70%] p-3.5 rounded-2xl shadow-sm chat-bubble-user flex flex-col gap-2">
                <div class="flex items-center justify-between gap-3 text-xs text-orange-100 border-b border-orange-400/40 pb-1.5 font-medium">
                    <span class="flex items-center gap-1.5"><i class="fa-solid fa-microphone"></i> Messaggio Vocale</span>
                    <span class="text-[11px] opacity-80">${timeNow}</span>
                </div>
                <div class="voice-player flex items-center gap-3 bg-black/25 rounded-xl p-2.5">
                    <button type="button" class="voice-play-btn w-9 h-9 flex-shrink-0 rounded-full bg-white text-orange-600 hover:bg-orange-100 flex items-center justify-center shadow transition-all active:scale-95"><i class="fa-solid fa-play text-sm ml-0.5"></i></button>
                    <div class="flex-1 flex flex-col gap-1 min-w-[130px] sm:min-w-[170px]">
                        <input type="range" class="voice-slider w-full h-1.5 bg-orange-950/60 rounded-lg appearance-none cursor-pointer accent-white" value="0" min="0" max="100" step="0.1">
                        <div class="flex justify-between text-[11px] text-white/90 font-mono">
                            <span class="voice-curr-time">0:00</span>
                            <span class="voice-dur-time">${durationFormatted}</span>
                        </div>
                    </div>
                    <audio class="voice-audio-element" src="${audioUrl}" preload="metadata" style="display:none;"></audio>
                </div>
            </div>
        </div>
    `;

    messagesContainer.insertAdjacentHTML('beforeend', bubbleHtml);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;

    const msgEl = document.getElementById(messageId);
    if (!msgEl) return;

    const playBtn = msgEl.querySelector('.voice-play-btn');
    const playIcon = playBtn.querySelector('i');
    const slider = msgEl.querySelector('.voice-slider');
    const currTimeEl = msgEl.querySelector('.voice-curr-time');
    const durTimeEl = msgEl.querySelector('.voice-dur-time');
    const audio = msgEl.querySelector('.voice-audio-element');

    let totalDuration = durationSec;

    audio.addEventListener('loadedmetadata', () => {
        if (isFinite(audio.duration) && audio.duration > 0) {
            totalDuration = audio.duration;
            durTimeEl.textContent = formatTime(Math.round(totalDuration));
        }
    });

    playBtn.addEventListener('click', () => {
        if (audio.paused) {
            document.querySelectorAll('.voice-audio-element').forEach(other => {
                if (other !== audio && !other.paused) other.pause();
            });
            audio.play().catch(e => console.error("Playback error:", e));
        } else {
            audio.pause();
        }
    });

    audio.addEventListener('play', () => { playIcon.className = 'fa-solid fa-pause text-sm'; });
    audio.addEventListener('pause', () => { playIcon.className = 'fa-solid fa-play text-sm ml-0.5'; });
    audio.addEventListener('timeupdate', () => {
        const dur = (isFinite(audio.duration) && audio.duration > 0) ? audio.duration : totalDuration;
        if (dur > 0) {
            slider.value = (audio.currentTime / dur) * 100;
            currTimeEl.textContent = formatTime(Math.floor(audio.currentTime));
        }
    });
    slider.addEventListener('input', () => {
        const dur = (isFinite(audio.duration) && audio.duration > 0) ? audio.duration : totalDuration;
        if (dur > 0) {
            audio.currentTime = (slider.value / 100) * dur;
            currTimeEl.textContent = formatTime(Math.floor(audio.currentTime));
        }
    });
    audio.addEventListener('ended', () => {
        playIcon.className = 'fa-solid fa-play text-sm ml-0.5';
        slider.value = 0;
        currTimeEl.textContent = '0:00';
    });
}

function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        if (!blob || blob.size === 0) {
            resolve('');
            return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
            const res = reader.result;
            if (typeof res === 'string' && res.includes(',')) {
                resolve(res.split(',')[1]);
            } else {
                resolve('');
            }
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

async function sendTextToGemini(text) {
    showAiLoading("Problem-Fix AI sta formulando la soluzione...");
    try {
        const res = await fetch(`${BACKEND_URL}/api/chat`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser, message: text, interactionId: currentInteractionId })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Errore nella risposta dal server');

        currentInteractionId = data.interactionId;
        appendAiMessage(data.response, true, data.ticket, data.available_jobs, Boolean(data.safety_rejection || data.safetyHazard));
        refreshSidebarOnly();
    } catch (err) {
        removeAiLoading();
        appendAiMessage("⚠️ Si è verificato un errore nel contattare Gemini: " + err.message, false);
    }
}

async function sendAudioToGemini(blob, mimeType) {
    showAiLoading("Problem-Fix AI sta ascoltando il messaggio vocale...");
    try {
        if (!blob || blob.size < 100) {
            throw new Error("L'audio registrato è troppo breve o vuoto. Riprova a parlare più a lungo prima di inviare.");
        }
        const base64Audio = await blobToBase64(blob);
        if (!base64Audio) {
            throw new Error("Impossibile estrarre i dati della registrazione vocale.");
        }
        const actualMime = mimeType || blob.type || activeAudioMimeType || 'audio/webm';
        const res = await fetch(`${BACKEND_URL}/api/chat`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser, audio: base64Audio, mimeType: actualMime, interactionId: currentInteractionId })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Errore nella comprensione del vocale');

        currentInteractionId = data.interactionId;
        appendAiMessage(data.response, true, data.ticket, data.available_jobs, Boolean(data.safety_rejection || data.safetyHazard));
        refreshSidebarOnly();
    } catch (err) {
        removeAiLoading();
        appendAiMessage("⚠️ Si è verificato un errore nell'elaborazione del vocale: " + err.message, false);
    }
}

function getBestSupportedMimeType() {
    const types = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/aac',
        'audio/ogg;codecs=opus',
        'audio/ogg'
    ];
    for (const t of types) {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) {
            return t;
        }
    }
    return '';
}

function resetRecordingUI() {
    if (recordingTimerInterval) { clearInterval(recordingTimerInterval); recordingTimerInterval = null; }
    if (recordingBar) recordingBar.classList.add('hidden');
    if (normalInputBar) normalInputBar.classList.remove('hidden');
    if (recordingTimerEl) recordingTimerEl.textContent = "0:00";
    recordingDurationSec = 0;
}

async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("La registrazione audio non è supportata da questo browser."); return;
    }
    try { mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true }); } 
    catch (err) { alert("Impossibile accedere al microfono. Verifica i permessi nelle impostazioni del browser."); return; }

    activeAudioMimeType = getBestSupportedMimeType();
    try { 
        mediaRecorder = activeAudioMimeType ? new MediaRecorder(mediaStream, { mimeType: activeAudioMimeType }) : new MediaRecorder(mediaStream); 
    } catch (e) { 
        console.warn("Fallback MediaRecorder default:", e);
        mediaRecorder = new MediaRecorder(mediaStream); 
    }

    recordedChunks = []; 
    isCancelingRecord = false;
    mediaRecorder.ondataavailable = (e) => { 
        if (e.data && e.data.size > 0) recordedChunks.push(e.data); 
    };

    mediaRecorder.onstop = () => {
        if (recordingTimerInterval) { clearInterval(recordingTimerInterval); recordingTimerInterval = null; }
        if (mediaStream) { mediaStream.getTracks().forEach(track => track.stop()); mediaStream = null; }
        if (isCancelingRecord) { recordedChunks = []; resetRecordingUI(); return; }

        const actualMime = (mediaRecorder && mediaRecorder.mimeType) || activeAudioMimeType || 'audio/webm';
        const blob = new Blob(recordedChunks, { type: actualMime });
        recordedChunks = []; 
        resetRecordingUI();

        if (!blob || blob.size < 100) {
            appendAiMessage("⚠️ Nessun audio rilevato. Assicurati che il microfono sia funzionante e autorizzato nel browser, quindi riprova a parlare prima di inviare.", false);
            return;
        }

        const audioUrl = URL.createObjectURL(blob);
        const finalSec = Math.max(1, recordingDurationSec);
        const formattedDuration = formatTime(finalSec);

        appendVoiceMessage(audioUrl, finalSec, formattedDuration);
        sendAudioToGemini(blob, actualMime);
    };

    // Avvio registrazione continuo senza timeslice (risolve il blocco MP4 su Safari macOS e frammentazioni WebM)
    mediaRecorder.start();
    normalInputBar.classList.add('hidden');
    recordingBar.classList.remove('hidden');

    recordingDurationSec = 0; recordingStartTime = Date.now();
    recordingTimerEl.textContent = "0:00";
    recordingTimerInterval = setInterval(() => {
        recordingDurationSec = Math.floor((Date.now() - recordingStartTime) / 1000);
        recordingTimerEl.textContent = formatTime(recordingDurationSec);
    }, 250);
}

function cancelRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') { isCancelingRecord = true; mediaRecorder.stop(); } 
    else {
        if (mediaStream) { mediaStream.getTracks().forEach(track => track.stop()); mediaStream = null; }
        resetRecordingUI();
    }
}

function sendRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') { 
        isCancelingRecord = false; 
        try {
            if (mediaRecorder.state === 'recording') {
                mediaRecorder.requestData();
            }
        } catch (e) {
            console.warn("requestData non disponibile o fallito:", e);
        }
        mediaRecorder.stop(); 
    }
}

if (micBtn) micBtn.addEventListener('click', startRecording);
if (cancelRecordingBtn) cancelRecordingBtn.addEventListener('click', cancelRecording);
if (sendRecordingBtn) sendRecordingBtn.addEventListener('click', sendRecording);

if (chatInput && sendBtn) {
    chatInput.addEventListener('input', function() {
        this.style.height = 'auto'; this.style.height = (this.scrollHeight) + 'px';
        sendBtn.classList.toggle('opacity-50', this.value.trim() === '');
    });

    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendBtn.click(); }
    });

    sendBtn.addEventListener('click', () => {
        const text = chatInput.value.trim();
        if (!text) return;

        if (emptyState) emptyState.style.display = 'none';
        messagesContainer.insertAdjacentHTML('beforeend', `
            <div class="flex justify-end">
                <div class="max-w-[75%] px-5 py-3 rounded-2xl shadow-sm text-[15px] leading-relaxed chat-bubble-user">
                    ${escapeHtml(text)}
                </div>
            </div>
        `);
        chatInput.value = ''; chatInput.style.height = 'auto';
        sendBtn.classList.add('opacity-50');
        messagesContainer.scrollTop = messagesContainer.scrollHeight;

        sendTextToGemini(text);
    });
}

// ---- LOGICA CRONOLOGIA SESSIONI MULTIPLE ----

async function loadChatHistory() {
    if (!currentUser || currentUser.startsWith('guest_')) return;
    try {
        const res = await fetch(`${BACKEND_URL}/api/chat/history/${currentUser}`);
        if (!res.ok) return;
        const data = await res.json();
        allUserChats = data.chats || [];
        
        renderSidebarHistory();

        if (!currentInteractionId && allUserChats.length > 0) {
            currentInteractionId = allUserChats[0].id;
        }
        
        if (currentInteractionId) {
            renderCurrentChat();
        } else {
            messagesContainer.innerHTML = '';
            if (emptyState) emptyState.style.display = 'flex';
        }
    } catch (e) {
        console.error("Errore caricamento cronologia chat:", e);
    }
}

async function refreshSidebarOnly() {
    if (!currentUser || currentUser.startsWith('guest_')) return;
    try {
        const res = await fetch(`${BACKEND_URL}/api/chat/history/${currentUser}`);
        if (!res.ok) return;
        const data = await res.json();
        allUserChats = data.chats || [];
        renderSidebarHistory();
    } catch(e) {}
}

function renderSidebarHistory() {
    const sidebarHistoryList = document.getElementById('history-list');
    if (!sidebarHistoryList) return;
    sidebarHistoryList.innerHTML = '';

    allUserChats.forEach(chat => {
        const dateObj = chat.updatedAt ? new Date(chat.updatedAt) : new Date();
        const dateStr = dateObj.toLocaleString('it-IT', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
        });

        const btn = document.createElement('button');
        btn.className = `w-full text-center py-2.5 px-4 mb-3 rounded-full border shadow-sm transition-all font-medium text-sm ${chat.id === currentInteractionId ? 'bg-white text-slate-800 border-slate-300 ring-2 ring-orange-500/50' : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-white hover:text-slate-800'}`;
        btn.textContent = dateStr;
        btn.onclick = () => {
            currentInteractionId = chat.id;
            renderSidebarHistory();
            renderCurrentChat();
        };
        sidebarHistoryList.appendChild(btn);
    });
}

function renderCurrentChat() {
    const chat = allUserChats.find(c => c.id === currentInteractionId);
    messagesContainer.innerHTML = '';
    if (chat && chat.messages && chat.messages.length > 0) {
        if (emptyState) emptyState.style.display = 'none';
        chat.messages.forEach(msg => {
            if (msg.role === 'user') {
                const timeStr = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
                if (msg.isVoice) {
                    messagesContainer.insertAdjacentHTML('beforeend', `
                        <div class="flex justify-end">
                            <div class="max-w-[85%] sm:max-w-[70%] p-3.5 rounded-2xl shadow-sm chat-bubble-user flex flex-col gap-1">
                                <div class="flex items-center justify-between gap-3 text-xs text-orange-100 font-medium">
                                    <span class="flex items-center gap-1.5"><i class="fa-solid fa-microphone"></i> Messaggio Vocale</span>
                                    <span class="text-[11px] opacity-80">${timeStr}</span>
                                </div>
                                <p class="text-xs italic opacity-80">[Vocale inviato]</p>
                            </div>
                        </div>
                    `);
                } else {
                    messagesContainer.insertAdjacentHTML('beforeend', `
                        <div class="flex justify-end">
                            <div class="max-w-[75%] px-5 py-3 rounded-2xl shadow-sm text-[15px] leading-relaxed chat-bubble-user">
                                ${escapeHtml(msg.text)}
                            </div>
                        </div>
                    `);
                }
            } else {
                appendAiMessage(msg.text, false, msg.ticket, msg.available_jobs);
            }
        });
    } else {
        if (emptyState) emptyState.style.display = 'flex';
        messagesContainer.appendChild(emptyState);
    }
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

async function startNewChat() {
    document.querySelectorAll('.voice-audio-element').forEach(a => a.pause());
    cancelRecording();
    currentInteractionId = null; 
    
    messagesContainer.innerHTML = '';
    if (emptyState) {
        emptyState.style.display = 'flex';
        messagesContainer.appendChild(emptyState);
    }
    renderSidebarHistory(); 
}

async function clearAllHistory() {
    if (!confirm("Sei sicuro di voler eliminare tutta la cronologia chat?")) return;
    
    document.querySelectorAll('.voice-audio-element').forEach(a => a.pause());
    cancelRecording();
    currentInteractionId = null;

    if (currentUser && !currentUser.startsWith('guest_')) {
        try {
            await fetch(`${BACKEND_URL}/api/chat/history/${currentUser}`, { method: 'DELETE' });
        } catch (e) {}
    }
    
    allUserChats = [];
    renderSidebarHistory();

    messagesContainer.innerHTML = '';
    if (emptyState) {
        emptyState.style.display = 'flex';
        messagesContainer.appendChild(emptyState);
    }
}

if (newChatBtn) newChatBtn.addEventListener('click', startNewChat);
if (clearHistoryBtn) clearHistoryBtn.addEventListener('click', clearAllHistory);

async function startNewTicketFlow() {
    if (userTicketsModal) userTicketsModal.classList.add('hidden');
    if (prosModal) prosModal.classList.add('hidden');
    if (profileDropdown) profileDropdown.classList.add('hidden');

    await startNewChat(); 

    if (emptyState) emptyState.style.display = 'none';

    const welcomeTriageHtml = `
        <div class="flex justify-start animate-fade-in">
            <div class="max-w-[85%] sm:max-w-[75%] px-5 py-4 rounded-2xl shadow-sm chat-bubble-ai flex flex-col gap-3">
                <span class="flex items-center gap-2 text-orange-400 text-xs font-semibold uppercase tracking-wider">
                    <i class="fa-solid fa-toolbox"></i> Problem-Fix AI &bull; Nuovo Ticket di Assistenza
                </span>
                <div class="text-slate-100 text-sm leading-relaxed">
                    <p class="font-semibold text-white mb-1">Quale problema o emergenza domestica desideri risolvere?</p>
                    <p class="text-slate-300 text-xs leading-relaxed">
                        Descrivi il guasto a parole tue oppure invia un <strong>messaggio vocale</strong> con il microfono. Avvierò subito il triage tecnico, formulerò la diagnosi, indicherò i ricambi necessari ed abbineremo il professionista con reperibilità garantita entro 5 minuti.
                    </p>
                </div>
                <div class="pt-2 border-t border-slate-700/60 flex flex-wrap gap-2">
                    <button type="button" onclick="quickFillTicketIssue('Ho una perdita d\\'acqua improvvisa sotto il lavandino')" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 hover:text-sky-200 border border-slate-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5">
                        <i class="fa-solid fa-droplet text-sky-400"></i> Perdita d'Acqua
                    </button>
                    <button type="button" onclick="quickFillTicketIssue('La caldaia è andata in blocco con errore di pressione')" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 hover:text-amber-200 border border-slate-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5">
                        <i class="fa-solid fa-fire-flame-curved text-amber-400"></i> Caldaia / Riscaldamento
                    </button>
                    <button type="button" onclick="quickFillTicketIssue('È scattato il differenziale salvavita e sento odore di bruciato')" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-yellow-300 hover:text-yellow-200 border border-slate-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5">
                        <i class="fa-solid fa-bolt text-yellow-400"></i> Guasto Elettrico
                    </button>
                    <button type="button" onclick="quickFillTicketIssue('La serratura della porta blindata si è bloccata')" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 hover:text-emerald-200 border border-slate-700 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5">
                        <i class="fa-solid fa-key text-emerald-400"></i> Serratura / Fabbro
                    </button>
                </div>
            </div>
        </div>
    `;
    messagesContainer.insertAdjacentHTML('beforeend', welcomeTriageHtml);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;

    if (chatInput) {
        chatInput.placeholder = "Descrivi il guasto o invia una nota vocale...";
        chatInput.focus();
    }
}

// --- USER PROFILE PAGE & DASHBOARD LOGIC ---
const hoDashboard = document.getElementById('ho-dashboard');
const openHoDashboardBtn = document.getElementById('open-ho-dashboard-btn');
const closeHoDashboardBtn = document.getElementById('close-ho-dashboard-btn');
const profPageNewTicketBtn = document.getElementById('prof-page-new-ticket-btn');
const profPageEditBtn = document.getElementById('prof-page-edit-btn');

function openUserProfilePage() {
    if (profileDropdown) profileDropdown.classList.add('hidden');
    if (profileModal) profileModal.classList.add('hidden');
    if (userTicketsModal) userTicketsModal.classList.add('hidden');
    if (prosModal) prosModal.classList.add('hidden');
    const adminModal = document.getElementById('admin-modal');
    if (adminModal) adminModal.classList.add('hidden');

    if (appContainer) appContainer.classList.add('hidden');
    if (hoDashboard) {
        hoDashboard.classList.remove('hidden');
        setActiveProfTab('all');
        loadUserProfilePage();
    }
}
window.openUserProfilePage = openUserProfilePage;

if (openHoDashboardBtn) {
    openHoDashboardBtn.addEventListener('click', openUserProfilePage);
}

if (closeHoDashboardBtn) {
    closeHoDashboardBtn.addEventListener('click', () => {
        if (hoDashboard) hoDashboard.classList.add('hidden');
        if (appContainer) appContainer.classList.remove('hidden');
    });
}

if (profPageNewTicketBtn) {
    profPageNewTicketBtn.addEventListener('click', () => {
        if (hoDashboard) hoDashboard.classList.add('hidden');
        if (appContainer) appContainer.classList.remove('hidden');
        startNewTicketFlow();
    });
}

if (profPageEditBtn) {
    profPageEditBtn.addEventListener('click', openUserProfileModal);
}

// Tab Switching
const tabProfAll = document.getElementById('tab-prof-all');
const tabProfCurrent = document.getElementById('tab-prof-current');
const tabProfOld = document.getElementById('tab-prof-old');
const tabProfPros = document.getElementById('tab-prof-pros');
const secCurrent = document.getElementById('section-current-tickets');
const secOld = document.getElementById('section-old-tickets');
const secPros = document.getElementById('section-recent-pros');

function setActiveProfTab(tab) {
    const tabs = [
        { btn: tabProfAll, id: 'all' },
        { btn: tabProfCurrent, id: 'current' },
        { btn: tabProfOld, id: 'old' },
        { btn: tabProfPros, id: 'pros' }
    ];

    tabs.forEach(t => {
        if (!t.btn) return;
        if (t.id === tab) {
            t.btn.className = "px-4 py-2 rounded-xl text-xs font-bold transition-all bg-orange-600 text-white shadow-sm flex items-center gap-2";
        } else {
            t.btn.className = "px-4 py-2 rounded-xl text-xs font-semibold transition-all bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 flex items-center gap-2";
        }
    });

    if (tab === 'all') {
        if (secCurrent) secCurrent.classList.remove('hidden');
        if (secOld) secOld.classList.remove('hidden');
        if (secPros) secPros.classList.remove('hidden');
    } else if (tab === 'current') {
        if (secCurrent) secCurrent.classList.remove('hidden');
        if (secOld) secOld.classList.add('hidden');
        if (secPros) secPros.classList.add('hidden');
    } else if (tab === 'old') {
        if (secCurrent) secCurrent.classList.add('hidden');
        if (secOld) secOld.classList.remove('hidden');
        if (secPros) secPros.classList.add('hidden');
    } else if (tab === 'pros') {
        if (secCurrent) secCurrent.classList.add('hidden');
        if (secOld) secOld.classList.add('hidden');
        if (secPros) secPros.classList.remove('hidden');
    }
}

if (tabProfAll) tabProfAll.addEventListener('click', () => setActiveProfTab('all'));
if (tabProfCurrent) tabProfCurrent.addEventListener('click', () => setActiveProfTab('current'));
if (tabProfOld) tabProfOld.addEventListener('click', () => setActiveProfTab('old'));
if (tabProfPros) tabProfPros.addEventListener('click', () => setActiveProfTab('pros'));

function getServiceCategoryIcon(cat) {
    const s = (cat || '').toLowerCase();
    if (s.includes('idraul') || s.includes('plumb')) return 'fa-solid fa-faucet-drip text-blue-400';
    if (s.includes('elettr') || s.includes('elect')) return 'fa-solid fa-bolt text-yellow-400';
    if (s.includes('giardin') || s.includes('garden')) return 'fa-solid fa-leaf text-emerald-400';
    if (s.includes('mura') || s.includes('mason') || s.includes('ediliz')) return 'fa-solid fa-trowel-bricks text-amber-500';
    if (s.includes('tv') || s.includes('anten')) return 'fa-solid fa-tv text-purple-400';
    if (s.includes('carpenter') || s.includes('fabbro') || s.includes('serram')) return 'fa-solid fa-hammer text-orange-400';
    if (s.includes('paint') || s.includes('imbianch') || s.includes('tinteg')) return 'fa-solid fa-paint-roller text-pink-400';
    if (s.includes('clima')) return 'fa-solid fa-snowflake text-cyan-400';
    if (s.includes('riscald')) return 'fa-solid fa-fire-flame-curved text-red-400';
    return 'fa-solid fa-wrench text-orange-400';
}

window.startTicketWithPro = function(proId, serviceType, proName) {
    if (hoDashboard) hoDashboard.classList.add('hidden');
    if (appContainer) appContainer.classList.remove('hidden');
    
    const cat = serviceType || 'Manutenzione';
    const text = `Ciao Problem-Fix AI, vorrei richiedere un intervento di ${cat} con il professionista ${proName || 'assegnato'}.`;
    if (window.quickFillTicketIssue) {
        window.quickFillTicketIssue(text);
    }
};

async function loadUserProfilePage() {
    if (!currentUser) return;
    
    try {
        const res = await fetch(`${BACKEND_URL}/api/user-profile-summary/${currentUser}`);
        if (!res.ok) throw new Error("Errore durante il caricamento del riepilogo profilo.");
        const data = await res.json();
        
        const u = data.user || {};
        const currentTickets = data.currentTickets || [];
        const oldTickets = data.oldTickets || [];
        const recentPros = data.recentProfessionals || [];
        const stats = data.stats || {};
        
        // 1. Popola Hero Profilo
        const avatarEl = document.getElementById('prof-page-avatar');
        const nameEl = document.getElementById('prof-page-fullname');
        const tagEl = document.getElementById('prof-page-username-tag');
        const rolePill = document.getElementById('prof-page-role-pill');
        const addrEl = document.getElementById('prof-page-address-text');
        const phoneEl = document.getElementById('prof-page-phone-text');
        const zoneEl = document.getElementById('prof-page-zone-text');
        
        const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username || 'Cliente';
        const initials = ((u.firstName ? u.firstName[0] : '') + (u.lastName ? u.lastName[0] : '')).toUpperCase() || (u.username ? u.username.slice(0, 2).toUpperCase() : 'CU');
        
        if (avatarEl) avatarEl.textContent = initials;
        if (nameEl) nameEl.textContent = fullName;
        if (tagEl) tagEl.textContent = `@${u.username || 'utente'}`;
        if (rolePill) rolePill.textContent = u.accountType === 'professional' ? 'Professionista' : 'Cliente Residenziale';
        if (addrEl) addrEl.textContent = u.address || 'Milano Centro';
        if (phoneEl) phoneEl.textContent = u.phoneNumber || '+39 02 8912345';
        if (zoneEl) zoneEl.textContent = `Area Pilota: ${u.zone || 'Milano Centro'}`;
        
        // 2. Popola KPI Cards
        const kpiCurrent = document.getElementById('stat-kpi-current-tickets');
        const kpiOld = document.getElementById('stat-kpi-old-tickets');
        const kpiPros = document.getElementById('stat-kpi-recent-pros');
        const kpiRating = document.getElementById('stat-kpi-avg-rating');
        
        if (kpiCurrent) kpiCurrent.textContent = currentTickets.length;
        if (kpiOld) kpiOld.textContent = oldTickets.length;
        if (kpiPros) kpiPros.textContent = recentPros.length;
        if (kpiRating) {
            const avgGiven = stats.avgRatingGiven ?? 5.0;
            const avgApp = stats.avgAppServiceRating ?? 5.0;
            kpiRating.textContent = `${avgGiven.toFixed(1)} ★`;
            kpiRating.title = `Interventi Tecnici: ${avgGiven.toFixed(1)} ★ | Servizio App: ${avgApp.toFixed(1)} ★`;
        }

        const rateAppBtn = document.getElementById('prof-page-rate-app-btn');
        if (rateAppBtn) rateAppBtn.classList.toggle('hidden', currentAccountType !== 'homeowner');
        const appFeedbackBanner = document.getElementById('prof-app-feedback-banner');
        if (appFeedbackBanner) appFeedbackBanner.classList.toggle('hidden', currentAccountType !== 'homeowner');
        
        // Tab & section badges
        const badgeCurrent = document.getElementById('tab-badge-current');
        const badgeOld = document.getElementById('tab-badge-old');
        const badgePros = document.getElementById('tab-badge-pros');
        const countCurrent = document.getElementById('prof-current-count-badge');
        const countOld = document.getElementById('prof-old-count-badge');
        const countPros = document.getElementById('prof-pros-count-badge');
        
        if (badgeCurrent) badgeCurrent.textContent = currentTickets.length;
        if (badgeOld) badgeOld.textContent = oldTickets.length;
        if (badgePros) badgePros.textContent = recentPros.length;
        if (countCurrent) countCurrent.textContent = `${currentTickets.length} Attivi`;
        if (countOld) countOld.textContent = `${oldTickets.length} Conclusi`;
        if (countPros) countPros.textContent = `${recentPros.length} Tecnici`;
        
        // 3. Render Sezione 1: Ticket Attuali
        const currentContainer = document.getElementById('prof-current-tickets-list');
        if (currentContainer) {
            if (currentTickets.length === 0) {
                currentContainer.innerHTML = `
                    <div class="col-span-full bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center">
                        <div class="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center mx-auto mb-3 text-xl border border-amber-500/20">
                            <i class="fa-solid fa-clipboard-check"></i>
                        </div>
                        <h4 class="text-base font-semibold text-white">Nessun ticket attivo al momento</h4>
                        <p class="text-xs text-slate-400 mt-1 max-w-md mx-auto">Tutti i tuoi interventi risultano completati. Descrivi un nuovo problema nella chat per ricevere una diagnosi AI immediata e aprire un ordine di lavoro.</p>
                        <button onclick="document.getElementById('prof-page-new-ticket-btn').click()" class="mt-4 px-4 py-2 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-xl text-xs font-bold shadow hover:from-orange-500 hover:to-amber-500 transition-all inline-flex items-center gap-2">
                            <i class="fa-solid fa-plus-circle"></i> Apri Nuovo Ticket con AI
                        </button>
                    </div>
                `;
            } else {
                currentContainer.innerHTML = currentTickets.map(t => {
                    const dateStr = t.createdAt ? new Date(t.createdAt).toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
                    const iconClass = getServiceCategoryIcon(t.category);
                    
                    let urgBadge = '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">Urgente 24h</span>';
                    const urg = (t.urgency || '').toLowerCase();
                    if (urg.includes('emergenza') || urg.includes('2h')) {
                        urgBadge = '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/30">Emergenza &lt;2h</span>';
                    } else if (urg.includes('programmabile')) {
                        urgBadge = '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">Programmabile</span>';
                    }
                    
                    let statusBadge = '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">In Attesa</span>';
                    const st = (t.status || '').toLowerCase();
                    if (st === 'confirmed') statusBadge = '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Confermato</span>';
                    else if (st === 'in_progress') statusBadge = '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">In Corso</span>';
                    
                    const shortId = t.id ? t.id.slice(0, 8) : 'TICK';
                    
                    const proBox = t.professionalId ? `
                        <div class="bg-slate-900/90 rounded-xl p-3 border border-slate-800/90 flex items-center justify-between mb-3.5">
                            <div class="flex items-center gap-3">
                                <div class="w-8 h-8 rounded-lg bg-orange-500/10 text-orange-400 flex items-center justify-center text-xs font-bold border border-orange-500/20">
                                    <i class="fa-solid fa-user-tie"></i>
                                </div>
                                <div>
                                    <span class="text-xs font-semibold text-white block">${escapeHtml(t.professionalName)}</span>
                                    ${t.professionalPhone ? `<a href="tel:${escapeHtml(t.professionalPhone)}" class="text-[11px] text-orange-400 font-mono hover:underline flex items-center gap-1 mt-0.5"><i class="fa-solid fa-phone text-[9px]"></i> ${escapeHtml(t.professionalPhone)}</a>` : ''}
                                </div>
                            </div>
                            ${t.professionalPhone ? `<a href="tel:${escapeHtml(t.professionalPhone)}" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 border border-slate-700"><i class="fa-solid fa-phone text-emerald-400 text-xs"></i> Chiama</a>` : ''}
                        </div>
                    ` : `
                        <div class="bg-amber-500/5 rounded-xl p-3 border border-amber-500/20 flex items-center justify-between mb-3.5">
                            <span class="text-xs text-amber-300 font-medium flex items-center gap-1.5"><i class="fa-solid fa-clock"></i> In attesa di assegnazione tecnico</span>
                            <button type="button" onclick="openProsWithCategory('${escapeHtml(t.category)}')" class="px-3 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-xs font-semibold transition-all shadow flex items-center gap-1">
                                <i class="fa-solid fa-user-plus text-[10px]"></i> Assegna
                            </button>
                        </div>
                    `;

                    const scheduleBox = (t.scheduledDate && t.scheduledSlot) ? `
                        <div class="bg-sky-500/10 border border-sky-500/30 rounded-xl p-3 mb-3 flex items-center justify-between">
                            <div class="flex items-center gap-2.5">
                                <span class="w-7 h-7 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center text-xs">
                                    <i class="fa-solid fa-calendar-check"></i>
                                </span>
                                <div>
                                    <span class="text-xs font-bold text-white block">Appuntamento Confermato</span>
                                    <span class="text-[11px] text-sky-300 font-medium">📅 ${t.scheduledDate} &bull; Fascia: ${t.scheduledSlot}</span>
                                </div>
                            </div>
                            ${t.professionalId ? `<button type="button" onclick="openBookingModal('${t.professionalId}', '${escapeHtml(t.professionalName || 'Professionista')}', '${escapeHtml(t.category || '')}')" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded-lg text-[11px] font-semibold transition-all border border-slate-700 flex items-center gap-1"><i class="fa-solid fa-clock-rotate-left mr-1"></i> Modifica</button>` : ''}
                        </div>
                    ` : '';

                    return `
                        <div class="bg-slate-900/90 border border-slate-800 hover:border-slate-700/80 rounded-2xl p-5 shadow-lg flex flex-col justify-between transition-all">
                            <div>
                                <div class="flex items-start justify-between gap-3 mb-3 border-b border-slate-800 pb-3">
                                    <div class="flex items-center gap-2.5">
                                        <span class="w-8 h-8 rounded-xl bg-slate-800 flex items-center justify-center text-sm border border-slate-700/60">
                                            <i class="${iconClass}"></i>
                                        </span>
                                        <div>
                                            <div class="flex items-center gap-2">
                                                <span class="font-bold text-white text-sm">${escapeHtml(t.category)}</span>
                                                <span class="text-[10px] font-mono text-orange-400 font-semibold">#${shortId}</span>
                                            </div>
                                            <span class="text-[11px] text-slate-400"><i class="fa-regular fa-clock mr-1"></i> Richiesto il ${dateStr}</span>
                                        </div>
                                    </div>
                                    <div class="flex flex-col items-end gap-1">
                                        ${urgBadge}
                                        ${statusBadge}
                                    </div>
                                </div>
                                
                                <div class="bg-slate-950/70 p-3.5 rounded-xl border border-slate-800/80 mb-3">
                                    <span class="text-[10px] uppercase font-bold tracking-wider text-orange-400 block mb-1">Diagnosi preliminare qualificata AI:</span>
                                    <p class="text-xs text-slate-200 line-clamp-3 leading-relaxed" title="${escapeHtml(t.diagnosis)}">${escapeHtml(t.diagnosis || 'Nessuna diagnosi disponibile.')}</p>
                                </div>
                                
                                ${t.suggestedParts ? `
                                    <div class="text-[11px] text-amber-300/90 font-mono mb-2 flex items-center gap-1.5 bg-amber-500/5 px-2.5 py-1.5 rounded-lg border border-amber-500/20">
                                        <i class="fa-solid fa-wrench text-amber-400"></i>
                                        <span class="truncate" title="${escapeHtml(t.suggestedParts)}">Ricambi previsti: ${escapeHtml(t.suggestedParts)}</span>
                                    </div>
                                ` : ''}
                                
                                ${scheduleBox}
                                ${proBox}
                            </div>
                            
                            <div class="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                                ${currentAccountType === 'homeowner' ? `
                                    <button type="button" onclick="openRatingModal('${escapeHtml(t.professionalId || '')}', '${escapeHtml(t.professionalName || 'Professionista')}', '${escapeHtml(t.id || '')}')" class="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95">
                                        <i class="fa-solid fa-circle-check"></i> Segna Completato &amp; Valuta
                                    </button>
                                ` : ''}
                                <button type="button" onclick="openProsWithCategory('${escapeHtml(t.category)}')" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1">
                                    <i class="fa-solid fa-user-gear text-xs"></i> Gestisci
                                </button>
                            </div>
                        </div>
                    `;
                }).join('');
            }
        }
        
        // 4. Render Sezione 2: Ticket Vecchi & Storico
        const oldContainer = document.getElementById('prof-old-tickets-list');
        if (oldContainer) {
            if (oldTickets.length === 0) {
                oldContainer.innerHTML = `
                    <div class="col-span-full bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center">
                        <div class="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto mb-3 text-xl border border-emerald-500/20">
                            <i class="fa-solid fa-clock-rotate-left"></i>
                        </div>
                        <h4 class="text-base font-semibold text-white">Nessun ticket storico archiviato</h4>
                        <p class="text-xs text-slate-400 mt-1 max-w-md mx-auto">Qui troverai l'elenco degli interventi conclusi, le ricevute tecniche e i punteggi assegnati nel Dynamic Reputation System.</p>
                    </div>
                `;
            } else {
                oldContainer.innerHTML = oldTickets.map(t => {
                    const dateStr = t.createdAt ? new Date(t.createdAt).toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric' }) : '-';
                    const iconClass = getServiceCategoryIcon(t.category);
                    const shortId = t.id ? t.id.slice(0, 8) : 'OLD';
                    
                    const hasRating = t.reliabilityScore || t.rating;
                    const ratingBlock = hasRating ? `
                        <div class="bg-gradient-to-r from-orange-950/30 via-slate-900 to-purple-950/20 border border-orange-500/30 rounded-xl p-3 mb-3">
                            <div class="flex items-center justify-between mb-1.5">
                                <span class="text-[11px] font-semibold text-orange-400 uppercase tracking-wider flex items-center gap-1.5">
                                    <i class="fa-solid fa-award"></i> Valutazione Intervento &amp; App
                                </span>
                                <span class="px-2 py-0.5 rounded bg-orange-500/20 text-orange-400 text-xs font-mono font-bold">${(t.reliabilityScore || t.rating).toFixed(1)} ★</span>
                            </div>
                            <div class="grid grid-cols-3 gap-1.5 text-xs font-mono bg-slate-950/70 p-2 rounded-lg border border-slate-800">
                                <div>
                                    <span class="text-[10px] text-slate-400 block font-sans">Qualità</span>
                                    <strong class="text-orange-300">${t.qualityRating || 5}/5 ★</strong>
                                </div>
                                <div>
                                    <span class="text-[10px] text-slate-400 block font-sans">Puntualità</span>
                                    <strong class="text-orange-300">${t.punctualityRating || 5}/5 ★</strong>
                                </div>
                                <div>
                                    <span class="text-[10px] text-purple-300 block font-sans">Servizio App</span>
                                    <strong class="text-purple-300">${t.appServiceRating || 5}/5 ★</strong>
                                </div>
                            </div>
                            ${t.description ? `<p class="text-xs text-slate-300 italic mt-2 pt-2 border-t border-slate-800">"${escapeHtml(t.description)}"</p>` : ''}
                        </div>
                    ` : `
                        <div class="bg-slate-950/60 rounded-xl p-3 border border-slate-800 flex items-center justify-between mb-3">
                            <span class="text-xs text-slate-400"><i class="fa-regular fa-star text-amber-400 mr-1"></i> Intervento completato</span>
                            ${currentAccountType === 'homeowner' ? `
                                <button type="button" onclick="openRatingModal('${escapeHtml(t.professionalId || '')}', '${escapeHtml(t.professionalName || 'Professionista')}', '${escapeHtml(t.id || '')}')" class="px-3 py-1 bg-orange-600/80 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1">
                                    <i class="fa-solid fa-star text-amber-300 text-xs"></i> Valuta Intervento &amp; App
                                </button>
                            ` : `
                                <span class="text-xs text-slate-500 italic">In attesa recensione cliente</span>
                            `}
                        </div>
                    `;

                    return `
                        <div class="bg-slate-900/90 border border-slate-800 hover:border-slate-700/80 rounded-2xl p-5 shadow-lg flex flex-col justify-between transition-all">
                            <div>
                                <div class="flex items-start justify-between gap-3 mb-3 border-b border-slate-800 pb-3">
                                    <div class="flex items-center gap-2.5">
                                        <span class="w-8 h-8 rounded-xl bg-slate-800 flex items-center justify-center text-sm border border-slate-700/60">
                                            <i class="${iconClass}"></i>
                                        </span>
                                        <div>
                                            <div class="flex items-center gap-2">
                                                <span class="font-bold text-white text-sm">${escapeHtml(t.category)}</span>
                                                <span class="text-[10px] font-mono text-slate-500">#${shortId}</span>
                                            </div>
                                            <span class="text-[11px] text-slate-400"><i class="fa-regular fa-calendar-check mr-1"></i> Completato il ${dateStr}</span>
                                        </div>
                                    </div>
                                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                                        <i class="fa-solid fa-circle-check"></i> Risolto
                                    </span>
                                </div>
                                
                                <p class="text-xs text-slate-300 mb-3 leading-relaxed">${escapeHtml(t.diagnosis || t.description || 'Intervento tecnico andato a buon fine.')}</p>
                                
                                <div class="text-xs text-slate-400 mb-3 flex items-center gap-2">
                                    <i class="fa-solid fa-user-check text-emerald-400"></i>
                                    <span>Eseguito da: <strong class="text-white">${escapeHtml(t.professionalName || 'Professionista Affiliato')}</strong></span>
                                </div>
                                
                                ${ratingBlock}
                            </div>
                            
                            <div class="pt-3 border-t border-slate-800">
                                <button type="button" onclick="startTicketWithPro('${escapeHtml(t.professionalId || '')}', '${escapeHtml(t.category || '')}', '${escapeHtml(t.professionalName || '')}')" class="w-full py-2 bg-slate-800 hover:bg-slate-700 text-orange-400 hover:text-orange-300 border border-slate-700 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-2">
                                    <i class="fa-solid fa-redo text-xs"></i> Richiedi Nuovo Intervento con questo Tecnico
                                </button>
                            </div>
                        </div>
                    `;
                }).join('');
            }
        }
        
        // 5. Render Sezione 3: Professionisti Recenti
        const prosContainer = document.getElementById('prof-recent-pros-list');
        if (prosContainer) {
            if (recentPros.length === 0) {
                prosContainer.innerHTML = `
                    <div class="col-span-full bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center">
                        <div class="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-400 flex items-center justify-center mx-auto mb-3 text-xl border border-sky-500/20">
                            <i class="fa-solid fa-users"></i>
                        </div>
                        <h4 class="text-base font-semibold text-white">Nessun professionista recente registrato</h4>
                        <p class="text-xs text-slate-400 mt-1 max-w-md mx-auto">Non appena un tecnico accetterà o completerà un intervento per te, apparirà in questa sezione per contattarlo rapidamente.</p>
                    </div>
                `;
            } else {
                prosContainer.innerHTML = recentPros.map(p => {
                    const iconClass = getServiceCategoryIcon(p.serviceType);
                    const lastText = p.lastInteraction ? `Ultimo lavoro: ${new Date(p.lastInteraction).toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric' })}` : `Consigliato nell'Area Pilota`;
                    
                    return `
                        <div class="bg-slate-900/90 border border-slate-800 hover:border-slate-700/80 rounded-2xl p-5 shadow-lg flex flex-col justify-between transition-all">
                            <div>
                                <div class="flex items-start justify-between gap-2 mb-3.5">
                                    <div class="flex items-center gap-3">
                                        <div class="w-11 h-11 rounded-2xl bg-gradient-to-tr from-slate-800 to-slate-700 border border-slate-700 flex items-center justify-center text-lg shadow">
                                            <i class="${iconClass}"></i>
                                        </div>
                                        <div>
                                            <h4 class="text-sm font-bold text-white leading-tight line-clamp-1">${escapeHtml(p.companyName)}</h4>
                                            <span class="text-[11px] text-orange-400 font-semibold uppercase tracking-wider block mt-0.5">${escapeHtml(p.serviceType)}</span>
                                        </div>
                                    </div>
                                    <span class="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30 flex items-center gap-1 flex-shrink-0">
                                        <i class="fa-solid fa-star text-amber-400 text-[10px]"></i> ${(p.reliabilityScore || 5.0).toFixed(2)}
                                    </span>
                                </div>
                                
                                <div class="space-y-1.5 text-xs text-slate-300 mb-4 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                                    <div class="flex items-center gap-2">
                                        <i class="fa-solid fa-location-dot text-slate-500 w-3.5 text-center"></i>
                                        <span class="truncate">${escapeHtml(p.address || p.zone || 'Milano Centro')}</span>
                                    </div>
                                    <div class="flex items-center gap-2">
                                        <i class="fa-solid fa-phone text-slate-500 w-3.5 text-center"></i>
                                        <a href="tel:${escapeHtml(p.phoneNumber)}" class="text-orange-400 font-mono hover:underline truncate">${escapeHtml(p.phoneNumber || 'N/D')}</a>
                                    </div>
                                    <div class="flex items-center gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
                                        <i class="fa-solid fa-calendar-check text-emerald-400 w-3.5 text-center"></i>
                                        <span class="truncate">${lastText}</span>
                                    </div>
                                </div>
                            </div>
                            
                            <div class="flex items-center gap-2 pt-2 border-t border-slate-800">
                                <button type="button" onclick="startTicketWithPro('${escapeHtml(p.id)}', '${escapeHtml(p.serviceType)}', '${escapeHtml(p.companyName)}')" class="flex-1 py-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-xs rounded-xl shadow transition-all flex items-center justify-center gap-1.5 active:scale-95">
                                    <i class="fa-solid fa-plus-circle text-xs"></i> Nuovo Ticket
                                </button>
                                ${currentAccountType === 'homeowner' ? `
                                    <button type="button" onclick="openRatingModal('${escapeHtml(p.id)}', '${escapeHtml(p.companyName)}')" class="px-3 py-2 bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1 active:scale-95" title="Valuta intervento e servizio app">
                                        <i class="fa-solid fa-star text-amber-400 text-xs"></i> Valuta
                                    </button>
                                ` : ''}
                                ${p.phoneNumber ? `
                                    <a href="tel:${escapeHtml(p.phoneNumber)}" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold border border-slate-700 transition-colors flex items-center justify-center gap-1">
                                        <i class="fa-solid fa-phone text-emerald-400 text-xs"></i>
                                    </a>
                                ` : ''}
                            </div>
                        </div>
                    `;
                }).join('');
            }
        }
        
    } catch (err) {
        console.error("Errore caricamento pagina profilo:", err);
    }
}
window.loadUserProfilePage = loadUserProfilePage;
const loadHoDashboardData = loadUserProfilePage;

window.quickFillTicketIssue = function(text) {
    if (chatInput) {
        chatInput.value = text;
        chatInput.style.height = 'auto'; chatInput.style.height = (chatInput.scrollHeight) + 'px';
        if (sendBtn) sendBtn.classList.remove('opacity-50');
        chatInput.focus();
    }
};

const newTicketBtn = document.getElementById('new-ticket-btn');
const modalNewTicketBtn = document.getElementById('modal-new-ticket-btn');

if (newTicketBtn) newTicketBtn.addEventListener('click', startNewTicketFlow);
if (modalNewTicketBtn) modalNewTicketBtn.addEventListener('click', startNewTicketFlow);

// ==========================================
// GESTIONE AGENDA, ORARI & PRENOTAZIONI
// ==========================================

let currentAgendaDate = new Date().toISOString().split('T')[0];
let selectedBookingSlot = null;
let selectedSchedSlot = null;

function formatDateForInput(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDateDisplay(dateStr) {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
}

async function loadProAgenda(targetDate) {
    if (!currentUser) return;
    const agendaContainer = document.getElementById('pro-agenda-slots-container');
    const dateInput = document.getElementById('pro-agenda-date');
    if (!agendaContainer) return;

    if (targetDate) {
        currentAgendaDate = targetDate;
    } else if (dateInput && dateInput.value) {
        currentAgendaDate = dateInput.value;
    } else {
        currentAgendaDate = formatDateForInput(new Date());
    }

    if (dateInput) dateInput.value = currentAgendaDate;

    try {
        const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/schedule?date=${currentAgendaDate}`);
        if (!res.ok) throw new Error("Errore recupero agenda");
        const data = await res.json();

        const dayNameEl = document.getElementById('agenda-day-name');
        if (dayNameEl) {
            dayNameEl.textContent = `${data.dayName || ''} ${formatDateDisplay(currentAgendaDate)}`;
        }

        const workBadge = document.getElementById('agenda-working-day-badge');
        if (workBadge) {
            if (data.isWorkingDay) {
                workBadge.className = "px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30";
                workBadge.textContent = "Lavorativo";
            } else {
                workBadge.className = "px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30";
                workBadge.textContent = "Giorno di Riposo";
            }
        }

        const st = data.stats || {};
        const totEl = document.getElementById('agenda-total-slots');
        const freeEl = document.getElementById('agenda-free-slots');
        const bookedEl = document.getElementById('agenda-booked-slots');
        const busyEl = document.getElementById('agenda-busy-slots');

        if (totEl) totEl.textContent = st.total || 0;
        if (freeEl) freeEl.textContent = st.available || 0;
        if (bookedEl) bookedEl.textContent = st.booked || 0;
        if (busyEl) busyEl.textContent = st.busy || 0;

        agendaContainer.innerHTML = '';
        const slots = data.slots || [];

        if (slots.length === 0) {
            agendaContainer.innerHTML = `
                <div class="col-span-full bg-slate-950/60 p-6 rounded-xl border border-slate-800 text-center text-slate-500 text-xs">
                    Nessuna fascia oraria configurata per questo giorno.
                </div>
            `;
            return;
        }

        slots.forEach(s => {
            const card = document.createElement('div');
            if (s.status === 'available') {
                card.className = "bg-slate-950/80 border border-emerald-500/30 rounded-xl p-4 flex flex-col justify-between transition-all hover:border-emerald-500/60 shadow";
                card.innerHTML = `
                    <div>
                        <div class="flex items-start justify-between gap-2 mb-2">
                            <div class="flex items-center gap-2">
                                <span class="w-3 h-3 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"></span>
                                <span class="text-sm font-bold font-mono text-white">${escapeHtml(s.slot)}</span>
                            </div>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Libero</span>
                        </div>
                        <p class="text-xs text-slate-400 mb-3">Fascia disponibile per nuove prenotazioni o interventi urgenti.</p>
                    </div>
                    <div class="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                        <button type="button" onclick="toggleProSlot('${escapeHtml(s.slot)}', '${currentAgendaDate}', 'busy')" class="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg text-xs font-semibold border border-slate-700 transition-all flex items-center justify-center gap-1.5">
                            <i class="fa-solid fa-lock text-[10px]"></i> Blocca Slot
                        </button>
                        <button type="button" onclick="openScheduleTicketModalFromSlot('${currentAgendaDate}', '${escapeHtml(s.slot)}')" class="flex-1 py-1.5 bg-orange-600/20 hover:bg-orange-600/30 text-orange-400 hover:text-orange-300 rounded-lg text-xs font-semibold border border-orange-500/30 transition-all flex items-center justify-center gap-1.5">
                            <i class="fa-solid fa-calendar-plus text-[10px]"></i> Pianifica Ticket
                        </button>
                    </div>
                `;
            } else if (s.status === 'busy') {
                card.className = "bg-slate-950/80 border border-amber-500/30 rounded-xl p-4 flex flex-col justify-between transition-all hover:border-amber-500/60 shadow";
                card.innerHTML = `
                    <div>
                        <div class="flex items-start justify-between gap-2 mb-2">
                            <div class="flex items-center gap-2">
                                <span class="w-3 h-3 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]"></span>
                                <span class="text-sm font-bold font-mono text-white">${escapeHtml(s.slot)}</span>
                            </div>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">Occupato / Pausa</span>
                        </div>
                        <p class="text-xs text-amber-200/90 font-mono mb-3 bg-amber-950/20 p-2 rounded-lg border border-amber-500/20">
                            <i class="fa-solid fa-info-circle mr-1 text-amber-400"></i> ${escapeHtml(s.notes || 'Impegnato / Bloccato')}
                        </p>
                    </div>
                    <div class="pt-2 border-t border-slate-800/80 flex justify-end">
                        <button type="button" onclick="toggleProSlot('${escapeHtml(s.slot)}', '${currentAgendaDate}', 'available')" class="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 rounded-lg text-xs font-semibold border border-slate-700 transition-all flex items-center justify-center gap-1.5">
                            <i class="fa-solid fa-lock-open text-[10px]"></i> Rendi Libero / Sblocca
                        </button>
                    </div>
                `;
            } else if (s.status === 'booked') {
                card.className = "bg-slate-950/80 border border-sky-500/30 rounded-xl p-4 flex flex-col justify-between transition-all hover:border-sky-500/60 shadow";
                const clientPhoneHtml = s.clientPhone ? `<p class="text-slate-400 font-mono text-[11px]"><i class="fa-solid fa-phone text-slate-500 mr-1.5"></i> ${escapeHtml(s.clientPhone)}</p>` : '';
                const clientAddrHtml = s.clientAddress ? `<p class="text-slate-400 text-[11px] truncate"><i class="fa-solid fa-location-dot text-slate-500 mr-1.5"></i> ${escapeHtml(s.clientAddress)}</p>` : '';
                const diagText = s.diagnosis || s.notes || 'Intervento programmato';
                const catBadge = s.category ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-orange-600/20 text-orange-400 border border-orange-500/30 mr-1.5">${escapeHtml(s.category)}</span>` : '';
                const shortTid = s.ticketId ? s.ticketId.slice(0, 8) : 'TICK';

                card.innerHTML = `
                    <div>
                        <div class="flex items-start justify-between gap-2 mb-2">
                            <div class="flex items-center gap-2">
                                <span class="w-3 h-3 rounded-full bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.6)]"></span>
                                <span class="text-sm font-bold font-mono text-white">${escapeHtml(s.slot)}</span>
                            </div>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-400 border border-sky-500/30">Prenotato</span>
                        </div>
                        <div class="space-y-1 text-xs text-slate-300 mb-3 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800">
                            <p class="font-semibold text-white text-xs flex items-center gap-1.5">
                                <i class="fa-solid fa-user text-orange-400"></i> ${escapeHtml(s.clientName || 'Cliente')}
                            </p>
                            ${clientPhoneHtml}
                            ${clientAddrHtml}
                            <p class="text-[11px] text-slate-300 font-sans mt-1 line-clamp-2">
                                ${catBadge}${escapeHtml(diagText)}
                            </p>
                        </div>
                    </div>
                    <div class="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                        <span class="text-[10px] font-mono text-slate-500">Ticket #${shortTid}</span>
                        ${s.ticketId ? `
                            <button type="button" onclick="openScheduleTicketModal('${s.ticketId}', '${escapeHtml(s.clientName || 'Cliente')}', '${escapeHtml(diagText)}', '${currentAgendaDate}', '${escapeHtml(s.slot)}')" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-400 rounded-lg text-[11px] font-semibold transition-all border border-slate-700 flex items-center gap-1 shadow">
                                <i class="fa-solid fa-calendar-days text-[10px]"></i> Riprogramma
                            </button>
                        ` : ''}
                    </div>
                `;
            }
            agendaContainer.appendChild(card);
        });
    } catch (err) {
        console.error("Errore caricamento agenda pro:", err);
    }
}
window.loadProAgenda = loadProAgenda;

window.toggleProSlot = async function(slot, date, newStatus) {
    let notes = '';
    if (newStatus === 'busy') {
        const inputNotes = prompt(`Motivo del blocco orario (${slot}):\n(Es: Pausa pranzo, Manutenzione attrezzatura, Impegno personale)`, "Pausa / Non disponibile");
        if (inputNotes === null) return;
        notes = inputNotes.trim() || "Pausa / Non disponibile";
    }

    try {
        const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/schedule/toggle-slot`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                date: date,
                timeSlot: slot,
                status: newStatus,
                notes: notes
            })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Errore aggiornamento slot");
        await loadProAgenda(date);
    } catch (err) {
        alert("Errore gestione slot: " + err.message);
    }
};

const proAgendaDateInput = document.getElementById('pro-agenda-date');
const agendaPrevDayBtn = document.getElementById('agenda-prev-day-btn');
const agendaNextDayBtn = document.getElementById('agenda-next-day-btn');
const agendaTodayBtn = document.getElementById('agenda-today-btn');
const refreshAgendaBtn = document.getElementById('refresh-agenda-btn');

if (proAgendaDateInput) {
    proAgendaDateInput.addEventListener('change', () => {
        loadProAgenda(proAgendaDateInput.value);
    });
}

if (agendaPrevDayBtn) {
    agendaPrevDayBtn.addEventListener('click', () => {
        const cur = new Date(currentAgendaDate || new Date());
        cur.setDate(cur.getDate() - 1);
        const nextD = formatDateForInput(cur);
        loadProAgenda(nextD);
    });
}

if (agendaNextDayBtn) {
    agendaNextDayBtn.addEventListener('click', () => {
        const cur = new Date(currentAgendaDate || new Date());
        cur.setDate(cur.getDate() + 1);
        const nextD = formatDateForInput(cur);
        loadProAgenda(nextD);
    });
}

if (agendaTodayBtn) {
    agendaTodayBtn.addEventListener('click', () => {
        loadProAgenda(formatDateForInput(new Date()));
    });
}

if (refreshAgendaBtn) {
    refreshAgendaBtn.addEventListener('click', () => {
        loadProAgenda(currentAgendaDate);
    });
}

// Modal Configurazione Orari
const proWorkingHoursModal = document.getElementById('pro-working-hours-modal');
const openWorkingHoursBtn = document.getElementById('open-working-hours-btn');
const closeWorkingHoursBtn = document.getElementById('close-working-hours-btn');
const cancelWorkingHoursBtn = document.getElementById('cancel-working-hours-btn');
const saveWorkingHoursBtn = document.getElementById('save-working-hours-btn');

async function openWorkingHoursModal() {
    if (!currentUser) return;
    try {
        const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/working-hours`);
        if (res.ok) {
            const data = await res.json();
            const days = data.days || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
            document.querySelectorAll('#working-days-checkboxes input[type="checkbox"]').forEach(cb => {
                cb.checked = days.includes(cb.value);
            });
            const startSel = document.getElementById('wh-start-hour');
            const endSel = document.getElementById('wh-end-hour');
            const durSel = document.getElementById('wh-slot-duration');
            if (startSel && data.startHour) startSel.value = data.startHour;
            if (endSel && data.endHour) endSel.value = data.endHour;
            if (durSel && data.slotDuration) durSel.value = String(data.slotDuration);
        }
    } catch (e) { console.warn("Errore orari:", e); }
    if (proWorkingHoursModal) proWorkingHoursModal.classList.remove('hidden');
}
window.openWorkingHoursModal = openWorkingHoursModal;

if (openWorkingHoursBtn) openWorkingHoursBtn.addEventListener('click', openWorkingHoursModal);
if (closeWorkingHoursBtn) closeWorkingHoursBtn.addEventListener('click', () => proWorkingHoursModal.classList.add('hidden'));
if (cancelWorkingHoursBtn) cancelWorkingHoursBtn.addEventListener('click', () => proWorkingHoursModal.classList.add('hidden'));

if (saveWorkingHoursBtn) {
    saveWorkingHoursBtn.addEventListener('click', async () => {
        if (!currentUser) return;
        const checkedDays = Array.from(document.querySelectorAll('#working-days-checkboxes input[type="checkbox"]:checked')).map(cb => cb.value);
        const startHour = document.getElementById('wh-start-hour').value;
        const endHour = document.getElementById('wh-end-hour').value;
        const duration = parseInt(document.getElementById('wh-slot-duration').value || '2');

        try {
            const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/working-hours`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    days: checkedDays,
                    startHour: startHour,
                    endHour: endHour,
                    slotDuration: duration
                })
            });
            if (res.ok) {
                proWorkingHoursModal.classList.add('hidden');
                await loadProAgenda(currentAgendaDate);
            } else {
                const errData = await res.json();
                alert("Errore salvataggio orari: " + (errData.error || 'Impossibile salvare'));
            }
        } catch (err) {
            alert("Errore salvataggio orari: " + err.message);
        }
    });
}

// Modal Prenotazione Diretta Homeowner
const directBookingModal = document.getElementById('direct-booking-modal');
const closeBookingModalBtn = document.getElementById('close-booking-modal-btn');
const cancelBookingBtn = document.getElementById('cancel-booking-btn');
const confirmBookingBtn = document.getElementById('confirm-booking-btn');
const bookingDateInput = document.getElementById('booking-date-input');

window.openBookingModal = function(profId, profName, serviceType) {
    selectedBookingSlot = null;
    document.getElementById('booking-target-pro-id').value = profId;
    document.getElementById('booking-pro-name').textContent = `${profName} (${serviceType || 'Tecnico Specializzato'})`;
    
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const defaultDate = formatDateForInput(tomorrow);
    if (bookingDateInput) {
        bookingDateInput.value = defaultDate;
    }
    document.getElementById('booking-problem-desc').value = '';
    document.getElementById('booking-notes').value = '';

    if (directBookingModal) directBookingModal.classList.remove('hidden');
    loadBookingSlots(profId, defaultDate);
};

if (bookingDateInput) {
    bookingDateInput.addEventListener('change', () => {
        const pId = document.getElementById('booking-target-pro-id').value;
        if (pId && bookingDateInput.value) {
            loadBookingSlots(pId, bookingDateInput.value);
        }
    });
}

async function loadBookingSlots(profId, dateStr) {
    const grid = document.getElementById('booking-slots-grid');
    const noSlotsMsg = document.getElementById('booking-no-slots-msg');
    const loadingEl = document.getElementById('booking-slots-loading');
    if (!grid) return;

    grid.innerHTML = '';
    selectedBookingSlot = null;
    if (loadingEl) loadingEl.classList.remove('hidden');
    if (noSlotsMsg) noSlotsMsg.classList.add('hidden');

    try {
        const res = await fetch(`${BACKEND_URL}/api/professionals/${profId}/schedule?date=${dateStr}`);
        if (loadingEl) loadingEl.classList.add('hidden');
        if (!res.ok) throw new Error("Errore disponibilità");
        const data = await res.json();
        const slots = data.slots || [];

        if (slots.length === 0) {
            if (noSlotsMsg) noSlotsMsg.classList.remove('hidden');
            return;
        }

        slots.forEach(s => {
            const btn = document.createElement('button');
            btn.type = 'button';
            if (s.status === 'available') {
                btn.className = "p-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:border-orange-500 hover:bg-slate-700 text-white font-mono text-xs font-semibold flex items-center justify-between transition-all cursor-pointer";
                btn.innerHTML = `<span>${escapeHtml(s.slot)}</span> <span class="text-[10px] text-emerald-400 font-bold">Libero</span>`;
                btn.onclick = () => {
                    selectedBookingSlot = s.slot;
                    grid.querySelectorAll('button').forEach(b => {
                        if (!b.disabled) {
                            b.className = "p-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:border-orange-500 hover:bg-slate-700 text-white font-mono text-xs font-semibold flex items-center justify-between transition-all cursor-pointer";
                        }
                    });
                    btn.className = "p-2.5 rounded-xl border-2 border-orange-500 bg-orange-600/20 text-white font-mono text-xs font-bold flex items-center justify-between shadow transition-all ring-2 ring-orange-500/30";
                };
            } else {
                btn.disabled = true;
                btn.className = "p-2.5 rounded-xl border border-slate-800 bg-slate-900/60 text-slate-500 font-mono text-xs font-medium flex items-center justify-between opacity-60 cursor-not-allowed";
                btn.innerHTML = `<span>${escapeHtml(s.slot)}</span> <span class="text-[10px] text-slate-500">Occupato</span>`;
            }
            grid.appendChild(btn);
        });
    } catch (err) {
        if (loadingEl) loadingEl.classList.add('hidden');
        if (noSlotsMsg) noSlotsMsg.classList.remove('hidden');
        console.error("Errore caricamento slot per prenotazione:", err);
    }
}

if (closeBookingModalBtn) closeBookingModalBtn.addEventListener('click', () => directBookingModal.classList.add('hidden'));
if (cancelBookingBtn) cancelBookingBtn.addEventListener('click', () => directBookingModal.classList.add('hidden'));

if (confirmBookingBtn) {
    confirmBookingBtn.addEventListener('click', async () => {
        const profId = document.getElementById('booking-target-pro-id').value;
        const dateStr = bookingDateInput.value;
        const desc = document.getElementById('booking-problem-desc').value.trim();
        const urgency = document.getElementById('booking-urgency').value;
        const notes = document.getElementById('booking-notes').value.trim();

        if (!profId || !dateStr) {
            alert("Seleziona la data dell'appuntamento");
            return;
        }
        if (!selectedBookingSlot) {
            alert("Seleziona uno degli orari liberi disponibili");
            return;
        }
        if (!desc) {
            alert("Descrivi brevemente il guasto o l'intervento richiesto");
            return;
        }

        try {
            confirmBookingBtn.disabled = true;
            confirmBookingBtn.innerHTML = '<i class="fa-solid fa-spinner animate-spin"></i> Conferma in corso...';

            const res = await fetch(`${BACKEND_URL}/api/bookings/direct`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: currentUser,
                    professionalId: profId,
                    date: dateStr,
                    timeSlot: selectedBookingSlot,
                    diagnosis: desc,
                    urgency: urgency,
                    notes: notes
                })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Errore durante la prenotazione");

            alert(`✅ Prenotazione confermata con successo!\nData: ${data.scheduledDate}\nFascia Oraria: ${data.scheduledSlot}\nIl professionista ha ricevuto il tuo ordine di lavoro.`);
            if (directBookingModal) directBookingModal.classList.add('hidden');

            if (typeof loadUserTickets === 'function') loadUserTickets();
            if (typeof loadUserProfilePage === 'function') loadUserProfilePage();
        } catch (err) {
            alert("Errore prenotazione: " + err.message);
        } finally {
            confirmBookingBtn.disabled = false;
            confirmBookingBtn.innerHTML = '<i class="fa-solid fa-check-circle"></i> Conferma Prenotazione';
        }
    });
}

// Modal Pianificazione / Riprogrammazione Ticket
const scheduleTicketModal = document.getElementById('schedule-ticket-modal');
const closeScheduleTicketBtn = document.getElementById('close-schedule-ticket-btn');
const schedModalCancelBtn = document.getElementById('sched-modal-cancel-btn');
const schedModalConfirmBtn = document.getElementById('sched-modal-confirm-btn');
const schedModalDeleteBtn = document.getElementById('sched-modal-delete-btn');
const schedModalDateInput = document.getElementById('sched-modal-date');

window.openScheduleTicketModal = function(ticketId, clientName, diagnosis, scheduledDate, scheduledSlot) {
    selectedSchedSlot = scheduledSlot || null;
    document.getElementById('sched-modal-target-ticket-id').value = ticketId;
    document.getElementById('sched-modal-ticket-id').textContent = `Ticket #${ticketId ? ticketId.slice(0, 8) : 'NEW'}`;
    document.getElementById('sched-modal-client-name').textContent = clientName || 'Cliente';
    document.getElementById('sched-modal-diagnosis').textContent = diagnosis || 'Intervento a domicilio';
    document.getElementById('sched-modal-notes').value = '';

    const targetDate = scheduledDate || currentAgendaDate || formatDateForInput(new Date());
    if (schedModalDateInput) schedModalDateInput.value = targetDate;

    if (scheduleTicketModal) scheduleTicketModal.classList.remove('hidden');
    loadTicketScheduleSlots(targetDate, ticketId, selectedSchedSlot);
};

window.openScheduleTicketModalFromSlot = async function(dateStr, slot) {
    try {
        const res = await fetch(`${BACKEND_URL}/dashboard/${currentUser}`);
        if (!res.ok) return;
        const data = await res.json();
        const tickets = (data.tickets || []).filter(t => t.status === 'pending' || t.status === 'in_progress');
        if (tickets.length === 0) {
            alert("Non ci sono ordini di lavoro aperti da associare a questo slot. Puoi bloccare lo slot o attendere nuove richieste.");
            return;
        }
        const firstT = tickets[0];
        openScheduleTicketModal(firstT.id, firstT.clientName, firstT.diagnosis, dateStr, slot);
    } catch (e) { console.error(e); }
};

if (schedModalDateInput) {
    schedModalDateInput.addEventListener('change', () => {
        const tId = document.getElementById('sched-modal-target-ticket-id').value;
        loadTicketScheduleSlots(schedModalDateInput.value, tId, selectedSchedSlot);
    });
}

async function loadTicketScheduleSlots(dateStr, ticketId, currentSlot) {
    const grid = document.getElementById('sched-modal-slots-grid');
    if (!grid) return;
    grid.innerHTML = '<span class="text-xs text-slate-400 col-span-2 py-2">Caricamento orari...</span>';

    try {
        const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/schedule?date=${dateStr}`);
        if (!res.ok) throw new Error("Errore recupero orari");
        const data = await res.json();
        grid.innerHTML = '';
        const slots = data.slots || [];

        slots.forEach(s => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const isCurrent = (s.slot === currentSlot);
            const isAvail = (s.status === 'available') || isCurrent || (s.ticketId === ticketId);

            if (isAvail) {
                const isSelected = (selectedSchedSlot === s.slot);
                btn.className = isSelected ? 
                    "p-2.5 rounded-xl border-2 border-orange-500 bg-orange-600/20 text-white font-mono text-xs font-bold flex items-center justify-between shadow ring-2 ring-orange-500/30 cursor-pointer" :
                    "p-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:border-orange-500 hover:bg-slate-700 text-white font-mono text-xs font-semibold flex items-center justify-between transition-all cursor-pointer";
                btn.innerHTML = `<span>${escapeHtml(s.slot)}</span> <span class="text-[10px] text-emerald-400 font-bold">${isCurrent ? 'Attuale' : 'Libero'}</span>`;
                btn.onclick = () => {
                    selectedSchedSlot = s.slot;
                    grid.querySelectorAll('button').forEach(b => {
                        if (!b.disabled) {
                            b.className = "p-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:border-orange-500 hover:bg-slate-700 text-white font-mono text-xs font-semibold flex items-center justify-between transition-all cursor-pointer";
                        }
                    });
                    btn.className = "p-2.5 rounded-xl border-2 border-orange-500 bg-orange-600/20 text-white font-mono text-xs font-bold flex items-center justify-between shadow ring-2 ring-orange-500/30";
                };
            } else {
                btn.disabled = true;
                btn.className = "p-2.5 rounded-xl border border-slate-800 bg-slate-900/60 text-slate-500 font-mono text-xs font-medium flex items-center justify-between opacity-50 cursor-not-allowed";
                btn.innerHTML = `<span>${escapeHtml(s.slot)}</span> <span class="text-[10px] text-slate-500">Occupato</span>`;
            }
            grid.appendChild(btn);
        });
    } catch (err) {
        grid.innerHTML = '<span class="text-xs text-red-400 col-span-2">Errore caricamento orari</span>';
    }
}

if (closeScheduleTicketBtn) closeScheduleTicketBtn.addEventListener('click', () => scheduleTicketModal.classList.add('hidden'));
if (schedModalCancelBtn) schedModalCancelBtn.addEventListener('click', () => scheduleTicketModal.classList.add('hidden'));

if (schedModalConfirmBtn) {
    schedModalConfirmBtn.addEventListener('click', async () => {
        const ticketId = document.getElementById('sched-modal-target-ticket-id').value;
        const dateStr = schedModalDateInput.value;
        const notes = document.getElementById('sched-modal-notes').value.trim();

        if (!ticketId || !dateStr || !selectedSchedSlot) {
            alert("Seleziona una data e una fascia oraria disponibile per confermare l'appuntamento");
            return;
        }

        try {
            const res = await fetch(`${BACKEND_URL}/api/tickets/${ticketId}/schedule`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    date: dateStr,
                    timeSlot: selectedSchedSlot,
                    professionalId: currentUser,
                    notes: notes
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Errore salvataggio orario");

            if (scheduleTicketModal) scheduleTicketModal.classList.add('hidden');
            await loadProDashboard();
            await loadProAgenda(dateStr);
        } catch (err) {
            alert("Errore programmazione orario: " + err.message);
        }
    });
}

if (schedModalDeleteBtn) {
    schedModalDeleteBtn.addEventListener('click', async () => {
        const ticketId = document.getElementById('sched-modal-target-ticket-id').value;
        if (!ticketId) return;
        const ok = confirm("Vuoi rimuovere l'orario programmato da questo ticket?");
        if (!ok) return;

        try {
            const res = await fetch(`${BACKEND_URL}/api/tickets/${ticketId}/schedule`, {
                method: 'DELETE'
            });
            if (res.ok) {
                if (scheduleTicketModal) scheduleTicketModal.classList.add('hidden');
                await loadProDashboard();
                await loadProAgenda(currentAgendaDate);
                if (typeof loadPageCalendarSlots === 'function') loadPageCalendarSlots(currentCalendarDate);
                if (typeof loadPageAppointmentsList === 'function') loadPageAppointmentsList();
            } else {
                alert("Errore rimozione orario");
            }
        } catch (err) {
            alert("Errore: " + err.message);
        }
    });
}

// =========================================================================
// SEZIONE SEPARATA DEDICATA: GESTIONE ORARI LAVORATIVI & APPUNTAMENTI
// =========================================================================

const proSchedulePage = document.getElementById('pro-schedule-page');
const openProSchedulePageBtn = document.getElementById('open-pro-schedule-page-btn');
const bannerOpenSchedulePageBtn = document.getElementById('banner-open-schedule-page-btn');
const closeProSchedulePageBtn = document.getElementById('close-pro-schedule-page-btn');
const refreshProSchedulePageBtn = document.getElementById('refresh-pro-schedule-page-btn');

const tabPageHoursBtn = document.getElementById('tab-page-hours-btn');
const tabPageCalendarBtn = document.getElementById('tab-page-calendar-btn');
const tabPageAppointmentsBtn = document.getElementById('tab-page-appointments-btn');
const panePageHours = document.getElementById('pane-page-hours');
const panePageCalendar = document.getElementById('pane-page-calendar');
const panePageAppointments = document.getElementById('pane-page-appointments');

let currentCalendarDate = formatDateForInput(new Date());
let allProAppointments = [];
let currentAppointmentsFilter = 'all';

function openProSchedulePage(initialTab = 'hours') {
    if (!currentUser) return;
    if (proDashboard) proDashboard.classList.add('hidden');
    if (proSchedulePage) proSchedulePage.classList.remove('hidden');

    switchSchedulePageTab(initialTab);
    loadPageWorkingHours();
    loadPageCalendarSlots(currentCalendarDate);
    loadPageAppointmentsList();
}

function closeProSchedulePage() {
    if (proSchedulePage) proSchedulePage.classList.add('hidden');
    if (proDashboard) proDashboard.classList.remove('hidden');
    loadProDashboard();
}

function switchSchedulePageTab(tabName) {
    const tabs = [
        { id: 'hours', btn: tabPageHoursBtn, pane: panePageHours },
        { id: 'calendar', btn: tabPageCalendarBtn, pane: panePageCalendar },
        { id: 'appointments', btn: tabPageAppointmentsBtn, pane: panePageAppointments }
    ];

    tabs.forEach(t => {
        if (!t.btn || !t.pane) return;
        if (t.id === tabName) {
            t.pane.classList.remove('hidden');
            t.btn.className = "px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all bg-orange-600 text-white shadow-md flex items-center gap-2";
        } else {
            t.pane.classList.add('hidden');
            t.btn.className = "px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 flex items-center gap-2";
        }
    });
}

if (openProSchedulePageBtn) {
    openProSchedulePageBtn.addEventListener('click', () => openProSchedulePage('hours'));
}
if (bannerOpenSchedulePageBtn) {
    bannerOpenSchedulePageBtn.addEventListener('click', () => openProSchedulePage('hours'));
}
if (closeProSchedulePageBtn) {
    closeProSchedulePageBtn.addEventListener('click', closeProSchedulePage);
}
if (refreshProSchedulePageBtn) {
    refreshProSchedulePageBtn.addEventListener('click', () => {
        loadPageWorkingHours();
        loadPageCalendarSlots(currentCalendarDate);
        loadPageAppointmentsList();
    });
}

if (tabPageHoursBtn) tabPageHoursBtn.addEventListener('click', () => switchSchedulePageTab('hours'));
if (tabPageCalendarBtn) tabPageCalendarBtn.addEventListener('click', () => switchSchedulePageTab('calendar'));
if (tabPageAppointmentsBtn) tabPageAppointmentsBtn.addEventListener('click', () => switchSchedulePageTab('appointments'));

// --- TAB 1: WORKING HOURS CONFIGURATION & LIVE PREVIEW ---

function setPresetDays(daysList) {
    document.querySelectorAll('input[name="page-work-day"]').forEach(cb => {
        cb.checked = daysList.includes(cb.value);
    });
    updateWorkingHoursLivePreview();
}

const presetMonFri = document.getElementById('preset-days-mon-fri');
if (presetMonFri) presetMonFri.addEventListener('click', () => setPresetDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']));

const presetMonSat = document.getElementById('preset-days-mon-sat');
if (presetMonSat) presetMonSat.addEventListener('click', () => setPresetDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']));

const presetAll = document.getElementById('preset-days-all');
if (presetAll) presetAll.addEventListener('click', () => setPresetDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']));

function updateWorkingHoursLivePreview() {
    const checkedDays = Array.from(document.querySelectorAll('input[name="page-work-day"]:checked')).map(cb => cb.value);
    const startHourSelect = document.getElementById('page-start-hour-select');
    const endHourSelect = document.getElementById('page-end-hour-select');
    const durationRadio = document.querySelector('input[name="page-slot-duration-radio"]:checked');

    const startHour = startHourSelect ? startHourSelect.value : "08:00";
    const endHour = endHourSelect ? endHourSelect.value : "18:00";
    const duration = durationRadio ? parseInt(durationRadio.value) : 2;

    const sh = parseInt(startHour.split(':')[0]) || 8;
    const eh = parseInt(endHour.split(':')[0]) || 18;

    const slotsCountPerDay = Math.max(0, Math.floor((eh - sh) / duration));
    const totalWeeklyHours = checkedDays.length * Math.max(0, eh - sh);

    const slotsCountEl = document.getElementById('preview-slots-count');
    if (slotsCountEl) slotsCountEl.textContent = slotsCountPerDay;

    const weeklyHoursEl = document.getElementById('preview-weekly-hours');
    if (weeklyHoursEl) weeklyHoursEl.textContent = totalWeeklyHours;

    const kpiDays = document.getElementById('page-kpi-working-days');
    if (kpiDays) {
        if (checkedDays.length === 7) kpiDays.textContent = "7 su 7 (Tutti i giorni)";
        else if (checkedDays.length === 5 && !checkedDays.includes('Sat') && !checkedDays.includes('Sun')) kpiDays.textContent = "Lun - Ven (5 gg)";
        else if (checkedDays.length === 6 && !checkedDays.includes('Sun')) kpiDays.textContent = "Lun - Sab (6 gg)";
        else kpiDays.textContent = `${checkedDays.length} gg attivi`;
    }
    const kpiDailyHours = document.getElementById('page-kpi-daily-hours');
    if (kpiDailyHours) kpiDailyHours.textContent = `${startHour} - ${endHour}`;
    const kpiSlotDur = document.getElementById('page-kpi-slot-duration');
    if (kpiSlotDur) kpiSlotDur.textContent = `Slot da ${duration} ${duration === 1 ? 'ora' : 'ore'}`;

    const previewContainer = document.getElementById('preview-slots-list');
    if (previewContainer) {
        previewContainer.innerHTML = '';
        let curr = sh;
        let count = 0;
        while (curr < eh) {
            const nxt = Math.min(curr + duration, 24);
            const slotStr = `${String(curr).padStart(2, '0')}:00 - ${String(nxt).padStart(2, '0')}:00`;
            const chip = document.createElement('div');
            chip.className = "flex items-center justify-between p-2 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono";
            chip.innerHTML = `
                <span class="text-slate-200 font-semibold flex items-center gap-2">
                    <i class="fa-solid fa-clock text-orange-400 text-[11px]"></i>
                    ${slotStr}
                </span>
                <span class="text-[10px] text-emerald-400 font-bold px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">Prenotabile</span>
            `;
            previewContainer.appendChild(chip);
            curr = nxt;
            count++;
        }
        if (count === 0) {
            previewContainer.innerHTML = '<span class="text-xs text-amber-400">Nessuna fascia: imposta ora fine &gt; inizio.</span>';
        }
    }
}

document.querySelectorAll('input[name="page-work-day"]').forEach(cb => {
    cb.addEventListener('change', updateWorkingHoursLivePreview);
});
const pageStartHourSelect = document.getElementById('page-start-hour-select');
if (pageStartHourSelect) pageStartHourSelect.addEventListener('change', updateWorkingHoursLivePreview);
const pageEndHourSelect = document.getElementById('page-end-hour-select');
if (pageEndHourSelect) pageEndHourSelect.addEventListener('change', updateWorkingHoursLivePreview);
document.querySelectorAll('input[name="page-slot-duration-radio"]').forEach(r => {
    r.addEventListener('change', updateWorkingHoursLivePreview);
});

async function loadPageWorkingHours() {
    if (!currentUser) return;
    try {
        const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/working-hours`);
        if (!res.ok) return;
        const data = await res.json();

        const days = data.days || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        document.querySelectorAll('input[name="page-work-day"]').forEach(cb => {
            cb.checked = days.includes(cb.value);
        });

        const startSelect = document.getElementById('page-start-hour-select');
        if (startSelect && data.startHour) startSelect.value = data.startHour;

        const endSelect = document.getElementById('page-end-hour-select');
        if (endSelect && data.endHour) endSelect.value = data.endHour;

        const durationRadios = document.querySelectorAll('input[name="page-slot-duration-radio"]');
        durationRadios.forEach(r => {
            r.checked = (parseInt(r.value) === parseInt(data.slotDuration || 2));
        });

        updateWorkingHoursLivePreview();
    } catch (e) {
        console.error("Error loading working hours:", e);
    }
}

const pageSaveHoursBtn = document.getElementById('page-save-hours-btn');
if (pageSaveHoursBtn) {
    pageSaveHoursBtn.addEventListener('click', async () => {
        if (!currentUser) return;
        const checkedDays = Array.from(document.querySelectorAll('input[name="page-work-day"]:checked')).map(cb => cb.value);
        const startSelect = document.getElementById('page-start-hour-select');
        const endSelect = document.getElementById('page-end-hour-select');
        const durationRadio = document.querySelector('input[name="page-slot-duration-radio"]:checked');

        if (checkedDays.length === 0) {
            alert("Seleziona almeno un giorno lavorativo attivo.");
            return;
        }

        const startHour = startSelect ? startSelect.value : "08:00";
        const endHour = endSelect ? endSelect.value : "18:00";
        const slotDuration = durationRadio ? parseInt(durationRadio.value) : 2;

        pageSaveHoursBtn.disabled = true;
        try {
            const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/working-hours`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    days: checkedDays,
                    startHour: startHour,
                    endHour: endHour,
                    slotDuration: slotDuration
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Errore salvataggio orari");

            const feedback = document.getElementById('page-hours-feedback');
            if (feedback) {
                feedback.classList.remove('hidden');
                setTimeout(() => feedback.classList.add('hidden'), 4000);
            }

            updateWorkingHoursLivePreview();
            loadPageCalendarSlots(currentCalendarDate);
            if (typeof loadProAgenda === 'function') loadProAgenda(currentCalendarDate);
        } catch (err) {
            alert("Errore salvataggio: " + err.message);
        } finally {
            pageSaveHoursBtn.disabled = false;
        }
    });
}

// --- TAB 2: CALENDARIO GIORNALIERO & FASCE ORARIE ---

const pageCalDateInput = document.getElementById('page-cal-date-input');
const pageCalPrevBtn = document.getElementById('page-cal-prev-btn');
const pageCalNextBtn = document.getElementById('page-cal-next-btn');
const pageCalTodayBtn = document.getElementById('page-cal-today-btn');
const pageCalTomorrowBtn = document.getElementById('page-cal-tomorrow-btn');

if (pageCalDateInput) {
    pageCalDateInput.addEventListener('change', () => {
        if (pageCalDateInput.value) {
            loadPageCalendarSlots(pageCalDateInput.value);
        }
    });
}
if (pageCalPrevBtn) {
    pageCalPrevBtn.addEventListener('click', () => {
        const d = new Date(currentCalendarDate + 'T00:00:00');
        d.setDate(d.getDate() - 1);
        loadPageCalendarSlots(formatDateForInput(d));
    });
}
if (pageCalNextBtn) {
    pageCalNextBtn.addEventListener('click', () => {
        const d = new Date(currentCalendarDate + 'T00:00:00');
        d.setDate(d.getDate() + 1);
        loadPageCalendarSlots(formatDateForInput(d));
    });
}
if (pageCalTodayBtn) {
    pageCalTodayBtn.addEventListener('click', () => {
        loadPageCalendarSlots(formatDateForInput(new Date()));
    });
}
if (pageCalTomorrowBtn) {
    pageCalTomorrowBtn.addEventListener('click', () => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        loadPageCalendarSlots(formatDateForInput(d));
    });
}

async function loadPageCalendarSlots(dateStr) {
    if (!currentUser) return;
    if (dateStr) currentCalendarDate = dateStr;

    if (pageCalDateInput) pageCalDateInput.value = currentCalendarDate;

    const slotsContainer = document.getElementById('page-cal-slots-container');
    if (!slotsContainer) return;
    slotsContainer.innerHTML = '<div class="col-span-2 py-8 text-center text-slate-500"><i class="fa-solid fa-spinner fa-spin text-xl text-orange-500 mr-2"></i>Caricamento fasce orarie...</div>';

    try {
        const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/schedule?date=${currentCalendarDate}`);
        if (!res.ok) throw new Error("Errore recupero disponibilità");
        const data = await res.json();

        const dayLabel = document.getElementById('page-cal-day-label');
        if (dayLabel) {
            const dObj = new Date(currentCalendarDate + 'T00:00:00');
            const itDayName = dObj.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
            dayLabel.textContent = itDayName;
        }

        const badge = document.getElementById('page-cal-working-badge');
        if (badge) {
            if (data.isWorkingDay) {
                badge.className = "px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30";
                badge.textContent = "Giorno Lavorativo";
            } else {
                badge.className = "px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-500/20 text-red-400 border border-red-500/30";
                badge.textContent = "Giorno di Riposo";
            }
        }

        const stats = data.stats || {};
        const totalEl = document.getElementById('page-cal-stat-total');
        if (totalEl) totalEl.textContent = stats.total ?? 0;
        const freeEl = document.getElementById('page-cal-stat-free');
        if (freeEl) freeEl.textContent = stats.available ?? 0;
        const bookedEl = document.getElementById('page-cal-stat-booked');
        if (bookedEl) bookedEl.textContent = stats.booked ?? 0;
        const busyEl = document.getElementById('page-cal-stat-busy');
        if (busyEl) busyEl.textContent = stats.busy ?? 0;

        const isToday = (currentCalendarDate === formatDateForInput(new Date()));
        if (isToday) {
            const todayFreeEl = document.getElementById('page-kpi-today-free');
            if (todayFreeEl) todayFreeEl.textContent = stats.available ?? 0;
            const todayStatusEl = document.getElementById('page-kpi-today-status');
            if (todayStatusEl) todayStatusEl.textContent = `${stats.booked ?? 0} prenotati, ${stats.busy ?? 0} bloccati`;
        }

        const slots = data.slots || [];
        if (slots.length === 0) {
            slotsContainer.innerHTML = `
                <div class="col-span-2 py-10 text-center bg-slate-950/60 border border-slate-800 rounded-2xl p-6">
                    <i class="fa-solid fa-calendar-xmark text-4xl text-slate-600 mb-3"></i>
                    <p class="text-sm font-bold text-slate-300">Nessuna fascia oraria disponibile per questa data</p>
                    <p class="text-xs text-slate-500 mt-1">Configura gli orari di lavoro nella scheda "Seleziona Orari Lavorativi".</p>
                </div>
            `;
            return;
        }

        slotsContainer.innerHTML = '';
        slots.forEach(s => {
            const card = document.createElement('div');
            if (s.status === 'available') {
                card.className = "bg-slate-950 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-4 shadow-md transition-all flex flex-col justify-between";
                card.innerHTML = `
                    <div class="flex items-center justify-between pb-3 border-b border-slate-800/80 mb-3">
                        <div class="flex items-center gap-2.5">
                            <span class="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-sm border border-emerald-500/20">
                                <i class="fa-solid fa-clock"></i>
                            </span>
                            <span class="text-base font-bold font-mono text-white">${escapeHtml(s.slot)}</span>
                        </div>
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                            <i class="fa-solid fa-circle text-[8px]"></i> Libero
                        </span>
                    </div>
                    <div class="text-xs text-slate-400 mb-4">
                        Fascia libera per interventi. Puoi bloccarla temporaneamente per un impegno personale o assegnarla a un ticket attivo.
                    </div>
                    <div class="flex items-center gap-2 pt-2 border-t border-slate-800/60">
                        <button type="button" onclick="toggleSlotFromPage('${escapeHtml(currentCalendarDate)}', '${escapeHtml(s.slot)}', 'busy')" class="flex-1 py-2 px-3 bg-slate-800 hover:bg-amber-600/20 text-slate-300 hover:text-amber-400 rounded-xl text-xs font-semibold border border-slate-700 hover:border-amber-500/30 transition-all flex items-center justify-center gap-1.5 active:scale-95">
                            <i class="fa-solid fa-lock"></i> Blocca per Pausa
                        </button>
                        <button type="button" onclick="openScheduleTicketModalFromSlot('${escapeHtml(currentCalendarDate)}', '${escapeHtml(s.slot)}')" class="flex-1 py-2 px-3 bg-orange-600/20 hover:bg-orange-600/30 text-orange-400 rounded-xl text-xs font-bold border border-orange-500/30 transition-all flex items-center justify-center gap-1.5 active:scale-95">
                            <i class="fa-solid fa-thumbtack"></i> Assegna Ticket
                        </button>
                    </div>
                `;
            } else if (s.status === 'busy') {
                card.className = "bg-amber-950/15 border border-amber-500/30 rounded-2xl p-4 shadow-md flex flex-col justify-between";
                card.innerHTML = `
                    <div class="flex items-center justify-between pb-3 border-b border-amber-500/20 mb-3">
                        <div class="flex items-center gap-2.5">
                            <span class="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center text-sm border border-amber-500/30">
                                <i class="fa-solid fa-lock"></i>
                            </span>
                            <span class="text-base font-bold font-mono text-white">${escapeHtml(s.slot)}</span>
                        </div>
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                            <i class="fa-solid fa-circle text-[8px]"></i> Pausa / Bloccato
                        </span>
                    </div>
                    <div class="text-xs text-amber-200/80 mb-4 bg-amber-900/20 p-2.5 rounded-xl border border-amber-500/20">
                        <i class="fa-solid fa-info-circle mr-1"></i> ${escapeHtml(s.notes || 'Non disponibile')}
                    </div>
                    <div class="pt-2 border-t border-amber-500/20">
                        <button type="button" onclick="toggleSlotFromPage('${escapeHtml(currentCalendarDate)}', '${escapeHtml(s.slot)}', 'available')" class="w-full py-2 px-3 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 rounded-xl text-xs font-bold border border-emerald-500/30 transition-all flex items-center justify-center gap-1.5 active:scale-95">
                            <i class="fa-solid fa-lock-open"></i> Sblocca e Rendi Disponibile
                        </button>
                    </div>
                `;
            } else if (s.status === 'booked') {
                card.className = "bg-sky-950/20 border border-sky-500/30 rounded-2xl p-4 shadow-md flex flex-col justify-between";
                card.innerHTML = `
                    <div class="flex items-center justify-between pb-3 border-b border-sky-500/20 mb-3">
                        <div class="flex items-center gap-2.5">
                            <span class="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-400 flex items-center justify-center text-sm border border-sky-500/30">
                                <i class="fa-solid fa-calendar-check"></i>
                            </span>
                            <span class="text-base font-bold font-mono text-white">${escapeHtml(s.slot)}</span>
                        </div>
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center gap-1">
                            <i class="fa-solid fa-circle text-[8px]"></i> Prenotato
                        </span>
                    </div>
                    <div class="space-y-2 mb-4">
                        <div class="flex items-center justify-between text-xs">
                            <span class="font-bold text-white flex items-center gap-1.5">
                                <i class="fa-solid fa-user text-orange-400"></i> ${escapeHtml(s.clientName || 'Cliente')}
                            </span>
                            ${s.clientPhone && s.clientPhone !== 'N/D' ? `<a href="tel:${escapeHtml(s.clientPhone)}" class="text-sky-400 hover:text-sky-300 font-semibold flex items-center gap-1"><i class="fa-solid fa-phone"></i> ${escapeHtml(s.clientPhone)}</a>` : ''}
                        </div>
                        <div class="text-[11px] text-slate-300 flex items-center gap-1.5">
                            <i class="fa-solid fa-location-dot text-orange-400"></i> ${escapeHtml(s.clientAddress || 'Milano Centro')}
                        </div>
                        <div class="text-xs text-slate-300 bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                            <strong class="text-white">${escapeHtml(s.category || 'Intervento')}:</strong> ${escapeHtml(s.diagnosis || s.notes || 'Intervento programmato')}
                        </div>
                    </div>
                    <div class="flex items-center gap-2 pt-2 border-t border-sky-500/20">
                        <button type="button" onclick="openScheduleTicketModal('${escapeHtml(s.ticketId)}', '${escapeHtml(currentCalendarDate)}', '${escapeHtml(s.slot)}')" class="flex-1 py-2 px-3 bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 rounded-xl text-xs font-bold border border-sky-500/30 transition-all flex items-center justify-center gap-1.5 active:scale-95">
                            <i class="fa-solid fa-arrows-rotate"></i> Riprogramma
                        </button>
                        <button type="button" onclick="deleteScheduleFromPage('${escapeHtml(s.ticketId)}')" class="py-2 px-3 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-xl text-xs font-semibold border border-red-500/30 transition-all flex items-center justify-center gap-1 active:scale-95" title="Annulla Intervento">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>
                `;
            }
            slotsContainer.appendChild(card);
        });
    } catch (e) {
        slotsContainer.innerHTML = '<div class="col-span-2 py-8 text-center text-red-400 text-xs">Errore nel caricamento del calendario</div>';
    }
}

async function toggleSlotFromPage(date, slot, targetStatus) {
    if (!currentUser) return;
    let notes = "";
    if (targetStatus === 'busy') {
        const inputNotes = prompt(`Blocca lo slot ${slot} del ${date} (es. Pausa pranzo, commissioni personali):`, "Pausa / Non disponibile");
        if (inputNotes === null) return;
        notes = inputNotes.trim() || "Pausa / Non disponibile";
    }
    try {
        const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/schedule/toggle-slot`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date, timeSlot: slot, status: targetStatus, notes })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Errore");
        loadPageCalendarSlots(date);
        if (typeof loadProAgenda === 'function') loadProAgenda(date);
    } catch (err) {
        alert("Errore modifica slot: " + err.message);
    }
}

async function deleteScheduleFromPage(ticketId) {
    if (!ticketId) return;
    if (!confirm("Sei sicuro di voler annullare la programmazione di questo appuntamento? Lo slot tornerà libero.")) return;
    try {
        const res = await fetch(`${BACKEND_URL}/api/tickets/${ticketId}/schedule`, { method: 'DELETE' });
        if (res.ok) {
            loadPageCalendarSlots(currentCalendarDate);
            loadPageAppointmentsList();
            loadProDashboard();
            if (typeof loadProAgenda === 'function') loadProAgenda(currentCalendarDate);
        } else {
            alert("Errore annullamento appuntamento");
        }
    } catch (err) {
        alert("Errore: " + err.message);
    }
}

// --- TAB 3: TUTTI GLI APPUNTAMENTI IN PROGRAMMA ---

async function loadPageAppointmentsList() {
    if (!currentUser) return;
    const container = document.getElementById('page-all-appointments-container');
    if (!container) return;

    try {
        const res = await fetch(`${BACKEND_URL}/api/professionals/${currentUser}/appointments`);
        if (!res.ok) throw new Error("Errore recupero appuntamenti");
        const data = await res.json();

        allProAppointments = data.appointments || [];

        const totalAptEl = document.getElementById('page-kpi-total-appointments');
        if (totalAptEl) totalAptEl.textContent = data.total ?? allProAppointments.length;

        const upcomingEl = document.getElementById('page-kpi-upcoming-count');
        if (upcomingEl) upcomingEl.textContent = `${data.upcomingCount ?? 0} in arrivo`;

        const badgeCount = document.getElementById('tab-badge-appointments-count');
        if (badgeCount) badgeCount.textContent = data.upcomingCount ?? allProAppointments.length;

        const navBadge = document.getElementById('pro-nav-appointments-badge');
        if (navBadge) {
            const count = data.upcomingCount ?? allProAppointments.length;
            navBadge.textContent = count;
            navBadge.classList.toggle('hidden', count === 0);
        }

        renderAppointmentsList();
    } catch (e) {
        container.innerHTML = '<div class="py-8 text-center text-red-400 text-xs">Errore nel caricamento degli appuntamenti</div>';
    }
}

function filterAppointmentsList(filterType) {
    currentAppointmentsFilter = filterType;
    const btnAll = document.getElementById('apt-filter-all');
    const btnToday = document.getElementById('apt-filter-today');
    const btnUpcoming = document.getElementById('apt-filter-upcoming');
    const btnPast = document.getElementById('apt-filter-past');

    const map = { all: btnAll, today: btnToday, upcoming: btnUpcoming, past: btnPast };
    Object.keys(map).forEach(k => {
        const b = map[k];
        if (!b) return;
        if (k === filterType) {
            b.className = "px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all bg-orange-600 text-white shadow-sm whitespace-nowrap";
        } else {
            b.className = "px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all bg-slate-800 text-slate-300 hover:text-white whitespace-nowrap";
        }
    });
    renderAppointmentsList();
}

const aptFilterAllBtn = document.getElementById('apt-filter-all');
if (aptFilterAllBtn) aptFilterAllBtn.addEventListener('click', () => filterAppointmentsList('all'));
const aptFilterTodayBtn = document.getElementById('apt-filter-today');
if (aptFilterTodayBtn) aptFilterTodayBtn.addEventListener('click', () => filterAppointmentsList('today'));
const aptFilterUpcomingBtn = document.getElementById('apt-filter-upcoming');
if (aptFilterUpcomingBtn) aptFilterUpcomingBtn.addEventListener('click', () => filterAppointmentsList('upcoming'));
const aptFilterPastBtn = document.getElementById('apt-filter-past');
if (aptFilterPastBtn) aptFilterPastBtn.addEventListener('click', () => filterAppointmentsList('past'));

const pageAptSearch = document.getElementById('page-apt-search');
if (pageAptSearch) {
    pageAptSearch.addEventListener('input', () => renderAppointmentsList());
}

function renderAppointmentsList() {
    const container = document.getElementById('page-all-appointments-container');
    const searchInput = document.getElementById('page-apt-search');
    const query = searchInput ? searchInput.value.toLowerCase().trim() : '';
    if (!container) return;

    const todayStr = formatDateForInput(new Date());

    let filtered = allProAppointments.filter(apt => {
        if (query) {
            const hay = `${apt.clientName || ''} ${apt.clientAddress || ''} ${apt.diagnosis || ''} ${apt.category || ''} ${apt.date || ''}`.toLowerCase();
            if (!hay.includes(query)) return false;
        }
        if (currentAppointmentsFilter === 'today') {
            return apt.date === todayStr;
        } else if (currentAppointmentsFilter === 'upcoming') {
            return apt.date >= todayStr;
        } else if (currentAppointmentsFilter === 'past') {
            return apt.date < todayStr;
        }
        return true;
    });

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="py-12 text-center bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <i class="fa-solid fa-calendar-xmark text-4xl text-slate-600 mb-3"></i>
                <h4 class="text-base font-bold text-slate-300">Nessun appuntamento trovato</h4>
                <p class="text-xs text-slate-500 mt-1">Non ci sono interventi corrispondenti ai criteri selezionati.</p>
                <button type="button" onclick="switchSchedulePageTab('calendar')" class="mt-4 px-4 py-2 bg-orange-600/20 hover:bg-orange-600/30 text-orange-400 border border-orange-500/30 rounded-xl text-xs font-bold transition-all">
                    Visualizza Calendario Fasce
                </button>
            </div>
        `;
        return;
    }

    container.innerHTML = '';
    filtered.forEach(apt => {
        const dObj = new Date(apt.date + 'T00:00:00');
        const itDate = dObj.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        const isPast = apt.date < todayStr;
        const isToday = apt.date === todayStr;

        const card = document.createElement('div');
        card.className = `bg-slate-900 border ${isToday ? 'border-orange-500/50 ring-1 ring-orange-500/30' : 'border-slate-800'} rounded-2xl p-5 shadow-lg space-y-4 transition-all`;
        card.innerHTML = `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                <div class="flex items-center gap-3">
                    <span class="w-10 h-10 rounded-xl ${isToday ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30' : isPast ? 'bg-slate-800 text-slate-400' : 'bg-sky-500/20 text-sky-400 border border-sky-500/30'} flex items-center justify-center text-lg">
                        <i class="fa-solid ${isToday ? 'fa-calendar-day' : isPast ? 'fa-calendar-check' : 'fa-clock'}"></i>
                    </span>
                    <div>
                        <div class="flex items-center gap-2">
                            <span class="text-base font-bold text-white capitalize">${escapeHtml(itDate)}</span>
                            ${isToday ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30 uppercase">Oggi</span>' : ''}
                            ${isPast ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400 uppercase">Concluso</span>' : ''}
                        </div>
                        <span class="text-xs font-mono font-bold text-orange-400"><i class="fa-solid fa-clock text-[10px] mr-1"></i>Fascia: ${escapeHtml(apt.timeSlot)}</span>
                    </div>
                </div>
                <div class="flex items-center gap-2">
                    <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-sky-500/10 text-sky-300 border border-sky-500/20 uppercase tracking-wider">${escapeHtml(apt.category || 'Idraulica')}</span>
                    <span class="px-2.5 py-1 rounded-full text-xs font-bold ${apt.urgency === 'high' ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-slate-800 text-slate-300'} capitalize">${escapeHtml(apt.urgency || 'standard')}</span>
                </div>
            </div>

            <!-- Client & Fault Details -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div class="space-y-2">
                    <span class="text-[11px] uppercase tracking-wider font-bold text-slate-400 block">Dati del Cliente</span>
                    <div class="flex items-center gap-2.5">
                        <div class="w-8 h-8 rounded-lg bg-orange-600/20 text-orange-400 flex items-center justify-center text-xs font-bold border border-orange-500/30">
                            ${escapeHtml(apt.clientName ? apt.clientName.substring(0, 2).toUpperCase() : 'CL')}
                        </div>
                        <div>
                            <div class="text-sm font-bold text-white">${escapeHtml(apt.clientName || 'Cliente')}</div>
                            <div class="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                                <i class="fa-solid fa-location-dot text-orange-400"></i> ${escapeHtml(apt.clientAddress || 'Milano Centro')}
                            </div>
                        </div>
                    </div>
                    ${apt.clientPhone && apt.clientPhone !== 'N/D' ? `
                    <div class="pt-1">
                        <a href="tel:${escapeHtml(apt.clientPhone)}" class="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 font-semibold bg-sky-500/10 hover:bg-sky-500/20 px-2.5 py-1 rounded-lg border border-sky-500/20 transition-colors">
                            <i class="fa-solid fa-phone text-[10px]"></i> Chiama: ${escapeHtml(apt.clientPhone)}
                        </a>
                    </div>` : ''}
                </div>

                <div class="space-y-2">
                    <span class="text-[11px] uppercase tracking-wider font-bold text-slate-400 block">Diagnosi Tecnica Preliminare</span>
                    <div class="text-xs text-slate-200 bg-slate-950/80 p-3 rounded-xl border border-slate-800">
                        <p class="font-medium">${escapeHtml(apt.diagnosis || apt.notes || 'Intervento di manutenzione programmato')}</p>
                        ${apt.suggestedParts ? `
                        <div class="mt-2 pt-2 border-t border-slate-800/80 text-[11px] text-amber-300 flex items-start gap-1.5">
                            <i class="fa-solid fa-screwdriver-wrench mt-0.5 text-amber-400 flex-shrink-0"></i>
                            <span><strong>Ricambi consigliati:</strong> ${escapeHtml(apt.suggestedParts)}</span>
                        </div>` : ''}
                    </div>
                </div>
            </div>

            <!-- Actions -->
            <div class="flex items-center justify-between pt-3 border-t border-slate-800 flex-wrap gap-2">
                <span class="text-[11px] text-slate-500">Ticket ID: <span class="font-mono">${escapeHtml(apt.ticketId ? apt.ticketId.substring(0, 8) : 'N/D')}...</span></span>
                <div class="flex items-center gap-2">
                    <button type="button" onclick="openScheduleTicketModal('${escapeHtml(apt.ticketId)}', '${escapeHtml(apt.date)}', '${escapeHtml(apt.timeSlot)}')" class="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1.5 active:scale-95 shadow-sm">
                        <i class="fa-solid fa-calendar-plus text-orange-400"></i> Modifica Data / Orario
                    </button>
                    <button type="button" onclick="deleteScheduleFromPage('${escapeHtml(apt.ticketId)}')" class="px-3 py-2 bg-red-600/10 hover:bg-red-600/20 text-red-400 rounded-xl text-xs font-semibold border border-red-500/20 transition-colors flex items-center gap-1.5 active:scale-95">
                        <i class="fa-solid fa-trash-can"></i> Annulla
                    </button>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

// Attach global helpers to window
window.openProSchedulePage = openProSchedulePage;
window.closeProSchedulePage = closeProSchedulePage;
window.switchSchedulePageTab = switchSchedulePageTab;
window.setPresetDays = setPresetDays;
window.filterAppointmentsList = filterAppointmentsList;
window.toggleSlotFromPage = toggleSlotFromPage;
window.deleteScheduleFromPage = deleteScheduleFromPage;
window.loadPageCalendarSlots = loadPageCalendarSlots;
window.loadPageAppointmentsList = loadPageAppointmentsList;
window.loadPageWorkingHours = loadPageWorkingHours;

// ==============================================================
// DOSSIER DI PREPARAZIONE AL RICEVIMENTO (Prof. Bonaccorsi)
// ==============================================================
function switchDossierTab(tabId) {
    document.querySelectorAll('.dossier-pane').forEach(p => p.classList.add('hidden'));
    const targetPane = document.getElementById(`dossier-pane-${tabId}`);
    if (targetPane) targetPane.classList.remove('hidden');

    document.querySelectorAll('.dossier-tab-btn').forEach(btn => {
        btn.classList.remove('border-amber-500', 'text-amber-400');
        btn.classList.add('border-transparent', 'text-slate-400');
    });

    const activeBtn = document.getElementById(`dossier-tab-btn-${tabId}`);
    if (activeBtn) {
        activeBtn.classList.remove('border-transparent', 'text-slate-400');
        activeBtn.classList.add('border-amber-500', 'text-amber-400');
    }
}
window.switchDossierTab = switchDossierTab;

function openDossierModal() {
    const modal = document.getElementById('dossier-bonaccorsi-modal');
    if (modal) modal.classList.remove('hidden');
    if (profileDropdown) profileDropdown.classList.add('hidden');
    switchDossierTab('economics');
}
window.openDossierModal = openDossierModal;

const openDossierBtn = document.getElementById('open-dossier-btn');
if (openDossierBtn) openDossierBtn.addEventListener('click', openDossierModal);

const proOpenDossierBtn = document.getElementById('pro-open-dossier-btn');
if (proOpenDossierBtn) proOpenDossierBtn.addEventListener('click', openDossierModal);

const menuDossierBtn = document.getElementById('menu-dossier-btn');
if (menuDossierBtn) menuDossierBtn.addEventListener('click', openDossierModal);

const closeDossierModalBtn = document.getElementById('close-dossier-modal-btn');
if (closeDossierModalBtn) closeDossierModalBtn.addEventListener('click', () => {
    const modal = document.getElementById('dossier-bonaccorsi-modal');
    if (modal) modal.classList.add('hidden');
});

// ==============================================================
// GARANZIA DIGITALE & HOME HEALTH REPORT (Cap. 6.4)
// Mitigazione Platform Leakage / Disintermediazione
// ==============================================================
async function openHomeHealthReport(ticketId) {
    const modal = document.getElementById('home-health-report-modal');
    const body = document.getElementById('home-health-report-body');
    if (!modal || !body) return;

    body.innerHTML = `
        <div class="py-12 text-center text-slate-400">
            <i class="fa-solid fa-spinner fa-spin text-3xl text-emerald-400 mb-3"></i>
            <p>Generazione certificato di conformità e libretto casa in corso...</p>
        </div>
    `;
    modal.classList.remove('hidden');

    try {
        const res = await fetch(`${BACKEND_URL}/api/tickets/${ticketId}/home-health-report`);
        if (!res.ok) throw new Error("Report non disponibile o ticket non trovato.");
        const data = await res.json();
        renderHomeHealthReportModal(data);
    } catch (e) {
        body.innerHTML = `
            <div class="p-4 bg-red-950/50 border border-red-500/30 rounded-xl text-red-300 text-center">
                <i class="fa-solid fa-triangle-exclamation text-2xl mb-2 text-red-400"></i>
                <p>${escapeHtml(e.message || "Impossibile caricare il certificato di garanzia.")}</p>
            </div>
        `;
    }
}
window.openHomeHealthReport = openHomeHealthReport;

function renderHomeHealthReportModal(data) {
    const body = document.getElementById('home-health-report-body');
    if (!body) return;

    const certId = data.guaranteeCertificateId || 'GR-PFX-UNKNOWN';
    const status = data.certificateStatus || 'ATTIVO';
    const isCompleted = data.isCompleted;
    const healthIndex = data.homeHealthIndex || 98;
    const homeowner = data.homeowner || {};
    const pro = data.certifiedProfessional || {};
    const tech = data.technicalIntervention || {};
    const warranty = data.digitalWarranty || {};

    body.innerHTML = `
        <!-- Certificate Stamp Box -->
        <div class="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-emerald-950/40 border border-emerald-500/50 rounded-2xl p-5 shadow-lg relative overflow-hidden">
            <div class="absolute -right-6 -bottom-6 text-9xl text-emerald-500/5 select-none pointer-events-none">
                <i class="fa-solid fa-certificate"></i>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/20 pb-3 mb-3">
                <div class="flex items-center gap-3">
                    <span class="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center text-lg font-bold">
                        <i class="fa-solid fa-award"></i>
                    </span>
                    <div>
                        <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-400 font-mono">Certificato Ufficiale di Garanzia AI</span>
                        <h4 class="text-base font-bold text-white font-mono tracking-tight">${escapeHtml(certId)}</h4>
                    </div>
                </div>
                <div>
                    <span class="px-3 py-1 rounded-full text-xs font-bold font-mono ${isCompleted ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}">
                        <i class="fa-solid ${isCompleted ? 'fa-circle-check' : 'fa-hourglass-half'} mr-1"></i> ${escapeHtml(status)}
                    </span>
                </div>
            </div>

            <!-- Health Score Bar -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                <div class="bg-slate-950/80 p-3 rounded-xl border border-slate-800">
                    <span class="text-[10px] text-slate-400 uppercase block font-semibold">Home Health Index</span>
                    <div class="flex items-baseline gap-1 mt-0.5">
                        <span class="text-2xl font-black text-emerald-400 font-mono">${healthIndex}</span>
                        <span class="text-xs text-slate-400">/ 100</span>
                    </div>
                    <span class="text-[10px] text-emerald-300 font-medium">Stato Impianti Eccellente</span>
                </div>
                <div class="bg-slate-950/80 p-3 rounded-xl border border-slate-800">
                    <span class="text-[10px] text-slate-400 uppercase block font-semibold">Copertura Garanzia</span>
                    <div class="text-2xl font-black text-white font-mono mt-0.5">12 Mesi</div>
                    <span class="text-[10px] text-slate-400">Manodopera &amp; Ricambi</span>
                </div>
                <div class="bg-slate-950/80 p-3 rounded-xl border border-slate-800">
                    <span class="text-[10px] text-slate-400 uppercase block font-semibold">Standard Tecnico</span>
                    <div class="text-base font-bold text-sky-400 font-mono mt-1">Zero Dry Runs</div>
                    <span class="text-[10px] text-slate-400">Ricambi verificati da AI</span>
                </div>
            </div>

            <!-- Intervento e Ricambi -->
            <div class="space-y-2.5 text-xs">
                <div class="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 space-y-1.5">
                    <div class="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800/80 pb-1.5">
                        <span><strong>Immobile:</strong> ${escapeHtml(homeowner.address || 'Milano Centro (CAP 20121)')}</span>
                        <span><strong>Data:</strong> ${escapeHtml(tech.executionDate || 'Recente')}</span>
                    </div>
                    <p class="text-slate-200"><strong>Diagnosi Certificata:</strong> ${escapeHtml(tech.diagnosis || 'Intervento qualificato')}</p>
                    <p class="text-amber-300 font-mono text-[11px]"><strong>Ricambi Installati (Zero Dry Runs):</strong> ${escapeHtml(tech.installedPartsZeroDryRuns || 'Standard CE')}</p>
                    <p class="text-slate-400 text-[11px]"><strong>Professionista Certificato:</strong> ${escapeHtml(pro.company || pro.name || 'Tecnico Autorizzato')} (Reliability Score: ${pro.reliabilityScore || '5.0'})</p>
                </div>
            </div>

            <!-- Anti-Disintermediation Clause (Bonaccorsi Modulo 3 & Cap. 6.4) -->
            <div class="mt-4 p-3.5 bg-slate-950/90 border border-amber-500/40 rounded-xl">
                <div class="flex items-center gap-2 mb-1 text-amber-400 font-bold text-[11px] uppercase tracking-wider">
                    <i class="fa-solid fa-shield-halved"></i> Clausola Anti-Disintermediazione (Prof. Bonaccorsi - Cap. 6.4)
                </div>
                <p class="text-[11px] text-slate-300 leading-relaxed">
                    ${escapeHtml(warranty.antiDisintermediationClause || "La presente Garanzia Digitale di 12 Mesi e il Libretto Sanitario Impianti hanno valore legale e contrattuale ESCLUSIVAMENTE se la transazione e l'intervento risultano registrati e conclusi all'interno della piattaforma Problem-Fix AI. Accordi privati al di fuori della piattaforma invalidano immediatamente ogni garanzia e tutela assicurativa.")}
                </p>
            </div>
        </div>
    `;
}

async function openUserHomeHealthPassport() {
    if (!currentUser) return;
    const modal = document.getElementById('home-health-report-modal');
    const body = document.getElementById('home-health-report-body');
    if (!modal || !body) return;

    if (profileDropdown) profileDropdown.classList.add('hidden');
    modal.classList.remove('hidden');
    body.innerHTML = `
        <div class="py-12 text-center text-slate-400">
            <i class="fa-solid fa-spinner fa-spin text-3xl text-emerald-400 mb-3"></i>
            <p>Caricamento Libretto Sanitario Impianti della Casa...</p>
        </div>
    `;

    try {
        const res = await fetch(`${BACKEND_URL}/api/user/${currentUser}/home-health-passport`);
        if (!res.ok) throw new Error("Impossibile recuperare il libretto sanitario.");
        const data = await res.json();
        renderHomeHealthPassportModal(data);
    } catch (e) {
        body.innerHTML = `
            <div class="p-4 bg-red-950/50 border border-red-500/30 rounded-xl text-red-300 text-center">
                <i class="fa-solid fa-triangle-exclamation text-2xl mb-2 text-red-400"></i>
                <p>${escapeHtml(e.message || "Errore nel caricamento del passaporto.")}</p>
            </div>
        `;
    }
}
window.openUserHomeHealthPassport = openUserHomeHealthPassport;

function renderHomeHealthPassportModal(data) {
    const body = document.getElementById('home-health-report-body');
    if (!body) return;

    const warranties = data.warranties || [];
    const warrantiesHtml = warranties.length > 0 ? warranties.map(w => `
        <div class="bg-slate-950/70 border border-slate-800 p-3.5 rounded-xl flex items-center justify-between gap-3 text-xs">
            <div>
                <div class="flex items-center gap-2 mb-1">
                    <span class="font-mono font-bold text-emerald-400">${escapeHtml(w.warrantyId)}</span>
                    <span class="text-[10px] text-slate-400 font-semibold uppercase">${escapeHtml(w.category)}</span>
                </div>
                <p class="text-slate-200 font-medium">${escapeHtml(w.diagnosis)}</p>
                <span class="text-[11px] text-amber-300/90 font-mono block mt-1">Ricambi: ${escapeHtml(w.parts || 'Standard')}</span>
            </div>
            <div class="text-right flex-shrink-0">
                <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${w.isCovered ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-400'}">
                    ${w.isCovered ? '<i class=\"fa-solid fa-check mr-1\"></i> Copertura Attiva' : 'In Corso'}
                </span>
                <span class="text-[10px] text-slate-500 block mt-1">${escapeHtml(w.professional)}</span>
            </div>
        </div>
    `).join('') : '<p class="text-center text-slate-500 py-4">Nessun intervento registrato nel libretto sanitario.</p>';

    body.innerHTML = `
        <div class="space-y-4">
            <div class="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-emerald-950/40 border border-emerald-500/40 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div class="flex items-center gap-3.5">
                    <span class="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-2xl border border-emerald-500/30">
                        <i class="fa-solid fa-house-chimney-medical"></i>
                    </span>
                    <div>
                        <h4 class="text-base font-bold text-white tracking-tight">Libretto Sanitario Impianti (Home Health Passport)</h4>
                        <p class="text-xs text-slate-400">${escapeHtml(data.propertyAddress || 'Milano Centro (CAP 20121)')}</p>
                    </div>
                </div>
                <div class="text-right font-mono bg-slate-950/80 px-4 py-2.5 rounded-xl border border-slate-800">
                    <span class="text-[10px] text-slate-400 uppercase block font-sans">Indice Salute Casa</span>
                    <span class="text-2xl font-black text-emerald-400">${data.homeHealthIndex || 98} / 100</span>
                </div>
            </div>

            <div class="space-y-2.5">
                <div class="flex items-center justify-between text-xs font-semibold uppercase text-slate-400 px-1">
                    <span>Storico Garanzie &amp; Interventi Certificati (${warranties.length})</span>
                    <span class="text-emerald-400 font-mono">${data.activeWarrantiesCount || 0} Garanzie Attive 12 Mesi</span>
                </div>
                <div class="space-y-2 max-h-72 overflow-y-auto pr-1">${warrantiesHtml}</div>
            </div>

            <div class="p-3.5 bg-slate-950/90 border border-amber-500/40 rounded-xl text-[11px] text-slate-300 leading-relaxed">
                <strong class="text-amber-400 block mb-0.5"><i class="fa-solid fa-lock mr-1"></i> Protezione e Continuità della Garanzia</strong>
                Ogni riparazione e ricambio registrati su Problem-Fix AI mantengono la validità legale della garanzia e del fascicolo dell'immobile. Gli interventi svolti privatamente fuori piattaforma decadono da qualsiasi responsabilità e tutela assicurativa (Cap. 6.4).
            </div>
        </div>
    `;
}

const openHomeHealthBtn = document.getElementById('open-home-health-btn');
if (openHomeHealthBtn) openHomeHealthBtn.addEventListener('click', openUserHomeHealthPassport);

const menuHomeHealthBtn = document.getElementById('menu-home-health-btn');
if (menuHomeHealthBtn) menuHomeHealthBtn.addEventListener('click', openUserHomeHealthPassport);