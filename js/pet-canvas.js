/**
 * 메인 거실 캔버스(SVG) & 상점 미니 프리뷰 & 폴라로이드 렌더러
 * - [사실적인 지상/창틀 연속 이동 & 방향 전환(Flip)]
 *   * 공중으로 붕 떴다가 떨어지는 어색한 이동을 제거하고 requestAnimationFrame 기반 연속 보행/비행 구현
 *   * 이동 방향(좌/우)에 맞춰 캐릭터 그래픽을 자연스럽게 좌우 반전(scaleX)하되, Zzz 텍스트는 뒤집히지 않도록 분리
 *   * 왕관앵무만 날갯짓과 함께 공중 비행 이동하며, 강아지·웰시코기·햄스터·거북이·고슴도치는 지상/창틀 선을 따라 실제로 발을 움직여 보행
 *   * 고양이 2종과 토끼는 평소 사뿐히 걷거나 낮게 깡총거리며, 창틀·버튼으로 오르내릴 때만 잠깐 웅크린 뒤(crouch) 자연스럽게 점프 착지
 * - [5단계 다채로운 행동 상태 머신 (walk/run, idle, play, rest, react)]
 *   * 3~8초마다 걷기/달리기, 호흡·눈깜빡임 대기(idle), 동물별 장난/탐색(play), 눈 감고 휴식(rest), 클릭 애교(react) 상태를 자연스럽게 순환
 */
(function (global) {
  const PetFocus = (global.PetFocus = global.PetFocus || {});
  const { audioEngine, getItemById, appStorage } = PetFocus;

  const VIEWBOX_MIN_X = 0;
  const VIEWBOX_MIN_Y = -45;
  const VIEWBOX_W = 380;
  const VIEWBOX_H = 560; // y 범위: -45 ~ 515
  const WINDOW_TOP_Y = 24;
  const WINDOW_MID_Y = 92;
  const WINDOW_SILL_Y = 160;
  const FLOOR_MIN_Y = 188;

  // 창문 오른쪽 세로 프레임(x=258) 바로 바깥쪽(6px 간격)에 맞춘 고정 원목 사다리 좌표 (3칸 콤팩트)
  const LADDER_X = 274;
  const LADDER_TOP_Y = WINDOW_SILL_Y; // 160
  const LADDER_BOTTOM_Y = 210;

  // 소등 시 어둠 오버레이 속에서 따뜻한 원형 발광을 연출하는 상점 조명 소품
  // 벽면 고정 조명 (항상 소품·동물 뒤쪽 벽면 레이어 유지)
  const SHOP_LAMP_BACK_IDS = new Set([
    "cloud_wall_lamp"
  ]);
  // 바닥 배치형 상점 조명 (티피 텐트·소품·동물과 함께 하단 Y좌표 기준 동적 Y-sorting 합류)
  const FLOOR_YSORT_LAMP_IDS = new Set([
    "stand_lamp",
    "crescent_mood_lamp",
    "mushroom_stand_lamp",
    "starlight_garland",
    "aroma_candle",
    "mini_fireplace",
    "glass_terrarium"
  ]);
  const LAMP_ITEM_IDS = new Set([
    "stand_lamp",
    "cloud_wall_lamp",
    "crescent_mood_lamp",
    "mushroom_stand_lamp",
    "starlight_garland",
    "aroma_candle",
    "mini_fireplace",
    "glass_terrarium"
  ]);

  // 조명별 선명한 본체 + 아담하고 은은하게 주변을 비추는 확산 반경 (기존 대비 20% 축소, 밝기·웜 앰버 톤 유지)
  const LAMP_GLOW_SPECS = {
    stand_lamp: {
      bodyDy: -36,
      bodyRx: 26,
      bodyRy: 20,
      ambientDy: -28,
      maskRx: 94,
      maskRy: 98,
      glowRx: 82,
      glowRy: 86,
      directionalDown: true
    },
    cloud_wall_lamp: {
      bodyDy: -2,
      bodyRx: 26,
      bodyRy: 19,
      ambientDy: -2,
      maskRx: 91,
      maskRy: 76,
      glowRx: 78,
      glowRy: 66
    },
    crescent_mood_lamp: {
      bodyDy: -17,
      bodyRx: 20,
      bodyRy: 20,
      ambientDy: -17,
      maskRx: 78,
      maskRy: 78,
      glowRx: 69,
      glowRy: 69
    },
    mushroom_stand_lamp: {
      bodyDy: -18,
      bodyRx: 23,
      bodyRy: 18,
      ambientDy: -14,
      maskRx: 82,
      maskRy: 77,
      glowRx: 72,
      glowRy: 67
    },
    starlight_garland: {
      // 빈티지 캠핑 랜턴 (거실 0.78 스케일 축소 기준 유리 안쪽 불꽃 중앙 y≈-13에 광원 재정렬)
      bodyDy: -13,
      bodyRx: 15,
      bodyRy: 18,
      ambientDy: -13,
      maskRx: 94,
      maskRy: 94,
      glowRx: 82,
      glowRy: 82
    },
    aroma_candle: {
      bodyDy: -22,
      bodyRx: 16,
      bodyRy: 16,
      ambientDy: -22,
      maskRx: 86,
      maskRy: 86,
      glowRx: 74,
      glowRy: 74
    },
    mini_fireplace: {
      // 벽난로 아치 화구 코어(가장 밝음) → 화구 입구·턱 연결 → 앞바닥 은은한 가로 타원 감쇠 (상단 선반 위 침범 없음)
      bodyDy: -10,
      bodyRx: 21,
      bodyRy: 17,
      ambientDy: 16,
      maskRx: 96,
      maskRy: 38,
      glowRx: 94,
      glowRy: 36,
      directionalDown: true
    },
    glass_terrarium: {
      // 와이드 비바리움(높이 +17.6% 보정): 94x50 유리 수조 전체를 균일하게 밝히고 유리 테두리 주변에만 얇은 국소 잔광 유지
      bodyDy: -39,
      bodyRx: 47,
      bodyRy: 25,
      ambientDy: -39,
      maskRx: 62,
      maskRy: 40,
      glowRx: 58,
      glowRy: 36
    }
  };

  // 동물별 이동/휴식 영역 4그룹 분류
  // 1) 바닥 전용 고정: 거북이 (사다리·창틀 선반·창문 위 절대 진입 금지)
  const FLOOR_ONLY_PETS = new Set(["little_turtle"]);
  // 2) 지상 + 사다리↔창틀 선반 그룹: 강아지, 아기 오리(welsh_corgi), 토끼, 햄스터, 사막여우(fennec_fox)
  const GROUND_LADDER_PETS = new Set([
    "living_room_dog",
    "welsh_corgi",
    "white_rabbit",
    "hamster_friend",
    "fennec_fox"
  ]);
  // 3) 고양이 그룹: 바닥 + 사다리/창틀 선반 + 점프로 창문 중간 가로대·상단 프레임·캣타워
  const CLIMBER_PETS = new Set([
    "window_cat",
    "tuxedo_cat"
  ]);
  // 4) 비행/고지대 그룹: 왕관앵무, 밤샘 아기 부엉이(hedgehog_friend), 알콩달콩 미니 앵무새 1쌍(lovebird_pair + lovebird_pair_mate)
  const FLYER_PETS = new Set([
    "cockatiel_bird",
    "hedgehog_friend",
    "lovebird_pair",
    "lovebird_pair_mate"
  ]);
  const MINI_FLYER_PETS = new Set([
    "lovebird_pair",
    "lovebird_pair_mate"
  ]);
  const ALL_LIVING_PETS = new Set([
    ...FLOOR_ONLY_PETS,
    ...GROUND_LADDER_PETS,
    ...CLIMBER_PETS,
    ...FLYER_PETS
  ]);
  // 포근한 펫 코트(rattan_basket) 이용 가능 동물 7종 (비행 제외·거북이 제외)
  const PET_COT_ELIGIBLE_PETS = new Set([
    "living_room_dog",
    "window_cat",
    "tuxedo_cat",
    "white_rabbit",
    "hamster_friend",
    "welsh_corgi",
    "fennec_fox"
  ]);
  // 물그릇(ceramic_bowl)·티피 텐트(cozy_tent_house) 이용 가능 육지 동물 8종 (새·금붕어 제외)
  const GROUND_INTERACT_PETS = new Set([
    "living_room_dog",
    "window_cat",
    "tuxedo_cat",
    "white_rabbit",
    "hamster_friend",
    "welsh_corgi",
    "little_turtle",
    "fennec_fox"
  ]);
  // 원목 소품 데스크(wooden_tea_table) 상판 자석 스냅 대상 소품 (탁상 조명·소형 소품류, 대형 바닥 가구·벽걸이·동물 제외)
  const DESK_TOP_SURFACE_OFFSET = 26;
  const DESK_SNAP_ELIGIBLE_PROPS = new Set([
    "mushroom_stand_lamp",
    "crescent_mood_lamp",
    "starlight_garland",
    "aroma_candle",
    "mini_fireplace",
    "goldfish_bowl",
    "mini_cactus_pot",
    "monstera_pot",
    "mini_desk_calendar",
    "ceramic_bowl",
    "yarn_ball",
    "tennis_ball"
  ]);

  /**
   * 4분할 창문의 3단 가로 창틀 라인 정의 (① 맨 윗틀 y=24, ② 가운데 가로창살 y=92, ③ 아래 창틀·선반 y=160)
   * - 거실 바닥 공간을 넓히기 위해 기존 대비 30px(약 5.4%) 상향 조정
   * - minX/maxX를 실제 창틀 선(122~258 / 24~356) 안쪽으로 정밀 보정해 창틀 바깥 허공에 걸치지 않도록 함
   */
  const WINDOW_HORIZONTAL_BARS = [
    {
      y: WINDOW_SILL_Y,
      minX: 30,
      maxX: 350,
      walkMinX: 38,
      walkMaxX: 342,
      guideX1: 24,
      guideX2: 356,
      threshold: 16,
      label: "하단 창틀·선반"
    },
    {
      y: WINDOW_MID_Y,
      minX: 124,
      maxX: 256,
      walkMinX: 134,
      walkMaxX: 246,
      guideX1: 122,
      guideX2: 258,
      threshold: 16,
      label: "중간 가로 창틀"
    },
    {
      y: WINDOW_TOP_Y,
      minX: 124,
      maxX: 256,
      walkMinX: 134,
      walkMaxX: 246,
      guideX1: 122,
      guideX2: 258,
      threshold: 16,
      label: "상단 가로 창틀"
    }
  ];

  // 창틀 자석 스냅 허용 목록 (지상 전용 동물 5종은 제외하고 고양이·햄스터·왕관앵무 및 소품만 창틀 스냅 허용)
  const SILL_SNAP_ENABLED_ITEMS = new Set([
    "window_cat",
    "hamster_friend",
    "cockatiel_bird",
    "lovebird_pair",
    "lovebird_pair_mate",
    "fennec_fox",
    "tuxedo_cat",
    "goldfish_bowl",
    "monstera_pot",
    "wall_clock",
    "mini_bookshelf",
    "tennis_ball",
    "yarn_ball",
    "wooden_bird_perch",
    "hamster_wheel",
    "crescent_mood_lamp",
    "mushroom_stand_lamp",
    "mini_cactus_pot",
    "tulip_glass_vase",
    "aroma_candle",
    "mini_desk_calendar"
  ]);

  const ITEM_BOTTOM_OFFSET = {
    monstera_pot: 0,
    window_cat: 0,
    hamster_friend: 1,
    cockatiel_bird: 1.5,
    lovebird_pair: 1.2,
    lovebird_pair_mate: 1.2,
    fennec_fox: 0,
    tuxedo_cat: 0,
    welsh_corgi: 1.5,
    little_turtle: 0,
    hedgehog_friend: 3.2,
    white_rabbit: 0,
    goldfish_bowl: 0,
    living_room_dog: 17,
    wall_clock: 18,
    mini_bookshelf: 7,
    tennis_ball: 10.5,
    yarn_ball: 11,
    wooden_bird_perch: 0,
    carrot_nosework_mat: 0,
    feather_tumbler_toy: 0,
    fabric_pet_tunnel: 0,
    hamster_wheel: 0,
    crescent_mood_lamp: 0,
    mushroom_stand_lamp: 0,
    stand_lamp: 49.5,
    starlight_garland: 0,
    mini_cactus_pot: 0,
    tulip_glass_vase: 0,
    aroma_candle: 0,
    mini_desk_calendar: 0,
    glass_terrarium: 0,
    tall_olive_tree: 0
  };

  const ITEM_LOCAL_BBOX = {
    living_room_dog:     { top: 36, bottom: 23, left: 30, right: 35 },
    window_cat:          { top: 44, bottom: 19, left: 30, right: 33 },
    hamster_friend:      { top: 28, bottom: 5,  left: 15, right: 15 },
    cockatiel_bird:      { top: 46, bottom: 8,  left: 20, right: 20 },
    tuxedo_cat:          { top: 36, bottom: 6,  left: 24, right: 31 },
    welsh_corgi:         { top: 34, bottom: 5,  left: 20, right: 24 },
    little_turtle:       { top: 20, bottom: 5,  left: 25, right: 25 },
    hedgehog_friend:     { top: 32, bottom: 6,  left: 18, right: 18 },
    white_rabbit:        { top: 40, bottom: 5,  left: 21, right: 21 },
    lovebird_pair:       { top: 24, bottom: 5,  left: 14, right: 14 },
    lovebird_pair_mate:  { top: 24, bottom: 5,  left: 14, right: 14 },
    fennec_fox:          { top: 44, bottom: 5,  left: 28, right: 28 },
    goldfish_bowl:       { top: 36, bottom: 4,  left: 23, right: 23 },
    monstera_pot:        { top: 68, bottom: 4,  left: 20, right: 20 },
    wall_clock:          { top: 21, bottom: 21, left: 21, right: 21 },
    mini_bookshelf:      { top: 33, bottom: 10, left: 25, right: 25 },
    stand_lamp:          { top: 52, bottom: 53, left: 23, right: 23 },
    // wall_wood_branch는 앵무새(top: 46)가 윗면(y=-4)에 올라앉을 때 볏이 화면 상단에 걸리지 않도록 top 여유를 52로 설정
    wall_wood_branch:    { top: 52, bottom: 24, left: 42, right: 40 },
    beige_cushion:       { top: 20, bottom: 20, left: 50, right: 50 },
    ceramic_bowl:        { top: 12, bottom: 8,  left: 23, right: 23 },
    tennis_ball:         { top: 24, bottom: 13, left: 13, right: 13 },
    yarn_ball:           { top: 14, bottom: 14, left: 14, right: 23 },
    wooden_bird_perch:   { top: 56, bottom: 4,  left: 36, right: 36 },
    mini_cat_tower:      { top: 100, bottom: 4, left: 38, right: 38 },
    cozy_tent_house:     { top: 64, bottom: 4,  left: 33, right: 33 },
    carrot_nosework_mat: { top: 22, bottom: 6,  left: 30, right: 30 },
    feather_tumbler_toy: { top: 54, bottom: 4,  left: 16, right: 16 },
    fabric_pet_tunnel:   { top: 30, bottom: 4,  left: 34, right: 34 },
    hamster_wheel:       { top: 52, bottom: 4,  left: 24, right: 24 },
    cloud_wall_lamp:     { top: 18, bottom: 14, left: 24, right: 24 },
    crescent_mood_lamp:  { top: 32, bottom: 4,  left: 15, right: 15 },
    mushroom_stand_lamp: { top: 28, bottom: 4,  left: 18, right: 18 },
    starlight_garland:   { top: 36, bottom: 4,  left: 14, right: 14 },
    cozy_single_sofa:    { top: 48, bottom: 4,  left: 34, right: 34 },
    wooden_tea_table:    { top: 28, bottom: 5,  left: 48, right: 48 },
    mini_fireplace:      { top: 42, bottom: 3,  left: 29, right: 29 },
    rattan_basket:       { top: 26, bottom: 5,  left: 32, right: 32 },
    mini_cactus_pot:     { top: 40, bottom: 4,  left: 14, right: 14 },
    tulip_glass_vase:    { top: 28, bottom: 28, left: 20, right: 20 },
    croquis_frame:       { top: 22, bottom: 16, left: 20, right: 20 },
    aroma_candle:        { top: 30, bottom: 4,  left: 12, right: 12 },
    cozy_dreamcatcher:   { top: 24, bottom: 29, left: 14, right: 14 },
    mini_desk_calendar:  { top: 27, bottom: 4,  left: 16, right: 17 },
    glass_terrarium:     { top: 67, bottom: 4,  left: 50, right: 50 },
    tall_olive_tree:     { top: 88, bottom: 4,  left: 26, right: 26 }
  };

  /**
   * 각 동물의 기본 그래픽이 바라보는 방향 (+1: 오른쪽, -1: 왼쪽)
   * 왼쪽으로 갈 때와 오른쪽으로 갈 때 진행 방향을 정확히 바라보도록 scaleX 계산에 사용합니다.
   */
  const NATURAL_FACING_DIR = {
    living_room_dog: 1,
    welsh_corgi: -1,
    little_turtle: -1,
    hedgehog_friend: 1,
    white_rabbit: 1,
    hamster_friend: 1,
    fennec_fox: -1,
    lovebird_pair: 1,
    lovebird_pair_mate: -1,
    window_cat: -1,
    tuxedo_cat: -1,
    cockatiel_bird: 1
  };

  const LIGHT_ITEM_IDS = [
    "stand_lamp",
    "cloud_wall_lamp",
    "crescent_mood_lamp",
    "mushroom_stand_lamp",
    "starlight_garland",
    "aroma_candle",
    "mini_fireplace",
    "glass_terrarium"
  ];

  const ALL_PROP_IDS = [
    // 바닥/가구/데코 레이어 (동물들보다 뒤에 렌더링되어 동물이 가구/방석/캣타워/나뭇가지/쳇바퀴 앞쪽에 자연스럽게 올라타 보이도록 정렬)
    "beige_cushion",
    "cozy_single_sofa",
    "wooden_tea_table",
    "mini_cat_tower",
    "cozy_tent_house",
    "rattan_basket",
    "wooden_bird_perch",
    "wall_wood_branch",
    "monstera_pot",
    "tall_olive_tree",
    "mini_cactus_pot",
    "tulip_glass_vase",
    "wall_clock",
    "croquis_frame",
    "cozy_dreamcatcher",
    "mini_bookshelf",
    "mini_fireplace",
    "glass_terrarium",
    "stand_lamp",
    "cloud_wall_lamp",
    "crescent_mood_lamp",
    "mushroom_stand_lamp",
    "starlight_garland",
    "aroma_candle",
    "mini_desk_calendar",
    "ceramic_bowl",
    "hamster_wheel",
    "tennis_ball",
    "yarn_ball",
    "carrot_nosework_mat",
    "feather_tumbler_toy",
    "fabric_pet_tunnel",
    // 동물 레이어 (항상 소품/가구 앞쪽에 렌더링)
    "goldfish_bowl",
    "little_turtle",
    "hedgehog_friend",
    "white_rabbit",
    "welsh_corgi",
    "tuxedo_cat",
    "window_cat",
    "hamster_friend",
    "cockatiel_bird",
    "lovebird_pair",
    "lovebird_pair_mate",
    "fennec_fox"
  ];

  const DOG_QUOTES_IDLE = [
    "멍! 오늘도 기분 좋게 집중해 봐요 🐾",
    "쓰담쓰담 해줘서 고마워요 ✨ (부스트 +5%)",
    "꼬리 살랑살랑~ 언제나 응원할게요! 🦴"
  ];

  const DOG_QUOTES_FOCUS = [
    "새근새근... 옆에서 조용히 응원 중 💤",
    "쉿, 지금 아주 잘하고 있어요 🍃",
    "포근하게 졸면서 기다릴게요 🐾"
  ];

  const CAT_QUOTES = [
    "골골골... 햇살이 제일 따스해 🐱 (부스트 +5%)",
    "야옹~ 사뿐사뿐 산책하고 그루밍 중 ☀️",
    "창가 바람이 솔솔 불어와요 🍃"
  ];

  const WINDOW_VIEW_IDS = [
    "view_sunny_clouds",
    "view_gentle_rain",
    "view_cozy_snow",
    "view_starry_night",
    "view_pink_dawn",
    "view_summer_leaves",
    "view_cherry_blossom",
    "view_autumn_sunset",
    "view_after_rain_rainbow",
    "view_firefly_night"
  ];

  // 어둠 모드 시 창밖 배경 명도 보정용 톤 분류 (밤·노을 테마는 본래 색감 100% 유지)
  const NIGHT_OR_SUNSET_WINDOW_VIEWS = new Set([
    "view_starry_night",
    "view_firefly_night",
    "view_autumn_sunset"
  ]);
  const TWILIGHT_WINDOW_VIEWS = new Set(["view_pink_dawn"]);

  function getWindowViewTone(viewId) {
    if (!viewId) return "none";
    if (NIGHT_OR_SUNSET_WINDOW_VIEWS.has(viewId)) return "night";
    if (TWILIGHT_WINDOW_VIEWS.has(viewId)) return "twilight";
    return "day";
  }

  function getActiveWindowViewFromPlaced(placedIds) {
    if (appStorage && typeof appStorage.getActiveWindowViewId === "function") {
      return appStorage.getActiveWindowViewId();
    }
    if (!placedIds) return null;
    for (const id of placedIds) {
      if (WINDOW_VIEW_IDS.includes(id)) return id;
    }
    return null;
  }

  /**
   * 1번 '뭉게구름 맑은 날' 전용: 창살을 넘어 거실 바닥으로 길게 쫙 비추는 은은한 햇살 내림 효과
   * (가구·동물 뒤에 배치되고 아주 은은한 투명도로 방 안 오브젝트를 가리지 않음)
   */
  function getWindowSunbeamOverlayMarkup(viewId, prefix = "", animated = true) {
    if (viewId !== "view_sunny_clouds") return "";
    const yTop = WINDOW_TOP_Y;
    const yMid = WINDOW_MID_Y;
    const yBot = WINDOW_SILL_Y;
    return `
      <defs>
        <linearGradient id="${prefix}roomSunbeamGrad" x1="0.78" y1="0" x2="0.22" y2="1">
          <stop offset="0%" stop-color="#FFE09C" stop-opacity="0.28"/>
          <stop offset="32%" stop-color="#FFE8B5" stop-opacity="0.16"/>
          <stop offset="68%" stop-color="#FFF0CC" stop-opacity="0.05"/>
          <stop offset="100%" stop-color="#FEF9F1" stop-opacity="0"/>
        </linearGradient>
        <filter id="${prefix}roomSunbeamFeather" x="-25%" y="-15%" width="150%" height="145%">
          <feGaussianBlur stdDeviation="8.5" />
        </filter>
      </defs>
      <g opacity="0.88" filter="url(#${prefix}roomSunbeamFeather)" style="pointer-events:none;">
        <!-- 창문 전체에서 바닥 왼쪽 사선으로 부드럽게 번지며 사라지는 메인 햇살 -->
        <polygon points="124,${yBot - 2} 256,${yBot - 2} 174,386 24,354" fill="url(#${prefix}roomSunbeamGrad)">
          ${animated ? '<animate attributeName="opacity" values="0.74;1;0.74" dur="6.2s" repeatCount="indefinite"/>' : ""}
        </polygon>
        <!-- 창살 사이로 은은하게 스미는 빛갈림 2줄기 -->
        <polygon points="128,${yMid + 4} 186,${yMid + 4} 102,350 38,328" fill="url(#${prefix}roomSunbeamGrad)" opacity="0.46"/>
        <polygon points="194,${yTop + 14} 252,${yTop + 14} 178,366 118,344" fill="url(#${prefix}roomSunbeamGrad)" opacity="0.42"/>
      </g>
    `;
  }

  /**
   * 4각 창문 유리 안쪽(x: 122..258, y: WINDOW_TOP_Y..WINDOW_SILL_Y)에만 마스킹되는 창밖 풍경 SVG 생성기
   * - 3단 깊이감 레이어(다중 하늘 → 원경 실루엣 → 중경 천체/구름 → 근경 입자/유리 반사광)
   * - 네이티브 SVG <animateTransform> / <animate> GPU 가속 무한 루프로 60fps 부드러운 동작
   */
  function getWindowViewSVGMarkup(viewId, prefix = "", animated = true) {
    const x = 122;
    const y = WINDOW_TOP_Y;
    const w = 136;
    const h = 136;

    // 창유리 가장자리 아주 옅은 대각선 유리 반사광(sheen)
    const glassSheen = (opacity = 0.14) => `
      <g opacity="${opacity}" style="pointer-events:none;">
        <polygon points="${x + 8},${y} ${x + 34},${y} ${x},${y + 38} ${x},${y + 12}" fill="#FFFFFF"/>
        <polygon points="${x + 50},${y} ${x + 62},${y} ${x},${y + 68} ${x},${y + 56}" fill="#FFFFFF" opacity="0.6"/>
        <polygon points="${x + w},${y + 78} ${x + w},${y + 98} ${x + w - 36},${y + h} ${x + w - 54},${y + h}" fill="#FFFFFF" opacity="0.45"/>
      </g>
    `;

    switch (viewId) {
      case "view_starry_night":
        return `
          <defs>
            <linearGradient id="${prefix}wvNightGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#13182A"/>
              <stop offset="42%" stop-color="#1E253E"/>
              <stop offset="78%" stop-color="#303856"/>
              <stop offset="100%" stop-color="#454C68"/>
            </linearGradient>
            <radialGradient id="${prefix}wvMoonHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#FFF2C2" stop-opacity="0.52"/>
              <stop offset="35%" stop-color="#F6E2A8" stop-opacity="0.22"/>
              <stop offset="72%" stop-color="#C8C4E0" stop-opacity="0.06"/>
              <stop offset="100%" stop-color="#1E253E" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="${prefix}wvMoonSurface" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#FFF8DF"/>
              <stop offset="65%" stop-color="#F5DC9B"/>
              <stop offset="100%" stop-color="#D9B774"/>
            </linearGradient>
            <linearGradient id="${prefix}wvMeteorGrad" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#FFFBE8" stop-opacity="0.95"/>
              <stop offset="45%" stop-color="#F6E2A8" stop-opacity="0.45"/>
              <stop offset="100%" stop-color="#F6E2A8" stop-opacity="0"/>
            </linearGradient>
            <linearGradient id="${prefix}wvNightMist" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#6B7599" stop-opacity="0"/>
              <stop offset="100%" stop-color="#8B95B8" stop-opacity="0.24"/>
            </linearGradient>
          </defs>
          <!-- 1) 다중 밤하늘 + 은은한 은하수 띠 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvNightGrad)" />
          <ellipse cx="${x + 62}" cy="${y + 52}" rx="68" ry="18" transform="rotate(-24 ${x + 62} ${y + 52})" fill="#9BA8D6" opacity="0.09" />

          <!-- 2) 중경: 입체 초승달 + 다중 달빛 무리(Halo) -->
          <g transform="translate(226, ${y + 30})">
            <circle cx="0" cy="0" r="28" fill="url(#${prefix}wvMoonHalo)">
              ${animated ? '<animate attributeName="opacity" values="0.72;1;0.72" dur="4.8s" repeatCount="indefinite"/>' : ""}
            </circle>
            <path d="M5 -12 C-7 -10, -10 5, 4 12 C-4 9, -5 -6, 5 -12 Z" fill="url(#${prefix}wvMoonSurface)" stroke="#FFF5D6" stroke-width="0.6" stroke-linejoin="round" />
          </g>

          <!-- 3) 별무리 (십자 반짝임 + 다양한 크기 점별) -->
          <g transform="translate(148, ${y + 28})">
            <path d="M0 -5.5 L1.4 -1.4 L5.5 0 L1.4 1.4 L0 5.5 L-1.4 1.4 L-5.5 0 L-1.4 -1.4 Z" fill="#FFF7D8">
              ${animated ? '<animate attributeName="opacity" values="0.28;1;0.28" dur="2.7s" begin="-0.4s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="scale" values="0.82;1.14;0.82" dur="2.7s" begin="-0.4s" repeatCount="indefinite"/>' : ""}
            </path>
          </g>
          <g transform="translate(228, ${y + 84})">
            <path d="M0 -4.5 L1.1 -1.1 L4.5 0 L1.1 1.1 L0 4.5 L-1.1 1.1 L-4.5 0 L-1.1 -1.1 Z" fill="#FFF8E2">
              ${animated ? '<animate attributeName="opacity" values="0.22;1;0.22" dur="3.5s" begin="-1.6s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="scale" values="0.8;1.14;0.8" dur="3.5s" begin="-1.6s" repeatCount="indefinite"/>' : ""}
            </path>
          </g>
          <g transform="translate(166, ${y + 92})">
            <path d="M0 -3.6 L0.9 -0.9 L3.6 0 L0.9 0.9 L0 3.6 L-0.9 0.9 L-3.6 0 L-0.9 -0.9 Z" fill="#F8E9B8">
              ${animated ? '<animate attributeName="opacity" values="0.25;0.95;0.25" dur="4.1s" begin="-2.3s" repeatCount="indefinite"/>' : ""}
            </path>
          </g>
          <circle cx="174" cy="${y + 42}" r="1.4" fill="#FFF8E2">${animated ? '<animate attributeName="opacity" values="0.2;1;0.2" dur="2.3s" begin="-1.1s" repeatCount="indefinite"/>' : ""}</circle>
          <circle cx="136" cy="${y + 60}" r="1.1" fill="#F8E9B8">${animated ? '<animate attributeName="opacity" values="0.25;0.95;0.25" dur="3.1s" begin="-0.7s" repeatCount="indefinite"/>' : ""}</circle>
          <circle cx="204" cy="${y + 52}" r="1.4" fill="#FFF8E2">${animated ? '<animate attributeName="opacity" values="0.2;1;0.2" dur="2.9s" begin="-2.0s" repeatCount="indefinite"/>' : ""}</circle>
          <circle cx="144" cy="${y + 104}" r="1.2" fill="#FFF8E2">${animated ? '<animate attributeName="opacity" values="0.2;0.9;0.2" dur="3.7s" begin="-1.4s" repeatCount="indefinite"/>' : ""}</circle>
          <circle cx="242" cy="${y + 104}" r="1.3" fill="#F8E9B8">${animated ? '<animate attributeName="opacity" values="0.25;1;0.25" dur="2.8s" begin="-0.3s" repeatCount="indefinite"/>' : ""}</circle>
          <circle cx="192" cy="${y + 22}" r="1.0" fill="#FFF8E2">${animated ? '<animate attributeName="opacity" values="0.18;0.9;0.18" dur="4.2s" begin="-2.8s" repeatCount="indefinite"/>' : ""}</circle>
          <circle cx="158" cy="${y + 66}" r="0.9" fill="#DCE4FF" opacity="0.7"/>
          <circle cx="218" cy="${y + 64}" r="0.85" fill="#DCE4FF" opacity="0.65"/>

          <!-- 4) 포인트 액션: 8.6초 간격으로 밤하늘을 부드럽게 스쳐 지나가는 가느다란 별똥별 1줄기 -->
          ${
            animated
              ? `<g opacity="0">
                  <line x1="0" y1="0" x2="28" y2="-14" stroke="url(#${prefix}wvMeteorGrad)" stroke-width="1.35" stroke-linecap="round"/>
                  <circle cx="0" cy="0" r="1.25" fill="#FFFDF0"/>
                  <animateTransform attributeName="transform" type="translate" values="246 ${y + 14}; 146 ${y + 64}; 146 ${y + 64}" keyTimes="0;0.18;1" dur="8.6s" begin="-2.4s" repeatCount="indefinite"/>
                  <animate attributeName="opacity" values="0;0.95;0;0" keyTimes="0;0.06;0.18;1" dur="8.6s" begin="-2.4s" repeatCount="indefinite"/>
                </g>`
              : ""
          }

          <!-- 5) 원경 먼 산 능선 실루엣 + 하단 옅은 밤안개 -->
          <rect x="${x}" y="${y + 102}" width="${w}" height="34" fill="url(#${prefix}wvNightMist)" />
          <path d="M122 ${y + 122} Q150 ${y + 110} 180 ${y + 119} Q212 ${y + 107} 244 ${y + 118} L258 ${y + 115} L258 ${y + 136} L122 ${y + 136} Z" fill="#1B2032" opacity="0.62" />
          <path d="M122 ${y + 127} Q162 ${y + 119} 198 ${y + 125} T258 ${y + 123} L258 ${y + 136} L122 ${y + 136} Z" fill="#131726" opacity="0.78" />
          ${glassSheen(0.08)}
        `;

      case "view_pink_dawn":
        return `
          <defs>
            <linearGradient id="${prefix}wvDawnGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#A899CE"/>
              <stop offset="32%" stop-color="#D4A6CC"/>
              <stop offset="62%" stop-color="#F2B8C2"/>
              <stop offset="86%" stop-color="#FBCBA3"/>
              <stop offset="100%" stop-color="#FDE9C6"/>
            </linearGradient>
            <radialGradient id="${prefix}wvDawnGlow" cx="66%" cy="90%" r="64%">
              <stop offset="0%" stop-color="#FFEEC2" stop-opacity="0.86"/>
              <stop offset="46%" stop-color="#FBC79E" stop-opacity="0.38"/>
              <stop offset="100%" stop-color="#E8A6BE" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <!-- 1) 차분한 연보라(라벤더) → 연핑크 → 따뜻한 복숭아·살구빛 3단 새벽 여명 하늘 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvDawnGrad)" />
          <!-- 지평선 너머 은은하게 숨 쉬는 여명빛 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvDawnGlow)" opacity="0.58">
            ${animated ? '<animate attributeName="opacity" values="0.36;0.78;0.36" dur="6.8s" repeatCount="indefinite"/>' : ""}
          </rect>
          <!-- 상단 연보라 하늘 한쪽에 작게 반짝이는 새벽 샛별 2개 -->
          <g transform="translate(150, ${y + 22})">
            <path d="M0 -3.4 L0.8 -0.8 L3.4 0 L0.8 0.8 L0 3.4 L-0.8 0.8 L-3.4 0 L-0.8 -0.8 Z" fill="#FFFDF6">
              ${animated ? '<animate attributeName="opacity" values="0.24;0.92;0.24" dur="3.6s" repeatCount="indefinite"/>' : ""}
            </path>
          </g>
          <g transform="translate(170, ${y + 15})">
            <path d="M0 -1.9 L0.45 -0.45 L1.9 0 L0.45 0.45 L0 1.9 L-0.45 0.45 L-1.9 0 L-0.45 -0.45 Z" fill="#FFFDF6" opacity="0.72">
              ${animated ? '<animate attributeName="opacity" values="0.16;0.76;0.16" dur="4.5s" begin="-1.6s" repeatCount="indefinite"/>' : ""}
            </path>
          </g>
          <!-- 2) 비대칭의 얇고 길쭉한 새벽 구름 3줄 (높이·길이·속도 모두 다르게 수평 이동) -->
          <g transform="translate(${x}, ${y + 38})" opacity="0.54">
            <path d="M0 2.5 C12 0.8, 34 0.4, 58 2.2 C65 2.7, 65 4.6, 56 4.8 L6 4.8 C-2 4.8, -3 3.0, 0 2.5 Z" fill="#F8ECF6">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-72 0" to="156 0" dur="34s" begin="-8s" repeatCount="indefinite"/>' : 'transform="translate(14, 0)"'}
            </path>
          </g>
          <g transform="translate(${x}, ${y + 63})" opacity="0.68">
            <path d="M0 3.2 C10 1.0, 26 0.2, 46 2.0 C54 2.6, 68 1.6, 76 3.4 C81 4.4, 78 6.4, 70 6.4 L6 6.4 C-2 6.4, -3 4.2, 0 3.2 Z" fill="#FFF4EC">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-86 0" to="154 0" dur="26s" begin="-15s" repeatCount="indefinite"/>' : 'transform="translate(56, 0)"'}
            </path>
          </g>
          <g transform="translate(${x}, ${y + 90})" opacity="0.60">
            <path d="M0 2.4 C10 0.6, 28 0.8, 44 2.2 C50 2.7, 50 4.5, 42 4.6 L5 4.6 C-2 4.6, -2 2.9, 0 2.4 Z" fill="#FFF7EA">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-56 0" to="154 0" dur="21s" begin="-5s" repeatCount="indefinite"/>' : 'transform="translate(26, 0)"'}
            </path>
          </g>
          <!-- 3) 지평선 여명 태양 + 피치빛 역광 원경 능선 -->
          <circle cx="212" cy="${y + 118}" r="15" fill="#FFF3D2" opacity="0.72">
            ${animated ? '<animate attributeName="opacity" values="0.56;0.86;0.56" dur="6.8s" repeatCount="indefinite"/>' : ""}
          </circle>
          <path d="M122 ${y + 123} Q156 ${y + 113} 192 ${y + 121} Q224 ${y + 114} 258 ${y + 120} L258 ${y + 136} L122 ${y + 136} Z" fill="#B596A8" opacity="0.32" />
          <path d="M122 ${y + 128} Q168 ${y + 121} 214 ${y + 127} T258 ${y + 125} L258 ${y + 136} L122 ${y + 136} Z" fill="#9A7A90" opacity="0.40" />
          ${glassSheen(0.14)}
        `;

      case "view_gentle_rain": {
        const farRain = `
          <line x1="18" y1="8" x2="13" y2="24"/><line x1="46" y1="22" x2="41" y2="38"/>
          <line x1="78" y1="6" x2="73" y2="22"/><line x1="108" y1="26" x2="103" y2="42"/>
          <line x1="28" y1="64" x2="23" y2="80"/><line x1="62" y1="54" x2="57" y2="70"/>
          <line x1="94" y1="72" x2="89" y2="88"/><line x1="124" y1="58" x2="119" y2="74"/>
          <line x1="14" y1="106" x2="9" y2="122"/><line x1="52" y1="102" x2="47" y2="118"/>
          <line x1="86" y1="112" x2="81" y2="128"/><line x1="118" y1="104" x2="113" y2="120"/>
        `;
        const midRain = `
          <line x1="12" y1="6" x2="4" y2="28"/><line x1="40" y1="18" x2="32" y2="40"/>
          <line x1="68" y1="4" x2="60" y2="26"/><line x1="98" y1="20" x2="90" y2="42"/>
          <line x1="126" y1="10" x2="118" y2="32"/><line x1="24" y1="56" x2="16" y2="78"/>
          <line x1="54" y1="66" x2="46" y2="88"/><line x1="84" y1="52" x2="76" y2="74"/>
          <line x1="114" y1="64" x2="106" y2="86"/><line x1="36" y1="104" x2="28" y2="126"/>
          <line x1="72" y1="98" x2="64" y2="120"/><line x1="104" y1="108" x2="96" y2="130"/>
        `;
        const nearRain = `
          <line x1="26" y1="12" x2="15" y2="42"/><line x1="76" y1="24" x2="65" y2="54"/>
          <line x1="122" y1="8" x2="111" y2="38"/><line x1="48" y1="74" x2="37" y2="104"/>
          <line x1="102" y1="80" x2="91" y2="110"/><line x1="14" y1="92" x2="3" y2="122"/>
        `;
        return `
          <defs>
            <linearGradient id="${prefix}wvRainGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#9EB0BD"/>
              <stop offset="38%" stop-color="#BAC9D3"/>
              <stop offset="76%" stop-color="#D5DFE5"/>
              <stop offset="100%" stop-color="#E7EDF0"/>
            </linearGradient>
          </defs>
          <!-- 1) 차분한 블루그레이 비구름 하늘 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvRainGrad)" />
          <!-- 상단 비구름 실루엣 -->
          <path d="M122 ${y} L258 ${y} L258 ${y + 22} Q236 ${y + 28} 214 ${y + 20} Q188 ${y + 30} 162 ${y + 22} Q140 ${y + 28} 122 ${y + 20} Z" fill="#8A9CA9" opacity="0.48" />
          <!-- 원경 흐린 산 실루엣 -->
          <path d="M122 ${y + 122} Q160 ${y + 110} 200 ${y + 120} T258 ${y + 116} L258 ${y + 136} L122 ${y + 136} Z" fill="#8D9FA9" opacity="0.34" />

          <!-- 2) 3단계 깊이감 사선 빗줄기 (원경 가는 비 + 중경 + 근경 선명한 비) -->
          <g transform="translate(${x}, ${y})" stroke="#6B7E8A" stroke-width="0.75" stroke-linecap="round" opacity="0.32">
            <g>${farRain}${animated ? '<animateTransform attributeName="transform" type="translate" from="18 -136" to="-18 136" dur="2.15s" repeatCount="indefinite"/>' : ""}</g>
            ${animated ? `<g>${farRain}<animateTransform attributeName="transform" type="translate" from="18 -136" to="-18 136" dur="2.15s" begin="-1.075s" repeatCount="indefinite"/></g>` : ""}
          </g>
          <g transform="translate(${x}, ${y})" stroke="#5D707C" stroke-width="1.05" stroke-linecap="round" opacity="0.52">
            <g>${midRain}${animated ? '<animateTransform attributeName="transform" type="translate" from="24 -136" to="-24 136" dur="1.48s" repeatCount="indefinite"/>' : ""}</g>
            ${animated ? `<g>${midRain}<animateTransform attributeName="transform" type="translate" from="24 -136" to="-24 136" dur="1.48s" begin="-0.74s" repeatCount="indefinite"/></g>` : ""}
          </g>
          <g transform="translate(${x}, ${y})" stroke="#4D606C" stroke-width="1.35" stroke-linecap="round" opacity="0.72">
            <g>${nearRain}${animated ? '<animateTransform attributeName="transform" type="translate" from="28 -136" to="-28 136" dur="1.04s" repeatCount="indefinite"/>' : ""}</g>
            ${animated ? `<g>${nearRain}<animateTransform attributeName="transform" type="translate" from="28 -136" to="-28 136" dur="1.04s" begin="-0.52s" repeatCount="indefinite"/></g>` : ""}
          </g>

          <!-- 3) 포인트 액션: 창틀 하단 은은한 습기(서림) + 유리창 표면에 맺혀 느리게 흘러내리는 물방울 5개 -->
          <rect x="${x}" y="${y + 106}" width="${w}" height="30" fill="#F4F8FA" opacity="0.22" />
          <path d="M122 ${y + 126} Q156 ${y + 118} 192 ${y + 124} T258 ${y + 120} L258 ${y + 136} L122 ${y + 136} Z" fill="#FFFFFF" opacity="0.24" />
          <g opacity="0.80">
            <g transform="translate(${x + 28}, ${y + 24})">
              <ellipse cx="0" cy="0" rx="1.6" ry="2.4" fill="#FFFFFF" fill-opacity="0.72" stroke="#6E8290" stroke-width="0.6">
                ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; 0 2; -1 22; 0 68; -1 98" keyTimes="0;0.35;0.55;0.82;1" dur="9.4s" begin="-1.5s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.85;0.85;0.7;0" keyTimes="0;0.1;0.65;0.9;1" dur="9.4s" begin="-1.5s" repeatCount="indefinite"/>' : ""}
              </ellipse>
            </g>
            <g transform="translate(${x + 96}, ${y + 18})">
              <ellipse cx="0" cy="0" rx="1.4" ry="2.1" fill="#FFFFFF" fill-opacity="0.72" stroke="#6E8290" stroke-width="0.55">
                ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; 0 1; 1 18; 0 58; 1 102" keyTimes="0;0.4;0.6;0.85;1" dur="11.2s" begin="-5.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.8;0.8;0.65;0" keyTimes="0;0.12;0.7;0.92;1" dur="11.2s" begin="-5.2s" repeatCount="indefinite"/>' : ""}
              </ellipse>
            </g>
            <g transform="translate(${x + 62}, ${y + 40})">
              <ellipse cx="0" cy="0" rx="1.35" ry="2.0" fill="#FFFFFF" fill-opacity="0.70" stroke="#758A98" stroke-width="0.5">
                ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; 0 2; -1 24; 0 74" keyTimes="0;0.38;0.65;1" dur="8.8s" begin="-3.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.78;0.78;0" keyTimes="0;0.12;0.85;1" dur="8.8s" begin="-3.8s" repeatCount="indefinite"/>' : ""}
              </ellipse>
            </g>
            <g transform="translate(${x + 114}, ${y + 34})">
              <ellipse cx="0" cy="0" rx="1.25" ry="1.85" fill="#FFFFFF" fill-opacity="0.68" stroke="#758A98" stroke-width="0.5">
                ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; 0 2; 1 20; 0 66" keyTimes="0;0.42;0.68;1" dur="10.4s" begin="-7.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.76;0.76;0" keyTimes="0;0.12;0.86;1" dur="10.4s" begin="-7.1s" repeatCount="indefinite"/>' : ""}
              </ellipse>
            </g>
            <g transform="translate(${x + 46}, ${y + 62})">
              <ellipse cx="0" cy="0" rx="1.3" ry="1.95" fill="#FFFFFF" fill-opacity="0.68" stroke="#6E8290" stroke-width="0.5">
                ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; 0 1; -1 16; 0 54" keyTimes="0;0.36;0.64;1" dur="9.8s" begin="-2.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.74;0.74;0" keyTimes="0;0.14;0.86;1" dur="9.8s" begin="-2.6s" repeatCount="indefinite"/>' : ""}
              </ellipse>
            </g>
          </g>
          ${glassSheen(0.15)}
        `;
      }

      case "view_cozy_snow": {
        const farFlakes = [
          { xOff: 14, r: 1.5, dur: 11.2, begin: -2.1, sway: 5, swayDur: 4.4 },
          { xOff: 38, r: 1.3, dur: 12.4, begin: -6.8, sway: -6, swayDur: 4.8 },
          { xOff: 64, r: 1.6, dur: 10.8, begin: -1.4, sway: 5, swayDur: 4.1 },
          { xOff: 92, r: 1.4, dur: 11.9, begin: -8.3, sway: -5, swayDur: 4.6 },
          { xOff: 118, r: 1.5, dur: 10.5, begin: -4.5, sway: 6, swayDur: 4.2 },
          { xOff: 50, r: 1.3, dur: 12.1, begin: -9.7, sway: -4, swayDur: 4.9 }
        ];
        const midFlakes = [
          { xOff: 18, r: 2.1, dur: 9.2, begin: -1.8, sway: 7, swayDur: 3.8 },
          { xOff: 56, r: 2.0, dur: 9.8, begin: -5.4, sway: -7, swayDur: 4.0 },
          { xOff: 88, r: 2.2, dur: 8.9, begin: -3.1, sway: 7, swayDur: 3.7 },
          { xOff: 116, r: 2.0, dur: 9.5, begin: -7.2, sway: -6, swayDur: 3.9 }
        ];
        const nearFlakes = [
          { xOff: 22, r: 3.1, dur: 7.2, begin: -1.2, sway: 9, swayDur: 3.2 },
          { xOff: 48, r: 2.5, dur: 8.1, begin: -4.9, sway: -8, swayDur: 3.6 },
          { xOff: 76, r: 3.3, dur: 6.8, begin: -2.6, sway: 10, swayDur: 3.1 },
          { xOff: 104, r: 2.7, dur: 7.7, begin: -6.2, sway: -9, swayDur: 3.5 },
          { xOff: 126, r: 2.9, dur: 7.4, begin: -3.4, sway: 8, swayDur: 3.3 }
        ];
        const renderFlakes = (arr, tier) =>
          arr
            .map((f, idx) => {
              const staticY = 16 + ((idx * 27) % 100);
              const isNear = tier === "near";
              const op = tier === "near" ? "0.94" : tier === "mid" ? "0.80" : "0.56";
              return `
                <g transform="translate(${x + f.xOff}, ${y})">
                  <g>
                    <g>
                      ${isNear ? `<circle cx="0" cy="${animated ? 0 : staticY}" r="${(f.r * 1.65).toFixed(1)}" fill="#FFFFFF" opacity="0.34"/>` : ""}
                      <circle cx="0" cy="${animated ? 0 : staticY}" r="${f.r}" fill="#FFFFFF" opacity="${op}" stroke="${isNear ? "#95A8BA" : "none"}" stroke-width="${isNear ? "0.55" : "0"}"/>
                      ${animated ? `<animateTransform attributeName="transform" type="translate" values="${-f.sway} 0; ${f.sway} 0; ${-f.sway} 0" dur="${f.swayDur}s" begin="${f.begin}s" repeatCount="indefinite"/>` : ""}
                    </g>
                    ${animated ? `<animateTransform attributeName="transform" type="translate" from="${isNear ? -4 : 0} -14" to="${isNear ? 10 : 4} 148" dur="${f.dur}s" begin="${f.begin}s" repeatCount="indefinite"/>` : ""}
                  </g>
                </g>
              `;
            })
            .join("");
        return `
          <defs>
            <linearGradient id="${prefix}wvSnowGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#B9CDE0"/>
              <stop offset="42%" stop-color="#D4E2EE"/>
              <stop offset="78%" stop-color="#E8F0F6"/>
              <stop offset="100%" stop-color="#F7FAFC"/>
            </linearGradient>
          </defs>
          <!-- 1) 포근한 겨울 파스텔 하늘 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvSnowGrad)" />
          <!-- 원경 눈 덮인 언덕 실루엣 -->
          <path d="M122 ${y + 120} Q156 ${y + 108} 194 ${y + 118} Q228 ${y + 110} 258 ${y + 116} L258 ${y + 136} L122 ${y + 136} Z" fill="#C7D7E6" opacity="0.52" />
          <!-- 2) 소·중·대 3단계 원근 함박눈 레이어 -->
          ${renderFlakes(farFlakes, "far")}
          ${renderFlakes(midFlakes, "mid")}
          <g>
            ${renderFlakes(nearFlakes, "near")}
            ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; 6 0; 0 0; -3 0; 0 0" keyTimes="0;0.25;0.5;0.78;1" dur="13s" repeatCount="indefinite"/>' : ""}
          </g>
          <!-- 3) 창틀 하단에 봉긋하고 포근하게 쌓인 곡선 눈더미 -->
          <path d="M122 ${y + 130} C134 ${y + 123}, 150 ${y + 122}, 164 ${y + 128} C178 ${y + 121}, 198 ${y + 121}, 214 ${y + 128} C228 ${y + 122}, 246 ${y + 123}, 258 ${y + 129} L258 ${y + 136} L122 ${y + 136} Z" fill="#FFFFFF" opacity="0.95" />
          <path d="M122 ${y + 130} C134 ${y + 123}, 150 ${y + 122}, 164 ${y + 128} C178 ${y + 121}, 198 ${y + 121}, 214 ${y + 128} C228 ${y + 122}, 246 ${y + 123}, 258 ${y + 129}" fill="none" stroke="#C5D5E4" stroke-width="0.95" />
          ${glassSheen(0.14)}
        `;
      }

      case "view_cherry_blossom": {
        const petals = [
          { startX: -14, startY: -14, endX: 96, s: 1.05, dur: 6.4, begin: -1.0, fill: "#F5B8C8", far: false },
          { startX: 18, startY: -14, endX: 138, s: 0.78, dur: 8.6, begin: -4.2, fill: "#F9D0DC", far: true },
          { startX: 48, startY: -14, endX: 158, s: 1.0, dur: 6.9, begin: -2.6, fill: "#F2AEC1", far: false },
          { startX: -20, startY: -14, endX: 78, s: 0.72, dur: 9.2, begin: -5.5, fill: "#FAD6E0", far: true },
          { startX: 76, startY: -14, endX: 166, s: 0.96, dur: 6.1, begin: -3.1, fill: "#F5B8C8", far: false },
          { startX: 6, startY: -14, endX: 122, s: 0.85, dur: 7.4, begin: -6.1, fill: "#F7C5D3", far: false },
          { startX: 34, startY: -14, endX: 148, s: 0.7, dur: 9.5, begin: -0.4, fill: "#FAD6E0", far: true },
          // 추가된 좌·우측 벚꽃 가지에서 흩날리는 꽃잎
          { startX: 92, startY: 22, endX: 146, s: 0.94, dur: 6.6, begin: -1.5, fill: "#F9CDD9", far: false },
          { startX: 112, startY: 16, endX: 154, s: 0.76, dur: 8.1, begin: -4.7, fill: "#FCE0E8", far: true },
          { startX: 14, startY: 48, endX: 98, s: 0.86, dur: 6.2, begin: -3.4, fill: "#F5B8C8", far: false },
          // 주기적 '꽃바람' 순간 추가 꽃잎
          { startX: -24, startY: -14, endX: 144, s: 0.92, dur: 5.2, begin: -1.8, fill: "#F4B4C6", gust: true },
          { startX: -10, startY: -14, endX: 154, s: 0.84, dur: 5.4, begin: -2.1, fill: "#F9D0DC", gust: true },
          { startX: 4, startY: -14, endX: 160, s: 1.02, dur: 5.0, begin: -2.4, fill: "#F2AEC1", gust: true }
        ];
        const petalsMarkup = petals
          .map((p, idx) => {
            const staticX = 24 + ((idx * 29) % 94);
            const staticY = 22 + ((idx * 23) % 98);
            const baseOp = p.far ? 0.62 : 0.92;
            const gustAnim =
              animated && p.gust
                ? `<animate attributeName="opacity" values="0;0;0.92;0.88;0;0" keyTimes="0;0.58;0.66;0.86;0.95;1" dur="12.5s" begin="${p.begin}s" repeatCount="indefinite"/>`
                : "";
            const branchFadeAnim =
              animated && !p.gust && p.startY > 0
                ? `<animate attributeName="opacity" values="0;${baseOp};${baseOp};0" keyTimes="0;0.1;0.86;1" dur="${p.dur}s" begin="${p.begin}s" repeatCount="indefinite"/>`
                : "";
            return `
              <g transform="translate(${x}, ${y})" opacity="${p.gust && animated ? 0 : baseOp}">
                ${gustAnim}
                ${branchFadeAnim}
                <g ${animated ? "" : `transform="translate(${staticX}, ${staticY})"`}>
                  <g>
                    <g>
                      <!-- 3D 팔랑팔랑 뒤집힘 (scaleY + rotate 조합) -->
                      <path d="M0 -3.2 C2.8 -3.6, 4.4 -1.2, 3.6 1.2 C2.6 3.2, 0.8 3.6, 0 2.2 C-0.8 3.6, -2.6 3.2, -3.6 1.2 C-4.4 -1.2, -2.8 -3.6, 0 -3.2 Z" transform="scale(${p.s})" fill="${p.fill}" stroke="#C9879A" stroke-width="0.55">
                        ${animated ? `<animateTransform attributeName="transform" type="scale" values="${p.s} ${p.s}; ${p.s} ${(p.s * 0.25).toFixed(2)}; ${p.s} ${p.s}" dur="${(2.1 + (idx % 3) * 0.5).toFixed(1)}s" begin="${p.begin}s" repeatCount="indefinite"/>` : ""}
                      </path>
                      ${animated ? `<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="${(p.dur * 0.72).toFixed(1)}s" begin="${p.begin}s" repeatCount="indefinite"/>` : `transform="rotate(${idx % 2 === 0 ? -24 : 28})"`}
                    </g>
                    ${animated ? `<animateTransform attributeName="transform" type="translate" values="-6 0; 6 0; -6 0" dur="${(2.8 + (idx % 3) * 0.6).toFixed(1)}s" begin="${p.begin}s" repeatCount="indefinite"/>` : ""}
                  </g>
                  ${animated ? `<animateTransform attributeName="transform" type="translate" from="${p.startX} ${p.startY}" to="${p.endX} 150" dur="${p.dur}s" begin="${p.begin}s" repeatCount="indefinite"/>` : ""}
                </g>
              </g>
            `;
          })
          .join("");
        return `
          <defs>
            <linearGradient id="${prefix}wvBlossomGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#D4E8F6"/>
              <stop offset="38%" stop-color="#F5DFEA"/>
              <stop offset="76%" stop-color="#FDEEF3"/>
              <stop offset="100%" stop-color="#FFF9FB"/>
            </linearGradient>
          </defs>
          <!-- 1) 맑은 봄 파스텔 스카이블루→핑크 하늘 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvBlossomGrad)" />

          <!-- 1-2) 원경 파스텔 핑크 벚꽃나무 실루엣(몽글몽글한 수관 3그루) + 봄 언덕 -->
          <g transform="translate(${x}, ${y})">
            <!-- 가장 먼 중앙 벚꽃나무 수관 (아주 은은하게) -->
            <g opacity="0.46">
              <path d="M68 134 L68 117" stroke="#B79298" stroke-width="1.6" stroke-linecap="round"/>
              <circle cx="59" cy="114" r="9.5" fill="#F5C9D7"/>
              <circle cx="69" cy="109" r="11" fill="#F9DAE4"/>
              <circle cx="79" cy="114" r="8.8" fill="#F5C9D7"/>
            </g>
            <!-- 좌측 원경 벚꽃나무 -->
            <g opacity="0.62">
              <path d="M26 136 L26 113 M26 121 L20 115" stroke="#A68287" stroke-width="1.9" stroke-linecap="round"/>
              <circle cx="14" cy="112" r="10.5" fill="#F2BFD0"/>
              <circle cx="24" cy="104" r="12.5" fill="#F7D0DC"/>
              <circle cx="36" cy="109" r="11" fill="#FADCE6"/>
              <circle cx="29" cy="115" r="9.5" fill="#F4C5D4"/>
            </g>
            <!-- 우측 원경 벚꽃나무 -->
            <g opacity="0.64">
              <path d="M111 136 L111 112 M111 120 L117 114" stroke="#A68287" stroke-width="1.9" stroke-linecap="round"/>
              <circle cx="99" cy="110" r="10.8" fill="#F4C5D4"/>
              <circle cx="111" cy="102" r="13" fill="#FADCE6"/>
              <circle cx="123" cy="109" r="11.2" fill="#F2BFD0"/>
              <circle cx="107" cy="115" r="9.2" fill="#F7D0DC"/>
            </g>
          </g>
          <!-- 원경 은은한 봄 언덕 -->
          <path d="M122 ${y + 125} Q158 ${y + 116} 198 ${y + 123} T258 ${y + 120} L258 ${y + 136} L122 ${y + 136} Z" fill="#F0CED9" opacity="0.52" />

          <!-- 2) 풍성한 근경 벚꽃 가지 4종 (중앙 시야는 시원하게 개방) -->
          <!-- 2-A) 좌측 상단 메인 벚꽃 가지 (풍성한 꽃송이 + 아기자기한 꽃봉오리 보강) -->
          <g transform="translate(${x}, ${y})">
            <g>
              <path d="M-2 10 Q22 16 46 31 M16 15 Q26 6 39 4 M8 14 Q14 25 22 33" fill="none" stroke="#7A5B52" stroke-width="1.5" stroke-linecap="round"/>
              <circle cx="13" cy="14" r="6.8" fill="#F9CDD9" opacity="0.94"/>
              <circle cx="24" cy="11" r="6.0" fill="#FCE0E8" opacity="0.95"/>
              <circle cx="34" cy="7" r="5.4" fill="#F7C2D1" opacity="0.92"/>
              <circle cx="30" cy="21" r="6.4" fill="#F9CDD9" opacity="0.94"/>
              <circle cx="43" cy="29" r="5.6" fill="#FCE0E8" opacity="0.93"/>
              <circle cx="19" cy="26" r="5.2" fill="#F7C2D1" opacity="0.90"/>
              <ellipse cx="49" cy="32" rx="2.4" ry="1.6" transform="rotate(24 49 32)" fill="#F19FB5"/>
              <ellipse cx="41" cy="4" rx="2.1" ry="1.4" transform="rotate(-14 41 4)" fill="#F19FB5"/>
              <circle cx="13" cy="14" r="1.4" fill="#E397A8"/>
              <circle cx="24" cy="11" r="1.2" fill="#E397A8"/>
              <circle cx="30" cy="21" r="1.3" fill="#E397A8"/>
              <circle cx="43" cy="29" r="1.2" fill="#E397A8"/>
              ${animated ? '<animateTransform attributeName="transform" type="rotate" values="-2.5 0 10; 2.8 0 10; -2.5 0 10" dur="5.2s" repeatCount="indefinite"/>' : ""}
            </g>
          </g>

          <!-- 2-B) 우측 상단 메인 벚꽃 가지 (안쪽으로 우아하게 드리움) -->
          <g transform="translate(${x}, ${y})">
            <g>
              <path d="M138 13 Q114 19 90 34 M120 18 Q109 9 96 7 M110 24 Q118 31 124 38" fill="none" stroke="#7A5B52" stroke-width="1.45" stroke-linecap="round"/>
              <circle cx="124" cy="15" r="6.6" fill="#F9CDD9" opacity="0.93"/>
              <circle cx="113" cy="12" r="5.9" fill="#FCE0E8" opacity="0.95"/>
              <circle cx="101" cy="9" r="5.1" fill="#F7C2D1" opacity="0.9"/>
              <circle cx="106" cy="23" r="6.3" fill="#F9CDD9" opacity="0.92"/>
              <circle cx="93" cy="31" r="5.5" fill="#FCE0E8" opacity="0.93"/>
              <circle cx="121" cy="27" r="5.3" fill="#F7C2D1" opacity="0.9"/>
              <circle cx="124" cy="36" r="4.6" fill="#FCE0E8" opacity="0.88"/>
              <circle cx="124" cy="15" r="1.4" fill="#E397A8"/>
              <circle cx="106" cy="23" r="1.3" fill="#E397A8"/>
              <circle cx="93" cy="31" r="1.2" fill="#E397A8"/>
              ${animated ? '<animateTransform attributeName="transform" type="rotate" values="2.6 138 13; -2.4 138 13; 2.6 138 13" dur="5.8s" begin="-1.6s" repeatCount="indefinite"/>' : ""}
            </g>
          </g>

          <!-- 2-C) 좌측 가장자리 작은 서브 벚꽃 가지 -->
          <g transform="translate(${x}, ${y})">
            <g>
              <path d="M-2 52 Q12 48 25 56" fill="none" stroke="#7A5B52" stroke-width="1.25" stroke-linecap="round"/>
              <circle cx="8" cy="49" r="5.2" fill="#FCE0E8" opacity="0.92"/>
              <circle cx="16" cy="52" r="4.9" fill="#F9CDD9" opacity="0.9"/>
              <circle cx="24" cy="56" r="4.4" fill="#F7C2D1" opacity="0.9"/>
              <circle cx="12" cy="58" r="4.1" fill="#FCE0E8" opacity="0.86"/>
              <circle cx="16" cy="52" r="1.15" fill="#E397A8"/>
              ${animated ? '<animateTransform attributeName="transform" type="rotate" values="-2.8 0 52; 3.0 0 52; -2.8 0 52" dur="4.7s" begin="-0.9s" repeatCount="indefinite"/>' : ""}
            </g>
          </g>

          <!-- 2-D) 우측 가장자리 작은 서브 벚꽃 가지 -->
          <g transform="translate(${x}, ${y})">
            <g>
              <path d="M138 60 Q124 56 113 63" fill="none" stroke="#7A5B52" stroke-width="1.25" stroke-linecap="round"/>
              <circle cx="129" cy="58" r="5.0" fill="#F9CDD9" opacity="0.92"/>
              <circle cx="121" cy="60" r="4.8" fill="#FCE0E8" opacity="0.92"/>
              <circle cx="114" cy="63" r="4.3" fill="#F7C2D1" opacity="0.88"/>
              <circle cx="125" cy="66" r="4.0" fill="#FCE0E8" opacity="0.86"/>
              <circle cx="121" cy="60" r="1.15" fill="#E397A8"/>
              ${animated ? '<animateTransform attributeName="transform" type="rotate" values="2.8 138 60; -2.6 138 60; 2.8 138 60" dur="5.1s" begin="-2.4s" repeatCount="indefinite"/>' : ""}
            </g>
          </g>

          <!-- 3) 3D 뒤집힘 벚꽃잎 + 주기적 꽃바람 -->
          ${petalsMarkup}
          ${glassSheen(0.14)}
        `;
      }

      case "view_autumn_sunset": {
        const leaves = [
          { xOff: 22, dur: 7.4, begin: -1.1, sway: 13, fill: "#E07432", kind: "maple", s: 1.02, far: false, rotDir: 1 },
          { xOff: 52, dur: 9.2, begin: -4.8, sway: -11, fill: "#E6AE46", kind: "curved", s: 0.84, far: true, rotDir: -1 },
          { xOff: 84, dur: 6.8, begin: -2.4, sway: 14, fill: "#C6462E", kind: "maple", s: 1.06, far: false, rotDir: 1 },
          { xOff: 112, dur: 8.6, begin: -6.2, sway: -12, fill: "#E07432", kind: "curved", s: 0.98, far: false, rotDir: -1 },
          { xOff: 38, dur: 8.1, begin: -3.5, sway: 11, fill: "#E6AE46", kind: "maple", s: 0.94, far: false, rotDir: 1 },
          { xOff: 98, dur: 9.8, begin: -0.6, sway: -10, fill: "#C6462E", kind: "curved", s: 0.80, far: true, rotDir: -1 },
          { xOff: 68, dur: 7.6, begin: -5.9, sway: 12, fill: "#E07432", kind: "maple", s: 0.96, far: false, rotDir: 1 }
        ];
        // 끝이 뾰족하고 살짝 휘어진 아기자기한 단풍잎 & 가을 나뭇잎 실루엣 (작은 줄기 포함)
        const leafPath = (kind) =>
          kind === "maple"
            ? "M0 -5.6 L1.3 -2.0 L4.9 -2.5 L2.3 0.4 L4.1 3.4 L0.8 2.1 L0.4 4.6 L-0.4 4.6 L-0.8 2.1 L-4.1 3.4 L-2.3 0.4 L-4.9 -2.5 L-1.3 -2.0 Z"
            : "M-4.8 2.8 C-3.2 -2.6, 1.2 -5.2, 5.4 -3.6 C4.0 1.4, 0.2 4.0, -4.8 2.8 Z";
        const leavesMarkup = leaves
          .map((l, idx) => {
            const staticY = 20 + ((idx * 25) % 98);
            const swayDur = (3.4 + (idx % 3) * 0.5).toFixed(1);
            const rotDur = (l.dur * 0.85).toFixed(1);
            const rotVals = l.rotDir > 0 ? "-28; 42; -18; 56; -28" : "30; -44; 20; -54; 30";
            return `
              <g transform="translate(${x + l.xOff}, ${y})" opacity="${l.far ? "0.68" : "0.95"}">
                <g ${animated ? "" : `transform="translate(0, ${staticY})"`}>
                  <g>
                    <g>
                      <g transform="scale(${l.s})">
                        <path d="${leafPath(l.kind)}" fill="${l.fill}" stroke="#592818" stroke-width="0.6" stroke-linejoin="round"/>
                        ${l.kind === "curved" ? '<path d="M-4.4 2.4 Q0.4 -0.4 4.4 -3.0" fill="none" stroke="#592818" stroke-width="0.45" stroke-linecap="round" opacity="0.55"/>' : ""}
                      </g>
                      ${animated ? `<animateTransform attributeName="transform" type="rotate" values="${rotVals}" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1; 0.42 0 0.58 1; 0.42 0 0.58 1" dur="${rotDur}s" begin="${l.begin}s" repeatCount="indefinite"/>` : `transform="rotate(${idx % 2 === 0 ? -22 : 28})"`}
                    </g>
                    ${animated ? `<animateTransform attributeName="transform" type="translate" values="${-l.sway} 0; ${l.sway} 0; ${-l.sway} 0" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" dur="${swayDur}s" begin="${l.begin}s" repeatCount="indefinite"/>` : ""}
                  </g>
                  ${animated ? `<animateTransform attributeName="transform" type="translate" from="0 -14" to="0 150" dur="${l.dur}s" begin="${l.begin}s" repeatCount="indefinite"/>` : ""}
                </g>
              </g>
            `;
          })
          .join("");
        return `
          <defs>
            <linearGradient id="${prefix}wvAutumnGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#5E4B6B"/>
              <stop offset="34%" stop-color="#C96A48"/>
              <stop offset="70%" stop-color="#F0A25C"/>
              <stop offset="100%" stop-color="#FCE0A6"/>
            </linearGradient>
            <radialGradient id="${prefix}wvAutumnSunHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#FFF7DC" stop-opacity="0.94"/>
              <stop offset="34%" stop-color="#FFD486" stop-opacity="0.56"/>
              <stop offset="68%" stop-color="#F49A52" stop-opacity="0.20"/>
              <stop offset="100%" stop-color="#F0A25C" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <!-- 1) 딥 바이올렛→붉은 오렌지→앰버 골드 깊은 노을 하늘 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvAutumnGrad)" />
          <!-- 2) 지평선 쪽으로 낮게 걸린 저녁 해 + 부드럽게 번지는 다층 노을 후광 -->
          <g transform="translate(174, ${y + 106})">
            <circle cx="0" cy="0" r="44" fill="url(#${prefix}wvAutumnSunHalo)">
              ${animated ? '<animate attributeName="opacity" values="0.72;1;0.72" dur="5.8s" repeatCount="indefinite"/>' : ""}
            </circle>
            <circle cx="0" cy="0" r="22" fill="#FFE6A8" opacity="0.42" />
            <circle cx="0" cy="0" r="13.5" fill="#FFF3CD" opacity="0.94" />
          </g>
          <!-- 붉은 노을 구름 띠 -->
          <g transform="translate(${x}, ${y + 42})" opacity="0.56">
            <path d="M0 3 Q18 -3 40 2 Q52 4 62 1" fill="none" stroke="#F6B58A" stroke-width="4.0" stroke-linecap="round">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-68 0" to="156 0" dur="28s" begin="-8s" repeatCount="indefinite"/>' : 'transform="translate(18, 0)"'}
            </path>
          </g>
          <g transform="translate(${x}, ${y + 72})" opacity="0.50">
            <path d="M0 3 Q16 -2 34 3" fill="none" stroke="#FFD09B" stroke-width="3.4" stroke-linecap="round">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-44 0" to="152 0" dur="23s" begin="-14s" repeatCount="indefinite"/>' : 'transform="translate(82, 0)"'}
            </path>
          </g>
          <!-- 부드럽게 정리된 2단 원경 가을 능선 실루엣 -->
          <path d="M122 ${y + 120} Q156 ${y + 111} 192 ${y + 118} Q226 ${y + 111} 258 ${y + 117} L258 ${y + 136} L122 ${y + 136} Z" fill="#78413A" opacity="0.52" />
          <path d="M122 ${y + 126} Q168 ${y + 119} 214 ${y + 125} Q238 ${y + 122} 258 ${y + 124} L258 ${y + 136} L122 ${y + 136} Z" fill="#522B29" opacity="0.72" />
          <!-- 3) 단풍잎·곡선 가을잎 좌우 살랑임 + 천천히 회전 낙하 -->
          ${leavesMarkup}
          ${glassSheen(0.12)}
        `;
      }

      case "view_summer_leaves": {
        const driftingLeaves = [
          // 근경 선명한 나뭇잎 3개 (상단 좌·중앙·우 가지에서 바람을 타고 곡선 활공)
          {
            path: "28 24; 56 44; 82 68; 112 96; 144 128",
            swayX: 8,
            swayY: 3,
            swayDur: 3.1,
            flipDur: 2.3,
            rotVals: "-26; 32; -18; 38; -26",
            rotDur: 4.4,
            dur: 8.6,
            begin: -1.4,
            s: 1.04,
            fill: "#C5E2AE",
            stroke: "#3B5231",
            far: false,
            staticX: 54,
            staticY: 56
          },
          {
            path: "66 18; 48 44; 76 74; 58 106; 94 142",
            swayX: 7,
            swayY: 2.5,
            swayDur: 3.5,
            flipDur: 2.7,
            rotVals: "24; -34; 22; -28; 24",
            rotDur: 4.8,
            dur: 9.4,
            begin: -4.8,
            s: 0.96,
            fill: "#B6D89B",
            stroke: "#3B5231",
            far: false,
            staticX: 78,
            staticY: 76
          },
          {
            path: "108 28; 84 52; 54 78; 28 108; -6 138",
            swayX: 8.5,
            swayY: 2.8,
            swayDur: 3.3,
            flipDur: 2.5,
            rotVals: "30; -26; 36; -20; 30",
            rotDur: 4.6,
            dur: 8.9,
            begin: -7.1,
            s: 1.0,
            fill: "#CFE8BA",
            stroke: "#3B5231",
            far: false,
            staticX: 98,
            staticY: 64
          },
          // 원경 작고 연한 나뭇잎 2개 (깊이감 레이어)
          {
            path: "16 14; 44 42; 74 72; 102 104; 134 142",
            swayX: 6,
            swayY: 2,
            swayDur: 3.9,
            flipDur: 3.0,
            rotVals: "-20; 28; -24; 22; -20",
            rotDur: 5.4,
            dur: 11.2,
            begin: -3.2,
            s: 0.72,
            fill: "#A2C98F",
            stroke: "#4D6E42",
            far: true,
            staticX: 38,
            staticY: 88
          },
          {
            path: "98 16; 72 46; 46 78; 24 110; -4 144",
            swayX: 5.5,
            swayY: 2,
            swayDur: 4.2,
            flipDur: 3.2,
            rotVals: "22; -30; 18; -24; 22",
            rotDur: 5.6,
            dur: 11.8,
            begin: -8.6,
            s: 0.68,
            fill: "#B3D59E",
            stroke: "#4D6E42",
            far: true,
            staticX: 106,
            staticY: 96
          }
        ];
        const driftingLeavesMarkup = driftingLeaves
          .map((lf, idx) => {
            const baseOp = lf.far ? 0.58 : 0.92;
            const strokeW = lf.far ? "0.55" : "0.75";
            const veinOp = lf.far ? "0.35" : "0.55";
            return `
              <g transform="translate(${x}, ${y})" opacity="${animated ? 0 : baseOp}">
                ${animated ? `<animate attributeName="opacity" values="0;${baseOp};${baseOp};${(baseOp * 0.75).toFixed(2)};0" keyTimes="0;0.1;0.74;0.88;1" dur="${lf.dur}s" begin="${lf.begin}s" repeatCount="indefinite"/>` : ""}
                <g ${animated ? "" : `transform="translate(${lf.staticX}, ${lf.staticY})"`}>
                  <g>
                    <g>
                      <!-- 3D 바람결 뒤집힘(scaleY) + 잎맥 디테일 -->
                      <g transform="scale(${lf.s})">
                        <path d="M-5.4 0 C-3.2 -3.1, 2.4 -3.1, 5.4 0 C2.4 3.1, -3.2 3.1, -5.4 0 Z" fill="${lf.fill}" stroke="${lf.stroke}" stroke-width="${strokeW}" stroke-linejoin="round"/>
                        <line x1="-4.2" y1="0" x2="3.8" y2="0" stroke="${lf.stroke}" stroke-width="0.55" stroke-linecap="round" opacity="${veinOp}"/>
                        ${animated ? `<animateTransform attributeName="transform" type="scale" values="${lf.s} ${lf.s}; ${lf.s} ${(lf.s * 0.28).toFixed(2)}; ${lf.s} ${lf.s}" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" dur="${lf.flipDur}s" begin="${lf.begin}s" repeatCount="indefinite"/>` : ""}
                      </g>
                      ${animated ? `<animateTransform attributeName="transform" type="rotate" values="${lf.rotVals}" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1; 0.42 0 0.58 1; 0.42 0 0.58 1" dur="${lf.rotDur}s" begin="${lf.begin}s" repeatCount="indefinite"/>` : `transform="rotate(${idx % 2 === 0 ? -18 : 24})"`}
                    </g>
                    <!-- 사인파(Sine wave) 살랑거림 -->
                    ${animated ? `<animateTransform attributeName="transform" type="translate" values="${-lf.swayX} ${-lf.swayY}; ${lf.swayX} ${lf.swayY}; ${-lf.swayX} ${-lf.swayY}" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" dur="${lf.swayDur}s" begin="${lf.begin}s" repeatCount="indefinite"/>` : ""}
                  </g>
                  <!-- 대각선/곡선 바람결 활공 경로 -->
                  ${animated ? `<animateTransform attributeName="transform" type="translate" values="${lf.path}" dur="${lf.dur}s" begin="${lf.begin}s" repeatCount="indefinite"/>` : ""}
                </g>
              </g>
            `;
          })
          .join("");
        return `
          <defs>
            <linearGradient id="${prefix}wvSummerGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#AED8EE"/>
              <stop offset="38%" stop-color="#D2EDE4"/>
              <stop offset="76%" stop-color="#EDF8ED"/>
              <stop offset="100%" stop-color="#FAFBF2"/>
            </linearGradient>
            <radialGradient id="${prefix}wvLeafSun" cx="22%" cy="14%" r="68%">
              <stop offset="0%" stop-color="#FFF5C4" stop-opacity="0.74"/>
              <stop offset="52%" stop-color="#E8F5D4" stop-opacity="0.24"/>
              <stop offset="100%" stop-color="#EDF8ED" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="${prefix}wvSummerShaftGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#FFF8D2" stop-opacity="0.34"/>
              <stop offset="55%" stop-color="#FFFBE4" stop-opacity="0.14"/>
              <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <!-- 1) 맑은 여름빛 연하늘→연민트 하늘 + 따사로운 햇살 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvSummerGrad)" />
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvLeafSun)" opacity="0.68">
            ${animated ? '<animate attributeName="opacity" values="0.46;0.86;0.46" dur="5.2s" repeatCount="indefinite"/>' : ""}
          </rect>
          <!-- 1-2) 아래쪽 먼 배경 여름 뭉게구름 능선 (하단 두 칸 여백 밀도 보강) -->
          <g opacity="0.76">
            <path d="M122 ${y + 112} C129 ${y + 98}, 145 ${y + 96}, 154 ${y + 106} C164 ${y + 94}, 186 ${y + 93}, 196 ${y + 106} C206 ${y + 97}, 224 ${y + 96}, 234 ${y + 106} C244 ${y + 99}, 254 ${y + 101}, 258 ${y + 108} L258 ${y + 136} L122 ${y + 136} Z" fill="#FFFFFF" opacity="0.72" />
            <path d="M122 ${y + 120} C136 ${y + 108}, 156 ${y + 108}, 168 ${y + 116} C182 ${y + 106}, 206 ${y + 107}, 220 ${y + 116} C234 ${y + 109}, 248 ${y + 111}, 258 ${y + 117} L258 ${y + 136} L122 ${y + 136} Z" fill="#F4FAF7" opacity="0.82" />
          </g>
          <!-- 원경 부드러운 초록 수풀 언덕 -->
          <path d="M122 ${y + 125} Q156 ${y + 115} 194 ${y + 123} T258 ${y + 120} L258 ${y + 136} L122 ${y + 136} Z" fill="#B5D4A3" opacity="0.48" />

          <!-- 1-3) 좌측 상단 → 우측 하단으로 비스듬히 내려오는 은은한 여름 햇살 줄기(light shaft) -->
          <g opacity="0.75">
            <polygon points="122,${y + 6} 162,${y} 248,${y + 136} 198,${y + 136}" fill="url(#${prefix}wvSummerShaftGrad)" />
            <polygon points="154,${y} 184,${y} 258,${y + 108} 258,${y + 136}" fill="url(#${prefix}wvSummerShaftGrad)" opacity="0.72" />
            ${animated ? '<animate attributeName="opacity" values="0.54;0.88;0.54" dur="5.8s" repeatCount="indefinite"/>' : ""}
          </g>

          <!-- 2) 햇살 사이로 느리게 떠다니는 미세한 빛 알갱이 4개 + 나뭇잎 보케 -->
          <g>
            <circle cx="${x + 32}" cy="${y + 28}" r="7.2" fill="#FFF7C8" opacity="0.34">
              ${animated ? '<animate attributeName="opacity" values="0.16;0.48;0.16" dur="4.4s" repeatCount="indefinite"/>' : ""}
            </circle>
            <circle cx="${x + 98}" cy="${y + 24}" r="5.8" fill="#FFF7C8" opacity="0.30">
              ${animated ? '<animate attributeName="opacity" values="0.14;0.44;0.14" dur="5.1s" begin="-1.7s" repeatCount="indefinite"/>' : ""}
            </circle>
            <circle cx="${x + 42}" cy="${y + 64}" r="1.45" fill="#FFFCE0" opacity="0.75">
              ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; 6 -8; -3 -14; 0 0" dur="7.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.25;0.88;0.35;0.25" dur="4.2s" repeatCount="indefinite"/>' : ""}
            </circle>
            <circle cx="${x + 76}" cy="${y + 82}" r="1.6" fill="#FFFCE0" opacity="0.72">
              ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; -5 -7; 4 -12; 0 0" dur="8.4s" begin="-2.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.22;0.85;0.30;0.22" dur="4.8s" begin="-1.4s" repeatCount="indefinite"/>' : ""}
            </circle>
            <circle cx="${x + 102}" cy="${y + 96}" r="1.35" fill="#FFFCE0" opacity="0.68">
              ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; 5 -6; -2 -11; 0 0" dur="7.2s" begin="-3.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.20;0.82;0.28;0.20" dur="3.9s" begin="-0.8s" repeatCount="indefinite"/>' : ""}
            </circle>
            <circle cx="${x + 56}" cy="${y + 104}" r="1.25" fill="#FFFCE0" opacity="0.64">
              ${animated ? '<animateTransform attributeName="transform" type="translate" values="0 0; -4 -8; 3 -13; 0 0" dur="9.0s" begin="-5.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.18;0.78;0.26;0.18" dur="4.5s" begin="-2.6s" repeatCount="indefinite"/>' : ""}
            </circle>
          </g>

          <!-- 3) 겹겹이 드리워진 초록 나뭇가지와 잎사귀 (원경 진녹색 + 근경 연초록) -->
          <g transform="translate(${x}, ${y})">
            <g opacity="0.72">
              <path d="M-2 16 Q26 24 52 50" fill="none" stroke="#4D6E42" stroke-width="1.3" stroke-linecap="round"/>
              <ellipse cx="18" cy="24" rx="11" ry="5.4" transform="rotate(28 18 24)" fill="#8CB37C"/>
              <ellipse cx="38" cy="36" rx="10" ry="4.8" transform="rotate(-12 38 36)" fill="#9AC089"/>
              <ellipse cx="48" cy="48" rx="9" ry="4.4" transform="rotate(24 48 48)" fill="#8CB37C"/>
              ${animated ? '<animateTransform attributeName="transform" type="rotate" values="-3 0 10; 4 0 10; -3 0 10" dur="5.6s" begin="-1.1s" repeatCount="indefinite"/>' : ""}
            </g>
            <g>
              <path d="M-2 5 Q24 14 44 40" fill="none" stroke="#4F6B40" stroke-width="1.45" stroke-linecap="round"/>
              <ellipse cx="14" cy="13" rx="10.5" ry="5.3" transform="rotate(22 14 13)" fill="#BBD9A6" stroke="#3B5231" stroke-width="0.95"/>
              <ellipse cx="29" cy="22" rx="9.8" ry="4.8" transform="rotate(-16 29 22)" fill="#D2E8BE" stroke="#3B5231" stroke-width="0.9"/>
              <ellipse cx="11" cy="28" rx="8.8" ry="4.4" transform="rotate(42 11 28)" fill="#CFE6BC" stroke="#3B5231" stroke-width="0.9"/>
              <ellipse cx="40" cy="37" rx="8.8" ry="4.4" transform="rotate(18 40 37)" fill="#BBD9A6" stroke="#3B5231" stroke-width="0.9"/>
              ${animated ? '<animateTransform attributeName="transform" type="rotate" values="-4.2 0 0; 4.8 0 0; -4.2 0 0" dur="4.6s" repeatCount="indefinite"/>' : ""}
            </g>
          </g>
          <g transform="translate(${x + w}, ${y})">
            <g opacity="0.72">
              <path d="M2 18 Q-26 26 -50 54" fill="none" stroke="#4D6E42" stroke-width="1.3" stroke-linecap="round"/>
              <ellipse cx="-18" cy="26" rx="11" ry="5.4" transform="rotate(-26 -18 26)" fill="#8CB37C"/>
              <ellipse cx="-38" cy="38" rx="9.8" ry="4.7" transform="rotate(16 -38 38)" fill="#9AC089"/>
              <ellipse cx="-46" cy="52" rx="8.8" ry="4.3" transform="rotate(-22 -46 52)" fill="#8CB37C"/>
              ${animated ? '<animateTransform attributeName="transform" type="rotate" values="3.2 0 12; -4.2 0 12; 3.2 0 12" dur="5.8s" begin="-2.2s" repeatCount="indefinite"/>' : ""}
            </g>
            <g>
              <path d="M2 7 Q-24 17 -42 42" fill="none" stroke="#4F6B40" stroke-width="1.45" stroke-linecap="round"/>
              <ellipse cx="-15" cy="14" rx="10.2" ry="5.2" transform="rotate(-24 -15 14)" fill="#BBD9A6" stroke="#3B5231" stroke-width="0.95"/>
              <ellipse cx="-30" cy="25" rx="9.2" ry="4.6" transform="rotate(18 -30 25)" fill="#D2E8BE" stroke="#3B5231" stroke-width="0.9"/>
              <ellipse cx="-13" cy="31" rx="8.4" ry="4.2" transform="rotate(-38 -13 31)" fill="#CFE6BC" stroke="#3B5231" stroke-width="0.9"/>
              <ellipse cx="-39" cy="40" rx="8.2" ry="4.1" transform="rotate(-16 -39 40)" fill="#BBD9A6" stroke="#3B5231" stroke-width="0.9"/>
              ${animated ? '<animateTransform attributeName="transform" type="rotate" values="4 0 0; -4.8 0 0; 4 0 0" dur="5.0s" begin="-1.3s" repeatCount="indefinite"/>' : ""}
            </g>
          </g>
          <g transform="translate(${x + 68}, ${y})">
            <g>
              <path d="M0 -2 Q-3 14 2 27" fill="none" stroke="#4F6B40" stroke-width="1.2" stroke-linecap="round"/>
              <ellipse cx="-7.5" cy="12" rx="7.6" ry="3.7" transform="rotate(-20 -7.5 12)" fill="#D2E8BE" stroke="#3B5231" stroke-width="0.85"/>
              <ellipse cx="7.5" cy="19" rx="7.4" ry="3.6" transform="rotate(22 7.5 19)" fill="#BBD9A6" stroke="#3B5231" stroke-width="0.85"/>
              ${animated ? '<animateTransform attributeName="transform" type="rotate" values="-5.5 0 0; 5.5 0 0; -5.5 0 0" dur="4.1s" begin="-0.8s" repeatCount="indefinite"/>' : ""}
            </g>
          </g>

          <!-- 4) 바람을 타고 날아가는 근경·원경 나뭇잎 5개 (사인파 살랑거림 + 회전 + 3D 뒤집힘) -->
          ${driftingLeavesMarkup}
          ${glassSheen(0.14)}
        `;
      }

      case "view_after_rain_rainbow":
        return `
          <defs>
            <linearGradient id="${prefix}wvRainbowSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#B9DCF2"/>
              <stop offset="42%" stop-color="#DCEEF9"/>
              <stop offset="78%" stop-color="#F2F8FC"/>
              <stop offset="100%" stop-color="#FDFBF6"/>
            </linearGradient>
            <linearGradient id="${prefix}wvRainbowFadeMaskGrad" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stop-color="#000000"/>
              <stop offset="16%" stop-color="#222222"/>
              <stop offset="36%" stop-color="#999999"/>
              <stop offset="60%" stop-color="#FFFFFF"/>
              <stop offset="100%" stop-color="#FFFFFF"/>
            </linearGradient>
            <mask id="${prefix}wvRainbowEndMask">
              <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvRainbowFadeMaskGrad)" />
            </mask>
            <filter id="${prefix}wvRainbowSoft" x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur stdDeviation="2.4" />
            </filter>
          </defs>
          <!-- 1) 비 갠 뒤 맑게 갠 4단계 하늘 + 원경 언덕 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvRainbowSky)" />
          <path d="M122 ${y + 124} Q158 ${y + 114} 196 ${y + 122} T258 ${y + 119} L258 ${y + 136} L122 ${y + 136} Z" fill="#C4DFD6" opacity="0.46" />

          <!-- 2) 상단 하늘에 천천히 흐르는 얇고 폭신한 보조 흰 구름 2개 -->
          <g transform="translate(${x}, ${y + 18})" opacity="0.78">
            <path d="M0 5 C1 1, 8 -1, 13 2 C17 -3, 28 -2, 31 4 C36 4, 37 8, 31 9 L3 9 C-2 9, -2 5, 0 5 Z" fill="#FFFFFF">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-44 0" to="152 0" dur="30s" begin="-11s" repeatCount="indefinite"/>' : 'transform="translate(18, 0)"'}
            </path>
          </g>
          <g transform="translate(${x}, ${y + 34})" opacity="0.68">
            <path d="M0 4 C0 0, 7 -2, 11 2 C15 -4, 26 -3, 28 4 C33 4, 34 8, 28 9 L2 9 C-2 9, -2 4, 0 4 Z" fill="#FFFFFF">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-42 0" to="152 0" dur="26s" begin="-21s" repeatCount="indefinite"/>' : 'transform="translate(88, 0)"'}
            </path>
          </g>

          <!-- 3) 파스텔 7색 부드럽게 번지는 반투명 무지개 아치 (양 끝단 자연 페이드아웃 + 은은한 광채) -->
          <g mask="url(#${prefix}wvRainbowEndMask)" filter="url(#${prefix}wvRainbowSoft)" opacity="0.76">
            <path d="M124 ${y + 118} A66 66 0 0 1 256 ${y + 118}" stroke="#F6B2B8" stroke-width="4.4" fill="none"/>
            <path d="M128.2 ${y + 118} A61.8 61.8 0 0 1 251.8 ${y + 118}" stroke="#FACCA4" stroke-width="4.4" fill="none"/>
            <path d="M132.4 ${y + 118} A57.6 57.6 0 0 1 247.6 ${y + 118}" stroke="#FBF0A6" stroke-width="4.4" fill="none"/>
            <path d="M136.6 ${y + 118} A53.4 53.4 0 0 1 243.4 ${y + 118}" stroke="#C5E6BC" stroke-width="4.4" fill="none"/>
            <path d="M140.8 ${y + 118} A49.2 49.2 0 0 1 239.2 ${y + 118}" stroke="#AEE0F2" stroke-width="4.4" fill="none"/>
            <path d="M145 ${y + 118} A45 45 0 0 1 235 ${y + 118}" stroke="#B8CCF2" stroke-width="4.2" fill="none"/>
            <path d="M149 ${y + 118} A41 41 0 0 1 231 ${y + 118}" stroke="#D7C4F0" stroke-width="4.0" fill="none"/>
            ${animated ? '<animate attributeName="opacity" values="0.62;0.84;0.62" dur="6.4s" repeatCount="indefinite"/>' : ""}
          </g>

          <!-- 4) 무지개 앞쪽으로 겹쳐 흐르는 보송보송 근경 뭉게구름 -->
          <g transform="translate(${x}, ${y + 98})">
            <path d="M0 6 C0 0, 9 -3, 14 2 C19 -5, 33 -4, 36 4 C42 4, 43 10, 36 11 L3 11 C-3 11, -3 6, 0 6 Z" fill="#FFFFFF" stroke="#C5C9CC" stroke-width="0.85" stroke-linejoin="round">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-50 0" to="154 0" dur="19s" begin="-4s" repeatCount="indefinite"/>' : 'transform="translate(12, 0)"'}
            </path>
          </g>
          <g transform="translate(${x}, ${y + 82})">
            <path d="M0 4 C0 0, 7 -2, 11 2 C15 -4, 25 -2, 28 3 C33 3, 34 8, 28 9 L2 9 C-2 9, -2 4, 0 4 Z" fill="#FFFFFF" stroke="#C8CDD0" stroke-width="0.8" stroke-linejoin="round" opacity="0.92">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-40 0" to="150 0" dur="24s" begin="-15s" repeatCount="indefinite"/>' : 'transform="translate(86, 0)"'}
            </path>
          </g>

          <!-- 5) 포인트 액션: 비 갠 뒤 맑은 공기의 작은 십자 반짝임(빛망울) 3개 -->
          <g fill="#FFFFFF">
            <g transform="translate(${x + 34}, ${y + 46})">
              <path d="M0 -4.2 L0.9 -0.9 L4.2 0 L0.9 0.9 L0 4.2 L-0.9 0.9 L-4.2 0 L-0.9 -0.9 Z">
                ${animated ? '<animate attributeName="opacity" values="0.12;0.96;0.12" dur="3.4s" begin="-0.5s" repeatCount="indefinite"/>' : ""}
              </path>
            </g>
            <g transform="translate(${x + 94}, ${y + 38})">
              <path d="M0 -3.6 L0.8 -0.8 L3.6 0 L0.8 0.8 L0 3.6 L-0.8 0.8 L-3.6 0 L-0.8 -0.8 Z">
                ${animated ? '<animate attributeName="opacity" values="0.10;0.94;0.10" dur="4.1s" begin="-1.9s" repeatCount="indefinite"/>' : ""}
              </path>
            </g>
            <g transform="translate(${x + 114}, ${y + 72})">
              <path d="M0 -3.0 L0.7 -0.7 L3.0 0 L0.7 0.7 L0 3.0 L-0.7 0.7 L-3.0 0 L-0.7 -0.7 Z">
                ${animated ? '<animate attributeName="opacity" values="0.14;0.88;0.14" dur="3.7s" begin="-2.6s" repeatCount="indefinite"/>' : ""}
              </path>
            </g>
          </g>
          ${glassSheen(0.14)}
        `;

      case "view_firefly_night": {
        const fireflies = [
          { cx: 146, cy: y + 44, path: "0 0; 14 -12; 4 -22; -10 -10; 0 0", dur: 7.4, blink: 3.1, begin: -0.4, r: 2.1, halo: 7.5, far: false },
          { cx: 214, cy: y + 38, path: "0 0; -16 10; -8 22; 10 8; 0 0", dur: 8.6, blink: 3.8, begin: -1.8, r: 1.4, halo: 5.2, far: true },
          { cx: 174, cy: y + 76, path: "0 0; 18 -14; 8 -24; -12 -8; 0 0", dur: 6.9, blink: 2.9, begin: -2.9, r: 2.3, halo: 8.4, far: false },
          { cx: 232, cy: y + 84, path: "0 0; -14 -16; -24 -4; -6 10; 0 0", dur: 8.1, blink: 3.6, begin: -0.9, r: 1.9, halo: 6.8, far: false },
          { cx: 144, cy: y + 104, path: "0 0; 16 -10; 24 -20; 8 -6; 0 0", dur: 7.2, blink: 2.7, begin: -2.1, r: 1.5, halo: 5.6, far: true },
          { cx: 198, cy: y + 106, path: "0 0; -12 -16; 4 -24; 14 -10; 0 0", dur: 7.9, blink: 3.4, begin: -3.4, r: 2.2, halo: 7.8, far: false },
          { cx: 240, cy: y + 54, path: "0 0; -12 12; -20 -4; -4 -12; 0 0", dur: 9.0, blink: 4.1, begin: -1.3, r: 1.3, halo: 4.8, far: true }
        ];
        const fireflyMarkup = fireflies
          .map((f) => `
            <g transform="translate(${f.cx}, ${f.cy})" opacity="${f.far ? "0.72" : "1"}">
              <g>
                <circle cx="0" cy="0" r="${f.halo}" fill="url(#${prefix}wvFireflyGlow)">
                  ${animated ? `<animate attributeName="opacity" values="0.08;0.88;0.12;0.96;0.08" dur="${f.blink}s" begin="${f.begin}s" repeatCount="indefinite"/>` : ""}
                </circle>
                <circle cx="0" cy="0" r="${f.r}" fill="#EFFC92">
                  ${animated ? `<animate attributeName="opacity" values="0.16;1;0.22;1;0.16" dur="${f.blink}s" begin="${f.begin}s" repeatCount="indefinite"/>` : ""}
                </circle>
                ${animated ? `<animateTransform attributeName="transform" type="translate" values="${f.path}" dur="${f.dur}s" begin="${f.begin}s" repeatCount="indefinite"/>` : ""}
              </g>
            </g>
          `)
          .join("");
        return `
          <defs>
            <linearGradient id="${prefix}wvFireflySky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0E1924"/>
              <stop offset="38%" stop-color="#152633"/>
              <stop offset="74%" stop-color="#1E363B"/>
              <stop offset="100%" stop-color="#2B4642"/>
            </linearGradient>
            <radialGradient id="${prefix}wvFireflyGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#F6FF9E" stop-opacity="0.94"/>
              <stop offset="32%" stop-color="#DCF874" stop-opacity="0.52"/>
              <stop offset="68%" stop-color="#B0E454" stop-opacity="0.18"/>
              <stop offset="100%" stop-color="#8FD042" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <!-- 1) 깊은 숲빛 남청색 밤하늘 + 희미하게 반짝이는 밤별 6개 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvFireflySky)" />
          <g fill="#DCEBD8">
            <circle cx="142" cy="${y + 18}" r="0.95" opacity="0.58">${animated ? '<animate attributeName="opacity" values="0.28;0.72;0.28" dur="4.2s" repeatCount="indefinite"/>' : ""}</circle>
            <circle cx="164" cy="${y + 32}" r="0.75" opacity="0.45"/>
            <circle cx="190" cy="${y + 16}" r="0.9" opacity="0.52">${animated ? '<animate attributeName="opacity" values="0.24;0.66;0.24" dur="5.0s" begin="-1.8s" repeatCount="indefinite"/>' : ""}</circle>
            <circle cx="216" cy="${y + 24}" r="1.05" opacity="0.60">${animated ? '<animate attributeName="opacity" values="0.30;0.76;0.30" dur="4.6s" begin="-0.9s" repeatCount="indefinite"/>' : ""}</circle>
            <circle cx="238" cy="${y + 15}" r="0.8" opacity="0.46"/>
            <circle cx="244" cy="${y + 34}" r="0.7" opacity="0.40"/>
          </g>

          <!-- 2) 원경(약간 밝은 짙은 남초록) + 근경(진한 숲색) 2겹의 완만한 언덕·나무 실루엣 -->
          <path d="M122 ${y + 108} Q134 ${y + 92} 148 ${y + 102} Q162 ${y + 88} 178 ${y + 100} Q196 ${y + 86} 214 ${y + 101} Q232 ${y + 90} 246 ${y + 101} Q253 ${y + 95} 258 ${y + 99} L258 ${y + 136} L122 ${y + 136} Z" fill="#1F3B39" opacity="0.82" />
          <path d="M122 ${y + 120} Q140 ${y + 105} 162 ${y + 116} Q186 ${y + 102} 212 ${y + 115} Q236 ${y + 104} 258 ${y + 115} L258 ${y + 136} L122 ${y + 136} Z" fill="#0E1E1D" opacity="0.92" />
          <!-- 좌·우 숲 나뭇잎 실루엣 -->
          <path d="M122 ${y + 72} Q134 ${y + 78} 138 ${y + 94} Q130 ${y + 98} 122 ${y + 108} Z" fill="#122423" opacity="0.78" />
          <path d="M258 ${y + 68} Q244 ${y + 76} 242 ${y + 92} Q248 ${y + 98} 258 ${y + 108} Z" fill="#122423" opacity="0.78" />

          <!-- 3) 유기적 곡선 궤적 + 숨 쉬듯 명멸하는 반딧불이 -->
          ${fireflyMarkup}
          ${glassSheen(0.08)}
        `;
      }

      case "view_sunny_clouds":
        // 1번 '뭉게구름 맑은 날': 다중 하늘 + 3중 대기광 태양 + 사선 햇살 줄기 + 원경/근경 구름 + 먼 새떼 실루엣
        return `
          <defs>
            <linearGradient id="${prefix}wvSunnyGrad" x1="0.78" y1="0" x2="0.22" y2="1">
              <stop offset="0%" stop-color="#D8EAF5"/>
              <stop offset="36%" stop-color="#F5E2C8"/>
              <stop offset="74%" stop-color="#FCEFD9"/>
              <stop offset="100%" stop-color="#FEF9EE"/>
            </linearGradient>
            <radialGradient id="${prefix}wvSunHaloOuter" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#FFE69E" stop-opacity="0.85"/>
              <stop offset="32%" stop-color="#FFD480" stop-opacity="0.42"/>
              <stop offset="68%" stop-color="#FFE4A8" stop-opacity="0.14"/>
              <stop offset="100%" stop-color="#FCEFD9" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="${prefix}wvSunRayGrad" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#FFF2C4" stop-opacity="0.44"/>
              <stop offset="60%" stop-color="#FFF5D4" stop-opacity="0.16"/>
              <stop offset="100%" stop-color="#FEF9EE" stop-opacity="0"/>
            </linearGradient>
            <filter id="${prefix}wvSunRaySoft" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.6" />
            </filter>
          </defs>
          <!-- 1) 4단계 맑은 아침 하늘 -->
          <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${prefix}wvSunnyGrad)" />
          <!-- 원경 부드러운 언덕 실루엣 -->
          <path d="M122 ${y + 125} Q158 ${y + 115} 198 ${y + 123} T258 ${y + 120} L258 ${y + 136} L122 ${y + 136} Z" fill="#E3D7C3" opacity="0.42" />

          <!-- 2) 창문을 사선으로 가로지르는 부드러운 햇살 줄기 -->
          <g filter="url(#${prefix}wvSunRaySoft)" opacity="0.62">
            <polygon points="236,${y + 24} 122,${y + 88} 122,${y + 122} 238,${y + 34}" fill="url(#${prefix}wvSunRayGrad)"/>
            <polygon points="238,${y + 28} 148,${y + 136} 188,${y + 136} 246,${y + 36}" fill="url(#${prefix}wvSunRayGrad)" opacity="0.8"/>
            ${animated ? '<animate attributeName="opacity" values="0.46;0.74;0.46" dur="5.8s" repeatCount="indefinite"/>' : ""}
          </g>

          <!-- 3) 3중 대기광이 숨 쉬는 따뜻한 태양 -->
          <g transform="translate(234, ${y + 24})">
            <circle cx="0" cy="0" r="34" fill="url(#${prefix}wvSunHaloOuter)">
              ${animated ? '<animate attributeName="opacity" values="0.72;1;0.72" dur="4.6s" repeatCount="indefinite"/>' : ""}
            </circle>
            <circle cx="0" cy="0" r="16" fill="#FFE69E" opacity="0.48">
              ${animated ? '<animate attributeName="r" values="15;17.5;15" dur="4.6s" repeatCount="indefinite"/>' : ""}
            </circle>
            <circle cx="0" cy="0" r="9.2" fill="#FBD07A" stroke="#E08B3C" stroke-width="0.9"/>
          </g>

          <!-- 4) 원경 느린 뭉게구름 2개 (구름 원근감 레이어) -->
          <g transform="translate(${x}, ${y + 42})" opacity="0.64">
            <path d="M0 4 C0 0, 6 -2, 10 2 C14 -3, 24 -2, 26 3 C30 3, 31 7, 26 8 L2 8 C-2 8, -2 4, 0 4 Z" fill="#FFFFFF">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-38 0" to="152 0" dur="30s" begin="-12s" repeatCount="indefinite"/>' : 'transform="translate(76, 0)"'}
            </path>
          </g>
          <g transform="translate(${x}, ${y + 72})" opacity="0.54">
            <path d="M0 3.5 C0 0.5, 5 -1.5, 8.5 1.5 C12 -2.5, 20 -1.5, 22 2.5 C25 2.5, 26 6, 22 6.8 L2 6.8 C-1.5 6.8, -1.5 3.5, 0 3.5 Z" fill="#FFFFFF">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-34 0" to="152 0" dur="35s" begin="-24s" repeatCount="indefinite"/>' : 'transform="translate(26, 0)"'}
            </path>
          </g>

          <!-- 5) 포인트 액션: 14초마다 멀리 작은 새 3마리 실루엣이 스쳐 지나감 -->
          ${
            animated
              ? `<g fill="none" stroke="#8F8378" stroke-width="0.95" stroke-linecap="round" opacity="0">
                  <path d="M0 0 Q2.2 -2.2 4.4 0 Q6.6 -2.2 8.8 0" />
                  <path d="M-9 5 Q-7.2 3.2 -5.4 5 Q-3.6 3.2 -1.8 5" />
                  <path d="M9 6 Q10.6 4.4 12.2 6 Q13.8 4.4 15.4 6" />
                  <animateTransform attributeName="transform" type="translate" values="112 ${y + 56}; 270 ${y + 28}" dur="14s" begin="-4s" repeatCount="indefinite"/>
                  <animate attributeName="opacity" values="0;0.58;0.58;0;0" keyTimes="0;0.1;0.42;0.52;1" dur="14s" begin="-4s" repeatCount="indefinite"/>
                </g>`
              : ""
          }

          <!-- 6) 근경 입체 뭉게구름 (다른 속도로 유유히 흐름) -->
          <g transform="translate(${x}, ${y + 34})">
            <path d="M0 6 C0 0, 9 -3, 14 2 C18 -5, 31 -4, 34 4 C40 4, 41 10, 34 11 L3 11 C-3 11, -3 6, 0 6 Z" fill="#FFFFFF" stroke="#C4B6A6" stroke-width="0.9" stroke-linejoin="round">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-48 0" to="154 0" dur="20s" begin="-5s" repeatCount="indefinite"/>' : 'transform="translate(16, 0)"'}
            </path>
          </g>
          <g transform="translate(${x}, ${y + 92})">
            <path d="M0 5 C0 0, 7 -2, 11 2 C15 -3, 26 -2, 29 4 C34 4, 35 9, 29 10 L2 10 C-2 10, -2 5, 0 5 Z" fill="#FFFFFF" stroke="#C9BCAC" stroke-width="0.85" stroke-linejoin="round" opacity="0.92">
              ${animated ? '<animateTransform attributeName="transform" type="translate" from="-42 0" to="152 0" dur="16.5s" begin="-10s" repeatCount="indefinite"/>' : 'transform="translate(52, 0)"'}
            </path>
          </g>
          ${glassSheen(0.14)}
        `;

      default:
        // 미착용 상태: 깨끗한 기본 빈 창문 (거실 벽면과 동일)
        return "";
    }
  }

  function getSharedLightingDefs(prefix = "") {
    return `
      <clipPath id="terrarium-tank-clip">
        <rect x="-45.6" y="-62.6" width="91.2" height="47.2" rx="2.0" />
      </clipPath>
      <linearGradient id="terrariumLedConeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#FFF9DC" stop-opacity="0.72"/>
        <stop offset="35%" stop-color="#F2FBE4" stop-opacity="0.46"/>
        <stop offset="72%" stop-color="#E6F6D8" stop-opacity="0.26"/>
        <stop offset="100%" stop-color="#DCF0CD" stop-opacity="0.10"/>
      </linearGradient>
      <!-- 내부 소품 발광도 6스톱 지수 감쇠 적용으로 원형 경계선 제거 -->
      <radialGradient id="${prefix}lampNaturalGlowGrad" cx="50%" cy="48%" r="48%">
        <stop offset="0%" stop-color="#FFE6A8" stop-opacity="0.72"/>
        <stop offset="18%" stop-color="#FFBE55" stop-opacity="0.46"/>
        <stop offset="38%" stop-color="#FFA23E" stop-opacity="0.22"/>
        <stop offset="62%" stop-color="#EB872B" stop-opacity="0.08"/>
        <stop offset="82%" stop-color="#D97724" stop-opacity="0.02"/>
        <stop offset="100%" stop-color="#D97724" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${prefix}lampCoreGlowGrad" cx="50%" cy="50%" r="48%">
        <stop offset="0%" stop-color="#FFD07C" stop-opacity="0.44"/>
        <stop offset="26%" stop-color="#FFBE5E" stop-opacity="0.34"/>
        <stop offset="56%" stop-color="#F29E3E" stop-opacity="0.14"/>
        <stop offset="82%" stop-color="#E08228" stop-opacity="0.03"/>
        <stop offset="100%" stop-color="#D97724" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${prefix}lampDarkAuraGrad" cx="50%" cy="50%" r="48%">
        <stop offset="0%" stop-color="#FFD882" stop-opacity="0.42"/>
        <stop offset="20%" stop-color="#FFA945" stop-opacity="0.24"/>
        <stop offset="44%" stop-color="#EB8A2E" stop-opacity="0.10"/>
        <stop offset="68%" stop-color="#D97724" stop-opacity="0.03"/>
        <stop offset="86%" stop-color="#C8681C" stop-opacity="0.008"/>
        <stop offset="100%" stop-color="#C8681C" stop-opacity="0"/>
      </radialGradient>

      <radialGradient id="${prefix}fireplaceSoftMaskGrad" cx="50%" cy="50%" fx="50%" fy="22%" r="50%">
        <stop offset="0%" stop-color="#000000" stop-opacity="0.75"/>
        <stop offset="18%" stop-color="#000000" stop-opacity="0.58"/>
        <stop offset="36%" stop-color="#000000" stop-opacity="0.37"/>
        <stop offset="54%" stop-color="#000000" stop-opacity="0.20"/>
        <stop offset="70%" stop-color="#000000" stop-opacity="0.088"/>
        <stop offset="84%" stop-color="#000000" stop-opacity="0.028"/>
        <stop offset="94%" stop-color="#000000" stop-opacity="0.007"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${prefix}fireplaceSoftWarmGrad" cx="50%" cy="50%" fx="50%" fy="22%" r="50%">
        <stop offset="0%" stop-color="#FF9E3D" stop-opacity="0.29"/>
        <stop offset="20%" stop-color="#F87E26" stop-opacity="0.19"/>
        <stop offset="40%" stop-color="#EB6418" stop-opacity="0.105"/>
        <stop offset="58%" stop-color="#D95010" stop-opacity="0.045"/>
        <stop offset="74%" stop-color="#C4420C" stop-opacity="0.015"/>
        <stop offset="88%" stop-color="#B43808" stop-opacity="0.004"/>
        <stop offset="100%" stop-color="#B43808" stop-opacity="0"/>
      </radialGradient>
      <!-- 어둠 마스크: 중앙 천장등 순수 다단계 radialGradient (타원 경계 내 완전 감쇠 · feGaussianBlur 미사용) -->
      <radialGradient id="${prefix}ceilingMaskConeGrad" cx="50%" cy="46%" fx="50%" fy="24%" r="48%">
        <stop offset="0%" stop-color="#000000" stop-opacity="1"/>
        <stop offset="26%" stop-color="#000000" stop-opacity="0.88"/>
        <stop offset="52%" stop-color="#000000" stop-opacity="0.46"/>
        <stop offset="76%" stop-color="#000000" stop-opacity="0.12"/>
        <stop offset="92%" stop-color="#000000" stop-opacity="0.02"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>

      <!-- 중앙 천장등 뒤쪽 메인 웜톤 빛 볼륨 (배경 벽면 위, 동물·소품 뒤 — 순수 radialGradient) -->
      <radialGradient id="${prefix}ceilingWarmBackGrad" cx="50%" cy="46%" fx="50%" fy="24%" r="48%">
        <stop offset="0%" stop-color="#FFD482" stop-opacity="0.44"/>
        <stop offset="28%" stop-color="#FFC062" stop-opacity="0.26"/>
        <stop offset="56%" stop-color="#F5A644" stop-opacity="0.10"/>
        <stop offset="80%" stop-color="#E69032" stop-opacity="0.025"/>
        <stop offset="100%" stop-color="#E69032" stop-opacity="0"/>
      </radialGradient>

      <!-- 중앙 천장등 앞쪽 얇은 웜톤 물듦 틴트 (동물·소품 위, filter/blend/mask 미사용) -->
      <radialGradient id="${prefix}ceilingWarmFrontGrad" cx="50%" cy="46%" fx="50%" fy="24%" r="48%">
        <stop offset="0%" stop-color="#FFD98C" stop-opacity="1"/>
        <stop offset="34%" stop-color="#FFC46B" stop-opacity="0.58"/>
        <stop offset="68%" stop-color="#F5A848" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#E69032" stop-opacity="0"/>
      </radialGradient>

      <!-- 상점 조명 어둠 마스크: 중심부 어둠 불투명도 0 완전 개방 + 다단계 부드러운 감쇠 (feGaussianBlur 미사용) -->
      <radialGradient id="${prefix}shopLampMaskGrad" cx="50%" cy="50%" r="48%">
        <stop offset="0%" stop-color="#000000" stop-opacity="1"/>
        <stop offset="24%" stop-color="#000000" stop-opacity="0.90"/>
        <stop offset="50%" stop-color="#000000" stop-opacity="0.46"/>
        <stop offset="76%" stop-color="#000000" stop-opacity="0.11"/>
        <stop offset="92%" stop-color="#000000" stop-opacity="0.02"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${prefix}shopLampDownMaskGrad" cx="50%" cy="44%" r="48%">
        <stop offset="0%" stop-color="#000000" stop-opacity="1"/>
        <stop offset="24%" stop-color="#000000" stop-opacity="0.90"/>
        <stop offset="50%" stop-color="#000000" stop-opacity="0.48"/>
        <stop offset="76%" stop-color="#000000" stop-opacity="0.12"/>
        <stop offset="92%" stop-color="#000000" stop-opacity="0.02"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>

      <!-- 상점 조명 뒤쪽 메인 웜톤 빛 볼륨 (탁한 기운 없는 맑은 전구색, 순수 radialGradient) -->
      <radialGradient id="${prefix}shopLampWarmBackGrad" cx="50%" cy="50%" r="48%">
        <stop offset="0%" stop-color="#FFD480" stop-opacity="0.46"/>
        <stop offset="30%" stop-color="#FFC05E" stop-opacity="0.28"/>
        <stop offset="58%" stop-color="#F5A442" stop-opacity="0.11"/>
        <stop offset="82%" stop-color="#E69032" stop-opacity="0.025"/>
        <stop offset="100%" stop-color="#E69032" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${prefix}shopLampDownWarmBackGrad" cx="50%" cy="44%" r="48%">
        <stop offset="0%" stop-color="#FFD480" stop-opacity="0.48"/>
        <stop offset="30%" stop-color="#FFC05E" stop-opacity="0.30"/>
        <stop offset="58%" stop-color="#F5A442" stop-opacity="0.12"/>
        <stop offset="82%" stop-color="#E69032" stop-opacity="0.028"/>
        <stop offset="100%" stop-color="#E69032" stop-opacity="0"/>
      </radialGradient>

      <!-- 상점 조명 앞쪽 얇은 웜톤 물듦 틴트 (그룹 opacity 0.14로 제어, filter/blend/mask 미사용) -->
      <radialGradient id="${prefix}shopLampWarmFrontGrad" cx="50%" cy="50%" r="48%">
        <stop offset="0%" stop-color="#FFD98C" stop-opacity="1"/>
        <stop offset="34%" stop-color="#FFC46B" stop-opacity="0.58"/>
        <stop offset="68%" stop-color="#F5A848" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#E69032" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${prefix}shopLampDownWarmFrontGrad" cx="50%" cy="44%" r="48%">
        <stop offset="0%" stop-color="#FFD98C" stop-opacity="1"/>
        <stop offset="34%" stop-color="#FFC46B" stop-opacity="0.60"/>
        <stop offset="68%" stop-color="#F5A848" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#E69032" stop-opacity="0"/>
      </radialGradient>

      <radialGradient id="${prefix}windowMaskGrad" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#000000" stop-opacity="0.28"/>
        <stop offset="40%" stop-color="#000000" stop-opacity="0.13"/>
        <stop offset="74%" stop-color="#000000" stop-opacity="0.035"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <!-- 천장등 전선 위쪽 자연스러운 페이드아웃 그라데이션 (상단 UI 영역 침범 방지) -->
      <linearGradient id="${prefix}ceilingWireFadeGrad" gradientUnits="userSpaceOnUse" x1="190" y1="-82" x2="190" y2="-43">
        <stop offset="0%" stop-color="#1F1E1D" stop-opacity="0"/>
        <stop offset="32%" stop-color="#1F1E1D" stop-opacity="0.42"/>
        <stop offset="76%" stop-color="#1F1E1D" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#1F1E1D" stop-opacity="1"/>
      </linearGradient>
      <radialGradient id="${prefix}sunbeamGrad" cx="50%" cy="30%" r="60%">
        <stop offset="0%" stop-color="#FFFDF8" stop-opacity="0.6"/>
        <stop offset="100%" stop-color="#FEF9F1" stop-opacity="0"/>
      </radialGradient>
    `;
  }

  function getWindowDarkAmbientGlowMarkup(viewId, prefix = "") {
    const palettes = {
      view_starry_night: { inner: "#D8E4FF", mid: "#8AA5DF", op1: 0.34, op2: 0.14 },
      view_firefly_night: { inner: "#E7F39C", mid: "#9EC26B", op1: 0.34, op2: 0.14 },
      view_autumn_sunset: { inner: "#FFC88A", mid: "#E58B52", op1: 0.36, op2: 0.14 },
      view_cherry_blossom: { inner: "#FFD8E4", mid: "#E8A2B8", op1: 0.30, op2: 0.12 },
      view_pink_dawn: { inner: "#FFD9C4", mid: "#E39B9B", op1: 0.32, op2: 0.12 },
      view_after_rain_rainbow: { inner: "#FFE8B8", mid: "#A9D2E8", op1: 0.24, op2: 0.09 },
      view_cozy_snow: { inner: "#E8F0FA", mid: "#A8BED6", op1: 0.30, op2: 0.12 },
      view_gentle_rain: { inner: "#C8DDF0", mid: "#7F9DB8", op1: 0.26, op2: 0.10 },
      view_summer_leaves: { inner: "#DCEEC2", mid: "#8CB374", op1: 0.26, op2: 0.10 },
      view_sunny_clouds: { inner: "#FFF0C6", mid: "#E8C588", op1: 0.30, op2: 0.12 }
    };
    if (!viewId || !palettes[viewId]) return "";
    const p = palettes[viewId];
    const gradId = `${prefix}windowDarkAmbientGrad`;
    return `
      <defs>
        <radialGradient id="${gradId}" cx="50%" cy="50%" r="48%">
          <stop offset="0%" stop-color="${p.inner}" stop-opacity="${(p.op1 * 0.45).toFixed(3)}" />
          <stop offset="52%" stop-color="${p.mid}" stop-opacity="${(p.op2 * 0.42).toFixed(3)}" />
          <stop offset="100%" stop-color="${p.mid}" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="190" cy="94" rx="94" ry="86" fill="url(#${gradId})" />
    `;
  }

  function getFixedWoodenLadderMarkup() {
    // 거실 우측 1층 바닥(y=248)과 2층 창틀 가로선(y=160)을 잇는 미니멀 선화 원목 사다리
    // 상단 기둥이 선반 가로선(y=160) 위로 튀어나오지 않도록 선반 아래에 깔끔하게 맞물림 마감
    const xL = LADDER_X - 8.5; // 265.5 (외곽선 264, 창틀 우측 258과 6px 간격)
    const xR = LADDER_X + 8.5; // 282.5
    const topFlushY = LADDER_TOP_Y + 0.8;
    const rungsY = [174, 188, 202];
    const rungsHtml = rungsY
      .map(
        (ry) =>
          `<rect class="ladder-rung" x="${xL + 2}" y="${ry - 1.6}" width="${xR - xL - 4}" height="3.2" rx="1.2" fill="#E5D2B5" stroke="#1F1E1D" stroke-width="1.35" />`
      )
      .join("");
    return `
      <g id="fixed-wooden-ladder" role="button" tabindex="0" aria-label="원목 사다리" style="cursor:pointer; pointer-events:auto; touch-action:none; outline:none; -webkit-tap-highlight-color:transparent;">
        <!-- 터치 편의를 위한 투명 히트 영역 -->
        <rect x="${xL - 5}" y="${topFlushY - 2}" width="${xR - xL + 10}" height="${LADDER_BOTTOM_Y - topFlushY + 4}" fill="transparent" />
        <!-- 선반 라인 바로 아래 깔끔하게 맞물리는 상단 마감 바 -->
        <rect class="ladder-rung" x="${xL - 1.5}" y="${topFlushY}" width="${xR - xL + 3}" height="2.8" rx="0.8" fill="#D8C3A5" stroke="#1F1E1D" stroke-width="1.3" />
        <!-- 가로 발판 5단 -->
        ${rungsHtml}
        <!-- 좌·우 원목 기둥 (선반 위 돌출 없이 상단 플랫 마감) -->
        <path class="ladder-rail" d="M${xL - 1.5} ${topFlushY} L${xL + 1.9} ${topFlushY} L${xL + 1.9} ${LADDER_BOTTOM_Y - 1.4} Q${xL + 1.9} ${LADDER_BOTTOM_Y} ${xL + 0.5} ${LADDER_BOTTOM_Y} L${xL - 0.1} ${LADDER_BOTTOM_Y} Q${xL - 1.5} ${LADDER_BOTTOM_Y} ${xL - 1.5} ${LADDER_BOTTOM_Y - 1.4} Z" fill="#E5D2B5" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
        <path class="ladder-rail" d="M${xR - 1.9} ${topFlushY} L${xR + 1.5} ${topFlushY} L${xR + 1.5} ${LADDER_BOTTOM_Y - 1.4} Q${xR + 1.5} ${LADDER_BOTTOM_Y} ${xR + 0.1} ${LADDER_BOTTOM_Y} L${xR - 0.5} ${LADDER_BOTTOM_Y} Q${xR - 1.9} ${LADDER_BOTTOM_Y} ${xR - 1.9} ${LADDER_BOTTOM_Y - 1.4} Z" fill="#E5D2B5" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
      </g>
    `;
  }

  /**
   * 동물이 사다리를 오르내릴 때 표시하는 뒷모습 + 앞·뒷발 교대 디딤 전용 SVG 포즈
   */
  function getAnimalClimbPoseMarkup(itemId) {
    const palettes = {
      living_room_dog: { body: "#FEF9F1", ear: "#EAE0D0", accent: "#D97736", earType: "floppy" },
      window_cat: { body: "#FEF9F1", ear: "#F2C69B", accent: "#E6A972", earType: "pointy" },
      tuxedo_cat: { body: "#3E3C3B", ear: "#3E3C3B", accent: "#FEF9F1", earType: "pointy" },
      welsh_corgi: { body: "#FBE8A6", ear: "#FBE8A6", accent: "#F0A054", earType: "round" },
      hamster_friend: { body: "#F7DFC2", ear: "#E8C39E", accent: "#FEF9F1", earType: "round" },
      white_rabbit: { body: "#FEF9F1", ear: "#F5D0C5", accent: "#FEF9F1", earType: "long" },
      hedgehog_friend: { body: "#B89B82", ear: "#E9DAC6", accent: "#6E5A4B", earType: "round" },
      little_turtle: { body: "#9CB983", ear: "#CFE0BC", accent: "#6F8C58", earType: "shell" }
    };
    const p = palettes[itemId] || palettes.living_room_dog;

    let earsMarkup = "";
    if (p.earType === "pointy") {
      earsMarkup = `
        <path d="M-8 -22 L-10 -31 L-3 -25 Z" fill="${p.ear}" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
        <path d="M8 -22 L10 -31 L3 -25 Z" fill="${p.ear}" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
      `;
    } else if (p.earType === "long") {
      earsMarkup = `
        <ellipse cx="-4.5" cy="-32" rx="2.7" ry="7.2" transform="rotate(-8 -4.5 -32)" fill="${p.body}" stroke="#1F1E1D" stroke-width="1.4" />
        <ellipse cx="4.5" cy="-32" rx="2.7" ry="7.2" transform="rotate(8 4.5 -32)" fill="${p.body}" stroke="#1F1E1D" stroke-width="1.4" />
      `;
    } else if (p.earType === "round") {
      earsMarkup = `
        <circle cx="-7" cy="-24" r="2.8" fill="${p.ear}" stroke="#1F1E1D" stroke-width="1.35" />
        <circle cx="7" cy="-24" r="2.8" fill="${p.ear}" stroke="#1F1E1D" stroke-width="1.35" />
      `;
    } else if (p.earType === "floppy") {
      earsMarkup = `
        <path d="M-7 -22 C-12 -21, -13 -13, -9 -11 C-6 -10, -5 -16, -6 -21 Z" fill="${p.ear}" stroke="#1F1E1D" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M7 -22 C12 -21, 13 -13, 9 -11 C6 -10, 5 -16, 6 -21 Z" fill="${p.ear}" stroke="#1F1E1D" stroke-width="1.4" stroke-linejoin="round" />
      `;
    }

    return `
      <g data-part="climb-body">
        <!-- 사다리 가로대를 교대로 붙잡는 앞발 (좌·우) -->
        <ellipse data-part="climb-paw-tl" cx="-8.5" cy="-15" rx="3.2" ry="2.4" fill="${p.body}" stroke="#1F1E1D" stroke-width="1.45" />
        <ellipse data-part="climb-paw-tr" cx="8.5" cy="-15" rx="3.2" ry="2.4" fill="${p.body}" stroke="#1F1E1D" stroke-width="1.45" />
        <!-- 사다리 발판을 교대로 딛는 뒷발 (좌·우) -->
        <ellipse data-part="climb-paw-bl" cx="-7.5" cy="2" rx="3.2" ry="2.5" fill="${p.body}" stroke="#1F1E1D" stroke-width="1.45" />
        <ellipse data-part="climb-paw-br" cx="7.5" cy="2" rx="3.2" ry="2.5" fill="${p.body}" stroke="#1F1E1D" stroke-width="1.45" />
        <!-- 뒷모습 몸통 -->
        <ellipse cx="0" cy="-6" rx="9.2" ry="11.5" fill="${p.body}" stroke="#1F1E1D" stroke-width="1.65" />
        <!-- 꼬리 -->
        <path data-part="climb-tail" d="M0 4 Q3 11 0 15" fill="none" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round" />
        <!-- 뒷모습 머리 & 귀 -->
        ${earsMarkup}
        <circle cx="0" cy="-19" r="8.2" fill="${p.body}" stroke="#1F1E1D" stroke-width="1.6" />
      </g>
    `;
  }

  function getCeilingPendantLightMarkup() {
    // 창문 정중앙 위쪽 여유 공간(cx=190, y=-40~-27)에 배치된 미니멀 펜던트 기본 천장등 (맨 위 창틀 동물과 여유 간격 확보)
    const cx = 190;
    return `
      <!-- 천장 연결 짧은 페이드 전선 (클릭 히트박스에 영향을 주지 않도록 분리) -->
      <line id="ceiling-pendant-wire" x1="${cx}" y1="-82" x2="${cx}" y2="-43" stroke="url(#ceilingWireFadeGrad)" stroke-width="1.45" stroke-linecap="round" style="pointer-events:none;" />
      <g id="ceiling-pendant-light" role="button" tabindex="0" aria-label="중앙 천장등 켜기/끄기" aria-pressed="false" style="cursor:pointer; touch-action:none; pointer-events:auto; outline:none; -webkit-tap-highlight-color:transparent;">
        <!-- 낮 모드 점등 시 은은하게 퍼지는 따뜻한 전구 후광 -->
        <ellipse class="ceiling-day-glow" cx="${cx}" cy="-22" rx="34" ry="22" fill="url(#lampNaturalGlowGrad)" opacity="0" style="pointer-events:none;" />
        <!-- 소켓 캡 -->
        <rect class="ceiling-stroke ceiling-cap-fill" x="${cx - 3.5}" y="-44" width="7" height="4.2" rx="1.5" fill="#EAE0D0" stroke="#1F1E1D" stroke-width="1.35" />
        <!-- 전구 알 -->
        <circle class="ceiling-stroke ceiling-bulb-fill" cx="${cx}" cy="-25.8" r="3.5" fill="#EFE9DD" stroke="#1F1E1D" stroke-width="1.25" />
        <!-- 미니멀 돔 갓 -->
        <path class="ceiling-stroke ceiling-shade-fill" d="M${cx - 14.5} -27 C${cx - 14.5} -36.5, ${cx - 7.8} -40, ${cx} -40 C${cx + 7.8} -40, ${cx + 14.5} -36.5, ${cx + 14.5} -27 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
        <!-- 터치 편의를 위한 투명 히트 영역 -->
        <rect x="${cx - 24}" y="-52" width="48" height="36" fill="transparent" />
      </g>
    `;
  }

  function getWallSwitchMarkup() {
    // 집중 보상 배지 바로 아래 좌측 상단 벽면 여백(x=44, y=-34)의 미니멀 똑딱이 벽 스위치
    const sx = 44;
    const sy = -34;
    return `
      <g id="room-wall-switch" role="button" tabindex="0" aria-label="거실 조명 벽 스위치" aria-pressed="true" style="cursor:pointer; touch-action:none; pointer-events:auto; outline:none; -webkit-tap-highlight-color:transparent;">
        <!-- 스위치 외곽 플레이트 -->
        <rect class="wall-switch-plate" x="${sx - 8.5}" y="${sy - 12.5}" width="17" height="25" rx="3.2" fill="#FFFDF8" stroke="#1F1E1D" stroke-width="1.45" />
        <!-- 상·하단 미세 나사 점 -->
        <circle class="wall-switch-screw" cx="${sx}" cy="${sy - 9.3}" r="0.85" fill="#8C8378" />
        <circle class="wall-switch-screw" cx="${sx}" cy="${sy + 9.3}" r="0.85" fill="#8C8378" />
        <!-- 똑딱이 로커 하우징 -->
        <rect class="wall-switch-well" x="${sx - 4}" y="${sy - 6.6}" width="8" height="13.2" rx="1.6" fill="#EFE7D8" stroke="#1F1E1D" stroke-width="1.2" />
        <!-- ON 상태 (밝은 거실: 위쪽 돌출 + 아래쪽 눌림 음영 + 상단 오렌지 점) -->
        <g id="wall-switch-on-group">
          <rect x="${sx - 3.3}" y="${sy + 0.2}" width="6.6" height="5.8" rx="1" fill="#DDD2BF" />
          <line x1="${sx - 3.3}" y1="${sy + 0.2}" x2="${sx + 3.3}" y2="${sy + 0.2}" stroke="#1F1E1D" stroke-width="1.05" />
          <circle cx="${sx}" cy="${sy - 3.3}" r="1.15" fill="#D97736" />
        </g>
        <!-- OFF 상태 (어두운 거실: 아래쪽 돌출 + 위쪽 눌림 음영 + 은은한 야간 표시 점) -->
        <g id="wall-switch-off-group" style="display:none;">
          <rect x="${sx - 3.3}" y="${sy - 6}" width="6.6" height="5.8" rx="1" fill="#4B3E34" />
          <line x1="${sx - 3.3}" y1="${sy - 0.2}" x2="${sx + 3.3}" y2="${sy - 0.2}" stroke="#231B16" stroke-width="1.05" />
          <circle class="wall-switch-night-dot" cx="${sx}" cy="${sy + 3.3}" r="1.25" fill="#F2AE57" />
        </g>
        <!-- 모바일 원터치 여유 히트 영역 -->
        <rect x="${sx - 19}" y="${sy - 22}" width="38" height="44" fill="transparent" />
      </g>
    `;
  }

  /**
   * 거실 동물 3단계 완만한 체급 차등 스케일 (상점 썸네일은 제외, 거실 렌더링에만 적용)
   * - 1단계 (100%): 강아지, 낮잠 고양이, 까만 고양이
   * - 2단계 (90~93%): 하얀 토끼, 왕관앵무, 아기 부엉이
   * - 3단계 (78~84%): 아기 오리, 해바라기씨 햄스터
   * - 거북이 (92~95%): 미세 보정
   */
  const PET_ROOM_SCALE = {
    living_room_dog: 1.0,
    window_cat: 0.90,
    tuxedo_cat: 0.90,
    white_rabbit: 0.91,
    cockatiel_bird: 0.91,
    hedgehog_friend: 0.91,
    welsh_corgi: 0.71,
    hamster_friend: 0.80,
    little_turtle: 0.94,
    // 알콩달콩 미니 앵무새 1쌍: 기존 대비 10% 축소(0.70) / 포동포동 아기 판다: 강아지와 동일한 5단계 체급(1.00)
    lovebird_pair: 0.70,
    lovebird_pair_mate: 0.70,
    fennec_fox: 1.13,
    // 빈티지 캠핑 랜턴: 소형 무드등 체급에 맞춰 거실 크기 22% 축소 (하단 중앙 기준 + 선 두께 역보정 + 터치 히트박스 유지)
    starlight_garland: 0.78
  };

  function applyPetRoomScaleMarkup(itemId, rawMarkup) {
    const scale = PET_ROOM_SCALE[itemId];
    if (!scale || scale === 1 || !rawMarkup) return rawMarkup;
    // 축소 시 크로키 외곽선 두께가 가늘어지지 않도록 stroke-width를 스케일 역수로 보정
    const compensated = rawMarkup.replace(
      /stroke-width="([0-9.]+)"/g,
      (_, w) => `stroke-width="${(parseFloat(w) / scale).toFixed(2)}"`
    );
    // 모든 동물의 로컬 원점 (0, 0)은 하단 중앙 접지점(bottom center)이므로 바닥·창틀·횃대에 뜨지 않고 정확히 안착됨
    return `<g data-part="pet-size-scale" transform="scale(${scale})">${compensated}</g>`;
  }

  /**
   * 각 아이템(18종 + 강아지)의 로컬 (0,0) 중심 SVG 마크업 생성기
   * 동물 캐릭터는 내부 비주얼 래퍼(#<id>-visual)를 통해 좌우 방향 반전(Flip) 및
   * 걷기/숨쉬기/장난(play)/휴식(rest) 애니메이션을 수행합니다.
   */
  function getItemLocalSVGMarkup(itemId, isInteractiveMain = false, isLampLit = true) {
    return applyPetRoomScaleMarkup(
      itemId,
      getRawItemLocalSVGMarkup(itemId, isInteractiveMain, isLampLit)
    );
  }

  function getTunnelFrontSVGMarkup() {
    // 패브릭 펫 터널 앞면 원통 (3등분 와이어 마디 오목 주름 + 베이지/세이지 올리브 투톤 배색 + 윗면 빼꼼 구멍 + 왼쪽 바이어스 테두리)
    return `
      <!-- 좌측 1번 마디 (따뜻한 베이지 크림 · 마디 경계로 갈수록 살짝 오목하게 들어가는 천 실루엣) -->
      <path d="M-24 -24 Q-16 -25.2 -8 -23.1 A5.6 10.6 0 0 1 -8 -1.9 Q-16 0.2 -24 -1 A8.2 11.5 0 0 0 -24 -24 Z" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
      <!-- 중앙 2번 마디 (차분한 세이지 올리브 그린 투톤 배색) -->
      <path d="M-8 -23.1 Q0 -25.0 8 -23.1 A5.6 10.6 0 0 1 8 -1.9 Q0 0.0 -8 -1.9 A5.6 10.6 0 0 0 -8 -23.1 Z" fill="#C7D6B6" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
      <!-- 우측 3번 마디 (따뜻한 베이지 크림) -->
      <path d="M8 -23.1 Q15.5 -25.0 22 -24 A7.5 11.5 0 0 1 22 -1 Q15.5 0.0 8 -1.9 A5.6 10.6 0 0 0 8 -23.1 Z" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
      <!-- 마디 경계 은은한 천 주름·재봉선 -->
      <path d="M-10.2 -21.2 A4.8 9.2 0 0 1 -10.2 -3.8" fill="none" stroke="#D4C2AA" stroke-width="1.05" stroke-linecap="round" opacity="0.72" />
      <path d="M5.8 -21.2 A4.8 9.2 0 0 1 5.8 -3.8" fill="none" stroke="#9EB28B" stroke-width="1.05" stroke-linecap="round" opacity="0.72" />
      <!-- 중앙 마디 윗면 작은 빼꼼 구멍 (어두운 내부 그림자 + 바이어스 테두리 마감) -->
      <ellipse cx="0.2" cy="-21.4" rx="5.5" ry="2.25" fill="#463B32" stroke="#9D8368" stroke-width="1.65" />
      <ellipse cx="0.2" cy="-21.4" rx="5.5" ry="2.25" fill="none" stroke="#1F1E1D" stroke-width="1.05" />
      <!-- 왼쪽 입구 도톰한 원목/브라운 바이어스 테두리 마감 -->
      <path d="M-24 -24 A8.2 11.5 0 0 1 -15.8 -12.5 A8.2 11.5 0 0 1 -24 -1" fill="none" stroke="#9D8368" stroke-width="3.2" stroke-linecap="round" />
      <path d="M-24 -24 A8.2 11.5 0 0 1 -15.8 -12.5 A8.2 11.5 0 0 1 -24 -1" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
    `;
  }

  function getTerrariumGlowGeckoMarkup() {
    // 밤 모드 + 테라리움 소등(OFF) 전용: 어둠 레이어 위쪽 오버레이에 그려지는 은은한 축광 파스텔 민트·아쿠아 아기 도마뱀
    return `
      <!-- 아기 도마뱀 몸 바로 주변만 감싸는 아주 옅고 좁은 민트·아쿠아 야광 후광 (수조 전체 비추지 않음) -->
      <ellipse cx="1.0" cy="-0.3" rx="10.2" ry="5.2" fill="#8BF2D8" opacity="0.16" />
      <ellipse cx="1.0" cy="-0.3" rx="7.0" ry="3.5" fill="#B8FBE8" opacity="0.24" />
      <path d="M-4.5 -0.2 C-7.5 0.6, -10.2 -0.6, -11.4 -2.0" fill="none" stroke="#9CF0DA" stroke-width="2.4" stroke-linecap="round" />
      <path d="M-4.5 -0.2 C-7.5 0.6, -10.2 -0.6, -11.4 -2.0" fill="none" stroke="#2D5A50" stroke-width="0.75" stroke-linecap="round" opacity="0.7" />
      <line x1="-2.8" y1="1.2" x2="-3.6" y2="2.9" stroke="#8CEBD3" stroke-width="1.25" stroke-linecap="round" />
      <line x1="2.2" y1="1.2" x2="3.0" y2="2.9" stroke="#8CEBD3" stroke-width="1.25" stroke-linecap="round" />
      <ellipse cx="0" cy="0" rx="5.2" ry="2.4" fill="#BDF9E8" stroke="#4D8C7D" stroke-width="0.85" />
      <ellipse cx="0.2" cy="1.05" rx="2.9" ry="0.78" fill="#EAFFF8" opacity="0.94" />
      <circle cx="-2.3" cy="-0.85" r="0.58" fill="#6BD1B8" />
      <circle cx="-0.1" cy="-1.15" r="0.62" fill="#6BD1B8" />
      <circle cx="1.9" cy="-0.8" r="0.52" fill="#6BD1B8" />
      <ellipse cx="5.2" cy="-0.6" rx="3.3" ry="2.5" fill="#BDF9E8" stroke="#4D8C7D" stroke-width="0.85" />
      <circle data-part="glow-gecko2-eye" cx="6.2" cy="-1.2" r="1.12" fill="#182622" />
      <circle cx="6.5" cy="-1.5" r="0.38" fill="#FFFFFF" />
      <ellipse cx="5.4" cy="0.3" rx="0.9" ry="0.5" fill="#F6A6B8" opacity="0.78" />
      <path data-part="glow-gecko2-tongue" d="M8.4 -0.3 L10.6 -0.8 M10.6 -0.8 L11.4 -1.4 M10.6 -0.8 L11.4 -0.2" fill="none" stroke="#F89CB0" stroke-width="1.0" stroke-linecap="round" style="display:none;" />
    `;
  }

  function getTerrariumGlowMainGeckoMarkup() {
    // 밤 모드 + 테라리움 소등(OFF) 전용: 기존 민트 아기 도마뱀과 예쁘게 대비되는 따뜻한 살구·피치 오렌지빛(#FFB07C ~ #FF9A62) 은은한 야광 도마뱀
    return `
      <!-- 메인 도마뱀 몸 바로 주변만 감싸는 부드럽고 은은한 살구·피치 오렌지 야광 후광 (반딧불이 빛을 가리지 않는 강도) -->
      <ellipse cx="1.0" cy="-0.3" rx="10.0" ry="5.0" fill="#FF9A62" opacity="0.13" />
      <ellipse cx="1.0" cy="-0.3" rx="6.8" ry="3.4" fill="#FFB07C" opacity="0.20" />
      <path d="M-4.5 -0.2 C-7.5 0.6, -10.2 -0.6, -11.4 -2.0" fill="none" stroke="#FFA870" stroke-width="2.4" stroke-linecap="round" />
      <path d="M-4.5 -0.2 C-7.5 0.6, -10.2 -0.6, -11.4 -2.0" fill="none" stroke="#7D4528" stroke-width="0.72" stroke-linecap="round" opacity="0.65" />
      <line x1="-2.8" y1="1.2" x2="-3.6" y2="2.9" stroke="#FF9D64" stroke-width="1.2" stroke-linecap="round" />
      <line x1="2.2" y1="1.2" x2="3.0" y2="2.9" stroke="#FF9D64" stroke-width="1.2" stroke-linecap="round" />
      <ellipse cx="0" cy="0" rx="5.2" ry="2.4" fill="#FFC196" stroke="#8C4F2F" stroke-width="0.82" />
      <ellipse cx="0.2" cy="1.05" rx="2.9" ry="0.78" fill="#FFE6D0" opacity="0.92" />
      <circle cx="-2.3" cy="-0.85" r="0.58" fill="#F0864B" />
      <circle cx="-0.1" cy="-1.15" r="0.62" fill="#F0864B" />
      <circle cx="1.9" cy="-0.8" r="0.52" fill="#F0864B" />
      <ellipse cx="5.2" cy="-0.6" rx="3.3" ry="2.5" fill="#FFC196" stroke="#8C4F2F" stroke-width="0.82" />
      <circle data-part="glow-gecko1-eye" cx="6.2" cy="-1.2" r="1.08" fill="#291A12" />
      <circle cx="6.5" cy="-1.5" r="0.36" fill="#FFFFFF" />
      <ellipse cx="5.4" cy="0.3" rx="0.9" ry="0.5" fill="#F69B8C" opacity="0.74" />
      <path data-part="glow-gecko1-tongue" d="M8.4 -0.3 L10.6 -0.8 M10.6 -0.8 L11.4 -1.4 M10.6 -0.8 L11.4 -0.2" fill="none" stroke="#F48C82" stroke-width="0.95" stroke-linecap="round" style="display:none;" />
    `;
  }

  function getRawItemLocalSVGMarkup(itemId, isInteractiveMain = false, isLampLit = true) {
    switch (itemId) {
      case "monstera_pot":
        return `
          <path d="M-11 -23 L11 -23 L7.5 0 L-7.5 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
          <rect x="-13" y="-27" width="26" height="4.2" rx="1.2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" />
          <path d="M0 -27 C-1 -39, -6 -48, -12 -55" fill="none" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round" />
          <path d="M0 -27 C0 -41, 1 -51, 0 -62" fill="none" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round" />
          <path d="M0 -27 C2 -38, 7 -47, 13 -54" fill="none" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round" />
          <path d="M-12 -55 C-18 -58, -19 -50, -13 -48 C-8 -46, -7 -52, -12 -55 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.45" />
          <path d="M-7 -42 C-13 -44, -14 -37, -8 -36 C-4 -35, -3 -40, -7 -42 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.4" />
          <path d="M0 -62 C-4 -68, 4 -68, 3 -61 C2 -56, -2 -57, 0 -62 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.45" />
          <path d="M13 -54 C19 -57, 19 -49, 13 -47 C8 -46, 8 -52, 13 -54 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.45" />
          <path d="M7 -40 C13 -42, 13 -35, 8 -34 C4 -33, 3 -38, 7 -40 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.4" />
        `;

      case "window_cat":
        // 기존 고양이: 원래 외형 유지 + 바닥 접지 그림자 + 이동 시 발 숨김(통통 바운스·까딱임) + 그루밍 + 낮잠 호흡
        return `
          <g data-part="wcat-visual">
            <path d="M-24 0 C-27 -16, -15 -26, 2 -25 C17 -24, 26 -14, 23 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
            <g data-part="wcat-head">
              <path d="M-21 -8 C-24 -16, -19 -24, -11 -23 C-4 -23, -1 -16, -3 -8" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
              <path d="M-20 -20 L-23 -29 L-15 -23" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
              <path d="M-10 -23 L-5 -30 L-3 -21" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
              <path d="M-18 -15 Q-15.5 -12.5 -13 -15" fill="none" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
              <path d="M-11 -15 Q-8.5 -12.5 -6 -15" fill="none" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
              <line x1="-28" y1="-13" x2="-23" y2="-13" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
              <line x1="-27" y1="-10" x2="-23" y2="-10.5" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
            </g>
            <!-- 그루밍(세수)할 때 볼 옆으로 올라오는 앞발 -->
            <ellipse data-part="wcat-groom-paw" cx="-19" cy="-12" rx="3.5" ry="2.3" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.45" style="display:none;" />
            <!-- 금붕어 어항 장난칠 때만 몸통 바로 앞에서 짧고 둥글게 톡톡 건드리는 미니멀 크로키 앞발 (평소 숨김) -->
            <g data-part="wcat-tease-paw" style="display:none;">
              <path d="M-21.5 -10.2 C-25.2 -11.0, -27.2 -13.8, -25.6 -15.8 C-24.2 -17.4, -21.2 -16.4, -19.8 -13.8 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
            </g>
            <path data-part="cat-tail-path" d="M21 -3 C29 1, 32 11, 26 15 C21 18, 18 12, 20 7" fill="none" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
          </g>
          <g data-part="cat-zzz" opacity="0.85">
            <text x="8" y="-33" fill="#1F1E1D" font-size="9" font-family="sans-serif" font-weight="600">z</text>
            <text x="15" y="-41" fill="#D97736" font-size="11" font-family="sans-serif" font-weight="700">Z</text>
          </g>
        `;

      case "hamster_friend":
        // 햄스터: 기존 색감(#FAF0E2/#FFFDF8/#F2DEC5/#F4C7C0/#F2B8A2) + 둥글고 폭신한 모찌형 볼살 실루엣 (먹이·수염 제외)
        return `
          <g data-part="ham-visual">
            <!-- 동그란 두 귀 (#F2DEC5 + 핑크 속귀 #F4C7C0) -->
            <circle cx="-7.8" cy="-22.6" r="3.2" fill="#F2DEC5" stroke="#1F1E1D" stroke-width="1.55" />
            <circle cx="-7.8" cy="-22.6" r="1.5" fill="#F4C7C0" opacity="0.85" />
            <circle cx="7.8" cy="-22.6" r="3.2" fill="#F2DEC5" stroke="#1F1E1D" stroke-width="1.55" />
            <circle cx="7.8" cy="-22.6" r="1.5" fill="#F4C7C0" opacity="0.85" />
            <!-- 부드러운 둥근 모찌형 몸통 & 통통한 볼살 곡선 -->
            <path d="M-9.2 -18.2 C-8.6 -22.8, -4.6 -24.6, 0 -24.6 C4.6 -24.6, 8.6 -22.8, 9.2 -18.2 C11.4 -14.8, 12.6 -10.4, 12.2 -5.6 C11.8 -1.6, 9.2 -0.2, 5.2 0.4 C1.8 0.8, -1.8 0.8, -5.2 0.4 C-9.2 -0.2, -11.8 -1.6, -12.2 -5.6 C-12.6 -10.4, -11.4 -14.8, -9.2 -18.2 Z" fill="#FAF0E2" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
            <!-- 하얀 배 털 -->
            <path d="M-7.2 -0.6 C-8.0 -7.2, -5.2 -11.8, 0 -11.8 C5.2 -11.8, 8.0 -7.2, 7.2 -0.6 Z" fill="#FFFDF8" />
            <!-- 눈 (기본 / 눈웃음 전환) -->
            <g data-part="ham-eyes-open">
              <circle cx="-4.2" cy="-16.4" r="1.45" fill="#1F1E1D" />
              <circle cx="-4.6" cy="-16.9" r="0.45" fill="#FFFFFF" />
              <circle cx="4.2" cy="-16.4" r="1.45" fill="#1F1E1D" />
              <circle cx="3.8" cy="-16.9" r="0.45" fill="#FFFFFF" />
            </g>
            <g data-part="ham-eyes-closed" style="display:none;">
              <path d="M-6.0 -16.2 Q-4.2 -14.4 -2.4 -16.2" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
              <path d="M2.4 -16.2 Q4.2 -14.4 6.0 -16.2" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
            </g>
            <!-- 발그레 볼터치 + 작은 코 & 오물오물 입 -->
            <ellipse cx="-7.0" cy="-13.6" rx="2.2" ry="1.3" fill="#F2B8A2" opacity="0.82" />
            <ellipse cx="7.0" cy="-13.6" rx="2.2" ry="1.3" fill="#F2B8A2" opacity="0.82" />
            <circle cx="0" cy="-14.4" r="0.95" fill="#E88D7A" />
            <path d="M-2.2 -13.0 Q-1.1 -11.8 0 -13.2 Q1.1 -11.8 2.2 -13.0" fill="none" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
            <!-- 배 위에 가지런히 모은 작은 앞발 (먹이 없음) -->
            <g data-part="ham-hands-seed">
              <path d="M-6.6 -9.4 C-4.2 -9.4, -2.4 -8.6, -2.2 -7.4 C-2.4 -6.4, -4.4 -6.2, -6.2 -7.2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M6.6 -9.4 C4.2 -9.4, 2.4 -8.6, 2.2 -7.4 C2.4 -6.4, 4.4 -6.2, 6.2 -7.2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
            </g>
            <!-- 동그란 두 뒷발 -->
            <ellipse data-part="ham-foot-l" cx="-5.6" cy="-1.2" rx="2.2" ry="3.0" transform="rotate(-14 -5.6 -1.2)" fill="#F7E4CE" stroke="#1F1E1D" stroke-width="1.3" />
            <ellipse data-part="ham-foot-r" cx="5.6" cy="-1.2" rx="2.2" ry="3.0" transform="rotate(14 5.6 -1.2)" fill="#F7E4CE" stroke="#1F1E1D" stroke-width="1.3" />
          </g>
          <g data-part="ham-zzz" style="display:none;">
            <text x="9" y="-26" fill="#D97736" font-size="9.5" font-family="sans-serif" font-weight="700">z</text>
          </g>
        `;

      case "cockatiel_bird":
        // 왕관앵무: 기존 색감(#FFFDF4/#FFF7D6/#CFE2B6/#F2BE63/#F09474) + 통통한 노래하는 3가닥 벼슬 앵무새 + 긴 2갈래 꼬리깃
        return `
          <g data-part="cockatiel-visual">
            <!-- 횃대 아래로 길고 우아하게 뻗은 파스텔 연두 꼬리깃 2갈래 -->
            <g data-part="cockatiel-tail">
              <path d="M-8.5 -3.5 L-19.5 11.8 C-18.5 13.2, -16.2 13.0, -15.0 11.4 L-6.2 -1.2 Z" fill="#C4DBA8" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
              <path d="M-6.8 -2.2 L-14.2 14.2 C-12.8 15.0, -11.0 14.4, -10.2 12.6 L-4.4 -0.4 Z" fill="#DCECC7" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
            </g>
            <!-- 3가닥 왕관 벼슬 -->
            <g data-part="cockatiel-crest">
              <path d="M-3.8 -28.4 C-6.2 -29.2, -7.8 -30.6, -7.4 -32.0 C-5.8 -32.2, -4.6 -31.8, -3.6 -31.4 C-6.2 -33.0, -7.8 -35.4, -6.6 -37.2 C-4.6 -36.4, -3.2 -35.0, -2.0 -33.6 C-3.6 -36.8, -3.8 -40.2, -1.8 -42.2 C-0.2 -39.6, 1.2 -36.6, 2.2 -33.8" fill="#FFF7D6" stroke="#1F1E1D" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M-1.2 -39.4 C-0.4 -37.2, 0.4 -35.4, 1.0 -33.8" fill="none" stroke="#E5B94E" stroke-width="1.35" stroke-linecap="round" />
            </g>
            <!-- 통통한 레몬 크림 몸통 + 연레몬 머리 음영 -->
            <path d="M-4.6 -28.6 C-2.4 -33.2, 4.4 -34.2, 9.2 -30.4 C12.4 -27.8, 13.4 -23.6, 12.2 -20.0 C15.2 -16.8, 16.2 -10.8, 14.0 -5.6 C11.4 -0.4, 3.8 1.2, -3.2 -0.2 C-10.2 -1.6, -13.4 -7.4, -11.4 -14.8 C-10.2 -19.2, -6.4 -21.2, -5.6 -24.4 C-5.4 -26.0, -5.2 -27.4, -4.6 -28.6 Z" fill="#FFFDF4" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
            <path d="M-4.2 -27.8 C-2.0 -32.0, 4.0 -32.8, 8.4 -29.4 C11.0 -27.2, 11.8 -23.4, 10.6 -20.2 C6.2 -18.8, -0.8 -19.2, -4.6 -22.0 Z" fill="#FFF7D6" opacity="0.9" />
            <path d="M-6.4 -14.2 C-2.4 -15.6, 5.4 -15.4, 9.8 -11.2 C11.4 -7.2, 9.6 -2.2, 4.4 -1.0 C-1.8 0.0, -7.2 -2.6, -8.2 -8.2 C-8.4 -10.6, -7.6 -12.8, -6.4 -14.2 Z" fill="#F9F0C8" opacity="0.65" />
            <!-- 파스텔 연두 둥근 날개 (깃털 끝 곡선 디테일) -->
            <g data-part="cockatiel-wing-group">
              <path data-part="cockatiel-wing" d="M-3.4 -19.2 C1.4 -17.6, 2.2 -10.4, -1.6 -5.0 C-4.2 -1.6, -9.2 -0.6, -11.6 -2.6 C-13.2 -4.0, -12.2 -7.6, -10.6 -11.6 C-8.8 -16.0, -6.4 -20.0, -3.4 -19.2 Z" fill="#CFE2B6" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
              <path d="M-9.8 -7.8 C-8.6 -6.2, -8.2 -4.6, -9.6 -3.2 M-6.8 -6.4 C-5.8 -4.8, -5.8 -3.4, -7.0 -2.2" fill="none" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" />
            </g>
            <!-- 얼굴 (노래하는 반달 눈웃음 + 코랄 볼터치 + 활짝 웃는 앵무새 부리) -->
            <g data-part="cockatiel-head">
              <circle cx="0.2" cy="-22.6" r="2.4" fill="#F09474" opacity="0.82" />
              <circle cx="11.4" cy="-23.6" r="2.1" fill="#F09474" opacity="0.82" />
              <g data-part="cockatiel-eye">
                <path d="M-0.6 -25.4 Q1.0 -27.4 2.6 -25.4 M8.8 -26.2 Q10.2 -28.0 11.4 -26.2" fill="none" stroke="#1F1E1D" stroke-width="1.55" stroke-linecap="round" />
              </g>
              <path data-part="cockatiel-eye-happy" d="M-0.8 -25.2 Q1.0 -28.0 2.8 -25.2 M8.6 -26.0 Q10.2 -28.4 11.6 -26.0" fill="none" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" style="display:none;" />
              <path d="M3.8 -25.2 C4.2 -27.8, 7.6 -28.0, 8.2 -25.2 C7.2 -24.2, 4.8 -24.2, 3.8 -25.2 Z" fill="#F2BE63" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
              <path d="M4.2 -24.8 C4.0 -21.8, 7.8 -21.6, 8.0 -24.8 Z" fill="#1F1E1D" stroke="#1F1E1D" stroke-width="1.2" stroke-linejoin="round" />
              <path d="M4.6 -22.2 C5.6 -21.0, 7.0 -21.2, 7.6 -22.4" fill="#E3A84B" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
              <path d="M14.2 -27.4 L16.2 -28.8 M14.8 -24.8 L17.0 -24.8" fill="none" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" opacity="0.75" />
            </g>
            <!-- 야무진 작은 발가락 2개 -->
            <g data-part="cockatiel-foot-l">
              <path d="M0.4 0.2 L1.0 2.0 M2.2 0.2 L2.8 1.8" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
            </g>
            <g data-part="cockatiel-foot-r">
              <path d="M7.6 -0.2 L8.2 1.6 M9.4 -0.4 L10.0 1.4" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
            </g>
          </g>
          <g data-part="cockatiel-zzz" style="display:none;">
            <text x="10" y="-36" fill="#D97736" font-size="9.5" font-family="sans-serif" font-weight="700">z</text>
          </g>
        `;

      case "tuxedo_cat":
        // 새근새근 까만 고양이 (기존 id tuxedo_cat 호환): 하얀 낮잠 고양이(window_cat)와 100% 동일한 조형·눈·귀·꼬리 + 이동 시 발 숨김
        return `
          <g data-part="tuxedo-visual">
            <path d="M-24 0 C-27 -16, -15 -26, 2 -25 C17 -24, 26 -14, 23 0 Z" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
            <g data-part="tuxedo-head">
              <path d="M-21 -8 C-24 -16, -19 -24, -11 -23 C-4 -23, -1 -16, -3 -8" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
              <path d="M-20 -20 L-23 -29 L-15 -23" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
              <path d="M-10 -23 L-5 -30 L-3 -21" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
              <path d="M-18 -15 Q-15.5 -12.5 -13 -15" fill="none" stroke="#FEF9F1" stroke-width="1.4" stroke-linecap="round" />
              <path d="M-11 -15 Q-8.5 -12.5 -6 -15" fill="none" stroke="#FEF9F1" stroke-width="1.4" stroke-linecap="round" />
              <line x1="-28" y1="-13" x2="-23" y2="-13" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
              <line x1="-27" y1="-10" x2="-23" y2="-10.5" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
            </g>
            <!-- 그루밍(세수)할 때 볼 옆으로 올라오는 앞발 -->
            <ellipse data-part="tuxedo-groom-paw" cx="-19" cy="-12" rx="3.5" ry="2.3" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="1.45" style="display:none;" />
            <!-- 금붕어 어항 장난칠 때만 몸통 바로 앞에서 짧고 둥글게 톡톡 건드리는 미니멀 크로키 앞발 (평소 숨김) -->
            <g data-part="tuxedo-tease-paw" style="display:none;">
              <path d="M-21.5 -10.2 C-25.2 -11.0, -27.2 -13.8, -25.6 -15.8 C-24.2 -17.4, -21.2 -16.4, -19.8 -13.8 Z" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
            </g>
            <path data-part="tuxedo-tail" d="M21 -3 C29 1, 32 11, 26 15 C21 18, 18 12, 20 7" fill="none" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
          </g>
          <g data-part="tuxedo-zzz" style="display:none;">
            <text x="8" y="-33" fill="#1F1E1D" font-size="9" font-family="sans-serif" font-weight="600">z</text>
            <text x="15" y="-41" fill="#D97736" font-size="11" font-family="sans-serif" font-weight="700">Z</text>
          </g>
        `;

      case "welsh_corgi":
        // 뒤뚱뒤뚱 아기 오리 (기존 id welsh_corgi 호환): 기존 아기 오리 색감(#FBE8A6/#F5DA82/#F0A054) + 활기차게 뒤뚱걷는 물갈퀴 아기 오리
        return `
          <g data-part="corgi-visual">
            <g data-part="duck-body-wrap">
              <!-- 밝고 산뜻한 주황 물갈퀴 발 2개 (휴식/수면 시 깔끔하게 접혀 숨김) -->
              <g data-part="duck-feet-group">
                <g data-part="duck-foot-l">
                  <path d="M-4.6 -5.2 L-6.8 -1.6 L-11.2 -2.2 L-10.2 -0.6 L-11.0 0.8 L-5.8 0.8 L-3.2 -4.6 Z" fill="#F4AD60" stroke="#C87630" stroke-width="1.05" stroke-linejoin="round" />
                </g>
                <g data-part="duck-foot-r">
                  <path d="M5.2 -5.2 L7.4 -2.0 L4.4 0.6 L6.8 1.2 L8.4 0.4 L10.2 1.0 L10.6 -2.0 L7.2 -5.4 Z" fill="#F4AD60" stroke="#C87630" stroke-width="1.05" stroke-linejoin="round" />
                </g>
              </g>
              <!-- 통통하고 포근한 아기 오리 몸통 + 앙증맞은 꼬리 깃털 (좌측 진행 방향) -->
              <path d="M-8.8 -20.2 C-12.8 -16.8, -13.4 -9.4, -8.4 -6.0 C-3.2 -3.4, 5.8 -3.4, 10.6 -6.8 C14.6 -9.8, 16.4 -14.8, 15.6 -18.2 L13.8 -17.6 L13.6 -19.2 C10.6 -18.0, 8.2 -19.4, 5.4 -21.0 Z" fill="#FBE8A6" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
              <!-- 둥근 물결 날개 (#F5DA82) -->
              <path data-part="duck-wing" d="M-0.6 -15.6 C-0.2 -11.4, 4.4 -9.4, 8.2 -11.2 C9.6 -12.0, 9.4 -13.2, 8.2 -13.6 C10.0 -14.2, 10.2 -15.8, 8.0 -16.6 L5.8 -17.4" fill="#F5DA82" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
              <!-- 둥근 아기 오리 머리 + 2가닥 머리 깃털 + 활짝 웃는 주황 부리 -->
              <g data-part="duck-head">
                <path d="M-4.6 -35.6 C-5.4 -37.8, -3.4 -38.4, -2.6 -36.4 C-2.2 -38.8, 0.2 -38.6, 0.4 -35.8 C5.8 -34.8, 8.8 -29.8, 7.2 -24.4 C6.4 -22.2, 5.0 -21.0, 3.6 -20.2 C-0.8 -18.8, -6.2 -19.2, -9.0 -21.2 C-11.8 -23.4, -12.4 -28.4, -10.2 -32.2 C-8.8 -34.4, -6.8 -35.4, -4.6 -35.6 Z" fill="#FBE8A6" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
                <path d="M-8.6 -27.2 C-11.4 -26.8, -14.2 -25.8, -14.6 -24.6 C-14.6 -23.4, -11.2 -22.8, -6.8 -23.6 C-6.2 -25.0, -7.2 -27.2, -8.6 -27.2 Z" fill="#F0A054" stroke="#1F1E1D" stroke-width="1.25" stroke-linejoin="round" />
                <path d="M-12.2 -23.6 C-12.4 -21.2, -9.2 -20.8, -7.0 -23.4 Z" fill="#E08B43" stroke="#1F1E1D" stroke-width="1.2" stroke-linejoin="round" />
                <g data-part="duck-eye-open">
                  <circle cx="-10.2" cy="-28.6" r="1.25" fill="#1F1E1D" />
                  <circle cx="-3.6" cy="-27.4" r="1.4" fill="#1F1E1D" />
                </g>
                <path data-part="duck-eye-closed" d="M-11.4 -28.4 Q-10.2 -30.0 -9.0 -28.4 M-5.2 -27.2 Q-3.6 -29.0 -2.0 -27.2" fill="none" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" style="display:none;" />
                <ellipse cx="-2.4" cy="-24.6" rx="1.8" ry="1.0" fill="#F2B8A2" opacity="0.78" />
              </g>
            </g>
          </g>
          <g data-part="corgi-zzz" style="display:none;">
            <text x="10" y="-36" fill="#D97736" font-size="9.5" font-family="sans-serif" font-weight="700">z</text>
          </g>
        `;

      case "little_turtle":
        // 꼬마 거북이: 기존 색감(#DFECC6/#FEF9F1) + 단순화된 돔 등껍질 + 방긋 웃는 둥근 머리 + 지느러미형 네 발
        return `
          <g data-part="turtle-visual">
            <g data-part="turtle-body-wrap">
              <g data-part="turtle-limbs">
                <!-- 뒤쪽 원거리 앞발 + 꼬리 -->
                <path d="M-13.2 -5.8 C-14.2 -2.2, -12.4 0.4, -10.2 0.2 C-8.8 0.0, -8.6 -2.4, -9.2 -5.2 Z" fill="#EFE6D8" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
                <path d="M13.5 -6.2 C16.4 -5.8, 18.6 -6.6, 19.6 -7.8 C17.8 -4.4, 15.8 -3.4, 13.0 -4.2 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
                <!-- 둥글고 순하게 웃는 거북이 머리 & 등껍질 아래로 자연스럽게 이어지는 목 (좌측 진행 방향) -->
                <g data-part="turtle-head-group">
                  <path d="M-8.2 -9.4 C-10.2 -10.8, -11.8 -14.8, -15.8 -15.4 C-19.6 -16.0, -22.4 -13.2, -22.2 -9.6 C-22.0 -6.4, -18.8 -4.6, -13.4 -4.6 C-10.6 -4.6, -8.2 -4.8, -6.4 -5.2 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
                  <circle cx="-19.8" cy="-10.0" r="1.2" fill="#1F1E1D" />
                  <circle cx="-14.8" cy="-9.6" r="1.3" fill="#1F1E1D" />
                  <path d="M-18.8 -7.6 Q-17.6 -6.5 -16.4 -7.6" fill="none" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
                </g>
              </g>
              <!-- 둥근 하단 배갑 -->
              <path d="M-10.2 -5.4 C-6.2 -2.2, 6.2 -2.0, 12.6 -5.2 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
              <!-- 단순화된 돔 등껍질 (#DFECC6) + 둥근 테두리 림 -->
              <path d="M-10.5 -8.5 C-9.2 -19.2, 10.2 -19.6, 14.2 -8.2 C15.6 -7.4, 15.2 -5.2, 12.6 -4.6 C5.8 -3.0, -5.6 -3.2, -10.8 -5.6 C-12.6 -6.4, -12.4 -8.2, -10.5 -8.5 Z" fill="#DFECC6" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
              <!-- 등껍질 하단 림 곡선 + 단순화 3분할 무늬선 -->
              <path d="M-10.8 -6.6 C-4.8 -4.4, 6.4 -4.4, 13.8 -6.6" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
              <path d="M-6.4 -12.4 C-1.8 -10.8, 5.2 -10.8, 10.6 -12.2" fill="none" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" opacity="0.82" />
              <path d="M-2.8 -17.0 L-3.6 -11.4 L-5.2 -5.6 M5.6 -16.8 L6.2 -11.4 L7.4 -5.6" fill="none" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" opacity="0.82" />
              <!-- 근거리 앞·뒷발 (지느러미형 둥근 다리, 보행 시 교차 스텝) -->
              <g data-part="turtle-limbs-front">
                <g data-part="turtle-leg-fl">
                  <path d="M-7.2 -6.2 C-7.4 -1.8, -3.2 1.2, 0.2 0.2 C1.6 -0.2, 0.4 -2.8, -2.4 -5.6 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
                </g>
                <g data-part="turtle-leg-bl">
                  <path d="M8.8 -5.0 C10.4 -1.6, 14.4 -0.2, 16.4 -1.4 C17.4 -2.2, 15.8 -4.2, 12.6 -5.8 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
                </g>
              </g>
            </g>
          </g>
          <g data-part="turtle-zzz" style="display:none;">
            <text x="10" y="-22" fill="#D97736" font-size="9.5" font-family="sans-serif" font-weight="700">z</text>
          </g>
        `;

      case "hedgehog_friend":
        // 밤샘 아기 부엉이 (기존 id hedgehog_friend 호환): 둥글고 포근한 몸통 + 큰 눈 + 작은 부리 + 귀깃 + 비행 날개
        return `
          <g data-part="hedgehog-visual">
            <g data-part="owl-body-group">
              <g data-part="owl-foot-l">
                <path d="M-4.2 0 L-4.6 1.8 M-6 1.7 L-2.8 1.7" stroke="#D89D52" stroke-width="1.55" stroke-linecap="round" />
              </g>
              <g data-part="owl-foot-r">
                <path d="M4.2 0 L4.6 1.8 M2.8 1.7 L6 1.7" stroke="#D89D52" stroke-width="1.55" stroke-linecap="round" />
              </g>
              <!-- 귀깃 2개 -->
              <path d="M-10.5 -19.5 L-12.8 -27.5 L-5.8 -23.5 Z" fill="#CDB498" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
              <path d="M10.5 -19.5 L12.8 -27.5 L5.8 -23.5 Z" fill="#CDB498" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
              <!-- 둥글고 포근한 아기 부엉이 몸통 + 크림 배 깃털 -->
              <path d="M-13 -8.5 C-14 -19.5, -8 -25.8, 0 -25.8 C8 -25.8, 14 -19.5, 13 -8.5 C12.4 -1.2, 7.2 0.4, 0 0.4 C-7.2 0.4, -12.4 -1.2, -13 -8.5 Z" fill="#D8C2A8" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
              <path d="M-8.2 -3.2 C-9 -10, -5.2 -13.5, 0 -13.5 C5.2 -13.5, 9 -10, 8.2 -3.2 C7.2 -0.2, -7.2 -0.2, -8.2 -3.2 Z" fill="#FEF9F1" />
              <path d="M-3.4 -9.2 Q-2 -7.8 -0.6 -9.2 M0.8 -9.2 Q2.2 -7.8 3.6 -9.2 M-1.4 -5.6 Q0 -4.2 1.4 -5.6" fill="none" stroke="#B69B7F" stroke-width="1.15" stroke-linecap="round" />
              <!-- 양쪽 날개 (비행 시 파닥임) -->
              <path data-part="owl-wing-l" d="M-12.8 -13 C-16.2 -9, -15.2 -3.2, -11.2 -2.4" fill="#C4AA8D" stroke="#1F1E1D" stroke-width="1.55" stroke-linecap="round" />
              <path data-part="owl-wing-r" d="M12.8 -13 C16.2 -9, 15.2 -3.2, 11.2 -2.4" fill="#C4AA8D" stroke="#1F1E1D" stroke-width="1.55" stroke-linecap="round" />
              <!-- 얼굴 원반 + 큰 눈 + 작은 부리 + 볼터치 -->
              <g data-part="owl-face">
                <circle cx="-4.6" cy="-17" r="4.4" fill="#FAF2E4" stroke="#1F1E1D" stroke-width="1.35" />
                <circle cx="4.6" cy="-17" r="4.4" fill="#FAF2E4" stroke="#1F1E1D" stroke-width="1.35" />
                <g data-part="owl-eyes-open">
                  <circle cx="-4.5" cy="-17" r="1.75" fill="#1F1E1D" />
                  <circle cx="-5" cy="-17.6" r="0.55" fill="#FFFFFF" />
                  <circle cx="4.5" cy="-17" r="1.75" fill="#1F1E1D" />
                  <circle cx="4" cy="-17.6" r="0.55" fill="#FFFFFF" />
                </g>
                <g data-part="owl-eyes-closed" style="display:none;">
                  <path d="M-6.4 -16.8 Q-4.5 -18.5 -2.6 -16.8" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
                  <path d="M2.6 -16.8 Q4.5 -18.5 6.4 -16.8" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
                </g>
                <polygon points="-1.9,-14.4 1.9,-14.4 0,-11.9" fill="#EBA64B" stroke="#1F1E1D" stroke-width="1.1" stroke-linejoin="round" />
                <ellipse cx="-8" cy="-13.3" rx="1.65" ry="0.95" fill="#F2B8A2" opacity="0.82" />
                <ellipse cx="8" cy="-13.3" rx="1.65" ry="0.95" fill="#F2B8A2" opacity="0.82" />
              </g>
            </g>
          </g>
          <g data-part="hedgehog-zzz" style="display:none;">
            <text x="11" y="-28" fill="#D97736" font-size="9.5" font-family="sans-serif" font-weight="700">z</text>
          </g>
        `;

      case "white_rabbit":
        // 하얀 토끼: 기존 외형(몸통·꼬리·얼굴) 그대로 + 핑크 속귀가 들어간 도톰한 둥근 귀 적용
        return `
          <g data-part="rabbit-visual">
            <g data-part="rabbit-body-group">
              <circle cx="-15.5" cy="-6" r="4" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" />
              <path d="M-13.5 0 C-15.5 -11.5, -7.5 -19.5, 4 -17.5 C12.5 -16.5, 16.5 -8.5, 13.5 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round" />
              <circle cx="8.5" cy="-15.5" r="8" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" />
              <g data-part="rabbit-ears">
                <path d="M4.6 -22.2 C2.8 -29.2, 4.4 -35.6, 7.4 -35.0 C10.0 -34.4, 9.4 -27.8, 8.0 -22.2 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
                <path d="M6.0 -23.4 C5.0 -28.0, 5.8 -32.2, 7.2 -32.0 C8.4 -31.8, 8.2 -27.6, 7.4 -23.4 Z" fill="#F2B8A2" opacity="0.58" />
                <path d="M9.4 -22.0 C10.4 -28.8, 14.4 -34.6, 17.0 -33.2 C19.2 -32.0, 16.6 -25.8, 12.6 -21.2 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
                <path d="M10.8 -22.8 C11.8 -27.4, 14.4 -31.2, 15.8 -30.4 C16.8 -29.8, 15.2 -25.6, 12.4 -22.0 Z" fill="#F2B8A2" opacity="0.58" />
              </g>
              <circle data-part="rabbit-eye-open" cx="12" cy="-16.5" r="1.35" fill="#1F1E1D" />
              <path data-part="rabbit-eye-closed" d="M10.4 -16.5 Q12 -15 13.6 -16.5" fill="none" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round" style="display:none;" />
              <ellipse cx="10.5" cy="-13.8" rx="1.9" ry="1.05" fill="#F2B8A2" opacity="0.85" />
              <g data-part="rabbit-nose">
                <circle cx="16.5" cy="-15" r="1.15" fill="#E8845B" />
              </g>
            </g>
          </g>
          <g data-part="rabbit-zzz" style="display:none;">
            <text x="15" y="-28" fill="#D97736" font-size="9.5" font-family="sans-serif" font-weight="700">z</text>
          </g>
        `;

      case "lovebird_pair":
      case "lovebird_pair_mate": {
        // 알콩달콩 미니 앵무새 1쌍 (A: 복숭아 코랄 / B: 연노랑 — 물결 깃털 날개·돌출 부리·윙크/점 눈 사랑새)
        const isYellow = itemId === "lovebird_pair_mate";
        const bodyFill = isYellow ? "#FBE79C" : "#F6B7A2";
        const bellyFill = isYellow ? "#FFFDF2" : "#FFF4E6";
        const wingFill = isYellow ? "#F4D87B" : "#F1A086";
        const tailFill = isYellow ? "#F2D272" : "#F29E84";
        const beakFill = isYellow ? "#F0A554" : "#F2BD63";
        const cheekFill = isYellow ? "#F2B39C" : "#F2967C";
        return `
          <g data-part="lovebird-visual">
            <!-- 아래로 뻗은 깔끔한 2갈래 꼬리깃 -->
            <path data-part="lovebird-tail" d="M-6.4 -2.2 L-8.6 7.8 C-7.4 8.6, -5.8 7.8, -5.0 5.8 L-4.0 6.8 C-2.8 6.8, -2.0 5.2, -1.8 1.2 Z" fill="${tailFill}" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
            <!-- 통통하고 사랑스러운 사랑새 몸통 + 배 깃털 -->
            <path d="M-7.8 -2.8 C-10.6 -9.6, -8.2 -20.8, 0.2 -22.6 C6.8 -23.6, 10.2 -17.6, 9.6 -10.8 C9.0 -3.2, 4.4 0.6, -1.4 0.6 C-4.8 0.6, -6.8 -0.6, -7.8 -2.8 Z" fill="${bodyFill}" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M-0.4 -18.2 C4.2 -18.2, 7.2 -12.6, 6.8 -5.4 C6.4 -1.4, 2.8 -0.6, -0.6 -1.2 C-2.4 -4.6, -2.6 -13.2, -0.4 -18.2 Z" fill="${bellyFill}" />
            <!-- 깔끔한 단색 둥근 날개 (안쪽 패턴 없음) -->
            <g data-part="lovebird-wing">
              <path d="M-6.8 -14.8 C-2.6 -14.2, -1.2 -7.4, -4.4 -2.0 C-6.2 0.2, -9.2 -0.6, -9.8 -3.4 C-10.4 -7.4, -9.4 -12.8, -6.8 -14.8 Z" fill="${wingFill}" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
            </g>
            <!-- 또렷하게 돌출된 둥근 부리 -->
            <path d="M8.6 -16.8 C12.0 -16.8, 13.6 -14.2, 12.0 -12.2 C10.4 -11.4, 8.4 -12.4, 8.0 -14.2 Z" fill="${beakFill}" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round" />
            <!-- 눈 (코랄: 윙크 눈웃음 기본 / 옐로우: 동그란 점 눈 기본) -->
            <g data-part="lovebird-eye-open">
              ${
                isYellow
                  ? `<circle cx="3.2" cy="-16.4" r="1.45" fill="#1F1E1D" /><circle cx="2.8" cy="-16.9" r="0.45" fill="#FFFFFF" />`
                  : `<path d="M1.6 -16.2 Q3.2 -18.2 4.8 -16.2" fill="none" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round" />`
              }
            </g>
            <path data-part="lovebird-eye-closed" d="M1.6 -16.0 Q3.2 -18.0 4.8 -16.0" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" style="display:none;" />
            <!-- 볼터치 -->
            <ellipse cx="2.6" cy="-13.4" rx="2.0" ry="1.15" fill="${cheekFill}" opacity="0.88" />
            <!-- 횃대에 안착하는 작은 발가락 -->
            <path d="M-2.2 0.2 L-2.4 1.8 M-0.8 0.2 L-1.0 1.8 M2.4 0.2 L2.6 1.8 M3.8 0.2 L4.0 1.8" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round" />
          </g>
          <g data-part="lovebird-zzz" style="display:none;">
            <text x="6" y="-25" fill="#D97736" font-size="8.5" font-family="sans-serif" font-weight="700">z</text>
          </g>
        `;
      }

      case "fennec_fox":
        // 포동포동 아기 판다 (기존 id fennec_fox 저장 호환 · 2등신 SD 비율 · PET_ROOM_SCALE 1.13x 보정 · 낮은 등 시작점·짧고 둥근 발·곡선 흑백 털 무늬·하이라이트 눈망울·뒤쪽 귀 입체감)
        return `
          <g data-part="fox-visual">
            <!-- [A] 귀엽게 앉아 있는 포즈 (sit / idle / play / react · 2등신 SD 비율·하이라이트 눈망울·곡선 털 무늬·둥근 앞뒤 발 · 가끔 연두색 대나무 잎 오물오물) -->
            <g data-part="fox-pose-active">
              <!-- 아주 작은 동그란 크림 화이트 꼬리 -->
              <circle cx="12.6" cy="-6.2" r="2.8" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.5" />

              <!-- 바닥(y=0)에 엉덩이를 톡 대고 앉은 포동포동한 2등신 SD 몸통 -->
              <path d="M-12.4 -8.2 C-13.2 -15.4, -8.4 -19.8, 0 -19.8 C8.4 -19.8, 13.2 -15.4, 12.4 -8.2 C11.6 -2.2, 7.6 0, 0 0 C-7.6 0, -11.6 -2.2, -12.4 -8.2 Z" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
              <!-- 어깨에서 앞다리로 부드럽게 이어지는 곡선 검은 털 띠 -->
              <path d="M-11.8 -12.8 C-10.6 -17.4, -6.4 -19.8, 0 -19.8 C6.4 -19.8, 10.6 -17.4, 11.8 -12.8 C8.2 -10.8, 4.0 -10.2, 0 -10.2 C-4.0 -10.2, -8.2 -10.8, -11.8 -12.8 Z" fill="#35302D" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />

              <!-- 앞쪽으로 살짝 벌리고 앉은 둥근 뒷발 2개 (바닥 기준선 y=0 정확 안착) -->
              <ellipse cx="-8.4" cy="-3.4" rx="4.6" ry="3.5" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" />
              <ellipse cx="-8.4" cy="-3.4" rx="1.8" ry="1.3" fill="#5A504B" opacity="0.55" />
              <ellipse cx="8.4" cy="-3.4" rx="4.6" ry="3.5" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" />
              <ellipse cx="8.4" cy="-3.4" rx="1.8" ry="1.3" fill="#5A504B" opacity="0.55" />

              <!-- 배 앞쪽으로 다소곳이 모은 둥근 앞발 2개 (오른쪽 앞발은 대나무 잎 들기 연동, 밥/물 먹을 때 양발 움직임) -->
              <g data-part="panda-left-paw">
                <path d="M-11.2 -13.4 C-13.2 -10.4, -12.2 -6.6, -8.8 -6.4 C-6.2 -6.2, -5.6 -9.0, -7.0 -11.6" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </g>
              <g data-part="panda-munch-paw">
                <g data-part="panda-bamboo" style="display:none;">
                  <path d="M7.4 -9.4 C5.4 -13.2, 3.8 -16.8, 2.4 -20.2" fill="none" stroke="#6E8B5B" stroke-width="1.45" stroke-linecap="round" />
                  <path d="M4.6 -15.4 C1.2 -16.2, -0.4 -19.0, 2.2 -20.2 C4.4 -21.0, 5.8 -18.2, 4.6 -15.4 Z" fill="#B7D19A" stroke="#1F1E1D" stroke-width="1.15" stroke-linejoin="round" />
                  <path d="M5.6 -13.4 C8.8 -14.8, 10.8 -12.8, 9.0 -11.0 C7.4 -9.6, 5.4 -11.0, 5.6 -13.4 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.15" stroke-linejoin="round" />
                </g>
                <path d="M11.2 -13.4 C13.2 -10.4, 12.2 -6.6, 8.8 -6.4 C6.2 -6.2, 5.6 -9.0, 7.0 -11.6" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </g>

              <!-- 2등신 SD 크고 통통한 원형 머리 + 둥근 귀 + 기울어진 눈 패치·초롱초롱 하이라이트 눈망울 -->
              <g data-part="fox-head">
                <g data-part="fox-ears">
                  <circle cx="-9.8" cy="-36.2" r="4.2" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" />
                  <g data-part="fox-ear-r">
                    <circle cx="9.8" cy="-36.2" r="4.2" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" />
                  </g>
                </g>
                <ellipse cx="0" cy="-27.2" rx="13.2" ry="11.6" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.65" />
                <ellipse cx="-5.4" cy="-26.8" rx="3.2" ry="3.9" transform="rotate(16 -5.4 -26.8)" fill="#35302D" />
                <ellipse cx="5.4" cy="-26.8" rx="3.2" ry="3.9" transform="rotate(-16 5.4 -26.8)" fill="#35302D" />
                <g data-part="fox-eye-open">
                  <circle cx="-5.3" cy="-27.0" r="1.7" fill="#181513" />
                  <circle cx="-5.9" cy="-27.7" r="0.92" fill="#FFFDF8" />
                  <circle cx="-4.6" cy="-26.2" r="0.38" fill="#FFFDF8" opacity="0.85" />
                  <circle cx="5.3" cy="-27.0" r="1.7" fill="#181513" />
                  <circle cx="4.7" cy="-27.7" r="0.92" fill="#FFFDF8" />
                  <circle cx="6.0" cy="-26.2" r="0.38" fill="#FFFDF8" opacity="0.85" />
                </g>
                <g data-part="fox-eye-happy" style="display:none;">
                  <path d="M-7.1 -26.6 Q-5.3 -28.8 -3.5 -26.6" fill="none" stroke="#FBF8F1" stroke-width="1.35" stroke-linecap="round" />
                  <path d="M3.5 -26.6 Q5.3 -28.8 7.1 -26.6" fill="none" stroke="#FBF8F1" stroke-width="1.35" stroke-linecap="round" />
                </g>
                <ellipse cx="-8.8" cy="-23.6" rx="2.2" ry="1.2" fill="#F2B8A2" opacity="0.58" />
                <ellipse cx="8.8" cy="-23.6" rx="2.2" ry="1.2" fill="#F2B8A2" opacity="0.58" />
                <ellipse cx="0" cy="-24.2" rx="1.55" ry="1.05" fill="#35302D" />
                <path d="M-2.0 -22.2 Q-1.0 -21.0 0 -22.0 Q1.0 -21.0 2.0 -22.2" fill="none" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" />
              </g>
            </g>

            <!-- [B] 뒤뚱뒤뚱 네 발 보행(walking) 포즈: 동일한 2등신 SD 낮은 등 라인 + 짧고 둥근 발 + 곡선 털 무늬 -->
            <g data-part="fox-pose-walk" style="display:none;">
              <g data-part="fox-leg-bl">
                <ellipse cx="7.4" cy="-3.4" rx="3.5" ry="3.8" fill="#4A433F" stroke="#1F1E1D" stroke-width="1.45" />
              </g>
              <g data-part="fox-leg-fl">
                <ellipse cx="-8.8" cy="-3.4" rx="3.4" ry="3.7" fill="#4A433F" stroke="#1F1E1D" stroke-width="1.45" />
              </g>

              <g data-part="fox-walk-tail">
                <circle cx="13.8" cy="-11.8" r="2.8" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.5" />
              </g>

              <path d="M-11.6 -14.2 C-10.2 -17.6, -4.6 -18.8, 2.4 -18.6 C9.0 -18.4, 13.6 -15.6, 13.2 -10.8 C12.8 -6.6, 8.6 -4.8, 0.8 -4.8 C-6.8 -4.8, -11.8 -6.6, -12.0 -10.8 Z" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
              <path d="M-11.4 -14.6 C-9.2 -17.6, -4.8 -18.4, -1.8 -16.8 C-0.4 -13.4, -1.8 -8.6, -4.6 -5.4 C-8.2 -5.2, -11.2 -7.2, -11.8 -10.8 Z" fill="#35302D" stroke="#1F1E1D" stroke-width="1.4" stroke-linejoin="round" />

              <g data-part="fox-leg-br">
                <path d="M3.8 -8.8 C6.2 -11.8, 10.6 -11.8, 12.6 -8.8 C13.2 -6.0, 12.2 -2.4, 10.6 -0.6 C9.6 0.6, 6.4 0.6, 5.4 -0.6 C4.0 -2.2, 3.2 -5.8, 3.8 -8.8 Z" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
              </g>
              <g data-part="fox-leg-fr">
                <path d="M-4.0 -9.6 C-3.2 -6.2, -3.6 -2.4, -5.0 -0.6 C-5.8 0.6, -9.0 0.6, -9.8 -0.6 C-11.0 -2.4, -10.8 -6.4, -9.4 -9.6 Z" fill="#35302D" stroke="none" />
                <path d="M-4.0 -7.6 C-3.4 -4.8, -3.8 -2.0, -5.0 -0.6 C-5.8 0.6, -9.0 0.6, -9.8 -0.6 C-10.8 -2.0, -10.6 -5.0, -9.6 -7.6" fill="none" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </g>

              <g data-part="fox-walk-head">
                <g data-part="fox-walk-ears">
                  <g data-part="fox-walk-ear-r">
                    <circle cx="-2.2" cy="-35.4" r="4.0" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" />
                  </g>
                  <circle cx="-16.4" cy="-34.8" r="4.3" fill="#35302D" stroke="#1F1E1D" stroke-width="1.55" />
                </g>
                <ellipse cx="-10.5" cy="-25.2" rx="12.6" ry="11.4" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.65" />
                <ellipse cx="-16.8" cy="-25.2" rx="3.2" ry="3.9" transform="rotate(16 -16.8 -25.2)" fill="#35302D" />
                <circle cx="-16.8" cy="-25.4" r="1.75" fill="#181513" />
                <circle cx="-17.4" cy="-26.1" r="0.95" fill="#FFFDF8" />
                <circle cx="-16.0" cy="-24.6" r="0.4" fill="#FFFDF8" opacity="0.85" />
                <ellipse cx="-13.4" cy="-21.6" rx="2.3" ry="1.25" fill="#F2B8A2" opacity="0.58" />
                <ellipse cx="-22.2" cy="-23.0" rx="1.55" ry="1.05" fill="#35302D" />
                <path d="M-21.0 -20.5 Q-19.2 -19.1 -17.4 -20.6" fill="none" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
              </g>
            </g>

            <!-- [C] 털썩 엎드려 자기(sleeping sploot) 포즈: 2등신 SD 낮은 몸통 + 둥근 발 + 곡선 무늬 -->
            <g data-part="fox-pose-sleep" style="display:none;">
              <ellipse cx="17.5" cy="-2.6" rx="5.2" ry="3.0" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" />
              <ellipse cx="-19.5" cy="-2.4" rx="4.8" ry="2.8" fill="#4A433F" stroke="#1F1E1D" stroke-width="1.45" />
              <g data-part="fox-sleep-tail">
                <circle cx="16.2" cy="-7.6" r="2.7" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.45" />
                <path d="M-14.6 -1.6 C-15.0 -9.8, -6.4 -14.2, 3.8 -13.6 C12.4 -13.0, 17.6 -8.4, 16.0 -1.4 C15.2 0.4, -14.0 0.5, -14.6 -1.6 Z" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
                <path d="M-13.8 -7.8 C-11.2 -12.4, -6.2 -14.0, -1.6 -13.2 C-0.8 -8.8, -1.6 -4.0, -3.4 -0.2 L-13.8 -0.2 C-14.6 -2.6, -14.6 -5.4, -13.8 -7.8 Z" fill="#35302D" stroke="#1F1E1D" stroke-width="1.4" stroke-linejoin="round" />
              </g>
              <ellipse cx="-14.2" cy="-2.2" rx="5.2" ry="3.0" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" />
              <g transform="translate(-12.8, -11.4)">
                <circle cx="5.4" cy="-8.8" r="3.8" fill="#35302D" stroke="#1F1E1D" stroke-width="1.45" />
                <circle cx="-7.6" cy="-8.2" r="4.0" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5" />
                <ellipse cx="-1.6" cy="0.2" rx="11.6" ry="10.2" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.65" />
                <ellipse cx="-7.6" cy="-0.2" rx="3.0" ry="3.6" transform="rotate(15 -7.6 -0.2)" fill="#35302D" />
                <path d="M-9.1 0.2 Q-7.6 1.8 -6.1 0.2" fill="none" stroke="#FBF8F1" stroke-width="1.3" stroke-linecap="round" />
                <ellipse cx="-3.8" cy="3.2" rx="2.1" ry="1.1" fill="#F2B8A2" opacity="0.52" />
                <ellipse cx="-12.4" cy="2.0" rx="1.45" ry="1.0" fill="#35302D" />
              </g>
            </g>
          </g>
          <g data-part="fox-zzz" style="display:none;">
            <text x="6" y="-22" fill="#1F1E1D" font-size="9" font-family="sans-serif" font-weight="600">z</text>
            <text x="12" y="-30" fill="#D97736" font-size="11" font-family="sans-serif" font-weight="700">Z</text>
          </g>
        `;

      case "goldfish_bowl":
        return `
          <g>
            <path d="M-12 0 L12 0 M-14 -27 C-21 -21, -21 -6, -12 0 L12 0 C21 -6, 21 -21, 14 -27 Z" fill="#F3FAFD" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
            <ellipse cx="0" cy="-27" rx="14" ry="3.1" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" />
            <path data-part="goldfish-water-surface" d="M-15.5 -19 Q-8 -21 0 -19 T15.5 -19" fill="none" stroke="#689EB3" stroke-width="1.25" stroke-linecap="round" />
            <g data-part="goldfish-swimmer" transform="translate(1, -11)">
              <path data-part="goldfish-tail" d="M-6.5 0 L-11.5 -3.8 L-10.5 3.8 Z" fill="#D97736" stroke="#1F1E1D" stroke-width="1.25" stroke-linejoin="round" />
              <ellipse cx="0" cy="0" rx="6.5" ry="4" fill="#D97736" stroke="#1F1E1D" stroke-width="1.4" />
              <circle cx="3.3" cy="-0.8" r="0.95" fill="#1F1E1D" />
            </g>
            <g data-part="goldfish-bubbles" opacity="0">
              <circle cx="4" cy="-17" r="1.4" fill="#FEF9F1" stroke="#689EB3" stroke-width="1.15" />
              <circle cx="7" cy="-22" r="1.9" fill="#FEF9F1" stroke="#689EB3" stroke-width="1.15" />
              <circle cx="3" cy="-27" r="2.3" fill="#FEF9F1" stroke="#689EB3" stroke-width="1.15" />
            </g>
            <!-- 고양이 앞발 톡톡 장난 시 어항 위로 포물선으로 튀어 오르는 작은 파란 물방울 4개 -->
            <g data-part="goldfish-splash-fx" style="display:none; pointer-events:none;">
              <circle data-part="gf-drop-0" cx="-7" cy="-28" r="1.35" fill="#9BC8D9" stroke="#1F1E1D" stroke-width="0.8" />
              <circle data-part="gf-drop-1" cx="-2" cy="-30" r="1.15" fill="#BEE1EE" stroke="#1F1E1D" stroke-width="0.75" />
              <circle data-part="gf-drop-2" cx="3" cy="-29" r="1.3" fill="#9BC8D9" stroke="#1F1E1D" stroke-width="0.8" />
              <circle data-part="gf-drop-3" cx="8" cy="-28" r="1.1" fill="#BEE1EE" stroke="#1F1E1D" stroke-width="0.75" />
            </g>
          </g>
        `;

      case "wall_clock": {
        const now = new Date();
        const hourDeg = (((now.getHours() % 12) + now.getMinutes() / 60) * 30).toFixed(1);
        const minDeg = ((now.getMinutes() + now.getSeconds() / 60) * 6).toFixed(1);
        return `
          <circle cx="0" cy="0" r="18" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" />
          <circle cx="0" cy="0" r="14.5" fill="none" stroke="#E6DEC8" stroke-width="1.1" />
          <line x1="0" y1="-14" x2="0" y2="-11.5" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
          <line x1="0" y1="11.5" x2="0" y2="14" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
          <line x1="-14" y1="0" x2="-11.5" y2="0" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
          <line x1="11.5" y1="0" x2="14" y2="0" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
          <line data-part="clock-hour-hand" x1="0" y1="0" x2="0" y2="-7.2" stroke="#1F1E1D" stroke-width="1.85" stroke-linecap="round" transform="rotate(${hourDeg})" />
          <line data-part="clock-minute-hand" x1="0" y1="0" x2="0" y2="-10.8" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" transform="rotate(${minDeg})" />
          <circle cx="0" cy="0" r="1.6" fill="#D97736" />
        `;
      }

      case "mini_bookshelf":
        return `
          <rect x="-22" y="-6" width="44" height="6" rx="1.8" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.55" />
          <line x1="-16" y1="0" x2="-18" y2="7" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
          <line x1="16" y1="0" x2="18" y2="7" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
          <rect x="-17" y="-26" width="8" height="20" rx="1.2" fill="#DFECC6" stroke="#1F1E1D" stroke-width="1.5" />
          <rect x="-9" y="-30" width="9" height="24" rx="1.2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.5" />
          <rect x="2" y="-27" width="8" height="21" rx="1.2" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.5" transform="rotate(8 2 -27)" />
        `;

      case "stand_lamp": {
        const glowOpacity = isLampLit ? "1" : "0";
        const shadeFill = isLampLit ? "#FFF2B8" : "#FEF9F1";
        return `
          <circle class="lamp-dark-aura" cx="0" cy="-36" r="84" fill="url(#lampDarkAuraGrad)" style="opacity:0; pointer-events:none; transition:opacity 0.45s ease;" />
          <g data-part="lamp-glow-group" class="lamp-light-effect" style="opacity:${glowOpacity}; pointer-events:none;">
            <ellipse cx="0" cy="-35" rx="64" ry="58" fill="url(#lampNaturalGlowGrad)" />
            <ellipse cx="0" cy="-36" rx="28" ry="24" fill="url(#lampCoreGlowGrad)" />
          </g>
          <!-- 슬림한 정통 삼발이(트라이포드) 다리: 가운데 뒤쪽 다리(원근) + 좌·우 앞다리 (지면선 y=49.5 정렬) -->
          <line x1="0" y1="-24" x2="0" y2="44.5" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
          <line x1="-1.2" y1="-24" x2="-19" y2="49.5" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
          <line x1="1.2" y1="-24" x2="19" y2="49.5" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
          <path data-part="lamp-shade-path" class="lamp-shade-path" d="M-14 -48 L14 -48 L20 -24 L-20 -24 Z" fill="${shadeFill}" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
          <line x1="7" y1="-24" x2="7" y2="-14" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round" />
          <circle cx="7" cy="-12.5" r="1.7" fill="#D97736" />
        `;
      }

      case "wall_wood_branch":
        // 원목 새 횃대 두께(~4.8px)에 맞춰 슬림하게 다듬은 벽면 나뭇가지 (윗선 y=-4 평탄 유지 + 밑면 잔가지 3개·잎사귀)
        return `
          <ellipse cx="36" cy="-1.2" rx="3.1" ry="5.2" fill="#D8C3A5" stroke="#1F1E1D" stroke-width="1.6" />
          <path d="M36 -4 C16 -4.3, -14 -4.2, -37.5 -3.8 C-40.5 -3.6, -40.5 0.4, -37.2 0.7 C-16 1.0, 14 1.1, 36 1.6 Z" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <path d="M-24 -1.6 Q-6 -2.1 14 -1.4" fill="none" stroke="#1F1E1D" stroke-width="1.05" stroke-linecap="round" opacity="0.48" />
          <path d="M-19 0.8 C-24 6.2, -31 9.2, -36 10" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
          <path d="M-2 1.0 C-6 6.2, -11 9.6, -16 11.4" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
          <path d="M16 1.3 C13 6.2, 9 9.6, 4.5 11" fill="none" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
          <path d="M-36 10 C-42.2 11.5, -42 5.4, -36.2 4.8 C-31.6 4.3, -31.2 8.7, -36 10 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.35" />
          <path d="M-25 7.2 C-28.8 12.2, -23.2 15.6, -20.8 10.6 C-19.3 7.3, -22.2 5.6, -25 7.2 Z" fill="#D8E6C8" stroke="#1F1E1D" stroke-width="1.3" />
          <path d="M-16 11.4 C-19.8 16.5, -12.5 18.2, -10.4 12.6 C-9.3 9.4, -13.6 8.2, -16 11.4 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.35" />
          <path d="M4.5 11 C0.8 15.2, 6.8 17.5, 9.4 12.4 C10.6 9.5, 6.8 8.6, 4.5 11 Z" fill="#D8E6C8" stroke="#1F1E1D" stroke-width="1.3" />
        `;

      case "beige_cushion":
        // 강아지·고양이·토끼가 넉넉히 올라갈 수 있는 큼직한 코튼 방석
        return `
          <ellipse cx="0" cy="0" rx="48" ry="17.5" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.7" />
          <ellipse cx="0" cy="-2" rx="38" ry="12" fill="#FAF2E4" stroke="#1F1E1D" stroke-width="1.2" stroke-dasharray="3.5 2.5" />
          <path d="M-38 -3 C-22 6, 22 6, 38 -3" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
          <path d="M-11 -6 Q0 -1 11 -6" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
        `;

      case "ceramic_bowl":
        // 원목 2구 식기대 (기존 ceramic_bowl ID 저장 호환 · 일체형 평탄 원목 상판 + 양쪽 끝 다리 2개 'ㄷ'자 벤치 구조 · 좌측 사료·우측 맑은 물 넉넉하고 오목한 2구 그릇)
        return `
          <!-- 일체형 원목 상판 + 양쪽 맨 끝 다리 2개 ('ㄷ'자 벤치 구조, 가운데 하단 개방) -->
          <path d="M-22 -4.6 H22 V6.8 H18.2 V0.8 H-18.2 V6.8 H-22 Z" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round" />
          <line x1="-16.5" y1="-1.8" x2="16.5" y2="-1.8" stroke="#1F1E1D" stroke-width="0.95" stroke-linecap="round" opacity="0.32" />
          <!-- 좌측 사료 그릇 (가로 폭 확장 + 오목한 깊이감 · 소복한 사료 알갱이) -->
          <path d="M-19.3 -5.0 L-1.5 -5.0 L-3.1 0.5 C-3.9 2.1, -16.9 2.1, -17.7 0.5 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round" />
          <ellipse cx="-10.4" cy="-5.0" rx="8.9" ry="2.6" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.35" />
          <g data-part="bowl-kibble-group">
            <circle cx="-14.6" cy="-5.8" r="1.75" fill="#C88E56" stroke="#1F1E1D" stroke-width="0.9" />
            <circle cx="-10.4" cy="-7.0" r="1.95" fill="#B57840" stroke="#1F1E1D" stroke-width="0.9" />
            <circle cx="-6.2" cy="-5.7" r="1.75" fill="#D9A46C" stroke="#1F1E1D" stroke-width="0.9" />
            <circle cx="-12.5" cy="-4.9" r="1.65" fill="#D9A46C" stroke="#1F1E1D" stroke-width="0.85" />
            <circle cx="-8.3" cy="-4.9" r="1.65" fill="#C88E56" stroke="#1F1E1D" stroke-width="0.85" />
            <circle cx="-10.4" cy="-5.3" r="1.55" fill="#C88E56" stroke="#1F1E1D" stroke-width="0.85" />
          </g>
          <!-- 우측 물 그릇 (좌측과 정확히 같은 수평선 y=-5.0 · 오목한 크림 세라믹 + 맑은 하늘색 물 + 잔잔한 물결) -->
          <path d="M1.5 -5.0 L19.3 -5.0 L17.7 0.5 C16.9 2.1, 3.9 2.1, 3.1 0.5 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round" />
          <ellipse cx="10.4" cy="-5.0" rx="8.9" ry="2.6" fill="#DFF0F8" stroke="#1F1E1D" stroke-width="1.35" />
          <path data-part="bowl-water-wave" d="M5.4 -5.0 Q7.9 -5.9 10.4 -5.0 T15.4 -5.0" fill="none" stroke="#5A9DB8" stroke-width="1.15" stroke-linecap="round" />
          <g data-part="bowl-drink-fx" style="display:none; pointer-events:none;">
            <ellipse data-part="bowl-ripple" cx="10.4" cy="-5.0" rx="4.6" ry="1.35" fill="none" stroke="#5A9DB8" stroke-width="1.1" opacity="0.75" />
          </g>
        `;

      case "tennis_ball":
        return `
          <g data-part="ball-body">
            <circle cx="0" cy="0" r="10.5" fill="#DCE9B8" stroke="#1F1E1D" stroke-width="1.55" />
            <path d="M-7 -6 C-2 -2, -2 2, -7 6" fill="none" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" />
            <path d="M7 -6 C2 -2, 2 2, 7 6" fill="none" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" />
          </g>
        `;

      case "yarn_ball":
        return `
          <g data-part="ball-body">
            <circle cx="0" cy="0" r="11" fill="#F5C7B0" stroke="#1F1E1D" stroke-width="1.55" />
            <path d="M-8 -4 C-2 -6, 4 -2, 7 4" fill="none" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
            <path d="M-8 3 C-2 0, 4 3, 6 8" fill="none" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
          </g>
          <path d="M8 7 C13 10, 17 7, 21 10" fill="none" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
        `;

      /* ================= [신규 펫 용품 5종 (동물 비율에 맞춰 대형화 & 인터랙션 보정)] ================= */
      case "wooden_bird_perch":
        // 가로 막대 좌우 대칭 15% 연장(-33~+33, 윗선 y=-52 평탄 유지) + 아래쪽 잔가지 2개·잎사귀·방울 비율 균형
        return `
          <ellipse cx="0" cy="-2" rx="20" ry="4.2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.65" />
          <line x1="0" y1="-4" x2="0" y2="-47.5" stroke="#1F1E1D" stroke-width="2.0" stroke-linecap="round" />
          <path d="M-33 -52 C-14 -52.4, 14 -52.3, 33 -51.8 C35.2 -51.6, 35.2 -47.4, 32.8 -47.2 C13 -46.8, -13 -46.7, -32.8 -47.4 C-35.2 -47.6, -35.2 -51.7, -33 -52 Z" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round" />
          <path d="M-19 -49.5 Q0 -50.2 18 -49.4" fill="none" stroke="#1F1E1D" stroke-width="1.1" stroke-linecap="round" opacity="0.5" />
          <path d="M-17.5 -47.2 C-21 -42.5, -25 -39.8, -28.5 -39.2" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
          <path d="M-28.5 -39.2 C-33.7 -38, -33.3 -43, -28.3 -43.4 C-24.7 -43.6, -24.3 -40, -28.5 -39.2 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.3" />
          <path d="M-20.3 -43.5 C-23 -39.2, -18.1 -36.5, -16.1 -40.8 C-15 -43.2, -17.9 -44.6, -20.3 -43.5 Z" fill="#D8E6C8" stroke="#1F1E1D" stroke-width="1.25" />
          <path d="M14.5 -47.1 C17.7 -42.8, 21.9 -40.4, 25.5 -39.8" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
          <path d="M25.5 -39.8 C30.7 -38.6, 30.1 -43.6, 25.3 -44 C21.7 -44.2, 21.3 -40.6, 25.5 -39.8 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.3" />
          <line x1="-12" y1="-32" x2="0" y2="-26" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
          <line x1="9.5" y1="-47" x2="9.5" y2="-40" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" />
          <circle cx="9.5" cy="-38" r="2.2" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.25" />
        `;

      case "mini_cat_tower":
        // 깔끔한 3단 독립 탑승 원목 캣타워 (외형 72×96 유지: 1층 좌측 발판 y=-28, 2층 우측 발판 y=-60, 3층 좌측 둥지 y=-94)
        return `
          <!-- 바닥 베이스 보드 -->
          <rect x="-36" y="-6" width="72" height="6" rx="2.5" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.75" />
          <!-- 1층 좌측 하부 스크래처 기둥 -->
          <rect x="-20" y="-23" width="6.5" height="17" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.55" />
          <line x1="-20" y1="-17" x2="-13.5" y2="-14.5" stroke="#1F1E1D" stroke-width="1.15" />
          <line x1="-20" y1="-11" x2="-13.5" y2="-8.5" stroke="#1F1E1D" stroke-width="1.15" />
          <!-- 1층 좌측 발판 (상단 y = -28, 중심 x = -17) -->
          <rect x="-34" y="-28" width="34" height="5.5" rx="2.5" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.7" />
          <!-- 2층 우측 메인 스크래처 기둥 -->
          <rect x="13.5" y="-54.5" width="7" height="48.5" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.65" />
          <line x1="13.5" y1="-46" x2="20.5" y2="-43" stroke="#1F1E1D" stroke-width="1.2" />
          <line x1="13.5" y1="-37" x2="20.5" y2="-34" stroke="#1F1E1D" stroke-width="1.2" />
          <line x1="13.5" y1="-28" x2="20.5" y2="-25" stroke="#1F1E1D" stroke-width="1.2" />
          <line x1="13.5" y1="-19" x2="20.5" y2="-16" stroke="#1F1E1D" stroke-width="1.2" />
          <!-- 2층 우측 메인 발판 (상단 y = -60, 중심 x = +17) -->
          <rect x="0" y="-60" width="34" height="5.5" rx="2.5" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.7" />
          <!-- 매달린 폼폼 방울 장난감 -->
          <line x1="27" y1="-54.5" x2="27" y2="-43" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round" />
          <circle cx="27" cy="-40" r="3.2" fill="#E99A7E" stroke="#1F1E1D" stroke-width="1.4" />
          <!-- 3층 좌측 상부 스크래처 기둥 -->
          <rect x="-15" y="-88" width="6.5" height="60" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.6" />
          <line x1="-15" y1="-79" x2="-8.5" y2="-76.5" stroke="#1F1E1D" stroke-width="1.15" />
          <line x1="-15" y1="-69" x2="-8.5" y2="-66.5" stroke="#1F1E1D" stroke-width="1.15" />
          <line x1="-15" y1="-59" x2="-8.5" y2="-56.5" stroke="#1F1E1D" stroke-width="1.15" />
          <line x1="-15" y1="-49" x2="-8.5" y2="-46.5" stroke="#1F1E1D" stroke-width="1.15" />
          <line x1="-15" y1="-39" x2="-8.5" y2="-36.5" stroke="#1F1E1D" stroke-width="1.15" />
          <!-- 3층 꼭대기 둥지 베드 (상단 y = -94, 중심 x = -12) -->
          <path d="M-31 -94 L7 -94 L4 -88 L-28 -88 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round" />
          <rect x="-33" y="-96" width="42" height="4" rx="2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.65" />
        `;

      case "cozy_tent_house":
        // 미니멀 크로키 티피 텐트 뒷면·내부 바닥 레이어 (앞면 커튼 천막·미니 깃발 3개는 #tent-front-overlays-layer에 분리)
        return `
          <line x1="-31" y1="0" x2="5" y2="-62" stroke="#1F1E1D" stroke-width="1.75" stroke-linecap="round" />
          <line x1="31" y1="0" x2="-5" y2="-62" stroke="#1F1E1D" stroke-width="1.75" stroke-linecap="round" />
          <line x1="0" y1="0" x2="0" y2="-64" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
          <path d="M-4.5 -51.5 Q0 -49.5 4.5 -51.5" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
          <polygon points="0,-54 -34,0 34,0" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round" />
          <path d="M0 -32 Q-12 -18 -16 0 L16 0 Q12 -18 0 -32 Z" fill="#DFD4C3" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
          <ellipse cx="0" cy="-2" rx="13.5" ry="3.2" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.3" />
        `;

      case "carrot_nosework_mat":
        // 노즈워크 당근 매트 (폭신한 베이지·갈색 텃밭 쿠션 + 4개 주머니 구멍 속 둥근 당근 반쯤 꽂힌 입체 구조 + 풍성한 3갈래 잎)
        return `
          <!-- 폭신한 외곽 베이지 매트 + 안쪽 흙색 패브릭 면 -->
          <rect x="-27.5" y="-9.0" width="55" height="13.2" rx="5.0" fill="#E8D8C3" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
          <rect x="-24.0" y="-7.0" width="48" height="8.6" rx="3.2" fill="#CFAF8B" stroke="#1F1E1D" stroke-width="1.25" />
          <!-- 4개 당근 주머니 구멍(슬릿) -->
          <ellipse cx="-15.5" cy="-2.8" rx="4.2" ry="1.65" fill="#6F553F" stroke="#1F1E1D" stroke-width="1.05" />
          <ellipse cx="-5.2" cy="-2.4" rx="4.2" ry="1.65" fill="#6F553F" stroke="#1F1E1D" stroke-width="1.05" />
          <ellipse cx="5.2" cy="-2.8" rx="4.2" ry="1.65" fill="#6F553F" stroke="#1F1E1D" stroke-width="1.05" />
          <ellipse cx="15.5" cy="-2.4" rx="4.2" ry="1.65" fill="#6F553F" stroke="#1F1E1D" stroke-width="1.05" />
          <!-- 구멍 속으로 둥글고 통통하게 반쯤 꽂힌 당근 4개 (자연스러운 기울기·높이 변화 + 3갈래 풍성한 초록 잎) -->
          <g data-part="carrot-1">
            <g transform="translate(-15.5, -2.8) rotate(-7)">
              <path d="M-3.1 0.2 C-3.3 -3.2, -3.5 -8.2, 0 -8.5 C3.5 -8.2, 3.3 -3.2, 3.1 0.2 C1.8 0.9, -1.8 0.9, -3.1 0.2 Z" fill="#F28D49" stroke="#1F1E1D" stroke-width="1.2" stroke-linejoin="round" />
              <line x1="-1.8" y1="-4.6" x2="0.8" y2="-4.6" stroke="#C96829" stroke-width="0.85" stroke-linecap="round" />
              <line x1="-0.8" y1="-2.3" x2="1.6" y2="-2.3" stroke="#C96829" stroke-width="0.85" stroke-linecap="round" />
              <path d="M0 -8.2 C-3.8 -10.0, -5.6 -13.6, -2.6 -14.2 C-1.2 -14.4, -0.4 -11.4, 0 -8.8 C-0.8 -12.6, -1.4 -16.0, 0 -16.2 C1.4 -16.0, 0.8 -12.6, 0 -8.8 C0.4 -11.4, 1.2 -14.4, 2.6 -14.2 C5.6 -13.6, 3.8 -10.0, 0 -8.2 Z" fill="#9EC286" stroke="#1F1E1D" stroke-width="1.0" stroke-linejoin="round" />
            </g>
          </g>
          <g data-part="carrot-2">
            <g transform="translate(-5.2, -3.6) rotate(4)">
              <path d="M-3.3 0.6 C-3.6 -3.2, -3.7 -9.2, 0 -9.6 C3.7 -9.2, 3.6 -3.2, 3.3 0.6 C1.9 1.3, -1.9 1.3, -3.3 0.6 Z" fill="#F59A55" stroke="#1F1E1D" stroke-width="1.2" stroke-linejoin="round" />
              <line x1="-1.6" y1="-5.4" x2="1.2" y2="-5.4" stroke="#C96829" stroke-width="0.85" stroke-linecap="round" />
              <line x1="-1.0" y1="-2.8" x2="1.5" y2="-2.8" stroke="#C96829" stroke-width="0.85" stroke-linecap="round" />
              <path d="M0 -9.2 C-4.0 -11.0, -5.8 -14.8, -2.7 -15.4 C-1.3 -15.6, -0.4 -12.4, 0 -9.8 C-0.9 -13.8, -1.5 -17.4, 0 -17.6 C1.5 -17.4, 0.9 -13.8, 0 -9.8 C0.4 -12.4, 1.3 -15.6, 2.7 -15.4 C5.8 -14.8, 4.0 -11.0, 0 -9.2 Z" fill="#BBD6A1" stroke="#1F1E1D" stroke-width="1.0" stroke-linejoin="round" />
            </g>
          </g>
          <g data-part="carrot-3">
            <g transform="translate(5.2, -2.8) rotate(-2)">
              <path d="M-3.1 0.2 C-3.3 -3.2, -3.5 -8.0, 0 -8.4 C3.5 -8.0, 3.3 -3.2, 3.1 0.2 C1.8 0.9, -1.8 0.9, -3.1 0.2 Z" fill="#F28D49" stroke="#1F1E1D" stroke-width="1.2" stroke-linejoin="round" />
              <line x1="-1.5" y1="-4.5" x2="1.1" y2="-4.5" stroke="#C96829" stroke-width="0.85" stroke-linecap="round" />
              <path d="M0 -8.0 C-3.8 -9.8, -5.5 -13.4, -2.6 -14.0 C-1.2 -14.2, -0.4 -11.2, 0 -8.6 C-0.8 -12.4, -1.4 -15.8, 0 -16.0 C1.4 -15.8, 0.8 -12.4, 0 -8.6 C0.4 -11.2, 1.2 -14.2, 2.6 -14.0 C5.5 -13.4, 3.8 -9.8, 0 -8.0 Z" fill="#9EC286" stroke="#1F1E1D" stroke-width="1.0" stroke-linejoin="round" />
            </g>
          </g>
          <g data-part="carrot-4">
            <g transform="translate(15.5, -3.4) rotate(9)">
              <path d="M-3.2 0.5 C-3.5 -3.0, -3.6 -8.8, 0 -9.2 C3.6 -8.8, 3.5 -3.0, 3.2 0.5 C1.8 1.2, -1.8 1.2, -3.2 0.5 Z" fill="#F59A55" stroke="#1F1E1D" stroke-width="1.2" stroke-linejoin="round" />
              <line x1="-1.6" y1="-5.2" x2="1.0" y2="-5.2" stroke="#C96829" stroke-width="0.85" stroke-linecap="round" />
              <line x1="-0.8" y1="-2.7" x2="1.4" y2="-2.7" stroke="#C96829" stroke-width="0.85" stroke-linecap="round" />
              <path d="M0 -8.8 C-3.9 -10.6, -5.6 -14.2, -2.6 -14.8 C-1.2 -15.0, -0.4 -12.0, 0 -9.4 C-0.8 -13.2, -1.4 -16.8, 0 -17.0 C1.4 -16.8, 0.8 -13.2, 0 -9.4 C0.4 -12.0, 1.2 -15.0, 2.6 -14.8 C5.6 -14.2, 3.9 -10.6, 0 -8.8 Z" fill="#BBD6A1" stroke="#1F1E1D" stroke-width="1.0" stroke-linejoin="round" />
            </g>
          </g>
          <!-- 구멍 앞쪽 턱선 (당근이 주머니 안쪽에 쏙 꽂혀 있는 입체감 마감) -->
          <path d="M-19.6 -2.6 Q-15.5 -0.8 -11.4 -2.6" fill="none" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
          <path d="M-9.3 -2.2 Q-5.2 -0.4 -1.1 -2.2" fill="none" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
          <path d="M1.1 -2.6 Q5.2 -0.8 9.3 -2.6" fill="none" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
          <path d="M11.4 -2.2 Q15.5 -0.4 19.6 -2.2" fill="none" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
        `;

      case "feather_tumbler_toy":
        // 깃털 오뚝이 장난감 (묵직한 반구형 원목 오뚝이 본체 + 가느다란 막대 + 방울 위로 부채꼴로 활짝 펼쳐진 3가닥 파스텔 깃털)
        return `
          <g data-part="feather-wand">
            <path d="M0 -11.5 C-1.1 -21.5, 1.8 -30.5, 0 -38.5" fill="none" stroke="#1F1E1D" stroke-width="1.55" stroke-linecap="round" />
            <!-- 좌측 파스텔 그린 깃털 (부채꼴로 활짝 펼침) -->
            <path d="M-0.4 -38.5 C-5.2 -41.0, -10.6 -44.2, -12.6 -49.5 C-10.2 -52.2, -5.6 -49.6, -2.6 -44.4 C-1.4 -42.2, -0.6 -40.2, -0.4 -38.5 Z" fill="#C6DCAD" stroke="#1F1E1D" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M-1.2 -39.8 Q-6.2 -44.2 -10.6 -48.6" fill="none" stroke="#1F1E1D" stroke-width="0.8" stroke-linecap="round" opacity="0.5" />
            <!-- 우측 크림 깃털 (부채꼴로 활짝 펼침) -->
            <path d="M0.4 -38.5 C5.2 -41.0, 10.6 -44.2, 12.6 -49.5 C10.2 -52.2, 5.6 -49.6, 2.6 -44.4 C1.4 -42.2, 0.6 -40.2, 0.4 -38.5 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M1.2 -39.8 Q6.2 -44.2 10.6 -48.6" fill="none" stroke="#1F1E1D" stroke-width="0.8" stroke-linecap="round" opacity="0.5" />
            <!-- 중앙 파스텔 피치 깃털 (부드럽게 둥근 끝) -->
            <path d="M0 -38.5 C-3.8 -42.8, -4.4 -50.6, 0 -54.8 C4.4 -50.6, 3.8 -42.8, 0 -38.5 Z" fill="#F5C7B0" stroke="#1F1E1D" stroke-width="1.25" stroke-linejoin="round" />
            <line x1="0" y1="-39.8" x2="0" y2="-51.6" stroke="#1F1E1D" stroke-width="0.85" stroke-linecap="round" opacity="0.5" />
            <!-- 연결 구슬(방울) -->
            <circle cx="0" cy="-37.5" r="2.35" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.15" />
            <line x1="-1.3" y1="-37.5" x2="1.3" y2="-37.5" stroke="#1F1E1D" stroke-width="0.75" opacity="0.55" />
          </g>
          <!-- 묵직하고 도톰한 반구형 원목 오뚝이 본체 -->
          <path d="M-13.5 -2.6 C-13.5 -14.8, 13.5 -14.8, 13.5 -2.6 C13.5 2.4, -13.5 2.4, -13.5 -2.6 Z" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <path d="M-11.8 -1.8 Q0 1.4 11.8 -1.8 C11.0 1.2, -11.0 1.2, -11.8 -1.8 Z" fill="#D5BC9B" opacity="0.75" />
          <path d="M-9.5 -4.2 Q0 -1.6 9.5 -4.2" fill="none" stroke="#BFA583" stroke-width="1.15" stroke-linecap="round" />
          <circle cx="0" cy="-10.8" r="1.75" fill="#D97736" stroke="#1F1E1D" stroke-width="1.0" />
        `;

      case "fabric_pet_tunnel":
        // 패브릭 펫 터널 뒷면·내부 레이어 (+ 드래그 중에는 단일 변환 통합 렌더링을 위해 내부 tunnel-drag-front를 함께 표시)
        return `
          <g data-part="tunnel-back-body">
            <ellipse cx="22" cy="-12.5" rx="7.5" ry="11.5" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.55" />
            <rect x="-24" y="-24" width="46" height="23" fill="#4E4238" />
            <ellipse cx="-24" cy="-12.5" rx="8.2" ry="11.5" fill="#3F342C" stroke="#1F1E1D" stroke-width="1.6" />
            <path d="M-21 -3.2 Q0 -4.8 19 -3.2" fill="none" stroke="#786859" stroke-width="1.1" stroke-linecap="round" opacity="0.55" />
          </g>
          <g data-part="tunnel-drag-front" style="display:none; pointer-events:none;">
            ${getTunnelFrontSVGMarkup()}
          </g>
        `;

      case "hamster_wheel":
        // 햄스터가 실제로 안에 쏙 들어가 달릴 수 있는 1.5배 넉넉한 우드 쳇바퀴 (중심 y = -28, 반지름 21)
        return `
          <rect x="-21" y="-4.5" width="42" height="4.5" rx="2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.65" />
          <path d="M-12 -4.5 L0 -28 L12 -4.5" fill="none" stroke="#1F1E1D" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
          <g transform="translate(0, -28)">
            <g data-part="hamster-wheel-rotor">
              <circle cx="0" cy="0" r="21" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.75" />
              <circle cx="0" cy="0" r="16.5" fill="none" stroke="#E9DAC6" stroke-width="1.5" />
              <line x1="-16.5" y1="0" x2="16.5" y2="0" stroke="#1F1E1D" stroke-width="1.3" />
              <line x1="0" y1="-16.5" x2="0" y2="16.5" stroke="#1F1E1D" stroke-width="1.3" />
              <line x1="-11.6" y1="-11.6" x2="11.6" y2="11.6" stroke="#E6DEC8" stroke-width="1.15" />
              <line x1="-11.6" y1="11.6" x2="11.6" y2="-11.6" stroke="#E6DEC8" stroke-width="1.15" />
            </g>
            <circle cx="0" cy="0" r="3" fill="#D97736" stroke="#1F1E1D" stroke-width="1.4" />
          </g>
        `;

      /* ================= [신규 가구·조명 8종] ================= */
      case "cloud_wall_lamp": {
        const glowOpacity = isLampLit ? "1" : "0";
        const bodyFill = isLampLit ? "#FFF6C8" : "#FEF9F1";
        return `
          <circle class="lamp-dark-aura" cx="0" cy="-2" r="68" fill="url(#lampDarkAuraGrad)" style="opacity:0; pointer-events:none; transition:opacity 0.45s ease;" />
          <g data-part="light-glow-cloud_wall_lamp" class="lamp-light-effect" style="opacity:${glowOpacity}; pointer-events:none;">
            <ellipse cx="0" cy="-2" rx="46" ry="34" fill="url(#lampNaturalGlowGrad)" />
            <ellipse cx="0" cy="-2" rx="22" ry="16" fill="url(#lampCoreGlowGrad)" />
          </g>
          <path data-part="light-body-cloud_wall_lamp" class="lamp-shade-path" d="M-16 9 L15 9 C21 9, 24 3, 19 -1 C20 -8, 12 -12, 7 -8 C4 -15, -7 -15, -10 -7 C-17 -8, -22 -2, -19 4 C-22 6, -20 9, -16 9 Z" fill="${bodyFill}" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <path d="M-6 1 Q-4 3 -2 1" fill="none" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round" />
          <path d="M3 1 Q5 3 7 1" fill="none" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round" />
          <ellipse cx="-8" cy="2.5" rx="1.8" ry="1" fill="#F2B8A2" opacity="0.8" />
          <ellipse cx="9" cy="2.5" rx="1.8" ry="1" fill="#F2B8A2" opacity="0.8" />
        `;
      }

      case "crescent_mood_lamp": {
        const glowOpacity = isLampLit ? "1" : "0";
        const bodyFill = isLampLit ? "#FFE88E" : "#FEF9F1";
        return `
          <circle class="lamp-dark-aura" cx="0" cy="-17" r="62" fill="url(#lampDarkAuraGrad)" style="opacity:0; pointer-events:none; transition:opacity 0.45s ease;" />
          <g data-part="light-glow-crescent_mood_lamp" class="lamp-light-effect" style="opacity:${glowOpacity}; pointer-events:none;">
            <circle cx="0" cy="-17" r="38" fill="url(#lampNaturalGlowGrad)" />
            <circle cx="0" cy="-17" r="18" fill="url(#lampCoreGlowGrad)" />
          </g>
          <rect x="-11" y="-4" width="22" height="4" rx="1.8" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.6" />
          <path data-part="light-body-crescent_mood_lamp" class="lamp-shade-path" d="M2 -29 C-11 -29, -15 -11, 2 -5 C-5 -10, -4 -23, 2 -29 Z" fill="${bodyFill}" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <circle cx="6" cy="-18" r="1.7" fill="#F4C065" />
        `;
      }

      case "mushroom_stand_lamp": {
        const glowOpacity = isLampLit ? "1" : "0";
        const bodyFill = isLampLit ? "#FFF2B8" : "#FEF9F1";
        return `
          <circle class="lamp-dark-aura" cx="0" cy="-16" r="62" fill="url(#lampDarkAuraGrad)" style="opacity:0; pointer-events:none; transition:opacity 0.45s ease;" />
          <g data-part="light-glow-mushroom_stand_lamp" class="lamp-light-effect" style="opacity:${glowOpacity}; pointer-events:none;">
            <ellipse cx="0" cy="-16" rx="40" ry="34" fill="url(#lampNaturalGlowGrad)" />
            <ellipse cx="0" cy="-16" rx="19" ry="15" fill="url(#lampCoreGlowGrad)" />
          </g>
          <path d="M-7 0 L-5 -14 L5 -14 L7 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
          <path data-part="light-body-mushroom_stand_lamp" class="lamp-shade-path" d="M-16 -14 C-16 -27, 16 -27, 16 -14 Z" fill="${bodyFill}" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <line x1="11.5" y1="-14" x2="11.5" y2="-7.5" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" />
          <circle cx="11.5" cy="-6.2" r="1.45" fill="#D97736" />
        `;
      }

      case "starlight_garland": {
        // 빈티지 캠핑 랜턴 (호롱등 — 기존 id starlight_garland 호환)
        const glowOpacity = isLampLit ? "1" : "0";
        const glassFill = isLampLit ? "#FFF6C6" : "#FEF9F1";
        const flameDisplay = isLampLit ? "block" : "none";
        return `
          <circle class="lamp-dark-aura" cx="0" cy="-16" r="64" fill="url(#lampDarkAuraGrad)" style="opacity:0; pointer-events:none; transition:opacity 0.45s ease;" />
          <g data-part="light-glow-starlight_garland" class="lamp-light-effect" style="opacity:${glowOpacity}; pointer-events:none;">
            <circle cx="0" cy="-17" r="38" fill="url(#lampNaturalGlowGrad)" />
            <circle cx="0" cy="-17" r="18" fill="url(#lampCoreGlowGrad)" />
          </g>
          <path d="M-9 -34 C-9 -43, 9 -43, 9 -34" fill="none" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
          <circle cx="0" cy="-35.2" r="2.1" fill="#D49A5A" stroke="#1F1E1D" stroke-width="1.35" />
          <path d="M-12 -28 C-10 -34, 10 -34, 12 -28 Z" fill="#D8A774" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <rect data-part="light-body-starlight_garland" class="lamp-shade-path" x="-10" y="-28" width="20" height="20" rx="3" fill="${glassFill}" stroke="#1F1E1D" stroke-width="1.6" />
          <line x1="-10" y1="-28" x2="-10" y2="-8" stroke="#1F1E1D" stroke-width="1.45" />
          <line x1="10" y1="-28" x2="10" y2="-8" stroke="#1F1E1D" stroke-width="1.45" />
          <line x1="0" y1="-12" x2="0" y2="-8" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
          <g data-part="lantern-flame-starlight_garland" style="display:${flameDisplay};">
            <path d="M0 -22.5 C3.5 -18.5, 4 -13.5, 0 -12.5 C-4 -13.5, -3.5 -18.5, 0 -22.5 Z" fill="#F4A84B" stroke="#1F1E1D" stroke-width="1.2" stroke-linejoin="round" />
            <path d="M0 -19.5 C1.6 -17.2, 1.8 -14.5, 0 -14 C-1.8 -14.5, -1.6 -17.2, 0 -19.5 Z" fill="#FFF3B8" />
          </g>
          <path d="M-13 -8 L13 -8 L11 0 L-11 0 Z" fill="#C9925D" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
        `;
      }

      case "cozy_single_sofa":
        // 동물 크기 대비 넉넉한 비율로 키운 포근 1인용 패브릭 소파
        return `
          <line x1="-23" y1="-7" x2="-26" y2="0" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round" />
          <line x1="23" y1="-7" x2="26" y2="0" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round" />
          <rect x="-26" y="-46" width="52" height="31" rx="11" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.75" />
          <rect x="-32" y="-29" width="11" height="22" rx="5.5" fill="#EAE0D0" stroke="#1F1E1D" stroke-width="1.65" />
          <rect x="21" y="-29" width="11" height="22" rx="5.5" fill="#EAE0D0" stroke="#1F1E1D" stroke-width="1.65" />
          <rect x="-21" y="-19" width="42" height="12" rx="5" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" />
          <rect x="-12" y="-33" width="14" height="14" rx="3.5" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.5" transform="rotate(-10 -5 -26)" />
        `;

      case "wooden_tea_table":
        // 원목 소품 데스크 (기존 id wooden_tea_table 호환): 얇고 가벼운 가로형 원목 콘솔 + 상판 자석 스냅 하이라이트
        return `
          <line x1="-32" y1="-21" x2="-30" y2="-3" stroke="#1F1E1D" stroke-width="1.55" stroke-linecap="round" />
          <line x1="32" y1="-21" x2="30" y2="-3" stroke="#1F1E1D" stroke-width="1.55" stroke-linecap="round" />
          <line x1="-36" y1="-9" x2="36" y2="-9" stroke="#CBB597" stroke-width="1.4" stroke-linecap="round" />
          <line x1="-38" y1="-21" x2="-40" y2="0.5" stroke="#1F1E1D" stroke-width="1.85" stroke-linecap="round" />
          <line x1="38" y1="-21" x2="40" y2="0.5" stroke="#1F1E1D" stroke-width="1.85" stroke-linecap="round" />
          <rect x="-46" y="-26" width="92" height="5.2" rx="2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.65" />
          <line x1="-30" y1="-23.4" x2="30" y2="-23.4" stroke="#C9B394" stroke-width="1.1" stroke-linecap="round" />
          <line data-part="desk-snap-highlight" x1="-45" y1="-26.5" x2="45" y2="-26.5" stroke="#D97736" stroke-width="2.2" stroke-dasharray="4 3" stroke-linecap="round" opacity="0" style="pointer-events:none; transition:opacity 0.14s ease;" />
        `;

      case "mini_fireplace": {
        // 콘솔형 미니 벽난로 (굴뚝 없음 · 밝은 크림 본체 #FEF9F1 + 따뜻한 원목 상판/받침 #E9DAC6 · 아치형 화구 + 교차 장작 + 일렁이는 불꽃)
        const glowOpacity = isLampLit ? "1" : "0";
        const flameDisplay = isLampLit ? "block" : "none";
        const backFill = isLampLit ? "#5C3B24" : "#4A3A30";
        return `
          <ellipse class="lamp-dark-aura" cx="0" cy="6" rx="46" ry="22" fill="url(#lampDarkAuraGrad)" style="opacity:0; pointer-events:none; transition:opacity 0.45s ease;" />
          <g data-part="light-glow-mini_fireplace" class="lamp-light-effect" style="opacity:${glowOpacity}; pointer-events:none;">
            <ellipse cx="0" cy="-6" rx="28" ry="15" fill="url(#fireplaceSoftWarmGrad)" opacity="0.85" />
            <ellipse cx="0" cy="-12" rx="14" ry="11" fill="url(#fireplaceSoftWarmGrad)" opacity="0.95" />
          </g>
          <!-- 밝은 크림 콘솔 본체 (밤 모드 소등 시에도 형태 선명 유지) -->
          <rect x="-25" y="-34" width="50" height="34" rx="2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <!-- 좌·우 기둥 미니멀 몰딩 장식선 -->
          <rect x="-21.5" y="-29" width="5.5" height="21" rx="1" fill="none" stroke="#D5C5AE" stroke-width="1.1" />
          <rect x="16" y="-29" width="5.5" height="21" rx="1" fill="none" stroke="#D5C5AE" stroke-width="1.1" />
          <!-- 따뜻한 원목 상판 선반 & 하단 받침 -->
          <rect x="-28" y="-39" width="56" height="5.5" rx="2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <line x1="-20" y1="-36.2" x2="20" y2="-36.2" stroke="#C9B394" stroke-width="1.05" stroke-linecap="round" />
          <rect x="-27.5" y="-3.2" width="55" height="3.2" rx="1.4" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
          <!-- 중앙 둥근 아치형 화구 -->
          <path data-part="fireplace-back-mini_fireplace" d="M-12.5 -3.2 L-12.5 -16.5 A12.5 12.5 0 0 1 12.5 -16.5 L12.5 -3.2 Z" fill="${backFill}" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
          <!-- 화구 내부 따뜻한 오렌지·앰버 잔광 (ON일 때 장작불이 가장 밝은 초점으로 빛나도록 보강) -->
          <ellipse data-part="fireplace-hearth-glow" cx="0" cy="-12" rx="11.2" ry="9.8" fill="#FF9632" opacity="${isLampLit ? "0.38" : "0"}" style="pointer-events:none;" />
          <!-- 교차된 작은 장작 2개 (ON/OFF 공통 표시) -->
          <line x1="-8" y1="-5.2" x2="7.5" y2="-9.6" stroke="#1F1E1D" stroke-width="4.4" stroke-linecap="round" />
          <line x1="-8" y1="-5.2" x2="7.5" y2="-9.6" stroke="#A6744C" stroke-width="2.4" stroke-linecap="round" />
          <line x1="-7.5" y1="-9.6" x2="8" y2="-5.2" stroke="#1F1E1D" stroke-width="4.4" stroke-linecap="round" />
          <line x1="-7.5" y1="-9.6" x2="8" y2="-5.2" stroke="#8C5E3C" stroke-width="2.4" stroke-linecap="round" />
          <!-- 일렁이는 주황·노랑 불꽃 (ON 상태에서만 표시 · 60fps 경량 Math.sin 모션) -->
          <g data-part="fireplace-flame-mini_fireplace" style="display:${flameDisplay}; pointer-events:none;">
            <path d="M-5.2 -9.5 C-7.2 -13.5, -5.8 -17.5, -3.2 -19.2 C-3.6 -16.2, -1.5 -15.5, -1.8 -11.5 Z" fill="#FF7B29" stroke="#1F1E1D" stroke-width="0.95" stroke-linejoin="round" />
            <path d="M5.2 -9.5 C7.2 -13.2, 5.8 -17.0, 3.3 -18.6 C3.6 -15.8, 1.5 -15.2, 1.8 -11.5 Z" fill="#FF9436" stroke="#1F1E1D" stroke-width="0.95" stroke-linejoin="round" />
            <path d="M0 -24.2 C-4.8 -19.2, -5.5 -13.0, 0 -9.8 C5.5 -13.0, 4.8 -19.2, 0 -24.2 Z" fill="#FF8C32" stroke="#1F1E1D" stroke-width="1.15" stroke-linejoin="round" />
            <path d="M0 -19.6 C-2.4 -16.4, -2.7 -12.6, 0 -10.6 C2.7 -12.6, 2.4 -16.4, 0 -19.6 Z" fill="#FFD86B" />
          </g>
        `;
      }

      case "rattan_basket":
        // 포근한 펫 코트 (쿠션 얹은 도그 코트 — 기존 id rattan_basket 호환)
        // 바닥에서 짧은 프레임 다리로 떠 있고, 한쪽에 미니 쿠션이 얹혀 있으며 앞쪽 턱을 낮게 그려 동물이 올라가 누웠을 때 가리지 않음
        return `
          <line x1="-22" y1="-11" x2="-22" y2="-2" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round" />
          <line x1="22" y1="-11" x2="22" y2="-2" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round" />
          <path d="M-28 -8 L-22 -18 L22 -18 L28 -8 Z" fill="#EFE5D6" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <path d="M-21 -15 L21 -15" stroke="#D5C5AE" stroke-width="1.1" stroke-dasharray="3 2.5" stroke-linecap="round" />
          <path d="M8 -15 C9 -21, 18 -22, 22 -17 C24 -14, 22 -10, 15 -10 C10 -10, 7 -12, 8 -15 Z" fill="#F8EDE0" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round" />
          <path d="M12 -15.5 Q15.5 -14 18.5 -15.5" fill="none" stroke="#C8B69E" stroke-width="1.05" stroke-linecap="round" />
          <rect x="-29" y="-9.5" width="58" height="3.2" rx="1.6" fill="#D8C3A5" stroke="#1F1E1D" stroke-width="1.6" />
          <line x1="-25" y1="-6.3" x2="-26" y2="1" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round" />
          <line x1="25" y1="-6.3" x2="26" y2="1" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round" />
        `;

      /* ================= [신규 식물·데코 8종] ================= */
      case "mini_cactus_pot":
        return `
          <path d="M-9 -14 L9 -14 L6.5 0 L-6.5 0 Z" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
          <rect x="-10.5" y="-17.5" width="21" height="3.5" rx="1.2" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.6" />
          <ellipse cx="0" cy="-26" rx="7.5" ry="10.5" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.65" />
          <circle cx="6.5" cy="-28.5" r="3.4" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.55" />
          <circle cx="0" cy="-37" r="2.8" fill="#E99A7E" stroke="#1F1E1D" stroke-width="1.45" />
          <line x1="-2.5" y1="-28" x2="-3.5" y2="-29" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
          <line x1="2.5" y1="-23" x2="3.5" y2="-24" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
        `;

      case "tulip_glass_vase":
        // 행잉 아이비 화분 (기존 id tulip_glass_vase 호환)
        return `
          <circle cx="0" cy="-24" r="2.2" fill="#1F1E1D" />
          <line x1="0" y1="-22" x2="-9" y2="-8" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
          <line x1="0" y1="-22" x2="9" y2="-8" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
          <path d="M-11 -8 L11 -8 L8 5 C7 7, -7 7, -8 5 Z" fill="#E6C9B0" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <path d="M-8 -7 C-14 2, -16 14, -12 24" fill="none" stroke="#4D6B3B" stroke-width="1.4" stroke-linecap="round" />
          <path d="M0 -6 C-2 5, 2 16, 0 26" fill="none" stroke="#4D6B3B" stroke-width="1.4" stroke-linecap="round" />
          <path d="M8 -7 C14 3, 15 13, 11 22" fill="none" stroke="#4D6B3B" stroke-width="1.4" stroke-linecap="round" />
          <ellipse cx="-14" cy="4" rx="4.4" ry="2.5" transform="rotate(-24 -14 4)" fill="#C3DCA9" stroke="#1F1E1D" stroke-width="1.2" />
          <ellipse cx="-12" cy="15" rx="4.1" ry="2.3" transform="rotate(20 -12 15)" fill="#D3E8BC" stroke="#1F1E1D" stroke-width="1.2" />
          <ellipse cx="2" cy="11" rx="4.3" ry="2.4" transform="rotate(-18 2 11)" fill="#C3DCA9" stroke="#1F1E1D" stroke-width="1.2" />
          <ellipse cx="-1" cy="21" rx="3.9" ry="2.2" transform="rotate(18 -1 21)" fill="#D3E8BC" stroke="#1F1E1D" stroke-width="1.2" />
          <ellipse cx="14" cy="5" rx="4.3" ry="2.4" transform="rotate(26 14 5)" fill="#D3E8BC" stroke="#1F1E1D" stroke-width="1.2" />
          <ellipse cx="11" cy="16" rx="3.9" ry="2.2" transform="rotate(-20 11 16)" fill="#C3DCA9" stroke="#1F1E1D" stroke-width="1.2" />
        `;

      case "croquis_frame":
        return `
          <path d="M-7 -15 L0 -21 L7 -15" fill="none" stroke="#1F1E1D" stroke-width="1.3" />
          <circle cx="0" cy="-21" r="1.4" fill="#1F1E1D" />
          <rect x="-18" y="-15" width="36" height="28" rx="2.5" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.65" />
          <rect x="-14" y="-11" width="28" height="20" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.35" />
          <circle cx="6" cy="-4" r="3.4" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.3" />
          <path d="M-14 7 Q-6 -2 2 5 T14 4 L14 9 L-14 9 Z" fill="#DFECC6" stroke="#1F1E1D" stroke-width="1.3" stroke-linejoin="round" />
        `;

      case "aroma_candle": {
        const glowOpacity = isLampLit ? "1" : "0";
        const flameDisplay = isLampLit ? "block" : "none";
        return `
          <circle class="lamp-dark-aura" cx="0" cy="-22" r="48" fill="url(#lampDarkAuraGrad)" style="opacity:0; pointer-events:none; transition:opacity 0.45s ease;" />
          <g data-part="light-glow-aroma_candle" class="lamp-light-effect" style="opacity:${glowOpacity}; pointer-events:none;">
            <circle cx="0" cy="-23" r="28" fill="url(#lampNaturalGlowGrad)" />
            <circle cx="0" cy="-23" r="13" fill="url(#lampCoreGlowGrad)" />
          </g>
          <rect x="-10" y="-2.5" width="20" height="2.5" rx="1" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.5" />
          <rect x="-8" y="-18" width="16" height="15.5" rx="2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" />
          <rect x="-5" y="-12.5" width="10" height="5.5" rx="1" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.2" />
          <line x1="0" y1="-18" x2="0" y2="-20.5" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
          <path data-part="candle-flame-aroma_candle" d="M0 -28 C-3.2 -24, -2.5 -20.5, 0 -20.5 C2.5 -20.5, 3.2 -24, 0 -28 Z" fill="#FFB347" stroke="#1F1E1D" stroke-width="1.3" stroke-linejoin="round" style="display:${flameDisplay};" />
        `;
      }

      case "cozy_dreamcatcher":
        return `
          <line x1="0" y1="-22" x2="0" y2="-15" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
          <circle cx="0" cy="-4" r="11" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" />
          <polygon points="0,-12 7,-4 0,4 -7,-4" fill="none" stroke="#1F1E1D" stroke-width="1.15" />
          <circle cx="0" cy="-4" r="2.1" fill="#D97736" />
          <path d="M-6 6 L-6 13 C-9 17, -9 22, -6 25 C-3 22, -3 17, -6 13 Z" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.35" />
          <path d="M0 7 L0 15 C-3.2 20, -3.2 25, 0 28 C3.2 25, 3.2 20, 0 15 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.35" />
          <path d="M6 6 L6 13 C3 17, 3 22, 6 25 C9 22, 9 17, 6 13 Z" fill="#DFECC6" stroke="#1F1E1D" stroke-width="1.35" />
        `;

      case "mini_desk_calendar": {
        const todayNum = new Date().getDate();
        return `
          <polygon points="-13,0 13,0 16,-4 -10,-4" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
          <rect x="-13" y="-23" width="26" height="23" rx="2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" />
          <path d="M-13 -17 L13 -17" stroke="#1F1E1D" stroke-width="1.45" />
          <line x1="-7" y1="-25.5" x2="-7" y2="-20.5" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
          <line x1="0" y1="-25.5" x2="0" y2="-20.5" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
          <line x1="7" y1="-25.5" x2="7" y2="-20.5" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
          <text data-part="calendar-day-text" x="0" y="-5" text-anchor="middle" fill="#D97736" font-size="10.5" font-weight="800" font-family="sans-serif">${todayNum}</text>
        `;
      }

      case "glass_terrarium": {
        // 작은 숲 테라리움 (자체 미니멀 블랙 다리 + 94x50 와이드 비바리움 · 살구/민트아쿠아 도마뱀 2마리·선명한 체리레드 무당벌레 2마리·노랑나비 1마리 + 풀와이드 천장 LED)
        const glowOpacity = isLampLit ? "1" : "0";
        const backBg = isLampLit ? "#F1F9F5" : "#E4EDE8";
        const ledWashOpacity = isLampLit ? "0.78" : "0";
        const ledStripFill = isLampLit ? "#FFF7C9" : "#F2F4EE";
        const ledStripStroke = isLampLit ? "none" : "#463E38";
        return `
          <!-- 밤 모드 점등 시 유리 테두리 바로 바깥에만 얇게 감도는 가로형 국소 잔광 -->
          <ellipse class="lamp-dark-aura" cx="0" cy="-39" rx="54" ry="31" fill="url(#lampDarkAuraGrad)" style="opacity:${glowOpacity}; pointer-events:none;" />
          <g data-part="light-glow-glass_terrarium" class="lamp-light-effect" style="opacity:${glowOpacity}; pointer-events:none;">
            <ellipse cx="0" cy="-39" rx="48" ry="28" fill="url(#lampNaturalGlowGrad)" opacity="0.16" />
          </g>
          <!-- 유리 수조 하단 양쪽 끝에 직접 결합된 가늘고 깔끔한 자체 블랙 프레임 다리 (기존 길이·스타일 유지) -->
          <line x1="-36.5" y1="-14" x2="-38.5" y2="-2.2" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
          <line x1="36.5" y1="-14" x2="38.5" y2="-2.2" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
          <line x1="-42.2" y1="-14" x2="-45.2" y2="0" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round" />
          <line x1="42.2" y1="-14" x2="45.2" y2="0" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round" />
          <!-- 유리 수조 내부 (모든 지층·식물·생물·빛 효과를 유리 영역에 clip 처리해 경계 이탈 원천 차단) -->
          <g clip-path="url(#terrarium-tank-clip)">
            <!-- 수조 배경 & 좌우 끝까지 바닥으로 고르게 내려오는 풀와이드 직선/완만 사다리꼴 천장 LED 하향광 -->
            <rect data-part="terrarium-back-bg" x="-47" y="-64" width="94" height="50" fill="${backBg}" />
            <path data-part="terrarium-led-wash" d="M-43.5 -59.2 L43.5 -59.2 L45.6 -15.4 L-45.6 -15.4 Z" fill="url(#terrariumLedConeGrad)" opacity="${ledWashOpacity}" />
            <!-- 1) 바닥 자갈 & 갈색 흙 지층 -->
            <rect x="-47" y="-17.8" width="94" height="3.8" fill="#CFC3B2" />
            <circle cx="-38" cy="-16.0" r="1.2" fill="#B5A692" />
            <circle cx="-25" cy="-15.7" r="1.1" fill="#DED4C6" />
            <circle cx="-12" cy="-16.1" r="1.3" fill="#B5A692" />
            <circle cx="2" cy="-15.8" r="1.15" fill="#DED4C6" />
            <circle cx="15" cy="-16.0" r="1.2" fill="#B5A692" />
            <circle cx="28" cy="-15.7" r="1.1" fill="#DED4C6" />
            <circle cx="39" cy="-16.1" r="1.2" fill="#B5A692" />
            <path d="M-47 -17.6 L47 -17.6 L47 -21.8 Q0 -23.4 -47 -21.5 Z" fill="#9E7C5E" stroke="#1F1E1D" stroke-width="1.0" />
            <!-- 2) 넓고 완만한 2단 연두·초록 이끼 언덕 (체리레드 무당벌레가 선명하게 돋보이는 밝은 초록 바탕) -->
            <path d="M-47 -21.2 Q-28 -31.8 -8 -26.8 Q14 -32.6 47 -21.4 L47 -17.6 L-47 -17.6 Z" fill="#92B57D" stroke="#1F1E1D" stroke-width="1.1" stroke-linejoin="round" />
            <path d="M-47 -20.5 Q-27 -28.4 -7 -24.4 Q16 -29.2 47 -20.6 L47 -17.6 L-47 -17.6 Z" fill="#C1D9A5" stroke="#1F1E1D" stroke-width="1.0" stroke-linejoin="round" />
            <!-- 뒤쪽 풍성한 관엽 식물 & 고사리 잎 (높아진 수조에 맞춰 상·하단 레이어 분리, 상단 나비 비행 여백 확보) -->
            <g data-part="terrarium-plants">
              <!-- 좌측 키 큰 고사리·둥근 잎 관엽 -->
              <path d="M-38.5 -24.2 C-41.2 -34.8, -42.5 -43.5, -39.2 -52.2" fill="none" stroke="#4F6744" stroke-width="0.9" stroke-linecap="round" />
              <ellipse cx="-42.2" cy="-39.2" rx="3.5" ry="1.5" transform="rotate(-26 -42.2 -39.2)" fill="#89AF77" stroke="#3E5236" stroke-width="0.8" />
              <ellipse cx="-37.2" cy="-42.6" rx="3.3" ry="1.5" transform="rotate(24 -37.2 -42.6)" fill="#A9C794" stroke="#3E5236" stroke-width="0.8" />
              <ellipse cx="-41.0" cy="-47.6" rx="3.1" ry="1.45" transform="rotate(-18 -41.0 -47.6)" fill="#95BC82" stroke="#3E5236" stroke-width="0.8" />
              <ellipse cx="-38.8" cy="-51.4" rx="2.8" ry="1.35" transform="rotate(10 -38.8 -51.4)" fill="#BFD6A8" stroke="#3E5236" stroke-width="0.8" />
              <path d="M-32.5 -25.8 C-32.4 -34.2, -30.0 -41.2, -27.4 -47.4" fill="none" stroke="#4F6744" stroke-width="0.85" stroke-linecap="round" />
              <ellipse cx="-27.8" cy="-47.6" rx="3.6" ry="2.15" transform="rotate(-18 -27.8 -47.6)" fill="#95BC82" stroke="#3E5236" stroke-width="0.8" />
              <ellipse cx="-32.5" cy="-37.2" rx="3.2" ry="1.75" transform="rotate(-28 -32.5 -37.2)" fill="#7FA46D" stroke="#3E5236" stroke-width="0.8" />
              <path d="M-26.0 -26.8 C-25.0 -32.6, -23.0 -36.8, -21.2 -40.2" fill="none" stroke="#4F6744" stroke-width="0.8" stroke-linecap="round" />
              <ellipse cx="-21.2" cy="-40.5" rx="3.0" ry="1.8" transform="rotate(14 -21.2 -40.5)" fill="#A9C794" stroke="#3E5236" stroke-width="0.75" />
              <!-- 중앙 배경 낮은 잎사귀 (상단 나비 비행 여백 확보) -->
              <path d="M-9.5 -26.2 C-10.2 -31.8, -8.8 -36.0, -7.0 -39.2" fill="none" stroke="#4F6744" stroke-width="0.8" stroke-linecap="round" />
              <ellipse cx="-7.2" cy="-39.4" rx="2.8" ry="1.55" transform="rotate(-14 -7.2 -39.4)" fill="#95BC82" stroke="#3E5236" stroke-width="0.75" />
              <path d="M13.5 -27.6 C14.5 -32.8, 16.2 -36.4, 17.8 -39.5" fill="none" stroke="#4F6744" stroke-width="0.8" stroke-linecap="round" />
              <ellipse cx="18.0" cy="-39.6" rx="2.9" ry="1.6" transform="rotate(18 18.0 -39.6)" fill="#89AF77" stroke="#3E5236" stroke-width="0.75" />
              <!-- 우측 키 큰 관엽·고사리 -->
              <path d="M37.8 -24.4 C40.5 -34.5, 42.0 -43.2, 39.0 -52.0" fill="none" stroke="#4F6744" stroke-width="0.9" stroke-linecap="round" />
              <ellipse cx="36.4" cy="-39.0" rx="3.5" ry="1.5" transform="rotate(-24 36.4 -39.0)" fill="#A9C794" stroke="#3E5236" stroke-width="0.8" />
              <ellipse cx="41.6" cy="-42.4" rx="3.3" ry="1.5" transform="rotate(26 41.6 -42.4)" fill="#89AF77" stroke="#3E5236" stroke-width="0.8" />
              <ellipse cx="38.2" cy="-47.4" rx="3.0" ry="1.4" transform="rotate(-14 38.2 -47.4)" fill="#95BC82" stroke="#3E5236" stroke-width="0.8" />
              <ellipse cx="39.8" cy="-51.2" rx="2.8" ry="1.35" transform="rotate(12 39.8 -51.2)" fill="#BFD6A8" stroke="#3E5236" stroke-width="0.8" />
              <path d="M31.8 -25.6 C31.2 -33.4, 29.2 -39.8, 27.0 -45.8" fill="none" stroke="#4F6744" stroke-width="0.85" stroke-linecap="round" />
              <ellipse cx="27.0" cy="-46.0" rx="3.4" ry="2.0" transform="rotate(18 27.0 -46.0)" fill="#BFD6A8" stroke="#3E5236" stroke-width="0.8" />
              <ellipse cx="32.0" cy="-36.2" rx="3.1" ry="1.7" transform="rotate(26 32.0 -36.2)" fill="#7FA46D" stroke="#3E5236" stroke-width="0.8" />
              <path d="M24.6 -26.4 C23.8 -31.8, 22.2 -35.6, 20.6 -38.8" fill="none" stroke="#4F6744" stroke-width="0.8" stroke-linecap="round" />
              <ellipse cx="20.6" cy="-39.0" rx="2.9" ry="1.7" transform="rotate(-14 20.6 -39.0)" fill="#95BC82" stroke="#3E5236" stroke-width="0.75" />
            </g>
            <!-- 3) 넓고 높아진 수조를 채우는 바위·각도를 높인 메인 유목·보조 낮은 가지 & 미니 버섯 -->
            <ellipse cx="-28.0" cy="-23.2" rx="6.6" ry="3.5" fill="#CFC4B4" stroke="#1F1E1D" stroke-width="1.15" />
            <ellipse cx="-2.5" cy="-21.6" rx="4.2" ry="2.2" fill="#DDD2C3" stroke="#1F1E1D" stroke-width="0.95" />
            <ellipse cx="25.5" cy="-22.6" rx="5.6" ry="2.9" fill="#DDD2C3" stroke="#1F1E1D" stroke-width="1.05" />
            <!-- 뒤쪽 레이어: 우측 하단→좌측 잎사귀 앞쪽까지 약 13.5% 더 길게 연장해 비대칭 자연미를 살린 가느다란 보조 나뭇가지 -->
            <path d="M36.5 -21.5 C13.5 -28.2, -11.0 -35.8, -33.6 -43.2 C-34.9 -43.6, -35.6 -42.1, -34.2 -41.5 C-11.6 -34.2, 12.8 -26.6, 35.8 -19.8 Z" fill="#A3805E" stroke="#1F1E1D" stroke-width="1.08" stroke-linejoin="round" />
            <!-- ①-2 작은 아기 도마뱀 (약 78% 크기 · 선명한 청량 하늘파랑 등 + 진파랑 점무늬 · 뒤쪽 연장 가지 전체를 따라 X자 원근 이동) -->
            <g data-part="terrarium-gecko-2" transform="translate(18, -28.2) rotate(17.2) scale(-0.78, 0.78)">
              <path d="M-4.5 -0.2 C-7.5 0.6, -10.2 -0.6, -11.4 -2.0" fill="none" stroke="#4FAEEB" stroke-width="2.4" stroke-linecap="round" />
              <path d="M-4.5 -0.2 C-7.5 0.6, -10.2 -0.6, -11.4 -2.0" fill="none" stroke="#1F1E1D" stroke-width="0.95" stroke-linecap="round" />
              <line x1="-2.8" y1="1.2" x2="-3.6" y2="2.9" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" />
              <line x1="2.2" y1="1.2" x2="3.0" y2="2.9" stroke="#1F1E1D" stroke-width="1.25" stroke-linecap="round" />
              <ellipse cx="0" cy="0" rx="5.2" ry="2.4" fill="#6EC1F8" stroke="#1F1E1D" stroke-width="1.1" />
              <ellipse cx="0.2" cy="1.25" rx="2.6" ry="0.62" fill="#F2F9FF" opacity="0.88" />
              <circle cx="-2.3" cy="-0.85" r="0.62" fill="#236FB8" />
              <circle cx="-0.1" cy="-1.15" r="0.65" fill="#236FB8" />
              <circle cx="1.9" cy="-0.8" r="0.56" fill="#236FB8" />
              <ellipse cx="5.2" cy="-0.6" rx="3.3" ry="2.5" fill="#6EC1F8" stroke="#1F1E1D" stroke-width="1.1" />
              <circle data-part="gecko2-eye" cx="6.2" cy="-1.2" r="1.08" fill="#1F1E1D" />
              <circle cx="6.5" cy="-1.5" r="0.36" fill="#FFFDF8" />
              <ellipse cx="5.4" cy="0.3" rx="0.9" ry="0.5" fill="#F49CB0" opacity="0.74" />
              <path data-part="gecko2-tongue" d="M8.4 -0.3 L10.6 -0.8 M10.6 -0.8 L11.4 -1.4 M10.6 -0.8 L11.4 -0.2" fill="none" stroke="#F08796" stroke-width="1.0" stroke-linecap="round" style="display:none;" />
            </g>
            <!-- 앞쪽 레이어: 메인 상단 대각선 유목 (좌하단→우상단 · 기존 각도 유지, 나비 휴식용 얇은 잔가지만 약 70% 높이로 연장) -->
            <path d="M-33.5 -21.8 C-19.0 -25.4, 2.0 -32.2, 21.8 -39.4 C23.5 -40.1, 24.6 -38.1, 22.8 -37.2 C3.8 -30.0, -16.2 -23.0, -31.8 -19.5 Z" fill="#B89572" stroke="#1F1E1D" stroke-width="1.25" stroke-linejoin="round" />
            <path d="M3.2 -32.8 C6.8 -38.6, 10.0 -44.2, 13.2 -49.2" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
            <path d="M-14.2 -26.4 C-16.6 -29.0, -18.6 -31.2, -20.4 -33.2" fill="none" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
            <!-- 아주 작은 미니 버섯 3개 (좌 1 + 우 2) -->
            <rect x="-37.2" y="-23.8" width="1.6" height="2.4" rx="0.7" fill="#FAF1E2" stroke="#1F1E1D" stroke-width="0.75" />
            <path d="M-38.8 -23.6 C-38.6 -26.2, -34.4 -26.2, -34.2 -23.6 Z" fill="#F0A58F" stroke="#1F1E1D" stroke-width="0.85" stroke-linejoin="round" />
            <rect x="30.6" y="-24.6" width="1.9" height="2.8" rx="0.8" fill="#FAF1E2" stroke="#1F1E1D" stroke-width="0.8" />
            <path d="M28.8 -24.4 C29.0 -27.6, 34.0 -27.6, 34.2 -24.4 Z" fill="#E8927C" stroke="#1F1E1D" stroke-width="0.9" stroke-linejoin="round" />
            <circle cx="31.2" cy="-25.8" r="0.55" fill="#FFFDF8" />
            <rect x="35.2" y="-23.6" width="1.5" height="2.2" rx="0.7" fill="#FAF1E2" stroke="#1F1E1D" stroke-width="0.75" />
            <path d="M33.8 -23.4 C34.0 -25.8, 37.8 -25.8, 38.0 -23.4 Z" fill="#F0A58F" stroke="#1F1E1D" stroke-width="0.85" stroke-linejoin="round" />
            <!-- ① 메인 아기 도마뱀 (살구·피치 오렌지 + 밝은 크림 배 + 테라코타 점무늬 · 앞쪽 메인 유목 선에 밀착) -->
            <g data-part="terrarium-gecko" transform="translate(-5, -31.6) rotate(-18.2)">
              <path d="M-4.5 -0.2 C-7.5 0.6, -10.2 -0.6, -11.4 -2.0" fill="none" stroke="#F4A968" stroke-width="2.4" stroke-linecap="round" />
              <path d="M-4.5 -0.2 C-7.5 0.6, -10.2 -0.6, -11.4 -2.0" fill="none" stroke="#1F1E1D" stroke-width="0.9" stroke-linecap="round" />
              <line x1="-2.8" y1="1.2" x2="-3.6" y2="2.9" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
              <line x1="2.2" y1="1.2" x2="3.0" y2="2.9" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round" />
              <ellipse cx="0" cy="0" rx="5.2" ry="2.4" fill="#F9B97E" stroke="#1F1E1D" stroke-width="1.05" />
              <ellipse cx="0.2" cy="0.75" rx="3.5" ry="1.05" fill="#FFF5E2" opacity="0.9" />
              <circle cx="-2.4" cy="-0.85" r="0.6" fill="#C97848" />
              <circle cx="-0.2" cy="-1.15" r="0.65" fill="#C97848" />
              <circle cx="1.9" cy="-0.8" r="0.55" fill="#C97848" />
              <ellipse cx="5.2" cy="-0.6" rx="3.3" ry="2.5" fill="#F9B97E" stroke="#1F1E1D" stroke-width="1.05" />
              <circle data-part="gecko-eye" cx="6.2" cy="-1.2" r="1.05" fill="#1F1E1D" />
              <circle cx="6.5" cy="-1.5" r="0.35" fill="#FFFDF8" />
              <ellipse cx="5.4" cy="0.3" rx="0.9" ry="0.5" fill="#F28A82" opacity="0.7" />
              <path data-part="gecko-tongue" d="M8.4 -0.3 L10.6 -0.8 M10.6 -0.8 L11.4 -1.4 M10.6 -0.8 L11.4 -0.2" fill="none" stroke="#F08796" stroke-width="0.95" stroke-linecap="round" style="display:none;" />
            </g>
            <!-- ② 시인성 강화 무당벌레 2마리 (체리/토마토 레드 등딱지 + 까만 반원 머리 + 검은 등 세로선 + 또렷한 점 4개 · 초록 이끼/잎 위 보색 대비 동선) -->
            <g data-part="terrarium-ladybug-1" transform="translate(-24, -29.2)">
              <!-- 까만 반원 머리 -->
              <path d="M2.1 -2.8 A1.75 1.75 0 0 1 2.1 0.1 Z" fill="#1A1817" />
              <!-- 체리/토마토 레드 등딱지 + 밝은 하이라이트 -->
              <ellipse cx="0" cy="-1.4" rx="3.05" ry="2.2" fill="#E8453C" stroke="#1A1817" stroke-width="0.95" />
              <ellipse cx="-0.7" cy="-2.25" rx="1.25" ry="0.52" fill="#FF857B" opacity="0.65" />
              <!-- 등 가운데 검은 세로선 & 또렷한 까만 점 4개 -->
              <line x1="-2.9" y1="-1.4" x2="2.8" y2="-1.4" stroke="#1A1817" stroke-width="0.7" stroke-linecap="round" />
              <circle cx="-1.25" cy="-2.2" r="0.52" fill="#1A1817" />
              <circle cx="0.75" cy="-2.3" r="0.5" fill="#1A1817" />
              <circle cx="-1.1" cy="-0.55" r="0.5" fill="#1A1817" />
              <circle cx="0.85" cy="-0.5" r="0.48" fill="#1A1817" />
            </g>
            <g data-part="terrarium-ladybug-2" transform="translate(23, -29.0) scale(-0.92, 0.92)">
              <path d="M2.1 -2.8 A1.75 1.75 0 0 1 2.1 0.1 Z" fill="#1A1817" />
              <ellipse cx="0" cy="-1.4" rx="3.05" ry="2.2" fill="#E8453C" stroke="#1A1817" stroke-width="0.95" />
              <ellipse cx="-0.7" cy="-2.25" rx="1.25" ry="0.52" fill="#FF857B" opacity="0.65" />
              <line x1="-2.9" y1="-1.4" x2="2.8" y2="-1.4" stroke="#1A1817" stroke-width="0.7" stroke-linecap="round" />
              <circle cx="-1.25" cy="-2.2" r="0.52" fill="#1A1817" />
              <circle cx="0.75" cy="-2.3" r="0.5" fill="#1A1817" />
              <circle cx="-1.1" cy="-0.55" r="0.5" fill="#1A1817" />
              <circle cx="0.85" cy="-0.5" r="0.48" fill="#1A1817" />
            </g>
            <!-- ③ 작은 노랑나비 1마리 유지 (넓어진 상단 여백 비행 + 휴식 시 높아진 잔가지 끝에 정확히 착지) -->
            <g data-part="terrarium-butterfly" transform="translate(13.2, -49.6)">
              <ellipse data-part="butterfly-wing-l" cx="-2.4" cy="-1.2" rx="2.6" ry="1.8" transform="rotate(-22 -2.4 -1.2)" fill="#FCE07E" stroke="#1F1E1D" stroke-width="0.85" />
              <ellipse data-part="butterfly-wing-r" cx="2.4" cy="-1.2" rx="2.6" ry="1.8" transform="rotate(22 2.4 -1.2)" fill="#FFF0B0" stroke="#1F1E1D" stroke-width="0.85" />
              <line x1="0" y1="-2.2" x2="0" y2="1.4" stroke="#3B332C" stroke-width="1.05" stroke-linecap="round" />
            </g>
            <!-- 천장 풀와이드 슬림 식물등 (LED 바) -->
            <rect x="-42.5" y="-62.4" width="85" height="2.6" rx="1.1" fill="#463E38" stroke="#1F1E1D" stroke-width="0.95" />
            <rect data-part="terrarium-led-strip" x="-40.5" y="-60.0" width="81" height="1.6" rx="0.7" fill="${ledStripFill}" stroke="${ledStripStroke}" stroke-width="0.55" />
          </g>
          <!-- 맨 앞 유리 수조 테두리(94x50 · 하단 슬림 블랙 프레임 라인 포함) & 은은한 사선 흰색 유리 반사광 -->
          <rect x="-47" y="-64" width="94" height="50" rx="3.2" fill="none" stroke="#1F1E1D" stroke-width="1.75" stroke-linejoin="round" />
          <line x1="-45.2" y1="-14" x2="45.2" y2="-14" stroke="#1F1E1D" stroke-width="2.1" stroke-linecap="round" />
          <line x1="-40" y1="-58.0" x2="-30.5" y2="-48.5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" opacity="0.62" />
          <line x1="-35.8" y1="-58.0" x2="-32.0" y2="-54.2" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" opacity="0.52" />
          <line x1="32" y1="-25.5" x2="40" y2="-17.5" stroke="#FFFFFF" stroke-width="1.35" stroke-linecap="round" opacity="0.42" />
        `;
      }

      case "tall_olive_tree":
        // 키 큰 올리브 나무 (따뜻한 크림/테라코타 화분 + 가는 원목 줄기 + 풍성한 올리브 그린 수관 · 창문을 과하게 가리지 않는 슬림 비율)
        return `
          <!-- 따뜻한 테라코타/크림 화분 -->
          <path d="M-12.5 -23 L12.5 -23 L9.2 0 L-9.2 0 Z" fill="#E6B89C" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
          <rect x="-14.2" y="-27" width="28.4" height="4.4" rx="1.4" fill="#F2CEB8" stroke="#1F1E1D" stroke-width="1.65" />
          <ellipse cx="0" cy="-27" rx="10.5" ry="1.8" fill="#8E7561" />
          <!-- 가늘고 자연스러운 나무 줄기 -->
          <path d="M0 -27 C-1.5 -41, 2.2 -54, 0 -66" fill="none" stroke="#1F1E1D" stroke-width="2.1" stroke-linecap="round" />
          <path d="M0.4 -48 C-5 -53, -8.5 -57, -11 -61" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
          <path d="M0.6 -52 C6 -56, 9 -60, 11.5 -64" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
          <!-- 위쪽 풍성한 올리브 그린 잎사귀 수관 (터치 시 Math.sin 산들바람 감쇠 진동) -->
          <g data-part="olive-canopy">
            <ellipse cx="-12.5" cy="-60" rx="7.8" ry="3.8" transform="rotate(-24 -12.5 -60)" fill="#A9BE94" stroke="#1F1E1D" stroke-width="1.35" />
            <ellipse cx="12.5" cy="-62" rx="7.8" ry="3.8" transform="rotate(22 12.5 -62)" fill="#B8CCA4" stroke="#1F1E1D" stroke-width="1.35" />
            <ellipse cx="-14" cy="-70" rx="7.2" ry="3.6" transform="rotate(-12 -14 -70)" fill="#B8CCA4" stroke="#1F1E1D" stroke-width="1.35" />
            <ellipse cx="13.5" cy="-71" rx="7.2" ry="3.6" transform="rotate(14 13.5 -71)" fill="#A9BE94" stroke="#1F1E1D" stroke-width="1.35" />
            <ellipse cx="-6.5" cy="-76" rx="7.6" ry="3.9" transform="rotate(-28 -6.5 -76)" fill="#9BB385" stroke="#1F1E1D" stroke-width="1.35" />
            <ellipse cx="6.8" cy="-77" rx="7.6" ry="3.9" transform="rotate(26 6.8 -77)" fill="#A9BE94" stroke="#1F1E1D" stroke-width="1.35" />
            <ellipse cx="0" cy="-67" rx="8.2" ry="4.2" fill="#C4D6B2" stroke="#1F1E1D" stroke-width="1.35" />
            <ellipse cx="0" cy="-82" rx="7.2" ry="3.9" fill="#9BB385" stroke="#1F1E1D" stroke-width="1.35" />
            <!-- 작은 올리브 열매 포인트 2개 -->
            <circle cx="-5.5" cy="-66" r="1.45" fill="#7D9169" stroke="#1F1E1D" stroke-width="0.85" />
            <circle cx="6.2" cy="-69" r="1.45" fill="#7D9169" stroke="#1F1E1D" stroke-width="0.85" />
          </g>
        `;

      default:
        return "";
    }
  }

  class LivingRoomScene {
    constructor(svgElement, speechBubbleEl) {
      this.svg = svgElement;
      this.bubbleEl = speechBubbleEl;
      PetFocus._liveScene = this;

      this.placedItems = new Set([]);
      this.focusMode = "idle"; // 'idle' | 'running' | 'paused'
      this.lampLit = appStorage ? appStorage.getLampLit() : true;

      // 1) 기본 강아지 5단계 상태 머신 (walk, idle, play, rest, react + 베이지 방석 낮잠 연동)
      this.dog = {
        x: 196,
        y: 296,
        baseY: 296,
        targetX: 235,
        targetY: 296,
        moveDir: 1, // +1: 오른쪽, -1: 왼쪽
        state: "idle", // 'walk' | 'idle' | 'play' | 'rest' | 'react'
        nextActionAfterWalk: null, // 'rest_on_cushion'
        playSubMode: "bow", // 'bow' (기지개) | 'patter' (배 깔고 앞발 꼼지락)
        stateTimer: 3.5,
        walkCycle: 0,
        reactTimer: 0,
        userHoldTimer: 0
      };

      // 2) 나머지 동물 9종의 통합 5단계 상태 머신
      this.animals = {
        window_cat: this.createAnimalState(298, WINDOW_SILL_Y, -1, 34),
        tuxedo_cat: this.createAnimalState(224, WINDOW_SILL_Y, -1, 34),
        hamster_friend: this.createAnimalState(105, WINDOW_SILL_Y - 1, 1, 52),
        cockatiel_bird: this.createAnimalState(158, WINDOW_MID_Y - 1.5, -1, 40),
        welsh_corgi: this.createAnimalState(135, 350, 1, 68),
        little_turtle: this.createAnimalState(245, 392, -1, 12),
        hedgehog_friend: this.createAnimalState(224, WINDOW_TOP_Y - 1.5, -1, 34),
        white_rabbit: this.createAnimalState(278, 345, -1, 48),
        lovebird_pair: this.createAnimalState(166, WINDOW_MID_Y - 1.2, 1, 38),
        lovebird_pair_mate: this.createAnimalState(184, WINDOW_MID_Y - 1.2, -1, 38),
        fennec_fox: this.createAnimalState(148, 342, 1, 36),
        goldfish_bowl: {
          x: 312,
          y: WINDOW_SILL_Y,
          state: "walk", // 'walk' (8자 유영) | 'play' (수면 뻐끔 물방울) | 'rest' (바닥 휴식)
          stateTimer: 5.0,
          swimPhase: 0,
          bubbleTimer: 0
        }
      };

      this.dragState = null;
      this.cotOccupantKey = null; // 포근한 펫 코트 1마리 전용 점유 상태
      this.ladderOccupantEntity = null; // 고정 원목 사다리 1마리 전용 점유 상태
      this.perchOccupants = new Map(); // 새 횃대/나뭇가지별 동적 자리 점유(최대 2마리)
      this.bowlOccupants = new Map(); // 원목 2단 식기대 인스턴스별 1마리 전용 점유
      this.bowlTapTimers = new Map(); // 원목 2단 식기대 터치 시 사료 통통·물결 일렁임 타이머
      this.tentOccupants = new Map(); // 티피 텐트 인스턴스별 1마리 전용 점유
      this.fishbowlOccupants = new Map(); // 금붕어 어항 인스턴스별 고양이 1마리 전용 장난 점유
      this.initializedAnimalPositions = new Set();
      this.extraAnimalStates = new Map();
      this.toyRollStates = new Map();
      this.ballBounce = 0;
      this.tennisBounceMap = new Map();
      this.carrotMatTapMap = new Map();
      this.featherSwayMap = new Map();
      this.tunnelTapMap = new Map();
      this.tunnelOccupants = new Map();
      this.wheelSpinTimer = 0;
      this.wheelSpinAngle = 0;
      this.terrariumTapMap = new Map();
      this.oliveSwayMap = new Map();
      this._lastClockSyncSec = -1;
      this._lastCalendarDay = new Date().getDate();
      this.bubbleTimeout = null;
      this.lastFrameTime = performance.now();
      this.rafId = null;

      this.buildStaticStructure();
      this.bindDragAndTapEvents();
      this.startLoop();

      requestAnimationFrame(() => {
        this.syncPositionsFromStorage();
      });
    }

    createAnimalState(x, y, initMoveDir, speed) {
      return {
        x,
        y,
        startX: x,
        startY: y,
        targetX: x,
        targetY: y,
        moveDir: initMoveDir, // +1: 오른쪽 이동/바라봄, -1: 왼쪽 이동/바라봄
        speed,
        state: "idle", // 'walk' | 'crouch_jump' | 'jump_arc' | 'fly' | 'wheel_run' | 'idle' | 'play' | 'rest' | 'react'
        nextActionAfterWalk: null, // 'wheel_run' | 'rest_on_cushion'
        nextActionAfterJump: null, // 'cat_tower_perch' | 'rest_on_cushion'
        playType: 0,
        stateTimer: 2.5 + Math.random() * 3.5,
        walkPhase: Math.random() * 6,
        pauseDuringWalk: 0,
        jumpProgress: 0,
        jumpDuration: 0.48,
        reactTimer: 0,
        userHoldTimer: 0
      };
    }

    /**
     * 이동 방향(moveDir: +1 오른쪽, -1 왼쪽)과 캐릭터 기본 도안 방향(NATURAL_FACING_DIR)을 곱해
     * 진행 방향을 정확히 바라보도록 SVG scaleX 값을 반환합니다.
     */
    getScaleXForDir(itemId, moveDir) {
      const natural = NATURAL_FACING_DIR[itemId] || 1;
      const dir = moveDir >= 0 ? 1 : -1;
      return natural * dir;
    }

    /**
     * 현재 Y 좌표가 3단 가로 창틀(y=54, 122, 190) 위에 있는지 확인하고 해당 창틀 객체를 반환합니다.
     */
    getCurrentWindowBar(x, y, itemId) {
      const bottomOffset = ITEM_BOTTOM_OFFSET[itemId] || 0;
      const footY = y + bottomOffset;
      for (const bar of WINDOW_HORIZONTAL_BARS) {
        if (x >= bar.minX - 6 && x <= bar.maxX + 6 && Math.abs(footY - bar.y) <= 7) {
          return bar;
        }
      }
      return null;
    }

    buildStaticStructure() {
      if (!this.svg) return;

      this.svg.setAttribute(
        "viewBox",
        `${VIEWBOX_MIN_X} ${VIEWBOX_MIN_Y} ${VIEWBOX_W} ${VIEWBOX_H}`
      );
      this.svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

      const FLOOR_MAT_IDS = new Set(["beige_cushion", "wooden_tea_table"]);
      const getHitboxRadius = (id) => {
        if (
          id === "hamster_friend" ||
          id === "lovebird_pair" ||
          id === "lovebird_pair_mate" ||
          id === "little_turtle" ||
          id === "tennis_ball" ||
          id === "yarn_ball" ||
          id === "ceramic_bowl" ||
          id === "aroma_candle" ||
          id === "mini_cactus_pot" ||
          id === "feather_tumbler_toy"
        ) {
          return 15;
        }
        if (
          id === "cozy_tent_house" ||
          id === "fabric_pet_tunnel" ||
          id === "carrot_nosework_mat" ||
          id === "beige_cushion" ||
          id === "cozy_armchair" ||
          id === "mini_cat_tower" ||
          id === "wooden_tea_table" ||
          id === "rattan_basket" ||
          id === "glass_terrarium"
        ) {
          return 23;
        }
        return 19;
      };
      const buildPropGroupHtml = (id) => {
        const primaryInstId =
        appStorage && typeof appStorage.getPrimaryInstanceId === "function"
          ? appStorage.getPrimaryInstanceId(id)
          : null;
      const isLit = appStorage ? appStorage.getLampLit(id, primaryInstId) : true;
        const lampAttr = LAMP_ITEM_IDS.has(id) ? ' data-is-lamp="true"' : "";
        const hitR = getHitboxRadius(id);
        return `
          <g id="prop-${id}" class="draggable-prop" data-item-id="${id}"${lampAttr} style="cursor:grab; display:none; touch-action:none; pointer-events:all;">
            <circle class="prop-touch-hitbox" cx="0" cy="-10" r="${hitR}" fill="rgba(0,0,0,0)" pointer-events="all" />
            <g class="prop-drag-visual">
              ${getItemLocalSVGMarkup(id, true, isLit)}
            </g>
          </g>
        `;
      };

      const shopLampsBackHtml = ALL_PROP_IDS.filter((id) => SHOP_LAMP_BACK_IDS.has(id))
        .map(buildPropGroupHtml)
        .join("");
      const floorMatsHtml = ALL_PROP_IDS.filter((id) => FLOOR_MAT_IDS.has(id))
        .map(buildPropGroupHtml)
        .join("");
      const furniturePropsHtml = ALL_PROP_IDS.filter(
        (id) =>
          !SHOP_LAMP_BACK_IDS.has(id) &&
          !FLOOR_YSORT_LAMP_IDS.has(id) &&
          !FLOOR_MAT_IDS.has(id) &&
          !ALL_LIVING_PETS.has(id) &&
          id !== "cozy_tent_house" &&
          id !== "fabric_pet_tunnel"
      )
        .map(buildPropGroupHtml)
        .join("");
      const livingPetsHtml = ALL_PROP_IDS.filter(
        (id) =>
          ALL_LIVING_PETS.has(id) ||
          id === "cozy_tent_house" ||
          id === "fabric_pet_tunnel" ||
          FLOOR_YSORT_LAMP_IDS.has(id)
      )
        .map(buildPropGroupHtml)
        .join("");

      this.svg.innerHTML = `
        <defs>
          ${getSharedLightingDefs()}
          <clipPath id="main_windowGlassClip">
            <rect x="122" y="${WINDOW_TOP_Y}" width="136" height="136" />
          </clipPath>
          <filter id="indoor-night-atop-filter" filterUnits="userSpaceOnUse" x="-160" y="-260" width="700" height="1120" color-interpolation-filters="sRGB">
            <feImage id="indoor-night-light-fe" x="-160" y="-260" width="700" height="1120" preserveAspectRatio="none" result="nightLightMap" />
            <feComposite in="nightLightMap" in2="SourceGraphic" operator="atop" />
          </filter>
          <g id="tent-doorway-clip-defs"></g>
          <filter id="terrarium-pet-blackout-filter" color-interpolation-filters="sRGB">
            <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
          </filter>
          <g id="terrarium-occluder-mask-defs"></g>
          <!-- 단일 경량 어둠 마스크 (viewBox 맞춤 최소 영역 · <use href>/feColorMatrix/feGaussianBlur 완전 제거) -->
          <mask id="room-darkness-mask" maskUnits="userSpaceOnUse" x="-40" y="-80" width="460" height="650">
            <rect x="-40" y="-80" width="460" height="650" fill="#FFFFFF" />
            <g id="darkness-mask-window" style="display:none;">
              <ellipse cx="190" cy="92" rx="84" ry="78" fill="url(#windowMaskGrad)" />
              <rect x="122" y="${WINDOW_TOP_Y}" width="136" height="136" fill="#000000" />
            </g>
            <g id="darkness-mask-ceiling">
              <ellipse cx="190" cy="132" rx="184" ry="200" fill="url(#ceilingMaskConeGrad)" />
            </g>
            <g id="darkness-mask-lamps"></g>
          </mask>
        </defs>

        <!-- ================= [3단계(맨 뒤): 창밖 풍경 레이어 — 어둠·조명 오버레이의 영향을 받지 않고 투명한 창문 유리 뒤로 선명하게 합성] ================= -->
        <g id="window-view-layer" clip-path="url(#main_windowGlassClip)" style="pointer-events:none;"></g>

        <!-- ================= [1+2단계: 실내 전체 레이어 — 창문 유리만 투명하게 비운 벽면 + 창틀 + 가구 + 모든 캐릭터 + 천장등 + 스위치] ================= -->
        <g id="indoor-room-layer">
        <!-- 거실 벽면 바탕 (창밖 풍경 착용 시 창문 유리 사각형만 evenodd 투명 개방) -->
        <path id="room-wall-bg" d="M-160 -260 H540 V860 H-160 Z" fill="#FEF9F1" fill-rule="evenodd" style="pointer-events:none;" />

        <!-- [뒤쪽 웜톤 메인 빛 볼륨 레이어: 벽면 바로 위, 창문·소품·동물 뒤 — 검은 크로키 선 선명도 100% 유지] -->
        <g id="room-warm-glow-back" style="pointer-events:none;">
          <g id="window-dark-glow-layer" style="pointer-events:none;"></g>
          <g id="ceiling-warm-cone-back" style="pointer-events:none;">
            <ellipse cx="190" cy="132" rx="184" ry="200" fill="url(#ceilingWarmBackGrad)" />
          </g>
          <g id="dynamic-shop-lamp-glows-back" style="pointer-events:none;"></g>
        </g>

        <ellipse id="scene-sunbeam" cx="190" cy="245" rx="150" ry="110" fill="url(#sunbeamGrad)" opacity="0" style="pointer-events:none;" />

        <!-- ================= [상단 중앙: 단일 블랙 라인 4분할 격자 창문 & 연장된 창틀 선반 (항상 선반 동물보다 뒤쪽 레이어)] ================= -->
        <g id="window-structure" style="pointer-events:none;">
          <rect x="122" y="${WINDOW_TOP_Y}" width="136" height="136" fill="none" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="miter" />
          <line x1="190" y1="${WINDOW_TOP_Y}" x2="190" y2="${WINDOW_SILL_Y}" stroke="#1F1E1D" stroke-width="1.5" />
          <line x1="122" y1="${WINDOW_MID_Y}" x2="258" y2="${WINDOW_MID_Y}" stroke="#1F1E1D" stroke-width="1.5" />
          <line x1="24" y1="${WINDOW_SILL_Y}" x2="356" y2="${WINDOW_SILL_Y}" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
        </g>

        <!-- 어둠 모드 시 창유리 프레임 안쪽 가장자리 은은한 반사 하이라이트 (선반 위 동물 뒤쪽 레이어 고정) -->
        <g id="window-indoor-rim-highlight" style="pointer-events:none; display:none;">
          <rect x="123" y="${WINDOW_TOP_Y + 1}" width="134" height="134" fill="none" stroke="rgba(255, 206, 134, 0.28)" stroke-width="1.35" />
          <line x1="123.5" y1="${WINDOW_TOP_Y + 1.5}" x2="256.5" y2="${WINDOW_TOP_Y + 1.5}" stroke="rgba(255, 224, 172, 0.36)" stroke-width="1.1" />
        </g>

        <!-- ================= [거실 우측 고정 원목 사다리: 1층 바닥 ↔ 2층 창틀 가로선 연결] ================= -->
        ${getFixedWoodenLadderMarkup()}

        <!-- ================= [1번 뭉게구름 맑은 날 전용: 창살을 넘어 방 안 바닥으로 부드럽게 퍼지는 햇살] ================= -->
        <g id="window-sunbeam-layer" style="pointer-events:none;"></g>

        <!-- ================= [드래그 시 3단 가로 창틀 자석 가이드선 & 소품 가로선 자석 정렬(Magnetic Horizontal Snap) 가이드라인] ================= -->
        <g id="snap-guides-layer" style="pointer-events:none;">
          <line id="magnetic-align-guide-h" class="magnetic-align-guide" x1="16" y1="315" x2="364" y2="315" opacity="0" />
          <line id="snap-guide-h" x1="24" y1="${WINDOW_SILL_Y}" x2="356" y2="${WINDOW_SILL_Y}" stroke="#D97736" stroke-width="1.75" stroke-dasharray="5 3" opacity="0" />
          <circle id="snap-guide-dot" cx="190" cy="${WINDOW_SILL_Y}" r="3.6" fill="#D97736" opacity="0" />
        </g>

        <!-- ================= [실내 전경 레이어: 조명 뒤 레이어 < 방석·데스크·데스크 위 조명·가구·동물 (창문 영역 알파 마스크 참조 대상)] ================= -->
        <g id="indoor-foreground-layer">
          <!-- [레이어 0: 상점 조명 5종 기본 뒤 레이어 — 방석·소품·가구·동물 뒤로 자연스럽게 배치] -->
          <g id="shop-lamps-back-layer">
            ${shopLampsBackHtml}
            <g id="extra-shop-lamps-back-layer"></g>
          </g>

          <!-- [앞쪽 가림 레이어: 방석·데스크·가구·동물 (뒤 레이어 조명을 자연스럽게 가림)] -->
          <g id="front-occluders-layer">
            <!-- [레이어 1: 바닥 휴식형 소품(방석) & 원목 소품 데스크] -->
            ${floorMatsHtml}
            <g id="extra-floor-mats-layer"></g>

            <!-- [레이어 1.5: 원목 소품 데스크 상판 자석 스냅 조명 전용 예외 레이어 (데스크 위, 동물 아래)] -->
            <g id="desk-snapped-lamps-layer"></g>

            <!-- [레이어 2: 일반 가구·캣타워·횃대·소파·텐트·데코 — 항상 동물 아래 렌더링] -->
            ${furniturePropsHtml}
            <g id="extra-furniture-layer"></g>

            <!-- [레이어 3: 살아있는 동물 친구들 + 티피 텐트(뒷면/점유동물/앞면커튼) Y좌표 기반 동적 깊이 정렬 레이어] -->
            <g id="living-pets-occluder-group">
              ${livingPetsHtml}
              <g id="dog-character" class="draggable-prop" data-item-id="living_room_dog" style="cursor:grab; display:none; touch-action:none; pointer-events:all;">
                <circle class="prop-touch-hitbox" cx="0" cy="-6" r="20" fill="rgba(0,0,0,0)" pointer-events="all" />
                <g class="prop-drag-visual">
                  ${this.getDuplicateDogMarkup()}
                </g>
              </g>
            </g>
          </g>
        </g>

        <!-- ================= [레이어 4-A: 앞쪽 얇은 웜톤 물듦 틴트 (동물·소품 위, 어둠 막 바로 아래 · filter/blend/mask 미사용)] ================= -->
        <g id="room-warm-glow-front" style="pointer-events:none;">
          <g id="ceiling-warm-cone-front" style="pointer-events:none;">
            <ellipse cx="190" cy="132" rx="184" ry="200" fill="url(#ceilingWarmFrontGrad)" />
          </g>
          <g id="dynamic-shop-lamp-glows-front" style="pointer-events:none;"></g>
        </g>

        <!-- ================= [레이어 4-B: 소등(어둠 모드) 단일 경량 어둠 오버레이 막] ================= -->
        <g id="room-darkness-overlay" style="pointer-events:none;">
          <rect id="room-darkness-veil" x="-40" y="-80" width="460" height="650" fill="rgba(10, 9, 8, 0.90)" mask="url(#room-darkness-mask)" />
        </g>

        <!-- ================= [레이어 5: 중앙 기본 천장등 + 벽 스위치 + 동물보다 앞 식기 파티클/터치 이펙트 (밤 모드 1단계 실내 레이어 내부)] ================= -->
        <g id="bowl-particle-fx-layer" style="pointer-events:none;"></g>
        <g id="pet-reaction-fx-layer" style="pointer-events:none;"></g>
        ${getCeilingPendantLightMarkup()}
        ${getWallSwitchMarkup()}
        </g>
        <!-- 밤 모드 소등 시 테라리움 내부 반딧불이 전용 경량 빛점 오버레이 (0.5x 어둠 캐시 미갱신) -->
        <g id="terrarium-firefly-overlay" style="pointer-events:none;"></g>
      `;

      const savedRoomLight = appStorage?.getRoomLightState?.() || { roomLightsOn: true, ceilingLightOn: false };
      this.roomLightsOn = Boolean(savedRoomLight.roomLightsOn);
      this.ceilingLightOn = Boolean(savedRoomLight.ceilingLightOn);
      this.daytimeLightSnapshot = null;
      document.body.classList.toggle("room-lights-off", !this.roomLightsOn);
      document.body.classList.toggle("ceiling-light-off", !this.ceilingLightOn);
      if (this.svg) {
        const sw = this.svg.querySelector("#room-wall-switch");
        const onGroup = this.svg.querySelector("#wall-switch-on-group");
        const offGroup = this.svg.querySelector("#wall-switch-off-group");
        if (sw) sw.setAttribute("aria-pressed", String(this.roomLightsOn));
        if (onGroup) onGroup.style.display = this.roomLightsOn ? "inline" : "none";
        if (offGroup) offGroup.style.display = this.roomLightsOn ? "none" : "inline";
        const lampEl = this.svg.querySelector("#ceiling-pendant-light");
        if (lampEl) lampEl.setAttribute("aria-pressed", String(this.ceilingLightOn));
      }
      this.initNightLightingCanvas();
      this.syncPositionsFromStorage();
      this.applyPlacedItemsVisibility();
      this.syncAllLightsFromStorage();
      this.bindRoomLightControls();
      this.syncRoomLightingOverlay();
    }

    initNightLightingCanvas() {
      const screenMain = document.getElementById("screen-main");
      if (!screenMain) return;
      let canvas = screenMain.querySelector("#night-lighting-canvas");
      if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.id = "night-lighting-canvas";
        canvas.className = "night-lighting-canvas";
        canvas.setAttribute("aria-hidden", "true");
        screenMain.appendChild(canvas);
      }
      this.nightCanvas = canvas;
      this.nightCtx = canvas.getContext("2d");
      if (!this.nightCacheCanvas) {
        this.nightCacheCanvas = document.createElement("canvas");
        this.nightCacheCtx = this.nightCacheCanvas.getContext("2d");
      }
      this.nightCacheDirty = true;
      this.nightFlickerLamps = [];
      this.nightLastDims = { w: 0, h: 0 };

      if (!this._nightResizeBound) {
        this._nightResizeBound = true;
        const onResize = () => {
          this.nightCacheDirty = true;
          if (!this.roomLightsOn) {
            this.rebuildNightLightCache();
            this.renderNightLightingFrame(performance.now() / 1000, true);
          }
        };
        window.addEventListener("resize", onResize, { passive: true });
        if (typeof ResizeObserver === "function") {
          this._nightResizeObserver = new ResizeObserver(onResize);
          this._nightResizeObserver.observe(screenMain);
          if (this.svg) {
            this._nightResizeObserver.observe(this.svg);
          }
        }
      }
    }

    invalidateNightLightCache() {
      this.nightCacheDirty = true;
      if (!this.roomLightsOn) {
        this.rebuildNightLightCache();
        this.renderNightLightingFrame(performance.now() / 1000, true);
      }
    }

    getNightLightScreenMetrics() {
      const screenMain = document.getElementById("screen-main");
      if (!screenMain || !this.svg) return this.lastValidNightMetrics || null;
      const screenRect = screenMain.getBoundingClientRect();
      const svgRect = this.svg.getBoundingClientRect();
      if (screenRect.width < 2 || screenRect.height < 2 || svgRect.width < 2 || svgRect.height < 2) {
        return this.lastValidNightMetrics || null;
      }
      const scale = Math.min(svgRect.width / VIEWBOX_W, svgRect.height / VIEWBOX_H);
      const offsetX = svgRect.left - screenRect.left + (svgRect.width - VIEWBOX_W * scale) * 0.5;
      const offsetY = svgRect.top - screenRect.top + (svgRect.height - VIEWBOX_H * scale) * 0.5;
      const metrics = {
        w: Math.max(1, Math.round(screenRect.width)),
        h: Math.max(1, Math.round(screenRect.height)),
        scale,
        offsetX,
        offsetY
      };
      this.lastValidNightMetrics = metrics;
      return metrics;
    }

    rebuildNightLightCache() {
      if (!this.nightCanvas || !this.nightCacheCanvas || !this.nightCacheCtx) {
        this.initNightLightingCanvas();
      }
      const metrics = this.getNightLightScreenMetrics();
      if (!metrics || !this.nightCacheCtx) return;

      const { w, h, scale, offsetX, offsetY } = metrics;
      const CACHE_SCALE = 0.5;
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
      const bw = Math.max(1, Math.round(w * dpr));
      const bh = Math.max(1, Math.round(h * dpr));
      const cw = Math.max(1, Math.round(w * CACHE_SCALE));
      const ch = Math.max(1, Math.round(h * CACHE_SCALE));

      if (this.nightCanvas.width !== bw || this.nightCanvas.height !== bh) {
        this.nightCanvas.width = bw;
        this.nightCanvas.height = bh;
      }
      if (this.nightCacheCanvas.width !== cw || this.nightCacheCanvas.height !== ch) {
        this.nightCacheCanvas.width = cw;
        this.nightCacheCanvas.height = ch;
      }
      this.nightLastDims = { w, h, dpr };

      const ctx = this.nightCacheCtx;
      const toSx = (sx) => offsetX + (sx - VIEWBOX_MIN_X) * scale;
      const toSy = (sy) => offsetY + (sy - VIEWBOX_MIN_Y) * scale;
      const toSr = (r) => r * scale;

      // 1) 0.5x 오프스크린 캔버스 초기화 및 setTransform(0.5, 0, 0, 0.5, 0, 0) 스케일 동기화
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, cw, ch);
      ctx.setTransform(CACHE_SCALE, 0, 0, CACHE_SCALE, 0, 0);

      // 기존(최적화 전) 밤 모드와 동일한 깊은 어둠 배경 (rgba(10, 9, 8, 0.90) · #FEF9F1 위에서 #22211F)
      ctx.fillStyle = "rgba(10, 9, 8, 0.90)";
      ctx.fillRect(0, 0, w, h);

      // 현재 켜진 상점 조명 목록 수집 (기존 LAMP_GLOW_SPECS 원형 반경 1:1 유지)
      const litLamps = [];
      const flickerLamps = [];
      const lampNodes = this.svg ? this.svg.querySelectorAll('[data-is-lamp="true"]') : [];
      lampNodes.forEach((node) => {
        if (node.style.display === "none") return;
        const itemId = node.getAttribute("data-item-id");
        const spec = LAMP_GLOW_SPECS[itemId];
        if (!spec) return;
        const instId = node.getAttribute("data-instance-id") || null;
        const isLit =
          node.dataset.lampLit !== undefined
            ? node.dataset.lampLit !== "false"
            : appStorage
              ? appStorage.getLampLit(itemId, instId)
              : true;
        if (!isLit) return;

        const tf = node.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return;
        const baseY = parseFloat(m[2]);
        const sx = parseFloat(m[1]);
        const sy = baseY + spec.ambientDy;
        const bodySy = baseY + (spec.bodyDy !== undefined ? spec.bodyDy : spec.ambientDy);
        if (Number.isNaN(sx) || Number.isNaN(sy)) return;

        const isLanternOrCandle = itemId === "starlight_garland" || itemId === "aroma_candle";
        const isFireplace = itemId === "mini_fireplace";
        litLamps.push({
          itemId,
          cx: toSx(sx),
          cy: toSy(sy),
          bodyCy: toSy(bodySy),
          bodyRx: toSr(spec.bodyRx || spec.maskRx),
          bodyRy: toSr(spec.bodyRy || spec.maskRy),
          maskRx: toSr(spec.maskRx),
          maskRy: toSr(spec.maskRy),
          glowRx: toSr(spec.glowRx),
          glowRy: toSr(spec.glowRy),
          directionalDown: Boolean(spec.directionalDown)
        });
        if (isLanternOrCandle || isFireplace) {
          flickerLamps.push({
            x: toSx(sx),
            y: toSy(isFireplace ? baseY + 10 : bodySy),
            r: Math.max(8, (isFireplace ? 52 : 16) * scale),
            warmOrange: isFireplace
          });
        }
      });
      this.nightFlickerLamps = flickerLamps;

      // 2) destination-out: 벽 스위치·천장등·상점 조명 어둠 제거 (창문 유리 사각형은 0.5x 캐시에 구멍을 뚫지 않고 1x 블릿 단계 + 전경 source-atop으로 분리 합성)
      ctx.globalCompositeOperation = "destination-out";

      // 2-A) 야간 모드 창가 동물 실루엣 완화: 창문·창틀 영역 어둠 강도를 ~18% 은은하게 낮춰 눈·윤곽 디테일이 자연스럽게 보이도록 보정
      ctx.save();
      ctx.translate(toSx(190), toSy(92));
      ctx.scale(Math.max(1, toSr(112)), Math.max(1, toSr(98)));
      const winSoftGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      winSoftGrad.addColorStop(0, "rgba(0,0,0,0.22)");
      winSoftGrad.addColorStop(0.55, "rgba(0,0,0,0.17)");
      winSoftGrad.addColorStop(0.82, "rgba(0,0,0,0.06)");
      winSoftGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = winSoftGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2-B) 좌측 상단 벽 스위치 플레이트 영역 개방 (라운드 모서리 안쪽 1px 인셋으로 흰 모서리 노출 방지)
      ctx.fillStyle = "rgba(0,0,0,1)";
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(toSx(36.2), toSy(-45.8), toSr(15.6), toSr(23.6), toSr(2.8));
      } else {
        ctx.rect(toSx(36.2), toSy(-45.8), toSr(15.6), toSr(23.6));
      }
      ctx.fill();

      // 2-C) 중앙 천장등: 레퍼런스 기준 갓 아래에서 자연스럽게 퍼지며 중하단에서 부드럽게 소멸하는 원뿔형 확산
      const drawCeilingLightCone = (stops) => {
        const cx = toSx(190);
        const bulbY = toSy(-22);
        const coneR = toSr(355);
        ctx.save();
        if ("filter" in ctx) {
          ctx.filter = `blur(${Math.max(7, Math.round(toSr(13)))}px)`;
        }
        ctx.beginPath();
        ctx.moveTo(toSx(190), toSy(-32));
        ctx.bezierCurveTo(toSx(204), toSy(-32), toSx(214), toSy(-18), toSx(248), toSy(24));
        ctx.bezierCurveTo(toSx(278), toSy(86), toSx(306), toSy(190), toSx(322), toSy(310));
        ctx.bezierCurveTo(toSx(324), toSy(368), toSx(262), toSy(390), toSx(190), toSy(390));
        ctx.bezierCurveTo(toSx(118), toSy(390), toSx(56), toSy(368), toSx(58), toSy(310));
        ctx.bezierCurveTo(toSx(74), toSy(190), toSx(102), toSy(86), toSx(132), toSy(24));
        ctx.bezierCurveTo(toSx(166), toSy(-18), toSx(176), toSy(-32), toSx(190), toSy(-32));
        ctx.closePath();

        const g = ctx.createRadialGradient(cx, bulbY, toSr(6), cx, bulbY + toSr(28), coneR);
        stops.forEach(([pos, col]) => g.addColorStop(pos, col));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
      };

      if (this.ceilingLightOn) {
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,1)";
        // 돔 갓 내부 실루엣 (외곽선 안쪽 0.6px 인셋으로 벽면 흰 띠 노출 차단)
        ctx.beginPath();
        ctx.moveTo(toSx(176.1), toSy(-27.4));
        ctx.bezierCurveTo(toSx(176.1), toSy(-36.0), toSx(182.5), toSy(-39.4), toSx(190), toSy(-39.4));
        ctx.bezierCurveTo(toSx(197.5), toSy(-39.4), toSx(203.9), toSy(-36.0), toSx(203.9), toSy(-27.4));
        ctx.closePath();
        ctx.fill();
        // 전구 알 내부
        ctx.beginPath();
        ctx.arc(toSx(190), toSy(-25.8), toSr(3.1), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        drawCeilingLightCone([
          [0, "rgba(0,0,0,1)"],
          [0.22, "rgba(0,0,0,0.82)"],
          [0.45, "rgba(0,0,0,0.42)"],
          [0.68, "rgba(0,0,0,0.14)"],
          [0.86, "rgba(0,0,0,0.03)"],
          [1, "rgba(0,0,0,0)"]
        ]);
      }

      // 2-D) 상점 조명: 기존 shopLampMaskGrad / shopLampDownMaskGrad 6단계 지수 감쇠 1:1 재현 (+ 미니 벽난로 8단계 초완만 페더링 + 테라리움 와이드 직선 하향광)
      litLamps.forEach((l) => {
        if (l.itemId === "glass_terrarium") {
          // 1) 유리 수조 좌우 벽면 끝까지 바닥면으로 고르게 내려오는 직선/완만 하향 내부 어둠 제거
          ctx.save();
          const rxBox = Math.max(2, l.bodyRx - toSr(0.8));
          const ryBox = Math.max(2, l.bodyRy - toSr(0.8));
          const downGrad = ctx.createLinearGradient(l.cx, l.cy - ryBox, l.cx, l.cy + ryBox);
          downGrad.addColorStop(0, "rgba(0,0,0,0.98)");
          downGrad.addColorStop(0.65, "rgba(0,0,0,0.96)");
          downGrad.addColorStop(1, "rgba(0,0,0,0.92)");
          ctx.fillStyle = downGrad;
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") {
            ctx.roundRect(l.cx - rxBox, l.cy - ryBox, rxBox * 2, ryBox * 2, toSr(2.6));
          } else {
            ctx.rect(l.cx - rxBox, l.cy - ryBox, rxBox * 2, ryBox * 2);
          }
          ctx.fill();
          ctx.restore();

          // 2) 유리 테두리 바로 주변에만 얇고 부드럽게 감도는 가로형 국소 외곽 잔광 어둠 제거
          ctx.save();
          ctx.translate(l.cx, l.cy);
          ctx.scale(Math.max(1, l.maskRx), Math.max(1, l.maskRy));
          const tg = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.98);
          tg.addColorStop(0, "rgba(0,0,0,0.88)");
          tg.addColorStop(0.56, "rgba(0,0,0,0.44)");
          tg.addColorStop(0.76, "rgba(0,0,0,0.12)");
          tg.addColorStop(0.90, "rgba(0,0,0,0.02)");
          tg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }
        ctx.save();
        ctx.translate(l.cx, l.cy);
        ctx.scale(Math.max(1, l.maskRx), Math.max(1, l.maskRy));
        const isFireplaceMask = l.itemId === "mini_fireplace";
        if (isFireplaceMask) {
          // 1) 아치형 화구 내부 장작불 코어 (가장 밝은 초점 · 하단 턱을 자연스럽게 넘어 앞바닥과 연결)
          ctx.restore();
          ctx.save();
          ctx.translate(l.cx, l.bodyCy);
          ctx.scale(Math.max(1, l.bodyRx), Math.max(1, l.bodyRy));
          const coreG = ctx.createRadialGradient(0, -0.05, 0, 0, 0, 0.98);
          coreG.addColorStop(0, "rgba(0,0,0,0.98)");
          coreG.addColorStop(0.42, "rgba(0,0,0,0.84)");
          coreG.addColorStop(0.74, "rgba(0,0,0,0.34)");
          coreG.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = coreG;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 2) 앞쪽 거실 바닥 타원 (초점을 화구 입구 쪽으로 끌어올리고 중심 강도를 ~18.5% 낮춰 뭉침 없이 은은하게 깔림)
          ctx.save();
          ctx.translate(l.cx, l.cy);
          ctx.scale(Math.max(1, l.maskRx), Math.max(1, l.maskRy));
          const g = ctx.createRadialGradient(0, -0.58, 0, 0, 0, 0.98);
          g.addColorStop(0, "rgba(0,0,0,0.75)");
          g.addColorStop(0.18, "rgba(0,0,0,0.58)");
          g.addColorStop(0.36, "rgba(0,0,0,0.37)");
          g.addColorStop(0.54, "rgba(0,0,0,0.20)");
          g.addColorStop(0.70, "rgba(0,0,0,0.088)");
          g.addColorStop(0.84, "rgba(0,0,0,0.028)");
          g.addColorStop(0.94, "rgba(0,0,0,0.007)");
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        } else {
          const cyNorm = l.directionalDown ? -0.12 : 0;
          const g = ctx.createRadialGradient(0, cyNorm, 0, 0, cyNorm, 0.96);
          g.addColorStop(0, "rgba(0,0,0,1)");
          g.addColorStop(0.24, "rgba(0,0,0,0.90)");
          g.addColorStop(0.50, l.directionalDown ? "rgba(0,0,0,0.48)" : "rgba(0,0,0,0.46)");
          g.addColorStop(0.76, l.directionalDown ? "rgba(0,0,0,0.12)" : "rgba(0,0,0,0.11)");
          g.addColorStop(0.92, "rgba(0,0,0,0.02)");
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
        }
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 3) source-over 복구 후 기존 따뜻한 전구색(#FFD482/#FFD480 -> #FFC05E -> #F5A442 -> #E69032) 빛 볼륨 재현
      ctx.globalCompositeOperation = "source-over";

      if (this.ceilingLightOn) {
        drawCeilingLightCone([
          [0, "rgba(255, 212, 128, 0.29)"],
          [0.28, "rgba(255, 192, 94, 0.17)"],
          [0.55, "rgba(245, 164, 66, 0.06)"],
          [0.80, "rgba(230, 144, 50, 0.015)"],
          [1, "rgba(230, 144, 50, 0)"]
        ]);
      }

      litLamps.forEach((l) => {
        ctx.save();
        ctx.translate(l.cx, l.cy);
        ctx.scale(Math.max(1, l.glowRx), Math.max(1, l.glowRy));
        const cyNorm = l.directionalDown ? -0.12 : 0;
        const isTerrariumMood = l.itemId === "glass_terrarium";
        const isFireplaceGlow = l.itemId === "mini_fireplace";
        if (isFireplaceGlow) {
          // 1) 화구 내부 장작불 따뜻한 앰버·오렌지 코어 잔광 (가장 밝은 초점)
          ctx.restore();
          ctx.save();
          ctx.translate(l.cx, l.bodyCy);
          ctx.scale(Math.max(1, l.bodyRx), Math.max(1, l.bodyRy));
          const coreWg = ctx.createRadialGradient(0, -0.05, 0, 0, 0, 0.98);
          coreWg.addColorStop(0, "rgba(255, 166, 66, 0.42)");
          coreWg.addColorStop(0.42, "rgba(248, 126, 36, 0.24)");
          coreWg.addColorStop(0.75, "rgba(226, 90, 20, 0.08)");
          coreWg.addColorStop(1, "rgba(210, 72, 14, 0)");
          ctx.fillStyle = coreWg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 2) 앞바닥 가로 타원 잔광 (초점을 화구 입구 쪽으로 끌어올리고 중심 알파를 ~19% 낮춰 은은하게 감쇠)
          ctx.save();
          ctx.translate(l.cx, l.cy);
          ctx.scale(Math.max(1, l.glowRx), Math.max(1, l.glowRy));
          const floorWg = ctx.createRadialGradient(0, -0.58, 0, 0, 0, 0.98);
          floorWg.addColorStop(0, "rgba(255, 158, 61, 0.29)");
          floorWg.addColorStop(0.20, "rgba(248, 126, 38, 0.19)");
          floorWg.addColorStop(0.40, "rgba(235, 100, 24, 0.105)");
          floorWg.addColorStop(0.58, "rgba(217, 80, 16, 0.045)");
          floorWg.addColorStop(0.74, "rgba(196, 66, 12, 0.015)");
          floorWg.addColorStop(0.88, "rgba(180, 56, 8, 0.004)");
          floorWg.addColorStop(1, "rgba(180, 56, 8, 0)");
          ctx.fillStyle = floorWg;
          ctx.beginPath();
          ctx.arc(0, 0, 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }
        const wg = ctx.createRadialGradient(0, cyNorm, 0, 0, cyNorm, 0.96);
        if (isTerrariumMood) {
          wg.addColorStop(0, "rgba(255, 244, 208, 0.14)");
          wg.addColorStop(0.42, "rgba(235, 246, 210, 0.08)");
          wg.addColorStop(0.70, "rgba(220, 234, 190, 0.025)");
          wg.addColorStop(0.88, "rgba(210, 222, 175, 0.005)");
          wg.addColorStop(1, "rgba(210, 222, 175, 0)");
        } else {
          wg.addColorStop(0, l.directionalDown ? "rgba(255, 212, 128, 0.30)" : "rgba(255, 212, 128, 0.29)");
          wg.addColorStop(0.30, l.directionalDown ? "rgba(255, 192, 94, 0.19)" : "rgba(255, 192, 94, 0.18)");
          wg.addColorStop(0.58, l.directionalDown ? "rgba(245, 164, 66, 0.075)" : "rgba(245, 164, 66, 0.07)");
          wg.addColorStop(0.82, "rgba(230, 144, 50, 0.018)");
          wg.addColorStop(1, "rgba(230, 144, 50, 0)");
        }
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      ctx.restore();

      // 4) 3단계 통합 source-atop 합성: 창문 영역 예외 처리 없이 0.5x 오프스크린 캐시 전체를 실내 레이어(#indoor-room-layer)에 단일 source-atop 적용
      //    (창문 유리 구멍만 투명하게 비워둔 벽면 뒤쪽으로 창밖 배경(#window-view-layer)이 어둠 영향 없이 자연스럽게 투과)
      const svgLeft = (0 - offsetX) / scale + VIEWBOX_MIN_X;
      const svgTop = (0 - offsetY) / scale + VIEWBOX_MIN_Y;
      const svgW = w / scale;
      const svgH = h / scale;

      this.syncWallWindowCutout(svgLeft, svgTop, svgW, svgH);

      const atopFilter = this.svg ? this.svg.querySelector("#indoor-night-atop-filter") : null;
      const feImg = this.svg ? this.svg.querySelector("#indoor-night-light-fe") : null;
      if (atopFilter && feImg) {
        const dataUrl = this.nightCacheCanvas.toDataURL("image/png");
        const xStr = svgLeft.toFixed(3);
        const yStr = svgTop.toFixed(3);
        const wStr = svgW.toFixed(3);
        const hStr = svgH.toFixed(3);
        atopFilter.setAttribute("x", xStr);
        atopFilter.setAttribute("y", yStr);
        atopFilter.setAttribute("width", wStr);
        atopFilter.setAttribute("height", hStr);
        feImg.setAttribute("x", xStr);
        feImg.setAttribute("y", yStr);
        feImg.setAttribute("width", wStr);
        feImg.setAttribute("height", hStr);
        feImg.setAttribute("href", dataUrl);
        feImg.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", dataUrl);
      }

      this.nightCacheDirty = false;
    }

    syncWallWindowCutout(svgLeft = -160, svgTop = -260, svgW = 700, svgH = 1120) {
      if (!this.svg) return;
      const wallBg = this.svg.querySelector("#room-wall-bg");
      if (!wallBg) return;
      const x1 = svgLeft.toFixed(2);
      const y1 = svgTop.toFixed(2);
      const x2 = (svgLeft + svgW).toFixed(2);
      const y2 = (svgTop + svgH).toFixed(2);
      const outerPath = `M${x1} ${y1} H${x2} V${y2} H${x1} Z`;
      const d = Boolean(this.currentWindowViewId)
        ? `${outerPath} M122 ${WINDOW_TOP_Y} H258 V${WINDOW_SILL_Y} H122 Z`
        : outerPath;
      wallBg.setAttribute("d", d);
    }

    renderNightLightingFrame(elapsedSec = 0, force = false) {
      if (!this.nightCanvas || !this.nightCtx || !this.nightCacheCanvas) return;
      if (this.roomLightsOn && !force) return;
      if (this.nightCacheDirty) {
        this.rebuildNightLightCache();
      }
      const dims = this.nightLastDims || { w: this.nightCanvas.width, h: this.nightCanvas.height, dpr: 1 };
      const w = dims.w;
      const h = dims.h;
      const dpr = dims.dpr || 1;
      if (w < 2 || h < 2) return;

      const ctx = this.nightCtx;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, w, h);

      // 랜턴/아로마 캔들·미니 벽난로 불꽃의 미세한 숨 쉬는 일렁임만 경량 오버레이 (0.5x 어둠 캐시 미갱신)
      if (this.nightFlickerLamps && this.nightFlickerLamps.length > 0) {
        for (let i = 0; i < this.nightFlickerLamps.length; i += 1) {
          const fl = this.nightFlickerLamps[i];
          const pulse = fl.warmOrange
            ? Math.sin(elapsedSec * 2.6 + i * 2.1) * 0.65 + Math.sin(elapsedSec * 4.8 + i) * 0.35
            : Math.sin(elapsedSec * 7.2 + i * 2.3) * 0.5 + Math.sin(elapsedSec * 12.7 + i) * 0.5;
          const baseAlpha = fl.warmOrange ? 0.068 : 0.018;
          const ampAlpha = fl.warmOrange ? 0.026 : 0.008;
          const alpha = baseAlpha + pulse * ampAlpha;
          const r = fl.r * (1 + pulse * (fl.warmOrange ? 0.065 : 0.04));
          ctx.save();
          if (fl.warmOrange) {
            ctx.translate(fl.x, fl.y);
            ctx.scale(1.65, 0.68);
            const fg = ctx.createRadialGradient(0, -r * 0.45, 0, 0, 0, r);
            fg.addColorStop(0, `rgba(255, 152, 54, ${alpha.toFixed(3)})`);
            fg.addColorStop(0.32, `rgba(242, 110, 26, ${(alpha * 0.58).toFixed(3)})`);
            fg.addColorStop(0.60, `rgba(222, 84, 18, ${(alpha * 0.22).toFixed(3)})`);
            fg.addColorStop(0.82, `rgba(198, 66, 12, ${(alpha * 0.055).toFixed(3)})`);
            fg.addColorStop(1, "rgba(198, 66, 12, 0)");
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const fg = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, r);
            fg.addColorStop(0, `rgba(255, 212, 128, ${alpha.toFixed(3)})`);
            fg.addColorStop(0.55, `rgba(245, 164, 66, ${(alpha * 0.42).toFixed(3)})`);
            fg.addColorStop(1, "rgba(245, 164, 66, 0)");
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.arc(fl.x, fl.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }

    captureAllShopLampStates() {
      const states = {};
      if (!this.svg) return states;
      this.svg.querySelectorAll('[data-is-lamp="true"]').forEach((node) => {
        const itemId = node.getAttribute("data-item-id");
        if (!itemId) return;
        const instId = node.getAttribute("data-instance-id") || (appStorage ? appStorage.getPrimaryInstanceId(itemId) : null) || "";
        const key = `${itemId}|${instId}`;
        const isLit =
          node.dataset.lampLit !== undefined
            ? node.dataset.lampLit === "true"
            : Boolean(appStorage && appStorage.getLampLit(itemId, instId || null));
        states[key] = isLit;
      });
      return states;
    }

    restoreShopLampStates(snapshotMap = null) {
      if (!this.svg) return;
      this.svg.querySelectorAll('[data-is-lamp="true"]').forEach((node) => {
        const itemId = node.getAttribute("data-item-id");
        if (!itemId) return;
        const instId = node.getAttribute("data-instance-id") || (appStorage ? appStorage.getPrimaryInstanceId(itemId) : null) || "";
        const key = `${itemId}|${instId}`;
        const nextLit = Boolean(snapshotMap && snapshotMap[key] === true);
        this.applyLampLitVisual(nextLit, itemId, instId || null);
        if (appStorage) {
          appStorage.setLampLit(nextLit, itemId, instId || null);
        }
      });
    }

    setRoomLights(isOn, { silent = false } = {}) {
      const wasLightsOn = Boolean(this.roomLightsOn);
      const nextOn = Boolean(isOn);
      this.roomLightsOn = nextOn;
      document.body.classList.toggle("room-lights-off", !nextOn);

      if (!nextOn) {
        // 낮 모드 -> 어둠/집중모드 최초 진입 시 현재 낮 조명 상태를 스냅샷으로 보존
        if (wasLightsOn) {
          this.daytimeLightSnapshot = {
            ceilingLightOn: Boolean(this.ceilingLightOn),
            shopLamps: this.captureAllShopLampStates()
          };
        }
        // 어둠/집중모드 진입 시: 천장등만 자동 ON, 상점 조명 5종은 진입 직전 상태 그대로 유지(강제 점등/소등 금지)
        this.ceilingLightOn = true;
        document.body.classList.remove("ceiling-light-off");
      } else {
        // 어둠/집중모드 -> 낮 모드 복귀 시: 어둠 중 추가로 켠 상점 조명과 자동 점등된 천장등을 깔끔히 정리하고 진입 전 낮 상태 복원
        if (!wasLightsOn) {
          if (this.daytimeLightSnapshot) {
            this.ceilingLightOn = Boolean(this.daytimeLightSnapshot.ceilingLightOn);
            this.restoreShopLampStates(this.daytimeLightSnapshot.shopLamps);
            this.daytimeLightSnapshot = null;
          } else {
            this.ceilingLightOn = false;
            this.restoreShopLampStates(null);
          }
        }
        document.body.classList.toggle("ceiling-light-off", !this.ceilingLightOn);
      }

      if (this.svg) {
        const sw = this.svg.querySelector("#room-wall-switch");
        const onGroup = this.svg.querySelector("#wall-switch-on-group");
        const offGroup = this.svg.querySelector("#wall-switch-off-group");
        if (sw) sw.setAttribute("aria-pressed", String(nextOn));
        if (onGroup) onGroup.style.display = nextOn ? "inline" : "none";
        if (offGroup) offGroup.style.display = nextOn ? "none" : "inline";

        const lampEl = this.svg.querySelector("#ceiling-pendant-light");
        if (lampEl) lampEl.setAttribute("aria-pressed", String(this.ceilingLightOn));

        // 소등 시 배치된 아로마 캔들 불꽃 표시 보정
        if (!nextOn) {
          this.svg.querySelectorAll('[data-part="candle-flame-aroma_candle"]').forEach((fl) => {
            const root = fl.closest('[data-item-id="aroma_candle"]');
            const isLit = root?.dataset.lampLit !== "false";
            if (isLit) fl.style.display = "block";
          });
        }
      }

      if (appStorage && typeof appStorage.setRoomLightState === "function") {
        appStorage.setRoomLightState(this.roomLightsOn, this.ceilingLightOn);
      }

      this.syncRoomLightingOverlay();

      if (!nextOn) {
        // 어둠 모드 전환 시 빈 펫 코트가 있으면 바닥의 가장 가까운 이용 가능 동물 1마리가 코트로 이동해 수면
        this.assignNearestPetToCotForSleep();
      }

      if (!silent && typeof this.onRoomLightChange === "function") {
        this.onRoomLightChange(nextOn);
      }
    }

    // ================= [포근한 펫 코트(rattan_basket) 1마리 전용 점유·휴식 제어] =================
    getActivePetCotPosition() {
      if (!this.placedItems.has("rattan_basket")) return null;
      const pos = this.getCurrentItemPosition("rattan_basket");
      return pos && !Number.isNaN(pos.x) && !Number.isNaN(pos.y) ? pos : null;
    }

    getPetCotRestSpot(itemId, cotPos = null) {
      const cot = cotPos || this.getActivePetCotPosition();
      if (!cot) return null;
      // 강아지는 로컬 발끝이 y=+17 부근, 나머지 5종은 로컬 바닥 기준점(bottom center)이 y=0
      // 코트 패브릭 중앙(쿠션 왼쪽 옆)에 몸통이 뜨거나 파묻히지 않고 자연스럽게 안착하도록 보정
      const yOffset = itemId === "living_room_dog" ? 18 : 10.5;
      return this.clampPositionForItem(cot.x - 4, cot.y - yOffset, itemId);
    }

    claimPetCot(petKey) {
      if (!petKey || !this.getActivePetCotPosition()) return false;
      if (this.cotOccupantKey && this.cotOccupantKey !== petKey) {
        // 기존 점유자가 배치 해제되었으면 점유 자동 정리
        if (!this.placedItems.has(this.cotOccupantKey)) {
          this.cotOccupantKey = null;
        } else {
          return false;
        }
      }
      this.cotOccupantKey = petKey;
      return true;
    }

    releasePetCot(petKey = null) {
      if (!petKey || this.cotOccupantKey === petKey) {
        this.cotOccupantKey = null;
      }
    }

    evictPetFromCotToFloor() {
      if (!this.cotOccupantKey) return;
      const key = this.cotOccupantKey;
      this.cotOccupantKey = null;

      if (key === "living_room_dog") {
        const d = this.dog;
        d.nextActionAfterWalk = null;
        d.pendingPath = [];
        const safe = this.resolveValidLandingPosition(
          d.x,
          Math.max(245, d.baseY + 18),
          "living_room_dog"
        );
        d.x = safe.x;
        d.baseY = safe.y;
        d.y = safe.y;
        d.state = "idle";
        d.stateTimer = 2.0;
        return;
      }

      const a = this.animals[key];
      if (a) {
        a.nextActionAfterWalk = null;
        a.pendingPath = [];
        const safe = this.resolveValidLandingPosition(a.x, Math.max(245, a.y + 12), key);
        a.x = safe.x;
        a.y = safe.y;
        a.state = "idle";
        a.stateTimer = 2.0;
      }
    }

    assignNearestPetToCotForSleep() {
      const cot = this.getActivePetCotPosition();
      if (!cot) return null;

      // 이미 누군가 점유 중이고 거실에 배치되어 있으면 그대로 유지
      if (this.cotOccupantKey) {
        if (this.placedItems.has(this.cotOccupantKey)) {
          return this.cotOccupantKey;
        }
        this.cotOccupantKey = null;
      }

      const candidates = [];
      // 1) 크로키 강아지
      if (this.placedItems.has("living_room_dog")) {
        const d = this.dog;
        const dogBottom = ITEM_BOTTOM_OFFSET.living_room_dog || 17;
        const onFloor = d.baseY + dogBottom > WINDOW_SILL_Y + 14;
        if (onFloor && d.state !== "climb_ladder") {
          candidates.push({
            key: "living_room_dog",
            id: "living_room_dog",
            dist: Math.hypot(d.x - cot.x, d.baseY - cot.y),
            isDog: true
          });
        }
      }

      // 2) 나머지 이용 가능 동물 5종 (고양이 2종, 토끼, 햄스터, 아기 오리)
      PET_COT_ELIGIBLE_PETS.forEach((pid) => {
        if (pid === "living_room_dog" || !this.placedItems.has(pid)) return;
        const a = this.animals[pid];
        if (!a || a.state === "climb_ladder" || a.state === "jump_arc" || a.state === "crouch_jump") {
          return;
        }
        const offset = ITEM_BOTTOM_OFFSET[pid] || 0;
        const onFloor = a.y + offset > WINDOW_SILL_Y + 14;
        if (!onFloor) return;
        candidates.push({
          key: pid,
          id: pid,
          dist: Math.hypot(a.x - cot.x, a.y - cot.y),
          isDog: false
        });
      });

      if (candidates.length === 0) return null;
      candidates.sort((c1, c2) => c1.dist - c2.dist);
      const picked = candidates[0];
      if (!this.claimPetCot(picked.key)) return null;

      const restSpot = this.getPetCotRestSpot(picked.id, cot);
      if (!restSpot) {
        this.releasePetCot(picked.key);
        return null;
      }

      if (picked.isDog) {
        const d = this.dog;
        d.pendingPath = [];
        const dist = Math.hypot(restSpot.x - d.x, restSpot.y - d.baseY);
        if (dist <= 6) {
          d.x = restSpot.x;
          d.baseY = restSpot.y;
          d.y = restSpot.y;
          d.nextActionAfterWalk = null;
          d.state = "rest";
          d.stateTimer = 11.0 + Math.random() * 5.0;
        } else {
          d.targetX = restSpot.x;
          d.targetY = restSpot.y;
          d.moveDir = restSpot.x >= d.x ? 1 : -1;
          d.nextActionAfterWalk = "rest_on_cot";
          d.state = "walk";
        }
      } else {
        const a = this.animals[picked.id];
        a.pendingPath = [];
        a.pauseDuringWalk = 0;
        const dist = Math.hypot(restSpot.x - a.x, restSpot.y - a.y);
        if (dist <= 6) {
          a.x = restSpot.x;
          a.y = restSpot.y;
          a.nextActionAfterWalk = null;
          a.state = "rest";
          a.stateTimer = 11.0 + Math.random() * 5.0;
        } else {
          a.targetX = restSpot.x;
          a.targetY = restSpot.y;
          a.moveDir = restSpot.x >= a.x ? 1 : -1;
          a.nextActionAfterWalk = "rest_on_cot";
          a.state = "walk";
        }
      }
      return picked.key;
    }

    toggleRoomLights(opts = {}) {
      this.setRoomLights(!this.roomLightsOn, opts);
      if (!opts || !opts.silent) {
        PetFocus.playFeedback?.(this.roomLightsOn ? "wall_switch_on" : "wall_switch_off");
      }
      return this.roomLightsOn;
    }

    setCeilingLight(isOn) {
      const nextOn = Boolean(isOn);
      this.ceilingLightOn = nextOn;
      document.body.classList.toggle("ceiling-light-off", !nextOn);
      const lampEl = this.svg?.querySelector("#ceiling-pendant-light");
      if (lampEl) {
        lampEl.setAttribute("aria-pressed", String(nextOn));
      }
      if (appStorage && typeof appStorage.setRoomLightState === "function") {
        appStorage.setRoomLightState(this.roomLightsOn, this.ceilingLightOn);
      }
      this.syncRoomLightingOverlay();
    }

    toggleCeilingLight() {
      this.setCeilingLight(!this.ceilingLightOn);
      PetFocus.playFeedback?.(this.ceilingLightOn ? "light_on" : "light_off");
      return this.ceilingLightOn;
    }

    syncRoomLightingOverlay() {
      if (!this.svg) return;
      this.syncWallWindowCutout();

      const ceilingMask = this.svg.querySelector("#darkness-mask-ceiling");
      const ceilingBack = this.svg.querySelector("#ceiling-warm-cone-back");
      const ceilingFront = this.svg.querySelector("#ceiling-warm-cone-front");
      const windowMask = this.svg.querySelector("#darkness-mask-window");
      const windowRimHighlight = this.svg.querySelector("#window-indoor-rim-highlight");
      const showCeiling = !this.roomLightsOn && this.ceilingLightOn;
      const hasWindowView = Boolean(this.currentWindowViewId);

      if (ceilingMask) {
        ceilingMask.style.display = showCeiling ? "inline" : "none";
        ceilingMask.style.opacity = showCeiling ? "1" : "0";
      }
      if (ceilingBack) {
        ceilingBack.style.display = showCeiling ? "inline" : "none";
        ceilingBack.style.opacity = showCeiling ? "1" : "0";
      }
      if (ceilingFront) {
        ceilingFront.style.display = showCeiling ? "inline" : "none";
        ceilingFront.style.opacity = showCeiling ? "1" : "0";
      }
      if (windowMask) {
        windowMask.style.display = hasWindowView ? "inline" : "none";
      }
      if (windowRimHighlight) {
        const showRim = !this.roomLightsOn && hasWindowView;
        windowRimHighlight.style.display = showRim ? "inline" : "none";
        windowRimHighlight.style.opacity = showCeiling ? "1" : "0.45";
      }

      const maskLampsGroup = this.svg.querySelector("#darkness-mask-lamps");
      const warmBackGroup = this.svg.querySelector("#dynamic-shop-lamp-glows-back");
      const warmFrontGroup = this.svg.querySelector("#dynamic-shop-lamp-glows-front");
      if (!maskLampsGroup || !warmBackGroup || !warmFrontGroup) return;

      // 상점 조명 레이어(방석 등 일반 소품 뒤 vs 원목 소품 데스크 상판 위) 최신 동기화
      this.syncLampDeskLayerOrder();

      const activeLamps = [];
      const lampNodes = this.svg.querySelectorAll('[data-is-lamp="true"]');

      let lampIndex = 0;
      lampNodes.forEach((node) => {
        if (node.style.display === "none") return;
        const itemId = node.getAttribute("data-item-id");
        const spec = LAMP_GLOW_SPECS[itemId];
        if (!spec) return;

        // 어둠 모드에서 개별 조명이 꺼져있지 않으면 발광 (개별 instanceId 기준)
        const instId = node.getAttribute("data-instance-id") || null;
        const isLit =
          node.dataset.lampLit !== undefined
            ? node.dataset.lampLit !== "false"
            : appStorage
              ? appStorage.getLampLit(itemId, instId)
              : true;

        const tf = node.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return;

        const cx = parseFloat(m[1]);
        const baseY = parseFloat(m[2]);
        if (Number.isNaN(cx) || Number.isNaN(baseY)) return;

        const ambY = baseY + spec.ambientDy;
        const maskGrad = spec.directionalDown ? "shopLampDownMaskGrad" : "shopLampMaskGrad";
        const warmBackGrad = spec.directionalDown ? "shopLampDownWarmBackGrad" : "shopLampWarmBackGrad";
        const warmFrontGrad = spec.directionalDown ? "shopLampDownWarmFrontGrad" : "shopLampWarmFrontGrad";
        const lampKey = node.id || `${itemId}:${instId || lampIndex}`;
        lampIndex += 1;

        activeLamps.push({
          key: lampKey,
          isLit,
          cx,
          ambY,
          maskRx: spec.maskRx,
          maskRy: spec.maskRy,
          glowRx: spec.glowRx,
          glowRy: spec.glowRy,
          maskGrad,
          warmBackGrad,
          warmFrontGrad
        });
      });

      // 조명별 래디얼 마스크·뒤/앞 웜 글로우를 DOM 재사용(in-place 속성 갱신, .innerHTML 교체 0건)
      const SVG_NS = "http://www.w3.org/2000/svg";
      const syncEllipsesInGroup = (groupEl, mode) => {
        if (!groupEl) return;
        const activeKeySet = new Set(activeLamps.map((l) => l.key));
        Array.from(groupEl.children).forEach((child) => {
          if (!activeKeySet.has(child.getAttribute("data-lamp-key"))) {
            child.remove();
          }
        });
        activeLamps.forEach((l) => {
          let el = groupEl.querySelector(`[data-lamp-key="${l.key}"]`);
          if (!el) {
            el = document.createElementNS(SVG_NS, "ellipse");
            el.setAttribute("data-lamp-key", l.key);
            el.setAttribute("class", "shop-lamp-fade");
            groupEl.appendChild(el);
          }
          const isMask = mode === "mask";
          const gradId = isMask ? l.maskGrad : mode === "back" ? l.warmBackGrad : l.warmFrontGrad;
          el.setAttribute("cx", l.cx.toFixed(1));
          el.setAttribute("cy", l.ambY.toFixed(1));
          el.setAttribute("rx", String(isMask ? l.maskRx : l.glowRx));
          el.setAttribute("ry", String(isMask ? l.maskRy : l.glowRy));
          el.setAttribute("fill", `url(#${gradId})`);
          el.style.display = l.isLit ? "inline" : "none";
          el.style.opacity = l.isLit ? "1" : "0";
        });
      };

      syncEllipsesInGroup(maskLampsGroup, "mask");
      syncEllipsesInGroup(warmBackGroup, "back");
      syncEllipsesInGroup(warmFrontGroup, "front");

      // 0.5x 오프스크린 밤 모드 조명 캐시 갱신 (스위치·조명·창밖 풍경·모드 변경 시에만 1회 재렌더링)
      this.invalidateNightLightCache();
    }

    bindRoomLightControls() {
      // 1) 벽 스위치: 거실 전체 밝음 ↔ 어둠(웜 다크 오버레이) 전환
      const switchEl = this.svg?.querySelector("#room-wall-switch");
      if (switchEl && switchEl.dataset.bound !== "true") {
        switchEl.dataset.bound = "true";
        let swDown = false;
        switchEl.addEventListener("pointerdown", (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          e.stopPropagation();
          swDown = true;
        });
        switchEl.addEventListener("pointerup", (e) => {
          if (!swDown) return;
          swDown = false;
          e.stopPropagation();
          this.toggleRoomLights();
          try {
            switchEl.blur();
          } catch (_) {}
        });
        switchEl.addEventListener("pointercancel", () => {
          swDown = false;
        });
        switchEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            this.toggleRoomLights();
          }
        });
      }

      // 2) 중앙 기본 천장등: 낮 모드·어둠 모드·집중모드 모두에서 자유롭게 ON/OFF 토글
      const lampEl = this.svg?.querySelector("#ceiling-pendant-light");
      if (lampEl && lampEl.dataset.bound !== "true") {
        lampEl.dataset.bound = "true";
        let lampDown = false;
        lampEl.addEventListener("pointerdown", (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          e.stopPropagation();
          lampDown = true;
        });
        lampEl.addEventListener("pointerup", (e) => {
          if (!lampDown) return;
          lampDown = false;
          e.stopPropagation();
          this.toggleCeilingLight();
          try {
            lampEl.blur();
          } catch (_) {}
        });
        lampEl.addEventListener("pointercancel", () => {
          lampDown = false;
        });
        lampEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            this.toggleCeilingLight();
          }
        });
      }

      // 3) 고정 원목 사다리: 탭 시 일반 소품 공통 효과음(캣타워 소리) + 말풍선 반응
      const ladderEl = this.svg?.querySelector("#fixed-wooden-ladder");
      if (ladderEl && ladderEl.dataset.bound !== "true") {
        ladderEl.dataset.bound = "true";
        let ladderDown = false;
        const triggerLadderTap = () => {
          audioEngine.playPetReactionSound("meow");
          PetFocus.feedbackEngine?.triggerTapHaptic(12);
          this.showSmartSpeechBubble("원목 사다리를 타고 2층 창틀로 오르내려요 🪜", ladderEl);
        };
        ladderEl.addEventListener("pointerdown", (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          e.stopPropagation();
          ladderDown = true;
        });
        ladderEl.addEventListener("pointerup", (e) => {
          if (!ladderDown) return;
          ladderDown = false;
          e.stopPropagation();
          triggerLadderTap();
          try {
            ladderEl.blur();
          } catch (_) {}
        });
        ladderEl.addEventListener("pointercancel", () => {
          ladderDown = false;
        });
        ladderEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            triggerLadderTap();
          }
        });
      }
    }

    clientToSvgPoint(clientX, clientY) {
      if (!this.svg) return { x: 190, y: 290 };
      try {
        const ctm = this.svg.getScreenCTM();
        if (ctm) {
          const inv = ctm.inverse();
          return {
            x: clientX * inv.a + clientY * inv.c + inv.e,
            y: clientX * inv.b + clientY * inv.d + inv.f
          };
        }
      } catch (_) {}

      const rect = this.svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: 190, y: 290 };
      const scaleX = VIEWBOX_W / rect.width;
      const scaleY = VIEWBOX_H / rect.height;
      return {
        x: VIEWBOX_MIN_X + (clientX - rect.left) * scaleX,
        y: VIEWBOX_MIN_Y + (clientY - rect.top) * scaleY
      };
    }

    getStageSvgBounds() {
      // 소품 상점(#screen-shop) 오픈 시 메인 거실이 display:none이 되어 rect가 0이더라도
      // 마지막 유효 메인 거실 경계를 그대로 유지해 상단 벽면 소품(시계·달력 등)이 천장등 아래로 눌리지 않도록 보호
      const fallback = this._lastValidStageBounds || { minX: 10, maxX: 370, minY: -76, maxY: 505 };
      const stageEl = this.svg?.parentElement;
      if (!stageEl) {
        return fallback;
      }
      const rect = stageEl.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return fallback;
      }

      const marginSidePx = 12;
      const marginTopPx = 10;
      const marginBottomPx = 14;
      const topLeft = this.clientToSvgPoint(
        rect.left + marginSidePx,
        rect.top + marginTopPx
      );
      const bottomRight = this.clientToSvgPoint(
        rect.right - marginSidePx,
        rect.bottom - marginBottomPx
      );

      const computed = {
        minX: Math.min(topLeft.x, bottomRight.x),
        maxX: Math.max(topLeft.x, bottomRight.x),
        minY: Math.min(topLeft.y, bottomRight.y),
        maxY: Math.max(topLeft.y, bottomRight.y)
      };
      this._lastValidStageBounds = computed;
      return computed;
    }

    getFocusButtonSvgMetrics() {
      const btnIdle = document.getElementById("btn-start-focus");
      const btnPause = document.getElementById("btn-pause-focus");
      const activeBtn =
        this.focusMode === "idle"
          ? btnIdle
          : btnPause && btnPause.offsetParent !== null
          ? btnPause
          : btnIdle;

      if (activeBtn) {
        const r = activeBtn.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          const tl = this.clientToSvgPoint(r.left, r.top);
          const br = this.clientToSvgPoint(r.right, r.bottom);
          return {
            topY: Math.round(tl.y),
            bottomY: Math.round(br.y),
            leftX: Math.round(tl.x),
            rightX: Math.round(br.x),
            centerX: Math.round((tl.x + br.x) / 2)
          };
        }
      }

      return {
        topY: 454,
        bottomY: 492,
        leftX: 122,
        rightX: 258,
        centerX: 190
      };
    }

    clampPositionForItem(rawX, rawY, itemId) {
      const bounds = this.getStageSvgBounds();
      const bbox = ITEM_LOCAL_BBOX[itemId] || {
        top: 22,
        bottom: 22,
        left: 22,
        right: 22
      };

      const minX = bounds.minX + bbox.left;
      const maxX = Math.max(minX, bounds.maxX - bbox.right);
      const minY = bounds.minY + bbox.top;
      const maxY = Math.max(minY, bounds.maxY - bbox.bottom);

      return {
        x: Math.max(minX, Math.min(maxX, rawX)),
        y: Math.max(minY, Math.min(maxY, rawY))
      };
    }

    snapAndClampSvgPosition(rawX, rawY, itemId, draggedEl = null) {
      const clamped = this.clampPositionForItem(rawX, rawY, itemId);
      let x = clamped.x;
      let y = clamped.y;
      let snappedBar = null;

      if (itemId && SILL_SNAP_ENABLED_ITEMS.has(itemId) && !FLOOR_ONLY_PETS.has(itemId)) {
        const bottomOffset = ITEM_BOTTOM_OFFSET[itemId] || 0;
        const objectBottomY = y + bottomOffset;
        const sillOnly = GROUND_LADDER_PETS.has(itemId);

        for (const bar of WINDOW_HORIZONTAL_BARS) {
          if (sillOnly && bar.y !== WINDOW_SILL_Y) continue;
          if (
            x >= bar.minX &&
            x <= bar.maxX &&
            Math.abs(objectBottomY - bar.y) <= bar.threshold
          ) {
            y = bar.y - bottomOffset;
            snappedBar = bar;
            break;
          }
        }
      }

      // 사다리 바로 위 선반 출입구(x = LADDER_X ± 26, y ≈ WINDOW_SILL_Y)에는 소품이 겹쳐 배치되지 않도록 예외 처리
      if (itemId && !ALL_LIVING_PETS.has(itemId)) {
        const bottomOffset = ITEM_BOTTOM_OFFSET[itemId] || 0;
        const objectBottomY = y + bottomOffset;
        if (
          Math.abs(objectBottomY - WINDOW_SILL_Y) <= 18 &&
          Math.abs(x - LADDER_X) < 26
        ) {
          x = x < LADDER_X ? LADDER_X - 26 : LADDER_X + 26;
        }
      }

      // 왕관앵무·아기 부엉이·미니 앵무새(비행 그룹) 드래그 시 '포근한 벽면 나뭇가지' 또는 '원목 새 횃대' 가까이 가져가면 나무 윗면 선에 발끝이 딱 맞닿도록 스냅!
      let snappedToPerch = false;
      if (FLYER_PETS.has(itemId) && !snappedBar) {
        const footOffset = ITEM_BOTTOM_OFFSET[itemId] || 1.5;
        const footY = y + footOffset;
        const allPerches = this.getAllActivePerches();
        for (let i = 0; i < allPerches.length; i += 1) {
          const p = allPerches[i];
          const maxSpan = p.type === "wall_wood_branch" ? 38 : 36;
          const perchTopY = p.barY + 1.5;
          if (Math.abs(x - p.centerX) <= maxSpan && Math.abs(footY - perchTopY) <= 18) {
            y = perchTopY - footOffset;
            snappedToPerch = true;
            break;
          }
        }
      }

      // 3) 원목 소품 데스크(wooden_tea_table) 상판 자석 스냅 (소형 조명·탁상 소품 2~3개 나란히 안착)
      let snappedDeskEl = null;
      if (DESK_SNAP_ELIGIBLE_PROPS.has(itemId) && this.svg) {
        const deskNodes = this.svg.querySelectorAll('[data-item-id="wooden_tea_table"]');
        let bestDist = Infinity;
        deskNodes.forEach((deskNode) => {
          if (deskNode.style.display === "none") return;
          const tf = deskNode.getAttribute("transform") || "";
          const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
          if (!m) return;
          const deskX = parseFloat(m[1]);
          const deskY = parseFloat(m[2]);
          const topY = deskY - DESK_TOP_SURFACE_OFFSET;
          const dx = Math.abs(x - deskX);
          const dy = Math.abs(y - topY);
          if (dx <= 46 && dy <= 28) {
            const d = Math.hypot(dx, dy);
            if (d < bestDist) {
              bestDist = d;
              snappedDeskEl = deskNode;
              x = Math.max(deskX - 36, Math.min(deskX + 36, x));
              y = topY;
            }
          }
        });
      }

      // 4) 소품 드래그 시 가로 기준선 자석 정렬 (Magnetic Horizontal Snap)
      //    - 허공의 고정 기준선 없이, 오직 거실에 실제 배치되어 표시 중인 다른 소품의 시각적 바닥(다리 끝·밑면) Y좌표와 10px 이내 접근 시에만 자석 스냅
      let magneticGuideY = null;
      if (itemId && !ALL_LIVING_PETS.has(itemId) && !snappedBar && !snappedToPerch && !snappedDeskEl) {
        const SNAP_THRESHOLD = 10;
        const VISUAL_BOTTOM_OVERRIDES = {
          stand_lamp: 49.5,
          wall_clock: 18,
          mini_bookshelf: 7,
          tennis_ball: 10.5,
          yarn_ball: 11,
          beige_cushion: 17,
          ceramic_bowl: 5,
          carrot_nosework_mat: 2,
          cloud_wall_lamp: 11,
          croquis_frame: 14,
          cozy_dreamcatcher: 26,
          tulip_glass_vase: 24,
          wall_wood_branch: 18
        };
        const getVisualBottomOffset = (id) => {
          const base =
            VISUAL_BOTTOM_OVERRIDES[id] !== undefined
              ? VISUAL_BOTTOM_OVERRIDES[id]
              : ITEM_BOTTOM_OFFSET[id] || 0;
          const sc = PET_ROOM_SCALE[id] || 1;
          return base * sc;
        };

        const dragBottomOffset = getVisualBottomOffset(itemId);
        const dragBottomY = y + dragBottomOffset;
        const candidateYs = [];

        if (this.svg) {
          const propNodes = this.svg.querySelectorAll(
            "#indoor-foreground-layer [data-item-id]"
          );
          propNodes.forEach((node) => {
            if (node === draggedEl || node.style.display === "none") return;
            const otherId = node.getAttribute("data-item-id");
            if (!otherId || ALL_LIVING_PETS.has(otherId)) return;
            const tf = node.getAttribute("transform") || "";
            const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
            if (!m) return;
            const otherY = parseFloat(m[2]);
            if (Number.isNaN(otherY)) return;
            candidateYs.push(otherY + getVisualBottomOffset(otherId));
          });
        }

        let bestDist = SNAP_THRESHOLD + 0.001;
        let bestAlignY = null;
        for (let i = 0; i < candidateYs.length; i += 1) {
          const candY = candidateYs[i];
          const dist = Math.abs(dragBottomY - candY);
          if (dist < bestDist) {
            bestDist = dist;
            bestAlignY = candY;
          }
        }
        if (bestAlignY !== null) {
          y = bestAlignY - dragBottomOffset;
          magneticGuideY = bestAlignY;
        }
      }

      const finalClamped = this.clampPositionForItem(x, y, itemId);
      return {
        x: snappedDeskEl ? x : finalClamped.x,
        y: snappedToPerch || snappedDeskEl ? y : finalClamped.y,
        snappedBar,
        snappedDeskEl,
        magneticGuideY
      };
    }

    // ================= [원목 소품 데스크 자석 스냅 하이라이트 · 동반 이동 · 조명 레이어 동적 정렬] =================
    syncLampDeskLayerOrder() {
      if (!this.svg) return;
      const backLayer = this.svg.querySelector("#shop-lamps-back-layer");
      const extraBackLayer = this.svg.querySelector("#extra-shop-lamps-back-layer");
      const deskLayer = this.svg.querySelector("#desk-snapped-lamps-layer");
      if (!backLayer || !deskLayer) return;

      // 현재 배치·표시 중인 모든 원목 소품 데스크 좌표 수집
      const activeDesks = [];
      this.svg.querySelectorAll('[data-item-id="wooden_tea_table"]').forEach((deskNode) => {
        if (deskNode.style.display === "none") return;
        const tf = deskNode.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return;
        activeDesks.push({ x: parseFloat(m[1]), y: parseFloat(m[2]) });
      });

      const isOnAnyDesk = (lampNode) => {
        if (activeDesks.length === 0 || lampNode.style.display === "none") return false;
        const itemId = lampNode.getAttribute("data-item-id");
        if (!DESK_SNAP_ELIGIBLE_PROPS.has(itemId)) return false;
        const tf = lampNode.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return false;
        const lx = parseFloat(m[1]);
        const ly = parseFloat(m[2]);
        return activeDesks.some(
          (d) => Math.abs(lx - d.x) <= 44 && Math.abs(ly - (d.y - DESK_TOP_SURFACE_OFFSET)) <= 6
        );
      };

      this.svg.querySelectorAll('[data-is-lamp="true"]').forEach((lampNode) => {
        const itemId = lampNode.getAttribute("data-item-id");
        if (!SHOP_LAMP_BACK_IDS.has(itemId)) return;
        const isExtra = lampNode.classList.contains("extra-instance-prop");
        const targetParent = isOnAnyDesk(lampNode)
          ? deskLayer
          : isExtra && extraBackLayer
            ? extraBackLayer
            : backLayer;
        if (lampNode.parentNode !== targetParent) {
          targetParent.appendChild(lampNode);
        }
      });
    }

    // ================= [물그릇(ceramic_bowl) 물 마시기 · 티피 텐트(cozy_tent_house) 안으로 들어가 쉬기] =================
    getPropKey(node, itemId) {
      if (!node) return null;
      const isExtra = node.classList.contains("extra-instance-prop");
      const instId = node.getAttribute("data-instance-id");
      return isExtra && instId ? `extra:${instId}` : `primary:${itemId}`;
    }

    getActiveWaterBowls() {
      if (!this.svg) return [];
      const list = [];
      this.svg.querySelectorAll('[data-item-id="ceramic_bowl"]').forEach((node) => {
        if (node.style.display === "none") return;
        const tf = node.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return;
        const x = parseFloat(m[1]);
        const y = parseFloat(m[2]);
        if (Number.isNaN(x) || Number.isNaN(y)) return;
        list.push({ key: this.getPropKey(node, "ceramic_bowl"), x, y, el: node });
      });
      return list;
    }

    claimBowl(bowlKey, entity) {
      if (!bowlKey || !entity) return false;
      const cur = this.bowlOccupants.get(bowlKey);
      if (cur && cur !== entity) {
        const stillUsing =
          cur.activeBowlKey === bowlKey &&
          (cur.state === "drink" || cur.nextActionAfterWalk === "drink_water");
        if (stillUsing) return false;
        this.bowlOccupants.delete(bowlKey);
      }
      if (entity.activeBowlKey && entity.activeBowlKey !== bowlKey) {
        this.releaseBowl(entity);
      }
      this.bowlOccupants.set(bowlKey, entity);
      entity.activeBowlKey = bowlKey;
      return true;
    }

    releaseBowl(entity) {
      if (!entity || !entity.activeBowlKey) return;
      const key = entity.activeBowlKey;
      entity.activeBowlKey = null;
      if (this.bowlOccupants.get(key) === entity) {
        this.bowlOccupants.delete(key);
      }
    }

    evictBowlOccupant(bowlKey) {
      if (!bowlKey) return;
      const occ = this.bowlOccupants.get(bowlKey);
      this.bowlOccupants.delete(bowlKey);
      if (!occ) return;
      occ.activeBowlKey = null;
      if (occ.nextActionAfterWalk === "drink_water") occ.nextActionAfterWalk = null;
      if (occ.state === "drink") {
        occ.state = "idle";
        occ.stateTimer = 1.6 + Math.random() * 1.4;
      }
    }

    cleanupUnplacedBowls() {
      const activeKeys = new Set(this.getActiveWaterBowls().map((b) => b.key));
      Array.from(this.bowlOccupants.keys()).forEach((k) => {
        if (!activeKeys.has(k)) this.evictBowlOccupant(k);
      });
      this.cleanupUnplacedFishbowls();
    }

    // ================= [고양이 → 금붕어 어항 장난치기(1마리 점유 · 바닥 전용 · 드래그/회수 안전 복귀)] =================
    isPointOnAnyDesk(x, y) {
      if (!this.svg) return false;
      const desks = this.svg.querySelectorAll('[data-item-id="wooden_tea_table"]');
      for (let i = 0; i < desks.length; i += 1) {
        const d = desks[i];
        if (d.style.display === "none") continue;
        const tf = d.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) continue;
        const dx = parseFloat(m[1]);
        const dy = parseFloat(m[2]);
        const topY = dy - DESK_TOP_SURFACE_OFFSET;
        if (Math.abs(x - dx) <= 44 && Math.abs(y - topY) <= 14) {
          return true;
        }
      }
      return false;
    }

    getActiveGoldfishBowls() {
      if (!this.svg) return [];
      const list = [];
      this.svg.querySelectorAll('[data-item-id="goldfish_bowl"]').forEach((node) => {
        if (node.style.display === "none") return;
        const tf = node.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return;
        const x = parseFloat(m[1]);
        const y = parseFloat(m[2]);
        if (Number.isNaN(x) || Number.isNaN(y)) return;
        const isFloor = y >= FLOOR_MIN_Y - 12 && !this.isPointOnAnyDesk(x, y);
        list.push({
          key: this.getPropKey(node, "goldfish_bowl"),
          instanceId: node.getAttribute("data-instance-id") || null,
          x,
          y,
          el: node,
          isFloor
        });
      });
      return list;
    }

    getGoldfishStateForBowl(bowl) {
      if (!bowl) return null;
      if (bowl.instanceId && this.extraAnimalStates.has(bowl.instanceId)) {
        return this.extraAnimalStates.get(bowl.instanceId);
      }
      return this.animals.goldfish_bowl || null;
    }

    claimFishbowl(bowlKey, entity) {
      if (!bowlKey || !entity) return false;
      const cur = this.fishbowlOccupants.get(bowlKey);
      if (cur && cur !== entity) {
        const stillUsing =
          cur.activeFishbowlKey === bowlKey &&
          (cur.state === "tease_fish" || cur.nextActionAfterWalk === "tease_fish");
        if (stillUsing) return false;
        this.fishbowlOccupants.delete(bowlKey);
      }
      if (entity.activeFishbowlKey && entity.activeFishbowlKey !== bowlKey) {
        this.releaseFishbowl(entity);
      }
      this.fishbowlOccupants.set(bowlKey, entity);
      entity.activeFishbowlKey = bowlKey;
      return true;
    }

    releaseFishbowl(entity) {
      if (!entity || !entity.activeFishbowlKey) return;
      const key = entity.activeFishbowlKey;
      entity.activeFishbowlKey = null;
      entity.teaseElapsed = 0;
      entity.teaseTapCount = 0;
      if (entity.nextActionAfterWalk === "tease_fish") {
        entity.nextActionAfterWalk = null;
      }
      if (this.fishbowlOccupants.get(key) === entity) {
        this.fishbowlOccupants.delete(key);
      }
    }

    evictFishbowlOccupant(bowlKey) {
      if (!bowlKey) return;
      const occ = this.fishbowlOccupants.get(bowlKey);
      this.fishbowlOccupants.delete(bowlKey);
      if (!occ) return;
      occ.activeFishbowlKey = null;
      occ.teaseElapsed = 0;
      occ.teaseTapCount = 0;
      if (occ.nextActionAfterWalk === "tease_fish") occ.nextActionAfterWalk = null;
      if (occ.state === "tease_fish") {
        occ.state = "idle";
        occ.stateTimer = 1.6 + Math.random() * 1.4;
      }
    }

    cleanupUnplacedFishbowls() {
      if (!this.fishbowlOccupants || this.fishbowlOccupants.size === 0) return;
      const floorKeys = new Set(
        this.getActiveGoldfishBowls()
          .filter((b) => b.isFloor)
          .map((b) => b.key)
      );
      Array.from(this.fishbowlOccupants.keys()).forEach((k) => {
        if (!floorKeys.has(k)) this.evictFishbowlOccupant(k);
      });
    }

    getFishbowlTeaseSpot(bowl, itemId, curX) {
      const side = curX <= bowl.x ? -1 : 1;
      const dx = 30;
      const dy = 2;
      return this.clampPositionForItem(bowl.x + side * dx, bowl.y + dy, itemId);
    }

    triggerFishbowlSplash(bowlKey) {
      const bowl = this.getActiveGoldfishBowls().find((b) => b.key === bowlKey);
      if (!bowl) return;
      const gf = this.getGoldfishStateForBowl(bowl);
      if (!gf) return;
      gf.splashTimer = 0.68;
      gf.spookLevel = 1.0;
      gf.bubbleTimer = Math.max(gf.bubbleTimer || 0, 1.8);
    }

    inviteNearestCatToFishbowl(bowl) {
      if (!bowl || !bowl.isFloor || this.fishbowlOccupants.get(bowl.key)) return null;
      const candidates = [];
      ["window_cat", "tuxedo_cat"].forEach((catId) => {
        if (!this.placedItems.has(catId)) return;
        const a = this.animals[catId];
        if (
          !a ||
          a.state === "climb_ladder" ||
          a.state === "jump_arc" ||
          a.state === "tease_fish" ||
          a.activeTentKey ||
          a.activeBowlKey ||
          a.activeFishbowlKey
        ) {
          return;
        }
        const onFloor = a.y + (ITEM_BOTTOM_OFFSET[catId] || 0) > WINDOW_SILL_Y + 14;
        if (!onFloor) return;
        candidates.push({ id: catId, entity: a, dist: Math.hypot(a.x - bowl.x, a.y - bowl.y) });
      });
      if (candidates.length === 0) return null;
      candidates.sort((c1, c2) => c1.dist - c2.dist);
      const picked = candidates[0];
      if (!this.claimFishbowl(bowl.key, picked.entity)) return null;
      const spot = this.getFishbowlTeaseSpot(bowl, picked.id, picked.entity.x);
      const ent = picked.entity;
      ent.pendingPath = [];
      ent.pathQueue = [];
      ent.pauseDuringWalk = 0;
      ent.targetX = spot.x;
      ent.targetY = spot.y;
      ent.moveDir = spot.x >= ent.x ? 1 : -1;
      ent.nextActionAfterWalk = "tease_fish";
      ent.state = "walk";
      return picked.id;
    }

    getBowlDrinkSpot(bowl, itemId, curX, preferredMode = null) {
      // 사료 그릇(eat)은 왼쪽 바깥쪽(-1), 물그릇(drink)은 오른쪽 바깥쪽(+1)에서 코끝만 그릇 가장자리에 닿도록 여유 거리 확보
      const side = preferredMode === "eat" ? -1 : preferredMode === "drink" ? 1 : curX <= bowl.x ? -1 : 1;
      const smallLowPets = new Set(["little_turtle", "hamster_friend"]);
      const smallMidPets = new Set(["welsh_corgi", "white_rabbit"]);
      let dx = 34;
      let dy = 4.5;
      if (itemId === "living_room_dog") {
        dx = 38;
        dy = -7;
      } else if (itemId === "fennec_fox") {
        // 아기 판다(1.13배 체급·측면 머리 돌출): 그릇과 식탁 다리를 덮지 않도록 바깥쪽으로 +12px 여유 확보
        dx = 46;
        dy = 4.5;
      } else if (smallLowPets.has(itemId)) {
        dx = 28;
        dy = 4.5;
      } else if (smallMidPets.has(itemId)) {
        dx = 32;
        dy = 4.5;
      }
      return this.clampPositionForItem(bowl.x + side * dx, bowl.y + dy, itemId);
    }

    animateWaterBowlRipples(elapsedSec, dt = 0.016) {
      const bowls = this.getActiveWaterBowls();
      const fxLayer = this.svg ? this.svg.querySelector("#bowl-particle-fx-layer") : null;
      const activeFxKeys = new Set();

      bowls.forEach((b) => {
        const drinkFx = b.el.querySelector('[data-part="bowl-drink-fx"]');
        const kibbleGroup = b.el.querySelector('[data-part="bowl-kibble-group"]');
        const waterWave = b.el.querySelector('[data-part="bowl-water-wave"]');

        const occ = this.bowlOccupants.get(b.key);
        const isUsingBowl = Boolean(occ && occ.activeBowlKey === b.key && occ.state === "drink");
        const isEatingNow = isUsingBowl && occ.bowlMode === "eat";
        const isDrinkingNow = isUsingBowl && occ.bowlMode !== "eat";

        let tapLeft = this.bowlTapTimers ? this.bowlTapTimers.get(b.el) || 0 : 0;
        if (tapLeft > 0) {
          tapLeft = Math.max(0, tapLeft - dt);
          if (tapLeft <= 0) {
            this.bowlTapTimers.delete(b.el);
          } else {
            this.bowlTapTimers.set(b.el, tapLeft);
          }
        }
        const isTapped = tapLeft > 0;
        const tapNorm = tapLeft / 0.72;

        // 좌측 사료 그릇 애니메이션 (터치 통통 튀기 또는 동물 오물오물 먹기)
        if (kibbleGroup) {
          if (isTapped) {
            const hopY = Math.abs(Math.sin(elapsedSec * 22)) * 2.8 * tapNorm;
            kibbleGroup.setAttribute("transform", `translate(0, ${(-hopY).toFixed(2)})`);
          } else if (isEatingNow) {
            const munchY = Math.abs(Math.sin(elapsedSec * 11)) * 1.1;
            kibbleGroup.setAttribute("transform", `translate(0, ${(-munchY).toFixed(2)})`);
          } else if (kibbleGroup.hasAttribute("transform")) {
            kibbleGroup.removeAttribute("transform");
          }
        }

        // 우측 물 그릇 애니메이션 (동물 물 마시기 또는 터치 물결 일렁임)
        if (waterWave) {
          if (isDrinkingNow || isTapped) {
            const sway = Math.sin(elapsedSec * 14) * (isTapped ? 0.95 * tapNorm : 0.7);
            waterWave.setAttribute("transform", `translate(${sway.toFixed(2)}, 0)`);
          } else if (waterWave.hasAttribute("transform")) {
            waterWave.removeAttribute("transform");
          }
        }
        if (drinkFx) {
          if (!isDrinkingNow && !isTapped) {
            drinkFx.style.display = "none";
          } else {
            drinkFx.style.display = "inline";
            const cycle = (elapsedSec * 2.2) % 1;
            const ripple = drinkFx.querySelector('[data-part="bowl-ripple"]');
            if (ripple) {
              ripple.setAttribute("cx", "10.4");
              ripple.setAttribute("cy", "-5.0");
              ripple.setAttribute("rx", (3.2 + cycle * 4.8).toFixed(1));
              ripple.setAttribute("ry", (0.95 + cycle * 1.3).toFixed(1));
              ripple.setAttribute("opacity", ((1 - cycle) * (isTapped ? 0.82 * tapNorm : 0.78)).toFixed(2));
            }
          }
        }

        // 동물보다 앞 레이어(#bowl-particle-fx-layer, 밤 모드 1단계 실내 레이어 내부)에 선명한 포물선 사료·물방울 파티클 렌더링
        if (fxLayer && (isEatingNow || isDrinkingNow || isTapped)) {
          activeFxKeys.add(b.key);
          let fxGroup = fxLayer.querySelector(`[data-bowl-fx-key="${b.key}"]`);
          if (!fxGroup) {
            fxGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
            fxGroup.setAttribute("data-bowl-fx-key", b.key);
            fxGroup.setAttribute("pointer-events", "none");
            fxGroup.innerHTML = `
              <g data-part="fx-water-group" style="display:none;">
                <circle data-part="fx-drop-0" r="1.9" fill="#7BD3F5" stroke="#1F1E1D" stroke-width="0.85" />
                <circle data-part="fx-drop-1" r="1.6" fill="#A5E4FC" stroke="#1F1E1D" stroke-width="0.8" />
                <circle data-part="fx-drop-2" r="1.4" fill="#58B9E3" stroke="#1F1E1D" stroke-width="0.75" />
              </g>
              <g data-part="fx-kibble-group" style="display:none;">
                <circle data-part="fx-crumb-0" r="1.7" fill="#C88E56" stroke="#1F1E1D" stroke-width="0.85" />
                <circle data-part="fx-crumb-1" r="1.5" fill="#D9A46C" stroke="#1F1E1D" stroke-width="0.8" />
                <circle data-part="fx-crumb-2" r="1.3" fill="#A96D38" stroke="#1F1E1D" stroke-width="0.75" />
              </g>
            `;
            fxLayer.appendChild(fxGroup);
          }

          const waterGroup = fxGroup.querySelector('[data-part="fx-water-group"]');
          const kibbleFxGroup = fxGroup.querySelector('[data-part="fx-kibble-group"]');
          const basePhase = isUsingBowl ? ((occ.drinkPhase || 0) / (Math.PI * 2)) * 1.45 : elapsedSec * 1.9;

          if (waterGroup) {
            if (isDrinkingNow || isTapped) {
              waterGroup.style.display = "inline";
              const ox = b.x + 10.4;
              const oy = b.y - 6.0;
              const specs = [
                { off: 0.0, vx: -7.5, peak: 16.5 },
                { off: 0.33, vx: 1.5, peak: 19.0 },
                { off: 0.66, vx: 8.5, peak: 14.5 }
              ];
              specs.forEach((sp, idx) => {
                const el = waterGroup.querySelector(`[data-part="fx-drop-${idx}"]`);
                if (!el) return;
                const t = isTapped ? Math.min(1, 1 - tapNorm + idx * 0.14) % 1 : (basePhase + sp.off) % 1;
                const x = ox + sp.vx * t;
                const y = oy - 4 * sp.peak * t * (1 - t);
                const alpha = (t < 0.65 ? 0.96 : Math.max(0, (1 - t) / 0.35 * 0.96)) * (isTapped ? Math.min(1, tapNorm * 1.4) : 1);
                el.setAttribute("cx", x.toFixed(1));
                el.setAttribute("cy", y.toFixed(1));
                el.setAttribute("opacity", alpha.toFixed(2));
              });
            } else {
              waterGroup.style.display = "none";
            }
          }

          if (kibbleFxGroup) {
            if (isEatingNow || isTapped) {
              kibbleFxGroup.style.display = "inline";
              const ox = b.x - 10.4;
              const oy = b.y - 6.4;
              const specs = [
                { off: 0.0, vx: -8.0, peak: 13.5 },
                { off: 0.35, vx: 0.8, peak: 15.5 },
                { off: 0.68, vx: 7.2, peak: 12.0 }
              ];
              specs.forEach((sp, idx) => {
                const el = kibbleFxGroup.querySelector(`[data-part="fx-crumb-${idx}"]`);
                if (!el) return;
                const t = isTapped ? Math.min(1, 1 - tapNorm + idx * 0.14) % 1 : (basePhase + sp.off) % 1;
                const x = ox + sp.vx * t;
                const y = oy - 4 * sp.peak * t * (1 - t);
                const alpha = (t < 0.65 ? 0.96 : Math.max(0, (1 - t) / 0.35 * 0.96)) * (isTapped ? Math.min(1, tapNorm * 1.4) : 1);
                el.setAttribute("cx", x.toFixed(1));
                el.setAttribute("cy", y.toFixed(1));
                el.setAttribute("opacity", alpha.toFixed(2));
              });
            } else {
              kibbleFxGroup.style.display = "none";
            }
          }
        }
      });

      if (fxLayer) {
        fxLayer.querySelectorAll("[data-bowl-fx-key]").forEach((node) => {
          if (!activeFxKeys.has(node.getAttribute("data-bowl-fx-key"))) {
            node.remove();
          }
        });
      }
    }

    syncAnimalDrinkPose(rootEl, itemId, isDrinking, drinkPhase = 0, moveDir = 1) {
      if (!rootEl) return;
      const container =
        rootEl.querySelector(".prop-drag-visual") ||
        rootEl.querySelector(".extra-instance-inner") ||
        rootEl;
      if (!isDrinking) {
        if (container.dataset.drinkTiltActive === "1") {
          container.removeAttribute("transform");
          delete container.dataset.drinkTiltActive;
        }
        return;
      }
      const isSmallLow =
        itemId === "little_turtle" ||
        itemId === "hamster_friend" ||
        itemId === "welsh_corgi" ||
        itemId === "white_rabbit";
      const dip = Math.max(0, Math.sin(drinkPhase));
      const tiltDeg = (moveDir >= 0 ? 1 : -1) * (isSmallLow ? 4.2 + dip * 7.2 : 5.0 + dip * 7.8);
      const dipY = dip * (isSmallLow ? 1.8 : 2.3);
      const pivotY = itemId === "living_room_dog" ? -4 : isSmallLow ? -6 : -10;
      container.setAttribute(
        "transform",
        `translate(0, ${dipY.toFixed(2)}) rotate(${tiltDeg.toFixed(2)} 0 ${pivotY})`
      );
      container.dataset.drinkTiltActive = "1";
    }

    getActiveTeepeeTents() {
      if (!this.svg) return [];
      const list = [];
      this.svg.querySelectorAll('[data-item-id="cozy_tent_house"]').forEach((node) => {
        if (node.style.display === "none") return;
        const tf = node.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return;
        const x = parseFloat(m[1]);
        const y = parseFloat(m[2]);
        if (Number.isNaN(x) || Number.isNaN(y)) return;
        list.push({ key: this.getPropKey(node, "cozy_tent_house"), x, y, el: node });
      });
      return list;
    }

    getTentSafeClipId(tentKey) {
      return "tent-clip-" + String(tentKey || "primary").replace(/[^a-zA-Z0-9_-]/g, "_");
    }

    getEntityDomRoot(entity) {
      if (!entity || !this.svg) return null;
      if (entity === this.dog) return this.svg.querySelector("#dog-character");
      if (entity.el) return entity.el;
      const id = entity.itemId || Object.keys(this.animals).find((k) => this.animals[k] === entity);
      return id ? this.svg.querySelector(`#prop-${id}`) : null;
    }

    clearAnimalTentVisual(rootEl) {
      if (!rootEl) return;
      if (rootEl.hasAttribute("clip-path")) {
        rootEl.removeAttribute("clip-path");
      }
      const container =
        rootEl.querySelector(".prop-drag-visual") ||
        rootEl.querySelector(".extra-instance-inner") ||
        rootEl;
      if (container && container.dataset.tentScaleActive === "1") {
        container.removeAttribute("transform");
        delete container.dataset.tentScaleActive;
      }
    }

    syncAnimalTentInsideVisual(rootEl, itemId, entity) {
      if (!rootEl || !entity) return;
      const tentKey = entity.activeTentKey;
      const phase = entity.tentInsidePhase;
      const isInside = Boolean(tentKey && (phase === "inside" || entity.state === "rest"));
      const isTransition = Boolean(tentKey && (phase === "entering" || phase === "exiting"));

      if (!isInside && !isTransition) {
        this.clearAnimalTentVisual(rootEl);
        return;
      }

      const tent = this.getActiveTeepeeTents().find((t) => t.key === tentKey);
      if (!tent) {
        this.clearAnimalTentVisual(rootEl);
        return;
      }

      const defsGroup = this.svg?.querySelector("#tent-doorway-clip-defs");
      if (defsGroup) {
        const SVG_NS = "http://www.w3.org/2000/svg";
        const clipId = this.getTentSafeClipId(tent.key);
        let clipEl = defsGroup.querySelector(`#${clipId}`);
        if (!clipEl) {
          clipEl = document.createElementNS(SVG_NS, "clipPath");
          clipEl.setAttribute("id", clipId);
          clipEl.setAttribute("clipPathUnits", "userSpaceOnUse");
          const p = document.createElementNS(SVG_NS, "path");
          clipEl.appendChild(p);
          defsGroup.appendChild(clipEl);
        }
        const pathEl = clipEl.querySelector("path");
        if (pathEl) {
          const petX = entity.x;
          const petY = entity === this.dog ? entity.baseY : entity.y;
          const dx = tent.x - petX;
          const dy = tent.y - petY;
          // 내부 휴식 시: 아치형 커튼 입구(M0 -32 Q-12 -18 -16 0 L16 0 ...)로 엄격 마스킹 (귀·수염·꼬리·바닥 삐져나옴 0px)
          // 정면 출입 이동 중: 입구 + 정면 앞 통로까지 열어두어 옆벽/지붕 관통은 막고 출입 모습은 자연스럽게 노출
          const clipD = isInside
            ? "M0 -32 Q-12 -18 -16 0 L16 0 Q12 -18 0 -32 Z"
            : "M0 -32 Q-12 -18 -16 0 L-18 44 L18 44 L16 0 Q12 -18 0 -32 Z";
          pathEl.setAttribute("d", clipD);
          pathEl.setAttribute("transform", `translate(${dx.toFixed(2)}, ${dy.toFixed(2)})`);
        }
        rootEl.setAttribute("clip-path", `url(#${clipId})`);
      }

      const container =
        rootEl.querySelector(".prop-drag-visual") ||
        rootEl.querySelector(".extra-instance-inner") ||
        rootEl;
      if (!container || container.dataset.climbWobbleActive === "1" || container.dataset.drinkTiltActive === "1") {
        return;
      }

      if (isInside) {
        const largePets = new Set(["window_cat", "tuxedo_cat", "living_room_dog", "fennec_fox"]);
        const s = largePets.has(itemId) ? 0.82 : 0.90;
        if (itemId === "living_room_dog") {
          container.setAttribute("transform", `translate(0, 2.2) scale(${s})`);
        } else {
          container.setAttribute("transform", `scale(${s})`);
        }
        container.dataset.tentScaleActive = "1";
      } else if (container.dataset.tentScaleActive === "1") {
        container.removeAttribute("transform");
        delete container.dataset.tentScaleActive;
      }
    }

    isEntitySleepingInTent(entity) {
      if (!entity || !entity.activeTentKey) return false;
      const occ = this.tentOccupants.get(entity.activeTentKey);
      if (occ !== entity) return false;
      return entity.tentInsidePhase === "inside" || entity.state === "rest";
    }

    isTentOccupied(tentKey, excludeEntity = null) {
      if (!tentKey) return false;
      const isEntityActivelyUsingTent = (ent) => {
        if (!ent || ent.activeTentKey !== tentKey) return false;
        const hasTentPath =
          Array.isArray(ent.pathQueue) && ent.pathQueue.some((s) => s && "tentPhase" in s);
        return (
          ent.state === "rest" ||
          ent.tentInsidePhase === "entering" ||
          ent.tentInsidePhase === "inside" ||
          ent.tentInsidePhase === "exiting" ||
          ent.nextActionAfterWalk === "rest_in_tent" ||
          ent.nextActionAfterWalk === "exit_tent_done" ||
          ent.finalActionAfterPath === "rest_in_tent" ||
          ent.finalActionAfterPath === "exit_tent_done" ||
          hasTentPath
        );
      };

      const cur = this.tentOccupants.get(tentKey);
      if (cur && cur !== excludeEntity) {
        if (isEntityActivelyUsingTent(cur)) return true;
        this.tentOccupants.delete(tentKey);
      }

      // 방어적 전수 검사: 등록 누락된 다른 개체(강아지·기본 동물·중복 배치 동물)가 동일 텐트를 점유 중인지 확인
      const allEntities = [];
      if (this.dog) allEntities.push(this.dog);
      if (this.animals) {
        Object.values(this.animals).forEach((ent) => {
          if (ent) allEntities.push(ent);
        });
      }
      if (this.extraAnimals) {
        this.extraAnimals.forEach((ent) => {
          if (ent) allEntities.push(ent);
        });
      }
      for (const ent of allEntities) {
        if (ent !== excludeEntity && isEntityActivelyUsingTent(ent)) {
          this.tentOccupants.set(tentKey, ent);
          return true;
        }
      }
      return false;
    }

    claimTent(tentKey, entity) {
      if (!tentKey || !entity) return false;
      if (this.isTentOccupied(tentKey, entity)) return false;
      if (entity.activeTentKey && entity.activeTentKey !== tentKey) {
        this.releaseTent(entity);
      }
      this.tentOccupants.set(tentKey, entity);
      entity.activeTentKey = tentKey;
      return true;
    }

    releaseTent(entity) {
      if (!entity) return;
      const key = entity.activeTentKey;
      entity.activeTentKey = null;
      entity.tentInsidePhase = null;
      if (
        entity.finalActionAfterPath === "rest_in_tent" ||
        entity.finalActionAfterPath === "exit_tent_done"
      ) {
        entity.finalActionAfterPath = null;
      }
      if (
        entity.nextActionAfterWalk === "rest_in_tent" ||
        entity.nextActionAfterWalk === "exit_tent_done"
      ) {
        entity.nextActionAfterWalk = null;
      }
      if (key && this.tentOccupants.get(key) === entity) {
        this.tentOccupants.delete(key);
      }
      this.clearAnimalTentVisual(this.getEntityDomRoot(entity));
    }

    evictTentOccupant(tentKey) {
      if (!tentKey) return;
      const occ = this.tentOccupants.get(tentKey);
      this.tentOccupants.delete(tentKey);
      if (!occ) return;
      occ.activeTentKey = null;
      occ.tentInsidePhase = null;
      occ.pathQueue = [];
      if (
        occ.finalActionAfterPath === "rest_in_tent" ||
        occ.finalActionAfterPath === "exit_tent_done"
      ) {
        occ.finalActionAfterPath = null;
      }
      if (
        occ.nextActionAfterWalk === "rest_in_tent" ||
        occ.nextActionAfterWalk === "exit_tent_done"
      ) {
        occ.nextActionAfterWalk = null;
      }
      occ.state = "idle";
      occ.stateTimer = 1.8 + Math.random() * 1.4;
      this.clearAnimalTentVisual(this.getEntityDomRoot(occ));
      if (occ === this.dog) {
        const safe = this.resolveValidLandingPosition(occ.x, Math.max(245, occ.baseY + 12), "living_room_dog");
        occ.x = safe.x;
        occ.baseY = safe.y;
        occ.y = safe.y;
      } else {
        const id = occ.itemId || Object.keys(this.animals).find((k) => this.animals[k] === occ);
        if (id) {
          const safe = this.resolveValidLandingPosition(occ.x, Math.max(245, occ.y + 8), id);
          occ.x = safe.x;
          occ.y = safe.y;
        }
      }
    }

    cleanupUnplacedTents() {
      const activeKeys = new Set(this.getActiveTeepeeTents().map((t) => t.key));
      Array.from(this.tentOccupants.keys()).forEach((k) => {
        if (!activeKeys.has(k)) this.evictTentOccupant(k);
      });
    }

    getTentEntryPoint(tent, itemId) {
      return this.clampPositionForItem(tent.x, tent.y + 18, itemId);
    }

    getTentRestSpot(tent, itemId) {
      const yOffset = itemId === "living_room_dog" ? 14 : 2;
      return this.clampPositionForItem(tent.x, tent.y - yOffset, itemId);
    }

    startTentEntryPath(entity, itemId, tent, isDog) {
      if (!entity || !tent) return false;
      const curX = entity.x;
      const curY = isDog ? entity.baseY : entity.y;
      const entryPoint = this.getTentEntryPoint(tent, itemId);
      const restSpot = this.getTentRestSpot(tent, itemId);
      const queue = [];

      // 텐트 뒤쪽·옆면에 있는 경우: 천막 벽을 뚫지 않도록 텐트 바깥쪽 측면으로 먼저 우회해 정면 입구 앞으로 이동
      if (curY < tent.y + 10 && Math.abs(curX - tent.x) < 42) {
        const sideSign = curX <= tent.x ? -1 : 1;
        const detour = this.clampPositionForItem(tent.x + sideSign * 44, tent.y + 18, itemId);
        queue.push({ mode: "walk", x: detour.x, y: detour.y, tentPhase: null });
      }
      if (Math.hypot(curX - entryPoint.x, curY - entryPoint.y) > 4) {
        queue.push({ mode: "walk", x: entryPoint.x, y: entryPoint.y, tentPhase: null });
      }
      queue.push({ mode: "walk", x: restSpot.x, y: restSpot.y, tentPhase: "entering" });

      entity.pendingPath = [];
      entity.pathQueue = queue;
      entity.finalActionAfterPath = "rest_in_tent";
      entity.tentInsidePhase = null;
      if (!isDog) entity.pauseDuringWalk = 0;
      return this.advanceEntityPath(entity, isDog);
    }

    startTentExitPath(entity, itemId, tent, isDog) {
      if (!entity || !tent) return false;
      const entryPoint = this.getTentEntryPoint(tent, itemId);
      entity.tentInsidePhase = "exiting";
      entity.pendingPath = [];
      entity.pathQueue = [{ mode: "walk", x: entryPoint.x, y: entryPoint.y, tentPhase: "exiting" }];
      entity.finalActionAfterPath = "exit_tent_done";
      if (!isDog) entity.pauseDuringWalk = 0;
      return this.advanceEntityPath(entity, isDog);
    }

    moveTentOccupantWithTent(tentKey, tentX, tentY, persist = false) {
      const occ = this.tentOccupants.get(tentKey);
      if (!occ || occ.state !== "rest") return;
      const isDog = occ === this.dog;
      const itemId = isDog
        ? "living_room_dog"
        : occ.itemId || Object.keys(this.animals).find((k) => this.animals[k] === occ);
      if (!itemId) return;

      const spot = this.getTentRestSpot({ x: tentX, y: tentY }, itemId);
      if (isDog) {
        occ.x = spot.x;
        occ.baseY = spot.y;
        occ.y = spot.y;
        occ.targetX = spot.x;
        occ.targetY = spot.y;
        const dogEl = this.svg?.querySelector("#dog-character");
        if (dogEl) {
          dogEl.setAttribute("transform", `translate(${spot.x.toFixed(1)}, ${spot.y.toFixed(1)})`);
          this.syncAnimalTentInsideVisual(dogEl, "living_room_dog", occ);
        }
        if (persist && appStorage) appStorage.setItemPosition("living_room_dog", spot.x, spot.y);
      } else {
        occ.x = spot.x;
        occ.y = spot.y;
        occ.targetX = spot.x;
        occ.targetY = spot.y;
        const el = occ.el || this.svg?.querySelector(`#prop-${itemId}`);
        if (el) {
          el.setAttribute("transform", `translate(${spot.x.toFixed(1)}, ${spot.y.toFixed(1)})`);
          this.syncAnimalTentInsideVisual(el, itemId, occ);
        }
        if (persist && appStorage) {
          if (occ.instanceId) {
            appStorage.setInstancePosition(occ.instanceId, spot.x, spot.y);
          } else {
            appStorage.setItemPosition(itemId, spot.x, spot.y);
          }
        }
      }
    }

    getActivePetTunnels() {
      const list = [];
      if (!this.svg) return list;
      this.svg.querySelectorAll('[data-item-id="fabric_pet_tunnel"]').forEach((node) => {
        if (node.style.display === "none" || !node.isConnected) return;
        const tf = node.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return;
        const x = parseFloat(m[1]);
        const y = parseFloat(m[2]);
        if (Number.isNaN(x) || Number.isNaN(y)) return;
        list.push({ key: this.getPropKey(node, "fabric_pet_tunnel"), x, y, el: node });
      });
      return list;
    }

    claimTunnel(tunnelKey, entity) {
      if (!tunnelKey || !entity) return false;
      if (!this.tunnelOccupants) this.tunnelOccupants = new Map();
      const cur = this.tunnelOccupants.get(tunnelKey);
      if (cur && cur !== entity) return false;
      if (entity.activeTunnelKey && entity.activeTunnelKey !== tunnelKey) {
        this.releaseTunnel(entity);
      }
      this.tunnelOccupants.set(tunnelKey, entity);
      entity.activeTunnelKey = tunnelKey;
      return true;
    }

    releaseTunnel(entity) {
      if (!entity || !entity.activeTunnelKey) return;
      if (this.tunnelOccupants && this.tunnelOccupants.get(entity.activeTunnelKey) === entity) {
        this.tunnelOccupants.delete(entity.activeTunnelKey);
      }
      entity.activeTunnelKey = null;
      entity.tunnelInside = false;
    }

    evictTunnelOccupant(tunnelKey) {
      if (!tunnelKey || !this.tunnelOccupants) return;
      const occ = this.tunnelOccupants.get(tunnelKey);
      if (!occ) return;
      this.tunnelOccupants.delete(tunnelKey);
      occ.activeTunnelKey = null;
      occ.tunnelInside = false;
      if (occ.nextActionAfterWalk === "rest_in_tunnel") occ.nextActionAfterWalk = null;
      if (occ.state === "rest" || occ.state === "walk") {
        occ.state = "idle";
        occ.stateTimer = 1.6 + Math.random() * 1.4;
      }
    }

    inviteNearestPetToTunnel(tunnel) {
      if (!tunnel || (this.tunnelOccupants && this.tunnelOccupants.get(tunnel.key))) return null;
      const eligibleIds = new Set(["window_cat", "tuxedo_cat", "white_rabbit", "fennec_fox"]);
      let best = null;
      let bestDist = Infinity;
      eligibleIds.forEach((id) => {
        if (!this.placedItems.has(id)) return;
        const a = this.animals[id];
        if (!a || a.activeTentKey || a.activeTunnelKey || a.activeBowlKey) return;
        if (a.y < WINDOW_SILL_Y + 12) return;
        const d = Math.hypot(a.x - tunnel.x, a.y - tunnel.y);
        if (d < bestDist) {
          bestDist = d;
          best = { id, entity: a };
        }
      });
      if (!best || !this.claimTunnel(tunnel.key, best.entity)) return null;
      const ent = best.entity;
      ent.pathQueue = [];
      ent.targetX = tunnel.x - 16;
      ent.targetY = tunnel.y - 2;
      ent.moveDir = ent.targetX >= ent.x ? 1 : -1;
      ent.nextActionAfterWalk = "rest_in_tunnel";
      ent.state = "walk";
      return best.id;
    }

    syncTentFrontOverlays(elapsedSec = 0) {
      const depthLayer = this.svg?.querySelector("#living-pets-occluder-group");
      const defsGroup = this.svg?.querySelector("#tent-doorway-clip-defs");
      if (!depthLayer) return;
      const tents = this.getActiveTeepeeTents();
      const tunnels = this.getActivePetTunnels();

      // 패브릭 펫 터널 앞면 패브릭 원통 오버레이 (반드시 밤 모드 1단계 #living-pets-occluder-group 내부에서만 처리)
      const activeTunnelKeys = new Set(tunnels.map((tn) => tn.key));
      depthLayer.querySelectorAll(":scope > .tunnel-front-overlay").forEach((child) => {
        if (!activeTunnelKeys.has(child.getAttribute("data-tunnel-key"))) {
          child.remove();
        }
      });
      // 제거/숨김된 터널 점유 동물 안전 복귀 (끼임 원천 차단)
      if (this.tunnelOccupants) {
        Array.from(this.tunnelOccupants.keys()).forEach((tKey) => {
          if (!activeTunnelKeys.has(tKey)) {
            this.evictTunnelOccupant(tKey);
          }
        });
      }
      const SVG_NS_TUNNEL = "http://www.w3.org/2000/svg";
      const draggingTunnelKey =
        this.dragState && this.dragState.isDragging && this.dragState.itemId === "fabric_pet_tunnel" && this.dragState.el
          ? this.getPropKey(this.dragState.el, "fabric_pet_tunnel")
          : null;
      tunnels.forEach((tn) => {
        let tg = depthLayer.querySelector(`:scope > .tunnel-front-overlay[data-tunnel-key="${tn.key}"]`);
        if (!tg) {
          tg = document.createElementNS(SVG_NS_TUNNEL, "g");
          tg.setAttribute("class", "tunnel-front-overlay");
          tg.setAttribute("data-tunnel-key", tn.key);
          tg.setAttribute("style", "pointer-events:none;");
          tg.innerHTML = `
            <g>
              ${getTunnelFrontSVGMarkup()}
            </g>
          `;
          depthLayer.appendChild(tg);
        }
        const dragFront = tn.el ? tn.el.querySelector('[data-part="tunnel-drag-front"]') : null;
        if (draggingTunnelKey && tn.key === draggingTunnelKey) {
          // 드래그 중에는 별도 분리 오버레이를 숨기고 드래그 요소 내부에서 뒷면→앞면을 단일 변환(좌표·들어올림·스케일)으로 통합 렌더링
          tg.style.display = "none";
          if (dragFront) dragFront.style.display = "inline";
        } else {
          tg.style.display = "inline";
          if (dragFront) dragFront.style.display = "none";
          tg.setAttribute("transform", `translate(${tn.x.toFixed(1)}, ${tn.y.toFixed(1)})`);
        }
      });

      if (tents.length === 0) {
        depthLayer.querySelectorAll(":scope > .tent-front-overlay").forEach((el) => el.remove());
        if (defsGroup && defsGroup.innerHTML) defsGroup.innerHTML = "";
        this.syncTentAndPetDepthOrder(tents, tunnels);
        return;
      }

      const activeKeys = new Set(tents.map((t) => t.key));
      const activeClipIds = new Set(tents.map((t) => this.getTentSafeClipId(t.key)));
      depthLayer.querySelectorAll(":scope > .tent-front-overlay").forEach((child) => {
        if (!activeKeys.has(child.getAttribute("data-tent-key"))) {
          child.remove();
        }
      });
      if (defsGroup) {
        Array.from(defsGroup.children).forEach((child) => {
          if (!activeClipIds.has(child.getAttribute("id"))) {
            child.remove();
          }
        });
      }

      const SVG_NS = "http://www.w3.org/2000/svg";
      tents.forEach((t) => {
        let g = depthLayer.querySelector(`:scope > .tent-front-overlay[data-tent-key="${t.key}"]`);
        if (!g) {
          g = document.createElementNS(SVG_NS, "g");
          g.setAttribute("class", "tent-front-overlay");
          g.setAttribute("data-tent-key", t.key);
          g.setAttribute("style", "pointer-events:none;");
          // 미니멀 리뉴얼 앞면 커튼 플랩(아치형 입구만 투명하게 뚫림) + 미니 깃발 3개 + 상단 zZ
          g.innerHTML = `
            <path d="M0 -54 L-34 0 L-16 0 Q-12 -18 0 -32 Q12 -18 16 0 L34 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round" />
            <line x1="-30.5" y1="-5" x2="-17.5" y2="-5" stroke="#D5C5AE" stroke-width="1.35" stroke-linecap="round" />
            <line x1="17.5" y1="-5" x2="30.5" y2="-5" stroke="#D5C5AE" stroke-width="1.35" stroke-linecap="round" />
            <path d="M-16 0 Q-12 -18 0 -32 Q12 -18 16 0" fill="none" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
            <line x1="-16.5" y1="-12.5" x2="-12" y2="-13.5" stroke="#C9B394" stroke-width="1.4" stroke-linecap="round" />
            <line x1="16.5" y1="-12.5" x2="12" y2="-13.5" stroke="#C9B394" stroke-width="1.4" stroke-linecap="round" />
            <path d="M-12.5 -37 Q0 -33.5 12.5 -37" fill="none" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
            <polygon points="-9.5,-36.2 -5.2,-35.3 -7.6,-31.4" fill="#E8D5B8" stroke="#1F1E1D" stroke-width="1.05" stroke-linejoin="round" />
            <polygon points="-2.2,-35 2.2,-35 0,-30.8" fill="#F3CFC0" stroke="#1F1E1D" stroke-width="1.05" stroke-linejoin="round" />
            <polygon points="5.2,-35.3 9.5,-36.2 7.6,-31.4" fill="#D2DFC2" stroke="#1F1E1D" stroke-width="1.05" stroke-linejoin="round" />
            <g data-part="tent-zzz" style="display:none;">
              <text x="12" y="-58" fill="#1F1E1D" font-size="9.5" font-weight="600" font-family="sans-serif">z</text>
              <text x="19" y="-67" fill="#D97736" font-size="11.5" font-weight="700" font-family="sans-serif">Z</text>
            </g>
          `;
          depthLayer.appendChild(g);
        }
        g.setAttribute("transform", `translate(${t.x.toFixed(1)}, ${t.y.toFixed(1)})`);

        const occ = this.tentOccupants.get(t.key);
        const isRestingInside = Boolean(occ && occ.activeTentKey === t.key && occ.state === "rest");
        const zzz = g.querySelector('[data-part="tent-zzz"]');
        if (zzz) {
          zzz.style.display = isRestingInside ? "inline" : "none";
          if (isRestingInside) {
            const floatY = Math.sin(elapsedSec * 2.2) * 2.5;
            zzz.setAttribute("transform", `translate(0, ${floatY.toFixed(1)})`);
          }
        }
      });

      this.syncTentAndPetDepthOrder(tents, tunnels);
    }

    syncTentAndPetDepthOrder(activeTents = null, activeTunnels = null) {
      // 드래그 진행 중 DOM 순서 재배치(insertBefore)가 setPointerCapture를 끊지 않도록 드래그 중에는 일시 보류
      if (this.dragState) return;
      const depthLayer = this.svg?.querySelector("#living-pets-occluder-group");
      if (!depthLayer) return;
      const tents = activeTents || this.getActiveTeepeeTents();
      const tunnels = activeTunnels || this.getActivePetTunnels();

      const tentsByKey = new Map();
      tents.forEach((t) => tentsByKey.set(t.key, t));
      const tunnelsByKey = new Map();
      tunnels.forEach((tn) => tunnelsByKey.set(tn.key, tn));

      // 현재 각 텐트·터널 내부에 속한 점유 동물 DOM 매핑
      const insideTentByDomEl = new Map();
      this.tentOccupants.forEach((occ, tentKey) => {
        const tent = tentsByKey.get(tentKey);
        if (!tent || !occ || occ.activeTentKey !== tentKey) return;
        const phase = occ.tentInsidePhase;
        const isInsideLayer =
          phase === "entering" || phase === "inside" || phase === "exiting" || occ.state === "rest";
        if (!isInsideLayer) return;
        const domEl = this.getEntityDomRoot(occ);
        if (domEl) {
          insideTentByDomEl.set(domEl, tent);
        }
      });
      if (this.tunnelOccupants) {
        this.tunnelOccupants.forEach((occ, tunnelKey) => {
          const tunnel = tunnelsByKey.get(tunnelKey);
          if (!tunnel || !occ || occ.activeTunnelKey !== tunnelKey || !occ.tunnelInside) return;
          const domEl = this.getEntityDomRoot(occ);
          if (domEl) {
            insideTentByDomEl.set(domEl, tunnel);
          }
        });
      }

      const currentChildren = Array.from(depthLayer.children);
      if (currentChildren.length <= 1) return;

      const parseNodeY = (node) => {
        const tf = node.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        return m ? parseFloat(m[2]) : 0;
      };

      const entries = currentChildren.map((node, origIdx) => {
        // 1) 티피 텐트 / 패브릭 터널 앞면 오버레이 -> (bottomY, sub=2)
        if (node.classList.contains("tent-front-overlay")) {
          const t = tentsByKey.get(node.getAttribute("data-tent-key"));
          return { node, sortY: t ? t.y : -9999, sub: 2, origIdx };
        }
        if (node.classList.contains("tunnel-front-overlay")) {
          const tn = tunnelsByKey.get(node.getAttribute("data-tunnel-key"));
          return { node, sortY: tn ? tn.y : -9999, sub: 2, origIdx };
        }
        // 2) 티피 텐트 / 패브릭 터널 뒷면 본체 -> (bottomY, sub=0)
        const itemId = node.getAttribute("data-item-id");
        if (itemId === "cozy_tent_house") {
          const key = this.getPropKey(node, "cozy_tent_house");
          const t = tentsByKey.get(key);
          return { node, sortY: t ? t.y : -9999, sub: 0, origIdx };
        }
        if (itemId === "fabric_pet_tunnel") {
          const key = this.getPropKey(node, "fabric_pet_tunnel");
          const tn = tunnelsByKey.get(key);
          return { node, sortY: tn ? tn.y : -9999, sub: 0, origIdx };
        }
        // 3) 현재 이 텐트 안에 들어가 있는 점유 동물 -> (tentBottomY, sub=1)로 텐트 뒷면·앞면 사이에 격리
        const occupiedTent = insideTentByDomEl.get(node);
        if (occupiedTent) {
          return { node, sortY: occupiedTent.y, sub: 1, origIdx };
        }
        // 4) 일반 거실 동물 -> 발끝 바닥선 Y좌표(animalBottomY, sub=3)
        //    animalBottomY >= tentBottomY 이면 텐트 전체(0,1,2) 앞쪽, animalBottomY < tentBottomY 이면 텐트 뒤쪽!
        let animalBottomY = 0;
        if (node.id === "dog-character") {
          animalBottomY = this.dog.baseY + (ITEM_BOTTOM_OFFSET.living_room_dog || 17);
        } else {
          const instId = node.getAttribute("data-instance-id");
          const offset = ITEM_BOTTOM_OFFSET[itemId] || 0;
          if (instId && this.extraAnimalStates.has(instId)) {
            animalBottomY = this.extraAnimalStates.get(instId).y + offset;
          } else if (itemId && this.animals[itemId]) {
            animalBottomY = this.animals[itemId].y + offset;
          } else {
            animalBottomY = parseNodeY(node) + offset;
          }
        }
        return { node, sortY: animalBottomY, sub: 3, origIdx };
      });

      entries.sort((a, b) => a.sortY - b.sortY || a.sub - b.sub || a.origIdx - b.origIdx);

      let needsReorder = false;
      for (let i = 0; i < entries.length; i += 1) {
        if (entries[i].node !== currentChildren[i]) {
          needsReorder = true;
          break;
        }
      }
      if (!needsReorder) return;

      // 순서가 바뀐 노드만 최소 이동(드래그 중인 요소 분리 방지)
      let nextSibling = null;
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        const el = entries[i].node;
        if (el.nextSibling !== nextSibling) {
          depthLayer.insertBefore(el, nextSibling);
        }
        nextSibling = el;
      }
    }

    findNearestEligibleFloorPet(targetX, targetY) {
      const candidates = [];
      if (this.placedItems.has("living_room_dog")) {
        const d = this.dog;
        const onFloor = d.baseY + (ITEM_BOTTOM_OFFSET.living_room_dog || 17) > WINDOW_SILL_Y + 14;
        if (onFloor && d.state !== "climb_ladder" && !d.activeTentKey && !d.activeBowlKey) {
          candidates.push({
            id: "living_room_dog",
            entity: d,
            isDog: true,
            dist: Math.hypot(d.x - targetX, d.baseY - targetY)
          });
        }
      }
      GROUND_INTERACT_PETS.forEach((pid) => {
        if (pid === "living_room_dog" || !this.placedItems.has(pid)) return;
        const a = this.animals[pid];
        if (!a || a.state === "climb_ladder" || a.state === "jump_arc" || a.activeTentKey || a.activeBowlKey) {
          return;
        }
        const onFloor = a.y + (ITEM_BOTTOM_OFFSET[pid] || 0) > WINDOW_SILL_Y + 14;
        if (!onFloor) return;
        candidates.push({
          id: pid,
          entity: a,
          isDog: false,
          dist: Math.hypot(a.x - targetX, a.y - targetY)
        });
      });
      if (candidates.length === 0) return null;
      candidates.sort((c1, c2) => c1.dist - c2.dist);
      return candidates[0];
    }

    inviteNearestPetToBowl(bowl) {
      if (!bowl || this.bowlOccupants.get(bowl.key)) return null;
      const picked = this.findNearestEligibleFloorPet(bowl.x, bowl.y);
      if (!picked || !this.claimBowl(bowl.key, picked.entity)) return null;
      const mode = Math.random() < 0.5 ? "eat" : "drink";
      const spot = this.getBowlDrinkSpot(bowl, picked.id, picked.entity.x, mode);
      const ent = picked.entity;
      ent.bowlMode = mode;
      ent.pendingPath = [];
      ent.pathQueue = [];
      ent.targetX = spot.x;
      ent.targetY = spot.y;
      ent.moveDir = spot.x >= ent.x ? 1 : -1;
      ent.nextActionAfterWalk = "drink_water";
      ent.state = "walk";
      return { id: picked.id, mode };
    }

    inviteNearestPetToTent(tent) {
      if (!tent || this.isTentOccupied(tent.key)) return null;
      const picked = this.findNearestEligibleFloorPet(tent.x, tent.y);
      if (!picked || !this.claimTent(tent.key, picked.entity)) return null;
      this.startTentEntryPath(picked.entity, picked.id, tent, picked.isDog);
      return picked.id;
    }

    updateDeskSnapHighlight(activeDeskEl = null) {
      if (!this.svg) return;
      this.svg.querySelectorAll('[data-part="desk-snap-highlight"]').forEach((line) => {
        const owner = line.closest('[data-item-id="wooden_tea_table"]');
        line.setAttribute("opacity", owner && owner === activeDeskEl ? "0.95" : "0");
      });
    }

    getPropsRestingOnDesk(deskX, deskY) {
      if (!this.svg) return [];
      const topY = deskY - DESK_TOP_SURFACE_OFFSET;
      const attached = [];
      const seen = new Set();

      const inspectNode = (node, isExtra) => {
        if (!node || node.style.display === "none") return;
        const itemId = node.getAttribute("data-item-id");
        if (!itemId || !DESK_SNAP_ELIGIBLE_PROPS.has(itemId)) return;
        const instanceId = node.getAttribute("data-instance-id") || null;
        const key = isExtra ? `extra:${instanceId}` : `primary:${itemId}`;
        if (seen.has(key)) return;

        const tf = node.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return;
        const px = parseFloat(m[1]);
        const py = parseFloat(m[2]);
        if (Math.abs(px - deskX) <= 44 && Math.abs(py - topY) <= 6) {
          seen.add(key);
          attached.push({
            el: node,
            itemId,
            instanceId,
            isExtra,
            dx: px - deskX,
            dy: py - deskY
          });
        }
      };

      DESK_SNAP_ELIGIBLE_PROPS.forEach((pid) => {
        if (this.placedItems.has(pid)) {
          inspectNode(this.svg.querySelector(`#prop-${pid}`), false);
        }
      });
      this.svg.querySelectorAll(".extra-instance-prop").forEach((node) => {
        inspectNode(node, true);
      });

      return attached;
    }

    moveAttachedDeskProps(attachedList, deskX, deskY, persist = false) {
      if (!Array.isArray(attachedList) || attachedList.length === 0) return;
      let movedAnyLamp = false;

      attachedList.forEach((p) => {
        const nextX = deskX + p.dx;
        const nextY = deskY + p.dy;
        p.el.setAttribute("transform", `translate(${nextX.toFixed(1)}, ${nextY.toFixed(1)})`);

        if (!p.isExtra && this.animals[p.itemId]) {
          this.animals[p.itemId].x = nextX;
          this.animals[p.itemId].y = nextY;
        } else if (p.isExtra && p.instanceId && this.extraAnimalStates.has(p.instanceId)) {
          const st = this.extraAnimalStates.get(p.instanceId);
          st.x = nextX;
          st.y = nextY;
        }

        if (persist && appStorage) {
          if (p.isExtra && p.instanceId) {
            appStorage.setInstancePosition(p.instanceId, nextX, nextY);
          } else {
            appStorage.setItemPosition(p.itemId, nextX, nextY);
          }
        }

        if (LAMP_ITEM_IDS.has(p.itemId)) {
          movedAnyLamp = true;
        }
      });

      if (movedAnyLamp) {
        this.syncRoomLightingOverlay();
      }
    }

    /**
     * [허공 부양 금지 공통 엔진]
     * 동물별 허용된 착지 가능 지점(4각 창틀 선, 나뭇가지/횃대, 캣타워, 쳇바퀴, 방석, 바닥) 중
     * 현재 좌표(rawX, rawY)에서 가장 가까운 유효 안착 좌표를 반환합니다.
     */
    resolveValidLandingPosition(rawX, rawY, itemId) {
      const clamped = this.clampPositionForItem(rawX, rawY, itemId);
      if (!ALL_LIVING_PETS.has(itemId)) {
        return clamped;
      }

      const bottomOffset = ITEM_BOTTOM_OFFSET[itemId] || 0;
      const btn = this.getFocusButtonSvgMetrics();
      const minFloorAnchorY = FLOOR_MIN_Y - bottomOffset;
      const maxFloorAnchorY = Math.max(minFloorAnchorY + 24, btn.topY - 22 - bottomOffset);

      const hasCushion = this.placedItems.has("beige_cushion");
      const cushionPos = hasCushion ? this.getCurrentItemPosition("beige_cushion") : null;

      // -----------------------------------------------------------------------
      // [1-A] 바닥 전용 고정 동물 (거북이):
      //       사다리·창틀 선반·창문 위로 절대 올라가지 않고 거실 바닥 및 바닥 방석 위에서만 이동·휴식
      // -----------------------------------------------------------------------
      if (FLOOR_ONLY_PETS.has(itemId)) {
        if (cushionPos && cushionPos.y >= 168) {
          const cushY = cushionPos.y - 2;
          const cushX = Math.max(cushionPos.x - 22, Math.min(cushionPos.x + 22, clamped.x));
          if (Math.hypot(clamped.x - cushX, clamped.y - cushY) <= 36) {
            return { x: cushX, y: cushY };
          }
        }
        const floorY = Math.max(minFloorAnchorY, Math.min(maxFloorAnchorY, clamped.y));
        return this.clampPositionForItem(clamped.x, floorY, itemId);
      }

      // -----------------------------------------------------------------------
      // [1-B] 지상 + 사다리↔창틀 선반 그룹 (강아지, 웰시코기, 토끼, 햄스터, 고슴도치):
      //       거실 바닥·방석(및 햄스터 쳇바퀴) + 창틀 선반(WINDOW_SILL_Y) 라인에서만 안정적으로 안착
      // -----------------------------------------------------------------------
      if (GROUND_LADDER_PETS.has(itemId)) {
        const candidates = [];
        const sillBar = WINDOW_HORIZONTAL_BARS.find((b) => b.y === WINDOW_SILL_Y);
        if (sillBar) {
          const sx = Math.max(sillBar.walkMinX, Math.min(sillBar.walkMaxX, clamped.x));
          candidates.push({ x: sx, y: WINDOW_SILL_Y - bottomOffset });
        }
        if (itemId === "hamster_friend" && this.placedItems.has("hamster_wheel")) {
          this.getAllPlacedInstancesOf("hamster_wheel").forEach((wp) => {
            if (Math.hypot(clamped.x - wp.x, clamped.y - (wp.y - 13)) <= 32) {
              candidates.push({ x: wp.x, y: wp.y - 13 });
            }
          });
        }
        if (cushionPos && cushionPos.y >= 168) {
          const cushY = itemId === "living_room_dog" ? cushionPos.y - 10 : cushionPos.y - 2;
          const cushX = Math.max(cushionPos.x - 22, Math.min(cushionPos.x + 22, clamped.x));
          if (Math.hypot(clamped.x - cushX, clamped.y - cushY) <= 36) {
            candidates.push({ x: cushX, y: cushY });
          }
        }
        const floorY = Math.max(minFloorAnchorY, Math.min(maxFloorAnchorY, clamped.y));
        candidates.push({ x: clamped.x, y: floorY });

        let best = candidates[0];
        let bestDist = Infinity;
        for (const c of candidates) {
          const d = Math.hypot(c.x - clamped.x, c.y - clamped.y);
          if (d < bestDist) {
            bestDist = d;
            best = c;
          }
        }
        return this.clampPositionForItem(best.x, best.y, itemId);
      }

      // -----------------------------------------------------------------------
      // [2] 비행/고지대 그룹 (왕관앵무, 밤샘 아기 부엉이):
      //     멈춰서 쉬거나 잘 때는 반드시 4각 창틀(윗틀·중간창살·아래창틀), 벽면 나뭇가지, 원목 새 횃대 중 가장 가까운 곳에 발을 붙이고 착지
      // -----------------------------------------------------------------------
      if (FLYER_PETS.has(itemId)) {
        const perches = [];

        this.getAllPlacedInstancesOf("wall_wood_branch").forEach((bp) => {
          const isLeftWall = bp.x < VIEWBOX_W / 2;
          const minX = isLeftWall ? bp.x - 29 : bp.x - 36;
          const maxX = isLeftWall ? bp.x + 36 : bp.x + 29;
          const bx = Math.max(minX, Math.min(maxX, clamped.x));
          perches.push({ x: bx, y: bp.y - 5.5, exactY: true });
        });
        this.getAllPlacedInstancesOf("wooden_bird_perch").forEach((pp) => {
          const px = Math.max(pp.x - 32, Math.min(pp.x + 32, clamped.x));
          perches.push({ x: px, y: pp.y - 53.5, exactY: true });
        });
        for (const bar of WINDOW_HORIZONTAL_BARS) {
          const bx = Math.max(bar.walkMinX, Math.min(bar.walkMaxX, clamped.x));
          perches.push({ x: bx, y: bar.y - bottomOffset, exactY: false });
        }

        let best = perches[0];
        let bestDist = Infinity;
        for (const p of perches) {
          const d = Math.hypot(p.x - clamped.x, p.y - clamped.y);
          if (d < bestDist) {
            bestDist = d;
            best = p;
          }
        }

        const safeX = this.clampPositionForItem(best.x, best.y, itemId).x;
        return {
          x: safeX,
          y: best.exactY ? best.y : this.clampPositionForItem(safeX, best.y, itemId).y
        };
      }

      // -----------------------------------------------------------------------
      // [3] 고양이 2종 & 햄스터 (CLIMBER_PETS):
      //     바닥 영역 + 4각 창틀(윗틀·중간창살·아래창틀) + 전용 가구(캣타워, 방석, 쳇바퀴)
      // -----------------------------------------------------------------------
      const candidates = [];

      // 3-A. 4각 창틀 3단 가로선 (발끝/배 밑선이 창틀 선에 정확히 맞닿도록 y = bar.y - bottomOffset)
      for (const bar of WINDOW_HORIZONTAL_BARS) {
        const bx = Math.max(bar.walkMinX, Math.min(bar.walkMaxX, clamped.x));
        candidates.push({ x: bx, y: bar.y - bottomOffset });
      }

      // 3-B. 고양이 전용: 모든 중복 배치 미니 원목 캣타워 1·2·3단 독립 발판
      if (
        (itemId === "window_cat" || itemId === "tuxedo_cat") &&
        this.placedItems.has("mini_cat_tower")
      ) {
        this.getAllPlacedInstancesOf("mini_cat_tower").forEach((tp) => {
          candidates.push({ x: tp.x - 12, y: tp.y - 94 }); // 3층 꼭대기 둥지
          candidates.push({ x: tp.x + 17, y: tp.y - 60 }); // 2층 우측 발판
          candidates.push({ x: tp.x - 17, y: tp.y - 28 }); // 1층 좌측 발판
        });
      }

      // 3-C. 햄스터 전용: 모든 중복 배치 우드 햄스터 쳇바퀴
      if (itemId === "hamster_friend" && this.placedItems.has("hamster_wheel")) {
        this.getAllPlacedInstancesOf("hamster_wheel").forEach((wp) => {
          if (Math.hypot(clamped.x - wp.x, clamped.y - (wp.y - 13)) <= 32) {
            candidates.push({ x: wp.x, y: wp.y - 13 });
          }
        });
      }

      // 3-D. 모든 중복 배치 베이지 방석·소파·텐트 휴식 스팟
      this.getAllPlacedInstancesOf("beige_cushion").forEach((cp) => {
        if (cp.y >= 168) {
          const cx = Math.max(cp.x - 22, Math.min(cp.x + 22, clamped.x));
          candidates.push({ x: cx, y: cp.y - 2 });
        }
      });

      // 3-E. 바닥 영역 (이미 바닥에 있으면 그 자리 유지, 벽 허공이면 바닥 시작선 후보 추가)
      const floorY = Math.max(minFloorAnchorY, Math.min(maxFloorAnchorY, clamped.y));
      candidates.push({ x: clamped.x, y: floorY });

      let best = candidates[0];
      let bestDist = Infinity;
      for (const c of candidates) {
        const d = Math.hypot(c.x - clamped.x, c.y - clamped.y);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }

      return this.clampPositionForItem(best.x, best.y, itemId);
    }

    /**
     * 현재 동물이 빈 벽 허공이 아닌 유효한 지지대(창틀/가구/바닥) 위에 안착해 있는지 검사합니다.
     */
    isOnValidRestingSurface(x, y, itemId) {
      if (!ALL_LIVING_PETS.has(itemId)) return true;
      const resolved = this.resolveValidLandingPosition(x, y, itemId);
      return Math.hypot(resolved.x - x, resolved.y - y) <= 4.5;
    }

    updateSnapGuidesVisual(snappedBar, curX, magneticGuideY = null) {
      if (!this.svg) return;
      const guideH = this.svg.querySelector("#snap-guide-h");
      const guideDot = this.svg.querySelector("#snap-guide-dot");
      const magGuideH = this.svg.querySelector("#magnetic-align-guide-h");

      if (magGuideH) {
        if (magneticGuideY !== null && !snappedBar) {
          const yStr = Number(magneticGuideY).toFixed(1);
          magGuideH.setAttribute("y1", yStr);
          magGuideH.setAttribute("y2", yStr);
          magGuideH.setAttribute("opacity", "1");
        } else {
          magGuideH.setAttribute("opacity", "0");
        }
      }

      if (guideH) {
        if (snappedBar) {
          guideH.setAttribute("x1", String(snappedBar.guideX1));
          guideH.setAttribute("x2", String(snappedBar.guideX2));
          guideH.setAttribute("y1", String(snappedBar.y));
          guideH.setAttribute("y2", String(snappedBar.y));
          guideH.setAttribute("opacity", "0.92");
        } else {
          guideH.setAttribute("opacity", "0");
        }
      }

      if (guideDot) {
        if (snappedBar) {
          guideDot.setAttribute("cx", String(curX));
          guideDot.setAttribute("cy", String(snappedBar.y));
          guideDot.setAttribute("opacity", "0.95");
        } else {
          guideDot.setAttribute("opacity", "0");
        }
      }
    }

    applyLampLitVisual(isLit, itemId = "stand_lamp", instanceId = null, skipOverlaySync = false) {
      const lit = Boolean(isLit);
      if (itemId === "stand_lamp" && !instanceId) {
        this.lampLit = lit;
      }
      if (!this.svg) return;

      let targetRoot = null;
      if (instanceId) {
        targetRoot = this.svg.querySelector(`[data-instance-id="${instanceId}"]`);
        if (!targetRoot && appStorage && appStorage.getPrimaryInstanceId?.(itemId) === instanceId) {
          targetRoot = this.svg.querySelector(`#prop-${itemId}`);
        }
      } else {
        targetRoot = this.svg.querySelector(`#prop-${itemId}`);
      }
      if (!targetRoot) return;

      targetRoot.dataset.lampLit = String(lit);
      if (itemId === "stand_lamp") {
        const glowGroup = targetRoot.querySelector('[data-part="lamp-glow-group"]');
        const shadePath = targetRoot.querySelector('[data-part="lamp-shade-path"]');
        if (glowGroup) glowGroup.style.opacity = lit ? "1" : "0";
        if (shadePath) shadePath.setAttribute("fill", lit ? "#FFF2B8" : "#FEF9F1");
      } else {
        const glowEl = targetRoot.querySelector(`[data-part="light-glow-${itemId}"]`);
        if (glowEl) {
          glowEl.style.opacity = lit ? "1" : "0";
        }

        if (itemId === "cloud_wall_lamp") {
          const body = targetRoot.querySelector('[data-part="light-body-cloud_wall_lamp"]');
          if (body) body.setAttribute("fill", lit ? "#FFF6C8" : "#FEF9F1");
        } else if (itemId === "crescent_mood_lamp") {
          const body = targetRoot.querySelector('[data-part="light-body-crescent_mood_lamp"]');
          if (body) body.setAttribute("fill", lit ? "#FFE88E" : "#FEF9F1");
        } else if (itemId === "mushroom_stand_lamp") {
          const body = targetRoot.querySelector('[data-part="light-body-mushroom_stand_lamp"]');
          if (body) body.setAttribute("fill", lit ? "#FFF2B8" : "#FEF9F1");
        } else if (itemId === "starlight_garland") {
          const glass = targetRoot.querySelector('[data-part="light-body-starlight_garland"]');
          const flame = targetRoot.querySelector('[data-part="lantern-flame-starlight_garland"]');
          if (glass) glass.setAttribute("fill", lit ? "#FFF6C6" : "#FEF9F1");
          if (flame) flame.style.display = lit ? "block" : "none";
        } else if (itemId === "aroma_candle") {
          const flame = targetRoot.querySelector('[data-part="candle-flame-aroma_candle"]');
          if (flame) flame.style.display = lit ? "block" : "none";
        } else if (itemId === "mini_fireplace") {
          const flame = targetRoot.querySelector('[data-part="fireplace-flame-mini_fireplace"]');
          const back = targetRoot.querySelector('[data-part="fireplace-back-mini_fireplace"]');
          const hearthGlow = targetRoot.querySelector('[data-part="fireplace-hearth-glow"]');
          if (flame) flame.style.display = lit ? "block" : "none";
          if (back) back.setAttribute("fill", lit ? "#5C3B24" : "#4A3A30");
          if (hearthGlow) hearthGlow.setAttribute("opacity", lit ? "0.38" : "0");
        } else if (itemId === "glass_terrarium") {
          const backBg = targetRoot.querySelector('[data-part="terrarium-back-bg"]');
          const ledWash = targetRoot.querySelector('[data-part="terrarium-led-wash"]');
          const ledStrip = targetRoot.querySelector('[data-part="terrarium-led-strip"]');
          if (backBg) backBg.setAttribute("fill", lit ? "#F1F9F5" : "#E4EDE8");
          if (ledWash) ledWash.setAttribute("opacity", lit ? "0.78" : "0");
          if (ledStrip) {
            ledStrip.setAttribute("fill", lit ? "#FFF7C9" : "#F2F4EE");
            ledStrip.setAttribute("stroke", lit ? "none" : "#463E38");
          }
        }
      }

      if (!skipOverlaySync) {
        this.syncRoomLightingOverlay();
      }
    }

    syncAllLightsFromStorage() {
      if (!appStorage) return;
      const placedList = typeof appStorage.getPlacedInstances === "function" ? appStorage.getPlacedInstances() : [];
      const seenItemIds = new Set();
      placedList.forEach((inst) => {
        if (!LAMP_ITEM_IDS.has(inst.itemId)) return;
        seenItemIds.add(inst.itemId);
        this.applyLampLitVisual(appStorage.getLampLit(inst.itemId, inst.instanceId), inst.itemId, inst.instanceId, true);
      });
      LIGHT_ITEM_IDS.forEach((id) => {
        if (!seenItemIds.has(id)) {
          this.applyLampLitVisual(appStorage.getLampLit(id, null), id, null, true);
        }
      });
      this.syncRoomLightingOverlay();
    }

    getCurrentItemPosition(itemId) {
      if (itemId === "living_room_dog") {
        return { x: this.dog.x, y: this.dog.baseY };
      }
      if (this.animals[itemId]) {
        return { x: this.animals[itemId].x, y: this.animals[itemId].y };
      }
      return appStorage.getItemPosition(itemId);
    }

    /**
     * 동일 소품이 여러 개 중복 배치된 경우 모든 고유 instanceId의 좌표를 반환합니다.
     */
    getAllPlacedInstancesOf(itemId) {
      if (!this.placedItems.has(itemId) || !appStorage) return [];
      const list =
        typeof appStorage.getPlacedInstancesByItem === "function"
          ? appStorage.getPlacedInstancesByItem(itemId)
          : [];
      if (list.length > 0) {
        return list.map((inst) => {
          const clamped = this.clampPositionForItem(inst.x, inst.y, itemId);
          return { instanceId: inst.instanceId, x: clamped.x, y: clamped.y };
        });
      }
      const pos = this.getCurrentItemPosition(itemId);
      const clamped = this.clampPositionForItem(pos.x, pos.y, itemId);
      return [{ instanceId: `primary_${itemId}`, x: clamped.x, y: clamped.y }];
    }

    /**
     * 후보 좌석/발판 목록 중 다른 동물이 이미 점유(또는 이동 목표) 중인 자리를 피해 비어 있는 자리를 우선 선택합니다.
     */
    pickAvailableTargetSpot(spots, selfState = null, radius = 18) {
      if (!Array.isArray(spots) || spots.length === 0) return null;
      const others = [];
      if (this.placedItems.has("living_room_dog") && this.dog && this.dog !== selfState) {
        others.push({ x: this.dog.x, y: this.dog.baseY, tx: this.dog.targetX, ty: this.dog.targetY });
      }
      Object.entries(this.animals || {}).forEach(([id, st]) => {
        if (!st || st === selfState || !this.placedItems.has(id)) return;
        others.push({ x: st.x, y: st.y, tx: st.targetX, ty: st.targetY });
      });
      if (this.extraAnimalStates) {
        this.extraAnimalStates.forEach((st) => {
          if (!st || st === selfState) return;
          others.push({
            x: st.x,
            y: st.baseY !== undefined ? st.baseY : st.y,
            tx: st.targetX,
            ty: st.targetY
          });
        });
      }

      const unoccupied = spots.filter((sp) => {
        return !others.some((o) => {
          const dCur = Math.hypot(o.x - sp.x, o.y - sp.y);
          const dTgt =
            typeof o.tx === "number" && typeof o.ty === "number"
              ? Math.hypot(o.tx - sp.x, o.ty - sp.y)
              : Infinity;
          return dCur <= radius || dTgt <= radius;
        });
      });

      const pool = unoccupied.length > 0 ? unoccupied : spots;
      return pool[Math.floor(Math.random() * pool.length)];
    }

    bindDragAndTapEvents() {
      if (!this.svg) return;

      // 1번 원본 개체만 바인딩 (.extra-instance-prop 복제 개체는 bindExtraInstanceDrag에서 instanceId 기준으로 단독 처리)
      this.svg.querySelectorAll(".draggable-prop:not(.extra-instance-prop)").forEach((el) => {
        el.addEventListener("pointerdown", (e) => {
          if (e.button && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();

          const itemId = el.getAttribute("data-item-id");
          const isPlacedNow =
            itemId === "lovebird_pair_mate"
              ? this.placedItems.has("lovebird_pair")
              : this.placedItems.has(itemId);
          if (!itemId || !isPlacedNow) return;

          // 이전 드래그 상태가 남아있다면 즉시 정리해 엉뚱한 개체 간섭 차단
          if (this.dragState && this.dragState.el && this.dragState.el !== el) {
            this.dragState.el.classList.remove("is-dragging");
            this.dragState.el.style.cursor = "grab";
            this.dragState = null;
          }

          try {
            el.setPointerCapture(e.pointerId);
          } catch (_) {}

          // 실제 렌더링된 DOM 좌표 우선 사용으로 잡는 순간 순간이동 방지
          const tfStr = el.getAttribute("transform") || "";
          const tfMatch = tfStr.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
          const curPos = tfMatch
            ? { x: parseFloat(tfMatch[1]), y: parseFloat(tfMatch[2]) }
            : this.getCurrentItemPosition(itemId);
          const startSvg = this.clientToSvgPoint(e.clientX, e.clientY);

          this.dragState = {
            pointerId: e.pointerId,
            itemId,
            isExtraInstance: false,
            el,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startSvgX: startSvg.x,
            startSvgY: startSvg.y,
            originX: curPos.x,
            originY: curPos.y,
            currentX: curPos.x,
            currentY: curPos.y,
            snappedBar: null,
            isDragging: false
          };

          el.style.cursor = "grabbing";
        });

        el.addEventListener("pointermove", (e) => {
          if (
            !this.dragState ||
            this.dragState.isExtraInstance ||
            this.dragState.el !== el ||
            this.dragState.pointerId !== e.pointerId
          ) {
            return;
          }

          const distPx = Math.hypot(
            e.clientX - this.dragState.startClientX,
            e.clientY - this.dragState.startClientY
          );

          if (!this.dragState.isDragging && distPx >= 7) {
            this.dragState.isDragging = true;
            el.classList.add("is-dragging");
            this.hideSpeechBubble();
            if (this.dragState.itemId === "rattan_basket") {
              this.evictPetFromCotToFloor();
            } else if (this.cotOccupantKey === this.dragState.itemId) {
              this.releasePetCot(this.dragState.itemId);
            }
            if (this.dragState.itemId === "ceramic_bowl") {
              this.evictBowlOccupant(this.getPropKey(el, "ceramic_bowl"));
            }
            if (this.dragState.itemId === "goldfish_bowl") {
              this.evictFishbowlOccupant(this.getPropKey(el, "goldfish_bowl"));
            }
            if (this.dragState.itemId === "wall_wood_branch" || this.dragState.itemId === "wooden_bird_perch") {
              this.evictPerchOccupantsByTypeAndEl(this.dragState.itemId, el);
            }
            if (this.animals[this.dragState.itemId]?.activeFishbowlKey) {
              this.releaseFishbowl(this.animals[this.dragState.itemId]);
            }
            if (this.dragState.itemId === "wooden_tea_table") {
              this.dragState.attachedDeskProps = this.getPropsRestingOnDesk(
                this.dragState.originX,
                this.dragState.originY
              );
            }
            if (this.dragState.itemId === "living_room_dog") {
              this.releaseLadder(this.dog);
              this.releaseBowl(this.dog);
              this.releaseTent(this.dog);
            } else if (this.animals[this.dragState.itemId]) {
              const petEnt = this.animals[this.dragState.itemId];
              this.releaseLadder(petEnt);
              this.leavePerch(petEnt);
              this.releaseBowl(petEnt);
              this.releaseTent(petEnt);
            }
          }

          if (this.dragState.isDragging) {
            const curSvg = this.clientToSvgPoint(e.clientX, e.clientY);
            const rawX = this.dragState.originX + (curSvg.x - this.dragState.startSvgX);
            const rawY = this.dragState.originY + (curSvg.y - this.dragState.startSvgY);
            const snapped = this.snapAndClampSvgPosition(
              rawX,
              rawY,
              this.dragState.itemId,
              el
            );

            const dx = snapped.x - this.dragState.currentX;
            this.dragState.currentX = snapped.x;
            this.dragState.currentY = snapped.y;
            this.dragState.snappedBar = snapped.snappedBar;

            this.updateSnapGuidesVisual(snapped.snappedBar, snapped.x, snapped.magneticGuideY);
            this.updateDeskSnapHighlight(snapped.snappedDeskEl || null);

            const id = this.dragState.itemId;
            if (id === "living_room_dog") {
              this.dog.x = snapped.x;
              this.dog.baseY = snapped.y;
              this.dog.y = snapped.y;
              this.dog.targetX = snapped.x;
              this.dog.targetY = snapped.y;
              if (Math.abs(dx) > 0.8) this.dog.moveDir = dx > 0 ? 1 : -1;
              this.dog.state = "idle";
              el.setAttribute(
                "transform",
                `translate(${snapped.x.toFixed(1)}, ${snapped.y.toFixed(1)})`
              );
              if (id === "wall_wood_branch") {
                this.applyWallBranchFlip(el, snapped.x);
              }
            } else if (this.animals[id]) {
              const a = this.animals[id];
              a.x = snapped.x;
              a.y = snapped.y;
              a.targetX = snapped.x;
              a.targetY = snapped.y;
              if (Math.abs(dx) > 0.8 && a.moveDir !== undefined) {
                a.moveDir = dx > 0 ? 1 : -1;
              }
              if (id !== "goldfish_bowl") {
                a.state = "idle";
                a.jumpProgress = 0;
              }
              el.setAttribute(
                "transform",
                `translate(${snapped.x.toFixed(1)}, ${snapped.y.toFixed(1)})`
              );
              if (id === "wall_wood_branch") {
                this.applyWallBranchFlip(el, snapped.x);
              }
            } else {
              el.setAttribute(
                "transform",
                `translate(${snapped.x.toFixed(1)}, ${snapped.y.toFixed(1)})`
              );
              if (id === "wall_wood_branch") {
                this.applyWallBranchFlip(el, snapped.x);
              }
              if (this.dragState.attachedDeskProps && this.dragState.attachedDeskProps.length > 0) {
                this.moveAttachedDeskProps(this.dragState.attachedDeskProps, snapped.x, snapped.y, false);
              }
              if (id === "cozy_tent_house") {
                this.moveTentOccupantWithTent(this.getPropKey(el, "cozy_tent_house"), snapped.x, snapped.y, false);
                this.syncTentFrontOverlays(performance.now() / 1000);
              }
              if (id === "fabric_pet_tunnel") {
                this.evictTunnelOccupant(this.getPropKey(el, "fabric_pet_tunnel"));
                this.syncTentFrontOverlays(performance.now() / 1000);
              }
              if (LAMP_ITEM_IDS.has(id)) {
                this.syncRoomLightingOverlay();
              }
            }
          }
        });

        const finishPointer = (e) => {
          if (
            !this.dragState ||
            this.dragState.isExtraInstance ||
            this.dragState.el !== el ||
            this.dragState.pointerId !== e.pointerId
          ) {
            return;
          }
          const state = this.dragState;
          this.dragState = null;

          this.updateSnapGuidesVisual(null, 0, null);
          this.updateDeskSnapHighlight(null);

          try {
            el.releasePointerCapture(e.pointerId);
          } catch (_) {}
          el.classList.remove("is-dragging");
          el.style.cursor = "grab";

          if (state.isDragging) {
            if (ALL_LIVING_PETS.has(state.itemId)) {
              const landPos = this.resolveValidLandingPosition(
                state.currentX,
                state.currentY,
                state.itemId
              );
              appStorage.setItemPosition(state.itemId, landPos.x, landPos.y);
              const snapDist = Math.hypot(
                landPos.x - state.currentX,
                landPos.y - state.currentY
              );

              if (state.itemId === "living_room_dog") {
                this.dog.nextActionAfterWalk = null;
                this.dog.userHoldTimer = 2.0;
                if (snapDist > 2) {
                  this.dog.settleActive = true;
                  this.dog.settleStartX = state.currentX;
                  this.dog.settleStartY = state.currentY;
                  this.dog.settleTargetX = landPos.x;
                  this.dog.settleTargetY = landPos.y;
                  this.dog.settleProgress = 0;
                  this.dog.state = "idle";
                  this.dog.stateTimer = 2.5 + Math.random() * 2.0;
                } else {
                  this.dog.x = landPos.x;
                  this.dog.baseY = landPos.y;
                  this.dog.y = landPos.y;
                  this.dog.targetX = landPos.x;
                  this.dog.targetY = landPos.y;
                  this.dog.settleActive = false;
                  this.dog.state = "idle";
                  this.dog.stateTimer = 2.5 + Math.random() * 2.0;
                }
              } else if (this.animals[state.itemId]) {
                const a = this.animals[state.itemId];
                if (a.activeTunnelKey) this.releaseTunnel(a);
                a.nextActionAfterWalk = null;
                a.nextActionAfterJump = null;
                a.userHoldTimer = 2.0;
                const perchedSlot = FLYER_PETS.has(state.itemId)
                  ? this.tryAttachDroppedBirdToPerch(a, state.itemId, landPos.x, landPos.y)
                  : null;
                if (perchedSlot) {
                  a.x = perchedSlot.x;
                  a.y = perchedSlot.y;
                  a.targetX = perchedSlot.x;
                  a.targetY = perchedSlot.y;
                  if (a.perchFaceDir) a.moveDir = a.perchFaceDir;
                  a.state = "idle";
                  a.stateTimer = 3.2 + Math.random() * 2.2;
                  el.setAttribute("transform", `translate(${perchedSlot.x.toFixed(1)}, ${perchedSlot.y.toFixed(1)})`);
                  appStorage.setItemPosition(state.itemId, perchedSlot.x, perchedSlot.y);
                } else if (snapDist > 2) {
                  a.startX = state.currentX;
                  a.startY = state.currentY;
                  a.targetX = landPos.x;
                  a.targetY = landPos.y;
                  if (Math.abs(landPos.x - state.currentX) > 2) {
                    a.moveDir = landPos.x >= state.currentX ? 1 : -1;
                  }
                  a.jumpProgress = 0;
                  a.jumpDuration = state.itemId === "cockatiel_bird" ? 0.42 : 0.32;
                  a.state = state.itemId === "cockatiel_bird" ? "fly" : "jump_arc";
                } else {
                  a.x = landPos.x;
                  a.y = landPos.y;
                  a.targetX = landPos.x;
                  a.targetY = landPos.y;
                  a.state = "idle";
                  a.stateTimer = 2.5 + Math.random() * 2.0;
                }
              }
            } else {
              appStorage.setItemPosition(state.itemId, state.currentX, state.currentY);
              if (state.attachedDeskProps && state.attachedDeskProps.length > 0) {
                this.moveAttachedDeskProps(state.attachedDeskProps, state.currentX, state.currentY, true);
              }
              if (state.itemId === "cozy_tent_house") {
                this.moveTentOccupantWithTent(this.getPropKey(el, "cozy_tent_house"), state.currentX, state.currentY, true);
                this.syncTentFrontOverlays(performance.now() / 1000);
              }
              if (state.itemId === "fabric_pet_tunnel") {
                this.evictTunnelOccupant(this.getPropKey(el, "fabric_pet_tunnel"));
                this.syncTentFrontOverlays(performance.now() / 1000);
                this.syncTentAndPetDepthOrder();
              }
              if (LAMP_ITEM_IDS.has(state.itemId)) {
                this.syncRoomLightingOverlay();
              }
              if (FLOOR_YSORT_LAMP_IDS.has(state.itemId) || state.itemId === "wooden_tea_table") {
                this.syncTentAndPetDepthOrder();
              }
            }
          } else {
            if (state.itemId === "living_room_dog") {
              this.triggerDogInteraction(null, el);
            } else {
              this.triggerPropInteraction(state.itemId, el);
            }
          }
        };

        el.addEventListener("pointerup", finishPointer);
        el.addEventListener("pointercancel", finishPointer);
        el.addEventListener("lostpointercapture", finishPointer);
      });
    }

    syncPositionsFromStorage() {
      if (!this.svg || !appStorage) return;

      this.syncAllLightsFromStorage();

      // 벽면 나뭇가지 및 원목 새 횃대 위치를 먼저 읽어 왕관앵무 초기/배치 착지 좌표를 정확히 정렬
      const branchStored = this.placedItems.has("wall_wood_branch")
        ? this.clampPositionForItem(
            appStorage.getItemPosition("wall_wood_branch").x,
            appStorage.getItemPosition("wall_wood_branch").y,
            "wall_wood_branch"
          )
        : null;
      const perchStored = this.placedItems.has("wooden_bird_perch")
        ? this.clampPositionForItem(
            appStorage.getItemPosition("wooden_bird_perch").x,
            appStorage.getItemPosition("wooden_bird_perch").y,
            "wooden_bird_perch"
          )
        : null;

      ALL_PROP_IDS.forEach((id) => {
        const el = this.svg.querySelector(`#prop-${id}`);
        if (!el) return;
        const rawPos = appStorage.getItemPosition(id);
        let pos = this.clampPositionForItem(rawPos.x, rawPos.y, id);

        // 기존에 화면 최상단 경계까지 끌려 올라간 벽면 나뭇가지가 있다면 앵무새 착지 공간이 확보된 클램프 좌표로 동기화 + 좌/우 벽 자동 반전
        if (id === "wall_wood_branch") {
          if (Math.abs(pos.x - rawPos.x) > 0.5 || Math.abs(pos.y - rawPos.y) > 0.5) {
            appStorage.setItemPosition("wall_wood_branch", pos.x, pos.y);
          }
          this.applyWallBranchFlip(el, pos.x);
        }

        // 왕관앵무가 나뭇가지나 횃대와 겹쳐 있거나 함께 배치된 경우, 나무 윗면 선(발바닥 기준)에 정확히 올라앉도록 보정
        if (id === "cockatiel_bird" && this.placedItems.has("cockatiel_bird")) {
          if (
            branchStored &&
            (Math.hypot(rawPos.x - branchStored.x, rawPos.y - branchStored.y) <= 65 ||
              (Math.abs(rawPos.x - 158) <= 2 && Math.abs(rawPos.y - 122) <= 2))
          ) {
            const clampedX = this.clampPositionForItem(
              branchStored.x - 3,
              branchStored.y,
              "cockatiel_bird"
            ).x;
            pos = { x: clampedX, y: branchStored.y - 5.5 };
          } else if (
            perchStored &&
            Math.hypot(rawPos.x - perchStored.x, rawPos.y - (perchStored.y - 52)) <= 45
          ) {
            const clampedX = this.clampPositionForItem(
              perchStored.x - 3,
              perchStored.y,
              "cockatiel_bird"
            ).x;
            pos = { x: clampedX, y: perchStored.y - 53.5 };
          }
        }

        // 모든 살아있는 동물이 빈 벽 허공에 떠 있지 않고 유효한 지지대(창틀·나뭇가지·횃대·캣타워·방석·바닥)에 안착하도록 보정
        if (ALL_LIVING_PETS.has(id) && this.placedItems.has(id)) {
          const landed = this.resolveValidLandingPosition(pos.x, pos.y, id);
          pos = landed;
        }

        if (this.animals[id]) {
          const a = this.animals[id];
          const isPlacedNow =
            id === "lovebird_pair_mate"
              ? this.placedItems.has("lovebird_pair")
              : this.placedItems.has(id);
          if (!isPlacedNow) {
            this.initializedAnimalPositions.delete(id);
          } else if (!this.initializedAnimalPositions.has(id)) {
            this.initializedAnimalPositions.add(id);
            if (id === "lovebird_pair_mate") {
              pos = { x: 184, y: WINDOW_MID_Y - 1.2 };
            }
            a.x = pos.x;
            a.y = pos.y;
            if (a.targetX !== undefined) a.targetX = pos.x;
            if (a.targetY !== undefined) a.targetY = pos.y;
            el.setAttribute("transform", `translate(${pos.x}, ${pos.y})`);
          }
          return;
        }
        if (this.dragState && this.dragState.isDragging && this.dragState.itemId === id) {
          return;
        }
        el.setAttribute("transform", `translate(${pos.x}, ${pos.y})`);
      });

      const hasDog = this.placedItems.has("living_room_dog");
      if (!hasDog) {
        this.initializedAnimalPositions.delete("living_room_dog");
      } else if (!this.initializedAnimalPositions.has("living_room_dog")) {
        const rawDogPos = appStorage.getItemPosition("living_room_dog");
        const dogPos = this.resolveValidLandingPosition(
          rawDogPos.x,
          rawDogPos.y,
          "living_room_dog"
        );
        this.initializedAnimalPositions.add("living_room_dog");
        this.dog.x = dogPos.x;
        this.dog.baseY = dogPos.y;
        this.dog.y = dogPos.y;
        this.dog.targetX = dogPos.x;
        this.dog.targetY = dogPos.y;
      }
    }

    setPlacedItems(placedItemIds) {
      const prevHadDog = this.placedItems.has("living_room_dog");
      this.placedItems = new Set(placedItemIds || []);
      if (!prevHadDog && this.placedItems.has("living_room_dog")) {
        const dogPos = appStorage.getItemPosition("living_room_dog");
        this.dog.x = dogPos.x;
        this.dog.baseY = dogPos.y;
        this.dog.y = dogPos.y;
      }
      this.syncPositionsFromStorage();
      this.applyPlacedItemsVisibility();
    }

    applyPlacedItemsVisibility() {
      if (!this.svg) return;

      const viewLayer = this.svg.querySelector("#window-view-layer");
      const sunbeamLayer = this.svg.querySelector("#window-sunbeam-layer");
      const darkGlowLayer = this.svg.querySelector("#window-dark-glow-layer");
      const activeViewId = getActiveWindowViewFromPlaced(this.placedItems);
      if (this.currentWindowViewId !== activeViewId || (darkGlowLayer && !darkGlowLayer.innerHTML)) {
        this.currentWindowViewId = activeViewId;
        if (viewLayer) {
          viewLayer.setAttribute("data-view-tone", getWindowViewTone(activeViewId));
          viewLayer.innerHTML = activeViewId
            ? getWindowViewSVGMarkup(activeViewId, "main_", true)
            : "";
        }
        if (sunbeamLayer) {
          sunbeamLayer.innerHTML = getWindowSunbeamOverlayMarkup(activeViewId, "main_", true);
        }
        if (darkGlowLayer) {
          darkGlowLayer.innerHTML = getWindowDarkAmbientGlowMarkup(activeViewId, "main_");
        }
      }

      ALL_PROP_IDS.forEach((id) => {
        const el = this.svg.querySelector(`#prop-${id}`);
        if (el) {
          // 알콩달콩 미니 앵무새 짝꿍(lovebird_pair_mate)은 lovebird_pair 배치 여부와 1:1 자동 연동
          const isPlaced =
            id === "lovebird_pair_mate"
              ? this.placedItems.has("lovebird_pair")
              : this.placedItems.has(id);
          el.style.display = isPlaced ? "block" : "none";
          if (!isPlaced && (id === "lovebird_pair" || id === "lovebird_pair_mate") && this.animals[id]) {
            this.leavePerch(this.animals[id]);
          }
          if (isPlaced && appStorage && typeof appStorage.getPrimaryInstanceId === "function") {
            const primaryInstId = appStorage.getPrimaryInstanceId(id);
            if (primaryInstId) {
              el.setAttribute("data-instance-id", primaryInstId);
            } else {
              el.removeAttribute("data-instance-id");
            }
            if (LAMP_ITEM_IDS.has(id)) {
              const isLit = appStorage.getLampLit(id, primaryInstId);
              this.applyLampLitVisual(isLit, id, primaryInstId);
            }
          } else {
            el.removeAttribute("data-instance-id");
          }
        }
      });

      const dogEl = this.svg.querySelector("#dog-character");
      if (dogEl) {
        dogEl.style.display = this.placedItems.has("living_room_dog") ? "block" : "none";
      }

      // 포근한 펫 코트가 배치 해제되었거나 점유 동물이 제거되면 즉시 안전하게 바닥 복귀 및 점유 해제
      if (this.cotOccupantKey) {
        if (!this.placedItems.has("rattan_basket")) {
          this.evictPetFromCotToFloor();
        } else if (!this.placedItems.has(this.cotOccupantKey)) {
          this.releasePetCot(this.cotOccupantKey);
        }
      }

      // 배치 해제된 횃대/나뭇가지·물그릇·티피 텐트의 점유 상태 안전 초기화
      this.cleanupUnplacedPerches();
      this.cleanupUnplacedBowls();
      this.cleanupUnplacedTents();
      this.syncTentFrontOverlays(0);

      this.renderExtraInstances();
      this.syncRoomLightingOverlay();
    }

    getDuplicateDogMarkup() {
      return `
        <g data-part="dog-visual">
          <!-- [A] 걷기 / 대기 / 배 깔고 앞발 꼼지락 / 기지개 포즈 그룹 -->
          <g data-part="dog-pose-active">
            <g data-part="dog-body-anim-wrap">
              <!-- 뒤쪽 원거리 다리 (BL, FL) — 원근감을 준 살짝 짧은 둥근 발끝 다리 -->
              <g data-part="dog-leg-bl">
                <path d="M-15.2 2.5 C-16.4 6.5, -16.2 10.6, -15.0 13.0 C-14.4 14.1, -11.6 14.1, -11.0 13.2 C-10.6 12.6, -11.2 11.7, -11.7 11.2 C-11.4 8.6, -11.0 5.6, -10.8 2.5 Z" fill="#EFE6D8" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
              </g>
              <g data-part="dog-leg-fl">
                <path d="M7.2 2.5 C6.8 6.4, 7.0 10.5, 7.8 13.0 C8.3 14.1, 11.2 14.1, 11.8 13.2 C12.2 12.6, 11.5 11.7, 11.0 11.2 C11.1 8.6, 11.4 5.6, 11.4 2.5 Z" fill="#EFE6D8" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round" />
              </g>

              <!-- 끝이 살짝 둥글고 도톰하게 면이 채워진 귀여운 강아지 꼬리 -->
              <path data-part="dog-tail" d="M-18.5 -4.5 C-24.5 -7.5, -28.5 -14.5, -25.8 -19.2 C-24.2 -21.8, -20.5 -21.2, -20.0 -18.2 C-19.6 -14.8, -19.0 -11.0, -16.8 -8.2 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />

              <!-- 포근한 강아지 몸통 + 따뜻한 베이지 등 털 음영 -->
              <path data-part="dog-torso" d="M-20.5 -3.5 C-21.5 -14, -9 -16.2, 8 -14.5 C18.5 -13.4, 22.5 -5.5, 20 3 C18 7.8, -16.8 8.2, -20.5 -3.5 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
              <path d="M-14 -13.2 C-5 -14.8, 5 -14.5, 11.5 -12.5 C10 -6.8, -1 -5.2, -11.5 -6.8 C-14.5 -8.5, -15.5 -11, -14 -13.2 Z" fill="#EFE2CE" opacity="0.72" />

              <!-- 앞쪽 근거리 다리 (BR, FR) — 몸통 허벅지·어깨에서 발끝으로 자연스럽게 이어지는 강아지 다리 -->
              <g data-part="dog-leg-br">
                <path d="M-11.2 1.2 C-12.4 5.5, -11.8 10.4, -10.4 13.8 C-9.8 15.1, -6.2 15.2, -5.3 14.2 C-4.8 13.5, -5.5 12.4, -6.3 11.9 C-5.8 9.2, -4.8 5.6, -4.2 1.4 Z" fill="#FEF9F1" stroke="none" />
                <path d="M-11.2 3.4 C-11.8 7.0, -11.5 10.8, -10.4 13.8 C-9.8 15.1, -6.2 15.2, -5.3 14.2 C-4.8 13.5, -5.5 12.4, -6.3 11.9 C-5.9 9.5, -5.3 6.8, -4.9 4.2" fill="none" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
              </g>
              <g data-part="dog-leg-fr">
                <path d="M11.6 1.2 C11.4 5.5, 11.8 10.4, 12.6 13.8 C13.1 15.1, 16.7 15.2, 17.6 14.2 C18.1 13.5, 17.3 12.4, 16.5 11.9 C16.7 9.2, 17.4 5.6, 17.8 1.2 Z" fill="#FEF9F1" stroke="none" />
                <path d="M11.8 4.0 C11.6 7.4, 11.9 10.8, 12.6 13.8 C13.1 15.1, 16.7 15.2, 17.6 14.2 C18.1 13.5, 17.3 12.4, 16.5 11.9 C16.7 9.4, 17.1 6.6, 17.4 3.4" fill="none" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
              </g>

              <!-- 포인트 테라코타 목줄 + 골드 방울 인식표 -->
              <path d="M9.5 -12.5 C12 -6.2, 16.5 -3.8, 20.5 -5.2" fill="none" stroke="#D97736" stroke-width="2.2" stroke-linecap="round" />
              <circle cx="16.4" cy="-3.8" r="2.5" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.15" />
              <circle cx="16.4" cy="-3.3" r="0.6" fill="#1F1E1D" />

              <!-- 둥글고 부드러운 기존 강아지 얼굴·주둥이 실루엣 + 업그레이드 디테일(귀 음영·눈빛·눈웃음) 유지 -->
              <g data-part="dog-head" transform="translate(18, -14)">
                <circle cx="2" cy="-2" r="12.5" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" />
                <!-- 부드럽게 처진 입체 귀 -->
                <g data-part="dog-ear">
                  <path d="M-5 -10 C-11 -9, -13 1, -7 4 C-3 5, -2 -3, -4 -8 Z" fill="#E6D6BE" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
                  <path d="M-7 -5.5 C-9.2 -3, -9.4 0.4, -7.4 1.8" fill="none" stroke="#C7B299" stroke-width="1.1" stroke-linecap="round" />
                </g>
                <!-- 눈 (깜빡임 / 터치 눈웃음 전환) -->
                <g data-part="dog-eye-wrap">
                  <ellipse data-part="dog-eye" cx="7" cy="-4" rx="1.65" ry="1.7" fill="#1F1E1D" />
                  <circle cx="6.5" cy="-4.6" r="0.5" fill="#FFFFFF" />
                </g>
                <path data-part="dog-eye-happy" d="M5 -3.8 Q7 -5.8 9 -3.8" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" style="display:none;" />
                <!-- 부드러운 둥근 코 + 미소 + 볼터치 -->
                <ellipse cx="14" cy="-1.5" rx="2.4" ry="1.85" fill="#1F1E1D" />
                <ellipse cx="13.4" cy="-2" rx="0.7" ry="0.45" fill="#FFFFFF" opacity="0.65" />
                <path d="M10 2.5 Q12 5 14 2.5" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round" />
                <ellipse cx="5" cy="1" rx="2.7" ry="1.5" fill="#F2B8A2" opacity="0.78" />
              </g>
            </g>
          </g>

          <!-- [B] 휴식(rest) 및 집중 진행 시 동그랗게 웅크려 잠자는 포즈 그룹 -->
          <g data-part="dog-pose-sleep" style="display:none;">
            <path d="M-24 12.5 C-26 -2, -12 -10.5, 8 -9.2 C23 -8.2, 29 2, 25 12.5 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
            <path d="M-15 -7 C-6 -9.2, 5 -8.5, 11 -5.8 C8 -1.2, -4 0, -14 -2 Z" fill="#EFE2CE" opacity="0.68" />
            <path d="M4 12.5 C2 2, 9 -5.2, 19 -4.2 C27 -3.2, 30 5, 26 12.5 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="round" />
            <path d="M10 -2.2 C5 0, 5 9.2, 10 10.2 C14.2 10.2, 14.2 2, 10 -2.2 Z" fill="#E6D6BE" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round" />
            <path d="M17.8 3.2 Q21 5.6 24.2 3.2" fill="none" stroke="#1F1E1D" stroke-width="1.45" stroke-linecap="round" />
            <circle cx="27.5" cy="6" r="1.95" fill="#1F1E1D" />
            <ellipse cx="18" cy="7.2" rx="2.7" ry="1.45" fill="#F2B8A2" opacity="0.78" />
            <path d="M-23 9.2 C-29 7.2, -30 2, -25 1" fill="none" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
          </g>
        </g>
        <g data-part="dog-sleep-zzz" style="display:none;">
          <text x="26" y="-10" fill="#1F1E1D" font-size="10" font-weight="600" font-family="sans-serif">z</text>
          <text x="34" y="-19" fill="#D97736" font-size="13" font-weight="700" font-family="sans-serif">Z</text>
        </g>
      `;
    }

    renderExtraInstances() {
      const petLayer = this.svg?.querySelector("#living-pets-occluder-group");
      const floorLayer = this.svg?.querySelector("#extra-floor-mats-layer") || petLayer;
      const furnitureLayer = this.svg?.querySelector("#extra-furniture-layer") || petLayer;
      const lampBackLayer = this.svg?.querySelector("#extra-shop-lamps-back-layer") || furnitureLayer;
      const deskSnappedLayer = this.svg?.querySelector("#desk-snapped-lamps-layer") || furnitureLayer;
      if (!petLayer || !appStorage || typeof appStorage.getPlacedInstances !== "function") return;

      const FLOOR_MAT_IDS = new Set(["beige_cushion", "wooden_tea_table"]);
      const getTargetLayer = (itemId) => {
        if (SHOP_LAMP_BACK_IDS.has(itemId)) return lampBackLayer;
        if (FLOOR_MAT_IDS.has(itemId)) return floorLayer;
        if (ALL_LIVING_PETS.has(itemId) || itemId === "cozy_tent_house" || itemId === "fabric_pet_tunnel" || FLOOR_YSORT_LAMP_IDS.has(itemId)) return petLayer;
        return furnitureLayer;
      };

      const allInstances = appStorage.getPlacedInstances();
      const seenCountByItem = {};
      const extraInstances = [];

      allInstances.forEach((inst) => {
        const count = seenCountByItem[inst.itemId] || 0;
        seenCountByItem[inst.itemId] = count + 1;
        if (count >= 1) {
          extraInstances.push({ inst, copyIndex: count });
          // 알콩달콩 미니 앵무새(lovebird_pair)는 2번째 이상 배치 시에도 항상 코랄 + 연노랑 1:1 쌍으로 생성
          if (inst.itemId === "lovebird_pair") {
            extraInstances.push({
              inst: {
                ...inst,
                instanceId: `${inst.instanceId}__mate`,
                itemId: "lovebird_pair_mate",
                x: Math.min(350, (inst.x || 190) + 18),
                y: inst.y,
                flipX: !inst.flipX
              },
              copyIndex: count
            });
          }
        }
      });

      // 기존 DOM 노드를 모든 레이어 전체에서 불변 instanceId 키로 인덱싱해 애니메이션 초기화 방지
      const existingById = new Map();
      const uniqueLayers = Array.from(
        new Set([lampBackLayer, floorLayer, deskSnappedLayer, furnitureLayer, petLayer])
      );
      uniqueLayers.forEach((lyr) => {
        Array.from(lyr.children).forEach((child) => {
          if (!child.classList.contains("extra-instance-prop")) return;
          const id = child.getAttribute("data-instance-id");
          if (id) existingById.set(id, child);
        });
      });

      const activeIds = new Set(extraInstances.map(({ inst }) => inst.instanceId));
      existingById.forEach((node, id) => {
        if (!activeIds.has(id)) {
          const st = this.extraAnimalStates.get(id);
          if (st) {
            this.leavePerch(st);
            this.releaseBowl(st);
            this.releaseTent(st);
          }
          node.remove();
          existingById.delete(id);
          this.extraAnimalStates.delete(id);
        }
      });
      this.extraAnimalStates.forEach((st, id) => {
        if (!activeIds.has(id)) {
          if (st) {
            this.leavePerch(st);
            this.releaseBowl(st);
            this.releaseTent(st);
          }
          this.extraAnimalStates.delete(id);
        }
      });

      const EXTRA_PET_SPEEDS = {
        living_room_dog: 52,
        window_cat: 34,
        tuxedo_cat: 34,
        hamster_friend: 50,
        cockatiel_bird: 40,
        welsh_corgi: 64,
        little_turtle: 12,
        hedgehog_friend: 30,
        white_rabbit: 46,
        lovebird_pair: 38,
        lovebird_pair_mate: 38,
        fennec_fox: 42
      };

      const SVG_NS = "http://www.w3.org/2000/svg";

      extraInstances.forEach(({ inst, copyIndex }) => {
        const isPet = ALL_LIVING_PETS.has(inst.itemId);
        const isAnimatedEntity = isPet || inst.itemId === "goldfish_bowl";
        const isMovingPet = isPet && inst.itemId !== "goldfish_bowl";
        const isLit = appStorage.getLampLit(inst.itemId, inst.instanceId);
        const isCurrentlyDragging =
          this.dragState &&
          this.dragState.isExtraInstance &&
          this.dragState.isDragging &&
          this.dragState.instanceId === inst.instanceId;

        const existingEl = existingById.get(inst.instanceId);
        if (existingEl) {
          // 자율 이동 중인 복제 동물은 실시간 좌표를 유지하고, 정적 소품·어항만 저장 좌표 동기화
          if (!isCurrentlyDragging && !(isMovingPet && this.extraAnimalStates.has(inst.instanceId))) {
            const nextTransform = `translate(${inst.x}, ${inst.y})`;
            if (existingEl.getAttribute("transform") !== nextTransform) {
              existingEl.setAttribute("transform", nextTransform);
            }
            if (inst.itemId === "wall_wood_branch") {
              this.applyWallBranchFlip(existingEl, inst.x);
            }
          }
          // 조명 점등 상태가 바뀐 경우에만 내부 마크업 갱신
          if (existingEl.dataset.lampLit !== String(isLit)) {
            existingEl.dataset.lampLit = String(isLit);
            const innerEl = existingEl.querySelector(".extra-instance-inner");
            if (innerEl) {
              innerEl.innerHTML =
                inst.itemId === "living_room_dog"
                  ? this.getDuplicateDogMarkup()
                  : getItemLocalSVGMarkup(inst.itemId, false, isLit);
            }
          }
          return;
        }

        const flipSign = isPet && inst.flipX ? -1 : 1;
        const innerMarkup =
          inst.itemId === "living_room_dog"
            ? this.getDuplicateDogMarkup()
            : getItemLocalSVGMarkup(inst.itemId, false, isLit);

        const initPos = isMovingPet
          ? this.resolveValidLandingPosition(inst.x, inst.y, inst.itemId)
          : { x: inst.x, y: inst.y };

        const groupEl = document.createElementNS(SVG_NS, "g");
        groupEl.setAttribute("id", `extra-prop-${inst.instanceId}`);
        groupEl.setAttribute("class", "draggable-prop extra-instance-prop");
        groupEl.setAttribute("data-item-id", inst.itemId);
        groupEl.setAttribute("data-instance-id", inst.instanceId);
        if (LAMP_ITEM_IDS.has(inst.itemId)) {
          groupEl.setAttribute("data-is-lamp", "true");
        }
        groupEl.setAttribute("transform", `translate(${initPos.x}, ${initPos.y})`);
        groupEl.style.cursor = "grab";
        groupEl.style.touchAction = "none";
        groupEl.style.pointerEvents = "all";
        groupEl.dataset.lampLit = String(isLit);

        // 모바일 손가락 터치 시 주변 개체를 덮지 않도록 아이템 크기에 비례한 타이트한 투명 히트 영역 적용
        const extraHitR =
          inst.itemId === "hamster_friend" ||
          inst.itemId === "lovebird_pair" ||
          inst.itemId === "lovebird_pair_mate" ||
          inst.itemId === "little_turtle" ||
          inst.itemId === "tennis_ball" ||
          inst.itemId === "yarn_ball" ||
          inst.itemId === "ceramic_bowl" ||
          inst.itemId === "aroma_candle" ||
          inst.itemId === "mini_cactus_pot" ||
          inst.itemId === "feather_tumbler_toy"
            ? 15
            : inst.itemId === "cozy_tent_house" ||
                inst.itemId === "fabric_pet_tunnel" ||
                inst.itemId === "carrot_nosework_mat" ||
                inst.itemId === "beige_cushion" ||
                inst.itemId === "cozy_armchair" ||
                inst.itemId === "mini_cat_tower" ||
                inst.itemId === "wooden_tea_table" ||
                inst.itemId === "rattan_basket"
              ? 23
              : 19;
        const hitAreaEl = document.createElementNS(SVG_NS, "circle");
        hitAreaEl.setAttribute("class", "extra-hit-area");
        hitAreaEl.setAttribute("cx", "0");
        hitAreaEl.setAttribute("cy", "-10");
        hitAreaEl.setAttribute("r", String(extraHitR));
        hitAreaEl.setAttribute("fill", "rgba(0,0,0,0)");
        hitAreaEl.setAttribute("pointer-events", "all");

        const innerEl = document.createElementNS(SVG_NS, "g");
        innerEl.setAttribute("class", "extra-instance-inner");
        innerEl.innerHTML = innerMarkup;

        groupEl.appendChild(hitAreaEl);
        groupEl.appendChild(innerEl);
        if (inst.itemId === "wall_wood_branch") {
          this.applyWallBranchFlip(groupEl, initPos.x);
        }
        getTargetLayer(inst.itemId).appendChild(groupEl);
        this.bindExtraInstanceDrag(groupEl);

        // 복제 동물(이동형·어항 포함 전 종) 고유 instanceId 기반 독립 상태 초기화
        if (isAnimatedEntity && !this.extraAnimalStates.has(inst.instanceId)) {
          if (inst.itemId === "goldfish_bowl") {
            this.extraAnimalStates.set(inst.instanceId, {
              itemId: "goldfish_bowl",
              instanceId: inst.instanceId,
              x: initPos.x,
              y: initPos.y,
              state: "walk",
              stateTimer: 1.6 + copyIndex * 1.15 + Math.random() * 2.2,
              swimPhase: Math.random() * Math.PI * 2 + copyIndex * 2.1,
              bubbleTimer: 0,
              animSeed: Math.random() * Math.PI * 2 + copyIndex * 1.85,
              el: groupEl,
              innerEl
            });
          } else if (inst.itemId === "living_room_dog") {
            this.extraAnimalStates.set(inst.instanceId, {
              itemId: "living_room_dog",
              instanceId: inst.instanceId,
              x: initPos.x,
              baseY: initPos.y,
              y: initPos.y,
              targetX: initPos.x,
              targetY: initPos.y,
              moveDir: flipSign,
              state: "idle",
              stateTimer: 0.7 + copyIndex * 0.9 + Math.random() * 1.5,
              playSubMode: Math.random() < 0.5 ? "patter" : "bow",
              walkCycle: Math.random() * 6,
              tailPhase: Math.random() * 6,
              blinkTimer: 1.5 + Math.random() * 3.0,
              reactTimer: 0,
              userHoldTimer: 0,
              settleActive: false,
              settleStartX: initPos.x,
              settleStartY: initPos.y,
              settleTargetX: initPos.x,
              settleTargetY: initPos.y,
              settleProgress: 0,
              animSeed: Math.random() * Math.PI * 2 + copyIndex * 1.7,
              el: groupEl,
              innerEl
            });
          } else {
            const speed = (EXTRA_PET_SPEEDS[inst.itemId] || 42) * (0.9 + Math.random() * 0.22);
            const aiState = this.createAnimalState(initPos.x, initPos.y, flipSign, speed);
            aiState.itemId = inst.itemId;
            aiState.instanceId = inst.instanceId;
            aiState.animSeed = Math.random() * Math.PI * 2 + copyIndex * 1.9;
            aiState.stateTimer = 0.6 + copyIndex * 0.85 + Math.random() * 1.4;
            aiState.userHoldTimer = 0;
            aiState.reactTimer = 0;
            aiState.el = groupEl;
            aiState.innerEl = innerEl;
            this.extraAnimalStates.set(inst.instanceId, aiState);
          }
        }
      });
    }

    bindExtraInstanceDrag(el) {
      if (!el || el.dataset.extraDragBound === "1") return;
      el.dataset.extraDragBound = "1";

      el.addEventListener("pointerdown", (e) => {
        if (e.button && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();

        const itemId = el.getAttribute("data-item-id");
        const instanceId = el.getAttribute("data-instance-id");
        if (!itemId || !instanceId) return;

        if (this.dragState && this.dragState.el && this.dragState.el !== el) {
          this.dragState.el.classList.remove("is-dragging");
          this.dragState.el.style.cursor = "grab";
          this.dragState = null;
        }

        try {
          el.setPointerCapture(e.pointerId);
        } catch (_) {}

        const liveState = this.extraAnimalStates.get(instanceId);
        const tfStr = el.getAttribute("transform") || "";
        const tfMatch = tfStr.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        const curPos = tfMatch
          ? { x: parseFloat(tfMatch[1]), y: parseFloat(tfMatch[2]) }
          : liveState
            ? { x: liveState.x, y: liveState.y }
            : appStorage.getInstancePosition(instanceId);
        const startSvg = this.clientToSvgPoint(e.clientX, e.clientY);

        this.dragState = {
          pointerId: e.pointerId,
          itemId,
          instanceId,
          isExtraInstance: true,
          el,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startSvgX: startSvg.x,
          startSvgY: startSvg.y,
          originX: curPos.x,
          originY: curPos.y,
          currentX: curPos.x,
          currentY: curPos.y,
          snappedBar: null,
          isDragging: false
        };

        el.style.cursor = "grabbing";
      });

      el.addEventListener("pointermove", (e) => {
        const instanceId = el.getAttribute("data-instance-id");
        if (
          !this.dragState ||
          !this.dragState.isExtraInstance ||
          this.dragState.instanceId !== instanceId ||
          this.dragState.pointerId !== e.pointerId
        ) {
          return;
        }

        const distPx = Math.hypot(
          e.clientX - this.dragState.startClientX,
          e.clientY - this.dragState.startClientY
        );

        if (!this.dragState.isDragging && distPx >= 7) {
          this.dragState.isDragging = true;
          el.classList.add("is-dragging");
          this.hideSpeechBubble();
          if (this.dragState.itemId === "ceramic_bowl") {
            this.evictBowlOccupant(this.getPropKey(el, "ceramic_bowl"));
          }
          if (this.dragState.itemId === "goldfish_bowl") {
            this.evictFishbowlOccupant(this.getPropKey(el, "goldfish_bowl"));
          }
          if (this.dragState.itemId === "wall_wood_branch" || this.dragState.itemId === "wooden_bird_perch") {
            this.evictPerchOccupantsByTypeAndEl(this.dragState.itemId, el);
          }
          const dragLiveState = this.extraAnimalStates.get(this.dragState.instanceId);
          if (dragLiveState) {
            this.releaseLadder(dragLiveState);
            this.leavePerch(dragLiveState);
            this.releaseBowl(dragLiveState);
            this.releaseTent(dragLiveState);
            this.releaseFishbowl(dragLiveState);
          }
          if (this.dragState.itemId === "wooden_tea_table") {
            this.dragState.attachedDeskProps = this.getPropsRestingOnDesk(
              this.dragState.originX,
              this.dragState.originY
            );
          }
        }

        if (this.dragState.isDragging) {
          const curSvg = this.clientToSvgPoint(e.clientX, e.clientY);
          const rawX = this.dragState.originX + (curSvg.x - this.dragState.startSvgX);
          const rawY = this.dragState.originY + (curSvg.y - this.dragState.startSvgY);
          const snapped = this.snapAndClampSvgPosition(rawX, rawY, this.dragState.itemId, el);

          const dx = snapped.x - this.dragState.currentX;
          this.dragState.currentX = snapped.x;
          this.dragState.currentY = snapped.y;
          this.dragState.snappedBar = snapped.snappedBar;

          const liveState = this.extraAnimalStates.get(instanceId);
          if (liveState) {
            liveState.x = snapped.x;
            liveState.y = snapped.y;
            if (liveState.baseY !== undefined) liveState.baseY = snapped.y;
            liveState.targetX = snapped.x;
            liveState.targetY = snapped.y;
            liveState.state = "idle";
            if (Math.abs(dx) > 0.8) {
              liveState.moveDir = dx > 0 ? 1 : -1;
            }
          }

          this.updateSnapGuidesVisual(snapped.snappedBar, snapped.x, snapped.magneticGuideY);
          this.updateDeskSnapHighlight(snapped.snappedDeskEl || null);
          el.setAttribute("transform", `translate(${snapped.x.toFixed(1)}, ${snapped.y.toFixed(1)})`);
          if (this.dragState.itemId === "wall_wood_branch") {
            this.applyWallBranchFlip(el, snapped.x);
          }
          if (this.dragState.attachedDeskProps && this.dragState.attachedDeskProps.length > 0) {
            this.moveAttachedDeskProps(this.dragState.attachedDeskProps, snapped.x, snapped.y, false);
          }
          if (this.dragState.itemId === "cozy_tent_house") {
            this.moveTentOccupantWithTent(this.getPropKey(el, "cozy_tent_house"), snapped.x, snapped.y, false);
            this.syncTentFrontOverlays(performance.now() / 1000);
          }
          if (this.dragState.itemId === "fabric_pet_tunnel") {
            this.evictTunnelOccupant(this.getPropKey(el, "fabric_pet_tunnel"));
            this.syncTentFrontOverlays(performance.now() / 1000);
          }
          if (LAMP_ITEM_IDS.has(this.dragState.itemId)) {
            this.syncRoomLightingOverlay();
          }
        }
      });

      const finishExtraPointer = (e) => {
        const instanceId = el.getAttribute("data-instance-id");
        if (
          !this.dragState ||
          !this.dragState.isExtraInstance ||
          this.dragState.instanceId !== instanceId ||
          this.dragState.pointerId !== e.pointerId
        ) {
          return;
        }
        const state = this.dragState;
        this.dragState = null;

        this.updateSnapGuidesVisual(null, 0, null);
        this.updateDeskSnapHighlight(null);
        try {
          el.releasePointerCapture(e.pointerId);
        } catch (_) {}
        el.classList.remove("is-dragging");
        el.style.cursor = "grab";

        if (state.isDragging) {
          if (ALL_LIVING_PETS.has(state.itemId)) {
            const landPos = this.resolveValidLandingPosition(
              state.currentX,
              state.currentY,
              state.itemId
            );
            const liveState = this.extraAnimalStates.get(state.instanceId);
            let finalX = landPos.x;
            let finalY = landPos.y;
            if (liveState) {
              const perchedSlot = FLYER_PETS.has(state.itemId)
                ? this.tryAttachDroppedBirdToPerch(liveState, state.itemId, landPos.x, landPos.y)
                : null;
              if (perchedSlot) {
                finalX = perchedSlot.x;
                finalY = perchedSlot.y;
                if (liveState.perchFaceDir) liveState.moveDir = liveState.perchFaceDir;
              }
              liveState.x = finalX;
              liveState.y = finalY;
              if (liveState.baseY !== undefined) liveState.baseY = finalY;
              liveState.targetX = finalX;
              liveState.targetY = finalY;
              liveState.userHoldTimer = 2.0;
              liveState.state = "idle";
              liveState.stateTimer = 2.0 + Math.random() * 2.0;
            }
            el.setAttribute("transform", `translate(${finalX.toFixed(1)}, ${finalY.toFixed(1)})`);
            appStorage.setInstancePosition(state.instanceId, finalX, finalY);
          } else {
            appStorage.setInstancePosition(state.instanceId, state.currentX, state.currentY);
            if (state.attachedDeskProps && state.attachedDeskProps.length > 0) {
              this.moveAttachedDeskProps(state.attachedDeskProps, state.currentX, state.currentY, true);
            }
            if (state.itemId === "cozy_tent_house") {
              this.moveTentOccupantWithTent(this.getPropKey(el, "cozy_tent_house"), state.currentX, state.currentY, true);
              this.syncTentFrontOverlays(performance.now() / 1000);
            }
            if (state.itemId === "fabric_pet_tunnel") {
              this.evictTunnelOccupant(this.getPropKey(el, "fabric_pet_tunnel"));
              this.syncTentFrontOverlays(performance.now() / 1000);
              this.syncTentAndPetDepthOrder();
            }
            if (LAMP_ITEM_IDS.has(state.itemId)) {
              this.syncRoomLightingOverlay();
            }
            if (FLOOR_YSORT_LAMP_IDS.has(state.itemId) || state.itemId === "wooden_tea_table") {
              this.syncTentAndPetDepthOrder();
            }
          }
        } else {
          if (state.itemId === "living_room_dog") {
            this.triggerDogInteraction(null, el);
          } else {
            this.triggerPropInteraction(state.itemId, el);
          }
        }
      };

      el.addEventListener("pointerup", finishExtraPointer);
      el.addEventListener("pointercancel", finishExtraPointer);
      el.addEventListener("lostpointercapture", finishExtraPointer);
    }

    setFocusMode(mode) {
      this.focusMode = mode;
      const sunbeam = this.svg?.querySelector("#scene-sunbeam");

      if (mode === "running") {
        // 집중 모드 시작 시 빈 펫 코트가 있으면 바닥의 가장 가까운 동물 1마리가 코트로 이동해 수면
        const cotAssigned = this.assignNearestPetToCotForSleep();
        if (cotAssigned !== "living_room_dog") {
          if (this.placedItems.has("beige_cushion")) {
            const cushionPos = appStorage.getItemPosition("beige_cushion");
            this.dog.targetX = cushionPos.x;
            this.dog.targetY = cushionPos.y - 10;
          }
          this.dog.state = "rest";
        }
        if (sunbeam) sunbeam.setAttribute("opacity", "1");
      } else {
        if (this.dog.state === "rest" && this.cotOccupantKey !== "living_room_dog") {
          this.dog.state = "idle";
          this.dog.stateTimer = 2.0;
        }
        if (sunbeam) sunbeam.setAttribute("opacity", "0");
      }
    }

    spawnPetTouchEffect(targetEl, kind = "heart") {
      const fxLayer = this.svg?.querySelector("#pet-reaction-fx-layer");
      if (!fxLayer || !targetEl) return;

      const tf = targetEl.getAttribute("transform") || "";
      const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
      if (!m) return;

      const cx = parseFloat(m[1]) + 14;
      const cy = parseFloat(m[2]) - 30;
      if (Number.isNaN(cx) || Number.isNaN(cy)) return;

      const SVG_NS = "http://www.w3.org/2000/svg";
      const wrap = document.createElementNS(SVG_NS, "g");
      wrap.setAttribute("transform", `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`);

      const inner = document.createElementNS(SVG_NS, "g");
      inner.setAttribute("class", "pet-touch-fx");

      if (kind === "note") {
        // 미니멀 선화 음표 (앵무새 터치 반응)
        inner.innerHTML = `
          <g transform="translate(2, 0)">
            <path d="M-2 3 L-2 -6.5 L5.5 -8.5 L5.5 0.5" fill="none" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
            <ellipse cx="-4.2" cy="3.5" rx="2.6" ry="1.9" transform="rotate(-18 -4.2 3.5)" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.35" />
            <ellipse cx="3.3" cy="1.2" rx="2.6" ry="1.9" transform="rotate(-18 3.3 1.2)" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.35" />
          </g>
        `;
      } else {
        // 미니멀 선화 하트 (강아지·고양이·토끼·거북이 등 터치 반응)
        inner.innerHTML = `
          <path d="M0 4.8 C-0.5 4.3, -6.4 0.5, -6.4 -2.8 C-6.4 -5.2, -4.4 -6.6, -2.4 -6.4 C-1.1 -6.2, -0.3 -5.3, 0 -4.4 C0.3 -5.3, 1.1 -6.2, 2.4 -6.4 C4.4 -6.6, 6.4 -5.2, 6.4 -2.8 C6.4 0.5, 0.5 4.3, 0 4.8 Z" fill="#F29F88" stroke="#1F1E1D" stroke-width="1.4" stroke-linejoin="round" />
        `;
      }

      wrap.appendChild(inner);
      fxLayer.appendChild(wrap);
      setTimeout(() => {
        wrap.remove();
      }, 980);
    }

    triggerPetTouchBounce(targetEl) {
      if (!targetEl) return;
      const visual =
        targetEl.querySelector(".prop-drag-visual") ||
        targetEl.querySelector(".extra-instance-inner") ||
        targetEl;
      if (!visual) return;
      visual.classList.remove("pet-touch-hop");
      // 강제 리플로우로 연속 터치 시에도 폴짝 애니메이션 깔끔하게 재시작
      void visual.getBoundingClientRect();
      visual.classList.add("pet-touch-hop");
      clearTimeout(visual._hopTimer);
      visual._hopTimer = setTimeout(() => {
        visual.classList.remove("pet-touch-hop");
      }, 390);
    }

    shouldPreservePetBehaviorOnTouch(entity) {
      if (!entity) return false;
      return Boolean(
        entity.state === "rest" ||
          entity.state === "climb_ladder" ||
          entity.state === "drink" ||
          entity.state === "tease_fish" ||
          entity.activeTentKey ||
          entity.activeBowlKey ||
          entity.activeFishbowlKey ||
          entity.assignedPerchKey
      );
    }

    triggerDogInteraction(customText = null, targetEl = null) {
      if (!this.placedItems.has("living_room_dog")) return;

      const dogEl = targetEl || this.svg?.querySelector("#dog-character");
      const instId = dogEl?.getAttribute?.("data-instance-id") || null;
      const extraDogState = instId ? this.extraAnimalStates.get(instId) : null;
      const isPrimaryDog = !extraDogState;
      const dogEntity = isPrimaryDog ? this.dog : extraDogState;
      const entityKey = instId ? `dog:${instId}` : "dog:primary";

      if (PetFocus.animalSounds) {
        PetFocus.animalSounds.play("living_room_dog", entityKey);
      } else {
        audioEngine.playPetReactionSound("bark");
      }
      if (!customText) {
        PetFocus.feedbackEngine?.triggerTapHaptic(12);
      }

      this.triggerPetTouchBounce(dogEl);
      this.spawnPetTouchEffect(dogEl, "note");

      if (this.focusMode === "running") {
        const quote =
          customText ||
          DOG_QUOTES_FOCUS[Math.floor(Math.random() * DOG_QUOTES_FOCUS.length)];
        this.showSmartSpeechBubble(quote, dogEl);
        return;
      }

      if (dogEntity && !this.shouldPreservePetBehaviorOnTouch(dogEntity)) {
        dogEntity.state = "react";
        dogEntity.reactTimer = 1.1;
        dogEntity.stateTimer = 1.25;
      }

      const quote =
        customText ||
        DOG_QUOTES_IDLE[Math.floor(Math.random() * DOG_QUOTES_IDLE.length)];
      this.showSmartSpeechBubble(quote, dogEl);
    }

    triggerPropInteraction(propId, targetEl) {
      const el = targetEl || this.svg?.querySelector(`#prop-${propId}`);
      const instId = el?.getAttribute?.("data-instance-id") || null;
      const item = getItemById(propId);
      const isLivingAnimal = ALL_LIVING_PETS.has(propId) || propId === "goldfish_bowl";

      const extraState = instId ? this.extraAnimalStates.get(instId) : null;
      const animalEntity = extraState || this.animals[propId] || null;
      if (animalEntity && propId !== "goldfish_bowl" && !this.shouldPreservePetBehaviorOnTouch(animalEntity)) {
        animalEntity.state = "react";
        animalEntity.reactTimer = propId === "little_turtle" ? 1.8 : 1.2;
        animalEntity.stateTimer = animalEntity.reactTimer + 0.5;
      }

      if (isLivingAnimal) {
        const entityKey = instId ? `${propId}:${instId}` : `${propId}:primary`;
        if (PetFocus.animalSounds) {
          PetFocus.animalSounds.play(propId, entityKey);
        }
        this.triggerPetTouchBounce(el);
        this.spawnPetTouchEffect(el, "note");
      }
      if (!LAMP_ITEM_IDS.has(propId)) {
        PetFocus.feedbackEngine?.triggerTapHaptic(12);
      }

      switch (propId) {
        case "window_cat": {
          const quote = CAT_QUOTES[Math.floor(Math.random() * CAT_QUOTES.length)];
          this.showSmartSpeechBubble(quote, el);
          break;
        }

        case "cockatiel_bird": {
          this.showSmartSpeechBubble("짹짹! 집중 잘하고 있어? 🦜 (부스트 +4%)", el);
          break;
        }

        case "tuxedo_cat": {
          this.showSmartSpeechBubble("골골골... 턱시도 입고 새근새근 쉬고 있어요 🐱 (부스트 +5%)", el);
          break;
        }

        case "welsh_corgi": {
          this.showSmartSpeechBubble("꽥꽥! 같이 천천히 집중해 봐요 🐥 (부스트 +5%)", el);
          break;
        }

        case "little_turtle": {
          this.showSmartSpeechBubble("천천히 가도 괜찮아 🐢 (부스트 +3%)", el);
          break;
        }

        case "hedgehog_friend": {
          this.showSmartSpeechBubble("부엉~ 오늘 집중도 응원할게요 🦉 (부스트 +4%)", el);
          break;
        }

        case "white_rabbit": {
          this.showSmartSpeechBubble("깡총! 오늘도 화이팅 🐰 (부스트 +3%)", el);
          break;
        }

        case "hamster_friend": {
          this.showSmartSpeechBubble("찍찍♪ 해바라기씨 오물오물 응원 중 🐹", el);
          break;
        }

        case "goldfish_bowl": {
          const clickedInstanceId = el?.getAttribute("data-instance-id");
          const gfTarget =
            (clickedInstanceId && this.extraAnimalStates.get(clickedInstanceId)) ||
            this.animals.goldfish_bowl;
          if (gfTarget) {
            gfTarget.bubbleTimer = 1.8;
            gfTarget.state = "play";
            gfTarget.stateTimer = 2.2;
          }
          const fbKey = this.getPropKey(el, "goldfish_bowl");
          const fbObj = this.getActiveGoldfishBowls().find((b) => b.key === fbKey);
          if (fbObj && fbObj.isFloor && !this.fishbowlOccupants.get(fbKey)) {
            this.inviteNearestCatToFishbowl(fbObj);
          }
          this.showSmartSpeechBubble("뻐끔... 집중력이 맑아져요 🐠 (부스트 +3%)", el);
          break;
        }

        case "tennis_ball": {
          if (el) {
            if (!this.tennisBounceMap) this.tennisBounceMap = new Map();
            this.tennisBounceMap.set(el, 1.0);
          }
          this.kickToyElement(el, "tennis_ball");
          audioEngine.playPetReactionSound("tennis_bounce");
          this.showSmartSpeechBubble(
            item?.reactionQuote || "통통! 공놀이 제일 좋아해요 🎾",
            el
          );
          break;
        }

        case "yarn_ball": {
          this.kickToyElement(el, "yarn_ball");
          audioEngine.playPetReactionSound("yarn_roll");
          this.showSmartSpeechBubble(
            item?.reactionQuote || "데굴데굴~ 실타래 굴리기 놀이! 🧶",
            el
          );
          break;
        }

        case "stand_lamp":
        case "cloud_wall_lamp":
        case "crescent_mood_lamp":
        case "mushroom_stand_lamp":
        case "starlight_garland":
        case "aroma_candle":
        case "mini_fireplace":
        case "glass_terrarium": {
          const instanceId =
            el?.getAttribute("data-instance-id") ||
            (appStorage && typeof appStorage.getPrimaryInstanceId === "function"
              ? appStorage.getPrimaryInstanceId(propId)
              : null);
          const curLit = appStorage
            ? appStorage.getLampLit(propId, instanceId)
            : el?.dataset.lampLit !== "false";
          const nextLit = !curLit;
          this.applyLampLitVisual(nextLit, propId, instanceId);
          if (appStorage) {
            appStorage.setLampLit(nextLit, propId, instanceId);
          }
          if (propId === "mini_fireplace") {
            audioEngine.playPetReactionSound(nextLit ? "fireplace_on" : "fireplace_off");
            PetFocus.feedbackEngine?.triggerTapHaptic(12);
          } else if (propId === "starlight_garland") {
            audioEngine.playPetReactionSound(nextLit ? "lantern_ignite" : "lantern_off");
            PetFocus.feedbackEngine?.triggerTapHaptic(12);
          } else if (propId === "aroma_candle") {
            audioEngine.playPetReactionSound(nextLit ? "candle_on" : "candle_off");
            PetFocus.feedbackEngine?.triggerTapHaptic(12);
          } else if (propId === "glass_terrarium") {
            audioEngine.playPetReactionSound("terrarium_switch");
            PetFocus.feedbackEngine?.triggerTapHaptic(12);
            if (el) {
              if (!this.terrariumTapMap) this.terrariumTapMap = new Map();
              this.terrariumTapMap.set(el, 1.35);
            }
          } else {
            // 버섯 단스탠드·초승달 무드등·따뜻한 스탠드 조명·몽글 구름 벽조명 (기존 일반 조명 공통음 유지)
            PetFocus.playFeedback?.(nextLit ? "light_on" : "light_off");
          }
          const onMessages = {
            stand_lamp: "스탠드 조명을 따뜻하게 켰어요 💡 (부스트 +4%)",
            cloud_wall_lamp: "몽글 구름 벽조명을 포근하게 켰어요 ☁️ (부스트 +4%)",
            crescent_mood_lamp: "초승달 무드등에 은은한 달빛이 켜졌어요 🌙 (부스트 +3%)",
            mushroom_stand_lamp: "동글한 버섯 단스탠드를 따뜻하게 켰어요 🍄 (부스트 +3%)",
            starlight_garland: "빈티지 캠핑 랜턴에 따뜻한 호롱 불빛이 켜졌어요 🏮 (부스트 +4%)",
            aroma_candle: "아로마 캔들에 따뜻한 촛불을 켰어요 🕯️ (부스트 +2%)",
            mini_fireplace: "타닥타닥~ 미니 벽난로에 따뜻한 불을 피웠어요 🔥 (부스트 +5%)",
            glass_terrarium: "찰칵! 테라리움 식물등이 켜져 작은 숲이 환해졌어요 🌿 (부스트 +3%)"
          };
          const offMessages = {
            aroma_candle: "후— 아로마 캔들 촛불을 잠시 껐어요 🌙",
            mini_fireplace: "스르르— 미니 벽난로 불씨를 잔잔히 껐어요 🌙",
            glass_terrarium: "식물등을 껐어요— 어둠 속에서 반딧불이가 반짝여요 ✨"
          };
          this.showSmartSpeechBubble(
            nextLit
              ? onMessages[propId] || "조명을 따뜻하게 켰어요 💡"
              : offMessages[propId] || "조명을 잠시 껐어요 🌙",
            el
          );
          break;
        }

        case "wooden_bird_perch":
        case "wall_wood_branch": {
          audioEngine.playPetReactionSound("meow");
          const isBranch = propId === "wall_wood_branch";
          // 클릭한 횃대/나뭇가지 인스턴스를 찾아 동적 슬롯 시스템(joinPerch)으로 초대 (기존 새 겹침 방지!)
          if (this.placedItems.has("cockatiel_bird")) {
            const bird = this.animals.cockatiel_bird;
            const instId = el?.getAttribute("data-instance-id") || null;
            const activePerches = this.getAllActivePerches().filter((p) => p.type === propId);
            const targetPerch =
              (instId && activePerches.find((p) => p.key === `${propId}:${instId}`)) ||
              activePerches[0] ||
              null;
            if (bird && targetPerch) {
              const slot = this.joinPerch(bird, targetPerch);
              if (slot) {
                const clampedX = this.clampPositionForItem(slot.x, slot.y, "cockatiel_bird").x;
                bird.startX = bird.x;
                bird.startY = bird.y;
                bird.targetX = clampedX;
                bird.targetY = slot.y;
                bird.moveDir = bird.targetX >= bird.x ? 1 : -1;
                bird.jumpProgress = 0;
                bird.jumpDuration = 0.72;
                bird.state = "fly";
              }
            }
            this.showSmartSpeechBubble(
              isBranch ? "짹짹! 나뭇가지 위로 날아와 쉬어요 🌿" : "짹짹! 앵무새가 횃대 위로 날아왔어요 🦜",
              el
            );
          } else {
            this.showSmartSpeechBubble(
              item?.reactionQuote ||
                (isBranch ? "앵무새가 쉬어가는 벽면 나뭇가지 🌿" : "앵무새가 쉬어가는 원목 횃대예요 🦜"),
              el
            );
          }
          break;
        }

        case "mini_cat_tower": {
          audioEngine.playPetReactionSound("meow");
          // 거실에 고양이가 있으면 클릭 시 캣타워 중간 또는 꼭대기 발판으로 폴짝 점프!
          const placedCats = ["window_cat", "tuxedo_cat"].filter((cid) =>
            this.placedItems.has(cid)
          );
          if (placedCats.length > 0) {
            const catId = placedCats[Math.floor(Math.random() * placedCats.length)];
            const cat = this.animals[catId];
            const towerPos = this.getCurrentItemPosition("mini_cat_tower");
            const platforms = [
              { x: towerPos.x - 9, y: towerPos.y - 94 }, // 3단 꼭대기 둥지
              { x: towerPos.x + 14, y: towerPos.y - 62 }, // 2단 우측 발판
              { x: towerPos.x - 16, y: towerPos.y - 58 }  // 2단 좌측 발판
            ];
            const pick = platforms[Math.floor(Math.random() * platforms.length)];
            const target = this.clampPositionForItem(pick.x, pick.y, catId);
            if (cat) {
              cat.startX = cat.x;
              cat.startY = cat.y;
              cat.targetX = target.x;
              cat.targetY = target.y;
              cat.moveDir = target.x >= cat.x ? 1 : -1;
              cat.nextActionAfterJump = "cat_tower_perch";
              cat.state = "crouch_jump";
              cat.stateTimer = 0.25;
            }
            this.showSmartSpeechBubble(
              "폴짝! 캣타워 위로 올라갔어요 🐾",
              el
            );
          } else {
            this.showSmartSpeechBubble(
              item?.reactionQuote || "고양이가 좋아하는 3단 캣타워 🐾",
              el
            );
          }
          break;
        }

        case "beige_cushion": {
          audioEngine.playPetReactionSound("cushion_puff");
          const cushionPos = this.getCurrentItemPosition("beige_cushion");
          // 배치된 지상 동물 중 한 마리가 방석 위로 걸어와 낮잠을 자도록 유도
          if (this.placedItems.has("living_room_dog") && Math.random() < 0.5) {
            const target = this.clampPositionForItem(
              cushionPos.x,
              cushionPos.y - 10,
              "living_room_dog"
            );
            this.dog.targetX = target.x;
            this.dog.targetY = target.y;
            this.dog.moveDir = target.x >= this.dog.x ? 1 : -1;
            this.dog.nextActionAfterWalk = "rest_on_cushion";
            this.dog.state = "walk";
            this.showSmartSpeechBubble(
              "폭신한 방석 위에서 낮잠 잘 준비 중 🧶",
              el
            );
          } else {
            const cushionPets = [
              "welsh_corgi",
              "window_cat",
              "tuxedo_cat",
              "white_rabbit"
            ].filter((pid) => this.placedItems.has(pid));
            if (cushionPets.length > 0) {
              const pid = cushionPets[Math.floor(Math.random() * cushionPets.length)];
              const pet = this.animals[pid];
              const target = this.clampPositionForItem(
                cushionPos.x + (Math.random() - 0.5) * 14,
                cushionPos.y - 2,
                pid
              );
              if (pet) {
                pet.targetX = target.x;
                pet.targetY = target.y;
                pet.moveDir = target.x >= pet.x ? 1 : -1;
                pet.nextActionAfterWalk = "rest_on_cushion";
                pet.state = "walk";
              }
              this.showSmartSpeechBubble(
                "폭신한 방석 위로 쉬러 왔어요 🧶",
                el
              );
            } else {
              this.showSmartSpeechBubble(
                item?.reactionQuote || "낮잠을 부르는 폭신한 코튼 방석 🧶",
                el
              );
            }
          }
          break;
        }

        case "lovebird_pair":
        case "lovebird_pair_mate": {
          this.showSmartSpeechBubble(
            propId === "lovebird_pair_mate"
              ? "짹짹♪ 연노랑 미니 앵무새가 반갑게 노래해요 🦜"
              : "짹짹♪ 복숭아빛 미니 앵무새가 반갑게 지저귀어요 🦜",
            el
          );
          break;
        }

        case "fennec_fox": {
          this.showSmartSpeechBubble("오물오물! 대나무 잎을 들고 방긋 웃는 아기 판다 🐼", el);
          break;
        }

        case "ceramic_bowl": {
          audioEngine.playPetReactionSound("feeder");
          if (el) {
            if (!this.bowlTapTimers) this.bowlTapTimers = new Map();
            this.bowlTapTimers.set(el, 0.72);
          }
          const bowlKey = this.getPropKey(el, "ceramic_bowl");
          const bowl = this.getActiveWaterBowls().find((b) => b.key === bowlKey);
          const occ = bowl ? this.bowlOccupants.get(bowlKey) : null;
          if (bowl && occ) {
            this.showSmartSpeechBubble(
              occ.bowlMode === "eat"
                ? "오물오물~ 고소한 사료를 맛있게 먹고 있어요 🥣"
                : "할짝할짝~ 시원하게 물을 마시고 있어요 💧",
              el
            );
          } else if (bowl) {
            const invited = this.inviteNearestPetToBowl(bowl);
            if (invited) {
              this.showSmartSpeechBubble(
                invited.mode === "eat"
                  ? "오물오물~ 사료 먹으러 총총 왔어요 🥣"
                  : "할짝할짝~ 시원한 물 마시러 왔어요 💧",
                el
              );
            } else {
              this.showSmartSpeechBubble(
                item?.reactionQuote || "사료와 맑은 물이 나란히 담긴 원목 2구 식기대 🥣",
                el
              );
            }
          } else {
            this.showSmartSpeechBubble(
              item?.reactionQuote || "사료와 맑은 물이 나란히 담긴 원목 2구 식기대 🥣",
              el
            );
          }
          break;
        }

        case "cozy_tent_house": {
          audioEngine.playPetReactionSound("tent_canvas");
          const tentKey = this.getPropKey(el, "cozy_tent_house");
          const tent = this.getActiveTeepeeTents().find((t) => t.key === tentKey);
          if (tent && this.tentOccupants.get(tentKey)) {
            this.showSmartSpeechBubble("티피 텐트 안에서 빼꼼 쉬고 있어요 ⛺", el);
          } else if (tent && this.inviteNearestPetToTent(tent)) {
            this.showSmartSpeechBubble("아늑한 티피 텐트 안으로 쏙 쉬러 왔어요 ⛺", el);
          } else {
            this.showSmartSpeechBubble(item?.reactionQuote || "포근한 나만의 아지트 티피 텐트 ⛺", el);
          }
          break;
        }

        case "rattan_basket": {
          audioEngine.playPetReactionSound("pet_cot_press");
          // 포근한 펫 코트: 비어 있으면 바닥의 가장 가까운 동물 1마리를 초대해 휴식·수면, 이미 점유 중이면 꿀잠 안내
          if (this.cotOccupantKey && this.placedItems.has(this.cotOccupantKey)) {
            this.showSmartSpeechBubble("펫 코트에서 새근새근 꿀잠 자는 중이에요 🛏️", el);
          } else {
            const invited = this.assignNearestPetToCotForSleep();
            if (invited) {
              this.showSmartSpeechBubble("폭신한 펫 코트로 쉬러 왔어요 🛏️", el);
            } else {
              this.showSmartSpeechBubble(
                item?.reactionQuote || "폭신한 쿠션이 얹힌 아늑한 펫 코트 🛏️",
                el
              );
            }
          }
          break;
        }

        case "carrot_nosework_mat": {
          if (el) {
            if (!this.carrotMatTapMap) this.carrotMatTapMap = new Map();
            this.carrotMatTapMap.set(el, 0.95);
          }
          audioEngine.playPetReactionSound("fabric_rustle");
          this.showSmartSpeechBubble("킁킁~ 폭신한 당근 매트가 통통 들썩여요 🥕 (부스트 +3%)", el);
          return;
        }

        case "feather_tumbler_toy": {
          if (el) {
            if (!this.featherSwayMap) this.featherSwayMap = new Map();
            this.featherSwayMap.set(el, 2.2);
          }
          audioEngine.playPetReactionSound("feather_swish");
          this.showSmartSpeechBubble("톡! 깃털 오뚝이가 살랑살랑 흔들려요 🪶 (부스트 +3%)", el);
          return;
        }

        case "fabric_pet_tunnel": {
          if (el) {
            if (!this.tunnelTapMap) this.tunnelTapMap = new Map();
            this.tunnelTapMap.set(el, 0.78);
          }
          audioEngine.playPetReactionSound("tunnel_rustle");
          const tunnelKey = this.getPropKey(el, "fabric_pet_tunnel");
          const tunnel = this.getActivePetTunnels().find((t) => t.key === tunnelKey);
          if (tunnel && this.tunnelOccupants && this.tunnelOccupants.get(tunnelKey)) {
            this.showSmartSpeechBubble("패브릭 터널 안에서 빼꼼 얼굴을 내밀고 쉬고 있어요 🐾", el);
          } else if (tunnel && this.inviteNearestPetToTunnel(tunnel)) {
            this.showSmartSpeechBubble("포근한 패브릭 터널 안으로 쏙 들어가 쉬러 왔어요 🐾", el);
          } else {
            this.showSmartSpeechBubble("쏙 들어가 빼꼼 내미는 포근한 패브릭 터널 🐾 (부스트 +4%)", el);
          }
          return;
        }

        case "hamster_wheel": {
          this.wheelSpinTimer = 3.2;
          audioEngine.playPetReactionSound("wood_wheel");
          // 거실에 햄스터도 함께 배치되어 있으면 클릭 시 햄스터가 쳇바퀴로 쪼르르 달려와 탑승!
          if (this.placedItems.has("hamster_friend")) {
            const wheelPos = this.getCurrentItemPosition("hamster_wheel");
            const ham = this.animals.hamster_friend;
            if (ham) {
              const target = this.clampPositionForItem(
                wheelPos.x,
                wheelPos.y - 13,
                "hamster_friend"
              );
              ham.targetX = target.x;
              ham.targetY = target.y;
              ham.moveDir = target.x >= ham.x ? 1 : -1;
              ham.pauseDuringWalk = 0;
              ham.nextActionAfterWalk = "wheel_run";
              ham.state = "walk";
            }
            this.showSmartSpeechBubble(
              "쪼르르! 햄스터가 우드 쳇바퀴에 올라타 신나게 달려요 🐹 (부스트 +3%)",
              el
            );
          } else {
            this.showSmartSpeechBubble("우드 쳇바퀴가 빙글빙글 돌아가요 🐹 (부스트 +3%)", el);
          }
          break;
        }

        case "cozy_single_sofa": {
          audioEngine.playPetReactionSound("sofa_sink");
          this.showSmartSpeechBubble(
            item?.reactionQuote || "폭신한 1인용 패브릭 소파예요 🛋️",
            el
          );
          break;
        }

        case "mini_desk_calendar": {
          audioEngine.playPetReactionSound("calendar_flip");
          this.showSmartSpeechBubble(
            item?.reactionQuote || "오늘의 하루를 기록하는 감성 미니 달력 🗓️",
            el
          );
          break;
        }

        case "cozy_dreamcatcher": {
          audioEngine.playPetReactionSound("dreamcatcher_chime");
          this.showSmartSpeechBubble(
            item?.reactionQuote || "좋은 꿈만 걸러주는 포근 드림캐처 🪶",
            el
          );
          break;
        }

        case "wall_clock": {
          audioEngine.playPetReactionSound("clock_ticktock");
          this.showSmartSpeechBubble(
            item?.reactionQuote || "똑딱똑딱 집중 시간을 알려주는 아날로그 벽시계 🕰️",
            el
          );
          break;
        }

        case "mini_cactus_pot":
        case "monstera_pot":
        case "tulip_glass_vase": {
          audioEngine.playPetReactionSound("plant_rustle");
          this.showSmartSpeechBubble(
            item?.reactionQuote || `${item?.name || "식물"} 🌿`,
            el
          );
          break;
        }

        case "tall_olive_tree": {
          if (el) {
            if (!this.oliveSwayMap) this.oliveSwayMap = new Map();
            this.oliveSwayMap.set(el, 1.65);
          }
          audioEngine.playPetReactionSound("plant_rustle");
          this.showSmartSpeechBubble("산들바람에 올리브 잎이 사르르 살랑여요 🫒 (부스트 +4%)", el);
          return;
        }

        default: {
          audioEngine.playPetReactionSound("meow");
          this.showSmartSpeechBubble(
            item?.reactionQuote ||
              `${item?.name || "소품"} (✨ 부스트 +${item?.boostPercent || 2}%)`,
            el
          );
          break;
        }
      }
    }

    showSmartSpeechBubble(text, targetSvgEl) {
      if (!this.bubbleEl || !this.svg) return;

      const stageEl = this.svg.parentElement;
      if (!stageEl) return;

      // 말풍선에서 배치 리워드(부스트 +N%) 표기를 완전히 제거하고 순수 대사만 1줄 최적화 표시
      const rawText = String(text || "").trim();
      const withoutBoost = rawText
        .replace(/\s*\((?:집중\s*)?부스트\s*\+\d+%\)\s*$/g, "")
        .trim();
      // 문장 끝 이모지만 혼자 다음 줄로 떨어지지 않도록 비분리 공백(\u00A0)으로 연결
      const cleanQuote = withoutBoost.replace(
        /\s+([^\s\w가-힣ㄱ-ㅎㅏ-ㅣ.,!?~·()]+)$/u,
        "\u00A0$1"
      );

      this.bubbleEl.innerHTML = "";
      const textSpan = document.createElement("span");
      textSpan.className = "speech-bubble-text";
      textSpan.textContent = cleanQuote;
      this.bubbleEl.appendChild(textSpan);

      this.activeBubbleInstanceId = targetSvgEl?.getAttribute("data-instance-id") || targetSvgEl?.id || null;
      this.bubbleEl.classList.remove("flip-bottom");
      this.bubbleEl.classList.add("visible");

      const stageRect = stageEl.getBoundingClientRect();
      const bubbleW = this.bubbleEl.offsetWidth || 160;
      const bubbleH = this.bubbleEl.offsetHeight || 36;

      // 투명 히트박스(.prop-touch-hitbox)나 조명 글로우(.lamp-dark-aura / .lamp-light-effect)가
      // getBoundingClientRect() 상단을 과도하게 밀어올리지 않도록 실제 오브젝트 상단(top) 기준으로 밀착 계산
      let objCenterX;
      let objTop;
      let objBottom;

      const itemId = targetSvgEl?.getAttribute?.("data-item-id") || null;
      const tf = targetSvgEl?.getAttribute?.("transform") || "";
      const tfMatch = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
      const ctm = this.svg.getScreenCTM?.();

      if (itemId && tfMatch && ctm) {
        const svgX = parseFloat(tfMatch[1]);
        const svgY = parseFloat(tfMatch[2]);
        const bbox = ITEM_LOCAL_BBOX[itemId] || { top: 24, bottom: 10 };
        let visualTop = itemId === "wall_wood_branch" ? 12 : bbox.top;
        let visualBottom = bbox.bottom;

        // 잠자는 강아지 포즈일 때는 높이가 낮아지므로 상단 오프셋 보정
        if (itemId === "living_room_dog") {
          const sleepEl = targetSvgEl.querySelector('[data-part="dog-pose-sleep"]');
          if (sleepEl && sleepEl.style.display !== "none") {
            visualTop = 14;
            visualBottom = 14;
          }
        }

        const screenCenterX = svgX * ctm.a + ctm.e;
        const screenTop = (svgY - visualTop) * ctm.d + ctm.f;
        const screenBottom = (svgY + visualBottom) * ctm.d + ctm.f;

        objCenterX = screenCenterX - stageRect.left;
        objTop = screenTop - stageRect.top;
        objBottom = screenBottom - stageRect.top;
      } else {
        const targetRect = targetSvgEl
          ? targetSvgEl.getBoundingClientRect()
          : stageRect;
        objCenterX = targetRect.left - stageRect.left + targetRect.width / 2;
        objTop = targetRect.top - stageRect.top;
        objBottom = targetRect.bottom - stageRect.top;
      }

      const verticalGap = 10;

      let topPx = objTop - bubbleH - verticalGap;
      if (topPx < 10) {
        topPx = Math.min(
          stageRect.height - bubbleH - 12,
          objBottom + VerticalGapFallback(verticalGap)
        );
        this.bubbleEl.classList.add("flip-bottom");
      } else {
        this.bubbleEl.classList.remove("flip-bottom");
      }

      const edgePad = 12;
      const minLeft = edgePad;
      const maxLeft = Math.max(edgePad, stageRect.width - bubbleW - edgePad);
      const idealLeft = objCenterX - bubbleW / 2;
      const clampedLeft = Math.max(minLeft, Math.min(maxLeft, idealLeft));

      const tailX = Math.max(16, Math.min(bubbleW - 16, objCenterX - clampedLeft));

      this.bubbleEl.style.left = `${Math.round(clampedLeft)}px`;
      this.bubbleEl.style.top = `${Math.round(topPx)}px`;
      this.bubbleEl.style.setProperty("--tail-left", `${Math.round(tailX)}px`);

      if (this.bubbleTimeout) clearTimeout(this.bubbleTimeout);
      this.bubbleTimeout = setTimeout(() => {
        this.hideSpeechBubble();
      }, 2500);
    }

    hideSpeechBubble() {
      this.bubbleEl?.classList.remove("visible");
    }

    startLoop() {
      const step = (now) => {
        const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
        this.lastFrameTime = now;
        const elapsedSec = now / 1000;
        this.update(dt, elapsedSec);
        if (!this.roomLightsOn) {
          this.renderNightLightingFrame(elapsedSec);
        }
        this.rafId = requestAnimationFrame(step);
      };
      this.rafId = requestAnimationFrame(step);
    }

    /**
     * 지상 보행 동물(강아지, 웰시코기, 햄스터, 거북이, 고슴도치)의 다음 보행 목적지 계산
     * - 절대 공중으로 날지 않고:
     *   1) 창틀 선(y=54, 122, 190) 위에 있으면 해당 창틀 선을 따라서만 좌우로 걸어 이동
     *   2) 바닥에 있으면 바닥 영역(y: 220 ~ maxY) 내에서만 자연스럽게 걸어 이동
     */
    pickGroundWalkTarget(curX, curY, itemId) {
      const bounds = this.getStageSvgBounds();
      const btn = this.getFocusButtonSvgMetrics();
      const bottomOffset = ITEM_BOTTOM_OFFSET[itemId] || 0;
      const allowWindowBar =
        !FLOOR_ONLY_PETS.has(itemId) &&
        (CLIMBER_PETS.has(itemId) || GROUND_LADDER_PETS.has(itemId) || FLYER_PETS.has(itemId));
      const rawBar = allowWindowBar ? this.getCurrentWindowBar(curX, curY, itemId) : null;
      const curBar =
        rawBar && GROUND_LADDER_PETS.has(itemId) && rawBar.y !== WINDOW_SILL_Y ? null : rawBar;

      if (curBar) {
        // 현재 있는 4각 창틀 가로 선 위를 따라 좌우로만 보행 (바닥면이 창틀 선에 정확히 맞닿음)
        const span = Math.max(20, curBar.walkMaxX - curBar.walkMinX);
        const nextX = curBar.walkMinX + Math.random() * span;
        return this.clampPositionForItem(nextX, curBar.y - bottomOffset, itemId);
      }

      // 창틀 선 아래 바닥 영역 내에서만 보행
      const minFloorY = FLOOR_MIN_Y - bottomOffset;
      const maxFloorY = Math.max(minFloorY + 30, btn.topY - 22 - bottomOffset);
      const nextX =
        bounds.minX + 34 + Math.random() * Math.max(40, bounds.maxX - bounds.minX - 68);
      const deltaY = (Math.random() - 0.5) * 75;
      const baseFloorY = curY < minFloorY ? Math.max(minFloorY + 40, 260) : curY;
      const nextY = Math.max(minFloorY, Math.min(maxFloorY, baseFloorY + deltaY));
      return this.clampPositionForItem(nextX, nextY, itemId);
    }

    // ================= [원목 사다리 1마리 전용 점유 제어] =================
    isLadderOccupiedByOther(entity) {
      if (!this.ladderOccupantEntity || this.ladderOccupantEntity === entity) return false;
      const occ = this.ladderOccupantEntity;
      const stillClimbingOrQueued =
        occ.state === "climb_ladder" ||
        (Array.isArray(occ.pathQueue) && occ.pathQueue.some((s) => s.mode === "climb_ladder"));
      if (!stillClimbingOrQueued) {
        this.ladderOccupantEntity = null;
        return false;
      }
      return true;
    }

    claimLadder(entity) {
      if (!entity) return false;
      if (this.isLadderOccupiedByOther(entity)) return false;
      this.ladderOccupantEntity = entity;
      return true;
    }

    releaseLadder(entity = null) {
      if (!entity || this.ladderOccupantEntity === entity) {
        this.ladderOccupantEntity = null;
      }
    }

    // ================= [새 횃대/나뭇가지 동적 자리 배치 (1마리 중앙 ↔ 2마리 좌우 양보 · 좌/우 벽 자동 반전 대칭)] =================
    applyWallBranchFlip(el, x) {
      if (!el || Number.isNaN(x)) return;
      const isLeftWall = x < VIEWBOX_W / 2;
      const visual =
        el.querySelector(".prop-drag-visual") ||
        el.querySelector(".extra-instance-inner");
      el.dataset.branchFlip = isLeftWall ? "-1" : "1";
      if (visual) {
        if (isLeftWall) {
          visual.setAttribute("transform", "scale(-1, 1)");
        } else {
          visual.removeAttribute("transform");
        }
      }
    }

    evictPerchOccupantsByTypeAndEl(propId, el) {
      if (!this.perchOccupants || !propId) return;
      const instId = el?.getAttribute("data-instance-id") || null;
      const primaryInstId =
        !instId && appStorage && typeof appStorage.getPrimaryInstanceId === "function"
          ? appStorage.getPrimaryInstanceId(propId)
          : null;
      const targetKeys = new Set();
      if (instId) targetKeys.add(`${propId}:${instId}`);
      if (primaryInstId) targetKeys.add(`${propId}:${primaryInstId}`);
      if (!instId) targetKeys.add(`${propId}:0`);

      targetKeys.forEach((key) => {
        const birds = (this.perchOccupants.get(key) || []).slice();
        if (birds.length === 0) return;
        birds.forEach((b) => {
          this.leavePerch(b);
          if (b && b.state !== "fly") {
            b.state = "idle";
            b.stateTimer = 0.25;
          }
        });
      });
    }

    getAllActivePerches() {
      const list = [];
      this.getAllPlacedInstancesOf("wall_wood_branch").forEach((bp, idx) => {
        const isLeftWall = bp.x < VIEWBOX_W / 2;
        list.push({
          key: `wall_wood_branch:${bp.instanceId || idx}`,
          type: "wall_wood_branch",
          isLeftWall,
          centerX: isLeftWall ? bp.x + 3.5 : bp.x - 3.5,
          barY: bp.y - 5.5,
          slotStep: 20.0,
          halfSpan: 20.0
        });
      });
      this.getAllPlacedInstancesOf("wooden_bird_perch").forEach((pp, idx) => {
        list.push({
          key: `wooden_bird_perch:${pp.instanceId || idx}`,
          type: "wooden_bird_perch",
          centerX: pp.x,
          barY: pp.y - 53.5,
          slotStep: 20.5,
          halfSpan: 20.5
        });
      });
      return list;
    }

    getPerchInfoByKey(perchKey) {
      if (!perchKey) return null;
      return this.getAllActivePerches().find((p) => p.key === perchKey) || null;
    }

    ensurePerchSlotsMap() {
      if (!this.perchSlots) {
        this.perchSlots = new Map(); // perchKey -> [slot0, slot1, slot2] (각 슬롯 1개체 occupiedBy 잠금)
      }
      return this.perchSlots;
    }

    getPerchSlotArray(perchKey, createIfMissing = false) {
      const map = this.ensurePerchSlotsMap();
      let slots = map.get(perchKey);
      if (!slots && createIfMissing) {
        slots = [null, null, null];
        map.set(perchKey, slots);
      }
      if (!slots) return null;

      // 유효하지 않은(이미 다른 횃대로 이동했거나 해제된) 개체 정리
      for (let i = 0; i < 3; i += 1) {
        const s = slots[i];
        if (!s) continue;
        s.birds = (s.birds || []).filter((b) => b && b.assignedPerchKey === perchKey);
        if (s.birds.length === 0) {
          slots[i] = null;
        }
      }
      return slots;
    }

    getPerchEntityKey(birdEntity) {
      if (!birdEntity) return null;
      if (this.isMiniPerchBird(birdEntity)) {
        // 미니 앵무새 2마리(복숭아 코랄 + 연노랑 짝꿍)는 1쌍 = 1개체로 동일 슬롯 공유
        if (birdEntity.instanceId) {
          const baseId = String(birdEntity.instanceId).replace(/__mate$/, "");
          return `lovebird_pair:${baseId}`;
        }
        return "lovebird_pair:primary";
      }
      if (birdEntity.instanceId) {
        return `${birdEntity.itemId || "bird"}:${birdEntity.instanceId}`;
      }
      const primaryId = Object.keys(this.animals || {}).find((k) => this.animals[k] === birdEntity);
      return `${primaryId || birdEntity.itemId || "bird"}:primary`;
    }

    cleanupUnplacedPerches() {
      if (!this.perchOccupants) return;
      const slotsMap = this.ensurePerchSlotsMap();
      const activeKeys = new Set(this.getAllActivePerches().map((p) => p.key));
      const allKeys = new Set([...this.perchOccupants.keys(), ...slotsMap.keys()]);
      allKeys.forEach((key) => {
        if (!activeKeys.has(key)) {
          const birds = this.perchOccupants.get(key) || [];
          birds.forEach((b) => {
            if (b && b.assignedPerchKey === key) {
              b.assignedPerchKey = null;
              b.assignedPerchSlot = null;
              b.perchFaceDir = null;
            }
          });
          this.perchOccupants.delete(key);
          slotsMap.delete(key);
        }
      });
    }

    isMiniPerchBird(entity) {
      return Boolean(
        entity &&
          (entity === this.animals.lovebird_pair ||
            entity === this.animals.lovebird_pair_mate ||
            entity.itemId === "lovebird_pair" ||
            entity.itemId === "lovebird_pair_mate")
      );
    }

    canJoinPerch(birdEntity, perchKey) {
      if (!birdEntity || !perchKey) return false;
      const entityKey = this.getPerchEntityKey(birdEntity);
      if (!entityKey) return false;
      const slots = this.getPerchSlotArray(perchKey, false);
      if (!slots) return true;

      // 이미 같은 개체(또는 미니 앵무새 짝꿍)가 점유 중인 슬롯이 있는 경우
      const ownSlot = slots.find((s) => s && s.occupiedBy === entityKey);
      if (ownSlot) {
        if (ownSlot.birds.includes(birdEntity)) return true;
        return ownSlot.kind === "mini" && ownSlot.birds.length < 2;
      }

      // 빈 슬롯(slot 0, 1, 2 중 null)이 1개 이상 남아있으면 합류 가능
      return slots.some((s) => s === null);
    }

    syncPerchSlotLayout(perchKey) {
      if (!perchKey || !this.perchOccupants) return;
      const perch = this.getPerchInfoByKey(perchKey);
      const slotsMap = this.ensurePerchSlotsMap();
      const slots = this.getPerchSlotArray(perchKey, false);

      if (!perch) {
        const rawList = this.perchOccupants.get(perchKey) || [];
        rawList.forEach((b) => {
          if (b) {
            b.assignedPerchKey = null;
            b.assignedPerchSlot = null;
            b.perchFaceDir = null;
          }
        });
        this.perchOccupants.delete(perchKey);
        slotsMap.delete(perchKey);
        return;
      }

      if (!slots || slots.every((s) => s === null)) {
        this.perchOccupants.delete(perchKey);
        slotsMap.delete(perchKey);
        return;
      }

      const flatBirds = [];
      slots.forEach((s) => {
        if (s && s.birds) {
          s.birds.forEach((b) => flatBirds.push(b));
        }
      });
      this.perchOccupants.set(perchKey, flatBirds);

      const assignBirdSlot = (bird, tx, faceDir, slotIdx) => {
        bird.assignedPerchSlot = slotIdx;
        bird.perchTargetX = tx;
        bird.perchTargetY = perch.barY;
        bird.perchFaceDir = faceDir;
        if (bird.state === "fly") {
          bird.targetX = tx;
          bird.targetY = perch.barY;
        } else if (Math.abs(bird.x - tx) > 1.5 || Math.abs(bird.y - perch.barY) > 1.5) {
          bird.targetX = tx;
          bird.targetY = perch.barY;
          bird.moveDir = tx >= bird.x ? 1 : -1;
          bird.nextActionAfterWalk = "perch_settle";
          bird.state = "walk";
        }
      };

      // 미니 앵무새 쌍 순서 일관화 (복숭아 코랄 왼쪽·연노랑 오른쪽 고정으로 교차 겹침 방지)
      const orderMiniPair = (birds) => {
        if (birds.length < 2) return birds;
        const firstIsMate =
          birds[0] === this.animals.lovebird_pair_mate || birds[0].itemId === "lovebird_pair_mate";
        return firstIsMate ? [birds[1], birds[0]] : [birds[0], birds[1]];
      };

      // 균등 3슬롯(좌 0 · 중 1 · 우 2) 좌표 계산
      const step = perch.slotStep || perch.halfSpan || 20.0;
      const slotXs = [perch.centerX - step, perch.centerX, perch.centerX + step];

      for (let idx = 0; idx < 3; idx += 1) {
        const slot = slots[idx];
        if (!slot || slot.birds.length === 0) continue;
        const slotX = slotXs[idx];
        const defaultFace = idx === 0 ? 1 : idx === 2 ? -1 : null;

        if (slot.kind === "mini" && slot.birds.length === 2) {
          // 미니 앵무새 1쌍(2마리)은 같은 슬롯 안에서 알콩달콩 마주 보고 안착 (3쌍 6마리까지 옹기종기 수용)
          const [leftMini, rightMini] = orderMiniPair(slot.birds);
          const pairHalfGap = 4.8;
          assignBirdSlot(leftMini, slotX - pairHalfGap, 1, idx);
          assignBirdSlot(rightMini, slotX + pairHalfGap, -1, idx);
        } else {
          assignBirdSlot(slot.birds[0], slotX, defaultFace, idx);
        }
      }
    }

    joinPerch(birdEntity, perchInfo, preferredX = null) {
      if (!birdEntity || !perchInfo) return null;
      if (birdEntity.assignedPerchKey && birdEntity.assignedPerchKey !== perchInfo.key) {
        this.leavePerch(birdEntity);
      }
      if (!this.canJoinPerch(birdEntity, perchInfo.key)) return null;

      const entityKey = this.getPerchEntityKey(birdEntity);
      const isMini = this.isMiniPerchBird(birdEntity);
      const slots = this.getPerchSlotArray(perchInfo.key, true);

      // 1) 이미 같은 개체(또는 미니 앵무새 짝꿍)가 점유한 슬롯에 합류
      let targetIdx = slots.findIndex((s) => s && s.occupiedBy === entityKey);
      if (targetIdx >= 0) {
        if (!slots[targetIdx].birds.includes(birdEntity)) {
          slots[targetIdx].birds.push(birdEntity);
        }
      } else {
        // 2) 빈 슬롯(0:좌, 1:중, 2:우) 중 가장 자연스러운 슬롯 선택
        const step = perchInfo.slotStep || perchInfo.halfSpan || 20.0;
        const slotXs = [perchInfo.centerX - step, perchInfo.centerX, perchInfo.centerX + step];
        const emptyIndices = [];
        for (let i = 0; i < 3; i += 1) {
          if (slots[i] === null) emptyIndices.push(i);
        }
        if (emptyIndices.length === 0) return null;

        if (typeof preferredX === "number" && !Number.isNaN(preferredX)) {
          emptyIndices.sort((aIdx, bIdx) => Math.abs(slotXs[aIdx] - preferredX) - Math.abs(slotXs[bIdx] - preferredX));
          targetIdx = emptyIndices[0];
        } else if (emptyIndices.length === 3) {
          // 첫 번째로 앉을 때는 중앙(1) 우선으로 균형감 있게 안착
          targetIdx = 1;
        } else {
          const refX = typeof birdEntity.x === "number" ? birdEntity.x : perchInfo.centerX;
          emptyIndices.sort((aIdx, bIdx) => Math.abs(slotXs[aIdx] - refX) - Math.abs(slotXs[bIdx] - refX));
          targetIdx = emptyIndices[0];
        }

        slots[targetIdx] = {
          occupiedBy: entityKey,
          kind: isMini ? "mini" : "big",
          birds: [birdEntity]
        };
      }

      birdEntity.assignedPerchKey = perchInfo.key;
      birdEntity.assignedPerchSlot = targetIdx;
      this.syncPerchSlotLayout(perchInfo.key);
      return {
        x: birdEntity.perchTargetX ?? perchInfo.centerX,
        y: birdEntity.perchTargetY ?? perchInfo.barY
      };
    }

    tryAttachDroppedBirdToPerch(birdEntity, itemId, dropX, dropY) {
      if (!birdEntity || !FLYER_PETS.has(itemId)) return null;
      const perches = this.getAllActivePerches();
      for (let i = 0; i < perches.length; i += 1) {
        const p = perches[i];
        const maxSpan = p.type === "wall_wood_branch" ? 38 : 36;
        if (Math.abs(dropX - p.centerX) <= maxSpan && Math.abs(dropY - p.barY) <= 18) {
          if (this.canJoinPerch(birdEntity, p.key)) {
            const slot = this.joinPerch(birdEntity, p, dropX);
            if (slot) {
              return {
                x: this.clampPositionForItem(slot.x, slot.y, itemId).x,
                y: slot.y
              };
            }
          }
          break;
        }
      }
      if (birdEntity.assignedPerchKey) {
        this.leavePerch(birdEntity);
      }
      return null;
    }

    leavePerch(birdEntity) {
      if (!birdEntity || !birdEntity.assignedPerchKey) return;
      const oldKey = birdEntity.assignedPerchKey;
      birdEntity.assignedPerchKey = null;
      birdEntity.assignedPerchSlot = null;
      birdEntity.perchFaceDir = null;

      const slots = this.getPerchSlotArray(oldKey, false);
      if (slots) {
        for (let i = 0; i < 3; i += 1) {
          const s = slots[i];
          if (!s) continue;
          s.birds = s.birds.filter((b) => b && b !== birdEntity);
          if (s.birds.length === 0) {
            slots[i] = null;
          }
        }
      }

      const existing = (this.perchOccupants.get(oldKey) || []).filter((b) => b && b !== birdEntity);
      if (existing.length > 0) {
        this.perchOccupants.set(oldKey, existing);
      } else {
        this.perchOccupants.delete(oldKey);
      }
      this.syncPerchSlotLayout(oldKey);
    }

    /**
     * 1층 바닥 ↔ 2층 창틀 가로선 사이를 고정 원목 사다리(LADDER_X)를 통해
     * [사다리 앞까지 걷기 → 사다리 한 칸씩 오르내리기 → 창틀/바닥 걸어서 목적지 이동] 경로로 연결
     * - 1마리 전용 점유 체크: 다른 동물이 사다리를 이용 중이면 현재 층에서 대기/보행으로 자연스럽게 전환
     */
    startLadderPath(entity, itemId, targetX, targetY, finalAction = null, isDog = false) {
      const bottomOffset = ITEM_BOTTOM_OFFSET[itemId] || 0;
      const curX = entity.x;
      const curY = isDog ? entity.baseY : entity.y;
      const sillY = WINDOW_SILL_Y - bottomOffset;
      const ladderFootY = LADDER_BOTTOM_Y - bottomOffset;

      // 거북이(FLOOR_ONLY_PETS)는 사다리·창틀 진입 불가 → 항상 바닥 내 직접 보행
      if (FLOOR_ONLY_PETS.has(itemId)) {
        const minFloorY = FLOOR_MIN_Y - bottomOffset;
        const safeY = Math.max(minFloorY, targetY);
        entity.pathQueue = [{ mode: "walk", x: targetX, y: safeY }];
        entity.finalActionAfterPath = finalAction;
        this.advanceEntityPath(entity, isDog);
        return;
      }

      const curIsUpper = curY + bottomOffset <= WINDOW_SILL_Y + 12;
      const targetIsUpper = targetY + bottomOffset <= WINDOW_SILL_Y + 12;
      const needsLadder = (!curIsUpper && targetIsUpper) || (curIsUpper && !targetIsUpper);

      if (needsLadder && !this.claimLadder(entity)) {
        // 이미 다른 동물이 사다리를 이용 중이면 겹쳐 진입하지 않고 현재 층에서 잠시 대기하거나 주변을 걸음
        entity.pathQueue = [];
        entity.finalActionAfterPath = null;
        entity.nextActionAfterWalk = null;
        if (Math.random() < 0.55) {
          entity.state = "idle";
          entity.stateTimer = 1.6 + Math.random() * 1.4;
        } else {
          const sameFloorTarget = this.pickGroundWalkTarget(curX, curY, itemId);
          entity.pathQueue = [{ mode: "walk", x: sameFloorTarget.x, y: sameFloorTarget.y }];
          this.advanceEntityPath(entity, isDog);
        }
        return;
      }

      const steps = [];
      if (!curIsUpper && targetIsUpper) {
        // 1층 바닥 → 사다리 하단 → 사다리 등반 → 2층 창틀 가로선 → 목적지
        steps.push({ mode: "walk", x: LADDER_X, y: ladderFootY });
        steps.push({ mode: "climb_ladder", x: LADDER_X, y: sillY });
        if (targetY < sillY - 12) {
          // 중간/상단 창틀 목표(고양이·햄스터)라면 창틀 위 목표 X 아래까지 걸은 뒤 가볍게 점프
          const hopFromX = Math.max(134, Math.min(246, targetX));
          steps.push({ mode: "walk", x: hopFromX, y: sillY });
          steps.push({ mode: "jump_to", x: targetX, y: targetY });
        } else {
          steps.push({ mode: "walk", x: targetX, y: targetY });
        }
      } else if (curIsUpper && !targetIsUpper) {
        // 2층 창틀(또는 상위 창살) → 사다리 상단 → 사다리 하강 → 1층 바닥 목적지
        if (curY < sillY - 12) {
          const downToSillX = Math.max(134, Math.min(246, curX));
          steps.push({ mode: "jump_to", x: downToSillX, y: sillY });
        }
        steps.push({ mode: "walk", x: LADDER_X, y: sillY });
        steps.push({ mode: "climb_ladder", x: LADDER_X, y: ladderFootY });
        steps.push({ mode: "walk", x: targetX, y: targetY });
      } else {
        // 같은 층 내 이동
        steps.push({ mode: "walk", x: targetX, y: targetY });
      }

      entity.pathQueue = steps;
      entity.finalActionAfterPath = finalAction;
      this.advanceEntityPath(entity, isDog);
    }

    advanceEntityPath(entity, isDog = false) {
      if (!Array.isArray(entity.pathQueue) || entity.pathQueue.length === 0) {
        return false;
      }
      const nextStep = entity.pathQueue.shift();
      const curX = entity.x;
      const curY = isDog ? entity.baseY : entity.y;

      if (nextStep.mode === "climb_ladder") {
        if (!this.claimLadder(entity)) {
          entity.pathQueue = [];
          entity.finalActionAfterPath = null;
          entity.nextActionAfterWalk = null;
          entity.state = "idle";
          entity.stateTimer = 1.6;
          return false;
        }
        entity.targetX = nextStep.x;
        entity.targetY = nextStep.y;
        entity.state = "climb_ladder";
        entity.climbPhase = 0;
        entity.nextActionAfterWalk =
          entity.pathQueue.length === 0 ? entity.finalActionAfterPath : null;
        return true;
      }

      if (nextStep.mode === "jump_to" && !isDog) {
        entity.startX = curX;
        entity.startY = curY;
        entity.targetX = nextStep.x;
        entity.targetY = nextStep.y;
        if (Math.abs(nextStep.x - curX) > 1) {
          entity.moveDir = nextStep.x >= curX ? 1 : -1;
        }
        entity.nextActionAfterJump =
          entity.pathQueue.length === 0 ? entity.finalActionAfterPath : null;
        entity.state = "crouch_jump";
        entity.stateTimer = 0.24;
        return true;
      }

      // 기본 walk 스텝
      if ("tentPhase" in nextStep) {
        entity.tentInsidePhase = nextStep.tentPhase;
      }
      entity.targetX = nextStep.x;
      entity.targetY = nextStep.y;
      if (Math.abs(nextStep.x - curX) > 1) {
        entity.moveDir = nextStep.x >= curX ? 1 : -1;
      }
      entity.nextActionAfterWalk =
        entity.pathQueue.length === 0 ? entity.finalActionAfterPath : null;
      entity.state = "walk";
      return true;
    }

    /**
     * 강아지의 5단계 행동 상태(walk, idle, play, rest, react + 베이지 방석 낮잠 연동) 전환
     */
    pickNextDogState(targetDog = this.dog) {
      const d = targetDog || this.dog;
      const isMainDog = d === this.dog;
      if (isMainDog && this.cotOccupantKey === "living_room_dog") {
        // 펫 코트 휴식이 끝나면 점유 해제 후 거실로 내려와 다음 행동 선택
        this.releasePetCot("living_room_dog");
      }
      if (d.activeBowlKey) {
        this.releaseBowl(d);
      }
      if (d.activeTentKey) {
        const leftTent = this.getActiveTeepeeTents().find((t) => t.key === d.activeTentKey);
        if (leftTent) {
          // 티피 텐트 휴식이 끝나면 반드시 정면 입구를 통해 앞으로 걸어 나온 뒤 점유 해제
          this.startTentExitPath(d, "living_room_dog", leftTent, true);
          return;
        }
        this.releaseTent(d);
      }

      const roll = Math.random();
      const hasCushion = this.placedItems.has("beige_cushion");
      const dogBottomOffsetInit = ITEM_BOTTOM_OFFSET.living_room_dog || 17;
      const dogOnSillInit = d.baseY + dogBottomOffsetInit <= WINDOW_SILL_Y + 12;

      // 물그릇(ceramic_bowl): 바닥에 빈 물그릇이 있으면 일정 확률로 옆으로 다가가 물 마시기
      if (!dogOnSillInit && roll < 0.16) {
        const freeBowls = this.getActiveWaterBowls().filter(
          (b) => b.y >= FLOOR_MIN_Y - 24 && !this.bowlOccupants.get(b.key)
        );
        if (freeBowls.length > 0) {
          const bowl = freeBowls[Math.floor(Math.random() * freeBowls.length)];
          if (this.claimBowl(bowl.key, d)) {
            const mode = Math.random() < 0.5 ? "eat" : "drink";
            const spot = this.getBowlDrinkSpot(bowl, "living_room_dog", d.x, mode);
            d.bowlMode = mode;
            d.pathQueue = [];
            d.targetX = spot.x;
            d.targetY = spot.y;
            d.moveDir = spot.x >= d.x ? 1 : -1;
            d.nextActionAfterWalk = "drink_water";
            d.state = "walk";
            return;
          }
        }
      }

      // 티피 텐트(cozy_tent_house): 바닥에 빈 텐트가 있으면 정면 입구 앞 경유 후 안으로 들어가 빼꼼 휴식
      if (!dogOnSillInit && roll >= 0.16 && roll < 0.30) {
        const freeTents = this.getActiveTeepeeTents().filter(
          (t) => t.y >= FLOOR_MIN_Y - 12 && !this.isTentOccupied(t.key, d)
        );
        if (freeTents.length > 0) {
          const tent = freeTents[Math.floor(Math.random() * freeTents.length)];
          if (this.claimTent(tent.key, d)) {
            this.startTentEntryPath(d, "living_room_dog", tent, true);
            return;
          }
        }
      }

      // 노즈워크 당근 매트(carrot_nosework_mat): 바닥에 배치돼 있으면 높은 빈도로 다가가 코를 킁킁대며 당근 흔들기
      if (!dogOnSillInit && roll >= 0.26 && roll < 0.44) {
        const mats = [];
        this.svg.querySelectorAll('[data-item-id="carrot_nosework_mat"]').forEach((node) => {
          if (node.style.display === "none" || !node.isConnected) return;
          const tf = node.getAttribute("transform") || "";
          const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
          if (!m) return;
          const x = parseFloat(m[1]);
          const y = parseFloat(m[2]);
          if (!Number.isNaN(x) && !Number.isNaN(y) && y >= FLOOR_MIN_Y - 24) {
            mats.push({ x, y, el: node });
          }
        });
        if (mats.length > 0) {
          const mat = mats[Math.floor(Math.random() * mats.length)];
          const side = d.x < mat.x ? -18 : 18;
          const spot = this.clampPositionForItem(mat.x + side, mat.y + 4, "living_room_dog");
          d.pathQueue = [];
          d.targetMatEl = mat.el;
          d.targetX = spot.x;
          d.targetY = spot.y;
          d.moveDir = mat.x >= spot.x ? 1 : -1;
          d.nextActionAfterWalk = "sniff_mat";
          d.state = "walk";
          return;
        }
      }

      // 작은 숲 테라리움(glass_terrarium): 강아지가 앞 바닥으로 다가가 유리 안 도마뱀과 나비를 신기하게 구경
      if (!dogOnSillInit && roll >= 0.44 && roll < 0.54) {
        const tanks = [];
        this.svg.querySelectorAll('[data-item-id="glass_terrarium"]').forEach((node) => {
          if (node.style.display === "none" || !node.isConnected) return;
          const tf = node.getAttribute("transform") || "";
          const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
          if (!m) return;
          const x = parseFloat(m[1]);
          const y = parseFloat(m[2]);
          if (!Number.isNaN(x) && !Number.isNaN(y) && y >= FLOOR_MIN_Y - 24) {
            tanks.push({ x, y, el: node });
          }
        });
        if (tanks.length > 0) {
          const tank = tanks[Math.floor(Math.random() * tanks.length)];
          const side = d.x < tank.x ? -32 : 32;
          const spot = this.clampPositionForItem(tank.x + side, tank.y + 12, "living_room_dog");
          d.pathQueue = [];
          d.targetX = spot.x;
          d.targetY = spot.y;
          d.moveDir = tank.x >= spot.x ? 1 : -1;
          d.nextActionAfterWalk = "watch_terrarium";
          d.state = "walk";
          return;
        }
      }

      // 포근한 펫 코트(rattan_basket)가 비어 있고 강아지가 바닥에 있으면 일정 확률로 1마리 전용 점유 후 올라가 휴식
      if (isMainDog && !dogOnSillInit && !this.cotOccupantKey && this.getActivePetCotPosition() && roll < 0.24) {
        if (this.claimPetCot("living_room_dog")) {
          const cotSpot = this.getPetCotRestSpot("living_room_dog");
          if (cotSpot) {
            const dist = Math.hypot(cotSpot.x - d.x, cotSpot.y - d.baseY);
            if (dist <= 6) {
              d.x = cotSpot.x;
              d.baseY = cotSpot.y;
              d.y = cotSpot.y;
              d.state = "rest";
              d.stateTimer = 8.5 + Math.random() * 5.0;
            } else {
              d.pendingPath = [];
              d.targetX = cotSpot.x;
              d.targetY = cotSpot.y;
              d.moveDir = cotSpot.x >= d.x ? 1 : -1;
              d.nextActionAfterWalk = "rest_on_cot";
              d.state = "walk";
            }
            return;
          }
          this.releasePetCot("living_room_dog");
        }
      }

      // 거실에 방석·소파가 있으면 중복 배치된 모든 인스턴스 중 비어 있는 곳을 우선 선택해 낮잠(rest)
      // (티피 텐트는 전용 1마리 점유 잠금 claimTent 경로로만 입실)
      const restFurnitureSpots = [];
      this.getAllPlacedInstancesOf("beige_cushion").forEach((p) => {
        restFurnitureSpots.push({ x: p.x, y: p.y - 10, instanceId: p.instanceId });
      });
      this.getAllPlacedInstancesOf("cozy_single_sofa").forEach((p) => {
        restFurnitureSpots.push({ x: p.x, y: p.y - 16, instanceId: p.instanceId });
      });

      if (restFurnitureSpots.length > 0 && roll < 0.30) {
        const picked = this.pickAvailableTargetSpot(restFurnitureSpots, d, 20);
        if (picked) {
          const target = this.clampPositionForItem(
            picked.x + (Math.random() - 0.5) * 8,
            picked.y,
            "living_room_dog"
          );
          const dist = Math.hypot(target.x - d.x, target.y - d.baseY);
          if (dist <= 6) {
            d.state = "rest";
            d.stateTimer = 5.5 + Math.random() * 3.5;
          } else {
            this.startLadderPath(d, "living_room_dog", target.x, target.y, "rest_on_cushion", true);
          }
          return;
        }
      }

      // 강아지가 사다리를 타고 2층 창틀 구경(또는 창틀에서 1층 바닥 복귀)
      const dogBottomOffset = ITEM_BOTTOM_OFFSET.living_room_dog || 17;
      const dogOnSill = d.baseY + dogBottomOffset <= WINDOW_SILL_Y + 12;
      if (roll >= 0.30 && roll < 0.44) {
        if (dogOnSill) {
          const floorTarget = this.clampPositionForItem(
            76 + Math.random() * 228,
            235 + Math.random() * 95,
            "living_room_dog"
          );
          this.startLadderPath(d, "living_room_dog", floorTarget.x, floorTarget.y, null, true);
        } else {
          const sillSpots = [92, 162, 224, 262];
          if (this.placedItems.has("goldfish_bowl")) {
            const fp = this.getCurrentItemPosition("goldfish_bowl");
            sillSpots.push(Math.max(48, Math.min(332, fp.x - 26)));
          }
          const pickX = sillSpots[Math.floor(Math.random() * sillSpots.length)];
          const sillTarget = this.clampPositionForItem(
            pickX,
            WINDOW_SILL_Y - dogBottomOffset,
            "living_room_dog"
          );
          this.startLadderPath(d, "living_room_dog", sillTarget.x, sillTarget.y, null, true);
        }
        return;
      }

      if (roll < 0.58) {
        // 1. walk: 현재 표면(창틀 선 또는 바닥)을 따라 실제로 발을 움직여 걷기
        const target = this.pickGroundWalkTarget(d.x, d.baseY, "living_room_dog");
        this.startLadderPath(d, "living_room_dog", target.x, target.y, null, true);
      } else if (roll < 0.72) {
        // 2. idle: 숨쉬기 + 눈 깜빡임 + 꼬리 살랑이기
        d.state = "idle";
        d.stateTimer = 3.2 + Math.random() * 3.5;
      } else if (roll < 0.88) {
        // 3. play: 배 깔고 앞발 꼼지락 장난치기 또는 기지개 켜기
        d.state = "play";
        d.playSubMode = Math.random() < 0.5 ? "patter" : "bow";
        d.stateTimer = 3.0 + Math.random() * 2.5;
      } else {
        // 4. rest: 자리에 동그랗게 웅크려 눈 감고 쉬기
        d.state = "rest";
        d.stateTimer = 4.5 + Math.random() * 3.5;
      }
    }

    /**
     * 동물 9종(고양이 2종, 햄스터, 왕관앵무, 웰시코기, 거북이, 고슴도치, 토끼, 금붕어)의 다음 상태 결정
     * - 왕관앵무: 원목 새 횃대(wooden_bird_perch) & 포근한 벽면 나뭇가지(wall_wood_branch) 착지 연동
     * - 고양이 2종: 미니 원목 캣타워(mini_cat_tower) 2·3단 발판 점프 & 베이지 방석(beige_cushion) 낮잠 연동
     * - 햄스터: 우드 햄스터 쳇바퀴(hamster_wheel) 탑승 3~6초 달리기 연동
     * - 웰시코기·토끼·고슴도치·거북이: 베이지 방석(beige_cushion) 위 낮잠·휴식 연동
     */
    pickNextAnimalState(itemId, a) {
      const isPrimaryPet = this.animals[itemId] === a;
      if (isPrimaryPet && this.cotOccupantKey === itemId) {
        // 펫 코트 휴식이 끝나면 점유 해제 후 거실로 내려와 다음 행동 선택
        this.releasePetCot(itemId);
      }
      if (a.activeBowlKey) {
        this.releaseBowl(a);
      }
      if (a.activeFishbowlKey) {
        this.releaseFishbowl(a);
      }
      if (a.activeTunnelKey) {
        this.releaseTunnel(a);
      }
      if (a.activeTentKey) {
        const leftTent = this.getActiveTeepeeTents().find((t) => t.key === a.activeTentKey);
        if (leftTent) {
          // 티피 텐트 휴식이 끝나면 반드시 정면 입구를 통해 앞으로 걸어 나온 뒤 점유 해제
          this.startTentExitPath(a, itemId, leftTent, false);
          return;
        }
        this.releaseTent(a);
      }

      const bounds = this.getStageSvgBounds();
      const btn = this.getFocusButtonSvgMetrics();
      const roll = Math.random();
      const hasCushion = this.placedItems.has("beige_cushion");
      const cushionPos = hasCushion ? this.getCurrentItemPosition("beige_cushion") : null;

      // 물그릇(ceramic_bowl) & 티피 텐트(cozy_tent_house): 육지 동물 7종이 바닥에 있을 때 1마리 전용 점유
      if (GROUND_INTERACT_PETS.has(itemId)) {
        const curBar = this.getCurrentWindowBar(a.x, a.y, itemId);
        const offset = ITEM_BOTTOM_OFFSET[itemId] || 0;
        const onFloor = !curBar && a.y + offset > WINDOW_SILL_Y + 14;
        if (onFloor && roll < 0.16) {
          const freeBowls = this.getActiveWaterBowls().filter(
            (b) => b.y >= FLOOR_MIN_Y - 24 && !this.bowlOccupants.get(b.key)
          );
          if (freeBowls.length > 0) {
            const bowl = freeBowls[Math.floor(Math.random() * freeBowls.length)];
            if (this.claimBowl(bowl.key, a)) {
              const mode = Math.random() < 0.5 ? "eat" : "drink";
              const spot = this.getBowlDrinkSpot(bowl, itemId, a.x, mode);
              a.bowlMode = mode;
              a.pathQueue = [];
              a.pauseDuringWalk = 0;
              a.targetX = spot.x;
              a.targetY = spot.y;
              a.moveDir = spot.x >= a.x ? 1 : -1;
              a.nextActionAfterWalk = "drink_water";
              a.state = "walk";
              return;
            }
          }
        }
        if (onFloor && roll >= 0.16 && roll < 0.30) {
          const freeTents = this.getActiveTeepeeTents().filter(
            (t) => t.y >= FLOOR_MIN_Y - 12 && !this.isTentOccupied(t.key, a)
          );
          if (freeTents.length > 0) {
            const tent = freeTents[Math.floor(Math.random() * freeTents.length)];
            if (this.claimTent(tent.key, a)) {
              this.startTentEntryPath(a, itemId, tent, false);
              return;
            }
          }
        }
        // 고양이 2종(하얀 고양이·까만 고양이): 바닥에 놓인 빈 금붕어 어항이 있으면 일정 확률로 다가가 장난치기
        if ((itemId === "window_cat" || itemId === "tuxedo_cat") && onFloor && roll >= 0.30 && roll < 0.44) {
          const freeFishbowls = this.getActiveGoldfishBowls().filter(
            (fb) => fb.isFloor && !this.fishbowlOccupants.get(fb.key)
          );
          if (freeFishbowls.length > 0) {
            const fb = freeFishbowls[Math.floor(Math.random() * freeFishbowls.length)];
            if (this.claimFishbowl(fb.key, a)) {
              const spot = this.getFishbowlTeaseSpot(fb, itemId, a.x);
              a.pathQueue = [];
              a.pauseDuringWalk = 0;
              a.targetX = spot.x;
              a.targetY = spot.y;
              a.moveDir = spot.x >= a.x ? 1 : -1;
              a.nextActionAfterWalk = "tease_fish";
              a.state = "walk";
              return;
            }
          }
        }
        // 노즈워크 당근 매트(carrot_nosework_mat): 토끼·판다·햄스터가 높은 빈도로 다가가 킁킁대며 당근 흔들기
        if (
          (itemId === "white_rabbit" || itemId === "fennec_fox" || itemId === "hamster_friend") &&
          onFloor &&
          roll >= 0.26 &&
          roll < 0.48
        ) {
          const mats = [];
          this.svg.querySelectorAll('[data-item-id="carrot_nosework_mat"]').forEach((node) => {
            if (node.style.display === "none" || !node.isConnected) return;
            const tf = node.getAttribute("transform") || "";
            const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
            if (!m) return;
            const x = parseFloat(m[1]);
            const y = parseFloat(m[2]);
            if (!Number.isNaN(x) && !Number.isNaN(y) && y >= FLOOR_MIN_Y - 24) {
              mats.push({ x, y, el: node });
            }
          });
          if (mats.length > 0) {
            const mat = mats[Math.floor(Math.random() * mats.length)];
            const side = a.x < mat.x ? -16 : 16;
            const spot = this.clampPositionForItem(mat.x + side, mat.y + 4, itemId);
            a.pathQueue = [];
            a.pauseDuringWalk = 0;
            a.targetMatEl = mat.el;
            a.targetX = spot.x;
            a.targetY = spot.y;
            a.moveDir = mat.x >= spot.x ? 1 : -1;
            a.nextActionAfterWalk = "sniff_mat";
            a.state = "walk";
            return;
          }
        }
        // 깃털 오뚝이 장난감(feather_tumbler_toy): 고양이 2종·판다가 높은 빈도로 다가가 앞발로 툭 쳐서 흔들기
        if (
          (itemId === "window_cat" || itemId === "tuxedo_cat" || itemId === "fennec_fox") &&
          onFloor &&
          roll >= 0.44 &&
          roll < 0.66
        ) {
          const toys = [];
          this.svg.querySelectorAll('[data-item-id="feather_tumbler_toy"]').forEach((node) => {
            if (node.style.display === "none" || !node.isConnected) return;
            const tf = node.getAttribute("transform") || "";
            const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
            if (!m) return;
            const x = parseFloat(m[1]);
            const y = parseFloat(m[2]);
            if (!Number.isNaN(x) && !Number.isNaN(y) && y >= FLOOR_MIN_Y - 24) {
              toys.push({ x, y, el: node });
            }
          });
          if (toys.length > 0) {
            const toy = toys[Math.floor(Math.random() * toys.length)];
            const side = a.x < toy.x ? -18 : 18;
            const spot = this.clampPositionForItem(toy.x + side, toy.y + 2, itemId);
            a.pathQueue = [];
            a.pauseDuringWalk = 0;
            a.targetFeatherEl = toy.el;
            a.targetX = spot.x;
            a.targetY = spot.y;
            a.moveDir = toy.x >= spot.x ? 1 : -1;
            a.nextActionAfterWalk = "bat_feather";
            a.state = "walk";
            return;
          }
        }
        // 패브릭 펫 터널(fabric_pet_tunnel): 고양이 2종·토끼·판다가 빈 터널에 들어가 빼꼼 휴식
        if (
          (itemId === "window_cat" || itemId === "tuxedo_cat" || itemId === "white_rabbit" || itemId === "fennec_fox") &&
          onFloor &&
          roll >= 0.66 &&
          roll < 0.78
        ) {
          const freeTunnels = this.getActivePetTunnels().filter(
            (tn) => tn.y >= FLOOR_MIN_Y - 16 && (!this.tunnelOccupants || !this.tunnelOccupants.get(tn.key))
          );
          if (freeTunnels.length > 0) {
            const tn = freeTunnels[Math.floor(Math.random() * freeTunnels.length)];
            if (this.claimTunnel(tn.key, a)) {
              a.pathQueue = [];
              a.pauseDuringWalk = 0;
              a.targetX = tn.x - 16;
              a.targetY = tn.y - 2;
              a.moveDir = a.targetX >= a.x ? 1 : -1;
              a.nextActionAfterWalk = "rest_in_tunnel";
              a.state = "walk";
              return;
            }
          }
        }
        // 작은 숲 테라리움(glass_terrarium): 고양이·토끼·판다가 앞 바닥으로 다가가 유리 안 도마뱀과 나비를 신기하게 구경
        if (
          (itemId === "window_cat" || itemId === "tuxedo_cat" || itemId === "white_rabbit" || itemId === "fennec_fox") &&
          onFloor &&
          roll >= 0.78 &&
          roll < 0.88
        ) {
          const tanks = [];
          this.svg.querySelectorAll('[data-item-id="glass_terrarium"]').forEach((node) => {
            if (node.style.display === "none" || !node.isConnected) return;
            const tf = node.getAttribute("transform") || "";
            const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
            if (!m) return;
            const x = parseFloat(m[1]);
            const y = parseFloat(m[2]);
            if (!Number.isNaN(x) && !Number.isNaN(y) && y >= FLOOR_MIN_Y - 24) {
              tanks.push({ x, y, el: node });
            }
          });
          if (tanks.length > 0) {
            const tank = tanks[Math.floor(Math.random() * tanks.length)];
            const side = a.x < tank.x ? -32 : 32;
            const spot = this.clampPositionForItem(tank.x + side, tank.y + 10, itemId);
            a.pathQueue = [];
            a.pauseDuringWalk = 0;
            a.targetX = spot.x;
            a.targetY = spot.y;
            a.moveDir = tank.x >= spot.x ? 1 : -1;
            a.nextActionAfterWalk = "watch_terrarium";
            a.state = "walk";
            return;
          }
        }
      }

      // 포근한 펫 코트(rattan_basket): 이용 가능 6종 중 바닥에 있는 동물이 비어 있을 때만 1마리 전용 점유 후 휴식
      if (
        isPrimaryPet &&
        PET_COT_ELIGIBLE_PETS.has(itemId) &&
        !this.cotOccupantKey &&
        this.getActivePetCotPosition() &&
        roll < 0.24
      ) {
        const curBar = this.getCurrentWindowBar(a.x, a.y, itemId);
        const offset = ITEM_BOTTOM_OFFSET[itemId] || 0;
        const onFloor = !curBar && a.y + offset > WINDOW_SILL_Y + 14;
        if (onFloor && this.claimPetCot(itemId)) {
          const cotSpot = this.getPetCotRestSpot(itemId);
          if (cotSpot) {
            const dist = Math.hypot(cotSpot.x - a.x, cotSpot.y - a.y);
            if (dist <= 6) {
              a.x = cotSpot.x;
              a.y = cotSpot.y;
              a.state = "rest";
              a.stateTimer = 8.5 + Math.random() * 5.0;
            } else {
              a.pendingPath = [];
              a.pauseDuringWalk = 0;
              a.targetX = cotSpot.x;
              a.targetY = cotSpot.y;
              a.moveDir = cotSpot.x >= a.x ? 1 : -1;
              a.nextActionAfterWalk = "rest_on_cot";
              a.state = "walk";
            }
            return;
          }
          this.releasePetCot(itemId);
        }
      }

      // -----------------------------------------------------------------------
      // [A] 비행/고지대 그룹 (왕관앵무, 밤샘 아기 부엉이):
      //     이동할 때만 허공 비행(fly), 멈춰서 쉬거나 잘 때는 반드시
      //     벽면 나뭇가지, 원목 새 횃대, 창문 상단·중간 프레임 등 높은 곳 위주 착지
      // -----------------------------------------------------------------------
      if (FLYER_PETS.has(itemId)) {
        const birdFootOffset = ITEM_BOTTOM_OFFSET[itemId] || 1.5;
        const curBar = this.getCurrentWindowBar(a.x, a.y, itemId);
        const activePerches = this.getAllActivePerches();
        const assignedPerch = a.assignedPerchKey ? this.getPerchInfoByKey(a.assignedPerchKey) : null;
        const onAssignedPerch =
          Boolean(assignedPerch) &&
          Math.abs(a.y - assignedPerch.barY) <= 10 &&
          Math.abs(a.x - assignedPerch.centerX) <= 36;

        // 이미 횃대/나뭇가지 위에 앉아 있을 때: 1마리면 정중앙 유지, 2마리면 서로 마주보며 여유롭게 쉬기
        if (onAssignedPerch && roll < 0.56) {
          this.syncPerchSlotLayout(assignedPerch.key);
          if (a.perchFaceDir) {
            a.moveDir = a.perchFaceDir;
          }
          if (Math.random() < 0.58) {
            a.state = "play"; // 고개 갸웃거리기 & 깃털 고르기
            a.playType = Math.random() < 0.65 ? 1 : 0;
            a.stateTimer = 3.2 + Math.random() * 2.5;
          } else {
            a.state = "rest";
            a.stateTimer = 4.2 + Math.random() * 2.8;
          }
          return;
        }

        if (roll < 0.24 && curBar && !onAssignedPerch) {
          // 현재 앉아있는 4각 창틀 가로선 위에서 종종걸음으로 걷기 (발끝이 창틀 선에 정확히 맞닿음)
          a.state = "walk";
          a.targetX = curBar.walkMinX + Math.random() * (curBar.walkMaxX - curBar.walkMinX);
          a.targetY = curBar.y - birdFootOffset;
          a.moveDir = a.targetX >= a.x ? 1 : -1;
          return;
        }

        if (roll < 0.68) {
          // 기존 횃대를 떠나 새 자리로 비행 (남은 새가 있으면 즉시 중앙으로 자동 복귀)
          const prevPerchKey = a.assignedPerchKey;
          this.leavePerch(a);

          // 슬롯 여유가 있는 횃대 후보 수집 (미니 앵무새는 같은 횃대 한쪽 슬롯에 2마리 합석 가능, 큰 새 2마리면 만석)
          const openPerches = activePerches.filter((p) => {
            if (p.key === prevPerchKey) return false;
            return this.canJoinPerch(a, p.key);
          });

          if (openPerches.length > 0 && Math.random() < 0.72) {
            const chosenPerch = openPerches[Math.floor(Math.random() * openPerches.length)];
            const slot = this.joinPerch(a, chosenPerch);
            if (slot) {
              const clampedX = this.clampPositionForItem(slot.x, slot.y, itemId).x;
              a.startX = a.x;
              a.startY = a.y;
              a.targetX = clampedX;
              a.targetY = slot.y;
              a.moveDir = clampedX >= a.x ? 1 : -1;
              a.jumpProgress = 0;
              a.jumpDuration = 0.95 + Math.random() * 0.35;
              a.state = "fly";
              return;
            }
          }

          // 창문 상단·중간 프레임 (+ 미니 앵무새는 창틀 선반·바닥까지 자유롭게 왕래)
          const flySpots = [
            { x: 148, y: WINDOW_TOP_Y - birdFootOffset },
            { x: 190, y: WINDOW_TOP_Y - birdFootOffset },
            { x: 232, y: WINDOW_TOP_Y - birdFootOffset },
            { x: 156, y: WINDOW_MID_Y - birdFootOffset },
            { x: 224, y: WINDOW_MID_Y - birdFootOffset }
          ];
          if (MINI_FLYER_PETS.has(itemId)) {
            flySpots.push(
              { x: 105, y: WINDOW_SILL_Y - birdFootOffset },
              { x: 205, y: WINDOW_SILL_Y - birdFootOffset },
              { x: 120 + Math.random() * 140, y: 265 + Math.random() * 90 }
            );
          }
          const rawPick = flySpots[Math.floor(Math.random() * flySpots.length)];
          const clamped = this.clampPositionForItem(rawPick.x, rawPick.y, itemId);
          a.startX = a.x;
          a.startY = a.y;
          a.targetX = clamped.x;
          a.targetY = clamped.y;
          a.moveDir = clamped.x >= a.x ? 1 : -1;
          a.jumpProgress = 0;
          a.jumpDuration = 0.95 + Math.random() * 0.35;
          a.state = "fly";
          return;
        }
        if (roll < 0.85) {
          a.state = "play"; // 날개 깃털 다듬기 또는 고개 갸웃거리기
          a.playType = Math.random() < 0.5 ? 0 : 1;
          a.stateTimer = 3.0 + Math.random() * 2.5;
          return;
        }
        if (roll < 0.93) {
          a.state = "idle";
          a.stateTimer = 3.0 + Math.random() * 3.0;
          return;
        }
        a.state = "rest";
        a.stateTimer = 4.0 + Math.random() * 3.0;
        return;
      }

      // -----------------------------------------------------------------------
      // [B] 고양이 2종(window_cat, tuxedo_cat):
      //     바닥 영역 + 4각 창틀(① 맨 윗틀 y=54 · ② 가운데 창살 y=122 · ③ 아래 창틀 y=190) + 캣타워 + 방석
      // -----------------------------------------------------------------------
      if (itemId === "window_cat" || itemId === "tuxedo_cat") {
        const catBottomOffset = ITEM_BOTTOM_OFFSET[itemId] || 0;
        const catTowers = this.getAllPlacedInstancesOf("mini_cat_tower");
        const allTowerPlatforms = [];
        catTowers.forEach((tp) => {
          allTowerPlatforms.push({ x: tp.x - 12, y: tp.y - 94, instanceId: tp.instanceId }); // 3층 꼭대기 둥지
          allTowerPlatforms.push({ x: tp.x + 17, y: tp.y - 60, instanceId: tp.instanceId }); // 2층 우측 발판
          allTowerPlatforms.push({ x: tp.x - 17, y: tp.y - 28, instanceId: tp.instanceId }); // 1층 좌측 발판
        });

        // 현재 고양이가 배치된 모든 캣타워 중 어느 층 발판 위에 올라가 있는지 판별
        const onCatTower = allTowerPlatforms.some(
          (plat) => Math.abs(a.x - plat.x) <= 18 && Math.abs(a.y - plat.y) <= 8
        );

        // 이미 캣타워 발판 위에 올라가 있을 때는 그 위에서 식빵을 굽거나(rest) 그루밍(play)하며 더 오래 머무름
        if (onCatTower && roll < 0.62) {
          if (Math.random() < 0.55) {
            a.state = "rest"; // 식빵 굽기 & 낮잠
            a.stateTimer = 5.0 + Math.random() * 3.5;
          } else {
            a.state = "play"; // 앞발 세수(그루밍)만 선택 (기지개 playType=1 비활성화)
            a.playType = 0;
            a.stateTimer = 3.5 + Math.random() * 2.5;
          }
          return;
        }

        // 1) 고양이 전용: 배치된 모든 캣타워의 1·2·3층 중 비어 있는 발판을 우선 선택해 점프!
        if (allTowerPlatforms.length > 0 && !onCatTower && roll < 0.36) {
          const rawPick = this.pickAvailableTargetSpot(allTowerPlatforms, a, 16);
          if (rawPick) {
            const clamped = this.clampPositionForItem(rawPick.x, rawPick.y, itemId);
            a.startX = a.x;
            a.startY = a.y;
            a.targetX = clamped.x;
            a.targetY = clamped.y;
            a.moveDir = clamped.x >= a.x ? 1 : -1;
            a.nextActionAfterJump = "cat_tower_perch";
            a.state = "crouch_jump";
            a.stateTimer = 0.30;
            return;
          }
        }

        // 2) 방석·소파(중복 포함) 중 비어 있는 곳으로 이동해 낮잠(rest) — 티피 텐트는 전용 claimTent 경로만 사용
        const catRestSpots = [];
        this.getAllPlacedInstancesOf("beige_cushion").forEach((p) => {
          if (p.y >= 168) catRestSpots.push({ x: p.x, y: p.y - 2, instanceId: p.instanceId });
        });
        this.getAllPlacedInstancesOf("cozy_single_sofa").forEach((p) => {
          catRestSpots.push({ x: p.x, y: p.y - 16, instanceId: p.instanceId });
        });

        if (catRestSpots.length > 0 && roll < 0.54 && roll >= 0.34) {
          const picked = this.pickAvailableTargetSpot(catRestSpots, a, 18);
          if (picked) {
            const target = this.clampPositionForItem(
              picked.x + (Math.random() - 0.5) * 10,
              picked.y,
              itemId
            );
            const curBar = this.getCurrentWindowBar(a.x, a.y, itemId);
            if (curBar) {
              // 2층 창틀에서 1층 방석/소파/텐트로 갈 때는 반드시 사다리를 타고 내려온 뒤 걸어서 이동
              this.startLadderPath(a, itemId, target.x, target.y, "rest_on_cushion", false);
            } else if (onCatTower || Math.abs(target.y - a.y) > 45) {
              a.startX = a.x;
              a.startY = a.y;
              a.targetX = target.x;
              a.targetY = target.y;
              a.moveDir = target.x >= a.x ? 1 : -1;
              a.nextActionAfterJump = "rest_on_cushion";
              a.state = "crouch_jump";
              a.stateTimer = 0.30;
            } else {
              a.targetX = target.x;
              a.targetY = target.y;
              a.moveDir = target.x >= a.x ? 1 : -1;
              a.nextActionAfterWalk = "rest_on_cushion";
              a.state = "walk";
            }
            return;
          }
        }

        if (roll < 0.42) {
          // 지상/창틀 보행
          const target = this.pickGroundWalkTarget(a.x, a.y, itemId);
          a.pathQueue = [];
          a.targetX = target.x;
          a.targetY = target.y;
          if (Math.abs(target.x - a.x) > 1) a.moveDir = target.x >= a.x ? 1 : -1;
          a.nextActionAfterWalk = null;
          a.state = "walk";
          return;
        }
        if (roll < 0.58) {
          // 1층 바닥 ↔ 2층 창틀 오르내리기는 사다리 경로 이용, 창틀 내부(중간/윗틀)는 가벼운 점프
          const curBar = this.getCurrentWindowBar(a.x, a.y, itemId);
          let candidates = [];
          if (curBar) {
            if (curBar.y === WINDOW_TOP_Y) {
              candidates = [
                { x: 156, y: WINDOW_MID_Y - catBottomOffset },
                { x: 224, y: WINDOW_MID_Y - catBottomOffset }
              ];
            } else if (curBar.y === WINDOW_MID_Y) {
              candidates = [
                { x: 190, y: WINDOW_TOP_Y - catBottomOffset },
                { x: 156, y: WINDOW_SILL_Y - catBottomOffset },
                { x: 224, y: WINDOW_SILL_Y - catBottomOffset }
              ];
            } else {
              // y === WINDOW_SILL_Y (하단 창틀 선반) -> 중간 창틀 점프 또는 사다리 타고 1층 바닥 이동
              candidates = [
                { x: 156, y: WINDOW_MID_Y - catBottomOffset },
                { x: 224, y: WINDOW_MID_Y - catBottomOffset },
                { x: Math.max(70, Math.min(260, 80 + Math.random() * 180)), y: 248 }
              ];
            }
          } else {
            // 바닥에 있을 때 -> 사다리 타고 2층 창틀 선반으로 이동
            candidates = [
              { x: 84, y: WINDOW_SILL_Y - catBottomOffset },
              { x: 156, y: WINDOW_SILL_Y - catBottomOffset },
              { x: 226, y: WINDOW_SILL_Y - catBottomOffset }
            ];
          }
          const rawPick = candidates[Math.floor(Math.random() * candidates.length)];
          const clamped = this.clampPositionForItem(rawPick.x, rawPick.y, itemId);
          const curIsUpper = a.y + catBottomOffset <= WINDOW_SILL_Y + 12;
          const targetIsUpper = clamped.y + catBottomOffset <= WINDOW_SILL_Y + 12;
          if (curIsUpper !== targetIsUpper) {
            this.startLadderPath(a, itemId, clamped.x, clamped.y, null, false);
          } else {
            a.pathQueue = [];
            a.startX = a.x;
            a.startY = a.y;
            a.targetX = clamped.x;
            a.targetY = clamped.y;
            a.moveDir = clamped.x >= a.x ? 1 : -1;
            a.nextActionAfterJump = null;
            a.state = "crouch_jump";
            a.stateTimer = 0.30;
          }
          return;
        }
        if (roll < 0.75) {
          a.state = "play"; // 앞발 세수(그루밍)만 선택 (기지개 playType=1 비활성화)
          a.playType = 0;
          a.stateTimer = 3.0 + Math.random() * 2.5;
          return;
        }
        if (roll < 0.87) {
          a.state = "idle";
          a.stateTimer = 3.0 + Math.random() * 3.0;
          return;
        }
        a.state = "rest";
        a.stateTimer = 4.5 + Math.random() * 3.5;
        return;
      }

      // -----------------------------------------------------------------------
      // [C] 햄스터 (hamster_friend):
      //     바닥 영역 + 4각 창틀(윗틀·중간 창살·아래 창틀) + 우드 햄스터 쳇바퀴 + 베이지 방석
      // -----------------------------------------------------------------------
      if (itemId === "hamster_friend") {
        const hamOffset = ITEM_BOTTOM_OFFSET.hamster_friend || 1;
        if (this.placedItems.has("hamster_wheel") && roll < 0.44) {
          const wheelPos = this.getCurrentItemPosition("hamster_wheel");
          const rideTarget = this.clampPositionForItem(
            wheelPos.x,
            wheelPos.y - 13,
            "hamster_friend"
          );
          const distToWheel = Math.hypot(rideTarget.x - a.x, rideTarget.y - a.y);
          if (distToWheel <= 5) {
            a.x = rideTarget.x;
            a.y = rideTarget.y;
            a.state = "wheel_run";
            a.stateTimer = 3.4 + Math.random() * 2.6;
            this.wheelSpinTimer = Math.max(this.wheelSpinTimer, a.stateTimer);
          } else {
            a.pauseDuringWalk = 0;
            this.startLadderPath(a, "hamster_friend", rideTarget.x, rideTarget.y, "wheel_run", false);
          }
          return;
        }

        // 1층 바닥 ↔ 2층 창틀 선반(WINDOW_SILL_Y)만 사다리를 통해 이동 (창문 중간·상단 프레임 제외)
        if (roll >= 0.44 && roll < 0.58) {
          const hamOnSill = a.y + hamOffset <= WINDOW_SILL_Y + 12;
          if (hamOnSill) {
            const floorTarget = this.clampPositionForItem(
              Math.max(70, Math.min(280, 76 + Math.random() * 200)),
              248 + Math.random() * 64,
              itemId
            );
            this.startLadderPath(a, itemId, floorTarget.x, floorTarget.y, null, false);
          } else {
            const sillSpots = [92, 156, 224, 290];
            const pickX = sillSpots[Math.floor(Math.random() * sillSpots.length)];
            const sillTarget = this.clampPositionForItem(
              pickX,
              WINDOW_SILL_Y - hamOffset,
              itemId
            );
            this.startLadderPath(a, itemId, sillTarget.x, sillTarget.y, null, false);
          }
          return;
        }
      }

      // -----------------------------------------------------------------------
      // [D] 지상 보행 동물 (지상+사다리 그룹 vs 바닥 전용 거북이):
      //     - 거북이(FLOOR_ONLY_PETS)는 사다리/창틀 선반 절대 이용 금지
      //     - 지상 그룹(웰시코기, 토끼, 햄스터, 고슴도치)은 사다리를 타고 2층 창틀 선반 ↔ 1층 바닥 왕복
      // -----------------------------------------------------------------------
        if (GROUND_LADDER_PETS.has(itemId) && !FLOOR_ONLY_PETS.has(itemId) && roll >= 0.28 && roll < 0.42) {
          const petBottomOffset = ITEM_BOTTOM_OFFSET[itemId] || 0;
          const petOnSill = a.y + petBottomOffset <= WINDOW_SILL_Y + 12;
          if (petOnSill) {
            const floorTarget = this.clampPositionForItem(
              76 + Math.random() * 228,
              240 + Math.random() * 90,
              itemId
            );
            this.startLadderPath(a, itemId, floorTarget.x, floorTarget.y, null, false);
          } else {
            const sillSpots = [86, 156, 224, 296];
            const pickX = sillSpots[Math.floor(Math.random() * sillSpots.length)];
            const sillTarget = this.clampPositionForItem(
              pickX,
              WINDOW_SILL_Y - petBottomOffset,
              itemId
            );
            this.startLadderPath(a, itemId, sillTarget.x, sillTarget.y, null, false);
          }
          return;
        }

        const floorRestSpots = [];
      this.getAllPlacedInstancesOf("beige_cushion").forEach((p) => {
        floorRestSpots.push({ x: p.x, y: p.y - 2, instanceId: p.instanceId });
      });
      this.getAllPlacedInstancesOf("cozy_single_sofa").forEach((p) => {
        floorRestSpots.push({ x: p.x, y: p.y - 16, instanceId: p.instanceId });
      });

      if (floorRestSpots.length > 0 && roll < 0.28) {
        const curBar = this.getCurrentWindowBar(a.x, a.y, itemId);
        // 바닥에 있는 지상 동물이 방석·소파·텐트 위로 걸어가 웅크려 쉬기
        if (!curBar) {
          const picked = this.pickAvailableTargetSpot(floorRestSpots, a, 18);
          if (picked) {
            const target = this.clampPositionForItem(
              picked.x + (Math.random() - 0.5) * 10,
              picked.y,
              itemId
            );
            a.targetX = target.x;
            a.targetY = target.y;
            if (Math.abs(target.x - a.x) > 1) a.moveDir = target.x >= a.x ? 1 : -1;
            a.nextActionAfterWalk = "rest_on_cushion";
            a.state = "walk";
            return;
          }
        }
      }

      if (roll < 0.48) {
        const target = this.pickGroundWalkTarget(a.x, a.y, itemId);
        a.targetX = target.x;
        a.targetY = target.y;
        if (Math.abs(target.x - a.x) > 1) a.moveDir = target.x >= a.x ? 1 : -1;
        a.nextActionAfterWalk = null;
        a.state = "walk";
        if (itemId === "hamster_friend" && Math.random() < 0.65) {
          // 햄스터: 쪼르르 달려가다 중간에 멈칫하기 예약
          a.pauseDuringWalk = 0.38;
        }
      } else if (roll < 0.70) {
        a.state = "play";
        a.playType = Math.random() < 0.5 ? 0 : 1;
        a.stateTimer = 3.2 + Math.random() * 2.5;
      } else if (roll < 0.86) {
        a.state = "idle";
        a.stateTimer = 3.0 + Math.random() * 3.0;
      } else {
        a.state = "rest";
        a.stateTimer = 4.2 + Math.random() * 3.5;
      }
    }

    /**
     * 어항 속 금붕어(goldfish_bowl) 단일 인스턴스(1번·2번·3번 공통) 8자 유영·꼬리·물방울 업데이트
     */
    updateGoldfishInstance(rootEl, gf, dt, elapsedSec) {
      if (!rootEl || !gf) return;
      const swimmer = rootEl.querySelector('[data-part="goldfish-swimmer"]');
      const fishTail = rootEl.querySelector('[data-part="goldfish-tail"]');
      const bubbles = rootEl.querySelector('[data-part="goldfish-bubbles"]');
      const waterSurface = rootEl.querySelector('[data-part="goldfish-water-surface"]');
      const splashFx = rootEl.querySelector('[data-part="goldfish-splash-fx"]');
      const phaseOffset = gf.animSeed || 0;

      // 고양이 장난 종료 후 1.6초에 걸쳐 부드럽게 평온 유영으로 감속
      if (gf.spookLevel > 0) {
        gf.spookLevel = Math.max(0, gf.spookLevel - dt / 1.6);
      } else {
        gf.spookLevel = 0;
      }

      gf.stateTimer -= dt;
      if (gf.stateTimer <= 0) {
        const r = Math.random();
        if (r < 0.55) {
          gf.state = "walk"; // 8자 곡선 유영
          gf.stateTimer = 4.5 + Math.random() * 3.5;
        } else if (r < 0.82) {
          gf.state = "play"; // 수면 가까이 올라와 뻐끔거리며 작은 물방울 생성
          gf.bubbleTimer = 1.8;
          gf.stateTimer = 2.6;
        } else {
          gf.state = "rest"; // 어항 바닥 근처에서 잔잔히 휴식
          gf.stateTimer = 3.5 + Math.random() * 2.5;
        }
      }

      const spook = gf.spookLevel || 0;
      const baseSpeed = gf.state === "rest" ? 0.65 : 1.75;
      // 고양이 장난 시 평소 대비 약 2.8배 속도로 어항 내부에서 바쁘게 방향 전환 유영
      const speedMult = baseSpeed + spook * 3.2;
      gf.swimPhase += dt * speedMult;

      // 유리벽(-6.8~+6.8)과 수면(-16.2~-6.4) 경계 내부로 엄격 제한 (삐져나옴 0px)
      let swimX = Math.sin(gf.swimPhase) * (6.0 + spook * 0.8);
      let swimY = -11 + Math.sin(gf.swimPhase * (2 + spook * 0.65)) * (2.4 + spook * 2.2);
      let tiltDeg = spook > 0.1 ? Math.cos(gf.swimPhase * 2.4) * 16 * spook : 0;

      if (spook <= 0.15) {
        if (gf.state === "play") {
          swimY = -15.5 + Math.sin(elapsedSec * 7 + phaseOffset) * 0.9;
          tiltDeg = -14;
        } else if (gf.state === "rest") {
          swimY = -7.8 + Math.sin(elapsedSec * 2 + phaseOffset) * 0.5;
        }
      }
      swimX = Math.max(-6.8, Math.min(6.8, swimX));
      swimY = Math.max(-16.2, Math.min(-6.4, swimY));

      const fishDir = Math.cos(gf.swimPhase) >= 0 ? 1 : -1;
      if (swimmer) {
        swimmer.setAttribute(
          "transform",
          `translate(${swimX.toFixed(1)}, ${swimY.toFixed(1)}) scale(${fishDir}, 1) rotate(${tiltDeg.toFixed(1)})`
        );
      }
      if (fishTail) {
        const wagFreq = (gf.state === "rest" && spook < 0.1 ? 6 : 14) + spook * 18;
        const tailWag = Math.sin(elapsedSec * wagFreq + phaseOffset) * (1.7 + spook * 0.9);
        fishTail.setAttribute(
          "d",
          `M-6.5 0 L-11.5 ${(-3.8 + tailWag).toFixed(1)} L-10.5 ${(3.8 + tailWag).toFixed(1)} Z`
        );
      }

      // 수면 선 출렁임 애니메이션 (장난/물튀김 시 좌우 파동 강조)
      if (waterSurface) {
        if (spook > 0.03 || (gf.splashTimer || 0) > 0) {
          const waveAmp = 1.3 + spook * 1.9 + ((gf.splashTimer || 0) > 0 ? 0.9 : 0);
          const w1 = -19 - Math.sin(elapsedSec * 14 + phaseOffset) * waveAmp;
          const w2 = -19 + Math.sin(elapsedSec * 14 + phaseOffset + 1.4) * waveAmp;
          waterSurface.setAttribute(
            "d",
            `M-15.5 -19 Q-7.8 ${w1.toFixed(1)} 0 -19 Q7.8 ${w2.toFixed(1)} 15.5 -19`
          );
        } else {
          waterSurface.setAttribute("d", "M-15.5 -19 Q-8 -21 0 -19 T15.5 -19");
        }
      }

      // 어항 위 작은 파란 물방울 4개 포물선 물튀김 이펙트
      if (splashFx) {
        if ((gf.splashTimer || 0) > 0) {
          gf.splashTimer = Math.max(0, gf.splashTimer - dt);
          const p = 1 - gf.splashTimer / 0.68;
          const alpha = Math.max(0, Math.sin(p * Math.PI) * 0.95);
          splashFx.style.display = "inline";
          splashFx.setAttribute("opacity", alpha.toFixed(2));
          const drops = [
            { part: "gf-drop-0", x0: -4, vx: -8.5, peak: 11.5 },
            { part: "gf-drop-1", x0: -1.5, vx: -3.2, peak: 14.5 },
            { part: "gf-drop-2", x0: 1.5, vx: 3.6, peak: 13.5 },
            { part: "gf-drop-3", x0: 4, vx: 8.2, peak: 10.5 }
          ];
          drops.forEach((d) => {
            const el = splashFx.querySelector(`[data-part="${d.part}"]`);
            if (!el) return;
            const cx = d.x0 + d.vx * p;
            const cy = -26.5 - Math.sin(p * Math.PI) * d.peak;
            el.setAttribute("cx", cx.toFixed(1));
            el.setAttribute("cy", cy.toFixed(1));
          });
        } else {
          splashFx.style.display = "none";
        }
      }

      if (gf.bubbleTimer > 0) {
        gf.bubbleTimer = Math.max(0, gf.bubbleTimer - dt);
        const p = 1 - gf.bubbleTimer / 1.8;
        const riseY = -p * 11;
        const alpha = Math.sin(p * Math.PI);
        if (bubbles) {
          bubbles.setAttribute("opacity", alpha.toFixed(2));
          bubbles.setAttribute("transform", `translate(0, ${riseY.toFixed(1)})`);
        }
      } else if (bubbles) {
        bubbles.setAttribute("opacity", "0");
      }
    }

    /**
     * 바닥 장난감(테니스공·실타래)에 굴림 충격 부여 (동물 발길질 또는 유저 탭)
     */
    kickToyElement(el, itemId, preferredDir = 0) {
      if (!el || (itemId !== "tennis_ball" && itemId !== "yarn_ball")) return null;
      const tf = el.getAttribute("transform") || "";
      const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
      if (!m) return null;
      const x = parseFloat(m[1]);
      const y = parseFloat(m[2]);
      if (Number.isNaN(x) || Number.isNaN(y) || y < FLOOR_MIN_Y - 14) return null;

      const instanceId = el.getAttribute("data-instance-id") || null;
      const key = instanceId || `primary:${itemId}`;
      const existing = this.toyRollStates.get(key) || {
        el,
        itemId,
        instanceId,
        x,
        y,
        vx: 0,
        angle: 0,
        cooldown: 0
      };
      existing.el = el;
      existing.x = x;
      existing.y = y;

      let dir = preferredDir;
      if (!dir) {
        if (x < 100) dir = 1;
        else if (x > 280) dir = -1;
        else dir = Math.random() < 0.5 ? 1 : -1;
      }
      const speed = 95 + Math.random() * 48;
      existing.vx = dir * speed;
      existing.cooldown = 3.2 + Math.random() * 2.0;
      this.toyRollStates.set(key, existing);
      return existing;
    }

    /**
     * 바닥에 배치된 테니스공·실타래 굴림 물리 & 강아지·고양이 등 지상 동물 추격 놀이 상호작용
     */
    updateToyPlayInteractions(dt) {
      if (!this.svg) return;
      const TOY_MIN_X = 34;
      const TOY_MAX_X = 346;
      const toyNodes = this.svg.querySelectorAll(
        '[data-item-id="tennis_ball"], [data-item-id="yarn_ball"]'
      );
      if (!toyNodes || toyNodes.length === 0) return;

      // 1) 현재 굴러가는 장난감 위치·회전 물리 업데이트 및 화면 밖 이탈 방지
      toyNodes.forEach((el) => {
        if (el.style.display === "none" || !el.isConnected) return;
        const itemId = el.getAttribute("data-item-id");
        const instanceId = el.getAttribute("data-instance-id") || null;
        const key = instanceId || `primary:${itemId}`;

        const isDraggingThis =
          Boolean(this.dragState) &&
          this.dragState.isDragging &&
          this.dragState.el === el;
        if (isDraggingThis) {
          this.toyRollStates.delete(key);
          return;
        }

        let st = this.toyRollStates.get(key);
        if (st) {
          st.el = el;
          if (st.cooldown > 0) st.cooldown = Math.max(0, st.cooldown - dt);

          if (Math.abs(st.vx) > 3.2) {
            st.x += st.vx * dt;
            if (st.x < TOY_MIN_X) {
              st.x = TOY_MIN_X;
              st.vx = Math.abs(st.vx) * 0.62;
            } else if (st.x > TOY_MAX_X) {
              st.x = TOY_MAX_X;
              st.vx = -Math.abs(st.vx) * 0.62;
            }
            const radius = itemId === "yarn_ball" ? 11 : 10.5;
            st.angle = (st.angle + ((st.vx * dt) / radius) * (180 / Math.PI)) % 360;
            st.vx *= Math.pow(0.24, dt);

            el.setAttribute("transform", `translate(${st.x.toFixed(1)}, ${st.y.toFixed(1)})`);
            const body = el.querySelector('[data-part="ball-body"]');
            if (body) {
              body.setAttribute("transform", `rotate(${st.angle.toFixed(1)})`);
            }

            if (Math.abs(st.vx) <= 3.2) {
              st.vx = 0;
              if (appStorage) {
                if (instanceId) {
                  appStorage.setInstancePosition(instanceId, st.x, st.y);
                } else {
                  appStorage.setItemPosition(itemId, st.x, st.y);
                }
              }
            }
          }
        }
      });

      // 집중 진행 중에는 차분한 휴식 유지 (대기/일시정지 상태에서 활발히 장난감 놀이)
      if (this.focusMode === "running") return;

      // 2) 바닥에 있는 지상 동물이 장난감 근처로 다가가면 톡톡 쳐서 굴리고 쫓아가기
      const playfulPets = [];
      if (this.placedItems.has("living_room_dog") && this.dog && this.dog.state !== "climb_ladder") {
        playfulPets.push({ entity: this.dog, isDog: true, x: this.dog.x, y: this.dog.baseY });
      }
      ["window_cat", "tuxedo_cat", "welsh_corgi", "white_rabbit", "hamster_friend", "hedgehog_friend"].forEach(
        (pid) => {
          const a = this.animals[pid];
          if (this.placedItems.has(pid) && a && a.state !== "climb_ladder" && a.state !== "wheel_run") {
            playfulPets.push({ entity: a, isDog: false, x: a.x, y: a.y });
          }
        }
      );
      this.extraAnimalStates?.forEach((a) => {
        if (
          a.itemId !== "goldfish_bowl" &&
          a.itemId !== "cockatiel_bird" &&
          a.state !== "climb_ladder" &&
          a.state !== "wheel_run"
        ) {
          const isDog = a.itemId === "living_room_dog";
          playfulPets.push({
            entity: a,
            isDog,
            x: a.x,
            y: isDog ? a.baseY : a.y
          });
        }
      });

      if (playfulPets.length === 0) return;

      toyNodes.forEach((el) => {
        if (el.style.display === "none" || !el.isConnected) return;
        const itemId = el.getAttribute("data-item-id");
        const instanceId = el.getAttribute("data-instance-id") || null;
        const key = instanceId || `primary:${itemId}`;
        const existing = this.toyRollStates.get(key);
        if (existing && (Math.abs(existing.vx) > 3.2 || existing.cooldown > 0)) return;

        const tf = el.getAttribute("transform") || "";
        const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
        if (!m) return;
        const tx = parseFloat(m[1]);
        const ty = parseFloat(m[2]);
        if (Number.isNaN(tx) || Number.isNaN(ty) || ty < FLOOR_MIN_Y - 14) return;

        for (const p of playfulPets) {
          if (p.y < FLOOR_MIN_Y - 14) continue;
          if (p.entity.state === "rest" || p.entity.state === "react") continue;
          const dist = Math.hypot(p.x - tx, p.y - ty);
          if (dist <= 36 && Math.random() < dt * 1.45) {
            // 동물이 발로 톡 쳐서 반대편/넓은 방향으로 굴림
            let dir = tx >= p.x ? 1 : -1;
            if (tx < 85) dir = 1;
            else if (tx > 295) dir = -1;

            const rolled = this.kickToyElement(el, itemId, dir);
            if (rolled) {
              // 예상 정지 지점으로 동물이 신나게 쫓아가며 장난치기
              const chaseX = Math.max(
                44,
                Math.min(336, tx + dir * (58 + Math.random() * 34))
              );
              p.entity.moveDir = dir;
              p.entity.targetX = chaseX;
              p.entity.targetY = Math.max(FLOOR_MIN_Y + 6, Math.min(402, ty));
              p.entity.state = "walk";
              p.entity.stateTimer = 2.6;
              p.entity.nextActionAfterWalk = "play";
              if (p.isDog) {
                p.entity.playSubMode = "patter";
              }
            }
            break;
          }
        }
      });
    }

    /**
     * 중복 배치된 복제 동물(#2/#3 전 종) 고유 instanceId 기반 통합 세부 행동·애니메이션 루프
     * - 1번 원본과 동일한 상태 머신(걷기·눕기·자기·꼬리·날개·헤엄·반응)을 각 개체 DOM 스코프에서 독립 실행
     */
    updateExtraPets(dt, elapsedSec) {
      if (!this.extraAnimalStates || this.extraAnimalStates.size === 0) return;

      this.extraAnimalStates.forEach((a, instanceId) => {
        const el = a.el;
        if (!el || !el.isConnected) return;

        const isThisDragging =
          Boolean(this.dragState) &&
          this.dragState.isExtraInstance &&
          this.dragState.instanceId === instanceId;

        if (a.itemId === "goldfish_bowl") {
          this.updateGoldfishInstance(el, a, dt, elapsedSec);
        } else if (a.itemId === "living_room_dog") {
          this.updateDogInstance(el, a, dt, elapsedSec, isThisDragging);
        } else {
          this.updateSingleCompanionPet(a.itemId, el, a, dt, elapsedSec, isThisDragging);
        }
      });
    }

    /**
     * 동물 9종(1번 원본)의 프레임별 상태 머신 및 디테일 애니메이션 업데이트
     */
    updateCompanionPets(dt, elapsedSec) {
      const isDraggingId =
        this.dragState && !this.dragState.isExtraInstance
          ? this.dragState.itemId
          : null;

      // 1. 어항 속 금붕어 (1번 원본)
      if (this.placedItems.has("goldfish_bowl")) {
        const bowlEl = this.svg.querySelector("#prop-goldfish_bowl");
        this.updateGoldfishInstance(bowlEl, this.animals.goldfish_bowl, dt, elapsedSec);
      }

      // 2. 이동형 동물 8종 (1번 원본)
      const movingPetIds = [
        "window_cat",
        "tuxedo_cat",
        "hamster_friend",
        "cockatiel_bird",
        "welsh_corgi",
        "little_turtle",
        "hedgehog_friend",
        "white_rabbit",
        "lovebird_pair",
        "lovebird_pair_mate",
        "fennec_fox"
      ];

      movingPetIds.forEach((id) => {
        const isPlaced =
          id === "lovebird_pair_mate"
            ? this.placedItems.has("lovebird_pair")
            : this.placedItems.has(id);
        if (!isPlaced) return;
        const el = this.svg.querySelector(`#prop-${id}`);
        if (!el) return;
        this.updateSingleCompanionPet(id, el, this.animals[id], dt, elapsedSec, isDraggingId === id);
      });

      // 티피 텐트 앞면 천막(입구 빼꼼 레이어)·수면 zZ 및 물그릇 수면 물결 이펙트 실시간 동기화
      this.syncTentFrontOverlays(elapsedSec);
      this.animateWaterBowlRipples(elapsedSec, dt);
    }

    /**
     * 이동형 동물 8종 단일 인스턴스(1번·2번·3번 공통) 위치 업데이트 + 종별 세부 파츠 모션
     */
    updateSingleCompanionPet(id, el, a, dt, elapsedSec, isDragging) {
      if (!el || !a) return;
      if (isDragging) return;

        if (a.userHoldTimer > 0) {
          a.userHoldTimer = Math.max(0, a.userHoldTimer - dt);
        }

        if (a.reactTimer > 0) {
          a.reactTimer = Math.max(0, a.reactTimer - dt);
          if (a.reactTimer <= 0 && a.state === "react") {
            a.state = "idle";
            a.stateTimer = 2.0;
          }
        }

        // 드래그 해제 직후의 부드러운 안착(jump_arc / fly) 및 횃대 자리 양보(perch_settle)는 userHoldTimer 중에도 즉시 진행
        const isLandingMotion =
          a.state === "jump_arc" ||
          a.state === "fly" ||
          (a.state === "walk" && a.nextActionAfterWalk === "perch_settle");

        // 집중 진행 중(running)에는 유효 지지대 위에서 차분히 rest 유지 (허공에 떠 있다면 즉시 안착)
        if (this.focusMode === "running" && a.state !== "react") {
          if (!isLandingMotion && !this.isOnValidRestingSurface(a.x, a.y, id)) {
            const landPos = this.resolveValidLandingPosition(a.x, a.y, id);
            a.startX = a.x;
            a.startY = a.y;
            a.targetX = landPos.x;
            a.targetY = landPos.y;
            a.jumpProgress = 0;
            a.jumpDuration = FLYER_PETS.has(id) ? 0.42 : 0.32;
            a.state = FLYER_PETS.has(id) ? "fly" : "jump_arc";
          } else if (!isLandingMotion) {
            a.state = "rest";
          }
        }

        if ((a.userHoldTimer <= 0 || isLandingMotion) && a.state !== "react") {
          // 상태별 이동 및 타이머 진행
          if (a.state === "walk") {
            const dx = a.targetX - a.x;
            const dy = a.targetY - a.y;
            const dist = Math.hypot(dx, dy);

            // 햄스터가 중간에 잠깐 멈칫하는 연출 (단, 쳇바퀴 타러 가는 중일 때는 멈칫하지 않고 바로 탑승)
            if (
              id === "hamster_friend" &&
              a.nextActionAfterWalk !== "wheel_run" &&
              a.pauseDuringWalk > 0 &&
              dist < 35 &&
              dist > 15
            ) {
              a.pauseDuringWalk = Math.max(0, a.pauseDuringWalk - dt);
            } else if (dist > 2.2) {
              if (Math.abs(dx) > 0.6) {
                a.moveDir = dx >= 0 ? 1 : -1;
              }
              a.x += (dx / dist) * a.speed * dt;
              a.y += (dy / dist) * a.speed * dt;
              a.walkPhase += dt * (a.speed * 0.35);
            } else {
              a.x = a.targetX;
              a.y = a.targetY;
              if (this.advanceEntityPath(a, false)) {
                // 다음 경로(사다리 등반 또는 창틀/바닥 이동)로 자연스럽게 이어짐
              } else if (a.nextActionAfterWalk === "wheel_run" && this.placedItems.has("hamster_wheel")) {
                a.nextActionAfterWalk = null;
                a.state = "wheel_run";
                a.stateTimer = 3.4 + Math.random() * 2.6; // 3.4~6초 동안 쳇바퀴 안에서 신나게 달리기
                this.wheelSpinTimer = Math.max(this.wheelSpinTimer, a.stateTimer);
              } else if (a.nextActionAfterWalk === "drink_water") {
                a.nextActionAfterWalk = null;
                const bowl = this.getActiveWaterBowls().find((b) => b.key === a.activeBowlKey);
                if (bowl) {
                  a.moveDir = bowl.x >= a.x ? 1 : -1;
                  a.state = "drink";
                  a.drinkPhase = 0;
                  a.stateTimer = 4.0 + Math.random() * 2.0; // 4~6초 할짝할짝 물 마시기
                } else {
                  this.releaseBowl(a);
                  a.state = "idle";
                  a.stateTimer = 2.0;
                }
              } else if (a.nextActionAfterWalk === "tease_fish") {
                a.nextActionAfterWalk = null;
                const fb = this.getActiveGoldfishBowls().find(
                  (b) => b.key === a.activeFishbowlKey && b.isFloor
                );
                if (fb) {
                  a.moveDir = fb.x >= a.x ? 1 : -1;
                  a.state = "tease_fish";
                  a.teaseElapsed = 0;
                  a.teaseTapCount = 0;
                  a.stateTimer = 4.1 + Math.random() * 0.7; // 0.85초 관찰 + 3회 앞발 톡톡 (총 4.1~4.8초, 무음)
                } else {
                  this.releaseFishbowl(a);
                  a.state = "idle";
                  a.stateTimer = 2.0;
                }
              } else if (a.nextActionAfterWalk === "rest_in_tent") {
                a.nextActionAfterWalk = null;
                a.finalActionAfterPath = null;
                if (a.activeTentKey && this.tentOccupants.get(a.activeTentKey) === a) {
                  a.tentInsidePhase = "inside";
                  a.state = "rest";
                  a.stateTimer = 10.0 + Math.random() * 8.0; // 티피 텐트 안에서 10~18초 포근히 빼꼼 휴식
                } else {
                  this.releaseTent(a);
                  a.state = "idle";
                  a.stateTimer = 2.0 + Math.random() * 1.5;
                }
              } else if (a.nextActionAfterWalk === "rest_in_tunnel") {
                a.nextActionAfterWalk = null;
                const tn = a.activeTunnelKey
                  ? this.getActivePetTunnels().find((t) => t.key === a.activeTunnelKey)
                  : null;
                if (tn && this.tunnelOccupants && this.tunnelOccupants.get(a.activeTunnelKey) === a) {
                  a.x = tn.x - 16;
                  a.y = tn.y - 2;
                  a.tunnelInside = true;
                  a.moveDir = -1;
                  a.state = "rest";
                  a.stateTimer = 8.0 + Math.random() * 6.0; // 패브릭 펫 터널 안에서 포근히 빼꼼 휴식
                  if (tn.el) {
                    if (!this.tunnelTapMap) this.tunnelTapMap = new Map();
                    this.tunnelTapMap.set(tn.el, 0.78);
                  }
                } else {
                  this.releaseTunnel(a);
                  a.state = "idle";
                  a.stateTimer = 2.0 + Math.random() * 1.5;
                }
              } else if (a.nextActionAfterWalk === "sniff_mat") {
                a.nextActionAfterWalk = null;
                const matEl = a.targetMatEl;
                a.targetMatEl = null;
                if (matEl && matEl.isConnected && matEl.style.display !== "none") {
                  if (!this.carrotMatTapMap) this.carrotMatTapMap = new Map();
                  this.carrotMatTapMap.set(matEl, 0.95);
                  a.activePlayPropEl = matEl;
                  a.activePlayPropType = "carrot_mat";
                  a.playPulseTimer = 0.8 + Math.random() * 0.4;
                  a.state = "play";
                  a.stateTimer = 4.2 + Math.random() * 2.2;
                } else {
                  a.activePlayPropEl = null;
                  a.activePlayPropType = null;
                  a.state = "idle";
                  a.stateTimer = 2.0;
                }
              } else if (a.nextActionAfterWalk === "bat_feather") {
                a.nextActionAfterWalk = null;
                const featherEl = a.targetFeatherEl;
                a.targetFeatherEl = null;
                if (featherEl && featherEl.isConnected && featherEl.style.display !== "none") {
                  if (!this.featherSwayMap) this.featherSwayMap = new Map();
                  this.featherSwayMap.set(featherEl, 2.2);
                  a.activePlayPropEl = featherEl;
                  a.activePlayPropType = "feather_toy";
                  a.playPulseTimer = 0.8 + Math.random() * 0.4;
                  a.state = "play";
                  a.stateTimer = 3.8 + Math.random() * 2.0;
                } else {
                  a.activePlayPropEl = null;
                  a.activePlayPropType = null;
                  a.state = "idle";
                  a.stateTimer = 2.0;
                }
              } else if (a.nextActionAfterWalk === "watch_terrarium") {
                a.nextActionAfterWalk = null;
                a.state = "idle";
                a.stateTimer = 4.2 + Math.random() * 2.4; // 유리 수조 앞 바닥에 앉아 도마뱀과 나비를 신기하게 구경
              } else if (a.nextActionAfterWalk === "exit_tent_done") {
                a.nextActionAfterWalk = null;
                a.finalActionAfterPath = null;
                this.releaseTent(a);
                const stroll = this.clampPositionForItem(
                  a.x + (Math.random() < 0.5 ? -1 : 1) * (24 + Math.random() * 24),
                  a.y + 4 + Math.random() * 14,
                  id
                );
                a.targetX = stroll.x;
                a.targetY = stroll.y;
                a.moveDir = stroll.x >= a.x ? 1 : -1;
                a.state = "walk";
              } else if (a.nextActionAfterWalk === "perch_settle") {
                a.nextActionAfterWalk = null;
                if (a.perchFaceDir) {
                  a.moveDir = a.perchFaceDir;
                }
                a.state = "idle";
                a.stateTimer = 3.2 + Math.random() * 2.4;
              } else if (a.nextActionAfterWalk === "rest_on_cot") {
                a.nextActionAfterWalk = null;
                a.state = "rest";
                a.stateTimer = 8.5 + Math.random() * 5.5; // 포근한 펫 코트 위에서 1마리 전용 꿀잠
              } else if (a.nextActionAfterWalk === "rest_on_cushion") {
                a.nextActionAfterWalk = null;
                a.state = "rest";
                a.stateTimer = 5.0 + Math.random() * 3.5; // 방석 위에서 편안하게 낮잠
              } else if (a.nextActionAfterWalk === "play") {
                a.nextActionAfterWalk = null;
                a.state = "play";
                a.stateTimer = 2.6 + Math.random() * 1.8; // 장난감 옆에서 신나게 놀기
              } else {
                a.nextActionAfterWalk = null;
                a.state = "idle";
                a.stateTimer = 2.6 + Math.random() * 3.0;
              }
            }
          } else if (a.state === "drink") {
            a.drinkPhase = (a.drinkPhase || 0) + dt * 9.5;
            if (a.userHoldTimer <= 0) {
              a.stateTimer -= dt;
              if (a.stateTimer <= 0) {
                this.pickNextAnimalState(id, a);
              }
            }
          } else if (a.state === "tease_fish") {
            const fb = this.getActiveGoldfishBowls().find(
              (b) => b.key === a.activeFishbowlKey && b.isFloor
            );
            if (!fb) {
              this.releaseFishbowl(a);
              a.state = "idle";
              a.stateTimer = 1.6;
            } else {
              a.moveDir = fb.x >= a.x ? 1 : -1;
              a.teaseElapsed = (a.teaseElapsed || 0) + dt;
              const tapTimes = [1.05, 2.15, 3.25];
              const doneCount = a.teaseTapCount || 0;
              if (doneCount < tapTimes.length && a.teaseElapsed >= tapTimes[doneCount]) {
                a.teaseTapCount = doneCount + 1;
                this.triggerFishbowlSplash(fb.key);
              }
              if (a.userHoldTimer <= 0) {
                a.stateTimer -= dt;
                if (a.stateTimer <= 0) {
                  this.releaseFishbowl(a);
                  this.pickNextAnimalState(id, a);
                }
              }
            }
          } else if (a.state === "climb_ladder") {
            // 원래 모습·3단계 크기 그대로 유지하며 사다리 칸을 영차영차 리듬감 있게 오르내림
            const dy = a.targetY - a.y;
            const dist = Math.abs(dy);
            const climbSpeed = 28;
            if (dist > 2.4) {
              a.climbPhase = (a.climbPhase || 0) + dt * 7.8;
              const stepPulse = 0.72 + 0.56 * Math.abs(Math.sin(a.climbPhase));
              a.x = LADDER_X;
              a.y += Math.sign(dy) * climbSpeed * stepPulse * dt;
              a.walkPhase += dt * 8.5;
            } else {
              a.x = LADDER_X;
              a.y = a.targetY;
              this.releaseLadder(a);
              if (!this.advanceEntityPath(a, false)) {
                a.state = "idle";
                a.stateTimer = 2.4 + Math.random() * 2.5;
              }
            }
          } else if (a.state === "wheel_run") {
            // 햄스터가 쳇바퀴 안쪽에 올라타서 신나게 달리는 상태 (쳇바퀴를 드래그해 옮기면 위치 동기화)
            if (this.placedItems.has("hamster_wheel")) {
              const wheelPos = this.getCurrentItemPosition("hamster_wheel");
              a.x = wheelPos.x;
              a.y = wheelPos.y - 13;
              a.walkPhase += dt * 32;
              this.wheelSpinTimer = Math.max(this.wheelSpinTimer, 0.25);
              a.stateTimer -= dt;
              if (a.stateTimer <= 0) {
                // 다 달린 뒤 쳇바퀴 앞 바닥/창틀로 사뿐히 내려와 숨 고르기
                const downPos = this.resolveValidLandingPosition(wheelPos.x, wheelPos.y, id);
                a.x = downPos.x;
                a.y = downPos.y;
                a.state = "idle";
                a.stateTimer = 2.6 + Math.random() * 2.5;
              }
            } else {
              a.state = "idle";
              a.stateTimer = 2.0;
            }
          } else if (a.state === "crouch_jump") {
            // 고양이·햄스터가 점프하기 직전 잠깐 납작하게 웅크리는 단계
            a.stateTimer -= dt;
            if (a.stateTimer <= 0) {
              a.state = "jump_arc";
              a.jumpProgress = 0;
              a.jumpDuration = 0.46;
            }
          } else if (a.state === "jump_arc" || a.state === "fly") {
            a.jumpProgress = Math.min(1, a.jumpProgress + dt / a.jumpDuration);
            const t = a.jumpProgress;
            const arcH = a.state === "fly" ? 20 : 18;
            const arc = -Math.sin(t * Math.PI) * arcH;
            a.x = a.startX + (a.targetX - a.startX) * t;
            a.y = a.startY + (a.targetY - a.startY) * t + arc;
            if (a.jumpProgress >= 1) {
              a.x = a.targetX;
              a.y = a.targetY;
              if (a.perchFaceDir) {
                a.moveDir = a.perchFaceDir;
              }
              if (this.advanceEntityPath(a, false)) {
                // 사다리 하강 등 다음 경로 스텝으로 이어짐
              } else if (a.nextActionAfterJump === "cat_tower_perch") {
                a.nextActionAfterJump = null;
                if (Math.random() < 0.6) {
                  a.state = "rest"; // 캣타워 발판 위에서 식빵 굽기 & 낮잠
                  a.stateTimer = 5.0 + Math.random() * 3.5;
                } else {
                  a.state = "play"; // 캣타워 위에서 앞발 세수(그루밍)
                  a.playType = 0;
                  a.stateTimer = 3.5 + Math.random() * 2.5;
                }
              } else if (a.nextActionAfterJump === "rest_on_cushion") {
                a.nextActionAfterJump = null;
                a.state = "rest";
                a.stateTimer = 5.0 + Math.random() * 3.5;
              } else if (
                a.nextActionAfterJump === "wheel_run" &&
                this.placedItems.has("hamster_wheel")
              ) {
                a.nextActionAfterJump = null;
                a.state = "wheel_run";
                a.stateTimer = 3.4 + Math.random() * 2.6;
                this.wheelSpinTimer = Math.max(this.wheelSpinTimer, a.stateTimer);
              } else {
                a.nextActionAfterJump = null;
                a.state = this.focusMode === "running" ? "rest" : "idle";
                a.stateTimer = 3.0 + Math.random() * 3.0;
              }
            }
          } else {
            // 'idle' | 'play' | 'rest': 지지대 없는 빈 벽 허공에 떠 있다면 즉시 가장 가까운 유효 착지 지점으로 부드럽게 안착
            if (!this.isOnValidRestingSurface(a.x, a.y, id)) {
              const landPos = this.resolveValidLandingPosition(a.x, a.y, id);
              a.startX = a.x;
              a.startY = a.y;
              a.targetX = landPos.x;
              a.targetY = landPos.y;
              if (Math.abs(landPos.x - a.x) > 2) {
                a.moveDir = landPos.x >= a.x ? 1 : -1;
              }
              a.jumpProgress = 0;
              a.jumpDuration = FLYER_PETS.has(id) ? 0.42 : 0.34;
              a.state = FLYER_PETS.has(id) ? "fly" : "jump_arc";
            } else if (this.focusMode !== "running") {
              // 노즈워크 당근 매트·깃털 오뚝이 놀이 중 0.8~1.2초 주기로 연속·반복 액션 트리거 (0.5x 캐시 미갱신)
              if (a.state === "play" && a.activePlayPropEl) {
                if (!a.activePlayPropEl.isConnected || a.activePlayPropEl.style.display === "none") {
                  a.activePlayPropEl = null;
                  a.activePlayPropType = null;
                } else {
                  a.playPulseTimer = (a.playPulseTimer || 0) - dt;
                  if (a.playPulseTimer <= 0) {
                    if (a.activePlayPropType === "carrot_mat") {
                      if (!this.carrotMatTapMap) this.carrotMatTapMap = new Map();
                      this.carrotMatTapMap.set(a.activePlayPropEl, 0.95);
                    } else if (a.activePlayPropType === "feather_toy") {
                      if (!this.featherSwayMap) this.featherSwayMap = new Map();
                      this.featherSwayMap.set(a.activePlayPropEl, 2.2);
                    }
                    a.playPulseTimer = 0.8 + Math.random() * 0.4;
                  }
                }
              }
              a.stateTimer -= dt;
              if (a.stateTimer <= 0) {
                a.activePlayPropEl = null;
                a.activePlayPropType = null;
                this.pickNextAnimalState(id, a);
              }
            }
          }
        }

        // 루트 그룹 위치 적용 (방향 반전은 내부 visual 그룹에서 수행하여 Zzz 텍스트 반전 방지)
        let rootOffsetY = 0;
        if (id === "white_rabbit" && a.state === "walk") {
          // 토끼: 걸을 때 깡총깡총 연속 작은 포물선 점프
          rootOffsetY = -Math.abs(Math.sin(a.walkPhase)) * 8.5;
        } else if (id === "hamster_friend" && a.state === "wheel_run") {
          // 햄스터가 쳇바퀴 안에서 신나게 달릴 때 통통거리는 리듬감
          rootOffsetY = -Math.abs(Math.sin(a.walkPhase * 1.4)) * 2.2;
        }
        el.setAttribute(
          "transform",
          `translate(${a.x.toFixed(1)}, ${(a.y + rootOffsetY).toFixed(1)})`
        );

        // 각 동물별 세부 파츠 애니메이션 적용 (해당 인스턴스 DOM 루트 스코프)
        this.applySpeciesDetailAnimation(id, a, elapsedSec, el);
    }

    /**
     * 동물이 사다리를 오르내릴 때 공용 뒷모습으로 변형하지 않고
     * 원래 모습·3단계 크기를 그대로 유지한 채 영차영차 좌우 ±6° 갸웃임 + 미세 바운스 모션만 적용
     */
    syncAnimalClimbPose(rootEl, itemId, isClimbing, climbPhase = 0, isGoingUp = true) {
      if (!rootEl) return;
      const container =
        rootEl.querySelector(".prop-drag-visual") ||
        rootEl.querySelector(".extra-instance-inner") ||
        rootEl;
      const legacyClimb = container.querySelector('[data-part="climb-pose"]');
      if (legacyClimb) legacyClimb.remove();

      if (!isClimbing) {
        if (container.dataset.climbWobbleActive === "1") {
          container.removeAttribute("transform");
          delete container.dataset.climbWobbleActive;
        }
        return;
      }

      const stepWave = Math.sin(climbPhase);
      const tiltDeg = stepWave * 6.0;
      const hopY = -Math.abs(stepWave) * 2.2;
      const pivotY = itemId === "living_room_dog" ? -4 : -12;
      container.setAttribute(
        "transform",
        `translate(0, ${hopY.toFixed(2)}) rotate(${tiltDeg.toFixed(2)} 0 ${pivotY})`
      );
      container.dataset.climbWobbleActive = "1";
    }

    /**
     * 동물 8종별 사실적인 고유 모션 디테일 적용 (방향 전환 Flip + 숨쉬기 + 걸음걸이 + 장난 + 휴식)
     */
    applySpeciesDetailAnimation(id, a, elapsedSec, rootEl = null) {
      const root = rootEl || this.svg?.querySelector(`#prop-${id}`);
      if (!root) return;
      if (a.state === "climb_ladder") {
        this.syncAnimalDrinkPose(root, id, false);
        this.syncAnimalTentInsideVisual(root, id, a);
        this.syncAnimalClimbPose(root, id, true, a.climbPhase || 0, (a.targetY || 0) < a.y);
        return;
      }
      this.syncAnimalClimbPose(root, id, false);
      this.syncAnimalDrinkPose(root, id, a.state === "drink", a.drinkPhase || 0, a.moveDir);
      this.syncAnimalTentInsideVisual(root, id, a);
      const showOwnZzz = a.state === "rest" && !this.isEntitySleepingInTent(a);
      const seed = a.animSeed || 0;
      const scaleX = this.getScaleXForDir(id, a.moveDir);
      // 기본 호흡(idle/rest 시 미세한 상하 호흡)
      const breathSy = 1 + Math.sin(elapsedSec * 3.2 + a.x + seed) * 0.024;
      const isBlink = Math.sin(elapsedSec * 1.9 + a.y + seed) > 0.95;

      // 1) 기존 창가 고양이 (window_cat)
      if (id === "window_cat") {
        const visual = root.querySelector('[data-part="wcat-visual"]');
        const legs = root.querySelector('[data-part="wcat-walk-legs"]');
        const groomPaw = root.querySelector('[data-part="wcat-groom-paw"]');
        const teasePaw = root.querySelector('[data-part="wcat-tease-paw"]');
        const head = root.querySelector('[data-part="wcat-head"]');
        const tail = root.querySelector('[data-part="cat-tail-path"]');
        const zzz = root.querySelector('[data-part="cat-zzz"]');

        let sx = scaleX;
        let sy = breathSy;

        if (a.state === "crouch_jump") {
          sx = scaleX * 1.12;
          sy = 0.82;
        } else if (a.state === "react") {
          const p = Math.sin(a.reactTimer * Math.PI);
          sy = 1 + p * 0.14;
        }

        const shadow = root.querySelector(".pet-contact-shadow");

        if (visual) {
          if (a.state === "walk") {
            const stepWave = Math.sin(a.walkPhase * 1.45);
            const lift = Math.abs(stepWave);
            const bounceY = -lift * 2.2;
            const tiltDeg = stepWave * 2.6;
            const hopSx = sx * (1 - lift * 0.02);
            const hopSy = sy * (1 + lift * 0.035);
            visual.setAttribute(
              "transform",
              `translate(0, ${bounceY.toFixed(2)}) rotate(${tiltDeg.toFixed(2)}) scale(${hopSx.toFixed(3)}, ${hopSy.toFixed(3)})`
            );
            if (shadow) {
              shadow.setAttribute("rx", (22 - lift * 2.4).toFixed(1));
              shadow.setAttribute("opacity", (1 - lift * 0.25).toFixed(2));
            }
          } else {
            visual.setAttribute("transform", `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`);
            if (shadow) {
              const breathShadowRx = 22 + Math.sin(elapsedSec * 2.1) * 0.45;
              shadow.setAttribute("rx", breathShadowRx.toFixed(1));
              shadow.setAttribute("opacity", "1");
            }
          }
        }

        // 앞발로 얼굴 닦기(그루밍) & 금붕어 어항 장난(관찰 후 앞발 톡톡 3회)
        if (groomPaw && head) {
          if (a.state === "tease_fish") {
            groomPaw.style.display = "none";
            const te = a.teaseElapsed || 0;
            const headLean = te < 0.85 ? -7.5 : -5.5 + Math.sin((te - 0.85) * 5.7) * 3.5;
            head.setAttribute("transform", `rotate(${headLean.toFixed(1)} -13 -15)`);
            if (teasePaw) {
              if (te >= 0.85) {
                const cycle = (te - 0.85) % 1.1;
                const dip = cycle < 0.45 ? Math.sin((cycle / 0.45) * Math.PI) : 0;
                teasePaw.style.display = "inline";
                teasePaw.setAttribute(
                  "transform",
                  `translate(${(-dip * 2.2).toFixed(1)}, ${(dip * 1.4).toFixed(1)}) rotate(${(-dip * 10).toFixed(1)} -21 -12)`
                );
              } else {
                teasePaw.style.display = "none";
              }
            }
          } else {
            if (teasePaw) teasePaw.style.display = "none";
            if (a.state === "play" && a.playType === 0) {
              groomPaw.style.display = "block";
              const rubY = -12 + Math.sin(elapsedSec * 12) * 2.5;
              groomPaw.setAttribute("cy", rubY.toFixed(1));
              head.setAttribute("transform", `rotate(${(Math.sin(elapsedSec * 6) * 5).toFixed(1)} -13 -15)`);
            } else {
              groomPaw.style.display = "none";
              head.setAttribute("transform", "rotate(0)");
            }
          }
        }

        if (tail) {
          const tailSway =
            a.state === "walk"
              ? Math.sin(a.walkPhase * 1.45) * 4.6
              : Math.sin(elapsedSec * (a.state === "rest" ? 1.8 : 3.6)) * 3.2;
          tail.setAttribute(
            "d",
            `M21 -3 C29 ${1 + tailSway}, 32 ${11 + tailSway}, 26 15 C21 18, 18 12, 20 7`
          );
        }

        if (zzz) {
          zzz.style.display = showOwnZzz ? "block" : "none";
          const floatY = Math.sin(elapsedSec * 2.2) * 2.5;
          zzz.setAttribute("transform", `translate(0, ${floatY.toFixed(1)})`);
        }
        return;
      }

      // 2) 까만 고양이 (tuxedo_cat) — 하얀 낮잠 고양이와 동일한 발 숨김 + 바운스·까딱임·꼬리 살랑임
      if (id === "tuxedo_cat") {
        const visual = root.querySelector('[data-part="tuxedo-visual"]');
        const shadow = root.querySelector(".pet-contact-shadow");
        const groomPaw = root.querySelector('[data-part="tuxedo-groom-paw"]');
        const teasePaw = root.querySelector('[data-part="tuxedo-tease-paw"]');
        const head = root.querySelector('[data-part="tuxedo-head"]');
        const tail = root.querySelector('[data-part="tuxedo-tail"]');
        const zzz = root.querySelector('[data-part="tuxedo-zzz"]');

        let sx = scaleX;
        let sy = breathSy;

        if (a.state === "crouch_jump") {
          sx = scaleX * 1.12;
          sy = 0.82;
        } else if (a.state === "react") {
          const p = Math.sin(a.reactTimer * Math.PI);
          sy = 1 + p * 0.14;
        }

        if (visual) {
          if (a.state === "walk") {
            const stepWave = Math.sin(a.walkPhase * 1.45);
            const lift = Math.abs(stepWave);
            const bounceY = -lift * 2.2;
            const tiltDeg = stepWave * 2.6;
            const hopSx = sx * (1 - lift * 0.02);
            const hopSy = sy * (1 + lift * 0.035);
            visual.setAttribute(
              "transform",
              `translate(0, ${bounceY.toFixed(2)}) rotate(${tiltDeg.toFixed(2)}) scale(${hopSx.toFixed(3)}, ${hopSy.toFixed(3)})`
            );
            if (shadow) {
              shadow.setAttribute("rx", (22 - lift * 2.4).toFixed(1));
              shadow.setAttribute("opacity", (1 - lift * 0.25).toFixed(2));
            }
          } else {
            visual.setAttribute("transform", `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`);
            if (shadow) {
              const breathShadowRx = 22 + Math.sin(elapsedSec * 2.1) * 0.45;
              shadow.setAttribute("rx", breathShadowRx.toFixed(1));
              shadow.setAttribute("opacity", "1");
            }
          }
        }

        // 앞발로 얼굴 닦기(그루밍) & 금붕어 어항 장난(관찰 후 앞발 톡톡 3회)
        if (groomPaw && head) {
          if (a.state === "tease_fish") {
            groomPaw.style.display = "none";
            const te = a.teaseElapsed || 0;
            const headLean = te < 0.85 ? -7.5 : -5.5 + Math.sin((te - 0.85) * 5.7) * 3.5;
            head.setAttribute("transform", `rotate(${headLean.toFixed(1)} -13 -15)`);
            if (teasePaw) {
              if (te >= 0.85) {
                const cycle = (te - 0.85) % 1.1;
                const dip = cycle < 0.45 ? Math.sin((cycle / 0.45) * Math.PI) : 0;
                teasePaw.style.display = "inline";
                teasePaw.setAttribute(
                  "transform",
                  `translate(${(-dip * 2.2).toFixed(1)}, ${(dip * 1.4).toFixed(1)}) rotate(${(-dip * 10).toFixed(1)} -21 -12)`
                );
              } else {
                teasePaw.style.display = "none";
              }
            }
          } else {
            if (teasePaw) teasePaw.style.display = "none";
            if (a.state === "play" && a.playType === 0) {
              groomPaw.style.display = "block";
              const rubY = -12 + Math.sin(elapsedSec * 12) * 2.5;
              groomPaw.setAttribute("cy", rubY.toFixed(1));
              head.setAttribute("transform", `rotate(${(Math.sin(elapsedSec * 6) * 5).toFixed(1)} -13 -15)`);
            } else {
              groomPaw.style.display = "none";
              head.setAttribute("transform", "rotate(0)");
            }
          }
        }

        if (tail) {
          const sway =
            a.state === "walk"
              ? Math.sin(a.walkPhase * 1.45) * 4.6
              : Math.sin(elapsedSec * (a.state === "rest" ? 1.8 : 3.6)) * 3.2;
          tail.setAttribute("d", `M21 -3 C29 ${1 + sway}, 32 ${11 + sway}, 26 15 C21 18, 18 12, 20 7`);
        }

        if (zzz) {
          zzz.style.display = showOwnZzz ? "block" : "none";
          const floatY = Math.sin(elapsedSec * 2.2) * 2.5;
          zzz.setAttribute("transform", `translate(0, ${floatY.toFixed(1)})`);
        }
        return;
      }

      // 2.5) 알콩달콩 미니 앵무새 한 쌍 (lovebird_pair & lovebird_pair_mate)
      if (id === "lovebird_pair" || id === "lovebird_pair_mate") {
        const visual = root.querySelector('[data-part="lovebird-visual"]');
        const wing = root.querySelector('[data-part="lovebird-wing"]');
        const eyeOpen = root.querySelector('[data-part="lovebird-eye-open"]');
        const eyeClosed = root.querySelector('[data-part="lovebird-eye-closed"]');
        const zzz = root.querySelector('[data-part="lovebird-zzz"]');

        const flipX = a.moveDir >= 0 ? 1 : -1;
        let hopY = 0;
        let tiltDeg = 0;
        if (a.state === "walk") {
          hopY = -Math.abs(Math.sin(a.walkPhase * 1.9)) * 2.2;
          tiltDeg = Math.sin(a.walkPhase * 1.9) * 3.5;
        } else if (a.state === "play" || a.state === "react") {
          tiltDeg = Math.sin(elapsedSec * 9 + seed) * 7;
        }
        if (visual) {
          visual.setAttribute(
            "transform",
            `translate(0, ${hopY.toFixed(1)}) rotate(${tiltDeg.toFixed(1)} 0 -10) scale(${flipX}, ${breathSy.toFixed(3)})`
          );
        }
        if (wing) {
          const flap =
            a.state === "fly"
              ? Math.sin(elapsedSec * 28 + seed) * 28
              : a.state === "react"
                ? Math.sin(elapsedSec * 16 + seed) * 14
                : 0;
          wing.setAttribute("transform", `rotate(${flap.toFixed(1)} -4 -10)`);
        }
        const closeEye = a.state === "rest" || a.state === "react" || isBlink;
        if (eyeOpen) eyeOpen.style.display = closeEye ? "none" : "block";
        if (eyeClosed) eyeClosed.style.display = closeEye ? "block" : "none";
        if (zzz) {
          zzz.style.display = showOwnZzz ? "block" : "none";
          const floatY = Math.sin(elapsedSec * 2.3 + seed) * 2.2;
          zzz.setAttribute("transform", `translate(0, ${floatY.toFixed(1)})`);
        }
        return;
      }

      // 2.6) 포동포동 아기 판다 (id: fennec_fox 저장 호환) — 느긋한 뒤뚱뒤뚱 보행 + 털썩 엎드려 자기 + 대나무 잎 오물오물 & 터치 방긋 반응
      if (id === "fennec_fox") {
        const visual = root.querySelector('[data-part="fox-visual"]');
        const poseActive = root.querySelector('[data-part="fox-pose-active"]');
        const poseWalk = root.querySelector('[data-part="fox-pose-walk"]');
        const poseSleep = root.querySelector('[data-part="fox-pose-sleep"]');
        const sleepBack = root.querySelector('[data-part="fox-sleep-tail"]');
        const ears = root.querySelector('[data-part="fox-ears"]');
        const earR = root.querySelector('[data-part="fox-ear-r"]');
        const eyeOpen = root.querySelector('[data-part="fox-eye-open"]');
        const eyeHappy = root.querySelector('[data-part="fox-eye-happy"]');
        const foxHead = root.querySelector('[data-part="fox-head"]');
        const bamboo = root.querySelector('[data-part="panda-bamboo"]');
        const munchPaw = root.querySelector('[data-part="panda-munch-paw"]');
        const leftPaw = root.querySelector('[data-part="panda-left-paw"]');
        const walkHead = root.querySelector('[data-part="fox-walk-head"]');
        const walkTail = root.querySelector('[data-part="fox-walk-tail"]');
        const walkEars = root.querySelector('[data-part="fox-walk-ears"]');
        const legFL = root.querySelector('[data-part="fox-leg-fl"]');
        const legFR = root.querySelector('[data-part="fox-leg-fr"]');
        const legBL = root.querySelector('[data-part="fox-leg-bl"]');
        const legBR = root.querySelector('[data-part="fox-leg-br"]');
        const zzz = root.querySelector('[data-part="fox-zzz"]');

        const isSleeping = a.state === "rest";
        const isWalking = !isSleeping && a.state === "walk";
        const isEatingBowl = !isSleeping && a.state === "eat";
        const isDrinkingBowl = !isSleeping && a.state === "drink";
        const isSidePose = isWalking || isEatingBowl || isDrinkingBowl;
        if (poseActive) poseActive.style.display = !isSleeping && !isSidePose ? "block" : "none";
        if (poseWalk) poseWalk.style.display = isSidePose ? "block" : "none";
        if (poseSleep) poseSleep.style.display = isSleeping ? "block" : "none";

        const pandaWalkPhase = a.walkPhase * 0.72;

        if (visual) {
          if (isWalking) {
            const strideWave = Math.sin(pandaWalkPhase);
            const strideBob = -Math.abs(strideWave) * 1.9;
            const waddleTilt = strideWave * 3.2;
            visual.setAttribute(
              "transform",
              `translate(0, ${strideBob.toFixed(2)}) rotate(${waddleTilt.toFixed(2)} 0 -10) scale(${scaleX}, 1)`
            );
          } else if (isEatingBowl || isDrinkingBowl) {
            // 그릇 옆에서 측면(옆모습)으로 서서 몸을 그릇 쪽으로 살짝 기울인 식사·음수 자세
            const leanWave = Math.sin(elapsedSec * (isEatingBowl ? 9.2 : 7.4) + seed);
            const leanDeg = -4.2 - leanWave * 0.9;
            visual.setAttribute(
              "transform",
              `translate(0, 1.1) rotate(${leanDeg.toFixed(2)} 0 -10) scale(${scaleX}, ${breathSy.toFixed(3)})`
            );
          } else if (a.state === "react") {
            const happyHop = -Math.abs(Math.sin(elapsedSec * 9.0 + seed)) * 3.8;
            visual.setAttribute(
              "transform",
              `translate(0, ${happyHop.toFixed(2)}) scale(${scaleX}, 1)`
            );
          } else {
            visual.setAttribute(
              "transform",
              `scale(${scaleX}, ${breathSy.toFixed(3)})`
            );
          }
        }

        if (isWalking) {
          const strideWave = Math.sin(pandaWalkPhase);
          const swing = strideWave * 15.5;
          legFL?.setAttribute("transform", `rotate(${swing.toFixed(1)} -8.8 -6.5)`);
          legBR?.setAttribute("transform", `rotate(${swing.toFixed(1)} 8.2 -7.5)`);
          legFR?.setAttribute("transform", `rotate(${(-swing).toFixed(1)} -6.8 -7.5)`);
          legBL?.setAttribute("transform", `rotate(${(-swing).toFixed(1)} 7.4 -6.5)`);
          if (walkTail) {
            const tailWag = Math.sin(pandaWalkPhase - 0.5) * 6.5;
            walkTail.setAttribute("transform", `rotate(${tailWag.toFixed(1)} 13.4 -11.8)`);
          }
          if (walkHead) {
            const headBob = -Math.abs(strideWave) * 0.75;
            const headRoll = strideWave * 1.8;
            walkHead.setAttribute("transform", `translate(0, ${headBob.toFixed(2)}) rotate(${headRoll.toFixed(1)} -10.5 -24)`);
          }
          if (walkEars) {
            const earBob = Math.sin(pandaWalkPhase - 0.3) * 2.2;
            walkEars.setAttribute("transform", `rotate(${earBob.toFixed(1)} -10 -34)`);
          }
        } else if (isEatingBowl || isDrinkingBowl) {
          // 네 발을 그릇 옆에 단단히 딛고 측면 고개를 그릇 안쪽으로 깊이 숙여 냠냠/할짝 먹는 액션
          const bobFreq = isEatingBowl ? 9.2 : 7.4;
          const bobWave = Math.sin(elapsedSec * bobFreq + seed);
          legFL?.setAttribute("transform", "rotate(5.5 -8.8 -6.5)");
          legFR?.setAttribute("transform", "rotate(4.0 -6.8 -7.5)");
          legBL?.setAttribute("transform", "rotate(-3.5 7.4 -6.5)");
          legBR?.setAttribute("transform", "rotate(-2.5 8.2 -7.5)");
          if (walkHead) {
            const headDx = isEatingBowl ? -2.4 : -2.8;
            const headDy = (isEatingBowl ? 10.6 : 11.4) + bobWave * (isEatingBowl ? 1.9 : 1.5);
            const headPitch = (isEatingBowl ? -25.5 : -28.0) - bobWave * (isEatingBowl ? 4.4 : 3.5);
            walkHead.setAttribute(
              "transform",
              `translate(${headDx.toFixed(2)}, ${headDy.toFixed(2)}) rotate(${headPitch.toFixed(1)} -10.5 -22)`
            );
          }
          if (walkEars) {
            const earWiggle = bobWave * 2.8;
            walkEars.setAttribute("transform", `rotate(${earWiggle.toFixed(1)} -10 -34)`);
          }
          if (walkTail) {
            const happyTail = Math.sin(elapsedSec * 5.2 + seed) * 5.5;
            walkTail.setAttribute("transform", `rotate(${happyTail.toFixed(1)} 13.4 -11.8)`);
          }
        } else if (isSleeping) {
          if (sleepBack) {
            const breathe = Math.sin(elapsedSec * 1.65 + seed);
            const sy = 1 + breathe * 0.055;
            const dy = -breathe * 0.35;
            sleepBack.setAttribute("transform", `translate(0, ${dy.toFixed(2)}) scale(1, ${sy.toFixed(3)})`);
          }
        } else {
          if (foxHead) foxHead.setAttribute("transform", "");
          if (leftPaw) leftPaw.setAttribute("transform", "");
          const munchCycle = (elapsedSec + seed * 3.4) % 12;
          const isMunching = a.state === "play" || (a.state !== "react" && munchCycle < 4.8);
          if (bamboo) bamboo.style.display = isMunching ? "inline" : "none";
          if (munchPaw) {
            if (isMunching) {
              const chew = Math.sin(elapsedSec * 7.5 + seed);
              const pawRot = -14 + chew * 6.0;
              const pawY = -1.2 + chew * 0.8;
              munchPaw.setAttribute("transform", `translate(0, ${pawY.toFixed(2)}) rotate(${pawRot.toFixed(1)} 9 -11)`);
            } else {
              munchPaw.setAttribute("transform", "");
            }
          }
          if (ears) {
            const perk =
              a.state === "react"
                ? Math.sin(elapsedSec * 13 + seed) * 5.2
                : Math.sin(elapsedSec * 1.8 + seed) * 1.2;
            ears.setAttribute("transform", `rotate(${perk.toFixed(1)} 0 -34)`);
          }
          if (earR) {
            const perkPhase = (elapsedSec + seed * 2.9) % 5.2;
            const singlePerk = a.state === "react"
              ? Math.sin(elapsedSec * 15) * 4.5
              : perkPhase < 0.65
                ? -Math.sin((perkPhase / 0.65) * Math.PI) * 6.5
                : 0;
            earR.setAttribute("transform", singlePerk ? `rotate(${singlePerk.toFixed(1)} 9.8 -36.2)` : "");
          }
          const showHappyEyes = a.state === "react" || isBlink || isMunching;
          if (eyeOpen) eyeOpen.style.display = showHappyEyes ? "none" : "block";
          if (eyeHappy) eyeHappy.style.display = showHappyEyes ? "block" : "none";
        }

        if (zzz) {
          zzz.style.display = showOwnZzz ? "block" : "none";
          const floatY = Math.sin(elapsedSec * 2.1 + seed) * 2.4;
          zzz.setAttribute("transform", `translate(0, ${floatY.toFixed(1)})`);
        }
        return;
      }

      // 3) 해바라기씨 햄스터 (hamster_friend)
      if (id === "hamster_friend") {
        const visual = root.querySelector('[data-part="ham-visual"]');
        const eyesOpen = root.querySelector('[data-part="ham-eyes-open"]');
        const eyesClosed = root.querySelector('[data-part="ham-eyes-closed"]');
        const handsSeed = root.querySelector('[data-part="ham-hands-seed"]');
        const seed = root.querySelector('[data-part="ham-seed"]');
        const footL = root.querySelector('[data-part="ham-foot-l"]');
        const footR = root.querySelector('[data-part="ham-foot-r"]');
        const zzz = root.querySelector('[data-part="ham-zzz"]');

        let sx = scaleX;
        let sy = breathSy;

        if (a.state === "rest") {
          // 동그랗게 찹쌀떡처럼 웅크려 졸기
          sx = scaleX * 1.07;
          sy = 0.89 + Math.sin(elapsedSec * 2.5) * 0.02;
        }

        if (visual) {
          visual.setAttribute("transform", `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`);
        }

        if ((a.state === "walk" && a.pauseDuringWalk <= 0) || a.state === "wheel_run" || a.state === "climb_ladder") {
          const mult = a.state === "wheel_run" ? 3.4 : 2.4;
          const amp = a.state === "wheel_run" ? 2.4 : 1.6;
          const step = Math.sin(a.walkPhase * mult) * amp;
          footL?.setAttribute("cy", (-Math.max(0, step)).toFixed(1));
          footR?.setAttribute("cy", (-Math.max(0, -step)).toFixed(1));
        } else {
          footL?.setAttribute("cy", "0");
          footR?.setAttribute("cy", "0");
        }

        if (handsSeed && seed) {
          if (a.state === "wheel_run") {
            // 쳇바퀴 달리는 중에는 해바라기씨를 숨기고 두 앞발도 리듬감 있게 달리기
            seed.style.display = "none";
            const runHandsY = Math.sin(a.walkPhase * 3.4) * 1.6;
            handsSeed.setAttribute("transform", `translate(0, ${runHandsY.toFixed(1)})`);
          } else if (a.state === "play" || a.state === "react") {
            if (a.playType === 0 || a.state === "react") {
              // 양손으로 해바라기씨 오물거리며 먹기
              seed.style.display = "block";
              const nibbleY = Math.sin(elapsedSec * 26) * 1.3;
              handsSeed.setAttribute("transform", `translate(0, ${nibbleY.toFixed(1)})`);
            } else {
              // 앞발로 볼 닦기(세수)
              seed.style.display = "none";
              const rubY = -2 + Math.sin(elapsedSec * 16) * 2.2;
              handsSeed.setAttribute("transform", `translate(0, ${rubY.toFixed(1)})`);
            }
          } else {
            seed.style.display = "block";
            handsSeed.setAttribute("transform", "translate(0, 0)");
          }
        }

        const closeEyes = a.state === "rest" || isBlink;
        if (eyesOpen) eyesOpen.style.display = closeEyes ? "none" : "block";
        if (eyesClosed) eyesClosed.style.display = closeEyes ? "block" : "none";
        if (zzz) zzz.style.display = showOwnZzz ? "block" : "none";
        return;
      }

      // 4) 왕관앵무 (cockatiel_bird)
      if (id === "cockatiel_bird") {
        const visual = root.querySelector('[data-part="cockatiel-visual"]');
        const head = root.querySelector('[data-part="cockatiel-head"]');
        const crest = root.querySelector('[data-part="cockatiel-crest"]');
        const wingGroup = root.querySelector('[data-part="cockatiel-wing-group"]');
        const eyeOpen = root.querySelector('[data-part="cockatiel-eye"]');
        const eyeHappy = root.querySelector('[data-part="cockatiel-eye-happy"]');
        const footL = root.querySelector('[data-part="cockatiel-foot-l"]');
        const footR = root.querySelector('[data-part="cockatiel-foot-r"]');
        const zzz = root.querySelector('[data-part="cockatiel-zzz"]');

        if (visual) {
          visual.setAttribute("transform", `scale(${scaleX}, ${breathSy.toFixed(3)})`);
        }

        // 날갯짓 비행, 깃털 다듬기 또는 가끔 날개 살짝 털기
        if (wingGroup) {
          if (a.state === "fly") {
            const flap = Math.sin(elapsedSec * 28) * 26;
            wingGroup.setAttribute("transform", `rotate(${flap.toFixed(1)} -5 -14)`);
          } else if (a.state === "play" && a.playType === 0) {
            const preen = Math.abs(Math.sin(elapsedSec * 13)) * 12;
            wingGroup.setAttribute("transform", `rotate(${(-preen).toFixed(1)} -5 -14)`);
          } else if (a.state === "react") {
            const flutter = Math.sin(elapsedSec * 22) * 10;
            wingGroup.setAttribute("transform", `rotate(${flutter.toFixed(1)} -5 -14)`);
          } else {
            const cycle = (elapsedSec + seed * 1.7) % 7.5;
            const rustle = cycle < 0.45 ? Math.sin(cycle * 28) * 6 : 0;
            wingGroup.setAttribute("transform", `rotate(${rustle.toFixed(1)} -5 -14)`);
          }
        }

        // 왕관 깃털(벼슬) 살랑임
        if (crest) {
          const crestFreq = a.state === "react" ? 14 : 3.2;
          const crestAmp = a.state === "react" ? 7 : 3.2;
          const crestDeg = Math.sin(elapsedSec * crestFreq + seed) * crestAmp;
          crest.setAttribute("transform", `rotate(${crestDeg.toFixed(1)} -2 -31)`);
        }

        // 고개 갸웃거리기 / 깃털 다듬기 시 고개 돌리기
        if (head) {
          if (a.state === "react" || (a.state === "play" && a.playType === 1)) {
            const tilt = Math.sin(elapsedSec * 10.5) * 9;
            head.setAttribute("transform", `rotate(${tilt.toFixed(1)} 5 -24)`);
          } else if (a.state === "play" && a.playType === 0) {
            head.setAttribute("transform", "rotate(10 5 -24)");
          } else if (a.state === "rest") {
            head.setAttribute("transform", "translate(0, 1) rotate(5 5 -24)");
          } else {
            const idleTilt = Math.sin(elapsedSec * 1.3 + seed) * 3.2;
            head.setAttribute("transform", `rotate(${idleTilt.toFixed(1)} 5 -24)`);
          }
        }

        // 눈 깜빡임 및 터치 시 기분 좋은 눈웃음
        const happyOrClose = a.state === "rest" || a.state === "react" || isBlink;
        if (eyeOpen) eyeOpen.style.display = happyOrClose ? "none" : "block";
        if (eyeHappy) eyeHappy.style.display = happyOrClose ? "block" : "none";

        // 창틀/집중 버튼 위에서 종종걸음으로 걷기
        if (a.state === "walk") {
          const step = Math.sin(a.walkPhase * 2.2) * 1.4;
          footL?.setAttribute("transform", `translate(0, ${(-Math.max(0, step)).toFixed(1)})`);
          footR?.setAttribute("transform", `translate(0, ${(-Math.max(0, -step)).toFixed(1)})`);
        } else {
          footL?.setAttribute("transform", "translate(0, 0)");
          footR?.setAttribute("transform", "translate(0, 0)");
        }

        if (zzz) zzz.style.display = showOwnZzz ? "block" : "none";
        return;
      }

      // 5) 뒤뚱뒤뚱 아기 오리 (기존 id welsh_corgi 호환)
      if (id === "welsh_corgi") {
        const visual = root.querySelector('[data-part="corgi-visual"]');
        const bodyWrap = root.querySelector('[data-part="duck-body-wrap"]');
        const feetGroup = root.querySelector('[data-part="duck-feet-group"]');
        const footL = root.querySelector('[data-part="duck-foot-l"]');
        const footR = root.querySelector('[data-part="duck-foot-r"]');
        const wing = root.querySelector('[data-part="duck-wing"]');
        const head = root.querySelector('[data-part="duck-head"]');
        const eyeOpen = root.querySelector('[data-part="duck-eye-open"]');
        const eyeClosed = root.querySelector('[data-part="duck-eye-closed"]');
        const zzz = root.querySelector('[data-part="corgi-zzz"]');

        let sy = breathSy;
        let offsetY = 0;
        let waddleRot = 0;

        if (a.state === "rest") {
          // 물갈퀴 발을 쏙 접고 포근하게 낮잠
          if (feetGroup) feetGroup.style.display = "none";
          offsetY = 4.2;
          sy = 0.94 + Math.sin(elapsedSec * 2.6 + seed) * 0.022;
        } else {
          if (feetGroup) feetGroup.style.display = "block";
        }

        if (a.state === "walk") {
          // 뒤뚱뒤뚱 물갈퀴 발걸음 + 좌우 갸웃 몸통 흔들림
          waddleRot = Math.sin(a.walkPhase * 1.8) * 5.5;
          const step = Math.sin(a.walkPhase * 1.8) * 2.2;
          footL?.setAttribute("transform", `translate(${step.toFixed(1)}, ${(-Math.max(0, step) * 0.55).toFixed(1)})`);
          footR?.setAttribute("transform", `translate(${(-step).toFixed(1)}, ${(-Math.max(0, -step) * 0.55).toFixed(1)})`);
        } else {
          footL?.setAttribute("transform", "translate(0, 0)");
          footR?.setAttribute("transform", "translate(0, 0)");
        }

        if (wing) {
          if (a.state === "play" || a.state === "react") {
            const flap = Math.sin(elapsedSec * 20) * 16;
            wing.setAttribute("transform", `rotate(${flap.toFixed(1)} 3 -15)`);
          } else {
            wing.setAttribute("transform", "rotate(0)");
          }
        }

        if (head) {
          if (a.state === "play" || a.state === "react") {
            const bob = Math.sin(elapsedSec * 12) * 7;
            head.setAttribute("transform", `rotate(${bob.toFixed(1)} -2 -22)`);
          } else if (a.state === "rest") {
            head.setAttribute("transform", "translate(0, 1.2) rotate(-6 -2 -22)");
          } else {
            head.setAttribute("transform", "translate(0, 0)");
          }
        }

        if (bodyWrap) {
          bodyWrap.setAttribute("transform", `rotate(${waddleRot.toFixed(1)} 0 -8)`);
        }
        if (visual) {
          visual.setAttribute("transform", `translate(0, ${offsetY}) scale(${scaleX}, ${sy.toFixed(3)})`);
        }

        const closeEye = a.state === "rest" || a.state === "react" || isBlink;
        if (eyeOpen) eyeOpen.style.display = closeEye ? "none" : "block";
        if (eyeClosed) eyeClosed.style.display = closeEye ? "block" : "none";
        if (zzz) {
          zzz.style.display = showOwnZzz ? "block" : "none";
          const zFloat = Math.sin(elapsedSec * 2.4 + seed) * 2.5;
          zzz.setAttribute("transform", `translate(0, ${zFloat.toFixed(1)})`);
        }
        return;
      }

      // 6) 꼬마 거북이 (little_turtle)
      if (id === "little_turtle") {
        const visual = root.querySelector('[data-part="turtle-visual"]');
        const limbs = root.querySelector('[data-part="turtle-limbs"]');
        const limbsFront = root.querySelector('[data-part="turtle-limbs-front"]');
        const bodyWrap = root.querySelector('[data-part="turtle-body-wrap"]');
        const headGroup = root.querySelector('[data-part="turtle-head-group"]');
        const legBl = root.querySelector('[data-part="turtle-leg-bl"]');
        const legFl = root.querySelector('[data-part="turtle-leg-fl"]');
        const zzz = root.querySelector('[data-part="turtle-zzz"]');

        if (visual) {
          visual.setAttribute("transform", `scale(${scaleX}, ${breathSy.toFixed(3)})`);
        }

        // 등껍질 속으로 쏙 들어가 휴식(rest) 또는 클릭 반응(react)
        if (a.state === "rest" || a.state === "react") {
          if (limbs) limbs.style.display = "none";
          if (limbsFront) limbsFront.style.display = "none";
          if (bodyWrap) bodyWrap.setAttribute("transform", "translate(0, 2)");
          if (zzz) zzz.style.display = showOwnZzz ? "block" : "none";
          return;
        }

        if (limbs) limbs.style.display = "block";
        if (limbsFront) limbsFront.style.display = "block";
        if (bodyWrap) bodyWrap.setAttribute("transform", "translate(0, 0)");
        if (zzz) zzz.style.display = "none";

        // 아주 느긋하게 네 발을 번갈아 움직이며 기어가기
        if (a.state === "walk") {
          const step = Math.sin(a.walkPhase * 2.2) * 10;
          legFl?.setAttribute("transform", `rotate(${step.toFixed(1)} -5 -5)`);
          legBl?.setAttribute("transform", `rotate(${(-step).toFixed(1)} 11 -5)`);
        } else {
          legFl?.setAttribute("transform", "rotate(0)");
          legBl?.setAttribute("transform", "rotate(0)");
        }

        // 목을 쭉 빼고 좌우 두리번거리기 (play)
        if (headGroup) {
          if (a.state === "play") {
            const stretchX = -(2.5 + Math.sin(elapsedSec * 3) * 1.2);
            const lookY = -2 + Math.cos(elapsedSec * 5) * 1.5;
            headGroup.setAttribute("transform", `translate(${stretchX.toFixed(1)}, ${lookY.toFixed(1)})`);
          } else {
            headGroup.setAttribute("transform", "translate(0, 0)");
          }
        }
        return;
      }

      // 7) 밤샘 아기 부엉이 (기존 id hedgehog_friend 호환 — 비행/고지대 그룹)
      if (id === "hedgehog_friend") {
        const visual = root.querySelector('[data-part="hedgehog-visual"]');
        const bodyGroup = root.querySelector('[data-part="owl-body-group"]');
        const wingL = root.querySelector('[data-part="owl-wing-l"]');
        const wingR = root.querySelector('[data-part="owl-wing-r"]');
        const eyesOpen = root.querySelector('[data-part="owl-eyes-open"]');
        const eyesClosed = root.querySelector('[data-part="owl-eyes-closed"]');
        const footL = root.querySelector('[data-part="owl-foot-l"]');
        const footR = root.querySelector('[data-part="owl-foot-r"]');
        const zzz = root.querySelector('[data-part="hedgehog-zzz"]');

        if (visual) {
          visual.setAttribute("transform", `scale(${scaleX}, ${breathSy.toFixed(3)})`);
        }

        // 비행 시 포르르 날갯짓, 평소엔 살짝 날개 털기
        if (wingL && wingR) {
          if (a.state === "fly") {
            const flap = Math.sin(elapsedSec * 24) * 28;
            wingL.setAttribute("transform", `rotate(${flap.toFixed(1)} -12 -12)`);
            wingR.setAttribute("transform", `rotate(${(-flap).toFixed(1)} 12 -12)`);
          } else if (a.state === "react") {
            const fl = Math.sin(elapsedSec * 18) * 12;
            wingL.setAttribute("transform", `rotate(${fl.toFixed(1)} -12 -12)`);
            wingR.setAttribute("transform", `rotate(${(-fl).toFixed(1)} 12 -12)`);
          } else {
            wingL.setAttribute("transform", "rotate(0)");
            wingR.setAttribute("transform", "rotate(0)");
          }
        }

        // 고개/몸통 살짝 갸웃거리기 (부엉이 특유의 호기심)
        if (bodyGroup) {
          if (a.state === "play" || a.state === "react") {
            const tilt = Math.sin(elapsedSec * 6.5 + seed) * 11;
            bodyGroup.setAttribute("transform", `rotate(${tilt.toFixed(1)} 0 -12)`);
          } else {
            const subtleTilt = Math.sin(elapsedSec * 1.4 + seed) * 3;
            bodyGroup.setAttribute("transform", `rotate(${subtleTilt.toFixed(1)} 0 -12)`);
          }
        }

        if (a.state === "walk") {
          const step = Math.sin(a.walkPhase * 2.1) * 1.3;
          footL?.setAttribute("transform", `translate(0, ${(-Math.max(0, step)).toFixed(1)})`);
          footR?.setAttribute("transform", `translate(0, ${(-Math.max(0, -step)).toFixed(1)})`);
        } else {
          footL?.setAttribute("transform", "translate(0, 0)");
          footR?.setAttribute("transform", "translate(0, 0)");
        }

        const closeEyes = a.state === "rest" || a.state === "react" || isBlink;
        if (eyesOpen) eyesOpen.style.display = closeEyes ? "none" : "block";
        if (eyesClosed) eyesClosed.style.display = closeEyes ? "block" : "none";
        if (zzz) {
          zzz.style.display = showOwnZzz ? "block" : "none";
          const zFloat = Math.sin(elapsedSec * 2.2 + seed) * 2.5;
          zzz.setAttribute("transform", `translate(0, ${zFloat.toFixed(1)})`);
        }
        return;
      }

      // 8) 하얀 토끼 (white_rabbit)
      if (id === "white_rabbit") {
        const visual = root.querySelector('[data-part="rabbit-visual"]');
        const bodyGroup = root.querySelector('[data-part="rabbit-body-group"]');
        const ears = root.querySelector('[data-part="rabbit-ears"]');
        const eyeOpen = root.querySelector('[data-part="rabbit-eye-open"]');
        const eyeClosed = root.querySelector('[data-part="rabbit-eye-closed"]');
        const zzz = root.querySelector('[data-part="rabbit-zzz"]');

        let sx = scaleX;
        let sy = breathSy;

        if (a.state === "crouch_jump") {
          sx = scaleX * 1.12;
          sy = 0.82;
        } else if (a.state === "rest") {
          // 바닥에 옆으로 길게 누워 쉬기 (Bunny Flop)
          sx = scaleX * 1.18;
          sy = 0.78 + Math.sin(elapsedSec * 2.5) * 0.02;
        }

        if (visual) {
          visual.setAttribute("transform", `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`);
        }

        // 뒷발로 살짝 서서 긴 귀 쫑긋거리기 (play / react)
        if (bodyGroup && ears) {
          if (a.state === "play" || a.state === "react") {
            bodyGroup.setAttribute("transform", "translate(-2, -3) rotate(-14 0 0)");
            const twitch = Math.sin(elapsedSec * 22) * 14;
            ears.setAttribute("transform", `rotate(${twitch.toFixed(1)} 9 -22)`);
          } else if (a.state === "rest") {
            bodyGroup.setAttribute("transform", "translate(0, 0)");
            ears.setAttribute("transform", "rotate(-22 9 -22)");
          } else {
            bodyGroup.setAttribute("transform", "translate(0, 0)");
            const subtleEar = Math.sin(elapsedSec * 3) * 3;
            ears.setAttribute("transform", `rotate(${subtleEar.toFixed(1)} 9 -22)`);
          }
        }

        const nose = root.querySelector('[data-part="rabbit-nose"]');
        if (nose) {
          if (a.state !== "rest") {
            const twitchY = Math.sin(elapsedSec * 14 + seed) > 0.55 ? -0.7 : 0;
            nose.setAttribute("transform", `translate(0, ${twitchY.toFixed(1)})`);
          } else {
            nose.setAttribute("transform", "translate(0, 0)");
          }
        }

        const closeEye = a.state === "rest" || a.state === "react" || isBlink;
        if (eyeOpen) eyeOpen.style.display = closeEye ? "none" : "block";
        if (eyeClosed) eyeClosed.style.display = closeEye ? "block" : "none";
        if (zzz) zzz.style.display = showOwnZzz ? "block" : "none";
      }
    }

    update(dt, elapsedSec) {
      if (!this.svg) return;

      // 1. 테니스공 통통 튀기 애니메이션 (터치한 테니스공 인스턴스에만 독립 적용 · 털실 뭉치와 완전 분리)
      if (this.tennisBounceMap && this.tennisBounceMap.size > 0) {
        this.tennisBounceMap.forEach((bounce, targetEl) => {
          if (!targetEl || !targetEl.isConnected || targetEl.getAttribute("data-item-id") !== "tennis_ball") {
            this.tennisBounceMap.delete(targetEl);
            return;
          }
          const nextBounce = Math.max(0, bounce - dt * 1.8);
          const ballBody = targetEl.querySelector('[data-part="ball-body"]');
          if (ballBody) {
            const bounceY = nextBounce > 0 ? Math.abs(Math.sin(elapsedSec * 14)) * 16 * nextBounce : 0;
            ballBody.setAttribute("transform", `translate(0, ${-bounceY.toFixed(1)})`);
          }
          if (nextBounce <= 0) {
            this.tennisBounceMap.delete(targetEl);
          } else {
            this.tennisBounceMap.set(targetEl, nextBounce);
          }
        });
      }

      // 노즈워크 당근 매트 인스턴스별 독립 당근 통통 튀기 (Math.sin, 0.5x 캐시 미갱신)
      if (this.carrotMatTapMap && this.carrotMatTapMap.size > 0) {
        this.carrotMatTapMap.forEach((timer, targetEl) => {
          if (!targetEl || !targetEl.isConnected) {
            this.carrotMatTapMap.delete(targetEl);
            return;
          }
          const next = Math.max(0, timer - dt);
          const norm = next / 0.95;
          for (let c = 1; c <= 4; c += 1) {
            const carrot = targetEl.querySelector(`[data-part="carrot-${c}"]`);
            if (carrot) {
              const hopY = next > 0 ? Math.abs(Math.sin(elapsedSec * 16 + c * 1.15)) * 4.8 * norm : 0;
              carrot.setAttribute("transform", next > 0 ? `translate(0, ${(-hopY).toFixed(1)})` : "");
            }
          }
          if (next <= 0) {
            this.carrotMatTapMap.delete(targetEl);
          } else {
            this.carrotMatTapMap.set(targetEl, next);
          }
        });
      }

      // 깃털 오뚝이 장난감 인스턴스별 독립 감쇠 진동 (Math.sin, 0.5x 캐시 미갱신)
      if (this.featherSwayMap && this.featherSwayMap.size > 0) {
        this.featherSwayMap.forEach((timer, targetEl) => {
          if (!targetEl || !targetEl.isConnected) {
            this.featherSwayMap.delete(targetEl);
            return;
          }
          const next = Math.max(0, timer - dt);
          const norm = next / 2.2;
          const wand = targetEl.querySelector('[data-part="feather-wand"]');
          if (wand) {
            const rot = next > 0 ? Math.sin(elapsedSec * 12.5) * 22 * norm * norm : 0;
            wand.setAttribute("transform", next > 0 ? `translate(0, -10.8) rotate(${rot.toFixed(1)}) translate(0, 10.8)` : "");
          }
          if (next <= 0) {
            this.featherSwayMap.delete(targetEl);
          } else {
            this.featherSwayMap.set(targetEl, next);
          }
        });
      }

      // 패브릭 펫 터널 인스턴스별 독립 천 들썩임 + 입구 폼폼 방울 흔들림 (뒷면·앞면 동일 기준 변환 공유, 0.5x 캐시 미갱신)
      if (this.tunnelTapMap && this.tunnelTapMap.size > 0) {
        this.tunnelTapMap.forEach((timer, targetEl) => {
          if (!targetEl || !targetEl.isConnected) {
            this.tunnelTapMap.delete(targetEl);
            return;
          }
          const next = Math.max(0, timer - dt);
          const norm = next / 0.78;
          const puff = next > 0 ? Math.sin(elapsedSec * 18) * 0.055 * norm : 0;
          const pomSwing = next > 0 ? Math.sin(elapsedSec * 15) * 18 * norm : 0;
          const scaleTf = next > 0 ? `scale(${(1 + puff).toFixed(3)}, ${(1 - puff).toFixed(3)})` : "";
          const backBody = targetEl.querySelector('[data-part="tunnel-back-body"]');
          if (backBody) {
            backBody.setAttribute("transform", scaleTf);
          }
          const tKey = this.getPropKey(targetEl, "fabric_pet_tunnel");
          const frontOverlay = this.svg?.querySelector(`.tunnel-front-overlay[data-tunnel-key="${tKey}"] > g`);
          if (frontOverlay) {
            frontOverlay.setAttribute("transform", scaleTf);
          }
          if (next <= 0) {
            this.tunnelTapMap.delete(targetEl);
          } else {
            this.tunnelTapMap.set(targetEl, next);
          }
        });
      }

      if (this.wheelSpinTimer > 0) {
        this.wheelSpinTimer = Math.max(0, this.wheelSpinTimer - dt);
        this.wheelSpinAngle = (this.wheelSpinAngle + dt * 420 * Math.min(1, this.wheelSpinTimer)) % 360;
        this.svg.querySelectorAll('[data-part="hamster-wheel-rotor"]').forEach((rotor) => {
          rotor.setAttribute("transform", `rotate(${this.wheelSpinAngle.toFixed(1)})`);
        });
      }

      if (this.placedItems.has("mini_fireplace")) {
        // 미니 벽난로 불꽃 일렁임 (0.5x 캐시 재렌더링 없이 경량 Math.sin 모션 + 화구 잔광 알파 미세 변화)
        this.svg.querySelectorAll('[data-part="fireplace-flame-mini_fireplace"]').forEach((flame, idx) => {
          if (flame.style.display !== "none") {
            const phase = idx * 2.1;
            const swayRot = Math.sin(elapsedSec * 9.5 + phase) * 3.8 + Math.sin(elapsedSec * 15.2 + phase) * 1.6;
            const scaleX = 1 + Math.sin(elapsedSec * 12.4 + phase) * 0.06;
            const scaleY = 1 + Math.sin(elapsedSec * 14.8 + phase + 0.8) * 0.09;
            flame.setAttribute(
              "transform",
              `translate(0, -10.5) rotate(${swayRot.toFixed(1)}) scale(${scaleX.toFixed(2)}, ${scaleY.toFixed(2)}) translate(0, 10.5)`
            );
            const root = flame.closest('[data-item-id="mini_fireplace"]');
            const hearthGlow = root ? root.querySelector('[data-part="fireplace-hearth-glow"]') : null;
            if (hearthGlow) {
              const gAlpha = 0.36 + Math.sin(elapsedSec * 8.4 + phase) * 0.07;
              hearthGlow.setAttribute("opacity", gAlpha.toFixed(2));
            }
          }
        });
      }

      if (this.placedItems.has("aroma_candle")) {
        this.svg.querySelectorAll('[data-part="candle-flame-aroma_candle"]').forEach((flame, idx) => {
          if (flame.style.display !== "none") {
            const phase = idx * 1.7;
            const flickerRot = Math.sin(elapsedSec * 11 + phase) * 4;
            const flickerSy = 1 + Math.sin(elapsedSec * 15 + phase) * 0.07;
            flame.setAttribute(
              "transform",
              `translate(0, -20.5) rotate(${flickerRot.toFixed(1)}) scale(1, ${flickerSy.toFixed(2)}) translate(0, 20.5)`
            );
          }
        });
      }

      // 작은 숲 테라리움: 살아 움직이는 내부 생물 3종(아기 도마뱀·무당벌레·노랑나비) + 밤 모드 반딧불이 3마리 (경량 Math.sin 보간 · 0.5x 캐시 미갱신)
      const fireflyLayer = this.svg ? this.svg.querySelector("#terrarium-firefly-overlay") : null;
      const activeFireflyKeys = new Set();
      if (this.svg && this.placedItems.has("glass_terrarium")) {
        const terrariums = this.svg.querySelectorAll('[data-item-id="glass_terrarium"]');
        terrariums.forEach((targetEl, idx) => {
          if (!targetEl || !targetEl.isConnected || targetEl.style.display === "none") return;
          const phase = idx * 2.1;
          const instId = targetEl.getAttribute("data-instance-id") || (appStorage?.getPrimaryInstanceId?.("glass_terrarium") ?? null);
          const isLit = appStorage ? appStorage.getLampLit("glass_terrarium", instId) : targetEl.dataset.lampLit !== "false";

          let tapLeft = this.terrariumTapMap ? this.terrariumTapMap.get(targetEl) || 0 : 0;
          if (tapLeft > 0) {
            tapLeft = Math.max(0, tapLeft - dt);
            if (tapLeft <= 0) this.terrariumTapMap.delete(targetEl);
            else this.terrariumTapMap.set(targetEl, tapLeft);
          }
          const tapNorm = tapLeft / 1.35;

          // ① 메인 아기 도마뱀 (살구·피치 오렌지): 각도가 높아진 상단 대각선 유목 경로를 따라 이동 (+ 밤 모드 OFF 시 살구·피치 오렌지 야광 동기화)
          const cycle = (elapsedSec * 0.062 + phase * 0.3) % 1;
          let prog = 0;
          let dir1 = 1;
          let paused = false;
          if (cycle < 0.34) {
            prog = cycle / 0.34;
            dir1 = 1;
          } else if (cycle < 0.52) {
            prog = 1;
            dir1 = 1;
            paused = true;
          } else if (cycle < 0.84) {
            prog = 1 - (cycle - 0.52) / 0.32;
            dir1 = -1;
          } else {
            prog = 0;
            dir1 = -1;
            paused = true;
          }
          const g1x = -24 + prog * 38;
          const g1y = -25.4 - prog * 12.4 + (paused ? 0 : Math.sin(elapsedSec * 10 + phase) * 0.35);
          const slope1Deg = -18.2 + (tapNorm > 0 ? Math.sin(elapsedSec * 18) * 7 * tapNorm : 0);
          const isBlink1 = (elapsedSec + phase) % 4.6 < 0.14;
          const flick1 = (paused && (elapsedSec * 1.4 + phase) % 2.4 < 0.42) || tapNorm > 0.35;
          const gecko = targetEl.querySelector('[data-part="terrarium-gecko"]');
          if (gecko) {
            gecko.setAttribute(
              "transform",
              `translate(${g1x.toFixed(1)}, ${g1y.toFixed(1)}) rotate(${slope1Deg.toFixed(1)}) scale(${dir1}, 1)`
            );
            const eye = gecko.querySelector('[data-part="gecko-eye"]');
            const tongue = gecko.querySelector('[data-part="gecko-tongue"]');
            if (eye) {
              eye.setAttribute("ry", isBlink1 ? "0.2" : "1.05");
              eye.setAttribute("r", isBlink1 ? "0.25" : "1.05");
            }
            if (tongue) {
              tongue.style.display = flick1 ? "inline" : "none";
            }
          }

          // ①-2 작은 아기 도마뱀 (선명한 하늘파랑 · 0.78배): 왼쪽으로 더 연장된 보조 나뭇가지 전체 구간을 따라 오르내리며 이동 (+ 밤 모드 OFF 시 민트·아쿠아 야광 동기화)
          const cycle2 = (elapsedSec * 0.052 + phase * 0.47 + 0.37) % 1;
          let prog2 = 0;
          let dir2 = -1;
          let paused2 = false;
          if (cycle2 < 0.34) {
            prog2 = cycle2 / 0.34;
            dir2 = -1;
          } else if (cycle2 < 0.50) {
            prog2 = 1;
            dir2 = -1;
            paused2 = true;
          } else if (cycle2 < 0.84) {
            prog2 = 1 - (cycle2 - 0.50) / 0.34;
            dir2 = 1;
          } else {
            prog2 = 0;
            dir2 = 1;
            paused2 = true;
          }
          const g2x = 29 - prog2 * 56.5;
          const g2y = -24.8 - prog2 * 17.5 + (paused2 ? 0 : Math.sin(elapsedSec * 11.0 + phase + 1.4) * 0.32);
          const slope2Deg = 17.2 + (tapNorm > 0 ? -Math.sin(elapsedSec * 19 + 0.8) * 6 * tapNorm : 0);
          const blinkPulse2 = (elapsedSec + phase + 1.9) % 3.9;
          const isBlink2 = blinkPulse2 < 0.13;
          const flick2 = (paused2 && (elapsedSec * 1.65 + phase + 1.1) % 2.2 < 0.38) || tapNorm > 0.45;

          const gecko2 = targetEl.querySelector('[data-part="terrarium-gecko-2"]');
          if (gecko2) {
            gecko2.setAttribute(
              "transform",
              `translate(${g2x.toFixed(1)}, ${g2y.toFixed(1)}) rotate(${slope2Deg.toFixed(1)}) scale(${(dir2 * 0.78).toFixed(2)}, 0.78)`
            );
            const eye2 = gecko2.querySelector('[data-part="gecko2-eye"]');
            const tongue2 = gecko2.querySelector('[data-part="gecko2-tongue"]');
            if (eye2) {
              eye2.setAttribute("ry", isBlink2 ? "0.2" : "1.08");
              eye2.setAttribute("r", isBlink2 ? "0.24" : "1.08");
            }
            if (tongue2) {
              tongue2.style.display = flick2 ? "inline" : "none";
            }
          }

          // ② 시인성 강화 무당벌레 2마리: 밝은 초록 이끼 언덕 능선·잎사귀 주변에서 빨강-초록 보색 대비로 돋보이게 이동
          const ladybug1 = targetEl.querySelector('[data-part="terrarium-ladybug-1"]');
          if (ladybug1) {
            const rawSin1 = Math.sin(elapsedSec * 0.34 + phase);
            const cosDir1 = Math.cos(elapsedSec * 0.34 + phase) >= 0 ? 1 : -1;
            const l1x = -23 + rawSin1 * 12;
            const l1y = -28.6 - Math.abs(Math.cos(elapsedSec * 0.68 + phase)) * 2.2;
            ladybug1.setAttribute("transform", `translate(${l1x.toFixed(1)}, ${l1y.toFixed(1)}) scale(${cosDir1}, 1)`);
          }
          const ladybug2 = targetEl.querySelector('[data-part="terrarium-ladybug-2"]');
          if (ladybug2) {
            const rawSin2 = Math.sin(elapsedSec * 0.44 + phase + 2.3);
            const cosDir2 = Math.cos(elapsedSec * 0.44 + phase + 2.3) >= 0 ? 1 : -1;
            const l2x = 24 + rawSin2 * 11;
            const l2y = -28.2 - Math.abs(Math.cos(elapsedSec * 0.88 + phase + 2.3)) * 2.0;
            ladybug2.setAttribute("transform", `translate(${l2x.toFixed(1)}, ${l2y.toFixed(1)}) scale(${(cosDir2 * 0.92).toFixed(2)}, 0.92)`);
          }

          // ③ 작은 노랑나비 1마리: 인스턴스별 상태 머신(비행 ↔ 부드러운 곡선 착륙 ↔ 휴식 ↔ 이륙)으로 순간이동 완전 제거
          const butterfly = targetEl.querySelector('[data-part="terrarium-butterfly"]');
          if (butterfly) {
            if (!this.terrariumButterflyStateMap) this.terrariumButterflyStateMap = new Map();
            const canFly = this.roomLightsOn || isLit;
            const bCycle = (elapsedSec * 0.11 + phase * 0.4) % 1;
            const wantPerch = !canFly || bCycle > 0.72;
            const perchX = 13.2;
            const perchY = -49.4;
            const ft = elapsedSec * 1.25 + phase;
            const flyX = Math.sin(ft) * 27.5;
            const flyY = -48.8 + Math.sin(ft * 2.0) * 4.2 - (tapNorm > 0 ? 2.0 * tapNorm : 0);

            let st = this.terrariumButterflyStateMap.get(targetEl);
            if (!st) {
              st = {
                x: wantPerch ? perchX : flyX,
                y: wantPerch ? perchY : flyY,
                dir: 1,
                mode: wantPerch ? "perched" : "fly",
                t: 1,
                dur: 1.1,
                fromX: perchX,
                fromY: perchY,
                ctrlX: perchX,
                ctrlY: perchY - 4,
                flapPhase: phase,
                flapRate: wantPerch ? 1.6 : 15
              };
              this.terrariumButterflyStateMap.set(targetEl, st);
            }

            const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
            const prevX = st.x;

            if (wantPerch) {
              if (st.mode === "fly" || st.mode === "takeoff") {
                const dist = Math.hypot(perchX - st.x, perchY - st.y);
                st.mode = "landing";
                st.t = 0;
                st.dur = Math.max(0.85, Math.min(1.4, 0.72 + dist * 0.015));
                st.fromX = st.x;
                st.fromY = st.y;
                st.ctrlX = (st.x + perchX) * 0.5;
                st.ctrlY = Math.max(-55.5, Math.min(st.y, perchY) - 4.2);
              }
            } else if (st.mode === "perched" || st.mode === "landing") {
              const dist = Math.hypot(flyX - st.x, flyY - st.y);
              st.mode = "takeoff";
              st.t = 0;
              st.dur = Math.max(0.85, Math.min(1.25, 0.75 + dist * 0.012));
              st.fromX = st.x;
              st.fromY = st.y;
            }

            let flapScale = 1;
            if (st.mode === "landing") {
              st.t = Math.min(1, st.t + safeDt / st.dur);
              const u = 1 - Math.pow(1 - st.t, 3); // ease-out cubic
              const inv = 1 - u;
              st.x = inv * inv * st.fromX + 2 * inv * u * st.ctrlX + u * u * perchX;
              st.y = inv * inv * st.fromY + 2 * inv * u * st.ctrlY + u * u * perchY;
              if (Math.abs(st.x - prevX) > 0.02) {
                st.dir = st.x >= prevX ? 1 : -1;
              }
              st.flapRate = 15 * (1 - 0.84 * u) + 1.8 * u;
              st.flapPhase += safeDt * st.flapRate;
              const minFold = 0.25 + 0.14 * u;
              flapScale = minFold + (1 - minFold) * Math.abs(Math.sin(st.flapPhase));
              if (st.t >= 1) {
                st.mode = "perched";
                st.x = perchX;
                st.y = perchY;
                st.dir = 1;
              }
            } else if (st.mode === "perched") {
              st.x = perchX;
              st.y = perchY + (tapNorm > 0 ? -Math.sin(elapsedSec * 14) * 2.2 * tapNorm : 0);
              st.dir = 1;
              st.flapRate = 1.6;
              st.flapPhase += safeDt * st.flapRate;
              flapScale = 0.35 + 0.65 * Math.abs(Math.sin(st.flapPhase));
            } else if (st.mode === "takeoff") {
              st.t = Math.min(1, st.t + safeDt / st.dur);
              const u = 1 - Math.pow(1 - st.t, 2.5); // smooth ease-out climb
              const arcLift = Math.sin(u * Math.PI) * 3.6;
              st.x = st.fromX + (flyX - st.fromX) * u;
              st.y = Math.max(-55.5, st.fromY + (flyY - st.fromY) * u - arcLift);
              if (Math.abs(st.x - prevX) > 0.02) {
                st.dir = st.x >= prevX ? 1 : -1;
              }
              st.flapRate = 3.2 + 11.8 * u;
              st.flapPhase += safeDt * st.flapRate;
              flapScale = 0.25 + 0.75 * Math.abs(Math.sin(st.flapPhase));
              if (st.t >= 1) {
                st.mode = "fly";
              }
            } else {
              st.x = flyX;
              st.y = flyY;
              st.dir = Math.cos(ft) >= 0 ? 1 : -1;
              st.flapRate = 15;
              st.flapPhase += safeDt * st.flapRate;
              flapScale = 0.25 + 0.75 * Math.abs(Math.sin(st.flapPhase));
            }

            butterfly.setAttribute("transform", `translate(${st.x.toFixed(1)}, ${st.y.toFixed(1)}) scale(${st.dir}, 1)`);
            const wl = butterfly.querySelector('[data-part="butterfly-wing-l"]');
            const wr = butterfly.querySelector('[data-part="butterfly-wing-r"]');
            if (wl) wl.setAttribute("transform", `scale(${flapScale.toFixed(2)}, 1) rotate(-22 -2.4 -1.2)`);
            if (wr) wr.setAttribute("transform", `scale(${flapScale.toFixed(2)}, 1) rotate(22 2.4 -1.2)`);
          }

          // 식물 살랑임 (터치 시)
          const plants = targetEl.querySelector('[data-part="terrarium-plants"]');
          if (plants) {
            if (tapNorm > 0) {
              const rot = Math.sin(elapsedSec * 12) * 3.2 * tapNorm;
              plants.setAttribute("transform", `translate(0, -25) rotate(${rot.toFixed(1)}) translate(0, 25)`);
            } else if (plants.hasAttribute("transform")) {
              plants.removeAttribute("transform");
            }
          }

          // ④ 밤 모드 반딧불이 3마리 + 소등(OFF) 시 은은한 축광 파스텔 민트·아쿠아 아기 도마뱀 (어둠 위 오버레이 · 0.5x 캐시 미갱신)
          if (fireflyLayer && !this.roomLightsOn) {
            const tf = targetEl.getAttribute("transform") || "";
            const m = tf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
            if (m) {
              const tx = parseFloat(m[1]);
              const ty = parseFloat(m[2]);
              const fKey = this.getPropKey(targetEl, "glass_terrarium");
              activeFireflyKeys.add(fKey);
              let fg = fireflyLayer.querySelector(`[data-firefly-key="${fKey}"]`);
              if (!fg) {
                fg = document.createElementNS("http://www.w3.org/2000/svg", "g");
                fg.setAttribute("data-firefly-key", fKey);
                fg.innerHTML = `
                  <g data-part="glow-gecko2" style="display:none; pointer-events:none;">
                    ${getTerrariumGlowGeckoMarkup()}
                  </g>
                  <g data-part="glow-gecko1" style="display:none; pointer-events:none;">
                    ${getTerrariumGlowMainGeckoMarkup()}
                  </g>
                  <g data-part="ff-0"><circle r="4.2" fill="#E6FA8A" opacity="0.32" /><circle r="1.45" fill="#FFFFC4" /></g>
                  <g data-part="ff-1"><circle r="3.8" fill="#DDF77E" opacity="0.28" /><circle r="1.3" fill="#FFF8B8" /></g>
                  <g data-part="ff-2"><circle r="3.5" fill="#E6FA8A" opacity="0.26" /><circle r="1.2" fill="#FFFFC4" /></g>
                `;
                fireflyLayer.appendChild(fg);
              }
              const glowGecko = fg.querySelector('[data-part="glow-gecko2"]');
              if (glowGecko) {
                if (!isLit) {
                  glowGecko.style.display = "inline";
                  const glowBreath = 0.88 + 0.12 * Math.sin(elapsedSec * 1.8 + phase);
                  glowGecko.setAttribute("opacity", glowBreath.toFixed(2));
                  glowGecko.setAttribute(
                    "transform",
                    `translate(${(tx + g2x).toFixed(1)}, ${(ty + g2y).toFixed(1)}) rotate(${slope2Deg.toFixed(1)}) scale(${(dir2 * 0.78).toFixed(2)}, 0.78)`
                  );
                  const gEye = glowGecko.querySelector('[data-part="glow-gecko2-eye"]');
                  const gTongue = glowGecko.querySelector('[data-part="glow-gecko2-tongue"]');
                  if (gEye) {
                    gEye.setAttribute("ry", isBlink2 ? "0.2" : "1.12");
                    gEye.setAttribute("r", isBlink2 ? "0.24" : "1.12");
                  }
                  if (gTongue) {
                    gTongue.style.display = flick2 ? "inline" : "none";
                  }
                } else {
                  glowGecko.style.display = "none";
                }
              }
              const glowGecko1 = fg.querySelector('[data-part="glow-gecko1"]');
              if (glowGecko1) {
                if (!isLit) {
                  glowGecko1.style.display = "inline";
                  const glowBreath1 = 0.84 + 0.10 * Math.sin(elapsedSec * 1.55 + phase + 1.2);
                  glowGecko1.setAttribute("opacity", glowBreath1.toFixed(2));
                  glowGecko1.setAttribute(
                    "transform",
                    `translate(${(tx + g1x).toFixed(1)}, ${(ty + g1y).toFixed(1)}) rotate(${slope1Deg.toFixed(1)}) scale(${dir1}, 1)`
                  );
                  const g1Eye = glowGecko1.querySelector('[data-part="glow-gecko1-eye"]');
                  const g1Tongue = glowGecko1.querySelector('[data-part="glow-gecko1-tongue"]');
                  if (g1Eye) {
                    g1Eye.setAttribute("ry", isBlink1 ? "0.2" : "1.08");
                    g1Eye.setAttribute("r", isBlink1 ? "0.24" : "1.08");
                  }
                  if (g1Tongue) {
                    g1Tongue.style.display = flick1 ? "inline" : "none";
                  }
                } else {
                  glowGecko1.style.display = "none";
                }
              }
              const brightnessBoost = isLit ? 0.52 : 1.0;
              const specs = [
                { ox: -24, oy: -46, rx: 12, ry: 6, sp: 0.9, blink: 2.1, off: 0.0 },
                { ox: 2, oy: -41, rx: 14, ry: 7, sp: 0.72, blink: 1.7, off: 2.1 },
                { ox: 25, oy: -49, rx: 11, ry: 5.5, sp: 1.05, blink: 2.5, off: 4.3 }
              ];
              specs.forEach((sp, fi) => {
                const dot = fg.querySelector(`[data-part="ff-${fi}"]`);
                if (!dot) return;
                const fx = tx + sp.ox + Math.sin(elapsedSec * sp.sp + sp.off + phase) * sp.rx;
                const fy = ty + sp.oy + Math.cos(elapsedSec * sp.sp * 1.2 + sp.off + phase) * sp.ry - (tapNorm > 0 ? 2.5 * tapNorm : 0);
                const pulse = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(elapsedSec * sp.blink + sp.off + phase));
                dot.setAttribute("transform", `translate(${fx.toFixed(1)}, ${fy.toFixed(1)})`);
                dot.setAttribute("opacity", (pulse * brightnessBoost).toFixed(2));
              });

              // 테라리움보다 앞쪽(바닥 Y좌표가 더 아래)에 위치한 동물이 있을 때, 야광 도마뱀·반딧불이 오버레이가 동물 머리 위로 뚫고 나오지 않도록 동적 실루엣 마스크 적용
              const maskDefs = this.svg.querySelector("#terrarium-occluder-mask-defs");
              const petLayer = this.svg.querySelector("#living-pets-occluder-group");
              if (maskDefs && petLayer) {
                const frontPetIds = [];
                for (let ci = 0; ci < petLayer.children.length; ci += 1) {
                  const child = petLayer.children[ci];
                  if (!child || child === targetEl || child.style.display === "none") continue;
                  const cId = child.getAttribute("data-item-id");
                  if (!cId || !ALL_LIVING_PETS.has(cId)) continue;
                  const cTf = child.getAttribute("transform") || "";
                  const cm = cTf.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/);
                  if (!cm) continue;
                  const px = parseFloat(cm[1]);
                  const py = parseFloat(cm[2]) + (ITEM_BOTTOM_OFFSET[cId] || 0);
                  if (py > ty + 1 && py - ty < 92 && Math.abs(px - tx) < 96) {
                    if (!child.id) {
                      const instAttr = child.getAttribute("data-instance-id") || String(ci);
                      child.id = `extra-pet-occ-${instAttr.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
                    }
                    frontPetIds.push(child.id);
                  }
                }
                const safeMaskId = `terrarium-occ-mask-${fKey.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
                if (frontPetIds.length > 0) {
                  const petKeyStr = frontPetIds.join(",");
                  let maskEl = maskDefs.querySelector(`#${safeMaskId}`);
                  if (!maskEl) {
                    maskEl = document.createElementNS("http://www.w3.org/2000/svg", "mask");
                    maskEl.setAttribute("id", safeMaskId);
                    maskEl.setAttribute("maskUnits", "userSpaceOnUse");
                    maskEl.setAttribute("x", "-100");
                    maskEl.setAttribute("y", "-120");
                    maskEl.setAttribute("width", "580");
                    maskEl.setAttribute("height", "720");
                    maskDefs.appendChild(maskEl);
                  }
                  if (maskEl.dataset.petKey !== petKeyStr) {
                    maskEl.dataset.petKey = petKeyStr;
                    const usesHtml = frontPetIds
                      .map(
                        (pid) =>
                          `<use href="#${pid}" xlink:href="#${pid}" filter="url(#terrarium-pet-blackout-filter)" />`
                      )
                      .join("");
                    maskEl.innerHTML = `<rect x="-100" y="-120" width="580" height="720" fill="#FFFFFF" />${usesHtml}`;
                  }
                  fg.setAttribute("mask", `url(#${safeMaskId})`);
                } else if (fg.hasAttribute("mask")) {
                  fg.removeAttribute("mask");
                }
              }
            }
          }
        });
      }
      if (fireflyLayer) {
        fireflyLayer.querySelectorAll("[data-firefly-key]").forEach((node) => {
          if (!activeFireflyKeys.has(node.getAttribute("data-firefly-key"))) {
            node.remove();
          }
        });
      }

      // 키 큰 올리브 나무 인스턴스별 독립 산들바람 감쇠 진동 (Math.sin, 0.5x 캐시 재계산 없음)
      if (this.oliveSwayMap && this.oliveSwayMap.size > 0) {
        this.oliveSwayMap.forEach((timer, targetEl) => {
          if (!targetEl || !targetEl.isConnected) {
            this.oliveSwayMap.delete(targetEl);
            return;
          }
          const next = Math.max(0, timer - dt);
          const norm = next / 1.65;
          const canopy = targetEl.querySelector('[data-part="olive-canopy"]');
          if (canopy) {
            const swayRot = next > 0 ? Math.sin(elapsedSec * 10.5) * 6.5 * norm * norm : 0;
            canopy.setAttribute("transform", next > 0 ? `translate(0, -64) rotate(${swayRot.toFixed(2)}) translate(0, 64)` : "");
          }
          if (next <= 0) {
            this.oliveSwayMap.delete(targetEl);
          } else {
            this.oliveSwayMap.set(targetEl, next);
          }
        });
      }

      // 빈티지 아날로그 벽시계 & 감성 미니 달력 로컬 시간/날짜 1초 주기 경량 동기화 (0.5x 캐시 미갱신)
      const secTick = Math.floor(elapsedSec);
      if (secTick !== this._lastClockSyncSec) {
        this._lastClockSyncSec = secTick;
        const now = new Date();
        if (this.placedItems.has("wall_clock")) {
          const hourDeg = (((now.getHours() % 12) + now.getMinutes() / 60) * 30).toFixed(1);
          const minDeg = ((now.getMinutes() + now.getSeconds() / 60) * 6).toFixed(1);
          this.svg.querySelectorAll('[data-part="clock-hour-hand"]').forEach((h) => {
            h.setAttribute("transform", `rotate(${hourDeg})`);
          });
          this.svg.querySelectorAll('[data-part="clock-minute-hand"]').forEach((m) => {
            m.setAttribute("transform", `rotate(${minDeg})`);
          });
        }
        const curDay = now.getDate();
        if (curDay !== this._lastCalendarDay) {
          this._lastCalendarDay = curDay;
          this.svg.querySelectorAll('[data-part="calendar-day-text"]').forEach((t) => {
            t.textContent = String(curDay);
          });
        }
      }

      // 2. 동물 9종(1번 원본) 상태 머신 및 고유 모션 업데이트
      this.updateCompanionPets(dt, elapsedSec);

      // 2-1. 중복 배치된 복제 동물(#2/#3 전 종 + 복제 어항 포함) instanceId별 통합 세부 행동·모션 업데이트
      this.updateExtraPets(dt, elapsedSec);

      // 2-2. 바닥 장난감(테니스공·실타래) 굴리기 물리 & 지상 동물 추격 놀이 상호작용
      this.updateToyPlayInteractions(dt);

      // 3. 기본 강아지(1번 원본) 5단계 상태 머신 업데이트
      if (this.placedItems.has("living_room_dog")) {
        const dogGroup = this.svg.querySelector("#dog-character");
        const isPrimaryDogDragging =
          Boolean(this.dragState) &&
          !this.dragState.isExtraInstance &&
          this.dragState.itemId === "living_room_dog";
        this.updateDogInstance(dogGroup, this.dog, dt, elapsedSec, isPrimaryDogDragging);
      }
    }

    /**
     * 크로키 강아지(living_room_dog) 단일 인스턴스(1번·2번·3번 공통) 5단계 행동·파츠 모션 업데이트
     */
    updateDogInstance(dogGroup, d, dt, elapsedSec, isDragging) {
      if (!dogGroup || !d || isDragging) return;

      const dogVisual = dogGroup.querySelector('[data-part="dog-visual"]');
      const poseActive = dogGroup.querySelector('[data-part="dog-pose-active"]');
      const bodyAnimWrap = dogGroup.querySelector('[data-part="dog-body-anim-wrap"]');
      const poseSleep = dogGroup.querySelector('[data-part="dog-pose-sleep"]');
      const sleepZzz = dogGroup.querySelector('[data-part="dog-sleep-zzz"]');
      const dogHead = dogGroup.querySelector('[data-part="dog-head"]');
      const dogEye = dogGroup.querySelector('[data-part="dog-eye"]');
      const tailEl = dogGroup.querySelector('[data-part="dog-tail"]');
      const seed = d.animSeed || 0;

      if (d.userHoldTimer > 0) {
        d.userHoldTimer = Math.max(0, d.userHoldTimer - dt);
      }

      // 빈 벽 허공에 강아지를 드래그해 놓았을 때 바닥/방석으로 부드럽게 안착
      if (d.settleActive) {
        d.settleProgress = Math.min(1, (d.settleProgress || 0) + dt / 0.32);
        const ease = 1 - Math.pow(1 - d.settleProgress, 3);
        d.x = d.settleStartX + (d.settleTargetX - d.settleStartX) * ease;
        d.baseY = d.settleStartY + (d.settleTargetY - d.settleStartY) * ease;
        if (d.settleProgress >= 1) {
          d.x = d.settleTargetX;
          d.baseY = d.settleTargetY;
          d.targetX = d.settleTargetX;
          d.targetY = d.settleTargetY;
          d.settleActive = false;
        }
      } else if (!this.isOnValidRestingSurface(d.x, d.baseY, "living_room_dog")) {
        const landPos = this.resolveValidLandingPosition(d.x, d.baseY, "living_room_dog");
        d.settleActive = true;
        d.settleStartX = d.x;
        d.settleStartY = d.baseY;
        d.settleTargetX = landPos.x;
        d.settleTargetY = landPos.y;
        d.settleProgress = 0;
      }

      if (d.reactTimer > 0) {
        d.reactTimer = Math.max(0, d.reactTimer - dt);
        if (d.reactTimer <= 0 && d.state === "react") {
          d.state = "idle";
          d.stateTimer = 2.5;
        }
      }

      if (this.focusMode === "running") {
        const dx = d.targetX - d.x;
        const dy = d.targetY - d.baseY;
        const dist = Math.hypot(dx, dy);
        if (d.userHoldTimer <= 0 && dist > 3) {
          d.moveDir = dx >= 0 ? 1 : -1;
          d.x += (dx / dist) * 46 * dt;
          d.baseY += (dy / dist) * 46 * dt;
          d.walkCycle += dt * 9;
          this.setDogLegs(Math.sin(d.walkCycle) * 4.5, dogGroup);
          if (poseActive) poseActive.style.display = "block";
          if (poseSleep) poseSleep.style.display = "none";
          if (sleepZzz) sleepZzz.style.display = "none";
        } else {
          d.state = "rest";
          if (poseActive) poseActive.style.display = "none";
          if (poseSleep) poseSleep.style.display = "block";
          if (sleepZzz) sleepZzz.style.display = this.isEntitySleepingInTent(d) ? "none" : "block";
        }
      } else {
        if (d.state === "rest") {
          if (poseActive) poseActive.style.display = "none";
          if (poseSleep) poseSleep.style.display = "block";
          if (sleepZzz) sleepZzz.style.display = this.isEntitySleepingInTent(d) ? "none" : "block";
          if (d.userHoldTimer <= 0) {
            d.stateTimer -= dt;
            if (d.stateTimer <= 0) this.pickNextDogState(d);
          }
        } else {
          if (poseActive) poseActive.style.display = "block";
          if (poseSleep) poseSleep.style.display = "none";
          if (sleepZzz) sleepZzz.style.display = "none";

          if (d.state === "walk") {
            if (bodyAnimWrap) bodyAnimWrap.setAttribute("transform", "translate(0, 0)");
            if (dogHead) dogHead.setAttribute("transform", "translate(18, -14)");

            const dx = d.targetX - d.x;
            const dy = d.targetY - d.baseY;
            const dist = Math.hypot(dx, dy);

            if (dist <= 3) {
              d.x = d.targetX;
              d.baseY = d.targetY;
              if (this.advanceEntityPath(d, true)) {
                // 다음 경로(사다리 등반 또는 창틀/바닥 이동)로 자연스럽게 이어짐
              } else if (d.nextActionAfterWalk === "drink_water") {
                d.nextActionAfterWalk = null;
                const bowl = this.getActiveWaterBowls().find((b) => b.key === d.activeBowlKey);
                if (bowl) {
                  d.moveDir = bowl.x >= d.x ? 1 : -1;
                  d.state = "drink";
                  d.drinkPhase = 0;
                  d.stateTimer = 4.0 + Math.random() * 2.0; // 4~6초 할짝할짝 물 마시기
                } else {
                  this.releaseBowl(d);
                  d.state = "idle";
                  d.stateTimer = 2.0;
                }
                this.setDogLegs(0, dogGroup);
              } else if (d.nextActionAfterWalk === "rest_in_tent") {
                d.nextActionAfterWalk = null;
                d.finalActionAfterPath = null;
                if (d.activeTentKey && this.tentOccupants.get(d.activeTentKey) === d) {
                  d.tentInsidePhase = "inside";
                  d.state = "rest";
                  d.stateTimer = 10.0 + Math.random() * 8.0; // 티피 텐트 안에서 10~18초 포근히 빼꼼 휴식
                } else {
                  this.releaseTent(d);
                  d.state = "idle";
                  d.stateTimer = 2.0 + Math.random() * 1.5;
                }
                this.setDogLegs(0, dogGroup);
              } else if (d.nextActionAfterWalk === "exit_tent_done") {
                d.nextActionAfterWalk = null;
                d.finalActionAfterPath = null;
                this.releaseTent(d);
                const stroll = this.clampPositionForItem(
                  d.x + (Math.random() < 0.5 ? -1 : 1) * (26 + Math.random() * 24),
                  d.baseY + 4 + Math.random() * 14,
                  "living_room_dog"
                );
                d.targetX = stroll.x;
                d.targetY = stroll.y;
                d.moveDir = stroll.x >= d.x ? 1 : -1;
                d.state = "walk";
              } else if (d.nextActionAfterWalk === "rest_on_cot") {
                d.nextActionAfterWalk = null;
                d.state = "rest";
                d.stateTimer = 8.5 + Math.random() * 5.5; // 포근한 펫 코트 위에서 1마리 전용 꿀잠
                this.setDogLegs(0, dogGroup);
              } else if (d.nextActionAfterWalk === "rest_on_cushion") {
                d.nextActionAfterWalk = null;
                d.state = "rest";
                d.stateTimer = 5.5 + Math.random() * 3.5; // 베이지 방석 위에서 포근하게 낮잠
                this.setDogLegs(0, dogGroup);
              } else if (d.nextActionAfterWalk === "sniff_mat") {
                d.nextActionAfterWalk = null;
                const matEl = d.targetMatEl;
                d.targetMatEl = null;
                if (matEl && matEl.isConnected && matEl.style.display !== "none") {
                  if (!this.carrotMatTapMap) this.carrotMatTapMap = new Map();
                  this.carrotMatTapMap.set(matEl, 0.95);
                  d.activePlayPropEl = matEl;
                  d.activePlayPropType = "carrot_mat";
                  d.playPulseTimer = 0.8 + Math.random() * 0.4;
                  d.state = "play";
                  d.playSubMode = "patter";
                  d.stateTimer = 4.2 + Math.random() * 2.2;
                } else {
                  d.activePlayPropEl = null;
                  d.activePlayPropType = null;
                  d.state = "idle";
                  d.stateTimer = 2.0;
                  this.setDogLegs(0, dogGroup);
                }
              } else if (d.nextActionAfterWalk === "watch_terrarium") {
                d.nextActionAfterWalk = null;
                d.state = "idle";
                d.stateTimer = 4.2 + Math.random() * 2.4; // 유리 수조 앞 바닥에서 꼬리 살랑이며 도마뱀과 나비 구경
                this.setDogLegs(0, dogGroup);
              } else if (d.nextActionAfterWalk === "play") {
                d.nextActionAfterWalk = null;
                d.state = "play";
                d.playSubMode = "patter";
                d.stateTimer = 2.6 + Math.random() * 1.8; // 장난감 옆에서 앞발 꼼지락 신나게 놀기
              } else {
                d.nextActionAfterWalk = null;
                d.state = "idle";
                d.stateTimer = 2.8 + Math.random() * 2.5;
                this.setDogLegs(0, dogGroup);
              }
            } else {
              if (Math.abs(dx) > 0.8) {
                d.moveDir = dx >= 0 ? 1 : -1;
              }
              const speed = 48;
              d.x += (dx / dist) * speed * dt;
              d.baseY += (dy / dist) * speed * dt;
              d.walkCycle += dt * 10;
              this.setDogLegs(Math.sin(d.walkCycle) * 4.8, dogGroup);
            }
          } else if (d.state === "drink") {
            d.drinkPhase = (d.drinkPhase || 0) + dt * 9.5;
            this.setDogLegs(0, dogGroup);
            if (d.userHoldTimer <= 0) {
              d.stateTimer -= dt;
              if (d.stateTimer <= 0) {
                this.pickNextDogState(d);
              }
            }
          } else if (d.state === "climb_ladder") {
            // 강아지가 원래 모습 그대로 사다리 칸을 영차영차 리듬감 있게 오르내림
            if (bodyAnimWrap) bodyAnimWrap.setAttribute("transform", "translate(0, 0)");
            if (dogHead) dogHead.setAttribute("transform", "translate(18, -14)");
            const dy = d.targetY - d.baseY;
            const dist = Math.abs(dy);
            const climbSpeed = 28;
            if (dist <= 2.4) {
              d.x = LADDER_X;
              d.baseY = d.targetY;
              this.releaseLadder(d);
              if (!this.advanceEntityPath(d, true)) {
                d.state = "idle";
                d.stateTimer = 2.6 + Math.random() * 2.4;
                this.setDogLegs(0, dogGroup);
              }
            } else {
              d.climbPhase = (d.climbPhase || 0) + dt * 7.8;
              const stepPulse = 0.72 + 0.56 * Math.abs(Math.sin(d.climbPhase));
              d.x = LADDER_X;
              d.baseY += Math.sign(dy) * climbSpeed * stepPulse * dt;
              d.walkCycle += dt * 8.5;
              this.setDogLegs(Math.sin(d.walkCycle) * 3.6, dogGroup);
            }
          } else if (d.state === "play" || d.state === "react") {
            if (d.playSubMode === "patter" && d.state !== "react") {
              // 바닥에 배 깔고 엎드려 앞발 꼼지락 장난치기
              if (bodyAnimWrap) bodyAnimWrap.setAttribute("transform", "translate(0, 5)");
              const patterDeg = Math.sin(elapsedSec * 22 + seed) * 14;
              dogGroup.querySelector('[data-part="dog-leg-bl"]')?.setAttribute("transform", "rotate(34 -12 5)");
              dogGroup.querySelector('[data-part="dog-leg-br"]')?.setAttribute("transform", "rotate(26 -6 5)");
              dogGroup.querySelector('[data-part="dog-leg-fl"]')?.setAttribute("transform", `rotate(${(-42 + patterDeg).toFixed(1)} 10 5)`);
              dogGroup.querySelector('[data-part="dog-leg-fr"]')?.setAttribute("transform", `rotate(${(-46 - patterDeg).toFixed(1)} 15 5)`);
              if (dogHead) {
                const dip = Math.sin(elapsedSec * 8 + seed) * 2;
                dogHead.setAttribute("transform", `translate(19, ${(-12 + dip).toFixed(1)})`);
              }
            } else {
              // 기지개 켜기 (Play Bow)
              const bowAngle = -8 + Math.sin(elapsedSec * 5 + seed) * 2.5;
              if (bodyAnimWrap) {
                bodyAnimWrap.setAttribute("transform", `translate(0, 2) rotate(${bowAngle.toFixed(1)})`);
              }
              dogGroup.querySelector('[data-part="dog-leg-bl"]')?.setAttribute("transform", "rotate(4 -12 5)");
              dogGroup.querySelector('[data-part="dog-leg-br"]')?.setAttribute("transform", "rotate(2 -6 5)");
              dogGroup.querySelector('[data-part="dog-leg-fl"]')?.setAttribute("transform", "rotate(-26 10 5)");
              dogGroup.querySelector('[data-part="dog-leg-fr"]')?.setAttribute("transform", "rotate(-30 15 5)");
            }

            if (d.state === "play" && d.userHoldTimer <= 0) {
              if (d.activePlayPropEl) {
                if (!d.activePlayPropEl.isConnected || d.activePlayPropEl.style.display === "none") {
                  d.activePlayPropEl = null;
                  d.activePlayPropType = null;
                } else {
                  d.playPulseTimer = (d.playPulseTimer || 0) - dt;
                  if (d.playPulseTimer <= 0) {
                    if (d.activePlayPropType === "carrot_mat") {
                      if (!this.carrotMatTapMap) this.carrotMatTapMap = new Map();
                      this.carrotMatTapMap.set(d.activePlayPropEl, 0.95);
                    }
                    d.playPulseTimer = 0.8 + Math.random() * 0.4;
                  }
                }
              }
              d.stateTimer -= dt;
              if (d.stateTimer <= 0) {
                d.activePlayPropEl = null;
                d.activePlayPropType = null;
                this.resetDogPoseNeutral(dogGroup);
                this.pickNextDogState(d);
              }
            }
          } else {
            // 'idle': 숨쉬기 + 눈 깜빡임 + 꼬리 살랑이기
            this.resetDogPoseNeutral(dogGroup);
            if (d.userHoldTimer <= 0) {
              d.stateTimer -= dt;
              if (d.stateTimer <= 0) {
                this.pickNextDogState(d);
              }
            }
          }
        }
      }

      // 강아지 눈 깜빡임 및 터치(react) 시 기분 좋은 눈웃음 + 귀 쫑긋
      const dogEyeWrap = dogGroup.querySelector('[data-part="dog-eye-wrap"]');
      const dogEyeHappy = dogGroup.querySelector('[data-part="dog-eye-happy"]');
      const dogEar = dogGroup.querySelector('[data-part="dog-ear"]');
      if (d.state === "react") {
        if (dogEyeWrap) dogEyeWrap.style.display = "none";
        if (dogEyeHappy) dogEyeHappy.style.display = "block";
      } else {
        if (dogEyeWrap) dogEyeWrap.style.display = "block";
        if (dogEyeHappy) dogEyeHappy.style.display = "none";
        if (dogEye) {
          const blink = Math.sin(elapsedSec * 2.1 + seed) > 0.96;
          dogEye.setAttribute("ry", blink ? "0.35" : "1.65");
        }
      }
      if (dogEar) {
        const earPerk =
          d.state === "react"
            ? -14 + Math.sin(elapsedSec * 16) * 5
            : d.state === "play"
              ? -8 + Math.sin(elapsedSec * 9) * 4
              : Math.sin(elapsedSec * 2.2 + seed) * 2.5;
        dogEar.setAttribute("transform", `rotate(${earPerk.toFixed(1)} -4 -9)`);
      }

      // 강아지 꼬리 살랑임 (도톰한 크로키 꼬리 자연 회전, 개체별 시드 분산)
      if (tailEl) {
        const wagFreq = d.state === "play" || d.state === "react" ? 16 : 6.8;
        const wagAmp = d.state === "play" || d.state === "react" ? 14 : 8.5;
        const wagDeg = Math.sin(elapsedSec * wagFreq + seed) * wagAmp;
        tailEl.setAttribute("transform", `rotate(${wagDeg.toFixed(1)} -18.5 -6)`);
      }

      if (sleepZzz) {
        const zFloat = Math.sin(elapsedSec * 2.5 + seed) * 3;
        sleepZzz.setAttribute("transform", `translate(0, ${zFloat.toFixed(1)})`);
      }

      // 강아지 방향 전환(Flip) 및 미세 호흡 적용
      const dogScaleX = this.getScaleXForDir("living_room_dog", d.moveDir);
      const dogBreathSy = 1 + Math.sin(elapsedSec * 3.2 + seed) * 0.022;
      if (dogVisual) {
        dogVisual.setAttribute("transform", `scale(${dogScaleX}, ${dogBreathSy.toFixed(3)})`);
      }

      // 사다리 타기 & 물 마시기 & 티피 텐트 내부 마스킹 모션 적용
      if (d.state === "climb_ladder") {
        this.syncAnimalDrinkPose(dogGroup, "living_room_dog", false);
        this.syncAnimalTentInsideVisual(dogGroup, "living_room_dog", d);
        this.syncAnimalClimbPose(dogGroup, "living_room_dog", true, d.climbPhase || 0, (d.targetY || 0) < d.baseY);
      } else {
        this.syncAnimalClimbPose(dogGroup, "living_room_dog", false);
        this.syncAnimalDrinkPose(dogGroup, "living_room_dog", d.state === "drink", d.drinkPhase || 0, d.moveDir);
        this.syncAnimalTentInsideVisual(dogGroup, "living_room_dog", d);
      }

      d.y = d.baseY;
      if (dogGroup) {
        dogGroup.setAttribute(
          "transform",
          `translate(${d.x.toFixed(1)}, ${d.y.toFixed(1)})`
        );
      }
    }

    resetDogPoseNeutral(rootEl = null) {
      const root = rootEl || this.svg?.querySelector("#dog-character");
      if (!root) return;
      const bodyAnimWrap = root.querySelector('[data-part="dog-body-anim-wrap"]');
      const dogHead = root.querySelector('[data-part="dog-head"]');
      if (bodyAnimWrap) bodyAnimWrap.setAttribute("transform", "translate(0, 0)");
      if (dogHead) dogHead.setAttribute("transform", "translate(18, -14)");
      this.setDogLegs(0, root);
    }

    setDogLegs(swing, rootEl = null) {
      const root = rootEl || this.svg?.querySelector("#dog-character");
      if (!root) return;
      const bl = root.querySelector('[data-part="dog-leg-bl"]');
      const br = root.querySelector('[data-part="dog-leg-br"]');
      const fl = root.querySelector('[data-part="dog-leg-fl"]');
      const fr = root.querySelector('[data-part="dog-leg-fr"]');
      if (!bl || !br || !fl || !fr) return;

      const deg = (Number(swing) || 0) * 3.8;
      bl.setAttribute("transform", `rotate(${(-deg).toFixed(1)} -12 5)`);
      br.setAttribute("transform", `rotate(${deg.toFixed(1)} -6 5)`);
      fl.setAttribute("transform", `rotate(${deg.toFixed(1)} 10 5)`);
      fr.setAttribute("transform", `rotate(${(-deg).toFixed(1)} 15 5)`);
    }
  }

  function VerticalGapFallback(gap) {
    return typeof gap === "number" ? gap : 14;
  }

  function clampPreviewItemPosition(itemId, rawX, rawY) {
    const bbox = ITEM_LOCAL_BBOX[itemId] || {
      top: 22,
      bottom: 22,
      left: 22,
      right: 22
    };
    const frameMinX = 16;
    const frameMaxX = VIEWBOX_W - 16;
    const frameMinY = VIEWBOX_MIN_Y + 14;
    const frameMaxY = VIEWBOX_MIN_Y + VIEWBOX_H - 18;

    const minX = frameMinX + bbox.left;
    const maxX = Math.max(minX, frameMaxX - bbox.right);
    const minY = frameMinY + bbox.top;
    const maxY = Math.max(minY, frameMaxY - bbox.bottom);

    return {
      x: Math.max(minX, Math.min(maxX, Number(rawX) || 190)),
      y: Math.max(minY, Math.min(maxY, Number(rawY) || 290))
    };
  }

  function resolvePreviewLandingPosition(itemId, rawX, rawY, placedSet) {
    const clamped = clampPreviewItemPosition(itemId, rawX, rawY);
    if (!ALL_LIVING_PETS.has(itemId)) return clamped;

    const bottomOffset = ITEM_BOTTOM_OFFSET[itemId] || 0;
    const minFloorY = FLOOR_MIN_Y - bottomOffset;
    const maxFloorY = 432 - bottomOffset;

    const getStoredPreviewPos = (pid, defX, defY) => {
      const p = appStorage ? appStorage.getItemPosition(pid) : { x: defX, y: defY };
      return clampPreviewItemPosition(pid, p.x, p.y);
    };

    if (FLOOR_ONLY_PETS.has(itemId)) {
      if (placedSet.has("beige_cushion")) {
        const cp = getStoredPreviewPos("beige_cushion", 190, 355);
        const cy = cp.y - 2;
        const cx = Math.max(cp.x - 22, Math.min(cp.x + 22, clamped.x));
        if (cp.y >= 168 && Math.hypot(clamped.x - cx, clamped.y - cy) <= 36) {
          return { x: cx, y: cy };
        }
      }
      return clampPreviewItemPosition(
        itemId,
        clamped.x,
        Math.max(minFloorY, Math.min(maxFloorY, clamped.y))
      );
    }

    if (GROUND_LADDER_PETS.has(itemId)) {
      const candidates = [];
      const sillBar = WINDOW_HORIZONTAL_BARS.find((b) => b.y === WINDOW_SILL_Y);
      if (sillBar) {
        candidates.push({
          x: Math.max(sillBar.walkMinX, Math.min(sillBar.walkMaxX, clamped.x)),
          y: WINDOW_SILL_Y - bottomOffset
        });
      }
      if (placedSet.has("beige_cushion")) {
        const cp = getStoredPreviewPos("beige_cushion", 190, 355);
        const cy = itemId === "living_room_dog" ? cp.y - 10 : cp.y - 2;
        const cx = Math.max(cp.x - 22, Math.min(cp.x + 22, clamped.x));
        if (cp.y >= 168 && Math.hypot(clamped.x - cx, clamped.y - cy) <= 36) {
          candidates.push({ x: cx, y: cy });
        }
      }
      candidates.push({
        x: clamped.x,
        y: Math.max(minFloorY, Math.min(maxFloorY, clamped.y))
      });
      let best = candidates[0];
      let bestDist = Infinity;
      for (const c of candidates) {
        const d = Math.hypot(c.x - clamped.x, c.y - clamped.y);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      return clampPreviewItemPosition(itemId, best.x, best.y);
    }

    if (FLYER_PETS.has(itemId)) {
      const perches = [];
      if (placedSet.has("wall_wood_branch")) {
        const bp = getStoredPreviewPos("wall_wood_branch", 306, 88);
        perches.push({
          x: Math.max(bp.x - 14, Math.min(bp.x + 8, clamped.x)),
          y: bp.y - 5.5,
          exactY: true
        });
      }
      if (placedSet.has("wooden_bird_perch")) {
        const pp = getStoredPreviewPos("wooden_bird_perch", 285, 274);
        perches.push({
          x: Math.max(pp.x - 14, Math.min(pp.x + 8, clamped.x)),
          y: pp.y - 53.5,
          exactY: true
        });
      }
      for (const bar of WINDOW_HORIZONTAL_BARS) {
        perches.push({
          x: Math.max(bar.walkMinX, Math.min(bar.walkMaxX, clamped.x)),
          y: bar.y - bottomOffset,
          exactY: false
        });
      }
      let best = perches[0];
      let bestDist = Infinity;
      for (const p of perches) {
        const d = Math.hypot(p.x - clamped.x, p.y - clamped.y);
        if (d < bestDist) {
          bestDist = d;
          best = p;
        }
      }
      const safeX = clampPreviewItemPosition(itemId, best.x, best.y).x;
      return {
        x: safeX,
        y: best.exactY ? best.y : clampPreviewItemPosition(itemId, safeX, best.y).y
      };
    }

    // CLIMBER_PETS (고양이 2종, 햄스터)
    const candidates = [];
    for (const bar of WINDOW_HORIZONTAL_BARS) {
      candidates.push({
        x: Math.max(bar.walkMinX, Math.min(bar.walkMaxX, clamped.x)),
        y: bar.y - bottomOffset
      });
    }
    if ((itemId === "window_cat" || itemId === "tuxedo_cat") && placedSet.has("mini_cat_tower")) {
      const tp = getStoredPreviewPos("mini_cat_tower", 64, 318);
      candidates.push({ x: tp.x - 12, y: tp.y - 94 });
      candidates.push({ x: tp.x + 17, y: tp.y - 60 });
      candidates.push({ x: tp.x - 17, y: tp.y - 28 });
    }
    if (itemId === "hamster_friend" && placedSet.has("hamster_wheel")) {
      const wp = getStoredPreviewPos("hamster_wheel", 118, WINDOW_SILL_Y);
      if (Math.hypot(clamped.x - wp.x, clamped.y - (wp.y - 13)) <= 32) {
        candidates.push({ x: wp.x, y: wp.y - 13 });
      }
    }
    if (placedSet.has("beige_cushion")) {
      const cp = getStoredPreviewPos("beige_cushion", 190, 355);
      if (cp.y >= 168) {
        candidates.push({
          x: Math.max(cp.x - 22, Math.min(cp.x + 22, clamped.x)),
          y: cp.y - 2
        });
      }
    }
    candidates.push({
      x: clamped.x,
      y: Math.max(minFloorY, Math.min(maxFloorY, clamped.y))
    });

    let best = candidates[0];
    let bestDist = Infinity;
    for (const c of candidates) {
      const d = Math.hypot(c.x - clamped.x, c.y - clamped.y);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return clampPreviewItemPosition(itemId, best.x, best.y);
  }

  function buildSharedLivingRoomMarkup(placedItemIds = [], idPrefix = "", options = null) {
    const set = new Set(placedItemIds);

    const branchPreviewPos = set.has("wall_wood_branch")
      ? clampPreviewItemPosition(
          "wall_wood_branch",
          appStorage ? appStorage.getItemPosition("wall_wood_branch").x : 306,
          appStorage ? appStorage.getItemPosition("wall_wood_branch").y : 88
        )
      : null;
    const perchPreviewPos = set.has("wooden_bird_perch")
      ? clampPreviewItemPosition(
          "wooden_bird_perch",
          appStorage ? appStorage.getItemPosition("wooden_bird_perch").x : 285,
          appStorage ? appStorage.getItemPosition("wooden_bird_perch").y : 274
        )
      : null;

    const FLOOR_MAT_IDS = new Set(["beige_cushion", "wooden_tea_table"]);
    const shopLampsBackChunks = [];
    const floorMatChunks = [];
    const furnitureChunks = [];
    const depthSortedEntries = [];
    let depthOrderSeq = 0;

    const TENT_FRONT_CURTAIN_MARKUP = `
      <path d="M0 -54 L-34 0 L-16 0 Q-12 -18 0 -32 Q12 -18 16 0 L34 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round" />
      <line x1="-30.5" y1="-5" x2="-17.5" y2="-5" stroke="#D5C5AE" stroke-width="1.35" stroke-linecap="round" />
      <line x1="17.5" y1="-5" x2="30.5" y2="-5" stroke="#D5C5AE" stroke-width="1.35" stroke-linecap="round" />
      <path d="M-16 0 Q-12 -18 0 -32 Q12 -18 16 0" fill="none" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
      <line x1="-16.5" y1="-12.5" x2="-12" y2="-13.5" stroke="#C9B394" stroke-width="1.4" stroke-linecap="round" />
      <line x1="16.5" y1="-12.5" x2="12" y2="-13.5" stroke="#C9B394" stroke-width="1.4" stroke-linecap="round" />
      <path d="M-12.5 -37 Q0 -33.5 12.5 -37" fill="none" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
      <polygon points="-9.5,-36.2 -5.2,-35.3 -7.6,-31.4" fill="#E8D5B8" stroke="#1F1E1D" stroke-width="1.05" stroke-linejoin="round" />
      <polygon points="-2.2,-35 2.2,-35 0,-30.8" fill="#F3CFC0" stroke="#1F1E1D" stroke-width="1.05" stroke-linejoin="round" />
      <polygon points="5.2,-35.3 9.5,-36.2 7.6,-31.4" fill="#D2DFC2" stroke="#1F1E1D" stroke-width="1.05" stroke-linejoin="round" />
    `;

      const TUNNEL_FRONT_MARKUP = getTunnelFrontSVGMarkup();

      const pushItemToPreviewLayer = (id, pos, markup, flipAttr = "") => {
        const chunk = `<g transform="translate(${pos.x}, ${pos.y})${flipAttr}">${markup}</g>`;
        if (SHOP_LAMP_BACK_IDS.has(id)) {
          shopLampsBackChunks.push(chunk);
        } else if (FLOOR_MAT_IDS.has(id)) {
          floorMatChunks.push(chunk);
        } else if (id === "cozy_tent_house") {
          depthSortedEntries.push({ chunk, sortY: pos.y, sub: 0, origIdx: depthOrderSeq++ });
          depthSortedEntries.push({
            chunk: `<g transform="translate(${pos.x}, ${pos.y})">${TENT_FRONT_CURTAIN_MARKUP}</g>`,
            sortY: pos.y,
            sub: 2,
            origIdx: depthOrderSeq++
          });
        } else if (id === "fabric_pet_tunnel") {
          depthSortedEntries.push({ chunk, sortY: pos.y, sub: 0, origIdx: depthOrderSeq++ });
          depthSortedEntries.push({
            chunk: `<g transform="translate(${pos.x}, ${pos.y})">${TUNNEL_FRONT_MARKUP}</g>`,
            sortY: pos.y,
            sub: 2,
            origIdx: depthOrderSeq++
          });
        } else if (ALL_LIVING_PETS.has(id) || FLOOR_YSORT_LAMP_IDS.has(id)) {
          const bottomY = pos.y + (ITEM_BOTTOM_OFFSET[id] || 0);
          depthSortedEntries.push({ chunk, sortY: bottomY, sub: 3, origIdx: depthOrderSeq++ });
        } else {
          furnitureChunks.push(chunk);
        }
      };

    ALL_PROP_IDS.forEach((id) => {
      if (!set.has(id)) return;
      const rawPos = appStorage ? appStorage.getItemPosition(id) : { x: 190, y: 290 };
      let pos = clampPreviewItemPosition(id, rawPos.x, rawPos.y);

      // 미니 프리뷰 & 폴라로이드에서도 왕관앵무가 나뭇가지/횃대 윗면 선에 발끝이 딱 맞닿아 앉도록 정렬
      if (id === "cockatiel_bird") {
        if (
          branchPreviewPos &&
          (Math.hypot(rawPos.x - branchPreviewPos.x, rawPos.y - branchPreviewPos.y) <= 65 ||
            (Math.abs(rawPos.x - 158) <= 2 && Math.abs(rawPos.y - 122) <= 2))
        ) {
          const clampedX = clampPreviewItemPosition(
            "cockatiel_bird",
            branchPreviewPos.x - 3,
            branchPreviewPos.y
          ).x;
          pos = { x: clampedX, y: branchPreviewPos.y - 5.5 };
        } else if (
          perchPreviewPos &&
          Math.hypot(rawPos.x - perchPreviewPos.x, rawPos.y - (perchPreviewPos.y - 52)) <= 45
        ) {
          const clampedX = clampPreviewItemPosition(
            "cockatiel_bird",
            perchPreviewPos.x - 3,
            perchPreviewPos.y
          ).x;
          pos = { x: clampedX, y: perchPreviewPos.y - 53.5 };
        } else {
          pos = resolvePreviewLandingPosition(id, pos.x, pos.y, set);
        }
      } else if (ALL_LIVING_PETS.has(id)) {
        pos = resolvePreviewLandingPosition(id, pos.x, pos.y, set);
      }

      const primaryInstId =
        appStorage && typeof appStorage.getPrimaryInstanceId === "function"
          ? appStorage.getPrimaryInstanceId(id)
          : null;
      const isLit = appStorage ? appStorage.getLampLit(id, primaryInstId) : true;
      let markup = getItemLocalSVGMarkup(id, false, isLit);
      if (idPrefix) {
        markup = markup
          .replace(/url\(#lampNaturalGlowGrad\)/g, `url(#${idPrefix}lampNaturalGlowGrad)`)
          .replace(/url\(#lampCoreGlowGrad\)/g, `url(#${idPrefix}lampCoreGlowGrad)`);
      }
      const flipAttr = id === "wall_wood_branch" && pos.x < VIEWBOX_W / 2 ? " scale(-1, 1)" : "";
      pushItemToPreviewLayer(id, pos, markup, flipAttr);
    });

    const rawDogPos = appStorage
      ? appStorage.getItemPosition("living_room_dog")
      : { x: 196, y: 296 };
    const dogPos = resolvePreviewLandingPosition("living_room_dog", rawDogPos.x, rawDogPos.y, set);
    const staticDogSvg = LivingRoomScene.prototype.getDuplicateDogMarkup();

    if (set.has("living_room_dog")) {
      pushItemToPreviewLayer("living_room_dog", dogPos, staticDogSvg, "");
    }

    // 2~3번째 중복 배치 인스턴스들도 메인 거실과 100% 동일한 레이어·Y-sorting 규칙으로 반영
    if (appStorage && typeof appStorage.getPlacedInstances === "function") {
      const seenCount = {};
      appStorage.getPlacedInstances().forEach((inst) => {
        const cnt = seenCount[inst.itemId] || 0;
        seenCount[inst.itemId] = cnt + 1;
        if (cnt < 1) return;

        let pos = clampPreviewItemPosition(inst.itemId, inst.x, inst.y);
        if (ALL_LIVING_PETS.has(inst.itemId)) {
          pos = resolvePreviewLandingPosition(inst.itemId, pos.x, pos.y, set);
        }
        const isPet = ALL_LIVING_PETS.has(inst.itemId);
        const branchFlip = inst.itemId === "wall_wood_branch" && pos.x < VIEWBOX_W / 2;
        const flipAttr = branchFlip || (isPet && inst.flipX) ? " scale(-1, 1)" : "";

        let markup = "";
        if (inst.itemId === "living_room_dog") {
          markup = staticDogSvg;
        } else {
          const isLit = appStorage.getLampLit(inst.itemId, inst.instanceId);
          markup = getItemLocalSVGMarkup(inst.itemId, false, isLit);
          if (idPrefix) {
            markup = markup
              .replace(/url\(#lampNaturalGlowGrad\)/g, `url(#${idPrefix}lampNaturalGlowGrad)`)
              .replace(/url\(#lampCoreGlowGrad\)/g, `url(#${idPrefix}lampCoreGlowGrad)`)
              .replace(/url\(#fireplaceSoftWarmGrad\)/g, `url(#${idPrefix}fireplaceSoftWarmGrad)`);
          }
        }
        pushItemToPreviewLayer(inst.itemId, pos, markup, flipAttr);
      });
    }

    depthSortedEntries.sort((a, b) => a.sortY - b.sortY || a.sub - b.sub || a.origIdx - b.origIdx);
    const livingPetChunks = depthSortedEntries.map((e) => e.chunk);

    const activeViewId = getActiveWindowViewFromPlaced(placedItemIds);
    const isDarkMode = Boolean(options && options.isDarkMode);
    const ceilingLightOn = options && typeof options.ceilingLightOn === "boolean" ? options.ceilingLightOn : true;

    let darkMaskDef = "";
    let darkBackGlowMarkup = "";
    let darkOverlayMarkup = "";
    if (isDarkMode) {
      const lampMaskParts = [];
      const allLamps = [];
      if (appStorage && typeof appStorage.getPlacedInstances === "function") {
        // 메인 거실과 100% 동일하게 현재 배치된 모든 조명 인스턴스(중복 배치된 2~3번째 랜턴 포함)를 순회
        appStorage.getPlacedInstances().forEach((inst) => {
          if (!inst || !set.has(inst.itemId) || !LAMP_ITEM_IDS.has(inst.itemId)) return;
          if (!appStorage.getLampLit(inst.itemId, inst.instanceId)) return;
          const pos = clampPreviewItemPosition(inst.itemId, inst.x, inst.y);
          allLamps.push({ itemId: inst.itemId, x: pos.x, y: pos.y });
        });
      } else {
        set.forEach((id) => {
          if (!LAMP_ITEM_IDS.has(id)) return;
          const primaryInstId =
            appStorage && typeof appStorage.getPrimaryInstanceId === "function"
              ? appStorage.getPrimaryInstanceId(id)
              : null;
          if (appStorage && !appStorage.getLampLit(id, primaryInstId)) return;
          const rawPos = appStorage ? appStorage.getItemPosition(id) : null;
          if (rawPos) {
            const pos = clampPreviewItemPosition(id, rawPos.x, rawPos.y);
            allLamps.push({ itemId: id, x: pos.x, y: pos.y });
          }
        });
      }
      const lampGlowBackParts = [];
      const lampGlowFrontParts = [];
      allLamps.forEach(({ itemId, x, y }) => {
        const spec = LAMP_GLOW_SPECS[itemId];
        if (!spec) return;
        const ambY = y + spec.ambientDy;
        const isFireplace = itemId === "mini_fireplace";
        const maskGrad = isFireplace
          ? `${idPrefix}fireplaceSoftMaskGrad`
          : spec.directionalDown
            ? `${idPrefix}shopLampDownMaskGrad`
            : `${idPrefix}shopLampMaskGrad`;
        const warmBackGrad = isFireplace
          ? `${idPrefix}fireplaceSoftWarmGrad`
          : spec.directionalDown
            ? `${idPrefix}shopLampDownWarmBackGrad`
            : `${idPrefix}shopLampWarmBackGrad`;
        const warmFrontGrad = isFireplace
          ? `${idPrefix}fireplaceSoftWarmGrad`
          : spec.directionalDown
            ? `${idPrefix}shopLampDownWarmFrontGrad`
            : `${idPrefix}shopLampWarmFrontGrad`;
        if (itemId === "glass_terrarium") {
          // 와이드 테라리움: 좌우 끝까지 균일한 내부 하향 조명 어둠 제거 + 유리 테두리 얇은 국소 잔광
          lampMaskParts.push(
            `<rect x="${(x - spec.bodyRx + 0.8).toFixed(1)}" y="${(ambY - spec.bodyRy + 0.8).toFixed(1)}" width="${(spec.bodyRx * 2 - 1.6).toFixed(1)}" height="${(spec.bodyRy * 2 - 1.6).toFixed(1)}" rx="2.6" fill="#000000" fill-opacity="0.95" />`
          );
          lampMaskParts.push(
            `<ellipse cx="${x.toFixed(1)}" cy="${ambY.toFixed(1)}" rx="${spec.maskRx}" ry="${spec.maskRy}" fill="url(#${maskGrad})" opacity="0.88" />`
          );
          lampGlowBackParts.push(
            `<ellipse cx="${x.toFixed(1)}" cy="${ambY.toFixed(1)}" rx="${spec.glowRx}" ry="${spec.glowRy}" fill="url(#${warmBackGrad})" opacity="0.48" />`
          );
          lampGlowFrontParts.push(
            `<ellipse cx="${x.toFixed(1)}" cy="${ambY.toFixed(1)}" rx="${spec.glowRx}" ry="${spec.glowRy}" fill="url(#${warmFrontGrad})" opacity="0.48" />`
          );
          return;
        }
        if (isFireplace) {
          const coreY = y + (spec.bodyDy !== undefined ? spec.bodyDy : -12);
          lampMaskParts.push(
            `<ellipse cx="${x.toFixed(1)}" cy="${coreY.toFixed(1)}" rx="${spec.bodyRx}" ry="${spec.bodyRy}" fill="url(#${maskGrad})" opacity="0.96" />`
          );
          lampMaskParts.push(
            `<ellipse cx="${x.toFixed(1)}" cy="${ambY.toFixed(1)}" rx="${spec.maskRx}" ry="${spec.maskRy}" fill="url(#${maskGrad})" />`
          );
          lampGlowBackParts.push(
            `<ellipse cx="${x.toFixed(1)}" cy="${coreY.toFixed(1)}" rx="${spec.bodyRx}" ry="${spec.bodyRy}" fill="url(#${warmBackGrad})" opacity="0.85" />`
          );
          lampGlowBackParts.push(
            `<ellipse cx="${x.toFixed(1)}" cy="${ambY.toFixed(1)}" rx="${spec.glowRx}" ry="${spec.glowRy}" fill="url(#${warmBackGrad})" />`
          );
          lampGlowFrontParts.push(
            `<ellipse cx="${x.toFixed(1)}" cy="${ambY.toFixed(1)}" rx="${spec.glowRx}" ry="${spec.glowRy}" fill="url(#${warmFrontGrad})" />`
          );
          return;
        }
        lampMaskParts.push(
          `<ellipse cx="${x.toFixed(1)}" cy="${ambY.toFixed(1)}" rx="${spec.maskRx}" ry="${spec.maskRy}" fill="url(#${maskGrad})" />`
        );
        lampGlowBackParts.push(
          `<ellipse cx="${x.toFixed(1)}" cy="${ambY.toFixed(1)}" rx="${spec.glowRx}" ry="${spec.glowRy}" fill="url(#${warmBackGrad})" />`
        );
        lampGlowFrontParts.push(
          `<ellipse cx="${x.toFixed(1)}" cy="${ambY.toFixed(1)}" rx="${spec.glowRx}" ry="${spec.glowRy}" fill="url(#${warmFrontGrad})" />`
        );
      });

      const ceilingMaskMarkup = ceilingLightOn
        ? `<ellipse cx="190" cy="132" rx="184" ry="200" fill="url(#${idPrefix}ceilingMaskConeGrad)" />`
        : "";
      const ceilingWarmBackMarkup = ceilingLightOn
        ? `<ellipse cx="190" cy="132" rx="184" ry="200" fill="url(#${idPrefix}ceilingWarmBackGrad)" />`
        : "";
      const ceilingWarmFrontMarkup = ceilingLightOn
        ? `<ellipse cx="190" cy="132" rx="184" ry="200" fill="url(#${idPrefix}ceilingWarmFrontGrad)" />`
        : "";

      darkMaskDef = `
        <mask id="${idPrefix}staticDarkMask" maskUnits="userSpaceOnUse" x="-420" y="-120" width="1220" height="760">
          <rect x="-420" y="-120" width="1220" height="760" fill="#FFFFFF" />
          ${
            activeViewId
              ? `<ellipse cx="190" cy="92" rx="84" ry="78" fill="url(#${idPrefix}windowMaskGrad)" />
                 <rect x="122" y="${WINDOW_TOP_Y}" width="136" height="136" fill="#000000" />`
              : ""
          }
          ${ceilingMaskMarkup}
          ${lampMaskParts.join("")}
        </mask>
      `;
      darkBackGlowMarkup = `
        <g>
          ${ceilingWarmBackMarkup}
          ${lampGlowBackParts.join("")}
        </g>
      `;
      const offTerrariumGlowParts = [];
      if (set.has("glass_terrarium")) {
        const pushOffTerrariumOverlay = (tx, ty, isLit) => {
          const ffOpacity = isLit ? 0.52 : 0.92;
          offTerrariumGlowParts.push(`
            <g opacity="${ffOpacity}">
              <g transform="translate(${(tx - 22).toFixed(1)}, ${(ty - 46).toFixed(1)})"><circle r="4.0" fill="#E6FA8A" opacity="0.30" /><circle r="1.35" fill="#FFFFC4" /></g>
              <g transform="translate(${(tx + 4).toFixed(1)}, ${(ty - 41).toFixed(1)})"><circle r="3.6" fill="#DDF77E" opacity="0.26" /><circle r="1.25" fill="#FFF8B8" /></g>
              <g transform="translate(${(tx + 24).toFixed(1)}, ${(ty - 49).toFixed(1)})"><circle r="3.4" fill="#E6FA8A" opacity="0.24" /><circle r="1.15" fill="#FFFFC4" /></g>
            </g>
          `);
          if (!isLit) {
            offTerrariumGlowParts.push(`
              <g data-part="static-glow-gecko2" transform="translate(${(tx + 18).toFixed(1)}, ${(ty - 28.2).toFixed(1)}) rotate(17.2) scale(-0.78, 0.78)" opacity="0.94">
                ${getTerrariumGlowGeckoMarkup()}
              </g>
              <g data-part="static-glow-gecko1" transform="translate(${(tx - 5).toFixed(1)}, ${(ty - 31.6).toFixed(1)}) rotate(-18.2)" opacity="0.88">
                ${getTerrariumGlowMainGeckoMarkup()}
              </g>
            `);
          }
        };
        if (appStorage && typeof appStorage.getPlacedInstances === "function") {
          appStorage.getPlacedInstances().forEach((inst) => {
            if (!inst || inst.itemId !== "glass_terrarium") return;
            const pos = clampPreviewItemPosition("glass_terrarium", inst.x, inst.y);
            pushOffTerrariumOverlay(pos.x, pos.y, appStorage.getLampLit("glass_terrarium", inst.instanceId));
          });
        } else {
          const primaryInstId = appStorage?.getPrimaryInstanceId?.("glass_terrarium") ?? null;
          const rawPos = appStorage ? appStorage.getItemPosition("glass_terrarium") : null;
          if (rawPos) {
            const pos = clampPreviewItemPosition("glass_terrarium", rawPos.x, rawPos.y);
            pushOffTerrariumOverlay(pos.x, pos.y, appStorage ? appStorage.getLampLit("glass_terrarium", primaryInstId) : true);
          }
        }
      }
      darkOverlayMarkup = `
        <g opacity="0.14">
          ${ceilingWarmFrontMarkup}
          ${lampGlowFrontParts.join("")}
        </g>
        <rect x="-420" y="-120" width="1220" height="760" fill="rgba(10, 9, 8, 0.90)" mask="url(#${idPrefix}staticDarkMask)" />
        ${offTerrariumGlowParts.join("")}
      `;
    }

    const staticWindowTone = getWindowViewTone(activeViewId);
    const staticWindowFilter =
      isDarkMode && activeViewId
        ? staticWindowTone === "day"
          ? ' style="filter:brightness(0.82) contrast(1.03);"'
          : staticWindowTone === "twilight"
            ? ' style="filter:brightness(0.92) contrast(1.02);"'
            : ""
        : "";

    const staticRimBehindPets = isDarkMode && activeViewId
      ? `
        <g opacity="${ceilingLightOn ? "1" : "0.45"}">
          <rect x="123" y="${WINDOW_TOP_Y + 1}" width="134" height="134" fill="none" stroke="rgba(255, 206, 134, 0.28)" stroke-width="1.35" />
          <line x1="123.5" y1="${WINDOW_TOP_Y + 1.5}" x2="256.5" y2="${WINDOW_TOP_Y + 1.5}" stroke="rgba(255, 224, 172, 0.36)" stroke-width="1.1" />
        </g>
      `
      : "";

    return `
      <defs>
        ${getSharedLightingDefs(idPrefix)}
        <clipPath id="${idPrefix}windowGlassClip">
          <rect x="122" y="${WINDOW_TOP_Y}" width="136" height="136" />
        </clipPath>
        ${darkMaskDef}
      </defs>
      ${darkBackGlowMarkup}
      <g clip-path="url(#${idPrefix}windowGlassClip)"${staticWindowFilter}>
        ${activeViewId ? getWindowViewSVGMarkup(activeViewId, idPrefix, true) : ""}
      </g>
      <g>
        <rect x="122" y="${WINDOW_TOP_Y}" width="136" height="136" fill="none" stroke="#1F1E1D" stroke-width="1.65" stroke-linejoin="miter" />
        <line x1="190" y1="${WINDOW_TOP_Y}" x2="190" y2="${WINDOW_SILL_Y}" stroke="#1F1E1D" stroke-width="1.5" />
        <line x1="122" y1="${WINDOW_MID_Y}" x2="258" y2="${WINDOW_MID_Y}" stroke="#1F1E1D" stroke-width="1.5" />
        <line x1="24" y1="${WINDOW_SILL_Y}" x2="356" y2="${WINDOW_SILL_Y}" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
      </g>
      ${staticRimBehindPets}
      ${getFixedWoodenLadderMarkup()}
      ${getWindowSunbeamOverlayMarkup(activeViewId, idPrefix, true)}
      <g id="${idPrefix}indoorForeground">
        ${shopLampsBackChunks.join("")}
        ${floorMatChunks.join("")}
        ${furnitureChunks.join("")}
        ${livingPetChunks.join("")}
      </g>
      ${darkOverlayMarkup}
      ${getStaticCeilingAndSwitchMarkup(idPrefix, isDarkMode, ceilingLightOn)}
    `;
  }

  function getStaticCeilingAndSwitchMarkup(idPrefix = "", isDarkMode = false, ceilingLightOn = true) {
    const cx = 190;
    const sx = 44;
    const sy = -34;
    const isLitInDark = isDarkMode && ceilingLightOn;
    const strokeCol = isDarkMode ? (isLitInDark ? "#1B1510" : "#0F0D0B") : "#1F1E1D";
    const capFill = isDarkMode ? (isLitInDark ? "#5E4F40" : "#241F1B") : "#EAE0D0";
    const shadeFill = isDarkMode ? (isLitInDark ? "#F2CE8C" : "#2B2520") : "#FFF7E4";
    const bulbFill = isDarkMode ? (isLitInDark ? "#F5D59C" : "#231E1A") : "#FFF2C2";
    const wireOpacity = isDarkMode ? (isLitInDark ? "0.55" : "0.32") : "1";

    const swPlateFill = isDarkMode ? (isLitInDark ? "#352E28" : "#25201C") : "#FFFDF8";
    const swWellFill = isDarkMode ? (isLitInDark ? "#29231E" : "#1C1815") : "#EFE7D8";
    const swStroke = isDarkMode ? "#110E0C" : "#1F1E1D";
    const swScrew = isDarkMode ? "#1C1714" : "#8C8378";

    const swRocker = isDarkMode
      ? `
        <rect x="${sx - 3.3}" y="${sy - 6}" width="6.6" height="5.8" rx="1" fill="#4B3E34" />
        <line x1="${sx - 3.3}" y1="${sy - 0.2}" x2="${sx + 3.3}" y2="${sy - 0.2}" stroke="#231B16" stroke-width="1.05" />
        <circle cx="${sx}" cy="${sy + 3.3}" r="1.25" fill="#E89B42" />
      `
      : `
        <rect x="${sx - 3.3}" y="${sy + 0.2}" width="6.6" height="5.8" rx="1" fill="#DDD2BF" />
        <line x1="${sx - 3.3}" y1="${sy + 0.2}" x2="${sx + 3.3}" y2="${sy + 0.2}" stroke="#1F1E1D" stroke-width="1.05" />
        <circle cx="${sx}" cy="${sy - 3.3}" r="1.15" fill="#D97736" />
      `;

    return `
      <!-- 중앙 천장등 (짧은 페이드 전선 + 돔 갓 + 전구) -->
      <line x1="${cx}" y1="-76" x2="${cx}" y2="-43" stroke="url(#${idPrefix}ceilingWireFadeGrad)" stroke-width="1.45" stroke-linecap="round" opacity="${wireOpacity}" />
      <g>
        <rect x="${cx - 3.5}" y="-44" width="7" height="4.2" rx="1.5" fill="${capFill}" stroke="${strokeCol}" stroke-width="1.35" />
        <circle cx="${cx}" cy="-25.8" r="3.5" fill="${bulbFill}" stroke="${strokeCol}" stroke-width="1.25" />
        <path d="M${cx - 14.5} -27 C${cx - 14.5} -36.5, ${cx - 7.8} -40, ${cx} -40 C${cx + 7.8} -40, ${cx + 14.5} -36.5, ${cx + 14.5} -27 Z" fill="${shadeFill}" stroke="${strokeCol}" stroke-width="1.5" stroke-linejoin="round" />
      </g>
      <!-- 좌측 상단 벽 스위치 -->
      <g>
        <rect x="${sx - 8.5}" y="${sy - 12.5}" width="17" height="25" rx="3.2" fill="${swPlateFill}" stroke="${swStroke}" stroke-width="1.45" />
        <circle cx="${sx}" cy="${sy - 9.3}" r="0.85" fill="${swScrew}" />
        <circle cx="${sx}" cy="${sy + 9.3}" r="0.85" fill="${swScrew}" />
        <rect x="${sx - 4}" y="${sy - 6.6}" width="8" height="13.2" rx="1.6" fill="${swWellFill}" stroke="${swStroke}" stroke-width="1.2" />
        ${swRocker}
      </g>
    `;
  }

  /**
   * 메인 거실(#living-room-svg)의 최종 렌더링 결과(0.5x 어둠·조명 캐시 source-atop 합성, 창밖 풍경,
   * 배치된 동물·소품의 실시간 위치/자세/ON·OFF 상태, 반딧불이/야광 도마뱀 오버레이)를
   * 별도 조명 계산 없이 100% 그대로 미러링 복제해 상점 미니 프리뷰 및 오늘의 그림일기(저장/공유 포함)에 출력합니다.
   */
  function buildMirroredMainRoomSVG(config) {
    const {
      idPrefix,
      svgId = "",
      svgClass = "",
      viewBox,
      width = null,
      height = null,
      preserveAspectRatio = "xMidYMid meet",
      isDarkMode = false,
      ceilingLightOn = false
    } = config;

    const liveScene = PetFocus._liveScene || null;
    const liveSvg = liveScene?.svg || document.getElementById("living-room-svg");
    if (!liveSvg) return null;

    // 밤 모드일 때 메인 거실의 0.5x 어둠·조명 캐시가 최신 배치/ON·OFF 상태를 반영하도록 동기화
    if (liveScene && isDarkMode && typeof liveScene.rebuildNightLightCache === "function") {
      liveScene.rebuildNightLightCache();
    }

    const clone = liveSvg.cloneNode(true);

    // 1) 일시적 클릭 이펙트·히트박스·드래그 가이드라인 및 비활성 레거시 레이어 정리
    [
      "#room-darkness-overlay",
      "#room-warm-glow-back",
      "#room-warm-glow-front",
      "#pet-reaction-fx-layer",
      "#bowl-particle-fx-layer",
      "#snap-guides-layer"
    ].forEach((sel) => {
      const node = clone.querySelector(sel);
      if (node) node.remove();
    });
    clone.querySelectorAll(".prop-touch-hitbox").forEach((n) => n.remove());
    if (isDarkMode) {
      clone.querySelectorAll(".lamp-light-effect, .lamp-dark-aura").forEach((n) => {
        n.style.display = "none";
      });
    }

    // 2) 단독 SVG 직렬화(그림일기 PNG 저장/공유) 및 DOM 프리뷰 모두에서 메인 거실 CSS와 100% 동일하게 보이도록 핵심 스타일 인라인화
    const indoorLayer = clone.querySelector("#indoor-room-layer");
    if (indoorLayer) {
      if (isDarkMode) {
        indoorLayer.style.filter = `url(#${idPrefix}indoor-night-atop-filter)`;
      } else {
        indoorLayer.style.filter = "none";
      }
    }

    const ceilingEl = clone.querySelector("#ceiling-pendant-light");
    if (ceilingEl) {
      const wire = clone.querySelector("#ceiling-pendant-wire");
      const cap = ceilingEl.querySelector(".ceiling-cap-fill");
      const shade = ceilingEl.querySelector(".ceiling-shade-fill");
      const bulb = ceilingEl.querySelector(".ceiling-bulb-fill");
      const dayGlow = ceilingEl.querySelector(".ceiling-day-glow");
      const strokes = ceilingEl.querySelectorAll(".ceiling-stroke");
      if (!isDarkMode) {
        if (shade) shade.style.fill = ceilingLightOn ? "#FFECB8" : "#FEF9F1";
        if (bulb) bulb.style.fill = ceilingLightOn ? "#FFE18C" : "#EFE9DD";
        if (dayGlow) dayGlow.style.opacity = ceilingLightOn ? "0.92" : "0";
      } else {
        if (dayGlow) dayGlow.style.opacity = "0";
        if (wire) wire.style.opacity = "0.55";
        if (ceilingLightOn) {
          strokes.forEach((s) => { s.style.stroke = "#1B1510"; });
          if (cap) cap.style.fill = "#5E4F40";
          if (shade) shade.style.fill = "#F6D898";
          if (bulb) bulb.style.fill = "#F2CA78";
        }
      }
    }

    const swEl = clone.querySelector("#room-wall-switch");
    if (swEl && isDarkMode) {
      const plate = swEl.querySelector(".wall-switch-plate");
      const well = swEl.querySelector(".wall-switch-well");
      const screws = swEl.querySelectorAll(".wall-switch-screw");
      const dot = swEl.querySelector(".wall-switch-night-dot");
      if (plate) {
        plate.style.fill = ceilingLightOn ? "#352E28" : "#25201C";
        plate.style.stroke = "#110E0C";
      }
      if (well) {
        well.style.fill = ceilingLightOn ? "#29231E" : "#1C1815";
        well.style.stroke = "#110E0C";
      }
      screws.forEach((sc) => { sc.style.fill = "#1C1714"; });
      if (dot) dot.style.fill = "#F5A648";
    }

    // 3) 가로형 폴라로이드·상점 프리뷰 좌우 여백 없이 배경·밤 어둠을 동일 필터로 100% 이음새 없이 확장 (중앙 거실 크기/비율 100% 보존)
    const vbParts = String(viewBox || "0 -72 380 590").trim().split(/\s+/).map(Number);
    const vbX = Number.isFinite(vbParts[0]) ? vbParts[0] : 0;
    const vbY = Number.isFinite(vbParts[1]) ? vbParts[1] : -72;
    const vbW = Number.isFinite(vbParts[2]) ? vbParts[2] : 380;
    const vbH = Number.isFinite(vbParts[3]) ? vbParts[3] : 590;

    const wallBg = clone.querySelector("#room-wall-bg");
    if (wallBg) {
      const hasWinHole = Boolean(liveScene?.currentWindowViewId);
      const wideOuter = "M-420 -260 H800 V900 H-420 Z";
      wallBg.setAttribute(
        "d",
        hasWinHole ? `${wideOuter} M122 ${WINDOW_TOP_Y} H258 V${WINDOW_SILL_Y} H122 Z` : wideOuter
      );
    }

    if (isDarkMode && liveScene?.nightCacheCanvas) {
      const atopFilter = clone.querySelector("#indoor-night-atop-filter");
      const feImg = clone.querySelector("#indoor-night-light-fe");
      if (atopFilter && feImg) {
        const curX = parseFloat(feImg.getAttribute("x"));
        const curY = parseFloat(feImg.getAttribute("y"));
        const curW = parseFloat(feImg.getAttribute("width"));
        const curH = parseFloat(feImg.getAttribute("height"));
        if (
          Number.isFinite(curX) &&
          Number.isFinite(curY) &&
          Number.isFinite(curW) &&
          Number.isFinite(curH) &&
          curW > 1 &&
          curH > 1
        ) {
          // 상점 미니 프리뷰(0..380)·그림일기(-220..600) 모두 컨테이너 좌우 끝까지
          // 정수 픽셀 정렬로 0.5x 캐시를 그대로 확장해 1px 안티앨리어싱/세로 경계선 원천 제거
          const targetMinX = Math.min(curX, vbX - 240);
          const targetMaxX = Math.max(curX + curW, vbX + vbW + 240);
          const targetMinY = Math.min(curY, vbY - 120);
          const targetMaxY = Math.max(curY + curH, vbY + vbH + 120);
          const srcCanvas = liveScene.nightCacheCanvas;
          const pxPerUnitX = srcCanvas.width / curW;
          const pxPerUnitY = srcCanvas.height / curH;
          const padLeftPx = Math.max(0, Math.ceil((curX - targetMinX) * pxPerUnitX));
          const padRightPx = Math.max(0, Math.ceil((targetMaxX - (curX + curW)) * pxPerUnitX));
          const padTopPx = Math.max(0, Math.ceil((curY - targetMinY) * pxPerUnitY));
          const padBottomPx = Math.max(0, Math.ceil((targetMaxY - (curY + curH)) * pxPerUnitY));

          const extCanvas = document.createElement("canvas");
          extCanvas.width = srcCanvas.width + padLeftPx + padRightPx;
          extCanvas.height = srcCanvas.height + padTopPx + padBottomPx;
          const extCtx = extCanvas.getContext("2d");
          if (extCtx) {
            extCtx.fillStyle = "rgba(10, 9, 8, 0.90)";
            extCtx.fillRect(0, 0, extCanvas.width, extCanvas.height);
            extCtx.clearRect(padLeftPx, padTopPx, srcCanvas.width, srcCanvas.height);
            extCtx.drawImage(srcCanvas, padLeftPx, padTopPx);
            const extUrl = extCanvas.toDataURL("image/png");
            const extX = curX - padLeftPx / pxPerUnitX;
            const extY = curY - padTopPx / pxPerUnitY;
            const extW = extCanvas.width / pxPerUnitX;
            const extH = extCanvas.height / pxPerUnitY;
            const xStr = extX.toFixed(3);
            const yStr = extY.toFixed(3);
            const wStr = extW.toFixed(3);
            const hStr = extH.toFixed(3);
            atopFilter.setAttribute("x", xStr);
            atopFilter.setAttribute("y", yStr);
            atopFilter.setAttribute("width", wStr);
            atopFilter.setAttribute("height", hStr);
            feImg.setAttribute("x", xStr);
            feImg.setAttribute("y", yStr);
            feImg.setAttribute("width", wStr);
            feImg.setAttribute("height", hStr);
            feImg.setAttribute("href", extUrl);
            feImg.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", extUrl);
          }
        }
      }
    }

    const backdropRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    backdropRect.setAttribute("x", "-420");
    backdropRect.setAttribute("y", "-260");
    backdropRect.setAttribute("width", "1220");
    backdropRect.setAttribute("height", "1120");
    backdropRect.setAttribute("fill", isDarkMode ? "#272522" : "#FEF9F1");
    const defsNode = clone.querySelector("defs");
    if (defsNode && defsNode.nextSibling) {
      clone.insertBefore(backdropRect, defsNode.nextSibling);
    } else {
      clone.insertBefore(backdropRect, clone.firstChild);
    }

    // 4) DOM ID 충돌 방지를 위해 복제 SVG 내부의 모든 id 및 url(#...)/href="#..." 참조에 idPrefix 부여
    const idMap = new Set();
    clone.querySelectorAll("[id]").forEach((el) => {
      const oldId = el.getAttribute("id");
      if (oldId) {
        idMap.add(oldId);
        el.setAttribute("id", `${idPrefix}${oldId}`);
      }
    });
    const rewriteRef = (val) => {
      if (!val || val.indexOf("#") === -1) return val;
      return val.replace(/url\(#([^)]+)\)/g, (m, refId) =>
        idMap.has(refId) ? `url(#${idPrefix}${refId})` : m
      );
    };
    const allEls = clone.querySelectorAll("*");
    allEls.forEach((el) => {
      for (let i = 0; i < el.attributes.length; i += 1) {
        const attr = el.attributes[i];
        const name = attr.name;
        const val = attr.value;
        if (!val) continue;
        if ((name === "href" || name === "xlink:href") && val.startsWith("#")) {
          const refId = val.slice(1);
          if (idMap.has(refId)) {
            el.setAttribute(name, `#${idPrefix}${refId}`);
          }
        } else if (val.indexOf("url(#") !== -1) {
          const next = rewriteRef(val);
          if (next !== val) el.setAttribute(name, next);
        }
      }
    });

    // 5) 최상위 SVG 속성 설정 (메인 거실 비율 유지 · 축소 미러링)
    if (svgId) {
      clone.setAttribute("id", svgId);
    } else {
      clone.removeAttribute("id");
    }
    if (svgClass) {
      clone.setAttribute("class", svgClass);
    }
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    clone.setAttribute("viewBox", viewBox);
    clone.setAttribute("preserveAspectRatio", preserveAspectRatio);
    if (width !== null) clone.setAttribute("width", String(width));
    else clone.removeAttribute("width");
    if (height !== null) clone.setAttribute("height", String(height));
    else clone.removeAttribute("height");
    clone.style.pointerEvents = "none";

    return new XMLSerializer().serializeToString(clone);
  }

  // 소품 상점 '나의 미니 거실 프리뷰'와 '오늘의 그림일기'(저장/공유 카드 포함) 공용 세로형 viewBox
  // 메인 거실(#living-room-svg)의 좌표를 1픽셀도 재계산하지 않고 1:1 축소 미러링하며, 사방 균일한 내부 여백 확보
  const SHARED_PREVIEW_PAD_X = 24;
  const SHARED_PREVIEW_PAD_Y = 30;
  const SHARED_PREVIEW_MIN_X = VIEWBOX_MIN_X - SHARED_PREVIEW_PAD_X; // -24
  const SHARED_PREVIEW_MIN_Y = -76 - SHARED_PREVIEW_PAD_Y;           // -106
  const SHARED_PREVIEW_W = VIEWBOX_W + SHARED_PREVIEW_PAD_X * 2;     // 428
  const SHARED_PREVIEW_H = 590 + SHARED_PREVIEW_PAD_Y * 2;           // 650

  function renderShopMiniPreviewSVG(placedItemIds = [], opts = null) {
    // 메인 거실(#living-room-svg)의 최종 합성 결과를 별도 조명/좌표 계산 없이 1:1 그대로 축소 미러링
    const isDarkMode =
      opts && typeof opts.isDarkMode === "boolean"
        ? opts.isDarkMode
        : Boolean(document.body?.classList?.contains("room-lights-off"));
    const ceilingLightOn =
      opts && typeof opts.ceilingLightOn === "boolean"
        ? opts.ceilingLightOn
        : !Boolean(document.body?.classList?.contains("ceiling-light-off"));

    const mirrored = buildMirroredMainRoomSVG({
      idPrefix: "shopPreview_",
      svgClass: "mini-room-svg",
      viewBox: `${SHARED_PREVIEW_MIN_X} ${SHARED_PREVIEW_MIN_Y} ${SHARED_PREVIEW_W} ${SHARED_PREVIEW_H}`,
      preserveAspectRatio: "xMidYMid meet",
      isDarkMode,
      ceilingLightOn
    });
    if (mirrored) return mirrored;

    return `
      <svg viewBox="${SHARED_PREVIEW_MIN_X} ${SHARED_PREVIEW_MIN_Y} ${SHARED_PREVIEW_W} ${SHARED_PREVIEW_H}" fill="none" xmlns="http://www.w3.org/2000/svg" class="mini-room-svg" preserveAspectRatio="xMidYMid meet">
        <rect x="-420" y="${SHARED_PREVIEW_MIN_Y - 40}" width="1220" height="${SHARED_PREVIEW_H + 80}" fill="#FEF9F1" />
        ${buildSharedLivingRoomMarkup(placedItemIds, "shopPreview_", { isDarkMode, ceilingLightOn })}
      </svg>
    `;
  }

  function renderPolaroidSceneSVG(placedItemIds = [], opts = null) {
    // 오늘의 그림일기(좌측 세로형 액자 + 저장/공유 이미지): 소품 상점 프리뷰와 100% 동일한 공용 viewBox로 메인 거실 1:1 미러링
    const isDarkMode =
      opts && typeof opts.isDarkMode === "boolean"
        ? opts.isDarkMode
        : Boolean(document.body?.classList?.contains("room-lights-off"));
    const ceilingLightOn =
      opts && typeof opts.ceilingLightOn === "boolean"
        ? opts.ceilingLightOn
        : !Boolean(document.body?.classList?.contains("ceiling-light-off"));

    const mirrored = buildMirroredMainRoomSVG({
      idPrefix: "polaroid_",
      svgId: "polaroid-scene-svg",
      svgClass: "polaroid-scene-svg",
      viewBox: `${SHARED_PREVIEW_MIN_X} ${SHARED_PREVIEW_MIN_Y} ${SHARED_PREVIEW_W} ${SHARED_PREVIEW_H}`,
      width: SHARED_PREVIEW_W,
      height: SHARED_PREVIEW_H,
      preserveAspectRatio: "xMidYMid meet",
      isDarkMode,
      ceilingLightOn
    });
    if (mirrored) return mirrored;

    return `
      <svg id="polaroid-scene-svg" width="${SHARED_PREVIEW_W}" height="${SHARED_PREVIEW_H}" viewBox="${SHARED_PREVIEW_MIN_X} ${SHARED_PREVIEW_MIN_Y} ${SHARED_PREVIEW_W} ${SHARED_PREVIEW_H}" fill="none" xmlns="http://www.w3.org/2000/svg" class="polaroid-scene-svg" preserveAspectRatio="xMidYMid meet">
        <rect x="-420" y="${SHARED_PREVIEW_MIN_Y - 40}" width="1220" height="${SHARED_PREVIEW_H + 80}" fill="#FEF9F1" />
        ${buildSharedLivingRoomMarkup(placedItemIds, "polaroid_", { isDarkMode, ceilingLightOn })}
      </svg>
    `;
  }

  /**
   * 상점·보관함·모달 카드용 단일 소스(Single Source of Truth) 정지 프리뷰 SVG 렌더러
   * 거실 캔버스의 getRawItemLocalSVGMarkup() / getDuplicateDogMarkup()을 그대로 재사용해
   * 거실 캐릭터 디자인이 바뀔 때 상점 썸네일도 100% 자동으로 동기화됩니다.
   */
  const SHOP_THUMB_LAYOUT = {
    // 🐾 동물 12종 전체 (거실 최신 SVG와 100% 동기화, 바닥 그림자 없음)
    living_room_dog:  { cx: 48, cy: 46, scale: 1.06 },
    window_cat:       { cx: 48, cy: 51, scale: 0.92 },
    tuxedo_cat:       { cx: 48, cy: 51, scale: 0.92 },
    hamster_friend:   { cx: 50, cy: 58, scale: 1.42 },
    cockatiel_bird:   { cx: 51, cy: 54, scale: 1.04 },
    welsh_corgi:      { cx: 50, cy: 60, scale: 1.15 },
    little_turtle:    { cx: 51, cy: 52, scale: 1.24 },
    hedgehog_friend:  { cx: 50, cy: 57, scale: 1.38 },
    white_rabbit:     { cx: 51, cy: 61, scale: 1.22 },
    goldfish_bowl:    { cx: 50, cy: 58, scale: 1.25 },
    lovebird_pair:     { cx: 50, cy: 56, scale: 1.03 },
    fennec_fox:        { cx: 50, cy: 64, scale: 1.24 },
    // 최근 디자인이 개편된 주요 소품도 거실 SVG와 100% 동기화
    rattan_basket:     { cx: 50, cy: 54, scale: 1.12 },
    wooden_tea_table:  { cx: 50, cy: 56, scale: 0.86 },
    tulip_glass_vase:  { cx: 50, cy: 42, scale: 1.08 },
    carrot_nosework_mat: { cx: 50, cy: 54, scale: 1.24 },
    feather_tumbler_toy: { cx: 50, cy: 66, scale: 1.05 },
    fabric_pet_tunnel: { cx: 50, cy: 56, scale: 1.06 },
    cozy_tent_house:   { cx: 50, cy: 67, scale: 0.96 },
    wall_wood_branch:  { cx: 53, cy: 36, scale: 0.96 },
    wooden_bird_perch: { cx: 50, cy: 67, scale: 0.96 },
    ceramic_bowl:      { cx: 50, cy: 46, scale: 1.42 },
    stand_lamp:        { cx: 50, cy: 40, scale: 0.68 },
    mushroom_stand_lamp: { cx: 50, cy: 56, scale: 1.48 },
    mini_fireplace:    { cx: 50, cy: 62, scale: 1.12 },
    monstera_pot:      { cx: 50, cy: 71, scale: 0.96 },
    wall_clock:        { cx: 50, cy: 40, scale: 1.15 },
    mini_desk_calendar:{ cx: 50, cy: 58, scale: 1.25 },
    glass_terrarium:   { cx: 50, cy: 62, scale: 0.68 },
    tall_olive_tree:   { cx: 50, cy: 73, scale: 0.76 }
  };

  function renderItemThumbSVG(itemId) {
    const layout = SHOP_THUMB_LAYOUT[itemId];
    if (!layout) return null;

    let rawMarkup = "";
    if (itemId === "living_room_dog") {
      rawMarkup = LivingRoomScene.prototype.getDuplicateDogMarkup();
    } else if (itemId === "lovebird_pair") {
      const coral = getRawItemLocalSVGMarkup("lovebird_pair", false, false);
      const yellow = getRawItemLocalSVGMarkup("lovebird_pair_mate", false, false);
      rawMarkup = `
        <line x1="-26" y1="1.6" x2="26" y2="1.6" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round" />
        <g transform="translate(-12, 0)">${coral}</g>
        <g transform="translate(12, 0) scale(-1, 1)">${yellow}</g>
      `;
    } else if (itemId === "cozy_tent_house") {
      // 상점 썸네일에도 미니멀 리뉴얼 티피 텐트(커튼 입구·미니 깃발 3개·단순 포인트 선) 동일 반영
      rawMarkup =
        getRawItemLocalSVGMarkup("cozy_tent_house", false, false) +
        `
          <path d="M0 -54 L-34 0 L-16 0 Q-12 -18 0 -32 Q12 -18 16 0 L34 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round" />
          <line x1="-30.5" y1="-5" x2="-17.5" y2="-5" stroke="#D5C5AE" stroke-width="1.35" stroke-linecap="round" />
          <line x1="17.5" y1="-5" x2="30.5" y2="-5" stroke="#D5C5AE" stroke-width="1.35" stroke-linecap="round" />
          <path d="M-16 0 Q-12 -18 0 -32 Q12 -18 16 0" fill="none" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round" />
          <line x1="-16.5" y1="-12.5" x2="-12" y2="-13.5" stroke="#C9B394" stroke-width="1.4" stroke-linecap="round" />
          <line x1="16.5" y1="-12.5" x2="12" y2="-13.5" stroke="#C9B394" stroke-width="1.4" stroke-linecap="round" />
          <path d="M-12.5 -37 Q0 -33.5 12.5 -37" fill="none" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" />
          <polygon points="-9.5,-36.2 -5.2,-35.3 -7.6,-31.4" fill="#E8D5B8" stroke="#1F1E1D" stroke-width="1.05" stroke-linejoin="round" />
          <polygon points="-2.2,-35 2.2,-35 0,-30.8" fill="#F3CFC0" stroke="#1F1E1D" stroke-width="1.05" stroke-linejoin="round" />
          <polygon points="5.2,-35.3 9.5,-36.2 7.6,-31.4" fill="#D2DFC2" stroke="#1F1E1D" stroke-width="1.05" stroke-linejoin="round" />
        `;
    } else if (itemId === "fabric_pet_tunnel") {
      rawMarkup =
        getRawItemLocalSVGMarkup("fabric_pet_tunnel", false, false) +
        getTunnelFrontSVGMarkup();
    } else if (itemId === "mini_fireplace") {
      // 상점 썸네일에서는 따뜻한 불꽃이 켜진 미니 벽난로 모습 표시 (외곽 글로우만 제거해 카드 깔끔하게 유지)
      rawMarkup = getRawItemLocalSVGMarkup("mini_fireplace", false, true)
        .replace(/<circle class="lamp-dark-aura"[\s\S]*?\/>/, "")
        .replace(/<g data-part="light-glow-mini_fireplace"[\s\S]*?<\/g>/, "");
    } else if (itemId === "glass_terrarium") {
      // 상점 썸네일에서도 식물등이 켜진 '작은 숲 테라리움'을 와이드 유리 영역 클리핑과 함께 잘림 없이 표시
      rawMarkup =
        `<defs>
          <clipPath id="terrarium-tank-clip"><rect x="-45.6" y="-62.6" width="91.2" height="47.2" rx="2.0" /></clipPath>
          <linearGradient id="terrariumLedConeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#FFF9DC" stop-opacity="0.72"/>
            <stop offset="35%" stop-color="#F2FBE4" stop-opacity="0.46"/>
            <stop offset="72%" stop-color="#E6F6D8" stop-opacity="0.26"/>
            <stop offset="100%" stop-color="#DCF0CD" stop-opacity="0.10"/>
          </linearGradient>
        </defs>` +
        getRawItemLocalSVGMarkup("glass_terrarium", false, true)
          .replace(/<(?:circle|ellipse) class="lamp-dark-aura"[\s\S]*?\/>/, "")
          .replace(/<g data-part="light-glow-glass_terrarium"[\s\S]*?<\/g>/, "");
    } else {
      rawMarkup = getRawItemLocalSVGMarkup(itemId, false, false);
    }
    if (!rawMarkup) return null;

    // 상점 썸네일 축소·확대 시 크로키 외곽선 두께가 카드 간 균일하게 보이도록 역보정
    const s = layout.scale || 1;
    const normalized =
      Math.abs(s - 1) > 0.02
        ? rawMarkup.replace(
            /stroke-width="([0-9.]+)"/g,
            (_, w) => `stroke-width="${(parseFloat(w) / s).toFixed(2)}"`
          )
        : rawMarkup;

    return `
      <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g transform="translate(${layout.cx}, ${layout.cy}) scale(${s})">
          ${normalized}
        </g>
      </svg>
    `;
  }

  PetFocus.LivingRoomScene = LivingRoomScene;
  PetFocus.renderShopMiniPreviewSVG = renderShopMiniPreviewSVG;
  PetFocus.renderPolaroidSceneSVG = renderPolaroidSceneSVG;
  PetFocus.renderItemThumbSVG = renderItemThumbSVG;
})(window);
