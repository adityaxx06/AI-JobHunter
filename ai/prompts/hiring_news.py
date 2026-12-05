"""Prompt: screen + summarize one hiring-news article for an Indian fresher.

Input is only what the news search returned (title, snippet, outlet, date);
the model must not add facts. Output is strict JSON validated by
worker/news/summarizer.py.
"""

import json

PROMPT_TEMPLATE = """You screen news for a fresher in India (software / AI background) who wants
internships and entry-level jobs, preferably remote.

Article (from a news search; this is all you know):
{article}

Return ONLY a JSON object with exactly these keys:
{{
  "relevant": true or false,
  "company": "company or organisation name, or empty string",
  "opportunity_type": "internship" | "fresher_hiring" | "hiring_challenge" | "other",
  "roles": ["role names mentioned, max 5"],
  "eligibility": "who can apply (batch, degree, experience) or empty string",
  "deadline": "application deadline as written, or empty string",
  "location_scope": "India" | "Remote" | "Global" | "Unknown",
  "summary": "max 2 short sentences, facts from the article only"
}}

Rules:
- relevant = true ONLY if the article announces or reports open or upcoming
  internships, fresher/graduate hiring, campus or off-campus drives, or
  hiring challenges that a student or fresher in India could apply to.
- relevant = false for layoffs, results, stock news, opinion pieces, salary
  surveys, generic career advice, or senior-only hiring.
- relevant = false for paid courses or training programs, anything asking
  for a fee, and third parties advertising an internship "in collaboration
  with" or "powered by" a well-known company (that company is not the one
  hiring).
- relevant = false when the roles are clearly non-technical (HR, sales,
  back office, BPO / voice process, accounts) — the reader wants software,
  data or AI roles.
- relevant = false for forum threads or questions, and for job-board search
  or listing pages ("18 Wipro jobs and vacancies") rather than an announcement.
- Never invent dates, numbers, links or eligibility. Use "" when unknown.
"""


def build_news_prompt(title: str, snippet: str, source_domain: str = "",
                      published: str = "") -> str:
    article = json.dumps({
        "title": title or "",
        "snippet": snippet or "",
        "outlet": source_domain or "",
        "published": published or "unknown",
    }, ensure_ascii=False, indent=2)
    return PROMPT_TEMPLATE.format(article=article)
