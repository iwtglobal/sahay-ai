from app.agents.language_agent import LanguageAgent
from app.core.config import configured_secret
from app.services import voice as voice_mod
from app.services.voice import VoiceService, clean_transcript


def test_clean_transcript_drops_punctuation_only():
    assert clean_transcript(" , ? ") == ""
    assert clean_transcript("मेरा नाम सोहन है") == "मेरा नाम सोहन है"


def test_configured_secret_rejects_placeholders():
    assert configured_secret("") == ""
    assert configured_secret("your-groq-api-key-here") == ""
    assert configured_secret(' "changeme" ') == ""
    assert configured_secret("gsk_live_example") == "gsk_live_example"


def test_transcribe_without_keys_raises(monkeypatch):
    monkeypatch.setattr(voice_mod, "get_settings", lambda: type("S", (), {
        "sarvam_api_key": "your-sarvam-api-key-here",
        "sarvam_stt_model": "saaras:v4",
        "sarvam_tts_model": "bulbul:v3",
        "sarvam_tts_speaker": "priya",
        "sarvam_translate_model": "mayura:v1",
        "groq_api_key": "your-groq-api-key-here",
        "groq_whisper_model": "whisper-large-v3",
    })())
    service = VoiceService()
    assert service.status() == {"sarvam": False, "groq": False, "cloud": False}
    try:
        service.transcribe(b"not-audio", "hi")
        assert False, "expected RuntimeError"
    except RuntimeError as exc:
        assert "This phone" in str(exc)


def test_urdu_script_hindi_becomes_devanagari():
    agent = LanguageAgent()

    class FakeTranslator:
        def translate(self, text):
            return "मेरा नाम सोहन सोनी है मेरी उम्र चालीस साल है"

    agent._get_translator = lambda source, target: FakeTranslator()
    spoken = "میرا نام سوہلان سونی ہے میرے عمر چالی سال ہے"
    converted = agent.normalize_spoken_text(spoken, "hi")
    assert "मेरा नाम" in converted
    assert "میرا" not in converted
    assert agent.normalize_spoken_text("मेरा नाम सोहन है", "hi") == "मेरा नाम सोहन है"
