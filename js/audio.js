/**
 * Zero-dependency ambient background music engine using Web Audio API,
 * with support for custom audio files and automatic mute in stealth modes.
 */

const MOOD_SCALES = {
  // D Dorian / Celtic heroic warmth (Joan of Arc)
  heroic: {
    pad: [146.83, 220.0, 261.63, 329.63],
    melody: [293.66, 329.63, 349.23, 440.0, 523.25, 587.33],
    tempoMs: 2200,
    wave: 'triangle',
  },
  // Phrygian / Eastern Mediterranean mystique (Cleopatra)
  regal: {
    pad: [146.83, 220.0, 277.18, 329.63],
    melody: [293.66, 311.13, 392.0, 440.0, 466.16, 587.33],
    tempoMs: 2400,
    wave: 'sine',
  },
  // Chinese Pentatonic宮調式 imperial poise (Wu Zetian)
  imperial: {
    pad: [130.81, 196.0, 261.63, 329.63],
    melody: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
    tempoMs: 2300,
    wave: 'sine',
  },
  default: {
    pad: [130.81, 196.0, 246.94, 293.66],
    melody: [261.63, 293.66, 329.63, 392.0, 493.88],
    tempoMs: 2500,
    wave: 'sine',
  },
};

export class AmbientAudioController {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.userEnabled = false;
    this.stealthMuted = false;
    this.currentMood = 'default';
    this.customAudio = null;
    this.customUrl = '';
    this.timerId = null;
    this.padOscs = [];
    this.stepIdx = 0;
  }

  isPlaying() {
    return this.userEnabled && !this.stealthMuted;
  }

  setMood(mood = 'default', customBgmUrl = '') {
    const normalizedMood = MOOD_SCALES[mood] ? mood : 'default';
    const moodChanged = normalizedMood !== this.currentMood;
    const urlChanged = customBgmUrl !== this.customUrl;

    this.currentMood = normalizedMood;
    this.customUrl = customBgmUrl || '';

    if (this.isPlaying() && (moodChanged || urlChanged)) {
      this._stopPlayback();
      this._startPlayback();
    }
  }

  toggleUserAudio() {
    if (this.stealthMuted) {
      return false;
    }
    this.userEnabled = !this.userEnabled;
    if (this.userEnabled) {
      this._startPlayback();
    } else {
      this._stopPlayback();
    }
    return this.userEnabled;
  }

  /**
   * Automatically pause/mute when entering Gmail or Outlook stealth skins.
   */
  setStealthMuted(isStealth) {
    this.stealthMuted = Boolean(isStealth);
    if (this.stealthMuted) {
      this._stopPlayback();
    } else if (this.userEnabled) {
      this._startPlayback();
    }
  }

  _startPlayback() {
    if (this.stealthMuted || !this.userEnabled) return;

    // If character specifies a custom MP3/WAV file in assets/audio/, try playing it
    if (this.customUrl) {
      try {
        if (!this.customAudio || this.customAudio.dataset.src !== this.customUrl) {
          this.customAudio = new Audio(this.customUrl);
          this.customAudio.dataset.src = this.customUrl;
          this.customAudio.loop = true;
          this.customAudio.volume = 0.28;
          this.customAudio.addEventListener('error', () => {
            // Fallback cleanly to procedural Web Audio if custom file missing
            this.customAudio = null;
            if (this.isPlaying()) this._startWebAudio();
          });
        }
        const playPromise = this.customAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            this.customAudio = null;
            if (this.isPlaying()) this._startWebAudio();
          });
        }
        return;
      } catch {
        this.customAudio = null;
      }
    }

    this._startWebAudio();
  }

  _startWebAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.18, now + 1.2);

    const scale = MOOD_SCALES[this.currentMood] || MOOD_SCALES.default;

    // Gentle low-pass warm pad drone
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.connect(this.masterGain);

    this.padOscs = scale.pad.slice(0, 3).map((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = idx === 0 ? 0.16 : 0.08;
      osc.connect(gain);
      gain.connect(filter);
      osc.start();
      return osc;
    });

    // Soft plucked harp / chime notes
    const playNote = () => {
      if (!this.isPlaying() || !this.ctx) return;
      const t = this.ctx.currentTime;
      const notes = scale.melody;
      const pattern = [0, 2, 4, 3, 5, 2, 1, 4];
      const noteFreq = notes[pattern[this.stepIdx % pattern.length] % notes.length];
      this.stepIdx += 1;

      const osc = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();
      osc.type = scale.wave;
      osc.frequency.setValueAtTime(noteFreq, t);

      noteGain.gain.setValueAtTime(0.0001, t);
      noteGain.gain.linearRampToValueAtTime(0.11, t + 0.06);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);

      osc.connect(noteGain);
      noteGain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 2.2);
    };

    playNote();
    this.timerId = window.setInterval(playNote, scale.tempoMs);
  }

  _stopPlayback() {
    if (this.customAudio) {
      this.customAudio.pause();
    }
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.padOscs.length > 0) {
      this.padOscs.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore already stopped oscillators
        }
      });
      this.padOscs = [];
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(0.0001, now);
    }
  }
}
