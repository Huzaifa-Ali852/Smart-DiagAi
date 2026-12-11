/* ============================================================
   SmartDiag AI — Client-Side Reference Data
   Used for: symptom chip browsing, demo-mode fallback,
   history display, and risk-level definitions.
   The AI analysis itself is handled server-side via Gemini (Node.js).
   ============================================================ */

const SymptomData = {

    // ─── Common Symptom Chips (for browsing / quick-select) ────
    symptoms: [
        // Head & Neurological
        { id: 'headache', name: 'Headache', category: 'Head & Neurological', icon: 'fa-head-side-virus' },
        { id: 'migraine', name: 'Severe Migraine', category: 'Head & Neurological', icon: 'fa-head-side-virus' },
        { id: 'dizziness', name: 'Dizziness / Lightheadedness', category: 'Head & Neurological', icon: 'fa-brain' },
        { id: 'confusion', name: 'Confusion / Disorientation', category: 'Head & Neurological', icon: 'fa-brain' },
        { id: 'numbness', name: 'Numbness or Tingling', category: 'Head & Neurological', icon: 'fa-hand' },
        { id: 'vision_changes', name: 'Vision Changes / Blurred Vision', category: 'Head & Neurological', icon: 'fa-eye' },
        { id: 'speech_difficulty', name: 'Difficulty Speaking', category: 'Head & Neurological', icon: 'fa-comment-medical' },

        // Respiratory
        { id: 'cough', name: 'Cough', category: 'Respiratory', icon: 'fa-lungs' },
        { id: 'sore_throat', name: 'Sore Throat', category: 'Respiratory', icon: 'fa-head-side-cough' },
        { id: 'runny_nose', name: 'Runny / Stuffy Nose', category: 'Respiratory', icon: 'fa-head-side-mask' },
        { id: 'shortness_of_breath', name: 'Shortness of Breath', category: 'Respiratory', icon: 'fa-wind' },
        { id: 'wheezing', name: 'Wheezing', category: 'Respiratory', icon: 'fa-lungs' },
        { id: 'chest_congestion', name: 'Chest Congestion', category: 'Respiratory', icon: 'fa-lungs-virus' },

        // Cardiovascular
        { id: 'chest_pain', name: 'Chest Pain or Pressure', category: 'Cardiovascular', icon: 'fa-heart-pulse' },
        { id: 'heart_palpitations', name: 'Heart Palpitations', category: 'Cardiovascular', icon: 'fa-heart' },
        { id: 'swollen_legs', name: 'Swollen Legs / Ankles', category: 'Cardiovascular', icon: 'fa-socks' },

        // Gastrointestinal
        { id: 'nausea', name: 'Nausea', category: 'Gastrointestinal', icon: 'fa-face-grimace' },
        { id: 'vomiting', name: 'Vomiting', category: 'Gastrointestinal', icon: 'fa-face-grimace' },
        { id: 'diarrhea', name: 'Diarrhea', category: 'Gastrointestinal', icon: 'fa-toilet' },
        { id: 'stomach_pain', name: 'Stomach / Abdominal Pain', category: 'Gastrointestinal', icon: 'fa-stomach' },
        { id: 'bloating', name: 'Bloating', category: 'Gastrointestinal', icon: 'fa-circle' },
        { id: 'constipation', name: 'Constipation', category: 'Gastrointestinal', icon: 'fa-ban' },
        { id: 'loss_of_appetite', name: 'Loss of Appetite', category: 'Gastrointestinal', icon: 'fa-utensils' },

        // General / Systemic
        { id: 'fever', name: 'Fever', category: 'General', icon: 'fa-temperature-high' },
        { id: 'chills', name: 'Chills / Shivering', category: 'General', icon: 'fa-snowflake' },
        { id: 'fatigue', name: 'Fatigue / Tiredness', category: 'General', icon: 'fa-bed' },
        { id: 'body_aches', name: 'Body Aches / Muscle Pain', category: 'General', icon: 'fa-dumbbell' },
        { id: 'weight_loss', name: 'Unexplained Weight Loss', category: 'General', icon: 'fa-weight-scale' },
        { id: 'night_sweats', name: 'Night Sweats', category: 'General', icon: 'fa-moon' },

        // Skin
        { id: 'rash', name: 'Skin Rash', category: 'Skin', icon: 'fa-hand-dots' },
        { id: 'itching', name: 'Itching', category: 'Skin', icon: 'fa-hand' },
        { id: 'swelling', name: 'Swelling (Localized)', category: 'Skin', icon: 'fa-circle-exclamation' },

        // Musculoskeletal
        { id: 'joint_pain', name: 'Joint Pain', category: 'Musculoskeletal', icon: 'fa-bone' },
        { id: 'back_pain', name: 'Back Pain', category: 'Musculoskeletal', icon: 'fa-person' },
        { id: 'neck_stiffness', name: 'Stiff Neck', category: 'Musculoskeletal', icon: 'fa-person' },

        // Mental Health
        { id: 'anxiety', name: 'Anxiety / Worry', category: 'Mental Health', icon: 'fa-brain' },
        { id: 'sadness', name: 'Persistent Sadness', category: 'Mental Health', icon: 'fa-face-sad-tear' },
        { id: 'insomnia', name: 'Insomnia / Sleep Problems', category: 'Mental Health', icon: 'fa-moon' },
    ],

    // ─── Risk Level Definitions (shared by demo & live modes) ──
    riskLevels: {
        low: {
            label: 'Low Concern',
            color: 'low',
            description: 'Your symptoms suggest a mild condition that can likely be managed at home with rest and self-care. Monitor for any changes.'
        },
        moderate: {
            label: 'Moderate Concern',
            color: 'moderate',
            description: 'Your symptoms warrant attention. Consider scheduling an appointment with a healthcare provider if symptoms persist or worsen.'
        },
        high: {
            label: 'High Concern',
            color: 'high',
            description: 'Your symptoms suggest a potentially serious condition. Please seek medical attention promptly. If symptoms are severe, consider visiting an urgent care or emergency room.'
        }
    },

    // ─── Default Follow-up Questions (demo mode fallback) ──────
    defaultFollowUpQuestions: [
        { id: 'duration', question: 'How long have you been experiencing these symptoms?',
          options: [
              { value: 'hours', label: 'Less than 24 hours' },
              { value: 'days', label: '1-3 days' },
              { value: 'week', label: 'About a week' },
              { value: 'longer', label: 'More than a week' }
          ]},
        { id: 'severity', question: 'How would you rate the severity of your symptoms?',
          options: [
              { value: 'mild', label: 'Mild — Manageable' },
              { value: 'moderate', label: 'Moderate — Uncomfortable' },
              { value: 'severe', label: 'Severe — Very distressing' }
          ]},
        { id: 'onset', question: 'How did your symptoms begin?',
          options: [
              { value: 'sudden', label: 'Suddenly (within hours)' },
              { value: 'gradual', label: 'Gradually (over days)' }
          ]},
        { id: 'worsening', question: 'Are your symptoms getting worse, staying the same, or improving?',
          options: [
              { value: 'worse', label: 'Getting worse' },
              { value: 'same', label: 'About the same' },
              { value: 'better', label: 'Improving' }
          ]},
    ],

    /**
     * Helper: find a symptom by id (used for history display).
     */
    findSymptom(id) {
        return this.symptoms.find(s => s.id === id);
    }
};
