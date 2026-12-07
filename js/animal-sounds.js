/**
 * js/animal-sounds.js
 * 외부 MP3 파일 없이 Web Audio API 포먼트·필터 스윕·숨결 노이즈·ADSR 엔벨로프로
 * 동화책 감성의 부드럽고 자연스러운 동물 12종 효과음을 합성하는 전용 사운드 모듈.
 * (향후 MP3 확장 시 ANIMAL_KEY_MAP 기준으로 그대로 교체 가능하도록 키 매핑 분리)
 */
(function (global) {
  const PetFocus = (global.PetFocus = global.PetFocus || {});

  const ANIMAL_KEY_MAP = {
    living_room_dog: "dog",
    window_cat: "cat_white",
    tuxedo_cat: "cat_black",
    white_rabbit: "rabbit",
    hamster_friend: "hamster",
    welsh_corgi: "duck",
    little_turtle: "turtle",
    goldfish_bowl: "goldfish",
    cockatiel_bird: "cockatiel",
    hedgehog_friend: "owl",
    lovebird_pair: "lovebird_coral",
    lovebird_pair_mate: "lovebird_yellow",
    fennec_fox: "fennec"
  };

  const COOLDOWN_MS = 650;
  const MASTER_GAIN = 0.28;

  class AnimalSoundEngine {
    constructor() {
      this.cooldownMap = new Map();
      this.noiseBuffer = null;
      this.lastPlayInfo = null;
    }

    resolveAnimalKey(itemOrKey) {
      if (!itemOrKey) return null;
      if (ANIMAL_KEY_MAP[itemOrKey]) return ANIMAL_KEY_MAP[itemOrKey];
      const values = Object.values(ANIMAL_KEY_MAP);
      return values.includes(itemOrKey) ? itemOrKey : null;
    }

    isMuted() {
      // 상단 '알림 · 방해금지' 3단계 설정 준수 (진동·무음 모드에서는 모든 동물 소리 차단)
      if (PetFocus.feedbackEngine && PetFocus.feedbackEngine.getMode() !== "sound_vibrate") {
        return true;
      }
      const storage = PetFocus.storage;
      if (storage?.state?.settings?.dndEnabled === true) return true;
      if (PetFocus.audioEngine?.isSfxMuted === true) return true;
      return false;
    }

    getAudioContext() {
      const ae = PetFocus.audioEngine;
      if (ae && typeof ae.ensureContext === "function") {
        ae.ensureContext();
        if (ae.ctx) {
          if (ae.ctx.state === "suspended" && typeof ae.ctx.resume === "function") {
            ae.ctx.resume().catch(() => {});
          }
          return ae.ctx;
        }
      }
      if (!this._fallbackCtx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this._fallbackCtx = new AudioCtx();
      }
      if (this._fallbackCtx.state === "suspended") {
        this._fallbackCtx.resume().catch(() => {});
      }
      return this._fallbackCtx;
    }

    getNoiseBuffer(ctx) {
      if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
        return this.noiseBuffer;
      }
      const length = Math.floor(ctx.sampleRate * 0.6);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // 부드러운 핑크 노이즈 근사 (숨결·물방울·마찰음)
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
      }
      this.noiseBuffer = buffer;
      return buffer;
    }

    createMasterBus(ctx, startTime, duration) {
      const bus = ctx.createGain();
      const softener = ctx.createBiquadFilter();
      softener.type = "lowpass";
      softener.frequency.setValueAtTime(3400, startTime);
      softener.Q.setValueAtTime(0.6, startTime);

      bus.gain.setValueAtTime(MASTER_GAIN, startTime);
      bus.connect(softener);
      softener.connect(ctx.destination);

      // 안전 정리용 자동 페이드아웃
      const end = startTime + duration + 0.08;
      bus.gain.setValueAtTime(MASTER_GAIN, startTime + duration + 0.02);
      bus.gain.exponentialRampToValueAtTime(0.0001, end);
      return bus;
    }

    addNoiseBurst(ctx, dest, startTime, dur, freq, q, peakGain) {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(freq, startTime);
      bp.Q.setValueAtTime(q, startTime);

      const g = ctx.createGain();
      const atk = Math.min(0.012, dur * 0.25);
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(peakGain, startTime + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(startTime);
      src.stop(startTime + dur + 0.02);
    }

    /**
     * 동물 키(또는 아이템 ID)로 자연스러운 효과음 재생
     * @returns {{ played: boolean, reason: string, animalKey: string|null }}
     */
    play(itemOrKey, entityKey = null) {
      const animalKey = this.resolveAnimalKey(itemOrKey);
      if (!animalKey) {
        return { played: false, reason: "unknown", animalKey: null };
      }

      const nowMs = Date.now();
      const cdKey = entityKey || animalKey;
      const prevMs = this.cooldownMap.get(cdKey) || 0;
      if (nowMs - prevMs < COOLDOWN_MS) {
        const res = { played: false, reason: "cooldown", animalKey, entityKey: cdKey };
        this.lastPlayInfo = res;
        return res;
      }
      this.cooldownMap.set(cdKey, nowMs);

      if (this.isMuted()) {
        const res = { played: false, reason: "muted", animalKey, entityKey: cdKey };
        this.lastPlayInfo = res;
        return res;
      }

      const ctx = this.getAudioContext();
      if (!ctx) {
        const res = { played: false, reason: "no_context", animalKey, entityKey: cdKey };
        this.lastPlayInfo = res;
        return res;
      }

      // 매번 똑같은 기계음처럼 들리지 않도록 ±6% 피치 · ±6% 길이 미세 랜덤 변주
      const pitchJitter = 0.94 + Math.random() * 0.12;
      const durJitter = 0.94 + Math.random() * 0.12;
      const t0 = ctx.currentTime + 0.008;

      switch (animalKey) {
        case "dog":
          this.synthDog(ctx, t0, pitchJitter, durJitter);
          break;
        case "cat_white":
          this.synthCat(ctx, t0, pitchJitter, durJitter, 1.0);
          break;
        case "cat_black":
          this.synthCat(ctx, t0, pitchJitter, durJitter, 0.80);
          break;
        case "rabbit":
          this.synthRabbit(ctx, t0, pitchJitter, durJitter);
          break;
        case "hamster":
          this.synthHamster(ctx, t0, pitchJitter, durJitter);
          break;
        case "duck":
          this.synthDuck(ctx, t0, pitchJitter, durJitter);
          break;
        case "turtle":
          this.synthTurtle(ctx, t0, pitchJitter, durJitter);
          break;
        case "goldfish":
          this.synthGoldfish(ctx, t0, pitchJitter, durJitter);
          break;
        case "cockatiel":
          this.synthCockatiel(ctx, t0, pitchJitter, durJitter);
          break;
        case "owl":
          this.synthOwl(ctx, t0, pitchJitter, durJitter);
          break;
        case "lovebird_coral":
          this.synthLovebird(ctx, t0, pitchJitter, durJitter, 1.0);
          break;
        case "lovebird_yellow":
          this.synthLovebird(ctx, t0, pitchJitter, durJitter, 1.16);
          break;
        case "fennec":
          this.synthFennec(ctx, t0, pitchJitter, durJitter);
          break;
        default:
          return { played: false, reason: "unmapped", animalKey };
      }

      const res = { played: true, reason: "ok", animalKey, entityKey: cdKey, timestamp: nowMs };
      this.lastPlayInfo = res;
      return res;
    }

    // 1) 강아지: 작고 귀여운 반려견 톤 "멍! / 멍, 멍!" (550~650Hz -> 200~250Hz 빠른 피치 드롭 + 초반 30~50ms 숨소리 노이즈 + 단발/2연발 랜덤)
    synthDog(ctx, t0, p, d) {
      const isDouble = Math.random() < 0.42;
      const gap = (0.135 + Math.random() * 0.03) * d;
      const totalDur = isDouble ? gap + 0.18 * d : 0.18 * d;
      const bus = this.createMasterBus(ctx, t0, totalDur + 0.04);

      const barkCount = isDouble ? 2 : 1;
      for (let i = 0; i < barkCount; i += 1) {
        const s = t0 + i * gap;
        const dur = (i === 0 ? 0.125 : 0.115) * d;
        const toneShift = i === 0 ? 1.0 : 1.06;
        const peakGain = i === 0 ? 0.62 : 0.50;

        const oscTri = ctx.createOscillator();
        const oscSaw = ctx.createOscillator();
        const sawMix = ctx.createGain();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();

        oscTri.type = "triangle";
        oscSaw.type = "sawtooth";

        const fStart = (575 + Math.random() * 55) * p * toneShift; // ~550~650Hz
        const fEnd = (215 + Math.random() * 28) * p * toneShift;   // ~200~250Hz

        oscTri.frequency.setValueAtTime(fStart * 0.94, s);
        oscTri.frequency.exponentialRampToValueAtTime(fStart, s + 0.014 * d);
        oscTri.frequency.exponentialRampToValueAtTime(fEnd, s + dur);

        oscSaw.frequency.setValueAtTime(fStart * 0.94, s);
        oscSaw.frequency.exponentialRampToValueAtTime(fStart, s + 0.014 * d);
        oscSaw.frequency.exponentialRampToValueAtTime(fEnd, s + dur);

        sawMix.gain.setValueAtTime(0.28, s);

        lp.type = "lowpass";
        lp.frequency.setValueAtTime(1450 * p, s);
        lp.frequency.exponentialRampToValueAtTime(460 * p, s + dur);
        lp.Q.setValueAtTime(1.1, s);

        g.gain.setValueAtTime(0.0001, s);
        g.gain.linearRampToValueAtTime(peakGain, s + 0.011);
        g.gain.exponentialRampToValueAtTime(0.0001, s + dur);

        oscTri.connect(lp);
        oscSaw.connect(sawMix);
        sawMix.connect(lp);
        lp.connect(g);
        g.connect(bus);

        oscTri.start(s);
        oscSaw.start(s);
        oscTri.stop(s + dur + 0.02);
        oscSaw.stop(s + dur + 0.02);

        // 초반 30~50ms 옅은 필터링 노이즈 (숨소리 타격감)
        const breathDur = (0.034 + Math.random() * 0.014) * d;
        this.addNoiseBurst(ctx, bus, s, breathDur, 920 * p, 1.35, 0.11 * (i === 0 ? 1 : 0.85));
      }
    }

    // 2 & 3) 하얀 고양이(1.0) · 까만 고양이(0.80): 듀얼 포먼트 밴드패스 스윕 "야옹~"
    synthCat(ctx, t0, p, d, toneScale) {
      const dur = (toneScale < 0.9 ? 0.44 : 0.36) * d;
      const bus = this.createMasterBus(ctx, t0, dur + 0.04);

      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      osc.type = "sawtooth";
      sub.type = "triangle";

      const f0 = 470 * toneScale * p;
      osc.frequency.setValueAtTime(f0 * 0.88, t0);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.26, t0 + dur * 0.34);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.80, t0 + dur);

      sub.frequency.setValueAtTime(f0 * 0.88, t0);
      sub.frequency.exponentialRampToValueAtTime(f0 * 1.26, t0 + dur * 0.34);
      sub.frequency.exponentialRampToValueAtTime(f0 * 0.80, t0 + dur);

      const f1 = ctx.createBiquadFilter();
      f1.type = "bandpass";
      f1.Q.setValueAtTime(4.2, t0);
      f1.frequency.setValueAtTime(680 * toneScale * p, t0);
      f1.frequency.exponentialRampToValueAtTime(1060 * toneScale * p, t0 + dur * 0.36);
      f1.frequency.exponentialRampToValueAtTime(580 * toneScale * p, t0 + dur);

      const f2 = ctx.createBiquadFilter();
      f2.type = "bandpass";
      f2.Q.setValueAtTime(4.8, t0);
      f2.frequency.setValueAtTime(1700 * toneScale * p, t0);
      f2.frequency.exponentialRampToValueAtTime(2280 * toneScale * p, t0 + dur * 0.38);
      f2.frequency.exponentialRampToValueAtTime(1380 * toneScale * p, t0 + dur);

      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      const subGain = ctx.createGain();
      const masterEnv = ctx.createGain();

      g1.gain.setValueAtTime(0.85, t0);
      g2.gain.setValueAtTime(0.32, t0);
      subGain.gain.setValueAtTime(0.35, t0);

      masterEnv.gain.setValueAtTime(0.0001, t0);
      masterEnv.gain.linearRampToValueAtTime(0.68, t0 + 0.045 * d);
      masterEnv.gain.setValueAtTime(0.62, t0 + dur * 0.52);
      masterEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(f1);
      osc.connect(f2);
      sub.connect(subGain);
      subGain.connect(f1);

      f1.connect(g1);
      f2.connect(g2);
      g1.connect(masterEnv);
      g2.connect(masterEnv);
      masterEnv.connect(bus);

      osc.start(t0);
      sub.start(t0);
      osc.stop(t0 + dur + 0.02);
      sub.stop(t0 + dur + 0.02);

      this.addNoiseBurst(ctx, bus, t0 + 0.02, dur * 0.7, 1550 * toneScale * p, 2.6, 0.08);
    }

    // 4) 토끼: 부드러운 코 킁킁 2~3회 + 끝에 아주 작고 동글동글한 저볼륨 사인파 피치 넛지(500~700Hz)
    synthRabbit(ctx, t0, p, d) {
      const sniffCount = Math.random() < 0.45 ? 3 : 2;
      const step = (0.068 + Math.random() * 0.012) * d;
      const nudgeTime = t0 + sniffCount * step + 0.012 * d;
      const nudgeDur = 0.085 * d;
      const totalDur = (nudgeTime - t0) + nudgeDur + 0.04;
      const bus = this.createMasterBus(ctx, t0, totalDur);

      // 하이패스 + 밴드패스 필터를 거친 아주 부드러운 짧은 숨소리 2~3회 ("킁-킁-")
      for (let i = 0; i < sniffCount; i += 1) {
        const s = t0 + i * step;
        const sDur = (0.044 + Math.random() * 0.01) * d;
        const src = ctx.createBufferSource();
        src.buffer = this.getNoiseBuffer(ctx);

        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.setValueAtTime(1450 * p, s);
        hp.Q.setValueAtTime(0.7, s);

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime((2350 + i * 160) * p, s);
        bp.Q.setValueAtTime(1.8, s);

        const g = ctx.createGain();
        const peak = (0.15 + (i === sniffCount - 1 ? 0.025 : 0));
        g.gain.setValueAtTime(0.0001, s);
        g.gain.linearRampToValueAtTime(peak, s + 0.011);
        g.gain.exponentialRampToValueAtTime(0.0001, s + sDur);

        src.connect(hp);
        hp.connect(bp);
        bp.connect(g);
        g.connect(bus);
        src.start(s, Math.random() * 0.15, sDur + 0.02);
      }

      // 끝에 아주 작고 동글동글한 저볼륨 사인파 피치 넛지 (500~700Hz)
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const ng = ctx.createGain();

      osc.type = "sine";
      const fBase = (530 + Math.random() * 60) * p;
      osc.frequency.setValueAtTime(fBase, nudgeTime);
      osc.frequency.exponentialRampToValueAtTime(fBase * 1.20, nudgeTime + nudgeDur * 0.55);
      osc.frequency.exponentialRampToValueAtTime(fBase * 1.08, nudgeTime + nudgeDur);

      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1800, nudgeTime);

      ng.gain.setValueAtTime(0.0001, nudgeTime);
      ng.gain.linearRampToValueAtTime(0.22, nudgeTime + 0.014);
      ng.gain.exponentialRampToValueAtTime(0.0001, nudgeTime + nudgeDur);

      osc.connect(lp);
      lp.connect(ng);
      ng.connect(bus);
      osc.start(nudgeTime);
      osc.stop(nudgeTime + nudgeDur + 0.02);
    }

    // 5) 햄스터: 앙증맞은 고음 2연타 "찍찍" (귀 아프지 않게 로우패스·볼륨 억제)
    synthHamster(ctx, t0, p, d) {
      const bus = this.createMasterBus(ctx, t0, 0.24 * d);
      for (let i = 0; i < 2; i += 1) {
        const s = t0 + i * 0.092 * d;
        const dur = 0.062 * d;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();

        osc.type = "sine";
        const base = (i === 0 ? 1380 : 1540) * p;
        osc.frequency.setValueAtTime(base * 0.9, s);
        osc.frequency.exponentialRampToValueAtTime(base * 1.24, s + 0.022 * d);
        osc.frequency.exponentialRampToValueAtTime(base * 0.85, s + dur);

        lp.type = "lowpass";
        lp.frequency.setValueAtTime(2200, s);

        g.gain.setValueAtTime(0.0001, s);
        g.gain.linearRampToValueAtTime(0.28, s + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, s + dur);

        osc.connect(lp);
        lp.connect(g);
        g.connect(bus);
        osc.start(s);
        osc.stop(s + dur + 0.015);
      }
    }

    // 6) 새끼 오리: 따뜻한 삼각파 + 콧소리 밴드패스 포먼트(1200~2400Hz) "삐약! / 삐약-삐약!" (가끔 0.12~0.18초 간격 2연발)
    synthDuck(ctx, t0, p, d) {
      const isDouble = Math.random() < 0.44;
      const gap = (0.125 + Math.random() * 0.05) * d; // 0.12~0.18초 간격
      const totalDur = isDouble ? gap + 0.14 * d : 0.14 * d;
      const bus = this.createMasterBus(ctx, t0, totalDur + 0.04);

      const count = isDouble ? 2 : 1;
      for (let i = 0; i < count; i += 1) {
        const s = t0 + i * gap;
        const dur = (i === 0 ? 0.105 : 0.095) * d;
        const stepShift = i === 0 ? 1.0 : 1.08;

        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const subMix = ctx.createGain();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();

        osc.type = "triangle";
        sub.type = "sine";

        const base = (660 + Math.random() * 70) * p * stepShift;
        osc.frequency.setValueAtTime(base * 0.90, s);
        osc.frequency.exponentialRampToValueAtTime(base * 1.24, s + dur * 0.42);
        osc.frequency.exponentialRampToValueAtTime(base * 0.94, s + dur);

        sub.frequency.setValueAtTime(base * 0.90, s);
        sub.frequency.exponentialRampToValueAtTime(base * 1.24, s + dur * 0.42);
        sub.frequency.exponentialRampToValueAtTime(base * 0.94, s + dur);
        subMix.gain.setValueAtTime(0.32, s);

        // 콧소리(nasal) 느낌의 밴드패스 포먼트 필터 (1,200~2,400Hz)
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1450 * p * stepShift, s);
        bp.frequency.exponentialRampToValueAtTime(2220 * p * stepShift, s + dur * 0.45);
        bp.frequency.exponentialRampToValueAtTime(1320 * p * stepShift, s + dur);
        bp.Q.setValueAtTime(2.6, s);

        g.gain.setValueAtTime(0.0001, s);
        g.gain.linearRampToValueAtTime(i === 0 ? 0.72 : 0.60, s + 0.011);
        g.gain.exponentialRampToValueAtTime(0.0001, s + dur);

        osc.connect(bp);
        sub.connect(subMix);
        subMix.connect(bp);
        bp.connect(g);
        g.connect(bus);

        osc.start(s);
        sub.start(s);
        osc.stop(s + dur + 0.02);
        sub.stop(s + dur + 0.02);
      }
    }

    // 7) 느긋한 꼬마 거북이: 등껍질을 가볍게 두드리는 따뜻한 목재/마림바 톤 "톡, 톡"
    synthTurtle(ctx, t0, p, d) {
      const bus = this.createMasterBus(ctx, t0, 0.34 * d);
      const hits = [
        { offset: 0, freq: 315 * p },
        { offset: 0.145 * d, freq: 355 * p }
      ];
      hits.forEach(({ offset, freq }) => {
        const s = t0 + offset;
        const dur = 0.115 * d;
        const f1 = ctx.createOscillator();
        const f2 = ctx.createOscillator();
        const g1 = ctx.createGain();
        const g2 = ctx.createGain();

        f1.type = "sine";
        f2.type = "triangle";
        f1.frequency.setValueAtTime(freq, s);
        f1.frequency.exponentialRampToValueAtTime(freq * 0.94, s + dur);
        f2.frequency.setValueAtTime(freq * 2.42, s);

        g1.gain.setValueAtTime(0.0001, s);
        g1.gain.linearRampToValueAtTime(0.62, s + 0.006);
        g1.gain.exponentialRampToValueAtTime(0.0001, s + dur);

        g2.gain.setValueAtTime(0.0001, s);
        g2.gain.linearRampToValueAtTime(0.18, s + 0.004);
        g2.gain.exponentialRampToValueAtTime(0.0001, s + dur * 0.35);

        f1.connect(g1);
        f2.connect(g2);
        g1.connect(bus);
        g2.connect(bus);

        f1.start(s);
        f2.start(s);
        f1.stop(s + dur + 0.02);
        f2.stop(s + dur + 0.02);

        this.addNoiseBurst(ctx, bus, s, 0.018, 1200 * p, 2.0, 0.14);
      });
    }

    // 8) 금붕어 (어항): 수면 위로 맑게 올라가는 3연속 물방울 "뽀글보글"
    synthGoldfish(ctx, t0, p, d) {
      const bus = this.createMasterBus(ctx, t0, 0.34 * d);
      const bubbles = [
        { offset: 0, fStart: 350, fEnd: 780, dur: 0.068 },
        { offset: 0.085, fStart: 430, fEnd: 940, dur: 0.064 },
        { offset: 0.17, fStart: 520, fEnd: 1120, dur: 0.072 }
      ];
      bubbles.forEach((b) => {
        const s = t0 + b.offset * d;
        const dur = b.dur * d;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(b.fStart * p, s);
        osc.frequency.exponentialRampToValueAtTime(b.fEnd * p, s + dur);

        g.gain.setValueAtTime(0.0001, s);
        g.gain.linearRampToValueAtTime(0.42, s + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, s + dur);

        osc.connect(g);
        g.connect(bus);
        osc.start(s);
        osc.stop(s + dur + 0.015);
      });
      this.addNoiseBurst(ctx, bus, t0, 0.22 * d, 2100 * p, 2.8, 0.05);
    }

    // 9) 왕관앵무: 맑고 기분 좋은 3음 휘파람 멜로디 스윕 "삐리릭~"
    synthCockatiel(ctx, t0, p, d) {
      const dur = 0.34 * d;
      const bus = this.createMasterBus(ctx, t0, dur + 0.04);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";

      osc.frequency.setValueAtTime(1120 * p, t0);
      osc.frequency.exponentialRampToValueAtTime(1440 * p, t0 + 0.09 * d);
      osc.frequency.exponentialRampToValueAtTime(1260 * p, t0 + 0.15 * d);
      osc.frequency.exponentialRampToValueAtTime(1680 * p, t0 + 0.25 * d);
      osc.frequency.exponentialRampToValueAtTime(1480 * p, t0 + dur);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.36, t0 + 0.018);
      g.gain.setValueAtTime(0.34, t0 + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(g);
      g.connect(bus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);

      this.addNoiseBurst(ctx, bus, t0, dur * 0.85, 1600 * p, 4.0, 0.04);
    }

    // 10) 아기 부엉이: 포근한 저중음 2박자 "부-엉~"
    synthOwl(ctx, t0, p, d) {
      const bus = this.createMasterBus(ctx, t0, 0.48 * d);
      const notes = [
        { offset: 0, dur: 0.095 * d, fStart: 390 * p, fEnd: 410 * p, peak: 0.42 },
        { offset: 0.145 * d, dur: 0.285 * d, fStart: 425 * p, fEnd: 342 * p, peak: 0.56 }
      ];
      notes.forEach((n) => {
        const s = t0 + n.offset;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        const g2 = ctx.createGain();

        osc1.type = "sine";
        osc2.type = "triangle";
        osc1.frequency.setValueAtTime(n.fStart, s);
        osc1.frequency.exponentialRampToValueAtTime(n.fEnd, s + n.dur);
        osc2.frequency.setValueAtTime(n.fStart, s);
        osc2.frequency.exponentialRampToValueAtTime(n.fEnd, s + n.dur);

        lp.type = "lowpass";
        lp.frequency.setValueAtTime(760 * p, s);
        g2.gain.setValueAtTime(0.22, s);

        g.gain.setValueAtTime(0.0001, s);
        g.gain.linearRampToValueAtTime(n.peak, s + 0.024);
        g.gain.setValueAtTime(n.peak * 0.88, s + n.dur * 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, s + n.dur);

        osc1.connect(lp);
        osc2.connect(g2);
        g2.connect(lp);
        lp.connect(g);
        g.connect(bus);

        osc1.start(s);
        osc2.start(s);
        osc1.stop(s + n.dur + 0.02);
        osc2.stop(s + n.dur + 0.02);

        this.addNoiseBurst(ctx, bus, s, n.dur * 0.7, 540 * p, 2.2, 0.05);
      });
    }

    // 11) 알콩달콩 미니 앵무새 (복숭아 코랄 1.0 / 연노랑 1.16): 경쾌한 2연타 "짹짹!"
    synthLovebird(ctx, t0, p, d, colorPitch) {
      const bus = this.createMasterBus(ctx, t0, 0.25 * d);
      for (let i = 0; i < 2; i += 1) {
        const s = t0 + i * 0.095 * d;
        const dur = 0.068 * d;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";

        const base = (i === 0 ? 1120 : 1240) * colorPitch * p;
        osc.frequency.setValueAtTime(base * 0.88, s);
        osc.frequency.exponentialRampToValueAtTime(base * 1.32, s + 0.025 * d);
        osc.frequency.exponentialRampToValueAtTime(base * 0.96, s + dur);

        g.gain.setValueAtTime(0.0001, s);
        g.gain.linearRampToValueAtTime(0.32, s + 0.007);
        g.gain.exponentialRampToValueAtTime(0.0001, s + dur);

        osc.connect(g);
        g.connect(bus);
        osc.start(s);
        osc.stop(s + dur + 0.015);
      }
    }

    // 12) 포동포동 아기 판다 (id: fennec_fox 저장 호환): 부드러운 sine 기반 중저음~중음대 포근한 "몽글/뿅"
    synthFennec(ctx, t0, p, d) {
      const dur = 0.21 * d;
      const bus = this.createMasterBus(ctx, t0, dur + 0.04);

      const oscMain = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const subMix = ctx.createGain();
      const g = ctx.createGain();

      oscMain.type = "sine";
      oscSub.type = "sine";

      // 220Hz~380Hz 대역에서 둥글게 감기는 짧은 피치 슬라이드 (몽글~뿅)
      const fStart = 235 * p;
      const fPeak = 355 * p;
      const fEnd = 295 * p;
      oscMain.frequency.setValueAtTime(fStart, t0);
      oscMain.frequency.exponentialRampToValueAtTime(fPeak, t0 + 0.085 * d);
      oscMain.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);

      oscSub.frequency.setValueAtTime(fStart * 0.5, t0);
      oscSub.frequency.exponentialRampToValueAtTime(fPeak * 0.5, t0 + 0.085 * d);
      oscSub.frequency.exponentialRampToValueAtTime(fEnd * 0.5, t0 + dur);

      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1100, t0);
      lp.Q.setValueAtTime(0.7, t0);

      subMix.gain.setValueAtTime(0.18, t0);

      // 날카롭지 않은 부드러운 어택·릴리즈 엔벨로프 (다른 동물 효과음과 균형 맞는 볼륨)
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.56, t0 + 0.022);
      g.gain.setValueAtTime(0.50, t0 + 0.085 * d);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      oscMain.connect(lp);
      oscSub.connect(subMix);
      subMix.connect(lp);
      lp.connect(g);
      g.connect(bus);

      oscMain.start(t0);
      oscSub.start(t0);
      oscMain.stop(t0 + dur + 0.02);
      oscSub.stop(t0 + dur + 0.02);
    }
  }

  PetFocus.ANIMAL_SOUND_KEYS = ANIMAL_KEY_MAP;
  PetFocus.animalSounds = new AnimalSoundEngine();
})(window);
