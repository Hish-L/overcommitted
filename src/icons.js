// Custom SVG icons that stand in for every emoji in the game, so the HUD, signs
// and item sprites look the same on every platform (no OS emoji fonts).
// Style: 64x64, no outlines; light from the top-left, so every shape gets a
// light-to-dark gradient, a soft gloss highlight, and detail lines drawn in a
// darker tone of its own colour.
//   - DOM: iconifyDOM() swaps emoji in any text that lands in the page for <img>
//   - canvas: iconImage(emoji) gives an <img> to drawImage (see models.js)

// colour ramps: [light, mid, dark]
const RED = ['#ff8a7a', '#f2443a', '#b8261e'];
const ORG = ['#ffc062', '#ff8a1f', '#d9600a'];
const YEL = ['#ffe680', '#ffc531', '#e09a12'];
const GLD = ['#fff3b0', '#ffcc33', '#d99a00'];
const GRN = ['#8ef59a', '#34c759', '#1f8f3c'];
const BLU = ['#8fd0ff', '#2f8cff', '#1c5fd1'];
const PUR = ['#d6bdff', '#9b6bff', '#6a3fd6'];
const MTL = ['#f5f7fa', '#c9d0db', '#8e98a8']; // brushed metal
const DRK = ['#6b7488', '#454d60', '#262b38']; // dark plastic, light enough to read on the navy HUD
const PPR = ['#ffffff', '#eef1f6', '#cfd6e1']; // paper / porcelain
const WOD = ['#d49a68', '#9b6a43', '#6b4423'];
const SKN = ['#ffdcaa', '#f6bb66', '#d99540'];

// gradients (ids are local: each icon is its own SVG document)
const lin = (id, [a, , c], x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const lin3 = (id, [a, b, c], x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const rad = (id, [a, b, c], cx = 0.35, cy = 0.3) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="0.85"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
// one gradient across the whole 64x64 icon, so touching shapes (fingers, palm) shade as one surface
const linU = (id, [a, , c], x1, y1, x2, y2) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
// soft gloss highlight
const gloss = (cx, cy, rx, ry, rot = -30, op = 0.45) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})" fill="#fff" opacity="${op}"/>`;
const stroke = (d, col, w = 4, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
// a face-up envelope at (x, y)
const envelope = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="url(#env)"/>`
  + `<path d="M${x} ${y + h - 2}L${x + w * 0.42} ${y + h * 0.5}M${x + w} ${y + h - 2}L${x + w * 0.58} ${y + h * 0.5}" stroke="${PPR[2]}" stroke-width="2.5" stroke-linecap="round"/>`
  + `<path d="M${x + 1} ${y + 2}L${x + w / 2} ${y + h * 0.58}L${x + w - 1} ${y + 2}Z" fill="url(#flap)"/>`;
const ENV_DEFS = lin('env', PPR) + lin('flap', ['#ffffff', 0, '#dde2ea']);

const SVG = {
  '🔥': [rad('o', ['#ffd36b', '#ff7a1f', '#e3301c'], 0.5, 0.9) + lin('i', ['#fff6b0', 0, '#ffb020']),
    `<path d="M32 3C41 15 53 23 53 39A21 21 0 0 1 11 39C11 28 18 21 23 13C25 21 28 25 31 27C34 19 29 10 32 3Z" fill="url(#o)"/>
     <path d="M32 25C39 32 44 38 44 45A12 12 0 0 1 20 45C20 38 27 32 32 25Z" fill="url(#i)"/>
     <path d="M32 37C35 40 37 43 37 47A5 5 0 0 1 27 47C27 43 30 40 32 37Z" fill="#fffbe6"/>`],
  '🧯': [lin3('b', RED, 1, 0) + lin('v', DRK) + lin('m', MTL, 1, 0),
    `${stroke('M28 15C15 15 10 27 13 42', DRK[1], 4)}<rect x="10" y="40" width="6" height="8" rx="2" fill="${DRK[2]}"/>
     <rect x="20" y="20" width="24" height="40" rx="11" fill="url(#b)"/>
     <rect x="20" y="37" width="24" height="10" fill="#fff" opacity=".95"/><rect x="25" y="40.5" width="14" height="3" rx="1.5" fill="${RED[1]}" opacity=".7"/>
     <rect x="24" y="24" width="5" height="11" rx="2.5" fill="#fff" opacity=".45"/>
     <rect x="26" y="11" width="12" height="11" rx="2.5" fill="url(#m)"/>
     <path d="M35 11L52 6.5A2 2 0 0 1 53 10.5L38 16Z" fill="url(#v)"/>`],
  '✋': [linU('s', SKN, 14, 6, 44, 60),
    // raised hand, palm out: four touching fingers with soft seams, a tapered palm, the thumb growing out of its side
    `<g fill="url(#s)"><rect x="8" y="27" width="10" height="25" rx="5" transform="rotate(-30 13 40)"/>
     <rect x="15.5" y="13" width="9.5" height="28" rx="4.75"/><rect x="25" y="6.5" width="9.5" height="33" rx="4.75"/>
     <rect x="34.5" y="9" width="9.5" height="31" rx="4.75"/><rect x="44" y="16.5" width="8.5" height="25" rx="4.25"/>
     <path d="M15.5 31H52.5V41C52.5 52 45 59 34 59C23 59 15.5 52 15.5 42Z"/></g>
     ${stroke('M25 18V31M34.5 13V31M44 21V32', SKN[2], 1.4, 'opacity=".45"')}
     ${stroke('M18.5 52Q22 44 19 36', SKN[2], 1.6, 'opacity=".4"')}
     ${stroke('M24 45Q33 41 46 39M25 51Q30 50 35 53', SKN[2], 1.6, 'opacity=".35"')}
     ${gloss(20, 18, 2.2, 3.5, 0, 0.45)}${gloss(29.5, 12, 2.2, 3.5, 0, 0.45)}${gloss(39, 14.5, 2.2, 3.5, 0, 0.45)}${gloss(48, 21.5, 2, 3, 0, 0.45)}${gloss(9.5, 33, 2, 3.5, -30, 0.4)}`],
  '📁': [lin('b', ['#f7c04a', 0, '#d98e12']) + lin('f', ['#ffe07a', 0, '#f5ae22']),
    `<path d="M5 15A4 4 0 0 1 9 11H23L29 17H55A4 4 0 0 1 59 21V50H5Z" fill="url(#b)"/>
     <rect x="9" y="20" width="46" height="20" rx="2" fill="#fff" opacity=".9"/>
     <path d="M3 27H61L57 54A4 4 0 0 1 53 57H11A4 4 0 0 1 7 54Z" fill="url(#f)"/>
     <rect x="8" y="30" width="48" height="3" rx="1.5" fill="#fff" opacity=".45"/>`],
  '🗣': [lin('h', ['#97a3bd', 0, '#4d5870']),
    `<path d="M10 58V43C4 37 4 22 10 15C17 7 32 5 39 14C43 19 43 25 41 30L46.5 37.5A1.5 1.5 0 0 1 45.5 40H41.5V45C41.5 49.5 37.5 50 33 50V58Z" fill="url(#h)"/>
     ${gloss(20, 18, 8, 4, -35, 0.3)}
     ${stroke('M50 22Q56 30 50 38', '#7d8aa6', 4)}${stroke('M55 15Q65 30 55 45', '#7d8aa6', 4, 'opacity=".7"')}`],
  '☕': [lin('m', PPR, 1, 0) + lin('c', ['#9b6a43', 0, '#4a2c18']) + lin('s', MTL),
    `${stroke('M19 4Q15 8 19 12Q23 16 19 19', MTL[1], 3, 'opacity=".9"')}${stroke('M29 2Q25 7 29 11Q33 15 29 19', MTL[1], 3, 'opacity=".9"')}${stroke('M39 4Q35 8 39 12Q43 16 39 19', MTL[1], 3, 'opacity=".9"')}
     <ellipse cx="28" cy="54" rx="24" ry="5" fill="url(#s)"/>
     ${stroke('M45 29H49A6.5 6.5 0 0 1 49 42H44', PPR[2], 5)}
     <path d="M10 24H46V38A14 14 0 0 1 32 52H24A14 14 0 0 1 10 38Z" fill="url(#m)"/>
     <rect x="10" y="30" width="36" height="5" fill="${RED[1]}"/>
     <ellipse cx="28" cy="24" rx="18" ry="4.5" fill="url(#c)"/>
     <rect x="14" y="37" width="4" height="9" rx="2" fill="#fff" opacity=".8"/>`],
  '🛠': ['<mask id="n"><rect width="64" height="64" fill="#fff"/><rect x="28" y="0" width="8" height="12" fill="#000"/><circle cx="32" cy="56" r="2.5" fill="#000"/></mask>'
      + lin('w', MTL, 1, 0) + lin('h', WOD, 1, 0) + lin('d', DRK),
    `<g transform="rotate(45 32 32)" mask="url(#n)"><rect x="28.5" y="16" width="7" height="42" rx="3.5" fill="url(#w)"/><circle cx="32" cy="12" r="10" fill="url(#w)"/><circle cx="32" cy="56" r="5.5" fill="url(#w)"/></g>
     <g transform="rotate(-45 32 32)"><rect x="29" y="18" width="6" height="42" rx="3" fill="url(#h)"/><rect x="17" y="6" width="30" height="13" rx="3.5" fill="url(#d)"/><rect x="20" y="8.5" width="20" height="3" rx="1.5" fill="#fff" opacity=".3"/></g>`],
  '🖥': [lin('z', DRK) + lin('s', BLU, 1, 1) + lin('m', MTL),
    `<path d="M26.5 45H37.5L40 53H24Z" fill="url(#m)"/><ellipse cx="32" cy="55" rx="15" ry="3.5" fill="url(#m)"/>
     <rect x="5" y="8" width="54" height="38" rx="5" fill="url(#z)"/>
     <rect x="9" y="12" width="46" height="29" rx="2" fill="url(#s)"/>
     <path d="M9 12H36L24 41H9Z" fill="#fff" opacity=".18"/>`],
  '📧': [ENV_DEFS + lin('a', BLU),
    `${envelope(5, 13, 54, 38)}<circle cx="50" cy="48" r="10" fill="url(#a)"/>${stroke('M45 48H55M51 44L55 48L51 52', '#fff', 3)}`],
  '📨': [ENV_DEFS,
    `${stroke('M3 25H11M1 33H11M3 41H11', BLU[1], 3.5)}${envelope(15, 14, 45, 34)}`],
  '📥': [lin('t', BLU) + lin('a', GRN),
    `<path d="M4 34H20L24 41H40L44 34H60V52A5 5 0 0 1 55 57H9A5 5 0 0 1 4 52Z" fill="url(#t)"/>
     <rect x="8" y="46" width="48" height="2.5" rx="1.25" fill="#fff" opacity=".35"/>
     <path d="M27 3H37V19H46L32 33L18 19H27Z" fill="url(#a)"/><rect x="29" y="5" width="3" height="12" rx="1.5" fill="#fff" opacity=".45"/>`],
  '🏛': [lin('st', ['#fffaf0', 0, '#d9cfb8']) + lin('c', ['#fffaf0', 0, '#cfc4aa'], 1, 0),
    `<path d="M4 22L32 6L60 22Z" fill="url(#st)"/><path d="M14 19.5L32 10L50 19.5Z" fill="#cfc4aa" opacity=".6"/>
     <rect x="7" y="22" width="50" height="5" rx="1" fill="#e8dfc8"/>
     <g fill="url(#c)"><rect x="10" y="27" width="7" height="21"/><rect x="22" y="27" width="7" height="21"/><rect x="35" y="27" width="7" height="21"/><rect x="47" y="27" width="7" height="21"/></g>
     <rect x="6" y="48" width="52" height="5" rx="1" fill="#e2d8c0"/><rect x="3" y="53" width="58" height="6" rx="1.5" fill="#cfc4aa"/>`],
  '✅': [lin('g', ['#7ee68c', 0, '#22a03c']),
    `<rect x="5" y="5" width="54" height="54" rx="14" fill="url(#g)"/><path d="M5 19A14 14 0 0 1 19 5H45A14 14 0 0 1 59 19V26C44 22 20 22 5 30Z" fill="#fff" opacity=".2"/>
     ${stroke('M18 33L27.5 42.5L46.5 22', '#fff', 7)}`],
  '✔': [lin('g', GRN), stroke('M9 34L24 49L55 16', 'url(#g)', 9)],
  '🏆': [lin3('g', GLD, 1, 0) + lin('b', WOD),
    `${stroke('M18 12H11.5A7.5 7.5 0 0 0 18 27', GLD[2], 4.5)}${stroke('M46 12H52.5A7.5 7.5 0 0 1 46 27', GLD[2], 4.5)}
     <path d="M27 35H37L39 46H25Z" fill="url(#g)"/>
     <rect x="16" y="46" width="32" height="12" rx="2.5" fill="url(#b)"/><rect x="24" y="49.5" width="16" height="5" rx="1" fill="${GLD[1]}"/>
     <path d="M17 6H47V22A15 15 0 0 1 17 22Z" fill="url(#g)"/>
     <rect x="22" y="9" width="4" height="16" rx="2" fill="#fff" opacity=".55"/>`],
  '🔊': [lin('s', ['#e8ecf2', 0, '#8e98a8']),
    `<path d="M6 25A2 2 0 0 1 8 23H18L31 12A1 1 0 0 1 33 13V51A1 1 0 0 1 31 52L18 41H8A2 2 0 0 1 6 39Z" fill="url(#s)"/>
     ${stroke('M40 24Q46 32 40 40', MTL[2], 4.5)}${stroke('M47 17Q58 32 47 47', MTL[2], 4.5)}`],
  '🔇': [lin('s', ['#e8ecf2', 0, '#8e98a8']),
    `<path d="M6 25A2 2 0 0 1 8 23H18L31 12A1 1 0 0 1 33 13V51A1 1 0 0 1 31 52L18 41H8A2 2 0 0 1 6 39Z" fill="url(#s)"/>
     ${stroke('M41 24L56 40M56 24L41 40', RED[1], 5.5)}`],
  '🗑': [lin('c', ['#dfe4eb', 0, '#8e98a8'], 1, 0) + lin('l', ['#eef1f5', 0, '#a3adbd']),
    `${stroke('M26 12V9A2 2 0 0 1 28 7H36A2 2 0 0 1 38 9V12', MTL[2], 3)}
     <path d="M13 20H51L47.5 57A3.5 3.5 0 0 1 44 60H20A3.5 3.5 0 0 1 16.5 57Z" fill="url(#c)"/>
     ${stroke('M24 27L25 52M32 27V52M40 27L39 52', '#7f8a9c', 2.5, 'opacity=".6"')}
     <rect x="8" y="12" width="48" height="8" rx="4" fill="url(#l)"/>`],
  '🎓': [lin('t', ['#6b7488', 0, '#2b3142']) + lin('c', DRK),
    `<path d="M16 30V43C16 50 48 50 48 43V30L32 37Z" fill="url(#c)"/>
     <path d="M3 24L32 11L61 24L32 37Z" fill="url(#t)"/><path d="M3 24L32 11L61 24L32 14Z" fill="#fff" opacity=".12"/>
     ${stroke('M32 24L52 28V43', YEL[1], 3)}<path d="M49 42H55L56 50H48Z" fill="${YEL[1]}"/>`],
  '📖': [lin('k', BLU) + lin('l', ['#dfe4ec', 0, '#ffffff'], 1, 0) + lin('r', ['#ffffff', 0, '#dfe4ec'], 1, 0),
    `<path d="M3 18H61V53A3 3 0 0 1 58 56H6A3 3 0 0 1 3 53Z" fill="url(#k)"/>
     <path d="M32 16C24 10 13 10 6 14V50C13 46 24 46 32 52Z" fill="url(#r)"/>
     <path d="M32 16C40 10 51 10 58 14V50C51 46 40 46 32 52Z" fill="url(#l)"/>
     ${stroke('M12 22Q19 20 26 23M12 29Q19 27 26 30M12 36Q19 34 26 37M38 23Q45 20 52 22M38 30Q45 27 52 29M38 37Q45 34 52 36', '#c3cad6', 2.5)}`],
  '💻': [lin('z', DRK) + lin('s', BLU, 1, 1) + lin('m', MTL),
    `<rect x="10" y="9" width="44" height="31" rx="4" fill="url(#z)"/><rect x="14" y="13" width="36" height="23" rx="1.5" fill="url(#s)"/>
     <path d="M14 13H34L24 36H14Z" fill="#fff" opacity=".18"/>
     <path d="M3 42H61L57 52A3 3 0 0 1 54 54H10A3 3 0 0 1 7 52Z" fill="url(#m)"/><rect x="26" y="42" width="12" height="3" rx="1.5" fill="${MTL[2]}"/>`],
  '👉': [linU('s', SKN, 10, 12, 30, 58),
    // back of the hand, index finger out to the right (nail on top), three fingers curled under, thumb laid along the top
    `<g fill="url(#s)"><rect x="4" y="21" width="31" height="34" rx="13"/>
     <rect x="22" y="33" width="15" height="7.5" rx="3.75"/><rect x="21" y="40.5" width="15" height="7.5" rx="3.75"/><rect x="19" y="48" width="14" height="7" rx="3.5"/>
     <rect x="22" y="20.5" width="38" height="12.5" rx="6.25"/></g>
     ${stroke('M23 33.2H36M23 40.5H35M22 48H33', SKN[2], 1.4, 'opacity=".5"')}
     <path d="M49.5 22H55A4.5 4.5 0 0 1 55 31.5H49.5A1.5 1.5 0 0 1 48 30V23.5A1.5 1.5 0 0 1 49.5 22Z" fill="#ffeedd" opacity=".85"/>
     <rect x="8" y="16" width="26" height="11" rx="5.5" fill="url(#s)" transform="rotate(-5 21 21.5)"/>
     ${stroke('M10 27Q20 28.5 33 26.5', SKN[2], 1.5, 'opacity=".5"')}
     ${gloss(17, 18.5, 5.5, 1.6, -5, 0.5)}${gloss(38, 23.5, 7, 1.5, 0, 0.45)}`],
  '🌀': [lin('p', ['#a8c4ff', 0, '#7a3fd6'], 1, 1),
    stroke('M33 33A4 4 0 1 1 29 29A10 10 0 0 1 39 39A16 16 0 0 1 23 55A22 22 0 0 1 9 27A26 26 0 0 1 56 21', 'url(#p)', 7)],
  '📄': [lin('p', PPR, 1, 1) + lin('f', ['#ffffff', 0, '#c3cad6'], 1, 1),
    `<path d="M12 4H40L53 17V57A3 3 0 0 1 50 60H12A3 3 0 0 1 9 57V7A3 3 0 0 1 12 4Z" fill="url(#p)"/>
     <path d="M40 4V14A3 3 0 0 0 43 17H53Z" fill="url(#f)"/>
     ${stroke('M17 26H45M17 34H45M17 42H45M17 50H35', '#c3cad6', 2.5)}`],
  '📝': [lin('p', PPR, 1, 1) + lin('y', YEL, 1, 0),
    `<rect x="6" y="7" width="38" height="51" rx="3.5" fill="url(#p)"/>
     ${stroke('M13 19H37M13 27H37M13 35H37M13 43H27', '#c3cad6', 2.5)}
     <g transform="rotate(40 46 32)"><rect x="41" y="4" width="10" height="7" rx="2" fill="#ff8fa3"/><rect x="41" y="10" width="10" height="3" fill="${MTL[1]}"/>
     <rect x="41" y="13" width="10" height="30" fill="url(#y)"/><path d="M41 43H51L46 53Z" fill="#f4d3a1"/><path d="M44.3 49.6L46 53L47.7 49.6Z" fill="${DRK[2]}"/></g>`],
  '📜': [lin('p', ['#fff4d6', 0, '#e8cf8f']) + lin('r', ['#f3dca0', 0, '#c9a45a']),
    `<rect x="13" y="11" width="38" height="42" fill="url(#p)"/>
     ${stroke('M20 22H44M20 29H44M20 36H44M20 43H36', '#c9a45a', 2.5)}
     <rect x="7" y="5" width="50" height="10" rx="5" fill="url(#r)"/><rect x="7" y="49" width="50" height="10" rx="5" fill="url(#r)"/>
     <rect x="11" y="7" width="40" height="2.5" rx="1.25" fill="#fff" opacity=".5"/>`],
  '🎫': [lin('t', ['#d8c0ff', 0, '#8a5cf0'], 1, 1),
    `<path d="M5 16H59V26A6 6 0 0 0 59 38V48H5V38A6 6 0 0 0 5 26Z" fill="url(#t)"/>
     ${stroke('M43 19V45', '#fff', 2.5, 'stroke-dasharray="1 5" opacity=".8"')}
     <path d="M24 22L26.4 28.6H33.4L27.8 32.8L29.9 39.4L24 35.4L18.1 39.4L20.2 32.8L14.6 28.6H21.6Z" fill="#fff" opacity=".95"/>
     <rect x="9" y="19" width="30" height="3" rx="1.5" fill="#fff" opacity=".3"/>`],
  '🤖': [lin('h', MTL) + lin('v', ['#3a4256', 0, '#1d2230']) + rad('r', RED),
    `${stroke('M32 15V8', MTL[2], 3)}<circle cx="32" cy="7" r="4.5" fill="url(#r)"/>
     <rect x="4" y="27" width="8" height="14" rx="3" fill="${MTL[2]}"/><rect x="52" y="27" width="8" height="14" rx="3" fill="${MTL[2]}"/>
     <rect x="9" y="14" width="46" height="42" rx="12" fill="url(#h)"/>
     <rect x="15" y="22" width="34" height="18" rx="9" fill="url(#v)"/>
     <circle cx="25" cy="31" r="4.5" fill="#5ff0ff"/><circle cx="39" cy="31" r="4.5" fill="#5ff0ff"/>
     <rect x="23" y="45" width="18" height="4" rx="2" fill="${MTL[2]}"/>${gloss(19, 19, 7, 3, -20, 0.6)}`],
  '🗡': [lin('b', MTL, 1, 0) + lin3('g', GLD, 1, 0) + lin('w', WOD, 1, 0),
    `<g transform="rotate(45 32 32)"><path d="M32 1L39 10V40H25V10Z" fill="url(#b)"/><path d="M32 4V39" stroke="${MTL[2]}" stroke-width="1.5"/>
     <rect x="18" y="40" width="28" height="6" rx="3" fill="url(#g)"/><rect x="28" y="46" width="8" height="11" rx="1.5" fill="url(#w)"/><circle cx="32" cy="59.5" r="4" fill="url(#g)"/></g>`],
  '📊': [lin('p', PPR, 1, 1) + lin('a', BLU) + lin('b', GRN) + lin('c', RED),
    `<rect x="5" y="5" width="54" height="54" rx="8" fill="url(#p)"/>
     <rect x="13" y="33" width="10" height="18" rx="2" fill="url(#a)"/><rect x="27" y="17" width="10" height="34" rx="2" fill="url(#b)"/><rect x="41" y="26" width="10" height="25" rx="2" fill="url(#c)"/>
     ${stroke('M11 51.5H53', '#c3cad6', 2)}`],
  '🎯': [rad('r', RED, 0.4, 0.35) + lin('w', PPR) + lin('d', BLU),
    `<circle cx="29" cy="35" r="26" fill="url(#r)"/><circle cx="29" cy="35" r="19.5" fill="url(#w)"/><circle cx="29" cy="35" r="13" fill="url(#r)"/><circle cx="29" cy="35" r="6.5" fill="url(#w)"/><circle cx="29" cy="35" r="2.5" fill="${RED[2]}"/>
     ${stroke('M29 35L52 12', DRK[1], 3.5)}<path d="M49 6L57 2L60 5L55 13L50 15Z" fill="url(#d)"/>`],
  '🔑': [lin3('g', GLD, 1, 1),
    `<circle cx="19" cy="32" r="9.5" fill="none" stroke="url(#g)" stroke-width="8"/>
     <rect x="27" y="28" width="32" height="8" rx="2" fill="url(#g)"/><rect x="45" y="35" width="5" height="9" rx="1" fill="url(#g)"/><rect x="53" y="35" width="5" height="7" rx="1" fill="url(#g)"/>
     ${stroke('M13 24A10 10 0 0 1 20 21', '#fff', 2.5, 'opacity=".6"')}`],
  '💣': [rad('b', ['#7b849a', '#3a4256', '#161a24']) + lin('c', MTL),
    `${stroke('M42 15Q47 6 54 9', '#c98a5a', 3)}
     <path d="M56 1L58 6.5L63.5 8L58 9.8L56 15L54 9.8L48.5 8L54 6.5Z" fill="${YEL[1]}"/><circle cx="56" cy="8" r="2" fill="#fff"/>
     <rect x="33" y="12" width="13" height="10" rx="2.5" fill="url(#c)" transform="rotate(35 39.5 17)"/>
     <circle cx="28" cy="38" r="22" fill="url(#b)"/>${gloss(20, 29, 7, 4, -40, 0.4)}`],
  '💧': [lin('d', BLU, 0.4, 1),
    `<path d="M32 4C40 18 52 28 52 40A20 20 0 0 1 12 40C12 28 24 18 32 4Z" fill="url(#d)"/>
     ${stroke('M21 40A11 11 0 0 0 29 51', '#fff', 4, 'opacity=".75"')}`],
  '🌿': [lin('l', GRN, 1, 1),
    `${stroke('M11 59C21 43 33 28 54 9', GRN[2], 3.5)}
     <g fill="url(#l)"><ellipse cx="22" cy="37" rx="12.5" ry="6" transform="rotate(-62 22 37)"/><ellipse cx="37" cy="41" rx="12.5" ry="6" transform="rotate(14 37 41)"/>
     <ellipse cx="35" cy="18" rx="12" ry="5.5" transform="rotate(-72 35 18)"/><ellipse cx="50" cy="27" rx="10.5" ry="5" transform="rotate(4 50 27)"/></g>
     ${stroke('M18 46L26 28M30 39L45 43M33 29L37 7M44 25L58 28', GRN[2], 1.5, 'opacity=".6"')}`],
  '✂': [lin('b', MTL, 1, 0) + lin('h', RED),
    `<path d="M30.5 31L48 3.5A2.5 2.5 0 0 1 51.8 6.5L35 34Z" fill="url(#b)"/><path d="M33.5 31L16 3.5A2.5 2.5 0 0 0 12.2 6.5L29 34Z" fill="url(#b)"/>
     ${stroke('M30 33L24 41M34 33L40 41', RED[1], 5)}
     <circle cx="20" cy="48" r="8" fill="none" stroke="url(#h)" stroke-width="5"/><circle cx="44" cy="48" r="8" fill="none" stroke="url(#h)" stroke-width="5"/>
     <circle cx="32" cy="30" r="3" fill="${MTL[2]}"/>`],
  '⏱': [lin('r', MTL, 1, 1) + lin('f', PPR),
    `<rect x="27" y="3" width="10" height="7" rx="2" fill="url(#r)"/><rect x="29.5" y="9" width="5" height="6" fill="${MTL[2]}"/>
     <rect x="47" y="12" width="6" height="7" rx="2" fill="${MTL[2]}" transform="rotate(45 50 15.5)"/>
     <circle cx="32" cy="38" r="23" fill="url(#r)"/><circle cx="32" cy="38" r="18" fill="url(#f)"/>
     ${stroke('M32 23V26M32 50V53M17 38H20M44 38H47', '#c3cad6', 2.5)}
     ${stroke('M32 38L40 27', RED[1], 3.5)}<circle cx="32" cy="38" r="3" fill="${DRK[1]}"/>`],
  '⏰': [rad('r', RED) + lin('f', PPR),
    `${stroke('M18 53L13 60M46 53L51 60', DRK[1], 4)}
     <circle cx="14" cy="13" r="9" fill="url(#r)"/><circle cx="50" cy="13" r="9" fill="url(#r)"/>
     <circle cx="32" cy="35" r="24" fill="url(#r)"/><circle cx="32" cy="35" r="18" fill="url(#f)"/>
     ${stroke('M32 35V23M32 35H41', DRK[1], 3.5)}<circle cx="32" cy="35" r="2.5" fill="${RED[1]}"/>${gloss(19, 23, 6, 3, -40, 0.4)}`],
  '⏳': [lin('w', WOD) + lin('s', YEL),
    `<path d="M17 11H47C47 23 36 27 36 32C36 37 47 41 47 53H17C17 41 28 37 28 32C28 27 17 23 17 11Z" fill="#dff1ff" opacity=".75"/>
     <path d="M22 16H42C40 22 34 26 32 28.5C30 26 24 22 22 16Z" fill="url(#s)"/><path d="M31.3 29H32.7V44H31.3Z" fill="${YEL[1]}"/>
     <path d="M20 50C24 42 28.5 40 32 40C35.5 40 40 42 44 50Z" fill="url(#s)"/>
     <rect x="20" y="13" width="3" height="10" rx="1.5" fill="#fff" opacity=".7"/>
     <rect x="10" y="4" width="44" height="8" rx="3" fill="url(#w)"/><rect x="10" y="52" width="44" height="8" rx="3" fill="url(#w)"/>`],
  '⏸': [lin('b', BLU),
    `<rect x="5" y="5" width="54" height="54" rx="14" fill="url(#b)"/><path d="M5 19A14 14 0 0 1 19 5H45A14 14 0 0 1 59 19V26C44 22 20 22 5 30Z" fill="#fff" opacity=".2"/>
     <rect x="21" y="18" width="8" height="28" rx="2.5" fill="#fff"/><rect x="35" y="18" width="8" height="28" rx="2.5" fill="#fff"/>`],
  '▶': ['', `<path d="M18 11L52 32L18 53Z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>`],
  '⚠': [lin('y', YEL),
    `<path d="M32 7L59 54H5Z" fill="url(#y)" stroke="url(#y)" stroke-width="6" stroke-linejoin="round"/>
     <rect x="28.5" y="22" width="7" height="19" rx="3.5" fill="#3a2a00"/><circle cx="32" cy="48" r="4" fill="#3a2a00"/>`],
  '🚨': [lin('d', ['#ff8a7a', 0, '#c4221a']) + lin('b', DRK),
    `${stroke('M6 20L12 24M58 20L52 24M32 2V8M14 8L18 13M50 8L46 13', ORG[1], 3.5)}
     <path d="M15 47V31A17 17 0 0 1 49 31V47Z" fill="url(#d)"/>
     <rect x="27" y="27" width="10" height="16" rx="5" fill="#ffd0c8" opacity=".85"/>
     <path d="M21 33A11 11 0 0 1 28 22" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".75"/>
     <rect x="8" y="46" width="48" height="12" rx="4" fill="url(#b)"/><rect x="12" y="48.5" width="40" height="2.5" rx="1.25" fill="#fff" opacity=".2"/>`],
  '🚀': [lin('w', PPR, 1, 0) + lin('f', RED) + lin('fl', ['#fff3a0', 0, '#ff7a1f']) + lin('g', BLU),
    `<g transform="rotate(45 32 32)"><path d="M26 45L32 62L38 45Z" fill="url(#fl)"/>
     <path d="M22 31L12 46A2 2 0 0 0 14 49H22ZM42 31L52 46A2 2 0 0 1 50 49H42Z" fill="url(#f)"/>
     <path d="M32 2C44 10 46 27 42 46H22C18 27 20 10 32 2Z" fill="url(#w)"/>
     <path d="M32 2C37 5.5 40 10 41.5 15H22.5C24 10 27 5.5 32 2Z" fill="url(#f)"/>
     <circle cx="32" cy="25" r="6" fill="${MTL[1]}"/><circle cx="32" cy="25" r="4.5" fill="url(#g)"/>
     <rect x="30" y="44" width="4" height="5" fill="${MTL[2]}"/></g>`],
  '❤': [lin('h', RED, 0.6, 1),
    `<path d="M32 56C10 42 5 31 5 22A13.5 13.5 0 0 1 32 15.5A13.5 13.5 0 0 1 59 22C59 31 54 42 32 56Z" fill="url(#h)"/>${gloss(17, 20, 6.5, 4, -35, 0.55)}`],
  '🎉': [lin('c', GLD, 1, 1),
    `<path d="M6 58L20 22L42 44Z" fill="url(#c)"/>
     ${stroke('M11.5 44L20 50M15.5 33.5L30.5 46', RED[1], 4)}
     ${stroke('M30 20Q34 10 44 14', BLU[1], 3)}${stroke('M42 32Q52 28 54 38', PUR[1], 3)}${stroke('M36 25Q46 18 50 8', GRN[1], 3)}
     <circle cx="44" cy="7" r="3.5" fill="${RED[1]}"/><circle cx="58" cy="22" r="3" fill="${BLU[1]}"/><circle cx="54" cy="48" r="3" fill="${YEL[1]}"/>
     <rect x="28" y="6" width="5" height="5" rx="1" fill="${GRN[1]}" transform="rotate(20 30.5 8.5)"/><rect x="50" y="36" width="5" height="5" rx="1" fill="${PUR[1]}" transform="rotate(-25 52.5 38.5)"/>`],
  '🕵': [lin('s', SKN) + lin('h', WOD) + lin('g', DRK),
    `<circle cx="32" cy="40" r="17" fill="url(#s)"/>
     <path d="M16 26C16 11 21 7 32 7S48 11 48 26Z" fill="url(#h)"/><rect x="16" y="19" width="32" height="6" fill="${DRK[2]}"/>
     <ellipse cx="32" cy="26.5" rx="27" ry="5.5" fill="${WOD[2]}"/>
     <rect x="19" y="35" width="11" height="7" rx="3.5" fill="url(#g)"/><rect x="34" y="35" width="11" height="7" rx="3.5" fill="url(#g)"/><path d="M30 37H34" stroke="${DRK[2]}" stroke-width="2"/>
     ${stroke('M27 49Q32 51 37 49', SKN[2], 2.5)}${gloss(22, 13, 5, 2.5, -20, 0.35)}`],
  '🥀': [lin('r', ['#ff7a92', 0, '#b02446']) + lin('l', ['#a8bf5c', 0, '#5f7a2e'], 1, 1),
    `<g transform="translate(-15 -12) scale(1.34)">${stroke('M28 59C27 41 31 30 42 24', '#6f8a3e', 3.5)}
     <ellipse cx="21" cy="45" rx="10" ry="5" fill="url(#l)" transform="rotate(38 21 45)"/>
     <path d="M37 25C36 16 47 13 52 19C59 21 59 32 52 34C50 43 39 43 38.5 34C33 32 33 26 37 25Z" fill="url(#r)"/>
     ${stroke('M43 26Q49 29 46 35', '#5e1226', 2.5, 'opacity=".7"')}<path d="M50 44Q48 49 51 52" stroke="#7a1a32" stroke-width="3" stroke-linecap="round" fill="none"/></g>`],
  '🪑': [lin('w', WOD) + lin('s', ['#c98a5a', 0, '#8a5a35']),
    `<rect x="15" y="40" width="5.5" height="19" rx="1.5" fill="${WOD[2]}"/><rect x="43.5" y="40" width="5.5" height="19" rx="1.5" fill="${WOD[2]}"/>
     <rect x="15" y="5" width="34" height="28" rx="5" fill="url(#w)"/><rect x="19" y="9" width="26" height="4" rx="2" fill="#fff" opacity=".25"/>
     <rect x="10" y="31" width="44" height="10" rx="3" fill="url(#s)"/>`],
  '💨': [lin('c', ['#ffffff', 0, '#cfd6e1']),
    `${stroke('M4 20H24M8 32H28M4 44H20', MTL[1], 3.5)}
     <g fill="url(#c)"><circle cx="43" cy="24" r="11"/><circle cx="36" cy="41" r="10"/><circle cx="51" cy="39" r="12"/></g>${gloss(39, 19, 4, 2.5, -30, 0.8)}`],
  '📱': [lin('b', DRK) + lin('s', BLU, 1, 1),
    `<rect x="16" y="3" width="32" height="58" rx="7" fill="url(#b)"/><rect x="19.5" y="9" width="25" height="44" rx="2" fill="url(#s)"/>
     <path d="M19.5 9H38L26 53H19.5Z" fill="#fff" opacity=".18"/><rect x="28" y="5.5" width="8" height="1.5" rx=".75" fill="${DRK[2]}"/><rect x="27" y="56" width="10" height="2" rx="1" fill="${MTL[2]}"/>`],
  '🛡': [lin('r', MTL, 1, 1) + lin('b', BLU, 1, 1),
    `<path d="M32 3L56 11V30C56 45 45 55 32 61C19 55 8 45 8 30V11Z" fill="url(#r)"/>
     <path d="M32 8.5L51 15V30C51 42 42 50.5 32 55.5C22 50.5 13 42 13 30V15Z" fill="url(#b)"/>
     <path d="M32 8.5V55.5C42 50.5 51 42 51 30V15Z" fill="#000" opacity=".12"/>
     <path d="M17 18L29 13.5" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".6"/>`],
  '👥': [lin('a', BLU) + lin('b', ['#c9d6f5', 0, '#6f86c4']),
    `<circle cx="43" cy="19" r="10" fill="url(#b)"/><path d="M25 53C25 40 32 33 43 33S61 40 61 53Z" fill="url(#b)"/>
     <circle cx="24" cy="24" r="12" fill="url(#a)"/><path d="M3 58C3 44 11 39 24 39S45 44 45 58Z" fill="url(#a)"/>
     ${gloss(20, 19, 5, 3, -30, 0.4)}`],
  '🎤': [rad('m', MTL, 0.35, 0.3) + lin('h', DRK, 1, 0),
    `<g transform="translate(-9 -6) scale(1.28) rotate(-28 32 32)"><path d="M26 30H38L36 59A2 2 0 0 1 34 61H30A2 2 0 0 1 28 59Z" fill="url(#h)"/>
     <rect x="24" y="28" width="16" height="5" rx="2" fill="${MTL[2]}"/>
     <circle cx="32" cy="17" r="13" fill="url(#m)"/>
     ${stroke('M22 12H42M20 18H44M22 24H42', MTL[2], 1.5, 'opacity=".7"')}${gloss(27, 11, 4, 2.5, -30, 0.7)}</g>`],
};

// a soft contact shadow under every icon: depth on the navy HUD, and white
// objects (paper, envelopes) still read on the pale ticket chips
const SHADOW = '<filter id="ds" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.3" flood-color="#0b1020" flood-opacity=".32"/></filter>';
const svgDoc = ([defs, body]) => `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs>${SHADOW}${defs}</defs><g filter="url(#ds)">${body}</g></svg>`;
const URLS = Object.fromEntries(Object.entries(SVG).map(([k, v]) => [k, `data:image/svg+xml,${encodeURIComponent(svgDoc(v))}`]));

// emoji in source text may carry a variation selector (U+FE0F); keys don't
const strip = (e) => e.replace(/\uFE0F/g, '');
const RE = new RegExp(`(?:${Object.keys(SVG).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\uFE0F?`, 'gu');

export const iconUrl = (emoji) => URLS[strip(emoji)] ?? null;

// decoded once, shared by every canvas that draws an icon
const IMGS = {};
export function iconImage(emoji) {
  const url = iconUrl(emoji);
  if (!url) return null;
  if (!IMGS[url]) { IMGS[url] = new Image(64, 64); IMGS[url].src = url; }
  return IMGS[url];
}

// draw now if decoded, or as soon as it is (then call done(), e.g. texture.needsUpdate)
export function whenIcon(img, draw) {
  if (img.complete && img.naturalWidth) draw();
  else img.addEventListener('load', draw, { once: true });
}

// --- DOM -------------------------------------------------------------------
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);
function swapText(node) {
  const text = node.nodeValue;
  RE.lastIndex = 0; // global regex: test() moves lastIndex, which matchAll would inherit
  const hit = RE.test(text);
  RE.lastIndex = 0;
  if (!hit || SKIP.has(node.parentNode?.nodeName)) return;
  const frag = document.createDocumentFragment();
  let at = 0;
  for (const m of text.matchAll(RE)) {
    if (m.index > at) frag.append(text.slice(at, m.index));
    const img = document.createElement('img');
    img.className = 'ico';
    img.src = iconUrl(m[0]);
    img.alt = m[0]; // copy/paste and screen readers still get the symbol
    img.draggable = false;
    frag.append(img);
    at = m.index + m[0].length;
  }
  if (at < text.length) frag.append(text.slice(at));
  node.replaceWith(frag);
}
function walk(root) {
  if (root.nodeType === Node.TEXT_NODE) return swapText(root);
  if (root.nodeType !== Node.ELEMENT_NODE || SKIP.has(root.nodeName)) return;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (tw.nextNode()) nodes.push(tw.currentNode);
  nodes.forEach(swapText);
}

// swap every emoji already in the page, then any that arrive later (textContent,
// innerHTML, new elements); the replacements hold no emoji, so it settles at once
export function iconifyDOM(root = document.body) {
  walk(root);
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') swapText(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
