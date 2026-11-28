// Betigi Minecraft olmadan CALISTIRIR: kural gercekten tarif edildigi gibi mi?
//
//     node olumcul-yesil/tools/sim.mjs [main.js yolu]
//
// Yol verilmezse derlenmis paketteki betigi kosar (once build.py). Mutasyon
// denetimi (mutations.mjs) bozulmus bir kopyanin yolunu verir.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
// Arguman: paket adi (yesil, gri) ya da bir main.js yolu. Verilmezse yesil.
const ARG = process.argv[2] ?? "yesil";
const SRC = /^[a-z]+$/.test(ARG) ? join(HERE, "..", `olumcul_${ARG}_BP`, "scripts", "main.js") : ARG;
const SAHTE = pathToFileURL(join(HERE, "fake-server.mjs")).href;

// Betik "@minecraft/server"i ice aktarir; kopyada onu taklide yonlendir.
const js = readFileSync(SRC, "utf8");
if (!js.includes('from "@minecraft/server"')) throw new Error("ice aktarma satiri bulunamadi");
const gecici = mkdtempSync(join(tmpdir(), "olumcul-yesil-"));
const KOPYA = join(gecici, "main.mjs");
writeFileSync(KOPYA, js.replace('from "@minecraft/server"', `from "${SAHTE}"`));

const { __sim, GameMode } = await import(SAHTE);
const RENK = JSON.parse(js.match(/const RENK = (\{[\s\S]*?\n\});/)[1]);
const YESIL = RENK.bloklar;

let gecen = 0;
const kalan = [];
function ok(kosul, ad, ayrinti = "") {
  if (kosul) gecen++; else kalan.push(ad + (ayrinti ? " — " + ayrinti : ""));
}

const uyarilar = [];
console.warn = (m) => uyarilar.push(String(m));

let yukleme = null;
try { await import(pathToFileURL(KOPYA).href); } catch (e) { yukleme = e; }
rmSync(gecici, { recursive: true });
ok(!yukleme, "betik modul olarak yukleniyor", yukleme && String(yukleme.stack).split("\n")[0]);
if (yukleme) rapor();

const KORUMA = 60;        // main.js ile ayni: dogunca 3 saniye
const TAS = "minecraft:stone";

// Sayac ilk hareketle baslar: oyuncu dogdugu yerde bir tick gorulur, sonra
// basini cevirir. Bundan sonraki KORUMA tick'i koruma suresidir.
const YERLESME = 20;      // main.js ile ayni: durus dogustan 1 sn sonra kaydedilir
function kipirdat(p) {
  __sim.tick(YERLESME + 1);
  p.bakis = { x: 0, y: p.bakis.y + 10 };
}

// Zemini y=63'te tas olan, oyuncusu (0.5, 64, 0.5)'te duran ve korumasi
// saymaya baslamis dunya.
function sahne(ek = () => {}) {
  const dim = __sim.yeniDunya();
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) __sim.blok(dim, x, 63, z, TAS);
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  ek(dim, p);
  kipirdat(p);
  return { dim, p };
}
// Korumayi gecir, sonra bir saniye daha oyna.
function korumadanSonra() { __sim.tick(KORUMA + 20); }
// Yere dusen esyalar: "kimlik x adet", sirali.
const dusenler = (dim) => dim.dusenler.map((d) => `${d.typeId}x${d.amount}`).sort().join(" ");

// ------------------------------------------------- gri paket
// Motor ayni; yesil icin asagidaki butun senaryolar kosar. Gri icin tablonun
// dogru baglandigi sinanir: gri oldurur, yesil oldurmez, duyuru "griye" der.
if (RENK.ad === "gri") {
  const T = "minecraft:orange_concrete";
  // Zemini turuncu (gri degil) olan, oyuncusu korumasi saymaya baslamis dunya.
  const sahneGri = (ek = () => {}) => {
    const dim = __sim.yeniDunya();
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) __sim.blok(dim, x, 63, z, T);
    const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
    ek(dim, p);
    __sim.tick(21); p.bakis = { x: 0, y: 10 };
    return { dim, p };
  };
  { const { p } = sahneGri(); __sim.tick(100); ok(!p.olu, "gri: turuncunun ustunde yasar"); }
  {
    const { p } = sahneGri((dim) => __sim.blok(dim, 0, 63, 0, "minecraft:stone"));
    __sim.tick(100);
    ok(p.olu, "gri: tasin ustunde olur");
    const m = JSON.stringify(__sim.mesajlar[0] ?? "");
    ok(m.includes("griye dokundu") && m.includes("tile.stone.name"), "gri: duyuru 'griye dokundu' der", m);
  }
  { const { p } = sahneGri((dim) => __sim.blok(dim, 0, 63, 0, "minecraft:grass_block")); __sim.tick(100); ok(!p.olu, "gri: cim oldurmez"); }
  {
    const { dim, p } = sahneGri((dim) => __sim.blok(dim, 0, 64, 0, "minecraft:water"));
    dim.biyom = () => "minecraft:swampland";
    __sim.tick(100);
    ok(!p.olu, "gri: bataklik suyu oldurmez");
  }
  // Moblar koruma bittikten sonra gelir (koruma surerken bolgeden kaldirilirlar).
  { const { dim, p } = sahneGri(); __sim.tick(100); __sim.mob(dim, "minecraft:skeleton", 1.0, 64, 0.5); __sim.tick(2); ok(p.olu, "gri: iskelete degmek oldurur"); }
  { const { dim, p } = sahneGri(); __sim.tick(100); __sim.mob(dim, "minecraft:zombie", 1.0, 64, 0.5); __sim.tick(2); ok(!p.olu, "gri: zombi oldurmez"); }
  {
    const dim = __sim.yeniDunya();
    const iskelet = __sim.mob(dim, "minecraft:skeleton", 1.0, 64, 0.5), zombi = __sim.mob(dim, "minecraft:zombie", 2.0, 64, 0.5);
    const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
    __sim.dogur(p, true);
    __sim.tick(12);
    ok(iskelet.kaldirildi && !zombi.kaldirildi, "gri: dogulan bolgeden iskelet kaldirilir, zombi kalir");
  }
  {
    // Evcil kurt ve dogal gri koyun silinmez; yabani kurt kaldirilir.
    const dim = __sim.yeniDunya();
    for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) __sim.blok(dim, x, 63, z, "minecraft:dirt");
    const evcil = __sim.mob(dim, "minecraft:wolf", 1.5, 64, 0.5); evcil.evcil = true;
    const koyun = __sim.mob(dim, "minecraft:sheep", 0.5, 64, 2.5); koyun.yun = 8;
    const yabani = __sim.mob(dim, "minecraft:wolf", -2.5, 64, 0.5);
    const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
    __sim.dogur(p, true);
    __sim.tick(12);
    const disarida = (m) => Math.hypot(m.location.x - 0.5, m.location.z - 0.5) > 6.5;
    ok(!evcil.kaldirildi && !koyun.kaldirildi && disarida(evcil) && disarida(koyun) && yabani.kaldirildi,
       "gri: evcil kurt ve gri koyun silinmez, tasinir", `kurt ${evcil.kaldirildi}, koyun ${koyun.kaldirildi}`);
  }
  {
    // Tasin icinde dogan oyuncu: daire dosenir, ustundeki tas temizlenir.
    const dim = __sim.yeniDunya();
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) for (let y = 63; y <= 66; y++) __sim.blok(dim, x, y, z, "minecraft:stone");
    const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
    __sim.dogur(p, true);
    __sim.tick(21);
    ok(__sim.oku(dim, 3, 63, 0) === T && __sim.oku(dim, 3, 65, 0) === "minecraft:air", "gri: dogulan yerde tas turuncuya doner, ustu acilir");
    ok(p.ozellikler.has("olumcul_gri:yuva") && !p.ozellikler.has("olumcul_yesil:yuva"), "gri: yuva kendi adiyla saklanir");
    ok(p.envanter.includes("minecraft:wooden_shovel") && p.envanter.filter((e) => e === "minecraft:oak_planks").length === 5, "gri: baslangic esyalari verilir");
  }
  const olmeyen = [];
  for (const [kimlik, sekil] of Object.entries(RENK.bloklar)) {
    const { p } = sahneGri((dim) => __sim.blok(dim, 0, sekil === "dolu" ? 63 : 64, 0, kimlik));
    __sim.tick(100);
    if (!p.olu) olmeyen.push(kimlik);
  }
  for (const kimlik of Object.keys(RENK.moblar)) {
    const { dim, p } = sahneGri();
    __sim.tick(100);
    __sim.mob(dim, kimlik, 0.5, 64, 0.5);
    __sim.tick(2);
    if (!p.olu) olmeyen.push(kimlik);
  }
  {
    const { p } = sahneGri((dim) => { __sim.blok(dim, 0, 63, 0, "minecraft:stone"); __sim.blok(dim, 0, 64, 0, "minecraft:snow_layer"); });
    __sim.tick(100);
    ok(!p.olu, "gri: ustu karli tasin ustunde durmak: yasar");
  }
  {
    const { p } = sahneGri((dim) => { __sim.blok(dim, 1, 64, 0, "minecraft:stone"); __sim.blok(dim, 1, 65, 0, "minecraft:snow_layer"); });
    p.location = { x: 0.7, y: 64, z: 0.5 };
    __sim.tick(100);
    ok(p.olu, "gri: ustu karli tasa yandan yaslanmak: olur");
  }
  for (const [yun, olur, ad] of [[8, true, "gri: acik gri koyuna degmek: olur"], [0, false, "gri: beyaz koyun oldurmez"]]) {
    const { dim, p } = sahneGri();
    __sim.tick(100);
    __sim.mob(dim, "minecraft:sheep", 0.5, 64, 0.5).yun = yun;
    __sim.tick(2);
    ok(p.olu === olur, ad);
  }
  {
    // Bolgedeki ocak, huni ve firlatici kalkar ama icindekiler kalir.
    const dim = __sim.yeniDunya();
    __sim.kap(dim, 1, 64, 0, "minecraft:furnace", [["minecraft:iron_ingot", 7]]);
    __sim.kap(dim, 2, 64, 0, "minecraft:hopper", [["minecraft:diamond", 2]]);
    __sim.kap(dim, 3, 63, 0, "minecraft:dispenser", [["minecraft:arrow", 30]]);
    const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
    __sim.dogur(p, true);
    __sim.tick(21);
    ok(__sim.oku(dim, 1, 64, 0) === "minecraft:air" && __sim.oku(dim, 3, 63, 0) === T, "gri: bolgedeki ocak kalkar, zemindeki firlatici turuncuya doner");
    ok(dim.yitenEsya === 0 && dusenler(dim) === "minecraft:arrowx30 minecraft:diamondx2 minecraft:iron_ingotx7",
       "gri: ocagin, huninin, firlaticinin icindekiler yere dokulur", `${dim.yitenEsya} yigin yitti; ${dusenler(dim)}`);
  }
  ok(Object.keys(RENK.bloklar).length >= 100 && Object.keys(RENK.moblar).length >= 10, "gri: listeler dolu");
  ok(olmeyen.length === 0, "gri: listedeki her blok ve mob oldurur", olmeyen.join(", "));
  ok(uyarilar.length === 0, "gri: betik hic hata yutmadi", uyarilar[0]);
  rapor();
}

// ------------------------------------------------- 2. degmeyen olmez
{
  const { p } = sahne((dim) => __sim.blok(dim, 2, 63, 0, "minecraft:grass_block"));
  korumadanSonra();
  ok(!p.olu, "tasin ustunde, cim iki blok otede: yasar");
  ok(p.esyaSayisi() === 5, "yasayanin esyalarina dokunulmaz", `kalan ${p.esyaSayisi()}`);
  ok(p.envanter.includes("minecraft:oak_leaves"), "envanterdeki yaprak oldurmez, yerinde durur");
}
{
  // Yandaki cim blogu ayak hizasinda, ama oyuncu ona yaslanmiyor (0.2 bosluk):
  // uzanip kazabilir.
  const { p } = sahne((dim) => __sim.blok(dim, 1, 64, 0, "minecraft:grass_block"));
  korumadanSonra();
  ok(!p.olu, "bitisik cim bloguna yaslanmadan durmak: yasar");
}

// ------------------------------------------------- 3. degen olur, esya dusmez
{
  const { p } = sahne((dim) => __sim.blok(dim, 0, 63, 0, "minecraft:grass_block"));
  __sim.tick(KORUMA - 1);
  ok(!p.olu, "cimin ustunde, koruma surerken: yasar");
  ok(p.eylemCubugu.some((m) => /Koruma: §f[123] sn/.test(m)), "koruma surerken geri sayim gosterilir", JSON.stringify(p.eylemCubugu.slice(-2)));
  ok(!p.eylemCubugu.some((m) => m.includes("uzakla")), "'uzaklas' diye ayri bir sure yok");
  __sim.tick(2);
  ok(p.olu, "cimin ustunde, koruma bitince: olur");
  ok(p.olumAninda === 5 && p.esyaSayisi() === 5, "esyalara dokunulmaz: oyun onlari olunen yere dusurur", `olurken ${p.olumAninda}, sonra ${p.esyaSayisi()} esya`);
  ok(!JSON.stringify(__sim.mesajlar[0] ?? "").includes("silindi"), "duyuru 'silindi' demez");
  ok(__sim.mesajlar.length === 1, "olum bir kez duyurulur", `${__sim.mesajlar.length} mesaj`);
  const m = JSON.stringify(__sim.mesajlar[0] ?? "");
  ok(m.includes("tile.grass_block.name") && m.includes(p.name), "duyuru kimi ve hangi blogu soyler", m);
  __sim.tick(100);
  ok(__sim.mesajlar.length === 1, "olu oyuncu yeniden oldurulmez", `${__sim.mesajlar.length} mesaj`);

  // Yeniden dogunca yine koruma, sonra yine kural.
  __sim.dogur(p);
  // Oyun, oyuncuyu dogustan hemen sonra dogma noktasina tasir: bu hareket degil.
  __sim.tick(3);
  p.location = { x: 0.5, y: 64, z: 0.4 };
  p.bakis = { x: 0, y: 90 };
  __sim.tick(KORUMA + 100);
  ok(!p.olu, "yeniden dogan oyuncu kipirdamadan sayac baslamaz (ekran yuklenirken olmez)");
  ok(p.eylemCubugu.at(-1).includes("hareket edince"), "beklerken ne bekledigi yazar", p.eylemCubugu.at(-1));
  kipirdat(p);
  __sim.tick(KORUMA - 1);
  ok(!p.olu, "yeniden dogunca koruma yeniden baslar");
  __sim.tick(2);
  ok(!p.olu, "dogdugu cim turuncuya dondugu icin koruma bitince yasar");
}
{
  const { p } = sahne((dim) => __sim.blok(dim, 1, 64, 0, "minecraft:oak_leaves"));
  p.location = { x: 0.7, y: 64, z: 0.5 };            // yaprak duvarina yaslandi
  korumadanSonra();
  ok(p.olu, "yaprak duvarina yaslanmak: olur");
}
{
  const { p } = sahne((dim) => __sim.blok(dim, 0, 66, 0, "minecraft:oak_leaves"));
  p.location = { x: 0.5, y: 64.2, z: 0.5 };          // ziplayinca basi yapraga degdi (64.2 + 1.8 = 66)
  korumadanSonra();
  ok(p.olu, "basini yapraga carpmak: olur");
}
{
  const { p } = sahne((dim) => __sim.blok(dim, 0, 66, 0, "minecraft:oak_leaves"));
  korumadanSonra();
  ok(!p.olu, "iki blok yukaridaki yapragin altinda durmak: yasar");
}
{
  // Ayni yapragin altinda 0.3 yukseldi: ayakta olsa basi degerdi (64.3 + 1.8),
  // egildigi icin boyu 1.5 ve degmiyor.
  const { p } = sahne((dim) => __sim.blok(dim, 0, 66, 0, "minecraft:oak_leaves"));
  p.location = { x: 0.5, y: 64.3, z: 0.5 };
  p.isSneaking = true;
  korumadanSonra();
  ok(!p.olu, "egilen oyuncunun boyu kisalir: basi yapraga degmez");
}

{
  // Basini cevirmeden yuruyen oyuncunun da sayaci baslar.
  const dim = __sim.yeniDunya();
  for (let x = -3; x <= 3; x++) __sim.blok(dim, x, 63, 0, "minecraft:grass_block");
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  __sim.tick(YERLESME + 1);
  p.location = { x: 1.5, y: 64, z: 0.5 };
  __sim.tick(KORUMA + 20);
  ok(p.olu, "yurumek de sayaci baslatir");
}

// ------------------------------------------------- 3b. kar ortusu
{
  // Ustune kar yagmis cim beyaz gorunur: ustunde durmak da yanina yaslanmak da serbest.
  const { p } = sahne((dim) => { __sim.blok(dim, 0, 63, 0, "minecraft:grass_block"); __sim.blok(dim, 0, 64, 0, "minecraft:snow_layer"); });
  korumadanSonra();
  ok(!p.olu, "karli cimin ustunde durmak: yasar");
}
{
  const { p } = sahne((dim) => { __sim.blok(dim, 1, 64, 0, "minecraft:grass_block"); __sim.blok(dim, 1, 65, 0, "minecraft:snow_layer"); });
  p.location = { x: 0.7, y: 64, z: 0.5 };
  korumadanSonra();
  ok(!p.olu, "karli cim bloguna yandan yaslanmak: yasar (yanlari da beyaz)");
}
{
  // Yaprak karlaninca yanlari yesil kalir: ustune basilir, yanina yaslanilmaz.
  const { p } = sahne((dim) => { __sim.blok(dim, 0, 63, 0, "minecraft:oak_leaves"); __sim.blok(dim, 0, 64, 0, "minecraft:snow_layer"); });
  korumadanSonra();
  ok(!p.olu, "ustu karli yapragin ustunde durmak: yasar");
}
{
  const { p } = sahne((dim) => { __sim.blok(dim, 1, 64, 0, "minecraft:oak_leaves"); __sim.blok(dim, 1, 65, 0, "minecraft:snow_layer"); });
  p.location = { x: 0.7, y: 64, z: 0.5 };
  korumadanSonra();
  ok(p.olu, "ustu karli yapraga yandan yaslanmak: olur (yani yesil)");
}
{
  // Kar bir yanindaki blogun ustundeyse bu blogu ortmez.
  const { p } = sahne((dim) => { __sim.blok(dim, 0, 63, 0, "minecraft:grass_block"); __sim.blok(dim, 1, 64, 0, "minecraft:snow_layer"); });
  korumadanSonra();
  ok(p.olu, "karsiz cim, yaninda kar olsa da: olur");
}

// ------------------------------------------------- 4. bitkiler ve yassi bloklar
{
  const { p } = sahne((dim) => __sim.blok(dim, 0, 64, 0, "minecraft:short_grass"));
  korumadanSonra();
  ok(p.olu, "kisa otun icinde durmak: olur");
}
{
  const { p } = sahne((dim) => __sim.blok(dim, 1, 64, 0, "minecraft:short_grass"));
  p.location = { x: 0.7, y: 64, z: 0.5 };            // otun hucresine sifir: degmiyor
  korumadanSonra();
  ok(!p.olu, "kisa otun yaninda durmak: yasar");
}
{
  const { p } = sahne((dim) => __sim.blok(dim, 0, 64, 0, "minecraft:carrots"));
  korumadanSonra();
  ok(p.olu, "havuc tarlasina basmak: olur");
}
{
  const { p } = sahne((dim) => __sim.blok(dim, 0, 64, 0, "minecraft:waterlily"));
  p.location = { x: 0.5, y: 64.09375, z: 0.5 };      // niluferin ustunde
  korumadanSonra();
  ok(p.olu, "nilufer yapragina basmak: olur");
}
{
  const { p } = sahne((dim) => __sim.blok(dim, 0, 64, 0, "minecraft:waterlily"));
  p.location = { x: 0.5, y: 64.5, z: 0.5 };          // ustunden ziplarken, yarim blok yukarida
  korumadanSonra();
  ok(!p.olu, "niluferin yarim blok ustunde olmak: yasar");
}

// ------------------------------------------------- 5. bataklik suyu
{
  const { dim, p } = sahne((dim) => __sim.blok(dim, 0, 64, 0, "minecraft:water"));
  dim.biyom = () => "minecraft:swampland";
  korumadanSonra();
  ok(p.olu, "bataklik suyuna girmek: olur");
  ok(JSON.stringify(__sim.mesajlar[0] ?? "").includes("bataklık suyu"), "duyuru bataklik suyu der");
}
{
  const { dim, p } = sahne((dim) => __sim.blok(dim, 0, 64, 0, "minecraft:flowing_water"));
  dim.biyom = () => "minecraft:mangrove_swamp";
  korumadanSonra();
  ok(p.olu, "mangrov batakliginda akan suya girmek: olur");
}
{
  const { dim, p } = sahne((dim) => __sim.blok(dim, 0, 64, 0, "minecraft:water"));
  dim.biyom = () => "minecraft:river";
  korumadanSonra();
  ok(!p.olu, "nehir suyuna girmek: yasar (su yalniz bataklikta yesil)");
}
{
  // Bataklikta, suyun hemen ustundeki tahtada: su ayaginin altinda, degmiyor.
  const { dim, p } = sahne((dim) => __sim.blok(dim, 0, 63, 0, "minecraft:water"));
  dim.biyom = () => "minecraft:swampland";
  korumadanSonra();
  ok(!p.olu, "bataklik suyunun kiyisinda/ustunde durmak: yasar");
}

// ------------------------------------------------- 6. oyun modu ve durum
{
  const { p } = sahne((dim) => __sim.blok(dim, 0, 63, 0, "minecraft:grass_block"));
  p.mod = GameMode.Creative;
  korumadanSonra();
  ok(!p.olu && p.esyaSayisi() === 5, "yaratici modda cimde durmak: yasar, esyalar durur");
  // Koruma yalniz dogusta var: hayatta kalmaya gecer gecmez olur.
  p.mod = GameMode.Survival;
  __sim.tick(1);
  ok(p.olu, "yaraticidan hayatta kalmaya gecince koruma yok: cimdeyse hemen olur");
}
{
  const { p } = sahne((dim) => __sim.blok(dim, 0, 63, 0, "minecraft:grass_block"));
  p.mod = GameMode.Adventure;
  korumadanSonra();
  ok(p.olu, "macera modunda da kural isler");
}
{
  // Ayrilan oyuncunun kaydi silinir: geri gelince dogmus gibi korunur.
  const { p } = sahne((dim) => __sim.blok(dim, 0, 63, 0, "minecraft:grass_block"));
  __sim.tick(KORUMA - 5);
  __sim.ayril(p);
  __sim.tick(50);
  ok(!p.olu, "ayrilan oyuncu denetlenmez");
}

{
  // Iskelet vurdu, oyuncu cimin ustunde olu yatiyor: esyalarina ve sohbete dokunulmaz.
  const { p } = sahne((dim) => __sim.blok(dim, 0, 63, 0, "minecraft:grass_block"));
  __sim.tick(KORUMA - 5);
  __sim.baskaOlum(p);
  __sim.tick(100);
  ok(__sim.mesajlar.length === 0, "baska nedenle olen icin duyuru cikmaz", `${__sim.mesajlar.length} mesaj`);
}
{
  // Ayni durum, ama olum olayi betigin denetiminden SONRA geliyor.
  const { p } = sahne((dim) => __sim.blok(dim, 0, 63, 0, "minecraft:grass_block"));
  p.location = { x: 0.5, y: 66, z: 0.5 };            // havada: yesile degmiyor
  korumadanSonra();
  p.location = { x: 0.5, y: 64, z: 0.5 };            // dustu, oldu, cimde yatiyor
  __sim.baskaOlum(p, 2);
  __sim.tick(50);
  ok(__sim.mesajlar.length === 0, "olum olayi gec gelse de olu icin duyuru cikmaz", `${__sim.mesajlar.length} mesaj`);
  ok(p.esyaSayisi() === 5, "baska nedenle olenin esyalarina da dokunulmaz", `kalan ${p.esyaSayisi()}`);
}

{
  // Tekneyle cimin ustune cikti: oturdugu icin govdesi cime ve ota gomuluyor,
  // ama degen tekne. Inince kural isler.
  const { p } = sahne((dim) => {
    __sim.blok(dim, 0, 63, 0, "minecraft:grass_block");
    __sim.blok(dim, 0, 64, 0, "minecraft:short_grass");
  });
  p.binek = { typeId: "minecraft:boat" };
  korumadanSonra();
  ok(!p.olu, "teknedeyken cimin ustunde: yasar");
  p.binek = null;
  __sim.tick(1);
  ok(p.olu, "tekneden cime inince: olur");
}

// ------------------------------------------------- 6a. moblar
// Mob, koruma bittikten SONRA gelir: koruma surerken bolgedeki olumcul moblar
// kaldiriliyor (asagida ayrica sinanir).
function sahneMob(ek) {
  const s = sahne();
  korumadanSonra();
  ek(s.dim, s.p);
  return s;
}
{
  const { p } = sahneMob((dim) => __sim.mob(dim, "minecraft:zombie", 1.05, 64, 0.5));   // kutular degiyor: 0.8 ile 0.75
  korumadanSonra();
  ok(p.olu, "zombiye degmek: olur");
  const m = JSON.stringify(__sim.mesajlar[0] ?? "");
  ok(m.includes("entity.zombie.name") && m.includes("yeşile dokundu"), "duyuru hangi moba dokundugunu soyler", m);
}
{
  const { p } = sahneMob((dim) => __sim.mob(dim, "minecraft:zombie", 2.5, 64, 0.5));
  korumadanSonra();
  ok(!p.olu, "zombi iki blok otede: yasar");
}
{
  const { p } = sahneMob((dim) => __sim.mob(dim, "minecraft:zombie", 0.5, 66.5, 0.5));  // basinin 0.7 ustunde
  korumadanSonra();
  ok(!p.olu, "zombi basinin ustunde, degmiyor: yasar");
}
{
  const { p } = sahneMob((dim) => { __sim.mob(dim, "minecraft:cow", 0.5, 64, 0.5); __sim.mob(dim, "minecraft:skeleton", 0.5, 64, 0.5); });
  korumadanSonra();
  ok(!p.olu, "yesil olmayan moba (inek, iskelet) degmek: yasar");
}
{
  // Koyun: yalniz yunu yesilse ve kirkilmamissa.
  for (const [yun, kirkik, olur, ad] of [[13, false, true, "yesil koyuna degmek: olur"], [5, false, true, "acik yesil koyuna degmek: olur"],
       [0, false, false, "beyaz koyuna degmek: yasar"], [7, false, false, "gri koyuna degmek (yesil pakette): yasar"],
       [13, true, false, "kirkilmis yesil koyuna degmek: yasar"]]) {
    const { p } = sahneMob((dim) => { const k = __sim.mob(dim, "minecraft:sheep", 0.5, 64, 0.5); k.yun = yun; k.kirkik = kirkik; });
    korumadanSonra();
    ok(p.olu === olur, ad);
  }
}
{
  // Kaplumbaga alcak (0.4): yaninda durana deger, ustunden ziplayana degmez.
  const { p } = sahneMob((dim) => __sim.mob(dim, "minecraft:turtle", 0.5, 64, 0.5));
  p.location = { x: 0.5, y: 64.6, z: 0.5 };
  korumadanSonra();
  ok(!p.olu, "kaplumbaganin ustunden ziplarken: yasar");
  p.location = { x: 0.5, y: 64.3, z: 0.5 };
  __sim.tick(1);
  ok(p.olu, "kaplumbaganin ustune inince: olur");
}
{
  // Teknedeki oyuncuya zombi degerse arada bir sey yok: olur.
  const { p } = sahneMob((dim) => __sim.mob(dim, "minecraft:zombie", 0.9, 64, 0.5));
  p.binek = { typeId: "minecraft:boat" };
  korumadanSonra();
  ok(p.olu, "teknedeyken zombi degerse: olur");
}
{
  const olmeyen = [];
  for (const kimlik of Object.keys(RENK.moblar)) {
    const { p } = sahneMob((dim) => __sim.mob(dim, kimlik, 0.5, 64, 0.5));
    korumadanSonra();
    if (!p.olu) olmeyen.push(kimlik);
  }
  ok(Object.keys(RENK.moblar).length >= 7, "yesil mob listesi dolu");
  ok(olmeyen.length === 0, "listedeki her moba degen olur", olmeyen.join(", "));
}

{
  // Dogulan yerde bekleyen zombi kaldirilir; inek ve uzaktaki zombi kalir.
  const dim = __sim.yeniDunya();
  for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) __sim.blok(dim, x, 63, z, TAS);
  const yakin = __sim.mob(dim, "minecraft:zombie", 0.9, 64, 0.5);
  const kenar = __sim.mob(dim, "minecraft:creeper", 5.5, 64, 0.5);
  const inek = __sim.mob(dim, "minecraft:cow", 1.5, 64, 0.5);
  const uzak = __sim.mob(dim, "minecraft:zombie", 9.5, 64, 0.5);
  const yukari = __sim.mob(dim, "minecraft:zombie", 0.5, 75, 0.5);
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  __sim.dogur(p, true);
  __sim.tick(12);
  ok(yakin.kaldirildi && kenar.kaldirildi, "dogulan bolgedeki olumcul moblar kaldirilir");
  ok(!inek.kaldirildi, "bolgedeki baska moblara dokunulmaz");
  ok(!uzak.kaldirildi && !yukari.kaldirildi, "bolgenin disindaki (uzak, cok yukarida) zombiye dokunulmaz");
  // Oyuncu beklerken bolgeye giren zombi de kaldirilir.
  const giren = __sim.mob(dim, "minecraft:zombie", 2.5, 64, 0.5);
  __sim.tick(40);
  ok(giren.kaldirildi && !p.olu, "koruma surerken bolgeye giren zombi kaldirilir");
  // Koruma bitince artik kaldirilmaz: degerse oldurur.
  p.bakis = { x: 0, y: 20 };
  korumadanSonra();
  const sonra = __sim.mob(dim, "minecraft:zombie", 0.9, 64, 0.5);
  __sim.tick(15);
  ok(!sonra.kaldirildi && p.olu, "koruma bitince bolgeye giren zombi kalir ve oldurur");
}
{
  // Dogar dogmaz kosan oyuncu: bolge DOGDUGU yere dosenir, kostugu yere degil.
  const dim = __sim.yeniDunya();
  for (let x = -14; x <= 14; x++) for (let z = -8; z <= 8; z++) __sim.blok(dim, x, 63, z, "minecraft:grass_block");
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  __sim.dogur(p, true);
  for (let i = 1; i <= 25; i++) { p.location = { x: 0.5 + i * 0.28, y: 64, z: 0.5 }; __sim.tick(1); }   // ~7 blok kostu
  const T = "minecraft:orange_concrete";
  ok(__sim.oku(dim, -5, 63, 0) === T && __sim.oku(dim, 5, 63, 0) === T, "kosan oyuncunun bolgesi dogdugu yerde");
  ok(__sim.oku(dim, 7, 63, 0) === "minecraft:grass_block", "bolge kosulan yone uzamaz", __sim.oku(dim, 7, 63, 0));
  let turuncu = 0;
  for (let x = -14; x <= 14; x++) for (let z = -8; z <= 8; z++) if (__sim.oku(dim, x, 63, z) === T) turuncu++;
  ok(turuncu === 97, "tek bir bes blok yaricapli daire var", `${turuncu} turuncu blok`);
  ok(Math.abs(p.ozellikler.get("olumcul_yesil:yuva").x - 0.5) < 0.6, "yuva dogulan yer");
}

// ------------------------------------------------- 6a2. hayvanlar silinmez, tasinir
// Boyali koyun, isimli mob, evcil hayvan: bolgeden dunyadan kaldirilmaz,
// bolgenin disinda guvenli bir yere tasinir; yer yoksa oldugu yerde kalir.
const bolgeDisi = (m) => Math.hypot(m.location.x - 0.5, m.location.z - 0.5) > 6.5;
function hayvanSahnesi(zemin, kur) {
  const dim = __sim.yeniDunya();
  for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) __sim.blok(dim, x, 63, z, zemin(x, z));
  const moblar = kur(dim);
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  __sim.dogur(p, true);
  __sim.tick(40);
  return { dim, p, moblar };
}
const guvenliMi = (dim, m) => {
  const x = Math.floor(m.location.x), y = Math.floor(m.location.y), z = Math.floor(m.location.z);
  const hava = (yy) => __sim.oku(dim, x, yy, z) === "minecraft:air";
  const taban = __sim.oku(dim, x, y - 1, z);
  return hava(y) && hava(y + 1) && taban !== "minecraft:air" && taban !== "minecraft:lava" && taban !== "minecraft:water";
};
{
  const { dim, moblar } = hayvanSahnesi(() => TAS, (dim) => {
    const boyali = __sim.mob(dim, "minecraft:sheep", 1.5, 64, 0.5); boyali.yun = 13;
    const isimli = __sim.mob(dim, "minecraft:zombie", 0.5, 64, 2.5); isimli.nameTag = "Bobi";
    const evcil = __sim.mob(dim, "minecraft:zombie_horse", -2.5, 64, 0.5); evcil.evcil = true;
    const yabani = __sim.mob(dim, "minecraft:zombie", 0.5, 64, -2.5);
    return { boyali, isimli, evcil, yabani };
  });
  const { boyali, isimli, evcil, yabani } = moblar;
  ok(!boyali.kaldirildi && !isimli.kaldirildi && !evcil.kaldirildi, "boyali koyun, isimli ve evcil mob silinmez",
     `koyun ${boyali.kaldirildi}, isimli ${isimli.kaldirildi}, evcil ${evcil.kaldirildi}`);
  ok([boyali, isimli, evcil].every((m) => bolgeDisi(m) && guvenliMi(dim, m)), "silinmeyen mob bolgenin disinda guvenli yere tasinir",
     [boyali, isimli, evcil].map((m) => JSON.stringify(m.location)).join(" "));
  ok(yabani.kaldirildi, "sahipsiz, isimsiz olumcul mob yine kaldirilir");
}
{
  // Bolgenin cevresi lav: tasinacak guvenli yer yok, koyun oldugu yerde kalir.
  const { moblar: { koyun } } = hayvanSahnesi((x, z) => (Math.hypot(x, z) > 6 ? "minecraft:lava" : TAS), (dim) => {
    const koyun = __sim.mob(dim, "minecraft:sheep", 1.5, 64, 0.5); koyun.yun = 13;
    return { koyun };
  });
  ok(!koyun.kaldirildi && koyun.location.x === 1.5 && koyun.location.z === 0.5, "guvenli yer yoksa hayvana dokunulmaz", JSON.stringify(koyun.location));
}
{
  // Cevre bir blok yuksek: hayvan tepenin USTUNE konur, icine degil.
  const { dim, moblar: { koyun } } = hayvanSahnesi(() => TAS, (dim) => {
    for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) if (Math.hypot(x, z) > 7) __sim.blok(dim, x, 64, z, TAS);
    const koyun = __sim.mob(dim, "minecraft:sheep", 1.5, 64, 0.5); koyun.yun = 13;
    return { koyun };
  });
  ok(bolgeDisi(koyun) && guvenliMi(dim, koyun) && koyun.location.y === 65, "yukseltiye tasinan hayvan blogun icine konmaz", JSON.stringify(koyun.location));
}

{
  // Cevre yukari kadar tas: her aday blogun ici. Koyun duvarin icine konmaz.
  const { moblar: { koyun } } = hayvanSahnesi(() => TAS, (dim) => {
    for (let x = -16; x <= 16; x++) for (let z = -16; z <= 16; z++) {
      if (Math.hypot(x, z) > 7) for (let y = 64; y <= 72; y++) __sim.blok(dim, x, y, z, TAS);
    }
    const koyun = __sim.mob(dim, "minecraft:sheep", 1.5, 64, 0.5); koyun.yun = 13;
    return { koyun };
  });
  ok(!koyun.kaldirildi && koyun.location.x === 1.5, "hayvan duvarin icine tasinmaz", JSON.stringify(koyun.location));
}

// ------------------------------------------------- 6b. dogulan yer turuncu
{
  // Cimenlik: zemin y=63 cim, ustunde ot, basin ustunde yaprak, yaninda agac govdesi.
  const dim = __sim.yeniDunya();
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) {
    __sim.blok(dim, x, 63, z, "minecraft:grass_block");
    __sim.blok(dim, x, 64, z, "minecraft:short_grass");
    __sim.blok(dim, x, 66, z, "minecraft:oak_leaves");
  }
  __sim.blok(dim, 2, 64, 0, "minecraft:oak_log");
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  __sim.dogur(p, true);
  __sim.tick(YERLESME + 1);
  const T = "minecraft:orange_concrete";
  const oku = (x, y, z) => __sim.oku(dim, x, y, z);
  ok(oku(0, 63, 0) === T, "dogulan blogun alti turuncu olur", oku(0, 63, 0));
  ok(oku(5, 63, 0) === T && oku(-5, 63, 0) === T && oku(0, 63, 5) === T && oku(0, 63, -5) === T,
     "bes blok otesi de turuncu");
  ok(oku(4, 63, 3) === T && oku(3, 63, -4) === T, "daire dolu: capraz bes blok da turuncu");
  ok(oku(6, 63, 0) === "minecraft:grass_block" && oku(4, 63, 4) === "minecraft:grass_block",
     "dairenin disi oldugu gibi kalir", oku(6, 63, 0) + " / " + oku(4, 63, 4));
  ok(oku(0, 64, 0) === "minecraft:air" && oku(3, 64, 3) === "minecraft:air", "dairenin ustundeki ot kalkar");
  ok(oku(0, 66, 0) === "minecraft:air", "basin ustundeki yaprak kalkar");
  ok(oku(6, 64, 0) === "minecraft:short_grass", "dairenin disindaki ot kalir");
  ok(oku(2, 64, 0) === "minecraft:oak_log", "yesil olmayan engele dokunulmaz");
  ok(oku(0, 62, 0) === "minecraft:air", "yalniz bir kat dosenir");
  // Turuncunun ustunde koruma bitse de olunmez.
  p.bakis = { x: 0, y: 30 };
  korumadanSonra();
  ok(!p.olu, "turuncu zeminde koruma bitince: yasar");
  // Daireden cikinca kural isler.
  p.location = { x: 7.5, y: 64, z: 0.5 };
  __sim.tick(2);
  ok(p.olu, "daireden cime cikinca: olur");

  const say = (kimlik) => p.envanter.filter((e) => e === kimlik).length;
  ok(say("minecraft:wooden_shovel") === 1 && say("minecraft:oak_planks") === 5, "ilk dogusta bir tahta kurek ve bes mese kalas verilir",
     `${say("minecraft:wooden_shovel")} kurek, ${say("minecraft:oak_planks")} kalas`);
  const yuva = p.ozellikler.get("olumcul_yesil:yuva");
  ok(yuva && yuva.x === 0.5 && yuva.y === 64 && yuva.z === 0.5, "ilk dogulan yer kaydedilir", JSON.stringify(yuva));

  // Olumden sonra oyun onu baska bir yerde (yatagi, oldugu yer) dogursa da
  // ilk dogdugu turuncu bolgeye isinlanir; yeni bir turuncu alan acilmaz.
  p.location = { x: -7.5, y: 64, z: -7.5 };
  __sim.dogur(p);
  ok(p.location.x === 0.5 && p.location.y === 64 && p.location.z === 0.5, "olumden sonra ilk dogdugu yere isinlanir", JSON.stringify(p.location));
  __sim.tick(YERLESME + 1);
  ok(oku(-8, 63, -8) === "minecraft:grass_block", "oyunun dogurdugu yerde yeni turuncu alan acilmaz", oku(-8, 63, -8));
  ok(p.ozellikler.get("olumcul_yesil:yuva").x === 0.5, "yuva degismez");
  ok(say("minecraft:wooden_shovel") === 1 && say("minecraft:oak_planks") === 5, "olumden sonraki dogusta yeniden esya verilmez");
  // Turuncu bolge bozulduysa yeniden dogusta onarilir.
  __sim.blok(dim, 3, 63, 0, "minecraft:grass_block");
  __sim.baskaOlum(p);
  __sim.dogur(p);
  __sim.tick(YERLESME + 1);
  ok(oku(3, 63, 0) === T, "bozulan turuncu bolge yeniden dogusta onarilir", oku(3, 63, 0));
  // Esyalarini oldugu yerde birakmis oyuncuya yeniden dogunca yenisi verilmez.
  p.envanter = [];
  __sim.baskaOlum(p);
  __sim.dogur(p);
  __sim.tick(YERLESME + 1);
  ok(p.envanter.length === 0, "esyalarini dusurup yeniden dogana yeni esya verilmez", p.envanter.join(","));

  // Dunyadan cikip girmek dogus degil: biraktigi yere zemin dosenmez.
  __sim.ayril(p);
  p.location = { x: 7.5, y: 64, z: 7.5 };
  __sim.katil(p);
  const once = dim.yazilan;
  __sim.dogur(p, true);
  __sim.tick(YERLESME + 1);
  ok(dim.yazilan === once, "dunyaya yeniden girince zemin dosenmez", `${dim.yazilan - once} blok yazildi`);
  ok(p.location.x === 7.5, "dunyaya yeniden giren isinlanmaz, biraktigi yerde kalir", JSON.stringify(p.location));

  // Ayni yerde ikinci dogus: zemin zaten turuncu, yeniden yazilmaz.
  p.location = { x: 0.5, y: 64, z: 0.5 };
  __sim.dogur(p);
  __sim.tick(YERLESME + 1);
  ok(dim.yazilan === once, "zemin zaten turuncuysa hicbir blok yeniden yazilmaz", `${dim.yazilan - once} blok yazildi`);
}
{
  // Yaratici modda dogana zemin dosenmez (kural da islemiyor).
  const dim = __sim.yeniDunya();
  __sim.blok(dim, 0, 63, 0, "minecraft:grass_block");
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  p.mod = GameMode.Creative;
  __sim.dogur(p, true);
  __sim.tick(YERLESME + 50);
  ok(__sim.oku(dim, 0, 63, 0) === "minecraft:grass_block", "yaratici modda zemin dosenmez");
}

{
  // Oteki renk paketi ayni dunyada kuregi vermisse ikinci kez verilmez.
  const dim = __sim.yeniDunya();
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  p.envanter.push("minecraft:wooden_shovel");
  __sim.dogur(p, true);
  __sim.tick(3);
  ok(p.envanter.filter((e) => e === "minecraft:wooden_shovel").length === 1 && !p.envanter.includes("minecraft:oak_planks"),
     "kuregi olan oyuncuya baslangic esyalari ikinci kez verilmez");
}
{
  // Dogar dogmaz ziplayan oyuncu: zemin havaya degil, yere dosenir.
  const dim = __sim.yeniDunya();
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) __sim.blok(dim, x, 63, z, "minecraft:grass_block");
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  __sim.dogur(p, true);
  p.location = { x: 0.5, y: 65.2, z: 0.5 };          // ziplamanin tepesi
  p.isOnGround = false;
  __sim.tick(YERLESME + 30);
  ok(dim.yazilan === 0, "havadayken zemin dosenmez", `${dim.yazilan} blok yazildi`);
  ok(!p.olu, "yere inmesini beklerken koruma surer");
  p.location = { x: 0.5, y: 64, z: 0.5 };
  p.isOnGround = true;
  __sim.tick(1);
  const T = "minecraft:orange_concrete";
  ok(__sim.oku(dim, 0, 63, 0) === T, "yere inince zemin ayagin altina dosenir", __sim.oku(dim, 0, 63, 0));
  ok(__sim.oku(dim, 0, 64, 0) === "minecraft:air" && __sim.oku(dim, 3, 64, 0) === "minecraft:air", "zemin bir blok yukari dosenmez");
  ok(p.ozellikler.get("olumcul_yesil:yuva").y === 64, "yuva yer hizasinda kaydedilir");

  // Yeniden dogup yine ziplarsa onarim yuvaya yapilir, yukari degil.
  __sim.baskaOlum(p);
  __sim.dogur(p);
  p.location = { x: 0.5, y: 65.2, z: 0.5 };
  p.isOnGround = false;
  __sim.blok(dim, 2, 63, 0, "minecraft:grass_block");  // bolgede bir delik: onarim calisti mi gorulsun
  __sim.tick(YERLESME + 1);
  ok(__sim.oku(dim, 2, 63, 0) === T, "yeniden dogusta ziplarken de bolge yerinde onarilir", __sim.oku(dim, 2, 63, 0));
  ok(__sim.oku(dim, 0, 64, 0) === "minecraft:air" && __sim.oku(dim, 3, 64, 0) === "minecraft:air", "yeniden dogusta ziplayinca yer yukselmez");
}
{
  // Suda dogan oyuncu yere hic basmaz: zemin yine de dosenir.
  const dim = __sim.yeniDunya();
  const p = __sim.oyuncu(dim, 0.5, 62.4, 0.5);
  p.isOnGround = false; p.isInWater = true;
  __sim.dogur(p, true);
  __sim.tick(YERLESME + 1);
  ok(__sim.oku(dim, 0, 61, 0) === "minecraft:orange_concrete", "suda dogana da zemin dosenir", __sim.oku(dim, 0, 61, 0));
}
{
  // Dairenin bir kismi yuklenmemis chunk'ta: orasi atlanir, gerisi dosenir.
  const dim = __sim.yeniDunya();
  for (let y = 63; y <= 67; y++) dim.yuklenmemis.add(`3,${y},0`);
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  __sim.dogur(p, true);
  __sim.tick(YERLESME + 1);
  ok(uyarilar.length === 0, "zemin dosenirken yuklenmemis chunk hata atmaz", uyarilar[0]);
  ok(__sim.oku(dim, 4, 63, 0) === "minecraft:orange_concrete", "yuklenmemis sutunun otesi yine dosenir");
}

// ------------------------------------------------- 6c. bolgedeki envanterli bloklar
{
  // Yesil shulker kutusu (ustte) ve zemin hizasindaki sandik: ikisi de gider,
  // icindekiler yere, turuncu zeminin USTUNE dokulur.
  const dim = __sim.yeniDunya();
  __sim.kap(dim, 1, 64, 0, "minecraft:green_shulker_box", [["minecraft:diamond", 3], ["minecraft:apple", 2]]);
  __sim.kap(dim, -2, 63, 0, "minecraft:chest", [["minecraft:emerald", 4]]);
  __sim.kap(dim, 8, 64, 0, "minecraft:green_shulker_box", [["minecraft:stick", 1]]);   // bolgenin disinda
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  __sim.dogur(p, true);
  __sim.tick(YERLESME + 1);
  ok(__sim.oku(dim, 1, 64, 0) === "minecraft:air" && __sim.oku(dim, -2, 63, 0) === "minecraft:orange_concrete", "bolgedeki kutu kalkar, zemindeki sandik turuncuya doner");
  ok(dim.yitenEsya === 0 && dusenler(dim) === "minecraft:applex2 minecraft:diamondx3 minecraft:emeraldx4",
     "bolgedeki envanterli blogun icindekiler yere dokulur", `${dim.yitenEsya} yigin yitti; ${dusenler(dim)}`);
  ok(dim.dusenler.every((d) => d.yer.y >= 64), "dokulen esyalar zeminin ustune duser", dim.dusenler.map((d) => d.yer.y).join(","));
  ok(__sim.oku(dim, 8, 64, 0) === "minecraft:green_shulker_box", "bolgenin disindaki kutuya dokunulmaz");
  __sim.baskaOlum(p);
  __sim.dogur(p);
  __sim.tick(YERLESME + 1);
  ok(dim.dusenler.length === 3, "yeniden doguste ayni esyalar bir daha dokulmez", dim.dusenler.length);
}

// ------------------------------------------------- 6d. yuklenmemis bolge
const yukleme_kapat = (dim) => {
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) for (let y = 62; y <= 68; y++) dim.yuklenmemis.add(`${x},${y},${z}`);
};
function turuncuDunya() {
  const dim = __sim.yeniDunya();
  for (let x = -20; x <= 20; x++) for (let z = -8; z <= 8; z++) __sim.blok(dim, x, 63, z, "minecraft:grass_block");
  const p = __sim.oyuncu(dim, 0.5, 64, 0.5);
  __sim.dogur(p, true);
  __sim.tick(YERLESME + 1);
  return { dim, p };
}
{
  // Yeniden doguste bolge henuz yuklenmemis; altinda olumcul blok var.
  const { dim, p } = turuncuDunya();
  __sim.blok(dim, 0, 63, 0, "minecraft:grass_block");
  __sim.baskaOlum(p);
  yukleme_kapat(dim);
  __sim.dogur(p);
  __sim.tick(YERLESME + 100);
  p.bakis = { x: 0, y: 40 };
  __sim.tick(KORUMA);
  dim.yuklenmemis.clear();                           // parcalar yuklendi
  __sim.tick(KORUMA + 20);
  ok(__sim.oku(dim, 0, 63, 0) === "minecraft:orange_concrete", "yuklenmemis bolge yuklenince onarilir", __sim.oku(dim, 0, 63, 0));
  ok(!p.olu, "onarim gecikince cocuk olmez");
}
{
  // Yalniz bir sutun gec yukleniyor, oyuncu onun ustunde: onarim tamamlanana
  // kadar koruma surer.
  const { dim, p } = turuncuDunya();
  __sim.blok(dim, 3, 63, 0, "minecraft:grass_block");
  __sim.baskaOlum(p);
  for (let y = 62; y <= 68; y++) dim.yuklenmemis.add(`3,${y},0`);
  __sim.dogur(p);
  __sim.tick(YERLESME + 1);
  p.location = { x: 3.5, y: 64, z: 0.5 };
  __sim.tick(KORUMA + 40);
  dim.yuklenmemis.clear();
  __sim.tick(1);
  ok(!p.olu, "bolge tamamlanmadan koruma bitmez: sutun yuklendigi tick'te olunmez");
  __sim.tick(KORUMA + 40);
  ok(!p.olu && __sim.oku(dim, 3, 63, 0) === "minecraft:orange_concrete", "gec yuklenen sutun da onarilir", __sim.oku(dim, 3, 63, 0));
}
{
  // Dunyaya bolgeden uzakta giren oyuncu: onarim bekler ama ona sonsuz koruma
  // vermez; bolgeye donulup parcalar yuklenince onarim yapilir.
  const { dim, p } = turuncuDunya();
  __sim.ayril(p);
  __sim.blok(dim, 0, 63, 0, "minecraft:grass_block");
  yukleme_kapat(dim);
  p.location = { x: 15.5, y: 64, z: 0.5 };
  __sim.katil(p);
  __sim.dogur(p, true);
  kipirdat(p);
  korumadanSonra();
  ok(p.olu, "bolgeden uzaktaki oyuncu, onarim beklerken de kurala tabidir");
  dim.yuklenmemis.clear();
  __sim.tick(20);
  ok(__sim.oku(dim, 0, 63, 0) === "minecraft:orange_concrete" || p.olu, "olu oyuncu icin hata yok");
  __sim.dogur(p);
  __sim.tick(20);
  ok(__sim.oku(dim, 0, 63, 0) === "minecraft:orange_concrete", "yeniden doguste bolge onarilir", __sim.oku(dim, 0, 63, 0));
}

// ------------------------------------------------- 6e. yuva yalniz ust dunyada
for (const boyut of ["Nether", "End"]) {
  // Paket, oyuncusu baska boyutta olan bir dunyaya sonradan eklenmis.
  const ust = __sim.yeniDunya();
  for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) __sim.blok(ust, x, 63, z, "minecraft:grass_block");
  const diger = __sim.nether();
  diger.id = boyut === "End" ? "minecraft:the_end" : "minecraft:nether";
  const p = __sim.oyuncu(diger, 40.5, 70, 40.5);
  __sim.dogur(p, true);
  __sim.tick(YERLESME + 1);
  ok(!p.ozellikler.has("olumcul_yesil:yuva") && diger.yazilan === 0 && ust.yazilan === 0,
     boyut + "'de gorulen oyuncunun yeri ust dunyanin yuvasi olarak kaydedilmez", `${diger.yazilan + ust.yazilan} blok yazildi`);
  // Ust dunyada dogunca yuva orada kurulur.
  __sim.baskaOlum(p);
  p.dimension = ust;
  p.location = { x: 0.5, y: 64, z: 0.5 };
  __sim.dogur(p);
  __sim.tick(YERLESME + 1);
  ok(p.ozellikler.get("olumcul_yesil:yuva")?.x === 0.5 && __sim.oku(ust, 0, 63, 0) === "minecraft:orange_concrete",
     boyut + " sonrasi ust dunyada dogunca yuva orada kurulur", JSON.stringify(p.ozellikler.get("olumcul_yesil:yuva")));
}

// ------------------------------------------------- 7. dunyanin kenarlari
{
  const { dim, p } = sahne();
  p.location = { x: 0.5, y: 319.5, z: 0.5 };         // basi yukseklik sinirinin ustunde
  korumadanSonra();
  p.location = { x: 0.5, y: -70, z: 0.5 };           // boslukta, alt sinirin altinda
  __sim.tick(5);
  for (let y = 63; y <= 66; y++) dim.yuklenmemis.add(`0,${y},0`);
  p.location = { x: 0.5, y: 64, z: 0.5 };            // yuklenmemis chunk
  __sim.tick(5);
  ok(uyarilar.length === 0, "sinir disinda ve yuklenmemis chunk'ta hata atmaz", uyarilar[0]);
  ok(!p.olu, "oralarda kimse olmez");
}

// ------------------------------------------------- 8. listedeki HER blok oldurur
{
  const olmeyen = [];
  for (const [kimlik, sekil] of Object.entries(YESIL)) {
    const { p } = sahne((dim) => __sim.blok(dim, 0, sekil === "dolu" ? 63 : 64, 0, kimlik));
    korumadanSonra();
    if (!p.olu) olmeyen.push(kimlik);
  }
  ok(Object.keys(YESIL).length >= 60, "yesil listesi dolu", `${Object.keys(YESIL).length} blok`);
  ok(olmeyen.length === 0, "listedeki her bloga basan olur", olmeyen.join(", "));
}

ok(uyarilar.length === 0, "senaryolar boyunca betik hic hata yutmadi", uyarilar[0]);
rapor();

function rapor() {
  for (const k of kalan) console.log("  GECMEDI: " + k);
  console.log(`sim: ${gecen} gecti, ${kalan.length} gecmedi`);
  process.exit(kalan.length ? 1 : 0);
}
