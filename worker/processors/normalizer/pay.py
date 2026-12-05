"""Pay (stipend / salary) parsing for Indian listings.

Reads amounts such as "₹15K–₹20K a month", "3-5 LPA", "₹4,00,000 per annum"
or "Stipend: 10,000/- per month" into ``PayInfo`` (INR, with a period), and
turns stored values into a monthly range so a minimum stipend can be checked.

Deliberately conservative, because a wrong number would hide a good job:

- Description text only counts when it carries a rupee marker (₹, Rs, INR),
  the LPA unit, or a pay word (stipend, salary, CTC, pay) just before it.
- A period (month, year, LPA, ...) is always required.
- Amounts outside a plausible range are ignored, and text that mentions
  another currency ($, USD, €, £) is never read as rupees.
"""

import re
from dataclasses import dataclass
from typing import Optional

_CURRENCY = r"(?:₹|rs\.?|inr|rupees?)"
_NUMBER = r"\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?"
_MULTIPLIER = r"(?:k|thousand|lakhs?|lacs?|l|cr|crores?)"
_AMOUNT = rf"(?:{_CURRENCY}\s*)?(?:{_NUMBER})(?:\s*{_MULTIPLIER}\b)?"

_PAY_RE = re.compile(
    rf"(?P<range>{_AMOUNT}(?:\s*(?:-|–|—|to)\s*{_AMOUNT})?)"
    r"\s*(?:/-\s*)?"
    r"(?:(?P<lpa>lpa\b|l\.p\.a\b\.?|lakhs?\s+per\s+annum\b|lakhs?\s+p\.\s?a\b\.?)"
    r"|(?:/|per\b|an?\b|every\b)?\s*(?P<period>month|mo|mth|annum|year|yr|week|day|hour|hr)\b"
    # Bare "pm"/"pa" are allowed too ("₹12000 pm"); "6 pm" as a time is
    # still rejected because six rupees a month fails the plausibility check.
    r"|(?P<adjective>monthly|yearly|annually|p\.?\s?m\b\.?|p\.?\s?a\b\.?))",
    re.IGNORECASE,
)
_AMOUNT_RE = re.compile(rf"(?P<currency>{_CURRENCY})?\s*(?P<number>{_NUMBER})\s*(?P<mult>{_MULTIPLIER}\b)?",
                        re.IGNORECASE)
_PAY_WORDS = re.compile(r"\b(stipend|salary|ctc|compensation|pay|remuneration|package)\b", re.IGNORECASE)
_FOREIGN = re.compile(r"[$€£]|\b(usd|eur|gbp|aud|cad|sgd)\b", re.IGNORECASE)

_MULTIPLIERS = {"k": 1_000, "thousand": 1_000, "l": 100_000, "lakh": 100_000, "lakhs": 100_000,
                "lac": 100_000, "lacs": 100_000, "cr": 10_000_000, "crore": 10_000_000,
                "crores": 10_000_000}
_PERIODS = {"month": "month", "mo": "month", "mth": "month", "monthly": "month", "pm": "month",
            "annum": "year", "year": "year", "yr": "year", "yearly": "year", "annually": "year",
            "pa": "year", "week": "week", "day": "day", "hour": "hour", "hr": "hour"}

# Plausible monthly pay for an intern or fresher, in rupees. Outside this the
# text is almost certainly something else (a fee, a funding round, a count).
MIN_MONTHLY = 1_000
MAX_MONTHLY = 1_000_000

_SCAN_LIMIT = 20_000  # characters of a description to look through


@dataclass(frozen=True)
class PayInfo:
    minimum: int
    maximum: int
    period: str  # month | year | week | day | hour
    currency: str = "INR"


@dataclass(frozen=True)
class _Amount:
    number: float      # as written, e.g. 15 in "15k"
    multiplier: int    # 1 when none was written
    has_currency: bool

    @property
    def value(self) -> float:
        return self.number * self.multiplier


def _amounts(range_text: str) -> list:
    """Each amount in a range such as "₹15K–₹20K" or "3-5"."""
    found = []
    for match in _AMOUNT_RE.finditer(range_text):
        mult = (match.group("mult") or "").lower()
        found.append(_Amount(number=float(match.group("number").replace(",", "")),
                             multiplier=_MULTIPLIERS.get(mult, 1) if mult else 1,
                             has_currency=bool(match.group("currency"))))
    return found


def _period_of(match: re.Match) -> str:
    if match.group("lpa"):
        return "year"
    word = (match.group("period") or match.group("adjective") or "").lower()
    return _PERIODS.get(re.sub(r"[^a-z]", "", word), "")


def _to_monthly(value: float, period: str) -> Optional[float]:
    if period == "month":
        return value
    if period == "year":
        return value / 12
    if period == "week":
        return value * 52 / 12
    if period == "day":
        return value * 22
    return None  # hourly pay cannot be compared without hours


def _plausible(low: float, high: float, period: str) -> bool:
    monthly = [_to_monthly(v, period) for v in (low, high)]
    if any(m is None for m in monthly):
        return period == "hour" and 10 <= low <= high <= 5_000
    return MIN_MONTHLY <= monthly[0] <= monthly[1] <= MAX_MONTHLY


def parse_pay_text(text: object, require_marker: bool = True) -> Optional[PayInfo]:
    """First believable pay amount in ``text``, or None.

    ``require_marker=False`` is for fields that are known to hold pay (for
    example Google Jobs' salary line), where "15K–20K a month" has no ₹.
    """
    if not isinstance(text, str) or not text.strip():
        return None
    text = text[:_SCAN_LIMIT]
    for match in _PAY_RE.finditer(text):
        amounts = _amounts(match.group("range"))
        if not amounts:
            continue
        period = _period_of(match)
        if not period:
            continue
        window = text[max(0, match.start() - 40):match.end() + 10]
        if _FOREIGN.search(window) or (not require_marker and _FOREIGN.search(text)):
            continue
        has_marker = (bool(match.group("lpa")) or any(a.has_currency for a in amounts)
                      or bool(_PAY_WORDS.search(text[max(0, match.start() - 40):match.start()])))
        if require_marker and not has_marker:
            continue
        values = [a.value for a in amounts]
        if match.group("lpa"):
            # "3-5 LPA" and "4.5 LPA": bare numbers are lakhs per year.
            values = [a.value if a.multiplier > 1 else a.number * 100_000 for a in amounts]
        elif len(amounts) == 2 and amounts[1].multiplier > 1 and amounts[0].multiplier == 1                 and amounts[0].number <= amounts[1].number:
            # "15-20k a month": the second number's multiplier applies to both.
            values[0] = amounts[0].number * amounts[1].multiplier
        low, high = min(values), max(values)
        if not _plausible(low, high, period):
            continue
        return PayInfo(minimum=int(round(low)), maximum=int(round(high)), period=period)
    return None


def _is_inr(currency: object) -> bool:
    return str(currency or "INR").strip().upper() in ("INR", "₹", "RS", "")


def monthly_range(minimum: object, maximum: object, currency: object = "INR",
                  period: object = None) -> Optional[tuple]:
    """(low, high) rupees per month, or None when it cannot be worked out.

    With no stored period, rupee amounts under ₹1,00,000 are read as monthly
    and larger ones as yearly: no fresher earns a lakh a month, and no job
    pays under a lakh a year.
    """
    values = [v for v in (minimum, maximum) if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0]
    if not values or not _is_inr(currency):
        return None
    low, high = min(values), max(values)
    unit = str(period or "").strip().lower()
    if not unit:
        unit = "month" if high < 100_000 else "year"
    monthly = [_to_monthly(v, unit) for v in (low, high)]
    if any(m is None for m in monthly):
        return None
    return int(round(monthly[0])), int(round(monthly[1]))


def _short(value: float) -> str:
    if value >= 100_000:
        text = f"{value / 100_000:.1f}".rstrip("0").rstrip(".")
        return f"{text}L"
    if value >= 1_000:
        text = f"{value / 1_000:.1f}".rstrip("0").rstrip(".")
        return f"{text}k"
    return f"{int(value)}"


def format_pay(minimum: object, maximum: object, currency: object = "INR", period: object = None) -> str:
    """Short label such as "₹15k–20k/month" or "₹3–5 LPA" ("" when unknown)."""
    values = [v for v in (minimum, maximum) if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0]
    if not values:
        return ""
    low, high = min(values), max(values)
    unit = str(period or "").strip().lower()
    if not _is_inr(currency):
        amount = f"{low:,.0f}" if low == high else f"{low:,.0f}–{high:,.0f}"
        return f"{str(currency).strip()} {amount}" + (f"/{unit}" if unit else "")
    if not unit:
        unit = "month" if high < 100_000 else "year"
    if unit == "year" and low >= 100_000:
        lakhs = [f"{v / 100_000:.1f}".rstrip("0").rstrip(".") for v in (low, high)]
        return f"₹{lakhs[0]} LPA" if low == high else f"₹{lakhs[0]}–{lakhs[1]} LPA"
    amount = f"₹{_short(low)}" if low == high else f"₹{_short(low)}–{_short(high)}"
    return f"{amount}/{unit}"


def fill_missing_pay(job) -> None:
    """Fill a DiscoveredJob's empty pay fields from its description.

    Only blanks are filled; pay that a source already gave is never replaced.
    """
    if getattr(job, "salary_min", None) is not None or getattr(job, "salary_max", None) is not None:
        return
    info = parse_pay_text(getattr(job, "description", ""))
    if info is None:
        return
    job.salary_min, job.salary_max = info.minimum, info.maximum
    job.salary_currency = info.currency
    job.salary_period = info.period
