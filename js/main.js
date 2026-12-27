"use strict";

/** App entry point: loads the texts, wires the buttons and runs the animation loop. */
(async function main() {
  const $ = (id) => document.getElementById(id);
  const canvas = $("scene");

  $("startButton").textContent = CONFIG.startButton;
  $("quote").textContent = CONFIG.quote;
  $("dedication").textContent = CONFIG.dedication;

  // Wait briefly for the web font, so the sentences are drawn with it.
  await Promise.race([
    document.fonts.load("600 42px 'Cormorant Garamond'"),
    new Promise((resolve) => setTimeout(resolve, 1800)),
  ]).catch(() => {});

  const renderer = new RoseRenderer(canvas, LANGUAGES.map(([, sentence]) => sentence));
  const soundtrack = new Soundtrack(CONFIG.music);

  const state = { t: 0, clock: 0, last: null, started: false, paused: false, muted: false, slowFrames: 0 };

  function start() {
    soundtrack.unlock();
    Object.assign(state, { t: 0, started: true, paused: false });
    soundtrack.restart();
    $("start").hidden = true;
    $("start").style.display = "none";
    $("controls").hidden = false;
  }

  $("startButton").addEventListener("click", start);
  $("replay").addEventListener("click", start);
  $("mute").addEventListener("click", () => {
    state.muted = !state.muted;
    soundtrack.setMuted(state.muted);
    $("mute").textContent = state.muted ? "🔇" : "🔊";
  });
  canvas.addEventListener("click", () => { // tap to pause / resume
    if (!state.started) return;
    state.paused = !state.paused;
    soundtrack.setPaused(state.paused);
  });

  // For editing: index.html#t-14 freezes the film at second 14.
  const preview = /^#t-(\d+)$/.exec(location.hash);
  if (preview) {
    Object.assign(state, { t: Number(preview[1]), clock: Number(preview[1]), started: true, paused: true });
    $("start").style.display = "none";
  }

  function frame(now) {
    const dt = state.last === null ? 0 : Math.min((now - state.last) / 1000, 0.05);
    state.last = now;

    if (state.started && !state.paused) {
      state.t += dt;
      state.clock += dt;
      if (state.t >= DURATION) {
        state.t = 0;
        soundtrack.rewind();
      }
      state.slowFrames = dt > 0.032 ? state.slowFrames + 1 : Math.max(0, state.slowFrames - 1);
      if (state.slowFrames > 40) {
        renderer.reduceQuality();
        state.slowFrames = 0;
      }
      soundtrack.update(state.t);
    }

    renderer.render(state.t, state.clock);
    $("message").classList.toggle("visible", state.t > 26.5 && state.t < DURATION - 1.4);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})().catch((error) => {
  console.error(error);
  const box = document.getElementById("error");
  box.textContent = "حصل خطأ: " + error.message;
  box.hidden = false;
  document.getElementById("start").style.display = "none";
});
