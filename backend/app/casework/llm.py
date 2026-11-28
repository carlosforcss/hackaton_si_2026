"""The only network seam of the agent: one JSON-mode chat completion."""

import json
import logging

import openai

from app import config
from app.errors import ApiError

logger = logging.getLogger("app.agent")

_client: openai.AsyncOpenAI | None = None


def _get_client(api_key: str) -> openai.AsyncOpenAI:
    global _client
    if _client is None:
        _client = openai.AsyncOpenAI(api_key=api_key, timeout=50.0, max_retries=1)
    return _client


async def complete_json(system: str, messages: list[dict]) -> dict:
    """Runs one chat completion in JSON mode and returns the parsed object.

    The prompts must contain the word "JSON" (an API requirement of JSON mode).
    `temperature` / `max_tokens` are deliberately not sent: newer model families reject them."""
    api_key = config.OPENAI_API_KEY
    if api_key is None:
        raise ApiError(503, "agent.unavailable", "OpenAI API key not configured")
    client = _get_client(api_key)
    try:
        response = await client.chat.completions.create(
            model=config.OPENAI_MODEL,
            messages=[{"role": "system", "content": system}, *messages],
            response_format={"type": "json_object"},
        )
    except openai.OpenAIError as exc:
        logger.warning("openai call failed: %s (model=%s)", type(exc).__name__, config.OPENAI_MODEL)
        raise ApiError(502, "agent.upstream_error", type(exc).__name__) from exc
    try:
        parsed = json.loads(response.choices[0].message.content or "")
    except (json.JSONDecodeError, IndexError, AttributeError, TypeError) as exc:
        raise ApiError(502, "agent.upstream_error", "Reply is not JSON") from exc
    if not isinstance(parsed, dict):
        raise ApiError(502, "agent.upstream_error", "Reply is not a JSON object")
    return parsed
