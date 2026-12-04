# Bharatiya Jalajeev Atlas — India Aquatic & Riverine Fauna Atlas

**Concept & Design by K.S. Chandra, 2026** • [kavikondalaschandra@gmail.com](mailto:kavikondalaschandra@gmail.com)

An eye-catching, colorful, cross-platform interactive visual Atlas documenting **Aquatic & Riverine Fishes, Aquatic Animals, Reptiles, and Amphibians** across India's **Rivers, Waterways, Lakes, and Ponds** from earliest historical & classical Gazetteer records up to 2026 — spanning all **28 States & 8 Union Territories**, including the **Himalayas**, **Andaman & Nicobar Islands**, and **Lakshadweep Islands**.

## Key Features
- **Verified Photographs & Offline Cache**: Every cataloged species includes real verified photographs cached locally in `atlas/assets/photos/`, plus live Wikimedia & GBIF taxonomic metadata.
- **Comprehensive Classification Filters**:
  - **Taxonomic Groups**: Fishes, Reptiles, Amphibians, Aquatic Animals (River Dolphins, Otters, Dugong, Freshwater Prawns, Crabs, Pearl Mussels, Snails, Horseshoe Crabs, Aquatic Insects)
  - **Geography**: All 28 States & 8 Union Territories + Biogeographic Zones (Himalayas, Andaman & Nicobar Islands, Lakshadweep Islands, Indo-Gangetic Plains, North-East India, Western Ghats, Deccan & Central India, Coastal & Estuarine, Arid Western India)
  - **Waterbody Types**: Rivers & Streams, Himalayan Glacial & Hill Streams, Lakes & Reservoirs, Ponds & Village Tanks, Wetlands/Beels/Marshes, Estuaries/Backwaters/Lagoons, Island Creeks/Wells/Lagoons
  - **Toxicity**: Poisonous / Venomous vs Non-Poisonous
  - **Food & Aquaculture**: Cultivated / Farmed for Food, Wild-Caught Food Species, Non-Food / Protected
  - **Origin Status**: Indigenous, Indigenous (Endemic to India), Exotic (Introduced), Invasive
- **API-Key-Free ESRI Satellite & Terrain Map**: Leaflet interactive map with live switching between **ESRI World Imagery (Satellite)**, **ESRI World Topo (Terrain)**, **ESRI World Physical Relief**, and **ESRI Reference Labels**, plus quick-fly presets for Himalayas, Ladakh, Andaman & Nicobar, Lakshadweep, Western Ghats, North-East India, and Chilika.
- **Live GBIF India Explorer**: Query georeferenced Indian observations with field photos live from `api.gbif.org` (`country=IN`) and pin new species straight into your Atlas Gallery & ESRI Map.
- **Authoritative Sources & Citations**: Synthesizes and cites **Zoological Survey of India (ZSI)**, **IIFM**, **Wadia Institute of Himalayan Geology (WIHG)**, **MoEFCC**, **Forest Survey of India (FSI)**, **ICFRE**, **State Forest Departments**, **State/City & Imperial Gazetteers**, and **Research Articles / Expedition Reports**.

## Instant Launch (Zero Setup — No `.bat` File Required)
- **Windows / macOS / Linux**: Double-click `Index.html` in the project root (or `atlas/index.html`) to open the interactive Atlas directly in your web browser (`file://` mode supported via `atlas/data/species_atlas.js`).

## Optional Desktop GUI & Local Web Launchers
- **Windows**: Double-click `Launch_India_Atlas.bat`
- **macOS / Linux**: Run `./launch_india_atlas.sh` (or `python3 launcher.py`)

## Direct Web Deployment Launcher (Local, LAN & Cloud)
- **Windows**: Double-click `Launch_Web_Deploy.bat`
- **macOS / Linux**: Run `./launch_web_deploy.sh` (or `python3 web_deploy_launcher.py`)
- **Cloud PaaS / Docker**: Automatically binds `0.0.0.0:$PORT`, serves `/` directly from `atlas/`, exposes `/healthz`, and includes `Procfile`, `Dockerfile`, `netlify.toml`, and `vercel.json`.
- **Static Bundle Export**: Run `python web_deploy_launcher.py --build-dist` to generate a ready-to-upload `dist/` folder for Netlify Drop, Vercel, Cloudflare Pages, or GitHub Pages.

## Refresh / Re-Enrich Dataset & Photos
```bash
python scripts/build_atlas_dataset.py --workers 12
```
