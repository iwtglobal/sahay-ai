export type ChatChrome = {
  title: string;
  newConversation: string;
  sessionPrefix: string;
  emptyHeadline: string;
  emptyBody: string;
  starters: [string, string, string];
  placeholder: string;
  listening: string;
  transcribing: string;
  loading: string;
  officialPage: string;
  send: string;
  stopVoice: string;
  speak?: string;
  connectionFailed: string;
  languageChanged: string;
  selectorAria: string;
  dialectLabel?: string;
  documentsHeading?: string;
  profileEmpty?: string;
  voiceStart?: string;
  voiceHint?: string;
  voiceLive?: string;
  voiceEnd?: string;
  voiceGreeting?: string;
  voiceSpeakNow?: string;
  voiceThinking?: string;
  voiceReply?: string;
  typeInstead?: string;
};

const COPY: Record<string, ChatChrome> = {
  en: {
    title: "Ask RAJSAARTHI AI",
    newConversation: "New conversation",
    sessionPrefix: "Session",
    emptyHeadline: "Ask about a scheme or your situation.",
    emptyBody:
      "Retrieval uses the curated catalog first. Confirm the last step on the official site.",
    starters: [
      "I am a farmer with land. What can I apply for?",
      "How do I get an Ayushman Bharat card?",
      "Is there a loan for a small shop?",
    ],
    placeholder: "Ask about a scheme",
    listening: "Listening…",
    transcribing: "Transcribing…",
    loading: "Looking up scheme records",
    officialPage: "Official page",
    send: "Send",
    stopVoice: "Stop voice",
    speak: "Speak your question",
    connectionFailed: "Connection failed. Check that the API is running, then try again.",
    languageChanged: "Language set to {name}",
    selectorAria: "Response language",
    dialectLabel: "Spoken dialect",
    documentsHeading: "Papers to carry",
    profileEmpty: "Start with your name and mobile number. Then I will ask age, income, work, and place.",
    voiceStart: "Start voice chat",
    voiceHint: "Talk in Hindi or English. No typing needed — I listen, answer, then listen again.",
    voiceLive: "Voice chat on",
    voiceEnd: "End voice chat",
    voiceGreeting:
      "Namaste. I am Rajsaarthi. Please tell me your full name and mobile number, or ask about a scheme.",
    voiceSpeakNow: "Speak now",
    voiceThinking: "Finding schemes for you",
    voiceReply: "Speaking reply",
    typeInstead: "Or type if you prefer",
  },
  hi: {
    title: "RAJSAARTHI AI से पूछें",
    newConversation: "नई बातचीत",
    sessionPrefix: "सत्र",
    emptyHeadline: "किसी योजना या अपनी स्थिति के बारे में पूछें।",
    emptyBody: "खोज पहले क्यूरेटेड कैटलॉग से होती है। आखिरी चरण आधिकारिक साइट पर जाँचें।",
    starters: [
      "मेरे पास ज़मीन है, मैं किसान हूँ। मैं किस योजना के लिए आवेदन कर सकता हूँ?",
      "आयुष्मान भारत कार्ड कैसे बनवाएँ?",
      "छोटे दुकान के लिए ऋण है क्या?",
    ],
    placeholder: "किसी योजना के बारे में पूछें",
    listening: "सुन रहे हैं…",
    transcribing: "लिख रहे हैं…",
    loading: "योजना रिकॉर्ड खोज रहे हैं",
    officialPage: "आधिकारिक पृष्ठ",
    send: "भेजें",
    stopVoice: "आवाज़ बंद करें",
    speak: "सवाल बोलें",
    connectionFailed: "कनेक्शन नहीं हुआ। API चल रही है, यह जाँचकर फिर कोशिश करें।",
    languageChanged: "भाषा {name} पर सेट हुई",
    selectorAria: "उत्तर की भाषा",
    dialectLabel: "बोली",
    documentsHeading: "साथ रखने वाले कागज़",
    profileEmpty: "पहले अपना नाम और मोबाइल नंबर बताएं। फिर मैं उम्र, आय, काम और जगह पूछूँगा।",
    voiceStart: "आवाज़ से बात शुरू करें",
    voiceHint: "हिंदी या अंग्रेज़ी में बोलें। लिखने की ज़रूरत नहीं — मैं सुनूँगा, जवाब दूँगा, फिर फिर सुनूँगा।",
    voiceLive: "आवाज़ चैट चालू",
    voiceEnd: "आवाज़ चैट बंद करें",
    voiceGreeting:
      "नमस्ते। मैं राजसारथी हूँ। कृपया अपना पूरा नाम और मोबाइल नंबर बताइए, या किसी योजना के बारे में पूछिए।",
    voiceSpeakNow: "अब बोलिए",
    voiceThinking: "योजनाएँ ढूँढ रहे हैं",
    voiceReply: "जवाब बोल रहे हैं",
    typeInstead: "चाहें तो लिख भी सकते हैं",
  },
  te: {
    title: "RAJSAARTHI AI ని అడగండి",
    newConversation: "కొత్త సంభాషణ",
    sessionPrefix: "సెషన్",
    emptyHeadline: "ఒక పథకం లేదా మీ పరిస్థితి గురించి అడగండి.",
    emptyBody: "వెతుకులాట ముందుగా క్యాటలాగ్ నుంచి జరుగుతుంది. చివరి దశ అధికారిక సైట్‌లో నిర్ధారించండి.",
    starters: [
      "నేను రైతుని, నాకు భూమి ఉంది. ఏ పథకాలకు దరఖాస్తు చేయవచ్చు?",
      "ఆయుష్మాన్ భారత్ కార్డు ఎలా తీసుకోవాలి?",
      "చిన్న దుకాణానికి రుణం ఉందా?",
    ],
    placeholder: "ఒక పథకం గురించి అడగండి",
    listening: "వింటున్నాం…",
    transcribing: "వ్రాస్తున్నాం…",
    loading: "పథక రికార్డులు చూస్తున్నాం",
    officialPage: "అధికారిక పేజీ",
    send: "పంపండి",
    stopVoice: "వాయిస్ ఆపండి",
    connectionFailed: "కనెక్షన్ విఫలమైంది. API నడుస్తోందో చూసి మళ్లీ ప్రయత్నించండి.",
    languageChanged: "భాష {name}కి సెట్ అయింది",
    selectorAria: "సమాధాన భాష",
  },
  ta: {
    title: "RAJSAARTHI AI இடம் கேளுங்கள்",
    newConversation: "புதிய உரையாடல்",
    sessionPrefix: "அமர்வு",
    emptyHeadline: "ஒரு திட்டம் அல்லது உங்கள் நிலை பற்றி கேளுங்கள்.",
    emptyBody: "தேடல் முதலில் பட்டியலிலிருந்து நடக்கிறது. கடைசி படியை அதிகாரப்பூர்வ தளத்தில் உறுதிப்படுத்தவும்.",
    starters: [
      "நான் விவசாயி, எனக்கு நிலம் உள்ளது. எந்தத் திட்டங்களுக்கு விண்ணப்பிக்கலாம்?",
      "ஆயுஷ்மான் பாரத் அட்டை எப்படி பெறுவது?",
      "சிறிய கடைக்கு கடன் உள்ளதா?",
    ],
    placeholder: "ஒரு திட்டம் பற்றி கேளுங்கள்",
    listening: "கேட்கிறோம்…",
    transcribing: "எழுதுகிறோம்…",
    loading: "திட்டப் பதிவுகளை தேடுகிறோம்",
    officialPage: "அதிகாரப்பூர்வ பக்கம்",
    send: "அனுப்பு",
    stopVoice: "குரலை நிறுத்து",
    connectionFailed: "இணைப்பு தோல்வி. API இயங்குகிறதா என பார்த்து மீண்டும் முயலவும்.",
    languageChanged: "மொழி {name} ஆக அமைக்கப்பட்டது",
    selectorAria: "பதில் மொழி",
  },
  kn: {
    title: "RAJSAARTHI AI ಅನ್ನು ಕೇಳಿ",
    newConversation: "ಹೊಸ ಸಂಭಾಷಣೆ",
    sessionPrefix: "ಸೆಷನ್",
    emptyHeadline: "ಯೋಜನೆ ಅಥವಾ ನಿಮ್ಮ ಪರಿಸ್ಥಿತಿ ಬಗ್ಗೆ ಕೇಳಿ.",
    emptyBody: "ಹುಡುಕಾಟ ಮೊದಲು ಕ್ಯಾಟಲಾಗ್‌ನಿಂದ ನಡೆಯುತ್ತದೆ. ಕೊನೆಯ ಹಂತವನ್ನು ಅಧಿಕೃತ ತಾಣದಲ್ಲಿ ಖಚಿತಪಡಿಸಿ.",
    starters: [
      "ನಾನು ರೈತ, ನನಗೆ ಭೂಮಿ ಇದೆ. ಯಾವ ಯೋಜನೆಗಳಿಗೆ ಅರ್ಜಿ ಹಾಕಬಹುದು?",
      "ಆಯುಷ್ಮಾನ್ ಭಾರತ್ ಕಾರ್ಡ್ ಹೇಗೆ ಪಡೆಯುವುದು?",
      "ಚಿಕ್ಕ ಅಂಗಡಿಗೆ ಸಾಲ ಇದೆಯೇ?",
    ],
    placeholder: "ಯೋಜನೆ ಬಗ್ಗೆ ಕೇಳಿ",
    listening: "ಕೇಳುತ್ತಿದ್ದೇವೆ…",
    transcribing: "ಬರೆಯುತ್ತಿದ್ದೇವೆ…",
    loading: "ಯೋಜನೆ ದಾಖಲೆಗಳನ್ನು ನೋಡುತ್ತಿದ್ದೇವೆ",
    officialPage: "ಅಧಿಕೃತ ಪುಟ",
    send: "ಕಳುಹಿಸಿ",
    stopVoice: "ಧ್ವನಿ ನಿಲ್ಲಿಸಿ",
    connectionFailed: "ಸಂಪರ್ಕ ವಿಫಲ. API ಚಾಲನೆಯಲ್ಲಿದೆಯೇ ನೋಡಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    languageChanged: "ಭಾಷೆ {name} ಗೆ ಹೊಂದಿಸಲಾಗಿದೆ",
    selectorAria: "ಉತ್ತರದ ಭಾಷೆ",
  },
  ml: {
    title: "RAJSAARTHI AI നോട് ചോദിക്കുക",
    newConversation: "പുതിയ സംഭാഷണം",
    sessionPrefix: "സെഷൻ",
    emptyHeadline: "ഒരു പദ്ധതിയെക്കുറിച്ചോ നിങ്ങളുടെ സാഹചര്യത്തെക്കുറിച്ചോ ചോദിക്കുക.",
    emptyBody: "തിരച്ചിൽ ആദ്യം കാറ്റലോഗിൽ നിന്നാണ്. അവസാന ഘട്ടം ഔദ്യോഗിക സൈറ്റിൽ ഉറപ്പാക്കുക.",
    starters: [
      "ഞാൻ കർഷകനാണ്, എനിക്ക് ഭൂമിയുണ്ട്. ഏത് പദ്ധതികൾക്ക് അപേക്ഷിക്കാം?",
      "ആയുഷ്മാൻ ഭാരത് കാർഡ് എങ്ങനെ ലഭിക്കും?",
      "ചെറിയ കടയ്ക്ക് വായ്പയുണ്ടോ?",
    ],
    placeholder: "ഒരു പദ്ധതിയെക്കുറിച്ച് ചോദിക്കുക",
    listening: "കേൾക്കുന്നു…",
    transcribing: "എഴുതുന്നു…",
    loading: "പദ്ധതി രേഖകൾ നോക്കുന്നു",
    officialPage: "ഔദ്യോഗിക പേജ്",
    send: "അയയ്ക്കുക",
    stopVoice: "വോയ്‌സ് നിർത്തുക",
    connectionFailed: "കണക്ഷൻ പരാജയപ്പെട്ടു. API പ്രവർത്തിക്കുന്നുണ്ടോ നോക്കി വീണ്ടും ശ്രമിക്കുക.",
    languageChanged: "ഭാഷ {name} ആയി സജ്ജമാക്കി",
    selectorAria: "മറുപടി ഭാഷ",
  },
  bn: {
    title: "RAJSAARTHI AI-কে জিজ্ঞাসা করুন",
    newConversation: "নতুন কথোপকথন",
    sessionPrefix: "সেশন",
    emptyHeadline: "কোনো প্রকল্প বা আপনার পরিস্থিতি নিয়ে জিজ্ঞাসা করুন।",
    emptyBody: "খোঁজ আগে ক্যাটালগ থেকে হয়। শেষ ধাপ সরকারি সাইটে নিশ্চিত করুন।",
    starters: [
      "আমি কৃষক, আমার জমি আছে। কোন প্রকল্পে আবেদন করতে পারি?",
      "আয়ুষ্মান ভারত কার্ড কীভাবে নেবেন?",
      "ছোট দোকানের জন্য ঋণ আছে কি?",
    ],
    placeholder: "একটি প্রকল্প সম্পর্কে জিজ্ঞাসা করুন",
    listening: "শুনছি…",
    transcribing: "লিখছি…",
    loading: "প্রকল্পের রেকর্ড খুঁজছি",
    officialPage: "সরকারি পাতা",
    send: "পাঠান",
    stopVoice: "ভয়েস বন্ধ করুন",
    connectionFailed: "সংযোগ ব্যর্থ। API চলছে কিনা দেখে আবার চেষ্টা করুন।",
    languageChanged: "ভাষা {name} করা হয়েছে",
    selectorAria: "উত্তরের ভাষা",
  },
  mr: {
    title: "RAJSAARTHI AI ला विचारा",
    newConversation: "नवीन संभाषण",
    sessionPrefix: "सत्र",
    emptyHeadline: "योजना किंवा तुमच्या परिस्थितीबद्दल विचारा.",
    emptyBody: "शोध आधी कॅटलॉगमधून होतो. शेवटचे पाऊल अधिकृत साइटवर तपासा.",
    starters: [
      "मी शेतकरी आहे, माझ्याकडे जमीन आहे. कोणत्या योजनांसाठी अर्ज करू?",
      "आयुष्मान भारत कार्ड कसे मिळवावे?",
      "छोट्या दुकानासाठी कर्ज आहे का?",
    ],
    placeholder: "योजनेबद्दल विचारा",
    listening: "ऐकत आहोत…",
    transcribing: "लिहित आहोत…",
    loading: "योजनेचे रेकॉर्ड पाहत आहोत",
    officialPage: "अधिकृत पृष्ठ",
    send: "पाठवा",
    stopVoice: "आवाज थांबवा",
    connectionFailed: "कनेक्शन अयशस्वी. API चालू आहे का ते पाहून पुन्हा प्रयत्न करा.",
    languageChanged: "भाषा {name} वर सेट झाली",
    selectorAria: "उत्तराची भाषा",
  },
  gu: {
    title: "RAJSAARTHI AI ને પૂછો",
    newConversation: "નવી વાતચીત",
    sessionPrefix: "સત્ર",
    emptyHeadline: "યોજના અથવા તમારી પરિસ્થિતિ વિશે પૂછો.",
    emptyBody: "શોધ પહેલા કેટલોગમાંથી થાય છે. છેલ્લું પગલું સત્તાવાર સાઇટ પર ચકાસો.",
    starters: [
      "હું ખેડૂત છું, મારી પાસે જમીન છે. કઈ યોજનાઓ માટે અરજી કરી શકું?",
      "આયુષ્માન ભારત કાર્ડ કેવી રીતે મેળવવું?",
      "નાની દુકાન માટે લોન છે?",
    ],
    placeholder: "યોજના વિશે પૂછો",
    listening: "સાંભળી રહ્યા છીએ…",
    transcribing: "લખી રહ્યા છીએ…",
    loading: "યોજના રેકોર્ડ જોઈ રહ્યા છીએ",
    officialPage: "સત્તાવાર પાનું",
    send: "મોકલો",
    stopVoice: "અવાજ બંધ કરો",
    connectionFailed: "કનેક્શન નિષ્ફળ. API ચાલે છે કે નહીં તે જોઈને ફરી પ્રયાસ કરો.",
    languageChanged: "ભાષા {name} પર સેટ થઈ",
    selectorAria: "જવાબની ભાષા",
  },
  or: {
    title: "RAJSAARTHI AI କୁ ପଚାରନ୍ତୁ",
    newConversation: "ନୂଆ ବାର୍ତ୍ତାଳାପ",
    sessionPrefix: "ଅଧିବେଶନ",
    emptyHeadline: "ଏକ ଯୋଜନା କିମ୍ବା ଆପଣଙ୍କ ଅବସ୍ଥା ବିଷୟରେ ପଚାରନ୍ତୁ।",
    emptyBody: "ସନ୍ଧାନ ପ୍ରଥମେ କାଟାଲଗରୁ ହୁଏ। ଶେଷ ପଦକ୍ଷେପ ସରକାରୀ ସାଇଟରେ ନିଶ୍ଚିତ କରନ୍ତୁ।",
    starters: [
      "ମୁଁ ଚାଷୀ, ମୋ ପାଖରେ ଜମି ଅଛି। କେଉଁ ଯୋଜନା ପାଇଁ ଆବେଦନ କରିପାରିବି?",
      "ଆୟୁଷ୍ମାନ ଭାରତ କାର୍ଡ କିପରି ପାଇବେ?",
      "ଛୋଟ ଦୋକାନ ପାଇଁ ଋଣ ଅଛି କି?",
    ],
    placeholder: "ଯୋଜନା ବିଷୟରେ ପଚାରନ୍ତୁ",
    listening: "ଶୁଣୁଛୁ…",
    transcribing: "ଲେଖୁଛୁ…",
    loading: "ଯୋଜନା ରେକର୍ଡ ଦେଖୁଛୁ",
    officialPage: "ସରକାରୀ ପୃଷ୍ଠା",
    send: "ପଠାନ୍ତୁ",
    stopVoice: "ସ୍ୱର ବନ୍ଦ କରନ୍ତୁ",
    connectionFailed: "ସଂଯୋଗ ବିଫଳ। API ଚାଲିଛି କି ନାହିଁ ଦେଖି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
    languageChanged: "ଭାଷା {name} କରାଯାଇଛି",
    selectorAria: "ଉତ୍ତର ଭାଷା",
  },
  pa: {
    title: "RAJSAARTHI AI ਨੂੰ ਪੁੱਛੋ",
    newConversation: "ਨਵੀਂ ਗੱਲਬਾਤ",
    sessionPrefix: "ਸੈਸ਼ਨ",
    emptyHeadline: "ਕਿਸੇ ਯੋਜਨਾ ਜਾਂ ਆਪਣੀ ਸਥਿਤੀ ਬਾਰੇ ਪੁੱਛੋ।",
    emptyBody: "ਖੋਜ ਪਹਿਲਾਂ ਕੈਟਾਲਾਗ ਤੋਂ ਹੁੰਦੀ ਹੈ। ਆਖਰੀ ਕਦਮ ਅਧਿਕਾਰਤ ਸਾਈਟ ਤੇ ਪੱਕਾ ਕਰੋ।",
    starters: [
      "ਮੈਂ ਕਿਸਾਨ ਹਾਂ, ਮੇਰੇ ਕੋਲ ਜ਼ਮੀਨ ਹੈ। ਕਿਹੜੀਆਂ ਯੋਜਨਾਵਾਂ ਲਈ ਅਰਜ਼ੀ ਦੇ ਸਕਦਾ ਹਾਂ?",
      "ਆਯੁਸ਼ਮਾਨ ਭਾਰਤ ਕਾਰਡ ਕਿਵੇਂ ਬਣਵਾਈਏ?",
      "ਛੋਟੀ ਦੁਕਾਨ ਲਈ ਕਰਜ਼ਾ ਹੈ?",
    ],
    placeholder: "ਯੋਜਨਾ ਬਾਰੇ ਪੁੱਛੋ",
    listening: "ਸੁਣ ਰਹੇ ਹਾਂ…",
    transcribing: "ਲਿਖ ਰਹੇ ਹਾਂ…",
    loading: "ਯੋਜਨਾ ਰਿਕਾਰਡ ਵੇਖ ਰਹੇ ਹਾਂ",
    officialPage: "ਅਧਿਕਾਰਤ ਪੰਨਾ",
    send: "ਭੇਜੋ",
    stopVoice: "ਆਵਾਜ਼ ਬੰਦ ਕਰੋ",
    connectionFailed: "ਕਨੈਕਸ਼ਨ ਅਸਫਲ। API ਚੱਲ ਰਹੀ ਹੈ ਤਾਂ ਦੇਖ ਕੇ ਫਿਰ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
    languageChanged: "ਭਾਸ਼ਾ {name} ਸੈੱਟ ਹੋਈ",
    selectorAria: "ਜਵਾਬ ਦੀ ਭਾਸ਼ਾ",
  },
};

export function chatCopy(lang: string): ChatChrome & {
  dialectLabel: string;
  documentsHeading: string;
  profileEmpty: string;
} {
  return { ...COPY.en, ...(COPY[lang] ?? {}) } as ChatChrome & {
    dialectLabel: string;
    documentsHeading: string;
    profileEmpty: string;
  };
}
