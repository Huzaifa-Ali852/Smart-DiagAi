/* ============================================================
   SmartDiag AI — UI Rendering Module
   All DOM manipulation and visual rendering functions.
   ============================================================ */

const UI = {

    // ─── Toast Notifications ───────────────────────────────────

    toast(message, type = 'info', duration = 3500) {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;

        const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', info: 'fa-info-circle' };
        toast.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i><span>${message}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('toast-out');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    },

    // ─── Symptom Categories ────────────────────────────────────

    renderSymptomCategories(symptoms, selectedIds, onSelect) {
        const container = document.getElementById('symptom-categories');
        const categories = {};

        symptoms.forEach(s => {
            if (!categories[s.category]) categories[s.category] = [];
            categories[s.category].push(s);
        });

        container.innerHTML = '';
        Object.entries(categories).forEach(([cat, items]) => {
            const header = document.createElement('div');
            header.className = 'col-span-full mt-3 mb-1';
            header.innerHTML = `<span class="text-xs font-bold text-gray-400 uppercase tracking-wider">${cat}</span>`;
            container.appendChild(header);

            items.forEach(symptom => {
                const isSelected = selectedIds.has(symptom.id);
                const chip = document.createElement('button');
                chip.className = `symptom-chip w-full justify-start text-left ${isSelected ? 'selected' : ''}`;
                chip.innerHTML = `
                    <i class="fas ${symptom.icon} text-xs flex-shrink-0"></i>
                    <span class="leading-tight">${symptom.name}</span>
                    <span class="remove-btn ml-auto"><i class="fas fa-times"></i></span>
                `;
                chip.onclick = () => onSelect(symptom.id);
                container.appendChild(chip);
            });
        });
    },

    // ─── Selected Symptoms Display ─────────────────────────────

    renderSelectedSymptoms(selectedIds, onRemove) {
        const container = document.getElementById('selected-symptoms');

        // Remove all chips
        container.querySelectorAll('.symptom-chip').forEach(el => el.remove());

        if (selectedIds.size === 0) return;

        selectedIds.forEach(id => {
            const symptom = SymptomData.findSymptom(id);
            if (!symptom) return;
            const chip = document.createElement('span');
            chip.className = 'symptom-chip selected';
            chip.innerHTML = `
                <i class="fas ${symptom.icon} text-xs"></i>
                <span>${symptom.name}</span>
                <span class="remove-btn" style="display:flex"><i class="fas fa-times"></i></span>
            `;
            chip.querySelector('.remove-btn').onclick = (e) => { e.stopPropagation(); onRemove(id); };
            container.appendChild(chip);
        });
    },

    // ─── Search Suggestions ────────────────────────────────────

    showSuggestions(query, symptoms, selectedIds, onSelect) {
        const container = document.getElementById('search-suggestions');
        if (!query.trim()) {
            container.classList.add('hidden');
            return;
        }

        const q = query.toLowerCase();
        const matches = symptoms.filter(s =>
            s.name.toLowerCase().includes(q) && !selectedIds.has(s.id)
        ).slice(0, 8);

        if (matches.length === 0) {
            container.classList.add('hidden');
            return;
        }

        container.innerHTML = '';
        matches.forEach(symptom => {
            const item = document.createElement('div');
            item.className = 'suggestion-item';
            item.innerHTML = `
                <div class="icon"><i class="fas ${symptom.icon}"></i></div>
                <div>
                    <div class="font-medium text-gray-900 text-sm">${symptom.name}</div>
                    <div class="text-xs text-gray-400">${symptom.category}</div>
                </div>
            `;
            item.onclick = () => { onSelect(symptom.id); };
            container.appendChild(item);
        });
        container.classList.remove('hidden');
    },

    hideSuggestions() {
        document.getElementById('search-suggestions').classList.add('hidden');
    },

    // ─── Follow-up Questions ───────────────────────────────────

    renderFollowUpQuestions(questions, answers, onAnswer) {
        const container = document.getElementById('followup-questions');
        container.innerHTML = '';

        if (!questions || questions.length === 0) {
            container.innerHTML = '<p class="text-gray-400 text-center py-4">No additional questions needed. Proceed to analysis.</p>';
            return;
        }

        questions.forEach(q => {
            const group = document.createElement('div');
            group.className = 'question-group';
            group.innerHTML = `<label><i class="fas fa-question-circle text-primary-500 mr-2"></i>${q.question}</label>`;

            const optionsDiv = document.createElement('div');
            optionsDiv.className = 'flex flex-wrap gap-2 mt-2';

            (q.options || []).forEach(opt => {
                const btn = document.createElement('button');
                btn.className = `option-btn ${answers[q.id] === opt.value ? 'selected' : ''}`;
                btn.textContent = opt.label;
                btn.onclick = () => {
                    onAnswer(q.id, opt.value);
                    optionsDiv.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
                    btn.classList.add('selected');
                };
                optionsDiv.appendChild(btn);
            });

            group.appendChild(optionsDiv);
            container.appendChild(group);
        });
    },

    // ─── Loading State ─────────────────────────────────────────

    showLoading() {
        document.getElementById('analysis-loading').classList.remove('hidden');
        document.getElementById('analysis-error').classList.add('hidden');
        document.getElementById('results-content').classList.add('hidden');

        const bar = document.getElementById('loading-bar');
        const status = document.getElementById('loading-status');
        bar.style.width = '0%';

        const messages = [
            'Sending symptoms to AI engine...',
            'Analyzing symptom patterns with Gemini...',
            'Cross-referencing medical knowledge...',
            'Running safety validation...',
            'Generating recommendations...'
        ];

        let step = 0;
        this._loadingInterval = setInterval(() => {
            step++;
            const pct = Math.min(step * 18, 95);
            bar.style.width = pct + '%';
            if (messages[step - 1]) status.textContent = messages[step - 1];
        }, 600);
    },

    hideLoading() {
        clearInterval(this._loadingInterval);
        document.getElementById('analysis-loading').classList.add('hidden');
    },

    showError() {
        this.hideLoading();
        document.getElementById('analysis-error').classList.remove('hidden');
        document.getElementById('results-content').classList.add('hidden');
    },

    // ─── Results Rendering ─────────────────────────────────────

    renderResults(result) {
        this.hideLoading();
        document.getElementById('analysis-error').classList.add('hidden');
        const content = document.getElementById('results-content');
        content.classList.remove('hidden');

        const isDemo = result.demo_mode === true;

        // Demo mode banner
        if (isDemo) {
            UI.toast('Demo mode: Using offline analysis. Set GEMINI_API_KEY for AI-powered results.', 'info', 5000);
        }

        // Emergency Warning
        const emergencyDiv = document.getElementById('emergency-warning');
        const emergencyMsg = result.emergency_message || result.emergency || null;
        if (emergencyMsg) {
            emergencyDiv.classList.remove('hidden');
            document.getElementById('emergency-text').textContent = emergencyMsg;
        } else {
            emergencyDiv.classList.add('hidden');
        }

        // Risk Summary
        const riskSummary = document.getElementById('risk-summary');
        const riskBadge = document.getElementById('risk-badge');
        const riskDesc = document.getElementById('risk-description');
        const riskLevel = result.risk_level || result.risk || 'low';
        const riskDef = SymptomData.riskLevels[riskLevel] || SymptomData.riskLevels.low;

        riskSummary.className = `rounded-2xl p-6 border-2 risk-${riskDef.color}`;
        riskBadge.className = `px-4 py-1 rounded-full text-sm font-bold risk-badge-${riskDef.color}`;
        riskBadge.textContent = riskDef.label;
        riskDesc.textContent = riskDef.description;
        riskDesc.className = 'text-sm leading-relaxed text-gray-700';

        // Reasoning Summary
        const reasoningCard = document.getElementById('reasoning-summary-card');
        const reasoningDiv = document.getElementById('reasoning-summary');
        if (result.reasoning_summary) {
            reasoningCard.classList.remove('hidden');
            reasoningDiv.textContent = result.reasoning_summary;
        } else {
            reasoningCard.classList.add('hidden');
        }

        // Symptoms Understood
        const symptomsCard = document.getElementById('symptoms-understood-card');
        const symptomsList = document.getElementById('symptoms-understood-list');
        symptomsList.innerHTML = '';
        const symptomsUnderstood = result.symptoms_understood || [];
        if (symptomsUnderstood.length > 0) {
            symptomsCard.classList.remove('hidden');
            symptomsUnderstood.forEach(s => {
                const tag = document.createElement('span');
                tag.className = 'inline-block bg-primary-50 text-primary-700 text-sm px-3 py-1 rounded-full border border-primary-200';
                tag.textContent = s;
                symptomsList.appendChild(tag);
            });
        } else {
            symptomsCard.classList.add('hidden');
        }

        // Possible Explanations
        const expList = document.getElementById('explanations-list');
        expList.innerHTML = '';
        const conditions = result.possible_explanations || result.conditions || [];
        if (conditions.length === 0) {
            expList.innerHTML = `
                <div class="text-center py-8 text-gray-500">
                    <i class="fas fa-search text-3xl mb-3 block"></i>
                    <p>No strong matches found. This doesn't mean nothing is wrong — consult a healthcare provider for a proper evaluation.</p>
                </div>`;
        } else {
            conditions.forEach((cond) => {
                const card = document.createElement('div');
                card.className = 'explanation-card result-card';
                const conf = cond.confidence || 30;
                const confColor = conf >= 70 ? '#22c55e' : conf >= 40 ? '#f59e0b' : '#9ca3af';
                card.innerHTML = `
                    <div class="flex items-start justify-between mb-2">
                        <h4 class="font-bold text-gray-900">${this._escapeHtml(cond.name)}</h4>
                        <span class="text-xs font-semibold px-2 py-1 rounded-full" style="background:${confColor}22; color:${confColor}">${conf}% match</span>
                    </div>
                    <p class="text-sm text-gray-600 mb-3">${this._escapeHtml(cond.description)}</p>
                    <div class="confidence-bar">
                        <div class="confidence-fill" style="width:${conf}%; background:${confColor}"></div>
                    </div>
                `;
                expList.appendChild(card);
            });
        }

        // Next Steps
        const stepsList = document.getElementById('next-steps-list');
        stepsList.innerHTML = '';
        const nextSteps = result.recommended_next_steps || result.nextSteps || [];
        nextSteps.forEach(step => {
            const item = document.createElement('div');
            item.className = 'flex items-start space-x-3 result-card';
            item.innerHTML = `
                <div class="w-6 h-6 bg-medical-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                    <i class="fas fa-check text-medical-600 text-xs"></i>
                </div>
                <span class="text-gray-700 text-sm">${this._escapeHtml(step)}</span>
            `;
            stepsList.appendChild(item);
        });

        // When to See a Doctor
        const docList = document.getElementById('doctor-advice-list');
        docList.innerHTML = '';
        const seeDoctor = result.when_to_see_doctor || result.seeDoctor || [];
        seeDoctor.forEach(advice => {
            const item = document.createElement('div');
            item.className = 'flex items-start space-x-3 result-card';
            item.innerHTML = `
                <div class="w-6 h-6 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                    <i class="fas fa-user-doctor text-primary-600 text-xs"></i>
                </div>
                <span class="text-gray-700 text-sm">${this._escapeHtml(advice)}</span>
            `;
            docList.appendChild(item);
        });
    },

    _escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text || '';
        return div.innerHTML;
    },

    // ─── History Panel ─────────────────────────────────────────

    renderHistory(entries) {
        const list = document.getElementById('history-list');

        if (entries.length === 0) {
            list.innerHTML = '<p class="text-gray-400 text-center py-12"><i class="fas fa-inbox text-3xl mb-3 block"></i>No history yet. Complete an analysis to see it here.</p>';
            return;
        }

        list.innerHTML = '';
        entries.forEach(entry => {
            const date = new Date(entry.timestamp);
            const riskLevel = entry.risk || entry.risk_level || 'low';
            const riskDef = SymptomData.riskLevels[riskLevel] || SymptomData.riskLevels.low;
            const item = document.createElement('div');
            item.className = 'history-item';

            // Build symptom display
            let symptomsHtml = '';
            if (entry.description) {
                symptomsHtml = `<div class="text-sm text-gray-700 mb-2"><strong>Description:</strong> ${this._escapeHtml(entry.description)}</div>`;
            } else if (entry.symptoms && entry.symptoms.length > 0) {
                symptomsHtml = `<div class="text-sm text-gray-700 mb-2"><strong>Symptoms:</strong> ${entry.symptoms.map(id => {
                    const s = SymptomData.findSymptom(id);
                    return s ? s.name : id;
                }).join(', ')}</div>`;
            }

            const topMatch = (entry.conditions || entry.possible_explanations || []);
            item.innerHTML = `
                <div class="flex items-center justify-between mb-2">
                    <span class="text-xs text-gray-400">${date.toLocaleDateString()} ${date.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                    <span class="text-xs font-semibold px-2 py-0.5 rounded-full risk-badge-${riskDef.color}">${riskDef.label}</span>
                </div>
                ${symptomsHtml}
                <div class="text-xs text-gray-500">
                    <strong>Top match:</strong> ${topMatch.length > 0 ? this._escapeHtml(topMatch[0].name) : 'No match found'}
                </div>
                ${entry.demo_mode ? '<div class="text-xs text-warning-600 mt-1"><i class="fas fa-flask mr-1"></i>Demo mode</div>' : ''}
                <button onclick="event.stopPropagation(); app.deleteHistoryEntry('${entry.id}')" class="text-xs text-danger-500 hover:text-danger-700 mt-2">
                    <i class="fas fa-trash mr-1"></i> Remove
                </button>
            `;
            list.appendChild(item);
        });
    },

    updateHistoryBadge() {
        const badge = document.getElementById('history-badge');
        const count = Storage.getHistoryCount();
        if (count > 0) {
            badge.textContent = count;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    },

    // ─── Step Indicator ────────────────────────────────────────

    updateStepIndicator(currentStep) {
        for (let i = 1; i <= 3; i++) {
            const el = document.getElementById(`step-${i}-indicator`);
            el.classList.remove('active', 'completed');
            if (i < currentStep) el.classList.add('completed');
            else if (i === currentStep) el.classList.add('active');
        }
    },

    // ─── Page Navigation ───────────────────────────────────────

    showPage(pageId) {
        document.querySelectorAll('[id^="page-"]').forEach(p => p.classList.add('hidden'));
        const page = document.getElementById(`page-${pageId}`);
        if (page) page.classList.remove('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    // ─── Disclaimer Modal ──────────────────────────────────────

    showDisclaimerModal() {
        const modal = document.getElementById('disclaimer-modal');
        const content = document.getElementById('disclaimer-modal-content');
        modal.classList.remove('hidden');
        modal.classList.add('show');
        requestAnimationFrame(() => {
            content.style.transform = 'scale(1)';
            content.style.opacity = '1';
        });
    },

    hideDisclaimerModal() {
        const modal = document.getElementById('disclaimer-modal');
        const content = document.getElementById('disclaimer-modal-content');
        content.style.transform = 'scale(0.95)';
        content.style.opacity = '0';
        setTimeout(() => {
            modal.classList.add('hidden');
            modal.classList.remove('show');
        }, 300);
    }
};
