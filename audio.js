const DEFAULT_WARNING =
  'Audio kon niet worden gestart. Gameplay blijft beschikbaar zonder geluid.';

export class GameAudio {
  constructor({ onWarning } = {}) {
    this.onWarning = onWarning;
    this.warningSent = false;

    this.context = null;
    this.master = null;
    this.idleOscillator = null;
    this.idleGain = null;
    this.accelOscillator = null;
    this.accelGain = null;
    this.skidSource = null;
    this.skidFilter = null;
    this.skidGain = null;

    this.initialized = false;
    this.enabled = false;
  }

  async start() {
    const initialized = this.#ensureInitialized();
    if (!initialized || !this.context) {
      return false;
    }

    try {
      if (this.context.state === 'suspended') {
        await this.context.resume();
      }
      this.enabled = true;
      return true;
    } catch {
      this.#warn(DEFAULT_WARNING);
      this.enabled = false;
      return false;
    }
  }

  update({ speedKmh = 0, throttle = 0, steering = 0, running = false } = {}) {
    if (!this.enabled || !this.context || !this.master || !this.initialized) {
      return;
    }

    const now = this.context.currentTime;
    const speedNorm = Math.max(0, Math.min(speedKmh / 260, 1));
    const throttleNorm = Math.max(0, Math.min(throttle, 1));
    const steerNorm = Math.min(Math.abs(steering), 1);

    const masterVolume = running ? 0.65 : 0;
    this.master.gain.setTargetAtTime(masterVolume, now, 0.08);

    const idleFreq = 45 + speedNorm * 70;
    const idleVolume = running ? 0.07 + speedNorm * 0.14 : 0;
    this.idleOscillator.frequency.setTargetAtTime(idleFreq, now, 0.1);
    this.idleGain.gain.setTargetAtTime(idleVolume, now, 0.1);

    const accelFreq = 90 + speedNorm * 220 + throttleNorm * 140;
    const accelVolume = running ? throttleNorm * 0.14 + Math.max(0, speedNorm - 0.55) * 0.1 : 0;
    this.accelOscillator.frequency.setTargetAtTime(accelFreq, now, 0.08);
    this.accelGain.gain.setTargetAtTime(accelVolume, now, 0.08);

    const skidVolume = running ? steerNorm * speedNorm * (0.05 + throttleNorm * 0.15) : 0;
    const skidQ = 0.7 + steerNorm * 10;
    this.skidGain.gain.setTargetAtTime(skidVolume, now, 0.06);
    this.skidFilter.Q.setTargetAtTime(skidQ, now, 0.1);
  }

  playImpact() {
    if (!this.enabled || !this.context || !this.master) {
      return;
    }

    const noise = this.#buildNoiseSource(0.14);
    if (!noise) {
      return;
    }

    const filter = this.context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 450;

    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.22, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + 0.17);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    noise.start();
    noise.stop(this.context.currentTime + 0.2);
  }

  #ensureInitialized() {
    if (this.initialized) {
      return true;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      this.#warn(DEFAULT_WARNING);
      return false;
    }

    try {
      this.context = new AudioContextClass();
      this.master = this.context.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.context.destination);

      this.idleOscillator = this.context.createOscillator();
      this.idleOscillator.type = 'sawtooth';
      this.idleOscillator.frequency.value = 55;
      this.idleGain = this.context.createGain();
      this.idleGain.gain.value = 0;
      this.idleOscillator.connect(this.idleGain);
      this.idleGain.connect(this.master);

      this.accelOscillator = this.context.createOscillator();
      this.accelOscillator.type = 'square';
      this.accelOscillator.frequency.value = 110;
      this.accelGain = this.context.createGain();
      this.accelGain.gain.value = 0;
      this.accelOscillator.connect(this.accelGain);
      this.accelGain.connect(this.master);

      this.skidSource = this.#buildNoiseSource(1.6);
      this.skidFilter = this.context.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 1400;
      this.skidFilter.Q.value = 1;
      this.skidGain = this.context.createGain();
      this.skidGain.gain.value = 0;

      if (!this.skidSource) {
        this.#warn(DEFAULT_WARNING);
        return false;
      }

      this.skidSource.loop = true;
      this.skidSource.connect(this.skidFilter);
      this.skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.master);

      this.idleOscillator.start();
      this.accelOscillator.start();
      this.skidSource.start();

      this.initialized = true;
      return true;
    } catch {
      this.#warn(DEFAULT_WARNING);
      return false;
    }
  }

  #buildNoiseSource(durationSeconds) {
    if (!this.context) {
      return null;
    }

    const frameCount = Math.max(1, Math.floor(this.context.sampleRate * durationSeconds));
    const buffer = this.context.createBuffer(1, frameCount, this.context.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < frameCount; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = this.context.createBufferSource();
    source.buffer = buffer;
    return source;
  }

  #warn(message) {
    if (this.warningSent) {
      return;
    }
    this.warningSent = true;
    if (typeof this.onWarning === 'function') {
      this.onWarning(message);
    }
  }
}