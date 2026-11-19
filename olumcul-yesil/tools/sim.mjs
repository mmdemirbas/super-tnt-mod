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
const SRC = process.argv[2] ?? join(HERE, "..", "olumcul_yesil_BP", "scripts", "main.js");
const SAHTE = pathToFileURL(join(HERE, "fake-server.mjs")).href;

// Betik "@minecraft/server"i ice aktarir; kopyada onu taklide yonlendir.
const js = readFileSync(SRC, "utf8");
if (!js.includes('from "@minecraft/server"')) throw new Error("ice aktarma satiri bulunamadi");
const gecici = mkdtempSync(join(tmpdir(), "olumcul-yesil-"));
const KOPYA = join(gecici, "main.mjs");
writeFileSync(KOPYA, js.replace('from "@minecraft/server"', `from "${SAHTE}"`));

const { __sim, GameMode } = await import(SAHTE);
const YESIL = JSON.parse(js.match(/const YESIL = (\{[\s\S]*?\});/)[1]);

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
  // Turuncu bolge bozulduysa yeniden dogusta onarilir.
  __sim.blok(dim, 3, 63, 0, "minecraft:grass_block");
  __sim.baskaOlum(p);
  __sim.dogur(p);
  __sim.tick(YERLESME + 1);
  ok(oku(3, 63, 0) === T, "bozulan turuncu bolge yeniden dogusta onarilir", oku(3, 63, 0));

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
