/**
 * 소리·진동 1:1 통합 피드백 엔진 (feedbackEngine)
 * - 3단계 모드: 'sound_vibrate' (소리 + 진동, 기본값) / 'vibrate_only' (진동만) / 'silent' (완전 무음)
 * - 외부 MP3 파일 없이 Web Audio API로 어쿠스틱·저볼륨 효과음 합성 (클릭/팝 방지 5~10ms 페이드인·아웃)
 * - 진동 미지원 브라우저(PC, iOS Safari 등)에서도 콘솔 에러 없이 조용히 폴백
 * - 배경음(ASMR), 동물 12종 효과음, 아이템 배치·회수와는 완전히 독립 동작
 */
(function (global) {
  const PetFocus = (global.PetFocus = global.PetFocus || {});

  const STORAGE_KEY = "pet_focus_feedback_mode_v1";
  const VALID_MODES = new Set(["sound_vibrate", "vibrate_only", "silent"]);

  const VIBRATE_PATTERNS = {
    wall_switch_on: 12,
    wall_switch_off: 10,
    light_on: 10,
    light_off: 10,
    timer_adjust: 10,
    timer_start: [15, 40, 20],
    timer_stop: 15,
    shop_purchase: [15, 40, 20],
    timer_finish: [120, 80, 150],
    mode_confirm: 10
  };

  class FeedbackEngine {
    constructor() {
      this.ctx = null;
      this.noiseBuffer = null;
      this.mode = this.loadSavedMode();
      this.lastDispatch = null;
      this.bindFirstGestureUnlock();
    }

    loadSavedMode() {
      try {
        const raw = global.localStorage?.getItem(STORAGE_KEY);
        if (raw && VALID_MODES.has(raw)) {
          return raw;
        }
      } catch (_) {}
      return "sound_vibrate";
    }

    getMode() {
      return this.mode;
    }

    setMode(nextMode, options = {}) {
      const normalized = VALID_MODES.has(nextMode) ? nextMode : "sound_vibrate";
      this.mode = normalized;
      try {
        global.localStorage?.setItem(STORAGE_KEY, normalized);
      } catch (_) {}

      if (options && options.triggerPreview) {
        if (normalized === "sound_vibrate") {
          this.playFeedback("mode_confirm");
        } else if (normalized === "vibrate_only") {
          const vibOk = this.triggerHaptic(VIBRATE_PATTERNS.mode_confirm);
          this.lastDispatch = {
            eventType: "mode_confirm",
            mode: this.mode,
            playedSound: false,
            playedVibrate: vibOk,
            vibratePattern: VIBRATE_PATTERNS.mode_confirm,
            timestamp: Date.now()
          };
        } else {
          this.lastDispatch = {
            eventType: "mode_confirm",
            mode: this.mode,
            playedSound: false,
            playedVibrate: false,
            vibratePattern: null,
            timestamp: Date.now()
          };
        }
      }
      return this.mode;
    }

    bindFirstGestureUnlock() {
      if (typeof document === "undefined") return;
      const unlock = () => {
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
      };
      document.addEventListener("pointerdown", unlock, { passive: true, capture: true });
      document.addEventListener("keydown", unlock, { passive: true, capture: true });
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          this.ctx = new AudioCtx();
        } catch (_) {
          return null;
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    getNoiseBuffer(ctx) {
      if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
        return this.noiseBuffer;
      }
      const len = Math.max(1, Math.floor(ctx.sampleRate * 0.08));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.72 * b0 + 0.28 * white;
        data[i] = b0;
      }
      this.noiseBuffer = buffer;
      return buffer;
    }

    /**
     * 진동(햅틱) 공용 안전 래퍼
     * - 1순위: Android 네이티브 브릿지(PetFocusNative.vibrate / Capacitor Haptics / AndroidBridge)
     * - 2순위: 브라우저 navigator.vibrate
     * - 미지원 환경(PC, iOS Safari 등)에서는 콘솔 에러 없이 조용히 false 반환
     */
    triggerHaptic(pattern) {
      if (pattern == null) return false;
      const totalMs = Array.isArray(pattern)
        ? pattern.reduce((acc, v, idx) => (idx % 2 === 0 ? acc + Number(v || 0) : acc), 0)
        : Number(pattern || 0);
      const clampedMs = Math.max(10, Math.min(400, Math.round(totalMs || 12)));

      // 1) Android WebView 네이티브 브릿지 최우선 호출 (WebView에서 navigator.vibrate 무시 우회)
      try {
        if (global.PetFocusNative && typeof global.PetFocusNative.vibrate === "function") {
          global.PetFocusNative.vibrate(clampedMs);
          return true;
        }
      } catch (_) {}

      try {
        const Haptics = global.Capacitor?.Plugins?.Haptics;
        if (Haptics) {
          if (clampedMs <= 20 && typeof Haptics.impact === "function") {
            Haptics.impact({ style: "LIGHT" });
            return true;
          }
          if (typeof Haptics.vibrate === "function") {
            Haptics.vibrate({ duration: clampedMs });
            return true;
          }
        }
      } catch (_) {}

      try {
        if (global.AndroidBridge && typeof global.AndroidBridge.vibrate === "function") {
          global.AndroidBridge.vibrate(clampedMs);
          return true;
        }
      } catch (_) {}

      // 2) 일반 모바일 웹 브라우저 폴백
      try {
        if (
          typeof global.navigator !== "undefined" &&
          typeof global.navigator.vibrate === "function"
        ) {
          return Boolean(global.navigator.vibrate(pattern));
        }
      } catch (_) {}

      return false;
    }

    /**
     * 동물·일반 소품·사다리 터치용 미세 단발 진동(10~15ms)
     * - '소리 + 진동' 및 '진동' 모드에서만 작동, '무음' 모드에서는 완전 차단
     */
    triggerTapHaptic(durationMs = 12) {
      if (this.mode === "silent") {
        this.lastDispatch = {
          eventType: "tap_haptic",
          mode: this.mode,
          playedSound: false,
          playedVibrate: false,
          vibratePattern: null,
          timestamp: Date.now()
        };
        return false;
      }
      const ms = Math.max(10, Math.min(15, Number(durationMs) || 12));
      const playedVibrate = this.triggerHaptic(ms);
      this.lastDispatch = {
        eventType: "tap_haptic",
        mode: this.mode,
        playedSound: false,
        playedVibrate,
        vibratePattern: ms,
        timestamp: Date.now()
      };
      return playedVibrate;
    }

    /**
     * 부드러운 어쿠스틱 톤 헬퍼 (클릭/팝 방지 6~10ms 페이드인·아웃 + 로우패스 웜 필터)
     */
    playSoftTone(ctx, {
      startOffset = 0,
      freqStart = 520,
      freqEnd = null,
      duration = 0.12,
      peakGain = 0.06,
      attack = 0.008,
      type = "triangle",
      filterFreq = 2600
    }) {
      const now = ctx.currentTime + startOffset;
      const end = now + Math.max(duration, attack + 0.015);
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), end);
      }

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(filterFreq, now);
      filter.Q.setValueAtTime(0.7, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(end + 0.015);
    }

    /**
     * 아날로그 스위치용 짧은 마찰·클릭 트랜지언트 노이즈
     */
    playSwitchClickNoise(ctx, { startOffset = 0, centerFreq = 1650, q = 1.6, peakGain = 0.032, duration = 0.022 }) {
      const now = ctx.currentTime + startOffset;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(centerFreq, now);
      bp.Q.setValueAtTime(q, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.0025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);

      src.start(now);
      src.stop(now + duration + 0.01);
    }

    playSoundForEvent(eventType) {
      const ctx = this.ensureContext();
      if (!ctx) return false;

      try {
        switch (eventType) {
          case "wall_switch_on": {
            // 거실 벽 스위치 전용: 선명하고 경쾌한 기계식 '딸깍' 클릭음 (ON)
            this.playSwitchClickNoise(ctx, { startOffset: 0, centerFreq: 3800, q: 1.4, peakGain: 0.045, duration: 0.011 });
            this.playSwitchClickNoise(ctx, { startOffset: 0.012, centerFreq: 4300, q: 1.2, peakGain: 0.058, duration: 0.014 });
            this.playSoftTone(ctx, {
              startOffset: 0.011,
              freqStart: 2250,
              freqEnd: 1280,
              duration: 0.028,
              peakGain: 0.048,
              attack: 0.0025,
              type: "triangle",
              filterFreq: 4600
            });
            return true;
          }

          case "wall_switch_off": {
            // 거실 벽 스위치 전용: 선명하고 경쾌한 기계식 '딸깍' 클릭음 (OFF, 미세하게 차분한 공명)
            this.playSwitchClickNoise(ctx, { startOffset: 0, centerFreq: 3400, q: 1.4, peakGain: 0.042, duration: 0.011 });
            this.playSwitchClickNoise(ctx, { startOffset: 0.012, centerFreq: 3850, q: 1.2, peakGain: 0.052, duration: 0.014 });
            this.playSoftTone(ctx, {
              startOffset: 0.011,
              freqStart: 1850,
              freqEnd: 1020,
              duration: 0.03,
              peakGain: 0.045,
              attack: 0.0025,
              type: "triangle",
              filterFreq: 4200
            });
            return true;
          }

          case "light_on": {
            // 천장등 및 상점 조명 전체 공통: 차분하고 고급스러운 맑은 램프 점등 톤
            this.playSoftTone(ctx, {
              startOffset: 0,
              freqStart: 783.99,
              freqEnd: 880.0,
              duration: 0.165,
              peakGain: 0.052,
              attack: 0.008,
              type: "sine",
              filterFreq: 3400
            });
            this.playSoftTone(ctx, {
              startOffset: 0.012,
              freqStart: 1318.5,
              duration: 0.13,
              peakGain: 0.018,
              attack: 0.008,
              type: "sine",
              filterFreq: 3600
            });
            return true;
          }

          case "light_off": {
            // 천장등 및 상점 조명 전체 공통: 은은하고 정갈하게 닫히는 램프 소등 톤
            this.playSoftTone(ctx, {
              startOffset: 0,
              freqStart: 698.46,
              freqEnd: 587.33,
              duration: 0.15,
              peakGain: 0.046,
              attack: 0.008,
              type: "sine",
              filterFreq: 3000
            });
            this.playSoftTone(ctx, {
              startOffset: 0.01,
              freqStart: 1046.5,
              duration: 0.11,
              peakGain: 0.014,
              attack: 0.008,
              type: "sine",
              filterFreq: 3200
            });
            return true;
          }

          case "timer_adjust": {
            // 짧고 차분한 원목 틱 '톡'
            this.playSoftTone(ctx, {
              freqStart: 620,
              freqEnd: 490,
              duration: 0.058,
              peakGain: 0.052,
              attack: 0.006,
              type: "triangle",
              filterFreq: 2100
            });
            this.playSoftTone(ctx, {
              freqStart: 930,
              freqEnd: 780,
              duration: 0.038,
              peakGain: 0.02,
              attack: 0.005,
              type: "sine",
              filterFreq: 2400
            });
            return true;
          }

          case "timer_start": {
            // 따뜻하고 여린 상승 2음 우드/마림바 차임 (D5 -> A5)
            this.playSoftTone(ctx, {
              startOffset: 0,
              freqStart: 587.33,
              duration: 0.24,
              peakGain: 0.06,
              attack: 0.008,
              type: "triangle",
              filterFreq: 2400
            });
            this.playSoftTone(ctx, {
              startOffset: 0.095,
              freqStart: 880.0,
              duration: 0.34,
              peakGain: 0.065,
              attack: 0.008,
              type: "sine",
              filterFreq: 2800
            });
            this.playSoftTone(ctx, {
              startOffset: 0.095,
              freqStart: 1760.0,
              duration: 0.14,
              peakGain: 0.015,
              attack: 0.008,
              type: "sine",
              filterFreq: 3200
            });
            return true;
          }

          case "timer_stop": {
            // 차분하게 마무리되는 짧은 하강 톤 (E5 -> C5)
            this.playSoftTone(ctx, {
              startOffset: 0,
              freqStart: 659.25,
              duration: 0.16,
              peakGain: 0.05,
              attack: 0.008,
              type: "sine",
              filterFreq: 2200
            });
            this.playSoftTone(ctx, {
              startOffset: 0.085,
              freqStart: 523.25,
              duration: 0.24,
              peakGain: 0.048,
              attack: 0.008,
              type: "triangle",
              filterFreq: 1900
            });
            return true;
          }

          case "shop_purchase": {
            // 포근하고 기분 좋은 2음 마림바 차임 (C5 -> G5 + 여린 배음)
            this.playSoftTone(ctx, {
              startOffset: 0,
              freqStart: 523.25,
              duration: 0.24,
              peakGain: 0.062,
              attack: 0.007,
              type: "triangle",
              filterFreq: 2500
            });
            this.playSoftTone(ctx, {
              startOffset: 0.09,
              freqStart: 783.99,
              duration: 0.38,
              peakGain: 0.068,
              attack: 0.007,
              type: "triangle",
              filterFreq: 2900
            });
            this.playSoftTone(ctx, {
              startOffset: 0.09,
              freqStart: 1567.98,
              duration: 0.18,
              peakGain: 0.018,
              attack: 0.008,
              type: "sine",
              filterFreq: 3400
            });
            return true;
          }

          case "timer_finish": {
            // 놀라지 않게 울리는 따뜻하고 맑은 어쿠스틱 차임벨 (C5 - E5 - G5 - C6 부드러운 화음)
            const chord = [
              { offset: 0.0, freq: 523.25, dur: 0.85, gain: 0.058, type: "sine" },
              { offset: 0.13, freq: 659.25, dur: 0.92, gain: 0.055, type: "sine" },
              { offset: 0.26, freq: 783.99, dur: 1.05, gain: 0.062, type: "triangle" },
              { offset: 0.38, freq: 1046.5, dur: 0.95, gain: 0.036, type: "sine" }
            ];
            chord.forEach((n) => {
              this.playSoftTone(ctx, {
                startOffset: n.offset,
                freqStart: n.freq,
                duration: n.dur,
                peakGain: n.gain,
                attack: 0.012,
                type: n.type,
                filterFreq: 3000
              });
            });
            return true;
          }

          case "mode_confirm": {
            // 모드 선택 확인용 아주 짧고 부드러운 틱음
            this.playSoftTone(ctx, {
              freqStart: 580,
              freqEnd: 480,
              duration: 0.048,
              peakGain: 0.045,
              attack: 0.006,
              type: "triangle",
              filterFreq: 2000
            });
            return true;
          }

          default:
            return false;
        }
      } catch (_) {
        return false;
      }
    }

    /**
     * 공용 1:1 통합 피드백 호출 함수
     * - sound_vibrate: 효과음 + 진동 동시 출력
     * - vibrate_only: 소리 생략, 진동만 출력
     * - silent: 소리·진동 모두 완전 차단
     */
    playFeedback(eventType) {
      if (!eventType || !(eventType in VIBRATE_PATTERNS)) {
        return { playedSound: false, playedVibrate: false, mode: this.mode };
      }

      const mode = this.mode;
      const vibratePattern = VIBRATE_PATTERNS[eventType];
      let playedSound = false;
      let playedVibrate = false;

      if (mode === "sound_vibrate") {
        playedSound = this.playSoundForEvent(eventType);
        playedVibrate = this.triggerHaptic(vibratePattern);
      } else if (mode === "vibrate_only") {
        playedVibrate = this.triggerHaptic(vibratePattern);
      }

      this.lastDispatch = {
        eventType,
        mode,
        playedSound,
        playedVibrate,
        vibratePattern: mode === "silent" ? null : vibratePattern,
        timestamp: Date.now()
      };

      return this.lastDispatch;
    }
  }

  const feedbackEngine = new FeedbackEngine();
  PetFocus.feedbackEngine = feedbackEngine;
  PetFocus.playFeedback = (eventType) => feedbackEngine.playFeedback(eventType);
  global.playFeedback = PetFocus.playFeedback;
})(window);
