/*
 * Bharatiya Jalajeev Atlas — India Aquatic & Riverine Fauna Atlas
 * Interactive Frontend Logic, Multi-Dimensional Classification Filters,
 * API-Key-Free ESRI Satellite & Terrain Map, Live GBIF Explorer & Analytics.
 *
 * Concept & Design by K.S. Chandra, 2026 (kavikondalaschandra@gmail.com)
 */

const GROUP_COLORS = {
  Fishes: "#0284c7",
  Reptiles: "#16a34a",
  Amphibians: "#ea580c",
  "Aquatic Animals": "#9333ea",
  "Live GBIF": "#e11d48",
};

const GROUP_PILL_CLASS = {
  Fishes: "grp-fishes",
  Reptiles: "grp-reptiles",
  Amphibians: "grp-amphibians",
  "Aquatic Animals": "grp-animals",
};

const IUCN_ORDER = { CR: 1, EN: 2, VU: 3, NT: 4, LC: 5, DD: 6 };

const FLY_PRESETS = {
  india: { center: [22.2, 82.0], zoom: 5 },
  himalayas: { center: [31.5, 79.0], zoom: 6 },
  ladakh: { center: [34.1, 77.6], zoom: 7 },
  andaman: { center: [10.4, 92.8], zoom: 7 },
  lakshadweep: { center: [10.4, 72.7], zoom: 8 },
  westernghats: { center: [11.2, 76.2], zoom: 7 },
  northeast: { center: [25.8, 92.9], zoom: 7 },
  chilika: { center: [20.2, 85.9], zoom: 8 },
};

const LS_MY_ATLAS_IDS = "jalajeev_my_atlas_ids";
const LS_GBIF_PINNED = "jalajeev_gbif_pinned";

let atlasData = null;
let allSpecies = [];
let pinnedGbifSpecies = loadStoredGbifPinned();
let myAtlasIds = loadStoredMyAtlasIds();
let onlyMyAtlas = false;
let filteredSpecies = [];

let mainMap = null;
let markerLayer = null;
let baseLayers = {};
let labelsLayer = null;
let currentBasemap = "imagery";
let miniMap = null;

function loadStoredMyAtlasIds() {
  try {
    const raw = localStorage.getItem(LS_MY_ATLAS_IDS);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function loadStoredGbifPinned() {
  try {
    const raw = localStorage.getItem(LS_GBIF_PINNED);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveMyAtlasStorage() {
  try {
    localStorage.setItem(LS_MY_ATLAS_IDS, JSON.stringify([...myAtlasIds]));
    localStorage.setItem(LS_GBIF_PINNED, JSON.stringify(pinnedGbifSpecies));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
}

// DOM Elements
const els = {};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  bindNavigation();
  bindFilters();
  bindModal();
  bindGbifExplorer();
  loadAtlasDataset();
});

function cacheElements() {
  els.searchInput = document.getElementById("searchInput");
  els.groupFilter = document.getElementById("groupFilter");
  els.stateFilter = document.getElementById("stateFilter");
  els.regionFilter = document.getElementById("regionFilter");
  els.waterbodyFilter = document.getElementById("waterbodyFilter");
  els.toxicityFilter = document.getElementById("toxicityFilter");
  els.originFilter = document.getElementById("originFilter");
  els.foodFilter = document.getElementById("foodFilter");
  els.sourceFilter = document.getElementById("sourceFilter");
  els.eraFilter = document.getElementById("eraFilter");
  els.sortSelect = document.getElementById("sortSelect");
  els.resetFiltersBtn = document.getElementById("resetFiltersBtn");

  els.speciesGrid = document.getElementById("speciesGrid");
  els.visibleCount = document.getElementById("visibleCount");
  els.totalCount = document.getElementById("totalCount");
  els.activeFilterSummary = document.getElementById("activeFilterSummary");

  els.statTotalSpecies = document.getElementById("statTotalSpecies");
  els.statStatesCovered = document.getElementById("statStatesCovered");
  els.statFarmed = document.getElementById("statFarmed");
  els.statVenomous = document.getElementById("statVenomous");
  els.statInvasive = document.getElementById("statInvasive");

  els.analyticsGrid = document.getElementById("analyticsGrid");
  els.sourcesCards = document.getElementById("sourcesCards");

  els.modal = document.getElementById("speciesModal");
  els.modalBody = document.getElementById("modalBody");
  els.modalCloseBtn = document.getElementById("modalCloseBtn");

  els.gbifSearchInput = document.getElementById("gbifSearchInput");
  els.gbifPresetTaxon = document.getElementById("gbifPresetTaxon");
  els.gbifSearchBtn = document.getElementById("gbifSearchBtn");
  els.gbifStatus = document.getElementById("gbifStatus");
  els.gbifResultsGrid = document.getElementById("gbifResultsGrid");

  els.myAtlasCount = document.getElementById("myAtlasCount");
  els.toolbarMyAtlasCount = document.getElementById("toolbarMyAtlasCount");
  els.toolbarMyAtlasBtn = document.getElementById("toolbarMyAtlasBtn");
  els.toolbarGbifBtn = document.getElementById("toolbarGbifBtn");
  els.quickOpenGbifBtn = document.getElementById("quickOpenGbifBtn");
  els.mapGbifBtn = document.getElementById("mapGbifBtn");
}

async function loadAtlasDataset() {
  try {
    const resp = await fetch("data/species_atlas.json");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    atlasData = await resp.json();
    allSpecies = atlasData.species || [];

    populateDropdowns();
    updateHeroStats();
    updateMyAtlasCounts();
    renderSources();
    applyFilters();
  } catch (err) {
    els.speciesGrid.innerHTML = `<div class="info-box">Unable to load <code>data/species_atlas.json</code>: ${escapeHtml(err.message)}. Please launch via <code>Launch_India_Atlas.bat</code> or <code>web_deploy_launcher.py</code>.</div>`;
  }
}

function populateDropdowns() {
  const states = atlasData.meta?.all_states_uts || [];
  states.forEach((st) => addOption(els.stateFilter, st, st));

  const regions = uniqueValues(allSpecies.flatMap((s) => s.biogeographic_regions || []));
  regions.forEach((r) => addOption(els.regionFilter, r, r));

  const waterbodies = uniqueValues(allSpecies.flatMap((s) => s.waterbody_types || []));
  waterbodies.forEach((w) => addOption(els.waterbodyFilter, w, w));

  const eras = uniqueValues(allSpecies.map((s) => s.historical_era).filter(Boolean));
  eras.forEach((e) => addOption(els.eraFilter, e, e));
}

function addOption(selectEl, value, text) {
  const opt = document.createElement("option");
  opt.value = value;
  opt.textContent = text;
  selectEl.appendChild(opt);
}

function uniqueValues(arr) {
  return [...new Set(arr)].sort((a, b) => a.localeCompare(b));
}

function updateHeroStats() {
  const combined = [...allSpecies, ...pinnedGbifSpecies];
  els.statTotalSpecies.textContent = combined.length;
  els.statStatesCovered.textContent = atlasData.meta?.states_uts_covered || 36;
  els.statFarmed.textContent = combined.filter(
    (s) => s.food_farm_status === "Cultivated / Farmed for Food" || s.food_farm_status === "Wild-Caught Food Species"
  ).length;
  els.statVenomous.textContent = combined.filter((s) => s.toxicity === "Poisonous / Venomous").length;
  els.statInvasive.textContent = combined.filter(
    (s) => s.origin_status === "Invasive" || s.origin_status === "Exotic (Introduced)"
  ).length;
}

function openGbifExplorerTab(prefillQuery = "") {
  document.querySelector('.nav-tab[data-tab="gbif"]')?.click();
  if (prefillQuery) {
    els.gbifSearchInput.value = prefillQuery;
    runGbifSearch();
  } else {
    els.gbifSearchInput.focus();
  }
}

function updateMyAtlasCounts() {
  const count = myAtlasIds.size;
  if (els.myAtlasCount) els.myAtlasCount.textContent = count;
  if (els.toolbarMyAtlasCount) els.toolbarMyAtlasCount.textContent = count;
  if (els.toolbarMyAtlasBtn) {
    els.toolbarMyAtlasBtn.classList.toggle("active", onlyMyAtlas);
  }
}

function togglePinToMyAtlas(id) {
  if (myAtlasIds.has(id)) {
    myAtlasIds.delete(id);
    if (id.startsWith("gbif-")) {
      pinnedGbifSpecies = pinnedGbifSpecies.filter((s) => s.id !== id);
    }
  } else {
    myAtlasIds.add(id);
  }
  saveMyAtlasStorage();
  updateMyAtlasCounts();
  updateHeroStats();
  applyFilters();
}

function bindNavigation() {
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      document.querySelectorAll(".nav-tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`tab-${target}`).classList.add("active");

      if (target === "map") {
        initOrRefreshMap();
      } else if (target === "analytics") {
        renderAnalytics();
      }
    });
  });

  [els.quickOpenGbifBtn, els.toolbarGbifBtn, els.mapGbifBtn].forEach((btn) => {
    btn?.addEventListener("click", () => openGbifExplorerTab());
  });

  els.toolbarMyAtlasBtn?.addEventListener("click", () => {
    onlyMyAtlas = !onlyMyAtlas;
    document.querySelectorAll(".preset-chip").forEach((c) => c.classList.remove("active"));
    if (onlyMyAtlas) {
      document.querySelector('.preset-chip[data-preset="myatlas"]')?.classList.add("active");
    } else {
      document.querySelector('.preset-chip[data-preset="all"]')?.classList.add("active");
    }
    updateMyAtlasCounts();
    applyFilters();
  });

  // Quick preset chips
  document.querySelectorAll(".preset-chip[data-preset]").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".preset-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      resetFilterControls(false);

      const p = chip.dataset.preset;
      onlyMyAtlas = p === "myatlas";
      if (p === "himalayas") els.regionFilter.value = "Himalayas";
      else if (p === "andaman") els.regionFilter.value = "Andaman & Nicobar Islands";
      else if (p === "lakshadweep") els.regionFilter.value = "Lakshadweep Islands";
      else if (p === "poisonous") els.toxicityFilter.value = "Poisonous / Venomous";
      else if (p === "nonpoisonous") els.toxicityFilter.value = "Non-Poisonous";
      else if (p === "farmed") els.foodFilter.value = "Cultivated / Farmed for Food";
      else if (p === "indigenous") els.originFilter.value = "INDIGENOUS_ALL";
      else if (p === "endemic") els.originFilter.value = "Indigenous (Endemic to India)";
      else if (p === "exotic") els.originFilter.value = "Exotic (Introduced)";
      else if (p === "invasive") els.originFilter.value = "Invasive";

      updateMyAtlasCounts();
      applyFilters();
    });
  });
}

function bindFilters() {
  const controls = [
    els.searchInput,
    els.groupFilter,
    els.stateFilter,
    els.regionFilter,
    els.waterbodyFilter,
    els.toxicityFilter,
    els.originFilter,
    els.foodFilter,
    els.sourceFilter,
    els.eraFilter,
    els.sortSelect,
  ];
  controls.forEach((ctrl) => {
    ctrl.addEventListener("input", applyFilters);
    ctrl.addEventListener("change", applyFilters);
  });

  els.resetFiltersBtn.addEventListener("click", () => {
    resetFilterControls(true);
    applyFilters();
  });
}

function resetFilterControls(resetPresetChip = true) {
  els.searchInput.value = "";
  els.groupFilter.value = "ALL";
  els.stateFilter.value = "ALL";
  els.regionFilter.value = "ALL";
  els.waterbodyFilter.value = "ALL";
  els.toxicityFilter.value = "ALL";
  els.originFilter.value = "ALL";
  els.foodFilter.value = "ALL";
  els.sourceFilter.value = "ALL";
  els.eraFilter.value = "ALL";
  onlyMyAtlas = false;
  updateMyAtlasCounts();
  if (resetPresetChip) {
    document.querySelectorAll(".preset-chip").forEach((c) => c.classList.remove("active"));
    document.querySelector('.preset-chip[data-preset="all"]')?.classList.add("active");
  }
}

function applyFilters() {
  const q = els.searchInput.value.trim().toLowerCase();
  const grp = els.groupFilter.value;
  const st = els.stateFilter.value;
  const reg = els.regionFilter.value;
  const wb = els.waterbodyFilter.value;
  const tox = els.toxicityFilter.value;
  const orig = els.originFilter.value;
  const food = els.foodFilter.value;
  const src = els.sourceFilter.value;
  const era = els.eraFilter.value;

  const combined = [...allSpecies, ...pinnedGbifSpecies];

  filteredSpecies = combined.filter((s) => {
    if (onlyMyAtlas && !myAtlasIds.has(s.id)) return false;
    if (grp !== "ALL" && s.group !== grp) return false;
    if (st !== "ALL" && !(s.states_uts || []).includes(st)) return false;
    if (reg !== "ALL" && !(s.biogeographic_regions || []).includes(reg)) return false;
    if (wb !== "ALL" && !(s.waterbody_types || []).includes(wb)) return false;
    if (tox !== "ALL" && s.toxicity !== tox) return false;

    if (orig === "INDIGENOUS_ALL") {
      if (!(s.origin_status || "").startsWith("Indigenous")) return false;
    } else if (orig !== "ALL" && s.origin_status !== orig) {
      return false;
    }

    if (food !== "ALL" && s.food_farm_status !== food) return false;
    if (src !== "ALL" && !(s.sources || []).includes(src)) return false;
    if (era !== "ALL" && s.historical_era !== era) return false;

    if (q) {
      const hay = [
        s.common_name,
        s.scientific_name,
        s.vernacular_names,
        s.key_waterbodies,
        s.sub_group,
        s.description,
        (s.states_uts || []).join(" "),
        (s.biogeographic_regions || []).join(" "),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sortMode = els.sortSelect.value;
  filteredSpecies.sort((a, b) => {
    if (sortMode === "scientific") return a.scientific_name.localeCompare(b.scientific_name);
    if (sortMode === "group") return a.group.localeCompare(b.group) || a.common_name.localeCompare(b.common_name);
    if (sortMode === "iucn") {
      return (IUCN_ORDER[a.iucn_status] || 99) - (IUCN_ORDER[b.iucn_status] || 99);
    }
    return a.common_name.localeCompare(b.common_name);
  });

  els.visibleCount.textContent = filteredSpecies.length;
  els.totalCount.textContent = combined.length;
  updateFilterSummary(grp, st, reg, tox, orig, food, src);
  renderGallery();
  if (mainMap) renderMapMarkers();
}

function updateFilterSummary(grp, st, reg, tox, orig, food, src) {
  const parts = [];
  if (onlyMyAtlas) parts.push("📌 My Atlas");
  if (grp !== "ALL") parts.push(grp);
  if (st !== "ALL") parts.push(st);
  if (reg !== "ALL") parts.push(reg);
  if (tox !== "ALL") parts.push(tox);
  if (orig !== "ALL") parts.push(orig === "INDIGENOUS_ALL" ? "All Indigenous" : orig);
  if (food !== "ALL") parts.push(food);
  if (src !== "ALL") parts.push(`Source: ${src}`);

  els.activeFilterSummary.textContent = parts.length
    ? `Active Filters: ${parts.join(" • ")} (${filteredSpecies.length} matching species)`
    : `Showing all ${filteredSpecies.length} cataloged aquatic & riverine species across India`;
}

function getPhotoSrc(sp) {
  return sp.local_photo || sp.remote_photo || createPlaceholderDataUri(sp);
}

function createPlaceholderDataUri(sp) {
  const title = (sp.common_name || sp.scientific_name || "Species").slice(0, 26);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='480' height='320' viewBox='0 0 480 320'>
    <defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0%' stop-color='#0369a1'/><stop offset='100%' stop-color='#0d9488'/></linearGradient></defs>
    <rect width='480' height='320' fill='url(#g)'/>
    <text x='240' y='150' text-anchor='middle' fill='#ffffff' font-family='sans-serif' font-size='20' font-weight='700'>${title.replace(/&/g, "&amp;")}</text>
    <text x='240' y='182' text-anchor='middle' fill='#bae6fd' font-family='sans-serif' font-size='14' font-style='italic'>${(sp.scientific_name || "").replace(/&/g, "&amp;")}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function renderGallery() {
  if (!filteredSpecies.length) {
    els.speciesGrid.innerHTML = `<div class="info-box" style="grid-column:1/-1;text-align:center;padding:2rem;">
      <p style="margin-bottom:0.85rem;">${onlyMyAtlas ? "Your <strong>My Atlas</strong> collection has no pinned species matching the current filters yet. Click <strong>📌 Pin to My Atlas</strong> on any species card or in the Live GBIF India Explorer!" : "No cataloged species match all selected filters."}</p>
      <div style="display:flex;gap:0.65rem;justify-content:center;flex-wrap:wrap;">
        <button class="btn-reset" onclick="document.getElementById('resetFiltersBtn').click()">↺ Reset Filters</button>
        <button class="btn-gbif-cta" onclick="openGbifExplorerTab()">🌐 Live GBIF India Explorer</button>
      </div>
    </div>`;
    return;
  }

  els.speciesGrid.innerHTML = filteredSpecies
    .map((sp) => {
      const grpCls = GROUP_PILL_CLASS[sp.group] || "grp-fishes";
      const toxCls = sp.toxicity === "Poisonous / Venomous" ? "b-toxic" : "b-safe";
      const toxTxt = sp.toxicity === "Poisonous / Venomous" ? "☠️ Poisonous / Venom" : "✅ Non-Poisonous";

      let origCls = "b-indigenous";
      if ((sp.origin_status || "").includes("Endemic")) origCls = "b-endemic";
      else if ((sp.origin_status || "").includes("Exotic")) origCls = "b-exotic";
      else if (sp.origin_status === "Invasive") origCls = "b-invasive";

      let foodCls = "b-protected";
      if (sp.food_farm_status === "Cultivated / Farmed for Food") foodCls = "b-farmed";
      else if (sp.food_farm_status === "Wild-Caught Food Species") foodCls = "b-wildfood";

      const iucnCls = sp.iucn_status ? `iucn-${sp.iucn_status}` : "";
      const statesText = (sp.states_uts || []).slice(0, 4).join(", ") + ((sp.states_uts || []).length > 4 ? ` +${sp.states_uts.length - 4}` : "");
      const isPinned = myAtlasIds.has(sp.id);

      return `<article class="species-card" data-id="${escapeHtml(sp.id)}">
        <div class="card-photo-wrap">
          <img src="${escapeHtml(getPhotoSrc(sp))}" alt="${escapeHtml(sp.common_name)}" loading="lazy"
               onerror="this.onerror=null;this.src='${escapeHtml(sp.remote_photo || createPlaceholderDataUri(sp))}'" />
          <span class="card-group-pill ${grpCls}">${escapeHtml(sp.group)}</span>
          ${sp.iucn_status ? `<span class="card-iucn-pill ${iucnCls}">IUCN ${escapeHtml(sp.iucn_status)}</span>` : ""}
        </div>
        <div class="card-body">
          <h3 class="card-title">${escapeHtml(sp.common_name)}</h3>
          <div class="card-sci">${escapeHtml(sp.scientific_name)} ${sp.authority_year ? `<span style="font-style:normal;color:#64748b;font-weight:500;">(${escapeHtml(sp.authority_year)})</span>` : ""}</div>
          <div class="card-meta-line"><strong>Waterbodies:</strong> ${escapeHtml(sp.key_waterbodies || "Indian Waterways")}</div>
          <div class="card-meta-line"><strong>States/UTs:</strong> ${escapeHtml(statesText || "Pan-India")}</div>
          <div class="badge-row">
            <span class="badge ${toxCls}">${toxTxt}</span>
            <span class="badge ${origCls}">${escapeHtml(sp.origin_status || "Indigenous")}</span>
            <span class="badge ${foodCls}">${escapeHtml(sp.food_farm_status || "Protected")}</span>
          </div>
          <div class="card-action-footer">
            <button class="pin-card-btn ${isPinned ? "pinned" : ""}" data-pin-id="${escapeHtml(sp.id)}" type="button">
              ${isPinned ? "✅ Pinned to My Atlas" : "📌 Pin to My Atlas"}
            </button>
          </div>
        </div>
      </article>`;
    })
    .join("");

  els.speciesGrid.querySelectorAll(".pin-card-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      togglePinToMyAtlas(btn.dataset.pinId);
    });
  });

  els.speciesGrid.querySelectorAll(".species-card").forEach((card) => {
    card.addEventListener("click", () => openSpeciesModal(card.dataset.id));
  });
}

/* ============================================================================
 * ESRI SATELLITE & TERRAIN MAP (API-KEY-FREE)
 * ============================================================================ */
function initOrRefreshMap() {
  if (!mainMap) {
    mainMap = L.map("atlasMap", { center: [22.2, 82.0], zoom: 5, worldCopyJump: false });

    baseLayers = {
      imagery: L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { attribution: "Tiles &copy; Esri — World Imagery", maxZoom: 18 }
      ),
      topo: L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
        { attribution: "Tiles &copy; Esri — World Topo Map", maxZoom: 18 }
      ),
      relief: L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}",
        { attribution: "Tiles &copy; Esri — World Physical Map", maxZoom: 8 }
      ),
    };

    labelsLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Esri Reference Overlay", maxZoom: 18 }
    );

    baseLayers.imagery.addTo(mainMap);
    labelsLayer.addTo(mainMap);
    markerLayer = L.layerGroup().addTo(mainMap);

    // Basemap switching
    document.querySelectorAll(".map-layer-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.basemap;
        if (key === currentBasemap) return;
        mainMap.removeLayer(baseLayers[currentBasemap]);
        baseLayers[key].addTo(mainMap);
        currentBasemap = key;
        if (document.getElementById("esriLabelsToggle").checked) {
          labelsLayer.bringToFront();
        }
        document.querySelectorAll(".map-layer-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      });
    });

    document.getElementById("esriLabelsToggle").addEventListener("change", (e) => {
      if (e.target.checked) labelsLayer.addTo(mainMap);
      else mainMap.removeLayer(labelsLayer);
    });

    document.querySelectorAll(".fly-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = FLY_PRESETS[btn.dataset.fly];
        if (preset) mainMap.flyTo(preset.center, preset.zoom, { duration: 1.0 });
      });
    });
  }

  setTimeout(() => {
    mainMap.invalidateSize();
    renderMapMarkers();
  }, 150);
}

function renderMapMarkers() {
  if (!markerLayer) return;
  markerLayer.clearLayers();

  filteredSpecies.forEach((sp) => {
    const color = sp._is_gbif_pinned ? GROUP_COLORS["Live GBIF"] : GROUP_COLORS[sp.group] || "#0284c7";
    const points = sp.distribution_points?.length
      ? sp.distribution_points
      : sp.coordinates
      ? [{ name: sp.key_waterbodies || sp.common_name, state: (sp.states_uts || [])[0] || "India", lat: sp.coordinates[0], lng: sp.coordinates[1], waterbody: sp.key_waterbodies }]
      : [];

    points.forEach((pt) => {
      if (typeof pt.lat !== "number" || typeof pt.lng !== "number") return;
      const marker = L.circleMarker([pt.lat, pt.lng], {
        radius: 8,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
      });

      const popupHtml = `
        <div style="width:240px;font-family:Inter,sans-serif;">
          <img src="${escapeHtml(getPhotoSrc(sp))}" style="width:100%;height:120px;object-fit:cover;border-radius:8px;margin-bottom:6px;"
               onerror="this.style.display='none'"/>
          <div style="font-weight:800;font-size:13.5px;color:#0c4a6e;">${escapeHtml(sp.common_name)}</div>
          <div style="font-style:italic;font-size:12px;color:#0d9488;margin-bottom:4px;">${escapeHtml(sp.scientific_name)}</div>
          <div style="font-size:11.5px;color:#334155;"><strong>Locality:</strong> ${escapeHtml(pt.name)} (${escapeHtml(pt.state)})</div>
          <div style="font-size:11.5px;color:#334155;margin-bottom:6px;"><strong>Waterbody:</strong> ${escapeHtml(pt.waterbody || sp.key_waterbodies || "")}</div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:8px;">
            <span style="font-size:10.5px;font-weight:700;padding:2px 6px;border-radius:5px;background:#e0f2fe;color:#0369a1;">${escapeHtml(sp.group)}</span>
            <span style="font-size:10.5px;font-weight:700;padding:2px 6px;border-radius:5px;background:${sp.toxicity === "Poisonous / Venomous" ? "#ffe4e6;color:#be123c" : "#dcfce7;color:#15803d"};">${escapeHtml(sp.toxicity)}</span>
          </div>
          <button onclick="window.__openAtlasModal('${escapeHtml(sp.id)}')" style="width:100%;padding:5px 8px;border:none;border-radius:6px;background:#0284c7;color:#fff;font-weight:700;cursor:pointer;">
            Open Full Species Profile
          </button>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.addTo(markerLayer);
    });
  });
}

window.__openAtlasModal = function (id) {
  openSpeciesModal(id);
};

/* ============================================================================
 * SPECIES DETAIL MODAL + EMBEDDED MINI ESRI LOCATOR MAP
 * ============================================================================ */
function bindModal() {
  els.modalCloseBtn.addEventListener("click", closeSpeciesModal);
  els.modal.addEventListener("click", (e) => {
    if (e.target === els.modal) closeSpeciesModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSpeciesModal();
  });
}

function closeSpeciesModal() {
  els.modal.classList.add("hidden");
  if (miniMap) {
    miniMap.remove();
    miniMap = null;
  }
}

function openSpeciesModal(id) {
  const sp = [...allSpecies, ...pinnedGbifSpecies].find((s) => s.id === id);
  if (!sp) return;

  const tax = sp.taxonomy || {};
  const toxColor = sp.toxicity === "Poisonous / Venomous" ? "#be123c" : "#15803d";

  els.modalBody.innerHTML = `
    <div class="modal-hero">
      <div>
        <img class="modal-photo" src="${escapeHtml(getPhotoSrc(sp))}" alt="${escapeHtml(sp.common_name)}"
             onerror="this.onerror=null;this.src='${escapeHtml(sp.remote_photo || createPlaceholderDataUri(sp))}'" />
        <div style="font-size:0.75rem;color:#64748b;margin-top:0.35rem;">
          📸 Photo Source: ${escapeHtml(sp.photo_source || "Wikimedia / GBIF")}
        </div>
      </div>
      <div>
        <div class="badge-row" style="margin-bottom:0.5rem;">
          <span class="badge b-wildfood">${escapeHtml(sp.group)} • ${escapeHtml(sp.sub_group || "")}</span>
          ${sp.iucn_status ? `<span class="badge b-endemic">IUCN: ${escapeHtml(sp.iucn_status)}</span>` : ""}
        </div>
        <h2 style="font-family:'Playfair Display',serif;font-size:1.75rem;color:#0c4a6e;">${escapeHtml(sp.common_name)}</h2>
        <div style="font-style:italic;font-size:1.05rem;color:#0d9488;font-weight:700;margin-bottom:0.5rem;">
          ${escapeHtml(sp.scientific_name)} ${sp.authority_year ? `<span style="font-style:normal;color:#64748b;">(${escapeHtml(sp.authority_year)})</span>` : ""}
        </div>
        <p style="font-size:0.9rem;color:#1e293b;line-height:1.55;margin-bottom:0.75rem;">${escapeHtml(sp.description || sp.wiki_extract || "")}</p>
        ${sp.vernacular_names ? `<div style="font-size:0.84rem;color:#334155;"><strong>Vernacular Indian Names:</strong> ${escapeHtml(sp.vernacular_names)}</div>` : ""}
        <div class="modal-action-row">
          <button id="modalPinMyAtlasBtn" class="pin-card-btn ${myAtlasIds.has(sp.id) ? "pinned" : ""}" style="flex:0 1 auto;padding:0.48rem 0.95rem;font-size:0.84rem;" type="button">
            ${myAtlasIds.has(sp.id) ? "✅ Pinned to My Atlas" : "📌 Pin to My Atlas"}
          </button>
          <button id="modalLiveGbifBtn" class="btn-gbif-cta" style="padding:0.48rem 0.95rem;font-size:0.84rem;" type="button">
            🌐 Live GBIF India Explorer
          </button>
        </div>
      </div>
    </div>

    <div class="modal-info-grid">
      <div class="info-box">
        <h4>☠️ Toxicity &amp; Safety</h4>
        <div style="font-weight:800;color:${toxColor};margin-bottom:0.25rem;">${escapeHtml(sp.toxicity)}</div>
        <div>${escapeHtml(sp.toxicity_note || "")}</div>
      </div>
      <div class="info-box">
        <h4>🍽️ Food, Cultivation &amp; Origin</h4>
        <div><strong>Food/Farm:</strong> ${escapeHtml(sp.food_farm_status || "N/A")}</div>
        <div><strong>Origin:</strong> ${escapeHtml(sp.origin_status || "N/A")}</div>
        <div><strong>WPA / Conservation:</strong> ${escapeHtml(sp.wpa_schedule || "Not Listed")}</div>
      </div>
      <div class="info-box">
        <h4>🧬 Taxonomic Hierarchy</h4>
        <div><strong>Class:</strong> ${escapeHtml(tax.class || "—")}</div>
        <div><strong>Order:</strong> ${escapeHtml(tax.order || "—")}</div>
        <div><strong>Family:</strong> ${escapeHtml(tax.family || "—")}</div>
        <div><strong>Genus:</strong> <em>${escapeHtml(tax.genus || "—")}</em></div>
      </div>
      <div class="info-box">
        <h4>📜 Historical Discovery &amp; Gazetteers</h4>
        <div><strong>Era:</strong> ${escapeHtml(sp.historical_era || "Recorded")}</div>
        <div>${escapeHtml(sp.first_noted_india || "")}</div>
      </div>
    </div>

    <div class="info-box" style="margin-bottom:0.85rem;">
      <h4>🌊 Rivers, Waterways, Lakes, Ponds &amp; States/UTs</h4>
      <div style="margin-bottom:0.35rem;"><strong>Waterbody Types:</strong> ${escapeHtml((sp.waterbody_types || []).join(" • "))}</div>
      <div style="margin-bottom:0.35rem;"><strong>Named Waterbodies:</strong> ${escapeHtml(sp.key_waterbodies || "")}</div>
      <div style="margin-bottom:0.35rem;"><strong>Biogeographic Zones:</strong> ${escapeHtml((sp.biogeographic_regions || []).join(", "))}</div>
      <div><strong>States &amp; Union Territories (${(sp.states_uts || []).length}):</strong> ${escapeHtml((sp.states_uts || []).join(", "))}</div>
    </div>

    <div class="info-box" style="margin-bottom:0.85rem;">
      <h4>📚 Authoritative Sources &amp; Citations</h4>
      <div style="margin-bottom:0.35rem;"><strong>Institutions:</strong> ${escapeHtml((sp.sources || []).join(" • "))}</div>
      <ul style="padding-left:1.1rem;font-size:0.82rem;color:#334155;">
        ${(sp.citations || ["Zoological Survey of India & GBIF Occurrence Records."]).map((c) => `<li>${escapeHtml(c)}</li>`).join("")}
      </ul>
      <div style="margin-top:0.55rem;display:flex;gap:0.85rem;flex-wrap:wrap;">
        ${sp.wikipedia_url ? `<a href="${escapeHtml(sp.wikipedia_url)}" target="_blank" rel="noopener">🔗 Wikipedia Reference</a>` : ""}
        ${sp.gbif_url ? `<a href="${escapeHtml(sp.gbif_url)}" target="_blank" rel="noopener">🔗 GBIF Taxon Record</a>` : ""}
      </div>
    </div>

    <div>
      <h4 style="font-size:0.85rem;color:#075985;margin-bottom:0.35rem;">🛰️ ESRI Satellite Occurrence Locator</h4>
      <div id="modalMiniMap" class="modal-mini-map"></div>
    </div>
  `;

  els.modal.classList.remove("hidden");

  document.getElementById("modalPinMyAtlasBtn")?.addEventListener("click", (e) => {
    togglePinToMyAtlas(sp.id);
    const nowPinned = myAtlasIds.has(sp.id);
    e.currentTarget.classList.toggle("pinned", nowPinned);
    e.currentTarget.textContent = nowPinned ? "✅ Pinned to My Atlas" : "📌 Pin to My Atlas";
  });

  document.getElementById("modalLiveGbifBtn")?.addEventListener("click", () => {
    closeSpeciesModal();
    openGbifExplorerTab(sp.scientific_name);
  });

  setTimeout(() => {
    if (miniMap) miniMap.remove();
    const pts = sp.distribution_points?.length
      ? sp.distribution_points
      : sp.coordinates
      ? [{ name: sp.common_name, state: (sp.states_uts || [])[0] || "India", lat: sp.coordinates[0], lng: sp.coordinates[1], waterbody: sp.key_waterbodies }]
      : [{ name: "India", state: "India", lat: 22.0, lng: 80.0, waterbody: "" }];

    miniMap = L.map("modalMiniMap", { center: [pts[0].lat, pts[0].lng], zoom: pts.length > 1 ? 5 : 7 });
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Esri World Imagery" }
    ).addTo(miniMap);
    L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
    ).addTo(miniMap);

    const bounds = [];
    pts.forEach((p) => {
      L.circleMarker([p.lat, p.lng], {
        radius: 8,
        color: "#fff",
        weight: 2,
        fillColor: "#f59e0b",
        fillOpacity: 0.95,
      })
        .bindPopup(`<strong>${escapeHtml(p.name)}</strong><br/>${escapeHtml(p.state)} • ${escapeHtml(p.waterbody || "")}`)
        .addTo(miniMap);
      bounds.push([p.lat, p.lng]);
    });
    if (bounds.length > 1) miniMap.fitBounds(bounds, { padding: [30, 30], maxZoom: 7 });
  }, 120);
}

/* ============================================================================
 * LIVE GBIF INDIA AQUATIC EXPLORER
 * ============================================================================ */
function bindGbifExplorer() {
  els.gbifSearchBtn.addEventListener("click", runGbifSearch);
  els.gbifSearchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") runGbifSearch();
  });
  document.querySelectorAll(".gbif-tag").forEach((btn) => {
    btn.addEventListener("click", () => {
      els.gbifSearchInput.value = btn.dataset.gbifQ;
      runGbifSearch();
    });
  });
}

async function runGbifSearch() {
  const q = els.gbifSearchInput.value.trim();
  const preset = els.gbifPresetTaxon.value;
  const searchTerm = [q, preset].filter(Boolean).join(" ").trim() || "Tor putitora";

  els.gbifStatus.innerHTML = `⏳ Querying <code>api.gbif.org</code> for georeferenced Indian observations matching <strong>${escapeHtml(searchTerm)}</strong>...`;
  els.gbifResultsGrid.innerHTML = "";

  try {
    const url = `https://api.gbif.org/v1/occurrence/search?country=IN&hasCoordinate=true&mediaType=StillImage&q=${encodeURIComponent(searchTerm)}&limit=18`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`GBIF HTTP ${resp.status}`);
    const data = await resp.json();
    const results = (data.results || []).filter((r) => (r.media || []).some((m) => m.identifier));

    els.gbifStatus.innerHTML = `✅ Found <strong>${data.count?.toLocaleString() || results.length}</strong> total georeferenced India records with photos for "<em>${escapeHtml(searchTerm)}</em>" (showing top ${results.length}).`;

    if (!results.length) {
      els.gbifResultsGrid.innerHTML = `<div class="info-box">No georeferenced photo occurrences returned for that query. Try a scientific name like <code>Gavialis gangeticus</code> or <code>Hoplobatrachus</code>.</div>`;
      return;
    }

    els.gbifResultsGrid.innerHTML = results
      .map((rec, idx) => {
        const photo = rec.media.find((m) => m.identifier)?.identifier || "";
        const sci = rec.species || rec.scientificName || "Unidentified Taxon";
        const state = rec.stateProvince || rec.locality || "India";
        const lat = rec.decimalLatitude?.toFixed(3);
        const lng = rec.decimalLongitude?.toFixed(3);

        const isPinned = myAtlasIds.has(`gbif-${rec.key}`);
        return `<article class="species-card">
          <div class="card-photo-wrap">
            <img src="${escapeHtml(photo)}" alt="${escapeHtml(sci)}" loading="lazy" />
            <span class="card-group-pill grp-fishes">${escapeHtml(rec.class || "GBIF India")}</span>
          </div>
          <div class="card-body">
            <h3 class="card-title">${escapeHtml(rec.vernacularName || sci)}</h3>
            <div class="card-sci">${escapeHtml(sci)}</div>
            <div class="card-meta-line"><strong>State/Locality:</strong> ${escapeHtml(state)} (${lat}, ${lng})</div>
            <div class="card-meta-line"><strong>Recorded:</strong> ${escapeHtml(rec.eventDate ? rec.eventDate.slice(0, 10) : "Historical")} • ${escapeHtml(rec.institutionCode || "Citizen/Museum")}</div>
            <div class="badge-row">
              <button class="pin-card-btn ${isPinned ? "pinned" : ""} pin-gbif-btn" data-idx="${idx}" style="width:100%;" ${isPinned ? "disabled" : ""}>
                ${isPinned ? "✅ Pinned to My Atlas" : "📌 Pin to My Atlas"}
              </button>
            </div>
          </div>
        </article>`;
      })
      .join("");

    els.gbifResultsGrid.querySelectorAll(".pin-gbif-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rec = results[Number(btn.dataset.idx)];
        pinGbifRecord(rec, btn);
      });
    });
  } catch (err) {
    els.gbifStatus.innerHTML = `⚠️ GBIF Live query error: ${escapeHtml(err.message)}. Ensure internet access is available for live GBIF lookups.`;
  }
}

function pinGbifRecord(rec, btn) {
  const sci = rec.species || rec.scientificName || "Live GBIF Taxon";
  const photo = rec.media?.find((m) => m.identifier)?.identifier;
  const groupMap = {
    Amphibia: "Amphibians",
    Reptilia: "Reptiles",
    Mammalia: "Aquatic Animals",
    Malacostraca: "Aquatic Animals",
    Bivalvia: "Aquatic Animals",
    Gastropoda: "Aquatic Animals",
  };
  const inferredGroup = groupMap[rec.class] || "Fishes";
  const id = `gbif-${rec.key}`;

  if (!pinnedGbifSpecies.some((s) => s.id === id)) {
    pinnedGbifSpecies.push({
      id,
      _is_gbif_pinned: true,
      common_name: rec.vernacularName || sci,
      scientific_name: sci,
      vernacular_names: rec.vernacularName || "",
      group: inferredGroup,
      sub_group: `Live GBIF Observation (${rec.order || rec.class || "Taxon"})`,
      authority_year: rec.eventDate ? rec.eventDate.slice(0, 4) : "GBIF",
      historical_era: "Post-Independence ZSI & Modern Surveys (1948–Present)",
      first_noted_india: `Live GBIF occurrence #${rec.key} recorded at ${rec.locality || rec.stateProvince || "India"}.`,
      states_uts: rec.stateProvince ? [rec.stateProvince] : ["India"],
      biogeographic_regions: ["Indo-Gangetic Plains"],
      waterbody_types: ["Rivers & Streams"],
      key_waterbodies: rec.locality || rec.waterBody || "Georeferenced Indian Locality",
      toxicity: "Non-Poisonous",
      toxicity_note: "Refer to authoritative species profile for venom/toxicity status.",
      food_farm_status: "Non-Food / Protected",
      origin_status: "Indigenous",
      iucn_status: "LC",
      wpa_schedule: "GBIF Verified Occurrence",
      coordinates: [rec.decimalLatitude, rec.decimalLongitude],
      distribution_points: [
        {
          name: rec.locality || "GBIF Occurrence",
          state: rec.stateProvince || "India",
          lat: rec.decimalLatitude,
          lng: rec.decimalLongitude,
          waterbody: rec.waterBody || rec.locality || "India",
        },
      ],
      description: `Live georeferenced record imported from GBIF (${rec.institutionCode || rec.datasetName || "GBIF India"}).`,
      sources: ["Research/Surveys"],
      citations: [`GBIF Occurrence ${rec.key} (https://www.gbif.org/occurrence/${rec.key})`],
      remote_photo: photo,
      photo_source: rec.media?.[0]?.rightsHolder || "GBIF Media",
      gbif_url: `https://www.gbif.org/occurrence/${rec.key}`,
      taxonomy: {
        kingdom: rec.kingdom || "Animalia",
        phylum: rec.phylum || "Chordata",
        class: rec.class || "",
        order: rec.order || "",
        family: rec.family || "",
        genus: rec.genus || "",
      },
    });
    myAtlasIds.add(id);
    saveMyAtlasStorage();
    updateMyAtlasCounts();
    updateHeroStats();
    applyFilters();
  } else {
    myAtlasIds.add(id);
    saveMyAtlasStorage();
    updateMyAtlasCounts();
  }
  btn.classList.add("pinned");
  btn.textContent = "✅ Pinned to My Atlas";
  btn.disabled = true;
}

/* ============================================================================
 * ANALYTICS & HISTORICAL DISCOVERY TIMELINE
 * ============================================================================ */
function renderAnalytics() {
  const data = [...allSpecies, ...pinnedGbifSpecies];
  const total = data.length || 1;

  const sections = [
    {
      title: "🐟 Breakdown by Taxonomic Group",
      counts: countBy(data, (s) => s.group),
    },
    {
      title: "🌿 Origin Status (Indigenous, Endemic, Exotic, Invasive)",
      counts: countBy(data, (s) => s.origin_status),
    },
    {
      title: "☠️ Toxicity vs Non-Poisonous & Food Utilization",
      counts: {
        ...countBy(data, (s) => s.toxicity),
        ...countBy(data, (s) => s.food_farm_status),
      },
    },
    {
      title: "🏔️🏝️ Biogeographic, Himalayan & Island Regions",
      counts: countBy(data, (s) => s.biogeographic_regions || [], true),
    },
    {
      title: "🌊 Waterbody Types (Rivers, Lakes, Ponds, Lagoons)",
      counts: countBy(data, (s) => s.waterbody_types || [], true),
    },
    {
      title: "📜 Historical Discovery & Survey Eras (Earliest – 2026)",
      counts: countBy(data, (s) => s.historical_era),
    },
  ];

  els.analyticsGrid.innerHTML = sections
    .map((sec) => {
      const entries = Object.entries(sec.counts).sort((a, b) => b[1] - a[1]);
      const maxVal = Math.max(...entries.map((e) => e[1]), 1);
      return `<div class="analytics-card">
        <h3>${sec.title}</h3>
        ${entries
          .map(([label, val]) => {
            const pct = Math.round((val / maxVal) * 100);
            const share = Math.round((val / total) * 100);
            return `<div class="bar-row">
              <div class="bar-label-row">
                <span>${escapeHtml(label)}</span>
                <span>${val} (${share}%)</span>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
            </div>`;
          })
          .join("")}
      </div>`;
    })
    .join("");
}

function countBy(items, fn, isArray = false) {
  const counts = {};
  items.forEach((item) => {
    const val = fn(item);
    const list = isArray ? val : [val];
    list.forEach((k) => {
      if (!k) return;
      counts[k] = (counts[k] || 0) + 1;
    });
  });
  return counts;
}

/* ============================================================================
 * INSTITUTIONAL SOURCES & CITATIONS
 * ============================================================================ */
function renderSources() {
  const sources = atlasData.institutional_sources || {};
  els.sourcesCards.innerHTML = Object.entries(sources)
    .map(([key, info]) => {
      const count = allSpecies.filter((s) => (s.sources || []).includes(key)).length;
      return `<article class="source-card">
        <h3>🏛️ ${escapeHtml(info.name)}</h3>
        <div class="source-role">${escapeHtml(info.role)}</div>
        <ul class="source-works">
          ${(info.key_works || []).map((w) => `<li>${escapeHtml(w)}</li>`).join("")}
        </ul>
        <div class="source-actions">
          <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener">Official Portal ↗</a>
          <button class="btn-primary filter-source-btn" data-src="${escapeHtml(key)}" style="padding:0.38rem 0.75rem;font-size:0.78rem;">
            View ${count} Cited Species
          </button>
        </div>
      </article>`;
    })
    .join("");

  els.sourcesCards.querySelectorAll(".filter-source-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      resetFilterControls(true);
      els.sourceFilter.value = btn.dataset.src;
      applyFilters();
      document.querySelector('.nav-tab[data-tab="gallery"]').click();
    });
  });
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
