// Betigi Minecraft olmadan CALISTIRIR: kural gercekten tarif edildigi gibi mi?
//
//     node hepsibenim/tools/sim.mjs [main.js yolu]
//
// Yol verilmezse derlenmis paketteki betigi kosar (once build.py). Mutasyon
// denetimi (mutations.mjs) bozulmus bir kopyanin yolunu verir.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = process.argv[2] ?? join(HERE, "..", "hepsi_benim_BP", "scripts", "main.js");
// --ilk-hatada-dur: ilk GECMEDI'de raporla ve cik. mutations.mjs kullanir;
// onun karari yalniz "sim dustu mu" (cikis kodu), ilk hata o karari verir.
// Eskiden her mutant 126 denetimin hepsini kosuyordu.
const ILK_HATADA_DUR = process.argv.includes("--ilk-hatada-dur");
const SAHTE = pathToFileURL(join(HERE, "fake-server.mjs")).href;

// Betik iki modulu ice aktarir; kopyada ikisini de taklide yonlendir.
const js = readFileSync(SRC, "utf8");
for (const modul of ["@minecraft/server", "@minecraft/server-ui"]) {
  if (!js.includes(`from "${modul}"`)) throw new Error("ice aktarma satiri bulunamadi: " + modul);
}
const gecici = mkdtempSync(join(tmpdir(), "hepsi-benim-"));
const KOPYA = join(gecici, "main.mjs");
writeFileSync(KOPYA, js.replace('from "@minecraft/server"', `from "${SAHTE}"`).replace('from "@minecraft/server-ui"', `from "${SAHTE}"`));

const { __sim, ItemStack, system } = await import(SAHTE);
// Betik sureyi Date.now ile olcer; taklit fillBlocks sildigi blok basina saati ilerletir.
Date.now = () => __sim.saat;

let gecen = 0;
const kalan = [];
function ok(kosul, ad, ayrinti = "") {
  if (kosul) gecen++; else kalan.push(ad + (ayrinti !== "" ? " — " + ayrinti : ""));
  if (!kosul && ILK_HATADA_DUR) rapor();
}
function rapor() {
  rmSync(gecici, { recursive: true, force: true });
  for (const k of kalan) console.log("  GECMEDI: " + k);
  console.log(`sim: ${gecen}/${gecen + kalan.length} gecti`);
  process.exit(kalan.length ? 1 : 0);
}

const uyarilar = [];
console.warn = (m) => uyarilar.push(String(m));

// Betik motoru acilir: betigin taze bir kopyasi yuklenir, bir tick doner (dunya
// henuz yuklenmedi), sonra dunya yuklenir. Ayni dunyayla yeniden cagrilirsa
// oyunun kapatilip acilmasidir.
let kopyaNo = 0;
async function baslat() {
  await import(pathToFileURL(KOPYA).href + "?n=" + ++kopyaNo);
  __sim.tick(1);
  __sim.yukle();
}
async function dunya() {
  const dim = __sim.yeniDunya();
  uyarilar.length = 0;
  await baslat();
  return dim;
}

let yukleme = null;
try { await dunya(); } catch (e) { yukleme = e; }
ok(!yukleme, "betik modul olarak yukleniyor", yukleme && String(yukleme.stack).split("\n")[0]);
if (yukleme) rapor();
ok(!uyarilar.length, "dunya yuklenmeden dunyaya dokunulmaz", uyarilar[0]);

const TAS = "minecraft:stone", TOPRAK = "minecraft:dirt", GELINCIK = "minecraft:poppy";
const SANDIK = "minecraft:chest", ATES = "minecraft:fire", KITAP = "minecraft:book";
const BUTCE_EN_COK = 20;  // main.js ile ayni

function doldur(dim, tur, [x0, x1], [y0, y1], [z0, z1]) {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) __sim.blok(dim, x, y, z, tur);
}
// Dalganin bitmesine, ele vermeye ve kalici kayda yetecek kadar bekle.
const otur = () => __sim.tick(40);
const depoOku = (p) => JSON.parse(__sim.ozellikler.get("d:" + p.id) ?? "{}");
const toplam = (p, esya) => p.elde(esya) + (depoOku(p)[esya] ?? 0);
const bekle = () => new Promise((coz) => setImmediate(coz));
const yaz = (m) => JSON.stringify(m ?? "");
// Is sirasi 20 tick'te bir kendiliginden yeniden kurulur; tick tick izlenen
// senaryolar bunun tam ortaya denk gelmemesi icin o anin hemen sonrasindan baslar.
function hizala() { while (system.currentTick % 20 !== 0) __sim.tick(1); }

// ------------------------------------------------- kural: kir, hepsi yok olsun, senin olsun
{
  const dim = await dunya();
  doldur(dim, TAS, [0, 9], [60, 60], [0, 9]);          // 100, oyuncunun parcasinda
  doldur(dim, TAS, [40, 45], [-30, -30], [0, 4]);      // 30, iki parca otede, baska yukseklikte
  doldur(dim, TOPRAK, [0, 9], [61, 61], [0, 1]);       // 20
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.tick(1);
  ok(__sim.say(dim, TAS) === 130, "blok kirilmadan hicbir sey silinmez");
  __sim.kir(p, 0, 60, 0);
  __sim.tick(1);
  ok(__sim.say(dim, TAS) === 0, "tas kirilinca yuklu parcalardaki butun taslar yok olur", "kalan " + __sim.say(dim, TAS));
  ok(__sim.say(dim, TOPRAK) === 20, "baska turler yerinde kalir");
  otur();
  ok(p.elde(TAS) === 64, "kirilan turden bir yigin ele gelir", p.elde(TAS));
  ok(depoOku(p)[TAS] === 129 - 64, "gerisi depoya yazilir", depoOku(p)[TAS]);
  const cubuk = yaz(p.eylemCubugu.at(-1));
  ok(cubuk.includes("item.stone.name") && cubuk.includes("× 129") && cubuk.includes("senin oldu"), "eylem cubugu kac blogun alindigini soyler", cubuk);
  ok(!uyarilar.length, "gunlukte uyari yok", uyarilar[0]);
  ok(dim.cagri.reddedilen === 0, "yuklenmemis parcaya erisilmeye calisilmaz", dim.cagri.reddedilen);
}

// Cicek de ayni kurala uyar; yalniz o cicek turu gider.
{
  const dim = await dunya();
  doldur(dim, GELINCIK, [0, 5], [64, 64], [0, 0]);
  doldur(dim, "minecraft:dandelion", [0, 5], [64, 64], [2, 2]);
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.kir(p, 0, 64, 0);
  otur();
  ok(__sim.say(dim, GELINCIK) === 0 && p.elde(GELINCIK) === 5, "cicek kirilinca o cicegin hepsi yok olur ve ele gelir");
  ok(__sim.say(dim, "minecraft:dandelion") === 6, "baska cicek turu yerinde kalir");
}

// ------------------------------------------------- yuklenmemis parcalar ve ele verme borcu
{
  const dim = await dunya();
  doldur(dim, TAS, [0, 10], [60, 60], [0, 0]);         // 11: biri kirilir
  doldur(dim, TAS, [320, 329], [60, 60], [0, 9]);      // 100, yirmi parca otede: yuklu degil
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.kir(p, 0, 60, 0);
  otur();
  ok(p.elde(TAS) === 10 && depoOku(p)[TAS] === undefined, "az varsa hepsi ele gelir, depo bos kalir", p.elde(TAS));
  ok(__sim.say(dim, TAS) === 100, "yuklenmemis parcaya dokunulmaz");
  p.location = { x: 328.5, y: 65, z: 8.5 };
  otur();
  ok(__sim.say(dim, TAS) === 0, "oyuncu yanina varinca oradaki taslar da yok olur", "kalan " + __sim.say(dim, TAS));
  ok(p.elde(TAS) === 64 && depoOku(p)[TAS] === 46, "eksik yigin sonradan bulunanla tamamlanir", `${p.elde(TAS)} / ${depoOku(p)[TAS]}`);
  p.envanter.fill(undefined);                          // eldekini atar
  doldur(dim, TAS, [640, 649], [60, 60], [0, 9]);      // hic gorulmemis bir yerde 100 tas daha
  p.location = { x: 648.5, y: 65, z: 8.5 };
  otur();
  ok(__sim.say(dim, TAS) === 0, "sonradan gidilen yerde de yok olur");
  ok(p.elde(TAS) === 0 && depoOku(p)[TAS] === 146, "yigin tamamlandiktan sonra bulunanlar yalniz depoya gider", `${p.elde(TAS)} / ${depoOku(p)[TAS]}`);
}

// Envanter doluyken kirilan turun yigini, yer acilinca gelir.
{
  const dim = await dunya();
  doldur(dim, TAS, [0, 9], [60, 60], [0, 9]);
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  for (let i = 0; i < p.envanter.length; i++) p.envanter[i] = new ItemStack("minecraft:apple", 64);
  __sim.kir(p, 0, 60, 0);
  otur();
  ok(p.elde(TAS) === 0 && depoOku(p)[TAS] === 99, "envanter doluyken hepsi depoda bekler", `${p.elde(TAS)} / ${depoOku(p)[TAS]}`);
  p.envanter[7] = undefined;                           // bir yuva bosaltir
  otur();
  ok(p.elde(TAS) === 64 && depoOku(p)[TAS] === 35, "yer acilinca bir yigin ele gelir", `${p.elde(TAS)} / ${depoOku(p)[TAS]}`);
}

// ------------------------------------------------- silme bir olaydir: sonradan konan blok durur
{
  const dim = await dunya();
  doldur(dim, TAS, [0, 4], [60, 60], [0, 0]);
  doldur(dim, TOPRAK, [0, 4], [61, 61], [0, 0]);
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.kir(p, 0, 60, 0);
  otur();
  __sim.blok(dim, 2, 70, 2, TAS);                      // elindeki tasi yere koyar
  otur();
  ok(__sim.oku(dim, 2, 70, 2) === TAS, "silinen turden sonradan konan blok durur");
  const tarama = dim.cagri.getBlocks + dim.cagri.fillBlocks;
  __sim.tick(100);
  ok(dim.cagri.getBlocks + dim.cagri.fillBlocks === tarama, "temizlenen parca yeniden taranmaz");
  __sim.kir(p, 0, 61, 0);                              // baska bir tur
  otur();
  ok(__sim.say(dim, TOPRAK) === 0 && __sim.oku(dim, 2, 70, 2) === TAS, "baska bir tur kirilinca da durur");

  // Oyun kapanip acilir: parca siralari, silinen turler ve depo dunyada kalir.
  __sim.kapat();
  await baslat();
  otur();
  ok(__sim.oku(dim, 2, 70, 2) === TAS, "oyun kapanip acilinca da konan blok durur");
  doldur(dim, TAS, [320, 324], [60, 60], [0, 0]);      // gorulmemis parcada 5 tas
  p.location = { x: 328.5, y: 65, z: 8.5 };
  otur();
  ok(__sim.say(dim, TAS) === 1, "acilistan sonra da silinen tur gidilen yerde yok olur", "kalan " + __sim.say(dim, TAS));
  ok(toplam(p, TAS) === 4 + 5, "depo acilistan sonra kaldigi yerden surer", toplam(p, TAS));

  p.location = { x: 8.5, y: 65, z: 8.5 };
  otur();
  __sim.blok(dim, 3, 70, 3, TAS);
  __sim.kir(p, 3, 70, 3);                              // o turden bir blok yeniden kirilir
  otur();
  ok(__sim.say(dim, TAS) === 0, "tur yeniden kirilinca konan bloklar da yok olur");
  ok(!uyarilar.length, "gunlukte uyari yok (yeniden acilis)", uyarilar[0]);
}

// ------------------------------------------------- yarim kalan parca: biten bolumler yeniden taranmaz
// Parcanin 24 bolumunun her birinde bir tas; her silme butceyi doldurur, yani
// tick basina bir bolum. Iki tick sonra oyuncunun bolumu bitmistir; oraya tas
// koyar, sonra parca bitmeden uzaklasir ya da oyun kapanip acilir.
for (const ayrilik of ["uzaklasip donunce", "oyun kapanip acilinca", "kapanip acildiktan sonra baska tur kirilinca"]) {
  const dim = await dunya();
  for (let i = 0; i < 24; i++) __sim.blok(dim, 1, -64 + 16 * i + 2, 1, TAS);
  __sim.blok(dim, 2, 66, 2, TOPRAK);
  __sim.blok(dim, 5, 67, 5, TAS);                      // kirilacak
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  hizala();
  __sim.maliyet.blok = 25;
  __sim.kir(p, 5, 67, 5);
  __sim.tick(2);
  ok(__sim.oku(dim, 1, 66, 1) === "minecraft:air" && __sim.say(dim, TAS) > 0, "(sahne) oyuncunun bolumu bitti, parca bitmedi", ayrilik);
  __sim.blok(dim, 3, 66, 3, TAS);                      // biten bolume tas koyar
  __sim.tick(18);                                      // kalici kayit araligi
  ok(__sim.say(dim, TAS) > 1, "(sahne) kayit aninda parca hala yarim", ayrilik);
  if (ayrilik === "uzaklasip donunce") {
    p.location = { x: 5000.5, y: 65, z: 8.5 };
    __sim.tick(40);
    p.location = { x: 8.5, y: 65, z: 8.5 };
  } else {
    __sim.kapat();
    await baslat();
  }
  __sim.maliyet.blok = 0;
  if (ayrilik.endsWith("kirilinca")) __sim.kir(p, 2, 66, 2);
  __sim.tick(200);
  ok(__sim.oku(dim, 3, 66, 3) === TAS, "yarim kalan parcada biten bolume konan blok durur: " + ayrilik);
  ok(__sim.say(dim, TAS) === 1, "yarim kalan parcanin kalani sonradan temizlenir: " + ayrilik, "kalan " + __sim.say(dim, TAS));
  ok(!uyarilar.length, "gunlukte uyari yok (yarim parca)", uyarilar[0]);
}

// ------------------------------------------------- hiz: gorulen once, oyun takilmadan
// 25 parcanin her birinde y 0..7 arasi tas (parca basina 2048).
function tasTabani(dim) {
  for (let px = -2; px <= 2; px++) for (let pz = -2; pz <= 2; pz++) {
    doldur(dim, TAS, [px * 16, px * 16 + 15], [0, 7], [pz * 16, pz * 16 + 15]);
  }
  __sim.blok(dim, 8, 60, 8, TAS);
}
{
  const dim = await dunya();
  tasTabani(dim);
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.tick(1);
  __sim.maliyet.blok = 0.01;                           // 512 blokluk cagri = 5 ms
  __sim.kir(p, 8, 60, 8);
  __sim.tick(1);
  const ilk = dim.dolgular.filter((d) => d.n);
  ok(ilk[0]?.px === 0 && ilk[0]?.pz === 0, "oyuncunun parcasi ilk temizlenir", yaz(ilk[0]));
  ok(__sim.say(dim, TAS) > 0, "is bir tick'e sigmazsa kalani sonraki tick'lere kalir");
  __sim.tick(10);
  ok(yaz(p.eylemCubugu.at(-1)).includes("sürüyor"), "dalga surerken eylem cubugu bunu soyler", yaz(p.eylemCubugu.at(-1)));
  let gecen = 11;
  while (__sim.say(dim, TAS) > 0 && gecen < 300) { __sim.tick(1); gecen++; }
  ok(gecen <= 38, "oyun yetisiyorsa butce buyur ve dalga cabuk biter", gecen + " tick");
  const tickBasina = new Map();
  for (const d of dim.dolgular) tickBasina.set(d.tick, (tickBasina.get(d.tick) ?? 0) + d.n);
  const enCok = Math.max(...tickBasina.values());
  ok(enCok * 0.01 <= BUTCE_EN_COK + 5.12, "bir tick'te butceden fazla is yapilmaz", enCok * 0.01 + " ms");
  const uzakliklar = dim.dolgular.filter((d) => d.n).map((d) => d.px * d.px + d.pz * d.pz);
  ok(uzakliklar.every((u, i) => i === 0 || u >= uzakliklar[i - 1]), "dalga oyuncudan disari dogru yayilir", uzakliklar.join(" "));
  __sim.tick(10);
  ok(yaz(p.eylemCubugu.at(-1)).includes("depo: kitabı kullan"), "dalga bitince eylem cubugu depoyu gosterir", yaz(p.eylemCubugu.at(-1)));
}

// Silinen bloklarin ardindan oyunun kendi isi artar (akan su, dusen kum): tick'ler
// uzamaya baslayinca betik butcesini kisar.
{
  const dim = await dunya();
  tasTabani(dim);
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.tick(1);
  __sim.maliyet.blok = 0.01;
  __sim.maliyet.artci = 0.06;                          // 512 blokluk cagri oyuna 31 ms is cikarir: tick'e iki cagri sigmaz
  const bas = __sim.aralar.length;
  __sim.kir(p, 8, 60, 8);
  let gecen = 0;
  while (__sim.say(dim, TAS) > 0 && gecen < 400) { __sim.tick(1); gecen++; }
  const uzun = __sim.aralar.slice(bas).filter((a) => a > 65).length;
  ok(__sim.say(dim, TAS) === 0, "oyun agirlasinca da dalga biter", gecen + " tick");
  ok(uzun * 3 <= gecen, "oyun geri kalinca butce kisilir: uzun tick'ler azinlikta kalir", `${uzun} / ${gecen}`);
}

// Cagri basina blok: en kucukten baslar, hizli cihazda buyur, yavasta bir kata iner.
{
  const dim = await dunya();
  doldur(dim, TAS, [0, 15], [-64, 63], [0, 15]);       // 32768 blok: parcanin alt yarisi
  __sim.blok(dim, 20, 60, 0, TAS);
  __sim.blok(dim, 20, 61, 0, GELINCIK);
  for (const y of [-60, -40, -20, 0, 20, 40, 60, 80]) __sim.blok(dim, 5, y, 5, GELINCIK);
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.tick(1);
  __sim.kir(p, 20, 61, 0);                             // seyrek tur: sekiz kucuk, hizli cagri
  otur();
  __sim.maliyet.blok = 0.001;                          // hizli cihaz: 256 blok 0,3 ms
  let once = dim.dolgular.length;
  __sim.kir(p, 20, 60, 0);
  __sim.tick(1);
  const hizli = dim.dolgular.slice(once).filter((d) => d.n).map((d) => d.n);
  ok(hizli[0] <= 256, "ilk cagri en kucuk birimdir; birkac blok silen hizli cagrilar onu buyutmez", hizli[0]);
  ok(Math.max(...hizli) >= 2048, "hizli cihazda cagri buyur", hizli.join(" "));
  __sim.maliyet.blok = 0.05;                           // yavas cihaz: 256 blok 13 ms
  once = dim.dolgular.length;
  __sim.tick(200);
  const yavas = dim.dolgular.slice(once).filter((d) => d.n).map((d) => d.n);
  ok(__sim.say(dim, TAS) === 0, "dolu parca da sonunda temizlenir");
  ok(yavas[0] > 1024 && yavas.slice(4).every((n) => n <= 256), "yavas cihazda cagri bir kata iner", yavas.slice(0, 8).join(" "));
  ok(!uyarilar.length, "gunlukte uyari yok (cagri boyu)", uyarilar[0]);
}

// ------------------------------------------------- birden cok tur bekleyen parca
{
  const dim = await dunya();
  doldur(dim, GELINCIK, [0, 1], [64, 64], [0, 0]);     // 2
  doldur(dim, TOPRAK, [0, 2], [63, 63], [0, 0]);       // 3
  doldur(dim, TAS, [0, 9], [60, 60], [0, 4]);          // 50
  doldur(dim, TAS, [320, 329], [60, 60], [0, 0]);      // gorulmemis parca: ucu ayni bolumde
  doldur(dim, TOPRAK, [320, 324], [61, 61], [0, 0]);
  doldur(dim, GELINCIK, [320, 322], [62, 62], [0, 0]);
  doldur(dim, TAS, [640, 646], [60, 60], [0, 0]);      // gorulmemis parca: yalniz tas
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.kir(p, 0, 64, 0); otur();                      // tas en son kirilir ama en cok odur
  __sim.kir(p, 0, 63, 0); otur();
  __sim.kir(p, 0, 60, 0); otur();
  let dolgu = dim.cagri.fillBlocks, tarama = dim.cagri.getBlocks;
  p.location = { x: 328.5, y: 65, z: 8.5 };
  otur();
  ok(__sim.say(dim, TAS) === 7 && __sim.say(dim, TOPRAK) === 0 && __sim.say(dim, GELINCIK) === 0, "bekleyen butun turler gidilen parcada yok olur");
  ok(toplam(p, TAS) === 49 + 10 && toplam(p, TOPRAK) === 2 + 5 && toplam(p, GELINCIK) === 1 + 3,
    "karisik bolumde her tur kendi sayisiyla yazilir", `${toplam(p, TAS)} ${toplam(p, TOPRAK)} ${toplam(p, GELINCIK)}`);
  // 25 parca x 24 bolum = 600 sayim; yalniz karisik bolumde uc tur ayrica sayilir ve silinir.
  ok(dim.cagri.fillBlocks - dolgu === 3 && dim.cagri.getBlocks - tarama === 603, "bos bolumde tek sayimdan baska cagri yapilmaz",
    `${dim.cagri.fillBlocks - dolgu} dolgu, ${dim.cagri.getBlocks - tarama} sayim`);
  dolgu = dim.cagri.fillBlocks; tarama = dim.cagri.getBlocks;
  p.location = { x: 648.5, y: 65, z: 8.5 };
  otur();
  ok(__sim.say(dim, TAS) === 0, "yalniz tas olan parca da temizlenir");
  ok(dim.cagri.fillBlocks - dolgu === 1 && dim.cagri.getBlocks - tarama === 601, "en cok rastlanan tur once; sayim tamamlaninca digerlerine bakilmaz",
    `${dim.cagri.fillBlocks - dolgu} dolgu, ${dim.cagri.getBlocks - tarama} sayim`);
}

// ------------------------------------------------- sandik: icindekiler yere dokulur
{
  const dim = await dunya();
  __sim.blok(dim, 0, 60, 0, SANDIK);
  __sim.sandik(dim, 3, 60, 0, SANDIK, [["minecraft:diamond", 5], ["minecraft:apple", 3]]);
  __sim.sandik(dim, 40, 60, 0, SANDIK, [["minecraft:diamond", 1]]);   // baska parcada
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.kir(p, 0, 60, 0);
  otur();
  ok(__sim.say(dim, SANDIK) === 0 && p.elde(SANDIK) === 2, "sandik kirilinca butun sandiklar yok olur ve ele gelir");
  ok(dim.yitenEsya === 0, "sandigin icindekiler sandikla birlikte yok olmaz", dim.yitenEsya + " yigin yitti");
  const dusen = dim.dusenler.map((d) => `${d.typeId}x${d.amount}@${d.yer.x},${d.yer.y},${d.yer.z}`).sort().join(" ");
  ok(dusen === "minecraft:applex3@3.5,60.5,0.5 minecraft:diamondx1@40.5,60.5,0.5 minecraft:diamondx5@3.5,60.5,0.5",
    "icindekiler sandigin oldugu yere dokulur", dusen);
}

// ------------------------------------------------- iki hucreli bloklar: nesne basina bir esya
const KAPI = "minecraft:wooden_door", YATAK = "minecraft:bed", UZUN_OT = "minecraft:tall_grass", DENIZ_OTU = "minecraft:seagrass";
// alt ve ust (ya da ayak ve bas) hucrelerini koyar
const ikili = (dim, tur, [x, y, z], [x2, y2, z2], bit) => {
  __sim.blok(dim, x, y, z, tur, { [bit]: false });
  __sim.blok(dim, x2, y2, z2, tur, { [bit]: true });
};
{
  const dim = await dunya();
  const kapiKoy = () => { for (let i = 0; i < 64; i++) ikili(dim, KAPI, [i % 16, 66, Math.floor(i / 16)], [i % 16, 67, Math.floor(i / 16)], "upper_block_bit"); };
  // Oyuncu bir kapiyi kirar: oyun oteki yarisini da kendi kaldirir.
  const kapiKir = (p) => { __sim.blok(dim, 0, 67, 0, "minecraft:air"); __sim.kir(p, 0, 66, 0); };
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  kapiKoy();
  kapiKir(p);
  otur();
  ok(__sim.say(dim, KAPI) === 0 && toplam(p, KAPI) === 63, "iki hucreli kapi bir esya sayilir", toplam(p, KAPI));
  kapiKoy();                                           // 64 kapiyi yine koyup birini kirar
  kapiKir(p);
  otur();
  ok(toplam(p, KAPI) === 126, "koy-kir turunda depo ikiye katlanmaz", toplam(p, KAPI));
}
{
  // Yatak iki parcaya, uzun ot iki bolume yayilsa da birdir.
  const dim = await dunya();
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  ikili(dim, YATAK, [15, 66, 2], [16, 66, 2], "head_piece_bit");      // parca siniri
  ikili(dim, YATAK, [3, 66, 4], [4, 66, 4], "head_piece_bit");
  __sim.blok(dim, 0, 70, 0, YATAK, { head_piece_bit: false });         // kirilacak
  ikili(dim, UZUN_OT, [2, 63, 0], [2, 64, 0], "upper_block_bit");      // bolum siniri (y 64)
  ikili(dim, UZUN_OT, [5, 66, 0], [5, 67, 0], "upper_block_bit");
  __sim.blok(dim, 0, 72, 0, UZUN_OT, { upper_block_bit: false });
  for (const x of [1, 2]) {                            // iki uzun, bir kisa deniz otu
    __sim.blok(dim, x, 50, 9, DENIZ_OTU, { sea_grass_type: "double_bot" });
    __sim.blok(dim, x, 51, 9, DENIZ_OTU, { sea_grass_type: "double_top" });
  }
  __sim.blok(dim, 3, 50, 9, DENIZ_OTU, { sea_grass_type: "default" });
  __sim.blok(dim, 0, 74, 0, DENIZ_OTU, { sea_grass_type: "default" });
  __sim.kir(p, 0, 70, 0); otur();
  __sim.kir(p, 0, 72, 0); otur();
  __sim.kir(p, 0, 74, 0); otur();
  ok(__sim.say(dim, YATAK) + __sim.say(dim, UZUN_OT) + __sim.say(dim, DENIZ_OTU) === 0, "iki hucreli bloklarin iki yarisi da yok olur");
  ok(toplam(p, YATAK) === 2, "yatak bir esya sayilir", toplam(p, YATAK));
  ok(toplam(p, UZUN_OT) === 2, "uzun ot bir esya sayilir", toplam(p, UZUN_OT));
  ok(toplam(p, DENIZ_OTU) === 3, "uzun deniz otu bir, kisasi bir esya sayilir", toplam(p, DENIZ_OTU));
  ok(!uyarilar.length, "gunlukte uyari yok (iki hucreli)", uyarilar[0]);
}

// ------------------------------------------------- esyasi olmayan blok; esyasi baska adli blok
{
  const dim = await dunya();
  doldur(dim, ATES, [0, 5], [60, 60], [0, 0]);
  doldur(dim, "minecraft:wall_sign", [0, 20], [62, 62], [2, 2]);       // 21: biri kirilir
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.kir(p, 0, 60, 0);
  otur();
  ok(__sim.say(dim, ATES) === 0, "esyasi olmayan blok da yok olur");
  ok(Object.keys(depoOku(p)).length === 0 && p.envanter.every((e) => !e), "esyasi olmayan blok depoya yazilmaz");
  const cubuk = yaz(p.eylemCubugu.at(-1));
  ok(cubuk.includes("fire") && cubuk.includes("× 5 yok oldu") && !cubuk.includes("senin"), "esyasi yoksa eylem cubugu 'senin oldu' demez", cubuk);
  __sim.kir(p, 0, 62, 2);
  otur();
  ok(p.elde("minecraft:oak_sign") === 16 && depoOku(p)["minecraft:oak_sign"] === 4, "ele gelen blogun esyasidir; yigin boyu da esyaninkidir",
    `${p.elde("minecraft:oak_sign")} / ${depoOku(p)["minecraft:oak_sign"]}`);
  ok(!uyarilar.length, "gunlukte uyari yok (esyasiz blok)", uyarilar[0]);
}

// ------------------------------------------------- depo defteri
{
  const dim = await dunya();
  doldur(dim, TAS, [0, 12], [0, 9], [0, 9]);           // 1300
  doldur(dim, TOPRAK, [0, 9], [20, 20], [0, 9]);       // 100
  __sim.blok(dim, 10, 20, 0, TOPRAK);                  // + kirilacak olan
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.dogur(p, true);
  ok(p.elde(KITAP) === 1 && p.mesajlar.length === 1, "dunyaya girince depo defteri ve tanitim gelir");
  __sim.dogur(p, false);
  ok(p.elde(KITAP) === 1 && p.mesajlar.length === 1, "defteri olana yenisi verilmez; tanitim yinelenmez");
  p.envanter.fill(undefined);
  __sim.dogur(p, false);
  ok(p.elde(KITAP) === 1, "defterini yitiren yeniden dogunca yenisini alir");

  __sim.kullan(p, "minecraft:stick");
  ok(p.formlar.length === 0, "baska esya depoyu acmaz");
  __sim.kullan(p, KITAP);
  ok(p.formlar.length === 1 && p.formlar[0].dugmeler.length === 1 && yaz(p.formlar[0].govde).includes("Depo boş"), "bos depo: yalniz Kapat dugmesi", yaz(p.formlar[0]));
  p.formlar[0].kapat();
  await bekle();
  ok(p.formlar.length === 1, "form kapatilinca yeniden acilmaz");

  __sim.kir(p, 10, 20, 0); otur();                     // once toprak: 64 elde, 36 depoda
  __sim.kir(p, 0, 0, 0); otur();                       // sonra tas: 64 elde, 1235 depoda
  __sim.kullan(p, KITAP);
  let form = p.formlar.at(-1);
  ok(form.dugmeler.length === 3 && yaz(form.dugmeler[0]).includes("item.stone.name") && yaz(form.dugmeler[0]).includes("× 1.235")
    && yaz(form.dugmeler[1]).includes("item.dirt.name") && yaz(form.dugmeler[1]).includes("× 36") && form.dugmeler[2] === "Kapat",
    "depo en cok olandan aza dogru listelenir, sayilar binlik ayracli", yaz(form.dugmeler));
  ok(yaz(form.govde).includes("Ölçüm: 1.299 blok") && yaz(form.govde).includes("düşen blok 0"),
    "depo formu son kirmanin olcumunu gosterir", yaz(form.govde));
  form.sec(1);
  await bekle();
  otur();
  ok(p.elde(TOPRAK) === 100 && depoOku(p)[TOPRAK] === undefined, "ture dokununca depodaki (en cok bir yigin) ele gelir", p.elde(TOPRAK));
  ok(p.formlar.length === 3 && yaz(p.formlar.at(-1).govde).includes("× 36 eline geldi") && p.formlar.at(-1).dugmeler.length === 2,
    "verdikten sonra depo yeniden acilir, biten tur listeden duser", yaz(p.formlar.at(-1).govde));
  form = p.formlar.at(-1);
  form.sec(0);
  await bekle();
  otur();
  ok(p.elde(TAS) === 128 && depoOku(p)[TAS] === 1235 - 64, "tasa dokununca bir yigin gelir, depodan o kadar eksilir", p.elde(TAS));

  for (let i = 0; i < p.envanter.length; i++) p.envanter[i] ??= new ItemStack("minecraft:apple", 64);
  p.formlar.at(-1).sec(0);
  await bekle();
  otur();
  ok(depoOku(p)[TAS] === 1235 - 64 && p.elde(TAS) === 128, "envanter doluyken depodan bir sey eksilmez", depoOku(p)[TAS]);
  ok(yaz(p.formlar.at(-1).govde).includes("yer yok"), "envanter doluyken form bunu soyler", yaz(p.formlar.at(-1).govde));
  const acik = p.formlar.length;
  p.formlar.at(-1).sec(1);                             // Kapat
  await bekle();
  ok(p.formlar.length === acik, "Kapat dugmesi formu yeniden acmaz");

  // Depo oyun kapanip acilinca da durur.
  __sim.kapat();
  await baslat();
  __sim.kullan(p, KITAP);
  ok(yaz(p.formlar.at(-1).dugmeler[0]).includes("× 1.171"), "depo oyun kapanip acilinca durur", yaz(p.formlar.at(-1).dugmeler));
  ok(!uyarilar.length, "gunlukte uyari yok (depo)", uyarilar[0]);
}

// Baska bir eklentinin sonradan kaldirilan blogu depoda kalmis olabilir.
{
  const dim = await dunya();
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.ozellikler.set("d:" + p.id, JSON.stringify({ "eklenti:kalkmis": 5, [TAS]: 3 }));
  __sim.kullan(p, KITAP);
  ok(p.formlar.length === 1 && p.formlar[0].dugmeler.length === 2, "artik olmayan esya depoyu bozmaz, listede de gorunmez", yaz(p.formlar[0]?.dugmeler));
  ok(!uyarilar.length, "gunlukte uyari yok (olmayan esya)", uyarilar[0]);
}

// ------------------------------------------------- iki oyuncu: kiran alir
{
  const dim = await dunya();
  doldur(dim, TAS, [0, 10], [60, 60], [0, 0]);         // 11, A'nin yaninda
  doldur(dim, TAS, [1600, 1619], [60, 60], [0, 0]);    // 20, B'nin yaninda
  const a = __sim.oyuncu(dim, 8.5, 65, 8.5);
  const b = __sim.oyuncu(dim, 1608.5, 65, 8.5);
  __sim.kir(a, 0, 60, 0);
  otur();
  ok(__sim.say(dim, TAS) === 0, "baska oyuncunun yanindaki taslar da yok olur");
  ok(toplam(a, TAS) === 30 && toplam(b, TAS) === 0, "kiran alir: baska oyuncunun yaninda bulunanlar da kiranindir", `${toplam(a, TAS)} / ${toplam(b, TAS)}`);
  __sim.ayril(a);
  doldur(dim, TAS, [1920, 1924], [60, 60], [0, 0]);    // gorulmemis parcada 5
  b.location = { x: 1928.5, y: 65, z: 8.5 };
  otur();
  ok(__sim.say(dim, TAS) === 0 && depoOku(b)[TAS] === 5 && b.elde(TAS) === 0, "kiran oyunda degilse bulanin deposuna yazilir", yaz(depoOku(b)));
}

// Kimin kirdigi dunyada kalir: oyun kapanip acilinca da bulunanlar onundur.
{
  const dim = await dunya();
  __sim.blok(dim, 0, 60, 0, TAS);
  doldur(dim, TAS, [1600, 1609], [60, 60], [0, 0]);    // 10, B'nin gidecegi yerde
  const a = __sim.oyuncu(dim, 8.5, 65, 8.5);
  const b = __sim.oyuncu(dim, 800.5, 65, 8.5);
  __sim.kir(a, 0, 60, 0);
  otur();
  __sim.kapat();
  await baslat();
  b.location = { x: 1608.5, y: 65, z: 8.5 };
  otur();
  ok(__sim.say(dim, TAS) === 0 && toplam(a, TAS) === 10 && toplam(b, TAS) === 0,
    "acilistan sonra kardesin buldugu bloklar yine kiranindir", `${toplam(a, TAS)} / ${toplam(b, TAS)}`);
}

// ------------------------------------------------- kizil tas cevheri: yanan ve sonuk tek tur
// Kazilan cevher yanar; kirilan blok lit_redstone_ore olabilir.
for (const [sonuk, yanan] of [["minecraft:redstone_ore", "minecraft:lit_redstone_ore"],
  ["minecraft:deepslate_redstone_ore", "minecraft:lit_deepslate_redstone_ore"]]) {
  for (const kirilan of [yanan, sonuk]) {
    const dim = await dunya();
    doldur(dim, sonuk, [0, 9], [60, 60], [0, 0]);      // 10
    doldur(dim, yanan, [0, 4], [61, 61], [0, 0]);      // 5
    __sim.blok(dim, 1, -20, 0, yanan);                 // 1: bolumunde yalniz yanan cevher
    __sim.blok(dim, 0, 70, 0, kirilan);
    const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
    __sim.kir(p, 0, 70, 0);
    otur();
    const ad = kirilan.replace("minecraft:", "");
    ok(__sim.say(dim, sonuk) + __sim.say(dim, yanan) === 0, ad + " kirilinca yanan da sonuk de yok olur",
      `sonuk ${__sim.say(dim, sonuk)}, yanan ${__sim.say(dim, yanan)}`);
    ok(toplam(p, sonuk) === 16 && toplam(p, yanan) === 0, ad + ": hepsi sonuk cevher olarak gelir", `${toplam(p, sonuk)} / ${toplam(p, yanan)}`);
    ok(!uyarilar.length, "gunlukte uyari yok (kizil tas)", uyarilar[0]);
  }
}
// Onceki surumun yanan cevher kaydi (t:lit_redstone_ore) da ayni tur sayilir.
{
  const dim = await dunya();
  __sim.ozellikler.set("t:minecraft:lit_redstone_ore", "1|minecraft:lit_redstone_ore");
  doldur(dim, "minecraft:redstone_ore", [0, 4], [60, 60], [0, 0]);
  __sim.kapat();
  await baslat();
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  otur();
  ok(__sim.say(dim, "minecraft:redstone_ore") === 0 && toplam(p, "minecraft:redstone_ore") === 5,
    "eski yanan cevher kaydi sonuk cevheri de siler", "kalan " + __sim.say(dim, "minecraft:redstone_ore"));
}

// ------------------------------------------------- boyut: ayni koordinat, ayri parca
{
  const dim = await dunya();
  const nether = __sim.boyut("nether");
  doldur(dim, TAS, [0, 4], [60, 60], [0, 0]);
  doldur(nether, TAS, [0, 4], [60, 60], [0, 0]);
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.kir(p, 0, 60, 0);
  otur();
  ok(__sim.say(nether, TAS) === 5, "oyuncunun olmadigi boyuta dokunulmaz");
  p.dimension = nether;
  otur();
  ok(__sim.say(nether, TAS) === 0, "Nether'de ayni koordinattaki parca ayrica temizlenir", "kalan " + __sim.say(nether, TAS));
}

// ------------------------------------------------- is surerken bosaltilan parca
{
  const dim = await dunya();
  __sim.blok(dim, 0, 60, 0, TAS);                      // kirilacak
  __sim.blok(dim, 1, -60, 0, TAS);
  __sim.blok(dim, 40, 100, 0, TAS);                    // (2,0) parcasi: oyuncuya yakin bolum
  __sim.blok(dim, 40, -60, 0, TAS);                    // (2,0) parcasi: derindeki bolum
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  hizala();
  __sim.maliyet.blok = 25;                             // blok silen her cagri butceyi doldurur
  __sim.kir(p, 0, 60, 0);
  __sim.tick(1);
  ok(__sim.oku(dim, 40, 100, 0) === "minecraft:air" && __sim.oku(dim, 40, -60, 0) === TAS && __sim.oku(dim, 1, -60, 0) === TAS,
    "yakin bolum derindekinden once temizlenir: uzak parcanin ustu, oyuncunun parcasinin dibinden once");
  dim.bosaltilan.add("2,0");                           // oyun parcayi bosaltir
  __sim.tick(5);
  ok(!uyarilar.length && !__sim.mesajlar.length, "parcanin is surerken bosaltilmasi hata diye duyurulmaz", uyarilar[0]);
  dim.bosaltilan.delete("2,0");
  __sim.tick(160);
  ok(__sim.oku(dim, 40, -60, 0) === "minecraft:air", "yarida kalan parca temiz sayilmaz, yuklenince tamamlanir");
}

// Oyun "yuklu" dedigi parcaya erisimi reddederse o parca her saniye yeniden denenmez.
{
  const dim = await dunya();
  __sim.blok(dim, 0, 60, 0, TAS);
  __sim.blok(dim, 40, 60, 0, TAS);
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  hizala();
  dim.tutarsiz.add("2,0");
  __sim.kir(p, 0, 60, 0);
  __sim.tick(100);
  ok(dim.cagri.reddedilen === 1 && !uyarilar.length, "erisilemeyen parca bekletilir, sessizce", dim.cagri.reddedilen + " deneme");
  dim.tutarsiz.delete("2,0");
  __sim.tick(60);
  ok(__sim.say(dim, TAS) === 0, "erisim acilinca o parca da temizlenir");
}

// ------------------------------------------------- is surerken gelen yeni silme
{
  const dim = await dunya();
  __sim.blok(dim, 1, 60, 0, TAS);                      // kirilacak tas
  __sim.blok(dim, 5, 0, 5, TAS);
  __sim.blok(dim, 5, 1, 5, TOPRAK);                    // ayni bolumde, henuz kirilmamis turden
  __sim.blok(dim, 6, -60, 5, TOPRAK);                  // kirilacak toprak
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  hizala();
  __sim.maliyet.blok = 25;
  __sim.kir(p, 1, 60, 0);
  __sim.tick(1);
  ok(__sim.oku(dim, 5, 0, 5) === "minecraft:air", "(sahne) tasin bolumu islenirken tick bitti");
  __sim.kir(p, 6, -60, 5);                             // bolumun isi bitmeden yeni bir tur kirilir
  otur();
  ok(__sim.say(dim, TAS) === 0 && __sim.say(dim, TOPRAK) === 0, "is surerken kirilan tur de o bolumde yok olur", `tas ${__sim.say(dim, TAS)}, toprak ${__sim.say(dim, TOPRAK)}`);
}

// ------------------------------------------------- beklenmedik hata oynarken gorunur
{
  const dim = await dunya();
  doldur(dim, TAS, [0, 4], [60, 60], [0, 0]);
  const p = __sim.oyuncu(dim, 8.5, 65, 8.5);
  dim.bozuk = true;                                    // oyun fillBlocks'u reddediyor
  __sim.kir(p, 0, 60, 0);
  otur();
  ok(uyarilar.length === 1 && uyarilar[0].includes("EngineError"), "beklenmedik hata gunluge yazilir, saniyede bir degil", uyarilar.length);
  ok(__sim.mesajlar.length === 1 && __sim.mesajlar[0].includes("[Hepsi Benim] hata") && __sim.mesajlar[0].includes("EngineError"),
    "beklenmedik hata sohbete de yazilir (tablette gunluk gorunmez)", yaz(__sim.mesajlar));
  dim.bozuk = false;
  otur();
  ok(__sim.say(dim, TAS) === 0, "hata gecince parca yeniden denenir ve temizlenir");
}

// ------------------------------------------------- bosta maliyet yok
{
  const dim = await dunya();
  doldur(dim, TAS, [0, 4], [60, 60], [0, 0]);
  __sim.oyuncu(dim, 8.5, 65, 8.5);
  __sim.tick(100);
  ok(dim.cagri.isChunkLoaded + dim.cagri.getBlocks + dim.cagri.fillBlocks === 0, "hic blok kirilmadiysa dunya taranmaz", yaz(dim.cagri));
  ok(__sim.ozellikler.size === 0, "hic blok kirilmadiysa dunyaya bir sey yazilmaz");
}

rapor();
