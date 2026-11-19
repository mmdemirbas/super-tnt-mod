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

const KORUMA = 200;       // main.js ile ayni: dogunca 10 saniye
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
  ok(p.eylemCubugu.length > 0 && p.eylemCubugu.some((m) => m.includes("Yeşile değiyorsun")),
     "koruma surerken uyari gosterilir", JSON.stringify(p.eylemCubugu.slice(0, 1)));
  __sim.tick(2);
  ok(p.olu, "cimin ustunde, koruma bitince: olur");
  ok(p.olumAninda === 0, "olmeden ONCE butun esyalar silinir (envanter, kusam, imlec)", `olurken ${p.olumAninda} esya vardi`);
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
  ok(p.olu, "koruma bitince hala cimdeyse yine olur");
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
  // Hayatta kalmaya gecince hemen olmez; once koruma.
  p.mod = GameMode.Survival;
  __sim.tick(KORUMA - 1);
  ok(!p.olu, "yaraticidan hayatta kalmaya gecince koruma verilir");
  __sim.tick(2);
  ok(p.olu, "o koruma da bitince kural isler");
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
