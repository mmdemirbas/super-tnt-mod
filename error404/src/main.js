// Error 404 — korku ve "glitch" paketi. Dunyaya girildigi anda kendiliginden
// calisir; komut yazmak, deneysel ayar acmak gerekmez.
//
// Uc kural:
//   1. Kirma sayaci: oyuncu her 4 blok kirdiginda bes olaydan biri rastgele olur
//      (ERROR 404 yazisi, korluk, sohbette fisilti, yakina dusen yildirim,
//      ayagin altindaki tasin mor "hata bloguna" donmesi).
//   2. Derin bolge: y <= 15'te derin tas (deepslate) ustunde duran oyuncu
//      once uyarilir; 7 saniye kalirsa kor olur ve "virus" mesaji gelir.
//   3. Glitch boss: Ender Ejderhasi'nin yerine GLITCH_ENTITY_404 adli bir Warden
//      gelir. Olunce End'in cikis portali acilir; ejderha olmadan oyun o portali
//      hic acmaz ve oyuncu End'den yalniz olerek donebilirdi.
//
// Ilk tarif bir komut (mcfunction) paketiydi. Ayni oyunu betik API'siyle
// kuruyoruz; nerede ve neden ayrildigimiz
// README.md'de, "Tariften farklar" altinda.
//
// Betik API'si @minecraft/server 2.3.0 (Hepsi Benim ve Olumcul paketleriyle ayni).
import { world, system, GameMode, Difficulty } from "@minecraft/server";

const UYARI_ARASI = 200;          // ayni hata gunluge en cok 10 saniyede bir

// ---- 1. kirma sayaci ------------------------------------------------------
const KIRMA_ESIGI = 4;            // her 4 kirilan blokta bir olay
const KISA_KORLUK = 60;           // 3 sn
const SIMSEK_UZAKLIK = 10;
const MOR_YARICAP = 3;            // ayagin altinda 7x7
const MOR_DERINLIK = 3;           // ayaktan asagi 3 kat
const TAS = "minecraft:stone";
const MOR = "minecraft:purple_concrete";

const kirilan = new Map();        // oyuncu kimligi -> son olaydan beri kirilan blok

// Her olay bir sey degistirdiyse true doner; degistirmediyse (ayagin altinda
// tas yok, yildirimin yeri yuklenmemis) yerine ilk olay olur. Kural "her 4
// blokta bir sey olur"; hicbir sey olmayan bir 4. blok o kurali bozardi.
const OLAYLAR = [
  (p) => {
    p.onScreenDisplay.setTitle("§c§lERROR 404");
    p.playSound("ambient.cave");
    return true;
  },
  (p) => {
    p.addEffect("blindness", KISA_KORLUK, { showParticles: false });
    p.playSound("mob.ghast.scream");
    return true;
  },
  (p) => {
    p.sendMessage("§c<Error_404> Kazmayı bırak...");
    p.playSound("step.stone");
    return true;
  },
  (p) => simsek(p),
  (p) => morla(p),
];

function simsek(p) {
  const aci = Math.random() * 2 * Math.PI;
  const yer = {
    x: p.location.x + Math.cos(aci) * SIMSEK_UZAKLIK,
    y: p.location.y,
    z: p.location.z + Math.sin(aci) * SIMSEK_UZAKLIK,
  };
  if (!p.dimension.isChunkLoaded(yer)) return false;
  p.dimension.spawnEntity("minecraft:lightning_bolt", yer);
  return true;
}

function morla(p) {
  const dim = p.dimension;
  const x0 = Math.floor(p.location.x), y0 = Math.floor(p.location.y), z0 = Math.floor(p.location.z);
  let degisen = 0;
  for (let dy = 1; dy <= MOR_DERINLIK; dy++) {
    const y = y0 - dy;
    if (y < dim.heightRange.min) break;
    for (let dx = -MOR_YARICAP; dx <= MOR_YARICAP; dx++) {
      for (let dz = -MOR_YARICAP; dz <= MOR_YARICAP; dz++) {
        const b = dim.getBlock({ x: x0 + dx, y, z: z0 + dz });
        if (b?.typeId !== TAS) continue;
        b.setType(MOR);
        degisen++;
      }
    }
  }
  return degisen > 0;
}

function kirmaOlayi(p) {
  const i = Math.floor(Math.random() * OLAYLAR.length);
  if (!OLAYLAR[i](p)) OLAYLAR[0](p);
}

world.afterEvents.playerBreakBlock.subscribe((ev) => {
  const p = ev.player;
  const n = (kirilan.get(p.id) ?? 0) + 1;
  kirilan.set(p.id, n >= KIRMA_ESIGI ? 0 : n);
  if (n < KIRMA_ESIGI) return;
  try {
    kirmaOlayi(p);
  } catch (e) {
    uyar("kirma", e);
  }
});

// ---- 2. derin bolge -------------------------------------------------------
const DERIN_Y = 15;               // ayak y <= 15
const UYARIDAN_SALDIRIYA = 140;   // 7 sn
const UZUN_KORLUK = 160;          // 8 sn
// Saldiridan sonra 30 sn sessizlik. Tarifte sayac hemen yeniden basliyordu:
// 8 saniyelik korluk 7 saniyede bir yenilenip hic bitmiyor, "VIRUS" yazisi da
// bir sonraki tick'te gelen uyari yazisinin altinda kayboluyordu.
const SALDIRIDAN_SONRA_ARA = 600;
// Bolgeden cikmis sayilmak icin 5 sn disarida kalmak gerekir: ziplamak, bir tuf
// ya da cevher blogunun ustunden gecmek sayaci ve uyariyi bastan baslatmasin.
const DISARI_PAYI = 100;

const derin = new Map();          // oyuncu kimligi -> { sure, disari }

// Ayagin altindaki blok derin tas ailesinden mi: deepslate,
// cobbled_deepslate, derin tas cevherleri... Ziplarken alti havadir;
// DISARI_PAYI onu ortuyor.
function derinTasUstunde(p) {
  const dim = p.dimension;
  const y = Math.floor(p.location.y) - 1;
  if (y < dim.heightRange.min) return false;   // boslukta dusuyor
  const b = dim.getBlock({ x: Math.floor(p.location.x), y, z: Math.floor(p.location.z) });
  return !!b && b.typeId.includes("deepslate"); // b yoksa chunk yuklu degil
}

function derindeMi(p) {
  return p.dimension.id === "minecraft:overworld" && Math.floor(p.location.y) <= DERIN_Y
    && p.getGameMode() !== GameMode.Spectator && derinTasUstunde(p);
}

function derinUyari(p) {
  p.onScreenDisplay.setTitle("§4§lYou shouldn't be here");
  p.playSound("mob.endermen.stare");
}

function derinSaldiri(p) {
  p.addEffect("blindness", UZUN_KORLUK, { showParticles: false });
  p.playSound("ambient.cave");
  p.onScreenDisplay.setTitle("§4§lVİRÜS OYUNU ELE GEÇİRDİ");
  p.sendMessage("§4[SYSTEM] §cVirüs oyunu ele geçirdi!");
}

function derinTick(p) {
  let d = derin.get(p.id);
  if (!d) derin.set(p.id, (d = { sure: 0, disari: 0 }));
  if (!derindeMi(p)) {
    if (++d.disari >= DISARI_PAYI) d.sure = 0;
    return;
  }
  d.disari = 0;
  d.sure++;
  if (d.sure === 1) derinUyari(p);
  else if (d.sure >= UYARIDAN_SALDIRIYA) {
    derinSaldiri(p);
    d.sure = -SALDIRIDAN_SONRA_ARA;
  }
}

// ---- 3. glitch boss -------------------------------------------------------
const GLITCH = "minecraft:warden";
const GLITCH_ADI = "§4§k|||§c§lGLITCH_ENTITY_404§4§k|||";
const GLITCH_ETIKETI = "e404_glitch";
const EJDERHA = "minecraft:ender_dragon";
const BOYUTLAR = ["overworld", "nether", "the_end"];
const END = "minecraft:the_end";
const ETKI_SURESI = 40;           // her saniye yenilenir: kesintisiz direnc ve hiz
const KUKREME_ARASI = 200;        // 10 sn; tarifte her tick'teydi (saniyede 20 kukreme)
const PORTAL_BEKLIYOR = "e404:portal_bekliyor";
// Ejderhanin altinda yer yoksa (bosluk, obsidyen sutun) Glitch cikis
// portalinin hemen yaninda dogar.
const CESME_YANI = { x: 0, z: 6 };
const SUTUN = new Set(["minecraft:obsidian", "minecraft:bedrock", "minecraft:iron_bars"]);

// Yuklu Glitch'lerin kimligi -> boyutu. Olum olayinda varlik artik gecersiz
// olabilir; etiketini okuyamayiz ama kimligini her zaman okuyabiliriz.
const glitchler = new Map();

function glitchDogur(dim, yer, can) {
  const w = dim.spawnEntity(GLITCH, yer);
  w.nameTag = GLITCH_ADI;
  w.addTag(GLITCH_ETIKETI);
  if (can !== undefined) w.getComponent("minecraft:health")?.setCurrentValue(can);
  glitchler.set(w.id, dim.id);
  dim.playSound("mob.warden.roar", yer, { volume: 4 });
  return w;
}

function dogusYeri(dim, ejderha) {
  const bas = { x: ejderha.x, y: Math.min(ejderha.y, dim.heightRange.max - 1), z: ejderha.z };
  const alt = bas.y > dim.heightRange.min ? dim.getBlockBelow(bas, { maxDistance: 512 }) : undefined;
  if (alt && !SUTUN.has(alt.typeId)) return { x: alt.x + 0.5, y: alt.y + 1, z: alt.z + 0.5 };
  if (dim.id !== END) return undefined;
  const yan = dim.getTopmostBlock(CESME_YANI);
  return yan ? { x: yan.x + 0.5, y: yan.y + 1, z: yan.z + 0.5 } : undefined;
}

// Ejderhayi ancak Glitch dunyada durdugu gorulunce kaldiririz: Warden dogamazsa
// (yer bulunamadi, barisci zorluk) ejderha yerinde kalir ve oyun bozulmaz.
function ejderhalariDegistir(dim) {
  const ejderhalar = dim.getEntities({ type: EJDERHA });
  if (!ejderhalar.length) return;
  if (dim.getEntities({ type: GLITCH, tags: [GLITCH_ETIKETI] }).length) {
    for (const e of ejderhalar) e.remove();
    return;
  }
  const yer = dogusYeri(dim, ejderhalar[0].location);
  if (yer) glitchDogur(dim, yer);
}

// Bastigi End tasi kana (kirmizi beton) doner, ustune kan izi (kiziltas) duser.
function kanIzi(dim, l) {
  const x = Math.floor(l.x), y = Math.floor(l.y), z = Math.floor(l.z);
  if (y - 1 < dim.heightRange.min || y >= dim.heightRange.max) return;
  const alt = dim.getBlock({ x, y: y - 1, z });
  if (!alt) return;
  const tas = alt.typeId === "minecraft:end_stone";
  if (tas) alt.setType("minecraft:red_concrete");
  if (!tas && alt.typeId !== "minecraft:red_concrete") return;
  const ayak = dim.getBlock({ x, y, z });
  if (ayak?.isAir) ayak.setType("minecraft:redstone_wire");
}

const sacilim = () => (Math.random() - 0.5) * 2;
let glitchTuru = 0;

function glitchIsle(w, dim) {
  const l = w.location;
  if (glitchTuru % 4 === 0) {
    w.addEffect("resistance", ETKI_SURESI, { showParticles: false });
    w.addEffect("speed", ETKI_SURESI, { showParticles: false });
  }
  for (let i = 0; i < 3; i++) {
    dim.spawnParticle("minecraft:basic_portal_particle",
      { x: l.x + sacilim(), y: l.y + 1 + Math.random() * 2, z: l.z + sacilim() });
    dim.spawnParticle("minecraft:redstone_ore_dust_particle",
      { x: l.x + sacilim(), y: l.y + 1 + Math.random() * 2, z: l.z + sacilim() });
  }
  kanIzi(dim, l);
  if (glitchTuru % (KUKREME_ARASI / 5) === 0) dim.playSound("mob.warden.roar", l, { volume: 4 });
}

function glitchTick() {
  glitchTuru++;
  for (const ad of BOYUTLAR) {
    const dim = world.getDimension(ad);
    for (const w of dim.getEntities({ type: GLITCH, tags: [GLITCH_ETIKETI] })) {
      glitchler.set(w.id, dim.id);
      glitchIsle(w, dim);
    }
  }
}

// Warden 60 saniye bir sey duymazsa topraga gomulup kaybolur. Boss kaybolursa
// End'deki oyuncu portali hic acamaz; gomulmeye baslayani ayni yerde ve ayni
// canla yenisiyle degistiririz.
world.afterEvents.dataDrivenEntityTrigger.subscribe((ev) => {
  try {
    const w = ev.entity;
    if (!w.hasTag(GLITCH_ETIKETI)) return;
    const dim = w.dimension, yer = w.location;
    const can = w.getComponent("minecraft:health")?.currentValue;
    glitchler.delete(w.id);
    w.remove();
    glitchDogur(dim, yer, can);
  } catch (e) {
    uyar("gomulme", e);
  }
}, { entityTypes: [GLITCH], eventTypes: ["on_digging_event"] });

// End cesmesinin portal katmani: ortadaki sutun bedrock, yanindaki hucre bos ya
// da zaten portal, onun alti bedrock.
function cesmeYuksekligi(dim) {
  for (let y = dim.heightRange.min + 1; y < dim.heightRange.max; y++) {
    if (dim.getBlock({ x: 0, y, z: 0 })?.typeId !== "minecraft:bedrock") continue;
    const yan = dim.getBlock({ x: 1, y, z: 0 });
    if ((yan?.isAir || yan?.typeId === "minecraft:end_portal")
      && dim.getBlock({ x: 1, y: y - 1, z: 0 })?.typeId === "minecraft:bedrock") return y;
  }
  return undefined;
}

// Ejderha olunce oyunun yaptigini yapar: cesmenin icini portalla doldurur
// (5x5'in koseleri ve ortadaki sutun haric 20 hucre; yalniz alti bedrock olan
// bos hucreler, oyuncunun koydugu bir seye dokunulmaz).
function portalAc(dim) {
  const y = cesmeYuksekligi(dim);
  if (y === undefined) return false;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (dx * dx + dz * dz > 6 || (dx === 0 && dz === 0)) continue;
      const b = dim.getBlock({ x: dx, y, z: dz });
      if (b?.isAir && dim.getBlock({ x: dx, y: y - 1, z: dz })?.typeId === "minecraft:bedrock") {
        b.setType("minecraft:end_portal");
      }
    }
  }
  return true;
}

// Cesme yuklu degilse (oyuncu uzakta), oyuncu yaklasinca acilir: istek kalici
// ozellikte bekler, oyundan cikip girmek onu silmez.
function portalBak() {
  if (!world.getDynamicProperty(PORTAL_BEKLIYOR)) return;
  const end = world.getDimension("the_end");
  if (!end.isChunkLoaded({ x: 0, y: 64, z: 0 })) return;
  if (portalAc(end)) world.setDynamicProperty(PORTAL_BEKLIYOR, undefined);
}

world.afterEvents.entityDie.subscribe((ev) => {
  try {
    const id = ev.deadEntity.id;
    const boyut = glitchler.get(id);
    if (boyut === undefined) return;
    glitchler.delete(id);
    if (boyut !== END) return;
    world.setDynamicProperty(PORTAL_BEKLIYOR, true);
    for (const p of world.getAllPlayers()) {
      if (p.dimension.id !== END) continue;
      p.onScreenDisplay.setTitle("§a§lGLITCH SİLİNDİ");
      p.sendMessage("§a[SYSTEM] §fGlitch silindi. Çıkış portalı açıldı.");
    }
    portalBak();
  } catch (e) {
    uyar("olum", e);
  }
}, { entityTypes: [GLITCH] });

// ---- dongu ----------------------------------------------------------------
const sonUyari = new Map();       // hata yeri -> son gunluk tick'i
function uyar(yer, e) {
  const simdi = system.currentTick;
  if (simdi - (sonUyari.get(yer) ?? -UYARI_ARASI) < UYARI_ARASI) return;
  sonUyari.set(yer, simdi);
  console.warn("[error404:" + yer + "] " + (e && e.stack ? e.stack : e));
}

world.afterEvents.playerLeave.subscribe((ev) => {
  kirilan.delete(ev.playerId);
  derin.delete(ev.playerId);
});

system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    try {
      derinTick(p);
    } catch (e) {
      uyar("derin", e);
    }
  }
}, 1);

system.runInterval(() => {
  try {
    glitchTick();
  } catch (e) {
    uyar("glitch", e);
  }
}, 5);

system.runInterval(() => {
  // Barisci zorlukta Warden var olamaz; ejderha yerinde kalir.
  if (world.getDifficulty() !== Difficulty.Peaceful) {
    for (const ad of BOYUTLAR) {
      try {
        ejderhalariDegistir(world.getDimension(ad));
      } catch (e) {
        uyar("ejderha:" + ad, e);
      }
    }
  }
  try {
    portalBak();
  } catch (e) {
    uyar("portal", e);
  }
}, 20);
