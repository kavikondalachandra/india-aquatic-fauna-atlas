"""
Automated Aquatic & Riverine Fauna Dataset Enricher and Photo Verifier
for the Bharatiya Jalajeev Atlas (India Aquatic & Riverine Fauna Atlas).

Uses concurrent requests to Wikipedia REST API, Wikimedia Commons API, and GBIF API
to verify taxonomic hierarchy, attach real photographs (and cache thumbnails locally
for instant offline/cross-platform rendering), and produce atlas/data/species_atlas.json.

Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)
"""

import argparse
import concurrent.futures
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from curated_species_data import (
    ALL_INDIA_STATES_UTS,
    CURATED_SPECIES,
    INSTITUTIONAL_SOURCES,
)

USER_AGENT = "IndiaAquaticFaunaAtlas/1.0 (Concept by K.S. Chandra; mailto:kavikondalaschandra@gmail.com)"
ROOT_DIR = Path(__file__).resolve().parent.parent
ATLAS_DATA_PATH = ROOT_DIR / "atlas" / "data" / "species_atlas.json"
PHOTOS_DIR = ROOT_DIR / "atlas" / "assets" / "photos"


def http_get_json(url: str, timeout: int = 12):
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def download_image(url: str, dest_base: Path, force: bool = False) -> str | None:
    if not url:
        return None
    if not force:
        for ext in (".jpg", ".jpeg", ".png", ".webp"):
            candidate = dest_base.with_suffix(ext)
            if candidate.exists() and candidate.stat().st_size > 1000:
                return f"assets/photos/{candidate.name}"

    parsed_path = urllib.parse.urlparse(url).path.lower()
    ext = ".jpg"
    for candidate_ext in (".png", ".webp", ".jpeg", ".jpg"):
        if parsed_path.endswith(candidate_ext):
            ext = ".jpg" if candidate_ext == ".jpeg" else candidate_ext
            break

    dest = dest_base.with_suffix(ext)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=16) as resp:
            ctype = resp.headers.get("Content-Type", "").lower()
            if "svg" in ctype:
                return None
            if "png" in ctype:
                dest = dest_base.with_suffix(".png")
            elif "webp" in ctype:
                dest = dest_base.with_suffix(".webp")
            data = resp.read()
            if len(data) > 1000:
                dest.write_bytes(data)
                return f"assets/photos/{dest.name}"
    except Exception:
        return None
    return None


def fetch_wikipedia_media(title: str) -> dict:
    if not title:
        return {}
    encoded = urllib.parse.quote(title.replace(" ", "_"), safe="")
    url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{encoded}"
    try:
        data = http_get_json(url, timeout=10)
        thumb = (data.get("thumbnail") or {}).get("source")
        orig = (data.get("originalimage") or {}).get("source")
        page_url = ((data.get("content_urls") or {}).get("desktop") or {}).get("page")
        extract = data.get("extract") or ""
        return {
            "image_url": thumb or orig,
            "original_image_url": orig or thumb,
            "wikipedia_url": page_url,
            "wiki_extract": extract,
        }
    except Exception:
        return {}


def fetch_wikimedia_commons_image(query: str) -> dict:
    q = urllib.parse.quote(query)
    url = (
        "https://commons.wikimedia.org/w/api.php?action=query&generator=search"
        f"&gsrnamespace=6&gsrsearch={q}&gsrlimit=6&prop=imageinfo"
        "&iiprop=url|mime|extmetadata&iiurlwidth=520&format=json"
    )
    try:
        data = http_get_json(url, timeout=12)
        pages = (data.get("query") or {}).get("pages") or {}
        for page in pages.values():
            title = (page.get("title") or "").lower()
            if any(bad in title for bad in ("map", "range", "distribution", "logo", "icon", "diagram")):
                continue
            info_list = page.get("imageinfo") or []
            if not info_list:
                continue
            info = info_list[0]
            mime = info.get("mime", "")
            if mime not in ("image/jpeg", "image/png", "image/webp"):
                continue
            thumb = info.get("thumburl") or info.get("url")
            if thumb:
                return {
                    "image_url": thumb,
                    "original_image_url": info.get("url") or thumb,
                    "commons_title": page.get("title", ""),
                }
    except Exception:
        pass
    return {}


def fetch_gbif_match(scientific_name: str) -> dict:
    clean_name = re.sub(r"\s*/.*$", "", scientific_name).strip()
    q = urllib.parse.quote(clean_name)
    url = f"https://api.gbif.org/v1/species/match?name={q}&strict=false"
    try:
        data = http_get_json(url, timeout=10)
        if data.get("usageKey"):
            return {
                "gbif_key": data.get("usageKey"),
                "gbif_url": f"https://www.gbif.org/species/{data.get('usageKey')}",
                "taxonomy": {
                    "kingdom": data.get("kingdom") or "Animalia",
                    "phylum": data.get("phylum") or "Chordata",
                    "class": data.get("class") or "",
                    "order": data.get("order") or "",
                    "family": data.get("family") or "",
                    "genus": data.get("genus") or clean_name.split()[0],
                },
                "gbif_match_type": data.get("matchType"),
            }
    except Exception:
        pass
    return {}


def fetch_gbif_media_image(usage_key: int) -> dict:
    if not usage_key:
        return {}
    url = (
        f"https://api.gbif.org/v1/occurrence/search?taxonKey={usage_key}"
        "&mediaType=StillImage&limit=5"
    )
    try:
        data = http_get_json(url, timeout=12)
        for rec in data.get("results") or []:
            for media in rec.get("media") or []:
                img = media.get("identifier")
                if img and img.startswith("http") and not img.lower().endswith(".svg"):
                    return {
                        "image_url": img,
                        "original_image_url": img,
                        "media_credit": media.get("rightsHolder") or media.get("creator") or "GBIF Occurrence Media",
                    }
    except Exception:
        pass
    return {}


def enrich_species(entry: dict, force_photos: bool = False) -> dict:
    item = dict(entry)
    sid = item["id"]
    sci = item["scientific_name"]
    clean_sci = re.sub(r"\s*/.*$", "", sci).strip()
    wiki_title = item.get("wiki_title") or clean_sci

    wiki = fetch_wikipedia_media(wiki_title)
    if not wiki.get("image_url") and wiki_title != clean_sci:
        wiki_alt = fetch_wikipedia_media(clean_sci)
        if wiki_alt.get("image_url"):
            wiki = wiki_alt

    gbif = fetch_gbif_match(clean_sci)

    if item.get("photo_override_url"):
        image_url = item["photo_override_url"]
        orig_url = item["photo_override_url"]
        photo_source = item.get("photo_override_source") or "Verified Curated Photo"
    else:
        image_url = wiki.get("image_url")
        orig_url = wiki.get("original_image_url")
        photo_source = "Wikipedia / Wikimedia Commons" if image_url else None

        if not image_url:
            commons = fetch_wikimedia_commons_image(clean_sci)
            if not commons.get("image_url"):
                commons = fetch_wikimedia_commons_image(item["common_name"].split("(")[0].strip())
            if commons.get("image_url"):
                image_url = commons["image_url"]
                orig_url = commons.get("original_image_url") or image_url
                photo_source = "Wikimedia Commons"

        if not image_url and gbif.get("gbif_key"):
            gbif_img = fetch_gbif_media_image(gbif["gbif_key"])
            if gbif_img.get("image_url"):
                image_url = gbif_img["image_url"]
                orig_url = gbif_img["original_image_url"]
                photo_source = gbif_img.get("media_credit", "GBIF Occurrence Media")

    local_photo = download_image(image_url, PHOTOS_DIR / sid, force=force_photos)
    if not local_photo and orig_url and orig_url != image_url:
        local_photo = download_image(orig_url, PHOTOS_DIR / sid, force=force_photos)

    # Secondary fallback via GBIF Occurrence Media if Wikipedia thumb failed download
    if not local_photo and gbif.get("gbif_key"):
        gbif_img = fetch_gbif_media_image(gbif["gbif_key"])
        if gbif_img.get("image_url"):
            local_photo = download_image(gbif_img["image_url"], PHOTOS_DIR / sid, force=force_photos)
            if local_photo:
                image_url = gbif_img["image_url"]
                orig_url = gbif_img["original_image_url"]
                photo_source = gbif_img.get("media_credit", "GBIF Occurrence Media")

    item["local_photo"] = local_photo
    item["remote_photo"] = image_url
    item["original_photo"] = orig_url
    item["photo_source"] = photo_source or "Pending Online Lookup"
    item["wikipedia_url"] = wiki.get("wikipedia_url") or (
        f"https://en.wikipedia.org/wiki/{urllib.parse.quote(wiki_title.replace(' ', '_'))}"
    )
    item["wiki_extract"] = wiki.get("wiki_extract") or ""
    item["gbif_key"] = gbif.get("gbif_key")
    item["gbif_url"] = gbif.get("gbif_url") or (
        f"https://www.gbif.org/species/search?q={urllib.parse.quote(clean_sci)}"
    )
    item["taxonomy"] = gbif.get("taxonomy") or {
        "kingdom": "Animalia",
        "phylum": "Chordata",
        "class": "",
        "order": "",
        "family": "",
        "genus": clean_sci.split()[0],
    }
    return item


def main():
    parser = argparse.ArgumentParser(description="Build & verify India Aquatic & Riverine Fauna Atlas dataset")
    parser.add_argument("--workers", type=int, default=12, help="Concurrent worker threads")
    parser.add_argument("--force-photos", action="store_true", help="Re-download existing photos")
    args = parser.parse_args()

    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    ATLAS_DATA_PATH.parent.mkdir(parents=True, exist_ok=True)

    start = time.time()
    print(f"Enriching {len(CURATED_SPECIES)} curated Indian aquatic species using {args.workers} workers...")

    enriched = [None] * len(CURATED_SPECIES)
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        future_map = {
            pool.submit(enrich_species, sp, args.force_photos): idx
            for idx, sp in enumerate(CURATED_SPECIES)
        }
        completed = 0
        for future in concurrent.futures.as_completed(future_map):
            idx = future_map[future]
            try:
                enriched[idx] = future.result()
            except Exception as exc:
                print(f"  [WARN] Error enriching {CURATED_SPECIES[idx]['id']}: {exc}")
                enriched[idx] = CURATED_SPECIES[idx]
            completed += 1
            if completed % 10 == 0 or completed == len(CURATED_SPECIES):
                print(f"  Processed {completed}/{len(CURATED_SPECIES)} taxa...")

    with_local = sum(1 for s in enriched if s.get("local_photo"))
    with_gbif = sum(1 for s in enriched if s.get("gbif_key"))
    missing_photos = [s["id"] for s in enriched if not s.get("local_photo")]

    covered_states = sorted({st for s in enriched for st in s.get("states_uts", [])})
    uncovered_states = [st for st in ALL_INDIA_STATES_UTS if st not in covered_states]

    payload = {
        "meta": {
            "title": "Bharatiya Jalajeev Atlas — India Aquatic & Riverine Fauna Atlas",
            "subtitle": "Fishes, Aquatic Animals, Reptiles & Amphibians across Rivers, Waterways, Lakes & Ponds (Earliest Times – 2026)",
            "concept_design": "Concept & Design by K.S. Chandra, 2026",
            "contact": "kavikondalaschandra@gmail.com",
            "generated_at_epoch": int(time.time()),
            "total_species": len(enriched),
            "cached_photos": with_local,
            "gbif_verified": with_gbif,
            "states_uts_covered": len(covered_states),
            "all_states_uts": ALL_INDIA_STATES_UTS,
        },
        "institutional_sources": INSTITUTIONAL_SOURCES,
        "species": enriched,
    }

    ATLAS_DATA_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    elapsed = time.time() - start
    print(f"\nDone in {elapsed:.1f}s -> {ATLAS_DATA_PATH}")
    print(f"  Total species   : {len(enriched)}")
    print(f"  Cached photos   : {with_local}/{len(enriched)}")
    print(f"  GBIF verified   : {with_gbif}/{len(enriched)}")
    print(f"  States/UTs cov. : {len(covered_states)}/{len(ALL_INDIA_STATES_UTS)}")
    if uncovered_states:
        print(f"  [WARN] Uncovered States/UTs: {uncovered_states}")
    if missing_photos:
        print(f"  [WARN] Missing local photos ({len(missing_photos)}): {missing_photos}")


if __name__ == "__main__":
    main()
