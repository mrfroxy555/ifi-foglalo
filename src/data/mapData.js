/**
 * ============================================================================
 * IFI FOGLALÓ — VALÓS JÁRMI–PAPOS 3D TÉRKÉP ADATSTRUKTÚRA
 * ============================================================================
 *
 * HOGYAN MÓDOSÍTSD / TESTRESZABD A TÉRKÉPET?
 * 1. Nevek átírása:
 *    - Írd át a `name` mezőt a lenti `MAP_REGIONS` tömbben (1–10 sorszámmal).
 *    - A `labelX`, `labelY` a kártya/jelvény pozíciója a `1120 × 780`-as vásznon.
 *
 * 2. Háttérkép & régiók:
 *    - A `MAP_IMAGE_URL` (`/jarmi-papos-satellite.jpg`) a valós Papos–Jármi
 *      műholdfelvétel, amelyre a 10 szerves, határ-határral érintkező régió
 *      pontosan illeszkedik.
 *    - Minden belső határszakasz (`E.*`) pontosan ugyanazokból a pontokból áll
 *      mindkét szomszédnál (fordított sorrendben), így résmentes a térkép.
 *    - Ha új térképre cseréled, add meg minden régióhoz az `id`, `name`,
 *      `svgPath`, `labelX`, `labelY` és szimmetrikus `neighbors` mezőket.
 * ============================================================================
 */

export const MAP_VIEWBOX = '0 0 1120 780';
export const MAP_WIDTH = 1120;
export const MAP_HEIGHT = 780;
export const MAP_IMAGE_URL = '/jarmi-papos-satellite.jpg';

// Közös belső határszakaszok (mindkét szomszéd pontosan ugyanazt a szakaszt használja!)
const rev = (pts) => [...pts].reverse();

function buildPoly(...chains) {
  const pts = [];
  for (const chain of chains) {
    for (const p of chain) {
      const prev = pts[pts.length - 1];
      if (!prev || prev[0] !== p[0] || prev[1] !== p[1]) {
        pts.push(p);
      }
    }
  }
  // Remove closing duplicate if matches first
  if (pts.length > 1) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) pts.pop();
  }
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ') + ' Z';
}

// Belső határok (irányított pontsorok, szomszédnál rev(...) megfordítva)
const E = {
  // 10–7 (északi határ a Sportpálya mellett)
  e10_7: [[468, 36], [464, 92], [462, 146], [458, 198]],
  // 10–8 (nyugati vízszintes határ)
  e10_8: [[458, 198], [392, 196], [322, 200], [258, 206]],
  // 7–6 (Sportpálya és Óvoda között)
  e7_6: [[612, 192], [566, 190], [514, 194], [458, 198]],
  // 7–5 (északkeleti átmenet)
  e7_5: [[668, 178], [640, 185], [612, 192]],
  // 8–6 (Óvoda nyugati–keleti választóvonal)
  e8_6: [[458, 198], [462, 256], [464, 318]],
  // 6–5 (Papos központ és keleti rész)
  e6_5: [[612, 192], [618, 256], [606, 322]],
  // 8–9 (nyugati utca déli széle)
  e8_9: [[418, 332], [364, 334], [304, 330], [244, 336]],
  // 8–4 (rövid köztes átmenet)
  e8_4: [[464, 318], [442, 324], [418, 332]],
  // 6–4 (Óvoda és Petőfi központ között)
  e6_4: [[558, 332], [512, 324], [464, 318]],
  // 6–3 (Petőfi utca keleti sarka)
  e6_3: [[606, 322], [582, 328], [558, 332]],
  // 5–3 (keleti paposi határ)
  e5_3: [[768, 326], [718, 322], [664, 318], [606, 322]],
  // 9–4 (nyugati házsor és nyugati mezők között)
  e9_4: [[418, 332], [406, 406], [398, 484], [428, 554], [462, 604]],
  // 4–3 (Petőfi Sándor utca középső szakasza)
  e4_3: [[558, 332], [546, 386], [540, 440], [546, 492]],
  // 3–2 (Iskola északi határa)
  e3_2: [[734, 496], [676, 492], [612, 488], [546, 492]],
  // 4–2 (Petőfi Sándor utca az Iskola mellett)
  e4_2: [[546, 492], [562, 550], [568, 608]],
  // 9–1 (csatorna délnyugati sarka)
  e9_1: [[462, 604], [444, 638], [422, 672]],
  // 4–1 (Jármi északi határa)
  e4_1: [[568, 608], [514, 606], [462, 604]],
  // 2–1 (Iskola és Jármi között)
  e2_1: [[716, 624], [672, 618], [622, 612], [568, 608]],
};

// Külső körvonal-szakaszok (szerves, természetes sziluett)
const OUT = {
  r10: [[258, 206], [242, 148], [256, 92], [304, 48], [386, 32], [468, 36]],
  r7: [[468, 36], [548, 38], [616, 68], [654, 122], [668, 178]],
  r5: [[668, 178], [736, 192], [786, 232], [794, 284], [768, 326]],
  r3: [[768, 326], [778, 384], [764, 444], [734, 496]],
  r2: [[734, 496], [752, 552], [742, 594], [716, 624]],
  r1: [[716, 624], [728, 676], [698, 726], [618, 748], [512, 746], [438, 720], [422, 672]],
  r9: [[422, 672], [344, 680], [264, 650], [208, 582], [196, 492], [210, 404], [244, 336]],
  r8: [[244, 336], [224, 294], [230, 248], [258, 206]],
};

export const MAP_REGIONS = [
  {
    id: '1',
    number: 1,
    name: 'Hevesi Fejedelemség',
    svgPath: buildPoly(rev(E.e9_1), rev(E.e4_1), rev(E.e2_1), OUT.r1),
    labelX: 575,
    labelY: 678,
    neighbors: ['2', '4', '9'],
  },
  {
    id: '2',
    number: 2,
    name: 'Iskola Erőd',
    svgPath: buildPoly(rev(E.e3_2), OUT.r2, E.e2_1, rev(E.e4_2)),
    labelX: 646,
    labelY: 554,
    neighbors: ['1', '3', '4'],
  },
  {
    id: '3',
    number: 3,
    name: 'Kovács Erdészet',
    svgPath: buildPoly(rev(E.e6_3), rev(E.e5_3), OUT.r3, E.e3_2, rev(E.e4_3)),
    labelX: 656,
    labelY: 408,
    neighbors: ['2', '4', '5', '6'],
  },
  {
    id: '4',
    number: 4,
    name: 'Petőfi Kereszteződés',
    svgPath: buildPoly(rev(E.e8_4), rev(E.e6_4), E.e4_3, E.e4_2, E.e4_1, rev(E.e9_4)),
    labelX: 468,
    labelY: 468,
    neighbors: ['1', '2', '3', '6', '8', '9'],
  },
  {
    id: '5',
    number: 5,
    name: 'Bocskor Fennhatóság',
    svgPath: buildPoly(rev(E.e7_5), OUT.r5, E.e5_3, rev(E.e6_5)),
    labelX: 704,
    labelY: 274,
    neighbors: ['3', '6', '7'],
  },
  {
    id: '6',
    number: 6,
    name: 'Óvoda Bástya',
    svgPath: buildPoly(rev(E.e7_6), E.e6_5, E.e6_3, E.e6_4, rev(E.e8_6)),
    labelX: 526,
    labelY: 244,
    neighbors: ['3', '4', '5', '7', '8'],
  },
  {
    id: '7',
    number: 7,
    name: 'Sportpálya Aréna',
    svgPath: buildPoly(OUT.r7, E.e7_5, E.e7_6, rev(E.e10_7)),
    labelX: 554,
    labelY: 122,
    neighbors: ['5', '6', '10'],
  },
  {
    id: '8',
    number: 8,
    name: 'Paposi Nyugatvár',
    svgPath: buildPoly(OUT.r8, rev(E.e10_8), E.e8_6, E.e8_4, E.e8_9),
    labelX: 344,
    labelY: 266,
    neighbors: ['4', '6', '9', '10'],
  },
  {
    id: '9',
    number: 9,
    name: 'Csatorna-vidék',
    svgPath: buildPoly(OUT.r9, rev(E.e8_9), E.e9_4, E.e9_1),
    labelX: 306,
    labelY: 512,
    neighbors: ['1', '4', '8'],
  },
  {
    id: '10',
    number: 10,
    name: 'Esze Tamás Magaslat',
    svgPath: buildPoly(OUT.r10, E.e10_7, E.e10_8),
    labelX: 358,
    labelY: 122,
    neighbors: ['7', '8'],
  },
];

// A 10 terület együttes külső körvonala (a környező vidék sötétítő maszkjához és 3D talpazathoz)
export const MAP_OUTLINE_PATH = buildPoly(
  OUT.r10,
  OUT.r7,
  OUT.r5,
  OUT.r3,
  OUT.r2,
  OUT.r1,
  OUT.r9,
  OUT.r8
);

// Egymással nem szomszédos bázis-hármasok véletlenszerű kiosztáshoz
export const RECOMMENDED_BASE_TRIPLES = [
  ['1', '5', '10'],
  ['2', '8', '7'],
  ['9', '5', '10'],
  ['1', '7', '8'],
];

export const REGION_BY_ID = Object.fromEntries(MAP_REGIONS.map((r) => [r.id, r]));
