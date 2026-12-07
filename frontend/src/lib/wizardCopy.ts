export type WizardCopy = {
  title: string;
  lede: string;
  stages: string[];
  saved: string;
  edit: string;
  chat: string;
  dashboard: string;
  required: string;
};

const COPY: Record<string, WizardCopy> = {
  en: {
    title: "Create your RAJSAARTHI AI account",
    lede: "Each step is saved. You can leave, come back, and edit any completed step.",
    stages: ["Mobile", "Details", "Identity", "Papers", "Eligibility"],
    saved: "Saved",
    edit: "Edit this step",
    chat: "Ask RAJSAARTHI AI",
    dashboard: "Activity",
    required: "Please complete the required fields.",
  },
  hi: {
    title: "RAJSAARTHI AI खाता बनाएँ",
    lede: "हर चरण सहेजा जाता है। आप बाद में लौटकर पूरे चरण संपादित कर सकते हैं।",
    stages: ["मोबाइल", "विवरण", "पहचान", "कागज़", "पात्रता"],
    saved: "सहेजा गया",
    edit: "यह चरण संपादित करें",
    chat: "RAJSAARTHI AI से पूछें",
    dashboard: "गतिविधि",
    required: "आवश्यक फ़ील्ड भरें।",
  },
};

export function wizardCopy(language: string): WizardCopy {
  return COPY[language] || COPY.en;
}
