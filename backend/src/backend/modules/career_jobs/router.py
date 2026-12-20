from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.ext.asyncio import AsyncSession

from backend.db.session import get_db
from backend.modules.career_jobs import service
from backend.modules.career_jobs.schemas import (
    CareerCompany,
    CareerCompanyAdd,
    CareerCompanyList,
    CareerJobPage,
    CareerJobRead,
    JobMarket,
    MarketJobDetail,
    MarketJobLink,
    MarketJobPage,
    TrendMonth,
    TrendReport,
)
from backend.modules.career_jobs.work_mode import WorkMode
from backend.modules.users.dependencies import get_db_user
from backend.modules.users.models import User

router = APIRouter(prefix="/career-jobs", tags=["career-jobs"])
# Counts of public job listings for the website's jobs and skills pages. No sign-in.
public_router = APIRouter(prefix="/public/job-market", tags=["career-jobs"])

Slug = Annotated[str | None, Query(pattern=r"^[a-z0-9-]{1,80}$")]


@router.get("/companies", response_model=CareerCompanyList)
async def list_companies(
    _: User = Depends(get_db_user), db: AsyncSession = Depends(get_db)
) -> CareerCompanyList:
    return await service.list_companies(db)


@router.post("/companies", response_model=CareerCompany, status_code=201)
async def add_company(
    payload: CareerCompanyAdd,
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> CareerCompany:
    """Reads the company's careers site straight away, so its jobs show at once.
    Limited per user, because every added site is read daily for everyone."""
    return await service.add_company(db, payload.link, user_id=user.id)


@router.get("", response_model=CareerJobPage)
async def list_jobs(
    companies: Annotated[list[str] | None, Query(max_length=200)] = None,
    places: Annotated[list[str] | None, Query(max_length=50)] = None,
    work_modes: Annotated[list[WorkMode] | None, Query(max_length=4)] = None,
    include_stretch: bool = True,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> CareerJobPage:
    return await service.list_jobs(
        db,
        user_id=user.id,
        companies=companies or [],
        places=places or [],
        work_modes=work_modes or [],
        include_stretch=include_stretch,
        cursor=cursor,
        limit=limit,
    )


@router.get("/jobs/{key}/fit", response_model=CareerJobRead)
async def read_job_fit(
    key: Annotated[str, Path(pattern=r"^[0-9a-f]{12}$")],
    user: User = Depends(get_db_user),
    db: AsyncSession = Depends(get_db),
) -> CareerJobRead:
    """The signed-in user's score for one job page; free, scored in code."""
    return await service.job_fit(db, user_id=user.id, key=key)


@public_router.get("", response_model=JobMarket)
async def read_job_market(db: AsyncSession = Depends(get_db)) -> JobMarket:
    return await service.job_market(db)


@public_router.get("/jobs", response_model=MarketJobPage)
async def list_market_jobs(
    city: Slug = None,
    role: Slug = None,
    company: Slug = None,
    freshers: bool = False,
    limit: Annotated[int, Query(ge=1, le=50)] = 30,
    # Words that must all appear in the job title or company name.
    q: Annotated[str | None, Query(max_length=80)] = None,
    # shortcut: offset paging, fine over one in-memory daily snapshot; cursor if jobs stream in.
    offset: Annotated[int, Query(ge=0, le=10_000)] = 0,
    db: AsyncSession = Depends(get_db),
) -> MarketJobPage:
    return await service.market_jobs(
        db,
        city=city,
        role=role,
        company=company,
        freshers=freshers,
        limit=limit,
        search=q,
        offset=offset,
    )


@public_router.get("/job-links", response_model=list[MarketJobLink])
async def list_market_job_links(db: AsyncSession = Depends(get_db)) -> list[MarketJobLink]:
    """Every job page that belongs in search, newest first, for the sitemap."""
    return await service.market_job_links(db)


@public_router.get("/jobs/{key}", response_model=MarketJobDetail)
async def read_market_job(
    key: Annotated[str, Path(pattern=r"^[0-9a-f]{12}$")],
    db: AsyncSession = Depends(get_db),
) -> MarketJobDetail:
    """404 once the job is no longer collected, so its page drops out of search."""
    return await service.market_job(db, key)


@public_router.get("/trends", response_model=list[TrendMonth])
async def list_trend_months(db: AsyncSession = Depends(get_db)) -> list[TrendMonth]:
    """Months with a trend post, newest first."""
    return await service.trend_months(db)


@public_router.get("/trends/{month}", response_model=TrendReport)
async def read_trend_report(
    month: Annotated[str, Path(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")],
    db: AsyncSession = Depends(get_db),
) -> TrendReport:
    return await service.trend_report(db, month)
