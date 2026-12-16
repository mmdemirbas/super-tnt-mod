// Betigi Minecraft olmadan CALISTIRIR: kurallar tarif edildigi gibi mi?
//
//     node error404/tools/sim.mjs [main.js yolu]
//
// Yol verilmezse derlenmis paketteki betigi kosar (once build.py). Mutasyon
// denetimi (mutations.mjs) bozulmus bir kopyanin yolunu verir.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = process.argv[2] ?? join(HERE, "..", "error_404_BP", "scripts", "main.js");
const SAHTE = pathToFileURL(join(HERE, "fake-server.mjs")).href;

// Betik "@minecraft/server"i ice aktarir; kopyada onu taklide yonlendir.
const js = readFileSync(SRC, "utf8");
if (!js.includes('from "@minecraft/server"')) throw new Error("ice aktarma satiri bulunamadi");
const gecici = mkdtempSync(join(tmpdir(), "error404-"));
const KOPYA = join(gecici, "main.mjs");
writeFileSync(KOPYA, js.replace('from "@minecraft/server"', `from "${SAHTE}"`));

const { __sim, GameMode, Difficulty } = await import(SAHTE);

let gecen = 0;
const kalan = [];
function ok(kosul, ad, ayrinti = "") {
  if (kosul) gecen++; else kalan.push(ad + (ayrinti ? " — " + ayrinti : ""));
}

const uyarilar = [];
console.warn = (m) => uyarilar.push(String(m));

// Zar: Math.random sirayla bu degerleri verir; liste bitince 0.5.
let zar = [];
Math.random = () => (zar.length ? zar.shift() : 0.5);
// i. olayi secen zar degeri (5 olay)
const olay = (i) => (i + 0.5) / 5;

let yukleme = null;
try { await import(pathToFileURL(KOPYA).href); } catch (e) { yukleme = e; }
rmSync(gecici, { recursive: true });
ok(!yukleme, "betik modul olarak yukleniyor", yukleme && String(yukleme.stack).split("\n")[0]);
if (yukleme) rapor();

const TAS = "minecraft:stone";
const MOR = "minecraft:purple_concrete";
const KAYRAK = "minecraft:deepslate";
const GLITCH_ADI = "§4§k|||§c§lGLITCH_ENTITY_404§4§k|||";
const ETIKET = "e404_glitch";

// Oyuncunun basina gelen her sey, tek satir: karsilastirmalar icin.
const iz = (p) => JSON.stringify([p.basliklar, p.mesajlar, p.sesler, p.etkiler]);
const bos = (p) => iz(p) === "[[],[],[],[]]";
function kirdir(p, n) { for (let i = 0; i < n; i++) __sim.kir(p); }

// y=63'te 9x9 tas zemin; oyuncu (0.5, 64, 0.5)'te.
function tasZemin() {
  const b = __sim.yeniDunya();
  const dim = b.overworld;
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) __sim.blok(dim, x, 63, z, TAS);
  return { dim, p: __sim.oyuncu(dim, 0.5, 64, 0.5) };
}

// ------------------------------------------------- 1. her 4 blokta bir olay
{
  const { p } = tasZemin();
  zar = [olay(0)];
  kirdir(p, 3);
  ok(bos(p), "3 blokta hicbir sey olmaz", iz(p));
  kirdir(p, 1);
  ok(p.basliklar.join() === "§c§lERROR 404" && p.sesler.join() === "ambient.cave",
    "4. blokta olay 1: ERROR 404 yazisi ve ambient.cave", iz(p));
  zar = [olay(0)];
  kirdir(p, 3);
  ok(p.basliklar.length === 1, "sayac sifirlanir: 7. blokta yeni olay yok", iz(p));
  kirdir(p, 1);
  ok(p.basliklar.length === 2, "8. blokta ikinci olay", iz(p));
}
{
  const { p } = tasZemin();
  zar = [olay(1)];
  kirdir(p, 4);
  ok(JSON.stringify(p.etkiler) === '[["blindness",60]]' && p.sesler.join() === "mob.ghast.scream" && !p.basliklar.length,
    "olay 2: 3 sn korluk ve gast cigligi", iz(p));
}
{
  const { p } = tasZemin();
  zar = [olay(2)];
  kirdir(p, 4);
  ok(p.mesajlar.join() === "§c<Error_404> Kazmayı bırak..." && p.sesler.join() === "step.stone",
    "olay 3: sohbette fisilti ve tas adimi sesi", iz(p));
}
{
  const { dim, p } = tasZemin();
  zar = [olay(3), 0.25];                        // aci: ceyrek tur -> +z yonu
  kirdir(p, 4);
  const s = dim.dogan.filter((v) => v.typeId === "minecraft:lightning_bolt");
  const u = s[0] && Math.hypot(s[0].konum.x - 0.5, s[0].konum.z - 0.5);
  ok(s.length === 1 && Math.abs(u - 10) < 1e-9 && s[0].konum.y === 64 && bos(p),
    "olay 4: yildirim 10 blok uzaga, oyuncunun hizasina", JSON.stringify(s.map((v) => v.konum)));
}
{
  const { dim, p } = tasZemin();
  dim.yuklenmemis.add("0,0");                    // yildirimin dusecegi yer yuklu degil
  dim.yuklenmemis.add("0,-1");
  dim.yuklenmemis.add("-1,0");
  dim.yuklenmemis.add("-1,-1");
  zar = [olay(3), 0.25];
  p.location = { x: 0.5, y: 64, z: 0.5 };
  kirdir(p, 4);
  ok(p.basliklar.join() === "§c§lERROR 404", "yildirim dusemezse yerine ERROR 404 yazisi", iz(p));
}
{
  const { dim, p } = tasZemin();
  for (let y = 60; y <= 62; y++) for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) __sim.blok(dim, x, y, z, TAS);
  __sim.blok(dim, 1, 62, 1, "minecraft:dirt");
  __sim.blok(dim, 2, 64, 0, TAS);                // ayak hizasinda duvar
  zar = [olay(4)];
  kirdir(p, 4);
  let mor = 0;
  for (let y = 60; y <= 63; y++) for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (__sim.oku(dim, x, y, z) === MOR) mor++;
  ok(mor === 7 * 7 * 3 - 1, "olay 5: ayagin altinda 7x7x3 tas mora doner", `${mor} mor`);
  ok(__sim.oku(dim, 4, 63, 0) === TAS && __sim.oku(dim, 0, 60, 0) === TAS && __sim.oku(dim, 2, 64, 0) === TAS,
    "olay 5: bolgenin disindaki ve ayak hizasindaki tas yerinde");
  ok(__sim.oku(dim, 1, 62, 1) === "minecraft:dirt", "olay 5: tas olmayan blok yerinde");
  ok(bos(p), "olay 5: bir sey degistiyse baska olay eklenmez", iz(p));
}
{
  const b = __sim.yeniDunya();
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) __sim.blok(b.overworld, x, 63, z, "minecraft:grass_block");
  const p = __sim.oyuncu(b.overworld, 0.5, 64, 0.5);
  zar = [olay(4)];
  kirdir(p, 4);
  ok(p.basliklar.join() === "§c§lERROR 404", "olay 5: altta tas yoksa yerine ERROR 404 yazisi", iz(p));
}
{
  const b = __sim.yeniDunya();
  const p = __sim.oyuncu(b.overworld, 0.5, -63, 0.5);    // dunyanin dibinde
  zar = [olay(4)];
  kirdir(p, 4);
  ok(p.basliklar.length === 1, "dunyanin dibinde olay 5 hata atmadan gecer", iz(p));
}
{
  const { dim } = tasZemin();
  const a = __sim.oyuncu(dim, 0.5, 64, 0.5), b = __sim.oyuncu(dim, 2.5, 64, 0.5);
  kirdir(a, 3);
  kirdir(b, 1);
  ok(bos(a) && bos(b), "her oyuncunun sayaci ayri: 3 + 1 olay degil");
  kirdir(a, 1);
  ok(!bos(a) && bos(b), "4. blogu kirana olur, otekine degil");
}
{
  const { p } = tasZemin();
  kirdir(p, 3);
  __sim.ayril(p);
  __sim.katil(p);
  kirdir(p, 1);
  ok(bos(p), "oyundan cikan oyuncunun sayaci silinir");
}

// ------------------------------------------------- 2. derin bolge
// y=9'da 9x9 derin tas; oyuncu (0.5, 10, 0.5)'te.
function derinSahne(blok = KAYRAK, y = 9) {
  const b = __sim.yeniDunya();
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
    __sim.blok(b.overworld, x, y, z, blok);
    __sim.blok(b.overworld, x, 30, z, TAS);           // tavan: disari cikmak icin
  }
  return { b, dim: b.overworld, p: __sim.oyuncu(b.overworld, 0.5, y + 1, 0.5) };
}
const UYARI = "§4§lYou shouldn't be here";
const VIRUS = "§4§lVİRÜS OYUNU ELE GEÇİRDİ";
const uyariSayisi = (p) => p.basliklar.filter((t) => t === UYARI).length;
const virusSayisi = (p) => p.basliklar.filter((t) => t === VIRUS).length;
{
  const { p } = derinSahne();
  __sim.tick(1);
  ok(p.basliklar.join() === UYARI && p.sesler.join() === "mob.endermen.stare", "derinde ilk tick'te uyari ve enderman bakisi", iz(p));
  __sim.tick(138);
  ok(p.basliklar.length === 1 && !p.etkiler.length, "7 saniye dolmadan saldiri yok", iz(p));
  __sim.tick(1);
  ok(virusSayisi(p) === 1 && JSON.stringify(p.etkiler) === '[["blindness",160]]'
    && p.sesler.at(-1) === "ambient.cave" && p.mesajlar.join() === "§4[SYSTEM] §cVirüs oyunu ele geçirdi!",
    "7. saniyede 8 sn korluk, magara sesi, VIRUS yazisi ve sohbet mesaji", iz(p));
  __sim.tick(600);
  ok(p.basliklar.at(-1) === VIRUS && p.basliklar.length === 2, "saldiridan sonra 30 sn sessiz: VIRUS yazisinin ustune uyari binmez", iz(p));
  __sim.tick(1);
  ok(uyariSayisi(p) === 2, "30 sn sonra yeniden uyari", iz(p));
  __sim.tick(139);
  ok(virusSayisi(p) === 2, "ve 7 sn sonra yeniden saldiri", iz(p));
}
{
  const { p } = derinSahne(KAYRAK, 15);           // ayak y=16
  __sim.tick(200);
  ok(bos(p), "y=16'da (15'in ustu) hicbir sey olmaz", iz(p));
}
{
  const { p } = derinSahne(KAYRAK, 14);           // ayak y=15
  __sim.tick(1);
  ok(uyariSayisi(p) === 1, "y=15'te bolge baslar");
}
{
  const { p } = derinSahne(TAS);
  __sim.tick(200);
  ok(bos(p), "derinde ama tasin ustunde: hicbir sey olmaz", iz(p));
}
{
  const { p } = derinSahne("minecraft:deepslate_diamond_ore");
  __sim.tick(1);
  ok(uyariSayisi(p) === 1, "derin tas cevheri de bolge sayilir");
}
{
  const { p } = derinSahne();
  __sim.tick(1);
  p.location = { x: 0.5, y: 11.2, z: 0.5 };       // ziplarken: alti hava (DISARI_PAYI ortuyor)
  __sim.tick(5);
  p.location = { x: 0.5, y: 10, z: 0.5 };
  __sim.tick(5);
  ok(uyariSayisi(p) === 1, "ziplamak uyariyi yinelemez", iz(p));
}
{
  const { p } = derinSahne();
  __sim.tick(1);
  p.location = { x: 0.5, y: 31, z: 0.5 };         // kisa sure disarida (tavanin ustu)
  __sim.tick(99);
  p.location = { x: 0.5, y: 10, z: 0.5 };
  __sim.tick(10);
  ok(uyariSayisi(p) === 1, "5 sn'den kisa disarida kalmak sayaci sifirlamaz", iz(p));
  __sim.tick(129);
  ok(virusSayisi(p) === 1, "disarida gecen sure sayilmaz, saldiri bolgede 7 sn dolunca gelir", iz(p));
}
{
  const { p } = derinSahne();
  __sim.tick(1);
  p.location = { x: 0.5, y: 31, z: 0.5 };
  __sim.tick(100);
  p.location = { x: 0.5, y: 10, z: 0.5 };
  __sim.tick(1);
  ok(uyariSayisi(p) === 2, "5 sn disarida kalip donunce uyari bastan", iz(p));
}
{
  const { p } = derinSahne();
  p.mod = GameMode.Spectator;
  __sim.tick(200);
  ok(bos(p), "izleyici kipinde hicbir sey olmaz", iz(p));
}
{
  const { p } = derinSahne();
  p.mod = GameMode.Creative;
  __sim.tick(1);
  ok(uyariSayisi(p) === 1, "yaratici kipte de uyari gelir");
}
{
  const { b } = derinSahne();
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) __sim.blok(b.nether, x, 9, z, KAYRAK);
  const q = __sim.oyuncu(b.nether, 0.5, 10, 0.5);
  __sim.tick(200);
  ok(bos(q), "Nether'de bolge yok", iz(q));
}
{
  const b = __sim.yeniDunya();
  __sim.blok(b.overworld, 0, -64, 0, "minecraft:bedrock");
  const p = __sim.oyuncu(b.overworld, 0.5, -63, 0.5);
  const q = __sim.oyuncu(b.overworld, 40.5, 10, 0.5);
  const r = __sim.oyuncu(b.overworld, 0.5, -70, 0.5);    // boslukta dusuyor
  b.overworld.yuklenmemis.add("2,0");
  const once = uyarilar.length;
  __sim.tick(40);
  ok(uyarilar.length === once && bos(p) && bos(q) && bos(r), "dunyanin dibinde, boslukta ve yuklenmemis chunk'ta hata atmaz", uyarilar[once]);
}

// ------------------------------------------------- 3. Glitch boss
// End: y=60'ta 49x49 End tasi, ortada cikis cesmesi. Cesme: portal katmani
// y=62; iceride (dx2+dz2 <= 6) alti bedrock bos hucreler, disinda bedrock
// kenar; ortada y=61..65 bedrock sutun, y=64'te dort mesale.
function endSahne() {
  const b = __sim.yeniDunya();
  const e = b.the_end;
  for (let x = -24; x <= 24; x++) for (let z = -24; z <= 24; z++) __sim.blok(e, x, 60, z, "minecraft:end_stone");
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
    const d = x * x + z * z;
    if (d > 12.25) continue;
    __sim.blok(e, x, 61, z, "minecraft:bedrock");
    if (d > 6) __sim.blok(e, x, 62, z, "minecraft:bedrock");
  }
  for (let y = 61; y <= 65; y++) __sim.blok(e, 0, y, 0, "minecraft:bedrock");
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) __sim.blok(e, x, 64, z, "minecraft:torch");
  const p = __sim.oyuncu(e, 8.5, 61, 8.5);
  return { b, e, p };
}
const glitchler = (dim) => dim.getEntities({ type: "minecraft:warden", tags: [ETIKET] });
const ejderhalar = (dim) => dim.getEntities({ type: "minecraft:ender_dragon" });
const portalSayisi = (e) => { let n = 0; for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (__sim.oku(e, x, 62, z) === "minecraft:end_portal") n++; return n; };
const roarSayisi = (dim) => dim.sesler.filter(([s]) => s === "mob.warden.roar").length;
{
  const { e } = endSahne();
  const ej = __sim.varlik(e, "minecraft:ender_dragon", 20.3, 100, 0.7);
  __sim.tick(20);
  const g = glitchler(e);
  ok(g.length === 1 && g[0].nameTag === GLITCH_ADI, "ejderhanin yerine adli Glitch Warden dogar", g.map((w) => w.nameTag).join());
  ok(g[0] && g[0].konum.x === 20.5 && g[0].konum.y === 61 && g[0].konum.z === 0.5, "Glitch ejderhanin altinda, yerde dogar", JSON.stringify(g[0]?.konum));
  ok(ej.isValid, "ejderha Glitch'in durdugu gorulmeden kaldirilmaz");
  ok(roarSayisi(e) >= 1, "Glitch kukreyerek dogar", roarSayisi(e));
  __sim.tick(20);
  ok(!ej.isValid && ejderhalar(e).length === 0, "Glitch duruyorsa ejderha kaldirilir");
  __sim.tick(100);
  ok(glitchler(e).length === 1, "tek Glitch: her saniye yenisi dogmaz", glitchler(e).length);
  const w = glitchler(e)[0];
  const etkiler = w.etkiler.map(([a]) => a);
  ok(etkiler.filter((a) => a === "resistance").length >= 5 && etkiler.filter((a) => a === "speed").length >= 5
    && w.etkiler.every(([, s]) => s >= 20), "Glitch'e her saniye direnc ve hiz (bitmeden yenilenir)", JSON.stringify(w.etkiler.slice(0, 2)));
  const pc = (ad) => e.parcaciklar.filter(([a]) => a === ad).length;
  ok(pc("minecraft:basic_portal_particle") > 0 && pc("minecraft:redstone_ore_dust_particle") > 0,
    "Glitch'in cevresinde portal ve kiziltas parcaciklari");
  ok(__sim.oku(e, 20, 60, 0) === "minecraft:red_concrete" && __sim.oku(e, 20, 61, 0) === "minecraft:redstone_wire",
    "bastigi End tasi kana doner, ustune kan izi", __sim.oku(e, 20, 60, 0) + " " + __sim.oku(e, 20, 61, 0));
  __sim.tasi(w, 15.5, 61, 3.5);
  __sim.tick(5);
  ok(__sim.oku(e, 15, 60, 3) === "minecraft:red_concrete" && __sim.oku(e, 15, 61, 3) === "minecraft:redstone_wire", "iz yurudugu yerden surer");
  __sim.tasi(w, 1.5, 62, 1.5);                     // cesmenin icinde: alti bedrock
  __sim.tick(5);
  ok(__sim.oku(e, 1, 61, 1) === "minecraft:bedrock" && __sim.oku(e, 1, 62, 1) === "minecraft:air", "bedrock'a ve cesmeye kan dokulmez");
  const once = roarSayisi(e);
  __sim.tick(400);
  const r = roarSayisi(e) - once;
  ok(r >= 1 && r <= 3, "kukreme 10 saniyede bir, her tick'te degil", `20 sn'de ${r}`);
}
{
  const { e } = endSahne();
  for (let y = 61; y <= 80; y++) __sim.blok(e, 10, y, 10, "minecraft:obsidian");
  __sim.varlik(e, "minecraft:ender_dragon", 10.5, 100, 10.5);
  __sim.tick(20);
  const g = glitchler(e)[0];
  ok(g && g.konum.x === 0.5 && g.konum.y === 61 && g.konum.z === 6.5, "ejderha obsidyen sutunun ustundeyse Glitch cesmenin yaninda dogar", JSON.stringify(g?.konum));
}
{
  const { e } = endSahne();
  __sim.varlik(e, "minecraft:ender_dragon", 200, 100, 0);   // altinda bosluk
  __sim.tick(20);
  const g = glitchler(e)[0];
  ok(g && g.konum.x === 0.5 && g.konum.z === 6.5, "ejderha boslugun ustundeyse Glitch cesmenin yaninda dogar", JSON.stringify(g?.konum));
}
{
  const { e } = endSahne();
  const ej = __sim.varlik(e, "minecraft:ender_dragon", 20.5, 100, 0.5);
  __sim.tick(20);
  glitchler(e)[0].remove();                        // oyun hemen kaldirdi (dogamadi)
  __sim.tick(20);
  ok(ej.isValid, "Glitch dunyada kalmadiysa ejderha da kalir");
  ok(glitchler(e).length === 1, "ve Glitch yeniden denenir");
}
{
  const { e } = endSahne();
  __sim.zorluk(Difficulty.Peaceful);
  const ej = __sim.varlik(e, "minecraft:ender_dragon", 20.5, 100, 0.5);
  __sim.tick(40);
  ok(ej.isValid && glitchler(e).length === 0, "barisci zorlukta ejderha yerinde, Glitch yok");
}
{
  const b = __sim.yeniDunya();
  const o = b.overworld;
  for (let x = 18; x <= 22; x++) for (let z = -2; z <= 2; z++) __sim.blok(o, x, 63, z, "minecraft:grass_block");
  const ej = __sim.varlik(o, "minecraft:ender_dragon", 20.5, 90, 0.5);
  const bosta = __sim.varlik(o, "minecraft:ender_dragon", 300.5, 90, 0.5);
  __sim.tick(40);
  const g = glitchler(o);
  ok(g.length === 1 && g[0].konum.y === 64 && !ej.isValid && !bosta.isValid, "ust dunyadaki ejderhalar da Glitch olur", JSON.stringify(g.map((w) => w.konum)));
  __sim.tick(20);
  ok(__sim.oku(o, 20, 63, 0) === "minecraft:grass_block" && __sim.oku(o, 20, 64, 0) === "minecraft:air", "End tasi olmayan yere kan dokulmez");
}
{
  const b = __sim.yeniDunya();
  const ej = __sim.varlik(b.overworld, "minecraft:ender_dragon", 300.5, 90, 0.5);  // altinda hic blok yok
  __sim.tick(40);
  ok(ej.isValid && glitchler(b.overworld).length === 0, "ust dunyada yer yoksa ejderha yerinde kalir");
}

// Gomulme: Warden 60 sn bir sey duymazsa gomulur; Glitch ayni yerde, ayni canla yenilenir.
{
  const { e } = endSahne();
  __sim.varlik(e, "minecraft:ender_dragon", 20.5, 100, 0.5);
  __sim.tick(40);
  const w = glitchler(e)[0];
  w.can = 123;
  __sim.tasi(w, 12.5, 61, 4.5);
  __sim.tetikle(w, "on_digging_event");
  const g = glitchler(e);
  ok(!w.isValid && g.length === 1 && g[0] !== w, "gomulmeye baslayan Glitch yenisiyle degisir");
  ok(g[0]?.can === 123 && g[0]?.nameTag === GLITCH_ADI && g[0]?.konum.x === 12.5 && g[0]?.konum.z === 4.5, "yenisi ayni yerde, ayni canla, ayni adla", JSON.stringify([g[0]?.can, g[0]?.konum]));
  const siradan = __sim.varlik(e, "minecraft:warden", 5.5, 61, 15.5);
  __sim.tetikle(siradan, "on_digging_event");
  ok(siradan.isValid && glitchler(e).length === 1, "siradan Warden'in gomulmesine karisilmaz");
  __sim.tetikle(g[0], "minecraft:emerged");
  ok(g[0].isValid, "baska olaylar Glitch'i degistirmez");
}

// Olum: End'de olen Glitch cikis portalini acar.
{
  const { b, e, p } = endSahne();
  const q = __sim.oyuncu(b.overworld, 0.5, 64, 0.5);
  __sim.blok(e, 1, 62, 1, "minecraft:torch");      // oyuncunun cesmeye koydugu bir sey
  __sim.varlik(e, "minecraft:ender_dragon", 20.5, 100, 0.5);
  __sim.tick(40);
  __sim.oldur(glitchler(e)[0]);
  ok(portalSayisi(e) === 19 && __sim.oku(e, 1, 62, 1) === "minecraft:torch" && __sim.oku(e, 0, 62, 0) === "minecraft:bedrock",
    "Glitch olunce cesme portalla dolar (oyuncunun koydugu yerinde kalir)", `${portalSayisi(e)} portal`);
  ok(p.mesajlar.some((m) => m.includes("portal")) && bos(q), "End'deki oyuncuya haber verilir, otekine degil", iz(p));
  ok(__sim.ozellikler().size === 0, "portal acilinca bekleyen istek silinir");
  __sim.varlik(e, "minecraft:ender_dragon", 20.5, 100, 0.5);   // oyun yeni ejderha dogurdu
  __sim.tick(40);
  __sim.oldur(glitchler(e)[0]);
  ok(portalSayisi(e) === 19 && __sim.ozellikler().size === 0, "portal zaten aciksa ikinci olum de istegi kapatir");
}
{
  const { e } = endSahne();
  __sim.varlik(e, "minecraft:ender_dragon", 20.5, 100, 0.5);
  __sim.tick(40);
  const w = glitchler(e)[0];
  e.yuklenmemis.add("0,0"); e.yuklenmemis.add("-1,0"); e.yuklenmemis.add("0,-1"); e.yuklenmemis.add("-1,-1");
  __sim.oldur(w);
  ok(portalSayisi(e) === 0 && __sim.ozellikler().size === 1, "cesme yuklu degilse istek bekler");
  e.yuklenmemis.clear();
  __sim.tick(20);
  ok(portalSayisi(e) === 20 && __sim.ozellikler().size === 0, "cesme yuklenince portal acilir", `${portalSayisi(e)} portal`);
}
{
  const { e } = endSahne();
  const w = __sim.varlik(e, "minecraft:warden", 5.5, 61, 5.5);
  w.etiketler.add(ETIKET);                          // kayittan yuklenen Glitch
  __sim.tick(5);
  __sim.oldur(w);
  ok(portalSayisi(e) === 20, "kayittan yuklenen Glitch olunce de portal acilir");
}
{
  const { e } = endSahne();
  __sim.oldur(__sim.varlik(e, "minecraft:warden", 5.5, 61, 5.5));
  __sim.tick(20);
  ok(portalSayisi(e) === 0 && __sim.ozellikler().size === 0, "siradan Warden'in olumu portal acmaz");
}
{
  const b = __sim.yeniDunya();
  for (let x = 18; x <= 22; x++) for (let z = -2; z <= 2; z++) __sim.blok(b.overworld, x, 63, z, "minecraft:grass_block");
  __sim.varlik(b.overworld, "minecraft:ender_dragon", 20.5, 90, 0.5);
  __sim.tick(40);
  __sim.oldur(glitchler(b.overworld)[0]);
  ok(__sim.ozellikler().size === 0, "ust dunyada olen Glitch End portali istemez");
}

ok(uyarilar.length === 0, "senaryolar boyunca betik hic hata yutmadi", uyarilar[0]);
rapor();

function rapor() {
  for (const k of kalan) console.log("  GECMEDI: " + k);
  console.log(`sim: ${gecen} gecti, ${kalan.length} gecmedi`);
  process.exit(kalan.length ? 1 : 0);
}
