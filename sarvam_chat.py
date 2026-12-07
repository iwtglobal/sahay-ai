import os
from pathlib import Path

from sarvamai import SarvamAI

env_path = Path(__file__).resolve().parent / ".env"
if env_path.exists():
    for line in env_path.read_text().splitlines():
        if line.startswith("SARVAM_API_KEY="):
            value = line.split("=", 1)[1].strip().strip('"').strip("'")
            if value:
                os.environ["SARVAM_API_KEY"] = value
            break

key = os.environ.get("SARVAM_API_KEY", "").strip()
if not key:
    raise SystemExit("Set SARVAM_API_KEY in .env, then run this script again.")

client = SarvamAI(api_subscription_key=key)
response = client.chat.completions(
    model="sarvam-105b-conversations",
    messages=[{"role": "user", "content": "Reply with one short sentence: hello."}],
    reasoning_effort=None,
    max_tokens=64,
)
print(response.choices[0].message.content)
