/**
 * ============================================================================
 * IFI FOGLALÓ — VALÓS JÁRMI–PAPOS 3D TÉRKÉP ADATSTRUKTÚRA
 * ============================================================================
 *
 * A 10 régió határai pontosan a valós utcákra (Petőfi Sándor u., Ady Endre u.,
 * Toldi u., Esze Tamás u.), a Sportpályára, Óvodára, Általános Iskolára és a
 * Jármi–Paposi-csatornára illeszkednek a `/jarmi-papos-satellite.jpg` képen.
 *
 * HOGYAN MÓDOSÍTSD A NEVEKET?
 * - Írd át a `name` mezőt a lenti `MAP_REGIONS` tömbben (1–10 sorszámmal).
 * - A `labelX`, `labelY` a névtábla pozíciója a `1120 × 780`-as vásznon.
 * - Minden belső határszakasz (`E.*`) pontosan ugyanazokból a pontokból áll
 *   mindkét szomszédnál (fordított sorrendben), így résmentes a térkép.
 * ============================================================================
 */

export const MAP_VIEWBOX = '0 0 1120 780';
export const MAP_WIDTH = 1120;
export const MAP_HEIGHT = 780;
export const MAP_IMAGE_URL = '/jarmi-papos-satellite.jpg';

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
  if (pts.length > 1) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) pts.pop();
  }
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ') + ' Z';
}

// Belső határok — pontosan a valós utcák és házsorok mentén (1120×780)
const E = {
  // 10–7 (Sportpálya nyugati oldala mentén észak–dél irányban)
  e10_7: [[482, 46], [480, 118], [478, 188]],
  // 10–8 (nyugati házsor északi határa)
  e10_8: [[478, 188], [405, 184], [328, 186], [256, 188]],
  // 7–6 (Sportpálya és Óvoda közötti határvonal)
  e7_6: [[622, 192], [568, 188], [522, 188], [478, 188]],
  // 7–5 (Toldi u. keleti elágazásánál)
  e7_5: [[652, 174], [622, 192]],
  // 8–6 (Óvodánál futó elválasztó utca)
  e8_6: [[478, 188], [490, 238], [500, 288]],
  // 6–5 (Papos központ és a keleti háromszög-utca között)
  e6_5: [[622, 192], [610, 246], [598, 298]],
  // 8–9 (nyugati utca déli kertvégei mentén)
  e8_9: [[458, 292], [382, 292], [308, 288], [246, 282]],
  // 8–4 (rövid átmenet az Óvodától délnyugatra)
  e8_4: [[500, 288], [458, 292]],
  // 6–4 (Óvoda déli oldala Petőfi u.-ig)
  e6_4: [[562, 296], [530, 292], [500, 288]],
  // 6–3 (Petőfi u. kanyarulatánál)
  e6_3: [[598, 298], [562, 296]],
  // 5–3 (keleti házsor déli utcája mentén)
  e5_3: [[730, 304], [668, 304], [598, 298]],
  // 9–4 (párhuzamos nyugati utca külső szélén a zsidó temető vonalában)
  e9_4: [[458, 292], [432, 344], [414, 404], [418, 468], [456, 524], [496, 564]],
  // 4–3 (pontosan a Petőfi Sándor utca középső szakasza!)
  e4_3: [[562, 296], [550, 354], [544, 410], [562, 460]],
  // 3–2 (az Iskolával szembeni keleti házsor északi széle)
  e3_2: [[702, 462], [632, 458], [562, 460]],
  // 4–2 (pontosan a Petőfi Sándor utca az Általános Iskola előtt!)
  e4_2: [[562, 460], [578, 508], [586, 562]],
  // 9–1 (Jármi–Paposi-csatorna déli kanyarulata)
  e9_1: [[496, 564], [474, 594]],
  // 4–1 (közvetlenül az Általános Iskola déli széle alatt)
  e4_1: [[586, 562], [540, 566], [496, 564]],
  // 2–1 (a 2-es keleti lakótömb déli széle)
  e2_1: [[696, 574], [642, 568], [586, 562]],
};

// Külső körvonal-szakaszok (pontosan a házsorok és dűlők köré rajzolva)
const OUT = {
  r10: [[256, 188], [248, 120], [276, 48], [345, 18], [425, 22], [482, 46]],
  r7: [[482, 46], [552, 42], [614, 62], [648, 122], [652, 174]],
  r5: [[652, 174], [712, 186], [754, 224], [756, 272], [730, 304]],
  r3: [[730, 304], [742, 368], [728, 424], [702, 462]],
  r2: [[702, 462], [722, 508], [714, 550], [696, 574]],
  r1: [[696, 574], [736, 622], [736, 682], [694, 728], [614, 742], [526, 738], [472, 704], [458, 646], [474, 594]],
  r9: [[474, 594], [406, 594], [330, 580], [264, 542], [224, 468], [222, 372], [246, 282]],
  r8: [[246, 282], [226, 244], [234, 206], [256, 188]],
};

export const MAP_REGIONS = [
  {
    id: '1',
    number: 1,
    name: 'Gerics Báróság',
    svgPath: buildPoly(rev(E.e9_1), rev(E.e4_1), rev(E.e2_1), OUT.r1),
    labelX: 602,
    labelY: 660,
    neighbors: ['2', '4', '9'],
  },
  {
    id: '2',
    number: 2,
    name: 'Hevesi Fejedelemség',
    svgPath: buildPoly(rev(E.e3_2), OUT.r2, E.e2_1, rev(E.e4_2)),
    labelX: 646,
    labelY: 516,
    neighbors: ['1', '3', '4'],
  },
  {
    id: '3',
    number: 3,
    name: 'Bocskor Fönnhatóság',
    svgPath: buildPoly(rev(E.e6_3), rev(E.e5_3), OUT.r3, E.e3_2, rev(E.e4_3)),
    labelX: 644,
    labelY: 382,
    neighbors: ['2', '4', '5', '6'],
  },
  {
    id: '4',
    number: 4,
    name: 'Brazil Követség',
    svgPath: buildPoly(rev(E.e8_4), rev(E.e6_4), E.e4_3, E.e4_2, E.e4_1, rev(E.e9_4)),
    labelX: 492,
    labelY: 426,
    neighbors: ['1', '2', '3', '6', '8', '9'],
  },
  {
    id: '5',
    number: 5,
    name: 'Károlyi Császárság',
    svgPath: buildPoly(rev(E.e7_5), OUT.r5, E.e5_3, rev(E.e6_5)),
    labelX: 702,
    labelY: 266,
    neighbors: ['3', '6', '7'],
  },
  {
    id: '6',
    number: 6,
    name: 'Bagu I. Uradalom',
    svgPath: buildPoly(rev(E.e7_6), E.e6_5, E.e6_3, E.e6_4, rev(E.e8_6)),
    labelX: 536,
    labelY: 226,
    neighbors: ['3', '4', '5', '7', '8'],
  },
  {
    id: '7',
    number: 7,
    name: 'Bagu II. Várnagyság',
    svgPath: buildPoly(OUT.r7, E.e7_5, E.e7_6, rev(E.e10_7)),
    labelX: 564,
    labelY: 122,
    neighbors: ['5', '6', '10'],
  },
  {
    id: '8',
    number: 8,
    name: 'Egyházközség',
    svgPath: buildPoly(OUT.r8, rev(E.e10_8), E.e8_6, E.e8_4, E.e8_9),
    labelX: 356,
    labelY: 238,
    neighbors: ['4', '6', '9', '10'],
  },
  {
    id: '9',
    number: 9,
    name: 'Kovács Erdészet',
    svgPath: buildPoly(OUT.r9, rev(E.e8_9), E.e9_4, E.e9_1),
    labelX: 320,
    labelY: 444,
    neighbors: ['1', '4', '8'],
  },
  {
    id: '10',
    number: 10,
    name: 'Kucser Grófság',
    svgPath: buildPoly(OUT.r10, E.e10_7, E.e10_8),
    labelX: 364,
    labelY: 112,
    neighbors: ['7', '8'],
  },
];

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

export const RECOMMENDED_BASE_TRIPLES = [
  ['1', '5', '10'],
  ['2', '8', '7'],
  ['9', '5', '10'],
  ['1', '7', '8'],
];

export const REGION_BY_ID = Object.fromEntries(MAP_REGIONS.map((r) => [r.id, r]));
