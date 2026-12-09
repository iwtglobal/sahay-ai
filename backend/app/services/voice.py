"""
RAJSAARTHI AI - Voice Service
========================

Speech-to-text and text-to-speech services.
- Sarvam AI for Indian languages (Telugu, Hindi, etc.)
- Groq Whisper as fallback for English

Author: Jagadeep Mamidi
"""

import base64
import io
import logging
from typing import Optional

import httpx
from groq import Groq
from tenacity import retry, stop_after_attempt, wait_exponential
from tenacity.retry import retry_if_exception_type

from app.core.config import configured_secret, get_settings

logger = logging.getLogger(__name__)

INDIAN_LANGUAGES = {"te", "hi", "ta", "kn", "ml", "or", "bn", "mr", "gu", "pa"}

def clean_transcript(text: Optional[str]) -> str:
    """Drop empty or punctuation-only STT results so we can retry the listen."""
    cleaned = " ".join(str(text or "").split())
    meaningful = "".join(ch for ch in cleaned if ch not in ".,!?;:।-…")
    if not meaningful.strip():
        return ""
    return cleaned


SARVAM_LANGUAGE_MAP = {
    "te": "te-IN",
    "hi": "hi-IN",
    "ta": "ta-IN",
    "kn": "kn-IN",
    "ml": "ml-IN",
    "or": "od-IN",
    "bn": "bn-IN",
    "mr": "mr-IN",
    "gu": "gu-IN",
    "pa": "pa-IN",
    "en": "en-IN",
}


class VoiceService:
    """
    Voice service for STT, TTS, and translation.

    Uses Sarvam AI for Indian languages (check dashboard for free tier limits)
    Falls back to Groq Whisper for English.

    Sarvam Docs: https://docs.sarvam.ai/
    Sarvam Dashboard: https://dashboard.sarvam.ai/
    """

    def __init__(self):
        settings = get_settings()
        self.sarvam_api_key = configured_secret(settings.sarvam_api_key)
        self.sarvam_stt_model = settings.sarvam_stt_model or "saaras:v4"
        if "saarika" in self.sarvam_stt_model.lower() or ":v2" in self.sarvam_stt_model.lower():
            self.sarvam_stt_model = "saaras:v4"
        self.sarvam_tts_model = settings.sarvam_tts_model or "bulbul:v3"
        if "v2" in self.sarvam_tts_model.lower():
            self.sarvam_tts_model = "bulbul:v3"
        self.sarvam_tts_speaker = (settings.sarvam_tts_speaker or "priya").lower()
        self.sarvam_translate_model = settings.sarvam_translate_model

        self.groq_api_key = configured_secret(settings.groq_api_key)
        if self.groq_api_key and not self.groq_api_key.startswith("gsk_"):
            logger.warning("GROQ_API_KEY does not look like a Groq key; ignoring it for STT")
            self.groq_api_key = ""
        self.groq_client = Groq(api_key=self.groq_api_key) if self.groq_api_key else None
        self.groq_whisper_model = settings.groq_whisper_model
        self._sarvam_usable = bool(self.sarvam_api_key)
        self._groq_usable = bool(self.groq_client)

        self._init_sarvam()

    def _init_sarvam(self):
        """Initialize Sarvam client if API key is available."""
        self.sarvam_client = None
        if not self.sarvam_api_key:
            self._sarvam_usable = False
            return
        try:
            from sarvamai import SarvamAI

            self.sarvam_client = SarvamAI(api_subscription_key=self.sarvam_api_key)
            logger.info("Sarvam AI client initialized")
        except ImportError:
            logger.warning("sarvamai package not installed. Using HTTP fallback.")
        except Exception as e:
            logger.warning(f"Failed to initialize Sarvam client: {e}")

    def _map_language(self, lang_code: Optional[str]) -> str:
        """Map language code to Sarvam format."""
        if lang_code is None:
            return "unknown"
        normalized = str(lang_code).lower().strip()
        base = normalized.split("-")[0]
        return SARVAM_LANGUAGE_MAP.get(base, normalized)

    def _normalize_base_language(self, lang_code: Optional[str]) -> Optional[str]:
        """Normalize language to base ISO code (e.g. en-IN -> en)."""
        if not lang_code:
            return None
        return str(lang_code).lower().strip().split("-")[0]

    def _is_indian_language(self, lang_code: Optional[str]) -> bool:
        """Check if language is an Indian language supported by Sarvam AI.

        English (plain 'en' or any 'en-*' locale) is always routed to Groq Whisper,
        not Sarvam, per the implementation plan.
        """
        if lang_code is None:
            return True  # Default to Sarvam for unknown/undetected languages
        lang = str(lang_code).lower().strip()
        base = lang.split("-")[0]
        # English in any form (en, en-US, en-IN, en-GB …) → Groq Whisper
        if base == "en":
            return False
        return base in INDIAN_LANGUAGES

    def _auth_failed(self, exc: Exception) -> bool:
        text = str(exc).lower()
        return any(
            token in text
            for token in (
                "401",
                "403",
                "invalid_api_key",
                "invalid api key",
                "authentication",
                "unauthorized",
                "forbidden",
            )
        )

    def status(self) -> dict:
        return {
            "sarvam": self._sarvam_usable,
            "groq": self._groq_usable,
            "cloud": self._sarvam_usable or self._groq_usable,
        }

    def _audio_upload(self, filename: Optional[str], content_type: Optional[str]) -> tuple:
        name = (filename or "audio.webm").replace("\\", "/").split("/")[-1] or "audio.webm"
        media = (content_type or "").split(";")[0].strip().lower()
        if "mp4" in media or name.endswith(".m4a") or name.endswith(".mp4"):
            return (name if "." in name else "audio.m4a", media or "audio/mp4")
        if "ogg" in media or name.endswith(".ogg"):
            return (name if "." in name else "audio.ogg", media or "audio/ogg")
        if "wav" in media or name.endswith(".wav"):
            return (name if "." in name else "audio.wav", media or "audio/wav")
        if not name.endswith(".webm"):
            name = "audio.webm"
        return (name, media or "audio/webm")

    def transcribe_sarvam(
        self,
        audio_bytes: bytes,
        language_code: str = "unknown",
        filename: Optional[str] = None,
        content_type: Optional[str] = None,
    ) -> str:
        """
        Transcribe audio using Sarvam AI saaras.

        Supports: Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada,
                  Malayalam, Marathi, Punjabi, Odia
        """
        if self.sarvam_client is None:
            raise RuntimeError("Sarvam client not initialized")

        upload_name, _media = self._audio_upload(filename, content_type)
        audio_io = io.BytesIO(audio_bytes)
        audio_io.name = upload_name

        kwargs = {
            "file": audio_io,
            "model": self.sarvam_stt_model,
            "language_code": language_code,
        }
        if str(self.sarvam_stt_model).startswith("saaras"):
            kwargs["mode"] = "transcribe"
        response = self.sarvam_client.speech_to_text.transcribe(**kwargs)

        if hasattr(response, "transcript"):
            return clean_transcript(response.transcript)
        return clean_transcript(str(response))

    def transcribe_sarvam_http(
        self,
        audio_bytes: bytes,
        language_code: str = "unknown",
        filename: Optional[str] = None,
        content_type: Optional[str] = None,
    ) -> str:
        """
        Transcribe audio using Sarvam AI HTTP API (fallback if SDK fails).
        """

        @retry(
            stop=stop_after_attempt(3),
            wait=wait_exponential(multiplier=1, min=2, max=10),
        )
        def _call():
            with httpx.Client(timeout=30.0) as client:
                upload_name, media = self._audio_upload(filename, content_type)
                files = {"file": (upload_name, audio_bytes, media)}
                data = {"model": self.sarvam_stt_model, "language_code": language_code}
                if str(self.sarvam_stt_model).startswith("saaras"):
                    data["mode"] = "transcribe"
                headers = {"api-subscription-key": self.sarvam_api_key}

                response = client.post(
                    "https://api.sarvam.ai/speech-to-text",
                    files=files,
                    data=data,
                    headers=headers,
                )
                response.raise_for_status()
                return response.json()

        result = _call()
        return clean_transcript(result.get("transcript", ""))

    def transcribe_groq(
        self,
        audio_bytes: bytes,
        language: Optional[str] = None,
        filename: Optional[str] = None,
        content_type: Optional[str] = None,
    ) -> str:
        """
        Transcribe audio using Groq Whisper.

        Faster but less accurate for Indian languages.
        Best for English.
        """
        if not self.groq_client:
            raise RuntimeError("GROQ_API_KEY is not configured")
        upload_name, _media = self._audio_upload(filename, content_type)
        audio_file = io.BytesIO(audio_bytes)
        audio_file.name = upload_name

        normalized_language = self._normalize_base_language(language)
        if normalized_language in {
            "hi",
            "mr",
            "marwari",
            "mewari",
            "dhundhari",
            "harauti",
            "shekhawati",
            "bagri",
            "wagdi",
            "mewati",
            "ur",
        }:
            normalized_language = "hi"
        # Whisper auto-detect often writes Hindi speech in Urdu (Arabic) script.
        groq_language = (
            normalized_language
            if normalized_language
            in {
                "en",
                "es",
                "fr",
                "de",
                "it",
                "pt",
                "zh",
                "ja",
                "ko",
                "ru",
                "hi",
                "bn",
                "ta",
                "te",
                "mr",
                "gu",
                "kn",
                "ml",
                "pa",
            }
            else None
        )

        result = self.groq_client.audio.transcriptions.create(
            file=audio_file,
            model=self.groq_whisper_model,
            language=groq_language,
            response_format="text",
        )
        # Groq may return plain text string for response_format="text".
        if isinstance(result, str):
            return clean_transcript(result)
        return clean_transcript(getattr(result, "text", str(result)))

    def transcribe(
        self,
        audio_bytes: bytes,
        language_code: Optional[str] = None,
        filename: Optional[str] = None,
        content_type: Optional[str] = None,
    ) -> str:
        """
        Transcribe audio to text.

        Automatically routes to Sarvam for Indian languages,
        Groq Whisper for English.

        Args:
            audio_bytes: Audio file content (WebM/WAV/MP3)
            language_code: Language code (e.g., 'te', 'hi', 'en')

        Returns:
            Transcribed text
        """
        lang = self._map_language(language_code)
        base_lang = self._normalize_base_language(language_code)

        text = ""
        if self._sarvam_usable and self._is_indian_language(language_code):
            try:
                if self.sarvam_client:
                    try:
                        text = self.transcribe_sarvam(
                            audio_bytes, lang, filename=filename, content_type=content_type
                        )
                    except Exception as sdk_exc:
                        if self._auth_failed(sdk_exc):
                            raise
                        logger.warning(f"Sarvam SDK STT failed: {sdk_exc}, trying HTTP")
                        if self.sarvam_api_key:
                            text = self.transcribe_sarvam_http(
                                audio_bytes, lang, filename=filename, content_type=content_type
                            )
                elif self.sarvam_api_key:
                    text = self.transcribe_sarvam_http(
                        audio_bytes, lang, filename=filename, content_type=content_type
                    )
            except Exception as e:
                if self._auth_failed(e):
                    self._sarvam_usable = False
                    logger.warning("Sarvam STT rejected the API key")
                else:
                    logger.warning(f"Sarvam STT failed: {e}, falling back to Groq")

        if not text and self._groq_usable:
            try:
                text = self.transcribe_groq(
                    audio_bytes, base_lang, filename=filename, content_type=content_type
                )
            except Exception as e:
                if self._auth_failed(e):
                    self._groq_usable = False
                    logger.warning("Groq STT rejected the API key")
                else:
                    logger.warning(f"Groq STT failed: {e}")

        if not text:
            if not self._sarvam_usable and not self._groq_usable:
                raise RuntimeError(
                    "Cloud speech is unavailable. Use This phone, or set a valid "
                    "SARVAM_API_KEY or GROQ_API_KEY."
                )
            raise ValueError("No speech was recognised. Try again.")

        try:
            from app.agents.language_agent import get_language_agent

            return get_language_agent().normalize_spoken_text(text, base_lang or language_code)
        except Exception:
            return text

    def _female_speaker(self) -> str:
        model = (self.sarvam_tts_model or "").lower()
        speaker = self.sarvam_tts_speaker
        if "v3" in model:
            return speaker if speaker in {
                "ritu", "priya", "neha", "pooja", "simran", "kavya",
                "ishita", "shreya", "roopa", "tanya", "shruti", "suhani", "kavitha",
            } else "priya"
        if "v4" in model:
            return speaker if "_" in speaker else "simran_hi_conversational"
        return speaker if speaker in {"anushka", "manisha", "vidya", "arya"} else "anushka"

    def _audio_from_tts(self, response) -> bytes:
        audios = getattr(response, "audios", None)
        if audios:
            return base64.b64decode(audios[0])
        if hasattr(response, "audio"):
            return base64.b64decode(response.audio)
        if isinstance(response, dict):
            items = response.get("audios") or []
            if items:
                return base64.b64decode(items[0])
            if response.get("audio"):
                return base64.b64decode(response["audio"])
        return base64.b64decode(str(response))

    def text_to_speech(
        self,
        text: str,
        language_code: str = "te-IN",
        voice_style: str = "conversational",
    ) -> bytes:
        """
        Convert text to speech using Sarvam AI.

        Soft female Hindi/English voice on bulbul:v3 (Priya).
        """
        spoken = " ".join((text or "").split())
        if not spoken:
            raise ValueError("Empty text")
        speaker = self._female_speaker()
        model = self.sarvam_tts_model
        if self.sarvam_client is not None:
            try:
                response = self.sarvam_client.text_to_speech.convert(
                    text=spoken,
                    language_code=language_code,
                    model=model,
                    speaker=speaker,
                    pace=0.9,
                )
                return self._audio_from_tts(response)
            except Exception as e:
                logger.warning(f"Sarvam SDK TTS failed: {e}, trying HTTP")

        if not self.sarvam_api_key:
            raise RuntimeError("Sarvam client not initialized")

        with httpx.Client(timeout=30.0) as client:
            response = client.post(
                "https://api.sarvam.ai/text-to-speech",
                headers={"api-subscription-key": self.sarvam_api_key},
                json={
                    "text": spoken[:1400],
                    "language_code": language_code,
                    "speaker": speaker,
                    "model": model,
                    "pace": 0.9,
                },
            )
            response.raise_for_status()
            return self._audio_from_tts(response.json())

    def translate(self, text: str, source_language: str, target_language: str) -> str:
        """
        Translate text between languages.

        Args:
            text: Text to translate
            source_language: Source language code (e.g., 'te')
            target_language: Target language code (e.g., 'en')

        Returns:
            Translated text
        """
        if self.sarvam_client is None:
            raise RuntimeError("Sarvam client not initialized")

        source = self._map_language(source_language)
        target = self._map_language(target_language)

        response = self.sarvam_client.text.translate(
            input=text, source_language=source, target_language=target
        )

        if hasattr(response, "translated_text"):
            return response.translated_text
        return str(response)


_voice_service: Optional[VoiceService] = None


def get_voice_service() -> VoiceService:
    """Get or create singleton voice service."""
    global _voice_service
    if _voice_service is None:
        _voice_service = VoiceService()
    return _voice_service
