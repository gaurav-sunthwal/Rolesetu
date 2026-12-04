from dataclasses import dataclass


@dataclass(frozen=True)
class Published:
    external_id: str
    url: str | None
    # Something the owner should know, such as "uploaded as private".
    note: str = ""


@dataclass(frozen=True)
class Stats:
    views: int | None = None
    likes: int | None = None
    comments: int | None = None
    shares: int | None = None
    saves: int | None = None
