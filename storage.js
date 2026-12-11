/* ============================================================
   SmartDiag AI — Local Storage Module
   Manages symptom history persistence in the browser.
   ============================================================ */

const Storage = {
    KEYS: {
        HISTORY: 'smartdiag_history',
        DISCLAIMER_ACCEPTED: 'smartdiag_disclaimer',
    },

    // ─── History ───────────────────────────────────────────────

    /**
     * Returns all saved history entries (newest first).
     */
    getHistory() {
        try {
            const data = localStorage.getItem(this.KEYS.HISTORY);
            return data ? JSON.parse(data) : [];
        } catch {
            return [];
        }
    },

    /**
     * Saves an analysis result to history.
     */
    saveHistoryEntry(entry) {
        const history = this.getHistory();
        const newEntry = {
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            timestamp: new Date().toISOString(),
            symptoms: entry.symptoms,
            conditions: entry.conditions,
            risk: entry.risk,
            answers: entry.answers,
        };
        history.unshift(newEntry);
        // Keep max 50 entries
        if (history.length > 50) history.length = 50;
        try {
            localStorage.setItem(this.KEYS.HISTORY, JSON.stringify(history));
        } catch (e) {
            console.warn('Storage full, clearing oldest entries');
            history.length = 25;
            localStorage.setItem(this.KEYS.HISTORY, JSON.stringify(history));
        }
        return newEntry;
    },

    /**
     * Removes a single history entry by ID.
     */
    removeHistoryEntry(id) {
        const history = this.getHistory();
        const filtered = history.filter(e => e.id !== id);
        localStorage.setItem(this.KEYS.HISTORY, JSON.stringify(filtered));
        return filtered;
    },

    /**
     * Clears all history.
     */
    clearHistory() {
        localStorage.removeItem(this.KEYS.HISTORY);
    },

    // ─── Disclaimer ────────────────────────────────────────────

    hasAcceptedDisclaimer() {
        return localStorage.getItem(this.KEYS.DISCLAIMER_ACCEPTED) === 'true';
    },

    acceptDisclaimer() {
        localStorage.setItem(this.KEYS.DISCLAIMER_ACCEPTED, 'true');
    },

    // ─── Utilities ─────────────────────────────────────────────

    getHistoryCount() {
        return this.getHistory().length;
    }
};
