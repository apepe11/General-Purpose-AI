
        let currentUser = null;
        let currentAccountType = null;
        let isAuthModeLogin = true;
        let userFavorites = [];
        let ratingTargetId = null;
        let currentRating = 0;
        const BACKEND_URL = 'http://localhost:5000';

        // DOM Elements setup
        const landingPage = document.getElementById('landing-page');
        const appContainer = document.getElementById('app-container');
        const proDashboard = document.getElementById('pro-dashboard');
        const authModal = document.getElementById('auth-modal');
        const authForm = document.getElementById('auth-form');

        document.getElementById('start-chatting-btn').addEventListener('click', () => authModal.classList.remove('hidden'));
        document.getElementById('close-modal-btn').addEventListener('click', () => authModal.classList.add('hidden'));

        // Toggle Login / Signup 
        document.getElementById('auth-toggle-btn').addEventListener('click', () => {
            isAuthModeLogin = !isAuthModeLogin;
            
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
            const payload = { username: document.getElementById('username-input').value, password: document.getElementById('password-input').value };
            
            if (!isAuthModeLogin) {
                const type = document.querySelector('input[name="account_type"]:checked').value;
                payload.accountType = type;
                if(type === 'homeowner'){
                    payload.firstName = document.getElementById('reg-nome').value; payload.lastName = document.getElementById('reg-cognome').value;
                    payload.dob = document.getElementById('reg-data').value; payload.address = document.getElementById('reg-indirizzo-home').value;
                } else {
                    payload.companyName = document.getElementById('reg-company').value; payload.vatNumber = document.getElementById('reg-vat').value;
                    payload.phoneNumber = document.getElementById('reg-phone').value; payload.serviceType = document.getElementById('reg-service-type').value;
                    payload.address = document.getElementById('reg-indirizzo-pro').value;
                }
            }

            try {
                const res = await fetch(`${BACKEND_URL}${isAuthModeLogin ? '/login' : '/signup'}`, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload) });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error);
                
                currentUser = data.userId;
                currentAccountType = data.accountType;
                
                landingPage.classList.add('hidden');
                authModal.classList.add('hidden');
                
                if (currentAccountType === 'professional') {
                    proDashboard.classList.remove('hidden');
                    loadProDashboard();
                } else {
                    appContainer.classList.remove('hidden');
                }
                
                authForm.reset();
            } catch (err) { alert(err.message); }
        });

        // Handlers: Logout
        const handleLogout = () => {
            currentUser = null; currentAccountType = null;
            appContainer.classList.add('hidden'); proDashboard.classList.add('hidden');
            landingPage.classList.remove('hidden');
        };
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

        if (openProfileBtn) {
            openProfileBtn.addEventListener('click', async () => {
                profileDropdown.classList.add('hidden'); 
                if (!currentUser) return;
                try {
                    const res = await fetch(`${BACKEND_URL}/profile/${currentUser}`);
                    const data = await res.json();
                    if (res.ok) {
                        document.getElementById('prof-account-type-label').textContent = `${data.accountType} Account`;
                        const isHome = data.accountType === 'homeowner';
                        document.getElementById('prof-homeowner-fields').classList.toggle('hidden', !isHome);
                        document.getElementById('prof-professional-fields').classList.toggle('hidden', isHome);
                        
                        if (isHome) {
                            document.getElementById('prof-nome').value = data.firstName; document.getElementById('prof-cognome').value = data.lastName;
                            document.getElementById('prof-data').value = data.dob; document.getElementById('prof-indirizzo-home').value = data.address;
                        } else {
                            document.getElementById('prof-company').value = data.companyName; document.getElementById('prof-vat').value = data.vatNumber;
                            document.getElementById('prof-phone').value = data.phoneNumber; document.getElementById('prof-service-type').value = data.serviceType;
                            document.getElementById('prof-indirizzo-pro').value = data.address;
                        }
                        document.getElementById('prof-username').value = data.username;
                        profileModal.classList.remove('hidden');
                    }
                } catch (e) { alert("Error loading profile."); }
            });
        }
        
        document.getElementById('close-profile-btn').addEventListener('click', () => profileModal.classList.add('hidden'));

        profileForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const payload = { accountType: currentAccountType, username: document.getElementById('prof-username').value };
            if (currentAccountType === 'homeowner') {
                payload.firstName = document.getElementById('prof-nome').value; payload.lastName = document.getElementById('prof-cognome').value;
                payload.dob = document.getElementById('prof-data').value; payload.address = document.getElementById('prof-indirizzo-home').value;
            }
            try {
                const res = await fetch(`${BACKEND_URL}/profile/${currentUser}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
                if (res.ok) profileModal.classList.add('hidden'); else alert((await res.json()).error);
            } catch (e) { alert("Error saving profile."); }
        });

        // Account Deletion
        document.getElementById('delete-account-btn').addEventListener('click', async () => {
            if (!confirm("Are you sure? This cannot be undone.")) return;
            profileModal.classList.add('hidden');
            try {
                const res = await fetch(`${BACKEND_URL}/profile/${currentUser}`, { method: 'DELETE' });
                if (res.ok) handleLogout();
            } catch (e) { alert("Error deleting account."); }
        });

        // --- HOMEOWNER: Find Professionals ---
        const prosModal = document.getElementById('pros-modal');
        document.getElementById('open-pros-btn').addEventListener('click', () => {
            prosModal.classList.remove('hidden'); loadFavorites().then(() => loadProfessionals());
        });
        document.getElementById('close-pros-btn').addEventListener('click', () => prosModal.classList.add('hidden'));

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
            if (pros.length === 0) { container.innerHTML = `<p class="text-slate-500 col-span-2 text-center py-8">No professionals found.</p>`; return; }
            
            pros.forEach(p => {
                const isFav = userFavorites.some(f => f.id === p.id);
                const card = document.createElement('div');
                card.className = "bg-slate-800 border border-slate-700 rounded-xl p-4 flex flex-col gap-2 relative";
                card.innerHTML = `
                    <div class="flex justify-between items-start">
                        <h3 class="text-lg font-bold text-white">${p.companyName}</h3>
                        <div class="flex gap-3">
                            <button onclick="openRatingModal('${p.id}', '${p.companyName}')" class="text-sm bg-orange-600/20 text-orange-500 px-3 py-1 rounded-lg hover:bg-orange-600 hover:text-white transition-colors">Rate</button>
                            <button onclick="toggleFavorite('${p.id}')" class="text-xl transition-colors ${isFav ? 'text-red-500' : 'text-slate-500 hover:text-red-400'}"><i class="fa-${isFav ? 'solid' : 'regular'} fa-heart"></i></button>
                        </div>
                    </div>
                    <div class="flex items-center gap-2 mt-1">
                        <span class="text-orange-500 font-bold"><i class="fa-solid fa-star text-sm"></i> ${p.avgRating}</span>
                        <span class="text-slate-500 text-xs">(${p.reviewCount} jobs)</span>
                    </div>
                    <p class="text-sm text-orange-400 font-semibold uppercase tracking-wider mt-2">${p.serviceType}</p>
                    <p class="text-sm text-slate-300"><i class="fa-solid fa-phone text-slate-500 w-5"></i> ${p.phoneNumber}</p>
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

        // --- HOMEOWNER: Rating System ---
        const ratingModal = document.getElementById('rating-modal');
        const stars = document.querySelectorAll('.star-rating i');
        
        window.openRatingModal = function(profId, profName) {
            ratingTargetId = profId; currentRating = 0;
            document.getElementById('rating-target-name').textContent = profName;
            document.getElementById('rating-desc').value = '';
            stars.forEach(s => s.classList.replace('text-orange-500', 'text-slate-600'));
            ratingModal.classList.remove('hidden');
        };

        document.getElementById('close-rating-btn').addEventListener('click', () => ratingModal.classList.add('hidden'));

        stars.forEach(star => {
            star.addEventListener('click', (e) => {
                currentRating = parseInt(e.target.dataset.value);
                stars.forEach(s => {
                    if (parseInt(s.dataset.value) <= currentRating) { s.classList.replace('text-slate-600', 'text-orange-500'); } 
                    else { s.classList.replace('text-orange-500', 'text-slate-600'); }
                });
            });
        });

        document.getElementById('submit-rating-btn').addEventListener('click', async () => {
            if (currentRating === 0) { alert("Please select a star rating"); return; }
            const desc = document.getElementById('rating-desc').value.trim();
            
            try {
                const res = await fetch(`${BACKEND_URL}/interventions`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ professionalId: ratingTargetId, homeownerId: currentUser, rating: currentRating, description: desc })
                });
                if(res.ok) { ratingModal.classList.add('hidden'); loadProfessionals(); }
            } catch (e) { alert("Error submitting rating"); }
        });

        // --- PROFESSIONAL: Dashboard Loader ---
        async function loadProDashboard() {
            try {
                const res = await fetch(`${BACKEND_URL}/dashboard/${currentUser}`);
                const data = await res.json();
                
                document.getElementById('dash-avg-rating').textContent = data.avgRating;
                document.getElementById('dash-total-jobs').textContent = data.totalJobs;
                
                const list = document.getElementById('dash-history-list');
                list.innerHTML = '';
                
                if (data.history.length === 0) {
                    list.innerHTML = '<p class="text-slate-500 py-4">No jobs logged yet.</p>'; return;
                }
                
                data.history.forEach(h => {
                    const date = new Date(h.date).toLocaleDateString();
                    list.innerHTML += `
                        <div class="bg-slate-800 border border-slate-700 rounded-xl p-5">
                            <div class="flex justify-between items-start mb-2">
                                <h4 class="text-white font-semibold"><i class="fa-solid fa-user text-slate-500 mr-2"></i> ${h.clientName}</h4>
                                <div class="text-orange-500 font-bold bg-orange-500/10 px-2 py-1 rounded"><i class="fa-solid fa-star"></i> ${h.rating}/5</div>
                            </div>
                            <p class="text-slate-400 text-sm mb-3"><i class="fa-regular fa-calendar mr-1"></i> ${date}</p>
                            ${h.description ? `<p class="text-slate-300 bg-slate-900/50 p-3 rounded-lg border border-slate-700/50 italic">"${h.description}"</p>` : ''}
                        </div>
                    `;
                });
            } catch (e) { console.error("Error loading dashboard"); }
        }
        
        // --- CHAT LOGIC (Mock) ---
        const chatInput = document.getElementById('chat-input');
        const sendBtn = document.getElementById('send-btn');
        const emptyState = document.getElementById('empty-state');
        const messagesContainer = document.getElementById('messages-container');
        const newChatBtn = document.getElementById('new-chat-btn');
        
        if (chatInput && sendBtn) {
            chatInput.addEventListener('input', function() {
                this.style.height = 'auto'; this.style.height = (this.scrollHeight) + 'px';
                sendBtn.classList.toggle('opacity-50', this.value.trim() === '');
            });
            sendBtn.addEventListener('click', () => {
                const t = chatInput.value.trim(); if (!t) return;
                if (emptyState) emptyState.style.display = 'none';
                messagesContainer.insertAdjacentHTML('beforeend', `<div class="flex justify-end"><div class="max-w-[75%] px-5 py-3 rounded-2xl shadow-sm text-[15px] leading-relaxed chat-bubble-user">${t}</div></div>`);
                chatInput.value = ''; sendBtn.classList.add('opacity-50');
                setTimeout(() => {
                    messagesContainer.insertAdjacentHTML('beforeend', `<div class="flex justify-start"><div class="max-w-[75%] px-5 py-3 rounded-2xl shadow-sm text-[15px] leading-relaxed chat-bubble-ai">You said: ${t}</div></div>`);
                    messagesContainer.scrollTop = messagesContainer.scrollHeight;
                }, 1000);
            });
        }
        if (newChatBtn) newChatBtn.addEventListener('click', () => { messagesContainer.innerHTML = ''; emptyState.style.display = 'flex'; messagesContainer.appendChild(emptyState); });


// --- VOICE INPUT (Speech Recognition) ---
        const micBtn = document.getElementById('mic-btn');
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

        if (SpeechRecognition && micBtn) {
            const recognition = new SpeechRecognition();
            // Set language to English (change to 'it-IT' if you want to speak in Italian)
            recognition.lang = 'en-US'; 
            recognition.continuous = false;
            recognition.interimResults = true;
            let isRecording = false;

            recognition.onstart = () => {
                isRecording = true;
                micBtn.classList.add('mic-active');
                chatInput.placeholder = "Listening...";
            };

            recognition.onresult = (event) => {
                let finalTranscript = '';
                for (let i = event.resultIndex; i < event.results.length; ++i) {
                    if (event.results[i].isFinal) {
                        finalTranscript += event.results[i][0].transcript;
                    }
                }
                
                if (finalTranscript) {
                    chatInput.value = (chatInput.value + ' ' + finalTranscript).trim();
                    // Trigger the input event to resize textarea and activate send button
                    chatInput.dispatchEvent(new Event('input')); 
                }
            };

            recognition.onerror = (event) => {
                console.error("Speech recognition error:", event.error);
                stopRecording();
            };

            recognition.onend = () => {
                stopRecording();
            };

            function stopRecording() {
                isRecording = false;
                micBtn.classList.remove('mic-active');
                chatInput.placeholder = "Type something...";
                if(recognition) recognition.stop();
            }

            micBtn.addEventListener('click', () => {
                if (isRecording) {
                    stopRecording();
                } else {
                    try {
                        recognition.start();
                    } catch(e) { 
                        console.error(e); 
                    }
                }
            });
        } else if (micBtn) {
            console.warn("Speech Recognition API is not supported in this browser.");
            micBtn.style.display = 'none'; // Hide the button if not supported
        }
    