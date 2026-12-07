"use strict";

const byId = (id) => document.getElementById(id);
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const pickedFromURL = () => stops.find((stop) => "#" + stop.id === location.hash);
const filterButtons = [...document.querySelectorAll("[data-filter]")];
const projectionButtons = [...document.querySelectorAll("[data-projection]")];
const passportKey = "strudel-atlas:visited";
const catalogue = byId("stops");
const spot = byId("spot");

let filter = "all";
let selected = pickedFromURL() || stops[0];
let saved = true;
let visited = new Set();

try {
  const priorVisits = JSON.parse(localStorage.getItem(passportKey) || "[]");
  if (Array.isArray(priorVisits)) {
    visited = new Set(priorVisits.filter((id) => stops.some((stop) => stop.id === id)));
  }
} catch {
  // A new passport remains available even if storage is blocked or unreadable.
}

function visibleStops() {
  if (filter === "all") return stops;
  if (filter === "visited") return stops.filter((stop) => visited.has(stop.id));
  return stops.filter((stop) => stop.tier === filter);
}

function showSpot() {
  const passport = byId("progress");
  passport.textContent = "Паспорт вкусов · " + visited.size + "/" + stops.length;
  if (!saved) passport.textContent += " · только в этой вкладке";

  if (!selected) {
    spot.innerHTML = '<p class="empty">Здесь появятся места, которые вы отметили как попробованные.</p>';
    return;
  }

  const { city, name, address, dish, evidence, format, yandex, gis, source } = selected;
  const links = [["Яндекс Карты ↗", yandex], ["2ГИС ↗", gis], ["Меню / источник ↗", source]]
    .filter(([, url]) => url)
    .map(([label, url]) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`).join("");
  const tasted = visited.has(selected.id);
  spot.innerHTML = `
    <p class="eyebrow">${city}</p>
    <h3>${name}</h3>
    <p class="dish">${dish}</p>
    <p class="address">${address}<br>${format}</p>
    <p class="evidence">${evidence}</p>
    <div class="links">${links}</div>
    ${gis ? "" : '<p class="fineprint">Карточка 2ГИС не подтверждена.</p>'}
    <button class="stamp" type="button" aria-pressed="${tasted}" id="stamp">${tasted ? "✓ Попробовано" : "Отметить «попробовано»"}</button>`;
  byId("stamp").onclick = () => {
    if (tasted) visited.delete(selected.id);
    else visited.add(selected.id);
    try {
      localStorage.setItem(passportKey, JSON.stringify([...visited]));
      saved = true;
    } catch {
      saved = false;
    }
    const shown = visibleStops();
    if (!shown.includes(selected)) {
      selected = shown[0] || null;
      if (selected) flyToStop(selected);
      else overview();
    }
    render();
    (byId("stamp") || filterButtons.find((button) => button.dataset.filter === filter))?.focus();
  };
}

function showList() {
  catalogue.replaceChildren(...visibleStops().map((stop) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.className = "stop";
    button.type = "button";
    button.setAttribute("aria-current", String(stop === selected));
    button.dataset.stop = stop.id;
    button.innerHTML = `<span><strong>${stop.name}</strong><small>${stop.city}</small></span>
      ${visited.has(stop.id) ? '<span aria-label="Попробовано">✓</span>' : ""}`;
    button.onclick = () => {
      select(stop);
      catalogue.querySelector(`[data-stop="${stop.id}"]`)?.focus({ preventScroll: true });
    };
    item.append(button);
    return item;
  }));
}

function select(stop, { fly = true, link = true } = {}) {
  selected = stop;
  render();
  if (fly) flyToStop(stop);
  if (link) history.replaceState(null, "", "#" + stop.id);
}

function render() {
  filterButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.filter === filter)));
  showSpot();
  showList();
  showMarkers();
}

for (const button of filterButtons) {
  button.onclick = () => {
    filter = button.dataset.filter;
    const shown = visibleStops();
    if (!shown.includes(selected)) selected = shown[0] || null;
    render();
    overview();
  };
}

byId("surprise").onclick = () => {
  const pool = stops.filter((stop) => stop.tier !== "alt" && stop !== selected);
  const stop = pool[Math.floor(Math.random() * pool.length)];
  filter = "all";
  select(stop);
  byId("atlas").scrollIntoView();
};

const mapNode = byId("map");
const mapStatus = byId("map-status");
const basemapSelect = byId("basemap");
const yandexLogo = byId("yandex-logo");
const basemapPreference = "strudel-atlas:basemap";
const yandexBrowserKey = globalThis.strudelMapConfig?.yandexBrowserKey?.trim();
const basemaps = {
  osm: {
    tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
    tileSize: 256,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
};
if (yandexBrowserKey) {
  basemaps.yandex = {
    tiles: [`https://tiles.api-maps.yandex.ru/v1/tiles/?projection=web_mercator&x={x}&y={y}&z={z}&scale=2&lang=ru_RU&l=map&apikey=${encodeURIComponent(yandexBrowserKey)}`],
    tileSize: 512,
    attribution: '<a href="https://yandex.ru/legal/maps_termsofuse/">Условия Яндекс Карт</a>',
  };
}
let basemap = yandexBrowserKey ? "yandex" : "osm";
try {
  const savedBasemap = localStorage.getItem(basemapPreference);
  if (Object.hasOwn(basemaps, savedBasemap)) basemap = savedBasemap;
} catch {
  // The available default also works without storage.
}
const defaultView = { center: [80, 57], zoom: 2.45, pitch: 0, bearing: 0 };
let map;
let markers = [];
let markerKey = "";
let expandedGroup = null;
let projection = "globe";
let globeOverviewPending = false;
let fallbackNotice = "";
let tileWaitTimer;

function setMapStatus(message) {
  mapStatus.textContent = message;
  mapStatus.hidden = !message;
}

function basemapStyle() {
  return {
    version: 8,
    projection: { type: projection },
    sources: { streets: { type: "raster", ...basemaps[basemap] } },
    layers: [
      { id: "paper", type: "background", paint: { "background-color": "#ddebe5" } },
      { id: "streets", type: "raster", source: "streets", paint: { "raster-saturation": basemap === "osm" ? -0.46 : 0 } },
    ],
  };
}

function showBasemap() {
  basemapSelect.value = basemap;
  basemapSelect.hidden = !yandexBrowserKey;
  yandexLogo.hidden = basemap !== "yandex";
}

function switchBasemap(provider, notice = "") {
  if (provider === basemap || !Object.hasOwn(basemaps, provider)) return;
  stopTileWait();
  basemap = provider;
  fallbackNotice = notice;
  setMapStatus(notice);
  showBasemap();
  map.setStyle(basemapStyle(), { diff: false });
}

function stopTileWait() {
  clearTimeout(tileWaitTimer);
  tileWaitTimer = undefined;
}

function watchTileWait() {
  if (basemap !== "yandex" || tileWaitTimer !== undefined || map.isMoving()) return;
  tileWaitTimer = setTimeout(() => {
    tileWaitTimer = undefined;
    if (basemap === "yandex" && map.getSource("streets") && !map.isSourceLoaded("streets")) {
      switchBasemap("osm", "Яндекс не ответил вовремя. Открыли OpenStreetMap.");
    }
  }, 6500);
}

function overviewZoom() {
  return Math.min(defaultView.zoom, 0.98 + Math.log2(mapNode.clientWidth / 352));
}

function cameraTo(view, duration) {
  if (basemap === "yandex" || reduceMotion.matches) map.jumpTo(view);
  else map.easeTo({ ...view, duration });
}

function overview() {
  if (!map) return;
  closeGroup();
  const shown = visibleStops();
  if (shown.length && shown.every((stop) => stop.tier === "alt")) {
    cameraTo({ center: [37.34, 55.77], zoom: 9, pitch: 0, bearing: 0 }, 650);
    return;
  }
  cameraTo({ ...defaultView, zoom: overviewZoom() }, 750);
}

function flyToStop(stop) {
  if (!map) return;
  closeGroup();
  const view = { center: stop.coordinates, zoom: Math.max(12, map.getZoom()), pitch: 0, bearing: 0 };
  // Jump directly to the destination on Yandex to avoid loading intermediate tiles.
  if (basemap === "yandex" || reduceMotion.matches) map.jumpTo(view);
  else map.flyTo({ ...view, duration: 900 });
}

function applyProjection() {
  // Style metadata is ready before the tile source finishes loading.
  const current = map.getProjection();
  if (!current) return;
  if (current.type !== projection) map.setProjection({ type: projection });
  if (globeOverviewPending) {
    globeOverviewPending = false;
    cameraTo({ ...defaultView, zoom: overviewZoom() }, 750);
  }
  showMarkers();
}

function markerGroups() {
  const groups = [];
  for (const stop of visibleStops()) {
    const point = map.project(stop.coordinates);
    // On the globe, pins behind the horizon can project close to visible pins.
    const surface = map.unproject(point);
    const [lng, lat] = stop.coordinates;
    const wrappedDelta = ((surface.lng - lng + 180) % 360 + 360) % 360 - 180;
    const onFront = Math.hypot(wrappedDelta, surface.lat - lat) < 0.25;
    const group = onFront && groups.find((candidate) => candidate.onFront && candidate.point.dist(point) < 42);
    if (group) group.stops.push(stop);
    else groups.push({ id: stop.id, onFront, point, stops: [stop] });
  }
  return groups;
}

function markerButton(label, tier, active) {
  const button = document.createElement("button");
  button.className = "pin";
  button.type = "button";
  button.dataset.tier = tier;
  button.title = label;
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-current", String(active));
  return button;
}

function placePin(stop) {
  const pin = markerButton(stop.name, stop.tier, stop === selected);
  pin.classList.add("pin-place");
  pin.onclick = (event) => {
    event.stopPropagation();
    select(stop);
    const title = spot.querySelector("h3");
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  };
  return pin;
}

function fanOut(anchor, { point, stops: groupedStops }) {
  const { clientWidth: width, clientHeight: height } = mapNode;
  const nearEdge = Math.min(point.x, width - point.x, point.y - 44, height - point.y - 24) < 78;
  const heading = Math.atan2(height / 2 - point.y, width / 2 - point.x);
  const step = nearEdge ? (2 * Math.PI / 3) / (groupedStops.length - 1) : 2 * Math.PI / groupedStops.length;
  const start = nearEdge ? heading - Math.PI / 3 : 0;
  const radius = Math.max(54, 23 / Math.sin(step / 2));

  groupedStops.forEach((stop, index) => {
    const angle = start + step * index;
    const leg = document.createElement("span");
    leg.className = "pin-leg";
    leg.setAttribute("aria-hidden", "true");
    leg.style.width = `${radius}px`;
    leg.style.transform = `rotate(${angle}rad)`;
    const pin = placePin(stop);
    pin.style.left = `${radius * Math.cos(angle)}px`;
    pin.style.top = `${radius * Math.sin(angle)}px`;
    anchor.append(leg, pin);
  });
}

function closeGroup(restoreFocus = false) {
  if (!expandedGroup) return;
  const id = expandedGroup;
  expandedGroup = null;
  showMarkers();
  if (restoreFocus) mapNode.querySelector(`[data-group="${id}"]`)?.focus({ preventScroll: true });
}

function showMarkers() {
  if (!map) return;
  const groups = markerGroups();
  if (!groups.some((group) => group.id === expandedGroup && group.stops.length > 1)) expandedGroup = null;
  const key = JSON.stringify([groups.map((group) => group.stops.map((stop) => stop.id)), selected?.id, expandedGroup]);
  if (key === markerKey) return;
  markerKey = key;
  markers.forEach((marker) => marker.remove());
  markers = [];

  for (const group of groups) {
    const [first] = group.stops;
    const anchor = document.createElement("div");
    anchor.className = "pin-anchor";
    if (group.stops.length === 1) {
      anchor.append(placePin(first));
    } else {
      const open = expandedGroup === group.id;
      const names = group.stops.map((stop) => stop.name).join(", ");
      const cluster = markerButton(`${group.stops.length} заведения: ${names}`, first.tier, group.stops.includes(selected));
      cluster.classList.add("pin-cluster");
      cluster.textContent = group.stops.length;
      cluster.dataset.group = group.id;
      cluster.setAttribute("aria-expanded", String(open));
      cluster.onclick = (event) => {
        event.stopPropagation();
        if (open) {
          closeGroup(true);
          return;
        }
        expandedGroup = group.id;
        showMarkers();
        mapNode.querySelector(`[data-group="${group.id}"]`)?.focus({ preventScroll: true });
      };
      anchor.append(cluster);
      if (open) {
        anchor.classList.add("pin-expanded");
        fanOut(anchor, group);
      }
    }
    markers.push(new maplibregl.Marker({ element: anchor }).setLngLat(first.coordinates).addTo(map));
  }
}

function initMap() {
  try {
    map = new maplibregl.Map({
      container: mapNode,
      ...defaultView,
      zoom: overviewZoom(),
      cooperativeGestures: true,
      dragRotate: false,
      maxPitch: 0,
      maxZoom: 16,
      style: basemapStyle(),
    });
  } catch {
    map = null;
    setMapStatus("Карта недоступна на этом устройстве. Точки, адреса и ссылки работают в списке.");
    projectionButtons.forEach((button) => { button.disabled = true; });
    byId("overview").disabled = true;
    return;
  }

  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  showBasemap();
  basemapSelect.onchange = () => {
    const choice = basemapSelect.value;
    switchBasemap(choice);
    try { localStorage.setItem(basemapPreference, choice); } catch { /* The current choice still works. */ }
  };
  map.on("error", (event) => {
    const status = event.error?.status;
    if (basemap === "yandex" && status === 429) {
      switchBasemap("osm", "Лимит тайлов Яндекса. Открыли OpenStreetMap.");
    } else if (basemap === "yandex" && [401, 403].includes(status)) {
      switchBasemap("osm", "Яндекс отклонил запрос. Открыли OpenStreetMap.");
    } else if (!fallbackNotice) {
      setMapStatus("Часть карты недоступна. Адреса и ссылки есть в списке.");
    }
  });
  map.on("style.load", () => {
    applyProjection();
    watchTileWait();
  });
  map.on("sourcedataloading", (event) => {
    if (event.sourceId === "streets") watchTileWait();
  });
  map.on("sourcedata", (event) => {
    if (event.sourceId === "streets" && event.isSourceLoaded) {
      stopTileWait();
      if (!fallbackNotice) setMapStatus("");
    }
  });
  map.on("movestart", (event) => {
    stopTileWait();
    if (event.originalEvent) closeGroup();
  });
  map.on("moveend", () => {
    showMarkers();
    watchTileWait();
  });
  map.on("projectiontransition", showMarkers);
  map.on("click", (event) => {
    if (!event.originalEvent.target.closest(".pin-anchor")) closeGroup();
  });
  mapNode.closest(".atlas-layout").addEventListener("keydown", (event) => {
    if (event.key === "Escape" && expandedGroup) {
      event.preventDefault();
      closeGroup(true);
    }
  });
  map.once("load", () => {
    showMarkers();
    if (pickedFromURL()) flyToStop(selected);
  });

  for (const button of projectionButtons) {
    button.onclick = () => {
      closeGroup();
      projection = button.dataset.projection;
      globeOverviewPending = projection === "globe" && map.getZoom() > 5;
      projectionButtons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      applyProjection();
    };
  }
  byId("overview").onclick = overview;
}

window.addEventListener("hashchange", () => {
  const desired = pickedFromURL();
  if (!desired) return;
  filter = "all";
  select(desired, { link: false });
  byId("atlas").scrollIntoView();
});

const quizzes = [
  ["Где подают венский яблочный штрудель в кафе «Моцарт»?", "Санкт-Петербург", ["Иркутск", "Красногорск"]],
  ["Где в кафе «Лилас» хвалят штрудель с пломбиром?", "Хабаровск", ["Санкт-Петербург", "Сочи"]],
  ["В каком городе в «Сибирочке» стоит искать вишнёвый штрудель?", "Кемерово", ["Хабаровск", "Иркутск"]],
  ["В каком городе в хинкальной «Миасин» подают штрудель с мороженым?", "Сочи", ["Кемерово", "Санкт-Петербург"]],
  ["В каком городе яблочный штрудель есть в меню стейк-хауса Asadorimio?", "Иркутск", ["Сочи", "Хабаровск"]],
];
let questionIndex = 0;
let score = 0;
const question = byId("question");
const feedback = byId("feedback");
const nextQuestion = byId("next-question");

function showQuestion(moveFocus = false) {
  feedback.textContent = "";
  nextQuestion.hidden = true;
  const current = quizzes[questionIndex];
  if (!current) {
    question.innerHTML = `<p class="eyebrow">Результат</p><h3 tabindex="-1">${score} из ${quizzes.length} городов</h3>`;
    nextQuestion.textContent = "Сыграть ещё";
    nextQuestion.hidden = false;
  } else {
    const [prompt, answer, wrong] = current;
    question.innerHTML = `<p class="eyebrow">Вопрос ${questionIndex + 1} из ${quizzes.length}</p><h3 tabindex="-1">${prompt}</h3><div class="options"></div>`;
    const options = [...wrong];
    options.splice(Math.floor(Math.random() * (options.length + 1)), 0, answer);
    for (const city of options) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "option";
      button.textContent = city;
      button.onclick = () => {
        if (city === answer) score++;
        for (const option of question.querySelectorAll(".option")) {
          option.disabled = true;
          if (option.textContent === answer) option.dataset.answer = "correct";
        }
        if (city !== answer) button.dataset.answer = "wrong";
        feedback.textContent = city === answer ? "Верно!" : "Ответ – " + answer + ".";
        nextQuestion.textContent = questionIndex === quizzes.length - 1 ? "Показать результат →" : "Следующий вопрос →";
        nextQuestion.hidden = false;
        nextQuestion.focus();
      };
      question.querySelector(".options").append(button);
    }
  }
  if (moveFocus) question.querySelector("h3").focus();
}

nextQuestion.onclick = () => {
  if (questionIndex === quizzes.length) {
    questionIndex = 0;
    score = 0;
  } else {
    questionIndex++;
  }
  showQuestion(true);
};

initMap();
render();
showQuestion();
if (pickedFromURL()) requestAnimationFrame(() => byId("atlas").scrollIntoView());

const inspectionCases = [
  {
    cafe: 'Кафе "Яблочная отмазка"',
    menu: "Яблочный пирог, чай с корицей и обещание, что штрудель скоро появится.",
    verdict: "close",
    ruling: "Закрыто до первой выпечки",
    note: "Обещание в меню есть. Штруделя в меню нет.",
  },
  {
    cafe: 'Кафе "Тонкое дело"',
    menu: "Венский яблочный штрудель со сливками. Только что из печи, осталось три порции.",
    verdict: "open",
    ruling: "Допущено к чаепитию",
    note: "Штрудель в наличии. Инспектор берёт контрольную порцию.",
  },
  {
    cafe: 'Кафе "Отложите кусочек"',
    menu: "Вишнёвый штрудель с мороженым. Официант сообщает: последнюю порцию съели пять минут назад.",
    verdict: "close",
    ruling: "Закрыто до следующей партии",
    note: "Пустая витрина. Последний кусочек проходит по делу как вещдок.",
  },
];

const verdictButtons = [...document.querySelectorAll("[data-verdict]")];
const inspectionChoices = byId("inspection-choices");
const inspectionTitle = byId("inspection-cafe");
const inspectionNext = byId("inspection-next");
const inspectionStamp = byId("inspection-stamp");
const inspectionFeedback = byId("inspection-feedback");
let caseIndex = 0;
let correctVerdicts = 0;

function showInspection(moveFocus = false) {
  const current = inspectionCases[caseIndex];
  byId("inspection-round").textContent = current ? `Проверка ${caseIndex + 1} из ${inspectionCases.length}` : "Итоги рейда";
  inspectionTitle.textContent = current ? current.cafe : `${correctVerdicts} из ${inspectionCases.length} по уставу`;
  byId("inspection-menu").textContent = current ? current.menu : "Протокол составлен. Водитель уникального джипа уехал на контрольное чаепитие.";
  inspectionStamp.hidden = true;
  inspectionStamp.textContent = "";
  inspectionFeedback.textContent = "";
  inspectionChoices.hidden = !current;
  inspectionNext.hidden = Boolean(current);
  inspectionNext.textContent = current ? "Следующее кафе →" : "Повторить рейд ↻";
  verdictButtons.forEach((button) => { button.disabled = false; });
  if (moveFocus) inspectionTitle.focus();
}

for (const button of verdictButtons) {
  button.onclick = () => {
    const current = inspectionCases[caseIndex];
    const correct = button.dataset.verdict === current.verdict;
    if (correct) correctVerdicts++;
    verdictButtons.forEach((choice) => { choice.disabled = true; });
    inspectionStamp.dataset.verdict = current.verdict;
    inspectionStamp.textContent = current.ruling;
    inspectionStamp.hidden = false;
    inspectionFeedback.textContent = (correct ? "По уставу! " : "Инспектор возражает. ") + current.note;
    inspectionNext.textContent = caseIndex === inspectionCases.length - 1 ? "Подвести итоги →" : "Следующее кафе →";
    inspectionNext.hidden = false;
    inspectionNext.focus();
  };
}

inspectionNext.onclick = () => {
  if (caseIndex === inspectionCases.length) {
    caseIndex = 0;
    correctVerdicts = 0;
  } else {
    caseIndex++;
  }
  showInspection(true);
};

showInspection();
