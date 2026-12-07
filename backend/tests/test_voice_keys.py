from app.core.config import configured_secret
from app.services import voice as voice_mod
from app.services.voice import VoiceService


def test_configured_secret_rejects_placeholders():
    assert configured_secret("") == ""
    assert configured_secret("your-groq-api-key-here") == ""
    assert configured_secret(' "changeme" ') == ""
    assert configured_secret("gsk_live_example") == "gsk_live_example"


def test_transcribe_without_keys_raises(monkeypatch):
    monkeypatch.setattr(voice_mod, "get_settings", lambda: type("S", (), {
        "sarvam_api_key": "your-sarvam-api-key-here",
        "sarvam_stt_model": "saarika:v2",
        "sarvam_tts_model": "bulbul:v2",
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
