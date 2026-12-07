"use strict";

{
  const runner = document.getElementById("runner");
  const standalone = runner.hasAttribute("data-standalone");
  const heading = standalone ? "h1" : "h2";
  runner.innerHTML = `
      <div class="section-heading">
        <${heading} id="runner-title">Рейд за штруделями</${heading}>
        <p id="runner-score" class="progress">Штруделей: 0</p>
      </div>
      <p id="runner-help">Wrangler едет за десертом. Прыгай через лужи и забирай штрудели над ними. Пробел, ↑ или тап по трассе.</p>
      <div class="runner-stage">
        <canvas id="runner-track" width="720" height="245" tabindex="0" aria-label="Трасса джипа" aria-describedby="runner-help"></canvas>
        <p id="runner-reaction" class="runner-reaction" aria-hidden="true">Когда обэд?</p>
        <span id="runner-render-state" class="runner-render-state" role="status" hidden></span>
      </div>
      <div class="runner-controls">
        <button id="runner-action" class="primary" type="button">Поехали!</button>
        <button id="runner-pause" class="tool" type="button" hidden>Пауза</button>
        <button id="runner-sound" class="tool" type="button" aria-pressed="false" hidden>Бипы</button>
        ${standalone ? "" : '<a class="runner-permalink" href="./game.html">Открыть игру отдельно ↗</a>'}
        <p id="runner-status" role="status"></p>
      </div>
  `;
  let canvas = document.getElementById("runner-track");
  const ctx = canvas.getContext("2d");
  const action = document.getElementById("runner-action");
  const pause = document.getElementById("runner-pause");
  const status = document.getElementById("runner-status");
  const score = document.getElementById("runner-score");
  const reaction = document.getElementById("runner-reaction");
  const renderState = document.getElementById("runner-render-state");
  const sound = document.getElementById("runner-sound");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const jeep = new Image();
  const ground = 190;
  const jeepX = 94;
  const width = canvas.width;
  const height = canvas.height;
  const bestKey = "strudel-atlas:runner-best";
  const departures = [
    "Обед в двенадцать. Кто не успевает, может поехать поездом.",
    "Можно в Кондуки. Давно уже ору про них.",
    "В Казань надо дней пять. Два из них дорога.",
    "Я повезу хоть в Крым. За руль никого не пущу.",
  ];

  let state = "ready";
  let departure = 0;
  let best = 0;
  let collected = 0;
  let jumpHeight = 0;
  let velocity = 0;
  let puddleX = width - 95;
  let pastryTaken = false;
  let travel = 0;
  let scene;
  let audio;
  let soundOn = false;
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
      scene.draw({ jeepX, obstacleX: puddleX, jumpHeight, velocity, travel, pastryTaken, mood, pickupTravel });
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

  function honk(notes) {
    if (!soundOn || audio?.state !== "running") return;
    notes.forEach((frequency, index) => {
      const start = audio.currentTime + index * .085;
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

  function speak(line, notes) {
    reaction.textContent = line;
    reactionAnimation?.cancel();
    if (!reducedMotion.matches) {
      reactionAnimation = reaction.animate([
        { transform: "scale(.84) rotate(-5deg)" },
        { transform: "scale(1.09) rotate(2deg)", offset: .62 },
        { transform: "scale(1) rotate(0)" },
      ], { duration: 235, easing: "ease-out" });
    }
    honk(notes);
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
    speak("Вы должны мне за химчистку.", [246, 147]);
    action.textContent = "Ещё рейд";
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
      const cheers = ["В машине есть нельзя.", "Вы ещё потолок умудрились испачкать.", "Я взял на двоих. Оба мне."];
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
    lastTime = undefined;
    action.textContent = "Прыгнуть";
    pause.hidden = false;
    status.textContent = "";
    frameId = requestAnimationFrame(drawFrame);
  }

  function activate() {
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
    action.textContent = "Продолжить";
    status.textContent = "Пауза.";
    pause.hidden = true;
  }

  if (ctx) {
    jeep.onload = paint;
    jeep.src = "./assets/wrangler.webp";
    runner.addEventListener("click", (event) => {
      if (event.target === canvas) activate();
    });
    runner.addEventListener("keydown", (event) => {
      if (event.key === "ArrowUp" || (event.code === "Space" && event.target === canvas)) {
        event.preventDefault();
        if (!event.repeat) activate();
      }
    });
    action.onclick = activate;
    if (globalThis.AudioContext) {
      sound.hidden = false;
      sound.onclick = async () => {
        if (soundOn) {
          soundOn = false;
          sound.setAttribute("aria-pressed", "false");
          return;
        }
        try {
          audio ??= new AudioContext();
          await audio.resume();
          soundOn = audio.state === "running";
          sound.setAttribute("aria-pressed", String(soundOn));
          if (soundOn) speak("Задолбали со своими КиШ, ДДТ и Сабатоном.", [330, 440]);
        } catch {
          status.textContent = "Бипы недоступны на этом устройстве.";
        }
      };
    }
    pause.onclick = () => {
      pauseRun();
      action.focus();
    };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pauseRun();
    });
    new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) pauseRun();
    }).observe(runner);
    const sceneLoader = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      sceneLoader.disconnect();
      renderState.textContent = "Загружается 3D…";
      renderState.hidden = false;
      try {
        const { createRunnerScene } = await import("./runner-scene.js");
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
        renderState.hidden = true;
        if (focused) canvas.focus({ preventScroll: true });
      } catch {
        renderState.textContent = "Режим 2D · 3D недоступно";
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
