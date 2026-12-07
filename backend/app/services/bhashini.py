"""Bhashini ULCA client with a prototype fallback when keys are absent."""

from __future__ import annotations

import logging
from typing import Any, Dict, Optional

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_service = None

BHASHINI_LANGS = {
    "hi": "hi",
    "en": "en",
    "mwr": "hi",  # Marwari maps to Hindi baseline until dialect models are live
}


class BhashiniService:
    def __init__(self):
        settings = get_settings()
        self.api_key = settings.bhashini_api_key
        self.user_id = settings.bhashini_user_id
        self.inference_url = settings.bhashini_inference_url

    @property
    def live(self) -> bool:
        return bool(self.api_key and self.user_id)

    def status(self) -> Dict[str, Any]:
        return {
            "provider": "bhashini",
            "mode": "live" if self.live else "prototype",
            "languages": ["hi", "en"],
            "dialects_planned": ["mwr", "dhd", "har", "mew", "bhb"],
            "note": "Rajasthan dialects use the Hindi baseline until Bhashini pipeline IDs are issued.",
        }

    def transcribe(self, audio_bytes: bytes, language: str = "hi") -> Dict[str, Any]:
        lang = BHASHINI_LANGS.get(language, "hi")
        if self.live:
            try:
                text = self._call_asr(audio_bytes, lang)
                return {"text": text, "language": lang, "provider": "bhashini", "mode": "live"}
            except Exception as exc:
                logger.warning("Bhashini ASR failed, using prototype: %s", exc)
        return {
            "text": "Main widow hoon, ghar chalane mein madad chahiye.",
            "language": lang,
            "provider": "bhashini",
            "mode": "prototype",
            "note": "Sample ASR until ULCA credentials are configured.",
        }

    def synthesize(self, text: str, language: str = "hi") -> Dict[str, Any]:
        lang = BHASHINI_LANGS.get(language, "hi")
        if self.live:
            try:
                audio = self._call_tts(text, lang)
                return {"audio_base64": audio, "language": lang, "provider": "bhashini", "mode": "live"}
            except Exception as exc:
                logger.warning("Bhashini TTS failed, using prototype: %s", exc)
        return {
            "audio_base64": None,
            "spoken_text": text,
            "language": lang,
            "provider": "bhashini",
            "mode": "prototype",
            "note": "Audio is not generated in prototype mode. The spoken text is returned for the demo.",
        }

    def _headers(self) -> Dict[str, str]:
        return {
            "Authorization": self.api_key,
            "userID": self.user_id,
            "Content-Type": "application/json",
        }

    def _call_asr(self, audio_bytes: bytes, language: str) -> str:
        import base64

        payload = {
            "pipelineTasks": [
                {
                    "taskType": "asr",
                    "config": {
                        "language": {"sourceLanguage": language},
                        "audioFormat": "wav",
                        "samplingRate": 16000,
                    },
                }
            ],
            "inputData": {"audio": [{"audioContent": base64.b64encode(audio_bytes).decode("ascii")}]},
        }
        with httpx.Client(timeout=30) as client:
            response = client.post(self.inference_url, headers=self._headers(), json=payload)
            response.raise_for_status()
            data = response.json()
        return data["pipelineResponse"][0]["output"][0]["source"]

    def _call_tts(self, text: str, language: str) -> Optional[str]:
        payload = {
            "pipelineTasks": [
                {
                    "taskType": "tts",
                    "config": {
                        "language": {"sourceLanguage": language},
                        "gender": "female",
                    },
                }
            ],
            "inputData": {"input": [{"source": text}]},
        }
        with httpx.Client(timeout=30) as client:
            response = client.post(self.inference_url, headers=self._headers(), json=payload)
            response.raise_for_status()
            data = response.json()
        return data["pipelineResponse"][0]["audio"][0]["audioContent"]


def get_bhashini_service() -> BhashiniService:
    global _service
    if _service is None:
        _service = BhashiniService()
    return _service
