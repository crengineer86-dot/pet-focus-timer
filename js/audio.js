/**
 * Web Audio API(OfflineAudioContext) 기반 순수 코드 생성 24초 스테레오 환경음(ASMR) 6종 & 효과음 모듈
 * - 외부 음원 파일 없이 최초 재생 시 1회 24초 고품질 스테레오 WAV 루프를 생성·캐싱해 <audio loop>로 재생
 * - 2초 이퀄파워 크로스페이드(무이음새 루프), 4.5kHz 이상 고주파 감쇠 마스터 웜스 EQ,
 *   체감 음량 균일화(RMS 노멀라이즈), 0.6초 부드러운 페이드인/아웃 적용
 * - 모드: 백색모드(white), 보슬비(rain), 바람(wind), 장작(fire), 새소리(birds), 귀뚜라미(cricket)
 */
(function (global) {
  const PetFocus = (global.PetFocus = global.PetFocus || {});

  const LOOP_DURATION_SEC = 24;
  const CROSSFADE_SEC = 2.0;
  const RENDER_DURATION_SEC = LOOP_DURATION_SEC + CROSSFADE_SEC;
  const SAMPLE_RATE = 44100;
  const FADE_RAMP_MS = 600;
  const DEFAULT_MASTER_VOLUME = 0.58;

  const SOUND_MODES = {
    white: {
      id: "white",
      label: "백색모드",
      desc: "부드러운 저음 위주 배경 소음",
      toastOn: "🎧 백색모드(잔잔한 배경 소음)를 재생해요",
      targetRms: 0.072,
      playbackVol: 0.58
    },
    rain: {
      id: "rain",
      label: "빗소리",
      toastOn: "🌧️ 빗소리 ASMR을 재생해요",
      targetRms: 0.076,
      playbackVol: 0.62
    },
    wind: {
      id: "wind",
      label: "바람",
      toastOn: "🍃 바람 ASMR을 재생해요",
      targetRms: 0.072,
      playbackVol: 0.6
    },
    fire: {
      id: "fire",
      label: "장작",
      toastOn: "🔥 장작 ASMR을 재생해요",
      targetRms: 0.078,
      playbackVol: 0.64
    },
    birds: {
      id: "birds",
      label: "새소리",
      toastOn: "🐦 숲속 새소리 ASMR을 재생해요",
      targetRms: 0.068,
      playbackVol: 0.6
    },
    cricket: {
      id: "cricket",
      label: "귀뚜라미",
      toastOn: "🦗 고요한 밤 귀뚜라미 ASMR을 재생해요",
      targetRms: 0.066,
      playbackVol: 0.6
    }
  };

  /* =========================================================================
     [순수 DSP 유틸리티: 스테레오 핑크/브라운 노이즈, 부드러운 잔향 IR, WAV 인코더]
     ========================================================================= */

  function createPinkNoiseBuffer(ctx, durationSec) {
    const length = Math.ceil(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  function createBrownNoiseBuffer(ctx, durationSec) {
    const length = Math.ceil(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        out[i] = lastOut * 3.1;
      }
    }
    return buffer;
  }

  function createWhiteNoiseBuffer(ctx, durationSec) {
    const length = Math.ceil(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        out[i] = Math.random() * 2 - 1;
      }
    }
    return buffer;
  }

  function createSoftReverbIR(ctx, durationSec = 1.5, decay = 2.8) {
    const length = Math.ceil(ctx.sampleRate * durationSec);
    const ir = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const raw = (Math.random() * 2 - 1) * env;
        // 1-pole 저역 통과로 따뜻하고 먼 잔향 질감 생성
        lp = lp + 0.22 * (raw - lp);
        out[i] = lp;
      }
    }
    return ir;
  }

  function createStereoPanner(ctx, panVal) {
    if (typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, panVal));
      return p;
    }
    // 구형 WebKit 폴백
    const g = ctx.createGain();
    return g;
  }

  /**
   * 26초 렌더 버퍼의 끝 2초와 시작 2초를 이퀄파워(cos/sin) 크로스페이드해
   * 완벽하게 이음새 없는 24초 스테레오 버퍼로 가공하고 체감 음량(RMS)을 균일화합니다.
   */
  function finalizeSeamlessLoop(renderedBuffer, targetRms = 0.092) {
    const sr = renderedBuffer.sampleRate;
    const loopSamples = Math.floor(LOOP_DURATION_SEC * sr);
    const xfadeSamples = Math.min(
      Math.floor(CROSSFADE_SEC * sr),
      renderedBuffer.length - loopSamples
    );
    const numCh = renderedBuffer.numberOfChannels;
    const channels = [];

    let sumSq = 0;
    let totalCount = 0;

    for (let ch = 0; ch < numCh; ch++) {
      const src = renderedBuffer.getChannelData(ch);
      const dst = new Float32Array(loopSamples);
      dst.set(src.subarray(0, loopSamples));

      if (xfadeSamples > 0) {
        for (let i = 0; i < xfadeSamples; i++) {
          const t = i / xfadeSamples;
          const fadeIn = Math.sin(t * Math.PI * 0.5);
          const fadeOut = Math.cos(t * Math.PI * 0.5);
          dst[i] = src[i] * fadeIn + src[loopSamples + i] * fadeOut;
        }
      }

      for (let i = 0; i < loopSamples; i++) {
        const v = dst[i];
        sumSq += v * v;
      }
      totalCount += loopSamples;
      channels.push(dst);
    }

    // 체감 음량(RMS) 균일화 + 부드러운 tanh 피크 리미팅
    const currentRms = Math.sqrt(sumSq / Math.max(1, totalCount));
    const gainScale = currentRms > 1e-5 ? Math.min(4.2, targetRms / currentRms) : 1.0;

    for (let ch = 0; ch < numCh; ch++) {
      const arr = channels[ch];
      for (let i = 0; i < loopSamples; i++) {
        let v = arr[i] * gainScale;
        if (Math.abs(v) > 0.72) {
          v = Math.tanh(v * 1.15) * 0.84;
        }
        arr[i] = Math.max(-0.95, Math.min(0.95, v));
      }
    }

    return { channels, sampleRate: sr, length: loopSamples };
  }

  function encodeStereoWavBlobUrl(channels, sampleRate) {
    const numChannels = channels.length;
    const numSamples = channels[0].length;
    const bytesPerSample = 2;
    const blockAlign = numChannels * bytesPerSample;
    const dataSize = numSamples * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // AudioFormat = PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true); // BitsPerSample
    writeStr(36, "data");
    view.setUint32(40, dataSize, true);

    let offset = 44;
    const left = channels[0];
    const right = numChannels > 1 ? channels[1] : channels[0];
    for (let i = 0; i < numSamples; i++) {
      const sL = Math.max(-1, Math.min(1, left[i]));
      const sR = Math.max(-1, Math.min(1, right[i]));
      view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7fff, true);
      offset += 2;
      view.setInt16(offset, sR < 0 ? sR * 0x8000 : sR * 0x7fff, true);
      offset += 2;
    }

    const blob = new Blob([buffer], { type: "audio/wav" });
    return URL.createObjectURL(blob);
  }

  /**
   * 공통 마스터 웜스 체인:
   * - 36Hz 이하 초저역 정리 + 180Hz 따뜻한 저음 보강 + 2.8kHz 2단 로우패스로
   *   디지털 지지직거림·치찰음·귀 아픈 고주파를 부드럽게 감쇠
   */
  function createMasterWarmthChain(ctx) {
    const subCut = ctx.createBiquadFilter();
    subCut.type = "highpass";
    subCut.frequency.value = 36;
    subCut.Q.value = 0.7;

    const warmLowShelf = ctx.createBiquadFilter();
    warmLowShelf.type = "lowshelf";
    warmLowShelf.frequency.value = 180;
    warmLowShelf.gain.value = 2.0;

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = "highshelf";
    highShelf.frequency.value = 2200;
    highShelf.gain.value = -7.5;

    const warmthLp1 = ctx.createBiquadFilter();
    warmthLp1.type = "lowpass";
    warmthLp1.frequency.value = 2850;
    warmthLp1.Q.value = 0.6;

    const warmthLp2 = ctx.createBiquadFilter();
    warmthLp2.type = "lowpass";
    warmthLp2.frequency.value = 3100;
    warmthLp2.Q.value = 0.6;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.88;

    subCut.connect(warmLowShelf);
    warmLowShelf.connect(highShelf);
    highShelf.connect(warmthLp1);
    warmthLp1.connect(warmthLp2);
    warmthLp2.connect(masterGain);
    masterGain.connect(ctx.destination);

    return subCut;
  }

  /* =========================================================================
     [트랙별 24초 고품질 스테레오 신스 그래프 (OfflineAudioContext)]
     ========================================================================= */

  // 0) 백색모드: 날카로운 화이트 노이즈 배제, 브라운(72%) + 핑크(28%) 저음 위주 포근한 잔잔함
  function buildWhiteTrack(ctx, masterIn) {
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = createBrownNoiseBuffer(ctx, RENDER_DURATION_SEC);

    const pinkSrc = ctx.createBufferSource();
    pinkSrc.buffer = createPinkNoiseBuffer(ctx, RENDER_DURATION_SEC);

    const brownGain = ctx.createGain();
    brownGain.gain.value = 0.72;
    const pinkGain = ctx.createGain();
    pinkGain.gain.value = 0.28;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 55;
    hp.Q.value = 0.65;

    const lp1 = ctx.createBiquadFilter();
    lp1.type = "lowpass";
    lp1.frequency.value = 680;
    lp1.Q.value = 0.62;

    const lp2 = ctx.createBiquadFilter();
    lp2.type = "lowpass";
    lp2.frequency.value = 820;
    lp2.Q.value = 0.6;

    brownSrc.connect(brownGain);
    pinkSrc.connect(pinkGain);
    brownGain.connect(hp);
    pinkGain.connect(hp);
    hp.connect(lp1);
    lp1.connect(lp2);
    lp2.connect(masterIn);

    brownSrc.start(0);
    pinkSrc.start(0);
  }

  // 1) 빗소리: 폭우·바람 노이즈 최소화 + 창문에 톡톡 떨어지는 잔잔하고 따뜻한 빗방울
  function buildRainTrack(ctx, masterIn) {
    // 얕고 포근한 원거리 빗줄기 배경 (브라운+핑크 혼합, LP 1100Hz로 치찰음 제거)
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = createBrownNoiseBuffer(ctx, RENDER_DURATION_SEC);
    const pinkSrc = ctx.createBufferSource();
    pinkSrc.buffer = createPinkNoiseBuffer(ctx, RENDER_DURATION_SEC);

    const bGain = ctx.createGain();
    bGain.gain.value = 0.55;
    const pGain = ctx.createGain();
    pGain.gain.value = 0.36;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 210;
    hp.Q.value = 0.68;

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1120;
    lp.Q.value = 0.62;

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.42, 0);
    let t = 0;
    while (t < RENDER_DURATION_SEC) {
      const step = 3.6 + Math.random() * 3.8;
      t += step;
      bedGain.gain.linearRampToValueAtTime(
        0.38 + Math.random() * 0.09,
        Math.min(RENDER_DURATION_SEC, t)
      );
    }

    brownSrc.connect(bGain);
    pinkSrc.connect(pGain);
    bGain.connect(hp);
    pGain.connect(hp);
    hp.connect(lp);
    lp.connect(bedGain);
    bedGain.connect(masterIn);
    brownSrc.start(0);
    pinkSrc.start(0);

    // 창문·처마에 톡톡 떨어지는 따뜻한 빗방울 레이어 (핑크 노이즈 기반, 700~1550Hz 부드러운 감쇠)
    const dropNoiseBuf = createPinkNoiseBuffer(ctx, 0.12);
    const dropCount = 96;
    for (let i = 0; i < dropCount; i++) {
      const startTime = Math.random() * (RENDER_DURATION_SEC - 0.15);
      const dur = 0.022 + Math.random() * 0.036;
      const src = ctx.createBufferSource();
      src.buffer = dropNoiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 720 + Math.random() * 820;
      bp.Q.value = 1.5 + Math.random() * 1.4;

      const g = ctx.createGain();
      const peak = 0.065 + Math.random() * 0.095;
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(peak, startTime + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      const pan = createStereoPanner(ctx, (Math.random() * 2 - 1) * 0.78);

      src.connect(bp);
      bp.connect(g);
      g.connect(pan);
      pan.connect(masterIn);

      src.start(startTime, Math.random() * 0.04, dur + 0.015);

      // 간헐적인 창유리 톡- 물방울 공명 (38% 확률, 아주 부드러운 중저음)
      if (Math.random() < 0.38) {
        const tapOsc = ctx.createOscillator();
        tapOsc.type = "sine";
        const fTap = 430 + Math.random() * 290;
        tapOsc.frequency.setValueAtTime(fTap * 1.12, startTime);
        tapOsc.frequency.exponentialRampToValueAtTime(fTap * 0.85, startTime + 0.038);

        const tapGain = ctx.createGain();
        tapGain.gain.setValueAtTime(0.0001, startTime);
        tapGain.gain.linearRampToValueAtTime(0.022 + Math.random() * 0.018, startTime + 0.004);
        tapGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.042);

        tapOsc.connect(tapGain);
        tapGain.connect(pan);
        tapOsc.start(startTime);
        tapOsc.stop(startTime + 0.048);
      }
    }
  }

  // 2) 바람: 거친 쉭쉭 고음 제거, 멀리서 잔잔히 스치는 저중역(160~380Hz) 산들바람
  function buildWindTrack(ctx, masterIn) {
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = createBrownNoiseBuffer(ctx, RENDER_DURATION_SEC);
    const pinkSrc = ctx.createBufferSource();
    pinkSrc.buffer = createPinkNoiseBuffer(ctx, RENDER_DURATION_SEC);

    const bGain = ctx.createGain();
    bGain.gain.value = 0.85;
    const pGain = ctx.createGain();
    pGain.gain.value = 0.16;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.05;
    bp.frequency.setValueAtTime(220, 0);

    const windLp = ctx.createBiquadFilter();
    windLp.type = "lowpass";
    windLp.frequency.value = 480;
    windLp.Q.value = 0.6;

    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.36, 0);

    // 8~12초 주기의 완만하고 차분한 원거리 바람결 곡선 (160Hz <-> 380Hz)
    let cursor = 0;
    while (cursor < RENDER_DURATION_SEC) {
      const riseDur = 3.6 + Math.random() * 2.4;
      const fallDur = 4.4 + Math.random() * 2.8;
      const peakFreq = 290 + Math.random() * 90; // ~290..380Hz
      const troughFreq = 160 + Math.random() * 55; // ~160..215Hz
      const peakAmp = 0.56 + Math.random() * 0.18;
      const troughAmp = 0.24 + Math.random() * 0.1;

      const tPeak = Math.min(RENDER_DURATION_SEC, cursor + riseDur);
      bp.frequency.exponentialRampToValueAtTime(peakFreq, tPeak);
      windGain.gain.linearRampToValueAtTime(peakAmp, tPeak);

      const tFall = Math.min(RENDER_DURATION_SEC, tPeak + fallDur);
      bp.frequency.exponentialRampToValueAtTime(troughFreq, tFall);
      windGain.gain.linearRampToValueAtTime(troughAmp, tFall);

      cursor = tFall;
    }

    brownSrc.connect(bGain);
    pinkSrc.connect(pGain);
    bGain.connect(bp);
    pGain.connect(bp);
    bp.connect(windLp);
    windLp.connect(windGain);
    windGain.connect(masterIn);

    brownSrc.start(0);
    pinkSrc.start(0);
  }

  // 3) 장작: 바람 같은 배경 노이즈 대폭 축소 + 따뜻한 저음 화로 울림 + 자연스러운 나무 타닥타닥 크래클
  function buildFireTrack(ctx, masterIn) {
    // Layer 1: 낮고 포근한 화로 저음 울림 (LP 135Hz)
    const rumbleSrc = ctx.createBufferSource();
    rumbleSrc.buffer = createBrownNoiseBuffer(ctx, RENDER_DURATION_SEC);
    const rumbleLp = ctx.createBiquadFilter();
    rumbleLp.type = "lowpass";
    rumbleLp.frequency.value = 135;
    rumbleLp.Q.value = 0.7;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.62;

    rumbleSrc.connect(rumbleLp);
    rumbleLp.connect(rumbleGain);
    rumbleGain.connect(masterIn);
    rumbleSrc.start(0);

    // Layer 2: 아주 미세한 불씨 일렁임 (바람 소리 느낌 제거)
    const emberSrc = ctx.createBufferSource();
    emberSrc.buffer = createBrownNoiseBuffer(ctx, RENDER_DURATION_SEC);
    const emberBp = ctx.createBiquadFilter();
    emberBp.type = "bandpass";
    emberBp.frequency.setValueAtTime(260, 0);
    emberBp.Q.value = 1.1;
    const emberGain = ctx.createGain();
    emberGain.gain.setValueAtTime(0.06, 0);

    let ft = 0;
    while (ft < RENDER_DURATION_SEC) {
      ft += 1.4 + Math.random() * 1.8;
      const tNext = Math.min(RENDER_DURATION_SEC, ft);
      emberBp.frequency.exponentialRampToValueAtTime(210 + Math.random() * 110, tNext);
      emberGain.gain.linearRampToValueAtTime(0.04 + Math.random() * 0.04, tNext);
    }

    emberSrc.connect(emberBp);
    emberBp.connect(emberGain);
    emberGain.connect(masterIn);
    emberSrc.start(0);

    // Layer 3: 따뜻한 나무 타닥·탁탁 크래클 (핑크 노이즈 기반, 귀 찌르는 3kHz+ 고음 차단)
    const crackleBuf = createPinkNoiseBuffer(ctx, 0.08);
    let ct = 0.18;
    while (ct < RENDER_DURATION_SEC - 0.18) {
      const clusterCount = Math.random() < 0.42 ? 2 + Math.floor(Math.random() * 2) : 1;
      for (let k = 0; k < clusterCount; k++) {
        const t0 = ct + k * (0.045 + Math.random() * 0.11);
        if (t0 >= RENDER_DURATION_SEC - 0.1) break;

        const isDeepWoodPop = Math.random() < 0.34;
        const dur = isDeepWoodPop ? 0.018 + Math.random() * 0.014 : 0.008 + Math.random() * 0.014;
        const src = ctx.createBufferSource();
        src.buffer = crackleBuf;

        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = isDeepWoodPop
          ? 420 + Math.random() * 320
          : 980 + Math.random() * 1080;
        bp.Q.value = isDeepWoodPop ? 1.6 : 1.5 + Math.random() * 1.5;

        const g = ctx.createGain();
        const amp = (isDeepWoodPop ? 0.28 : 0.2) + Math.random() * 0.2;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(amp, t0 + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        const pan = createStereoPanner(ctx, (Math.random() * 2 - 1) * 0.66);
        src.connect(bp);
        bp.connect(g);
        g.connect(pan);
        pan.connect(masterIn);

        src.start(t0, Math.random() * 0.03, dur + 0.015);
      }

      ct += 0.26 + Math.random() * 0.92;
    }
  }

  // 4) 새소리: 날카로운 고음 전자음 제거, 중음역대(1150~1900Hz) 부드러운 플루트 톤 + 여유로운 간격
  function buildBirdsTrack(ctx, masterIn) {
    // 아주 잔잔한 숲속 저역 공기감 (바람 치찰음 없음)
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = createBrownNoiseBuffer(ctx, RENDER_DURATION_SEC);
    const airLp = ctx.createBiquadFilter();
    airLp.type = "lowpass";
    airLp.frequency.value = 380;
    airLp.Q.value = 0.65;
    const airGain = ctx.createGain();
    airGain.gain.value = 0.065;
    airSrc.connect(airLp);
    airLp.connect(airGain);
    airGain.connect(masterIn);
    airSrc.start(0);

    // 창밖 원거리감 + 따뜻한 잔향 버스 (2150Hz 이상 감쇠)
    const birdBus = ctx.createGain();
    birdBus.gain.value = 1.0;

    const birdLp = ctx.createBiquadFilter();
    birdLp.type = "lowpass";
    birdLp.frequency.value = 2150;
    birdLp.Q.value = 0.65;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.48;

    const convolver = ctx.createConvolver();
    convolver.buffer = createSoftReverbIR(ctx, 1.85, 2.5);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.54;

    birdBus.connect(birdLp);
    birdLp.connect(dryGain);
    birdLp.connect(convolver);
    convolver.connect(wetGain);
    dryGain.connect(masterIn);
    wetGain.connect(masterIn);

    // 4.5~7.2초의 여유로운 간격으로 부드러운 중음역 2~3음절 지저귐
    let cursor = 1.8 + Math.random() * 1.4;
    while (cursor < RENDER_DURATION_SEC - 3.2) {
      const baseFreq = 1180 + Math.random() * 580; // 1180~1760Hz 편안한 중음역
      const noteCount = Math.random() < 0.6 ? 2 : 3;
      const panVal = (Math.random() * 2 - 1) * 0.62;
      const panNode = createStereoPanner(ctx, panVal);
      panNode.connect(birdBus);

      let noteTime = cursor;
      for (let n = 0; n < noteCount; n++) {
        const noteDur = 0.14 + Math.random() * 0.07;
        const pitchMult =
          n === 1 ? 1.06 + Math.random() * 0.08 : n === 2 ? 0.93 + Math.random() * 0.06 : 1.0;
        const f0 = Math.min(1880, baseFreq * pitchMult);
        const fPeak = Math.min(1980, f0 * (1.06 + Math.random() * 0.06));
        const fEnd = Math.max(1060, f0 * (0.9 + Math.random() * 0.05));

        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f0, noteTime);
        osc.frequency.exponentialRampToValueAtTime(fPeak, noteTime + noteDur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(fEnd, noteTime + noteDur);

        // 삼각파의 부드러운 배음만 남기는 개별 로우패스
        const toneLp = ctx.createBiquadFilter();
        toneLp.type = "lowpass";
        toneLp.frequency.value = f0 * 1.35;
        toneLp.Q.value = 0.6;

        const g = ctx.createGain();
        const peakAmp = 0.095 + Math.random() * 0.04;
        g.gain.setValueAtTime(0.0001, noteTime);
        g.gain.linearRampToValueAtTime(peakAmp, noteTime + 0.036);
        g.gain.exponentialRampToValueAtTime(0.0001, noteTime + noteDur);

        osc.connect(toneLp);
        toneLp.connect(g);
        g.connect(panNode);

        osc.start(noteTime);
        osc.stop(noteTime + noteDur + 0.025);

        noteTime += noteDur + 0.075 + Math.random() * 0.065;
      }

      // 4.5~7.2초 여유로운 숲속 여백
      cursor = noteTime + 4.5 + Math.random() * 2.7;
    }
  }

  // 5) 귀뚜라미: 휘파람 같은 단조 사인파 제거, 멀리서 잔잔히 들리는 자연스러운 밤 풀벌레 펄스 리듬
  function buildCricketTrack(ctx, masterIn) {
    // 고요한 밤공기 저역 배경음
    const nightSrc = ctx.createBufferSource();
    nightSrc.buffer = createBrownNoiseBuffer(ctx, RENDER_DURATION_SEC);
    const nightLp = ctx.createBiquadFilter();
    nightLp.type = "lowpass";
    nightLp.frequency.value = 240;
    nightLp.Q.value = 0.68;
    const nightGain = ctx.createGain();
    nightGain.gain.value = 0.1;
    nightSrc.connect(nightLp);
    nightLp.connect(nightGain);
    nightGain.connect(masterIn);
    nightSrc.start(0);

    // 먼 풀숲 거리감 + 따뜻한 잔향 버스 (2500Hz 이상 감쇠해 귀 시림 제거)
    const cricketBus = ctx.createGain();
    cricketBus.gain.value = 1.0;

    const cricketLp = ctx.createBiquadFilter();
    cricketLp.type = "lowpass";
    cricketLp.frequency.value = 2450;
    cricketLp.Q.value = 0.65;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.36;

    const convolver = ctx.createConvolver();
    convolver.buffer = createSoftReverbIR(ctx, 1.65, 2.7);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.56;

    cricketBus.connect(cricketLp);
    cricketLp.connect(dryGain);
    cricketLp.connect(convolver);
    convolver.connect(wetGain);
    dryGain.connect(masterIn);
    wetGain.connect(masterIn);

    // 멀리 좌우 풀숲에서 번갈아 들리는 잔잔한 귀뚜라미 리듬 (2180~2420Hz 부드러운 음역)
    const crickets = [
      { freq: 2220, pan: -0.56 },
      { freq: 2380, pan: 0.58 }
    ];

    let cursor = 1.3 + Math.random() * 1.1;
    let voiceIdx = 0;

    while (cursor < RENDER_DURATION_SEC - 2.8) {
      const voice = crickets[voiceIdx % crickets.length];
      voiceIdx += 1;

      const panNode = createStereoPanner(ctx, voice.pan + (Math.random() - 0.5) * 0.14);
      panNode.connect(cricketBus);

      const syllables = 3 + (Math.random() < 0.4 ? 1 : 0); // 3~4회 '귀뚤-귀뚤-귀뚤'
      const baseFreq = voice.freq + (Math.random() - 0.5) * 55;
      const baseAmp = 0.048 + Math.random() * 0.018;

      let st = cursor;
      for (let s = 0; s < syllables; s++) {
        // 각 음절을 3개의 부드러운 짧은 날개 마찰 펄스로 분절 (연속 휘파람 느낌 제거)
        const pulses = 3;
        for (let p = 0; p < pulses; p++) {
          const pStart = st + p * 0.042;
          const pDur = 0.024;
          const pFreq = baseFreq + (p === 1 ? 18 : 0);

          const oscA = ctx.createOscillator();
          oscA.type = "sine";
          oscA.frequency.setValueAtTime(pFreq, pStart);

          const oscB = ctx.createOscillator();
          oscB.type = "sine";
          oscB.frequency.setValueAtTime(pFreq * 1.007, pStart); // 미세한 자연 코러스

          const g = ctx.createGain();
          const pulseAmp = baseAmp * (p === 1 ? 1.0 : 0.78);
          g.gain.setValueAtTime(0.0001, pStart);
          g.gain.linearRampToValueAtTime(pulseAmp, pStart + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, pStart + pDur);

          oscA.connect(g);
          oscB.connect(g);
          g.connect(panNode);

          oscA.start(pStart);
          oscA.stop(pStart + pDur + 0.008);
          oscB.start(pStart);
          oscB.stop(pStart + pDur + 0.008);
        }

        st += 0.195 + Math.random() * 0.035;
      }

      // 2.2~4.2초의 고요한 밤 휴지기
      cursor = st + 2.2 + Math.random() * 2.0;
    }
  }

  /* =========================================================================
     [HealingAudioEngine: 24초 WAV 루프 캐싱 + <audio loop> 재생 + 효과음]
     ========================================================================= */

  class HealingAudioEngine {
    constructor() {
      this.ctx = null;
      this.isPlayingAsmr = false;
      this.currentModeId = null; // 'white' | 'rain' | 'wind' | 'fire' | 'birds' | 'cricket' | null
      this.masterVolume = DEFAULT_MASTER_VOLUME;

      // 모드별 24초 WAV Blob URL 캐시 & 진행 중 렌더 프라미스
      this.blobUrlCache = {};
      this.pendingRenders = {};
      this.activeAudioEl = null;
      this.activeFadeRaf = null;
      this.playToken = 0;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    }

    async getOrCreateLoopUrl(modeId) {
      if (this.blobUrlCache[modeId]) {
        return this.blobUrlCache[modeId];
      }
      if (this.pendingRenders[modeId]) {
        return this.pendingRenders[modeId];
      }

      const renderPromise = (async () => {
        const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!OfflineCtx) {
          throw new Error("OfflineAudioContext not supported");
        }

        const totalFrames = Math.ceil(SAMPLE_RATE * RENDER_DURATION_SEC);
        const offlineCtx = new OfflineCtx(2, totalFrames, SAMPLE_RATE);
        const masterIn = createMasterWarmthChain(offlineCtx);

        switch (modeId) {
          case "rain":
            buildRainTrack(offlineCtx, masterIn);
            break;
          case "wind":
            buildWindTrack(offlineCtx, masterIn);
            break;
          case "fire":
            buildFireTrack(offlineCtx, masterIn);
            break;
          case "birds":
            buildBirdsTrack(offlineCtx, masterIn);
            break;
          case "cricket":
            buildCricketTrack(offlineCtx, masterIn);
            break;
          case "white":
          default:
            buildWhiteTrack(offlineCtx, masterIn);
            break;
        }

        const rendered = await offlineCtx.startRendering();
        const mode = SOUND_MODES[modeId] || SOUND_MODES.rain;
        const { channels, sampleRate } = finalizeSeamlessLoop(rendered, mode.targetRms || 0.092);
        const blobUrl = encodeStereoWavBlobUrl(channels, sampleRate);
        this.blobUrlCache[modeId] = blobUrl;
        return blobUrl;
      })();

      this.pendingRenders[modeId] = renderPromise;
      try {
        return await renderPromise;
      } finally {
        delete this.pendingRenders[modeId];
      }
    }

    rampAudioVolume(audioEl, fromVol, toVol, durationMs, onDone) {
      if (!audioEl) {
        if (onDone) onDone();
        return null;
      }
      const startTime = performance.now();
      const clampedFrom = Math.max(0, Math.min(1, fromVol));
      const clampedTo = Math.max(0, Math.min(1, toVol));
      audioEl.volume = clampedFrom;

      const tick = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / Math.max(1, durationMs));
        // 부드러운 smoothstep 커브
        const eased = progress * progress * (3 - 2 * progress);
        const nextVol = clampedFrom + (clampedTo - clampedFrom) * eased;
        try {
          audioEl.volume = Math.max(0, Math.min(1, nextVol));
        } catch (_) {}

        if (progress < 1) {
          audioEl._fadeRaf = requestAnimationFrame(tick);
        } else {
          audioEl._fadeRaf = null;
          if (onDone) onDone();
        }
      };

      if (audioEl._fadeRaf) {
        cancelAnimationFrame(audioEl._fadeRaf);
      }
      audioEl._fadeRaf = requestAnimationFrame(tick);
      return audioEl._fadeRaf;
    }

    fadeOutAndReleaseAudio(audioEl) {
      if (!audioEl) return;
      if (audioEl._fadeRaf) {
        cancelAnimationFrame(audioEl._fadeRaf);
        audioEl._fadeRaf = null;
      }
      const curVol = typeof audioEl.volume === "number" ? audioEl.volume : 0;
      if (audioEl.paused || curVol <= 0.005) {
        try {
          audioEl.pause();
          audioEl.currentTime = 0;
        } catch (_) {}
        return;
      }
      this.rampAudioVolume(audioEl, curVol, 0, FADE_RAMP_MS, () => {
        try {
          audioEl.pause();
          audioEl.currentTime = 0;
        } catch (_) {}
      });
    }

    setVolume(vol) {
      const clamped = Math.max(0, Math.min(1, Number(vol)));
      if (!Number.isFinite(clamped)) return;
      this.masterVolume = clamped;
      if (this.activeAudioEl && this.isPlayingAsmr) {
        const mode = SOUND_MODES[this.currentModeId] || SOUND_MODES.rain;
        const target = Math.max(0, Math.min(1, (mode.playbackVol || 0.68) * this.masterVolume));
        this.activeAudioEl.volume = target;
      }
    }

    /**
     * 특정 소리 모드를 선택했을 때 호출
     * 이미 켜져 있는 동일 모드를 다시 누르면 꺼지고, 다른 모드를 누르면 해당 모드로 즉시 전환됩니다.
     */
    selectMode(modeId) {
      const mode = SOUND_MODES[modeId];
      if (!mode) return { playing: false, modeId: null, message: "ASMR 모드가 해제되었어요" };

      if (this.isPlayingAsmr && this.currentModeId === modeId) {
        this.stopAsmr();
        return {
          playing: false,
          modeId: null,
          message: "ASMR 모드가 해제되었어요"
        };
      }

      this.startAsmr(modeId);
      return {
        playing: true,
        modeId,
        message: mode.toastOn
      };
    }

    startAsmr(modeId = "rain") {
      const mode = SOUND_MODES[modeId] || SOUND_MODES.rain;
      this.ensureContext();

      // 기존 재생 중인 트랙은 0.6초 부드럽게 페이드아웃
      if (this.activeAudioEl) {
        this.fadeOutAndReleaseAudio(this.activeAudioEl);
        this.activeAudioEl = null;
      }

      this.playToken += 1;
      const token = this.playToken;
      this.isPlayingAsmr = true;
      this.currentModeId = mode.id;

      // 사용자 제스처 컨텍스트 안에서 <audio loop> 엘리먼트 즉시 생성
      const audioEl = new Audio();
      audioEl.loop = true;
      audioEl.preload = "auto";
      audioEl.playsInline = true;
      audioEl.volume = 0;
      this.activeAudioEl = audioEl;

      const targetVol = Math.max(
        0,
        Math.min(1, (mode.playbackVol || 0.68) * (this.masterVolume / DEFAULT_MASTER_VOLUME))
      );

      this.getOrCreateLoopUrl(mode.id)
        .then((blobUrl) => {
          if (token !== this.playToken || !this.isPlayingAsmr) return;
          audioEl.src = blobUrl;
          const playPromise = audioEl.play();
          if (playPromise && typeof playPromise.then === "function") {
            playPromise
              .then(() => {
                if (token !== this.playToken || !this.isPlayingAsmr) {
                  this.fadeOutAndReleaseAudio(audioEl);
                  return;
                }
                this.rampAudioVolume(audioEl, 0, targetVol, FADE_RAMP_MS);
              })
              .catch((err) => {
                console.warn("[AudioEngine] 오디오 재생 대기/차단:", err);
              });
          } else {
            this.rampAudioVolume(audioEl, 0, targetVol, FADE_RAMP_MS);
          }
        })
        .catch((err) => {
          console.warn("[AudioEngine] 24초 루프 생성 실패:", err);
        });
    }

    stopAsmr() {
      this.playToken += 1;
      if (this.activeAudioEl) {
        this.fadeOutAndReleaseAudio(this.activeAudioEl);
        this.activeAudioEl = null;
      }
      this.isPlayingAsmr = false;
      this.currentModeId = null;
    }

    getReactionNoiseBuffer() {
      if (!this.ctx) return null;
      if (this._reactionNoiseBuf && this._reactionNoiseBuf.sampleRate === this.ctx.sampleRate) {
        return this._reactionNoiseBuf;
      }
      const len = Math.floor(this.ctx.sampleRate * 0.65);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const out = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i += 1) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.22) * 1.35));
      }
      this._reactionNoiseBuf = buf;
      return buf;
    }

    createReactionBus(startTime, durationSec, cutoffHz = 3800) {
      const bus = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(cutoffHz, startTime);
      lp.Q.setValueAtTime(0.65, startTime);
      bus.gain.setValueAtTime(1.0, startTime);
      bus.gain.setValueAtTime(1.0, startTime + durationSec + 0.02);
      bus.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec + 0.07);
      bus.connect(lp);
      lp.connect(this.ctx.destination);
      return bus;
    }

    playPetReactionSound(type = "bark") {
      // 상단 '알림 · 방해금지' 3단계 모드 및 무음 설정 준수 (진동·무음 모드에서는 모든 효과음 완전 차단)
      if (PetFocus.feedbackEngine && PetFocus.feedbackEngine.getMode() !== "sound_vibrate") {
        this.lastReactionSound = { type, played: false, reason: "mode_muted", timestamp: Date.now() };
        return false;
      }
      if (PetFocus.storage?.state?.settings?.dndEnabled === true || this.isSfxMuted === true) {
        this.lastReactionSound = { type, played: false, reason: "muted", timestamp: Date.now() };
        return false;
      }

      // 연타 시 겹침·클리핑 방지를 위한 짧은 쿨다운 (115ms)
      const nowMs = Date.now();
      if (!this.reactionCooldownMap) this.reactionCooldownMap = new Map();
      const lastMs = this.reactionCooldownMap.get(type) || 0;
      if (nowMs - lastMs < 115) {
        this.lastReactionSound = { type, played: false, reason: "cooldown", timestamp: nowMs };
        return false;
      }
      this.reactionCooldownMap.set(type, nowMs);

      this.ensureContext();
      if (!this.ctx) return false;
      if (this.ctx.state === "suspended" && typeof this.ctx.resume === "function") {
        this.ctx.resume().catch(() => {});
      }

      const now = this.ctx.currentTime + 0.005;
      // 매 재생마다 자연스러운 ±6.5% 피치 · ±6% 길이 미세 랜덤 변주
      const p = 0.935 + Math.random() * 0.13;
      const d = 0.94 + Math.random() * 0.12;
      const noiseBuf = this.getReactionNoiseBuffer();

      const spawnNoise = (dest, s, dur, filterType, fStart, fEnd, q, peak) => {
        if (!noiseBuf) return;
        const src = this.ctx.createBufferSource();
        src.buffer = noiseBuf;
        const flt = this.ctx.createBiquadFilter();
        flt.type = filterType;
        flt.frequency.setValueAtTime(fStart, s);
        if (fEnd && fEnd !== fStart) {
          flt.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), s + dur);
        }
        flt.Q.setValueAtTime(q, s);
        const ng = this.ctx.createGain();
        const atk = Math.min(0.014, dur * 0.28);
        ng.gain.setValueAtTime(0.0001, s);
        ng.gain.linearRampToValueAtTime(peak, s + atk);
        ng.gain.exponentialRampToValueAtTime(0.0002, s + dur);
        src.connect(flt);
        flt.connect(ng);
        ng.connect(dest);
        src.start(s, Math.random() * 0.25, dur + 0.02);
      };

      if (type === "fireplace_on") {
        // [퀄리티 업] 미니 벽난로 점화음: 로우패스 화로 온기(낮은 불꽃 숨결) + 불규칙한 고주파 장작 타닥·타닥 임펄스
        const bus = this.createReactionBus(now, 0.34 * d, 4200);
        // 1) 은은한 화로 온기 (로우패스 브라운/핑크 불꽃 숨결)
        spawnNoise(bus, now, 0.29 * d, "lowpass", 340 * p, 190 * p, 0.75, 0.088);
        // 2) 따뜻한 저음 불꽃 swell
        const swell = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        swell.type = "sine";
        swell.frequency.setValueAtTime(148 * p, now);
        swell.frequency.exponentialRampToValueAtTime(225 * p, now + 0.10 * d);
        swell.frequency.exponentialRampToValueAtTime(175 * p, now + 0.24 * d);
        sg.gain.setValueAtTime(0.0001, now);
        sg.gain.linearRampToValueAtTime(0.036, now + 0.025);
        sg.gain.exponentialRampToValueAtTime(0.0002, now + 0.25 * d);
        swell.connect(sg);
        sg.connect(bus);
        swell.start(now);
        swell.stop(now + 0.27 * d);
        // 3) 아주 짧은 고주파 임펄스 노이즈 3~4회 (불규칙한 '타닥- 타닥' 장작 튀는 질감)
        const pops = 3 + (Math.random() < 0.45 ? 1 : 0);
        let cursor = now + 0.012;
        for (let i = 0; i < pops; i += 1) {
          const popDur = (0.011 + Math.random() * 0.013) * d;
          const popFreq = (1750 + Math.random() * 1450) * p;
          const popAmp = 0.045 + Math.random() * 0.032;
          spawnNoise(bus, cursor, popDur, "bandpass", popFreq, popFreq * 0.72, 2.2, popAmp);
          cursor += (0.042 + Math.random() * 0.068) * d;
        }
      } else if (type === "fireplace_off") {
        // 미니 벽난로 소등음: 따뜻한 화로 온기가 잔잔히 사그라드는 '스르르'
        const bus = this.createReactionBus(now, 0.26 * d, 2600);
        spawnNoise(bus, now, 0.23 * d, "lowpass", 620 * p, 175 * p, 0.7, 0.056);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(235 * p, now);
        o.frequency.exponentialRampToValueAtTime(145 * p, now + 0.19 * d);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.028, now + 0.016);
        g.gain.exponentialRampToValueAtTime(0.0002, now + 0.20 * d);
        o.connect(g);
        g.connect(bus);
        o.start(now);
        o.stop(now + 0.22 * d);
      } else if (type === "tennis_bounce") {
        // 통통 테니스공: 탄력 있고 맑은 '통- 통-' 바운스음 (2회, 두 번째는 살짝 작고 빠르게)
        const bus = this.createReactionBus(now, 0.28 * d, 3200);
        const hits = [
          { off: 0, f0: 365 * p, f1: 210 * p, dur: 0.105 * d, g: 0.072 },
          { off: 0.115 * d, f0: 410 * p, f1: 245 * p, dur: 0.082 * d, g: 0.048 }
        ];
        hits.forEach((h) => {
          const s = now + h.off;
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = "triangle";
          o.frequency.setValueAtTime(h.f0, s);
          o.frequency.exponentialRampToValueAtTime(h.f1, s + h.dur);
          g.gain.setValueAtTime(0.0001, s);
          g.gain.linearRampToValueAtTime(h.g, s + 0.007);
          g.gain.exponentialRampToValueAtTime(0.0002, s + h.dur);
          o.connect(g);
          g.connect(bus);
          o.start(s);
          o.stop(s + h.dur + 0.02);
          spawnNoise(bus, s, 0.022 * d, "bandpass", 1150 * p, 700 * p, 1.5, h.g * 0.45);
        });
      } else if (type === "wood_wheel") {
        // 우드 햄스터 쳇바퀴: 경쾌한 나무 회전음 '달그락/차르르' (부드럽게 감속하는 우드 클릭 4~5회)
        const count = 4 + (Math.random() < 0.5 ? 1 : 0);
        const bus = this.createReactionBus(now, 0.42 * d, 3000);
        let cursor = now;
        for (let i = 0; i < count; i += 1) {
          const stepGap = (0.042 + i * 0.018 + Math.random() * 0.008) * d;
          const decay = Math.pow(0.84, i);
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = "triangle";
          const f = (380 + (i % 2 === 0 ? 45 : -25) + Math.random() * 25) * p;
          o.frequency.setValueAtTime(f * 1.12, cursor);
          o.frequency.exponentialRampToValueAtTime(f * 0.78, cursor + 0.036 * d);
          g.gain.setValueAtTime(0.0001, cursor);
          g.gain.linearRampToValueAtTime(0.048 * decay, cursor + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0002, cursor + 0.042 * d);
          o.connect(g);
          g.connect(bus);
          o.start(cursor);
          o.stop(cursor + 0.05 * d);
          spawnNoise(bus, cursor, 0.018 * d, "bandpass", 1050 * p, 780 * p, 2.1, 0.035 * decay);
          cursor += stepGap;
        }
      } else if (type === "tunnel_rustle") {
        // 패브릭 펫 터널: 천과 속지가 가볍게 스치는 '바스락/사각' (HP+BP 필터 노이즈 짧은 2단 스윕)
        const bus = this.createReactionBus(now, 0.28 * d, 4200);
        const sweeps = [
          { off: 0, dur: 0.095 * d, f0: 1350 * p, f1: 2150 * p, amp: 0.052 },
          { off: 0.088 * d, dur: 0.125 * d, f0: 1950 * p, f1: 1180 * p, amp: 0.044 }
        ];
        sweeps.forEach((sw) => {
          if (!noiseBuf) return;
          const s = now + sw.off;
          const src = this.ctx.createBufferSource();
          src.buffer = noiseBuf;
          const hp = this.ctx.createBiquadFilter();
          hp.type = "highpass";
          hp.frequency.setValueAtTime(680 * p, s);
          const bp = this.ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(sw.f0, s);
          bp.frequency.exponentialRampToValueAtTime(sw.f1, s + sw.dur);
          bp.Q.setValueAtTime(1.65, s);
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.0001, s);
          ng.gain.linearRampToValueAtTime(sw.amp, s + 0.016);
          ng.gain.exponentialRampToValueAtTime(0.0002, s + sw.dur);
          src.connect(hp);
          hp.connect(bp);
          bp.connect(ng);
          ng.connect(bus);
          src.start(s, Math.random() * 0.2, sw.dur + 0.02);
        });
      } else if (type === "yarn_roll") {
        // 포근 털실 뭉치: 테니스공과 대비되는 먹먹하고 부드러운 '폭- 스윽' (낮은 LP 노이즈 + 부드러운 저음 텀프)
        const bus = this.createReactionBus(now, 0.28 * d, 1450);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(165 * p, now);
        o.frequency.exponentialRampToValueAtTime(92 * p, now + 0.095 * d);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.068, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0002, now + 0.11 * d);
        o.connect(g);
        g.connect(bus);
        o.start(now);
        o.stop(now + 0.13 * d);
        spawnNoise(bus, now + 0.02, 0.19 * d, "lowpass", 520 * p, 240 * p, 0.7, 0.056);
      } else if (type === "cushion_puff") {
        // 폭신폭신 베이지 방석: 솜방석을 손으로 톡 누르는 가볍고 푹신한 '폭-/푹-'
        const bus = this.createReactionBus(now, 0.24 * d, 1900);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(215 * p, now);
        o.frequency.exponentialRampToValueAtTime(125 * p, now + 0.105 * d);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.065, now + 0.014);
        g.gain.exponentialRampToValueAtTime(0.0002, now + 0.12 * d);
        o.connect(g);
        g.connect(bus);
        o.start(now);
        o.stop(now + 0.14 * d);
        spawnNoise(bus, now, 0.15 * d, "bandpass", 620 * p, 380 * p, 1.0, 0.052);
      } else if (type === "tent_canvas") {
        // 아늑한 텐트 숨숨집: 패브릭 터널보다 차분하고 두툼한 면 천막이 스치는 '사락-/쓱-'
        const bus = this.createReactionBus(now, 0.28 * d, 2400);
        spawnNoise(bus, now, 0.21 * d, "bandpass", 760 * p, 1080 * p, 1.25, 0.056);
        spawnNoise(bus, now + 0.045 * d, 0.18 * d, "lowpass", 540 * p, 310 * p, 0.7, 0.038);
      } else if (type === "pet_cot_press") {
        // 포근한 펫 코트: 원목 프레임 위 탄탄한 쿠션이 눌리는 단정하고 살짝 탄성 있는 쿠션음
        const bus = this.createReactionBus(now, 0.24 * d, 2600);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = "triangle";
        o.frequency.setValueAtTime(275 * p, now);
        o.frequency.exponentialRampToValueAtTime(170 * p, now + 0.085 * d);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.058, now + 0.009);
        g.gain.exponentialRampToValueAtTime(0.0002, now + 0.10 * d);
        o.connect(g);
        g.connect(bus);
        o.start(now);
        o.stop(now + 0.12 * d);
        // 원목 프레임 미세 목재 탭 + 팽팽한 캔버스 질감
        spawnNoise(bus, now, 0.065 * d, "bandpass", 920 * p, 640 * p, 1.8, 0.042);
      } else if (type === "sofa_sink") {
        // 포근 1인용 소파: 베이지 방석보다 한 톤 더 깊고 낮은 '푹-' 패브릭 소파음
        const bus = this.createReactionBus(now, 0.29 * d, 1400);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(148 * p, now);
        o.frequency.exponentialRampToValueAtTime(82 * p, now + 0.145 * d);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.075, now + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0002, now + 0.165 * d);
        o.connect(g);
        g.connect(bus);
        o.start(now);
        o.stop(now + 0.18 * d);
        spawnNoise(bus, now + 0.01, 0.21 * d, "lowpass", 440 * p, 210 * p, 0.75, 0.058);
      } else if (type === "lantern_ignite" || type === "lantern_off") {
        // 빈티지 캠핑 랜턴 전용 사운드: 공통 조명 '띵띵' 톤 완전 배제, '탁-' 레버/부싯돌 클릭 + 따뜻한 호롱불 점화음
        const bus = this.createReactionBus(now, 0.28 * d, 3400);
        const isOn = type === "lantern_ignite";
        // 1) 기계식 레버/부싯돌 '탁-' (짧은 필터 노이즈 임펄스 + 저음 바디 클릭)
        spawnNoise(bus, now, 0.016 * d, "bandpass", (isOn ? 1850 : 1350) * p, (isOn ? 920 : 680) * p, 2.4, 0.068);
        const thud = this.ctx.createOscillator();
        const tg = this.ctx.createGain();
        thud.type = "sine";
        thud.frequency.setValueAtTime((isOn ? 270 : 220) * p, now);
        thud.frequency.exponentialRampToValueAtTime(105 * p, now + 0.022 * d);
        tg.gain.setValueAtTime(0.0001, now);
        tg.gain.linearRampToValueAtTime(0.048, now + 0.0025);
        tg.gain.exponentialRampToValueAtTime(0.0002, now + 0.026 * d);
        thud.connect(tg);
        tg.connect(bus);
        thud.start(now);
        thud.stop(now + 0.032 * d);
        if (isOn) {
          // 2) 심지에 호롱불이 부드럽게 붙는 '화르륵/치익' 점화음
          spawnNoise(bus, now + 0.018, 0.16 * d, "bandpass", 1750 * p, 980 * p, 1.5, 0.056);
          spawnNoise(bus, now + 0.026, 0.19 * d, "lowpass", 460 * p, 210 * p, 0.75, 0.052);
        } else {
          // 소등 시 잔잔하게 꺼지는 '탁- 후~'
          spawnNoise(bus, now + 0.016, 0.14 * d, "lowpass", 520 * p, 190 * p, 0.7, 0.044);
        }
      } else if (type === "calendar_flip") {
        // 감성 탁상달력: 식물 바스락음과 완전히 구분되는 얇은 종이 한 장 '팔랑~' 넘김음
        const bus = this.createReactionBus(now, 0.25 * d, 5200);
        if (noiseBuf) {
          // 1) 종이 모서리가 가볍게 들리는 찰나의 '사각'
          const edgeSrc = this.ctx.createBufferSource();
          edgeSrc.buffer = noiseBuf;
          const edgeBp = this.ctx.createBiquadFilter();
          edgeBp.type = "bandpass";
          edgeBp.frequency.setValueAtTime(3200 * p, now);
          edgeBp.frequency.exponentialRampToValueAtTime(4300 * p, now + 0.032 * d);
          edgeBp.Q.setValueAtTime(2.6, now);
          const edgeG = this.ctx.createGain();
          edgeG.gain.setValueAtTime(0.0001, now);
          edgeG.gain.linearRampToValueAtTime(0.038, now + 0.006);
          edgeG.gain.exponentialRampToValueAtTime(0.0002, now + 0.042 * d);
          edgeSrc.connect(edgeBp);
          edgeBp.connect(edgeG);
          edgeG.connect(bus);
          edgeSrc.start(now, Math.random() * 0.18, 0.048 * d);

          // 2) 얇은 종이가 공기를 가르는 부드러운 '팔랑~' 스윕
          const flipStart = now + 0.032 * d;
          const flipSrc = this.ctx.createBufferSource();
          flipSrc.buffer = noiseBuf;
          const flipHp = this.ctx.createBiquadFilter();
          flipHp.type = "highpass";
          flipHp.frequency.setValueAtTime(1400 * p, flipStart);
          const flipBp = this.ctx.createBiquadFilter();
          flipBp.type = "bandpass";
          flipBp.frequency.setValueAtTime(1650 * p, flipStart);
          flipBp.frequency.exponentialRampToValueAtTime(3100 * p, flipStart + 0.052 * d);
          flipBp.frequency.exponentialRampToValueAtTime(1380 * p, flipStart + 0.135 * d);
          flipBp.Q.setValueAtTime(1.85, flipStart);
          const flipG = this.ctx.createGain();
          flipG.gain.setValueAtTime(0.0001, flipStart);
          flipG.gain.linearRampToValueAtTime(0.056, flipStart + 0.022 * d);
          flipG.gain.exponentialRampToValueAtTime(0.0002, flipStart + 0.145 * d);
          flipSrc.connect(flipHp);
          flipHp.connect(flipBp);
          flipBp.connect(flipG);
          flipG.connect(bus);
          flipSrc.start(flipStart, 0.22 + Math.random() * 0.2, 0.155 * d);
        }
        // 3) 넘어간 종이가 달력 받침에 가볍게 닿는 '톡' 착지음
        const landT = now + 0.125 * d;
        const landOsc = this.ctx.createOscillator();
        const landG = this.ctx.createGain();
        landOsc.type = "sine";
        landOsc.frequency.setValueAtTime(255 * p, landT);
        landOsc.frequency.exponentialRampToValueAtTime(145 * p, landT + 0.038 * d);
        landG.gain.setValueAtTime(0.0001, landT);
        landG.gain.linearRampToValueAtTime(0.032, landT + 0.005);
        landG.gain.exponentialRampToValueAtTime(0.0002, landT + 0.044 * d);
        landOsc.connect(landG);
        landG.connect(bus);
        landOsc.start(landT);
        landOsc.stop(landT + 0.052 * d);
      } else if (type === "candle_on") {
        // 따뜻한 아로마 캔들 점등: 심지에 불이 붙는 작고 부드러운 '치익-/톡'
        const bus = this.createReactionBus(now, 0.24 * d, 3600);
        spawnNoise(bus, now, 0.13 * d, "bandpass", 2100 * p, 1250 * p, 2.0, 0.046);
        const pop = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        pop.type = "sine";
        pop.frequency.setValueAtTime(340 * p, now + 0.04 * d);
        pop.frequency.exponentialRampToValueAtTime(230 * p, now + 0.11 * d);
        pg.gain.setValueAtTime(0.0001, now + 0.04 * d);
        pg.gain.linearRampToValueAtTime(0.038, now + 0.048 * d);
        pg.gain.exponentialRampToValueAtTime(0.0002, now + 0.12 * d);
        pop.connect(pg);
        pg.connect(bus);
        pop.start(now + 0.04 * d);
        pop.stop(now + 0.14 * d);
      } else if (type === "candle_off") {
        // 따뜻한 아로마 캔들 소등: 은은한 '후-' 촛불 끄는 숨결음
        const bus = this.createReactionBus(now, 0.28 * d, 2200);
        spawnNoise(bus, now, 0.22 * d, "bandpass", 880 * p, 420 * p, 1.35, 0.062);
        spawnNoise(bus, now + 0.02, 0.19 * d, "lowpass", 460 * p, 190 * p, 0.7, 0.036);
      } else if (type === "dreamcatcher_chime") {
        // 포근 드림캐처: 깃털과 구슬이 살랑거리는 맑고 은은한 '차랑-' 풍경음 (높은 배음 짧은 차임 3음)
        const bus = this.createReactionBus(now, 0.44 * d, 4600);
        const notes = [
          { off: 0, freq: 1318.5 * p, dur: 0.26 * d, g: 0.032 },
          { off: 0.052 * d, freq: 1568.0 * p, dur: 0.28 * d, g: 0.026 },
          { off: 0.108 * d, freq: 1975.5 * p, dur: 0.30 * d, g: 0.020 }
        ];
        notes.forEach((n) => {
          const s = now + n.off;
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = "sine";
          o.frequency.setValueAtTime(n.freq, s);
          g.gain.setValueAtTime(0.0001, s);
          g.gain.linearRampToValueAtTime(n.g, s + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0002, s + n.dur);
          o.connect(g);
          g.connect(bus);
          o.start(s);
          o.stop(s + n.dur + 0.02);
        });
        spawnNoise(bus, now, 0.14 * d, "bandpass", 2800 * p, 2200 * p, 2.5, 0.016);
      } else if (type === "clock_ticktock") {
        // 빈티지 아날로그 벽시계: 짧고 단정한 '똑딱' 시계음 (톤이 미세하게 다른 우드/메탈 클릭 2회)
        const bus = this.createReactionBus(now, 0.26 * d, 3600);
        const ticks = [
          { off: 0, f: 1120 * p, nf: 2150 * p, g: 0.052 },
          { off: 0.135 * d, f: 920 * p, nf: 1760 * p, g: 0.044 }
        ];
        ticks.forEach((tk) => {
          const s = now + tk.off;
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = "triangle";
          o.frequency.setValueAtTime(tk.f, s);
          o.frequency.exponentialRampToValueAtTime(tk.f * 0.58, s + 0.022 * d);
          g.gain.setValueAtTime(0.0001, s);
          g.gain.linearRampToValueAtTime(tk.g, s + 0.0025);
          g.gain.exponentialRampToValueAtTime(0.0002, s + 0.028 * d);
          o.connect(g);
          g.connect(bus);
          o.start(s);
          o.stop(s + 0.034 * d);
          spawnNoise(bus, s, 0.014 * d, "bandpass", tk.nf, tk.nf * 0.8, 2.6, tk.g * 0.65);
        });
      } else if (type === "terrarium_switch" || type === "terrarium_chime") {
        // 작은 숲 테라리움: 맑은 유리·물방울 느낌의 은은하고 투명한 스위치음
        const bus = this.createReactionBus(now, 0.32 * d, 4200);
        // 1) 투명한 물방울 톡- (부드러운 상향 sine)
        const drop = this.ctx.createOscillator();
        const dg = this.ctx.createGain();
        drop.type = "sine";
        drop.frequency.setValueAtTime(640 * p, now);
        drop.frequency.exponentialRampToValueAtTime(1180 * p, now + 0.075 * d);
        dg.gain.setValueAtTime(0.0001, now);
        dg.gain.linearRampToValueAtTime(0.044, now + 0.009);
        dg.gain.exponentialRampToValueAtTime(0.0002, now + 0.13 * d);
        drop.connect(dg);
        dg.connect(bus);
        drop.start(now);
        drop.stop(now + 0.15 * d);
        // 2) 맑은 유리 여운 (은은한 배음 sine)
        const glass = this.ctx.createOscillator();
        const gg = this.ctx.createGain();
        glass.type = "sine";
        glass.frequency.setValueAtTime(1568 * p, now + 0.038 * d);
        gg.gain.setValueAtTime(0.0001, now + 0.038 * d);
        gg.gain.linearRampToValueAtTime(0.024, now + 0.048 * d);
        gg.gain.exponentialRampToValueAtTime(0.0002, now + 0.25 * d);
        glass.connect(gg);
        gg.connect(bus);
        glass.start(now + 0.038 * d);
        glass.stop(now + 0.27 * d);
      } else if (type === "plant_rustle" || type === "olive_rustle") {
        // [식물 4종 공통음] 잎사귀가 바람·손길에 가볍게 스치는 맑고 산뜻한 '살랑/사각' (패브릭 터널보다 가볍고 산뜻한 고음역 필터 노이즈)
        const bus = this.createReactionBus(now, 0.30 * d, 4800);
        if (noiseBuf) {
          const src = this.ctx.createBufferSource();
          src.buffer = noiseBuf;
          const hp = this.ctx.createBiquadFilter();
          hp.type = "highpass";
          hp.frequency.setValueAtTime(1400 * p, now);
          const bp = this.ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(2350 * p, now);
          bp.frequency.exponentialRampToValueAtTime(3250 * p, now + 0.11 * d);
          bp.frequency.exponentialRampToValueAtTime(1950 * p, now + 0.24 * d);
          bp.Q.setValueAtTime(1.85, now);
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.0001, now);
          ng.gain.linearRampToValueAtTime(0.052, now + 0.038);
          ng.gain.exponentialRampToValueAtTime(0.0002, now + 0.25 * d);
          src.connect(hp);
          hp.connect(bp);
          bp.connect(ng);
          ng.connect(bus);
          src.start(now, Math.random() * 0.2, 0.27 * d);
        }
      } else if (type === "fabric_rustle") {
        // [기존 유지] 노즈워크 당근 매트 개별음
        const sr = this.ctx.sampleRate;
        const len = Math.floor(sr * 0.22);
        const buf = this.ctx.createBuffer(1, len, sr);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
          const env = Math.sin((i / len) * Math.PI) * Math.exp(-i / (sr * 0.14));
          ch[i] = (Math.random() * 2 - 1) * env;
        }
        const nSrc = this.ctx.createBufferSource();
        nSrc.buffer = buf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1150, now);
        bp.frequency.exponentialRampToValueAtTime(1850, now + 0.08);
        bp.frequency.exponentialRampToValueAtTime(920, now + 0.20);
        bp.Q.setValueAtTime(1.6, now);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.062, now + 0.02);
        ng.gain.exponentialRampToValueAtTime(0.0006, now + 0.21);
        nSrc.connect(bp);
        bp.connect(ng);
        ng.connect(this.ctx.destination);
        nSrc.start(now);
        nSrc.stop(now + 0.22);

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(310, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.075);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.036, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.13);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === "feather_swish") {
        // [기존 유지] 깃털 오뚝이 장난감 개별음
        const bell = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bell.type = "sine";
        bell.frequency.setValueAtTime(1320, now + 0.02);
        bell.frequency.exponentialRampToValueAtTime(1560, now + 0.09);
        bg.gain.setValueAtTime(0.0001, now + 0.02);
        bg.gain.linearRampToValueAtTime(0.036, now + 0.032);
        bg.gain.exponentialRampToValueAtTime(0.0005, now + 0.20);
        bell.connect(bg);
        bg.connect(this.ctx.destination);
        bell.start(now + 0.02);
        bell.stop(now + 0.22);

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(480, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.085);
        osc.frequency.exponentialRampToValueAtTime(560, now + 0.18);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.044, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.19);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
      } else if (type === "feeder") {
        // [기존 유지] 원목 2구 식기대 개별음
        const kibbleNotes = [
          { t: now, f0: 460, f1: 580, dur: 0.065, g: 0.048 },
          { t: now + 0.052, f0: 590, f1: 710, dur: 0.072, g: 0.044 }
        ];
        kibbleNotes.forEach((n) => {
          const o = this.ctx.createOscillator();
          const ng = this.ctx.createGain();
          o.type = "sine";
          o.frequency.setValueAtTime(n.f0, n.t);
          o.frequency.exponentialRampToValueAtTime(n.f1, n.t + n.dur * 0.6);
          ng.gain.setValueAtTime(0.0001, n.t);
          ng.gain.linearRampToValueAtTime(n.g, n.t + 0.008);
          ng.gain.exponentialRampToValueAtTime(0.0006, n.t + n.dur);
          o.connect(ng);
          ng.connect(this.ctx.destination);
          o.start(n.t);
          o.stop(n.t + n.dur + 0.015);
        });
        const wt = now + 0.095;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(420, wt);
        osc.frequency.exponentialRampToValueAtTime(760, wt + 0.11);
        gain.gain.setValueAtTime(0.0001, wt);
        gain.gain.linearRampToValueAtTime(0.052, wt + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0006, wt + 0.16);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(wt);
        osc.stop(wt + 0.18);
      } else if (type === "meow") {
        // [기존 유지] 거실 기본 터치 공통음 (원목 나뭇가지·새 횃대·캣타워·책꽂이·데스크·액자)
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(680, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(460, now + 0.32);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.06, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.36);
      } else {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.07, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      }
      this.lastReactionSound = { type, played: true, timestamp: nowMs };
      return true;
    }

    playChime() {
      this.ensureContext();
      if (!this.ctx) return;

      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const now = this.ctx.currentTime + idx * 0.11;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.7);
      });
    }
  }

  PetFocus.SOUND_MODES = SOUND_MODES;
  PetFocus.audioEngine = new HealingAudioEngine();
})(window);
