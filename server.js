/**
 * SmartDiag AI — Backend Server (Node.js / Express)
 *
 * Express app that proxies the frontend to the Google Gemini API,
 * with a server-side safety layer for emergency detection and
 * response validation.
 *
 * Run:  node server.js
 * Env:  GEMINI_API_KEY  — Google AI Studio key (omit for demo mode)
 *       GEMINI_MODEL    — model name (default: gemini-2.5-flash)
 *       PORT            — server port (default: 8000)
 */

const path = require("path");
const { exec } = require("child_process");
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { GoogleGenAI } = require("@google/genai");

// ─── Configuration ─────────────────────────────────────────────
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || "").trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();
const PORT = parseInt(process.env.PORT || "8000", 10);
const REQUEST_TIMEOUT = 30; // seconds

const DEMO_MODE = !GEMINI_API_KEY;

// Configure Gemini client (only when API key is available)
let geminiClient = null;
if (!DEMO_MODE) {
  geminiClient = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// ─── Emergency Keyword Rules (server-side safety layer) ────────
const EMERGENCY_RULES = [
  {
    keywords: [
      ["chest pain", "chest pressure", "chest tightness"],
      ["shortness of breath", "difficulty breathing", "can't breathe", "trouble breathing"],
    ],
    message:
      "Chest pain combined with breathing difficulty may indicate a serious cardiac or pulmonary event such as a heart attack. Seek emergency care immediately.",
  },
  {
    keywords: [
      ["chest pain", "chest pressure"],
      ["numbness", "tingling", "weakness in arm", "weakness in face"],
    ],
    message:
      "Chest pain with numbness or weakness could indicate a serious cardiovascular event. Call emergency services now.",
  },
  {
    keywords: [
      ["confusion", "confused", "disoriented"],
      ["difficulty speaking", "slurred speech", "trouble speaking", "can't speak"],
      ["numbness", "weakness", "face drooping"],
    ],
    message:
      "Confusion, speech difficulty, and numbness/weakness are classic stroke warning signs. Remember FAST: Face drooping, Arm weakness, Speech difficulty, Time to call 911.",
  },
  {
    keywords: [
      ["severe headache", "worst headache", "thunderclap headache"],
      ["stiff neck", "neck stiffness"],
      ["fever", "high temperature"],
      ["confusion", "confused"],
    ],
    message:
      "Severe headache with stiff neck, fever, and confusion may indicate meningitis. This is a medical emergency — seek immediate care.",
  },
  {
    keywords: [
      ["difficulty breathing", "can't breathe", "trouble breathing", "shortness of breath", "can't catch my breath"],
      ["swelling", "hives", "rash"],
      ["throat", "tongue", "lips"],
    ],
    message:
      "Breathing difficulty with swelling could indicate anaphylaxis (severe allergic reaction). Use an epinephrine auto-injector if available and call emergency services.",
  },
  {
    keywords: [
      ["severe", "can't", "extreme", "unable to"],
      ["breathing", "breathe", "breath", "shortness of breath"],
    ],
    message:
      "Severe breathing difficulty requires urgent medical evaluation. Please seek emergency medical attention immediately.",
  },
  {
    keywords: [
      ["sudden", "suddenly"],
      ["numbness", "weakness", "paralysis", "can't move"],
      ["face", "arm", "leg", "one side"],
    ],
    message:
      "Sudden numbness or weakness, especially on one side of the body, may indicate a stroke. Call emergency services immediately.",
  },
  {
    keywords: [
      ["vomiting", "throwing up", "diarrhea"],
      ["dehydrat", "dizzy", "lightheaded", "faint", "no urine", "dark urine", "dry mouth"],
      ["severe", "persistent", "can't keep", "unable to keep"],
    ],
    message:
      "Severe dehydration from persistent vomiting or diarrhea can be dangerous. Seek medical attention, especially if you cannot keep fluids down.",
  },
  {
    keywords: [
      ["difficulty breathing", "shortness of breath", "trouble breathing", "can't breathe"],
      ["swelling", "swollen"],
      ["throat", "tongue", "lips", "face"],
    ],
    message:
      "Swelling of the face, lips, or throat with breathing difficulty could indicate a severe allergic reaction. Call emergency services now.",
  },
];

// ─── Symptom Synonym Map ───────────────────────────────────────
// Maps colloquial phrases → canonical symptom ID.
const SYNONYM_MAP = {
  // Head / Neuro
  "head hurts": "headache", "pain in my head": "headache", "my head is killing me": "headache",
  "pounding head": "headache", "headache": "headache", "head pain": "headache",
  "pain behind my eyes": "headache", "pain behind eyes": "headache",
  "eye pain": "headache", "eyes hurt": "headache", "pain in my eyes": "headache",
  "migraine": "migraine", "throbbing head": "migraine", "one-sided headache": "migraine",
  "dizzy": "dizziness", "lightheaded": "dizziness", "lightheadedness": "dizziness",
  "feeling faint": "dizziness", "feeling woozy": "dizziness", "spinning sensation": "dizziness", "vertigo": "dizziness",
  "confused": "confusion", "confusion": "confusion", "disoriented": "confusion",
  "can't think straight": "confusion", "brain fog": "confusion",
  "numb": "numbness", "numbness": "numbness", "tingling": "numbness", "pins and needles": "numbness",
  "can't feel my": "numbness", "loss of sensation": "numbness",
  "blurry vision": "vision_changes", "blurred vision": "vision_changes", "vision changes": "vision_changes",
  "can't see well": "vision_changes", "trouble seeing": "vision_changes", "double vision": "vision_changes",
  "slurred speech": "speech_difficulty", "can't speak": "speech_difficulty",
  "trouble speaking": "speech_difficulty", "difficulty speaking": "speech_difficulty", "mumbling": "speech_difficulty",
  // Respiratory
  "cough": "cough", "coughing": "cough", "dry cough": "cough", "wet cough": "cough",
  "hack": "cough", "hacking": "cough",
  "sore throat": "sore_throat", "throat hurts": "sore_throat", "painful throat": "sore_throat",
  "scratchy throat": "sore_throat", "throat pain": "sore_throat",
  "runny nose": "runny_nose", "stuffy nose": "runny_nose", "blocked nose": "runny_nose",
  "congested nose": "runny_nose", "nasal congestion": "runny_nose", "nose is running": "runny_nose", "sniffling": "runny_nose",
  "shortness of breath": "shortness_of_breath", "can't catch my breath": "shortness_of_breath",
  "difficulty breathing": "shortness_of_breath", "trouble breathing": "shortness_of_breath",
  "can't breathe": "shortness_of_breath", "hard to breathe": "shortness_of_breath",
  "breathless": "shortness_of_breath", "winded": "shortness_of_breath",
  "wheezing": "wheezing", "wheeze": "wheezing", "whistling breath": "wheezing",
  "chest congestion": "chest_congestion", "congested chest": "chest_congestion",
  "mucus in chest": "chest_congestion", "phlegm": "chest_congestion",
  // Cardiovascular
  "chest pain": "chest_pain", "chest hurts": "chest_pain", "chest pressure": "chest_pain",
  "chest tightness": "chest_pain", "pain in chest": "chest_pain", "chest discomfort": "chest_pain",
  "heart racing": "heart_palpitations", "heart palpitations": "heart_palpitations",
  "fluttering heart": "heart_palpitations", "irregular heartbeat": "heart_palpitations", "pounding heart": "heart_palpitations",
  "swollen ankles": "swollen_legs", "swollen feet": "swollen_legs", "swollen legs": "swollen_legs",
  "puffy ankles": "swollen_legs", "edema": "swollen_legs",
  // Gastrointestinal
  "nausea": "nausea", "nauseous": "nausea", "feeling sick to my stomach": "nausea",
  "queasy": "nausea", "sick to my stomach": "nausea", "upset stomach": "nausea",
  "throwing up": "vomiting", "vomiting": "vomiting", "being sick": "vomiting",
  "puking": "vomiting", "puked": "vomiting", "can't keep food down": "vomiting",
  "diarrhea": "diarrhea", "loose stools": "diarrhea", "runny stools": "diarrhea",
  "the runs": "diarrhea", "frequent bowel movements": "diarrhea",
  "stomach pain": "stomach_pain", "belly hurts": "stomach_pain", "abdominal pain": "stomach_pain",
  "tummy ache": "stomach_pain", "stomach ache": "stomach_pain", "cramps": "stomach_pain",
  "stomach cramps": "stomach_pain", "gut pain": "stomach_pain",
  "bloated": "bloating", "bloating": "bloating", "swollen belly": "bloating", "gassy": "bloating",
  "constipation": "constipation", "constipated": "constipation", "can't poop": "constipation",
  "hard stools": "constipation",
  "no appetite": "loss_of_appetite", "not hungry": "loss_of_appetite",
  "loss of appetite": "loss_of_appetite", "don't want to eat": "loss_of_appetite",
  // General / Systemic
  "fever": "fever", "feverish": "fever", "feeling hot": "fever", "feeling really hot": "fever",
  "feeling very hot": "fever", "high temperature": "fever",
  "running a temperature": "fever", "burning up": "fever", "temperature": "fever",
  "running a fever": "fever", "have a fever": "fever", "got a fever": "fever",
  "chills": "chills", "shivering": "chills", "cold sweats": "chills",
  "feeling cold": "chills", "the shivers": "chills",
  "tired": "fatigue", "fatigue": "fatigue", "exhausted": "fatigue",
  "no energy": "fatigue", "worn out": "fatigue", "drained": "fatigue",
  "lethargic": "fatigue", "sluggish": "fatigue", "fatigued": "fatigue",
  "body aches": "body_aches", "body aching": "body_aches",
  "muscle pain": "body_aches", "muscle aches": "body_aches", "sore muscles": "body_aches",
  "aching all over": "body_aches", "aches": "body_aches", "hurts everywhere": "body_aches",
  "weight loss": "weight_loss", "losing weight": "weight_loss", "unexplained weight loss": "weight_loss",
  "night sweats": "night_sweats", "sweating at night": "night_sweats", "sweaty at night": "night_sweats",
  // Skin
  "rash": "rash", "skin rash": "rash", "hives": "rash", "red spots": "rash",
  "skin irritation": "rash", "bumps on skin": "rash",
  "itching": "itching", "itchy": "itching", "itchy skin": "itching", "scratching": "itching",
  "swelling": "swelling", "swollen": "swelling", "puffy": "swelling",
  // Musculoskeletal
  "joint pain": "joint_pain", "joints hurt": "joint_pain", "achy joints": "joint_pain",
  "stiff joints": "joint_pain", "sore joints": "joint_pain",
  "back pain": "back_pain", "back hurts": "back_pain", "backache": "back_pain",
  "lower back pain": "back_pain", "sore back": "back_pain",
  "stiff neck": "neck_stiffness", "neck stiffness": "neck_stiffness",
  "can't turn my head": "neck_stiffness", "neck pain": "neck_stiffness",
  // Mental Health
  "anxious": "anxiety", "anxiety": "anxiety", "worried": "anxiety",
  "panicking": "anxiety", "nervous": "anxiety", "on edge": "anxiety", "restless": "anxiety",
  "sad": "sadness", "depressed": "sadness", "feeling down": "sadness",
  "feeling hopeless": "sadness", "low mood": "sadness", "unhappy": "sadness", "crying": "sadness",
  "can't sleep": "insomnia", "trouble sleeping": "insomnia", "insomnia": "insomnia",
  "restless sleep": "insomnia", "tossing and turning": "insomnia", "lying awake": "insomnia",
};

// Pre-sort synonym phrases by length (longest first) for greedy matching
const SYNONYM_PHRASES = Object.keys(SYNONYM_MAP).sort((a, b) => b.length - a.length);

// ─── Offline Symptom Pattern Database ──────────────────────────
const OFFLINE_PATTERNS = [
  {
    id: "common_cold", name: "Common Cold (Viral URI)",
    primarySymptoms: ["cough", "sore_throat", "runny_nose"],
    supportingSymptoms: ["fever", "fatigue", "headache", "body_aches", "chills"],
    contradictingSymptoms: ["shortness_of_breath", "chest_pain", "confusion"],
    baseScore: 55, minMatch: 2, risk: "low",
    description: "Your symptoms could be consistent with a viral upper respiratory infection (common cold), which typically resolves within 7–10 days.",
    nextSteps: ["Rest and stay well-hydrated", "Use saline nasal spray or gargle salt water for throat relief", "Over-the-counter cold remedies may ease symptoms"],
    seeDoctor: ["Symptoms last more than 10 days without improvement", "Fever above 38.5 °C (101.3 °F) persists more than 3 days", "Severe sinus pain or ear pain develops"],
  },
  {
    id: "influenza", name: "Influenza (Flu)",
    primarySymptoms: ["fever", "body_aches", "fatigue"],
    supportingSymptoms: ["cough", "chills", "headache", "sore_throat", "runny_nose"],
    contradictingSymptoms: ["rash"],
    baseScore: 50, minMatch: 2, risk: "moderate",
    description: "Your symptoms could be consistent with influenza, which tends to come on suddenly with fever and body aches.",
    nextSteps: ["Rest and drink plenty of fluids", "Over-the-counter fever reducers (acetaminophen or ibuprofen) may help", "Stay home to avoid spreading illness"],
    seeDoctor: ["Difficulty breathing develops", "Fever returns after initially improving", "You are in a high-risk group (elderly, pregnant, immunocompromised)"],
  },
  {
    id: "gastroenteritis", name: "Gastroenteritis (Stomach Bug)",
    primarySymptoms: ["nausea", "vomiting", "diarrhea"],
    supportingSymptoms: ["stomach_pain", "fever", "body_aches", "loss_of_appetite", "chills"],
    contradictingSymptoms: ["sore_throat", "cough", "runny_nose"],
    baseScore: 55, minMatch: 2, risk: "moderate",
    description: "Your symptoms may be associated with gastroenteritis, an inflammation of the stomach and intestines often caused by a viral or bacterial infection.",
    nextSteps: ["Sip clear fluids frequently to prevent dehydration", "Gradually reintroduce bland foods (toast, rice, bananas)", "Avoid dairy, caffeine, and fatty foods temporarily"],
    seeDoctor: ["Unable to keep fluids down for 24 hours", "Signs of dehydration (dark urine, dizziness, dry mouth)", "Blood in vomit or stool"],
  },
  {
    id: "migraine", name: "Migraine",
    primarySymptoms: ["migraine", "headache"],
    supportingSymptoms: ["nausea", "vision_changes", "dizziness", "fatigue"],
    contradictingSymptoms: ["fever", "stiff_neck"],
    baseScore: 45, minMatch: 1, risk: "low",
    description: "Your symptoms could be consistent with a migraine, especially if accompanied by nausea, light sensitivity, or visual disturbances.",
    nextSteps: ["Rest in a dark, quiet room", "Apply a cold compress to the forehead", "Stay hydrated and try to identify potential triggers"],
    seeDoctor: ["Headaches become more frequent or severe", "New or different type of headache", "Headache following a head injury"],
  },
  {
    id: "tension_headache", name: "Tension Headache",
    primarySymptoms: ["headache"],
    supportingSymptoms: ["neck_stiffness", "fatigue", "insomnia", "anxiety"],
    contradictingSymptoms: ["fever", "confusion", "vision_changes", "speech_difficulty"],
    baseScore: 40, minMatch: 1, risk: "low",
    description: "Your symptoms may be associated with a tension headache, the most common type of headache often related to stress or muscle tension.",
    nextSteps: ["Apply a warm compress to the neck", "Practice stress management and relaxation", "Maintain good posture, especially during desk work"],
    seeDoctor: ["Headaches occur more than twice a week", "Over-the-counter pain relief is not effective", "Headaches are triggered by exertion"],
  },
  {
    id: "sinusitis", name: "Sinusitis (Sinus Infection)",
    primarySymptoms: ["headache", "runny_nose"],
    supportingSymptoms: ["fever", "cough", "sore_throat", "fatigue"],
    contradictingSymptoms: ["diarrhea", "vomiting"],
    baseScore: 45, minMatch: 2, risk: "low",
    description: "Your symptoms could be consistent with sinusitis, an inflammation of the sinuses that often follows a cold.",
    nextSteps: ["Use saline nasal irrigation", "Apply warm compresses to the face", "Stay hydrated and use a humidifier"],
    seeDoctor: ["Symptoms last more than 10 days", "High fever or severe facial pain", "Vision changes or swelling around the eyes"],
  },
  {
    id: "bronchitis", name: "Acute Bronchitis",
    primarySymptoms: ["cough", "chest_congestion"],
    supportingSymptoms: ["fatigue", "fever", "shortness_of_breath", "body_aches", "sore_throat"],
    contradictingSymptoms: ["diarrhea", "stomach_pain"],
    baseScore: 50, minMatch: 1, risk: "moderate",
    description: "Your symptoms may be associated with acute bronchitis, an inflammation of the bronchial tubes often following a cold or flu.",
    nextSteps: ["Rest and drink plenty of fluids", "Use a humidifier or take steamy showers", "Honey may help soothe cough (not for children under 1)"],
    seeDoctor: ["Cough lasts more than 3 weeks", "Cough produces blood or discolored mucus", "Significant wheezing or shortness of breath"],
  },
  {
    id: "allergic_reaction", name: "Allergic Reaction",
    primarySymptoms: ["rash", "itching", "swelling"],
    supportingSymptoms: ["wheezing", "runny_nose", "shortness_of_breath"],
    contradictingSymptoms: ["fever", "body_aches"],
    baseScore: 50, minMatch: 1, risk: "moderate",
    description: "Your symptoms could be consistent with an allergic reaction. Severity can range from mild skin irritation to more serious reactions.",
    nextSteps: ["Identify and remove the allergen if possible", "An antihistamine may help with mild reactions", "Apply hydrocortisone cream to skin reactions"],
    seeDoctor: ["Any difficulty breathing or throat swelling", "Reaction spreads or worsens rapidly", "First-time severe reaction"],
  },
  {
    id: "food_poisoning", name: "Food Poisoning",
    primarySymptoms: ["nausea", "vomiting", "diarrhea"],
    supportingSymptoms: ["stomach_pain", "fever", "chills", "body_aches"],
    contradictingSymptoms: ["sore_throat", "cough", "headache"],
    baseScore: 45, minMatch: 2, risk: "moderate",
    description: "Your symptoms may be associated with food poisoning, typically caused by consuming contaminated food.",
    nextSteps: ["Rest your stomach — avoid solid foods for a few hours", "Sip small amounts of clear fluids frequently", "Gradually reintroduce bland foods"],
    seeDoctor: ["Unable to keep fluids down for 24+ hours", "Bloody vomit or diarrhea", "Fever above 38.9 °C (102 °F)"],
  },
  {
    id: "ibs", name: "Irritable Bowel Syndrome (IBS)",
    primarySymptoms: ["stomach_pain", "bloating"],
    supportingSymptoms: ["diarrhea", "constipation", "nausea", "fatigue"],
    contradictingSymptoms: ["fever", "body_aches", "chest_pain"],
    baseScore: 40, minMatch: 1, risk: "low",
    description: "Your symptoms may be associated with irritable bowel syndrome, a chronic gastrointestinal disorder affecting the large intestine.",
    nextSteps: ["Keep a food diary to identify trigger foods", "Increase fiber intake gradually", "Manage stress through relaxation techniques"],
    seeDoctor: ["Persistent change in bowel habits", "Unexplained weight loss", "Rectal bleeding"],
  },
  {
    id: "anxiety", name: "Anxiety or Stress Response",
    primarySymptoms: ["anxiety"],
    supportingSymptoms: ["heart_palpitations", "shortness_of_breath", "dizziness", "chest_pain", "insomnia", "nausea"],
    contradictingSymptoms: ["fever", "rash"],
    baseScore: 40, minMatch: 1, risk: "moderate",
    description: "Your symptoms could be consistent with anxiety, which can produce significant physical symptoms including rapid heartbeat and chest tightness.",
    nextSteps: ["Practice deep breathing exercises (4-7-8 technique)", "Try grounding techniques (5-4-3-2-1 method)", "Limit caffeine and alcohol"],
    seeDoctor: ["Anxiety interferes with daily life", "Panic attacks occur frequently", "You feel unable to cope"],
  },
  {
    id: "muscle_strain", name: "Muscle Strain or Sprain",
    primarySymptoms: ["body_aches", "back_pain"],
    supportingSymptoms: ["joint_pain", "swelling"],
    contradictingSymptoms: ["fever", "chest_pain", "confusion"],
    baseScore: 40, minMatch: 1, risk: "low",
    description: "Your symptoms may be associated with a muscle strain or sprain, commonly caused by overuse, improper lifting, or sudden movements.",
    nextSteps: ["Follow the RICE method: Rest, Ice, Compression, Elevation", "Over-the-counter anti-inflammatory medication may help", "Gentle stretching after initial rest"],
    seeDoctor: ["Severe pain or inability to move the affected area", "Significant swelling or bruising", "No improvement after one week"],
  },
  {
    id: "depression", name: "Depression",
    primarySymptoms: ["sadness"],
    supportingSymptoms: ["fatigue", "insomnia", "loss_of_appetite", "body_aches", "anxiety"],
    contradictingSymptoms: ["fever", "rash"],
    baseScore: 40, minMatch: 1, risk: "moderate",
    description: "Your symptoms could be consistent with depression, a mood disorder causing persistent sadness and loss of interest.",
    nextSteps: ["Maintain a regular daily routine", "Stay physically active, even with light exercise", "Stay connected with friends and family"],
    seeDoctor: ["Symptoms persist for more than two weeks", "You have thoughts of self-harm", "Difficulty functioning at work or home"],
  },
];

// ─── Context-Aware Follow-up Question Bank ─────────────────────
const CORE_QUESTIONS = [
  { id: "duration", question: "How long have you been experiencing these symptoms?",
    options: [{ value: "hours", label: "Less than 24 hours" }, { value: "days", label: "1–3 days" },
              { value: "week", label: "About a week" }, { value: "longer", label: "More than a week" }] },
  { id: "severity", question: "How would you rate the severity of your symptoms?",
    options: [{ value: "mild", label: "Mild — Manageable" }, { value: "moderate", label: "Moderate — Uncomfortable" },
              { value: "severe", label: "Severe — Very distressing" }] },
  { id: "onset", question: "How did your symptoms begin?",
    options: [{ value: "sudden", label: "Suddenly (within hours)" }, { value: "gradual", label: "Gradually (over days)" }] },
  { id: "worsening", question: "Are your symptoms getting worse, staying the same, or improving?",
    options: [{ value: "worse", label: "Getting worse" }, { value: "same", label: "About the same" },
              { value: "better", label: "Improving" }] },
];
const CONDITIONAL_QUESTIONS = [
  { id: "fever_present", question: "Do you currently have or have you had a fever?",
    options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }, { value: "unsure", label: "Not sure" }],
    relevantSymptoms: new Set(["fever", "chills", "body_aches", "sore_throat", "cough"]) },
  { id: "digestive_context", question: "Have you eaten anything unusual or traveled recently?",
    options: [{ value: "unusual_food", label: "Yes, unusual food" }, { value: "travel", label: "Yes, traveled" },
              { value: "neither", label: "Neither" }],
    relevantSymptoms: new Set(["nausea", "vomiting", "diarrhea", "stomach_pain"]) },
  { id: "pain_location", question: "Where is the pain mainly located?",
    options: [{ value: "upper_body", label: "Upper body (head, chest, back)" },
              { value: "abdomen", label: "Stomach / abdomen" }, { value: "limbs", label: "Arms or legs" },
              { value: "all_over", label: "All over" }],
    relevantSymptoms: new Set(["body_aches", "stomach_pain", "back_pain", "joint_pain", "chest_pain"]) },
  { id: "mood_context", question: "Have you been under unusual stress lately?",
    options: [{ value: "yes", label: "Yes, significant stress" }, { value: "some", label: "Some stress" },
              { value: "no", label: "Not particularly" }],
    relevantSymptoms: new Set(["anxiety", "sadness", "insomnia", "fatigue"]) },
  { id: "breathing_context", question: "Do you have a history of asthma or allergies?",
    options: [{ value: "asthma", label: "Asthma" }, { value: "allergies", label: "Allergies" },
              { value: "both", label: "Both" }, { value: "neither", label: "Neither" }],
    relevantSymptoms: new Set(["shortness_of_breath", "wheezing", "cough", "chest_congestion"]) },
];

// ─── Safety Layer ──────────────────────────────────────────────

function checkEmergencyKeywords(text) {
  const lower = text.toLowerCase();
  for (const rule of EMERGENCY_RULES) {
    const allGroupsMatch = rule.keywords.every(
      (group) => group.some((kw) => lower.includes(kw))
    );
    if (allGroupsMatch) return rule.message;
  }
  return null;
}

function validateLlmResponse(data) {
  const validRisks = new Set(["low", "moderate", "high"]);

  if (!data.risk_level || !validRisks.has(data.risk_level)) {
    data.risk_level = "moderate";
  }

  if (!data.possible_explanations || !Array.isArray(data.possible_explanations)) {
    data.possible_explanations = [];
  }

  for (const exp of data.possible_explanations) {
    let conf = exp.confidence ?? 50;
    if (typeof conf !== "number") conf = 50;
    exp.confidence = Math.max(5, Math.min(95, Math.round(conf)));
  }

  for (const key of ["symptoms_understood", "recommended_next_steps", "when_to_see_doctor"]) {
    if (!data[key] || !Array.isArray(data[key])) {
      data[key] = [];
    }
  }

  if (!data.reasoning_summary || typeof data.reasoning_summary !== "string") {
    data.reasoning_summary =
      "Unable to generate a detailed reasoning summary. Please consult a healthcare professional.";
  }

  if (!("emergency_message" in data)) {
    data.emergency_message = null;
  }

  return data;
}

// ─── Offline Engine Helpers ────────────────────────────────────

function normalizeSymptoms(text) {
  const lower = text.toLowerCase();
  const found = [];
  const matchedSpans = [];

  for (const phrase of SYNONYM_PHRASES) {
    let start = 0;
    while (true) {
      const idx = lower.indexOf(phrase, start);
      if (idx === -1) break;
      const span = [idx, idx + phrase.length];
      const overlaps = matchedSpans.some(([s, e]) => s <= span[0] && span[1] <= e);
      if (!overlaps) {
        found.push(SYNONYM_MAP[phrase]);
        matchedSpans.push(span);
      }
      start = idx + 1;
    }
  }

  // Deduplicate while preserving order
  return [...new Set(found)];
}

function scorePattern(pattern, detected, answers) {
  const primary = new Set(pattern.primarySymptoms);
  const supporting = new Set(pattern.supportingSymptoms);
  const contradicting = new Set(pattern.contradictingSymptoms);

  const matchedPrimary = [...primary].filter((s) => detected.has(s));
  const matchedSupporting = [...supporting].filter((s) => detected.has(s));
  const matchedContradicting = [...contradicting].filter((s) => detected.has(s));

  if (matchedPrimary.length < pattern.minMatch) return null;

  let score = pattern.baseScore;
  score += matchedPrimary.length * 12;
  score += matchedSupporting.length * 7;
  score -= matchedContradicting.length * 18;

  // Answer-based modifiers
  const severity = answers.severity || "";
  if (severity === "severe") score += 8;
  else if (severity === "mild") score -= 3;

  const duration = answers.duration || "";
  if (duration === "hours") score -= 2;
  else if (duration === "week" || duration === "longer") score += 5;

  const onset = answers.onset || "";
  if (onset === "sudden") score += 4;

  const worsening = answers.worsening || "";
  if (worsening === "worse") score += 6;
  else if (worsening === "better") score -= 5;

  score = Math.max(5, Math.min(95, Math.round(score)));

  return {
    name: pattern.name,
    description: pattern.description,
    confidence: score,
    _risk: pattern.risk,
    _nextSteps: pattern.nextSteps,
    _seeDoctor: pattern.seeDoctor,
    _matchedSymptoms: [...new Set([...matchedPrimary, ...matchedSupporting])],
  };
}

function determineRisk(topScore, emergency, answers) {
  if (emergency) return "high";
  if (!topScore) return answers.severity === "severe" ? "moderate" : "low";

  let risk = topScore._risk;
  if (answers.severity === "severe" && risk === "low") risk = "moderate";
  if (answers.worsening === "worse" && risk === "low") risk = "moderate";
  return risk;
}

function buildReasoning(detected, topResults, answers) {
  if (detected.length === 0) {
    return (
      "SmartDiag's offline assessment engine could not identify specific " +
      "symptom patterns in your description. This does not mean your " +
      "symptoms are not real — it means a healthcare professional would " +
      "be best placed to evaluate them."
    );
  }

  const symptomList = detected.slice(0, 6).join(", ");
  const parts = [`SmartDiag identified the following symptoms: ${symptomList}.`];

  if (topResults.length > 0) {
    const top = topResults[0];
    parts.push(
      `These symptoms may be associated with ${top.name.toLowerCase()}, ` +
      "though other explanations are also possible."
    );
    if (topResults.length > 1) {
      const others = topResults.slice(1, 3).map((r) => r.name.toLowerCase()).join(", ");
      parts.push(`Other considerations include ${others}.`);
    }
  }

  if (answers.severity === "severe") {
    parts.push("You described your symptoms as severe, which warrants closer attention.");
  }
  if (answers.worsening === "worse") {
    parts.push("You noted that symptoms are getting worse, which is important to monitor.");
  }
  if (answers.duration === "week" || answers.duration === "longer") {
    parts.push("The extended duration of your symptoms makes professional evaluation advisable.");
  }

  parts.push("This is an educational assessment, not a diagnosis. Please consult a healthcare professional for proper evaluation.");
  return parts.join(" ");
}

function selectFollowupQuestions(detected) {
  const questions = CORE_QUESTIONS.map((q) => ({ ...q }));
  for (const q of CONDITIONAL_QUESTIONS) {
    if ([...q.relevantSymptoms].some((s) => detected.has(s))) {
      const { relevantSymptoms, ...rest } = q;
      questions.push({ ...rest });
    }
  }
  return questions.slice(0, 6);
}

const SYNONYM_DISPLAY = {
  headache: "Headache", migraine: "Severe Migraine",
  dizziness: "Dizziness / Lightheadedness", confusion: "Confusion",
  numbness: "Numbness or Tingling", vision_changes: "Vision Changes",
  speech_difficulty: "Difficulty Speaking", cough: "Cough",
  sore_throat: "Sore Throat", runny_nose: "Runny / Stuffy Nose",
  shortness_of_breath: "Shortness of Breath", wheezing: "Wheezing",
  chest_congestion: "Chest Congestion", chest_pain: "Chest Pain or Pressure",
  heart_palpitations: "Heart Palpitations", swollen_legs: "Swollen Legs / Ankles",
  nausea: "Nausea", vomiting: "Vomiting", diarrhea: "Diarrhea",
  stomach_pain: "Stomach / Abdominal Pain", bloating: "Bloating",
  constipation: "Constipation", loss_of_appetite: "Loss of Appetite",
  fever: "Fever", chills: "Chills / Shivering", fatigue: "Fatigue / Tiredness",
  body_aches: "Body Aches / Muscle Pain", weight_loss: "Unexplained Weight Loss",
  night_sweats: "Night Sweats", rash: "Skin Rash", itching: "Itching",
  swelling: "Swelling", joint_pain: "Joint Pain", back_pain: "Back Pain",
  neck_stiffness: "Stiff Neck", anxiety: "Anxiety / Worry",
  sadness: "Persistent Sadness", insomnia: "Insomnia / Sleep Problems",
};

function offlineAnalysis(description, selected, answers, preEmergency) {
  const fullText = description + " " + selected.join(" ");
  const detected = normalizeSymptoms(fullText);
  const detectedSet = new Set(detected);

  // Score all patterns
  const scored = [];
  for (const pattern of OFFLINE_PATTERNS) {
    const result = scorePattern(pattern, detectedSet, answers);
    if (result) scored.push(result);
  }
  scored.sort((a, b) => b.confidence - a.confidence);
  const topResults = scored.slice(0, 5);

  const emergency = preEmergency;
  const risk = determineRisk(topResults[0] || null, emergency, answers);

  // Build explanations (strip internal keys)
  const explanations = topResults.map((r) => ({
    name: r.name,
    description: r.description,
    confidence: r.confidence,
  }));
  if (explanations.length === 0) {
    explanations.push({
      name: "General Assessment",
      description:
        "Your symptom combination does not closely match a common pattern in the offline engine. A healthcare professional can provide a proper evaluation.",
      confidence: 25,
    });
  }

  // Aggregate advice from top match
  let nextSteps, seeDoctor;
  if (topResults.length > 0) {
    nextSteps = [...topResults[0]._nextSteps];
    seeDoctor = [...topResults[0]._seeDoctor];
  } else {
    nextSteps = [
      "Rest and stay well-hydrated",
      "Monitor your symptoms over the next 24–48 hours",
      "Keep a symptom diary noting any changes",
    ];
    seeDoctor = [
      "Symptoms persist for more than a few days",
      "Symptoms worsen significantly",
      "New or concerning symptoms develop",
    ];
  }
  if (risk === "high") {
    seeDoctor.unshift("Seek medical attention as soon as possible");
  }

  // Symptoms understood
  const symptomsUnderstood = detected.map((s) => {
    return SYNONYM_DISPLAY[s] || s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  });

  return {
    demo_mode: true,
    symptoms_understood: symptomsUnderstood.length > 0 ? symptomsUnderstood : selected,
    emergency_message: emergency,
    risk_level: risk,
    possible_explanations: explanations,
    reasoning_summary: buildReasoning(detected, topResults, answers),
    recommended_next_steps: nextSteps,
    when_to_see_doctor: seeDoctor,
  };
}

// ─── Gemini API ────────────────────────────────────────────────

async function callGemini(systemPrompt, userMessage) {
  if (DEMO_MODE || !geminiClient) return null;

  try {
    console.log(`  ${new Date().toISOString()}  Calling Gemini API (model: ${GEMINI_MODEL})`);
    const response = await geminiClient.models.generateContent({
      model: GEMINI_MODEL,
      contents: userMessage,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: "application/json",
        temperature: 0.3,
        maxOutputTokens: 2048,
      },
    });

    let content = (response.text || "").trim();
    // Handle markdown code-block wrapping
    if (content.startsWith("```")) {
      const lines = content.split("\n");
      content =
        lines[lines.length - 1].trim() === "```"
          ? lines.slice(1, -1).join("\n")
          : lines.slice(1).join("\n");
    }

    return JSON.parse(content);
  } catch (err) {
    console.error(`  ${new Date().toISOString()}  Gemini API error: ${err.message}`);
    return null;
  }
}

// ─── System Prompts ────────────────────────────────────────────

const FOLLOWUP_SYSTEM_PROMPT = `You are SmartDiag AI, an educational health symptom analyzer.
Your role is STRICTLY educational — you must NEVER provide a medical diagnosis.

A user has described their symptoms. Generate 3-5 relevant follow-up questions to better
understand their situation. Questions should cover: duration, severity, onset pattern,
relevant context, and any associated symptoms they may not have mentioned.

Each question should have 3-4 multiple-choice options.

You MUST respond with valid JSON only, in this exact format:
{
  "questions": [
    {
      "id": "q1",
      "question": "How long have you been experiencing these symptoms?",
      "options": [
        {"value": "hours", "label": "Less than 24 hours"},
        {"value": "days", "label": "1-3 days"},
        {"value": "week", "label": "About a week"},
        {"value": "longer", "label": "More than a week"}
      ]
    }
  ]
}

Be concise, clear, and empathetic. Do not include any text outside the JSON.`;

const ANALYSIS_SYSTEM_PROMPT = `You are SmartDiag AI, an educational health symptom analyzer.
Your role is STRICTLY educational — you must NEVER provide a medical diagnosis or
claim to replace a doctor. You identify POSSIBLE EXPLANATIONS for symptoms, not diagnoses.

Analyze the user's symptoms and follow-up answers. Return a structured assessment.

CRITICAL RULES:
- Never say "you have [condition]". Say "your symptoms could be consistent with [condition]".
- Always use hedging language: "possible", "may suggest", "could indicate", "consistent with".
- If symptoms suggest a medical emergency, set emergency_message and risk_level to "high".
- Include a clear reasoning_summary explaining your thinking in plain, simple language.
- Recommend professional medical consultation when appropriate.

You MUST respond with valid JSON only, in this exact format:
{
  "symptoms_understood": ["symptom 1 in plain language", "symptom 2"],
  "emergency_message": null,
  "risk_level": "low",
  "possible_explanations": [
    {
      "name": "Possible Condition Name",
      "description": "Brief educational description of why symptoms could match",
      "confidence": 65
    }
  ],
  "reasoning_summary": "Plain-language explanation of the AI's thinking process for the user.",
  "recommended_next_steps": ["Step 1", "Step 2"],
  "when_to_see_doctor": ["Condition 1", "Condition 2"]
}

risk_level must be one of: "low", "moderate", "high".
confidence is an integer 5-95 representing how well the explanation matches.
Provide 2-5 possible_explanations sorted by confidence descending.
emergency_message should be a string ONLY if symptoms suggest urgent danger, otherwise null.

Do not include any text outside the JSON.`;

// ─── Static Files & API Routes ─────────────────────────────────

// Serve the frontend SPA
app.use(express.static(path.join(__dirname)));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    demo_mode: DEMO_MODE,
    model: GEMINI_MODEL,
  });
});

app.post("/api/questions", async (req, res) => {
  const symptomText = (req.body.description || "").trim();
  const selectedSymptoms = req.body.selected_symptoms || [];

  if (!symptomText && selectedSymptoms.length === 0) {
    return res.status(400).json({ error: "Please describe your symptoms or select at least one." });
  }

  let userMessage = `I am experiencing the following symptoms: ${symptomText}`;
  if (selectedSymptoms.length > 0) {
    userMessage += `\nI have also selected these symptom categories: ${selectedSymptoms.join(", ")}`;
  }

  if (DEMO_MODE) {
    const detected = new Set(normalizeSymptoms(symptomText + " " + selectedSymptoms.join(" ")));
    const questions = selectFollowupQuestions(detected);
    console.log(`  ${new Date().toISOString()}  Demo mode: returning context-aware follow-up questions (${detected.size} detected symptoms)`);
    return res.json({ demo_mode: true, questions });
  }

  const result = await callGemini(FOLLOWUP_SYSTEM_PROMPT, userMessage);
  if (!result) {
    return res.status(503).json({
      error: "AI service temporarily unavailable. Please try again or use demo mode.",
      fallback: true,
    });
  }

  if (!result.questions || !Array.isArray(result.questions)) {
    return res.status(502).json({ error: "Unexpected AI response format.", fallback: true });
  }

  res.json({ demo_mode: false, questions: result.questions });
});

app.post("/api/analyze", async (req, res) => {
  const symptomText = (req.body.description || "").trim();
  const selectedSymptoms = req.body.selected_symptoms || [];
  const answers = req.body.answers || {};

  if (!symptomText && selectedSymptoms.length === 0) {
    return res.status(400).json({ error: "Please describe your symptoms or select at least one." });
  }

  // Build context for the AI
  let userMessage = `I am experiencing the following symptoms: ${symptomText}`;
  if (selectedSymptoms.length > 0) {
    userMessage += `\nSelected symptom categories: ${selectedSymptoms.join(", ")}`;
  }
  if (Object.keys(answers).length > 0) {
    userMessage += "\n\nAnswers to follow-up questions:\n";
    for (const [qId, answer] of Object.entries(answers)) {
      userMessage += `- ${qId}: ${answer}\n`;
    }
  }

  // Pre-LLM emergency check
  const fullText =
    symptomText +
    " " +
    selectedSymptoms.join(" ") +
    " " +
    Object.values(answers).join(" ");
  const preEmergency = checkEmergencyKeywords(fullText);

  if (DEMO_MODE) {
    console.log(`  ${new Date().toISOString()}  Demo mode: returning offline analysis`);
    return res.json(offlineAnalysis(symptomText, selectedSymptoms, answers, preEmergency));
  }

  let result = await callGemini(ANALYSIS_SYSTEM_PROMPT, userMessage);
  if (!result) {
    console.log(`  ${new Date().toISOString()}  Gemini unavailable, returning offline fallback`);
    return res.json(offlineAnalysis(symptomText, selectedSymptoms, answers, preEmergency));
  }

  // Post-LLM validation
  result = validateLlmResponse(result);

  // Merge pre-LLM emergency detection
  if (preEmergency && !result.emergency_message) {
    result.emergency_message = preEmergency;
    result.risk_level = "high";
  }

  res.json({ demo_mode: false, ...result });
});

// ─── Start Server ──────────────────────────────────────────────

const mode = DEMO_MODE
  ? "DEMO (no API key)"
  : `LIVE (model: ${GEMINI_MODEL})`;

console.log("");
console.log("  🩺  SmartDiag AI Server");
console.log("  ─────────────────────────────");
console.log(`  Mode:    ${mode}`);
console.log(`  Local:   http://localhost:${PORT}`);
console.log(`  Health:  http://localhost:${PORT}/api/health`);
console.log("  Press Ctrl+C to stop\n");

// Auto-open browser after a short delay
setTimeout(() => {
  const url = `http://localhost:${PORT}`;
  const cmd =
    process.platform === "win32"
      ? `start "" "${url}"`
      : process.platform === "darwin"
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd, () => {});
}, 1500).unref();

app.listen(PORT, "0.0.0.0", () => {
  console.log(`  ✓ Server listening on port ${PORT}`);
});
