"use strict";

/** Background music: your own song (CONFIG.music) or a soft melody played by code. */

const BAR = 10 / 3; // 12 bars = 40 seconds, the length of the film

const CHORDS = [
  [50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61],
  [50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61],
  [43, 50, 55, 59], [45, 52, 57, 61], [50, 57, 62, 66], [50, 57, 62, 66],
];

// Per bar: [beat, MIDI note]
const MELODY = [
  [], [],
  [[0, 78], [2, 74], [3, 76]], [[0, 73], [2, 76]],
  [[0, 78], [1, 81], [2, 86], [3.5, 85]], [[0, 83], [2, 78]],
  [[0, 79], [1, 83], [2, 81], [3, 79]], [[0, 76], [2, 73], [3, 76]],
  [[0, 79], [2, 83]], [[0, 81], [1, 79], [2, 78], [3, 76]],
  [[0, 78], [1, 74], [2, 81]], [[0, 86]],
];

const INSTRUMENTS = {
  bell: { wave: "sine", attack: 0.008, partials: [[1, 0.16], [2, 0.045], [3, 0.018]] },
  harp: { wave: "sine", attack: 0.008, partials: [[1, 0.055], [2, 0.012]] },
  pad: { wave: "triangle", attack: 0.9, partials: [[1, 0.028], [1.003, 0.022]] },
};

function composeScore() {
  const score = []; // { time, instrument, note, length }
  CHORDS.forEach((chord, bar) => {
    const start = bar * BAR;
    chord.slice(0, 3).forEach((note) => score.push({ time: start, instrument: "pad", note, length: BAR * 1.15 }));
    if (bar < 11) {
      [0, 1, 2, 3, 2, 1, 2, 1].forEach((step, i) =>
        score.push({ time: start + (i * BAR) / 8, instrument: "harp", note: chord[step] + 12, length: 1.6 }));
    }
    MELODY[bar].forEach(([beat, note]) =>
      score.push({ time: start + (beat * BAR) / 4, instrument: "bell", note, length: bar === 11 ? 4 : 2.2 }));
  });
  return score.sort((a, b) => a.time - b.time);
}

class Soundtrack {
  constructor(songUrl) {
    this.score = composeScore();
    this.next = 0;
    this.muted = false;
    this.context = null;
    this.bus = null;
    this.song = null;
    if (songUrl) {
      this.song = new Audio(songUrl);
      this.song.loop = true;
    }
  }

  /** Must be called from a click: browsers only allow sound after one. */
  unlock() {
    if (this.context) return;
    try {
      if (navigator.audioSession) navigator.audioSession.type = "playback"; // iPhone silent switch
    } catch {
      // Not supported: sound follows the device settings.
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) this.context = new AudioContext();
  }

  restart() {
    this.context?.resume();
    if (this.song) {
      this.song.currentTime = 0;
      this.song.play().catch((error) => {
        console.warn("Could not play the song, using the built-in melody:", error.message);
        this.song = null;
        this.restart();
      });
      return;
    }
    this.rewind();
  }

  /** Starts the built-in melody again from the beginning. */
  rewind() {
    if (this.song || !this.context) return;
    this.bus?.dispose();
    this.bus = this.createBus();
    this.next = 0;
  }

  /** Schedules the notes that are due around film time t. Call once per frame. */
  update(t) {
    if (this.song || !this.bus) return;
    while (this.next < this.score.length && this.score[this.next].time < t + 0.25) {
      const event = this.score[this.next++];
      if (event.time > t - 0.3) this.playNote(event, this.context.currentTime + Math.max(0, event.time - t) + 0.02);
    }
  }

  setPaused(paused) {
    if (this.song) paused ? this.song.pause() : this.song.play().catch(() => {});
    else if (this.context) paused ? this.context.suspend() : this.context.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.song) this.song.muted = muted;
    this.bus?.input.gain.setTargetAtTime(muted ? 0 : 0.9, this.context.currentTime, 0.05);
  }

  /** Output chain with a gentle echo. */
  createBus() {
    const ctx = this.context;
    const input = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    const delay = ctx.createDelay(1);
    const feedback = ctx.createGain();
    const wet = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    input.gain.value = this.muted ? 0 : 0.9;
    delay.delayTime.value = 0.31;
    feedback.gain.value = 0.34;
    wet.gain.value = 0.3;
    filter.type = "lowpass";
    filter.frequency.value = 2600;

    input.connect(compressor);
    input.connect(delay);
    delay.connect(filter);
    filter.connect(feedback);
    feedback.connect(delay);
    filter.connect(wet);
    wet.connect(compressor);
    compressor.connect(ctx.destination);

    const dispose = () => {
      input.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      setTimeout(() => compressor.disconnect(), 400);
    };
    return { input, dispose };
  }

  playNote({ instrument, note, length }, when) {
    const ctx = this.context;
    const { wave, attack, partials } = INSTRUMENTS[instrument];
    const frequency = 440 * Math.pow(2, (note - 69) / 12);

    const envelope = ctx.createGain();
    envelope.connect(this.bus.input);
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime(1, when + attack);
    envelope.gain.exponentialRampToValueAtTime(0.001, when + Math.max(length, attack + 0.2));

    for (const [multiple, amplitude] of partials) {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = wave;
      oscillator.frequency.value = frequency * multiple;
      gain.gain.value = amplitude;
      oscillator.connect(gain);
      gain.connect(envelope);
      oscillator.start(when);
      oscillator.stop(when + length + 0.3);
    }
  }
}
