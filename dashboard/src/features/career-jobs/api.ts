import { api } from '@/lib/api/client';
import type {
  CareerCompany,
  CareerCompanyList,
  CareerJob,
  CareerJobPage,
  MarketJobDetail,
  WorkMode,
} from '@/lib/api/types';

// Adding a company reads its careers site there and then.
const ADD_TIMEOUT_MS = 100_000;

export type CareerJobFilters = {
  /** Empty means every company. */
  companies: string[];
  places: string[];
  /** Empty means every work mode. */
  workModes: WorkMode[];
  includeStretch: boolean;
};

export async function listCareerCompanies(): Promise<CareerCompanyList> {
  const { data } = await api.get<CareerCompanyList>('/career-jobs/companies');
  return data;
}

export async function addCareerCompany(link: string): Promise<CareerCompany> {
  const { data } = await api.post<CareerCompany>(
    '/career-jobs/companies',
    { link },
    { timeout: ADD_TIMEOUT_MS },
  );
  return data;
}

export async function listCareerJobs(
  filters: CareerJobFilters,
  cursor: string | null,
  limit = 20,
): Promise<CareerJobPage> {
  // Repeated keys (companies=a&companies=b), the way FastAPI reads a list.
  const params = new URLSearchParams();
  filters.companies.forEach((slug) => params.append('companies', slug));
  filters.places.forEach((place) => params.append('places', place));
  filters.workModes.forEach((mode) => params.append('work_modes', mode));
  params.set('include_stretch', String(filters.includeStretch));
  params.set('limit', String(limit));
  if (cursor) params.set('cursor', cursor);
  const { data } = await api.get<CareerJobPage>('/career-jobs', { params });
  return data;
}

/** The signed-in user's score for one public job page (409: no resume yet). */
export async function getJobFit(key: string): Promise<CareerJob> {
  const { data } = await api.get<CareerJob>(`/career-jobs/jobs/${key}/fit`);
  return data;
}

/** A collected job's full details: the same public data its page on the website shows. */
export async function getJobDetail(key: string): Promise<MarketJobDetail> {
  const { data } = await api.get<MarketJobDetail>(`/public/job-market/jobs/${key}`);
  return data;
}
