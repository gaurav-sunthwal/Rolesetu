"""The single place every model call goes through.

Prompts live in `prompts/<name>.v<N>.md` and use `$name` placeholders. Changing a
prompt means adding a new version file and pointing PROMPT_VERSIONS at it, so
the call log always says which wording produced which post.
"""

import asyncio
import logging
import time
from pathlib import Path
from string import Template
from typing import Protocol

from google import genai
from google.genai import errors
from pydantic import BaseModel
from tenacity import AsyncRetrying, retry_if_exception_type, stop_after_attempt, wait_exponential

from marketing.config import Settings
from marketing.store import Store

logger = logging.getLogger(__name__)

PROMPTS_DIR = Path(__file__).parent / "prompts"
PROMPT_VERSIONS: dict[str, int] = {
    "planner": 1,
    "short": 4,
    "linkedin": 1,
    "reddit_reply": 1,
    "reddit_post": 2,
    "critic": 2,
    "revise": 1,
    "reel_angle": 2,
    "reel_script": 2,
    "reel_caption": 2,
}


_COOLDOWN_SECONDS = 600.0


class LLMUnavailableError(Exception):
    """Every model and key failed. The run stops for that channel and says so."""


def load_prompt(name: str) -> tuple[str, str]:
    """Returns (template text, versioned id such as 'planner.v1')."""
    prompt_id = f"{name}.v{PROMPT_VERSIONS[name]}"
    return (PROMPTS_DIR / f"{prompt_id}.md").read_text(), prompt_id


def render_prompt(name: str, variables: dict[str, str]) -> tuple[str, str]:
    text, prompt_id = load_prompt(name)
    return Template(text).substitute(variables), prompt_id


class LLM(Protocol):
    async def generate[T: BaseModel](
        self,
        prompt_name: str,
        variables: dict[str, str],
        schema: type[T],
        *,
        temperature: float = 0.8,
    ) -> T: ...


class _Busy(Exception):
    """The model was overloaded or slow: worth one more try after a pause."""


class GeminiLLM:
    def __init__(self, settings: Settings, store: Store) -> None:
        if not settings.llm_keys:
            raise LLMUnavailableError("Set LLM_API_KEY_1 in marketing/.env.")
        self._settings = settings
        self._store = store
        # A model that was overloaded is tried last for a while, so one outage costs
        # one slow call, not a slow call for every draft in the run.
        self._cooling_until: dict[str, float] = {}

    def _models(self) -> list[str]:
        now = time.monotonic()
        models = self._settings.llm_models
        healthy = [m for m in models if self._cooling_until.get(m, 0.0) <= now]
        return healthy + [m for m in models if m not in healthy]

    async def generate[T: BaseModel](
        self,
        prompt_name: str,
        variables: dict[str, str],
        schema: type[T],
        *,
        temperature: float = 0.8,
    ) -> T:
        prompt, prompt_id = render_prompt(prompt_name, variables)
        last_error: Exception | None = None
        for model in self._models():
            for key in self._settings.llm_keys:
                started = time.monotonic()
                try:
                    result, usage = await self._call_with_retries(
                        key, model, prompt, schema, temperature
                    )
                except (errors.APIError, _Busy, TimeoutError) as exc:
                    last_error = exc
                    if isinstance(exc, _Busy):
                        self._cooling_until[model] = time.monotonic() + _COOLDOWN_SECONDS
                    self._store.log_llm_call(
                        prompt=prompt_id,
                        model=model,
                        input_tokens=None,
                        output_tokens=None,
                        duration_ms=round((time.monotonic() - started) * 1000),
                        ok=False,
                        error=f"{type(exc).__name__}: {str(exc)[:200]}",
                    )
                    logger.warning("%s failed on %s: %s", prompt_id, model, exc)
                    continue
                self._store.log_llm_call(
                    prompt=prompt_id,
                    model=model,
                    input_tokens=usage[0],
                    output_tokens=usage[1],
                    duration_ms=round((time.monotonic() - started) * 1000),
                    ok=True,
                )
                return result
        raise LLMUnavailableError(f"Every model failed for {prompt_id}: {last_error}")

    async def _call_with_retries[T: BaseModel](
        self, key: str, model: str, prompt: str, schema: type[T], temperature: float
    ) -> tuple[T, tuple[int | None, int | None]]:
        async for attempt in AsyncRetrying(
            retry=retry_if_exception_type(_Busy),
            stop=stop_after_attempt(2),
            wait=wait_exponential(multiplier=2, max=20),
            reraise=True,
        ):
            with attempt:
                return await self._call_once(key, model, prompt, schema, temperature)
        raise AssertionError("unreachable")

    async def _call_once[T: BaseModel](
        self, key: str, model: str, prompt: str, schema: type[T], temperature: float
    ) -> tuple[T, tuple[int | None, int | None]]:
        # JSON output with a schema exists only on v1beta; google-genai 3 defaults to v1.
        # The SDK's own timeout too: cancelling its call from outside does not always stop a
        # request that is stuck waiting, so a hung model could hold a reel for good.
        client = genai.Client(
            api_key=key,
            http_options={
                "api_version": "v1beta",
                "timeout": int(self._settings.llm_timeout_seconds * 1000),
            },
        )
        config: genai.types.GenerateContentConfigDict = {
            "response_mime_type": "application/json",
            "response_schema": schema,
            "temperature": temperature,
        }
        try:
            response = await asyncio.wait_for(
                client.aio.models.generate_content(model=model, contents=prompt, config=config),
                timeout=self._settings.llm_timeout_seconds,
            )
        except TimeoutError as exc:
            raise _Busy("timed out") from exc
        except errors.ServerError as exc:
            raise _Busy(str(exc)) from exc
        parsed = response.parsed
        if not isinstance(parsed, schema):
            raise _Busy("no parseable answer")
        usage = response.usage_metadata
        return parsed, (
            usage.prompt_token_count if usage else None,
            usage.candidates_token_count if usage else None,
        )
