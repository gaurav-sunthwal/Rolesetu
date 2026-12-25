import type { components } from '@/lib/schema';

type Schemas = components['schemas'];

export type Admin = Schemas['AdminRead'];
export type AccountDeleted = Schemas['AccountDeleted'];
export type Stats = Schemas['AdminStats'];
export type SignupSources = Schemas['SignupSources'];
export type TrafficReport = Schemas['TrafficReport'];
export type PosthogReport = Schemas['PosthogReport'];
export type DatabaseStatus = Schemas['DatabaseStatus'];
export type PosthogRecording = Schemas['PosthogRecording'];
export type PosthogUser = Schemas['PosthogUser'];
export type FeatureReport = Schemas['FeatureReport'];
export type AtsContact = Schemas['AtsContact'];
export type CrawlerTraffic = Schemas['CrawlerTraffic'];
export type SearchPerformance = Schemas['SearchPerformance'];
export type IndexSummary = Schemas['IndexSummary'];
export type SearchPageList = Schemas['Page_SearchPageRead_'];
export type DailyActivity = Schemas['DailyActivity'];
export type UserRow = Schemas['AdminUserRow'];
export type UserPage = Schemas['Page_AdminUserRow_'];
export type UserDetail = Schemas['AdminUserDetail'];
export type WaitlistPage = Schemas['Page_WaitlistRow_'];
export type ErrorSummary = Schemas['ErrorSummary'];
export type UnusualActivity = Schemas['UnusualActivity'];
export type UnusualActivityRow = Schemas['UnusualActivityRow'];
export type Suspension = Schemas['SuspensionRead'];
export type ErrorGroup = Schemas['ErrorGroup'];
export type ErrorEvent = Schemas['ErrorEventRead'];
export type AtsUploadRow = Schemas['AdminAtsUploadRow'];
export type AtsUploadPage = Schemas['Page_AdminAtsUploadRow_'];
export type JobCheckRow = Schemas['AdminJobCheckRow'];
export type JobCheckPage = Schemas['Page_AdminJobCheckRow_'];
export type ApplicationRow = Schemas['AdminApplicationRow'];
export type ApplicationPage = Schemas['Page_AdminApplicationRow_'];
export type PreviewRow = Schemas['AdminPreviewRow'];
export type PreviewPage = Schemas['Page_AdminPreviewRow_'];
export type AiCall = Schemas['AiCallRead'];
export type AiCallPage = Schemas['Page_AiCallRead_'];
export type AiCallSummary = Schemas['AiCallSummary'];
export type DomainCatalog = Schemas['DomainCatalogAdminRead'];
export type EmailDefaults = Schemas['EmailDefaults'];
export type EmailCompose = Schemas['EmailCompose'];
export type EmailTemplate = Schemas['EmailTemplate'];
export type EmailKind = EmailCompose['kind'];
export type OutreachEmail = Schemas['OutreachRead'];
export type BulkQueued = Schemas['BulkQueued'];

export type SocialOverview = Schemas['SocialOverview'];
export type SocialAccount = Schemas['SocialAccountRead'];
export type SocialPlatform = SocialAccount['platform'];
export type SocialProvider = Schemas['ProviderStatus']['provider'];
export type SocialPost = Schemas['SocialPostRead'];
export type SocialPostWrite = Schemas['SocialPostWrite'];
export type SocialPostPage = Schemas['Page_SocialPostRead_'];
export type ConnectUrl = Schemas['ConnectUrl'];
export type ImageUploaded = Schemas['ImageUploaded'];
export type SocialTarget = Schemas['SocialTargetRead'];
export type VideoUploaded = Schemas['VideoUploaded'];
export type VideoUploadUrl = Schemas['VideoUploadUrl'];
export type SocialDashboard = Schemas['SocialDashboard'];
export type ReelStats = Schemas['ReelStats'];

export type ExtAnalytics = Schemas['ExtAnalytics'];
export type ExtEventRead = Schemas['ExtEventRead'];
export type InstallStats = Schemas['InstallStats'];

export type BillingOverview = Schemas['BillingOverview'];
export type BillingOrder = Schemas['OrderAdminRead'];
export type BillingOrderPage = Schemas['Page_OrderAdminRead_'];
export type BillingPlan = Schemas['PlanAdminRead'];
export type BillingAction = Schemas['BillingActionRead'];
export type UserBilling = Schemas['UserBillingAdmin'];

// The first extension usage page's figures (kept while the panel moves to ExtAnalytics)
export type ExtEventStats = {
  hours: number;
  totals: {
    autofill_offered: number;
    autofill_filled: number;
    autofill_failed: number;
    autofill_learned: number;
    job_scored: number;
    panel_opened: number;
    apply_clicked: number;
    fill_rate_pct: number;
  };
  daily: {
    day: string;
    autofill_offered: number;
    autofill_filled: number;
    job_scored: number;
    apply_clicked: number;
  }[];
  top_sites: { host: string; offered: number; filled: number; fill_rate_pct: number }[];
};

export type Leaderboard = Schemas['Leaderboard'];
export type LeaderRow = Schemas['LeaderRow'];
export type LeaderFeature = Schemas['Feature'];
export type PaymentFunnel = Schemas['PaymentFunnel'];
export type FunnelEvent = Schemas['FunnelEventRead'];
export type DroppedUser = Schemas['DroppedUser'];
export type SenderStatus = Schemas['SenderStatus'];
export type TestSent = Schemas['TestSent'];
export type JobAlertReport = Schemas['JobAlertReport'];
export type StartPageReport = Schemas['StartPageReport'];
export type LinkEmailPage = Schemas['Page_LinkEmailRow_'];
export type LinkEmailRow = Schemas['LinkEmailRow'];
