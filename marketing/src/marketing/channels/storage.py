"""Hosting a video on R2 for the few minutes Meta needs to download it.

Instagram only accepts a video by link. The object is private; Meta gets a
signed link that expires in two hours, and we delete the object once posted.
"""

import asyncio
from pathlib import Path
from typing import Any

import boto3

from marketing.channels.http import NotConnectedError
from marketing.config import Settings

_LINK_SECONDS = 2 * 60 * 60


def _client(settings: Settings) -> Any:
    if not (
        settings.r2_account_id
        and settings.r2_access_key_id
        and settings.r2_secret_access_key
        and settings.r2_bucket
    ):
        raise NotConnectedError("R2 is not set up, so the video cannot be handed to Instagram.")
    return boto3.client(
        "s3",
        endpoint_url=f"https://{settings.r2_account_id}.r2.cloudflarestorage.com",
        aws_access_key_id=settings.r2_access_key_id,
        aws_secret_access_key=settings.r2_secret_access_key,
        region_name="auto",
    )


async def upload_for_link(settings: Settings, path: Path, key: str) -> str:
    """Uploads the file and returns a signed link to it."""

    def work() -> str:
        client = _client(settings)
        client.upload_file(
            str(path), settings.r2_bucket, key, ExtraArgs={"ContentType": "video/mp4"}
        )
        return str(
            client.generate_presigned_url(
                "get_object",
                Params={"Bucket": settings.r2_bucket, "Key": key},
                ExpiresIn=_LINK_SECONDS,
            )
        )

    return await asyncio.to_thread(work)


async def delete(settings: Settings, key: str) -> None:
    def work() -> None:
        _client(settings).delete_object(Bucket=settings.r2_bucket, Key=key)

    await asyncio.to_thread(work)
