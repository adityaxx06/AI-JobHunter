// Hiring-news API shapes (GET /api/news). Mirrors backend/app/schemas/news.py.

export type OpportunityType = "internship" | "fresher_hiring" | "hiring_challenge" | "other";

export interface NewsItem {
  id: string;
  url: string;
  title: string;
  source_domain: string | null;
  snippet: string | null;
  company: string | null;
  opportunity_type: OpportunityType | string | null;
  summary: string | null;
  roles: string[];
  eligibility: string | null;
  deadline: string | null;
  location_scope: string | null;
  ai_checked: boolean;
  published_at: string | null;
  first_seen_at: string | null;
}

export interface NewsFacet {
  name: string;
  count: number;
}

export interface NewsListResponse {
  items: NewsItem[];
  count: number;
  limit: number;
  offset: number;
  facets: { companies: NewsFacet[]; types: NewsFacet[] };
}

export interface NewsQuery {
  search?: string;
  company?: string;
  type?: OpportunityType | "";
  days?: number;
  limit?: number;
  offset?: number;
}
