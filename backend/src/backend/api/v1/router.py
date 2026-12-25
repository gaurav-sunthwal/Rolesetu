from fastapi import APIRouter, Depends

from backend.modules.activity.router import router as activity_router
from backend.modules.admin.router import router as admin_router
from backend.modules.applications.router import router as applications_router
from backend.modules.ats_check.router import router as ats_check_router
from backend.modules.ats_check.router import user_router as ats_check_user_router
from backend.modules.billing.router import router as billing_router
from backend.modules.career_jobs.router import public_router as job_market_router
from backend.modules.career_jobs.router import router as career_jobs_router
from backend.modules.credits.router import router as credits_router
from backend.modules.email_sender.router import router as email_sender_router
from backend.modules.ext_installs.router import router as ext_installs_router
from backend.modules.extension.router import router as extension_router
from backend.modules.feature_usage.router import admin_router as feature_usage_admin_router
from backend.modules.feature_usage.router import router as feature_usage_router
from backend.modules.inbox.router import router as inbox_router
from backend.modules.job_alerts.router import router as job_alerts_router
from backend.modules.llm_keys.router import router as llm_keys_router
from backend.modules.matches.router import router as matches_router

# Mock interviews are parked until launch; the module stays in the repo, untracked.
# from backend.modules.mock_interviews.router import router as mock_interviews_router
from backend.modules.previews.router import router as previews_router
from backend.modules.profiles.router import router as profiles_router
from backend.modules.referrals.router import router as referrals_router
from backend.modules.resume_editor.router import router as resume_editor_router
from backend.modules.resumes.router import public_router as resumes_public_router
from backend.modules.resumes.router import router as resumes_router
from backend.modules.saved_answers.router import router as saved_answers_router
from backend.modules.shares.router import router as shares_router
from backend.modules.social.router import router as social_router
from backend.modules.start_page.router import admin_router as start_page_admin_router
from backend.modules.start_page.router import router as start_page_router
from backend.modules.tailoring.router import router as tailoring_router
from backend.modules.throttle.service import limit_writes_by_ip
from backend.modules.users.router import router as users_router
from backend.modules.visits.router import router as visits_router
from backend.modules.waitlist.router import router as waitlist_router

# Every change, from anyone, counts against its address first (see throttle.service).
api_router = APIRouter(prefix="/api/v1", dependencies=[Depends(limit_writes_by_ip)])
api_router.include_router(users_router)
api_router.include_router(llm_keys_router)
api_router.include_router(profiles_router)
api_router.include_router(saved_answers_router)
api_router.include_router(applications_router)
api_router.include_router(activity_router)
api_router.include_router(career_jobs_router)
api_router.include_router(job_market_router)
api_router.include_router(matches_router)
api_router.include_router(shares_router)
api_router.include_router(billing_router)
api_router.include_router(credits_router)
api_router.include_router(referrals_router)
api_router.include_router(resumes_router)
api_router.include_router(resumes_public_router)
api_router.include_router(ats_check_router)
api_router.include_router(ats_check_user_router)
api_router.include_router(resume_editor_router)
api_router.include_router(extension_router)
api_router.include_router(ext_installs_router)
api_router.include_router(tailoring_router)
api_router.include_router(inbox_router)
# api_router.include_router(mock_interviews_router)
api_router.include_router(previews_router)
api_router.include_router(waitlist_router)
api_router.include_router(visits_router)
api_router.include_router(feature_usage_router)
api_router.include_router(feature_usage_admin_router)
api_router.include_router(admin_router)
api_router.include_router(social_router)
api_router.include_router(email_sender_router)
api_router.include_router(job_alerts_router)
api_router.include_router(start_page_router)
api_router.include_router(start_page_admin_router)
