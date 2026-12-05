"""The admin panel's reel server: sign-in, the job pipeline, posting, and video links."""

from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from marketing.auth import Admin, NotAllowedError
from marketing.channels import youtube
from marketing.channels.types import Published
from marketing.config import Settings
from marketing.llm import LLMUnavailableError
from marketing.media import reel
from marketing.media.probe import VideoInfo
from marketing.media.reel import ReelScript
from marketing.media.render import RenderError
from marketing.reel_jobs import ReelJob, VideoChannel
from marketing.reel_maker import ReelMaker, Tools
from marketing.reel_writer import ReelAngle, ReelDraft, RepostTexts, SceneDraft, check, to_script
from marketing.schemas import Claim, CriticReport
from marketing.server import create_server
from marketing.store import Store

ADMIN = {"Authorization": "Bearer admin"}


class FakeAuth:
    async def admin(self, authorization: str | None) -> Admin:
        if authorization == "Bearer admin":
            return Admin(email="owner@example.com")
        raise NotAllowedError("This account is not an admin.")


def good_draft() -> ReelDraft:
    return ReelDraft(
        scenes=[
            SceneDraft(kind="stop", voice="Stop. Don't hit Apply yet.", words=["Wait."]),
            SceneDraft(kind="jobpage", voice="See your match score first.", badge="1/2"),
            SceneDraft(kind="panel", voice="See exactly what's missing.", badge="2/2"),
        ],
        closing_voice="Free on Rolesetu. Link in bio.",
        caption="Don't hit Apply yet 👇\nSee your score first.\nWhat would you check?",
        hashtags=["jobsearch", "#careertips"],
        youtube_title="Don't Hit Apply Yet",
        x_post="Don't hit Apply yet. Check your match first. Free, link in profile.",
    )


class FakeLLM:
    def __init__(self, critic_problems: list[str] | None = None, busy_for: int = 0) -> None:
        self.calls: list[str] = []
        self.critic_problems = critic_problems or []
        # How many calls fail as "every model busy" before answers come.
        self.busy_for = busy_for

    async def generate[T: BaseModel](
        self,
        prompt_name: str,
        variables: dict[str, str],
        schema: type[T],
        *,
        temperature: float = 0.8,
    ) -> T:
        self.calls.append(prompt_name)
        if self.busy_for > 0:
            self.busy_for -= 1
            raise LLMUnavailableError("503")
        answers: dict[str, BaseModel] = {
            "reel_angle": ReelAngle(angle="Check before applying", hook="STOP", why="pain"),
            "reel_script": good_draft(),
            "critic": CriticReport(
                claims=[Claim(claim="free", supported=True, evidence="Free plan")],
                problems=self.critic_problems,
                verdict="revise" if self.critic_problems else "pass",
            ),
            "reel_caption": RepostTexts(
                caption="An old favourite 👀",
                hashtags=["jobs"],
                youtube_title="Old Favourite",
                x_post="An old favourite.",
            ),
        }
        answer = answers[prompt_name]
        assert isinstance(answer, schema)
        return answer


class FakeTools(Tools):
    def __init__(self) -> None:
        self.scripts: list[ReelScript] = []
        self.posted: list[tuple[str, VideoChannel]] = []
        self.fail_channel: VideoChannel | None = None
        super().__init__(
            prepare=self._prepare, render=self._render, probe=self._probe, publish=self._publish
        )

    async def _prepare(self, settings: Settings, script: ReelScript, base: Path, name: str) -> Path:
        self.scripts.append(script)
        props = settings.studio_dir / "public" / "runs" / f"reel-{name}" / "props.json"
        props.parent.mkdir(parents=True, exist_ok=True)
        props.write_text("{}")
        return props

    async def _render(
        self, settings: Settings, props: Path, out: Path, progress: reel.Progress | None
    ) -> Path:
        for share in (0.1, 0.5, 0.95, 1.0):
            if progress:
                progress(share)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(b"video")
        return out

    async def _probe(self, settings: Settings, video: Path) -> VideoInfo:
        return VideoInfo(seconds=18.0, width=1080, height=1920)

    async def _publish(
        self, settings: Settings, store: Store, job: ReelJob, channel: VideoChannel, video: Path
    ) -> Published:
        if channel == self.fail_channel:
            raise RuntimeError(f"{channel} refused the video")
        self.posted.append((job.id, channel))
        return Published(external_id="1", url=f"https://{channel}.example/{job.id}")


@pytest.fixture
def ready_settings(settings: Settings) -> Settings:
    return settings.model_copy(
        update={
            "meta_page_token": "t",
            "instagram_user_id": "1",
            "r2_account_id": "a",
            "r2_access_key_id": "k",
            "r2_secret_access_key": "s",
            "r2_bucket": "b",
            "youtube_client_id": "c",
            "youtube_client_secret": "s",
            "server_secret": "secret",
        }
    )


class Rig:
    def __init__(self, settings: Settings, store: Store, llm: FakeLLM) -> None:
        store.set_value(youtube.REFRESH_TOKEN_KEY, "refresh")
        self.tools = FakeTools()
        self.llm = llm
        self.app = create_server(
            settings,
            store,
            llm=llm,
            tools=self.tools,
            auth=FakeAuth(),
            run_worker=False,
            ai_wait_seconds=0,
        )
        self.client = TestClient(self.app)
        self.maker: ReelMaker = self.app.state.maker

    def create(self, **form: Any) -> dict[str, Any]:
        fields = {"channels": "instagram,youtube", **form}
        files = fields.pop("files", None)
        answer = self.client.post("/api/studio/jobs", data=fields, files=files, headers=ADMIN)
        assert answer.status_code == 201, answer.text
        body: dict[str, Any] = answer.json()
        return body

    def get(self, job_id: str) -> dict[str, Any]:
        body: dict[str, Any] = self.client.get(f"/api/studio/jobs/{job_id}", headers=ADMIN).json()
        return body


@pytest.fixture
def rig(ready_settings: Settings, store: Store) -> Rig:
    return Rig(ready_settings, store, FakeLLM())


def test_every_route_needs_an_admin(rig: Rig) -> None:
    assert rig.client.get("/api/studio/jobs").status_code == 403
    denied = rig.client.get("/api/studio/jobs", headers={"Authorization": "Bearer someone"})
    assert denied.status_code == 403
    assert denied.json()["detail"] == "This account is not an admin."
    assert rig.client.post("/api/studio/jobs", data={"channels": "youtube"}).status_code == 403
    assert rig.client.get("/health").status_code == 200


def test_status_lists_connected_channels(rig: Rig) -> None:
    body = rig.client.get("/api/studio/status", headers=ADMIN).json()
    assert body["channels"] == [
        {"name": "instagram", "ready": True},
        {"name": "facebook", "ready": True},
        {"name": "youtube", "ready": True},
        {"name": "x", "ready": False},
    ]


async def test_new_reel_goes_through_every_step_to_review(rig: Rig) -> None:
    job = rig.create(idea="2am applying")
    assert job["status"] == "queued"
    assert [s["key"] for s in job["steps"]] == [
        "think",
        "script",
        "check",
        "voice",
        "render",
        "review",
        "post",
    ]

    assert await rig.maker.run_once()
    job = rig.get(job["id"])
    assert job["status"] == "review"
    states = {s["key"]: s["state"] for s in job["steps"]}
    assert states == {
        "think": "done",
        "script": "done",
        "check": "done",
        "voice": "done",
        "render": "done",
        "review": "active",
        "post": "pending",
    }
    assert job["angle"] == "Check before applying"
    assert "https://rolesetu.tech" in job["caption"]
    assert "https://rolesetu.tech" in job["youtube_description"]
    assert job["youtube_title"].endswith("#shorts")
    assert job["hashtags"] == ["jobsearch", "careertips"]
    assert job["video_url"].startswith(f"/api/studio/video/{job['id']}?")
    # The sign-up scene always closes the reel.
    assert [line.scene for line in rig.tools.scripts[0].lines][-1] == "signup"
    assert rig.tools.posted == []


async def test_approving_posts_with_the_edited_caption(rig: Rig, store: Store) -> None:
    job = rig.create()
    await rig.maker.run_once()
    answer = rig.client.post(
        f"/api/studio/jobs/{job['id']}/approve", json={"caption": "My own words"}, headers=ADMIN
    )
    assert answer.json()["status"] == "approved"
    await rig.maker.run_once()
    job = rig.get(job["id"])
    assert job["status"] == "done"
    assert job["results"]["instagram"]["url"] == f"https://instagram.example/{job['id']}"
    assert job["results"]["youtube"]["url"]
    stored = store.get_job(job["id"])
    assert stored is not None and stored.caption == "My own words"
    assert {s["key"]: s["state"] for s in job["steps"]}["post"] == "done"


async def test_auto_post_skips_review(rig: Rig) -> None:
    job = rig.create(auto_post="true")
    await rig.maker.run_once()
    assert rig.get(job["id"])["status"] == "approved"
    await rig.maker.run_once()
    job = rig.get(job["id"])
    assert job["status"] == "done"
    assert {s["key"]: s["state"] for s in job["steps"]}["review"] == "skipped"


async def test_one_channel_failing_does_not_stop_the_other(rig: Rig) -> None:
    rig.tools.fail_channel = "youtube"
    job = rig.create(auto_post="true")
    await rig.maker.run_once()
    await rig.maker.run_once()
    job = rig.get(job["id"])
    assert job["status"] == "done"
    assert job["results"]["youtube"]["error"] == "youtube refused the video"
    # A retry posts only where it failed.
    rig.tools.fail_channel = None
    rig.client.post(f"/api/studio/jobs/{job['id']}/approve", json={}, headers=ADMIN)
    assert rig.get(job["id"])["status"] == "done"


async def test_script_that_keeps_failing_the_fact_check_fails_the_job(
    ready_settings: Settings, store: Store
) -> None:
    rig = Rig(ready_settings, store, FakeLLM(critic_problems=["Remove the claim about speed"]))
    job = rig.create()
    await rig.maker.run_once()
    job = rig.get(job["id"])
    assert job["status"] == "failed"
    assert "fact-check" in job["error"] and "speed" in job["error"]
    assert rig.llm.calls.count("reel_script") == 3
    assert rig.tools.scripts == []


async def test_cancel_and_redo(rig: Rig) -> None:
    job = rig.create()
    cancelled = rig.client.post(f"/api/studio/jobs/{job['id']}/cancel", headers=ADMIN).json()
    assert cancelled["status"] == "cancelled"
    assert not await rig.maker.run_once()
    redone = rig.client.post(f"/api/studio/jobs/{job['id']}/redo", headers=ADMIN).json()
    assert redone["status"] == "queued" and redone["attempt"] == 2
    await rig.maker.run_once()
    assert rig.get(job["id"])["status"] == "review"


async def test_cancel_while_working_stops_at_the_next_step(rig: Rig, store: Store) -> None:
    job_id = rig.create()["id"]
    stored = store.get_job(job_id)
    assert stored is not None
    stored.status, stored.cancel_requested = "working", True
    store.save_job(stored)
    stored.status = "queued"
    store.save_job(stored)
    await rig.maker.run_once()
    assert rig.get(job_id)["status"] == "cancelled"
    assert rig.tools.scripts == []


async def test_repost_uses_the_upload_and_writes_captions(rig: Rig) -> None:
    missing = rig.client.post(
        "/api/studio/jobs", data={"mode": "repost", "channels": "youtube"}, headers=ADMIN
    )
    assert missing.status_code == 422
    job = rig.create(
        mode="repost",
        idea="old reel about autofill",
        files={"file": ("old.mp4", b"video-bytes", "video/mp4")},
    )
    assert [s["key"] for s in job["steps"]] == ["caption", "review", "post"]
    await rig.maker.run_once()
    job = rig.get(job["id"])
    assert job["status"] == "review"
    assert job["caption"].startswith("An old favourite")
    video = rig.client.get(job["video_url"])
    assert video.status_code == 200 and video.content == b"video-bytes"


async def test_uploaded_clip_opens_a_new_reel(rig: Rig) -> None:
    rig.create(files={"file": ("me.mov", b"clip", "video/quicktime")})
    await rig.maker.run_once()
    first = rig.tools.scripts[0].lines[0]
    assert first.scene == "clip" and first.clip is not None
    assert first.clip.end == 3.5 and first.clip.fill


def test_uploads_are_checked(rig: Rig) -> None:
    wrong = rig.client.post(
        "/api/studio/jobs",
        data={"channels": "youtube"},
        files={"file": ("notes.txt", b"x", "text/plain")},
        headers=ADMIN,
    )
    assert wrong.status_code == 422
    assert (
        rig.client.post("/api/studio/jobs", data={"channels": "x"}, headers=ADMIN).json()["detail"]
        == "Not connected on the server: x."
    )


async def test_video_links_need_a_valid_signature(rig: Rig) -> None:
    job = rig.create()
    await rig.maker.run_once()
    url = rig.get(job["id"])["video_url"]
    assert rig.client.get(url).status_code == 200
    assert rig.client.get(url.replace("sig=", "sig=0")).status_code == 403
    expired = f"/api/studio/video/{job['id']}?expires=1&sig=abc"
    assert rig.client.get(expired).status_code == 403


def test_restart_requeues_work_but_never_reposts(rig: Rig, store: Store) -> None:
    working = ReelJob(created_by="a", mode="new", channels=["youtube"], status="working")
    posting = ReelJob(created_by="a", mode="new", channels=["youtube"], status="posting")
    for job in (working, posting):
        job.reset_steps()
        store.save_job(job)
    rig.maker.recover()
    assert (store.get_job(working.id) or working).status == "queued"
    after = store.get_job(posting.id)
    assert after is not None and after.status == "failed"
    assert "Check each platform" in (after.error or "")


def test_jobs_are_paged_newest_first(rig: Rig) -> None:
    ids = [rig.create()["id"] for _ in range(22)]
    first = rig.client.get("/api/studio/jobs", headers=ADMIN).json()
    assert [j["id"] for j in first["items"]] == ids[::-1][:20]
    second = rig.client.get(
        "/api/studio/jobs", params={"before": first["next"]}, headers=ADMIN
    ).json()
    assert [j["id"] for j in second["items"]] == ids[::-1][20:]
    assert second["next"] is None


def test_writer_rules() -> None:
    facts = "Free plan"
    draft = good_draft()
    assert check(draft, facts, has_clip=False) == []
    no_opener = draft.model_copy(update={"scenes": draft.scenes[1:] + draft.scenes[1:2]})
    assert "Start with an opener" in check(no_opener, facts, has_clip=False)[0]
    assert check(no_opener, facts, has_clip=True) == []
    wordy = draft.model_copy(
        update={"scenes": [*draft.scenes[:2], SceneDraft(kind="panel", voice="word " * 20)]}
    )
    assert any("20 words" in p for p in check(wordy, facts, has_clip=False))
    script = to_script(draft, None)
    assert [line.scene for line in script.lines] == ["stop", "jobpage", "panel", "signup"]
    assert script.lines[0].text == ["Apply", "STOP", "Wait."]
    assert script.lines[1].badge == "1/2"


async def test_render_progress_is_read_from_remotion(
    settings: Settings, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    async def fake_run(_: Settings, *args: str, on_line: Any = None) -> None:
        for line in ("Getting composition", "Rendered 30/60", "Rendered 60/60", "Encoded 60/60"):
            on_line(line)

    monkeypatch.setattr(reel.render, "run_remotion", fake_run)
    seen: list[float] = []
    props = tmp_path / "run" / "props.json"
    props.parent.mkdir()
    props.write_text("{}")
    await reel.render_prepared(settings, props, tmp_path / "out.mp4", seen.append)
    assert seen == [0.45, 0.9, 1.0]
    assert not props.parent.exists()


async def test_a_busy_ai_is_waited_out(ready_settings: Settings, store: Store) -> None:
    rig = Rig(ready_settings, store, FakeLLM(busy_for=2))
    job = rig.create()
    await rig.maker.run_once()
    assert rig.get(job["id"])["status"] == "review"


async def test_an_ai_busy_for_too_long_fails_with_a_clear_message(
    ready_settings: Settings, store: Store
) -> None:
    rig = Rig(ready_settings, store, FakeLLM(busy_for=3))
    job = rig.create()
    await rig.maker.run_once()
    job = rig.get(job["id"])
    assert job["status"] == "failed"
    assert job["error"] == "The AI stayed busy for several minutes. Press Redo to try again."


async def test_a_render_crash_says_what_happened(rig: Rig) -> None:
    async def crash(*_: Any) -> Path:
        raise RenderError("Rendering failed:\nTarget closed")

    rig.tools.render = crash
    job = rig.create()
    await rig.maker.run_once()
    job = rig.get(job["id"])
    assert job["status"] == "failed"
    assert job["error"].startswith("The video could not be drawn")
    assert {s["key"]: s["state"] for s in job["steps"]}["render"] == "failed"


def test_openers_never_contradict_the_voice() -> None:
    draft = good_draft()
    no_words = draft.model_copy(
        update={
            "scenes": [
                SceneDraft(kind="blind", voice="Tired of retyping your resume on every form?"),
                *draft.scenes[1:],
            ]
        }
    )
    first = to_script(no_words, None).lines[0]
    assert first.scene == "stop"
    assert first.text == ["Apply", "STOP", "Tired of retyping your resume on every…"]


def test_only_the_score_may_be_called_fast() -> None:
    draft = good_draft()
    fast = draft.model_copy(
        update={
            "scenes": [*draft.scenes, SceneDraft(kind="autofill", voice="Forms fill in seconds.")]
        }
    )
    problems = check(fast, "Free plan", has_clip=False)
    assert any("autofill" in p and "seconds" in p for p in problems)
    scored = draft.model_copy(
        update={"scenes": [*draft.scenes, SceneDraft(kind="jobpage", voice="Score in seconds.")]}
    )
    assert check(scored, "Free plan", has_clip=False) == []
