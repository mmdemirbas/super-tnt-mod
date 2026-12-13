// main.js'i Minecraft olmadan CALISTIRAN test kosucusu.
//
//     node bedrock/tools/sim/run.mjs
//
// check_pack.py kimlikleri, node --check sozdizimini dogrular; ikisi de kodu
// CALISTIRMAZ. Bu kosucu @minecraft/server taklidiyle betigi yukler, olaylari
// tetikler ve tick'leri ilerletir. Yakaladigi sinif: modul yuklenirken atilan
// hata (butun paketi sessizce oldurur), var olmayan cagri, yanlis imza, hic
// bitmeyen interval, tick basina kontrolsuz is.
//
// Yeni bir esya/yetenek eklerken buraya da bir senaryo ekle. Calismadigi
// gorulmemis kod, calismayan koddur.
import { readFileSync, writeFileSync, unlinkSync, readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const bpIdx = process.argv.indexOf("--bp");
const BP = bpIdx >= 0 && process.argv[bpIdx + 1]
  ? resolve(process.argv[bpIdx + 1])
  : join(HERE, "..", "..", "super_tnt_BP");
const stopIdx = process.argv.indexOf("--stop-on");
const STOP_ON = stopIdx >= 0 && process.argv[stopIdx + 1] ? process.argv[stopIdx + 1] : null;
const SRC = join(BP, "scripts", "main.js");
const COPY = bpIdx >= 0 ? join(HERE, `.main.copy.${process.pid}.mjs`) : join(HERE, "main.copy.mjs");
const COPY_URL = pathToFileURL(COPY).href;

const js = readFileSync(SRC, "utf8");
writeFileSync(COPY, js);                       // .mjs -> Node ESM olarak yukler
if (bpIdx >= 0) {
  process.on("exit", () => { try { unlinkSync(COPY); } catch {} });
}

function constOf(name) {
  const m = js.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\}|\\[[\\s\\S]*?\\]);`));
  if (!m) throw new Error(`main.js icinde ${name} bulunamadi`);
  return JSON.parse(m[1]);
}
const ITEM_ACTIONS = constOf("ITEM_ACTIONS");
const MORPH_ABIL = constOf("MORPH_ABIL");
const MORPH_MAP = constOf("MORPH_MAP");
const SPEC = constOf("SPEC");
const GUIDE = constOf("GUIDE");
const NAMES = constOf("NAMES");
const TIPS = constOf("TIPS");
const playerEvents = JSON.parse(readFileSync(join(BP, "entities", "player.json"), "utf8"))
  ["minecraft:entity"].events;

let pass = 0;
const fails = [];
function ok(cond, name, detail = "") {
  if (cond) { pass++; return true; }
  const msg = `${name}${detail ? " — " + detail : ""}`;
  fails.push(msg);
  if (STOP_ON && msg.includes(STOP_ON)) {
    report();
    process.exit(1);
  }
  return false;
}
function eq(a, b, name) { return ok(a === b, name, `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(a)}`); }

// ---------------------------------------------------------------- 1. yukleme
const mc = await import("@minecraft/server");
const ui = await import("@minecraft/server-ui");
const { __sim } = mc;
const { __ui } = ui;

// Paketin varliklari: aile, olaylar, ozellik varsayilanlari GERCEK davranis
// dosyasindan (Lego Robot'un dost hali "stnt:dost_ol" ile buradan gelir).
// --script-only kurulumu da canavarlari yazar; mutasyon kosulari ayni yolu gorur.
for (const f of readdirSync(join(BP, "entities"))) {
  if (!f.endsWith(".json")) continue;
  const ent = JSON.parse(readFileSync(join(BP, "entities", f), "utf8"))["minecraft:entity"];
  const id = ent && ent.description && ent.description.identifier;
  if (!id || !id.startsWith("stnt:")) continue;
  const props = {};
  for (const [k, v] of Object.entries(ent.description.properties || {})) props[k] = v.default;
  const fam = ent.components && ent.components["minecraft:type_family"];
  __sim.defineEntity(id, { families: fam ? fam.family : [], events: ent.events || {}, props });
}

let loadError = null;
try { await import(COPY_URL); } catch (e) { loadError = e; }
ok(!loadError, "main.js modul olarak yukleniyor", loadError && String(loadError.stack).split("\n")[0]);
if (loadError) { report(); process.exit(1); }

for (const [kind, name] of [["after", "itemUse"], ["after", "itemCompleteUse"],
  ["after", "playerPlaceBlock"], ["after", "playerBreakBlock"], ["after", "entityHurt"],
  ["after", "entityHitEntity"], ["before", "explosion"], ["before", "playerInteractWithEntity"]]) {
  ok(__sim.subCount(kind, name) > 0, `olay kaydi var: ${kind}.${name}`);
}
ok(__sim.jobCount() >= 8, "surekli dongular kuruldu", `${__sim.jobCount()} is`);

const newPlayer = (name, loc) => {
  const p = __sim.addPlayer(name, loc);
  p.__events = playerEvents;
  p.props.set("st:morph", 0);
  p.props.set("st:size", 2);
  return p;
};

function fresh() {
  __sim.reset(); __ui.reset();
  return newPlayer("Zeynep", { x: 0, y: 64, z: 0 });
}
const bars = () => __sim.state.log.actionBars.map((b) => b.msg);
// reset() kalici dongulari SILMEZ (silmemeli — main.js'in kendi dongulerini
// oldururdu). Bir onceki senaryodan kalan gecici isler (bulut, agac, zincir)
// yeni senaryonun olcumune karisir; once onlarin bitmesini bekle.
const settle = () => __sim.tick(400);

// ------------------------------------------------- 2. her esya tiklanabiliyor
{
  const p = fresh();
  __sim.state.viewBlock = { block: { typeId: "minecraft:oak_sapling", location: { x: 0, y: 63, z: 8 }, dimension: p.dimension } };
  const mob = __sim.addMob("minecraft:cow", { x: 0, y: 64, z: 3 });
  __sim.state.viewEntities = [{ entity: mob }];
  let threw = null;
  for (const [id, a] of Object.entries(ITEM_ACTIONS)) {
    __ui.reply({ canceled: true, cancelationReason: "UserClosed" });
    try {
      __sim.fire("after", "itemUse", { itemStack: { typeId: `stnt:${id}` }, source: p });
      __sim.fire("after", "itemCompleteUse", { itemStack: { typeId: `stnt:${id}` }, source: p });
      __sim.tick(3);
    } catch (e) { threw = `${id}: ${e && e.message}`; break; }
  }
  ok(!threw, "her esyanin kullanimi hatasiz calisiyor", threw);
  ok(__sim.errors.length === 0, "esya kullanimlari tick'te hata uretmiyor", __sim.errors[0]);
  ok(Object.keys(ITEM_ACTIONS).length >= 30, "eylemi olan esya sayisi",
     String(Object.keys(ITEM_ACTIONS).length));
}

// -------------------------------------------- 3. creeper donusumu oldurmuyor
for (const [n, label] of [[1, "creeper"], [84, "Dev Creeper"]]) {
  const p = fresh();
  p.props.set("st:morph", n);
  p.isSneaking = true;
  p.health = 20;
  __sim.tick(10);                                   // yetenek dongusu 5 tick'te bir
  const exp = __sim.state.log.explosions;
  ok(exp.length > 0, `${label}: comelince patliyor`);
  ok(!p.dead, `${label}: kendi patlamasinda olmuyor`, `can ${p.health.toFixed(1)}`);
  eq(Math.round(p.health), 20, `${label}: cani geri konuyor`);
  if (n === 84) ok(exp[0].opts.breaksBlocks === true, "Dev Creeper blok kiriyor");
  // Blok kirmayan patlama cocugun ekraninda SESTEN ibaret: patlama ayagin
  // dibinde olusur, can geri konur, ortada iz kalmaz. Gercek creeper da kirar.
  if (n === 1) ok(exp[0].opts.breaksBlocks === true, "vanilla creeper da blok kiriyor");
}

// ---------------------------------------------------- 4. Ejderha Nefesi bulutu
{
  settle();
  const p = fresh();
  const a = ITEM_ACTIONS["ejderha_nefesi"];
  __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: { x: 0, y: 63, z: 6 }, dimension: p.dimension } };
  const victim = __sim.addMob("minecraft:zombie", { x: 0, y: 64, z: 6 });
  victim.health = 100;
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:ejderha_nefesi" }, source: p });
  __sim.tick(a.pulse);                              // tam bir saniye
  eq(victim.damages.length, 1, "bulut saniyede BIR kez vuruyor");
  eq(victim.damages[0], 2, "vurus TAM bir kalp (2 hasar)");
  ok(__sim.state.log.particles.includes("minecraft:dragon_breath_lingering"), "mor nefes parcacigi cikiyor");
  __sim.tick(a.seconds * 20 + 20);
  eq(victim.damages.length, a.seconds, `bulut ${a.seconds} saniye vuruyor, sonra duruyor`);
  const before = victim.damages.length;
  __sim.tick(200);
  eq(victim.damages.length, before, "suresi bitince interval kendini durduruyor");
}
{
  // Es zamanli bulut tavani. TEK oyuncu tavana ULASAMAZ: bekleme 3 sn, bulut 12
  // sn yasiyor -> en fazla dort bulut. Tavan cok oyunculu durum icin; senaryo da
  // oyle kurulmali, yoksa test hicbir seyi sinamaz.
  settle();
  const p = fresh();
  const others = [newPlayer("Ali", { x: 20, y: 64, z: 0 }), newPlayer("Efe", { x: 40, y: 64, z: 0 })];
  const all = [p, ...others];
  __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: { x: 0, y: 63, z: 6 }, dimension: p.dimension } };
  const cd = ITEM_ACTIONS["ejderha_nefesi"].cd;
  let refused = 0;
  for (let round = 0; round < 4; round++) {
    for (const q of all) {
      __sim.state.log.actionBars.length = 0;
      __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:ejderha_nefesi" }, source: q });
      if (bars().some((m) => m.includes("Çok fazla bulut"))) refused++;
    }
    __sim.tick(cd + 1);
  }
  ok(refused > 0, "uc oyuncu birden bulut acinca tavan devreye giriyor", `reddedilen ${refused}`);
}

// -------------------------------------------------------- 5. Isim Degistirme
{
  const p = fresh();
  __ui.reply({ canceled: false, formValues: ["Ejderha", 3] });      // 3 = Kirmizi
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:isim_degistirici" }, source: p });
  await Promise.resolve(); await Promise.resolve();
  eq(p.nameTag, "§cEjderha", "isim ve renk uygulaniyor");
  __sim.tick(10);
  eq(p.nameTag, "§cEjderha", "donusum dongusu takma adi SILMIYOR");

  p.props.set("st:morph", 5);                                        // donus
  __sim.tick(10);
  eq(p.nameTag, "", "donusmusken isim gizleniyor");
  p.props.set("st:morph", 0);
  __sim.tick(10);
  eq(p.nameTag, "§cEjderha", "insana donunce takma ad geri geliyor");

  __ui.reply({ canceled: false, formValues: ["   ", 0] });           // bos = sifirla
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:isim_degistirici" }, source: p });
  await Promise.resolve(); await Promise.resolve();
  __sim.tick(10);
  eq(p.nameTag, "Zeynep", "bos onay gercek isme donduruyor");

  const max = ITEM_ACTIONS["isim_degistirici"].maxLen;
  __ui.reply({ canceled: false, formValues: ["A".repeat(max + 30) + "\nikinci satir", 0] });
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:isim_degistirici" }, source: p });
  await Promise.resolve(); await Promise.resolve();
  eq(p.nameTag.replace(/^§./, "").length, max, "uzun isim kesiliyor");
  ok(!p.nameTag.includes("\n"), "satir sonu temizleniyor");
}

// ----------------------------------------------- 6. 87 donusumun hepsi calisiyor
{
  const p = fresh();
  let bad = null, abil = 0;
  for (const [typeId, evName] of Object.entries(MORPH_MAP)) {
    try {
      p.triggerEvent(evName);
      const n = p.getProperty("st:morph");
      if (typeof n !== "number" || n === 0) { bad = `${typeId}: st:morph ${n}`; break; }
      if (MORPH_ABIL[String(n)]) {
        abil++;
        p.isSneaking = true;
        __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: { x: 0, y: 63, z: 10 }, dimension: p.dimension } };
        __sim.tick(6);
        p.health = 20;                              // patlayan/vuran morph'lar icin
      }
    } catch (e) { bad = `${typeId}: ${e && e.message}`; break; }
  }
  ok(!bad, "87 donusumun hepsi tetikleniyor ve yetenegi calisiyor", bad);
  ok(abil >= 55, "yetenekli morph sayisi", String(abil));
  ok(__sim.errors.length === 0, "morph yetenekleri tick'te hata uretmiyor", __sim.errors[0]);
}

// ------------------------------------- 7. mayin dunya yeniden yuklenince patlar
{
  const p = fresh();
  const loc = { x: 5, y: 64, z: 5 };
  __sim.setBlock("minecraft:overworld", 5, 64, 5, "stnt:yakinlik_mayini");
  __sim.fire("after", "playerPlaceBlock", {
    block: { typeId: "stnt:yakinlik_mayini", location: loc, dimension: p.dimension }, player: p,
  });
  __sim.tick(60);
  __sim.state.log.explosions.length = 0;
  __sim.reload();                                   // tick sayaci sifirlanir, saat kalir
  await import(COPY_URL);                           // (modul zaten yuklu; dongular yeniden kurulmaz)
  // reload dongulari sildi; mayin taramasini elle canlandirmak yerine kalici
  // saatin kayitli degerin ONUNDE oldugunu dogruluyoruz — kosul buydu.
  const mines = JSON.parse(mc.world.getDynamicProperty("stnt:mines") || "{}");
  const rec = Object.values(mines)[0];
  ok(rec && typeof rec.armed === "number", "mayin diske yazildi");
  ok(rec && rec.armed < mc.world.getAbsoluteTime(), "kurulma zamani KALICI saate gore gecmiste",
    rec ? `armed ${rec.armed}, saat ${mc.world.getAbsoluteTime()}, tick ${mc.system.currentTick}` : "");
  ok(rec && rec.armed > mc.system.currentTick + 1000, "kayitli deger tick sayacinin cok ilerisinde (eski hata bu yuzden olusuyordu)");
  // Reload'dan sonra KALICI dongulerin hala kostugunu burada dogrula. Bir kere
  // taklit reload'da butun isleri silmisti ve bu noktadan sonraki her senaryo
  // sessizce bos gecmisti — testin kendisi testi devre disi birakmisti.
  const canary = newPlayer("Kanarya", { x: 0, y: 64, z: 200 });
  canary.props.set("st:morph", 5);                  // dayaniklilik pasifi olan bir morph
  __sim.tick(20);
  ok(canary.effects.size > 0, "reload sonrasi kalici dongular hala kosuyor");
}

// ------------------------------- 8. tick butcesi: bos alanda TNT donduruyor mu
// Eski hata: butce DEGISTIRILEN blogu sayiyordu. Cam TNT (r=30) camsiz arazide
// tum kureyi tek tick'te tariyordu (~113 000 getBlock). Simdi INCELENEN sayiliyor.
function detonateTnt(short, p, at) {
  __sim.setBlock(p.dimension.id, at.x, at.y, at.z, `stnt:${short}`);
  __sim.fire("after", "playerPlaceBlock", {
    block: { typeId: `stnt:${short}`, location: at, dimension: p.dimension }, player: p,
  });
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:kontrol_kumandasi" }, source: p });
}
{
  settle();
  const p = fresh();
  __sim.state.ground = -100;                        // her yer hava: hicbir blok eslesmez
  __sim.state.counters.maxGetBlockPerTick = 0;
  detonateTnt("cam_tnt", p, { x: 0, y: 100, z: 0 });
  __sim.tick(400);
  const peak = __sim.state.counters.maxGetBlockPerTick;
  ok(peak > 0, "Cam TNT gercekten calisti", `zirve ${peak}`);
  ok(peak < 12000, "bos alanda tick basina is sinirli kaliyor",
     `zirve ${peak} getBlock/tick (butce bozukken ~113 000)`);
  __sim.state.ground = 63;
}
{
  settle();
  const p = fresh();
  __sim.state.ground = -100;
  __sim.state.counters.maxGetBlockPerTick = 0;
  detonateTnt("kiyamet_tnt", p, { x: 0, y: 150, z: 0 });
  __sim.tick(600);
  ok(__sim.state.counters.maxGetBlockPerTick < 20000, "Kiyamet TNT havada da tick basina sinirli",
     `zirve ${__sim.state.counters.maxGetBlockPerTick} (butce bozukken ~180 000)`);
  __sim.state.ground = 63;
}

// ------------------------- 9. Ziplatan TNT oyuncuyu GERCEKTEN firlatiyor mu
// Taklit, applyKnockback'in NESNE bicimini 1.14'te oldugu gibi reddediyor.
// Yanlis imzayla cagrilirsa savurma hic olmaz ve bu test duser.
{
  settle();
  const p = fresh();
  detonateTnt("bounce_tnt", p, { x: 0, y: 64, z: 2 });
  __sim.tick(200);
  ok(p.knockbacks.length > 0, "Ziplatan TNT oyuncuyu firlatiyor (dort sayili imza)",
     `savurma sayisi ${p.knockbacks.length}`);
}
{
  settle();
  const p = fresh();
  const mob = __sim.addMob("minecraft:cow", { x: 3, y: 64, z: 0 });
  const other = newPlayer("Efe", { x: 2, y: 64, z: 0 });
  detonateTnt("magnet_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);
  ok(other.knockbacks.length > 0 || mob.knockbacks.length > 0, "Miknatis TNT gercekten cekiyor");
}

// ------------------------ 10. Kara Delik diger oyuncuya korluk + hasar veriyor
{
  settle();
  const p = fresh();
  const other = newPlayer("Efe", { x: 2, y: 64, z: 0 });
  other.health = 20;
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:black_hole" }, source: p });
  __sim.tick(5);
  ok(other.effects.has("blindness"), "Kara Delik oyuncuyu kor ediyor");
  ok(other.damages.length > 0, "Kara Delik oyuncuya hasar veriyor");
  ok(other.knockbacks.length > 0, "Kara Delik oyuncuyu cekiyor (applyImpulse degil knockback)");
}

// ------------------------------------- 11. Craft Axe hacim tavani tutuyor mu
{
  settle();
  const p = fresh();
  const use = (loc) => {
    p.location = { ...loc };
    __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: loc, dimension: p.dimension } };
    __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:craft_axe" }, source: p });
    __sim.tick(2);
  };
  use({ x: 0, y: 64, z: 0 });
  __sim.state.log.actionBars.length = 0;
  __sim.state.counters.maxGetBlockPerTick = 0;
  use({ x: 400, y: 120, z: 400 });                  // kocaman kutu
  ok(bars().some((m) => m.includes("çok büyük")), "cok buyuk alan reddediliyor", bars().join(" | ").slice(0, 120));
  ok(__sim.state.counters.maxGetBlockPerTick < 5000, "reddedilen alan taranmiyor",
     `zirve ${__sim.state.counters.maxGetBlockPerTick}`);
}
{
  // KABUL EDILEN buyuk alan da tek tick'te taranmamali. En kotu durum: kutunun
  // tamami DOLU, yani hicbir blok konmuyor ama her konuma bakiliyor. Tavan
  // yalnizca konan blogu sayarken bu 20 000 getBlock'a kadar cikip tableti
  // takiyordu.
  settle();
  const p = fresh();
  for (let x = 0; x < 20; x++) for (let y = 64; y < 84; y++) for (let z = 0; z < 20; z++) {
    __sim.setBlock(p.dimension.id, x, y, z, "minecraft:stone");
  }
  const tikla = (loc) => {
    __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: loc, dimension: p.dimension } };
    __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:craft_axe" }, source: p });
    __sim.tick(1);
  };
  tikla({ x: 0, y: 64, z: 0 });
  __sim.state.log.actionBars.length = 0;
  __sim.state.counters.maxGetBlockPerTick = 0;
  tikla({ x: 19, y: 83, z: 19 });               // 20x20x20 = 8000 konum
  __sim.tick(200);
  ok(__sim.state.counters.maxGetBlockPerTick < 1500,
     "kabul edilen alan tick'e bolunerek taraniyor",
     `zirve ${__sim.state.counters.maxGetBlockPerTick}`);
  ok(bars().some((m) => m.includes("blok dolduruldu")), "doldurma isi bitiyor ve rapor ediyor",
     bars().join(" | ").slice(0, 120));
}
{
  // Craft Axe kutunun TAMAMINI doldurmali. Tick butcesi bir x-diliminin
  // ortasinda dolunca eski dongu dilimin kalanini atlayip sonraki dilime
  // geciyordu: 15x15x15'lik bos kutuda bir dilim 225 konum, butce 700 ->
  // her tick'te 200 konuma hic bakilmiyor, kutuda delikler kaliyordu.
  settle();
  const p = fresh();
  const tikla = (loc) => {
    __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: loc, dimension: p.dimension } };
    __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:craft_axe" }, source: p });
    __sim.tick(1);
  };
  tikla({ x: 0, y: 64, z: 0 });
  tikla({ x: 14, y: 78, z: 14 });
  __sim.tick(200);
  let dolu = 0;
  for (let x = 0; x < 15; x++) for (let y = 64; y < 79; y++) for (let z = 0; z < 15; z++) {
    if (__sim.state.blocks.get(`${p.dimension.id}|${x},${y},${z}`) === "minecraft:stone") dolu++;
  }
  eq(dolu, 15 * 15 * 15, "Craft Axe kutunun tamamini dolduruyor (dilim atlamiyor)");
}

// ------------------------------------ 12. Sinirsiz can gercekten sinirsiz mi
{
  settle();
  const p = fresh();
  const a = ITEM_ACTIONS["can_artirici"];
  ok(a.forever === true, "Can Artirici suresiz isaretli");
  __sim.fire("after", "itemCompleteUse", { itemStack: { typeId: "stnt:can_artirici" }, source: p });
  __sim.tick(5);
  eq(p.maxHealth, a.hp, "azami can yukseliyor");
  eq(Math.round(p.health), a.hp, "can tepeye cekiliyor");

  // (a) sure dolsa bile bitmemeli: efekti elle sil, dongu geri koymali
  p.effects.delete("health_boost");
  p.health = 5;
  __sim.tick(60);
  ok(p.effects.has("health_boost"), "dongu efekti tazeliyor (sure dolsa da biter degil)");
  eq(Math.round(p.health), a.hp, "dongu cani tepede tutuyor");

  // (b) cikip girmek bozmamali: isaret KALICI ozellikte
  ok(p.getDynamicProperty("stnt:hpforever") === 1, "isaret kalici ozellige yazildi");

  // (c) hasar alsa bile bir saniye icinde geri doluyor
  p.applyDamage(500);
  ok(p.health < a.hp, "hasar aninda can dusuyor");
  __sim.tick(60);
  eq(Math.round(p.health), a.hp, "hasardan sonra can geri doluyor");

  // (d) Temizleyici TNT geri alabiliyor — ipucunun sozu bu
  detonateTnt("cleanse_tnt", p, { x: 0, y: 64, z: 3 });
  __sim.tick(200);
  ok(!p.getDynamicProperty("stnt:hpforever"), "Temizleyici TNT suresiz cani geri aliyor");
  p.effects.delete("health_boost");
  p.health = 5;
  __sim.tick(120);
  ok(!p.effects.has("health_boost"), "geri alindiktan sonra dongu efekti KOYMUYOR");
  eq(p.health, 5, "geri alindiktan sonra can doldurulmuyor");
}

// -------------------------------------------------- 13. Blok Kiligi
// Uc hareket birbirine karismamali: KIRMAK kiliga sokar, BASILI TUTMAK
// yerlestirir, GOKYUZUNE bakip basili tutmak insana dondurur.
{
  settle();
  const BLOCK_MORPH_MAP = constOf("BLOCK_MORPH_MAP");
  const p = fresh();
  const breakBlock = (id, holding) => {
    p.mainhand = holding;
    __sim.fire("after", "playerBreakBlock", {
      player: p, dimension: p.dimension,
      block: { typeId: "minecraft:air", location: { x: 0, y: 63, z: 2 }, dimension: p.dimension },
      brokenBlockPermutation: { type: { id } },
      itemStackBeforeBreak: holding ? { typeId: holding } : undefined,
    });
    __sim.tick(2);
  };
  const use = () => {
    __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:blok_kiligi" }, source: p });
    __sim.tick(2);
  };

  // (a) esya elde DEGILKEN kirmak hicbir sey yapmamali
  breakBlock("minecraft:stone", "minecraft:diamond_pickaxe");
  eq(p.getProperty("st:morph"), 0, "esya elde degilken blok kirmak donusturmuyor");

  // (b) esya eldeyken kirmak o bloga donusturur
  breakBlock("minecraft:stone", "stnt:blok_kiligi");
  ok(p.getProperty("st:morph") > 0, "blok kirinca o bloga donusuluyor",
     `st:morph ${p.getProperty("st:morph")}`);
  const stoneN = p.getProperty("st:morph");

  // (c) baska bir blok baska bir kiliga sokmali
  breakBlock("minecraft:gold_block", "stnt:blok_kiligi");
  ok(p.getProperty("st:morph") !== stoneN, "farkli blok farkli kiliga sokuyor");

  // (d) kiligi olmayan blok: uyari, kilik degismez
  const before = p.getProperty("st:morph");
  __sim.state.log.actionBars.length = 0;
  breakBlock("minecraft:beacon", "stnt:blok_kiligi");
  eq(p.getProperty("st:morph"), before, "kiligi olmayan blok kiligi degistirmiyor");
  ok(bars().some((m) => m.includes("kılığı yok")), "kiligi olmayan blok soyleniyor", bars().join("|"));

  // (e) BLOKKEN bir yere basili tutmak oraya yerlestirir (izgaraya hizali)
  breakBlock("minecraft:stone", "stnt:blok_kiligi");
  __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: { x: 7, y: 63, z: 9 }, dimension: p.dimension } };
  use();
  eq(p.location.x, 7.5, "yerlesince X kare ortasina hizalaniyor");
  eq(p.location.y, 64, "yerlesince blogun USTUNE oturuyor");
  eq(p.location.z, 9.5, "yerlesince Z kare ortasina hizalaniyor");
  ok(p.getProperty("st:morph") > 0, "yerlesmek kiligi bozmuyor");

  // (f) GOKYUZUNE bakip basili tutmak insana donduruyor
  __sim.state.viewBlock = null;
  use();
  eq(p.getProperty("st:morph"), 0, "gokyuzune bakip basili tutunca insana donuluyor");

  // (g) blok kiliginda DEGILKEN kullanmak yol gosteriyor
  __sim.state.log.actionBars.length = 0;
  use();
  ok(bars().some((m) => m.includes("Bir blok kır")), "kilikta degilken ne yapacagi yaziliyor");

  // (h) baska bir morph'a gecince blok kiligi hafizasi temizlenir: mob'ken
  //     "yerlesme" calismamali, yol gosterme yazisi cikmali
  p.triggerEvent("st:morph_creeper");
  __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: { x: 3, y: 63, z: 3 }, dimension: p.dimension } };
  __sim.state.log.actionBars.length = 0;
  const where = { ...p.location };
  use();
  ok(bars().some((m) => m.includes("Bir blok kır")), "mob kiligindayken yerlesme calismiyor");
  eq(p.location.x, where.x, "mob kiligindayken isinlanma yok");
}

// ------------------------------ 14. YETMIS TNT'nin HEPSI patliyor mu
// Simdiye kadar dort TNT denendi. Bir TNT'nin spec'i bozuksa (olmayan blok,
// eksik alan, yanlis palet) hata try icinde kaybolur ve TNT oyunda "patladi
// ama hicbir sey olmadi" gorunur. Hepsini tek tek atesle.
{
  const baseJobs = (settle(), __sim.jobCount());
  const broken = [];
  const heavy = [];
  const silent = [];
  // "Patladi ama hicbir sey olmadi" hatasini yakalamak icin TURE GORE bekle:
  // blok isleyen TNT blok degistirmeli, sacan TNT esya birakmali, etki veren
  // TNT yakindaki cana etki islemeli. Yoksa test yalnizca "hata firlatmadi"
  // der ki bunu bos bir fonksiyon da saglar.
  const seedFor = (f) => {
    const first = Array.isArray(f) ? f[0] : f;
    if (!first) return "minecraft:stone";
    if (first === "log" || first === "wood") return "minecraft:oak_log";
    if (first === "leaves") return "minecraft:oak_leaves";
    return `minecraft:${first}`;
  };
  const EXPECTS = { place: "blok", transform: "blok", break: "blok", paint: "blok",
                    scatter: "esya", spawn: "varlik", status: "etki", instakill: "hasar" };
  let sira = 0;
  for (const short of Object.keys(SPEC)) {
    const spec = SPEC[short];
    const at = { x: sira++ * 400, y: 64, z: 40 };   // her TNT kendi merkezinde
    __sim.reset(); __ui.reset();
    const p = newPlayer("Zeynep", { x: 0, y: 70, z: -60 });   // patlamalarin disinda
    // Hedef canli: status / instakill / spawn olculebilsin.
    const target = __sim.addMob("minecraft:cow", { x: at.x, y: at.y, z: at.z + 1 });
    target.health = 400;
    // Patlamanin MENZILINDE ikinci bir oyuncu: "players" hedefli TNT'ler
    // (Zeynep Komut TNT) ve boyut/temizleme etkileri ancak boyle olculur.
    const near = newPlayer("Efe", { x: at.x + 1, y: at.y, z: at.z });
    near.health = 400;
    target.addEffect("poison", 200, { amplifier: 0 });        // temizleyici icin
    near.addEffect("poison", 200, { amplifier: 0 });
    near.props.set("st:size", 0);                             // kucultulmus oyuncu
    if (spec.kind === "break") {                              // filtreye uyan arazi ser
      const seed = seedFor(spec.filter), R = Math.min(spec.radius || 8, 12);
      for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) {
        __sim.setBlock(p.dimension.id, at.x + x, at.y + y, at.z + z, seed);
      }
    }
    const tntAnahtar = `${p.dimension.id}|${at.x},${at.y},${at.z}`;
    const oncekiBlok = new Map(__sim.state.blocks);
    const menzil = (spec.radius || 16) + 4;
    const bloklarDegisti = () => {
      for (const [k, v] of __sim.state.blocks) {
        if (k === tntAnahtar) continue;              // TNT'nin kendi blogu sayilmaz
        if (oncekiBlok.get(k) === v) continue;
        const m = /\|(-?\d+),(-?\d+),(-?\d+)$/.exec(k);
        if (!m) continue;
        if (Math.abs(+m[1] - at.x) > menzil || Math.abs(+m[2] - at.y) > menzil
            || Math.abs(+m[3] - at.z) > menzil) continue;   // baska TNT'nin izi
        return true;
      }
      return false;
    };
    const seededEnts = __sim.state.entities.length;
    __sim.state.counters.maxGetBlockPerTick = 0;
    const before = __sim.state.log;
    try {
      detonateTnt(short, p, at);
      __sim.tick(95);
      for (let t = 95; t < 700 && __sim.jobCount() > baseJobs; t += 15) __sim.tick(15);
    } catch (e) { broken.push(`${short}: ${e && e.message}`); continue; }
    if (__sim.errors.length) { broken.push(`${short}: ${__sim.errors[0].split("\n")[0]}`); __sim.errors.length = 0; continue; }
    const peak = __sim.state.counters.maxGetBlockPerTick;
    if (peak > 20000) heavy.push(`${short} ${peak}`);
    const want = EXPECTS[spec.kind];
    // Patlamanin kendi hasari sayilmaz — yoksa "TNT patladi" ile "TNT etki
    // uyguladi" ayni sey olur ve ici bos TNT testi gecer.
    const patlamaDisi = (e) => e.hits.some((h) => h.cause !== "entityExplosion");
    const got = {
      blok: bloklarDegisti(),
      esya: before.items.length > 0,
      varlik: __sim.state.entities.length > seededEnts,
      etki: target.effects.size !== 1 || near.effects.size !== 1 ||
            near.getProperty("st:size") !== 0 ||
            patlamaDisi(target) || patlamaDisi(near) ||
            before.commands.length > 0 || before.items.length > 0,
      hasar: patlamaDisi(target) || target.dead,
    };
    // Virus TNT bilerek hicbir sey yapmaz — ipucu da oyle diyor ("Aslinda
    // hicbir sey olmaz"). Sozlesme tutuyor; istisna burada yazili olsun.
    if (short === "virus_tnt") { /* saka TNT'si: hicbir sey yapmamasi DOGRU */ }
    else if (want && !got[want]) silent.push(`${short} (${spec.kind}: ${want} yok)`);
    else if (!want && before.explosions.length + before.particles.length + before.sounds.length === 0) {
      silent.push(`${short} (${spec.kind}: hicbir iz yok)`);
    }
    if (process.env.STNT_DIAG) {
      console.log(`  ${short.padEnd(24)} zirve ${String(peak).padStart(6)}  patlama ${before.explosions.length}` +
        `  parcacik ${before.particles.length}  ses ${before.sounds.length}  blok ${__sim.state.blocks.size}`);
    }
  }
  ok(broken.length === 0, `${Object.keys(SPEC).length} TNT'nin hepsi hatasiz patliyor`, broken.slice(0, 4).join(" | "));
  ok(heavy.length === 0, "hicbir TNT tick basina 20 000 getBlock'u asmiyor", heavy.slice(0, 4).join(" | "));
  ok(silent.length === 0, "her TNT TURUNE GORE beklenen isi yapiyor", silent.join(", "));
  settle();
  ok(__sim.jobCount() <= baseJobs, "70 patlamadan sonra asili is kalmiyor",
     `once ${baseJobs}, sonra ${__sim.jobCount()}`);
}

// ---------------- 16. Temizleyici TNT ipucunun ikinci yarisini da yapiyor mu
// "Tum efektleri VE BOYUT degisikliklerini temizler" — boyut kismi uzun sure
// yapilmiyordu: kucultulmus cocuk temizleyiciyi patlatip kucuk kaliyordu.
{
  settle();
  const p = fresh();
  const near = newPlayer("Efe", { x: 1, y: 64, z: 10 });
  near.addEffect("poison", 200, { amplifier: 0 });
  near.props.set("st:size", 0);                     // kucultulmus
  detonateTnt("cleanse_tnt", p, { x: 0, y: 64, z: 10 });
  __sim.tick(200);
  ok(!near.effects.has("poison"), "Temizleyici TNT efektleri siliyor");
  eq(near.getProperty("st:size"), 2, "Temizleyici TNT boyutu normale donduruyor");
}

// ------------------------------------------ 15. hicbir gecici is asili kalmiyor
{
  const before = __sim.jobCount();
  settle(); settle();
  const after = __sim.jobCount();
  ok(after <= before, "gecici isler bitiyor, kalici dongu sayisi buyumuyor",
     `once ${before}, sonra ${after}`);
  ok(after < 40, "asili kalan is yok", `${after} is`);
}

// ----------------------------- 17. Kucultme/Buyutme POV kamerasi
// Kucukken dunya BUYUK gorunmeli (goz yere yakin), buyukken KUCUK (goz
// yukarida). v1.40.0'da kamera vardi ama uc seyi yanlis yapiyordu; bu bolum
// ucunu de ayri ayri sinar.
const EYE = 1.62;                                   // taklit: ayaktaki goz
{
  settle();
  const p = fresh();
  const cam = () => p.cameraSets[p.cameraSets.length - 1];
  p.cameraSets.length = 0;
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:kucultme_topu" }, source: p });
  __sim.tick(5);
  eq(p.getProperty("st:size"), 1, "Kucultme Topu bir kademe kuculttu");
  ok(cam() && cam().preset === "minecraft:free", "kuculunce POV kamerasi suruluyor");
  const kucuk = cam().opts;
  ok(kucuk.location.y - p.location.y < EYE,
     "kucukken goz ALCALIYOR (dunya buyuk gorunur)",
     `goz +${(kucuk.location.y - p.location.y).toFixed(2)}`);
  ok(kucuk.easeOptions && kucuk.easeOptions.easeTime > 0,
     "kamera easing ile suruluyor (saniyede 20 kez ziplamiyor)");
  // Kamera oyuncunun KENDI kafasinin icinde kalirsa ekran siyah olur.
  ok(Math.hypot(kucuk.location.x - p.location.x, kucuk.location.z - p.location.z) > 0.1,
     "kamera kafanin disina otelenmis (ekran siyah olmaz)");
  // Comelme: goz inmeli, yoksa cocuk "egilemiyorum" der.
  const ayakta = cam().opts.location.y;
  p.isSneaking = true;
  __sim.tick(2);
  ok(cam().opts.location.y < ayakta, "comelince kamera da aliniyor",
     `ayakta ${ayakta.toFixed(2)}, comelmis ${cam().opts.location.y.toFixed(2)}`);
  p.isSneaking = false;
  __sim.tick(2);
}
{
  settle();
  const p = fresh();
  p.cameraSets.length = 0;
  for (let i = 0; i < 2; i++) {
    __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:buyutme_topu" }, source: p });
    __sim.tick(3);
  }
  eq(p.getProperty("st:size"), 4, "Buyutme Topu iki kademe buyuttu");
  const dev = p.cameraSets[p.cameraSets.length - 1];
  ok(dev.opts.location.y - p.location.y > EYE,
     "devken goz YUKSELIYOR (dunya kucuk gorunur)",
     `goz +${(dev.opts.location.y - p.location.y).toFixed(2)}`);
  // Normale donunce kamera BIRAKILMALI, yoksa oyuncu scripted kamerada kalir.
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:normal_boyut_topu" }, source: p });
  __sim.tick(5);
  eq(p.getProperty("st:size"), 2, "Normal Boyut Topu normale dondurdu");
  eq(p.cameraActive, null, "normal boyutta kamera birakiliyor");
}
// Alcak tavanin altinda BUYUMEK reddedilmeli: kucukken girilen bir bloklik
// bosluktan sonra buyumek oyuncuyu bloklarin icinde birakirdi.
{
  settle();
  const p = fresh();
  for (let dy = 2; dy <= 6; dy++) __sim.setBlock(p.dimension.id, 0, 64 + dy, 0, "minecraft:stone");
  __sim.state.log.actionBars.length = 0;
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:buyutme_topu" }, source: p });
  __sim.tick(5);
  eq(p.getProperty("st:size"), 2, "tavan altinda buyume reddediliyor");
  ok(bars().some((m) => m.includes("büyüyecek yer yok")), "neden reddedildigi soyleniyor",
     bars().join(" | ").slice(0, 100));
  // Ayni yerde KUCULMEK serbest: kucuk kutu her zaman sigar.
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:kucultme_topu" }, source: p });
  __sim.tick(5);
  eq(p.getProperty("st:size"), 1, "tavan altinda kuculmek serbest");
}

// Blok kiligi DUNYA YENIDEN YUKLENINCE de calismali. Kilik st:morph'ta kalici;
// eskiden ayrica bellekte bir Map tutuluyordu ve o bosalinca cocuk blok
// gorunuyor ama ne yerlesebiliyor ne insana donebiliyordu.
{
  settle();
  const BMM = constOf("BLOCK_MORPH_MAP");
  const p = fresh();
  const ev = Object.values(BMM)[0];
  p.triggerEvent(ev);                       // yalnizca ozellik: yeniden yukleme hali
  ok(p.getProperty("st:morph") > 0, "yeniden yukleme sonrasi kilik ozelligi duruyor");
  __sim.state.viewBlock = null;             // gokyuzune bak -> insana don
  __sim.state.log.actionBars.length = 0;
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:blok_kiligi" }, source: p });
  __sim.tick(5);
  eq(p.getProperty("st:morph"), 0, "yeniden yukleme sonrasi da insana donulebiliyor");
}

// Hic boyut degistirmemis oyuncunun kamerasina DOKUNULMAZ.
{
  settle();
  const p = fresh();
  p.cameraSets.length = 0;
  __sim.tick(40);
  eq(p.cameraSets.length, 0, "normal boyuttaki oyuncunun kamerasina dokunulmuyor");
}

// ---------------------- 18. OLUM her zaman cikis yolu: boyut ve kilik sifirlanir
// Bir cocuk minicikken ya da blok kiligindayken olurse ayni halde uyanmamali;
// geri donmenin yolunu (Kalp TNT / Donusum Asasi) her zaman bulamiyor.
{
  settle();
  const p = fresh();
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:kucultme_topu" }, source: p });
  __sim.tick(5);
  p.triggerEvent("st:morph_creeper");
  eq(p.getProperty("st:size"), 1, "olumden once kucuk");
  eq(p.getProperty("st:morph") > 0, true, "olumden once kilikli");
  __sim.fire("after", "playerSpawn", { player: p, initialSpawn: false });
  __sim.tick(5);
  eq(p.getProperty("st:size"), 2, "olunce boyut normale dondu");
  eq(p.getProperty("st:morph"), 0, "olunce kilik insana dondu");
}
// Dunyaya ILK giriste (dunya yeniden yuklenince) kilik BOZULMAMALI.
{
  settle();
  const p = fresh();
  p.triggerEvent("st:morph_creeper");
  const before = p.getProperty("st:morph");
  __sim.fire("after", "playerSpawn", { player: p, initialSpawn: true });
  __sim.tick(5);
  eq(p.getProperty("st:morph"), before, "dunyaya girerken kilik korunuyor");
}

// ------------------- 19. "Tek kullanimlik" diyen Among Us Rapor GERCEKTEN oyle
{
  settle();
  const p = fresh();
  const inv = p.getComponent("minecraft:inventory").container;
  inv.setItem(0, new mc.ItemStack("stnt:among_us_report", 1));
  const hedef = newPlayer("Efe", { x: 2, y: 64, z: 0 });
  __sim.state.viewEntities = [{ entity: hedef }];
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:among_us_report" }, source: p });
  __sim.tick(5);
  ok(hedef.damages.length > 0, "Among Us Rapor hedefi vuruyor");
  ok(!inv.getItem(0), "rapor kullaninca envanterden dusuyor (tek kullanimlik)",
     `kalan: ${JSON.stringify(inv.getItem(0))}`);
  __sim.state.viewEntities = [];
}

// --------------- 20. Buz TNT yalnizca YARICAPTAKI oyuncuyu donduruyor
// Slowness amp 6 hareket hizini sifirlar. Once dunyadaki HERKESE uygulaniyordu:
// 300 blok oteki kardes sebepsiz yere 30 saniye kilitleniyordu.
{
  settle();
  const p = fresh();
  const yakin = newPlayer("Yakin", { x: 3, y: 64, z: 3 });
  const uzak = newPlayer("Uzak", { x: 400, y: 64, z: 400 });
  detonateTnt("buz_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);                       // fitil + is dilimleri icin yeterli sure
  ok(yakin.effects.has("slowness"), "Buz TNT yakindaki oyuncuyu donduruyor");
  ok(!uzak.effects.has("slowness"), "Buz TNT uzaktaki oyuncuya DOKUNMUYOR");
}

// ------------- 21. HER esya ve HER yetenek GORUNUR bir sey yapiyor mu
// Bu turun en sinsi hata sinifi: kod calisir, hata vermez, cocuk hicbir sey
// gormez. Normal creeper'in patlamasi tam boyleydi — patlama olusuyor, ses
// cikiyor, blok kirilmiyor, can geri konuyor, geriye SES'ten baska iz
// kalmiyordu. "Hata firlatmadi" yeterli bir olcut degil; ekranda bir sey
// DEGISMELI. Olcut: parcacik, ses, patlama, dusen esya, komut, eylem cubugu
// yazisi, hasar, savurma, isinlanma ya da blok degisikliginden EN AZ BIRI.
function izler(p, mob) {
  const L = __sim.state.log;
  // Acilan form da GORUNUR bir sonuctur: Rehber gibi tek isi bir ekran acmak
  // olan esyalar parcacik ya da ses uretmez ama oyuncu ekrani gorur.
  return L.particles.length + L.sounds.length + L.explosions.length
       + L.items.length + L.commands.length + L.actionBars.length
       + __ui.shown.length
       + __sim.state.blocks.size + p.damages.length + p.knockbacks.length
       + p.effects.size + (mob ? mob.damages.length + mob.knockbacks.length + mob.effects.size : 0);
}
// Sag tikla DEGIL, baska bir yolla is goren esyalar. Bunlar icin "tiklayinca
// bir sey olmuyor" DOGRU davranis; listeyi acikca yaziyoruz ki yeni bir pasif
// tur eklenince buraya da yazilsin, sessizce muaf olmasin.
const PASIF = new Set(["bleed", "heavy", "worn_wool", "held_fireproof"]);
{
  const sessiz = [];
  for (const [id, a] of Object.entries(ITEM_ACTIONS)) {
    if (PASIF.has(a.type)) continue;
    const p = fresh();
    // Bos hava bir dunyada kazan/patlatan esyalar hicbir iz birakmaz; once
    // etrafa tas doldur ki "hicbir sey olmadi" gercekten bir bulgu olsun.
    for (let x = -3; x <= 3; x++) for (let y = 60; y <= 66; y++) for (let z = -3; z <= 6; z++) {
      __sim.setBlock(p.dimension.id, x, y, z, "minecraft:stone");
    }
    const mob = __sim.addMob("minecraft:cow", { x: 0, y: 64, z: 3 });
    __sim.state.viewEntities = [{ entity: mob }];
    __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: { x: 0, y: 63, z: 4 }, dimension: p.dimension } };
    __ui.reply({ canceled: false, formValues: ["Test", 0] });
    const once = izler(p, mob);
    const bloklar = new Map(__sim.state.blocks);
    const yer = { ...p.location };
    __sim.fire("after", "itemUse", { itemStack: { typeId: `stnt:${id}` }, source: p });
    __sim.fire("after", "itemCompleteUse", { itemStack: { typeId: `stnt:${id}` }, source: p });
    await Promise.resolve(); await Promise.resolve();   // form cevabi asenkron
    __sim.tick(40);
    const isinlandi = p.location.x !== yer.x || p.location.y !== yer.y || p.location.z !== yer.z;
    let blokDegisti = __sim.state.blocks.size !== bloklar.size;
    if (!blokDegisti) {
      for (const [k, v] of __sim.state.blocks) if (bloklar.get(k) !== v) { blokDegisti = true; break; }
    }
    if (izler(p, mob) === once && !isinlandi && !blokDegisti) sessiz.push(id);
  }
  ok(sessiz.length === 0, "her esya GORUNUR bir sey yapiyor", `sessiz kalan: ${sessiz.join(", ")}`);
}
{
  const sessiz = [];
  for (const [n, ab] of Object.entries(MORPH_ABIL)) {
    if (!ab.act) continue;
    const p = fresh();
    const mob = __sim.addMob("minecraft:cow", { x: 0, y: 64, z: 3 });
    __sim.state.viewEntities = [{ entity: mob }];
    __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: { x: 0, y: 63, z: 4 }, dimension: p.dimension } };
    p.props.set("st:morph", Number(n));
    const once = izler(p, mob);
    const yer = { ...p.location };
    p.isSneaking = true;
    __sim.tick(20);
    p.isSneaking = false;
    const isinlandi = p.location.x !== yer.x || p.location.y !== yer.y || p.location.z !== yer.z;
    if (izler(p, mob) === once && !isinlandi) sessiz.push(`${n}:${ab.act}`);
  }
  ok(sessiz.length === 0, "her donusum yetenegi GORUNUR bir sey yapiyor",
     `sessiz kalan: ${sessiz.join(", ")}`);
}

// Kalp Baltasi: ipucu "mob'u tek vurusta oldurur, OYUNCULARA agir hasar"
// diyor. Eskiden oyuncuya betikten +25 hasar biniyordu; taban 20 ile birlikte
// 20 canli kardes de tek vurusta oluyordu, yani ipucunun ayirdigi iki durum
// ayni sonuca cikiyordu.
{
  settle();
  const p = fresh();
  const kardes = newPlayer("Efe", { x: 1, y: 64, z: 0 });
  const mob = __sim.addMob("minecraft:cow", { x: 2, y: 64, z: 0 });
  p.inv[0] = new mc.ItemStack("stnt:heart_axe", 1);
  __sim.fire("after", "entityHurt", { hurtEntity: kardes, damageSource: { damagingEntity: p } });
  __sim.tick(2);
  eq(kardes.damages.length, 0, "Kalp Baltasi oyuncuyu tek vurusta oldurmuyor (betikten ek hasar yok)");
  __sim.fire("after", "entityHurt", { hurtEntity: mob, damageSource: { damagingEntity: p } });
  __sim.tick(2);
  ok(mob.dead, "Kalp Baltasi mob'u tek vurusta olduruyor");
}

// ------------- 22. Ipucunun soz verdigi seyi GERCEKTEN yapan TNT'ler
// Hepsi bir ipucu-kod uyusmazligindan cikti: ipucu bir sey soyluyor, kod
// baskasini yapiyordu ve hicbir denetim bunu gormuyordu.
{
  settle();
  const p = fresh();
  __sim.state.timeOfDay = 18000;                  // GECE
  detonateTnt("z_gunes_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);
  eq(__sim.state.log.timeSets.includes(6000), true,
     "Gunes TNT GECE gunduze ceviriyor", `set edilenler: ${__sim.state.log.timeSets}`);
}
{
  settle();
  const p = fresh();
  __sim.state.timeOfDay = 18000;                  // zaten gece
  detonateTnt("ay_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);
  eq(__sim.state.log.timeSets.length, 0, "Ay TNT gece bir sey yapmiyor (gun basa sarmiyor)");
}
{
  settle();
  const p = fresh();
  detonateTnt("gold_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);
  ok(__sim.state.log.explosions.length >= 6,
     "Altin TNT merkez + bes dalga patlatiyor",
     `${__sim.state.log.explosions.length} patlama`);
}
{
  settle();
  const p = fresh();
  detonateTnt("seker_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);
  ok(p.effects.has("speed") && p.effects.has("jump_boost"),
     "Seker TNT hiz ve ziplama veriyor", [...p.effects.keys()].join(","));
}
{
  settle();
  const p = fresh();
  detonateTnt("magara_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);
  ok(__sim.state.log.explosions.some((e) => e.opts.breaksBlocks),
     "Magara TNT gercekten oyuyor (patlamasi blok kiriyor)");
}
{
  // Kup TNT KUP kazmali: kurenin DISINDA ama kupun icinde kalan kose bosalmali.
  settle();
  const p = fresh();
  const r = SPEC["kup_tnt"].radius;
  const kose = { x: r - 1, y: 64 + r - 1, z: r - 1 };   // kose: r*sqrt(3) >> r
  __sim.setBlock(p.dimension.id, kose.x, kose.y, kose.z, "minecraft:stone");
  detonateTnt("kup_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(600);
  const b = __sim.state.blocks.get(`minecraft:overworld|${kose.x},${kose.y},${kose.z}`);
  eq(b, "minecraft:air", "Kup TNT kupun kosesini de kaziyor (kure degil)");
}
{
  // Lav Kupu TNT yalniz ALTINA kazar ve kazdigi yeri lavla doldurur.
  settle();
  const p = fresh();
  const r = SPEC["lav_kup_tnt"].radius, n = 2 * r + 1, y = 100, dim = "minecraft:overworld";
  const oku = (x, yy, z) => __sim.state.blocks.get(`${dim}|${x},${yy},${z}`);
  __sim.setBlock(dim, 0, y - 3, 0, "minecraft:air");            // kupun icinde bir magara
  __sim.setBlock(dim, 2, y - 5, 2, "minecraft:bedrock");
  __sim.setBlock(dim, 0, y, 3, "minecraft:oak_planks");         // TNT hizasinda bir duvar
  __sim.setBlock(dim, 0, y + 4, 0, "minecraft:oak_planks");     // ustunde bir tavan
  __sim.setBlock(dim, r + 1, y - 1, 0, "minecraft:stone");      // kupun bir disi
  __sim.setBlock(dim, 0, y - n - 1, 0, "minecraft:stone");      // tabanin bir alti
  __sim.state.counters.maxGetBlockPerTick = 0;
  detonateTnt("lav_kup_tnt", p, { x: 0, y, z: 0 });
  __sim.tick(200);
  let lav = 0;
  for (let x = -r; x <= r; x++) for (let yy = y - n; yy < y; yy++) for (let z = -r; z <= r; z++) {
    if (oku(x, yy, z) === "minecraft:lava") lav++;
  }
  eq(lav, n * n * n - 1, "Lav Kupu altindaki kupun tamamini lavla dolduruyor (bedrock haric)");
  eq(oku(0, y - 3, 0), "minecraft:lava", "Lav Kupu kupun icindeki boslugu da lavla dolduruyor");
  eq(oku(2, y - 5, 2), "minecraft:bedrock", "Lav Kupu bedrock'u birakiyor");
  ok(oku(0, y, 3) === "minecraft:oak_planks" && oku(0, y + 4, 0) === "minecraft:oak_planks",
     "Lav Kupu TNT hizasina ve ustune hic dokunmuyor", `${oku(0, y, 3)} / ${oku(0, y + 4, 0)}`);
  ok(oku(r + 1, y - 1, 0) === "minecraft:stone" && oku(0, y - n - 1, 0) === "minecraft:stone",
     "Lav Kupu kupun disina tasmiyor");
  // Ilk tick'te dilime zincir taramasi da eklenir; iki dilim (2*n*n) asilmamali.
  ok(__sim.state.counters.maxGetBlockPerTick < 2 * n * n, "Lav Kupu tick'e bolunerek doluyor",
     `zirve ${__sim.state.counters.maxGetBlockPerTick}`);
}
{
  // Buz Kupu TNT yalniz ALTINA kazar ve kazdigi yeri kar tozuyla doldurur.
  settle();
  const p = fresh();
  const r = SPEC["buz_kup_tnt"].radius, n = 2 * r + 1, y = 100, dim = "minecraft:overworld";
  const oku = (x, yy, z) => __sim.state.blocks.get(`${dim}|${x},${yy},${z}`);
  __sim.setBlock(dim, 0, y - 3, 0, "minecraft:air");            // kupun icinde bir magara
  __sim.setBlock(dim, 2, y - 5, 2, "minecraft:bedrock");
  __sim.setBlock(dim, 0, y, 3, "minecraft:oak_planks");         // TNT hizasinda bir duvar
  __sim.setBlock(dim, 0, y + 4, 0, "minecraft:oak_planks");     // ustunde bir tavan
  __sim.setBlock(dim, r + 1, y - 1, 0, "minecraft:stone");      // kupun bir disi
  __sim.setBlock(dim, 0, y - n - 1, 0, "minecraft:stone");      // tabanin bir alti
  __sim.state.counters.maxGetBlockPerTick = 0;
  detonateTnt("buz_kup_tnt", p, { x: 0, y, z: 0 });
  __sim.tick(200);
  let kar = 0;
  for (let x = -r; x <= r; x++) for (let yy = y - n; yy < y; yy++) for (let z = -r; z <= r; z++) {
    if (oku(x, yy, z) === "minecraft:powder_snow") kar++;
  }
  eq(kar, n * n * n - 1, "Buz Kupu altindaki kupun tamamini kar tozuyla dolduruyor (bedrock haric)");
  eq(oku(0, y - 3, 0), "minecraft:powder_snow", "Buz Kupu kupun icindeki boslugu da kar tozuyla dolduruyor");
  eq(oku(2, y - 5, 2), "minecraft:bedrock", "Buz Kupu bedrock'u birakiyor");
  ok(oku(0, y, 3) === "minecraft:oak_planks" && oku(0, y + 4, 0) === "minecraft:oak_planks",
     "Buz Kupu TNT hizasina ve ustune hic dokunmuyor", `${oku(0, y, 3)} / ${oku(0, y + 4, 0)}`);
  ok(oku(r + 1, y - 1, 0) === "minecraft:stone" && oku(0, y - n - 1, 0) === "minecraft:stone",
     "Buz Kupu kupun disina tasmiyor");
  ok(__sim.state.counters.maxGetBlockPerTick < 2 * n * n, "Buz Kupu tick'e bolunerek doluyor",
     `zirve ${__sim.state.counters.maxGetBlockPerTick}`);
}

// ---- 23. ipucu sozlesmesinin DAVRANIS tarafi (2026-08-26 denetimi)
{
  // Su TNT "ateşleri söndürür" diyor. onlyAir yuzunden ates blogu hic
  // ellenmiyordu: cocuk atesin ustune atiyor, ates duruyordu.
  settle();
  const p = fresh();
  __sim.setBlock(p.dimension.id, 3, 65, 0, "minecraft:fire");
  detonateTnt("water_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(300);
  const b = __sim.state.blocks.get("minecraft:overworld|3,65,0");
  ok(b !== "minecraft:fire", "Su TNT ates blogunu gercekten sonduruyor", String(b));
}
{
  // Gulen Yuz TNT "çıngırak sesiyle" diyor — o sesin calindigini kanitla.
  settle();
  const p = fresh();
  detonateTnt("gulen_yuz_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);
  ok(__sim.state.log.sounds.includes("note.bell"),
     "Gulen Yuz TNT cingirak sesini caliyor");
}
{
  // Hava olayi TUM DUNYAYI etkiler. Firtina 20 dakika suruyordu: haritanin
  // obur ucundeki kardesin basina da yildirim iniyordu.
  settle();
  const p = fresh();
  detonateTnt("simsek_yagmur_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);
  const w = __sim.state.log.weather;
  ok(w.length > 0, "Simsek Yagmuru TNT havayi degistiriyor");
  ok(w.every((x) => x.ticks <= 2400),
     "Hicbir TNT 2 dakikadan uzun hava birakmiyor", JSON.stringify(w));
}

// ---- 24. calisma zamani hata sinirlamasi
// Bedrock'ta runInterval geri cagirmasindan kacan bir istisna o donguyu
// KALICI durdurur: ozellik sessizce olur, cocuk ne hata gorur ne ipucu.
{
  // Craft Axe: DUZ bir secim. Kup secimde bir x-dilimi 400 konum, butce 700,
  // o yuzden hata gorunmuyordu. Duvarda tek x-dilimi butun secim demek.
  settle();
  const p = fresh();
  for (let y = 64; y < 114; y++) for (let z = 0; z < 200; z++) {
    __sim.setBlock(p.dimension.id, 0, y, z, "minecraft:stone");
  }
  const tikla = (loc) => {
    __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: loc, dimension: p.dimension } };
    __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:craft_axe" }, source: p });
    __sim.tick(1);
  };
  tikla({ x: 0, y: 64, z: 0 });
  __sim.state.counters.maxGetBlockPerTick = 0;
  tikla({ x: 0, y: 113, z: 199 });              // 1 x 50 x 200 = 10 000 konum
  __sim.tick(400);
  ok(__sim.state.counters.maxGetBlockPerTick < 1500,
     "Craft Axe DUZ secimde de tick'e bolunuyor",
     `zirve ${__sim.state.counters.maxGetBlockPerTick}`);
}
{
  // Ejderha Nefesi: bulut yasarken cocuk oyundan cikarsa yakalanan `player`
  // gecersizlesir ve uzerindeki her okuma patlar. Bulut her atisinda 12 kez
  // istisna atiyordu.
  //
  // OLCULDU, VARSAYILMADI: bu istisna donguyu KALICI durdurmuyor. Bitis
  // kosulu `t >= total`, esitlik degil; atisin oldugu tick'te govde yarida
  // kesilse de bir sonraki atis-disi tick bitisi calistiriyor ve sayac
  // duzeliyor. Yani "esya alti kullanimdan sonra kilitlenir" DOGRU DEGIL.
  // Yine de dongu govdesi istisna atmamali: sinanan sey bu.
  settle();
  const a = ITEM_ACTIONS.ejderha_nefesi;
  __sim.reset(); __ui.reset();
  const p = newPlayer("Zeynep", { x: 0, y: 64, z: 0 });
  // Bulutun icinde bir canli OLMALI: kimlik okuyan dal ancak boyle kosar.
  __sim.state.viewBlock = { block: { typeId: "minecraft:stone", location: { x: 0, y: 64, z: 5 }, dimension: p.dimension } };
  const inek = __sim.addMob("minecraft:cow", { x: 0.5, y: 65.2, z: 5.5 });
  inek.maxHealth = 1e9; inek.health = 1e9;
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:ejderha_nefesi" }, source: p });
  __sim.tick(10);
  __sim.gecersizKil(p);                        // cocuk oyundan cikti
  __sim.errors.length = 0;
  __sim.tick(a.seconds * 20 + 60);
  ok(__sim.errors.length === 0,
     "Ejderha Nefesi bulutu, sahibi oyundan cikinca istisna atmiyor",
     `${__sim.errors.length} istisna: ${(__sim.errors[0] || "").split("\n")[0]}`);
}
{
  // Mega Agac: agac buyurken cikan cocugun kimligi treeBusy'de kaliyordu.
  // Bedrock kimligi relog'da ayni kaldigi icin esya bir daha calismiyordu.
  settle();
  const p = fresh();
  __sim.state.viewBlock = { block: { typeId: "minecraft:grass", location: { x: 0, y: 63, z: 0 }, dimension: p.dimension } };
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:mega_gubre" }, source: p });
  __sim.tick(5);
  __sim.gecersizKil(p);
  __sim.tick(600);
  __sim.geriGetir(p);                          // ayni kimlikle geri girdi
  __sim.state.log.actionBars.length = 0;
  __sim.state.viewBlock = { block: { typeId: "minecraft:grass", location: { x: 0, y: 63, z: 0 }, dimension: p.dimension } };
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:mega_gubre" }, source: p });
  __sim.tick(20);
  ok(!bars().some((m) => m.includes("zaten büyüyor")),
     "Mega Agac cikan oyuncudan sonra kilitlenmiyor", bars().join(" | ").slice(0, 100));
}

// ---- 25. gecici bloklar dunya yeniden yuklenince de temizleniyor mu
{
  // Cocuk Su TNT'yi atip 10 saniye dolmadan oyundan cikiyor. Geri alma bir
  // runTimeout idi, yani yalnizca bellekte: su SONSUZA KADAR kaliyordu.
  settle();
  const p = fresh();
  mc.world.setDynamicProperty("stnt:temp", "[]");
  detonateTnt("water_tnt", p, { x: 0, y: 70, z: 0 });
  __sim.tick(150);                             // fitil bitti, su kondu, 10 sn dolmadi
  const suVar = [...__sim.state.blocks.values()].filter((v) => v === "minecraft:water").length;
  ok(suVar > 0, "Su TNT once suyu koyuyor", `${suVar} blok`);

  // Surenin DUNYA saatiyle yazildigini dogrudan olc. Eskiden bu, "150 tick
  // sonra su hala duruyor mu" uzerinden dolayli olcuuluyordu; o olcum supurge
  // araligina ve o ana kadar birikmis tick sayisina bagliydi, yani bambaska
  // bir sey eklemek (bir esya) onu sessizce ise yaramaz hale getiriyordu.
  // Kayittaki sure dunya saatinin ILERISINDE olmali; tick sayaci ile
  // yazilsaydi dunya saatinin cok GERISINDE kalirdi.
  {
    const kayit = JSON.parse(mc.world.getDynamicProperty("stnt:temp") || "[]");
    const su = kayit.find((q) => q.b === "minecraft:water");
    ok(!!su, "gecici su kaydi yazildi", JSON.stringify(kayit).slice(0, 80));
    ok(su && su.t > mc.world.getAbsoluteTime(),
       "gecici blok suresi DUNYA saatine gore yaziliyor",
       su ? `t=${su.t} dunya saati=${mc.world.getAbsoluteTime()}` : "kayit yok");
  }
  __sim.sertReload();                          // bekleyen runTimeout'lar kayboldu
  __sim.tick(400);
  const kalan = [...__sim.state.blocks.values()].filter((v) => v === "minecraft:water").length;
  eq(kalan, 0, "yeniden yuklemeden sonra su geri aliniyor");
}

// ---- 26. Ender Cakmagi: bakilan blogun ustune ates, kayit, cakmak yipranir
{
  const p = fresh();
  const { ItemStack } = mc;
  p.inv[0] = new ItemStack("stnt:ender_cakmagi", 1);
  __sim.state.viewBlock = { block: p.dimension.getBlock({ x: 3, y: 63, z: 3 }) };
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:ender_cakmagi" }, source: p });
  __sim.tick(2);
  eq(p.dimension.getBlock({ x: 3, y: 64, z: 3 }).typeId, "stnt:ender_atesi", "Ender Cakmagi bakilan blogun USTUNE ates koyuyor");
  const kayit = JSON.parse(mc.world.getDynamicProperty("stnt:enderfires") || "[]");
  ok(kayit.some((q) => q.x === 3 && q.y === 64 && q.z === 3), "ender atesi kalici kayda giriyor", JSON.stringify(kayit));
  eq(p.inv[0].damage, 1, "cakmak bir kullanimda 1 yipraniyor");
  // ustu dolu bloga bakinca ates KONMAZ, cocuk nedenini gorur
  __sim.setBlock(p.dimension.id, 6, 64, 6, "minecraft:stone");
  __sim.state.viewBlock = { block: p.dimension.getBlock({ x: 6, y: 63, z: 6 }) };
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:ender_cakmagi" }, source: p });
  __sim.tick(2);
  eq(p.dimension.getBlock({ x: 6, y: 64, z: 6 }).typeId, "minecraft:stone", "ustu dolu bloga ates konmuyor");
  ok(bars().some((m) => m.includes("boş")), "ustu doluysa eylem cubugu nedenini yaziyor");
  eq(p.inv[0].damage, 1, "bosa giden kullanim cakmagi yipratmiyor");
  // kirilinca kayittan duser
  __sim.fire("after", "playerBreakBlock", { brokenBlockPermutation: { type: { id: "stnt:ender_atesi" } },
    block: { location: { x: 3, y: 64, z: 3 } }, dimension: p.dimension, player: p });
  const sonra = JSON.parse(mc.world.getDynamicProperty("stnt:enderfires") || "[]");
  ok(!sonra.some((q) => q.x === 3 && q.y === 64 && q.z === 3), "kirilan ender atesi kayittan dusuyor");
}

// ---- 27. Ender Atesi: iki ates arasinda isinlanma, Nether secenegi, geri sicramama
{
  const { ItemStack } = mc;
  const yak = (p, x, z) => {
    __sim.state.viewBlock = { block: p.dimension.getBlock({ x, y: 63, z }) };
    __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:ender_cakmagi" }, source: p });
    __sim.tick(2);
  };
  // (a) Math.random=0 -> sira hep "ender" once: senkron isinlanma
  const rnd = Math.random;
  Math.random = () => 0;
  let p = fresh();
  p.inv[0] = new ItemStack("stnt:ender_cakmagi", 1);
  yak(p, 5, 5); yak(p, 40, 40);
  p.location = { x: 5.5, y: 64, z: 5.5 };
  __sim.tick(12);
  ok(Math.floor(p.location.x) === 40 && Math.floor(p.location.z) === 40, "atesin icine giren oyuncu OBUR ender atesine isinlaniyor",
     JSON.stringify(p.location));
  __sim.tick(60);
  ok(Math.floor(p.location.x) === 40, "varista geri sicramiyor (uzerinden cekilene kadar)", JSON.stringify(p.location));
  p.location = { x: 40.5, y: 66, z: 40.5 };   // atesten cik
  __sim.tick(12);
  p.location = { x: 40.5, y: 64, z: 40.5 };   // tekrar gir
  __sim.tick(12);
  ok(Math.floor(p.location.x) === 5, "cikip tekrar girince yeniden isinlaniyor", JSON.stringify(p.location));
  // (b) Math.random=0.99 -> sira: ruh atesi, turuncu ates, ender. Nether bos:
  //     tickingarea acilir, tarama biter, siradakine duser, sonunda ender'e isinlanir.
  Math.random = () => 0.99;
  p = fresh();
  p.inv[0] = new ItemStack("stnt:ender_cakmagi", 1);
  yak(p, 5, 5); yak(p, 40, 40);
  __sim.state.log.commands.length = 0;
  p.location = { x: 5.5, y: 64, z: 5.5 };
  __sim.tick(120);
  const cmds = __sim.state.log.commands.map((c) => c.c);
  ok(cmds.some((c) => c.includes("tickingarea add") && c.includes("in nether")), "Nether secenegi icin gecici tickingarea aciliyor", cmds.join(" | ").slice(0, 120));
  ok(cmds.some((c) => c.includes("tickingarea remove")), "tarama bitince tickingarea kaldiriliyor");
  ok(Math.floor(p.location.x) === 40, "Nether'da ates yoksa siradaki secenek (ender atesi) kullaniliyor", JSON.stringify(p.location));
  ok(__sim.state.counters.maxGetBlockPerTick < 3000, "Nether taramasi tick basina butceli", String(__sim.state.counters.maxGetBlockPerTick));
  // (c) Nether'da ruh atesi VARSA oraya gidiyor (overworld 40 -> nether 5)
  p = fresh();
  p.inv[0] = new ItemStack("stnt:ender_cakmagi", 1);
  __sim.setBlock("minecraft:nether", 7, 60, 7, "minecraft:soul_fire");
  yak(p, 40, 40); yak(p, 80, 80);
  p.location = { x: 40.5, y: 64, z: 40.5 };
  __sim.tick(120);
  ok(p.dimension.id === "minecraft:nether" && Math.floor(p.location.x) === 7, "ruh atesi secilince Nether'daki ruh atesine gidiyor",
     `${p.dimension.id} ${JSON.stringify(p.location)}`);
  // (d) hic hedef yok: yerinde kalir ve bunu gorur
  Math.random = () => 0;
  p = fresh();
  p.inv[0] = new ItemStack("stnt:ender_cakmagi", 1);
  yak(p, 5, 5);
  p.location = { x: 5.5, y: 64, z: 5.5 };
  __sim.tick(150);                                  // iki Nether secenegi de denenip elensin
  ok(Math.floor(p.location.x) === 5 && p.dimension.id === "minecraft:overworld", "tek ates: yerinde kaliyor", `${p.dimension.id} ${JSON.stringify(p.location)}`);
  ok(bars().some((m) => m.includes("Gidecek")), "hedef yoksa eylem cubugu soyluyor", bars().join(" | ").slice(0, 80));
  Math.random = rnd;
  ok(__sim.errors.length === 0, "ates dongusu tick'te hata uretmiyor", __sim.errors[0]);
}

// ---- 28. Altin Flint: blok altina doner, ates ustune; bedrock donmez; ates yakar
{
  const p = fresh();
  const { ItemStack } = mc;
  p.inv[0] = new ItemStack("stnt:altin_flint", 1);
  __sim.setBlock(p.dimension.id, 2, 63, 2, "minecraft:dirt");
  __sim.state.viewBlock = { block: p.dimension.getBlock({ x: 2, y: 63, z: 2 }) };
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:altin_flint" }, source: p });
  __sim.tick(2);
  eq(p.dimension.getBlock({ x: 2, y: 63, z: 2 }).typeId, "minecraft:gold_block", "bakilan blok ALTIN oluyor");
  eq(p.dimension.getBlock({ x: 2, y: 64, z: 2 }).typeId, "stnt:altin_atesi", "ustune altin ates konuyor");
  eq(p.inv[0].damage, 1, "altin flint 1 yipraniyor");
  __sim.setBlock(p.dimension.id, 9, 63, 9, "minecraft:bedrock");
  __sim.state.viewBlock = { block: p.dimension.getBlock({ x: 9, y: 63, z: 9 }) };
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:altin_flint" }, source: p });
  __sim.tick(2);
  eq(p.dimension.getBlock({ x: 9, y: 63, z: 9 }).typeId, "minecraft:bedrock", "bedrock altina DONMUYOR (dunya tabani delinmez)");
  eq(p.dimension.getBlock({ x: 9, y: 64, z: 9 }).typeId, "stnt:altin_atesi", "ama ates yine de yaniyor");
  // ates sonmuyor: 2000 tick sonra hala orada
  __sim.tick(2000);
  eq(p.dimension.getBlock({ x: 2, y: 64, z: 2 }).typeId, "stnt:altin_atesi", "altin ates 100 sn sonra hala yaniyor (sonmez)");
  // icine giren yanar
  p.location = { x: 2.5, y: 64, z: 2.5 };
  const once = p.damages.length;
  __sim.tick(40);
  ok(p.damages.length > once, "altin atesin icindeki oyuncu hasar aliyor", `${p.damages.length - once} vurus`);
  ok((p.fires || 0) > 0, "oyuncu alev aliyor");
  p.addEffect("fire_resistance", 600, {});
  const n2 = p.damages.length;
  __sim.tick(40);
  eq(p.damages.length, n2, "ates direnci olan yanmiyor");
}

// ---- 29. Tukenmezlik Orsu: isaret, dolum, onarim, totem geri gelir, kopya yok
{
  const p = fresh();
  const { ItemStack } = mc;
  const anvil = { typeId: "stnt:tukenmezlik_orsu", location: { x: 1, y: 64, z: 1 }, dimension: p.dimension };
  const dokun = () => { const ev = { block: anvil, player: p, cancel: false }; __sim.fire("before", "playerInteractWithBlock", ev); __sim.tick(2); return ev; };
  // eli bos
  let ev = dokun();
  ok(ev.cancel === true, "orse dokunma vanilla etkilesimi bastiriyor");
  ok(bars().some((m) => m.includes("Elinde")), "eli bosken ne yapacagini soyluyor");
  // 5 ok
  p.inv[0] = new ItemStack("minecraft:arrow", 5);
  dokun();
  ok(p.inv[0].lore.some((l) => l.includes("Tükenmez")), "esyaya gorunur Tukenmez isareti konuyor", JSON.stringify(p.inv[0].lore));
  __sim.tick(12);
  eq(p.inv[0].amount, 64, "isaretli yigin DOLUYOR");
  p.inv[0].amount = 10;                              // ok atildi
  __sim.tick(12);
  eq(p.inv[0].amount, 64, "harcanan oklar geri geliyor");
  // isaretsiz yigin dokunulmaz
  p.inv[1] = new ItemStack("minecraft:arrow", 3);
  __sim.tick(12);
  eq(p.inv[1].amount, 3, "isaretsiz yigina dokunulmuyor");
  // yipranan alet onariliyor
  p.selectedSlotIndex = 2;
  p.inv[2] = new ItemStack("minecraft:diamond_pickaxe", 1);
  dokun();
  p.inv[2].damage = 900;
  __sim.tick(12);
  eq(p.inv[2].damage, 0, "isaretli alet yipranmiyor (onariliyor)");
  // totem tukenince ayni yuvaya geri geliyor
  p.selectedSlotIndex = 3;
  p.inv[3] = new ItemStack("minecraft:totem_of_undying", 1);
  dokun();
  __sim.tick(12);
  p.inv[3] = undefined;                              // totem kullanildi
  __sim.tick(12);
  ok(p.inv[3] && p.inv[3].typeId === "minecraft:totem_of_undying" && p.inv[3].lore.length > 0, "tukenen isaretli totem ayni yuvaya geri geliyor");
  // yuva degistirince KOPYA olusmuyor
  p.inv[7] = p.inv[3]; p.inv[3] = undefined;
  __sim.tick(12);
  ok(!p.inv[3], "tasinan totem eski yuvasina KOPYALANMIYOR");
  eq(p.inv.filter((it) => it && it.typeId === "minecraft:totem_of_undying").length, 1, "envanterde tek totem var");
  // ikinci dokunus ikinci isaret eklemiyor
  p.selectedSlotIndex = 0;
  dokun();
  eq(p.inv[0].lore.filter((l) => l.includes("Tükenmez")).length, 1, "isaret bir kez konuyor");
  ok(__sim.errors.length === 0, "tukenmezlik dongusu tick'te hata uretmiyor", __sim.errors[0]);
}

// ---- 30. Patlayici Kum: kazilinca TNT gucunde patlar, blok kirar; gercek kum patlamaz
{
  settle();
  const p = fresh();
  const kaz = (id, x, z) => {
    __sim.fire("after", "playerBreakBlock", {
      player: p, dimension: p.dimension,
      block: { typeId: "minecraft:air", location: { x, y: 63, z }, dimension: p.dimension },
      brokenBlockPermutation: { type: { id } },
    });
    __sim.tick(2);
  };
  kaz("stnt:patlayici_kum", 4, 4);
  const exp = __sim.state.log.explosions;
  eq(exp.length, 1, "Patlayici Kum kazilinca bir kez patliyor");
  const e = exp[0] || { loc: {}, opts: {} };
  eq(e.power, 4, "Patlayici Kum TNT gucunde (4) patliyor");
  ok(e.opts.breaksBlocks === true, "Patlayici Kum blok yikiyor", JSON.stringify(e.opts));
  ok(e.opts.causesFire === false, "Patlayici Kum ates yakmiyor", JSON.stringify(e.opts));
  ok(e.loc.x === 4.5 && e.loc.y === 63.5 && e.loc.z === 4.5, "patlama kazilan blogun ortasinda", JSON.stringify(e.loc));
  kaz("minecraft:sand", 6, 6);
  eq(exp.length, 1, "gercek kum kazilinca patlamiyor");
  ok(__sim.errors.length === 0, "Patlayici Kum tick'te hata uretmiyor", __sim.errors[0]);
}

// ---- 31. Patlayici Kum zinciri: kum -> kum dalga dalga, kum -> Super TNT fitili, tur tavani
{
  settle();
  const p = fresh();
  const D = "minecraft:overworld";
  const KUM_PER_TICK = Number(js.match(/const KUM_PER_TICK = (\d+);/)[1]);
  const blok = (x, z) => p.dimension.getBlock({ x, y: 63, z }).typeId;
  const kaz = (x, z) => {                          // blok cogu zaman kaziyla gitmis olur
    __sim.setBlock(D, x, 63, z, "minecraft:air");
    __sim.fire("after", "playerBreakBlock", {
      player: p, dimension: p.dimension,
      block: { typeId: "minecraft:air", location: { x, y: 63, z }, dimension: p.dimension },
      brokenBlockPermutation: { type: { id: "stnt:patlayici_kum" } },
    });
  };
  const exp = __sim.state.log.explosions;
  // (a) 10 -> 13 -> 16: ilk patlama 13'e ulasir (3 blok), 16'ya ulasmaz (6 blok)
  __sim.setBlock(D, 13, 63, 10, "stnt:patlayici_kum");
  __sim.setBlock(D, 16, 63, 10, "stnt:patlayici_kum");
  kaz(10, 10);
  eq(exp.length, 1, "kazilan kum hemen patliyor");
  __sim.tick(2);
  eq(exp.length, 2, "vurulan kum bir sonraki turda patliyor");
  eq(blok(13, 10), "minecraft:air", "sirasi gelen kum yerinden kalkiyor");
  eq(blok(16, 10), "stnt:patlayici_kum", "uzaktaki kum henuz duruyor (dalga ona yeni ulasti)");
  __sim.tick(2);
  eq(exp.length, 3, "zincir dalga dalga ilerliyor: 10 -> 13 -> 16");
  eq(blok(16, 10), "minecraft:air", "ucuncu kum da gitti");
  __sim.tick(10);
  eq(exp.length, 3, "zincir bitince yeniden patlama yok");
  // (b) kumun patlamasi yanindaki Elmas TNT'yi silmez, ATESLER (fitil)
  __sim.setBlock(D, 30, 63, 30, "stnt:diamond_tnt");
  kaz(28, 30);
  __sim.tick(2);
  eq(blok(30, 30), "minecraft:air", "vurulan Elmas TNT bloktan kalkiyor (fitil yandi)");
  ok(__sim.state.entities.some((e) => e.typeId === "stnt:diamond_tnt_primed" && !e.dead),
     "vurulan Elmas TNT fitili yanan varliga donusuyor");
  // (c) tavan: 19 kum ayni yaricapta -> ilk turda en cok KUM_PER_TICK, sonunda hepsi
  let n = 0;
  for (let x = 50; x <= 54; x++) for (let z = 50; z <= 53; z++) {
    if (x === 52 && z === 52) continue;
    __sim.setBlock(D, x, 63, z, "stnt:patlayici_kum"); n++;
  }
  const before = exp.length;
  kaz(52, 52);
  __sim.tick(2);
  eq(exp.length - before, 1 + KUM_PER_TICK, `tur basina en cok ${KUM_PER_TICK} kum patliyor (tablet)`);
  __sim.tick(2 * Math.ceil(n / KUM_PER_TICK) + 2);
  eq(exp.length - before, 1 + n, "kum tarlasinin tamami sonunda patliyor");
  let kalan = 0;
  for (let x = 50; x <= 54; x++) for (let z = 50; z <= 53; z++) if (blok(x, z) === "stnt:patlayici_kum") kalan++;
  eq(kalan, 0, "tarlada kum kalmiyor");
  ok(__sim.errors.length === 0, "kum zinciri tick'te hata uretmiyor", __sim.errors[0]);
}

// ---- 26. Yenilikler ekrani: bir kez acilir, bir daha acilmaz
{
  const p = fresh();
  __sim.fire("after", "playerSpawn", { player: p, initialSpawn: true });
  __sim.tick(80);                                   // ekran 60 tick gecikmeli
  const yeni = __ui.shown.filter((f) => f.parts.some(
    (q) => q[0] === "title" && String(q[1]).includes("Super TNT v")));
  ok(yeni.length === 1, "yenilikler ekrani ilk giriste aciliyor",
     `acilan form: ${__ui.shown.length}`);
  const govde = yeni.length
    ? (yeni[0].parts.find((q) => q[0] === "body") || [])[1] || "" : "";
  // Bu surumun notlari main.js'ten okunur. Eskiden 1.52.0'in bir kelimesi
  // ("işareti") elle yaziliydi: ekran son uc surumu gosterdigi icin iki
  // surum sonra o not ekrandan dusup test yeni surumde kirildi.
  const surum = js.match(/const VER = "([^"]+)"/)[1];
  const notlar = constOf("CHANGES")[surum] || [];
  ok(notlar.length > 0 && notlar.every((n) => govde.includes(n)),
     "ekran bu surumun notlarini gosteriyor", `${surum}: ${govde.slice(0, 80)}`);
  ok(govde.includes("Ömer"), "yapimcilar satiri var");

  // Ekran kapatildi -> gorulen surum yazilmis olmali; ikinci giriste acilmaz.
  // Form cevabi bir Promise; tick senkron oldugu icin mikrogorev kuyrugunu
  // elle bosaltmadan setDynamicProperty henuz calismamis olur.
  await Promise.resolve(); await Promise.resolve();
  const sayi = __ui.shown.length;
  __sim.fire("after", "playerSpawn", { player: p, initialSpawn: true });
  __sim.tick(80);
  ok(__ui.shown.length === sayi, "ikinci giriste ekran acilmiyor",
     `${__ui.shown.length - sayi} form daha acildi`);
}

// ---- 27. Olup dirilmek yenilik ekranini acmaz
{
  const p = fresh();
  __sim.fire("after", "playerSpawn", { player: p, initialSpawn: false });
  __sim.tick(80);
  ok(__ui.shown.length === 0, "olup dirilince yenilik ekrani acilmiyor");
}

// ---- 28. Eski surumu goren oyuncu yeni notlari goruyor
{
  const p = fresh();
  p.setDynamicProperty("stnt:gorulen_surum", "1.0.0");
  __sim.fire("after", "playerSpawn", { player: p, initialSpawn: true });
  __sim.tick(80);
  ok(__ui.shown.length === 1, "eski surumden gelen oyuncuya ekran aciliyor");
}

// ---- 29. Rehber: kategori -> sayfali liste -> ayrinti, sonra geri
{
  const p = fresh();
  // 1. ekran: kategoriler. "TNT'ler"i sec (0).
  __ui.reply({ selection: 0 });
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:rehber" }, source: p });
  __sim.tick(3);
  await Promise.resolve(); await Promise.resolve();
  __sim.tick(3);

  const ekranlar = __ui.shown;
  ok(ekranlar.length >= 2, "rehber once kategorileri, sonra listeyi aciyor",
     `acilan form: ${ekranlar.length}`);
  const kat = ekranlar[0].parts.filter((q) => q[0] === "button").map((q) => q[1]);
  eq(kat.length, 3, "rehberde uc kategori var");
  // Sayi SPEC'ten okunur: elle yazili "70" her yeni TNT'de testi kiriyordu.
  ok(kat[0].startsWith(`TNT'ler (${Object.keys(SPEC).length})`), "TNT kategorisi sayisini yaziyor", kat[0]);

  const liste = ekranlar[1].parts.filter((q) => q[0] === "button").map((q) => q[1]);
  // 24 kayit + "sonraki sayfa" + "rehbere don" (ilk sayfada "onceki" yok)
  eq(liste.length, 26, "ilk sayfada 24 kayit + ileri + geri dugmesi var");
  ok(liste.some((b) => b.includes("Sonraki sayfa")), "sonraki sayfa dugmesi var");
  ok(!liste.some((b) => b.includes("Önceki sayfa")), "ilk sayfada onceki yok");
  const govde = (ekranlar[1].parts.find((q) => q[0] === "body") || [])[1] || "";
  ok(govde.includes("Sayfa 1 / 3"), "sayfa sayaci dogru", govde);
  ok(__sim.errors.length === 0, "rehber hata uretmiyor", __sim.errors[0]);
}

// ---- 30. Rehber ayrinti ekrani tarifi de gosteriyor
{
  const p = fresh();
  __ui.reply({ selection: 0 });   // kategori: TNT'ler
  __ui.reply({ selection: 0 });   // listedeki ilk kayit
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:rehber" }, source: p });
  __sim.tick(3);
  await Promise.resolve(); await Promise.resolve();
  __sim.tick(3);
  await Promise.resolve(); await Promise.resolve();
  __sim.tick(3);

  const ayrinti = __ui.shown[2];
  ok(!!ayrinti, "ayrinti ekrani aciliyor", `acilan form: ${__ui.shown.length}`);
  if (ayrinti) {
    const govde = (ayrinti.parts.find((q) => q[0] === "body") || [])[1] || "";
    ok(govde.includes("Yapılışı:"),
       "ayrintida yapilis cumlesi var — cocuk nasil yapildigini burada okuyor", govde.slice(0, 60));
  }
}

// ---- 31. Her TNT, esya ve blok rehberde bir kez geciyor
{
  const hepsi = GUIDE.flatMap((g) => g.ids);
  eq(new Set(hepsi).size, hepsi.length, "rehberde ayni kayit iki kez yok");
  const eksik = hepsi.filter((id) => !NAMES[id] || !TIPS[id]);
  eq(eksik.length, 0, "rehberdeki her kaydin adi ve aciklamasi var", eksik.slice(0, 3).join(","));
}

// ======================================= 2026-11-29 inceleme turu (1.57.0)
const OW = "minecraft:overworld";
const bl = (x, y, z, d = OW) => __sim.dim(d).getBlock({ x, y, z })?.typeId;
const say = (id) => [...__sim.state.blocks.values()].filter((v) => v === id).length;

// ---- 32. Su TNT yalnizca KENDI koydugu suyu geri alir
{
  settle();
  const p = fresh();
  mc.world.setDynamicProperty("stnt:temp", "[]");
  const havuz = [[2, 63, 0], [3, 63, 0], [4, 63, 0], [5, 63, 0], [0, 70, 3]];
  for (const [x, y, z] of havuz) __sim.setBlock(OW, x, y, z, "minecraft:water");
  detonateTnt("water_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(150);
  ok(say("minecraft:water") > havuz.length, "Su TNT su koyuyor", `${say("minecraft:water")}`);
  __sim.tick(400);
  const duran = havuz.filter(([x, y, z]) => bl(x, y, z) === "minecraft:water").length;
  eq(duran, havuz.length, "Su TNT onceden var olan suyu silmiyor");
  eq(say("minecraft:water"), havuz.length, "Su TNT kendi suyunu geri aliyor");
}

// ---- 33. parcalar yuklu degilken sure dolarsa gecici blok sonsuza kalmaz
for (const [ad, kapali] of [["hepsi", () => true], ["yarisi", (d, l) => l.x > 0]]) {
  settle();
  const p = fresh();
  mc.world.setDynamicProperty("stnt:temp", "[]");
  __sim.tick(200);
  detonateTnt("olumcul_su_tnt", p, { x: 0, y: 90, z: 0 });
  __sim.tick(200);
  ok(say("minecraft:water") > 1000, `parca (${ad}): su kondu`, `${say("minecraft:water")}`);
  __sim.state.unloaded = kapali;              // cocuk uzaga ucup gitti
  __sim.tick(900);
  __sim.state.unloaded = null;                // geri dondu
  __sim.tick(400);
  eq(say("minecraft:water"), 0, `parca (${ad}): donunce su geri aliniyor`);
  eq(JSON.parse(mc.world.getDynamicProperty("stnt:temp") || "[]").length, 0,
     `parca (${ad}): is bitince kayit siliniyor`);
}

// ---- 34. Mob Dondurucu yalniz havayi doldurur; ev, sandik ve eski buz kalir
{
  settle();
  const p = fresh();
  mc.world.setDynamicProperty("stnt:temp", "[]");
  const ev = [[3, 64, 0, "minecraft:chest"], [4, 64, 0, "minecraft:oak_planks"],
              [5, 64, 0, "minecraft:ice"], [6, 70, 0, "minecraft:ice"]];
  for (const [x, y, z, id] of ev) __sim.setBlock(OW, x, y, z, id);
  detonateTnt("mob_freeze_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(200);
  eq(bl(0, 70, 6), "minecraft:ice", "Mob Dondurucu boslugu buzla dolduruyor");
  eq(bl(5, 60, 0), "minecraft:stone", "Mob Dondurucu zemini buza cevirmiyor");
  __sim.tick(800);
  for (const [x, y, z, id] of ev) eq(bl(x, y, z), id, `Mob Dondurucu sonrasi ${id} (${x},${y},${z}) duruyor`);
  eq(bl(0, 70, 6), "minecraft:air", "Mob Dondurucu kendi buzunu geri aliyor");
}

// ---- 35. Portal Silahi dolu hucreyi ezmez
const kullan = (p, id) => __sim.fire("after", "itemUse", { itemStack: { typeId: `stnt:${id}` }, source: p });
const bak = (p, x, y, z, face) => {
  __sim.state.viewBlock = { block: p.dimension.getBlock({ x, y, z }), face };
};
const portallar = () => JSON.parse(mc.world.getDynamicProperty("stnt:portals") || "[]");
{
  settle();
  const p = fresh();
  mc.world.setDynamicProperty("stnt:portals", "[]");
  __sim.setBlock(OW, 0, 63, 8, "minecraft:stone");
  __sim.setBlock(OW, 0, 64, 8, "minecraft:chest");
  bak(p, 0, 63, 8);
  kullan(p, "portal_silahi");
  __sim.tick(2);
  eq(bl(0, 64, 8), "minecraft:chest", "Portal Silahi sandigi ezmiyor");
  eq(portallar().length, 0, "Portal Silahi dolu yere portal kaydetmiyor");
  ok(bars().some((m) => m.includes("boş yer")), "Portal Silahi neden koymadigini soyluyor",
     bars().join(" | ").slice(0, 100));
  // Ust blok (y+1) doluysa 2 blokluk portal sigmaz ve hicbir sey ezilmez
  __sim.setBlock(OW, 2, 63, 8, "minecraft:stone");
  __sim.setBlock(OW, 2, 64, 8, "minecraft:air");
  __sim.setBlock(OW, 2, 65, 8, "minecraft:chest");
  bak(p, 2, 63, 8);
  kullan(p, "portal_silahi");
  __sim.tick(2);
  eq(bl(2, 64, 8), "minecraft:air", "Portal Silahi tavan alcaksa alt yariyi yarim birakmiyor");
  eq(bl(2, 65, 8), "minecraft:chest", "Portal Silahi ustteki sandigi ezmiyor");
  eq(portallar().length, 0, "Portal Silahi 2 blok sigmayan yere kaydetmiyor");
  bak(p, 4, 63, 8);
  const snd0 = __sim.state.log.sounds.length;
  kullan(p, "portal_silahi");
  __sim.tick(2);
  ok(bl(4, 64, 8).startsWith("stnt:portal_") && bl(4, 65, 8) === bl(4, 64, 8) && portallar().length === 1,
     "Portal Silahi 2 blok yuksekliginde (alt + ust) koyuyor", `${bl(4, 64, 8)} / ${bl(4, 65, 8)} / ${portallar().length}`);
  const bAlt = p.dimension.getBlock({ x: 4, y: 64, z: 8 }).permutation;
  const bUst = p.dimension.getBlock({ x: 4, y: 65, z: 8 }).permutation;
  eq(bAlt.getState("stnt:upper"), false, "Portal alt blogu stnt:upper=false");
  eq(bUst.getState("stnt:upper"), true, "Portal ust blogu stnt:upper=true");
  eq(bAlt.getState("minecraft:cardinal_direction"), "north", "Portal Silahi kapiyi oyuncuya donuk yerlestiriyor");
  eq(bUst.getState("minecraft:cardinal_direction"), "north", "Portal ust yarisi da ayni yone bakiyor");
  ok(__sim.state.log.sounds.slice(snd0).includes("mob.endermen.portal"),
     "Portal Silahi yerlestirirken portal sesi caliyor");
  const pt0 = __sim.state.log.particles.length;
  __sim.tick(20);
  ok(__sim.state.log.particles.slice(pt0).includes("minecraft:mob_portal"),
     "Aktif portal yakinindayken cevre kivilcimi yayiyor");
  mc.world.setDynamicProperty("stnt:portals", "[]");
}

// ---- 36. yok olan portal: iki kayit da silinir, esi de (alt+ust) kalkar
const portalKoy = (p, x, z, c) => {
  __sim.setBlock(OW, x, 64, z, `stnt:portal_${c}`);
  __sim.fire("after", "playerPlaceBlock", { block: p.dimension.getBlock({ x, y: 64, z }), player: p, dimension: p.dimension });
};
const portalKir = (p, x, z, c, y = 64) => {
  __sim.setBlock(OW, x, y, z, "minecraft:air");
  __sim.fire("after", "playerBreakBlock", { block: p.dimension.getBlock({ x, y, z }), player: p,
    dimension: p.dimension, brokenBlockPermutation: { type: { id: `stnt:portal_${c}` } } });
};
{
  settle();
  const p = fresh();
  p.location = { x: 50, y: 64, z: 50 };
  mc.world.setDynamicProperty("stnt:portals", "[]");
  portalKoy(p, 10, 10, 5); portalKoy(p, 200, 200, 5);
  eq(bl(10, 65, 10), "stnt:portal_5", "elle konan portal da 2 blok aciliyor");
  __sim.tick(20);
  __sim.setBlock(OW, 200, 65, 200, "minecraft:air");         // ust yariyi TNT patlatti
  __sim.tick(20);
  ok(bl(200, 64, 200) === "minecraft:air" && bl(10, 64, 10) === "minecraft:air" && bl(10, 65, 10) === "minecraft:air",
     "patlayan portalin iki yarisi ve esinin iki yarisi da kalkiyor");
  eq(portallar().length, 0, "patlayan portal ciftinin iki kaydi da siliniyor");
  p.location = { x: 10.5, y: 64, z: 10.5 };
  __sim.tick(20);
  eq(p.location.x, 10.5, "yok olan portala kimse isinlanmiyor");

  p.location = { x: 50, y: 64, z: 50 };
  portalKoy(p, 300, 300, 6); portalKoy(p, 400, 400, 6);
  __sim.tick(20);
  portalKir(p, 300, 300, 6, 65);                             // UST yari elle kirildi
  __sim.tick(20);
  ok(bl(300, 64, 300) === "minecraft:air" && bl(400, 64, 400) === "minecraft:air" && bl(400, 65, 400) === "minecraft:air",
     "ust yarisi kirilan portalin alt yarisi ve esinin iki yarisi da gidiyor");

  portalKoy(p, 500, 500, 7); portalKoy(p, 600, 600, 7);
  __sim.tick(20);
  __sim.state.unloaded = (d, l) => l.x >= 590;
  portalKir(p, 500, 500, 7);
  __sim.tick(20);
  __sim.state.unloaded = null;
  __sim.tick(20);
  ok(bl(600, 64, 600) === "minecraft:air" && bl(600, 65, 600) === "minecraft:air",
     "uzaktaki esin iki yarisi da parcasi yuklenince kalkiyor");
  eq(portallar().length, 0, "uzaktaki esin kaydi da siliniyor");

  // 1.56'dan kalma bayat kayit (blogu coktan yok) saglam cifti goturmesin.
  mc.world.setDynamicProperty("stnt:portals", JSON.stringify([
    { c: 4, d: OW, x: 700, y: 64, z: 700 }, { c: 4, d: OW, x: 710, y: 64, z: 700 },
    { c: 4, d: OW, x: 720, y: 64, z: 700 }]));
  __sim.setBlock(OW, 710, 64, 700, "stnt:portal_4");
  __sim.setBlock(OW, 720, 64, 700, "stnt:portal_4");
  __sim.tick(20);
  ok(bl(710, 64, 700) === "stnt:portal_4" && bl(720, 64, 700) === "stnt:portal_4" && portallar().length === 2,
     "eski surumun bayat kaydi saglam portallari silmiyor", JSON.stringify(portallar()));
  mc.world.setDynamicProperty("stnt:portals", "[]");
}

// ---- 37. buyume yeri: boy kadar hucre bakilir, ne eksik ne fazla
const boyut = (size, tavanlar, esya) => {
  settle();
  const p = fresh();
  p.props.set("st:size", size);
  for (const y of tavanlar) __sim.setBlock(OW, 0, y, 0, "minecraft:oak_planks");
  kullan(p, esya);
  __sim.tick(3);
  return p.getProperty("st:size");
};
eq(boyut(1, [66], "normal_boyut_topu"), 2, "2 blokluk odada normale donulebiliyor");
eq(boyut(0, [65], "normal_boyut_topu"), 0, "1 blokluk boslukta (ince tavan) normale donulemiyor");
eq(boyut(2, [67], "buyutme_topu"), 3, "3 blokluk odada bir kademe buyunebiliyor");
eq(boyut(2, [66], "buyutme_topu"), 2, "2 blokluk odada 3 blok boya buyunemiyor");

// ---- 38. duvarin yanina isinlanmak cocugu bloklarin icine sokmaz
const icinde = (p) => {
  const l = p.location;
  return [0, 1].some((dy) => bl(Math.floor(l.x), Math.floor(l.y) + dy, Math.floor(l.z)) !== "minecraft:air");
};
const BLOK_N = Number(Object.keys(constOf("BLOCK_MORPH_BY_N"))[0]);
const ENDER_N = Number(Object.keys(MORPH_ABIL).find((k) => MORPH_ABIL[k].act === "teleport"));
for (const [ad, yap] of [
  ["inci", (p) => kullan(p, "end_pearl")],
  ["nether incisi", (p) => kullan(p, "nether_pearl")],
  ["blok kiligi", (p) => { p.props.set("st:morph", BLOK_N); kullan(p, "blok_kiligi"); }],
  ["enderman", (p) => { p.props.set("st:morph", ENDER_N); p.isSneaking = true; }],
]) {
  // (1) duvarin yan yuzu: vurulan yuzun onune
  settle();
  let p = fresh();
  for (let y = 64; y <= 70; y++) __sim.setBlock(OW, 0, y, 8, "minecraft:stone");
  bak(p, 0, 65, 8, "North");
  yap(p); __sim.tick(8);
  ok(p.location.z === 7.5 && !icinde(p), `${ad}: duvarin onune iniyor`, JSON.stringify(p.location));
  // (2) hicbir yer yoksa isinlanma yok, soylenir
  settle();
  p = fresh();
  __sim.state.log.actionBars.length = 0;
  bak(p, 0, 60, 8, "Up");
  yap(p); __sim.tick(8);
  ok(p.location.z === 0, `${ad}: yer yoksa isinlanmiyor`, JSON.stringify(p.location));
  ok(bars().some((m) => m.includes("açık bir yer")), `${ad}: neden isinlanmadigi soyleniyor`,
     bars().join(" | ").slice(0, 100));
  p.isSneaking = false;
}

// ---- 39. End kapisi: parca gec yuklense de platform kurulur, yavas dusus verilir
{
  settle();
  const p = fresh();
  __sim.state.ground = -100;
  __sim.setBlock(OW, 0, 63, 0, "stnt:end_gate");
  __sim.state.unloaded = (d) => d === "minecraft:the_end";
  __sim.tick(40);
  eq(p.dimension.id, "minecraft:the_end", "End kapisi End'e goturuyor");
  ok(p.location.y >= 49, "End yuklenene kadar cocuk havada tutuluyor", JSON.stringify(p.location));
  __sim.state.unloaded = null;
  __sim.tick(40);
  let obs = 0;
  for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) {
    if (bl(100 + x, 48, z, "minecraft:the_end") === "minecraft:obsidian") obs++;
  }
  eq(obs, 25, "End gec yuklense de platform kuruluyor");
  eq(p.location.y, 49, "cocuk platformun ustune konuyor");
  ok(p.effects.has("slow_falling"), "End'e varista yavas dusus veriliyor", [...p.effects.keys()].join(","));
  p.location = { x: 0, y: 80, z: 0 };
  __sim.tick(40);
  eq(p.location.x, 0, "inis bitince bir daha cekilmiyor");
  __sim.state.ground = 63;
}

// ---- 40. fitil yanarken cikilan / bosalan TNT sonsuza kalmaz, iki kez patlamaz
const patlama = () => __sim.state.log.sounds.filter((s) => s === "random.explode").length;
const fitilli = () => __sim.state.entities.filter((e) => e.typeId.endsWith("_primed")).length;
{
  // Onceki seanstan kalan: betigin listesinde olmayan fitilli TNT.
  settle();
  fresh();
  __sim.dim().spawnEntity("stnt:diamond_tnt_primed", { x: 30.5, y: 64.5, z: 30.5 });
  __sim.tick(200);
  eq(fitilli(), 0, "sahipsiz fitilli TNT ortada kalmiyor");
  eq(patlama(), 1, "sahipsiz fitilli TNT bir kez patliyor");
}
{
  // Fitil yanarken parca bosaldi: yuklu degilken patlamaz, donunce BIR kez.
  settle();
  const p = fresh();
  detonateTnt("diamond_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(10);
  const e = __sim.state.entities.find((q) => q.typeId === "stnt:diamond_tnt_primed");
  __sim.gecersizKil(e);
  __sim.state.unloaded = () => true;
  __sim.tick(300);
  __sim.state.unloaded = null;
  __sim.geriGetir(e);
  __sim.tick(300);
  eq(fitilli(), 0, "bosalan parcadaki fitilli TNT geri donunce kaliyor degil");
  eq(patlama(), 1, "bosalan parcadaki TNT toplam bir kez patliyor");
}

// ---- 41. sahip kapisi acikken cikilirsa kapi kaybolmaz
for (const [ad, bos] of [["cikis", false], ["uzaklasma", true]]) {
  settle();
  const p = fresh();
  __sim.setBlock(OW, 5, 64, 5, "stnt:sahip_kapi");
  const b = p.dimension.getBlock({ x: 5, y: 64, z: 5 });
  __sim.fire("after", "playerPlaceBlock", { block: b, player: p, dimension: p.dimension });
  __sim.fire("before", "playerInteractWithBlock", { block: b, player: p });
  __sim.tick(5);
  eq(bl(5, 64, 5), "minecraft:air", `kapi (${ad}): sahibi acabiliyor`);
  if (bos) { __sim.state.unloaded = () => true; __sim.tick(200); __sim.state.unloaded = null; }
  else __sim.sertReload();
  __sim.tick(200);
  eq(bl(5, 64, 5), "stnt:sahip_kapi", `kapi (${ad}): geri donuyor`);
}

// ---- 42. Sifreli Sandik bos sifre kabul etmez
const isle = () => new Promise((r) => setImmediate(r));
{
  settle();
  const p = fresh();
  const k = newPlayer("Omer", { x: 2, y: 64, z: 0 });
  __sim.setBlock(OW, 3, 64, 3, "stnt:sifreli_sandik");
  const b = p.dimension.getBlock({ x: 3, y: 64, z: 3 });
  __sim.fire("after", "playerPlaceBlock", { block: b, player: p, dimension: p.dimension });
  const dokun = async (kim, sifre) => {
    __ui.reply({ canceled: false, formValues: [sifre] });
    __sim.state.log.actionBars.length = 0;
    __sim.fire("before", "playerInteractWithBlock", { block: b, player: kim });
    __sim.tick(2);
    await isle();
    __ui.queue.length = 0;
    return bars().join(" | ");
  };
  const bosuna = await dokun(p, "  ");
  ok(bosuna.includes("boş olamaz"), "bos sifre reddediliyor", bosuna);
  await dokun(p, "");
  const sonra = await dokun(p, "1234");
  ok(sonra.includes("belirlendi"), "bos denemeden sonra sahibi sifre koyabiliyor", sonra);
  const kardes = await dokun(k, "1234");
  ok(kardes.includes("5 elmas"), "kardes dogru sifreyle aciyor", kardes);
}

// ---- 43. tukenmez tek esya sol ele / zirha tasininca kopyalanmaz
for (const [ad, typeId, yuva] of [["totem", "minecraft:totem_of_undying", "Offhand"],
                                   ["kask", "minecraft:diamond_helmet", "Head"]]) {
  settle();
  const p = fresh();
  const it = new mc.ItemStack(typeId, 1);
  it.setLore(["§d✦ Tükenmez"]);
  const inv = p.getComponent("minecraft:inventory").container;
  const eq_ = p.getComponent("minecraft:equippable");
  const adet = () => p.inv.filter((s) => s && s.typeId === typeId).length +
    [...(p.equip || new Map()).values()].filter((s) => s.typeId === typeId).length;
  const tasi = (sonuc) => { __sim.tick(40); eq(adet(), 1, `${ad}: ${sonuc}`); };
  inv.setItem(0, it); __sim.tick(40);
  inv.setItem(0, undefined); eq_.setEquipment(yuva, it); tasi("envanterden yuvaya tasininca kopya yok");
  eq_.setEquipment(yuva, undefined); inv.setItem(5, it); tasi("yuvadan envantere tasininca kopya yok");
  inv.setItem(5, undefined); eq_.setEquipment("Offhand", it); __sim.tick(40);
  eq_.setEquipment("Offhand", undefined); eq_.setEquipment("Chest", it); tasi("yuvadan yuvaya tasininca kopya yok");
  eq_.setEquipment("Chest", undefined); __sim.tick(40);
  eq(adet(), 1, `${ad}: tukenince yine geri geliyor`);
}

// ---- 44. Takim Asasi: moba DOKUNMAK da takima katar
{
  settle();
  const p = fresh();
  const inek = __sim.addMob("minecraft:cow", { x: 2, y: 64, z: 0 });
  __sim.fire("before", "playerInteractWithEntity",
    { player: p, target: inek, itemStack: { typeId: "stnt:takim_asasi" }, cancel: false });
  __sim.tick(3);
  ok(inek.hasTag(`stnt_team:${p.id}`), "Takim Asasi ile dokunulan mob takima katiliyor",
     JSON.stringify(inek.tags || []));
}

// ---- 45. Odun TNT yalniz agaci alir: tahta kapi ve basinc plakasi kalir
{
  settle();
  const p = fresh();
  const agac = ["minecraft:oak_log", "minecraft:oak_leaves", "minecraft:oak_wood", "minecraft:stripped_birch_log"];
  const esya = ["minecraft:wooden_door", "minecraft:wooden_pressure_plate"];
  [...agac, ...esya].forEach((id, i) => __sim.setBlock(OW, 2 + i, 65, 0, id));
  detonateTnt("wood_tnt", p, { x: 0, y: 64, z: 0 });
  __sim.tick(300);
  agac.forEach((id, i) => eq(bl(2 + i, 65, 0), "minecraft:air", `Odun TNT ${id} yok ediyor`));
  esya.forEach((id, i) => eq(bl(6 + i, 65, 0), id, `Odun TNT ${id} birakiyor`));
}

// ---- 46. Craft Baltasi kabul ettigi kutunun TAMAMINI doldurur
{
  settle();
  const p = fresh();
  __sim.state.ground = -100;
  const tikla = (x, y, z) => { bak(p, x, y, z); kullan(p, "craft_axe"); __sim.tick(1); };
  __sim.setBlock(OW, 0, 100, 0, "minecraft:glass");
  __sim.setBlock(OW, 19, 119, 19, "minecraft:glass");
  tikla(0, 100, 0); tikla(19, 119, 19);         // 8000 hucre, tavan 20000
  __sim.tick(300);
  eq(say("minecraft:glass"), 20 * 20 * 20, "Craft Baltasi 4096 blokta durmuyor");
  __sim.state.ground = 63;
}

// ---- 47. Mega Gubre: govde yolunda blok varsa buyumez; hicbir blogu ezmez
const gubrele = (hazirla) => {
  settle();
  __sim.tick(600);                            // onceki agac isi bitsin
  const p = fresh();
  p.location = { x: 30, y: 64, z: 30 };
  hazirla();
  bak(p, 0, 63, 0);
  __sim.state.log.actionBars.length = 0;
  kullan(p, "mega_gubre");
  __sim.tick(900);
  return p;
};
for (const [ad, x, y] of [["tavan", 0, 74], ["sandik", 3, 66]]) {
  gubrele(() => __sim.setBlock(OW, x, y, 0, "minecraft:chest"));
  eq(bl(x, y, 0), "minecraft:chest", `Mega Gubre ${ad}: sandigi ezmiyor`);
  eq(bl(0, 70, 0), "minecraft:air", `Mega Gubre ${ad}: agac hic baslamiyor`);
  ok(bars().some((m) => m.includes("yer yok")), `Mega Gubre ${ad}: nedeni soyleniyor`,
     bars().join(" | ").slice(0, 100));
}
{
  const duvar = [];
  for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) {
    if (x * x + z * z > 49) duvar.push([x, 64 + 66, z]);       // govde disi, dal yolu
  }
  gubrele(() => {
    for (const [x, y, z] of duvar) __sim.setBlock(OW, x, y, z, "minecraft:stone_bricks");
    __sim.setBlock(OW, 0, 74, 0, "minecraft:oak_leaves");
    __sim.setBlock(OW, 1, 65, 0, "minecraft:short_grass");
  });
  eq(bl(0, 74, 0), "minecraft:oak_log", "Mega Gubre yaprak ve otun icinden buyuyor");
  eq(say("minecraft:stone_bricks"), duvar.length, "Mega Gubre dallari yapiyi ezmiyor");
}

// ---- 48. Kopyalama Cubugu: 2 tik kopyala, 3+ tik y+1'e yapistir, comel+tik sifirla
{
  settle();
  const p = fresh();
  const dim = p.dimension;
  const tikla = (x, y, z) => { bak(p, x, y, z); kullan(p, "kopyalama_cubugu"); __sim.tick(1); };

  // Kaynak yapi (0..2, 64..65, 0..1): yonlu merdiven + altin + anakaya + cam + tahta + hava
  dim.getBlock({ x: 0, y: 64, z: 0 }).setPermutation(
    mc.BlockPermutation.resolve("minecraft:oak_stairs", { facing_direction: 3, upside_down_bit: true }));
  __sim.setBlock(OW, 1, 64, 0, "minecraft:gold_block");
  __sim.setBlock(OW, 2, 64, 0, "minecraft:bedrock");       // kaynak anakaya atlanmali
  __sim.setBlock(OW, 1, 65, 0, "minecraft:glass");
  __sim.setBlock(OW, 0, 65, 1, "minecraft:oak_planks");

  // Hedef (20, 63, 0) -> y+1 = (20, 64, 0): hedef anakaya ve bosluk korumasi
  __sim.setBlock(OW, 21, 64, 0, "minecraft:bedrock");      // altin buraya gelirdi — ezilmemeli
  __sim.setBlock(OW, 20, 65, 0, "minecraft:diamond_block"); // kaynakta hava vardi — silinmemeli

  __sim.state.log.actionBars.length = 0;
  __sim.state.log.sounds.length = 0;
  tikla(0, 64, 0);
  tikla(2, 65, 1);
  __sim.tick(10);

  // Kaynak oldugu gibi durmali (tahribatsiz kopyalama)
  eq(bl(0, 64, 0), "minecraft:oak_stairs", "Kopyalama Cubugu kaynagi bozmuyor (merdiven)");
  eq(bl(1, 64, 0), "minecraft:gold_block", "Kopyalama Cubugu kaynagi bozmuyor (altin)");
  ok(bars().some((m) => m.includes("4 blok kopyalandı")), "Kopyalama Cubugu kopyalanan sayiyi bildiriyor",
     bars().join(" | "));

  // 3. tik: hedef blogun USTUNE (y+1) yapistir
  tikla(20, 63, 0);
  __sim.tick(10);
  const pastedStair = dim.getBlock({ x: 20, y: 64, z: 0 });
  eq(pastedStair.typeId, "minecraft:oak_stairs", "Kopyalama Cubugu merdiveni y+1'e yapistiriyor");
  eq(pastedStair.permutation.getState("facing_direction"), 3, "Kopyalama Cubugu blok durumunu koruyor (yon)");
  eq(pastedStair.permutation.getState("upside_down_bit"), true, "Kopyalama Cubugu blok durumunu koruyor (ters)");
  eq(bl(21, 64, 0), "minecraft:bedrock", "Kopyalama Cubugu hedef anakayayi ezmiyor");
  eq(bl(22, 64, 0), "minecraft:air", "Kopyalama Cubugu kaynaktaki anakayayi kopyalamiyor");
  eq(bl(21, 65, 0), "minecraft:glass", "Kopyalama Cubugu ust kat bloklarini yapistiriyor");
  eq(bl(20, 65, 1), "minecraft:oak_planks", "Kopyalama Cubugu z eksenini dogru tasiyor");
  eq(bl(20, 65, 0), "minecraft:diamond_block", "Kopyalama Cubugu kaynak havasiyla hedefi silmiyor");
  ok(__sim.state.log.sounds.includes("chime.amethyst_block"), "Kopyalama Cubugu ses caliyor");

  // 4. tik: ayni pano tekrar yapistirilabiliyor
  tikla(40, 63, 0);
  __sim.tick(10);
  eq(bl(40, 64, 0), "minecraft:oak_stairs", "Kopyalama Cubugu ikinci kez yapistiriyor (merdiven)");
  eq(bl(41, 64, 0), "minecraft:gold_block", "Kopyalama Cubugu ikinci kez yapistiriyor (altin)");

  // Cakisan yapistirma: pano anlik goruntu oldugundan kaynak/hedef cakismasi bozulmaz
  tikla(1, 63, 0);
  __sim.tick(10);
  eq(bl(1, 64, 0), "minecraft:oak_stairs", "Kopyalama Cubugu cakisan yapistirmada bozulmuyor (taban)");
  eq(bl(2, 65, 0), "minecraft:glass", "Kopyalama Cubugu cakisan yapistirmada bozulmuyor (ust)");

  // Comel + tik: eski panoyu siler ve yeni secimi 1. koseden baslatir
  __sim.setBlock(OW, 60, 64, 0, "minecraft:emerald_block");
  p.isSneaking = true;
  tikla(60, 64, 0);
  p.isSneaking = false;
  tikla(60, 64, 0);
  __sim.tick(10);
  tikla(70, 63, 0);
  __sim.tick(10);
  eq(bl(70, 64, 0), "minecraft:emerald_block", "Kopyalama Cubugu comel+tik ile yeni secime geciyor");
  eq(bl(71, 64, 0), "minecraft:air", "Kopyalama Cubugu comel+tik sonrasi eski panoyu yapistirmiyor");

  // Tavan ustu alan reddi (> 20000 blok)
  __sim.state.log.actionBars.length = 0;
  p.isSneaking = true;
  tikla(0, 64, 0);
  p.isSneaking = false;
  tikla(30, 94, 30);
  __sim.tick(5);
  ok(bars().some((m) => m.includes("Alan çok büyük")), "Kopyalama Cubugu 20000 ustu alani reddediyor",
     bars().join(" | "));

  // Buyuk alan: hem kopyalama hem yapistirma tick'e bolunuyor
  for (let x = 100; x < 110; x++) for (let y = 64; y < 74; y++) for (let z = 0; z < 20; z++) {
    __sim.setBlock(OW, x, y, z, "minecraft:stone_bricks");
  }
  __sim.state.counters.maxGetBlockPerTick = 0;
  p.isSneaking = true;
  tikla(100, 64, 0);
  p.isSneaking = false;
  tikla(109, 73, 19);                            // 10x10x20 = 2000 blok
  __sim.tick(20);
  ok(__sim.state.counters.maxGetBlockPerTick < 1500,
     "Kopyalama Cubugu buyuk kopyalamayi tick'e boluyor",
     `zirve ${__sim.state.counters.maxGetBlockPerTick}`);
  __sim.state.counters.maxGetBlockPerTick = 0;
  tikla(130, 63, 0);
  __sim.tick(20);
  ok(__sim.state.counters.maxGetBlockPerTick < 1500,
     "Kopyalama Cubugu buyuk yapistirmayi tick'e boluyor",
     `zirve ${__sim.state.counters.maxGetBlockPerTick}`);
  eq(bl(139, 73, 19), "minecraft:stone_bricks", "Kopyalama Cubugu 2000 blogun tamamini yapistiriyor");
}

// ---- 49. Sari Araba: comelip bos arabaya vurunca toplanir, icinde biri varsa toplanmaz
{
  settle();
  const p = fresh();
  const p2 = __sim.addPlayer("yolcu", { x: 4, y: 64, z: 0 });
  const car = __sim.addMob("stnt:sari_araba", { x: 4, y: 64, z: 0 });

  // Normal (comelmeden) vurus arabayi toplamaz
  __sim.state.log.items.length = 0;
  p.isSneaking = false;
  __sim.fire("after", "entityHitEntity", { damagingEntity: p, hitEntity: car });
  __sim.tick(2);
  ok(__sim.state.entities.includes(car), "Sari Araba comelmeden vurunca kaybolmuyor");
  eq(__sim.state.log.items.length, 0, "Sari Araba comelmeden vurunca esya dusurmuyor");

  // Icinde yolcu varken comelip vurunca toplanmaz
  car.riders = [p2];
  p.isSneaking = true;
  __sim.fire("after", "entityHitEntity", { damagingEntity: p, hitEntity: car });
  __sim.tick(2);
  ok(__sim.state.entities.includes(car), "Sari Araba icinde yolcu varken toplanmiyor");

  // Bosken comelip vurunca toplanir ve stnt:sari_araba esyasi duser
  car.riders = [];
  __sim.state.log.sounds.length = 0;
  __sim.fire("after", "entityHitEntity", { damagingEntity: p, hitEntity: car });
  __sim.tick(2);
  p.isSneaking = false;
  ok(!__sim.state.entities.includes(car), "Sari Araba comelip vurunca toplaniyor");
  ok(__sim.state.log.items.some((x) => x.stack && x.stack.typeId === "stnt:sari_araba"),
     "Sari Araba toplaninca stnt:sari_araba esyasi dusuyor");
  ok(__sim.state.log.sounds.includes("random.pop"), "Sari Araba toplaninca ses caliyor");

  // Diger renkler de kendi esyasini dusuruyor (orn. kirmizi_araba)
  const red = __sim.addMob("stnt:kirmizi_araba", { x: 8, y: 64, z: 0 });
  __sim.state.log.items.length = 0;
  p.isSneaking = true;
  __sim.fire("after", "entityHitEntity", { damagingEntity: p, hitEntity: red });
  __sim.tick(2);
  p.isSneaking = false;
  ok(!__sim.state.entities.includes(red), "Kirmizi Araba comelip vurunca toplaniyor");
  ok(__sim.state.log.items.some((x) => x.stack && x.stack.typeId === "stnt:kirmizi_araba"),
     "Kirmizi Araba toplaninca stnt:kirmizi_araba esyasi dusuyor");
}

// ---- 50. Murat 131 motor sesi + hiza gore perde + korna + egzoz dumani
{
  settle();
  const p = fresh();
  const car = __sim.addMob("stnt:sari_araba", { x: 10, y: 64, z: 10 });
  __sim.state.log.sounds.length = 0;
  __sim.state.log.particles.length = 0;
  if (__sim.state.log.soundCalls) __sim.state.log.soundCalls.length = 0;

  // Binince mars + gaz (stnt.car.start) ve egzoz dumani calisir
  p.ridingOn = car;
  __sim.tick(4);
  ok(__sim.state.log.sounds.includes("stnt.car.start"), "Murat 131 binince mars sesi caliyor");
  ok(__sim.state.log.particles.includes("minecraft:basic_smoke_particle"),
     "Murat 131 calisinca egzoz dumani cikiyor");

  // Dururken rolanti sesi (stnt.car.idle) calar
  __sim.state.log.sounds.length = 0;
  __sim.tick(28);
  ok(__sim.state.log.sounds.includes("stnt.car.idle"), "Murat 131 dururken rolanti sesi caliyor");

  // Hizla giderken surus kukremesi (stnt.car.drive) ve yuksek perde calar
  __sim.state.log.sounds.length = 0;
  if (__sim.state.log.soundCalls) __sim.state.log.soundCalls.length = 0;
  car.velocity = { x: 0.36, y: 0, z: 0 };
  for (let i = 0; i < 6; i++) {
    car.location.x += 1.4;
    __sim.tick(4);
  }
  ok(__sim.state.log.sounds.includes("stnt.car.drive"), "Murat 131 giderken surus motor sesi caliyor");
  const driveCall = (__sim.state.log.soundCalls || []).find((x) => x.id === "stnt.car.drive");
  ok(driveCall && driveCall.opts.pitch > 1.0, "Murat 131 hizlaninca motor sesi perdesi yukseliyor");

  // Ziplama tusu korna calar (stnt.car.horn)
  __sim.state.log.sounds.length = 0;
  p.isJumping = true;
  __sim.tick(4);
  p.isJumping = false;
  ok(__sim.state.log.sounds.includes("stnt.car.horn"), "Murat 131 ziplama tusunda korna caliyor");

  // Inince motor susar; tekrar binince mars yeniden calar
  p.ridingOn = null;
  car.velocity = { x: 0, y: 0, z: 0 };
  __sim.tick(8);
  __sim.state.log.sounds.length = 0;
  __sim.tick(24);
  ok(!__sim.state.log.sounds.some((s) => s.startsWith("stnt.car.")),
     "Murat 131 inince motor sesi duruyor");

  p.ridingOn = car;
  __sim.tick(4);
  ok(__sim.state.log.sounds.includes("stnt.car.start"),
     "Murat 131 tekrar binince mars yeniden caliyor");
  p.ridingOn = null;
  __sim.tick(4);
}

// ---- 51. Murat 131 tekerlek hiz senkronu (st:speed) ve mob'a carpma hasari
{
  settle();
  const p = fresh();
  const car = __sim.addMob("stnt:sari_araba", { x: 20, y: 64, z: 20 });
  const zmb = __sim.addMob("minecraft:zombie", { x: 20, y: 64, z: 24.5 });
  const parkedZmb = __sim.addMob("minecraft:zombie", { x: 20, y: 64, z: 20.8 });
  const friend = __sim.addPlayer("arkadas", { x: 20.5, y: 64, z: 24.5 });

  // Park halindeyken mob hasar almaz ve st:speed / st:wheel 0 kalir
  p.ridingOn = car;
  __sim.tick(6);
  eq(parkedZmb.health, 20, "Murat 131 dururken yakindaki mob hasar almiyor");
  eq(car.getProperty("st:speed") || 0, 0, "Murat 131 dururken tekerlek hizi 0");
  eq(car.getProperty("st:wheel") || 0, 0, "Murat 131 dururken tekerlek acisi 0");

  // Ileri (+Z, yaw=0) surerken st:speed > 0 ve st:wheel ilerler; ondeki zombi carpip hasar + savurma alir
  __sim.state.log.sounds.length = 0;
  __sim.state.log.particles.length = 0;
  car.velocity = { x: 0, y: 0, z: 0.38 };
  for (let i = 0; i < 4; i++) {
    car.location.z += 0.9;
    __sim.tick(2);
  }
  const angFwd = car.getProperty("st:wheel") || 0;
  ok((car.getProperty("st:speed") || 0) > 0.5, "Murat 131 ileri giderken st:speed pozitif");
  ok(angFwd > 0 && angFwd < 360, "Murat 131 ileri giderken st:wheel donuyor", `ang=${angFwd}`);
  ok(zmb.health < 20, "Murat 131 mob'a carpinca hasar veriyor");
  ok(zmb.knockbacks.length > 0 || zmb.impulses.length > 0, "Murat 131 mob'a carpinca savuruyor");
  ok(__sim.state.log.sounds.includes("mob.irongolem.hit"), "Murat 131 mob'a carpinca darbe sesi caliyor");
  eq(friend.health, 20, "Murat 131 diger oyuncuya carpinca zarar vermiyor");

  // Geri (-Z) giderken st:speed negatif olur ve tekerlek acisi ters yonde degisir
  car.velocity = { x: 0, y: 0, z: -0.30 };
  car.location.z -= 0.7;
  __sim.tick(2);
  const angRev = car.getProperty("st:wheel") || 0;
  ok((car.getProperty("st:speed") || 0) < -0.3, "Murat 131 geri giderken st:speed negatif");
  ok(angRev !== angFwd && angRev >= 0 && angRev < 360, "Murat 131 geri giderken st:wheel ters donuyor",
     `fwd=${angFwd} rev=${angRev}`);

  // Inince st:speed 0'a sifirlanir
  p.ridingOn = null;
  car.velocity = { x: 0, y: 0, z: 0 };
  __sim.tick(4);
  eq(car.getProperty("st:speed"), 0, "Murat 131 inince tekerlek hizi sifirlaniyor");
}

// ---- 52. Craft Baltasi: merdiven (ladder) duvar yonunu korur, desteksiz havaya koyup kirmaz; yonlu bloklari korur
{
  settle();
  const p = fresh();
  const dim = p.dimension;
  const useBlock = (loc) => {
    const blk = dim.getBlock(loc);
    __sim.state.viewBlock = { block: blk };
    __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:craft_axe" }, source: p });
    __sim.tick(1);
  };

  // Tas duvar x=11 (y=64..69, z=5), kose duvar z=4 (x=9..10, y=64..66), cam duvar z=7 (gecersiz destek)
  for (let y = 64; y <= 69; y++) __sim.setBlock(dim.id, 11, y, 5, "minecraft:stone");
  for (let y = 64; y <= 66; y++) {
    __sim.setBlock(dim.id, 9, y, 4, "minecraft:stone");
    __sim.setBlock(dim.id, 10, y, 4, "minecraft:stone");
    __sim.setBlock(dim.id, 9, y, 7, "minecraft:glass");
  }
  // Ilk merdiven (10,64,5) x=11 duvarina yasli -> facing_direction=4 (Bati)
  __sim.setBlock(dim.id, 10, 64, 5, "minecraft:ladder", { facing_direction: 4 });

  // 1) Dikey sutunu duvar boyunca doldur: hepsi facing_direction=4 olarak kalmali
  useBlock({ x: 10, y: 64, z: 5 });
  useBlock({ x: 11, y: 69, z: 5 });
  __sim.tick(40);
  let okCol = 0;
  for (let y = 65; y <= 69; y++) {
    const b = dim.getBlock({ x: 10, y, z: 5 });
    if (b.typeId === "minecraft:ladder" && b.permutation.getState("facing_direction") === 4) okCol++;
  }
  eq(okCol, 5, "Craft Baltasi merdiveni duvar yonuyle (facing_direction=4) dolduruyor");

  // 2) Kose duvar (z=4 -> dir=3) + bos hava / cam duvar (z=7): duvara tutunan dolar, bosluk/cam atlanir
  __sim.state.log.actionBars.length = 0;
  useBlock({ x: 10, y: 64, z: 5 });
  useBlock({ x: 9, y: 66, z: 6 });
  __sim.tick(40);
  const corner = dim.getBlock({ x: 9, y: 65, z: 5 });
  eq(corner.typeId, "minecraft:ladder", "Craft Baltasi komsu duvardaki bosluga merdiven koyuyor");
  eq(corner.permutation.getState("facing_direction"), 3, "Craft Baltasi komsu duvar yonune (facing_direction=3) ceviriyor");
  eq(dim.getBlock({ x: 9, y: 65, z: 6 }).typeId, "minecraft:air",
     "Craft Baltasi duvarsiz / cam arkasindaki bosluga merdiven koyup kirmiyor");

  // 3) Tamamen bos havada merdiven doldurma denemesi -> 0 blok, net uyari
  __sim.setBlock(dim.id, 30, 70, 30, "minecraft:ladder", { facing_direction: 2 });
  __sim.state.log.actionBars.length = 0;
  useBlock({ x: 30, y: 70, z: 30 });
  useBlock({ x: 30, y: 74, z: 30 });
  __sim.tick(40);
  eq(dim.getBlock({ x: 30, y: 72, z: 30 }).typeId, "minecraft:air",
     "Craft Baltasi tamamen bos havaya merdiven koymuyor");
  ok(bars().some((m) => m.includes("duvar bloğu")), "duvarsiz merdiven uyarisi gosteriliyor",
     bars().join(" | "));

  // 4) Yonlu blok (mese basamak) blok durumlarini korur
  __sim.setBlock(dim.id, 40, 65, 40, "minecraft:oak_stairs", { weirdo_direction: 2, upside_down_bit: true });
  useBlock({ x: 40, y: 65, z: 40 });
  useBlock({ x: 40, y: 65, z: 42 });
  __sim.tick(20);
  const stB = dim.getBlock({ x: 40, y: 65, z: 41 });
  eq(stB.typeId, "minecraft:oak_stairs", "Craft Baltasi yonlu blogu dolduruyor");
  eq(stB.permutation.getState("weirdo_direction"), 2, "Craft Baltasi basamak yonunu koruyor");
  eq(stB.permutation.getState("upside_down_bit"), true, "Craft Baltasi ters basamak durumunu koruyor");
}

// ---- 53. Lego Robot: donusum, 4 blok ziplama, 5.5 kalp grup, 3 kalp mor lazer, ust can cubugu ve yari can yenilenmesi
{
  settle();
  const p = fresh();
  const dim = p.dimension;
  const robot = __sim.addMob("stnt:lego_robot", { x: 0, y: 64, z: 10 });
  robot.maxHealth = 200;
  robot.health = 200;

  // (a) Bagimsiz Lego Robot mob'u gorus hattindaki oyuncuya gozunden 3 kalp (6 hasar) mor lazer atar
  __sim.state.log.particles.length = 0;
  __sim.state.log.sounds.length = 0;
  p.health = 20;
  __sim.tick(12);
  eq(p.health, 14, "Lego Robot mob'u gozden mor lazerle tam 3 kalp (6) hasar veriyor");
  ok(__sim.state.log.particles.includes("stnt:purple_laser"), "Lego Robot mob'u mor lazer parcacigi uretiyor");
  ok(__sim.state.log.sounds.includes("stnt.robot.laser"), "Lego Robot mob'u lazer sesi caliyor");

  // (b) Duvar arkasindaki oyuncuya ates etmez: ne hasar ne lazer sesi. Ses
  // kontrolu gorus hatti denetimini ayri yakalar (lazer duvarda dursa da
  // robot bos yere ates ediyor olurdu).
  for (let y = 64; y <= 68; y++) __sim.setBlock(dim.id, 0, y, 5, "minecraft:stone");
  p.health = 20;
  __sim.tick(10);
  __sim.state.log.sounds.length = 0;
  __sim.tick(70);
  eq(p.health, 20, "Lego Robot mob'u duvar arkasina lazer atmiyor");
  ok(!__sim.state.log.sounds.includes("stnt.robot.laser"), "Lego Robot mob'u duvar arkasindaki oyuncuya hic ates etmiyor");
  for (let y = 64; y <= 68; y++) __sim.setBlock(dim.id, 0, y, 5, "minecraft:air");

  // (c) Bagimsiz Lego Robot can yariya inince (<=100/200) yenilenir
  __sim.state.log.sounds.length = 0;
  robot.health = 90;
  __sim.tick(110);
  ok(robot.health > 130, "Lego Robot mob'u yari canda kendini yeniliyor", `can ${robot.health}`);
  ok(__sim.state.log.sounds.includes("stnt.robot.heal"), "Lego Robot mob'u yenilenme sesi caliyor");

  // (d) Takimsiz robotun yumrugu oyunculari hedefler; dost hali kapali
  ok(!(robot.activeGroups && robot.activeGroups.has("stnt:dost")) && robot.getProperty("stnt:takimli") === false,
     "takimsiz Lego Robot oyunculari hedeflemeye devam ediyor (dost hali kapali)");

  // (e) Takim Asasi ile takima alinan Lego Robot dost olur (1.69.0): hicbir
  // oyuncuya (sahibi de kardesi de), hayvana, koyluye lazer atmaz; canavara
  // atar; yumruk hedeflemesi davranis dosyasindaki "stnt:dost" grubuna gecer.
  p.mainhand = "stnt:takim_asasi";
  __sim.fire("after", "entityHitEntity", { damagingEntity: p, hitEntity: robot });
  p.mainhand = undefined;
  ok(robot.hasTag("stnt_team:" + p.id) && robot.hasTag("stnt_takimli"),
     "Takim Asasi robota takim etiketini ve ortak takimli etiketini veriyor", JSON.stringify(robot.tags || []));
  __sim.tick(10);
  ok(robot.activeGroups && robot.activeGroups.has("stnt:dost") && robot.getProperty("stnt:takimli") === true,
     "takima alinan Lego Robot dost haline geciyor (stnt:dost)");
  // Once yalniz oyuncular, sonra hayvan ve koylu: her kural ayri sinansin
  const kardes = newPlayer("Kardes", { x: 3, y: 64, z: 4 });
  p.health = 20; kardes.health = 20;
  __sim.state.log.sounds.length = 0;
  __sim.tick(70);
  eq(p.health + kardes.health, 40, "takimdaki Lego Robot hicbir oyuncuya lazer atmiyor (sahibi de kardesi de)");
  const inek = __sim.addMob("minecraft:cow", { x: -4, y: 64, z: 6 });
  const koylu = __sim.addMob("minecraft:villager_v2", { x: 4, y: 64, z: 15 });
  __sim.tick(70);
  eq(inek.health + koylu.health, 40, "takimdaki Lego Robot inege ve koyluye lazer atmiyor");
  ok(!__sim.state.log.sounds.includes("stnt.robot.laser"), "takimdaki Lego Robot canavar yokken hic ates etmiyor");

  // Zombi gelince ona atar; lazerin yolundaki kardes ve inek yanmaz
  const enemy = __sim.addMob("minecraft:zombie", { x: 0, y: 64, z: 18 });
  kardes.location = { x: 0, y: 64, z: 14 };
  inek.location = { x: 0, y: 64, z: 16 };
  __sim.tick(30);                           // bekleme 60 tick: tek atis
  eq(enemy.health, 14, "takimdaki Lego Robot zombiye 3 kalp (6) mor lazer atiyor");
  eq(kardes.health + inek.health, 40, "takimdaki Lego Robot'un lazeri yolundaki oyuncuya ve inege degmiyor");

  // Kendi takimindan zombiye atmaz; o zombiyi oldurunce siradaki yabanciya atar
  enemy.addTag("stnt_team:" + p.id);
  enemy.health = 20;
  __sim.tick(70);
  eq(enemy.health, 20, "takimdaki Lego Robot kendi takimindan zombiye lazer atmiyor");
  ok(enemy.hasTag("stnt_takimli"), "1.69.0 oncesi takima alinmis canavar ortak takimli etiketini aliyor");
  robot.remove(); enemy.remove(); kardes.remove(); inek.remove(); koylu.remove();

  // (f) 1.69.0 oncesi takima alinmis robot (etiketi var, dost hali yok) da gecer
  const eski = __sim.addMob("stnt:lego_robot", { x: 60, y: 64, z: 60 });
  eski.maxHealth = 200; eski.health = 200;
  eski.addTag("stnt_team:" + p.id);
  __sim.tick(10);
  ok(eski.activeGroups && eski.activeGroups.has("stnt:dost") && eski.getProperty("stnt:takimli") === true,
     "1.69.0 oncesi takima alinmis Lego Robot da dost haline geciyor");
  eski.remove();

  // (g) Donusum Asasi ile Lego Robot'a donusum: 5.5 kalp grup + 4 blok ziplama + ust can cubugu + comelince mor lazer
  p.location = { x: 40, y: 64, z: 40 };
  p.health = 20;
  p.triggerEvent("st:morph_lego_robot");
  ok(p.activeGroups && p.activeGroups.has("st:atk_lego_robot"),
     "Lego Robot donusumu 5.5 kalp (11) saldiri grubunu aciyor");
  __sim.tick(6);
  const jb = p.effects.get("jump_boost");
  eq(jb && jb.amplifier, 3, "Lego Robot donusumu 4 blok ziplama (jump_boost amp 3) veriyor");
  const huds = dim.getEntities({ type: "stnt:lego_robot_hud" });
  eq(huds.length, 1, "Lego Robot donusumunde ust can cubugu (stnt:lego_robot_hud) olusuyor");
  eq(huds[0] && huds[0].health, 1000, "ust can cubugu tam canda %100 (1000) gosteriyor");

  // (h) Donusmusken comelince baktigin yere (+Z) 3 kalp (6 hasar) mor lazer gider; duvar arkasini vurmaz
  const target = __sim.addMob("minecraft:zombie", { x: 40, y: 64, z: 50 });
  const behind = __sim.addMob("minecraft:zombie", { x: 40, y: 64, z: 60 });
  for (let y = 64; y <= 67; y++) __sim.setBlock(dim.id, 40, y, 54, "minecraft:stone");
  target.health = 20;
  behind.health = 20;
  __sim.state.log.particles.length = 0;
  __sim.state.log.sounds.length = 0;
  p.isSneaking = true;
  __sim.tick(6);
  p.isSneaking = false;
  eq(target.health, 14, "donusmus Lego Robot comelince 3 kalp (6) mor lazer hasari veriyor");
  eq(behind.health, 20, "mor lazer duvar arkasindaki mob'a hasar vermiyor");
  ok(__sim.state.log.particles.includes("stnt:purple_laser"), "donusmus Lego Robot mor lazer parcacigi cikarir");
  ok(__sim.state.log.sounds.includes("stnt.robot.laser"), "donusmus Lego Robot lazer sesi calar");

  // (i) Donusmus oyuncunun cani yariya inince (<=10/20) ust can cubugu senkronlanir ve yenilenme baslar
  __sim.state.log.sounds.length = 0;
  __sim.state.log.actionBars.length = 0;
  p.health = 8;
  __sim.tick(6);
  ok(huds[0] && huds[0].health <= 500, "ust can cubugu yari canda %50 civarina iniyor", `hud=${huds[0] && huds[0].health}`);
  ok(__sim.state.log.sounds.includes("stnt.robot.heal"), "donusmus Lego Robot yari canda yenilenme sesi calar");
  ok(bars().some((m) => m.includes("can yeniliyor")), "donusmus Lego Robot yenilenme bildirimi gosterir");
  __sim.tick(110);
  ok(p.health >= 16, "donusmus Lego Robot yari candan yukari yenileniyor", `can=${p.health}`);
  ok(huds[0] && huds[0].health >= 800, "ust can cubugu yenilenen canla birlikte tekrar doluyor", `hud=${huds[0] && huds[0].health}`);

  // (j) Insana donunce ust can cubugu kalkar ve normal 1 hasara donulur
  p.triggerEvent("st:morph_human");
  __sim.tick(6);
  eq(dim.getEntities({ type: "stnt:lego_robot_hud" }).length, 0,
     "insana donunce ust can cubugu temizleniyor");
  ok(p.activeGroups && p.activeGroups.has("st:atk_default") && !p.activeGroups.has("st:atk_lego_robot"),
     "insana donunce normal saldiri grubuna donuluyor");
}

// ---- 54. Lego Robot: bos elle bloga dokununca alma ve bosluga tiklayinca baktigin yere firlatma
{
  settle();
  const p = fresh();
  const dim = p.dimension;
  p.location = { x: 80, y: 64, z: 80 };
  p.triggerEvent("st:morph_lego_robot");
  __sim.tick(6);

  // (a) Bos elle elmas bloguna dokunma -> blok silinir ve ele stnt:robot_blogu gelir
  __sim.setBlock(dim.id, 80, 64, 82, "minecraft:diamond_block");
  const grabBlk = dim.getBlock({ x: 80, y: 64, z: 82 });
  const evInt = { player: p, block: grabBlk, itemStack: undefined, cancel: false };
  __sim.fire("before", "playerInteractWithBlock", evInt);
  __sim.tick(2);
  ok(evInt.cancel === true, "Lego Robot bos elle bloga dokununca varsayilan etkileşimi yakaliyor");
  eq(dim.getBlock({ x: 80, y: 64, z: 82 }).typeId, "minecraft:air",
     "Lego Robot dokundugu blogu yerden aliyor");
  const con = p.getComponent("minecraft:inventory").container;
  const held = con.getItem(p.selectedSlotIndex);
  eq(held && held.typeId, "stnt:robot_blogu", "alinan blok elde stnt:robot_blogu olarak tutuluyor");

  // (b) Bosluga tiklayinca (+Z) firlatir: onundeki zombiye carpip hasar verir, el bosalir, blok yere konur
  const victim = __sim.addMob("minecraft:zombie", { x: 80, y: 65, z: 88 });
  victim.health = 20;
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:robot_blogu" }, source: p });
  __sim.tick(40);
  eq(con.getItem(p.selectedSlotIndex), undefined, "blok firlatilinca el tekrar bosaliyor");
  ok(victim.health <= 12, "firlatilan blok carptigi canliya hasar veriyor", `can=${victim.health}`);
  let placed = false;
  for (let z = 82; z <= 92; z++) {
    for (let y = 63; y <= 68; y++) {
      if (dim.getBlock({ x: 80, y, z }).typeId === "minecraft:diamond_block") placed = true;
    }
  }
  ok(placed, "firlatilan blok carptigi yere yerlesiyor");

  // (c) Ana kaya ve sandik gibi korunan bloklar alinmaz
  __sim.setBlock(dim.id, 81, 64, 82, "minecraft:bedrock");
  __sim.setBlock(dim.id, 82, 64, 82, "minecraft:chest");
  __sim.fire("after", "entityHitBlock", {
    damagingEntity: p, hitBlock: dim.getBlock({ x: 81, y: 64, z: 82 }),
    hitBlockPermutation: dim.getBlock({ x: 81, y: 64, z: 82 }).permutation,
  });
  __sim.fire("after", "entityHitBlock", {
    damagingEntity: p, hitBlock: dim.getBlock({ x: 82, y: 64, z: 82 }),
    hitBlockPermutation: dim.getBlock({ x: 82, y: 64, z: 82 }).permutation,
  });
  __sim.tick(2);
  eq(dim.getBlock({ x: 81, y: 64, z: 82 }).typeId, "minecraft:bedrock", "Lego Robot ana kayayi almiyor");
  eq(dim.getBlock({ x: 82, y: 64, z: 82 }).typeId, "minecraft:chest", "Lego Robot sandigi almiyor");

  // (d) Mobil dokunus (entityHitBlock) ile altin blok al -> insana donunce el temizlenir
  __sim.setBlock(dim.id, 83, 64, 82, "minecraft:gold_block");
  __sim.tick(5);
  __sim.fire("after", "entityHitBlock", {
    damagingEntity: p, hitBlock: dim.getBlock({ x: 83, y: 64, z: 82 }),
    hitBlockPermutation: dim.getBlock({ x: 83, y: 64, z: 82 }).permutation,
  });
  __sim.tick(2);
  eq(dim.getBlock({ x: 83, y: 64, z: 82 }).typeId, "minecraft:air",
     "Lego Robot dokunusla (entityHitBlock) altin blogu aliyor");
  eq(con.getItem(p.selectedSlotIndex)?.typeId, "stnt:robot_blogu",
     "entityHitBlock ile alinan blok ele geliyor");
  // 1.69.0'a kadar esya silinirdi; alinan blok dunyadan da gitmis olurdu.
  p.triggerEvent("st:morph_human");
  __sim.tick(6);
  eq(con.getItem(p.selectedSlotIndex)?.typeId, "minecraft:gold_block",
     "insana donunce Tutulan Blok alinan blogun kendisine donuyor (kaybolmuyor)");
  ok(bars().some((m) => m.includes("eline geri geldi")),
     "insana donunce blogun geri geldigi soyleniyor");
}

// ---- 56. Tutulan Blok insanken: kayitliysa blok geri gelir, kayitsizsa ne yapilacagi soylenir
// Cocuklar "robotlar Tutulan Blok'u alip kullaniyor, biz kullanamiyoruz" dedi:
// esya yaratici menude duruyordu ve insanken kullaninca sessizce siliniyordu.
{
  settle();
  const p = fresh();
  const con = p.getComponent("minecraft:inventory").container;
  // (a) Kaydi olan Tutulan Blok insanken kullanilir -> blok eline geri gelir
  con.setItem(p.selectedSlotIndex, new mc.ItemStack("stnt:robot_blogu", 1));
  p.setDynamicProperty("stnt:robot_blk", "minecraft:emerald_block");
  __sim.state.log.actionBars.length = 0;
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:robot_blogu" }, source: p });
  __sim.tick(2);
  eq(con.getItem(p.selectedSlotIndex)?.typeId, "minecraft:emerald_block",
     "insanken kullanilan kayitli Tutulan Blok blok olarak eline geri geliyor");
  ok(bars().some((m) => m.includes("Lego Robot ya da Mutant Enderman ol")), "insanken firlatmanin robot gucu oldugu soyleniyor");
  // (b) Kaydi olmayan (eski surumden kalma) Tutulan Blok: ne yapilacagi soylenir
  con.setItem(p.selectedSlotIndex, new mc.ItemStack("stnt:robot_blogu", 1));
  __sim.state.log.actionBars.length = 0;
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:robot_blogu" }, source: p });
  __sim.tick(2);
  ok(bars().some((m) => m.includes("Önce Lego Robot'a ya da Mutant Enderman'a dönüşüp")),
     "bos Tutulan Blok kullanilinca nasil dolduruldugu soyleniyor");
}

// ---- 55. Lego Robot: firlatilan blok duvara carpinca onune yerlesir (kaybolmaz)
// 1.68.0 duvari Block.isSolid ile ariyordu (on surum uyesi; kararli 1.14.0'da
// undefined beklenir): blok duvardan gecip 35 tick sonra yok olurdu.
{
  settle();
  const p = fresh();
  const dim = p.dimension;
  p.location = { x: 120, y: 64, z: 120 };
  p.triggerEvent("st:morph_lego_robot");
  __sim.tick(6);
  __sim.setBlock(dim.id, 120, 64, 122, "minecraft:emerald_block");
  __sim.fire("after", "entityHitBlock", {
    damagingEntity: p, hitBlock: dim.getBlock({ x: 120, y: 64, z: 122 }),
    hitBlockPermutation: dim.getBlock({ x: 120, y: 64, z: 122 }).permutation,
  });
  __sim.tick(2);
  for (let y = 60; y <= 72; y++) __sim.setBlock(dim.id, 120, y, 127, "minecraft:stone");
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:robot_blogu" }, source: p });
  __sim.tick(40);
  let onde = 0, arkada = 0;
  for (let z = 121; z <= 140; z++) {
    for (let y = 60; y <= 72; y++) {
      if (dim.getBlock({ x: 120, y, z }).typeId !== "minecraft:emerald_block") continue;
      if (z < 127) onde++; else arkada++;
    }
  }
  eq(onde, 1, "firlatilan blok duvara carpinca onune yerlesiyor");
  eq(arkada, 0, "firlatilan blok duvarin icinden gecmiyor");
}

// ---- 57. Mutantlar (1.70.0): imza hareketleri, takimdaki dost hal, donusum gucleri
// Sayilar build.py MUTANTS'tan; burada elle yazili olmalari bilerek: tablo
// degisirse ipucu da degisir, ama bu senaryo neyin degistigini soyler.
{
  const recruit = (p, mob) => {
    p.mainhand = "stnt:takim_asasi";
    __sim.fire("after", "entityHitEntity", { damagingEntity: p, hitEntity: mob });
    p.mainhand = undefined;
  };
  const boss = (id, loc, hp) => { const m = __sim.addMob(id, loc); m.maxHealth = hp; m.health = hp; return m; };

  // (a) Mutant Zombi: yakinina gelene yere vurus, 5 blok icine 3 kalp + savurma
  settle();
  let p = fresh();
  let dim = p.dimension;
  const mz = boss("stnt:mutant_zombi", { x: 0, y: 64, z: 10 }, 150);
  p.health = 20;
  __sim.tick(20);
  eq(p.health, 20, "Mutant Zombi uzaktaki (10 blok) oyuncuya yere vurmuyor");
  const inek = __sim.addMob("minecraft:cow", { x: 3, y: 64, z: 12 });
  const uzakInek = __sim.addMob("minecraft:cow", { x: 0, y: 64, z: 18 });
  __sim.state.log.sounds.length = 0;
  p.location = { x: 0, y: 64, z: 7 };
  __sim.tick(12);
  eq(p.health, 14, "Mutant Zombi yere vurusu yakindaki oyuncuya 3 kalp (6) hasar veriyor");
  ok(p.knockbacks.length > 0, "Mutant Zombi yere vurusu oyuncuyu geri savuruyor");
  eq(inek.health, 14, "Mutant Zombi yere vurusu 5 blok icindeki her canliya isliyor (takimsizken)");
  eq(uzakInek.health, 20, "Mutant Zombi yere vurusu 5 bloktan uzaga ulasmiyor");
  ok(__sim.state.log.sounds.includes("mob.ravager.stun"), "Mutant Zombi yere vururken ses caliyor");
  __sim.tick(60);
  eq(p.health, 14, "Mutant Zombi yere vurusunun 5 sn beklemesi var");
  inek.remove(); uzakInek.remove();

  // (a2) Yaratici ve izleyici kipindeki oyuncu mutantin hedefi degil
  {
    const mzK = boss("stnt:mutant_zombi", { x: 40, y: 64, z: 0 }, 150);
    const eskiYer = p.location;
    p.location = { x: 40, y: 64, z: 3 };
    p.health = 20;
    for (const kip of ["creative", "spectator"]) {
      p.gameMode = kip;
      p.knockbacks.length = 0;
      __sim.tick(20);
      eq(p.knockbacks.length, 0, `Mutant Zombi ${kip} kipteki oyuncuya yere vurmuyor (savurma yok)`);
    }
    p.gameMode = "survival";
    __sim.tick(20);
    eq(p.health, 14, "Mutant Zombi hayatta kalma kipine donen oyuncuya yine yere vuruyor");
    p.location = eskiYer;
    p.health = 20;
    mzK.remove();
  }

  // (b) Takim Asasi ile takima alinan Mutant Zombi dost olur
  recruit(p, mz);
  __sim.tick(10);
  ok(mz.activeGroups && mz.activeGroups.has("stnt:dost") && mz.getProperty("stnt:takimli") === true,
     "takima alinan Mutant Zombi dost haline geciyor (stnt:dost)");
  const koylu = __sim.addMob("minecraft:villager_v2", { x: -2, y: 64, z: 9 });
  p.health = 20;
  __sim.tick(120);
  eq(p.health + koylu.health, 40, "takimdaki Mutant Zombi oyuncuya ve koyluye yere vurmuyor");
  const zombi = __sim.addMob("minecraft:zombie", { x: 2, y: 64, z: 11 });
  __sim.tick(110);
  ok(zombi.health < 20, "takimdaki Mutant Zombi canavara yere vuruyor", `can=${zombi.health}`);
  eq(p.health + koylu.health, 40, "takimdaki Mutant Zombi'nin sok dalgasi yanindaki oyuncuya ve koyluye islemiyor");
  mz.remove(); koylu.remove(); zombi.remove();

  // (c) Mutant Creeper: 3-12 bloktaki oyuncuya sicrar, inince patlar; blok kirmaz
  settle();
  p = fresh(); dim = p.dimension;
  const mc_ = boss("stnt:mutant_creeper", { x: 20, y: 64, z: 20 }, 120);
  p.location = { x: 20, y: 64, z: 28 };
  __sim.setBlock(dim.id, 21, 64, 20, "minecraft:stone");
  __sim.state.log.sounds.length = 0;
  __sim.state.log.explosions.length = 0;
  __sim.tick(10);
  ok(mc_.impulses.some((v) => v.y > 0.5 && v.z > 0), "Mutant Creeper oyuncunun ustune sicriyor", JSON.stringify(mc_.impulses));
  ok(__sim.state.log.sounds.includes("random.fuse"), "Mutant Creeper sicrarken fitil sesi caliyor");
  p.location = { x: 20, y: 64, z: 23 };            // taklit mob'u yurutmez: oyuncu yaklasir
  p.health = 20;
  __sim.tick(35);
  eq(p.health, 12, "Mutant Creeper inince patlayip 4 blok icindekine 4 kalp (8) hasar veriyor");
  eq(mc_.health, 120, "Mutant Creeper kendi patlamasindan zarar gormuyor");
  eq(dim.getBlock({ x: 21, y: 64, z: 20 }).typeId, "minecraft:stone", "Mutant Creeper patlamasi blok kirmiyor");
  eq(__sim.state.log.explosions.length, 0, "Mutant Creeper gercek patlama (createExplosion) kullanmiyor");
  ok(__sim.state.log.sounds.includes("random.explode"), "Mutant Creeper patlarken patlama sesi caliyor");
  mc_.remove();
  const yakinCreeper = boss("stnt:mutant_creeper", { x: 20, y: 64, z: 21.5 }, 120);
  __sim.tick(20);
  eq(yakinCreeper.impulses.length, 0, "Mutant Creeper 3 bloktan yakindaki oyuncuya sicramiyor");
  // takimdaki creeper oyuncuya sicramaz, canavara sicrar
  recruit(p, yakinCreeper);
  yakinCreeper.location = { x: 40, y: 64, z: 40 };
  p.location = { x: 40, y: 64, z: 46 };
  __sim.tick(160);
  eq(yakinCreeper.impulses.length, 0, "takimdaki Mutant Creeper oyuncuya sicramiyor");
  const hedefZ = __sim.addMob("minecraft:zombie", { x: 46, y: 64, z: 40 });
  __sim.tick(10);
  ok(yakinCreeper.impulses.some((v) => v.x > 0), "takimdaki Mutant Creeper canavara sicriyor");
  yakinCreeper.remove(); hedefZ.remove();

  // (d) Mutant Iskelet: gorus hattindaki oyuncuya 3 okluk yagmur, ok basi 1,5 kalp
  settle();
  p = fresh(); dim = p.dimension;
  const mi = boss("stnt:mutant_iskelet", { x: 40, y: 64, z: 40 }, 120);
  p.location = { x: 40, y: 64, z: 50 };
  p.health = 20;
  __sim.state.log.sounds.length = 0;
  __sim.state.log.particles.length = 0;
  __sim.tick(30);
  eq(p.health, 17, "Mutant Iskelet ok yagmuru tam karsidaki oyuncuya bir ok (1,5 kalp = 3) degdiriyor");
  ok(__sim.state.log.sounds.includes("random.bow"), "Mutant Iskelet ok atarken yay sesi caliyor");
  ok(__sim.state.log.particles.includes("minecraft:basic_crit_particle"), "Mutant Iskelet'in oklari iz birakiyor");
  for (let y = 64; y <= 70; y++) for (let x = 37; x <= 43; x++) __sim.setBlock(dim.id, x, y, 45, "minecraft:stone");
  __sim.tick(80);
  p.health = 20;
  __sim.state.log.sounds.length = 0;
  __sim.tick(100);
  eq(p.health, 20, "Mutant Iskelet duvar arkasindaki oyuncuya ok atmiyor");
  ok(!__sim.state.log.sounds.includes("random.bow"), "Mutant Iskelet duvar arkasina hic ates etmiyor");
  for (let y = 64; y <= 70; y++) for (let x = 37; x <= 43; x++) __sim.setBlock(dim.id, x, y, 45, "minecraft:air");
  // takimdaki iskelet: oyuncuya atmaz; canavara atar, oku yolundaki oyuncuya degmez
  recruit(p, mi);
  __sim.tick(100);
  p.health = 20;
  __sim.tick(100);
  eq(p.health, 20, "takimdaki Mutant Iskelet oyuncuya ok atmiyor");
  const okHedef = __sim.addMob("minecraft:zombie", { x: 40, y: 64, z: 54 });
  p.location = { x: 40, y: 64, z: 47 };
  __sim.tick(30);
  ok(okHedef.health < 20, "takimdaki Mutant Iskelet canavara ok yagmuru atiyor", `can=${okHedef.health}`);
  eq(p.health, 20, "takimdaki Mutant Iskelet'in oku yolundaki oyuncuya degmiyor");
  mi.remove(); okHedef.remove();

  // (e) Mutant Enderman: uzaklasanin yanina isinlanir, havada beliren blogu firlatir
  settle();
  p = fresh(); dim = p.dimension;
  const me = boss("stnt:mutant_enderman", { x: 60, y: 64, z: 60 }, 160);
  p.location = { x: 60, y: 64, z: 80 };
  p.health = 20;
  __sim.state.log.sounds.length = 0;
  __sim.tick(10);
  const md = Math.hypot(me.location.x - 60, me.location.z - 80);
  ok(md >= 2.5 && md <= 5.6 && me.location.y === 64, "Mutant Enderman uzaklasan oyuncunun yanina isinlaniyor",
     JSON.stringify(me.location));
  ok(__sim.state.log.sounds.includes("mob.endermen.portal"), "Mutant Enderman isinlanirken ses caliyor");
  __sim.tick(60);
  eq(p.health, 15, "Mutant Enderman'in firlattigi blok oyuncuya 2,5 kalp (5) hasar veriyor");
  let endTasi = 0;
  for (let x = 52; x <= 68; x++) for (let z = 70; z <= 90; z++) for (let y = 63; y <= 72; y++)
    if (dim.getBlock({ x, y, z }).typeId === "minecraft:end_stone") endTasi++;
  eq(endTasi, 0, "Mutant Enderman'in firlattigi blok dunyada kalmiyor");
  // takimdaki enderman oyuncuya blok atmaz, ona isinlanmaz
  recruit(p, me);
  p.location = { x: 60, y: 64, z: 110 };
  const once = { ...me.location };
  p.health = 20;
  __sim.tick(200);
  eq(p.health, 20, "takimdaki Mutant Enderman oyuncuya blok atmiyor");
  eq(JSON.stringify(me.location), JSON.stringify(once), "takimdaki Mutant Enderman oyuncunun yanina isinlanmiyor");
  me.remove();

  // (f) Donusumler: pasif guc ve comelince yetenek
  settle();
  p = fresh(); dim = p.dimension;
  p.location = { x: 100, y: 64, z: 100 };
  p.triggerEvent("st:morph_mutant_zombi");
  __sim.tick(6);
  ok(p.effects.has("strength"), "Mutant Zombi kiliginda guc etkisi var");
  const kurban = __sim.addMob("minecraft:zombie", { x: 103, y: 64, z: 101 });
  p.isSneaking = true;
  __sim.tick(6);
  p.isSneaking = false;
  eq(kurban.health, 12, "Mutant Zombi kiliginda comelince yere vurus 4 kalp (8) vuruyor");
  kurban.remove();

  settle();
  p = fresh(); dim = p.dimension;
  p.location = { x: 120, y: 64, z: 120 };
  p.triggerEvent("st:morph_mutant_creeper");
  __sim.tick(6);
  ok(p.effects.has("jump_boost"), "Mutant Creeper kiliginda ziplama etkisi var");
  const kurban2 = __sim.addMob("minecraft:zombie", { x: 123, y: 64, z: 120 });
  __sim.setBlock(dim.id, 121, 64, 121, "minecraft:stone");
  p.health = 20;
  __sim.state.log.explosions.length = 0;
  p.isSneaking = true;
  __sim.tick(5);
  p.isSneaking = false;
  ok(p.knockbacks.some((k) => k[3] > 0.5), "Mutant Creeper kiliginda comelince ileri sicriyorsun");
  __sim.tick(45);
  eq(kurban2.health, 10, "Mutant Creeper kiliginda inince patlama 5 kalp (10) vuruyor");
  eq(p.health, 20, "Mutant Creeper kiliginda kendi patlamandan zarar gormuyorsun");
  eq(dim.getBlock({ x: 121, y: 64, z: 121 }).typeId, "minecraft:stone", "Mutant Creeper kiliginda patlama blok kirmiyor");
  eq(__sim.state.log.explosions.length, 0, "Mutant Creeper kiliginin patlamasi gercek patlama degil");
  kurban2.remove();

  settle();
  p = fresh(); dim = p.dimension;
  p.location = { x: 140, y: 64, z: 140 };
  p.triggerEvent("st:morph_mutant_iskelet");
  __sim.tick(6);
  ok(p.effects.has("speed"), "Mutant Iskelet kiliginda hiz etkisi var");
  const kurban3 = __sim.addMob("minecraft:zombie", { x: 140, y: 65, z: 148 });
  const dostInek = __sim.addMob("minecraft:cow", { x: 140, y: 65, z: 144 });
  dostInek.addTag("stnt_team:" + p.id);
  p.isSneaking = true;
  __sim.tick(5);
  p.isSneaking = false;
  __sim.tick(30);
  ok(kurban3.health < 20 && (20 - kurban3.health) % 3 === 0,
     "Mutant Iskelet kiliginda comelince ok yagmuru ok basi 1,5 kalp vuruyor", `can=${kurban3.health}`);
  eq(dostInek.health, 20, "Mutant Iskelet kiliginin oku kendi takimindaki moba degmiyor");
  kurban3.remove(); dostInek.remove();

  // Mutant Enderman kiligi: bos elle blok alir, blok elde kalir, firlatinca yere oturur
  settle();
  p = fresh(); dim = p.dimension;
  p.location = { x: 160, y: 64, z: 160 };
  p.triggerEvent("st:morph_mutant_enderman");
  __sim.tick(6);
  __sim.setBlock(dim.id, 160, 64, 162, "minecraft:gold_block");
  const evE = { player: p, block: dim.getBlock({ x: 160, y: 64, z: 162 }), itemStack: undefined, cancel: false };
  __sim.fire("before", "playerInteractWithBlock", evE);
  __sim.tick(2);
  eq(dim.getBlock({ x: 160, y: 64, z: 162 }).typeId, "minecraft:air", "Mutant Enderman kiliginda bos elle dokunulan blok aliniyor");
  const conE = p.getComponent("minecraft:inventory").container;
  __sim.tick(20);
  eq(conE.getItem(p.selectedSlotIndex)?.typeId, "stnt:robot_blogu", "Mutant Enderman kiliginda tutulan blok elde kaliyor");
  __sim.fire("after", "itemUse", { itemStack: { typeId: "stnt:robot_blogu" }, source: p });
  __sim.tick(40);
  let altin = 0;
  for (let z = 161; z <= 200; z++) for (let y = 60; y <= 72; y++)
    if (dim.getBlock({ x: 160, y, z }).typeId === "minecraft:gold_block") altin++;
  eq(altin, 1, "Mutant Enderman kiliginda firlatilan blok indigi yere oturuyor");
  ok(__sim.errors.length === 0, "mutant senaryolari tick'te hata uretmiyor", __sim.errors[0]);
}

report();

function report() {
  const total = pass + fails.length;
  if (fails.length) {
    console.log(`HATA — ${total} testten ${fails.length} tanesi gecmedi:`);
    for (const f of fails) console.log("  -", f);
    process.exitCode = 1;
  } else {
    console.log(`gecti — ${total} calisan test`);
  }
}
