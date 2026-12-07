"use strict";

{
  const runner = document.getElementById("runner");
  const standalone = runner.hasAttribute("data-standalone");
  const heading = standalone ? "h1" : "h2";
  const icons = {
    play: '<path d="m8 5 12 7-12 7z"/>',
    jump: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
    pause: '<path d="M9 5v14m6-14v14"/>',
    replay: '<path d="M5 11a7 7 0 1 1 2 6m-2-6V6m0 5h5"/>',
    sound: '<path d="M4 10v4h4l4 4V6l-4 4zm12-1.5a5 5 0 0 1 0 7m2.5-9a8 8 0 0 1 0 11"/>',
    mute: '<path d="M4 10v4h4l4 4V6l-4 4zm12 0 4 4m0-4-4 4"/>',
    horn: '<path d="M4 13v-2l10-4v10zm3 1 1 4h3m6-9 3-2m-3 5h4m-4 3 3 2"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  runner.innerHTML = `
      <div class="section-heading">
        <${heading} id="runner-title">Рейд за штруделями</${heading}>
        <p id="runner-score" class="progress">Штруделей: 0</p>
      </div>
      <p id="runner-help">Перепрыгивай лужи и забирай штрудели. <kbd>Пробел</kbd>, <kbd>↑</kbd> или нажатие в любом месте трассы.</p>
      <div class="runner-stage runner-stage--intro">
        <canvas id="runner-track" width="720" height="245" tabindex="0" aria-label="Трасса джипа" aria-describedby="runner-help"></canvas>
        <img id="runner-intro" src="./assets/runner-intro.webp" width="1100" height="871" loading="${standalone ? "eager" : "lazy"}" alt="">
        <p id="runner-reaction" class="runner-reaction" aria-hidden="true">Когда обэд?</p>
        <span id="runner-render-state" class="runner-render-state" role="status" hidden></span>
      </div>
      <div class="runner-controls">
        <button id="runner-action" class="runner-control primary" type="button">${icon("play")}<span>Поехали!</span></button>
        <button id="runner-pause" class="runner-control tool" type="button" hidden>${icon("pause")}<span>Пауза</span></button>
        <button id="runner-sound" class="runner-control tool" type="button" aria-pressed="false" hidden>${icon("mute")}<span>Звук</span></button>
        <button id="runner-horn" class="runner-control tool" type="button" hidden>${icon("horn")}<span>Посигналить</span></button>
        ${standalone ? "" : '<a class="runner-permalink" href="./game.html">Открыть игру отдельно ↗</a>'}
        <p id="runner-status" role="status"></p>
      </div>
  `;
  let canvas = document.getElementById("runner-track");
  const ctx = canvas.getContext("2d");
  const action = document.getElementById("runner-action");
  const stage = runner.querySelector(".runner-stage");
  const intro = document.getElementById("runner-intro");
  const pause = document.getElementById("runner-pause");
  const status = document.getElementById("runner-status");
  const score = document.getElementById("runner-score");
  const reaction = document.getElementById("runner-reaction");
  const renderState = document.getElementById("runner-render-state");
  const sound = document.getElementById("runner-sound");
  const horn = document.getElementById("runner-horn");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const jeep = new Image();
  const ground = 190;
  const jeepX = 94;
  const width = canvas.width;
  const height = canvas.height;
  const bestKey = "strudel-atlas:runner-best";
  const departures = [
    "Обед в двенадцать. Кто не успевает, может поехать поездом.",
    "Можно в Кондуки. Давно про них говорю.",
    "В Казань надо дней пять. Два из них дорога.",
    "Я повезу хоть в Крым. За руль никого не пущу.",
    "Если застрянем, достану лебёдку.",
    "В Серебряный бор можно. Только на пару часов.",
    "В Ростове можно переночевать. Хостел нашёл, 450 рублей.",
  ];
  const stuckLines = [
    "Вы должны мне за химчистку.",
    "Так. Достаю лебёдку.",
    "Я просил без резких движений.",
  ];
  const hornLines = [
    "Сигнал работает. Проверили.",
    "Одного раза было достаточно.",
    "Ты офигел? Выруби своё говно.",
  ];

  let state = "ready";
  let loadingScene = Boolean(ctx);
  let startQueued = false;
  let departure = 0;
  let best = 0;
  let collected = 0;
  let jumpHeight = 0;
  let velocity = 0;
  let puddleX = width - 95;
  let pastryTaken = false;
  let travel = 0;
  let scene;
  let runnerVisible = false;
  let idleBlink = false;
  let blinkTimer;
  let audio;
  let soundOn = false;
  let hornCount = 0;
  let nextManualHonk = 0;
  let pickupTravel = -Infinity;
  let reactionAnimation;
  let frameId;
  let lastTime;

  try {
    best = Number(localStorage.getItem(bestKey)) || 0;
  } catch {
    // The current run does not depend on storage.
  }

  function box(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function paint() {
    if (scene) {
      const mood = state === "finished" ? "soggy" : travel - pickupTravel < 170 ? "snack" : "ready";
      scene.draw({ jeepX, obstacleX: puddleX, jumpHeight, velocity, travel, pastryTaken, mood, pickupTravel, idleBlink });
      return;
    }
    box("#ece2c7", 0, 0, width, height);
    ctx.fillStyle = "#d1a35c";
    ctx.beginPath();
    ctx.arc(592, 56, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#a0a388";
    ctx.beginPath();
    ctx.moveTo(0, ground);
    ctx.lineTo(0, 134);
    ctx.bezierCurveTo(100, 46, 175, 163, 280, 132);
    ctx.bezierCurveTo(404, 66, 500, 94, 720, 155);
    ctx.lineTo(720, ground);
    ctx.fill();
    box("#6c5a48", 0, ground, width, height - ground);
    box("#b39968", 0, ground, width, 3);

    ctx.fillStyle = "#354d50";
    ctx.beginPath();
    ctx.ellipse(puddleX + 24, ground + 8, 29, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    box("#a9c7bc", puddleX + 8, ground + 7, 27, 2);

    if (!pastryTaken) {
      box("#b06b2d", puddleX + 11, ground - 95, 29, 19);
      box("#e7ad63", puddleX + 11, ground - 96, 29, 5);
      box("#fff5db", puddleX + 15, ground - 97, 7, 2);
      box("#fff5db", puddleX + 27, ground - 97, 8, 2);
      box("#f2c27d", puddleX + 15, ground - 85, 21, 2);
    }

    if (jeep.complete && jeep.naturalWidth) {
      const spriteWidth = 111;
      const spriteHeight = spriteWidth * jeep.naturalHeight / jeep.naturalWidth;
      ctx.drawImage(jeep, jeepX - 56, ground - spriteHeight - jumpHeight, spriteWidth, spriteHeight);
    } else {
      box("#39473f", jeepX - 48, ground - 32 - jumpHeight, 92, 26);
      box("#536158", jeepX - 39, ground - 44 - jumpHeight, 51, 15);
      box("#242923", jeepX - 34, ground - 12 - jumpHeight, 14, 12);
      box("#242923", jeepX + 20, ground - 12 - jumpHeight, 14, 12);
    }
  }

  function updateScore() {
    score.textContent = `Штруделей: ${collected}${best ? " · рекорд: " + best : ""}`;
  }

  async function wakeAudio() {
    audio ??= new AudioContext();
    if (audio.state !== "running") await audio.resume();
    return audio.state === "running";
  }

  function honk(notes, startsAt = audio?.currentTime) {
    if (audio?.state !== "running") return;
    notes.forEach((frequency, index) => {
      const start = startsAt + index * .085;
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * .8, start + .09);
      envelope.gain.setValueAtTime(.001, start);
      envelope.gain.exponentialRampToValueAtTime(.061, start + .014);
      envelope.gain.exponentialRampToValueAtTime(.001, start + .12);
      oscillator.connect(envelope).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + .13);
    });
  }

  function speak(line, notes = []) {
    reaction.textContent = line;
    reactionAnimation?.cancel();
    if (!reducedMotion.matches) {
      reactionAnimation = reaction.animate([
        { transform: "scale(.84) rotate(-5deg)" },
        { transform: "scale(1.09) rotate(2deg)", offset: .62 },
        { transform: "scale(1) rotate(0)" },
      ], { duration: 235, easing: "ease-out" });
    }
    if (soundOn && notes.length) honk(notes);
  }

  function setAction(label, name) {
    action.innerHTML = `${icon(name)}<span>${label}</span>`;
  }

  function endRun() {
    state = "finished";
    pause.hidden = true;
    if (collected > best) {
      best = collected;
      try {
        localStorage.setItem(bestKey, String(best));
      } catch {
        // The record is still available in this tab.
      }
    }
    updateScore();
    status.textContent = collected ? `Увязли, но штрудели спасены: ${collected}.` : "Увязли! И ни одного штруделя. Закрыть лужу!";
    speak(stuckLines[(departure - 1) % stuckLines.length], [246, 147]);
    setAction("Ещё рейд", "replay");
  }

  function drawFrame(now) {
    if (state !== "playing") return;
    const dt = lastTime === undefined ? 0 : Math.min((now - lastTime) / 1000, 0.035);
    lastTime = now;
    const speed = 305 + Math.min(collected * 17, 200);
    const previousX = puddleX;
    travel += speed * dt;
    puddleX -= speed * dt;
    if (dt > 0) {
      jumpHeight = Math.max(0, jumpHeight + velocity * dt);
      velocity = jumpHeight > 0 ? velocity - 1350 * dt : 0;
    }

    const crossedPuddle = previousX + 24 >= jeepX && puddleX + 24 < jeepX;
    if (crossedPuddle && jumpHeight < 34) {
      endRun();
      paint();
      return;
    }
    if (crossedPuddle) {
      pastryTaken = true;
      pickupTravel = travel;
      collected++;
      updateScore();
      const cheers = ["В машине есть нельзя.", "Вы ещё потолок умудрились испачкать.", "Я взял на двоих. Оба мне.", "Один на обэд, второй на всякий случай."];
      speak(cheers[(collected - 1) % cheers.length], [392, 523, 659]);
    }
    if (puddleX < -55) {
      puddleX = width + 15;
      pastryTaken = false;
    }
    paint();
    frameId = requestAnimationFrame(drawFrame);
  }

  function resume() {
    state = "playing";
    scheduleIdleBlink();
    lastTime = undefined;
    setAction("Прыгнуть", "jump");
    pause.hidden = false;
    status.textContent = "";
    frameId = requestAnimationFrame(drawFrame);
  }

  function activate() {
    if (loadingScene) {
      startQueued = true;
      setAction("Загружаем трассу…", "play");
      return;
    }
    if (state === "playing") {
      if (jumpHeight === 0 && velocity === 0) {
        velocity = 505;
        speak("Без резких движений.", [349, 440]);
      }
      return;
    }
    if (state !== "paused") {
      collected = 0;
      jumpHeight = 0;
      velocity = 0;
      puddleX = width - 95;
      pastryTaken = false;
      travel = 0;
      pickupTravel = -Infinity;
      hornCount = 0;
      horn.setAttribute("aria-disabled", "false");
      updateScore();
      speak(departures[departure % departures.length], [262, 330, 392]);
      departure++;
    }
    resume();
  }

  function pauseRun() {
    if (state !== "playing") return;
    state = "paused";
    cancelAnimationFrame(frameId);
    setAction("Продолжить", "play");
    status.textContent = "Пауза.";
    pause.hidden = true;
  }

  function finishIntro(threeDimensional) {
    loadingScene = false;
    intro.hidden = true;
    stage.classList.remove("runner-stage--intro");
    renderState.hidden = threeDimensional;
    if (!threeDimensional) renderState.textContent = "Режим 2D · 3D недоступно";
    if (startQueued) {
      startQueued = false;
      const bounds = stage.getBoundingClientRect();
      if (!document.hidden && bounds.bottom > 0 && bounds.top < innerHeight) activate();
      else setAction("Поехали!", "play");
    }
    scheduleIdleBlink();
  }

  function scheduleIdleBlink() {
    clearTimeout(blinkTimer);
    if (idleBlink) {
      idleBlink = false;
      if (runnerVisible && !document.hidden) paint();
    }
    if (!scene || state !== "ready" || !runnerVisible || document.hidden || reducedMotion.matches) return;
    blinkTimer = setTimeout(() => {
      idleBlink = true;
      paint();
      blinkTimer = setTimeout(scheduleIdleBlink, 140);
    }, 3500);
  }

  if (ctx) {
    jeep.onload = paint;
    jeep.src = "./assets/wrangler.webp";
    stage.addEventListener("click", () => {
      canvas.focus({ preventScroll: true });
      activate();
    });
    document.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "ArrowUp" && event.key !== " ") return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const focusedGame = target === canvas || target === action;
      const track = stage.getBoundingClientRect();
      const onScreen = track.bottom > 0 && track.top < innerHeight;
      if (!focusedGame && (!onScreen || (!standalone && state !== "playing"))) return;
      if (!focusedGame && target.closest("a, button, input, select, textarea, summary, dialog, [contenteditable]")) return;
      event.preventDefault();
      if (!event.repeat) activate();
    });
    action.onclick = activate;
    if (globalThis.AudioContext) {
      sound.hidden = false;
      horn.hidden = false;
      sound.onclick = async () => {
        try {
          soundOn = !soundOn && await wakeAudio();
          sound.setAttribute("aria-pressed", String(soundOn));
          sound.innerHTML = `${icon(soundOn ? "sound" : "mute")}<span>Звук</span>`;
          if (soundOn) speak("Задолбали со своими КиШ, ДДТ и Сабатоном.", [330, 440]);
        } catch {
          status.textContent = "Звук недоступен на этом устройстве.";
        }
      };
      horn.onclick = async () => {
        if (hornCount >= hornLines.length) return;
        const line = hornLines[hornCount++];
        speak(line);
        if (hornCount === hornLines.length) {
          horn.setAttribute("aria-disabled", "true");
          status.textContent = "Сигнал заблокирован до нового заезда.";
        }
        try {
          if (await wakeAudio()) {
            const start = Math.max(audio.currentTime, nextManualHonk);
            honk([294], start);
            nextManualHonk = start + .15;
          }
        } catch {
          status.textContent = "Сигнал недоступен на этом устройстве.";
        }
      };
    }
    pause.onclick = () => {
      pauseRun();
      action.focus();
    };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pauseRun();
      scheduleIdleBlink();
    });
    new IntersectionObserver(([entry]) => {
      runnerVisible = entry.isIntersecting;
      if (!entry.isIntersecting) pauseRun();
      scheduleIdleBlink();
    }).observe(runner);
    const sceneLoader = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      sceneLoader.disconnect();
      renderState.textContent = "Загружается 3D…";
      renderState.hidden = false;
      const timeout = setTimeout(() => finishIntro(false), 6500);
      try {
        const { createRunnerScene } = await import("./runner-scene.js");
        if (!loadingScene) return;
        const nextCanvas = canvas.cloneNode(false);
        const nextScene = createRunnerScene(nextCanvas, paint);
        const focused = document.activeElement === canvas;
        canvas.replaceWith(nextCanvas);
        canvas = nextCanvas;
        scene = nextScene;
        canvas.dataset.renderMode = "3d";
        const fit = () => {
          scene.resize();
          paint();
        };
        new ResizeObserver(fit).observe(canvas);
        fit();
        finishIntro(true);
        if (focused) canvas.focus({ preventScroll: true });
      } catch {
        if (loadingScene) finishIntro(false);
      } finally {
        clearTimeout(timeout);
      }
    }, { rootMargin: "200px" });
    sceneLoader.observe(canvas);
    paint();
    updateScore();
  } else {
    action.disabled = true;
    status.textContent = "Трасса недоступна на этом устройстве.";
  }
}
