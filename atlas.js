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
    button.innerHTML = `<span class="stop-index" aria-hidden="true">${String(stop.number).padStart(2, "0")}</span>
      <span><strong>${stop.name}</strong><small>${stop.city}</small></span>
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
const defaultView = { center: [80, 57], zoom: 2.45, pitch: 0, bearing: 0 };
let map;
let markers = [];
let markerKey = "";

function setMapStatus(message) {
  mapStatus.textContent = message;
  mapStatus.hidden = !message;
}

function overview() {
  if (!map) return;
  const shown = visibleStops();
  if (shown.length && shown.every((stop) => stop.tier === "alt")) {
    map.easeTo({ center: [37.34, 55.77], zoom: 9, pitch: 0, bearing: 0, duration: reduceMotion.matches ? 0 : 650 });
    return;
  }
  map.easeTo({ ...defaultView, zoom: mapNode.clientWidth < 560 ? 1.65 : defaultView.zoom, duration: reduceMotion.matches ? 0 : 750 });
}

function flyToStop(stop) {
  if (!map) return;
  map.flyTo({ center: stop.coordinates, zoom: 12, pitch: 0, bearing: 0, duration: reduceMotion.matches ? 0 : 900 });
}

function showMarkers() {
  if (!map) return;
  const groups = new Map();
  const closeUp = map.getZoom() >= 10;
  for (const stop of visibleStops()) {
    const region = stop.tier === "alt" ? "МО" : stop.city;
    const key = closeUp ? stop.id : region;
    const group = groups.get(key) || [];
    group.push(stop);
    groups.set(key, group);
  }

  const key = JSON.stringify([[...groups.values()].map((group) => group.map((stop) => stop.id)), selected?.id]);
  if (key === markerKey) return;
  markerKey = key;
  markers.forEach((marker) => marker.remove());
  markers = [];

  for (const group of groups.values()) {
    const matching = group.find((stop) => stop === selected);
    const stop = matching || group[0];
    const button = document.createElement("button");
    button.className = "pin";
    button.type = "button";
    button.dataset.tier = stop.tier;
    button.textContent = group.length === 1 ? stop.number : group.length + "×";
    button.title = group.map((item) => item.name).join(", ");
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-current", String(Boolean(matching)));
    button.onclick = () => {
      if (group.length === 1) {
        select(stop, { fly: map.getZoom() < 10 });
        spot.querySelector("h3").setAttribute("tabindex", "-1");
        spot.querySelector("h3").focus({ preventScroll: true });
      } else {
        flyToStop(stop);
      }
    };
    markers.push(new maplibregl.Marker({ element: button }).setLngLat(stop.coordinates).addTo(map));
  }
}

function initMap() {
  try {
    map = new maplibregl.Map({
      container: mapNode,
      ...defaultView,
      zoom: mapNode.clientWidth < 560 ? 1.65 : defaultView.zoom,
      cooperativeGestures: true,
      dragRotate: false,
      maxPitch: 0,
      maxZoom: 16,
      style: {
        version: 8,
        projection: { type: "globe" },
        sources: {
          streets: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          },
        },
        layers: [
          { id: "paper", type: "background", paint: { "background-color": "#ddebe5" } },
          { id: "streets", type: "raster", source: "streets", paint: { "raster-saturation": -0.46 } },
        ],
      },
    });
  } catch {
    map = null;
    setMapStatus("Карта недоступна на этом устройстве. Точки, адреса и ссылки работают в списке.");
    projectionButtons.forEach((button) => { button.disabled = true; });
    byId("overview").disabled = true;
    return;
  }

  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  map.on("error", () => setMapStatus("Часть карты недоступна. Адреса и ссылки есть в списке."));
  map.on("sourcedata", (event) => {
    if (event.sourceId === "streets" && event.isSourceLoaded) setMapStatus("");
  });
  map.on("zoomend", showMarkers);
  map.once("load", () => {
    showMarkers();
    if (pickedFromURL()) flyToStop(selected);
  });

  for (const button of projectionButtons) {
    button.onclick = () => {
      if (!map.isStyleLoaded()) return;
      map.setProjection({ type: button.dataset.projection });
      projectionButtons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      if (map.getZoom() >= 10) overview();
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
