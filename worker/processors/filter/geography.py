"""Pre-persistence geography filter: keep India + remote, drop foreign-only.

Runs after normalize/dedupe and BEFORE anything is saved or sent to Gemini,
so foreign-restricted postings never cost storage or AI quota. The email
digest uses the same verdict.

It starts from the shared Latest-feed rule (``eligibility.check_geography``)
and adds one stricter step for this India-only feed: when that rule says
"unverified" but the location *names a place* that is neither in India nor
an India-inclusive region (APAC / Asia), the job is restricted elsewhere and
is excluded. Live data showed why: remote boards list "EMEA", "Brazil",
"Ireland", "LATAM"… which the shared, deliberately small foreign lexicon
cannot know.

- ``eligible``   India-based (incl. states/cities below), or worldwide remote
- ``unverified`` no place named ("Remote", "Work from home", empty) or an
                 India-inclusive region ("APAC") → kept
- ``excluded``   any other named place → dropped
"""

import re
from dataclasses import dataclass, field

from worker.processors.ranking import eligibility

#: Indian states/UTs and cities missing from the shared lexicon.
INDIA_EXTRA_TOKENS = frozenset({
    "karnataka", "maharashtra", "telangana", "kerala", "gujarat", "rajasthan",
    "punjab", "haryana", "bihar", "odisha", "orissa", "jharkhand", "chhattisgarh",
    "uttarakhand", "goa", "assam", "meghalaya", "manipur", "mizoram", "nagaland",
    "tripura", "sikkim", "puducherry", "pondicherry", "ladakh", "jammu", "kashmir",
    "bhilai", "raipur", "durg", "gandhinagar", "vadodara", "baroda", "rajkot", "nashik",
    "aurangabad", "thane", "ludhiana", "mohali", "dehradun", "kanpur", "varanasi",
    "agra", "meerut", "ranchi", "jamshedpur", "trivandrum", "kozhikode", "calicut",
    "mangalore", "mangaluru", "hubli", "belgaum", "belagavi", "madurai", "trichy",
    "tiruchirappalli", "salem", "vellore", "warangal", "guntur", "nellore", "tirupati",
    "kolhapur", "solapur", "amritsar", "jalandhar", "jodhpur", "udaipur", "kota",
    "gwalior", "jabalpur", "srinagar", "shimla", "faridabad", "ghaziabad", "howrah",
    "durgapur", "siliguri", "cuttack", "rourkela", "hosur", "manipal", "kakinada",
    "rajahmundry", "prayagraj", "allahabad", "navi", "bengaluru", "gurugram",
})
INDIA_EXTRA_PHRASES = ("tamil nadu", "uttar pradesh", "andhra pradesh", "madhya pradesh",
                       "himachal pradesh", "arunachal pradesh", "west bengal", "greater noida")

#: Words that describe a work mode, not a place.
GENERIC_WORDS = frozenset({
    "remote", "remotely", "hybrid", "onsite", "on", "site", "office", "in", "work", "from",
    "home", "wfh", "anywhere", "worldwide", "global", "globally", "full", "fully", "time",
    "part", "multiple", "locations", "location", "various", "flexible", "or", "and", "the",
    "only", "based", "first", "any", "country", "countries", "not", "specified", "stated",
    "temporarily", "friendly", "option", "optional", "within", "across",
})

_WORD_RE = re.compile(r"[a-z]+")
_INCLUSIVE_RE = re.compile(r"\bapac\b|\bapj\b|asia[\s-]*pacific|\bsouth\s+asia\b")
_SOUTHEAST_ASIA_RE = re.compile(r"south[\s-]*east\s+asia")


def india_verdict(location: object, is_remote: object, country: str = "") -> tuple:
    """(verdict, reason) — the shared rule plus the named-place check."""
    country = country or eligibility.get_target_country()
    text = location if isinstance(location, str) else ""
    verdict, reason = eligibility.check_geography(text, is_remote, country)
    if verdict != "unverified" or country.strip().lower() != "india":
        return verdict, reason
    lowered = text.lower()
    words = _WORD_RE.findall(lowered)
    if any(w in INDIA_EXTRA_TOKENS for w in words) or any(p in lowered for p in INDIA_EXTRA_PHRASES):
        return "eligible", "India-based opportunity"
    if _INCLUSIVE_RE.search(lowered) or (re.search(r"\basia\b", lowered) and not _SOUTHEAST_ASIA_RE.search(lowered)):
        return "unverified", "regional remote that may include India"
    named = [w for w in words if w not in GENERIC_WORDS and len(w) > 1]
    if not named:
        return verdict, reason
    return "excluded", "restricted to a region outside India"


@dataclass
class GeoFilterResult:
    kept: list = field(default_factory=list)
    dropped: list = field(default_factory=list)
    verdicts: dict = field(default_factory=dict)  # verdict -> count


def geo_verdict(job, country: str = "") -> tuple:
    """(verdict, reason) for a NormalizedJob (or DiscoveredJob)."""
    original = getattr(job, "original", job)
    is_remote = bool(getattr(job, "is_remote", False) or getattr(original, "is_remote", False))
    return india_verdict(getattr(original, "location", "") or "", is_remote, country)


def filter_for_target_country(jobs: list, country: str = "") -> GeoFilterResult:
    """Split jobs into kept (eligible/unverified) and dropped (excluded)."""
    result = GeoFilterResult()
    for job in jobs or []:
        try:
            verdict, _reason = geo_verdict(job, country)
        except Exception:
            verdict = "unverified"
        result.verdicts[verdict] = result.verdicts.get(verdict, 0) + 1
        (result.dropped if verdict == "excluded" else result.kept).append(job)
    return result


def keep_target_country(jobs: list) -> list:
    """Callable form for pipeline hooks (``job_filter=keep_target_country``)."""
    return filter_for_target_country(jobs).kept
