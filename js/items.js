/**
 * 반려동물 힐링 포모도로 집중 타이머 - 소품 & 동물 카탈로그 (전체 40종: 4개 카테고리 × 각 10종)
 * - 최대 10개 슬롯 배치 (MAX_PLACED_SLOTS = 10)
 * - 기본 제공 아이템: 아장아장 크로키 강아지(living_room_dog) 1종만 초기 무료 보유
 * - 모든 설명은 15자 이내 감성적인 1줄로 구성
 */
(function (global) {
  const PetFocus = (global.PetFocus = global.PetFocus || {});

  const MAX_PLACED_SLOTS = 10;
  const ABSOLUTE_MAX_SLOTS = 30;
  const MAX_OWNED_PER_ITEM = 3;
  const SLOT_EXPANSION_TIERS = [
    { step: 1, from: 10, to: 12, delta: 2, cost: 50 },
    { step: 2, from: 12, to: 14, delta: 2, cost: 100 },
    { step: 3, from: 14, to: 16, delta: 2, cost: 150 },
    { step: 4, from: 16, to: 18, delta: 2, cost: 200 },
    { step: 5, from: 18, to: 20, delta: 2, cost: 250 },
    { step: 6, from: 20, to: 22, delta: 2, cost: 300 },
    { step: 7, from: 22, to: 24, delta: 2, cost: 350 },
    { step: 8, from: 24, to: 26, delta: 2, cost: 400 },
    { step: 9, from: 26, to: 28, delta: 2, cost: 450 },
    { step: 10, from: 28, to: 30, delta: 2, cost: 500 }
  ];

  const SHOP_CATEGORIES = [
    { id: "all", label: "전체", icon: "" },
    { id: "pet", label: "동물", icon: "🐾" },
    { id: "pet_goods", label: "펫 용품", icon: "🧸" },
    { id: "furniture", label: "가구·조명", icon: "💡" },
    { id: "decor", label: "식물·데코", icon: "🪴" },
    { id: "window_view", label: "창밖", icon: "🪟" }
  ];

  const IMMERSION_BONUS_TABLE = {
    30: 2,  // 기본 18 + 보너스 2 = 20
    35: 3,  // 기본 21 + 보너스 3 = 24
    40: 4,  // 기본 24 + 보너스 4 = 28
    45: 5,  // 기본 27 + 보너스 5 = 32
    50: 8,  // 기본 30 + 보너스 8 = 38
    55: 11, // 기본 33 + 보너스 11 = 44
    60: 14  // 기본 36 + 보너스 14 = 50
  };

  function calculateRewardBreakdown(minutes, placedItemIds = [], isFirstFocusPending = false) {
    const mins = Math.max(5, Number(minutes) || 25);
    const baseBones = Math.floor(mins / 5) * 3;

    let immersionBonus = 0;
    if (mins < 30) {
      immersionBonus = 0;
    } else if (IMMERSION_BONUS_TABLE[mins] !== undefined) {
      immersionBonus = IMMERSION_BONUS_TABLE[mins];
    } else if (mins > 60) {
      immersionBonus = 14 + Math.floor((mins - 60) / 5) * 3;
    } else {
      const snapped = Math.floor(mins / 5) * 5;
      immersionBonus = IMMERSION_BONUS_TABLE[snapped] || 0;
    }

    const subtotal = baseBones + immersionBonus;
    const boostPercent = getTotalBoostPercent(placedItemIds);
    const boostBones =
      boostPercent > 0 ? Math.max(1, Math.round(subtotal * (boostPercent / 100))) : 0;
    const welcomeBonus = isFirstFocusPending ? 30 : 0;

    return {
      minutes: mins,
      baseBones,
      immersionBonus,
      subtotal,
      boostPercent,
      boostBones,
      welcomeBonus,
      totalWithExtras: subtotal + boostBones + welcomeBonus
    };
  }

  function getTotalBoostPercent(placedItemIds = []) {
    if (!Array.isArray(placedItemIds) || placedItemIds.length === 0) return 0;
    const set = new Set(
      placedItemIds
        .map((entry) => (typeof entry === "string" ? entry : entry?.itemId))
        .filter(Boolean)
    );
    return ITEMS_CATALOG.reduce((sum, item) => {
      return set.has(item.id) ? sum + (Number(item.boostPercent) || 0) : sum;
    }, 0);
  }

  function getMaxOwnedForItem(itemOrId) {
    const item = typeof itemOrId === "string" ? getItemById(itemOrId) : itemOrId;
    if (!item) return 1;
    return item.category === "window_view" ? 1 : MAX_OWNED_PER_ITEM;
  }

  function getPurchasePriceForItem(itemOrId, ownedCount = 0) {
    const item = typeof itemOrId === "string" ? getItemById(itemOrId) : itemOrId;
    if (!item) return 0;
    const basePrice = Number(item.price) || 0;
    if (ownedCount >= 1 && basePrice === 0) {
      return Number(item.duplicatePrice) || 50;
    }
    return basePrice;
  }

  const ITEMS_CATALOG = [
    /* =========================================================================
       [1. 🐾 동물 (pet) — 총 10종]
       ========================================================================= */
    {
      id: "living_room_dog",
      name: "아장아장 크로키 강아지",
      shortName: "크로키 강아지",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 0,
      boostPercent: 5,
      defaultOwned: true,
      defaultPlaced: false,
      defaultPos: { x: 196, y: 296 },
      badge: "기본 제공",
      description: "함께 집중하는 든든한 단짝",
      reactionQuote: "멍! 원하는 곳으로 나를 끌어서 옮길 수도 있어요 🐾",
      cardBg: "#F7EFE2",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(48, 46)">
            <line x1="-12" y1="4" x2="-14" y2="17" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round" />
            <line x1="-6" y1="4" x2="-4" y2="17" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round" />
            <line x1="10" y1="4" x2="8" y2="17" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round" />
            <line x1="16" y1="4" x2="18" y2="17" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round" />
            <path d="M-19 -6 C-27 -12, -29 -19, -23 -21" fill="none" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round" />
            <path d="M-20 -4 C-21 -14, -8 -16, 8 -14 C18 -13, 22 -5, 20 3 C18 8, -17 8, -20 -4 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.85" stroke-linejoin="round" />
            <g transform="translate(18, -14)">
              <circle cx="2" cy="-2" r="12.5" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.85" />
              <path d="M-5 -10 C-11 -9, -13 1, -7 4 C-3 5, -2 -3, -4 -8" fill="#EAE0D0" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round" />
              <circle cx="7" cy="-4" r="1.7" fill="#1F1E1D" />
              <ellipse cx="14" cy="-1.5" rx="2.5" ry="1.9" fill="#1F1E1D" />
              <path d="M10 2.5 Q12 5 14 2.5" fill="none" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round" />
              <ellipse cx="5" cy="1" rx="2.8" ry="1.6" fill="#F2B8A2" opacity="0.75" />
            </g>
            <path d="M10 -12 C12 -6, 16 -4, 19 -5" fill="none" stroke="#D97736" stroke-width="2" stroke-linecap="round" />
            <circle cx="16" cy="-4" r="2.2" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.1" />
          </g>
        </svg>
      `
    },
    {
      id: "window_cat",
      name: "새근새근 낮잠 고양이",
      shortName: "낮잠 고양이",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 150,
      boostPercent: 5,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 298, y: 160 },
      badge: "인기",
      description: "창가에서 낮잠 자는 하얀 냥이",
      reactionQuote: "골골골... 따스한 햇살 아래서 낮잠 자는 중 🐱 (부스트 +5%)",
      cardBg: "#F6EFE2",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <line x1="12" y1="62" x2="88" y2="62" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
          <path d="M28 62 C25 46, 38 36, 54 38 C68 39, 75 49, 72 62 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
          <path d="M31 52 C29 44, 34 37, 42 38 C48 39, 51 45, 49 52" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
          <path d="M32 41 L30 33 L37 38" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
          <path d="M42 38 L46 32 L48 40" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
          <path d="M35 46 Q37 48 39 46" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M42 46 Q44 48 46 46" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round"/>
          <line x1="26" y1="48" x2="31" y2="48" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="27" y1="51" x2="31" y2="50" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round"/>
          <path d="M70 59 C76 62, 78 69, 73 72 C69 74, 66 70, 68 66" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round" fill="none"/>
          <text x="58" y="30" fill="#D97736" font-size="10" font-weight="700" font-family="sans-serif">z</text>
          <text x="65" y="23" fill="#D97736" font-size="12" font-weight="700" font-family="sans-serif">Z</text>
        </svg>
      `
    },
    {
      id: "tuxedo_cat",
      name: "새근새근 까만 고양이",
      shortName: "까만 고양이",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 150,
      boostPercent: 5,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 224, y: 160 },
      badge: "인기",
      description: "창가에서 낮잠 자는 까만 냥이",
      reactionQuote: "골골골... 따스한 햇살 아래서 낮잠 자는 까만 고양이 🐈‍⬛ (부스트 +5%)",
      cardBg: "#F3F1EE",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <line x1="12" y1="62" x2="88" y2="62" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
          <path d="M28 62 C25 46, 38 36, 54 38 C68 39, 75 49, 72 62 Z" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
          <path d="M31 52 C29 44, 34 37, 42 38 C48 39, 51 45, 49 52" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
          <path d="M32 41 L30 33 L37 38" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
          <path d="M42 38 L46 32 L48 40" fill="#2E2C2A" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
          <path d="M35 46 Q37 48 39 46" stroke="#FEF9F1" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M42 46 Q44 48 46 46" stroke="#FEF9F1" stroke-width="1.7" stroke-linecap="round"/>
          <line x1="26" y1="48" x2="31" y2="48" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="27" y1="51" x2="31" y2="50" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round"/>
          <path d="M70 59 C76 62, 78 69, 73 72 C69 74, 66 70, 68 66" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round" fill="none"/>
          <text x="58" y="30" fill="#D97736" font-size="10" font-weight="700" font-family="sans-serif">z</text>
          <text x="65" y="23" fill="#D97736" font-size="12" font-weight="700" font-family="sans-serif">Z</text>
        </svg>
      `
    },
    {
      id: "hamster_friend",
      name: "해바라기씨 햄스터",
      shortName: "해바라기 햄스터",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 120,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 105, y: 159 },
      badge: "동물 친구",
      description: "해바라기씨 오물대는 햄스터",
      reactionQuote: "오물오물... 볼주머니 가득 응원하는 햄스터 🐹 (부스트 +4%)",
      cardBg: "#F8F1E3",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <line x1="20" y1="62" x2="80" y2="62" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
          <path d="M36 62 C34 46, 40 34, 50 34 C60 34, 66 46, 64 62 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="41" cy="36" r="4" fill="#F3E5D0" stroke="#1F1E1D" stroke-width="1.8"/>
          <circle cx="59" cy="36" r="4" fill="#F3E5D0" stroke="#1F1E1D" stroke-width="1.8"/>
          <circle cx="45" cy="44" r="1.6" fill="#1F1E1D"/>
          <circle cx="55" cy="44" r="1.6" fill="#1F1E1D"/>
          <ellipse cx="41" cy="47" rx="2.5" ry="1.5" fill="#F2B8A2" opacity="0.8"/>
          <ellipse cx="59" cy="47" rx="2.5" ry="1.5" fill="#F2B8A2" opacity="0.8"/>
          <path d="M47 51 L50 47 L53 51 Z" fill="#1F1E1D"/>
        </svg>
      `
    },
    {
      id: "cockatiel_bird",
      name: "노래하는 왕관앵무",
      shortName: "왕관앵무",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 120,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 158, y: 90.5 },
      badge: "신규",
      description: "발그레한 볼터치 왕관앵무",
      reactionQuote: "짹짹! 집중 잘하고 있어? 🦜 (부스트 +4%)",
      cardBg: "#FAF2E3",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <line x1="26" y1="62" x2="74" y2="62" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round"/>
          <g transform="translate(50, 62)">
            <path d="M2 -6 L7 5 L2 4 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round"/>
            <path d="M-9 0 C-12 -11, -9 -22, 0 -22 C8 -22, 11 -11, 7 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.8" stroke-linejoin="round"/>
            <path d="M-2 -15 C4 -14, 7 -7, 3 -2" fill="none" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
            <circle cx="-2" cy="-26" r="8.5" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.8"/>
            <path d="M-3 -34 C-5 -42, -1 -46, 3 -44 M-1 -34 C0 -40, 4 -42, 7 -40" fill="none" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round"/>
            <circle cx="-5" cy="-27" r="1.5" fill="#1F1E1D"/>
            <circle cx="-2" cy="-24" r="2.6" fill="#E8845B" opacity="0.88"/>
            <path d="M-10 -27 L-15 -25 L-10 -23 Z" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round"/>
            <line x1="-3" y1="0" x2="-3" y2="2" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round"/>
            <line x1="3" y1="0" x2="3" y2="2" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round"/>
          </g>
        </svg>
      `
    },
    {
      id: "welsh_corgi",
      name: "뒤뚱뒤뚱 아기 오리",
      shortName: "아기 오리",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 150,
      boostPercent: 5,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 135, y: 350 },
      badge: "인기",
      description: "뒤뚱뒤뚱 포근한 아기 오리",
      reactionQuote: "꽥꽥! 같이 천천히 집중해 봐요 🐥 (부스트 +5%)",
      cardBg: "#FBF5DF",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 58)">
            <path d="M-6 0 L-8 3 M-10 3 L-4 3" stroke="#E08B43" stroke-width="2" stroke-linecap="round"/>
            <path d="M5 0 L6 3 M3 3 L9 3" stroke="#E08B43" stroke-width="2" stroke-linecap="round"/>
            <path d="M-15 -7 C-19 -11, -18 -14, -13 -12 C-9 -17, 6 -18, 12 -11 C16 -5, 13 0, 2 0 C-9 0, -14 -2, -15 -7 Z" fill="#FBE8A6" stroke="#1F1E1D" stroke-width="1.75" stroke-linejoin="round"/>
            <path d="M-6 -10 C1 -11, 6 -7, 4 -3 C0 -1, -6 -3, -6 -10 Z" fill="#F5DA82" stroke="#1F1E1D" stroke-width="1.45" stroke-linejoin="round"/>
            <g transform="translate(9, -20)">
              <path d="M-1 -8.5 C-1 -12, 2 -12.5, 2.5 -9.5" fill="none" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
              <circle cx="0" cy="0" r="8.8" fill="#FBE8A6" stroke="#1F1E1D" stroke-width="1.75"/>
              <path d="M7.8 -1.5 C12.8 -2.2, 14.2 0.2, 13.5 1.8 C12.5 3.4, 8.2 3.2, 7.2 1.8 Z" fill="#F0A054" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round"/>
              <circle cx="3.2" cy="-1.6" r="1.45" fill="#1F1E1D"/>
              <circle cx="2.8" cy="-2.1" r="0.45" fill="#FFFFFF"/>
              <ellipse cx="1.2" cy="1.8" rx="2.1" ry="1.15" fill="#F2B8A2" opacity="0.85"/>
            </g>
          </g>
        </svg>
      `
    },
    {
      id: "little_turtle",
      name: "느긋한 꼬마 거북이",
      shortName: "꼬마 거북이",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 90,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 245, y: 392 },
      badge: "힐링",
      description: "느긋하게 걷는 꼬마 거북이",
      reactionQuote: "천천히 가도 괜찮아 🐢 (부스트 +3%)",
      cardBg: "#EEF3E6",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(48, 56)">
            <ellipse cx="-12" cy="-2" rx="4" ry="2.2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7"/>
            <ellipse cx="10" cy="-2" rx="4" ry="2.2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7"/>
            <path d="M-18 -4 L-23 -3 L-18 -6 Z" fill="#1F1E1D"/>
            <path d="M14 -9 C21 -12, 24 -9, 23 -5 C22 -2, 16 -3, 14 -5" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round"/>
            <circle cx="20" cy="-8" r="1.2" fill="#1F1E1D"/>
            <path d="M-18 -4 C-18 -18, 16 -18, 16 -4 Z" fill="#DFECC6" stroke="#1F1E1D" stroke-width="1.85" stroke-linejoin="round"/>
            <path d="M-19 -4 L17 -4" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
            <path d="M-6 -14 L4 -14 L8 -8 L4 -4 L-6 -4 L-10 -8 Z" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round"/>
            <line x1="-6" y1="-14" x2="-9" y2="-16.5" stroke="#1F1E1D" stroke-width="1.3"/>
            <line x1="4" y1="-14" x2="7" y2="-16.5" stroke="#1F1E1D" stroke-width="1.3"/>
          </g>
        </svg>
      `
    },
    {
      id: "hedgehog_friend",
      name: "밤샘 아기 부엉이",
      shortName: "아기 부엉이",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 110,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 224, y: 22.5 },
      badge: "동물 친구",
      description: "창틀에서 밤새 지키는 부엉이",
      reactionQuote: "부엉~ 오늘 집중도 응원할게요 🦉 (부스트 +4%)",
      cardBg: "#F3EDE4",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 58)">
            <path d="M-4.5 0 L-5 2.5 M-6.5 2.2 L-3 2.2" stroke="#D89D52" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M4.5 0 L5 2.5 M3 2.2 L6.5 2.2" stroke="#D89D52" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M-11 -20 L-13 -28 L-6 -24 Z" fill="#CDB498" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round"/>
            <path d="M11 -20 L13 -28 L6 -24 Z" fill="#CDB498" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round"/>
            <path d="M-13.5 -9 C-14.5 -20, -8.5 -26.5, 0 -26.5 C8.5 -26.5, 14.5 -20, 13.5 -9 C12.8 -1.5, 7.5 0.5, 0 0.5 C-7.5 0.5, -12.8 -1.5, -13.5 -9 Z" fill="#D8C2A8" stroke="#1F1E1D" stroke-width="1.75" stroke-linejoin="round"/>
            <path d="M-8.5 -3.5 C-9.5 -10.5, -5.5 -14, 0 -14 C5.5 -14, 9.5 -10.5, 8.5 -3.5 C7.5 -0.2, -7.5 -0.2, -8.5 -3.5 Z" fill="#FEF9F1"/>
            <path d="M-3.5 -9.5 Q-2 -8 -0.5 -9.5 M1 -9.5 Q2.5 -8 4 -9.5 M-1.5 -5.8 Q0 -4.3 1.5 -5.8" fill="none" stroke="#B69B7F" stroke-width="1.2" stroke-linecap="round"/>
            <path d="M-13.2 -13 C-16.5 -9, -15.5 -3.5, -11.5 -2.5" fill="#C4AA8D" stroke="#1F1E1D" stroke-width="1.55" stroke-linecap="round"/>
            <path d="M13.2 -13 C16.5 -9, 15.5 -3.5, 11.5 -2.5" fill="#C4AA8D" stroke="#1F1E1D" stroke-width="1.55" stroke-linecap="round"/>
            <circle cx="-4.8" cy="-17.5" r="4.6" fill="#FAF2E4" stroke="#1F1E1D" stroke-width="1.4"/>
            <circle cx="4.8" cy="-17.5" r="4.6" fill="#FAF2E4" stroke="#1F1E1D" stroke-width="1.4"/>
            <circle cx="-4.6" cy="-17.5" r="1.8" fill="#1F1E1D"/>
            <circle cx="-5.1" cy="-18.1" r="0.55" fill="#FFFFFF"/>
            <circle cx="4.6" cy="-17.5" r="1.8" fill="#1F1E1D"/>
            <circle cx="4.1" cy="-18.1" r="0.55" fill="#FFFFFF"/>
            <polygon points="-2,-14.8 2,-14.8 0,-12.2" fill="#EBA64B" stroke="#1F1E1D" stroke-width="1.1" stroke-linejoin="round"/>
            <ellipse cx="-8.2" cy="-13.6" rx="1.7" ry="0.95" fill="#F2B8A2" opacity="0.8"/>
            <ellipse cx="8.2" cy="-13.6" rx="1.7" ry="0.95" fill="#F2B8A2" opacity="0.8"/>
          </g>
        </svg>
      `
    },
    {
      id: "white_rabbit",
      name: "깡총깡총 하얀 토끼",
      shortName: "하얀 토끼",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 100,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 278, y: 345 },
      badge: "동물 친구",
      description: "긴 귀 쫑긋 깡총 하얀 토끼",
      reactionQuote: "깡총! 오늘도 화이팅 🐰 (부스트 +3%)",
      cardBg: "#FAF4EE",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(48, 60)">
            <circle cx="-16" cy="-6" r="4.2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7"/>
            <path d="M-14 0 C-16 -12, -8 -20, 4 -18 C13 -17, 17 -9, 14 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.8" stroke-linejoin="round"/>
            <circle cx="9" cy="-16" r="8.5" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.8"/>
            <path d="M5 -23 C2 -35, 6 -39, 8 -24" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round"/>
            <path d="M10 -23 C11 -36, 16 -38, 14 -23" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round"/>
            <circle cx="12.5" cy="-17" r="1.4" fill="#1F1E1D"/>
            <ellipse cx="11" cy="-14" rx="2" ry="1.1" fill="#F2B8A2" opacity="0.85"/>
            <circle cx="17.2" cy="-15.5" r="1.2" fill="#E8845B"/>
          </g>
        </svg>
      `
    },
    {
      id: "goldfish_bowl",
      name: "유리 어항 속 금붕어",
      shortName: "어항 속 금붕어",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 80,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 312, y: 160 },
      badge: "관상용",
      description: "어항 속 유유히 헤엄치는 친구",
      reactionQuote: "뻐끔... 집중력이 맑아져요 🐠 (부스트 +3%)",
      cardBg: "#EAF3F7",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 62)">
            <path d="M-12 0 L12 0 M-14 -27 C-21 -21, -21 -6, -12 0 L12 0 C21 -6, 21 -21, 14 -27 Z" fill="#F3FAFD" stroke="#1F1E1D" stroke-width="1.8" stroke-linejoin="round"/>
            <ellipse cx="0" cy="-27" rx="14" ry="3.2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.75"/>
            <path d="M-16 -19 Q-8 -21 0 -19 T16 -19" fill="none" stroke="#689EB3" stroke-width="1.3" stroke-linecap="round"/>
            <g transform="translate(1, -11)">
              <path d="M-7 0 L-12 -4 L-11 4 Z" fill="#D97736" stroke="#1F1E1D" stroke-width="1.3" stroke-linejoin="round"/>
              <ellipse cx="0" cy="0" rx="6.8" ry="4.2" fill="#D97736" stroke="#1F1E1D" stroke-width="1.45"/>
              <circle cx="3.5" cy="-1" r="1" fill="#1F1E1D"/>
            </g>
            <circle cx="5" cy="-22" r="1.5" fill="none" stroke="#689EB3" stroke-width="1.2"/>
          </g>
        </svg>
      `
    },
    {
      id: "lovebird_pair",
      name: "알콩달콩 미니 앵무새",
      shortName: "미니 앵무새",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 190,
      boostPercent: 6,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 170, y: 92 },
      badge: "인기",
      description: "코랄·노랑 쫑쫑 앵무새 한 쌍",
      reactionQuote: "짹짹♪ 복숭아빛·연노랑 미니 앵무새 한 쌍이 알콩달콩 응원해요 🦜 (부스트 +6%)",
      cardBg: "#FAF0E8",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 58)">
            <line x1="-30" y1="0" x2="30" y2="0" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round"/>
            <!-- 왼쪽: 복숭아 코랄 미니 앵무새 (오른쪽을 바라봄) -->
            <g transform="translate(-12, 0)">
              <path d="M-8 -4 L-14 4 L-9 5 L-4 -1 Z" fill="#F29E84" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round"/>
              <path d="M-8 -1 C-11 -9, -8 -20, 0 -21 C7 -21, 10 -12, 8 -3 C6 0, -5 1, -8 -1 Z" fill="#F6B7A2" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round"/>
              <path d="M-1 -17 C4 -17, 7 -11, 6 -4 C3 -1, -2 -2, -2 -8 C-2 -13, -3 -16, -1 -17 Z" fill="#FFF4E6"/>
              <path d="M-6 -12 C-1 -12, 1 -7, -1 -2 C-4 -1, -8 -4, -6 -12 Z" fill="#F1A086" stroke="#1F1E1D" stroke-width="1.4" stroke-linejoin="round"/>
              <path d="M8 -14 C11 -14, 12.5 -11.5, 11 -9.5 C9.5 -9, 7.5 -10, 7 -11.5 Z" fill="#F2BD63" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round"/>
              <circle cx="3.2" cy="-13.5" r="1.45" fill="#1F1E1D"/>
              <ellipse cx="4.8" cy="-10.5" rx="1.8" ry="1" fill="#F2967C" opacity="0.82"/>
            </g>
            <!-- 오른쪽: 연노랑 미니 앵무새 (왼쪽을 바라봄) -->
            <g transform="translate(12, 0)">
              <path d="M8 -4 L14 4 L9 5 L4 -1 Z" fill="#F2D272" stroke="#1F1E1D" stroke-width="1.5" stroke-linejoin="round"/>
              <path d="M8 -1 C11 -9, 8 -20, 0 -21 C-7 -21, -10 -12, -8 -3 C-6 0, 5 1, 8 -1 Z" fill="#FBE79C" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round"/>
              <path d="M1 -17 C-4 -17, -7 -11, -6 -4 C-3 -1, 2 -2, 2 -8 C2 -13, 3 -16, 1 -17 Z" fill="#FFFDF2"/>
              <path d="M6 -12 C1 -12, -1 -7, 1 -2 C4 -1, 8 -4, 6 -12 Z" fill="#F4D87B" stroke="#1F1E1D" stroke-width="1.4" stroke-linejoin="round"/>
              <path d="M-8 -14 C-11 -14, -12.5 -11.5, -11 -9.5 C-9.5 -9, -7.5 -10, -7 -11.5 Z" fill="#F0A554" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round"/>
              <circle cx="-3.2" cy="-13.5" r="1.45" fill="#1F1E1D"/>
              <ellipse cx="-4.8" cy="-10.5" rx="1.8" ry="1" fill="#F2B39C" opacity="0.85"/>
            </g>
          </g>
        </svg>
      `
    },
    {
      id: "fennec_fox",
      name: "포동포동 아기 판다",
      shortName: "아기 판다",
      category: "pet",
      categoryLabel: "🐾 동물",
      zoneLabel: "반려동물",
      price: 185,
      boostPercent: 6,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 148, y: 342 },
      badge: "신규",
      description: "대나무 잎을 오물오물 먹는 아기 판다",
      reactionQuote: "오물오물! 대나무 잎을 들고 방긋 웃는 아기 판다 🐼 (부스트 +6%)",
      cardBg: "#F4F6F2",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 64) scale(1.24)">
            <path d="M-12.4 -8.2 C-13.2 -15.4, -8.4 -19.8, 0 -19.8 C8.4 -19.8, 13.2 -15.4, 12.4 -8.2 C11.6 -2.2, 7.6 0, 0 0 C-7.6 0, -11.6 -2.2, -12.4 -8.2 Z" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.6"/>
            <path d="M-11.8 -12.8 C-10.6 -17.4, -6.4 -19.8, 0 -19.8 C6.4 -19.8, 10.6 -17.4, 11.8 -12.8 C8.2 -10.8, 4.0 -10.2, 0 -10.2 C-4.0 -10.2, -8.2 -10.8, -11.8 -12.8 Z" fill="#35302D"/>
            <ellipse cx="-8.4" cy="-3.4" rx="4.6" ry="3.5" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5"/>
            <ellipse cx="8.4" cy="-3.4" rx="4.6" ry="3.5" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5"/>
            <circle cx="-9.8" cy="-36.2" r="4.2" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5"/>
            <circle cx="9.8" cy="-36.2" r="4.2" fill="#35302D" stroke="#1F1E1D" stroke-width="1.5"/>
            <ellipse cx="0" cy="-27.2" rx="13.2" ry="11.6" fill="#FBF8F1" stroke="#1F1E1D" stroke-width="1.65"/>
            <ellipse cx="-5.4" cy="-26.8" rx="3.2" ry="3.9" transform="rotate(16 -5.4 -26.8)" fill="#35302D"/>
            <ellipse cx="5.4" cy="-26.8" rx="3.2" ry="3.9" transform="rotate(-16 5.4 -26.8)" fill="#35302D"/>
            <circle cx="-5.9" cy="-27.7" r="0.92" fill="#FFFDF8"/>
            <circle cx="4.7" cy="-27.7" r="0.92" fill="#FFFDF8"/>
          </g>
        </svg>
      `
    },

    /* =========================================================================
       [2. 🧸 펫 용품 (pet_goods) — 총 10종 (기존 5종 + 신규 5종)]
       ========================================================================= */
    {
      id: "beige_cushion",
      name: "폭신폭신 베이지 방석",
      shortName: "베이지 방석",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 80,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 238, y: 318 },
      badge: "방석",
      description: "낮잠을 부르는 폭신한 방석",
      reactionQuote: "폭신한 방석 위에서 낮잠 잘 준비 중 🧶",
      cardBg: "#F5ECE0",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <ellipse cx="50" cy="50" rx="34" ry="15" fill="#F3E5D0" stroke="#1F1E1D" stroke-width="2"/>
          <ellipse cx="50" cy="48" rx="27" ry="10.5" fill="#FAF2E4" stroke="#1F1E1D" stroke-width="1.3" stroke-dasharray="3 2"/>
          <path d="M24 47 C34 55, 66 55, 76 47" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
          <path d="M43 44 Q50 48 57 44" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
      `
    },
    {
      id: "tennis_ball",
      name: "통통 테니스공",
      shortName: "통통 테니스공",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 45,
      boostPercent: 2,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 106, y: 325 },
      badge: "장난감",
      description: "톡 건드리면 구르는 연두 공",
      reactionQuote: "통통! 데구르르 테니스공 장난감 🎾 (집중 부스트 +2%)",
      cardBg: "#EEF3E3",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="50" cy="42" r="16" fill="#DCE9B8" stroke="#1F1E1D" stroke-width="2"/>
          <path d="M38 32 C45 38, 45 46, 38 52" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round" fill="none"/>
          <path d="M62 32 C55 38, 55 46, 62 52" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round" fill="none"/>
          <path d="M28 48 Q31 42 34 45" stroke="#D97736" stroke-width="1.5" stroke-linecap="round" fill="none"/>
        </svg>
      `
    },
    {
      id: "ceramic_bowl",
      name: "원목 2구 식기대",
      shortName: "원목 2구 식기대",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 60,
      boostPercent: 2,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 72, y: 304 },
      badge: "식기",
      description: "사료와 물이 나란히 담긴 원목 식기",
      reactionQuote: "사료와 맑은 물이 나란히 담긴 원목 2구 식기대 🥣 (부스트 +2%)",
      cardBg: "#EFECE6",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 46) scale(1.42)">
            <path d="M-22 -4.6 H22 V6.8 H18.2 V0.8 H-18.2 V6.8 H-22 Z" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.55" stroke-linejoin="round"/>
            <path d="M-19.3 -5.0 L-1.5 -5.0 L-3.1 0.5 C-3.9 2.1, -16.9 2.1, -17.7 0.5 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round"/>
            <ellipse cx="-10.4" cy="-5.0" rx="8.9" ry="2.6" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.35"/>
            <circle cx="-14.4" cy="-5.7" r="1.75" fill="#C88E56" stroke="#1F1E1D" stroke-width="0.9"/>
            <circle cx="-10.4" cy="-6.8" r="1.9" fill="#B57840" stroke="#1F1E1D" stroke-width="0.9"/>
            <circle cx="-6.4" cy="-5.6" r="1.75" fill="#D9A46C" stroke="#1F1E1D" stroke-width="0.9"/>
            <path d="M1.5 -5.0 L19.3 -5.0 L17.7 0.5 C16.9 2.1, 3.9 2.1, 3.1 0.5 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round"/>
            <ellipse cx="10.4" cy="-5.0" rx="8.9" ry="2.6" fill="#DFF0F8" stroke="#1F1E1D" stroke-width="1.35"/>
            <path d="M5.4 -5.0 Q7.9 -5.9 10.4 -5.0 T15.4 -5.0" stroke="#5A9DB8" stroke-width="1.15" stroke-linecap="round" fill="none"/>
          </g>
        </svg>
      `
    },
    {
      id: "wall_wood_branch",
      name: "포근한 벽면 나뭇가지",
      shortName: "벽면 나뭇가지",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 80,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 306, y: 88 },
      badge: "신규",
      description: "새들이 쉬는 벽면 나뭇가지",
      reactionQuote: "왕관앵무가 날아와 포근하게 쉬어가는 벽면 나뭇가지 🌿 (부스트 +3%)",
      cardBg: "#EFF3E5",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 38)">
            <ellipse cx="32" cy="1" rx="3.6" ry="8.2" fill="#D8C3A5" stroke="#1F1E1D" stroke-width="1.8"/>
            <path d="M32 -4 C14 -4.4, -10 -4.2, -29 -3.6 C-33.5 -3.4, -33.5 1.8, -29 2.2 C-10 2.6, 14 3.4, 32 5.8 Z" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.85" stroke-linejoin="round"/>
            <line x1="-18" y1="-0.8" x2="12" y2="-0.2" stroke="#1F1E1D" stroke-width="1.15" stroke-linecap="round" opacity="0.55"/>
            <path d="M-9 2.3 C-14 8.5, -21 11.8, -27 12.6" fill="none" stroke="#1F1E1D" stroke-width="1.75" stroke-linecap="round"/>
            <path d="M9 2.8 C5 8.5, 0 12.2, -5 13.8" fill="none" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round"/>
            <path d="M-27 12.6 C-34 14.5, -34 7.5, -27.5 6.8 C-22.5 6.2, -21.8 11.2, -27 12.6 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.55"/>
            <path d="M-16 9.8 C-20.5 15.2, -14.2 19.2, -11.5 13.4 C-9.8 9.6, -13 7.8, -16 9.8 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.5"/>
            <path d="M-5 13.8 C-9.2 19.5, -1.2 21.5, 1.2 15.2 C2.4 11.5, -2.5 10.2, -5 13.8 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.55"/>
          </g>
        </svg>
      `
    },
    {
      id: "yarn_ball",
      name: "포근 털실 뭉치",
      shortName: "털실 뭉치",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 40,
      boostPercent: 2,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 288, y: 332 },
      badge: "장난감",
      description: "앞발로 톡톡 구르는 털실 공",
      reactionQuote: "톡톡 굴리면 실이 풀리는 포근 털실 뭉치 🧶 (부스트 +2%)",
      cardBg: "#F9ECE4",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="48" cy="42" r="16" fill="#F5C7B0" stroke="#1F1E1D" stroke-width="2"/>
          <path d="M36 35 C44 32, 54 38, 58 48" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
          <path d="M35 46 C43 42, 52 46, 56 54" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
          <path d="M44 27 C52 33, 56 41, 52 52" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
          <path d="M60 52 C66 56, 72 52, 76 56" stroke="#1F1E1D" stroke-width="1.8" stroke-linecap="round" fill="none"/>
        </svg>
      `
    },
    {
      id: "wooden_bird_perch",
      name: "원목 새 횃대",
      shortName: "원목 새 횃대",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 85,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 244, y: 274 },
      badge: "신규",
      description: "새들이 쉬어가는 원목 횃대",
      reactionQuote: "왕관앵무가 날아와 앉기 좋아하는 원목 새 횃대예요 🦜 (부스트 +3%)",
      cardBg: "#F5ECE0",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 68)">
            <ellipse cx="0" cy="-2" rx="19" ry="4.2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.8"/>
            <line x1="0" y1="-4" x2="0" y2="-48" stroke="#1F1E1D" stroke-width="2.2" stroke-linecap="round"/>
            <rect x="-23" y="-52" width="46" height="4.8" rx="2.4" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.8"/>
            <line x1="-13" y1="-33" x2="0" y2="-27" stroke="#1F1E1D" stroke-width="1.85" stroke-linecap="round"/>
            <path d="M15 -47.2 L15 -40" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round"/>
            <circle cx="15" cy="-38" r="2.5" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.35"/>
          </g>
        </svg>
      `
    },
    {
      id: "mini_cat_tower",
      name: "미니 원목 캣타워",
      shortName: "미니 캣타워",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 130,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 64, y: 318 },
      badge: "인기",
      description: "고양이가 좋아하는 원목 타워",
      reactionQuote: "고양이가 좋아하는 3단 원목 캣타워 🐾",
      cardBg: "#F6EFE4",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 72) scale(0.68)">
            <rect x="-36" y="-6" width="72" height="6" rx="2.5" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="2.2"/>
            <rect x="-20" y="-23" width="6.5" height="17" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="2"/>
            <rect x="-34" y="-28" width="34" height="5.5" rx="2.5" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="2.1"/>
            <rect x="13.5" y="-54.5" width="7" height="48.5" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="2"/>
            <line x1="13.5" y1="-44" x2="20.5" y2="-41" stroke="#1F1E1D" stroke-width="1.5"/>
            <line x1="13.5" y1="-34" x2="20.5" y2="-31" stroke="#1F1E1D" stroke-width="1.5"/>
            <line x1="13.5" y1="-24" x2="20.5" y2="-21" stroke="#1F1E1D" stroke-width="1.5"/>
            <rect x="0" y="-60" width="34" height="5.5" rx="2.5" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="2.1"/>
            <rect x="-15" y="-88" width="6.5" height="60" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="2"/>
            <path d="M-31 -94 L7 -94 L4 -88 L-28 -88 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="2.1" stroke-linejoin="round"/>
            <rect x="-33" y="-96" width="42" height="4.2" rx="2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="2"/>
            <line x1="27" y1="-54.5" x2="27" y2="-44" stroke="#1F1E1D" stroke-width="1.6"/>
            <circle cx="27" cy="-41" r="3.4" fill="#E99A7E" stroke="#1F1E1D" stroke-width="1.6"/>
          </g>
        </svg>
      `
    },
    {
      id: "cozy_tent_house",
      name: "아늑한 텐트 숨숨집",
      shortName: "텐트 숨숨집",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 110,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 312, y: 326 },
      badge: "숨숨집",
      description: "포근하게 쏙 들어가는 텐트",
      reactionQuote: "아늑하게 쏙 들어가 쉬는 인디언 텐트 ⛺",
      cardBg: "#F7EFE6",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 68) scale(0.88)">
            <line x1="-29" y1="0" x2="5" y2="-58" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
            <line x1="29" y1="0" x2="-5" y2="-58" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
            <line x1="0" y1="0" x2="0" y2="-60" stroke="#1F1E1D" stroke-width="1.8" stroke-linecap="round"/>
            <polygon points="0,-51 -30,0 30,0" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
            <polygon points="0,-25 -13,0 13,0" fill="#EAE0D0" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round"/>
            <ellipse cx="0" cy="-1.5" rx="12" ry="3.2" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.5"/>
          </g>
        </svg>
      `
    },
    {
      id: "carrot_nosework_mat",
      name: "노즈워크 당근 매트",
      shortName: "당근 매트",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 75,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 145, y: 318 },
      badge: "놀이",
      description: "코로 킁킁 당근을 찾는 포근 매트",
      reactionQuote: "킁킁~ 폭신한 텃밭 매트에서 당근을 찾아요 🥕 (부스트 +3%)",
      cardBg: "#F7EFE4",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 56)">
            <rect x="-28" y="-8" width="56" height="14" rx="5" fill="#E8D8C3" stroke="#1F1E1D" stroke-width="1.8"/>
            <rect x="-24" y="-6" width="48" height="8" rx="3" fill="#D5BC9B" stroke="#1F1E1D" stroke-width="1.3"/>
            <path d="M-15 -6 L-12 -15 L-9 -6 Z" fill="#F28D49" stroke="#1F1E1D" stroke-width="1.3"/>
            <path d="M-5 -5 L-2 -15 L1 -5 Z" fill="#F28D49" stroke="#1F1E1D" stroke-width="1.3"/>
            <path d="M6 -6 L9 -15 L12 -6 Z" fill="#F28D49" stroke="#1F1E1D" stroke-width="1.3"/>
            <path d="M15 -5 L18 -14 L21 -5 Z" fill="#F28D49" stroke="#1F1E1D" stroke-width="1.3"/>
          </g>
        </svg>
      `
    },
    {
      id: "feather_tumbler_toy",
      name: "깃털 오뚝이 장난감",
      shortName: "깃털 오뚝이",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 85,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 224, y: 326 },
      badge: "놀이",
      description: "톡 치면 살랑이는 원목 깃털 장난감",
      reactionQuote: "톡! 깃털 오뚝이가 살랑살랑 흔들려요 🪶 (부스트 +3%)",
      cardBg: "#F5EFE6",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 62)">
            <path d="M-12 -2 C-12 -11, 12 -11, 12 -2 C12 2, -12 2, -12 -2 Z" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.8"/>
            <path d="M0 -9 C-1 -20, 2 -30, 0 -39" stroke="#1F1E1D" stroke-width="1.7" stroke-linecap="round"/>
            <path d="M0 -39 C-7 -44, -6 -52, 0 -54 C6 -52, 7 -44, 0 -39 Z" fill="#F5C7B0" stroke="#1F1E1D" stroke-width="1.5"/>
          </g>
        </svg>
      `
    },
    {
      id: "fabric_pet_tunnel",
      name: "패브릭 펫 터널",
      shortName: "패브릭 터널",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 115,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 185, y: 360 },
      badge: "숨숨집",
      description: "쏙 들어가 빼꼼 내미는 포근 터널",
      reactionQuote: "쏙 들어가 빼꼼 얼굴을 내미는 포근한 패브릭 터널 🐾 (부스트 +4%)",
      cardBg: "#F4EDE2",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 56)">
            <path d="M-24 -24 H22 A10 12 0 0 1 22 0 H-24 Z" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.8"/>
            <ellipse cx="-24" cy="-12" rx="8.5" ry="12" fill="#52463C" stroke="#1F1E1D" stroke-width="1.8"/>
          </g>
        </svg>
      `
    },
    {
      id: "hamster_wheel",
      name: "우드 햄스터 쳇바퀴",
      shortName: "햄스터 쳇바퀴",
      category: "pet_goods",
      categoryLabel: "🧸 펫 용품",
      zoneLabel: "펫 용품",
      price: 75,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 118, y: 160 },
      badge: "신규",
      description: "빙글빙글 돌아가는 미니 쳇바퀴",
      reactionQuote: "빙글빙글 신나게 달리는 우드 쳇바퀴 🐹",
      cardBg: "#F4EDE1",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 66)">
            <rect x="-20" y="-4.5" width="40" height="4.5" rx="2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.8"/>
            <path d="M-11 -4.5 L0 -26 L11 -4.5" fill="none" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
            <g transform="translate(0, -26)">
              <circle cx="0" cy="0" r="19" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.9"/>
              <circle cx="0" cy="0" r="15" fill="none" stroke="#E9DAC6" stroke-width="1.6"/>
              <line x1="-15" y1="0" x2="15" y2="0" stroke="#1F1E1D" stroke-width="1.35"/>
              <line x1="0" y1="-15" x2="0" y2="15" stroke="#1F1E1D" stroke-width="1.35"/>
              <circle cx="0" cy="0" r="2.8" fill="#D97736" stroke="#1F1E1D" stroke-width="1.45"/>
            </g>
          </g>
        </svg>
      `
    },

    /* =========================================================================
       [3. 💡 가구·조명 (furniture) — 총 10종 (기존 2종 + 신규 8종)]
       ========================================================================= */
    {
      id: "stand_lamp",
      name: "따뜻한 스탠드 조명",
      shortName: "스탠드 조명",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 110,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 336, y: 266 },
      badge: "무드등",
      description: "거실을 비추는 웜톤 스탠드",
      reactionQuote: "은은한 온기를 더해주는 우드 스탠드 조명 💡 (부스트 +4%)",
      cardBg: "#F6EBDD",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="50" cy="28" r="18" fill="#F9E5C2" opacity="0.65"/>
          <path d="M38 18 L62 18 L67 34 L33 34 Z" fill="#FFF7E8" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
          <path d="M47 34 Q50 39 53 34" stroke="#D97736" stroke-width="1.8" fill="#F6B962"/>
          <line x1="56" y1="34" x2="56" y2="41" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round"/>
          <circle cx="56" cy="42" r="1.5" fill="#1F1E1D"/>
          <line x1="50" y1="34" x2="50" y2="65" stroke="#1F1E1D" stroke-width="2.2" stroke-linecap="round"/>
          <ellipse cx="50" cy="66" rx="14" ry="3.5" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="2"/>
        </svg>
      `
    },
    {
      id: "mini_bookshelf",
      name: "원목 미니 책꽂이",
      shortName: "미니 책꽂이",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 90,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 64, y: 244 },
      badge: "가구",
      description: "차분한 독서 무드 원목 책꽂이",
      reactionQuote: "차분한 독서 무드를 만들어주는 원목 미니 책꽂이 📚 (부스트 +3%)",
      cardBg: "#F4ECE1",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="26" y="48" width="48" height="7" rx="2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="32" y1="55" x2="30" y2="64" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
          <line x1="68" y1="55" x2="70" y2="64" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
          <rect x="31" y="24" width="9" height="24" rx="1.5" fill="#DFECC6" stroke="#1F1E1D" stroke-width="1.8"/>
          <rect x="40" y="20" width="10" height="28" rx="1.5" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.8"/>
          <rect x="52" y="23" width="9" height="25" rx="1.5" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.8" transform="rotate(8 52 23)"/>
        </svg>
      `
    },
    {
      id: "cloud_wall_lamp",
      name: "몽글 구름 벽조명",
      shortName: "구름 벽조명",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 120,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 68, y: 96 },
      badge: "벽조명",
      description: "벽면을 비추는 구름 무드등",
      reactionQuote: "몽글몽글 구름 뒤로 은은한 온기가 번져요 ☁️ (부스트 +4%)",
      cardBg: "#FAF1E2",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <ellipse cx="50" cy="40" rx="28" ry="18" fill="#F9E5C2" opacity="0.7"/>
          <g transform="translate(50, 42)">
            <path d="M-16 9 L15 9 C21 9, 24 3, 19 -1 C20 -8, 12 -12, 7 -8 C4 -15, -7 -15, -10 -7 C-17 -8, -22 -2, -19 4 C-22 6, -20 9, -16 9 Z" fill="#FFF3C8" stroke="#1F1E1D" stroke-width="1.85" stroke-linejoin="round"/>
            <path d="M-6 1 Q-4 3 -2 1" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round"/>
            <path d="M3 1 Q5 3 7 1" fill="none" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round"/>
            <ellipse cx="-8" cy="2.5" rx="1.8" ry="1" fill="#F2B8A2" opacity="0.8"/>
            <ellipse cx="9" cy="2.5" rx="1.8" ry="1" fill="#F2B8A2" opacity="0.8"/>
          </g>
        </svg>
      `
    },
    {
      id: "crescent_mood_lamp",
      name: "초승달 무드등",
      shortName: "초승달 무드등",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 100,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 250, y: 160 },
      badge: "무드등",
      description: "밤하늘을 담은 초승달 조명",
      reactionQuote: "초승달 무드등이 밤하늘처럼 포근하게 빛나요 🌙 (부스트 +3%)",
      cardBg: "#FAF0DF",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="50" cy="40" r="20" fill="#F9E5C2" opacity="0.65"/>
          <g transform="translate(50, 58)">
            <rect x="-11" y="-4" width="22" height="4" rx="1.8" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.75"/>
            <path d="M2 -29 C-11 -29, -15 -11, 2 -5 C-5 -10, -4 -23, 2 -29 Z" fill="#FFE79B" stroke="#1F1E1D" stroke-width="1.8" stroke-linejoin="round"/>
            <circle cx="6" cy="-18" r="1.8" fill="#F4C065"/>
          </g>
        </svg>
      `
    },
    {
      id: "mushroom_stand_lamp",
      name: "버섯 단스탠드",
      shortName: "버섯 단스탠드",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 95,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 48, y: 160 },
      badge: "조명",
      description: "동글동글 귀여운 버섯 조명",
      reactionQuote: "동글한 버섯 단스탠드를 따뜻하게 켰어요 🍄 (부스트 +3%)",
      cardBg: "#F8EEE0",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="50" cy="36" r="19" fill="#F9E5C2" opacity="0.65"/>
          <g transform="translate(50, 58)">
            <path d="M-7 0 L-5 -14 L5 -14 L7 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.8" stroke-linejoin="round"/>
            <path d="M-16 -14 C-16 -27, 16 -27, 16 -14 Z" fill="#FFECB8" stroke="#1F1E1D" stroke-width="1.85" stroke-linejoin="round"/>
            <line x1="6" y1="-14" x2="6" y2="-9" stroke="#1F1E1D" stroke-width="1.3" stroke-linecap="round"/>
            <circle cx="6" cy="-8" r="1.4" fill="#D97736"/>
          </g>
        </svg>
      `
    },
    {
      id: "starlight_garland",
      name: "빈티지 캠핑 랜턴",
      shortName: "캠핑 랜턴",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 115,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 310, y: 365 },
      badge: "무드등",
      description: "따뜻한 심지 빛 캠핑 랜턴",
      reactionQuote: "빈티지 캠핑 랜턴에 따뜻한 호롱 불빛이 켜졌어요 🏮 (부스트 +4%)",
      cardBg: "#FAF1E1",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 64)">
            <path d="M-9 -34 C-9 -44, 9 -44, 9 -34" fill="none" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round"/>
            <circle cx="0" cy="-35.5" r="2.2" fill="#D49A5A" stroke="#1F1E1D" stroke-width="1.4"/>
            <path d="M-12 -28 C-10 -34, 10 -34, 12 -28 Z" fill="#D8A774" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round"/>
            <rect x="-10" y="-28" width="20" height="20" rx="3" fill="#FFF4D1" stroke="#1F1E1D" stroke-width="1.65"/>
            <line x1="-10" y1="-28" x2="-10" y2="-8" stroke="#1F1E1D" stroke-width="1.5"/>
            <line x1="10" y1="-28" x2="10" y2="-8" stroke="#1F1E1D" stroke-width="1.5"/>
            <line x1="0" y1="-12" x2="0" y2="-8" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
            <path d="M0 -22.5 C3.5 -18.5, 4 -13.5, 0 -12.5 C-4 -13.5, -3.5 -18.5, 0 -22.5 Z" fill="#F4A84B" stroke="#1F1E1D" stroke-width="1.25" stroke-linejoin="round"/>
            <path d="M0 -19.5 C1.6 -17.2, 1.8 -14.5, 0 -14 C-1.8 -14.5, -1.6 -17.2, 0 -19.5 Z" fill="#FFF3B8"/>
            <path d="M-13 -8 L13 -8 L11 0 L-11 0 Z" fill="#C9925D" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round"/>
          </g>
        </svg>
      `
    },
    {
      id: "cozy_single_sofa",
      name: "포근 1인용 소파",
      shortName: "1인용 소파",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 150,
      boostPercent: 5,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 86, y: 274 },
      badge: "가구",
      description: "푹신하게 기대는 패브릭 소파",
      reactionQuote: "폭신폭신 기대어 쉬기 좋은 패브릭 1인용 소파 🛋️ (부스트 +5%)",
      cardBg: "#F6ECE1",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 62)">
            <line x1="-18" y1="-6" x2="-20" y2="0" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
            <line x1="18" y1="-6" x2="20" y2="0" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
            <rect x="-20" y="-36" width="40" height="24" rx="9" fill="#F5EBDC" stroke="#1F1E1D" stroke-width="1.85"/>
            <rect x="-25" y="-23" width="9" height="17" rx="4.5" fill="#EAE0D0" stroke="#1F1E1D" stroke-width="1.75"/>
            <rect x="16" y="-23" width="9" height="17" rx="4.5" fill="#EAE0D0" stroke="#1F1E1D" stroke-width="1.75"/>
            <rect x="-16" y="-15" width="32" height="9" rx="4" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.75"/>
            <rect x="-9" y="-26" width="11" height="11" rx="3" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.5" transform="rotate(-10 -3 -20)"/>
          </g>
        </svg>
      `
    },
    {
      id: "wooden_tea_table",
      name: "원목 소품 데스크",
      shortName: "소품 데스크",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 105,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 192, y: 344 },
      badge: "가구",
      description: "소품을 올리는 원목 데스크",
      reactionQuote: "작은 조명과 소품을 2~3개 나란히 올려둘 수 있는 원목 소품 데스크 🪵 (부스트 +3%)",
      cardBg: "#F5EDE1",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 58)">
            <line x1="-26" y1="-21" x2="-24" y2="-3" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round"/>
            <line x1="26" y1="-21" x2="24" y2="-3" stroke="#1F1E1D" stroke-width="1.65" stroke-linecap="round"/>
            <line x1="-28" y1="-9" x2="28" y2="-9" stroke="#CBB597" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="-31" y1="-21" x2="-33" y2="1" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
            <line x1="31" y1="-21" x2="33" y2="1" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round"/>
            <rect x="-36" y="-26" width="72" height="5.2" rx="2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.8"/>
            <line x1="-22" y1="-23.4" x2="22" y2="-23.4" stroke="#C9B394" stroke-width="1.15" stroke-linecap="round"/>
          </g>
        </svg>
      `
    },
    {
      id: "mini_fireplace",
      name: "미니 벽난로",
      shortName: "미니 벽난로",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 145,
      boostPercent: 5,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 256, y: 296 },
      badge: "조명",
      description: "따뜻한 불빛이 일렁이는 미니 벽난로",
      reactionQuote: "타닥타닥~ 따뜻한 불빛이 일렁이는 미니 벽난로 🔥 (부스트 +5%)",
      cardBg: "#F7EDE2",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 62) scale(1.08)">
            <rect x="-25" y="-34" width="50" height="34" rx="2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.65"/>
            <rect x="-28" y="-39" width="56" height="5.5" rx="2" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.65"/>
            <rect x="-27.5" y="-3.2" width="55" height="3.2" rx="1.4" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.5"/>
            <path d="M-12.5 -3.2 L-12.5 -16.5 A12.5 12.5 0 0 1 12.5 -16.5 L12.5 -3.2 Z" fill="#5C3B24" stroke="#1F1E1D" stroke-width="1.5"/>
            <line x1="-8" y1="-5.2" x2="7.5" y2="-9.6" stroke="#A6744C" stroke-width="3.2" stroke-linecap="round"/>
            <line x1="-7.5" y1="-9.6" x2="8" y2="-5.2" stroke="#8C5E3C" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M0 -24 C-4.8 -19, -5.5 -13, 0 -10.5 C5.5 -13, 4.8 -19, 0 -24 Z" fill="#FF8C32" stroke="#1F1E1D" stroke-width="1.15"/>
            <path d="M0 -19.5 C-2.4 -16.5, -2.6 -13, 0 -11.4 C2.6 -13, 2.4 -16.5, 0 -19.5 Z" fill="#FFD56B"/>
          </g>
        </svg>
      `
    },
    {
      id: "rattan_basket",
      name: "포근한 펫 코트",
      shortName: "펫 코트",
      category: "furniture",
      categoryLabel: "💡 가구·조명",
      zoneLabel: "가구·조명",
      price: 70,
      boostPercent: 2,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 316, y: 375 },
      badge: "휴식",
      description: "쿠션이 얹힌 포근한 펫 코트",
      reactionQuote: "폭신한 쿠션이 얹힌 펫 코트! 동물 친구가 올라가 쉬러 와요 🛏️ (부스트 +2%)",
      cardBg: "#F5EDE1",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 56)">
            <line x1="-22" y1="-11" x2="-22" y2="-2" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round"/>
            <line x1="22" y1="-11" x2="22" y2="-2" stroke="#1F1E1D" stroke-width="1.9" stroke-linecap="round"/>
            <path d="M-28 -8 L-22 -18 L22 -18 L28 -8 Z" fill="#EFE5D6" stroke="#1F1E1D" stroke-width="1.8" stroke-linejoin="round"/>
            <path d="M-21 -15 L21 -15" stroke="#D5C5AE" stroke-width="1.15" stroke-dasharray="3 2.5" stroke-linecap="round"/>
            <path d="M8 -15 C9 -21, 18 -22, 22 -17 C24 -14, 22 -10, 15 -10 C10 -10, 7 -12, 8 -15 Z" fill="#F8EDE0" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round"/>
            <path d="M12 -15.5 Q15.5 -14 18.5 -15.5" fill="none" stroke="#C8B69E" stroke-width="1.15" stroke-linecap="round"/>
            <rect x="-29" y="-9.5" width="58" height="3.2" rx="1.6" fill="#D8C3A5" stroke="#1F1E1D" stroke-width="1.7"/>
            <line x1="-25" y1="-6.3" x2="-26" y2="1" stroke="#1F1E1D" stroke-width="2.1" stroke-linecap="round"/>
            <line x1="25" y1="-6.3" x2="26" y2="1" stroke="#1F1E1D" stroke-width="2.1" stroke-linecap="round"/>
          </g>
        </svg>
      `
    },

    /* =========================================================================
       [4. 🪴 식물·데코 (decor) — 총 10종 (기존 2종 + 신규 8종)]
       ========================================================================= */
    {
      id: "monstera_pot",
      name: "싱그러운 몬스테라 화분",
      shortName: "몬스테라 화분",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 65,
      boostPercent: 2,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 73, y: 160 },
      badge: "식물",
      description: "거실에 생기를 주는 반려 식물",
      reactionQuote: "싱그러운 몬스테라 화분 🌱 (집중 부스트 +2%)",
      cardBg: "#EBF1E2",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 71) scale(0.96)">
            <path d="M-11 -23 L11 -23 L7.5 0 L-7.5 0 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round"/>
            <rect x="-13" y="-27" width="26" height="4.2" rx="1.2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.6"/>
            <path d="M0 -27 C-1 -39, -6 -48, -12 -55" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
            <path d="M0 -27 C0 -41, 1 -51, 0 -62" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
            <path d="M0 -27 C2 -38, 7 -47, 13 -54" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
            <path d="M-12 -55 C-18 -58, -19 -50, -13 -48 C-8 -46, -7 -52, -12 -55 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.45"/>
            <path d="M-7 -42 C-13 -44, -14 -37, -8 -36 C-4 -35, -3 -40, -7 -42 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.4"/>
            <path d="M0 -62 C-4 -68, 4 -68, 3 -61 C2 -56, -2 -57, 0 -62 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.45"/>
            <path d="M13 -54 C19 -57, 19 -49, 13 -47 C8 -46, 8 -52, 13 -54 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.45"/>
            <path d="M7 -40 C13 -42, 13 -35, 8 -34 C4 -33, 3 -38, 7 -40 Z" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.4"/>
          </g>
        </svg>
      `
    },
    {
      id: "wall_clock",
      name: "빈티지 아날로그 벽시계",
      shortName: "빈티지 벽시계",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 85,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 304, y: 92 },
      badge: "인테리어",
      description: "고요히 시간을 담은 벽시계",
      reactionQuote: "고요한 시간을 담아내는 빈티지 아날로그 벽시계 🕰️ (부스트 +3%)",
      cardBg: "#F5F0E6",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="50" cy="40" r="21" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="2"/>
          <circle cx="50" cy="40" r="17" fill="none" stroke="#E6DEC8" stroke-width="1.2"/>
          <line x1="50" y1="23" x2="50" y2="26" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round"/>
          <line x1="50" y1="54" x2="50" y2="57" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round"/>
          <line x1="33" y1="40" x2="36" y2="40" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round"/>
          <line x1="64" y1="40" x2="67" y2="40" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round"/>
          <polyline points="50,29 50,40 58,44" stroke="#1F1E1D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="50" cy="40" r="2" fill="#D97736"/>
        </svg>
      `
    },
    {
      id: "mini_cactus_pot",
      name: "미니 선인장 화분",
      shortName: "미니 선인장",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 55,
      boostPercent: 2,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 144, y: 160 },
      badge: "식물",
      description: "창가에 어울리는 미니 선인장",
      reactionQuote: "분홍 꽃이 피어난 동글동글 미니 선인장 화분 🌵 (부스트 +2%)",
      cardBg: "#EEF3E4",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 62)">
            <path d="M-9 -14 L9 -14 L6.5 0 L-6.5 0 Z" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.8" stroke-linejoin="round"/>
            <rect x="-10.5" y="-17.5" width="21" height="3.5" rx="1.2" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.75"/>
            <ellipse cx="0" cy="-26" rx="7.5" ry="10.5" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.8"/>
            <circle cx="6.5" cy="-28.5" r="3.4" fill="#CFE0BC" stroke="#1F1E1D" stroke-width="1.65"/>
            <circle cx="0" cy="-37" r="2.8" fill="#E99A7E" stroke="#1F1E1D" stroke-width="1.5"/>
            <line x1="-2.5" y1="-28" x2="-3.5" y2="-29" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round"/>
            <line x1="2.5" y1="-23" x2="3.5" y2="-24" stroke="#1F1E1D" stroke-width="1.2" stroke-linecap="round"/>
          </g>
        </svg>
      `
    },
    {
      id: "tulip_glass_vase",
      name: "행잉 아이비 화분",
      shortName: "행잉 아이비",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 75,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 86, y: 58 },
      badge: "식물",
      description: "벽면에 걸리는 행잉 아이비",
      reactionQuote: "초록빛 아이비 줄기가 산들바람에 살랑여요 🌿 (부스트 +3%)",
      cardBg: "#EFF5EB",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 42)">
            <circle cx="0" cy="-24" r="2.2" fill="#1F1E1D"/>
            <line x1="0" y1="-22" x2="-9" y2="-8" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round"/>
            <line x1="0" y1="-22" x2="9" y2="-8" stroke="#1F1E1D" stroke-width="1.35" stroke-linecap="round"/>
            <path d="M-11 -8 L11 -8 L8 5 C7 7, -7 7, -8 5 Z" fill="#E6C9B0" stroke="#1F1E1D" stroke-width="1.7" stroke-linejoin="round"/>
            <path d="M-8 -7 C-14 2, -16 14, -12 24" fill="none" stroke="#4D6B3B" stroke-width="1.45" stroke-linecap="round"/>
            <path d="M0 -6 C-2 5, 2 16, 0 26" fill="none" stroke="#4D6B3B" stroke-width="1.45" stroke-linecap="round"/>
            <path d="M8 -7 C14 3, 15 13, 11 22" fill="none" stroke="#4D6B3B" stroke-width="1.45" stroke-linecap="round"/>
            <ellipse cx="-14" cy="4" rx="4.5" ry="2.6" transform="rotate(-24 -14 4)" fill="#C3DCA9" stroke="#1F1E1D" stroke-width="1.25"/>
            <ellipse cx="-12" cy="15" rx="4.2" ry="2.4" transform="rotate(20 -12 15)" fill="#D3E8BC" stroke="#1F1E1D" stroke-width="1.25"/>
            <ellipse cx="2" cy="11" rx="4.4" ry="2.5" transform="rotate(-18 2 11)" fill="#C3DCA9" stroke="#1F1E1D" stroke-width="1.25"/>
            <ellipse cx="-1" cy="21" rx="4" ry="2.3" transform="rotate(18 -1 21)" fill="#D3E8BC" stroke="#1F1E1D" stroke-width="1.25"/>
            <ellipse cx="14" cy="5" rx="4.4" ry="2.5" transform="rotate(26 14 5)" fill="#D3E8BC" stroke="#1F1E1D" stroke-width="1.25"/>
            <ellipse cx="11" cy="16" rx="4" ry="2.3" transform="rotate(-20 11 16)" fill="#C3DCA9" stroke="#1F1E1D" stroke-width="1.25"/>
          </g>
        </svg>
      `
    },
    {
      id: "croquis_frame",
      name: "크로키 풍경 액자",
      shortName: "크로키 액자",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 85,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 312, y: 128 },
      badge: "액자",
      description: "연필 선으로 그린 풍경 액자",
      reactionQuote: "연필 선으로 고요한 언덕과 해를 담아낸 풍경 액자 🖼️ (부스트 +3%)",
      cardBg: "#F5EFE4",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 42)">
            <path d="M-7 -15 L0 -21 L7 -15" fill="none" stroke="#1F1E1D" stroke-width="1.35"/>
            <circle cx="0" cy="-21" r="1.4" fill="#1F1E1D"/>
            <rect x="-18" y="-15" width="36" height="28" rx="2.5" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.85"/>
            <rect x="-14" y="-11" width="28" height="20" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.4"/>
            <circle cx="6" cy="-4" r="3.4" fill="#F4C065" stroke="#1F1E1D" stroke-width="1.35"/>
            <path d="M-14 7 Q-6 -2 2 5 T14 4 L14 9 L-14 9 Z" fill="#DFECC6" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round"/>
          </g>
        </svg>
      `
    },
    {
      id: "aroma_candle",
      name: "따뜻한 아로마 캔들",
      shortName: "아로마 캔들",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 65,
      boostPercent: 2,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 168, y: 92 },
      badge: "향초",
      description: "은은한 향기의 미니 아로마 초",
      reactionQuote: "따스한 촛불과 함께 은은한 아로마 향기가 퍼져요 🕯️ (부스트 +2%)",
      cardBg: "#FAF1E2",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="50" cy="30" r="15" fill="#F9E5C2" opacity="0.65"/>
          <g transform="translate(50, 58)">
            <rect x="-10" y="-2.5" width="20" height="2.5" rx="1" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.6"/>
            <rect x="-8" y="-18" width="16" height="15.5" rx="2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.8"/>
            <rect x="-5" y="-12.5" width="10" height="5.5" rx="1" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.25"/>
            <line x1="0" y1="-18" x2="0" y2="-20.5" stroke="#1F1E1D" stroke-width="1.4" stroke-linecap="round"/>
            <path d="M0 -28 C-3.2 -24, -2.5 -20.5, 0 -20.5 C2.5 -20.5, 3.2 -24, 0 -28 Z" fill="#FFB347" stroke="#1F1E1D" stroke-width="1.35" stroke-linejoin="round"/>
          </g>
        </svg>
      `
    },
    {
      id: "cozy_dreamcatcher",
      name: "포근 드림캐처",
      shortName: "포근 드림캐처",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 80,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 332, y: 66 },
      badge: "월행잉",
      description: "좋은 꿈을 모으는 드림캐처",
      reactionQuote: "깃털이 살랑이며 좋은 기운과 집중력을 모아줘요 🪶 (부스트 +3%)",
      cardBg: "#F7EFE6",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 38)">
            <line x1="0" y1="-22" x2="0" y2="-15" stroke="#1F1E1D" stroke-width="1.5" stroke-linecap="round"/>
            <circle cx="0" cy="-4" r="11" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.8"/>
            <polygon points="0,-12 7,-4 0,4 -7,-4" fill="none" stroke="#1F1E1D" stroke-width="1.2"/>
            <circle cx="0" cy="-4" r="2.2" fill="#D97736"/>
            <path d="M-6 6 L-6 13 C-9 17, -9 22, -6 25 C-3 22, -3 17, -6 13 Z" fill="#F6D5C1" stroke="#1F1E1D" stroke-width="1.4"/>
            <path d="M0 7 L0 15 C-3.2 20, -3.2 25, 0 28 C3.2 25, 3.2 20, 0 15 Z" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.4"/>
            <path d="M6 6 L6 13 C3 17, 3 22, 6 25 C9 22, 9 17, 6 13 Z" fill="#DFECC6" stroke="#1F1E1D" stroke-width="1.4"/>
          </g>
        </svg>
      `
    },
    {
      id: "mini_desk_calendar",
      name: "감성 미니 달력",
      shortName: "감성 미니 달력",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 60,
      boostPercent: 2,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 214, y: 92 },
      badge: "데코",
      description: "오늘을 기록하는 미니 달력",
      reactionQuote: "하루하루 소중한 집중을 기록하는 감성 탁상 달력 📅 (부스트 +2%)",
      cardBg: "#F6EFE4",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 58)">
            <polygon points="-13,0 13,0 16,-4 -10,-4" fill="#E9DAC6" stroke="#1F1E1D" stroke-width="1.6" stroke-linejoin="round"/>
            <rect x="-13" y="-23" width="26" height="23" rx="2" fill="#FEF9F1" stroke="#1F1E1D" stroke-width="1.85"/>
            <path d="M-13 -17 L13 -17" stroke="#1F1E1D" stroke-width="1.5"/>
            <line x1="-7" y1="-25.5" x2="-7" y2="-20.5" stroke="#1F1E1D" stroke-width="1.8" stroke-linecap="round"/>
            <line x1="0" y1="-25.5" x2="0" y2="-20.5" stroke="#1F1E1D" stroke-width="1.8" stroke-linecap="round"/>
            <line x1="7" y1="-25.5" x2="7" y2="-20.5" stroke="#1F1E1D" stroke-width="1.8" stroke-linecap="round"/>
            <text x="0" y="-5" text-anchor="middle" fill="#D97736" font-size="11" font-weight="800" font-family="sans-serif">24</text>
          </g>
        </svg>
      `
    },
    {
      id: "glass_terrarium",
      name: "작은 숲 테라리움",
      shortName: "작은 숲 테라리움",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 95,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 102, y: 318 },
      badge: "식물",
      description: "아기 도마뱀 두 마리와 나비가 쉬어가는 작은 숲 테라리움",
      reactionQuote: "식물등 아래 아기 도마뱀 두 마리와 나비가 쉬어가는 작은 숲 테라리움 🌿 (부스트 +3%)",
      cardBg: "#ECF3F0",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 61) scale(0.72)">
            <line x1="-36.5" y1="-14" x2="-38.5" y2="-2.2" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round"/>
            <line x1="36.5" y1="-14" x2="38.5" y2="-2.2" stroke="#1F1E1D" stroke-width="1.6" stroke-linecap="round"/>
            <line x1="-42.2" y1="-14" x2="-45.2" y2="0" stroke="#1F1E1D" stroke-width="2.0" stroke-linecap="round"/>
            <line x1="42.2" y1="-14" x2="45.2" y2="0" stroke="#1F1E1D" stroke-width="2.0" stroke-linecap="round"/>
            <rect x="-47" y="-56.5" width="94" height="42.5" rx="3.2" fill="#F1F9F5" stroke="#1F1E1D" stroke-width="2.1"/>
          </g>
        </svg>
      `
    },
    {
      id: "tall_olive_tree",
      name: "키 큰 올리브 나무",
      shortName: "올리브 나무",
      category: "decor",
      categoryLabel: "🪴 식물·데코",
      zoneLabel: "식물·데코",
      price: 115,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      defaultPos: { x: 330, y: 298 },
      badge: "인기",
      description: "거실에 여유를 더하는 키 큰 화분",
      reactionQuote: "산들바람에 올리브 잎이 사르르 살랑여요 🫒 (부스트 +4%)",
      cardBg: "#EEF2E6",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g transform="translate(50, 72) scale(0.76)">
            <path d="M-13 -24 L13 -24 L9.5 0 L-9.5 0 Z" fill="#E6B89C" stroke="#1F1E1D" stroke-width="2" stroke-linejoin="round"/>
            <rect x="-15" y="-28" width="30" height="4.5" rx="1.4" fill="#F2CEB8" stroke="#1F1E1D" stroke-width="2"/>
            <path d="M0 -28 C-1 -44, 2 -58, 0 -74" stroke="#1F1E1D" stroke-width="2.4" stroke-linecap="round"/>
            <ellipse cx="-11" cy="-68" rx="9" ry="4.6" transform="rotate(-24 -11 -68)" fill="#A9BE94" stroke="#1F1E1D" stroke-width="1.6"/>
            <ellipse cx="11" cy="-70" rx="9" ry="4.6" transform="rotate(24 11 -70)" fill="#B8CCA4" stroke="#1F1E1D" stroke-width="1.6"/>
            <ellipse cx="0" cy="-80" rx="8.5" ry="4.8" fill="#9BB385" stroke="#1F1E1D" stroke-width="1.6"/>
          </g>
        </svg>
      `
    },

    /* =========================================================================
       [5. 🪟 창밖 풍경 (window_view) — 상점 구매 10종 (2열 × 5줄, 전용 1슬롯 교체형)]
       ========================================================================= */
    {
      id: "view_sunny_clouds",
      name: "뭉게구름 맑은 날",
      shortName: "뭉게구름",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 50,
      boostPercent: 2,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "birds",
      badge: "인기",
      description: "햇살과 구름이 흐르는 하늘",
      reactionQuote: "따뜻한 햇살이 창가를 넘어 거실 바닥까지 쏟아져요 ☀️ (부스트 +2%)",
      cardBg: "#FCF2E4",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbSunnyGrad" x1="0.8" y1="0" x2="0.2" y2="1">
              <stop offset="0%" stop-color="#D8EAF5"/>
              <stop offset="38%" stop-color="#F5E2C8"/>
              <stop offset="76%" stop-color="#FCEFD9"/>
              <stop offset="100%" stop-color="#FEF9EE"/>
            </linearGradient>
            <radialGradient id="thumbSunnyHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#FFE69E" stop-opacity="0.88"/>
              <stop offset="48%" stop-color="#FFD480" stop-opacity="0.34"/>
              <stop offset="100%" stop-color="#FCEFD9" stop-opacity="0"/>
            </radialGradient>
            <clipPath id="thumbSunnyClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbSunnyGrad)"/>
          <g clip-path="url(#thumbSunnyClip)">
            <circle cx="65" cy="24" r="15" fill="url(#thumbSunnyHalo)"/>
            <circle cx="65" cy="24" r="5.8" fill="#FBD07A" stroke="#E08B3C" stroke-width="0.9"/>
            <polygon points="62,28 25,52 25,62 65,31" fill="#FFF2C4" opacity="0.42"/>
            <path d="M24 61 Q44 56 60 60 T76 59 L76 66 L24 66 Z" fill="#E3D7C3" opacity="0.45"/>
            <path d="M55 34 C55 32, 58 31, 59.5 32.5 C61 30.5, 65 31, 66 33.2 C67.5 33.2, 68 35, 66 35.5 L56 35.5 C54.5 35.5, 54.5 34, 55 34 Z" fill="#FFFFFF" opacity="0.72"/>
            <path d="M31 36 C31 32, 36 31, 38 33 C40 29, 47 30, 48 34 C51 34, 52 38, 48 39 L32 39 C29 39, 29 36, 31 36 Z" fill="#FFFFFF" stroke="#B8A99A" stroke-width="1" stroke-linejoin="round"/>
            <path d="M52 52 C52 49, 56 48, 58 50 C60 47, 65 48, 66 51 C68 51, 69 54, 66 55 L53 55 C51 55, 51 52, 52 52 Z" fill="#FFFFFF" stroke="#C2B4A5" stroke-width="0.95" stroke-linejoin="round"/>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.5"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.5"/>
        </svg>
      `
    },
    {
      id: "view_gentle_rain",
      name: "촉촉한 빗줄기",
      shortName: "촉촉한 비",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 70,
      boostPercent: 3,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "rain",
      badge: "힐링",
      description: "차분한 연필 빗줄기가 내려요",
      reactionQuote: "창밖으로 촉촉한 빗줄기가 사선으로 내려요 🌧️ (부스트 +3%)",
      cardBg: "#EEF2F5",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbRainGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#9EB0BD"/>
              <stop offset="50%" stop-color="#C5D2DA"/>
              <stop offset="100%" stop-color="#E7EDF0"/>
            </linearGradient>
            <clipPath id="thumbRainClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbRainGrad)"/>
          <g clip-path="url(#thumbRainClip)">
            <path d="M24 60 Q45 55 62 59 T76 58 L76 66 L24 66 Z" fill="#8D9FA9" opacity="0.38"/>
            <rect x="24" y="54" width="52" height="12" fill="#FFFFFF" opacity="0.26"/>
            <line x1="35" y1="19" x2="30" y2="33" stroke="#4D606C" stroke-width="1.3" stroke-linecap="round"/>
            <line x1="45" y1="22" x2="41" y2="34" stroke="#6B7E8A" stroke-width="0.95" stroke-linecap="round" opacity="0.65"/>
            <line x1="62" y1="19" x2="57" y2="32" stroke="#4D606C" stroke-width="1.3" stroke-linecap="round"/>
            <line x1="70" y1="25" x2="65" y2="38" stroke="#5D707C" stroke-width="1.1" stroke-linecap="round"/>
            <line x1="39" y1="45" x2="34" y2="58" stroke="#4D606C" stroke-width="1.3" stroke-linecap="round"/>
            <line x1="60" y1="46" x2="55" y2="59" stroke="#5D707C" stroke-width="1.15" stroke-linecap="round"/>
            <ellipse cx="42" cy="49" rx="1.4" ry="2.1" fill="#FFFFFF" fill-opacity="0.78" stroke="#6E8290" stroke-width="0.6"/>
            <ellipse cx="67" cy="48" rx="1.2" ry="1.8" fill="#FFFFFF" fill-opacity="0.75" stroke="#6E8290" stroke-width="0.55"/>
            <ellipse cx="32" cy="29" rx="1.15" ry="1.7" fill="#FFFFFF" fill-opacity="0.72" stroke="#6E8290" stroke-width="0.55"/>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.5"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.5"/>
        </svg>
      `
    },
    {
      id: "view_cozy_snow",
      name: "포근한 함박눈",
      shortName: "함박눈",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 80,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "fire",
      badge: "겨울",
      description: "동글한 눈송이가 살랑 내려요",
      reactionQuote: "창밖으로 포근한 함박눈이 소복소복 내려요 ❄️ (부스트 +4%)",
      cardBg: "#EFF3F7",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbSnowGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#B9CDE0"/>
              <stop offset="58%" stop-color="#DCE7F2"/>
              <stop offset="100%" stop-color="#F7FAFC"/>
            </linearGradient>
            <clipPath id="thumbSnowClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbSnowGrad)"/>
          <g clip-path="url(#thumbSnowClip)">
            <path d="M24 61 C30 57, 37 57, 43 60 C50 56, 59 56, 65 60 C70 57, 73 58, 76 60 L76 66 L24 66 Z" fill="#FFFFFF"/>
            <path d="M24 61 C30 57, 37 57, 43 60 C50 56, 59 56, 65 60 C70 57, 73 58, 76 60" stroke="#C5D5E4" stroke-width="0.8"/>
            <circle cx="34" cy="24" r="2.8" fill="#FFFFFF" stroke="#8C9FB0" stroke-width="0.65"/>
            <circle cx="43" cy="33" r="1.9" fill="#FFFFFF" opacity="0.82"/>
            <circle cx="30" cy="36" r="1.2" fill="#FFFFFF" opacity="0.62"/>
            <circle cx="62" cy="24" r="2.9" fill="#FFFFFF" stroke="#8C9FB0" stroke-width="0.65"/>
            <circle cx="69" cy="34" r="1.8" fill="#FFFFFF" opacity="0.80"/>
            <circle cx="56" cy="31" r="1.15" fill="#FFFFFF" opacity="0.58"/>
            <circle cx="37" cy="50" r="2.6" fill="#FFFFFF" stroke="#8C9FB0" stroke-width="0.65"/>
            <circle cx="61" cy="51" r="2.4" fill="#FFFFFF" stroke="#8C9FB0" stroke-width="0.65"/>
            <circle cx="45" cy="46" r="1.3" fill="#FFFFFF" opacity="0.65"/>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.5"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.5"/>
        </svg>
      `
    },
    {
      id: "view_starry_night",
      name: "별빛 고요한 밤",
      shortName: "별빛 밤하늘",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 80,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "cricket",
      badge: "인기",
      description: "초승달과 별이 빛나는 밤하늘",
      reactionQuote: "은은한 먹색 밤하늘에 별빛이 반짝여요 🌙 (부스트 +4%)",
      cardBg: "#ECEAF0",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbNightGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#13182A"/>
              <stop offset="55%" stop-color="#222942"/>
              <stop offset="100%" stop-color="#3E4663"/>
            </linearGradient>
            <radialGradient id="thumbMoonHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#FFF2C2" stop-opacity="0.58"/>
              <stop offset="45%" stop-color="#F6E2A8" stop-opacity="0.22"/>
              <stop offset="100%" stop-color="#222942" stop-opacity="0"/>
            </radialGradient>
            <clipPath id="thumbNightClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbNightGrad)"/>
          <g clip-path="url(#thumbNightClip)">
            <circle cx="61" cy="26" r="13" fill="url(#thumbMoonHalo)"/>
            <path d="M63 20 C57 21, 56 29, 63 32 C59 31, 59 23, 63 20 Z" fill="#FFF3CA"/>
            <line x1="47" y1="20" x2="35" y2="27" stroke="#FFF8DE" stroke-width="1.15" stroke-linecap="round" opacity="0.88"/>
            <circle cx="35" cy="27" r="1.2" fill="#FFFDF0"/>
            <circle cx="35" cy="50" r="1.2" fill="#FFF8DC"/>
            <circle cx="44" cy="46" r="0.8" fill="#DCE4FF" opacity="0.75"/>
            <circle cx="65" cy="52" r="1.25" fill="#FFF8DC"/>
            <path d="M32 32 L33 34 L35 35 L33 36 L32 38 L31 36 L29 35 L31 34 Z" fill="#F6E2A8"/>
            <path d="M24 61 Q44 56 62 60 T76 59 L76 66 L24 66 Z" fill="#121624" opacity="0.88"/>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.6"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.6"/>
        </svg>
      `
    },
    {
      id: "view_pink_dawn",
      name: "분홍빛 새벽 여명",
      shortName: "새벽 여명",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 85,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "birds",
      badge: "감성",
      description: "연핑크 하늘에 구름이 스쳐요",
      reactionQuote: "분홍빛과 살구빛이 어우러진 포근한 새벽이에요 🌅 (부스트 +4%)",
      cardBg: "#FBEFF0",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbDawnGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#A899CE"/>
              <stop offset="34%" stop-color="#D9A8CA"/>
              <stop offset="68%" stop-color="#F6BEBE"/>
              <stop offset="100%" stop-color="#FDE8C4"/>
            </linearGradient>
            <clipPath id="thumbDawnClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbDawnGrad)"/>
          <g clip-path="url(#thumbDawnClip)">
            <circle cx="62" cy="58" r="10" fill="#FFF2CE" opacity="0.72"/>
            <path d="M33 21 L33.7 22.6 L35.3 23.3 L33.7 24.0 L33 25.6 L32.3 24.0 L30.7 23.3 L32.3 22.6 Z" fill="#FFFDF6"/>
            <circle cx="40" cy="19.5" r="0.85" fill="#FFFDF6" opacity="0.8"/>
            <path d="M27 30 C32 29.2, 41 29.2, 49 30.2 C51 30.5, 51 31.8, 48 31.9 L28 31.9 C26 31.9, 26 30.3, 27 30 Z" fill="#F8ECF6" opacity="0.65"/>
            <path d="M46 37 C52 35.8, 63 35.8, 72 37.2 C74 37.6, 74 39.2, 70 39.3 L48 39.3 C45 39.3, 45 37.4, 46 37 Z" fill="#FFF4EC" opacity="0.78"/>
            <path d="M31 48 C36 47.2, 44 47.2, 51 48.2 C53 48.5, 53 49.8, 50 49.9 L32 49.9 C30 49.9, 30 48.3, 31 48 Z" fill="#FFF7EA" opacity="0.68"/>
            <path d="M24 61 Q44 56 60 60 T76 59 L76 66 L24 66 Z" fill="#9A7A90" opacity="0.42"/>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.5"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.5"/>
        </svg>
      `
    },
    {
      id: "view_summer_leaves",
      name: "초록빛 여름 잎새",
      shortName: "여름 잎새",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 85,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "wind",
      badge: "여름",
      description: "초록 나뭇잎이 살랑 흔들려요",
      reactionQuote: "창가 모서리에 싱그러운 초록 잎새가 살랑여요 🌿 (부스트 +4%)",
      cardBg: "#EEF5EA",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbSummerGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#AED8EE"/>
              <stop offset="46%" stop-color="#D4EFE5"/>
              <stop offset="100%" stop-color="#FAFBF2"/>
            </linearGradient>
            <linearGradient id="thumbSummerRay" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#FFF8D2" stop-opacity="0.45"/>
              <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
            </linearGradient>
            <clipPath id="thumbSummerClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbSummerGrad)"/>
          <g clip-path="url(#thumbSummerClip)">
            <path d="M24 56 C28 50, 35 50, 39 54 C44 48, 54 48, 58 54 C63 50, 71 50, 76 55 L76 66 L24 66 Z" fill="#FFFFFF" opacity="0.78"/>
            <path d="M24 61 Q44 57 62 60 T76 59 L76 66 L24 66 Z" fill="#B5D4A3" opacity="0.52"/>
            <polygon points="24,16 40,14 72,66 52,66" fill="url(#thumbSummerRay)"/>
            <circle cx="44" cy="46" r="1.2" fill="#FFFCE0" opacity="0.85"/>
            <circle cx="58" cy="52" r="1.1" fill="#FFFCE0" opacity="0.8"/>
            <path d="M25 18 Q36 22 44 33" stroke="#4F6B40" stroke-width="1.3" stroke-linecap="round"/>
            <ellipse cx="32" cy="23" rx="5.5" ry="3" transform="rotate(24 32 23)" fill="#BBD9A6" stroke="#3B5231" stroke-width="0.95"/>
            <ellipse cx="41" cy="29" rx="5" ry="2.7" transform="rotate(-14 41 29)" fill="#D2E8BE" stroke="#3B5231" stroke-width="0.95"/>
            <path d="M75 17 Q66 23 60 33" stroke="#4F6B40" stroke-width="1.3" stroke-linecap="round"/>
            <ellipse cx="68" cy="23" rx="5.5" ry="3" transform="rotate(-24 68 23)" fill="#BBD9A6" stroke="#3B5231" stroke-width="0.95"/>
            <ellipse cx="60" cy="30" rx="4.8" ry="2.5" transform="rotate(18 60 30)" fill="#D2E8BE" stroke="#3B5231" stroke-width="0.95"/>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.5"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.5"/>
        </svg>
      `
    },
    {
      id: "view_cherry_blossom",
      name: "살랑이는 벚꽃",
      shortName: "살랑 벚꽃",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 90,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "wind",
      badge: "봄날",
      description: "연핑크 벚꽃잎이 흩날려요",
      reactionQuote: "창밖으로 연분홍 벚꽃잎이 살랑이며 흩날려요 🌸 (부스트 +4%)",
      cardBg: "#FCF1F4",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbBlossomGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#CBE6F9"/>
              <stop offset="44%" stop-color="#F8E4EE"/>
              <stop offset="100%" stop-color="#FFF8FA"/>
            </linearGradient>
            <clipPath id="thumbBlossomClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbBlossomGrad)"/>
          <g clip-path="url(#thumbBlossomClip)">
            <path d="M24 19 Q34 22 45 29 M31 21 Q36 17 42 16" stroke="#7A5B52" stroke-width="1.3" stroke-linecap="round"/>
            <circle cx="30" cy="21" r="4.5" fill="#F9CDD9"/>
            <circle cx="37" cy="24" r="4.1" fill="#FCE0E8"/>
            <circle cx="43" cy="28" r="3.4" fill="#F7C2D1"/>
            <circle cx="34" cy="28" r="3.2" fill="#FCE0E8"/>
            <ellipse cx="46" cy="29.5" rx="1.6" ry="1.1" transform="rotate(20 46 29.5)" fill="#F19FB5"/>
            <ellipse cx="43" cy="16" rx="1.4" ry="0.95" transform="rotate(-14 43 16)" fill="#F19FB5"/>
            <ellipse cx="63" cy="25" rx="3.4" ry="1.9" transform="rotate(-18 63 25)" fill="#F5B8C8" stroke="#C9879A" stroke-width="0.65"/>
            <ellipse cx="38" cy="52" rx="2.9" ry="1.6" transform="rotate(26 38 52)" fill="#F2AEC1" stroke="#C9879A" stroke-width="0.65"/>
            <ellipse cx="64" cy="53" rx="2.3" ry="1.3" transform="rotate(-24 64 53)" fill="#F9D0DC" stroke="#C9879A" stroke-width="0.6"/>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.5"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.5"/>
        </svg>
      `
    },
    {
      id: "view_autumn_sunset",
      name: "노을빛 가을 낙엽",
      shortName: "가을 노을",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 90,
      boostPercent: 4,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "cricket",
      badge: "가을",
      description: "노을 하늘 위로 단풍이 내려요",
      reactionQuote: "노을빛 창밖으로 가을 단풍잎이 천천히 내려요 🍁 (부스트 +4%)",
      cardBg: "#FAF0E6",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbAutumnGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#5E4B6B"/>
              <stop offset="36%" stop-color="#C96A48"/>
              <stop offset="72%" stop-color="#F0A25C"/>
              <stop offset="100%" stop-color="#FCE0A6"/>
            </linearGradient>
            <radialGradient id="thumbAutumnSun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#FFF7DC" stop-opacity="0.95"/>
              <stop offset="50%" stop-color="#FFD07C" stop-opacity="0.45"/>
              <stop offset="100%" stop-color="#F0A25C" stop-opacity="0"/>
            </radialGradient>
            <clipPath id="thumbAutumnClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbAutumnGrad)"/>
          <g clip-path="url(#thumbAutumnClip)">
            <circle cx="44" cy="54" r="15" fill="url(#thumbAutumnSun)"/>
            <circle cx="44" cy="54" r="6.8" fill="#FFF3CD" opacity="0.94"/>
            <path d="M24 58 Q42 53 60 57 T76 56 L76 66 L24 66 Z" fill="#78413A" opacity="0.52"/>
            <path d="M24 61 Q46 56 62 60 T76 59 L76 66 L24 66 Z" fill="#522B29" opacity="0.74"/>
            <g transform="translate(36, 25) rotate(-18) scale(0.75)">
              <path d="M0 -5.6 L1.3 -2.0 L4.9 -2.5 L2.3 0.4 L4.1 3.4 L0.8 2.1 L0.4 4.6 L-0.4 4.6 L-0.8 2.1 L-4.1 3.4 L-2.3 0.4 L-4.9 -2.5 L-1.3 -2.0 Z" fill="#E07432" stroke="#592818" stroke-width="0.9" stroke-linejoin="round"/>
            </g>
            <g transform="translate(62, 27) rotate(22) scale(0.8)">
              <path d="M-4.8 2.8 C-3.2 -2.6, 1.2 -5.2, 5.4 -3.6 C4.0 1.4, 0.2 4.0, -4.8 2.8 Z" fill="#E6AE46" stroke="#592818" stroke-width="0.9" stroke-linejoin="round"/>
            </g>
            <g transform="translate(63, 50) rotate(-14) scale(0.76)">
              <path d="M0 -5.6 L1.3 -2.0 L4.9 -2.5 L2.3 0.4 L4.1 3.4 L0.8 2.1 L0.4 4.6 L-0.4 4.6 L-0.8 2.1 L-4.1 3.4 L-2.3 0.4 L-4.9 -2.5 L-1.3 -2.0 Z" fill="#C6462E" stroke="#592818" stroke-width="0.9" stroke-linejoin="round"/>
            </g>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.5"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.5"/>
        </svg>
      `
    },
    {
      id: "view_after_rain_rainbow",
      name: "비 갠 뒤 무지개",
      shortName: "무지개 하늘",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 95,
      boostPercent: 5,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "birds",
      badge: "스페셜",
      description: "무지개 위로 구름이 흘러요",
      reactionQuote: "비 갠 하늘에 은은한 파스텔 무지개가 떴어요 🌈 (부스트 +5%)",
      cardBg: "#F3F6FA",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbRainbowSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#B9DCF2"/>
              <stop offset="55%" stop-color="#E4F2FA"/>
              <stop offset="100%" stop-color="#FDFBF6"/>
            </linearGradient>
            <clipPath id="thumbRainbowClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbRainbowSky)"/>
          <g clip-path="url(#thumbRainbowClip)">
            <path d="M29 24 C29 22, 33 21, 35 22.5 C37 20, 42 20.5, 43 23 C45 23, 45.5 25, 43 25.5 L30 25.5 C28 25.5, 28 24, 29 24 Z" fill="#FFFFFF" opacity="0.86"/>
            <path d="M58 28 C58 26.2, 61.5 25.5, 63 26.8 C64.5 24.8, 69 25.2, 70 27.4 C71.5 27.4, 72 29, 70 29.5 L59 29.5 C57.2 29.5, 57.2 28, 58 28 Z" fill="#FFFFFF" opacity="0.78"/>
            <g opacity="0.78">
              <path d="M27 54 A24 24 0 0 1 73 54" stroke="#F6B2B8" stroke-width="2.4" fill="none"/>
              <path d="M29.4 54 A21.6 21.6 0 0 1 70.6 54" stroke="#FACCA4" stroke-width="2.4" fill="none"/>
              <path d="M31.8 54 A19.2 19.2 0 0 1 68.2 54" stroke="#FBF0A6" stroke-width="2.4" fill="none"/>
              <path d="M34.2 54 A16.8 16.8 0 0 1 65.8 54" stroke="#C5E6BC" stroke-width="2.4" fill="none"/>
              <path d="M36.6 54 A14.4 14.4 0 0 1 63.4 54" stroke="#AEE0F2" stroke-width="2.4" fill="none"/>
              <path d="M39 54 A12 12 0 0 1 61 54" stroke="#D7C4F0" stroke-width="2.2" fill="none"/>
            </g>
            <path d="M30 55 C30 51, 35 50, 37 52 C39 49, 45 50, 46 53 C48 53, 49 56, 46 57 L31 57 C29 57, 29 55, 30 55 Z" fill="#FFFFFF" stroke="#C5C9CC" stroke-width="0.9" stroke-linejoin="round"/>
            <path d="M35 31 L35.6 32.8 L37.4 33.4 L35.6 34.0 L35 35.8 L34.4 34.0 L32.6 33.4 L34.4 32.8 Z" fill="#FFFFFF"/>
            <path d="M64 31 L64.5 32.4 L65.9 32.9 L64.5 33.4 L64 34.8 L63.5 33.4 L62.1 32.9 L63.5 32.4 Z" fill="#FFFFFF"/>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.5"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.5"/>
        </svg>
      `
    },
    {
      id: "view_firefly_night",
      name: "반딧불이 여름밤",
      shortName: "반딧불이 밤",
      category: "window_view",
      categoryLabel: "🪟 창밖",
      zoneLabel: "창밖 풍경",
      price: 100,
      boostPercent: 5,
      defaultOwned: false,
      defaultPlaced: false,
      recommendedSound: "cricket",
      badge: "스페셜",
      description: "숲빛 밤하늘에 반딧불이 반짝",
      reactionQuote: "깊은 숲빛 여름밤에 노란 반딧불이가 반짝여요 ✨ (부스트 +5%)",
      cardBg: "#E6ECEA",
      svgThumb: `
        <svg viewBox="0 0 100 80" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="thumbFireflySky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0E1924"/>
              <stop offset="55%" stop-color="#1A2E38"/>
              <stop offset="100%" stop-color="#2B4642"/>
            </linearGradient>
            <radialGradient id="thumbFireflyHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#F6FF9E" stop-opacity="0.92"/>
              <stop offset="45%" stop-color="#C8F060" stop-opacity="0.38"/>
              <stop offset="100%" stop-color="#9BD648" stop-opacity="0"/>
            </radialGradient>
            <clipPath id="thumbFireflyClip"><rect x="24" y="14" width="52" height="52" rx="3"/></clipPath>
          </defs>
          <rect x="24" y="14" width="52" height="52" rx="3" fill="url(#thumbFireflySky)"/>
          <g clip-path="url(#thumbFireflyClip)">
            <circle cx="32" cy="20" r="0.7" fill="#DCEBD8" opacity="0.6"/>
            <circle cx="44" cy="18" r="0.65" fill="#DCEBD8" opacity="0.5"/>
            <circle cx="58" cy="19" r="0.75" fill="#DCEBD8" opacity="0.58"/>
            <circle cx="69" cy="22" r="0.65" fill="#DCEBD8" opacity="0.48"/>
            <path d="M24 55 Q34 47 45 52 Q56 46 67 52 Q72 49 76 52 L76 66 L24 66 Z" fill="#1F3B39" opacity="0.86"/>
            <path d="M24 59 Q36 52 48 57 Q62 51 76 57 L76 66 L24 66 Z" fill="#0E1E1D" opacity="0.94"/>
            <circle cx="36" cy="29" r="5.6" fill="url(#thumbFireflyHalo)"/>
            <circle cx="36" cy="29" r="1.7" fill="#F2FF9C"/>
            <circle cx="62" cy="26" r="5.8" fill="url(#thumbFireflyHalo)"/>
            <circle cx="62" cy="26" r="1.8" fill="#F2FF9C"/>
            <circle cx="42" cy="50" r="5.2" fill="url(#thumbFireflyHalo)"/>
            <circle cx="42" cy="50" r="1.6" fill="#F2FF9C"/>
            <circle cx="65" cy="49" r="4.8" fill="url(#thumbFireflyHalo)"/>
            <circle cx="65" cy="49" r="1.5" fill="#F2FF9C"/>
          </g>
          <rect x="24" y="14" width="52" height="52" rx="3" stroke="#1F1E1D" stroke-width="1.9"/>
          <line x1="50" y1="14" x2="50" y2="66" stroke="#1F1E1D" stroke-width="1.6"/>
          <line x1="24" y1="40" x2="76" y2="40" stroke="#1F1E1D" stroke-width="1.6"/>
        </svg>
      `
    }
  ];

  function getItemById(id) {
    return ITEMS_CATALOG.find((item) => item.id === id) || null;
  }

  PetFocus.MAX_PLACED_SLOTS = MAX_PLACED_SLOTS;
  PetFocus.ABSOLUTE_MAX_SLOTS = ABSOLUTE_MAX_SLOTS;
  PetFocus.MAX_OWNED_PER_ITEM = MAX_OWNED_PER_ITEM;
  PetFocus.SLOT_EXPANSION_TIERS = SLOT_EXPANSION_TIERS;
  PetFocus.getMaxOwnedForItem = getMaxOwnedForItem;
  PetFocus.getPurchasePriceForItem = getPurchasePriceForItem;
  PetFocus.SHOP_CATEGORIES = SHOP_CATEGORIES;
  PetFocus.ITEMS_CATALOG = ITEMS_CATALOG;
  PetFocus.getItemById = getItemById;
  PetFocus.calculateRewardBreakdown = calculateRewardBreakdown;
  PetFocus.getTotalBoostPercent = getTotalBoostPercent;
})(window);
