"use strict";

{
  const guide = document.getElementById("site-guide");
  const mascot = document.getElementById("jeep-guide");
  const replay = document.getElementById("guide-replay");
  const next = document.getElementById("guide-next");
  const title = document.getElementById("guide-title");
  const seenKey = "strudel-atlas:guide-v1";
  const steps = [
    ["#title", "Добро пожаловать!", "За рулём уникального джипа – ваш проводник по штрудельным местам."],
    ["#atlas-title", "Найдите кафе на карте", "Число на метке – сколько заведений рядом. Раскройте группу и выберите точку, чтобы приблизить адрес."],
    ["#spot", "Отметьте, что попробовали", "В карточке есть адрес и ссылки на карты. Отметка «Попробовано» остаётся в этом браузере."],
    ["#quiz-title", "Загляните к играм", "Угадайте город, проверьте кафе по уставу или прокатитесь на Wrangler за штруделями."],
  ];
  let step = 0;
  let highlighted;
  let starter;

  function showStep(scroll = true) {
    const [selector, heading, body] = steps[step];
    highlighted?.classList.remove("guide-highlight");
    highlighted = document.querySelector(selector);
    highlighted?.classList.add("guide-highlight");
    document.getElementById("guide-step").textContent = `Подсказка ${step + 1} из ${steps.length}`;
    title.textContent = heading;
    document.getElementById("guide-copy").textContent = body;
    next.textContent = step === steps.length - 1 ? "Поехали!" : "Дальше →";
    if (scroll) highlighted?.scrollIntoView({ block: "start" });
    title.focus({ preventScroll: true });
  }

  function startGuide(scroll) {
    starter = document.activeElement;
    mascot.hidden = true;
    mascot.open = false;
    guide.hidden = false;
    step = 0;
    showStep(scroll);
  }

  function finishGuide() {
    highlighted?.classList.remove("guide-highlight");
    guide.hidden = true;
    mascot.hidden = false;
    try {
      localStorage.setItem(seenKey, "1");
    } catch {
      // The tour can still be dismissed when browser storage is disabled.
    }
    const fallback = mascot.querySelector("summary");
    (starter && starter !== document.body ? starter : fallback).focus({ preventScroll: true });
  }

  replay.onclick = () => startGuide(true);
  next.onclick = () => {
    if (step === steps.length - 1) finishGuide();
    else {
      step++;
      showStep();
    }
  };
  document.getElementById("guide-skip").onclick = finishGuide;
  mascot.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      mascot.open = false;
      mascot.querySelector("summary").focus({ preventScroll: true });
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!guide.hidden) finishGuide();
    else if (mascot.open) {
      mascot.open = false;
      mascot.querySelector("summary").focus({ preventScroll: true });
    }
  });

  let seen = false;
  try {
    seen = localStorage.getItem(seenKey) === "1";
  } catch {
    // A first visit works without storage.
  }
  if (!seen && !location.hash) startGuide(false);
  else mascot.hidden = false;
}
