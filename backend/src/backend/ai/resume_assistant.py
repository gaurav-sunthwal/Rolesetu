"""The model call behind the resume editor's assistant.

The model only proposes edits to lines it is shown, by id. It never touches the
file: the editor makes the edits, code checks every id, and a separate check
(`modules/resume_editor/assistant.py`) flags any skill or number the person's
own words and data do not support.
"""

from typing import Literal

from pydantic import BaseModel, Field

from backend.ai.llm_client import generate_structured
from backend.ai.prompts import load_prompt

PROMPT_VERSION = 3
PROMPT_NAME = f"edit_resume.v{PROMPT_VERSION}"


class ProposedEdit(BaseModel):
    action: Literal["change", "remove", "add_below", "add_skill", "set_link"]
    line: str = ""
    style_like: str = ""
    text: str = ""


class ProposedQuestion(BaseModel):
    """A fact only the person knows (a number, a result), asked about one line."""

    line: str
    question: str


class AssistantAnswer(BaseModel):
    reply: str
    edits: list[ProposedEdit] = Field(default_factory=list)
    questions: list[ProposedQuestion] = Field(default_factory=list)


async def propose_edits(context: str) -> AssistantAnswer:
    result = await generate_structured(
        context,
        AssistantAnswer,
        purpose="resume-assistant",
        system_instruction=load_prompt("edit_resume", PROMPT_VERSION),
    )
    assert isinstance(result, AssistantAnswer)
    return result
