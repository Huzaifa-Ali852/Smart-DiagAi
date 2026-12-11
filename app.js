/* ============================================================
   SmartDiag AI — Main Application Controller (LLM-Powered)
   Navigation, state management, and API-driven analysis.
   ============================================================ */

const app = {

    // ─── State ─────────────────────────────────────────────────
    state: {
        currentPage: 'landing',
        currentStep: 1,
        selectedSymptoms: new Set(),
        symptomDescription: '',
        followUpAnswers: {},
        followUpQuestions: [],
        lastResult: null,
        historyOpen: false,
        demoMode: false,
    },

    API_BASE: '',  // same origin (Express serves everything)

    // ─── Initialization ────────────────────────────────────────
    init() {
        this.bindEvents();
        this.renderInitialSymptoms();
        UI.updateHistoryBadge();
        this.checkServerHealth();
    },

    bindEvents() {
        // Natural language textarea
        const textarea = document.getElementById('symptom-description');
        textarea.addEventListener('input', () => {
            this.state.symptomDescription = textarea.value.trim();
            const charCount = document.getElementById('char-count');
            if (charCount) charCount.textContent = textarea.value.length + ' characters';
            this.updateContinueButton();
        });

        // Search input (for chip selection)
        const searchInput = document.getElementById('symptom-search');
        searchInput.addEventListener('input', (e) => {
            UI.showSuggestions(e.target.value, SymptomData.symptoms, this.state.selectedSymptoms, (id) => {
                this.toggleSymptom(id);
                searchInput.value = '';
                UI.hideSuggestions();
            });
        });

        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const first = document.querySelector('#search-suggestions .suggestion-item');
                if (first) first.click();
            }
        });

        document.addEventListener('click', (e) => {
            if (!e.target.closest('#symptom-search') && !e.target.closest('#search-suggestions')) {
                UI.hideSuggestions();
            }
        });

        // Navbar scroll effect
        window.addEventListener('scroll', () => {
            const navbar = document.getElementById('navbar');
            if (window.scrollY > 50) navbar.classList.add('scrolled');
            else navbar.classList.remove('scrolled');
        });
    },

    renderInitialSymptoms() {
        UI.renderSymptomCategories(SymptomData.symptoms, this.state.selectedSymptoms, (id) => this.toggleSymptom(id));
    },

    // ─── Server Health Check ───────────────────────────────────

    async checkServerHealth() {
        try {
            const resp = await fetch(`${this.API_BASE}/api/health`);
            const data = await resp.json();
            this.state.demoMode = data.demo_mode === true;
            const indicator = document.getElementById('mode-indicator');
            if (indicator) {
                indicator.classList.remove('hidden');
                if (data.demo_mode) {
                    indicator.textContent = 'Demo';
                    indicator.className = 'text-xs px-2 py-0.5 rounded-full bg-warning-500 text-white font-semibold';
                } else {
                    indicator.textContent = 'AI Live';
                    indicator.className = 'text-xs px-2 py-0.5 rounded-full bg-medical-500 text-white font-semibold';
                }
            }
        } catch (e) {
            console.warn('Could not reach server health endpoint:', e.message);
            this.state.demoMode = true;
        }
    },

    // ─── Navigation ────────────────────────────────────────────

    navigateTo(page) {
        if (page === 'checker') {
            if (!Storage.hasAcceptedDisclaimer()) {
                UI.showDisclaimerModal();
                this._pendingNavigation = 'checker';
                return;
            }
        }

        this.state.currentPage = page;
        UI.showPage(page);

        if (page === 'checker') {
            this.goToStep(1);
        }
        if (page === 'landing') {
            this.state.currentStep = 1;
        }
    },

    acceptDisclaimer() {
        Storage.acceptDisclaimer();
        UI.hideDisclaimerModal();
        if (this._pendingNavigation) {
            const nav = this._pendingNavigation;
            this._pendingNavigation = null;
            this.navigateTo(nav);
        }
    },

    goToStep(step) {
        // Validation
        if (step === 2 && !this._hasInput()) {
            UI.toast('Please describe your symptoms in the text area or select at least one symptom.', 'error');
            return;
        }

        this.state.currentStep = step;
        document.querySelectorAll('.checker-step').forEach(el => el.classList.add('hidden'));
        document.getElementById(`step-${step}`).classList.remove('hidden');
        UI.updateStepIndicator(step);

        if (step === 2) {
            this.fetchFollowUpQuestions();
        }

        window.scrollTo({ top: 200, behavior: 'smooth' });
    },

    _hasInput() {
        return this.state.symptomDescription.length > 0 || this.state.selectedSymptoms.size > 0;
    },

    updateContinueButton() {
        const btn = document.getElementById('btn-to-step2');
        if (btn) btn.disabled = !this._hasInput();
    },

    // ─── Symptom Selection (chip-based) ────────────────────────

    toggleSymptom(id) {
        if (this.state.selectedSymptoms.has(id)) {
            this.state.selectedSymptoms.delete(id);
        } else {
            this.state.selectedSymptoms.add(id);
        }
        this.updateSymptomUI();
    },

    updateSymptomUI() {
        const { selectedSymptoms } = this.state;
        UI.renderSymptomCategories(SymptomData.symptoms, selectedSymptoms, (id) => this.toggleSymptom(id));
        UI.renderSelectedSymptoms(selectedSymptoms, (id) => this.toggleSymptom(id));
        this.updateContinueButton();
    },

    // ─── Phase 1: Fetch Follow-up Questions from API ───────────

    async fetchFollowUpQuestions() {
        const container = document.getElementById('followup-questions');
        container.innerHTML = '<div class="text-center py-6 text-gray-400"><i class="fas fa-spinner fa-spin text-xl mb-2 block"></i>Generating relevant questions...</div>';

        const payload = {
            description: this.state.symptomDescription,
            selected_symptoms: this._getSelectedSymptomNames(),
        };

        try {
            const resp = await fetch(`${this.API_BASE}/api/questions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (!resp.ok) {
                throw new Error(`HTTP ${resp.status}`);
            }

            const data = await resp.json();
            this.state.followUpQuestions = data.questions || [];
            this.state.followUpAnswers = {};
            UI.renderFollowUpQuestions(this.state.followUpQuestions, this.state.followUpAnswers, (qId, value) => {
                this.state.followUpAnswers[qId] = value;
            });

            if (data.demo_mode) {
                UI.toast('Demo mode: Using standard follow-up questions.', 'info', 3000);
            }
        } catch (e) {
            console.warn('Failed to fetch questions from API:', e);
            // Fallback to default questions
            this.state.followUpQuestions = SymptomData.defaultFollowUpQuestions;
            this.state.followUpAnswers = {};
            UI.renderFollowUpQuestions(this.state.followUpQuestions, this.state.followUpAnswers, (qId, value) => {
                this.state.followUpAnswers[qId] = value;
            });
            UI.toast('Using offline follow-up questions.', 'info', 3000);
        }
    },

    // ─── Phase 2: Full Analysis ────────────────────────────────

    async analyze() {
        if (!this._hasInput()) {
            UI.toast('Please describe your symptoms first.', 'error');
            return;
        }

        this.goToStep(3);
        UI.showLoading();

        const payload = {
            description: this.state.symptomDescription,
            selected_symptoms: this._getSelectedSymptomNames(),
            answers: { ...this.state.followUpAnswers },
        };

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 35000);

            const resp = await fetch(`${this.API_BASE}/api/analyze`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });

            clearTimeout(timeoutId);

            if (!resp.ok) {
                const errorData = await resp.json().catch(() => ({}));
                if (errorData.fallback) {
                    throw new Error('AI fallback triggered');
                }
                throw new Error(`HTTP ${resp.status}: ${errorData.error || 'Unknown error'}`);
            }

            const result = await resp.json();
            this.state.lastResult = result;
            UI.renderResults(result);

        } catch (e) {
            console.error('Analysis error:', e);

            if (e.name === 'AbortError') {
                UI.showError();
                UI.toast('Request timed out. Please try again.', 'error', 5000);
            } else {
                UI.showError();
                UI.toast('Analysis failed. Please try again.', 'error', 5000);
            }
        }
    },

    // ─── Helper: Convert selected symptom IDs to names ─────────

    _getSelectedSymptomNames() {
        return Array.from(this.state.selectedSymptoms).map(id => {
            const s = SymptomData.findSymptom(id);
            return s ? s.name : id;
        });
    },

    // ─── History ───────────────────────────────────────────────

    saveToHistory() {
        if (!this.state.lastResult) {
            UI.toast('No analysis to save. Complete an analysis first.', 'error');
            return;
        }

        const result = this.state.lastResult;
        Storage.saveHistoryEntry({
            description: this.state.symptomDescription || null,
            symptoms: Array.from(this.state.selectedSymptoms),
            conditions: result.possible_explanations || result.conditions || [],
            risk: result.risk_level || result.risk || 'low',
            answers: this.state.followUpAnswers,
            demo_mode: result.demo_mode || false,
        });

        UI.updateHistoryBadge();
        UI.toast('Analysis saved to history!', 'success');
    },

    toggleHistory() {
        const overlay = document.getElementById('history-overlay');
        const panel = document.getElementById('history-panel');

        if (this.state.historyOpen) {
            panel.classList.remove('open');
            setTimeout(() => overlay.classList.add('hidden'), 300);
        } else {
            overlay.classList.remove('hidden');
            UI.renderHistory(Storage.getHistory());
            requestAnimationFrame(() => panel.classList.add('open'));
        }
        this.state.historyOpen = !this.state.historyOpen;
    },

    deleteHistoryEntry(id) {
        Storage.removeHistoryEntry(id);
        UI.renderHistory(Storage.getHistory());
        UI.updateHistoryBadge();
        UI.toast('Entry removed from history.', 'info');
    },

    clearHistory() {
        if (confirm('Are you sure you want to clear all history?')) {
            Storage.clearHistory();
            UI.renderHistory([]);
            UI.updateHistoryBadge();
            UI.toast('History cleared.', 'info');
        }
    },

    // ─── Mobile Menu ───────────────────────────────────────────

    toggleMobileMenu() {
        document.getElementById('mobile-menu').classList.toggle('hidden');
    },

    // ─── Start Over ────────────────────────────────────────────

    startOver() {
        this.state.selectedSymptoms.clear();
        this.state.symptomDescription = '';
        this.state.followUpAnswers = {};
        this.state.followUpQuestions = [];
        this.state.lastResult = null;
        this.state.currentStep = 1;

        document.getElementById('symptom-search').value = '';
        document.getElementById('symptom-description').value = '';
        const charCount = document.getElementById('char-count');
        if (charCount) charCount.textContent = '0 characters';
        UI.hideSuggestions();

        this.updateSymptomUI();
        this.goToStep(1);
    },
};

// ─── Boot ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => app.init());
