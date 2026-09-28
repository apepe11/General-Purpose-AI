let currentUser = null;
        let currentAccountType = null;
        let isAuthModeLogin = true;
        let userFavorites = [];
        let ratingTargetId = null;
        let currentRating = 0;
        const BACKEND_URL = (window.location.origin && window.location.origin.startsWith('http')) ? window.location.origin : 'http://localhost:5050';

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
            
            // Update main titles and submit button
            document.getElementById('auth-title').textContent = isAuthModeLogin ? "Login" : "Register";
            document.getElementById('auth-submit-btn').textContent = isAuthModeLogin ? "Sign In" : "Sign Up";
            
            // --- QUESTE SONO LE DUE RIGHE MANCANTI CHE RISOLVONO IL BUG ---
            document.getElementById('auth-toggle-text').textContent = isAuthModeLogin ? "Don't have an account?" : "Already have an account?";
            document.getElementById('auth-toggle-btn').textContent = isAuthModeLogin ? "Sign Up" : "Sign In";
            
            // Show/Hide fields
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
                
                if (currentAccountType === 'professional') {
                    proDashboard.classList.remove('hidden');
                    loadProDashboard();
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

        // Handlers: Logout
        const handleLogout = () => {
            currentUser = null; currentAccountType = null;
            if (typeof cancelRecording === 'function') cancelRecording();
            document.querySelectorAll('.voice-audio-element').forEach(a => a.pause());
            appContainer.classList.add('hidden'); proDashboard.classList.add('hidden');
            const adminModal = document.getElementById('admin-modal');
            if (adminModal) adminModal.classList.add('hidden');
            landingPage.classList.remove('hidden');
        };

        // --- ADMIN PANEL LOGIC ---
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
        // Logout via Profile Dropdown (Homeowner)
        const logoutBtn = document.getElementById('logout-btn');
        if(logoutBtn) logoutBtn.addEventListener('click', handleLogout);
        // Logout via Dashboard (Pro)
        const proLogoutBtn = document.getElementById('pro-logout-btn');
        if(proLogoutBtn) proLogoutBtn.addEventListener('click', handleLogout);

        // --- HOMEOWNER: Profile Settings ---
        const profileMenuBtn = document.getElementById('profile-menu-btn');
        const profileDropdown = document.getElementById('profile-dropdown');
        const openProfileBtn = document.getElementById('open-profile-btn');
        const profileModal = document.getElementById('profile-modal');
        const profileForm = document.getElementById('profile-form');
        
        if (profileMenuBtn) {
            profileMenuBtn.addEventListener('click', (e) => { e.stopPropagation(); profileDropdown.classList.toggle('hidden'); });
            document.addEventListener('click', (e) => { if (!profileMenuBtn.contains(e.target) && !profileDropdown.contains(e.target)) profileDropdown.classList.add('hidden'); });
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

                    // Avatar & Badge
                    const avatarCircle = document.getElementById('prof-avatar-circle');
                    const displayNameEl = document.getElementById('prof-display-name');
                    const accountBadge = document.getElementById('prof-account-badge');
                    const usernameTag = document.getElementById('prof-username-tag');
                    const zoneCityBadge = document.getElementById('prof-zone-city-badge');

                    let displayName = '';
                    let initials = '';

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
                        displayName = 'Administrator System';
                        initials = 'A';
                        accountBadge.textContent = 'Amministratore';
                        accountBadge.className = 'px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-sky-500/20 text-sky-400 border border-sky-500/30';
                    }

                    if (displayNameEl) displayNameEl.textContent = displayName;
                    if (avatarCircle) avatarCircle.innerHTML = initials ? initials.toUpperCase() : '<i class="fa-solid fa-user"></i>';
                    if (usernameTag) usernameTag.textContent = `@${data.username}`;
                    if (zoneCityBadge) zoneCityBadge.textContent = `${data.zone || 'Milano Centro'}, ${data.city || 'Milano'}`;

                    // Toggle fields
                    document.getElementById('prof-homeowner-fields').classList.toggle('hidden', !isHome);
                    document.getElementById('prof-professional-fields').classList.toggle('hidden', !isPro);

                    // Stats bar
                    const st = data.stats || {};
                    const col1Label = document.getElementById('stat-col1-label');
                    const col1Val = document.getElementById('stat-col1-val');
                    const col2Label = document.getElementById('stat-col2-label');
                    const col2Val = document.getElementById('stat-col2-val');
                    const col3Label = document.getElementById('stat-col3-label');
                    const col3Val = document.getElementById('stat-col3-val');

                    if (isHome) {
                        col1Label.textContent = 'Richieste / Ticket';
                        col1Val.textContent = st.totalTickets ?? 0;
                        col2Label.textContent = 'Lavori Eseguiti';
                        col2Val.textContent = st.totalInterventions ?? 0;
                        col3Label.textContent = 'Tecnici Preferiti';
                        col3Val.textContent = st.totalFavorites ?? 0;
                    } else if (isPro) {
                        col1Label.textContent = 'Reliability Score';
                        col1Val.textContent = `${(st.reliabilityScore ?? 5.0).toFixed(2)} ★`;
                        col2Label.textContent = 'Qualità (60%)';
                        col2Val.textContent = `${(st.avgQuality ?? 5.0).toFixed(1)} ★`;
                        col3Label.textContent = 'Lavori Totali';
                        col3Val.textContent = st.totalJobs ?? 0;
                    } else {
                        col1Label.textContent = 'Utenti nel DB';
                        col1Val.textContent = st.totalUsers ?? 0;
                        col2Label.textContent = 'Ticket Totali';
                        col2Val.textContent = st.totalTickets ?? 0;
                        col3Label.textContent = 'Database';
                        col3Val.textContent = 'SQLite';
                    }

                    // Populate inputs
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
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                const resData = await res.json();
                if (res.ok) {
                    profileMsg.className = "p-3.5 rounded-xl text-xs text-center font-medium bg-emerald-950/60 text-emerald-300 border border-emerald-500/40 block";
                    profileMsg.textContent = "Profilo aggiornato con successo!";
                    setTimeout(() => {
                        profileModal.classList.add('hidden');
                        profileMsg.classList.add('hidden');
                    }, 1400);
                } else {
                    profileMsg.className = "p-3.5 rounded-xl text-xs text-center font-medium bg-red-950/60 text-red-300 border border-red-500/40 block";
                    profileMsg.textContent = resData.error || "Errore durante il salvataggio.";
                }
            } catch (err) {
                profileMsg.className = "p-3.5 rounded-xl text-xs text-center font-medium bg-red-950/60 text-red-300 border border-red-500/40 block";
                profileMsg.textContent = "Errore di connessione al server.";
            } finally {
                saveBtn.disabled = false;
                saveBtn.innerHTML = originalBtnHtml;
            }
        });

        // Account Deletion
        document.getElementById('delete-account-btn').addEventListener('click', async () => {
            if (!confirm("Sei assolutamente sicuro di voler eliminare il tuo account? Questa azione è irreversibile e rimuoverà tutti i tuoi ticket e chat.")) return;
            profileModal.classList.add('hidden');
            try {
                const res = await fetch(`${BACKEND_URL}/profile/${currentUser}`, { method: 'DELETE' });
                if (res.ok) handleLogout();
            } catch (e) { alert("Errore durante l'eliminazione dell'account."); }
        });

        // --- HOMEOWNER: Find Professionals ---
        const prosModal = document.getElementById('pros-modal');
        document.getElementById('open-pros-btn').addEventListener('click', () => {
            prosModal.classList.remove('hidden'); loadFavorites().then(() => loadProfessionals());
        });
        document.getElementById('close-pros-btn').addEventListener('click', () => prosModal.classList.add('hidden'));

        // --- HOMEOWNER: I Miei Ticket (Tabella Ordini Utente) ---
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
        if (refreshUserTicketsBtn) {
            refreshUserTicketsBtn.addEventListener('click', loadUserTickets);
        }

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
                    if (st === 'confirmed') {
                        statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Confermato</span>';
                    } else if (st === 'in_progress') {
                        statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">In Corso</span>';
                    } else if (st === 'completed') {
                        statusBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">Completato</span>';
                    }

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
                        </td>
                        <td class="p-3.5 text-right whitespace-nowrap">
                            <button onclick="openProsWithCategory('${escapeHtml(t.category || '')}')" class="px-2.5 py-1 bg-orange-600/80 hover:bg-orange-600 text-white rounded-lg text-[11px] font-semibold transition-all inline-flex items-center gap-1 shadow">
                                <i class="fa-solid fa-user-plus text-[10px]"></i> Assegna
                            </button>
                        </td>
                    `;
                    tableBody.appendChild(row);
                });
            } catch (err) {
                console.error("Errore caricamento ticket utente:", err);
            }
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
                                <button onclick="openRatingModal('${p.id}', '${escapedName}')" class="text-xs bg-orange-600/20 text-orange-400 border border-orange-500/30 px-2.5 py-1 rounded-lg hover:bg-orange-600 hover:text-white transition-colors font-medium">Valuta</button>
                                <button onclick="toggleFavorite('${p.id}')" class="text-lg transition-colors ${isFav ? 'text-red-500' : 'text-slate-500 hover:text-red-400'}"><i class="fa-${isFav ? 'solid' : 'regular'} fa-heart"></i></button>
                            </div>
                        </div>

                        <!-- Reliability Score Badge -->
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

                    <div class="pt-2 border-t border-slate-700/50 flex items-center justify-between text-[11px]">
                        <span class="text-emerald-400 font-medium flex items-center gap-1">
                            <i class="fa-solid fa-bolt"></i> Reperibilità &lt; 5 min garantita
                        </span>
                        <span class="text-slate-500 uppercase tracking-wider font-semibold">${p.zone || 'Milano Centro'}</span>
                    </div>
                `;
                container.appendChild(card);
            });
        }

        window.toggleFavorite = async function(profId) {
            const isFav = userFavorites.some(f => f.id === profId);
            try {
                const res = await fetch(`${BACKEND_URL}/favorites/${currentUser}`, {
                    method: isFav ? 'DELETE' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ professionalId: profId })
                });
                if (res.ok) { await loadFavorites(); loadProfessionals(); }
            } catch (e) { }
        };

        // --- HOMEOWNER: Dynamic Reputation Rating System ---
        const ratingModal = document.getElementById('rating-modal');
        let currentQualityRating = 5;
        let currentPunctualityRating = 5;

        function updateRatingPreview() {
            const qualBadge = document.getElementById('quality-score-badge');
            const punctBadge = document.getElementById('punctuality-score-badge');
            const liveScore = document.getElementById('live-calc-score');

            if (qualBadge) qualBadge.textContent = `${currentQualityRating}.0 ★`;
            if (punctBadge) punctBadge.textContent = `${currentPunctualityRating}.0 ★`;

            const score = ((currentQualityRating * 0.6) + (currentPunctualityRating * 0.4)).toFixed(2);
            if (liveScore) liveScore.textContent = score;

            // Aggiorna classi stelle qualità
            document.querySelectorAll('#star-quality-container i').forEach(s => {
                const v = parseInt(s.dataset.value);
                if (v <= currentQualityRating) {
                    s.classList.add('text-orange-500');
                    s.classList.remove('text-slate-600');
                } else {
                    s.classList.remove('text-orange-500');
                    s.classList.add('text-slate-600');
                }
            });

            // Aggiorna classi stelle puntualità
            document.querySelectorAll('#star-punctuality-container i').forEach(s => {
                const v = parseInt(s.dataset.value);
                if (v <= currentPunctualityRating) {
                    s.classList.add('text-orange-500');
                    s.classList.remove('text-slate-600');
                } else {
                    s.classList.remove('text-orange-500');
                    s.classList.add('text-slate-600');
                }
            });
        }

        window.openRatingModal = function(profId, profName) {
            ratingTargetId = profId;
            currentQualityRating = 5;
            currentPunctualityRating = 5;
            document.getElementById('rating-target-name').textContent = profName || 'Professionista';
            document.getElementById('rating-desc').value = '';
            updateRatingPreview();
            ratingModal.classList.remove('hidden');
        };

        const closeRatingBtn = document.getElementById('close-rating-btn');
        if (closeRatingBtn) closeRatingBtn.addEventListener('click', () => ratingModal.classList.add('hidden'));

        // Click stelle qualità
        document.querySelectorAll('#star-quality-container i').forEach(star => {
            star.addEventListener('click', (e) => {
                currentQualityRating = parseInt(e.target.dataset.value);
                updateRatingPreview();
            });
        });

        // Click stelle puntualità
        document.querySelectorAll('#star-punctuality-container i').forEach(star => {
            star.addEventListener('click', (e) => {
                currentPunctualityRating = parseInt(e.target.dataset.value);
                updateRatingPreview();
            });
        });

        const submitRatingBtn = document.getElementById('submit-rating-btn');
        if (submitRatingBtn) {
            submitRatingBtn.addEventListener('click', async () => {
                if (!ratingTargetId) return;
                const desc = document.getElementById('rating-desc').value.trim();
                
                try {
                    const res = await fetch(`${BACKEND_URL}/interventions`, {
                        method: 'POST', 
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ 
                            professionalId: ratingTargetId, 
                            homeownerId: currentUser, 
                            qualityRating: currentQualityRating, 
                            punctualityRating: currentPunctualityRating, 
                            description: desc 
                        })
                    });
                    if (res.ok) { 
                        ratingModal.classList.add('hidden'); 
                        loadProfessionals(); 
                    } else {
                        alert("Errore nell'invio della recensione");
                    }
                } catch (e) { 
                    alert("Errore invio valutazione: " + e.message); 
                }
            });
        }

        // --- PROFESSIONAL: Dashboard Loader & Work Orders ---
        window.updateTicketStatus = async function(ticketId, newStatus) {
            if (newStatus === 'rejected') {
                const ok = confirm("Attenzione: rifiutare un ordine di lavoro applica una penalità di -0.2 punti al tuo Reliability Score, riducendo la visibilità e le assegnazioni future. Confermi il rifiuto?");
                if (!ok) return;
            }
            
            try {
                const res = await fetch(`${BACKEND_URL}/api/tickets/${ticketId}/status`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: newStatus, professionalId: currentUser })
                });
                if (res.ok) {
                    await loadProDashboard();
                } else {
                    alert("Errore aggiornamento stato ticket");
                }
            } catch (e) {
                alert("Errore di connessione: " + e.message);
            }
        };

        const proRefreshBtn = document.getElementById('pro-refresh-btn');
        if (proRefreshBtn) proRefreshBtn.addEventListener('click', loadProDashboard);

        async function loadProDashboard() {
            if (!currentUser) return;
            try {
                const res = await fetch(`${BACKEND_URL}/dashboard/${currentUser}`);
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Errore caricamento');
                
                // Profilo
                const prof = data.profile || {};
                const compEl = document.getElementById('pro-dash-company-name');
                if (compEl) compEl.textContent = prof.companyName || prof.username || 'Pro Dashboard';
                const catEl = document.getElementById('pro-dash-category-badge');
                if (catEl) catEl.textContent = prof.serviceType || 'Specialista Tecnico';
                const cityEl = document.getElementById('pro-dash-city-label');
                if (cityEl) {
                    cityEl.innerHTML = `<i class="fa-solid fa-location-dot text-orange-500"></i> Area Pilota: <strong class="text-slate-200">${prof.zone || 'Milano Centro'} (${prof.city || 'Milano'})</strong>`;
                }

                // Metriche Reliability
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

                // Ticket / Work Orders
                const tickets = data.tickets || [];
                const countBadge = document.getElementById('dash-ticket-count-badge');
                const activeTickets = tickets.filter(t => t.status === 'pending' || t.status === 'in_progress');
                if (countBadge) countBadge.textContent = `${activeTickets.length} Attivi`;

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
                        let statusBadge = '';
                        let actionButtons = '';

                        if (t.status === 'pending') {
                            statusBadge = '<span class="px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center gap-1"><i class="fa-solid fa-hourglass-start"></i> In Attesa di Accettazione</span>';
                            actionButtons = `
                                <button onclick="updateTicketStatus('${t.id}', 'in_progress')" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all flex items-center gap-1.5">
                                    <i class="fa-solid fa-check"></i> Accetta Intervento (Rispetta SLA 5 min)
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

                        // Ricambi consigliati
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
                                        <span class="px-2.5 py-0.5 rounded text-xs font-bold bg-orange-600/20 text-orange-400 border border-orange-500/30 uppercase tracking-wider">${t.category}</span>
                                        <span class="px-2.5 py-0.5 rounded text-xs font-bold bg-red-500/20 text-red-400 border border-red-500/30 flex items-center gap-1">
                                            <i class="fa-solid fa-fire"></i> Urgenza: ${t.urgency}
                                        </span>
                                    </div>
                                    <span class="text-xs text-slate-500 font-mono">${dateStr}</span>
                                </div>

                                <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div class="md:col-span-2">
                                        <!-- Diagnosi Tecnica Gemini AI -->
                                        <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-4">
                                            <div class="flex items-center gap-2 text-xs font-bold text-orange-400 uppercase tracking-wider mb-2">
                                                <i class="fa-solid fa-wand-magic-sparkles text-orange-500"></i>
                                                <span>Diagnosi Tecnica Preliminare (Problem-Fix AI)</span>
                                            </div>
                                            <p class="text-sm text-slate-200 leading-relaxed font-sans">
                                                ${t.diagnosis}
                                            </p>
                                        </div>

                                        ${partsHtml}
                                    </div>

                                    <!-- Dati Cliente & Logistica -->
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
                                        </div>
                                    </div>
                                </div>
                            </div>
                        `;
                    });
                }

                // Cronologia Interventi con split Qualità (60%) e Puntualità (40%)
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
            } catch (e) { 
                console.error("Error loading pro dashboard:", e); 
            }
        }
        
        // --- CHAT & GEMINI 3.8 FLASH INTEGRATION ---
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
            const s = Math.floor(seconds || 0);
            const m = Math.floor(s / 60);
            const rem = s % 60;
            return `${m}:${rem < 10 ? '0' : ''}${rem}`;
        }

        function escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text || '';
            return div.innerHTML;
        }

        function stripMarkdown(text) {
            if (!text) return '';
            return text
                .replace(/```[\s\S]*?```/g, '')
                .replace(/`([^`]+)`/g, '$1')
                .replace(/\*\*([^*]+)\*\*/g, '$1')
                .replace(/\*([^*]+)\*/g, '$1')
                .replace(/^#+\s+/gm, '')
                .replace(/^[-*]\s+/gm, '')
                .replace(/^\d+\.\s+/gm, '')
                .trim();
        }

        function formatMarkdown(text) {
            if (!text) return '';
            let s = escapeHtml(text);
            // Code blocks
            s = s.replace(/```([\s\S]*?)```/g, '<pre class="bg-black/40 border border-slate-700/60 p-3 rounded-lg text-xs font-mono my-2 overflow-x-auto text-amber-300"><code>$1</code></pre>');
            // Inline code
            s = s.replace(/`([^`]+)`/g, '<code class="bg-black/30 px-1.5 py-0.5 rounded text-xs font-mono text-orange-300">$1</code>');
            // Bold
            s = s.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-semibold text-white">$1</strong>');
            // Italic
            s = s.replace(/\*([^*]+)\*/g, '<em class="italic text-slate-200">$1</em>');
            // Headers
            s = s.replace(/^### (.*$)/gim, '<h4 class="font-bold text-base text-orange-400 mt-2 mb-1">$1</h4>');
            s = s.replace(/^## (.*$)/gim, '<h3 class="font-bold text-lg text-orange-400 mt-3 mb-1">$1</h3>');
            // Unordered list items
            s = s.replace(/^\s*[\-\*]\s+(.*)$/gim, '<li class="ml-4 list-disc text-slate-200">$1</li>');
            // Ordered list items
            s = s.replace(/^\s*(\d+)\.\s+(.*)$/gim, '<li class="ml-4 list-decimal text-slate-200" value="$1">$2</li>');
            // Paragraph breaks
            s = s.replace(/\n\n+/g, '<div class="h-2"></div>');
            s = s.replace(/\n/g, '<br>');
            return s;
        }

        function speakText(text) {
            // TTS rimosso su richiesta
        }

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
            let serviceFilter = '';
            const catLower = (category || '').toLowerCase();
            if (catLower.includes('idraul')) serviceFilter = 'plumber';
            else if (catLower.includes('elettr')) serviceFilter = 'electrician';
            else if (catLower.includes('giardin') || catLower.includes('verde') || catLower.includes('siep') || catLower.includes('prat')) serviceFilter = 'gardener';
            else if (catLower.includes('murat') || catLower.includes('edil') || catLower.includes('intonac')) serviceFilter = 'mason';
            else if (catLower.includes('tv') || catLower.includes('antenn') || catLower.includes('smart tv') || catLower.includes('satellite')) serviceFilter = 'tv_technician';
            else if (catLower.includes('falegn') || catLower.includes('fabbro')) serviceFilter = 'carpenter';
            else if (catLower.includes('tinteg') || catLower.includes('pittur')) serviceFilter = 'painter';

            const prosFilterEl = document.getElementById('pros-filter');
            if (prosFilterEl && serviceFilter) {
                prosFilterEl.value = serviceFilter;
            }

            const userTicketsModal = document.getElementById('user-tickets-modal');
            if (userTicketsModal) userTicketsModal.classList.add('hidden');
            if (prosModal) {
                prosModal.classList.remove('hidden');
                loadFavorites().then(() => loadProfessionals());
            }
        };

        window.confirmUserTicket = async function(cardId, encodedTicketJson) {
            if (!currentUser) {
                alert("Effettua il login per confermare e registrare il ticket.");
                return;
            }

            const cardEl = document.getElementById(cardId);
            const btn = cardEl ? cardEl.querySelector('.confirm-ticket-btn') : null;

            let ticket = null;
            try {
                ticket = JSON.parse(decodeURIComponent(encodedTicketJson));
            } catch (e) {
                console.error("Errore parse ticket JSON:", e);
                alert("Errore lettura dati del ticket.");
                return;
            }

            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-spinner animate-spin"></i> Registrazione in corso...';
            }

            try {
                const res = await fetch(`${BACKEND_URL}/api/tickets`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userId: currentUser,
                        jobId: ticket.job_id || null,
                        category: ticket.category || 'Manutenzione',
                        zone: ticket.zone || 'Milano Centro',
                        diagnosis: ticket.technical_diagnosis || 'Intervento qualificato via triage AI',
                        suggestedParts: ticket.suggested_parts || '',
                        suggestedTools: ticket.suggested_tools || '',
                        urgency: ticket.urgency || 'Standard',
                        status: 'confirmed'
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
                                <i class="fa-solid fa-circle-check text-emerald-400 text-base"></i>
                                Ticket #${shortId} Confermato & Aggiunto ai tuoi Ticket!
                            </span>
                            <div class="flex items-center gap-2 w-full sm:w-auto">
                                <button onclick="openProsWithCategory('${escapeHtml(ticket.category || '')}')" class="flex-1 sm:flex-initial px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg shadow transition-all flex items-center justify-center gap-1.5">
                                    <i class="fa-solid fa-magnifying-glass"></i> Trova Tecnico (&lt; 5 min)
                                </button>
                                <button onclick="document.getElementById('open-user-tickets-btn').click()" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition-colors">
                                    I miei Ticket
                                </button>
                            </div>
                        </div>
                    `;
                }

                // Aggiorna tabella e badge ticket dell'utente
                await loadUserTickets();

            } catch (err) {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Riprova Conferma Ticket';
                }
                alert("Errore durante la registrazione del ticket: " + err.message);
            }
        };

        // Mantieni retrocompatibilità per confirmAndDispatchTicket
        window.confirmAndDispatchTicket = window.confirmUserTicket;

        function appendAiMessage(text, shouldSpeak = true, ticket = null, availableJobs = []) {
            removeAiLoading();

            // Se ticket non è passato direttamente come parametro, verifica se è presente nel testo
            if (!ticket && typeof text === 'string') {
                const jsonMatch = text.match(/```(?:ticket_json|json)?\s*(\{[\s\S]*?\})\s*```/i);
                if (jsonMatch) {
                    try {
                        const parsed = JSON.parse(jsonMatch[1]);
                        if (parsed.category || parsed.technical_diagnosis || parsed.urgency) {
                            ticket = parsed;
                            text = (text.slice(0, jsonMatch.index) + '\n\n' + text.slice(jsonMatch.index + jsonMatch[0].length)).trim();
                        }
                    } catch (e) {}
                }
            }

            const formatted = formatMarkdown(text);
            let ticketCardHtml = '';

            if (ticket) {
                let urgencyBadgeClass = "bg-amber-500/20 text-amber-400 border border-amber-500/30";
                const urg = (ticket.urgency || '').toLowerCase();
                if (urg.includes('emergenza') || urg.includes('2h')) {
                    urgencyBadgeClass = "bg-red-500/20 text-red-400 border border-red-500/30";
                } else if (urg.includes('programmabile')) {
                    urgencyBadgeClass = "bg-blue-500/20 text-blue-400 border border-blue-500/30";
                }

                const ticketIdAttr = 'ticket-card-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
                const encodedJson = encodeURIComponent(JSON.stringify(ticket));

                // Costruisci elenco lavori disponibili da jobs.json
                let jobsSectionHtml = '';
                const jobListToRender = (availableJobs && availableJobs.length > 0) ? availableJobs : [];
                
                // Se non c'è availableJobs ma c'è matched_job_title o job_id nel ticket
                if (jobListToRender.length === 0 && (ticket.job_id || ticket.matched_job_title)) {
                    jobListToRender.push({
                        id: ticket.job_id || 'catalog-matched',
                        title: ticket.matched_job_title || ticket.technical_diagnosis,
                        category: ticket.category || 'Manutenzione',
                        urgency: ticket.urgency || 'Standard',
                        is_matched: true
                    });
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
                                    <span class="text-[10px] font-bold text-sky-300 bg-sky-900/60 px-2 py-1 rounded-lg border border-sky-700/50 whitespace-nowrap">
                                        Disponibile
                                    </span>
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
                            <div class="space-y-2 max-h-44 overflow-y-auto pr-1">
                                ${jobsCardsHtml}
                            </div>
                        </div>
                    `;
                }

                ticketCardHtml = `
                    <div id="${ticketIdAttr}" class="mt-4 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-orange-500/50 rounded-2xl p-5 shadow-2xl text-left relative overflow-hidden">
                        <div class="absolute -right-6 -bottom-6 text-8xl text-orange-500/5 select-none pointer-events-none">
                            <i class="fa-solid fa-clipboard-check"></i>
                        </div>

                        <!-- Header Scheda Ticket -->
                        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-3">
                            <div class="flex items-center gap-2.5">
                                <span class="w-8 h-8 rounded-lg bg-orange-600/20 text-orange-500 flex items-center justify-center text-sm border border-orange-500/30 shadow">
                                    <i class="fa-solid fa-clipboard-check"></i>
                                </span>
                                <div>
                                    <h4 class="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                                        Riepilogo Scheda Ticket (Triage AI)
                                    </h4>
                                    <span class="text-[11px] text-orange-400 font-semibold">${escapeHtml(ticket.category || 'Manutenzione')} • Area: <strong class="text-slate-200">${escapeHtml(ticket.zone || 'Milano Centro')}</strong></span>
                                </div>
                            </div>
                            <div>
                                <span class="px-2.5 py-1 rounded-full text-xs font-bold border ${urgencyBadgeClass} flex items-center gap-1">
                                    <i class="fa-solid fa-fire"></i> ${escapeHtml(ticket.urgency || 'Standard')}
                                </span>
                            </div>
                        </div>

                        <!-- Diagnosi Tecnica -->
                        <div class="mb-3">
                            <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                                <i class="fa-solid fa-stethoscope text-orange-500 mr-1"></i> Diagnosi Tecnica Presunta:
                            </span>
                            <p class="text-sm text-slate-100 font-medium bg-slate-800/70 p-3 rounded-xl border border-slate-700/60 leading-relaxed font-sans">
                                ${escapeHtml(ticket.technical_diagnosis || '')}
                            </p>
                        </div>

                        <!-- Materiali e Ricambi Raccomandati (Zero Dry Runs) -->
                        <div class="mb-4">
                            <span class="text-xs font-semibold text-amber-400 uppercase tracking-wider block mb-1">
                                <i class="fa-solid fa-screwdriver-wrench mr-1"></i> Ricambi & Materiali Raccomandati (Zero Dry Runs):
                            </span>
                            <div class="bg-amber-950/20 border border-amber-500/30 p-3.5 rounded-xl">
                                <p class="text-xs font-mono text-amber-200 leading-relaxed">
                                    ${escapeHtml(ticket.suggested_parts || 'Ricambi standard per la categoria')}
                                </p>
                                ${ticket.suggested_tools ? `
                                    <p class="text-[11px] font-mono text-slate-300 mt-2 pt-2 border-t border-amber-500/20">
                                        <strong class="text-amber-400">Attrezzatura consigliata:</strong> ${escapeHtml(ticket.suggested_tools)}
                                    </p>
                                ` : ''}
                            </div>
                        </div>

                        <!-- Sezione Lavori Disponibili nel Catalogo (jobs.json) -->
                        ${jobsSectionHtml}

                        <!-- Footer Azione e Conferma Ticket -->
                        <div class="pt-3 border-t border-slate-800 flex flex-col gap-2">
                            <div class="flex flex-col sm:flex-row items-center justify-between gap-3">
                                <div class="text-[11px] text-slate-400 flex items-center gap-1.5">
                                    <i class="fa-solid fa-bolt text-emerald-400"></i>
                                    <span>Reperibilità garantita &lt; 5 min nell'Area Pilota</span>
                                </div>
                                <div class="flex items-center gap-2 w-full sm:w-auto">
                                    <button type="button" onclick="toggleJsonView('${ticketIdAttr}')" class="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700 transition-colors flex items-center gap-1.5">
                                        <i class="fa-solid fa-code text-orange-400"></i> JSON
                                    </button>
                                    <button type="button" onclick="confirmUserTicket('${ticketIdAttr}', '${encodedJson}')" class="confirm-ticket-btn flex-1 sm:flex-initial px-5 py-2.5 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 active:scale-95 text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-[0_0_18px_rgba(234,88,12,0.4)] transition-all flex items-center justify-center gap-2">
                                        <i class="fa-solid fa-circle-check"></i>
                                        <span>Conferma Ticket</span>
                                    </button>
                                </div>
                            </div>
                            <!-- JSON Block collassabile -->
                            <pre id="json-${ticketIdAttr}" class="hidden mt-2 p-3 bg-slate-950 border border-slate-800 rounded-xl text-[11px] font-mono text-emerald-400 overflow-x-auto select-all leading-relaxed">${escapeHtml(JSON.stringify({ ticket, available_jobs: jobListToRender }, null, 2))}</pre>
                        </div>
                    </div>
                `;
            }

            const aiBubble = `
                <div class="flex justify-start">
                    <div class="max-w-[85%] sm:max-w-[75%] px-5 py-4 rounded-2xl shadow-sm chat-bubble-ai flex flex-col gap-2">
                        <span class="flex items-center gap-2 text-orange-400 text-xs font-semibold uppercase tracking-wider">
                            <i class="fa-solid fa-toolbox"></i> Problem-Fix AI (Conversational Triage)
                        </span>
                        <div class="text-slate-100 text-sm leading-relaxed">
                            ${formatted}
                        </div>
                        ${ticketCardHtml}
                    </div>
                </div>
            `;
            messagesContainer.insertAdjacentHTML('beforeend', aiBubble);
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
            if (shouldSpeak) {
                speakText(text);
            }
        }

        // Voice Message rendering with custom interactive audio player
        function appendVoiceMessage(audioUrl, durationSec, durationFormatted) {
            if (emptyState) emptyState.style.display = 'none';

            const messageId = 'voice-msg-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
            const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            const bubbleHtml = `
                <div class="flex justify-end" id="${messageId}">
                    <div class="max-w-[85%] sm:max-w-[70%] p-3.5 rounded-2xl shadow-sm chat-bubble-user flex flex-col gap-2">
                        <div class="flex items-center justify-between gap-3 text-xs text-orange-100 border-b border-orange-400/40 pb-1.5 font-medium">
                            <span class="flex items-center gap-1.5">
                                <i class="fa-solid fa-microphone"></i> Voice Message
                            </span>
                            <span class="text-[11px] opacity-80">${timeNow}</span>
                        </div>
                        
                        <div class="voice-player flex items-center gap-3 bg-black/25 rounded-xl p-2.5">
                            <button type="button" class="voice-play-btn w-9 h-9 flex-shrink-0 rounded-full bg-white text-orange-600 hover:bg-orange-100 flex items-center justify-center shadow transition-all active:scale-95">
                                <i class="fa-solid fa-play text-sm ml-0.5"></i>
                            </button>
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
                        if (other !== audio && !other.paused) {
                            other.pause();
                        }
                    });
                    audio.play().catch(e => console.error("Playback error:", e));
                } else {
                    audio.pause();
                }
            });

            audio.addEventListener('play', () => {
                playIcon.className = 'fa-solid fa-pause text-sm';
            });

            audio.addEventListener('pause', () => {
                playIcon.className = 'fa-solid fa-play text-sm ml-0.5';
            });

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
                const reader = new FileReader();
                reader.onloadend = () => {
                    const result = reader.result;
                    const base64 = result.split(',')[1];
                    resolve(base64);
                };
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
        }

        // Send text message to Gemini API
        async function sendTextToGemini(text) {
            showAiLoading("Problem-Fix AI sta formulando la soluzione...");
            try {
                const res = await fetch(`${BACKEND_URL}/api/chat`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userId: currentUser,
                        message: text,
                        interactionId: currentInteractionId
                    })
                });

                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.error || 'Errore nella risposta dal server');
                }

                currentInteractionId = data.interactionId;
                appendAiMessage(data.response, true, data.ticket, data.available_jobs);
            } catch (err) {
                removeAiLoading();
                appendAiMessage("⚠️ Si è verificato un errore nel contattare Gemini: " + err.message, false);
            }
        }

        // Send audio voice message to Gemini API
        async function sendAudioToGemini(blob) {
            showAiLoading("Problem-Fix AI sta ascoltando il messaggio vocale...");
            try {
                const base64Audio = await blobToBase64(blob);
                const res = await fetch(`${BACKEND_URL}/api/chat`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userId: currentUser,
                        audio: base64Audio,
                        mimeType: activeAudioMimeType || 'audio/webm',
                        interactionId: currentInteractionId
                    })
                });

                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.error || 'Errore nella comprensione del vocale');
                }

                currentInteractionId = data.interactionId;
                appendAiMessage(data.response, true, data.ticket, data.available_jobs);
            } catch (err) {
                removeAiLoading();
                appendAiMessage("⚠️ Si è verificato un errore nell'elaborazione del vocale: " + err.message, false);
            }
        }

        // Voice Recorder Functions
        function getBestSupportedMimeType() {
            const types = [
                'audio/webm;codecs=opus',
                'audio/webm',
                'audio/ogg;codecs=opus',
                'audio/mp4',
                'audio/aac'
            ];
            for (const t of types) {
                if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) {
                    return t;
                }
            }
            return '';
        }

        function resetRecordingUI() {
            if (recordingTimerInterval) {
                clearInterval(recordingTimerInterval);
                recordingTimerInterval = null;
            }
            if (recordingBar) recordingBar.classList.add('hidden');
            if (normalInputBar) normalInputBar.classList.remove('hidden');
            if (recordingTimerEl) recordingTimerEl.textContent = "0:00";
            recordingDurationSec = 0;
        }

        async function startRecording() {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                alert("La registrazione audio non è supportata da questo browser.");
                return;
            }

            try {
                mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            } catch (err) {
                console.error("Microphone access error:", err);
                alert("Impossibile accedere al microfono. Verifica i permessi nelle impostazioni del browser.");
                return;
            }

            activeAudioMimeType = getBestSupportedMimeType();
            try {
                mediaRecorder = activeAudioMimeType ? new MediaRecorder(mediaStream, { mimeType: activeAudioMimeType }) : new MediaRecorder(mediaStream);
            } catch (e) {
                mediaRecorder = new MediaRecorder(mediaStream);
            }

            recordedChunks = [];
            isCancelingRecord = false;

            mediaRecorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) {
                    recordedChunks.push(e.data);
                }
            };

            mediaRecorder.onstop = () => {
                if (recordingTimerInterval) {
                    clearInterval(recordingTimerInterval);
                    recordingTimerInterval = null;
                }

                if (mediaStream) {
                    mediaStream.getTracks().forEach(track => track.stop());
                    mediaStream = null;
                }

                if (isCancelingRecord) {
                    recordedChunks = [];
                    resetRecordingUI();
                    return;
                }

                const blob = new Blob(recordedChunks, { type: activeAudioMimeType || 'audio/webm' });
                recordedChunks = [];
                resetRecordingUI();

                const audioUrl = URL.createObjectURL(blob);
                const finalSec = Math.max(1, recordingDurationSec);
                const formattedDuration = formatTime(finalSec);

                // Mostra il messaggio vocale dell'utente
                appendVoiceMessage(audioUrl, finalSec, formattedDuration);

                // Invia l'audio vocale direttamente a Gemini per l'ascolto e la risposta!
                sendAudioToGemini(blob);
            };

            mediaRecorder.start(100);

            normalInputBar.classList.add('hidden');
            recordingBar.classList.remove('hidden');

            recordingDurationSec = 0;
            recordingStartTime = Date.now();
            recordingTimerEl.textContent = "0:00";

            recordingTimerInterval = setInterval(() => {
                recordingDurationSec = Math.floor((Date.now() - recordingStartTime) / 1000);
                recordingTimerEl.textContent = formatTime(recordingDurationSec);
            }, 250);
        }

        function cancelRecording() {
            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
                isCancelingRecord = true;
                mediaRecorder.stop();
            } else {
                if (mediaStream) {
                    mediaStream.getTracks().forEach(track => track.stop());
                    mediaStream = null;
                }
                resetRecordingUI();
            }
        }

        function sendRecording() {
            if (mediaRecorder && mediaRecorder.state !== 'inactive') {
                isCancelingRecord = false;
                mediaRecorder.stop();
            }
        }

        // Attach recording button listeners
        if (micBtn) micBtn.addEventListener('click', startRecording);
        if (cancelRecordingBtn) cancelRecordingBtn.addEventListener('click', cancelRecording);
        if (sendRecordingBtn) sendRecordingBtn.addEventListener('click', sendRecording);

        // Text input handling
        if (chatInput && sendBtn) {
            chatInput.addEventListener('input', function() {
                this.style.height = 'auto';
                this.style.height = (this.scrollHeight) + 'px';
                sendBtn.classList.toggle('opacity-50', this.value.trim() === '');
            });

            chatInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendBtn.click();
                }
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

                chatInput.value = '';
                chatInput.style.height = 'auto';
                sendBtn.classList.add('opacity-50');
                messagesContainer.scrollTop = messagesContainer.scrollHeight;

                // Invia a Gemini 3.8 Flash!
                sendTextToGemini(text);
            });
        }

        // Caricamento cronologia chat per l'utente loggato
        async function loadChatHistory() {
            if (!currentUser || currentUser.startsWith('guest_')) return;
            try {
                const res = await fetch(`${BACKEND_URL}/api/chat/history/${currentUser}`);
                if (!res.ok) return;
                const data = await res.json();
                if (data.messages && data.messages.length > 0) {
                    if (emptyState) emptyState.style.display = 'none';
                    messagesContainer.innerHTML = '';
                    data.messages.forEach(msg => {
                        if (msg.role === 'user') {
                            const timeStr = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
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
                    messagesContainer.scrollTop = messagesContainer.scrollHeight;
                }
            } catch (e) {
                console.error("Errore caricamento cronologia chat:", e);
            }
        }

        async function resetChatMessages() {
            document.querySelectorAll('.voice-audio-element').forEach(a => a.pause());
            cancelRecording();
            currentInteractionId = null;

            if (currentUser && !currentUser.startsWith('guest_')) {
                try {
                    await fetch(`${BACKEND_URL}/api/chat/history/${currentUser}`, { method: 'DELETE' });
                } catch (e) {}
            }

            messagesContainer.innerHTML = '';
            if (emptyState) {
                emptyState.style.display = 'flex';
                messagesContainer.appendChild(emptyState);
            }
        }

        if (newChatBtn) newChatBtn.addEventListener('click', resetChatMessages);
        if (clearHistoryBtn) clearHistoryBtn.addEventListener('click', resetChatMessages);

        async function startNewTicketFlow() {
            // Chiudi eventuali finestre modali o dropdown aperti
            if (userTicketsModal) userTicketsModal.classList.add('hidden');
            if (prosModal) prosModal.classList.add('hidden');
            if (profileDropdown) profileDropdown.classList.add('hidden');

            // Reset chat
            await resetChatMessages();

            // Rimuovi empty state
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

        // --- HOMEOWNER FULL DASHBOARD LOGIC ---
        const hoDashboard = document.getElementById('ho-dashboard');
        const openHoDashboardBtn = document.getElementById('open-ho-dashboard-btn');
        const closeHoDashboardBtn = document.getElementById('close-ho-dashboard-btn');

        if (openHoDashboardBtn) {
            openHoDashboardBtn.addEventListener('click', () => {
                // Close the settings modal
                const profileModal = document.getElementById('profile-modal');
                if (profileModal) profileModal.classList.add('hidden');
                
                // Hide chat and show dashboard
                document.getElementById('app-container').classList.add('hidden');
                hoDashboard.classList.remove('hidden');
                
                // Fetch data
                loadHoDashboardData();
            });
        }

        if (closeHoDashboardBtn) {
            closeHoDashboardBtn.addEventListener('click', () => {
                // Hide dashboard and show chat again
                hoDashboard.classList.add('hidden');
                document.getElementById('app-container').classList.remove('hidden');
            });
        }

        async function loadHoDashboardData() {
            if (!currentUser) return;
            
            // 1. Load Profile Info
            try {
                const profileRes = await fetch(`${BACKEND_URL}/profile/${currentUser}`);
                if (profileRes.ok) {
                    const data = await profileRes.json();
                    document.getElementById('ho-dash-profile-info').innerHTML = `
                        <div>
                            <span class="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Full Name</span>
                            <strong class="text-white text-base">${data.firstName || ''} ${data.lastName || ''}</strong>
                        </div>
                        <div>
                            <span class="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Home Address</span>
                            <strong class="text-white text-base">${data.address || 'Not specified'}</strong>
                        </div>
                        <div>
                            <span class="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Service Area</span>
                            <strong class="text-white text-base">${data.zone || 'Milano Centro'}, ${data.city || 'Milano'}</strong>
                        </div>
                        <div>
                            <span class="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Tickets Created in Chat</span>
                            <strong class="text-emerald-400 text-2xl font-mono">${data.stats?.totalTickets || 0}</strong>
                        </div>
                    `;
                }
            } catch (e) {
                console.error("Error loading dashboard profile", e);
            }

            // 2. Load History/Tickets (derived from chat interactions)
            try {
                const ticketsRes = await fetch(`${BACKEND_URL}/api/tickets?user_id=${currentUser}`);
                if (ticketsRes.ok) {
                    const tickets = await ticketsRes.json();
                    const list = document.getElementById('ho-dash-history-list');
                    list.innerHTML = '';
                    
                    if (tickets.length === 0) {
                        list.innerHTML = `
                            <div class="col-span-2 bg-slate-800 border border-slate-700 rounded-xl p-8 text-center text-slate-500">
                                <i class="fa-solid fa-comment-slash text-3xl mb-2 text-slate-600 block"></i>
                                You haven't generated any interventions via AI chat yet.
                            </div>
                        `;
                    } else {
                        tickets.forEach(t => {
                            const dateStr = t.created_at ? new Date(t.created_at).toLocaleDateString('en-US') : '-';
                            
                            // Status color coding
                            let statusBadge = '<span class="text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded text-[10px] uppercase font-bold">Pending</span>';
                            if (t.status === 'completed') statusBadge = '<span class="text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded text-[10px] uppercase font-bold">Completed</span>';
                            else if (t.status === 'rejected') statusBadge = '<span class="text-red-400 bg-red-500/10 border border-red-500/20 px-2 py-0.5 rounded text-[10px] uppercase font-bold">Rejected</span>';
                            else if (t.status === 'in_progress') statusBadge = '<span class="text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 rounded text-[10px] uppercase font-bold">In Progress</span>';

                            list.innerHTML += `
                                <div class="bg-slate-800/80 border border-slate-700/80 hover:border-slate-600 rounded-xl p-5 shadow transition-colors flex flex-col justify-between">
                                    <div>
                                        <div class="flex justify-between items-start mb-3 border-b border-slate-700/60 pb-3">
                                            <div>
                                                <span class="text-xs font-bold text-orange-400 uppercase tracking-wider flex items-center gap-1.5"><i class="fa-solid fa-wrench"></i> ${t.category}</span>
                                                <p class="text-slate-400 text-xs mt-1"><i class="fa-regular fa-calendar mr-1"></i> Request Date: ${dateStr}</p>
                                            </div>
                                            ${statusBadge}
                                        </div>
                                        <p class="text-sm text-slate-200 mb-4 line-clamp-3 leading-relaxed" title="${t.diagnosis}">
                                            <strong class="text-slate-400 block mb-1 text-[11px] uppercase">AI Diagnosis:</strong>
                                            ${t.diagnosis}
                                        </p>
                                    </div>
                                    <div class="bg-slate-900/60 rounded-lg p-3 text-xs flex justify-between items-center border border-slate-800">
                                        <span class="text-slate-300">
                                            <i class="fa-solid fa-user-tie text-slate-500 mr-1"></i> <strong>Pro:</strong> ${t.professional_name || 'Unassigned'}
                                        </span>
                                        ${t.status === 'completed' ? `<span class="text-orange-500 font-semibold"><i class="fa-solid fa-star"></i> Rated</span>` : ''}
                                    </div>
                                </div>
                            `;
                        });
                    }
                }
            } catch (e) {
                console.error("Error loading history", e);
            }
        }

        window.quickFillTicketIssue = function(text) {
            if (chatInput) {
                chatInput.value = text;
                chatInput.style.height = 'auto';
                chatInput.style.height = (chatInput.scrollHeight) + 'px';
                if (sendBtn) sendBtn.classList.remove('opacity-50');
                chatInput.focus();
            }
        };

        const newTicketBtn = document.getElementById('new-ticket-btn');
        const modalNewTicketBtn = document.getElementById('modal-new-ticket-btn');

        if (newTicketBtn) newTicketBtn.addEventListener('click', startNewTicketFlow);
        if (modalNewTicketBtn) modalNewTicketBtn.addEventListener('click', startNewTicketFlow);