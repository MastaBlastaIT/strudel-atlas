"use strict";

{
  const guide = document.getElementById("site-guide");
  const card = document.getElementById("guide-card");
  const spotlight = document.getElementById("guide-spotlight");
  const mascot = document.getElementById("jeep-guide");
  const nudge = document.getElementById("jeep-nudge");
  const replay = document.getElementById("guide-replay");
  const next = document.getElementById("guide-next");
  const title = document.getElementById("guide-title");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const seenKey = "strudel-atlas:guide-v2";
  const nudgeKey = "strudel-atlas:jeep-nudge";
  const steps = [
    [".hero .actions", "Начните с карты", "Откройте весь атлас или доверьте выбор случаю – джип за вас найдёт следующую остановку."],
    [".map-panel", "Выберите штрудель", "Число на метке – группа заведений. Нажмите на неё, затем на выбранную точку. В карточке можно отметить, что уже попробовали."],
    [".quiz-intro", "Загляните к играм", "Угадайте город, проверьте кафе по уставу или прокатитесь на Wrangler за штруделями."],
  ];
  let step = 0;
  let target;
  let starter;
  let cardMotion;
  let layoutFrame;
  let nudgeTimer;
  let nudgeHideTimer;
  let nudged = false;

  function readLocal(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function writeLocal(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Still usable in this tab. */ }
  }

  function layout() {
    layoutFrame = undefined;
    if (!guide.open || !target) return;
    const rect = target.getBoundingClientRect();
    const width = guide.clientWidth;
    const height = guide.clientHeight;
    const edge = 12;
    const gap = 14;
    const cardWidth = card.offsetWidth;
    const cardHeight = card.offsetHeight;
    const left = Math.max(4, rect.left - 5);
    const right = Math.min(width - 4, rect.right + 5);
    const top = Math.max(4, rect.top - 5);
    const sideRoom = width - right >= cardWidth + gap + edge || left >= cardWidth + gap + edge;
    const fitsBelow = height - top >= (rect.height + 10) + cardHeight + gap + edge;
    const fitsAbove = top >= cardHeight + gap + edge;
    const bottomLimit = !sideRoom && !fitsBelow && !fitsAbove ? height - cardHeight - gap - edge : height - 4;
    const bottom = Math.min(bottomLimit, rect.bottom + 5);
    const onScreen = right > left && bottom > top;
    spotlight.classList.toggle("guide-offscreen", !onScreen);
    if (onScreen) {
      Object.assign(spotlight.style, {
        left: `${left}px`, top: `${top}px`,
        width: `${right - left}px`, height: `${bottom - top}px`,
      });
    }

    let x = Math.max(edge, Math.min(rect.left, width - cardWidth - edge));
    let y = height - cardHeight - edge;
    if (onScreen && width - right >= cardWidth + gap + edge) {
      x = right + gap;
      y = Math.max(edge, Math.min(top, height - cardHeight - edge));
    } else if (onScreen && left >= cardWidth + gap + edge) {
      x = left - cardWidth - gap;
      y = Math.max(edge, Math.min(top, height - cardHeight - edge));
    } else if (onScreen && height - bottom >= cardHeight + gap + edge) {
      y = bottom + gap;
    } else if (onScreen && top >= cardHeight + gap + edge) {
      y = top - cardHeight - gap;
    }
    card.style.left = `${x}px`;
    card.style.top = `${Math.max(edge, y)}px`;
  }

  function scheduleLayout() {
    if (guide.open && layoutFrame === undefined) layoutFrame = requestAnimationFrame(layout);
  }

  function showStep() {
    const [selector, heading, body] = steps[step];
    target = document.querySelector(selector);
    document.getElementById("guide-step").textContent = `${step + 1} из ${steps.length}`;
    title.textContent = heading;
    document.getElementById("guide-copy").textContent = body;
    next.textContent = step === steps.length - 1 ? "Готово" : "Дальше →";

    // On compact viewports, reserve space beneath the target for the card.
    const rect = target.getBoundingClientRect();
    const sideBySide = innerWidth - rect.right > card.offsetWidth + 26 || rect.left > card.offsetWidth + 26;
    const remaining = innerHeight - (sideBySide ? 24 : card.offsetHeight + 40);
    const desiredTop = Math.max(16, (remaining - rect.height) / 2);
    window.scrollBy({ top: rect.top - desiredTop, behavior: reducedMotion.matches ? "instant" : "smooth" });
    layout();
    title.focus({ preventScroll: true });
    cardMotion?.cancel();
    if (!reducedMotion.matches) {
      cardMotion = card.animate([{ opacity: 0.25, translate: "0 9px" }, { opacity: 1, translate: "0 0" }], {
        duration: 230, easing: "cubic-bezier(.22, 1, .36, 1)",
      });
    }
  }

  function hideNudge() {
    clearTimeout(nudgeHideTimer);
    nudge.hidden = true;
  }

  function scheduleNudge() {
    clearTimeout(nudgeTimer);
    if (nudged || Date.now() - Number(readLocal(nudgeKey)) < 86400000) return;
    nudgeTimer = setTimeout(() => {
      const gamesTop = document.getElementById("quiz").getBoundingClientRect().top;
      if (guide.open || mascot.open || document.hidden || gamesTop < innerHeight) return;
      nudged = true;
      writeLocal(nudgeKey, String(Date.now()));
      nudge.hidden = false;
      nudgeHideTimer = setTimeout(hideNudge, 8500);
    }, 14000);
  }

  function startGuide() {
    starter = document.activeElement;
    hideNudge();
    clearTimeout(nudgeTimer);
    mascot.hidden = true;
    mascot.open = false;
    step = 0;
    guide.showModal();
    showStep();
  }

  function finishGuide() {
    writeLocal(seenKey, "1");
    guide.close();
    mascot.hidden = false;
    const fallback = mascot.querySelector("summary");
    (starter && starter !== document.body ? starter : fallback).focus({ preventScroll: true });
    scheduleNudge();
  }

  replay.onclick = startGuide;
  next.onclick = () => {
    if (step === steps.length - 1) finishGuide();
    else {
      step++;
      showStep();
    }
  };
  document.getElementById("guide-skip").onclick = finishGuide;
  guide.addEventListener("cancel", (event) => {
    event.preventDefault();
    finishGuide();
  });
  mascot.addEventListener("click", (event) => {
    hideNudge();
    if (event.target.closest("a")) {
      mascot.open = false;
      mascot.querySelector("summary").focus({ preventScroll: true });
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && mascot.open) {
      mascot.open = false;
      mascot.querySelector("summary").focus({ preventScroll: true });
    }
  });
  window.addEventListener("resize", scheduleLayout, { passive: true });
  window.addEventListener("scroll", () => {
    scheduleLayout();
    if (!nudge.hidden && document.getElementById("quiz").getBoundingClientRect().top < innerHeight) hideNudge();
  }, { passive: true });

  if (!readLocal(seenKey) && !location.hash) startGuide();
  else {
    mascot.hidden = false;
    scheduleNudge();
  }
}
