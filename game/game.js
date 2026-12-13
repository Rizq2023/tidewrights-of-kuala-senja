'use strict';
/* ============================================================
   TIDEWRIGHTS OF KUALA SENJA
   Turn-based tactics on a harbour that floods while you fight.
   The tide rises every 2 rounds and drowns the low tiles.
   Open or close a sluice gate to send that water at the raiders
   -- or to keep it off the townsfolk you are trying to save.
   One file, canvas 2D isometric, no network, no assets.
   12 maps - 8 keeper classes - 24 abilities - 12 raider types
   8 terrains - 6 statuses - 3 difficulties - 36 medals
   ============================================================ */

const TILE_W = 68, TILE_H = 34;
const BOARD_X = 452, BOARD_Y = 152;      // iso origin (top corner of tile 0,0 area)
const PANEL_X = 916;                     // right-hand panel starts here

/* ---------- 8 terrains: elevation decides who floods first ---------- */
const TERRAINS_8 = {
  lowDock:  { name:'Low dock',   elev:0, cost:1, cover:0,    colour:'#8a6844', edge:'#6d5133' },
  dock:     { name:'Dock',       elev:1, cost:1, cover:0,    colour:'#a37c4e', edge:'#7d5c38' },
  mud:      { name:'Mudflat',    elev:0, cost:2, cover:0,    colour:'#6e5a43', edge:'#55432f' },
  shallow:  { name:'Shallows',   elev:0, cost:2, cover:0,    colour:'#3d7f8c', edge:'#2c5f6a', water:true },
  deep:     { name:'Deep water', elev:-1,cost:3, cover:0,    colour:'#1f5d75', edge:'#17475c', water:true },
  crate:    { name:'Crates',     elev:1, cost:2, cover:0.30, colour:'#b08a55', edge:'#86663c', crate:true },
  roof:     { name:'Roof',       elev:2, cost:2, cover:0.15, colour:'#9c4f3d', edge:'#783c2e', roof:true },
  bridge:   { name:'Bridge',     elev:1, cost:1, cover:0,    colour:'#7c5c39', edge:'#5d4429', bridge:true },
};

/* ---------- 6 statuses ---------- */
const STATUSES_6 = {
  wet:      { name:'Wet',      icon:'~', note:'takes +2 from lantern-light and powder' },
  burning:  { name:'Burning',  icon:'*', note:'2 damage at round start' },
  netted:   { name:'Netted',   icon:'#', note:'cannot move next turn' },
  swept:    { name:'Swept',    icon:'>', note:'the current shoved it one tile' },
  inspired: { name:'Inspired', icon:'+', note:'+1 AP this round' },
  panicked: { name:'Panicked', icon:'!', note:'wanders instead of fighting' },
};

/* ---------- 8 keeper classes, 3 abilities each = 24 ---------- */
const CLASSES_8 = [
  { id:'lantern', name:'Lantern-Keeper', glyph:'L', colour:'#e8a33d', hp:22, move:4, range:3, dmg:5, speed:7,
    blurb:'Carries the harbour light. Allies near her fight braver.' },
  { id:'ferry',   name:'Ferryman',       glyph:'F', colour:'#3da6a0', hp:26, move:5, range:1, dmg:7, speed:6,
    blurb:'Fastest in water. Shoves raiders off the dock edge.' },
  { id:'sluice',  name:'Sluice-Warden',  glyph:'S', colour:'#5b8dd9', hp:24, move:4, range:2, dmg:6, speed:5,
    blurb:'Works a sluice gate for free once every round.' },
  { id:'net',     name:'Net-Caster',     glyph:'N', colour:'#7fb069', hp:20, move:4, range:3, dmg:4, speed:8,
    blurb:'Throws weighted nets that pin raiders in the rising water.' },
  { id:'harpoon', name:'Harpooner',      glyph:'H', colour:'#c65d3d', hp:23, move:4, range:4, dmg:6, speed:6,
    blurb:'Drags a raider two tiles toward her, ideally into deep water.' },
  { id:'powder',  name:'Powder Runner',  glyph:'P', colour:'#d94f4f', hp:18, move:5, range:2, dmg:8, speed:9,
    blurb:'Runs powder kegs into crowds. The keg does not care who is wet.' },
  { id:'reader',  name:'Tide-Reader',    glyph:'T', colour:'#9b7ed9', hp:19, move:4, range:3, dmg:5, speed:8,
    blurb:'Reads the water a round early and marks who it will take.' },
  { id:'roof',    name:'Roof-Runner',    glyph:'R', colour:'#e0c341', hp:20, move:6, range:2, dmg:6, speed:10,
    blurb:'Crosses rooftops like streets and drops on raiders below.' },
];

/* kind drives the effect code in applyAbility(); unlock = campaign map index needed */
const ABILITIES_24 = [
  // Lantern-Keeper
  { cls:'lantern', name:'Kindle Courage', kind:'inspire', power:1, range:3, cd:2, unlock:0, note:'ally +1 AP, clears panic' },
  { cls:'lantern', name:'Lantern Flare',  kind:'blast',   power:4, range:3, cd:2, unlock:2, note:'light burns wet raiders +2' },
  { cls:'lantern', name:'Dawn Chorus',    kind:'healAll', power:4, range:99,cd:4, unlock:6, note:'every keeper heals 4' },
  // Ferryman
  { cls:'ferry',   name:'Pole Shove',     kind:'push',    power:2, range:1, cd:1, unlock:0, note:'shove a raider 2 tiles' },
  { cls:'ferry',   name:'Ride the Current',kind:'dash',   power:4, range:0, cd:2, unlock:2, note:'move 4 extra tiles in water' },
  { cls:'ferry',   name:'Capsize',        kind:'blast',   power:7, range:1, cd:3, unlock:6, note:'huge hit, double in deep water' },
  // Sluice-Warden
  { cls:'sluice',  name:'Gatekeeper',     kind:'sluice',  power:1, range:2, cd:1, unlock:0, note:'open/close a gate at range 2' },
  { cls:'sluice',  name:'Backwash',       kind:'pushAll', power:1, range:2, cd:3, unlock:3, note:'current shoves nearby raiders' },
  { cls:'sluice',  name:'Hold the River', kind:'freezeTide',power:1,range:0, cd:5, unlock:7, note:'tide does not rise next time' },
  // Net-Caster
  { cls:'net',     name:'Weighted Net',   kind:'net',     power:2, range:3, cd:2, unlock:0, note:'raider cannot move, takes 2' },
  { cls:'net',     name:'Dragnet',        kind:'netAll',  power:2, range:3, cd:4, unlock:3, note:'nets every raider in a cross' },
  { cls:'net',     name:'Sinker Line',    kind:'blast',   power:8, range:3, cd:3, unlock:7, note:'brutal vs netted or wet raiders' },
  // Harpooner
  { cls:'harpoon', name:'Reel In',        kind:'pull',    power:2, range:4, cd:1, unlock:0, note:'drag a raider 2 tiles closer' },
  { cls:'harpoon', name:'Pin to the Post',kind:'net',     power:5, range:4, cd:3, unlock:4, note:'5 damage and rooted' },
  { cls:'harpoon', name:'Whale Line',     kind:'pullAll', power:2, range:4, cd:4, unlock:8, note:'drags two raiders at once' },
  // Powder Runner
  { cls:'powder',  name:'Keg Toss',       kind:'bomb',    power:6, range:3, cd:2, unlock:0, note:'explodes in a cross, friendly fire' },
  { cls:'powder',  name:'Wet Fuse Trick', kind:'bomb',    power:9, range:3, cd:3, unlock:4, note:'bigger keg, same warning' },
  { cls:'powder',  name:'Harbour Thunder',kind:'bomb',    power:12,range:4, cd:5, unlock:8, note:'the whole dock hears it' },
  // Tide-Reader
  { cls:'reader',  name:'Mark of the Tide',kind:'mark',   power:3, range:4, cd:1, unlock:0, note:'marked raiders take +3 from all' },
  { cls:'reader',  name:'Read the Swell', kind:'forecastTide',power:1,range:0,cd:3,unlock:3, note:'see + delay the next rise' },
  { cls:'reader',  name:'The Water Decides',kind:'drown', power:10,range:4, cd:4, unlock:8, note:'10 to a raider standing in water' },
  // Roof-Runner
  { cls:'roof',    name:'Drop Attack',    kind:'blast',   power:7, range:2, cd:1, unlock:0, note:'+3 more from a rooftop' },
  { cls:'roof',    name:'Tile Runner',    kind:'dash',    power:5, range:0, cd:2, unlock:4, note:'move 5 extra tiles, roofs free' },
  { cls:'roof',    name:'Rain of Tiles',  kind:'bomb',    power:7, range:3, cd:3, unlock:8, note:'roof tiles in a cross' },
];

/* ---------- 12 raider types; ai tag drives the state machine ---------- */
const ENEMIES_12 = [
  { id:'raider',    name:'Tide Raider',     glyph:'r', colour:'#8c3b3b', hp:14, move:4, range:1, dmg:5, speed:5, ai:'chase' },
  { id:'crossbow',  name:'Crossbow Raider', glyph:'x', colour:'#7a4a6e', hp:11, move:3, range:4, dmg:5, speed:6, ai:'shoot' },
  { id:'boat',      name:'Boat Raider',     glyph:'b', colour:'#3b6e8c', hp:16, move:6, range:1, dmg:6, speed:7, ai:'boat' },
  { id:'torch',     name:'Torch Raider',    glyph:'t', colour:'#c96a2c', hp:12, move:4, range:1, dmg:4, speed:6, ai:'torch' },
  { id:'netter',    name:'Net Raider',      glyph:'n', colour:'#5e7a3b', hp:13, move:4, range:3, dmg:3, speed:7, ai:'net' },
  { id:'brute',     name:'Dock Brute',      glyph:'B', colour:'#6e2f2f', hp:30, move:3, range:1, dmg:9, speed:3, ai:'chase' },
  { id:'priest',    name:'Tide-Priest',     glyph:'p', colour:'#4a3b8c', hp:15, move:3, range:3, dmg:4, speed:4, ai:'priest' },
  { id:'sapper',    name:'Sapper',          glyph:'s', colour:'#8c7a3b', hp:12, move:5, range:1, dmg:4, speed:8, ai:'sapper' },
  { id:'hound',     name:'Harbour Hound',   glyph:'h', colour:'#7a5c3b', hp:9,  move:7, range:1, dmg:4, speed:11,ai:'chase' },
  { id:'captain',   name:'Raider Captain',  glyph:'C', colour:'#a02c4a', hp:34, move:4, range:2, dmg:8, speed:6, ai:'captain' },
  { id:'diver',     name:'Diver',           glyph:'d', colour:'#2c6e6e', hp:13, move:5, range:1, dmg:7, speed:9, ai:'diver' },
  { id:'bombard',   name:'Bombardier',      glyph:'o', colour:'#8c3b6e', hp:12, move:3, range:4, dmg:6, speed:4, ai:'bomb' },
];

/* ---------- 12 campaign maps ----------
   channel: where the deep water runs; objective: rout/rescue/survive;
   foes: raider ids; sluices/civilians counted, placed by the builder. */
const MAPS_12 = [
  { name:'1. First Water at Dusk',   w:11,h:9, seed:11, channel:'west',  tide:0, rounds:12, objective:'rout',
    foes:['raider','raider','crossbow','hound'], civilians:0, sluices:1,
    brief:'Drive the raiders off the low dock before the water takes it.' },
  { name:'2. The Gate at Kuala Senja',w:12,h:9, seed:23, channel:'mid',   tide:0, rounds:12, objective:'rout',
    foes:['raider','boat','crossbow','netter','raider'], civilians:0, sluices:1,
    brief:'One sluice gate. Open it and the east basin floods — raiders included.' },
  { name:'3. Lanterns in the Shallows',w:12,h:10,seed:37,channel:'east', tide:1, rounds:12, objective:'rescue',
    foes:['raider','torch','hound','crossbow','boat'], civilians:3, sluices:1,
    brief:'Three fisherfolk are cut off. Walk them to the high dock, alive.' },
  { name:'4. Roofline Ambush',       w:12,h:10,seed:41, channel:'mid',   tide:0, rounds:12, objective:'rout',
    foes:['crossbow','crossbow','diver','raider','netter','hound'], civilians:0, sluices:2,
    brief:'Crossbows on the roofs. The Roof-Runner earns her keep here.' },
  { name:'5. The Sapper\u2019s Errand', w:12,h:10,seed:53, channel:'west',  tide:1, rounds:11, objective:'rescue',
    foes:['sapper','raider','boat','torch','crossbow','hound'], civilians:3, sluices:2,
    brief:'A sapper is coming for your gates while the water climbs.' },
  { name:'6. Powder and Rain',       w:13,h:10,seed:67, channel:'mid',   tide:0, rounds:12, objective:'rout',
    foes:['brute','raider','bombard','netter','boat','crossbow'], civilians:0, sluices:2,
    brief:'A brute in the middle, a bombardier behind him. Mind the kegs.' },
  { name:'7. The Priest Calls Water',w:13,h:10,seed:71, channel:'east',  tide:1, rounds:11, objective:'rout',
    foes:['priest','raider','diver','diver','crossbow','hound'], civilians:2, sluices:2,
    brief:'The Tide-Priest makes the water rise faster. Silence him first.' },
  { name:'8. Night Ferry',           w:13,h:11,seed:83, channel:'mid',   tide:1, rounds:12, objective:'rescue',
    foes:['boat','boat','netter','torch','raider','crossbow','hound'], civilians:4, sluices:2,
    brief:'Four townsfolk, one ferry dock, and boats coming out of the dark.' },
  { name:'9. Hold the Lighthouse',   w:13,h:11,seed:89, channel:'west',  tide:0, rounds:8,  objective:'survive',
    foes:['raider','brute','crossbow','boat','netter','torch','hound'], civilians:0, sluices:2,
    brief:'Hold the lighthouse dock for 8 rounds. The light must not go out.' },
  { name:'10. Two Gates, One River', w:14,h:11,seed:97, channel:'mid',   tide:1, rounds:12, objective:'rescue',
    foes:['sapper','priest','raider','bombard','diver','crossbow','boat'], civilians:4, sluices:3,
    brief:'Three gates, four townsfolk, and a priest who loves high water.' },
  { name:'11. The Captain\u2019s Price',w:14,h:11,seed:103,channel:'east', tide:1, rounds:12, objective:'rout',
    foes:['captain','raider','raider','crossbow','netter','hound','boat'], civilians:2, sluices:2,
    brief:'The Captain pays his raiders in courage. Take him off the board.' },
  { name:'12. The Night the River Stood Up',w:14,h:12,seed:109,channel:'mid',tide:2,rounds:13,objective:'rescue',
    foes:['captain','priest','brute','bombard','diver','sapper','crossbow','boat'], civilians:4, sluices:3,
    brief:'Captain and priest together, water already at the doorsteps. Save who you can.' },
];

const DIFFICULTIES_3 = [
  { id:'calm',   name:'Calm Water',  foeHp:0.85, foeDmg:0.8,  note:'learn the harbour' },
  { id:'tide',   name:'Rising Tide', foeHp:1.0,  foeDmg:1.0,  note:'the intended fight' },
  { id:'storm',  name:'Storm Surge', foeHp:1.2,  foeDmg:1.25, note:'for tidewrights only' },
];

/* 36 medals: 3 per map */
const MEDAL_KINDS_3 = ['No townsfolk lost', 'Finished fast', 'Every sluice gate worked'];

/* ---------- seeded rng so a map replays the same way ---------- */
function mulberry(seed){ let a = seed >>> 0; return function(){
  a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const key = (x,y)=>x+','+y;
const dist = (a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);

/* ---------- campaign progress, kept between visits ---------- */
const SAVE_KEY = 'tidewrights-kuala-senja-v1';
let campaign = { unlocked:0, medals:{}, difficulty:1, xp:0 };
try { const raw = localStorage.getItem(SAVE_KEY); if (raw) campaign = Object.assign(campaign, JSON.parse(raw)); } catch(e){}
function saveCampaign(){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(campaign)); } catch(e){} }

/* ---------- battle state ---------- */
let S = null;               // the whole battle
let screen = 'battle';      // battle | campaign | help
let hoverTile = null, mouse = {x:0,y:0};
let buttons = [];           // rebuilt every frame: {x,y,w,h,label,fn,hot}
let muted = false, audioCtx = null;

function beep(freq, dur, type){
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.06, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (dur||0.12));
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + (dur||0.12));
  } catch(e){}
}

/* Build one map: terrain from a channel + seeded dressing, then place
   keepers west, raiders east, townsfolk low, gates on the channel edge. */
function buildMap(mapIndex, difficultyIndex){
  const def = MAPS_12[mapIndex], diff = DIFFICULTIES_3[difficultyIndex];
  const rnd = mulberry(def.seed * 7919 + 13);
  const tiles = [];
  const channelX = def.channel === 'west' ? 2 : def.channel === 'east' ? def.w - 3 : Math.floor(def.w/2);
  for (let y=0;y<def.h;y++){ tiles.push([]);
    for (let x=0;x<def.w;x++){
      let t;
      const dChan = Math.abs(x - channelX);
      if (dChan === 0) t = 'deep';
      else if (dChan === 1) t = rnd() < 0.55 ? 'shallow' : 'lowDock';
      else if (x >= def.w - 2) t = 'dock';                       // high safe dock, east
      else if (x <= 1) t = 'dock';                               // keeper dock, west
      else {
        const r = rnd();
        t = r < 0.16 ? 'lowDock' : r < 0.24 ? 'mud' : r < 0.34 ? 'crate'
          : r < 0.44 ? 'roof' : r < 0.50 ? 'bridge' : 'dock';
      }
      if (y === Math.floor(def.h/2) && dChan <= 1) t = 'bridge'; // one crossing, mid-map
      tiles[y].push({ x, y, terrain:t, gate:null });
    }
  }
  // sluice gates sit on the channel edge, spread down the map
  const gates = [];
  for (let i=0;i<def.sluices;i++){
    const gy = clamp(Math.round((i+1) * def.h / (def.sluices+1)), 1, def.h-2);
    const gx = clamp(channelX + 1, 1, def.w-2);
    const gate = { x:gx, y:gy, open:false, used:false, broken:false };
    tiles[gy][gx].terrain = 'bridge'; tiles[gy][gx].gate = gate; gates.push(gate);
  }
  const occupied = new Set(gates.map(g=>key(g.x,g.y)));
  function freeTile(x0,x1,yPref){
    for (let tries=0;tries<200;tries++){
      const x = x0 + Math.floor(rnd()*(x1-x0+1));
      const y = clamp(yPref + Math.floor(rnd()*5)-2, 0, def.h-1);
      const t = tiles[y][x];
      if (!occupied.has(key(x,y)) && t.terrain !== 'deep'){ occupied.add(key(x,y)); return {x,y}; }
    }
    return {x:x0,y:0};
  }
  // six keepers march in a fixed roster order; later maps field all six
  const roster = ['lantern','sluice','ferry','net','harpoon','roof','powder','reader'];
  const keeperCount = mapIndex < 2 ? 4 : mapIndex < 5 ? 5 : 6;
  const units = [];
  roster.slice(0, keeperCount).forEach((clsId,i)=>{
    const c = CLASSES_8.find(k=>k.id===clsId);
    const p = freeTile(0,1, 1 + i*Math.floor(def.h/keeperCount));
    units.push({ side:'player', cls:clsId, name:c.name, glyph:c.glyph, colour:c.colour,
      x:p.x, y:p.y, hp:c.hp, maxHp:c.hp, move:c.move, range:c.range, dmg:c.dmg, speed:c.speed,
      ap:2, status:{}, cds:{}, alive:true, moved:false });
  });
  const foes = def.foes.map((foeId,i)=>{
    const e = ENEMIES_12.find(k=>k.id===foeId);
    const p = freeTile(def.w-4, def.w-1, 1 + i*Math.floor(def.h/Math.max(1,def.foes.length)));
    const hp = Math.round(e.hp * diff.foeHp);
    return { side:'enemy', cls:foeId, name:e.name, glyph:e.glyph, colour:e.colour, ai:e.ai,
      x:p.x, y:p.y, hp, maxHp:hp, move:e.move, range:e.range,
      dmg:Math.max(1,Math.round(e.dmg*diff.foeDmg)), speed:e.speed,
      ap:2, status:{}, cds:{}, alive:true, state:'patrol', telegraph:null };
  });
  const civilians = [];
  for (let i=0;i<def.civilians;i++){
    const p = freeTile(2, Math.max(3,def.w-5), 1 + i*2);
    civilians.push({ side:'civilian', cls:'townsfolk', name:'Townsfolk', glyph:'v', colour:'#e8d44d',
      x:p.x, y:p.y, hp:8, maxHp:8, move:3, range:0, dmg:0, speed:2,
      ap:1, status:{}, cds:{}, alive:true, saved:false });
  }
  S = { mapIndex, def, diff, tiles, gates, units, foes, civilians,
        round:1, tide:def.tide, tideHeld:false, phase:'player',
        selected:null, mode:'move', abilityPick:null, forecast:null,
        log:[], replay:[], undoStack:[], over:null, sluiceUsed:new Set(),
        civiliansLost:0, civiliansSaved:0, anim:null, banner:null, shake:0 };
  logLine(def.name + ' — ' + def.brief);
  logLine('The tide rises every 2 rounds. Low tiles drown first.');
  selectUnit(units[0]);
  computeTelegraphs();
  return S;
}

function allActors(){ return S.units.concat(S.foes, S.civilians).filter(a=>a.alive); }
function actorAt(x,y){ return allActors().find(a=>a.x===x && a.y===y) || null; }
function tileAt(x,y){ return (x<0||y<0||x>=S.def.w||y>=S.def.h) ? null : S.tiles[y][x]; }
function logLine(text){ S.log.push(text); if (S.log.length>60) S.log.shift(); S.replay.push('R'+S.round+' '+text); }

/* ---------- water: tide level vs tile elevation, gates bend it ---------- */
function waterDepth(tile){
  // a closed gate holds one level of water off the basin east of it;
  // an open gate lets one extra level pour into that basin
  let level = S.tide;
  const west = S.gates.filter(g=>!g.broken && tile.x > g.x)
    .sort((a,b)=>b.x-a.x)[0];   // only the nearest gate bends this tile
  if (west) level += west.open ? 1 : -1;
  level = clamp(level, 0, 4);
  return level - TERRAINS_8[tile.terrain].elev;   // >0 means under water
}
function isFlooded(tile){ return waterDepth(tile) > 0 || TERRAINS_8[tile.terrain].water; }
function roundsUntilRise(){ return 2 - ((S.round - 1) % 2); }

/* ---------- movement: BFS with terrain + water costs ---------- */
function moveCosts(unit){
  const budget = unit.move + (unit.status.inspired ? 1 : 0);
  const cost = new Map([[key(unit.x,unit.y),0]]), prev = new Map();
  const queue = [{x:unit.x,y:unit.y,c:0}];
  while (queue.length){
    queue.sort((a,b)=>a.c-b.c);
    const cur = queue.shift();
    if (cur.c > cost.get(key(cur.x,cur.y))) continue;
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=cur.x+dx, ny=cur.y+dy, t=tileAt(nx,ny);
      if (!t) continue;
      const occ = actorAt(nx,ny);
      if (occ && occ !== unit && occ.side !== unit.side) continue; // allies: pass through, never stop
      let step = TERRAINS_8[t.terrain].cost;
      const depth = waterDepth(t);
      if (depth > 0) step += unit.cls==='ferry' || unit.ai==='boat' || unit.ai==='diver' ? 0 : depth;
      if (unit.cls==='roof' && t.terrain==='roof') step = 1;
      if (unit.status.netted) continue;
      const nc = cur.c + step;
      if (nc <= budget && nc < (cost.get(key(nx,ny)) ?? 99)){
        cost.set(key(nx,ny), nc); prev.set(key(nx,ny), key(cur.x,cur.y));
        queue.push({x:nx,y:ny,c:nc});
      }
    }
  }
  cost.delete(key(unit.x,unit.y));
  for (const k of [...cost.keys()]){ const [x,y]=k.split(',').map(Number);
    const occ=actorAt(x,y); if (occ && occ!==unit) cost.delete(k); }
  return { cost, prev };
}
function attackTiles(unit){
  const out = [];
  for (let y=0;y<S.def.h;y++) for (let x=0;x<S.def.w;x++)
    if (Math.abs(x-unit.x)+Math.abs(y-unit.y) <= unit.range && !(x===unit.x&&y===unit.y)) out.push({x,y});
  return out;
}

/* ---------- forecast: shown before any attack is confirmed ---------- */
function forecastAttack(attacker, defender){
  const tile = tileAt(defender.x, defender.y);
  let hit = 0.88 - TERRAINS_8[tile.terrain].cover;
  if (TERRAINS_8[tileAt(attacker.x,attacker.y).terrain].elev > TERRAINS_8[tile.terrain].elev) hit += 0.08;
  if (defender.status.netted) hit += 0.15;
  hit = clamp(hit, 0.35, 0.97);
  let dmg = attacker.dmg;
  if (defender.status.marked) dmg += 3;
  if (defender.status.wet && attacker.cls==='lantern') dmg += 2;
  if (attacker.side==='enemy' && S.foes.some(f=>f.alive && f.ai==='captain' && dist(f,attacker)<=3 && f!==attacker)) dmg += 2;
  const counter = defender.alive && defender.range >= dist(attacker,defender) && defender.dmg > 0
    ? Math.max(1, Math.floor(defender.dmg/2)) : 0;
  return { attacker, defender, hit, dmg, counter,
           kills: dmg >= defender.hp, drowns: waterDepth(tile) >= 2 };
}

/* ---------- snapshots for the one-step undo ---------- */
function snapshot(){
  return JSON.stringify({ units:S.units, foes:S.foes, civilians:S.civilians,
    round:S.round, tide:S.tide, gates:S.gates, civiliansLost:S.civiliansLost,
    civiliansSaved:S.civiliansSaved, log:S.log.slice() });
}
function pushUndo(){ S.undoStack.push(snapshot()); if (S.undoStack.length>12) S.undoStack.shift(); }
function doUndo(){
  if (S.phase!=='player' || !S.undoStack.length) return;
  const s = JSON.parse(S.undoStack.pop());
  Object.assign(S, s); S.sluiceUsed = new Set(S.gates.map((g,i)=>g.used?i:-1).filter(i=>i>=0));
  S.forecast = null; S.abilityPick = null;
  selectUnit(S.units.find(u=>u.alive && u.ap>0) || S.units.find(u=>u.alive));
  computeTelegraphs(); logLine('Undone. The water forgets, this once.'); beep(330,0.1);
}

function selectUnit(unit){
  if (!unit) return;
  S.selected = unit; S.mode = 'move'; S.abilityPick = null; S.forecast = null;
}
function abilitiesOf(unit){
  return ABILITIES_24.filter(a=>a.cls===unit.cls)
    .map(a=>Object.assign({}, a, { locked: S.mapIndex < a.unlock, cdLeft: unit.cds[a.name]||0 }));
}

function hurt(target, amount, why){
  if (!target.alive) return;
  target.hp -= amount;
  floatText(target.x, target.y, '-'+amount, target.side==='player' ? '#ff8a7a' : '#ffd76a');
  if (target.hp <= 0){
    target.hp = 0; target.alive = false;
    logLine(target.name + ' goes down' + (why ? ' ('+why+')' : '') + '.');
    if (target.side==='civilian'){ S.civiliansLost++; logLine('A townsfolk is lost. The harbour will remember.'); }
    beep(140,0.25,'triangle');
  }
}
let floaters = [];
function floatText(x,y,text,colour){ floaters.push({x,y,text,colour,age:0}); }

function tryMove(unit, x, y){
  if (unit.ap < 1 || S.phase!=='player') return false;
  const { cost } = moveCosts(unit);
  if (!cost.has(key(x,y))) return false;
  pushUndo();
  unit.x = x; unit.y = y; unit.ap--; unit.moved = true;
  const t = tileAt(x,y);
  if (isFlooded(t)) unit.status.wet = 2;
  logLine(unit.name + ' moves to ' + TERRAINS_8[t.terrain].name.toLowerCase() + '.');
  beep(520,0.07);
  afterPlayerAction(unit);
  return true;
}

function confirmAttack(){
  const f = S.forecast; if (!f) return;
  const a = f.attacker, d = f.defender;
  pushUndo(); S.forecast = null; a.ap--;
  if (Math.random() < f.hit){
    hurt(d, f.dmg, a.name);
    logLine(a.name + ' hits ' + d.name + ' for ' + f.dmg + '.');
    beep(220,0.12,'square');
    if (d.alive && f.counter > 0){ hurt(a, f.counter, 'counter'); logLine(d.name + ' counters for ' + f.counter + '.'); }
  } else { logLine(a.name + ' misses ' + d.name + '.'); floatText(d.x,d.y,'MISS','#cfe3f2'); beep(180,0.1); }
  afterPlayerAction(a);
}

/* every one of the 24 abilities lands here, by kind */
function applyAbility(unit, ability, tx, ty){
  if (unit.ap < 1 || ability.locked || ability.cdLeft > 0) return false;
  const target = actorAt(tx,ty);
  const needsFoe = ['blast','push','net','pull','mark','drown'].includes(ability.kind);
  if (needsFoe && (!target || target.side!=='enemy')) return false;
  if (dist(unit,{x:tx,y:ty}) > ability.range && ability.range < 90) return false;
  pushUndo(); unit.ap--; unit.cds[ability.name] = ability.cd;
  const P = ability.power;
  switch (ability.kind){
    case 'inspire': {
      const ally = target && target.side==='player' ? target : unit;
      ally.ap += P; ally.status.inspired = 1; delete ally.status.panicked;
      logLine(unit.name + ' kindles courage in ' + ally.name + ' (+1 AP).'); break; }
    case 'healAll':
      S.units.filter(u=>u.alive).forEach(u=>{ u.hp = Math.min(u.maxHp, u.hp+P); floatText(u.x,u.y,'+'+P,'#9fe8a8'); });
      logLine('Dawn Chorus: every keeper heals ' + P + '.'); break;
    case 'blast': {
      let dmg = P;
      if (target.status.wet && unit.cls==='lantern') dmg += 2;
      if ((target.status.netted || target.status.wet) && ability.name==='Sinker Line') dmg += 3;
      if (ability.name==='Capsize' && waterDepth(tileAt(target.x,target.y))>0) dmg *= 2;
      if (ability.name==='Drop Attack' && tileAt(unit.x,unit.y).terrain==='roof') dmg += 3;
      hurt(target, dmg, ability.name); logLine(ability.name + ' hits ' + target.name + ' for ' + dmg + '.'); break; }
    case 'push': case 'pull': {
      const dir = ability.kind==='push' ? 1 : -1;
      hurt(target, 2, ability.name);
      for (let i=0;i<P;i++){
        const nx = target.x + Math.sign(target.x-unit.x)*dir, ny = target.y + Math.sign(target.y-unit.y)*dir;
        const t = tileAt(nx,ny);
        if (!t || actorAt(nx,ny)) break;
        target.x = nx; target.y = ny; target.status.swept = 1;
        if (waterDepth(t) >= 2){ hurt(target, 3, 'deep water'); logLine(target.name + ' is dragged into deep water!'); }
      }
      logLine(ability.name + ': ' + target.name + ' is ' + (dir>0?'shoved':'reeled in') + '.'); break; }
    case 'pushAll':
      S.foes.filter(f=>f.alive && dist(f,unit)<=ability.range).forEach(f=>{
        const nx=f.x+Math.sign(f.x-unit.x), ny=f.y+Math.sign(f.y-unit.y), t=tileAt(nx,ny);
        if (t && !actorAt(nx,ny)){ f.x=nx; f.y=ny; f.status.swept=1; }
        hurt(f,2,'backwash');
      });
      logLine('Backwash shoves the raiders around ' + unit.name + '.'); break;
    case 'pullAll': {
      const near = S.foes.filter(f=>f.alive && dist(f,unit)<=ability.range).slice(0,2);
      near.forEach(f=>{ for(let i=0;i<P;i++){ const nx=f.x-Math.sign(f.x-unit.x), ny=f.y-Math.sign(f.y-unit.y);
        if (tileAt(nx,ny) && !actorAt(nx,ny)){ f.x=nx; f.y=ny; } } hurt(f,3,'whale line'); });
      logLine('Whale Line drags ' + near.length + ' raiders toward ' + unit.name + '.'); break; }
    case 'net': target.status.netted = 1; hurt(target,P,ability.name);
      logLine(target.name + ' is netted and cannot move next turn.'); break;
    case 'netAll':
      [[0,0],[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy])=>{
        const a = actorAt(tx+dx,ty+dy);
        if (a && a.side==='enemy'){ a.status.netted=1; hurt(a,P,'dragnet'); } });
      logLine('Dragnet pins the raiders in the cross.'); break;
    case 'bomb':
      S.shake = 6; beep(90,0.35,'sawtooth');
      [[0,0],[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy])=>{
        const a = actorAt(tx+dx,ty+dy);
        if (a && a.alive){ hurt(a, dx===0&&dy===0?P:Math.ceil(P/2), ability.name);
          if (a.alive) a.status.burning = 1; } });
      logLine(ability.name + ' explodes! Friendly fire is real.'); break;
    case 'mark': target.status.marked = 3; hurt(target,P,ability.name);
      logLine(target.name + ' is marked by the tide (+3 from every hit).'); break;
    case 'drown': {
      const wet = waterDepth(tileAt(target.x,target.y)) > 0 || target.status.wet;
      hurt(target, wet ? P : 3, ability.name);
      logLine(wet ? 'The water takes ' + target.name + ' for ' + P + '.' : target.name + ' is dry; only 3.'); break; }
    case 'dash': unit.move += P; unit.ap += 1;
      logLine(unit.name + ' surges forward (+' + P + ' move, +1 AP).'); break;
    case 'sluice': {
      const gate = S.gates.find(g=>Math.abs(g.x-tx)+Math.abs(g.y-ty)<=1) || nearestGate(unit);
      if (gate) toggleGate(unit, gate, true); break; }
    case 'freezeTide': S.tideHeld = true;
      logLine(unit.name + ' holds the river: the next rise is cancelled.'); break;
    case 'forecastTide': S.tideHeld = true;
      logLine(unit.name + ' reads the swell: the rise is delayed, and you see it coming.'); break;
    default: logLine(ability.name + ' is used.'); break;
  }
  beep(660,0.1);
  S.abilityPick = null;
  afterPlayerAction(unit);
  return true;
}

function nearestGate(unit){
  return S.gates.filter(g=>!g.broken).sort((a,b)=>dist(unit,a)-dist(unit,b))[0] || null;
}
function toggleGate(unit, gate, free){
  if (gate.broken){ logLine('That gate is smashed. It will not move again.'); return false; }
  if (!free && unit.ap < 1) return false;
  if (!free && unit.cls==='sluice' && !gate.used){ /* warden works one gate free */ }
  else if (!free) unit.ap--;
  gate.open = !gate.open; gate.used = true;
  S.sluiceUsed.add(S.gates.indexOf(gate));
  logLine(unit.name + (gate.open
    ? ' OPENS the sluice — water pours into the east basin!'
    : ' CLOSES the sluice — the east basin is sheltered.'));
  S.banner = gate.open ? 'SLUICE OPEN — EAST BASIN FLOODS' : 'SLUICE CLOSED — EAST BASIN SHELTERED';
  S.bannerAge = 0; beep(gate.open?392:294,0.2,'triangle');
  // the current shoves whoever the new water catches
  allActors().forEach(a=>{
    const t = tileAt(a.x,a.y);
    if (waterDepth(t) >= 2 && a.side!=='civilian'){ hurt(a,2,'the current'); a.status.wet=2; a.status.swept=1; }
    else if (isFlooded(t)) a.status.wet = 2;
  });
  computeTelegraphs();
  return true;
}

function rescueCivilian(unit, civ){
  if (unit.ap < 1) return false;
  pushUndo(); unit.ap--;
  civ.saved = true; civ.alive = false; S.civiliansSaved++;
  logLine(unit.name + ' gets a townsfolk to safety (' + S.civiliansSaved + ' saved).');
  beep(880,0.15);
  afterPlayerAction(unit);
  return true;
}

function afterPlayerAction(unit){
  computeTelegraphs();
  checkEnd();
  if (S.over) return;
  if (unit.ap <= 0){
    const next = S.units.find(u=>u.alive && u.ap>0);
    if (next) selectUnit(next);
  }
}

/* ---------- telegraphs: every raider shows who it means to hit ---------- */
function computeTelegraphs(){
  for (const foe of S.foes){
    if (!foe.alive){ foe.telegraph = null; continue; }
    const targets = S.units.concat(S.civilians).filter(a=>a.alive && !a.saved);
    targets.sort((a,b)=>(dist(foe,a)-dist(foe,b)) || (a.hp-b.hp));
    const t = targets[0];
    foe.telegraph = t && dist(foe,t) <= foe.move + foe.range ? t : null;
    foe.state = foe.hp <= foe.maxHp*0.3 ? 'retreat'
      : foe.telegraph ? (dist(foe,t) <= foe.range ? 'attack' : 'chase')
      : dist(foe,t||foe) <= 6 ? 'alert' : 'patrol';
  }
}

/* ---------- enemy phase: one raider at a time, readable ---------- */
function endPlayerTurn(){
  if (S.phase!=='player' || S.over) return;
  S.phase = 'enemy'; S.forecast = null; S.abilityPick = null;
  logLine('— Raiders move —');
  const queue = S.foes.filter(f=>f.alive).sort((a,b)=>b.speed-a.speed);
  let i = 0;
  const step = ()=>{
    if (S.over){ finishEnemyPhase(); return; }
    if (i >= queue.length){ finishEnemyPhase(); return; }
    enemyAct(queue[i++]); draw();
    setTimeout(step, 340);
  };
  step();
}
function enemyAct(foe){
  if (!foe.alive) return;
  if (foe.status.burning){ hurt(foe,2,'burning'); delete foe.status.burning; if(!foe.alive) return; }
  const targets = S.units.concat(S.civilians).filter(a=>a.alive && !a.saved);
  if (!targets.length) return;
  // special jobs first: sapper hunts gates, priest calls water, torch burns crates
  if (foe.ai==='sapper'){
    const gate = nearestGate(foe);
    if (gate && dist(foe,gate) <= 1){
      gate.broken = true; gate.open = true;
      logLine('The Sapper smashes a sluice gate open — it cannot be closed!');
      S.banner = 'A SLUICE GATE IS SMASHED OPEN'; S.bannerAge = 0; beep(110,0.3,'sawtooth'); return;
    }
    if (gate){ moveToward(foe, gate); return; }
  }
  if (foe.ai==='priest' && S.round % 2 === 0 && !S.tideHeld){
    S.tide = Math.min(3, S.tide+1);
    logLine('The Tide-Priest chants and the water jumps a level early!');
    S.banner = 'THE PRIEST RAISES THE WATER'; S.bannerAge = 0; applyFloodDamage(); return;
  }
  targets.sort((a,b)=>{
    const score = t => dist(foe,t) + (t.side==='civilian' ? -1 : 0) + t.hp*0.05;
    return score(a)-score(b);
  });
  let target = targets[0];
  if (foe.hp <= foe.maxHp*0.3 && foe.ai!=='captain'){
    const away = { x: clamp(foe.x+2,0,S.def.w-1), y: foe.y };
    moveToward(foe, away); logLine(foe.name + ' falls back, bleeding.'); return;
  }
  if (dist(foe,target) > foe.range) moveToward(foe, target);
  if (!target.alive || dist(foe,target) > foe.range) return;
  if (foe.ai==='net'){ target.status.netted = 1; hurt(target, foe.dmg, 'net'); logLine(foe.name+' nets '+target.name+'.'); return; }
  if (foe.ai==='bomb'){
    S.shake = 5; beep(90,0.3,'sawtooth');
    [[0,0],[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy])=>{
      const a=actorAt(target.x+dx,target.y+dy);
      if (a && a.side!=='enemy') hurt(a, dx===0&&dy===0?foe.dmg:Math.ceil(foe.dmg/2), 'bombardment'); });
    logLine(foe.name + ' bombards ' + target.name + '.'); return;
  }
  if (foe.ai==='torch' && tileAt(target.x,target.y).terrain==='crate'){
    tileAt(target.x,target.y).terrain = 'lowDock'; target.status.burning = 1;
    logLine(foe.name + ' sets the crates alight under ' + target.name + '!'); return;
  }
  const f = forecastAttack(foe, target);
  if (Math.random() < f.hit){ hurt(target, f.dmg, foe.name); logLine(foe.name+' hits '+target.name+' for '+f.dmg+'.'); beep(200,0.1,'square'); }
  else { logLine(foe.name+' misses '+target.name+'.'); floatText(target.x,target.y,'MISS','#cfe3f2'); }
}
function moveToward(actor, goal){
  const { cost } = moveCosts(actor);
  let best = null, bestScore = 1e9;
  cost.forEach((c,k)=>{
    const [x,y] = k.split(',').map(Number);
    const score = Math.abs(x-goal.x)+Math.abs(y-goal.y) + c*0.01;
    if (score < bestScore){ bestScore = score; best = {x,y}; }
  });
  if (best && (Math.abs(best.x-goal.x)+Math.abs(best.y-goal.y) < dist(actor,goal))){
    actor.x = best.x; actor.y = best.y;
    if (isFlooded(tileAt(best.x,best.y))) actor.status.wet = 2;
  }
}

/* townsfolk walk for the high east dock; deep water is death */
function civilianPhase(){
  for (const civ of S.civilians){
    if (!civ.alive || civ.saved) continue;
    if (civ.x >= S.def.w-2){ civ.saved = true; civ.alive = false; S.civiliansSaved++;
      logLine('A townsfolk reaches the high dock. Saved.'); continue; }
    moveToward(civ, {x:S.def.w-1, y:civ.y});
    const t = tileAt(civ.x,civ.y);
    if (waterDepth(t) >= 2){ hurt(civ, 4, 'deep water'); logLine('The water is over a townsfolk\u2019s head!'); }
    else if (isFlooded(t)){ civ.status.wet = 2; hurt(civ,1,'floodwater'); }
  }
}

function applyFloodDamage(){
  allActors().forEach(a=>{
    const t = tileAt(a.x,a.y), depth = waterDepth(t);
    if (depth >= 2 && a.cls!=='ferry' && a.ai!=='boat' && a.ai!=='diver'){
      hurt(a, 3, 'deep water'); a.status.wet = 2;
      logLine(a.name + ' is caught in deep water (-3).');
    } else if (depth === 1){ a.status.wet = 2; }
  });
}

function finishEnemyPhase(){
  civilianPhase();
  // statuses tick down
  allActors().forEach(a=>{
    for (const k of Object.keys(a.status)){ a.status[k]--; if (a.status[k]<=0) delete a.status[k]; }
    for (const k of Object.keys(a.cds)){ if (a.cds[k]>0) a.cds[k]--; }
  });
  S.round++;
  // THE TIDE CLOCK: every 2 rounds the water rises one level
  if (S.round % 2 === 1 && S.round > 1){
    if (S.tideHeld){ S.tideHeld = false; logLine('The held tide stays down — this time.'); }
    else if (S.tide < 3){
      S.tide++;
      S.banner = 'THE TIDE RISES — LEVEL ' + S.tide; S.bannerAge = 0; S.shake = 4;
      logLine('THE TIDE RISES to level ' + S.tide + '. Low tiles drown.');
      beep(196,0.4,'triangle'); applyFloodDamage();
    }
  }
  S.units.forEach(u=>{ if (u.alive){ u.ap = 2 + (u.status.inspired?1:0); u.moved=false;
    const base = CLASSES_8.find(c=>c.id===u.cls); u.move = base.move; } });
  S.phase = 'player'; S.undoStack = [];
  logLine('— Round ' + S.round + ' · tide level ' + S.tide + ' · rise in ' + roundsUntilRise() + ' —');
  selectUnit(S.units.find(u=>u.alive));
  computeTelegraphs();
  checkEnd();
}

function checkEnd(){
  if (S.over) return;
  const foesLeft = S.foes.filter(f=>f.alive).length;
  const keepersLeft = S.units.filter(u=>u.alive).length;
  const civLeft = S.civilians.filter(c=>c.alive && !c.saved).length;
  const obj = S.def.objective;
  let result = null, why = '';
  if (keepersLeft === 0){ result='lose'; why='Every keeper is down. The light goes out.'; }
  else if (obj==='rout' && foesLeft===0){ result='win'; why='Every raider is driven off the harbour.'; }
  else if (obj==='rescue' && civLeft===0 && S.civiliansSaved>0){ result='win'; why='The townsfolk are safe on the high dock.'; }
  else if (obj==='rescue' && civLeft===0 && S.civiliansSaved===0){ result='lose'; why='No townsfolk survived the water.'; }
  else if (obj==='survive' && S.round > S.def.rounds){ result='win'; why='The lighthouse still burns at dawn.'; }
  else if (S.round > S.def.rounds && obj!=='survive'){ result='lose'; why='The water took the harbour first.'; }
  if (!result) return;
  S.over = { result, why };
  if (result==='win'){
    const fast = S.round <= Math.ceil(S.def.rounds*0.7);
    const medals = [S.civiliansLost===0, fast, S.sluiceUsed.size >= S.gates.length];
    campaign.medals[S.mapIndex] = medals;
    campaign.unlocked = Math.max(campaign.unlocked, Math.min(MAPS_12.length-1, S.mapIndex+1));
    campaign.xp += 10 + S.civiliansSaved*2;
    saveCampaign();
    S.over.medals = medals;
    logLine('VICTORY — ' + why);
    beep(784,0.3); setTimeout(()=>beep(988,0.35),180);
  } else { logLine('DEFEAT — ' + why); beep(131,0.5,'triangle'); }
}

/* ---------- isometric rendering ---------- */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
function iso(x,y,z){ return { x: BOARD_X + (x-y)*TILE_W/2, y: BOARD_Y + (x+y)*TILE_H/2 - (z||0) }; }
function pickTile(mx,my){
  // invert the iso transform, then snap to the nearest tile centre
  let best=null, bestD=1e9;
  for (let y=0;y<S.def.h;y++) for (let x=0;x<S.def.w;x++){
    const c = iso(x,y, tileLift(S.tiles[y][x]));
    const d = Math.abs(mx-c.x)/ (TILE_W/2) + Math.abs(my-c.y)/(TILE_H/2);
    if (d<bestD){ bestD=d; best={x,y}; }
  }
  return bestD <= 1.15 ? best : null;
}
function tileLift(tile){ return TERRAINS_8[tile.terrain].elev * 7; }

function diamond(cx,cy,w,h){ ctx.beginPath(); ctx.moveTo(cx,cy-h/2); ctx.lineTo(cx+w/2,cy);
  ctx.lineTo(cx,cy+h/2); ctx.lineTo(cx-w/2,cy); ctx.closePath(); }

let frame = 0;
function draw(){
  frame++;
  buttons = [];
  ctx.save();
  if (S && S.shake>0){ ctx.translate((Math.random()-0.5)*S.shake,(Math.random()-0.5)*S.shake); S.shake*=0.85; if(S.shake<0.4)S.shake=0; }
  drawSky();
  if (screen==='campaign'){ drawCampaign(); ctx.restore(); return; }
  if (screen==='help'){ drawHelp(); ctx.restore(); return; }
  drawBoard();
  drawTelegraphs();
  drawActors();
  drawTopBar();
  drawPanel();
  drawBanner();
  if (S.over) drawEndOverlay();
  ctx.restore();
}

function drawSky(){
  const g = ctx.createLinearGradient(0,0,0,800);
  g.addColorStop(0,'#2b3a5e'); g.addColorStop(0.45,'#7a4a52'); g.addColorStop(0.72,'#c97b4a'); g.addColorStop(1,'#17384a');
  ctx.fillStyle = g; ctx.fillRect(0,0,1280,800);
  // low sun + distant roofs + harbour water behind the board
  ctx.fillStyle = '#f2c078'; ctx.beginPath(); ctx.arc(150,150,44,0,7); ctx.fill();
  ctx.fillStyle = 'rgba(242,192,120,0.25)'; ctx.beginPath(); ctx.arc(150,150,70,0,7); ctx.fill();
  ctx.fillStyle = 'rgba(23,40,58,0.85)';
  for (let i=0;i<9;i++){ const bx=i*105-20, bh=42+((i*37)%38);
    ctx.fillRect(bx,300-bh,86,bh); ctx.beginPath();
    ctx.moveTo(bx-6,300-bh); ctx.lineTo(bx+43,300-bh-30); ctx.lineTo(bx+92,300-bh); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = 'rgba(18,64,84,0.9)'; ctx.fillRect(0,668,916,132);
  ctx.strokeStyle = 'rgba(140,210,220,0.35)'; ctx.lineWidth=2;
  for (let i=0;i<11;i++){ const wy=688+i*9; ctx.beginPath();
    for (let x=0;x<=916;x+=46) ctx.lineTo(x, wy + Math.sin(x*0.03 + frame*0.04 + i)*3);
    ctx.stroke(); }
}

function drawBoard(){
  const sel = S.selected;
  const moveSet = sel && S.phase==='player' && sel.ap>0 && !S.abilityPick
    ? moveCosts(sel).cost : new Map();
  const atkSet = new Set(sel && S.phase==='player' && sel.ap>0
    ? attackTiles(sel).map(t=>key(t.x,t.y)) : []);
  // painter's order: back rows first
  for (let s=0;s<S.def.w+S.def.h-1;s++)
    for (let y=0;y<S.def.h;y++){ const x=s-y; if (x<0||x>=S.def.w) continue;
      drawTile(S.tiles[y][x], moveSet, atkSet); }
  // forecast target ring
  if (S.forecast){
    const d=S.forecast.defender, c=iso(d.x,d.y,tileLift(tileAt(d.x,d.y)));
    ctx.strokeStyle='#ff5340'; ctx.lineWidth=3; diamond(c.x,c.y,TILE_W+8,TILE_H+8); ctx.stroke();
  }
  if (hoverTile && tileAt(hoverTile.x,hoverTile.y)){
    const t=tileAt(hoverTile.x,hoverTile.y), c=iso(t.x,t.y,tileLift(t));
    ctx.strokeStyle='rgba(255,255,255,0.85)'; ctx.lineWidth=2; diamond(c.x,c.y,TILE_W-2,TILE_H-2); ctx.stroke();
  }
}

function drawTile(tile, moveSet, atkSet){
  const ter = TERRAINS_8[tile.terrain];
  const lift = tileLift(tile);
  const c = iso(tile.x,tile.y,lift);
  const depth = waterDepth(tile);
  // extruded side so height reads at thumbnail size
  if (lift>0){ ctx.fillStyle=ter.edge; ctx.beginPath();
    ctx.moveTo(c.x-TILE_W/2,c.y); ctx.lineTo(c.x,c.y+TILE_H/2); ctx.lineTo(c.x+TILE_W/2,c.y);
    ctx.lineTo(c.x+TILE_W/2,c.y+lift); ctx.lineTo(c.x,c.y+TILE_H/2+lift); ctx.lineTo(c.x-TILE_W/2,c.y+lift);
    ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = ter.colour; diamond(c.x,c.y,TILE_W,TILE_H); ctx.fill();
  ctx.strokeStyle='rgba(20,26,36,0.45)'; ctx.lineWidth=1; ctx.stroke();
  // plank lines on wood, tiles on roofs
  ctx.strokeStyle='rgba(0,0,0,0.18)';
  if (['dock','lowDock','bridge'].includes(tile.terrain)){
    for (let i=-1;i<=1;i++){ ctx.beginPath(); ctx.moveTo(c.x-TILE_W/2+8,c.y+i*6);
      ctx.lineTo(c.x+TILE_W/2-8,c.y+i*6); ctx.stroke(); }
  }
  if (tile.terrain==='roof'){ ctx.beginPath(); ctx.moveTo(c.x-20,c.y-4); ctx.lineTo(c.x+20,c.y-4);
    ctx.moveTo(c.x-14,c.y+4); ctx.lineTo(c.x+14,c.y+4); ctx.stroke(); }
  if (tile.terrain==='crate'){
    ctx.fillStyle='#c49a5f'; ctx.fillRect(c.x-13,c.y-20,26,18);
    ctx.strokeStyle='#7d5c38'; ctx.strokeRect(c.x-13,c.y-20,26,18);
    ctx.beginPath(); ctx.moveTo(c.x-13,c.y-20); ctx.lineTo(c.x+13,c.y-2);
    ctx.moveTo(c.x+13,c.y-20); ctx.lineTo(c.x-13,c.y-2); ctx.stroke();
  }
  // flood water over the tile, deeper = darker and higher
  if (depth>0 || ter.water){
    const wy = c.y - Math.min(10, 3+depth*3);
    ctx.fillStyle = depth>=2 ? 'rgba(16,84,116,0.88)' : 'rgba(38,140,168,0.72)';
    diamond(c.x,wy,TILE_W,TILE_H); ctx.fill();
    ctx.strokeStyle='rgba(170,230,240,0.8)'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(c.x-16,wy+Math.sin(frame*0.08+tile.x+tile.y)*2);
    ctx.quadraticCurveTo(c.x,wy-4,c.x+16,wy); ctx.stroke();
  }
  // movement / attack highlights sit on top of everything
  if (moveSet.has(key(tile.x,tile.y))){
    ctx.fillStyle='rgba(84,224,120,0.55)'; diamond(c.x,c.y-2,TILE_W-4,TILE_H-4); ctx.fill();
    ctx.strokeStyle='#2f9e57'; ctx.lineWidth=2; ctx.stroke();
  } else if (atkSet.has(key(tile.x,tile.y)) && actorAt(tile.x,tile.y) &&
             actorAt(tile.x,tile.y).side==='enemy'){
    ctx.fillStyle='rgba(255,70,50,0.5)'; diamond(c.x,c.y-2,TILE_W-4,TILE_H-4); ctx.fill();
    ctx.strokeStyle='#ff5340'; ctx.lineWidth=2; ctx.stroke();
  }
  if (tile.gate) drawGate(tile);
}

function drawGate(tile){
  const g=tile.gate, c=iso(tile.x,tile.y,tileLift(tile));
  // two posts, a plank door that lifts when open, and the great wheel
  ctx.fillStyle='#5d4429';
  ctx.fillRect(c.x-24,c.y-52,7,54); ctx.fillRect(c.x+17,c.y-52,7,54);
  ctx.fillRect(c.x-27,c.y-58,54,8);
  const doorY = g.open ? c.y-46 : c.y-26;
  ctx.fillStyle = g.broken ? '#7a3b2e' : g.open ? '#3d8c6e' : '#8c5a2e';
  ctx.fillRect(c.x-17,doorY,34,26);
  ctx.strokeStyle='rgba(0,0,0,0.4)'; ctx.strokeRect(c.x-17,doorY,34,26);
  ctx.beginPath(); ctx.moveTo(c.x-17,doorY+9); ctx.lineTo(c.x+17,doorY+9);
  ctx.moveTo(c.x-17,doorY+18); ctx.lineTo(c.x+17,doorY+18); ctx.stroke();
  ctx.strokeStyle = g.broken ? '#999' : '#e8c35a'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.arc(c.x,c.y-66,11,0,7); ctx.stroke();
  for (let i=0;i<4;i++){ const a=i*Math.PI/4 + (g.open?0.5:0);
    ctx.beginPath(); ctx.moveTo(c.x-Math.cos(a)*11,c.y-66-Math.sin(a)*11);
    ctx.lineTo(c.x+Math.cos(a)*11,c.y-66+Math.sin(a)*11); ctx.stroke(); }
  ctx.fillStyle='#fff'; ctx.font='bold 11px Georgia'; ctx.textAlign='center';
  ctx.fillText(g.broken?'SMASHED':g.open?'OPEN':'SHUT', c.x, c.y-84);
}

function drawTelegraphs(){
  for (const foe of S.foes){
    if (!foe.alive || !foe.telegraph) continue;
    const a=iso(foe.x,foe.y,tileLift(tileAt(foe.x,foe.y))+34);
    const b=iso(foe.telegraph.x,foe.telegraph.y,tileLift(tileAt(foe.telegraph.x,foe.telegraph.y))+34);
    ctx.strokeStyle='rgba(255,60,45,0.9)'; ctx.lineWidth=2.5; ctx.setLineDash([7,6]);
    ctx.beginPath(); ctx.moveTo(a.x,a.y);
    ctx.quadraticCurveTo((a.x+b.x)/2, Math.min(a.y,b.y)-34, b.x,b.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle='#ff5340'; ctx.beginPath(); ctx.arc(b.x,b.y-6,7,0,7); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='bold 11px Georgia'; ctx.textAlign='center';
    ctx.fillText('!',b.x,b.y-2);
  }
}

function drawActors(){
  const actors = allActors().slice().sort((a,b)=>(a.x+a.y)-(b.x+b.y));
  for (const a of actors) drawActor(a);
  // floating damage numbers
  floaters = floaters.filter(f=>f.age<55);
  for (const f of floaters){
    f.age++;
    const c=iso(f.x,f.y,64+f.age*0.7);
    ctx.fillStyle=f.colour; ctx.font='bold 17px Georgia'; ctx.textAlign='center';
    ctx.strokeStyle='rgba(0,0,0,0.7)'; ctx.lineWidth=3;
    ctx.strokeText(f.text,c.x,c.y); ctx.fillText(f.text,c.x,c.y);
  }
}

function drawActor(a){
  const tile=tileAt(a.x,a.y), lift=tileLift(tile);
  const bob = Math.sin(frame*0.06 + a.x*1.7 + a.y)*1.6;
  const c=iso(a.x,a.y,lift);
  const feetY = c.y + 4 + bob*0.3;
  // shadow + selection ring
  ctx.fillStyle='rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(c.x,c.y+5,17,7,0,0,7); ctx.fill();
  if (S.selected===a && S.phase==='player'){
    ctx.strokeStyle='#ffd76a'; ctx.lineWidth=3; diamond(c.x,c.y+2,TILE_W-2,TILE_H-2); ctx.stroke();
  }
  if (a.side==='enemy' && a.telegraph){
    ctx.fillStyle='#ff5340'; ctx.beginPath();
    ctx.moveTo(c.x,feetY-62); ctx.lineTo(c.x-7,feetY-74); ctx.lineTo(c.x+7,feetY-74); ctx.closePath(); ctx.fill();
  }
  // cloak body, head, hat — a readable little harbour figure
  ctx.fillStyle=a.colour;
  ctx.beginPath(); ctx.moveTo(c.x-12,feetY); ctx.quadraticCurveTo(c.x-13,feetY-30,c.x,feetY-34);
  ctx.quadraticCurveTo(c.x+13,feetY-30,c.x+12,feetY); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,0.45)'; ctx.lineWidth=1.5; ctx.stroke();
  ctx.fillStyle='#e8b98a'; ctx.beginPath(); ctx.arc(c.x,feetY-40,8.5,0,7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = a.side==='enemy' ? '#3a2a2a' : a.side==='civilian' ? '#8c7a3b' : '#274156';
  ctx.beginPath(); ctx.ellipse(c.x,feetY-46,12,4,0,0,7); ctx.fill();
  ctx.fillRect(c.x-6,feetY-56,12,10);
  // class glyph badge + lantern glow for the keeper of the light
  if (a.cls==='lantern'){
    const g=ctx.createRadialGradient(c.x+15,feetY-26,2,c.x+15,feetY-26,42);
    g.addColorStop(0,'rgba(255,196,90,0.75)'); g.addColorStop(1,'rgba(255,196,90,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(c.x+15,feetY-26,42,0,7); ctx.fill();
    ctx.fillStyle='#ffcf6a'; ctx.fillRect(c.x+11,feetY-32,8,11);
    ctx.strokeStyle='#7d5c38'; ctx.strokeRect(c.x+11,feetY-32,8,11);
  }
  ctx.fillStyle='rgba(16,24,38,0.92)'; ctx.beginPath(); ctx.arc(c.x-14,feetY-30,8,0,7); ctx.fill();
  ctx.fillStyle='#fff'; ctx.font='bold 10px Georgia'; ctx.textAlign='center';
  ctx.fillText(a.glyph,c.x-14,feetY-26);
  // weapon tick toward facing
  ctx.strokeStyle='#d8dee6'; ctx.lineWidth=2.5;
  ctx.beginPath(); ctx.moveTo(c.x+10,feetY-24); ctx.lineTo(c.x+19,feetY-36); ctx.stroke();
  // HP bar + AP pips
  const w=34, pct=clamp(a.hp/a.maxHp,0,1);
  ctx.fillStyle='rgba(0,0,0,0.65)'; ctx.fillRect(c.x-w/2,feetY-66,w,6);
  ctx.fillStyle= pct>0.5?'#58d977':pct>0.25?'#e8c35a':'#ff5340';
  ctx.fillRect(c.x-w/2+1,feetY-65,(w-2)*pct,4);
  if (a.side==='player'){
    for (let i=0;i<2;i++){ ctx.fillStyle= i<a.ap?'#ffd76a':'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(c.x-6+i*12,feetY+13,4,0,7); ctx.fill(); }
  }
  // status icons
  const icons=Object.keys(a.status).map(k=>STATUSES_6[k]?STATUSES_6[k].icon:'').join(' ');
  if (icons){ ctx.fillStyle='#bfe8ff'; ctx.font='bold 12px Georgia'; ctx.fillText(icons,c.x,feetY-72); }
  if (a.side==='civilian'){ ctx.fillStyle='#fff3b0'; ctx.font='bold 11px Georgia';
    ctx.fillText('SAVE',c.x,feetY-76); }
}

/* ---------- HUD: initiative bar, tide clock, side panel ---------- */
function panelBox(x,y,w,h,fill){
  ctx.fillStyle=fill||'rgba(16,26,40,0.92)';
  ctx.beginPath(); ctx.roundRect(x,y,w,h,10); ctx.fill();
  ctx.strokeStyle='rgba(232,195,90,0.55)'; ctx.lineWidth=1.5; ctx.stroke();
}
function button(x,y,w,h,label,fn,hot){
  ctx.fillStyle= hot ? '#b96a2c' : 'rgba(38,58,82,0.95)';
  ctx.beginPath(); ctx.roundRect(x,y,w,h,7); ctx.fill();
  ctx.strokeStyle= hot ? '#ffd76a' : 'rgba(160,190,220,0.6)'; ctx.lineWidth=1.5; ctx.stroke();
  ctx.fillStyle='#f4ead2'; ctx.font='bold 14px Georgia'; ctx.textAlign='center';
  ctx.fillText(label,x+w/2,y+h/2+5);
  buttons.push({x,y,w,h,fn});
}
function wrapText(text,x,y,maxW,lineH,font,colour){
  ctx.font=font; ctx.fillStyle=colour; ctx.textAlign='left';
  const words=text.split(' '); let line='', yy=y;
  for (const word of words){
    if (ctx.measureText(line+' '+word).width>maxW && line){ ctx.fillText(line,x,yy); line=word; yy+=lineH; }
    else line=line?line+' '+word:word;
  }
  if (line) ctx.fillText(line,x,yy);
  return yy+lineH;
}

function drawTopBar(){
  panelBox(14,12,888,62);
  ctx.fillStyle='#ffd76a'; ctx.font='bold 21px Georgia'; ctx.textAlign='left';
  ctx.fillText('TIDEWRIGHTS OF KUALA SENJA',28,40);
  ctx.fillStyle='#cfe3f2'; ctx.font='14px Georgia';
  ctx.fillText(S.def.name+'  ·  Round '+S.round+'/'+S.def.rounds+'  ·  '+
    (S.phase==='player'?'YOUR MOVE':'RAIDERS MOVE'),28,62);
  // initiative bar: everyone, fastest first
  const order=allActors().filter(a=>a.side!=='civilian').sort((a,b)=>b.speed-a.speed);
  let ix=470;
  ctx.fillStyle='#9fb4c8'; ctx.font='11px Georgia'; ctx.fillText('TURN ORDER',ix,28);
  order.slice(0,12).forEach(a=>{
    ctx.fillStyle=a.colour; ctx.beginPath(); ctx.arc(ix+13,52,12,0,7); ctx.fill();
    if (S.selected===a){ ctx.strokeStyle='#ffd76a'; ctx.lineWidth=2.5; ctx.stroke(); }
    ctx.fillStyle='#fff'; ctx.font='bold 11px Georgia'; ctx.textAlign='center';
    ctx.fillText(a.glyph,ix+13,56); ctx.textAlign='left'; ix+=29;
  });
}

function drawPanel(){
  panelBox(PANEL_X,12,350,776);
  const x=PANEL_X+18; let y=44;
  // THE TIDE CLOCK — the one mechanic, impossible to miss
  ctx.fillStyle='#7ad4e8'; ctx.font='bold 15px Georgia'; ctx.textAlign='left';
  ctx.fillText('TIDE CLOCK',x,y); y+=8;
  for (let i=0;i<4;i++){
    ctx.fillStyle= i<=S.tide ? '#2b9ec4' : 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(x+i*52,y,44,20,5); ctx.fill();
    ctx.fillStyle='#fff'; ctx.font='bold 12px Georgia'; ctx.textAlign='center';
    ctx.fillText('Lv'+i,x+i*52+22,y+14); ctx.textAlign='left';
  }
  y+=44;
  ctx.fillStyle= roundsUntilRise()===1 ? '#ff8a5c' : '#ffd76a';
  ctx.font='bold 20px Georgia';
  ctx.fillText(S.tide>=3 ? 'WATER AT ITS HIGHEST'
    : 'WATER RISES IN '+roundsUntilRise()+' ROUND'+(roundsUntilRise()>1?'S':''),x,y);
  y+=24;
  ctx.fillStyle='#cfe3f2'; ctx.font='13px Georgia';
  y=wrapText('Low tiles drown first. A SHUT gate shelters the east basin; an OPEN gate floods it. '+
    'Stand beside a gate and click it (1 AP).',x,y,314,17,'13px Georgia','#cfe3f2');
  y+=4;
  // objective tracker
  const foesLeft=S.foes.filter(f=>f.alive).length;
  const civLeft=S.civilians.filter(c=>c.alive&&!c.saved).length;
  ctx.fillStyle='#ffd76a'; ctx.font='bold 15px Georgia';
  ctx.fillText('OBJECTIVE',x,y); y+=20;
  ctx.fillStyle='#f4ead2'; ctx.font='14px Georgia';
  const objText = S.def.objective==='rout' ? 'Rout the raiders — '+foesLeft+' left'
    : S.def.objective==='rescue' ? 'Save the townsfolk — '+S.civiliansSaved+' saved, '+civLeft+' out, '+S.civiliansLost+' lost'
    : 'Hold the lighthouse — round '+S.round+' of '+S.def.rounds;
  y=wrapText(objText,x,y,314,18,'14px Georgia','#f4ead2'); y+=2;
  ctx.strokeStyle='rgba(232,195,90,0.4)'; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+314,y); ctx.stroke(); y+=18;

  if (S.forecast){ y=drawForecast(x,y); }
  else if (S.selected) y=drawSelected(x,y);

  // keeper roster: click to select, AP and HP at a glance
  if (y < 470){
    ctx.fillStyle='#ffd76a'; ctx.font='bold 14px Georgia'; ctx.textAlign='left';
    ctx.fillText('KEEPERS  (click to select)',x,Math.max(y+6,492));
    S.units.forEach((u,i)=>{
      const ry=Math.max(y+16,502)+i*0; // rows drawn below in two columns
      const cx=x+(i%2)*164, cy=Math.max(y+16,502)+Math.floor(i/2)*44;
      ctx.fillStyle=u.alive?'rgba(38,58,82,0.95)':'rgba(60,40,40,0.8)';
      ctx.beginPath(); ctx.roundRect(cx,cy,150,38,7); ctx.fill();
      ctx.strokeStyle=S.selected===u?'#ffd76a':'rgba(160,190,220,0.5)'; ctx.lineWidth=S.selected===u?2:1; ctx.stroke();
      ctx.fillStyle=u.colour; ctx.beginPath(); ctx.arc(cx+18,cy+19,12,0,7); ctx.fill();
      ctx.fillStyle='#fff'; ctx.font='bold 11px Georgia'; ctx.textAlign='center';
      ctx.fillText(u.glyph,cx+18,cy+23); ctx.textAlign='left';
      ctx.fillStyle='#f4ead2'; ctx.font='bold 12px Georgia';
      ctx.fillText(u.name.split('-')[0],cx+36,cy+16);
      ctx.fillStyle=u.ap>0?'#ffd76a':'#8fa3b8'; ctx.font='11px Georgia';
      ctx.fillText(u.alive?('HP '+u.hp+'/'+u.maxHp+'  AP '+u.ap):'DOWN',cx+36,cy+31);
      if (u.alive) buttons.push({x:cx,y:cy,w:150,h:38,fn:()=>selectUnit(u)});
    });
  }
  // action buttons
  const by=632;
  button(x,by,150,40,'END TURN  (Space)',()=>endPlayerTurn(),S.phase==='player'&&!S.over);
  button(x+164,by,150,40,'UNDO  (U)',()=>doUndo(),false);
  button(x,by+50,98,34,'Campaign',()=>{screen='campaign';},false);
  button(x+108,by+50,98,34,'Help (H)',()=>{screen='help';},false);
  button(x+216,by+50,98,34,muted?'Sound: off':'Sound: on',()=>{muted=!muted;},false);
  // battle log
  ctx.fillStyle='#9fb4c8'; ctx.font='12px Georgia'; ctx.textAlign='left';
  S.log.slice(-4).forEach((line,i)=>{
    const t=line.length>52?line.slice(0,52)+'…':line;
    ctx.fillText(t,x,742+i*15);
  });
}

function drawSelected(x,y){
  const u=S.selected;
  // portrait medallion
  ctx.fillStyle=u.colour; ctx.beginPath(); ctx.arc(x+26,y+24,24,0,7); ctx.fill();
  ctx.strokeStyle='#ffd76a'; ctx.lineWidth=2; ctx.stroke();
  ctx.fillStyle='#fff'; ctx.font='bold 22px Georgia'; ctx.textAlign='center';
  ctx.fillText(u.glyph,x+26,y+32); ctx.textAlign='left';
  ctx.fillStyle='#f4ead2'; ctx.font='bold 19px Georgia';
  ctx.fillText(u.name,x+60,y+20);
  ctx.fillStyle='#cfe3f2'; ctx.font='14px Georgia';
  ctx.fillText('HP '+u.hp+'/'+u.maxHp+'  AP '+u.ap+'/2  Move '+u.move+'  Rng '+u.range+'  Dmg '+u.dmg,x+60,y+42);
  y+=58;
  const cls=CLASSES_8.find(c=>c.id===u.cls);
  if (cls) y=wrapText(cls.blurb,x,y,314,17,'italic 13px Georgia','#9fb4c8');
  y+=2;
  ctx.fillStyle='#84e078'; ctx.font='bold 14px Georgia';
  ctx.fillText('Green = move (1 AP)   Red = attack (1 AP)',x,y); y+=22;
  ctx.fillStyle='#ffd76a'; ctx.fillText('ABILITIES  (keys 1-3, then click a target)',x,y); y+=10;
  abilitiesOf(u).forEach((ab,i)=>{
    const locked=ab.locked, cooling=ab.cdLeft>0;
    const label=(i+1)+'. '+ab.name+(locked?'  [map '+(ab.unlock+1)+']':cooling?'  [cd '+ab.cdLeft+']':'');
    button(x,y,314,34,label,()=>{
      if (locked||cooling||u.ap<1) return;
      if (ab.range===0||ab.kind==='healAll'||ab.kind==='freezeTide'||ab.kind==='forecastTide')
        applyAbility(u,ab,u.x,u.y);
      else { S.abilityPick=ab; logLine('Choose a target for '+ab.name+'.'); }
    }, S.abilityPick&&S.abilityPick.name===ab.name);
    y+=46;
    ctx.fillStyle='#9fb4c8'; ctx.font='12px Georgia'; ctx.textAlign='left';
    ctx.fillText('   '+ab.note+'  ·  range '+(ab.range>90?'all':ab.range),x,y-2); y+=10;
  });
  // gate / rescue hints for the selected keeper
  const gate=S.gates.find(g=>dist(u,g)<=1);
  if (gate && u.ap>0){
    button(x,y+2,314,36,(gate.open?'CLOSE':'OPEN')+' THE SLUICE GATE  (1 AP)',
      ()=>{ pushUndo(); toggleGate(u,gate,false); afterPlayerAction(u); },true);
    y+=44;
  }
  const civ=S.civilians.find(c=>c.alive&&!c.saved&&dist(u,c)<=1);
  if (civ && u.ap>0){
    button(x,y+2,314,36,'GUIDE TOWNSFOLK TO SAFETY  (1 AP)',()=>rescueCivilian(u,civ),true);
    y+=44;
  }
  return y;
}

function drawForecast(x,y){
  const f=S.forecast;
  ctx.fillStyle='#ff8a5c'; ctx.font='bold 18px Georgia'; ctx.textAlign='left';
  ctx.fillText('ATTACK FORECAST',x,y); y+=26;
  ctx.fillStyle='#f4ead2'; ctx.font='15px Georgia';
  ctx.fillText(f.attacker.name+'  →  '+f.defender.name,x,y); y+=24;
  ctx.fillText('Hit chance   '+Math.round(f.hit*100)+'%',x,y); y+=22;
  ctx.fillText('Damage       '+f.dmg+(f.kills?'   — KILLS':''),x,y); y+=22;
  ctx.fillText('Counter      '+(f.counter?f.counter+' back':'none'),x,y); y+=22;
  if (f.drowns){ ctx.fillStyle='#7ad4e8'; ctx.fillText('Target stands in deep water!',x,y); y+=22; }
  const cover=TERRAINS_8[tileAt(f.defender.x,f.defender.y).terrain].cover;
  if (cover){ ctx.fillStyle='#cfe3f2'; ctx.fillText('Cover: -'+Math.round(cover*100)+'% to hit',x,y); y+=22; }
  y+=6;
  button(x,y,150,42,'STRIKE',()=>confirmAttack(),true);
  button(x+164,y,150,42,'Cancel',()=>{S.forecast=null;},false);
  return y+58;
}

function drawBanner(){
  if (!S.banner) return;
  S.bannerAge=(S.bannerAge||0)+1;
  if (S.bannerAge>170){ S.banner=null; return; }
  const alpha=S.bannerAge<15?S.bannerAge/15:S.bannerAge>140?(170-S.bannerAge)/30:1;
  ctx.save(); ctx.globalAlpha=alpha;
  panelBox(180,86,560,46,'rgba(20,40,60,0.94)');
  ctx.fillStyle='#ffd76a'; ctx.font='bold 21px Georgia'; ctx.textAlign='center';
  ctx.fillText(S.banner,460,116);
  ctx.restore();
}

function drawEndOverlay(){
  ctx.fillStyle='rgba(8,14,24,0.72)'; ctx.fillRect(0,0,916,800);
  panelBox(150,210,616,330);
  const win=S.over.result==='win';
  ctx.fillStyle=win?'#ffd76a':'#ff8a7a'; ctx.font='bold 44px Georgia'; ctx.textAlign='center';
  ctx.fillText(win?'THE HARBOUR HOLDS':'THE WATER WINS',458,282);
  ctx.fillStyle='#f4ead2'; ctx.font='17px Georgia';
  wrapText(S.over.why,250,322,420,23,'17px Georgia','#f4ead2');
  if (win && S.over.medals){
    ctx.textAlign='left'; ctx.font='16px Georgia';
    S.over.medals.forEach((m,i)=>{
      ctx.fillStyle=m?'#ffd76a':'#6e7f92';
      ctx.fillText((m?'★ ':'☆ ')+MEDAL_KINDS_3[i],300,392+i*28);
    });
  }
  ctx.textAlign='left';
  if (win && S.mapIndex<MAPS_12.length-1)
    button(258,478,190,44,'Next map →',()=>{buildMap(S.mapIndex+1,campaign.difficulty);},true);
  button(468,478,190,44,win?'Replay map':'Try again',()=>{buildMap(S.mapIndex,campaign.difficulty);},!win);
}

function drawCampaign(){
  panelBox(90,50,1100,700);
  ctx.fillStyle='#ffd76a'; ctx.font='bold 34px Georgia'; ctx.textAlign='left';
  ctx.fillText('CAMPAIGN — 12 MAPS OF KUALA SENJA',130,104);
  ctx.fillStyle='#cfe3f2'; ctx.font='15px Georgia';
  const totalMedals=Object.values(campaign.medals).flat().filter(Boolean).length;
  ctx.fillText('Medals '+totalMedals+'/36   ·   XP '+campaign.xp+'   ·   abilities unlock as maps open',130,132);
  // difficulty picker
  DIFFICULTIES_3.forEach((d,i)=>{
    button(130+i*230,148,214,40,d.name,()=>{
      campaign.difficulty=i; saveCampaign(); buildMap(S.mapIndex,i);
    },campaign.difficulty===i);
  });
  ctx.textAlign='left'; ctx.fillStyle='#9fb4c8'; ctx.font='13px Georgia';
  ctx.fillText(DIFFICULTIES_3[campaign.difficulty].note+'  ·  click a map to play it',130,204);
  MAPS_12.forEach((m,i)=>{ ctx.textAlign='left';
    const col=i%3,row=Math.floor(i/3), bx=130+col*356, by=212+row*118;
    const locked=i>campaign.unlocked;
    ctx.fillStyle=locked?'rgba(40,52,70,0.7)':'rgba(38,72,96,0.92)';
    ctx.beginPath(); ctx.roundRect(bx,by,336,102,10); ctx.fill();
    ctx.strokeStyle=i===S.mapIndex?'#ffd76a':'rgba(160,190,220,0.5)'; ctx.lineWidth=i===S.mapIndex?2.5:1.2; ctx.stroke();
    ctx.fillStyle=locked?'#7d8fa3':'#f4ead2'; ctx.font='bold 16px Georgia';
    ctx.fillText(m.name,bx+14,by+28);
    ctx.font='13px Georgia'; ctx.fillStyle='#cfe3f2';
    ctx.fillText(m.objective.toUpperCase()+' · '+m.foes.length+' raiders · '+m.sluices+' sluice'+(m.sluices>1?'s':'')+
      (m.civilians?' · save '+m.civilians:''),bx+14,by+50);
    const medals=campaign.medals[i]||[false,false,false];
    ctx.font='17px Georgia';
    medals.forEach((won,j)=>{ ctx.fillStyle=won?'#ffd76a':'#55677c';
      ctx.fillText(won?'★':'☆',bx+14+j*24,by+80); });
    if (locked){ ctx.fillStyle='#7d8fa3'; ctx.font='13px Georgia';
      ctx.fillText('win map '+i+' to open',bx+110,by+80); }
    else buttons.push({x:bx,y:by,w:336,h:102,fn:()=>{screen='battle';buildMap(i,campaign.difficulty);}});
  });
  button(130,692,200,40,'← Back to battle',()=>{screen='battle';},true);
}

function drawHelp(){
  panelBox(150,70,980,660);
  ctx.fillStyle='#ffd76a'; ctx.font='bold 32px Georgia'; ctx.textAlign='left';
  ctx.fillText('HOW TO HOLD A FLOODING HARBOUR',195,126);
  const lines=[
    'You lead the tidewrights — harbour keepers — against raiders who ride the flood in.',
    '',
    '• Each keeper has 2 AP: move on green tiles, attack red ones, work gates, guide townsfolk.',
    '• Clicking a raider in range shows a FORECAST first. Nothing is spent until you press STRIKE.',
    '• Red dashed lines are TELEGRAPHS: that raider means to hit the marked keeper next.',
    '• THE TIDE RISES EVERY 2 ROUNDS. Low dock and mud drown first; roofs stay dry longest.',
    '• SLUICE GATES: stand beside one and click it. OPEN floods the east basin (raiders included);',
    '  SHUT shelters it. A sapper can smash a gate open forever. The priest raises water early.',
    '• Townsfolk walk east to the high dock. Deep water hurts them. Guide them when adjacent.',
    '• Crates give cover (-30% to be hit). High ground hits harder. Wet raiders fear lantern light.',
    '• 12 maps, 8 keeper classes, 24 abilities (unlock as you advance), 12 raider types,',
    '  3 difficulties, 36 medals. Progress saves in this browser.',
    '',
    'Keys: click select/move/attack · 1-3 abilities · Space end turn · U undo · C campaign · H help',
  ];
  ctx.font='16px Georgia'; ctx.fillStyle='#f4ead2';
  lines.forEach((line,i)=>ctx.fillText(line,195,168+i*27));
  button(195,656,200,42,'← Back',()=>{screen='battle';},true);
}

/* ---------- input ---------- */
function canvasPos(evt){
  const r=canvas.getBoundingClientRect();
  return { x:(evt.clientX-r.left)*1280/r.width, y:(evt.clientY-r.top)*800/r.height };
}
canvas.addEventListener('mousemove',evt=>{
  mouse=canvasPos(evt);
  hoverTile=(screen==='battle'&&S)?pickTile(mouse.x,mouse.y):null;
});
canvas.addEventListener('click',evt=>{
  const p=canvasPos(evt); canvas.focus();
  for (let i=buttons.length-1;i>=0;i--){ const b=buttons[i];
    if (p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h){ b.fn(); draw(); return; } }
  if (screen!=='battle'||!S||S.phase!=='player'||S.over) return;
  const t=pickTile(p.x,p.y); if (!t) return;
  const clicked=actorAt(t.x,t.y), sel=S.selected;
  // ability targeting
  if (S.abilityPick && sel){ applyAbility(sel,S.abilityPick,t.x,t.y); draw(); return; }
  // gate click
  const tile=tileAt(t.x,t.y);
  if (tile.gate && sel && dist(sel,tile)<=1 && sel.ap>0){
    pushUndo(); toggleGate(sel,tile.gate,false); afterPlayerAction(sel); draw(); return;
  }
  if (clicked && clicked.side==='player'){ selectUnit(clicked); beep(740,0.05); draw(); return; }
  if (!sel || sel.ap<1){ draw(); return; }
  if (clicked && clicked.side==='civilian' && dist(sel,clicked)<=1){ rescueCivilian(sel,clicked); draw(); return; }
  if (clicked && clicked.side==='enemy' && dist(sel,clicked)<=sel.range){
    S.forecast=forecastAttack(sel,clicked); beep(440,0.07); draw(); return;
  }
  tryMove(sel,t.x,t.y);
  draw();
});
canvas.addEventListener('keydown',evt=>{
  const k=evt.key.toLowerCase();
  if (k===' '){ evt.preventDefault(); if(screen==='battle') endPlayerTurn(); }
  else if (k==='u') doUndo();
  else if (k==='h') screen=screen==='help'?'battle':'help';
  else if (k==='c') screen=screen==='campaign'?'battle':'campaign';
  else if (k==='enter'&&S.forecast) confirmAttack();
  else if (k==='escape'){ S.forecast=null; S.abilityPick=null; screen='battle'; }
  else if (['1','2','3'].includes(k)&&S.selected&&S.phase==='player'){
    const ab=abilitiesOf(S.selected)[Number(k)-1];
    if (ab&&!ab.locked&&!ab.cdLeft&&S.selected.ap>0){
      if (ab.range===0||ab.kind==='healAll') applyAbility(S.selected,ab,S.selected.x,S.selected.y);
      else S.abilityPick=ab;
    }
  }
  draw();
});

/* ---------- screenshot staging (?shot=1..4): real states of this game ---------- */
function stageShot(n){
  if (n===1){ buildMap(1,1); // gate map, mid-fight, forecast open
    S.round=3; S.tide=1;
    const foe=S.foes.find(f=>f.alive);
    const keeper=S.units[0]; keeper.x=clamp(foe.x-2,0,S.def.w-1); keeper.y=foe.y;
    if (actorAt(keeper.x,keeper.y)!==keeper){ /* nudge handled by placement below */ }
    const foe2=S.foes[1]; if(foe2){ foe2.x=clamp(keeper.x+3,0,S.def.w-1); foe2.y=clamp(keeper.y+2,0,S.def.h-1); }
    S.selected=keeper; S.forecast=forecastAttack(keeper,foe); computeTelegraphs();
  } else if (n===2){ buildMap(5,1); // gates open, water pouring east
    S.round=5; S.tide=1; S.gates.forEach(g=>{g.open=true;g.used=true;});
    S.banner='SLUICE OPEN — EAST BASIN FLOODS'; S.bannerAge=30;
    S.foes.forEach(f=>{ if(isFlooded(tileAt(f.x,f.y))) f.status.wet=2; });
    selectUnit(S.units[1]||S.units[0]); computeTelegraphs();
  } else if (n===3){ buildMap(7,1); // night ferry rescue
    S.round=4; S.tide=2;
    S.civiliansSaved=1;
    selectUnit(S.units[0]); computeTelegraphs();
    S.banner='WATER RISES IN 1 ROUND'; S.bannerAge=30;
  } else if (n===4){ buildMap(11,1); screen='campaign';
    campaign.unlocked=11; campaign.medals={0:[true,true,false],1:[true,false,true],2:[true,true,true],3:[true,false,false]};
  }
}

/* ---------- boot: straight into a battle, no menu in the way ---------- */
buildMap(0,campaign.difficulty);
const shotParam=new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(Number(shotParam));
function loop(){ draw(); requestAnimationFrame(loop); }
loop();
