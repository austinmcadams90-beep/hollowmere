// The parish, as one grid of 2 m tiles. The Grell place keeps its original corner; everything east of the iron gate, the upper
// floor and the crypt are painted on around it, so older coordinates never move.
// T trees  # wood  W wallpaper  S stone  M metal  P plaster (chapel)  B brick (crypt)  J fusebox
// stairs (solid until used): L kitchen>cellar  l cellar>kitchen  U hall>upstairs  V upstairs>hall  X chapel>crypt  Y crypt>chapel  Z tunnel>cellar  Q cellar>tunnel
// D door  1 chained door  2 heron door  3 garage gate  4 boathouse lock  5 iron gate  6 nursery door
// . plank , mud = concrete _ stone + dock ~ water % footbridge (raised until wound down) ; lowercase = markers
const HOME = [
"SSSSSSSSSS"+"TT"+"TTTTTTTTTTTTTTTTTT"+"TTTTTTTTTTTTTTTTTT",
"S__z____vS"+"TT"+"TTTTTTTTTTTTTTTTTT"+"TTTTTTTTTTTTTTTTTT",
"S_SSSSSS_S"+"TT"+"##################"+"TTMMMMMMJMMMMMMTTT",
"S_S____S_S"+"TT"+"#WWWWWWW#........#"+"TTM===========MTTT",
"S_S_a__S_S"+"TT"+"#W..y..W#..y.....#"+"TTM====z====w=MTTT",
"S_S____S_S"+"TT"+"#W.o...W#....f...#"+"MMM===========MTTT",
"S_SS_SSS_S"+"TT"+"#W..g..W#..a.....D"+"==D===========MTTT",
"S___z____S"+"TT"+"#W.....W#..n.....#"+"MMM===========MTTT",
"SSSSS_SSSS"+"TT"+"#WWWDWWW###2######"+"TTM====a======MTTT",
"S_h___z_lS"+"TT"+"#..........y....k#"+"TTMMMMMM3MMMMMMTTT",
"SSSSSSSSSS"+"TT"+"#.........i......#"+"TT,,,,,,,,,,,,,TTT",
"TTTTTTTTTT"+"TT"+"#WWWDWWWW..WWDWWW#"+"TT,,,,,,,,,,,,,TTT",
"TTTTTTTTTT"+"TT"+"#.......W..W.....#"+"TT######4######TTT",
"TTTTTTTTTT"+"TT"+"#..m....W..W..x..#"+"TT#...........#TTT",
"TTTTTTTTTT"+"TT"+"#.......W..W.....#"+"TT#........e..#TTT",
"TTTTTTTTTT"+"TT"+"#....y..W..W..u..#"+"TT#..y........#TTT",
"TTTTTTTTTT"+"TT"+"#.......W..W.....#"+"TT#...........#TTT",
"TTTTTTTTTT"+"TT"+"#WLWWWWWW1#WWWWWW#"+"TT#...........#TTT",
"TTTTTTTTT,"+",,,,,,,,,,,,,y,,,,,,,"+"T"+"######+######"+"TTT",
"TT#######,"+",,,,,,,,,,,,,,,,,,,,,"+"T"+"~~~~~~+~~~~~~"+"TTT",
"TT#.....#,"+",,,T,,,,,,,,,,,,,T,,,"+"T"+"~~~~~~+~~~~~~"+"TTT",
"TT#..b..D,"+",,,,,,,,,,,,,,,,,,,,,"+"T"+"~~~~~~E~~~~~~"+"TTT",
"TT#.r.m.#,"+",,,,,,,TT,,,,,,,~~~,,"+"T"+"~~~~~~~~~~~~~"+"TTT",
"TT#######,"+",,,,,,,T,,,,,,,~~~~~,"+"TTTTTTTTTTTTTTTTT",
"TTTTTTTTT,"+",,,,,,,,,,,,,,~~~~~~,"+"TTTTTTTTTTTTTTTTT",
"TTTTTTTTT,"+",,,,,,,,,,,,,,,~~~~,,"+"TTTTTTTTTTTTTTTTT",
"TTTTTTTTTT"+",,,,,,,,,,T,,,,,,,,,,"+"TTTTTTTTTTTTTTTTT",
"TTTTTTTTTT"+",,,,,,,,,,,,,,,,,T,,,"+"TTTTTTTTTTTTTTTTT",
"TTTTTTTTTT"+",,cq,p,,,,,,,,,,,,,,,"+"TTTTTTTTTTTTTTTTT",
"TTTTTTTTTT"+",,,,,,,,,,,,,,,,,,,,,"+"TTTTTTTTTTTTTTTTT",
"TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT".slice(0,48),
"TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT".slice(0,48)];
export const MW = 96, MH = 56;
const G = Array.from({ length: MH }, (_, y) => (HOME[y] || '').padEnd(MW, 'T').split(''));
const put = (x, y, s) => { for (let i = 0; i < s.length; i++) if (s[i] !== ' ') G[y][x + i] = s[i]; };
const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) G[y][x] = c; };
const room = (x0, y0, x1, y1, w, f) => { rect(x0, y0, x1, y1, w); rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, f); };
const picture = (x, y, rows) => rows.forEach((r, i) => put(x, y + i, r));

// ---- changes to the old house: a stair up out of the hall, a way through the cellar wall, Grace's drawing moved to her own room
G[8][20] = 'U'; G[4][0] = 'Q'; G[15][26] = '.';
// ---- the iron gate and the swamp
put(45, 10, '5,,'); rect(48, 2, 71, 29, '~');
rect(46, 9, 50, 12, ','); put(45, 9, 'T'); put(45, 11, 'T'); put(45, 12, 'T'); rect(46, 12, 47, 12, 'T');
for (const [x, y] of [[48, 2], [49, 2], [50, 2], [51, 2], [48, 3], [49, 3], [48, 4], [48, 5], [47, 13], [48, 27], [48, 28], [48, 29], [49, 28], [49, 29], [50, 29], [69, 2], [70, 2], [71, 2], [71, 3], [70, 3], [71, 4], [68, 29], [69, 29], [70, 29], [71, 29], [71, 28], [70, 28]]) G[y][x] = 'T';
rect(51, 10, 58, 10, '+'); rect(59, 8, 63, 13, ','); put(59, 8, 'T'); put(63, 13, 'T'); put(59, 13, '~');
rect(61, 5, 61, 7, '+'); rect(57, 3, 65, 4, ','); put(62, 5, ',,,'); put(57, 3, 'T'); put(60, 3, 'T'); // the wreck's island
rect(60, 14, 60, 18, '+'); rect(55, 19, 65, 27, ','); put(55, 19, 'T'); put(65, 19, 'T'); put(55, 27, 'TT'); put(64, 27, 'TT'); put(56, 19, 'T');
room(57, 21, 63, 25, '#', '.'); G[21][60] = 'D'; // the gar-hunter's cabin
rect(64, 10, 69, 10, '+'); rect(70, 10, 72, 10, '%');
rect(52, 15, 54, 16, ','); put(53, 15, 'T'); put(67, 17, ',,'); put(66, 18, 'T,,'); put(68, 6, 'T,'); // islets
// ---- the churchyard and the chapel
rect(72, 1, 94, 29, 'T'); rect(73, 5, 77, 28, ','); rect(72, 9, 72, 11, ','); G[10][72] = '%'; G[9][72] = '~'; G[11][72] = '~';
rect(73, 14, 93, 27, ','); put(73, 5, 'TT'); put(73, 28, 'TTTTT');
for (const [x, y] of [[73, 27], [74, 27], [80, 21], [86, 17], [93, 14], [93, 15], [92, 14], [93, 27], [92, 27], [76, 24], [88, 24], [73, 20]]) G[y][x] = 'T';
room(78, 4, 93, 12, 'P', '.'); rect(89, 5, 89, 11, 'P'); rect(90, 8, 92, 8, 'P'); G[8][78] = 'D'; G[6][89] = 'D'; G[10][89] = 'D'; G[8][89] = 'X';
rect(93, 4, 93, 12, 'P');
// ---- upstairs
picture(2, 34, [
  'WWWWWWWWWWWWWWWWWWWWWW',
  'W......W......W......W',
  'W......W......W......W',
  'W......W......W......W',
  'W......W......W......W',
  'WWWDWWWWWWDWWWWWWW6WWW',
  'W....................W',
  'W....................V',
  'WWWWDWWWWWWWWWWDWWWWWW',
  'W........W...........W',
  'W........W...........W',
  'W........D...........W',
  'W........W...........W',
  'WWWWWWWWWWWWWWWWWWWWWW']);
// ---- the crypt under the chapel, and the drain that runs back to the river
picture(27, 33, [
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBB________BBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'B_____BB________BBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'B_____BB_B____B_BBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'Y_______________BBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'B_____BB_B____B_BBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'B_____BB________BBBBBBB___________BBBBBBBBBB',
  'BBBBBBBB________BBBBBBB___________BBBBBBBBBB',
  'BBBBBBBBBBBB__BBBBBBBBB___________BBBBBBBBBB',
  'BBBBBBBBBBBB__BBBBBBBBB___________BBBBBBBBBB',
  'BBBB______________BBBBB___________BBBBBBBBBB',
  'BBBB______________________________________BB',
  'BBBB___BB____BB___________________________ZB',
  'BBBB___BB____BB___BBBBB___________BBBBBBBBBB',
  'BBBB______________BBBBB___________BBBBBBBBBB',
  'BBBB______________BBBBB___________BBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBBBB___________BBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBBBB___________BBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB']);
export const RAW = G.map(r => r.join(''));
// named places, for the map, the light, the fog and the sound of a room: first match wins (x1, y1 inclusive)
export const AREAS = [
  { id: 'cellar', name: 'THE CELLAR', x0: 0, y0: 0, x1: 9, y1: 10, in: 1, fog: [0x050605, .075] },
  { id: 'upstairs', name: 'UPSTAIRS', x0: 2, y0: 34, x1: 23, y1: 47, in: 1, fog: [0x070605, .062] },
  { id: 'crypt', name: 'THE CRYPT', x0: 27, y0: 33, x1: 70, y1: 51, in: 1, fog: [0x030605, .078] },
  { id: 'cabin', name: "TOLLIVER'S CABIN", x0: 57, y0: 21, x1: 63, y1: 25, in: 1, fog: [0x0b0e10, .066] },
  { id: 'chapel', name: 'THE CHAPEL', x0: 78, y0: 4, x1: 93, y1: 12, in: 1, fog: [0x07090c, .05] },
  { id: 'yard2', name: 'THE CHURCHYARD', x0: 72, y0: 1, x1: 95, y1: 30, fog: [0x0c1114, .072] },
  { id: 'swamp', name: 'THE MIRE', x0: 46, y0: 0, x1: 71, y1: 31, fog: [0x0b1213, .085] },
  { id: 'garage', name: 'THE GARAGE', x0: 30, y0: 2, x1: 45, y1: 9, in: 1, fog: [0x070a0e, .05] },
  { id: 'boathouse', name: 'THE BOATHOUSE', x0: 32, y0: 12, x1: 44, y1: 18, in: 1, fog: [0x070a0e, .05] },
  { id: 'house', name: 'THE GRELL HOUSE', x0: 12, y0: 2, x1: 29, y1: 17, in: 1, fog: [0x070a0e, .05] },
  { id: 'yard', name: 'THE YARD', x0: 0, y0: 0, x1: 95, y1: 55, fog: [0x070a0e, .05] },
];
export const areaAt = (x, y) => AREAS.find(a => x >= a.x0 && x < a.x1 + 1 && y >= a.y0 && y < a.y1 + 1);
