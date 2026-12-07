import re
from typing import Optional, Dict, Tuple, Any
from sqlalchemy.orm import Session
import models

BRAND_MANUFACTURERS = {
    "lays": "PepsiCo India",
    "lay's": "PepsiCo India",
    "kurkure": "PepsiCo India",
    "pepsi": "PepsiCo India",
    "mirinda": "PepsiCo India",
    "7up": "PepsiCo India",
    "mountain dew": "PepsiCo India",
    "tropicana": "PepsiCo India",
    "quaker": "PepsiCo India",
    "maggi": "Nestlé India",
    "kitkat": "Nestlé India",
    "nescafe": "Nestlé India",
    "milo": "Nestlé India",
    "cerelac": "Nestlé India",
    "milkmaid": "Nestlé India",
    "nestle": "Nestlé India",
    "nestlé": "Nestlé India",
    "coca-cola": "Coca-Cola India",
    "coca cola": "Coca-Cola India",
    "coke": "Coca-Cola India",
    "sprite": "Coca-Cola India",
    "thums up": "Coca-Cola India",
    "fanta": "Coca-Cola India",
    "limca": "Coca-Cola India",
    "maaza": "Coca-Cola India",
    "kinley": "Coca-Cola India",
    "minute maid": "Coca-Cola India",
    "parle": "Parle Products",
    "monaco": "Parle Products",
    "krackjack": "Parle Products",
    "hide & seek": "Parle Products",
    "frooti": "Parle Products",
    "britannia": "Britannia Industries",
    "good day": "Britannia Industries",
    "bourbon": "Britannia Industries",
    "marie gold": "Britannia Industries",
    "little hearts": "Britannia Industries",
    "jim jam": "Britannia Industries",
    "nutrichoice": "Britannia Industries",
    "sunfeast": "ITC Limited",
    "yippee": "ITC Limited",
    "aashirvaad": "ITC Limited",
    "bingo": "ITC Limited",
    "dark fantasy": "ITC Limited",
    "fiama": "ITC Limited",
    "vivel": "ITC Limited",
    "savlon": "ITC Limited",
    "classmate": "ITC Limited",
    "amul": "Amul (GCMMF)",
    "tata": "Tata Consumer Products",
    "tetley": "Tata Consumer Products",
    "sampann": "Tata Consumer Products",
    "himalayan": "Tata Consumer Products",
    "surf": "Hindustan Unilever (HUL)",
    "lux": "Hindustan Unilever (HUL)",
    "lifebuoy": "Hindustan Unilever (HUL)",
    "dove": "Hindustan Unilever (HUL)",
    "vim": "Hindustan Unilever (HUL)",
    "rin": "Hindustan Unilever (HUL)",
    "wheel": "Hindustan Unilever (HUL)",
    "brooke bond": "Hindustan Unilever (HUL)",
    "red label": "Hindustan Unilever (HUL)",
    "taj mahal": "Hindustan Unilever (HUL)",
    "kissan": "Hindustan Unilever (HUL)",
    "knorr": "Hindustan Unilever (HUL)",
    "clinic plus": "Hindustan Unilever (HUL)",
    "sunsilk": "Hindustan Unilever (HUL)",
    "pepsodent": "Hindustan Unilever (HUL)",
    "closeup": "Hindustan Unilever (HUL)",
    "ponds": "Hindustan Unilever (HUL)",
    "vaseline": "Hindustan Unilever (HUL)",
    "horlicks": "Hindustan Unilever (HUL)",
    "boost": "Hindustan Unilever (HUL)",
    "bru": "Hindustan Unilever (HUL)",
    "colgate": "Colgate-Palmolive India",
    "palmolive": "Colgate-Palmolive India",
    "dettol": "Reckitt India",
    "harpic": "Reckitt India",
    "lizol": "Reckitt India",
    "mortein": "Reckitt India",
    "vanish": "Reckitt India",
    "cadbury": "Mondelez India",
    "dairy milk": "Mondelez India",
    "oreo": "Mondelez India",
    "bournvita": "Mondelez India",
    "5 star": "Mondelez India",
    "gems": "Mondelez India",
    "tang": "Mondelez India",
    "halls": "Mondelez India",
    "haldiram": "Haldiram's",
    "bikaji": "Bikaji Foods",
    "dabur": "Dabur India",
    "real": "Dabur India",
    "hajmola": "Dabur India",
    "vatika": "Dabur India",
    "patanjali": "Patanjali Ayurved",
    "fortune": "Adani Wilmar",
    "saffola": "Marico",
    "parachute": "Marico",
    "tide": "Procter & Gamble India",
    "ariel": "Procter & Gamble India",
    "whisper": "Procter & Gamble India",
    "pampers": "Procter & Gamble India",
    "head & shoulders": "Procter & Gamble India",
    "pantene": "Procter & Gamble India",
    "gillette": "Procter & Gamble India",
    "vicks": "Procter & Gamble India",
    "oral-b": "Procter & Gamble India",
    "bisleri": "Bisleri International",
    "mother dairy": "Mother Dairy",
    "mdh": "MDH Spices",
    "everest": "Everest Spices",
}

# Specific rules MUST appear before generic rules (e.g., Lay's/chips before salt, instant coffee before tea/coffee)
# Updated for India's GST 2.0 slabs (56th GST Council / CBIC, effective Sept 22, 2025): 0%, 5%, 18%, 40% (+ 3% bullion)
INDIAN_GST_RULES = [
    (
        r"coca[\s-]?cola|coke|pepsi|sprite|thums\s*up|fanta|limca|mountain\s*dew|7\s*up|mirinda|soda|cola|carbonated|aerated|red\s*bull|monster|sting|energy\s*drink",
        "2202",
        40.0,
        "Beverages & Cold Drinks",
    ),
    (
        r"lay'?s|chips|kurkure|bingo|namkeen|bhujia|mixture|sev|chivda|nachos|popcorn|puff|makhana|haldiram|bikaji|snack",
        "2106",
        5.0,
        "Snacks & Namkeen",
    ),
    (
        r"maggi|yippee|noodle|pasta|macaroni|vermicelli|spaghetti|ramen",
        "1902",
        5.0,
        "Noodles & Pasta",
    ),
    (
        r"biscuit|cookie|parle[\s-]?g|oreo|good\s*day|bourbon|monaco|krackjack|rusk|wafer|cake|muffin|pastry|pastries|cracker|dark\s*fantasy",
        "1905",
        5.0,
        "Biscuits & Bakery",
    ),
    (
        r"chocolate|dairy\s*milk|kit\s*kat|kitkat|5\s*star|munch|perk|snickers|gems|ferrero|candy|toffee|lollipop|chewing\s*gum|mint|eclairs|mithai|sweet|ladoo|barfi|gulab\s*jamun",
        "1806",
        5.0,
        "Chocolates & Sweets",
    ),
    (
        r"instant\s*coffee|nescafe|bru\s|coffee\s*powder",
        "2101",
        5.0,
        "Tea & Coffee",
    ),
    (
        r"mineral\s*water|drinking\s*water|bisleri|kinley|aquafina|packaged\s*water|bottled\s*water",
        "2201",
        5.0,
        "Beverages & Cold Drinks",
    ),
    (
        r"juice|maaza|frooti|slice|real\s|tropicana|appy|paper\s*boat|nectar",
        "2009",
        5.0,
        "Beverages & Cold Drinks",
    ),
    (
        r"ice\s*cream|kulfi|cornetto|kwality",
        "2105",
        5.0,
        "Dairy & Frozen",
    ),
    (
        r"corn\s*flakes|chocos|muesli|oats|kellogg|bournvita|horlicks|boost|complan|malt",
        "1904",
        5.0,
        "Breakfast & Health",
    ),
    (
        r"ketchup|sauce|jam|pickle|achaar|chutney|mayonnaise|spread|peanut\s*butter|honey",
        "2103",
        5.0,
        "Sauces & Spreads",
    ),
    (
        r"butter|ghee",
        "0405",
        5.0,
        "Dairy & Eggs",
    ),
    (
        r"cheese|cheddar|mozzarella",
        "0406",
        5.0,
        "Dairy & Eggs",
    ),
    (
        r"paneer|chena",
        "0406",
        0.0,
        "Dairy & Eggs",
    ),
    (
        r"curd|dahi|lassi|buttermilk|yogurt|yoghurt",
        "0403",
        5.0,
        "Dairy & Eggs",
    ),
    (
        r"\bmilk\b|toned\s*milk|full\s*cream|\beggs?\b",
        "0401",
        0.0,
        "Dairy & Eggs",
    ),
    (
        r"\bsalt\b|namak|iodized",
        "2501",
        0.0,
        "Staples & Grains",
    ),
    (
        r"\bbread\b|pav|bun",
        "1905",
        0.0,
        "Biscuits & Bakery",
    ),
    (
        r"atta|flour|maida|besan|suji|rava|sooji|aashirvaad",
        "1101",
        5.0,
        "Staples & Grains",
    ),
    (
        r"rice|basmati|poha",
        "1006",
        5.0,
        "Staples & Grains",
    ),
    (
        r"\bdal\b|daal|lentil|toor|moong|masoor|urad|chana|rajma|kabuli|pulses",
        "0713",
        5.0,
        "Staples & Grains",
    ),
    (
        r"sugar|cheeni|jaggery|gur",
        "1701",
        5.0,
        "Staples & Grains",
    ),
    (
        r"mustard\s*oil|sunflower\s*oil|refined\s*oil|soyabean\s*oil|groundnut\s*oil|olive\s*oil|cooking\s*oil|edible\s*oil|fortune\s*oil|saffola",
        "1512",
        5.0,
        "Edible Oils & Ghee",
    ),
    (
        r"\btea\b|chai|red\s*label|taj\s*mahal|tetley|tata\s*tea|wagh\s*bakri|coffee",
        "0902",
        5.0,
        "Tea & Coffee",
    ),
    (
        r"masala|haldi|turmeric|chilli|mirch|jeera|cumin|coriander|dhania|garam|spice|pepper|cardamom|elaichi",
        "0910",
        5.0,
        "Spices & Condiments",
    ),
    (
        r"sanitary|whisper|stayfree|sofy",
        "9619",
        0.0,
        "Personal Care",
    ),
    (
        r"diaper|pampers|huggies|mamy\s*poko",
        "9619",
        5.0,
        "Baby Care",
    ),
    (
        r"soap|handwash|hand\s*wash|body\s*wash|dettol|lifebuoy|lux|dove|pears|santoor|cinthol|medimix",
        "3401",
        5.0,
        "Personal Care",
    ),
    (
        r"detergent|washing\s*powder|surf|tide|ariel|rin|wheel|vim|dishwash|harpic|lizol|phenyl|cleaner|fabric\s*conditioner",
        "3402",
        18.0,
        "Home Care & Cleaning",
    ),
    (
        r"toothpaste|toothbrush|colgate|pepsodent|closeup|sensodyne|mouthwash|oral",
        "3306",
        5.0,
        "Personal Care",
    ),
    (
        r"shampoo|conditioner|hair\s*oil|shaving\s*cream|parachute|head\s*&\s*shoulders|pantene|sunsilk|clinic\s*plus|dove\s*hair|vatika",
        "3305",
        5.0,
        "Personal Care",
    ),
    (
        r"talc|talcum\s*powder",
        "3304",
        5.0,
        "Personal Care",
    ),
    (
        r"face\s*wash|cream|lotion|moisturizer|sunscreen|deodorant|perfume|vaseline|ponds|nivea|fair\s*&\s*lovely|glow\s*&\s*lovely",
        "3304",
        18.0,
        "Personal Care",
    ),
    (
        r"notebook|exercise\s*book|register|classmate|copy",
        "4820",
        0.0,
        "Stationery",
    ),
    (
        r"\bpen\b|ball\s*pen|gel\s*pen|marker",
        "9608",
        18.0,
        "Stationery",
    ),
]


def infer_manufacturer(
    brand: Optional[str] = None,
    brand_owner: Optional[str] = None,
    name: Optional[str] = None,
) -> Optional[str]:
    owner = (brand_owner or "").strip()
    if owner:
        return owner

    haystack = f"{brand or ''} {name or ''}".lower()
    # Sort longest brand keys first so "mother dairy" matches before generic words
    for key in sorted(BRAND_MANUFACTURERS.keys(), key=len, reverse=True):
        if key in haystack:
            return BRAND_MANUFACTURERS[key]

    clean_brand = (brand or "").strip()
    return clean_brand or None


def classify_indian_fmcg(
    name: Optional[str] = None,
    brand: Optional[str] = None,
    category_hint: Optional[str] = None,
) -> Dict[str, Any]:
    haystack = " ".join(part.strip() for part in (name or "", brand or "", category_hint or "") if part).lower()
    if not haystack:
        return {"hsn_code": None, "gst_rate": None, "category_name": None, "gst_inferred": False}

    for pattern, hsn_code, gst_rate, category_name in INDIAN_GST_RULES:
        if re.search(pattern, haystack, re.IGNORECASE):
            return {
                "hsn_code": hsn_code,
                "gst_rate": gst_rate,
                "category_name": category_name,
                "gst_inferred": True,
            }

    return {"hsn_code": None, "gst_rate": None, "category_name": None, "gst_inferred": False}


def extract_mrp_from_text(text: Optional[str]) -> Optional[float]:
    if not text:
        return None
    s = str(text)
    patterns = [
        r"(?:mrp|rs\.?|inr|₹)\s*[:\-]?\s*(\d+(?:\.\d{1,2})?)",
        r"(\d+(?:\.\d{1,2})?)\s*(?:rs\.?|₹|rupees)\b",
    ]
    for pat in patterns:
        m = re.search(pat, s, re.IGNORECASE)
        if m:
            try:
                val = float(m.group(1))
                if 0 < val <= 100000:
                    return round(val, 2)
            except ValueError:
                continue
    return None


def generate_auto_sku(
    name: Optional[str],
    brand: Optional[str],
    barcode: Optional[str],
) -> str:
    source = (brand or name or "SKU").strip()
    alnum = re.sub(r"[^A-Za-z0-9]", "", source).upper()
    prefix = (alnum[:3] or "ITM").ljust(3, "X")
    clean_bc = re.sub(r"\s+", "", (barcode or "").strip())
    suffix = clean_bc[-4:] if len(clean_bc) >= 4 else (clean_bc or "0001")
    return f"{prefix}-{suffix}"


def match_shop_category(
    db: Session,
    shop_id: int,
    suggested_category_name: Optional[str],
    category_hint: Optional[str] = None,
) -> Tuple[Optional[int], Optional[str]]:
    categories = db.query(models.Category).filter(models.Category.shop_id == shop_id).all()
    candidates = [c for c in (suggested_category_name, category_hint) if c and c.strip()]
    if not candidates or not categories:
        return None, suggested_category_name

    # Exact case-insensitive match first
    for cand in candidates:
        cand_lower = cand.strip().lower()
        for cat in categories:
            if (cat.name or "").strip().lower() == cand_lower:
                return cat.id, cat.name

    # Keyword token overlap (e.g. "Snacks & Namkeen" matches shop's "Snacks")
    for cand in candidates:
        tokens = [t for t in re.split(r"[^a-z0-9]+", cand.lower()) if len(t) >= 3]
        for cat in categories:
            cat_lower = (cat.name or "").lower()
            cat_tokens = [t for t in re.split(r"[^a-z0-9]+", cat_lower) if len(t) >= 3]
            if any(tok in cat_tokens or tok in cat_lower for tok in tokens):
                return cat.id, cat.name

    return None, suggested_category_name
