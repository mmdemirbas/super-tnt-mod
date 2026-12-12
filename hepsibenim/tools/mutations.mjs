// sim.mjs gercekten bir sey yakaliyor mu? Betigi bilerek bozar, sim'in
// DUSMESINI bekler. Bozuk betikle yesil kalan bir sim, o kurali denetlemiyor
// demektir.
//
//     node hepsibenim/tools/mutations.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { cpus, tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const js = readFileSync(join(HERE, "..", "hepsi_benim_BP", "scripts", "main.js"), "utf8");

// [ad, aranan, yerine]
const MUTASYONLAR = [
  // kural
  ["kirmak hicbir seyi silmiyor", "t.sira = ++sira;", "t.sira = sira;"],
  ["silme kirildigi an baslamiyor", "if (yenile || simdi % TARAMA === 0) isSirasiniKur();", "if (simdi % TARAMA === 0) isSirasiniKur();"],
  ["yuklenmemis parca siraya giriyor", "        if (!dim.isChunkLoaded({ x: px * 16, y: min, z: pz * 16 })) continue;\n", ""],
  ["temizlenen bolum kayda gecmiyor", "  kirliKova.add(kovaAdi(dim.id, px, pz));\n", ""],
  ["yarim parca en eski siraya yuvarlaniyor", "if (typeof kayit === \"number\") return kayit.toString(36);", "return enEski(kayit).toString(36);"],
  ["yarim parca kaydi okunurken bozuluyor", "if (!metin.includes(\"*\")) return parseInt(metin, 36);", "return parseInt(metin, 36);"],
  ["is surerken gelen silme o bolumde kaciyor", "im.b[i] = hedef;", "im.b[i] = sira;"],
  ["yarida kalan parca temiz sayiliyor", "let kalan = dim.getBlocks(hacim(y0, y1), { includeTypes: tipler.flatMap(kimlikler) }).getCapacity();",
    "let kalan = dim.getBlocks(hacim(y0, y1), { includeTypes: tipler.flatMap(kimlikler) }, true).getCapacity();"],
  ["erisilemeyen parca bekletilmiyor", "        bekletilen.set(imlec.anahtar, simdi + BEKLETME);\n", ""],
  ["kova adinda boyut yok", "`p:${boyut}:${Math.floor(px / KOVA)}", "`p:${Math.floor(px / KOVA)}"],
  // kalicilik
  ["parca siralari kalici degil", "  for (const ad of kirliKova) kovaYaz(ad);\n", ""],
  ["silinen turler kalici degil", "    world.setDynamicProperty(\"t:\" + tur, t.sira + \"|\" + (t.esya ?? \"\") + \"|\" + t.kiran);\n", ""],
  ["kimin kirdigi kalici degil", " + \"|\" + t.kiran);", ");"],
  ["depo kalici degil", "    world.setDynamicProperty(\"d:\" + kimlik, JSON.stringify(d));\n", ""],
  ["dunya yuklenmeden calisiyor", "  if (!hazir) return;\n", ""],
  // hiz
  ["en yakin parca once degil", "yigin = liste.sort((a, b) => a.uzak - b.uzak);", "yigin = liste;"],
  ["yukseklik siralamada sayilmiyor", "const dy = (im.taban + i * BOLUM + BOLUM / 2 - im.oy) * DIKEY;", "const dy = 0;"],
  ["butce yok: hepsi tek tick'te", "    if (Date.now() - t0 >= butce) break;\n", ""],
  ["butce siniri on kat", "const BUTCE_EN_COK = 20;", "const BUTCE_EN_COK = 200;"],
  ["oyun yetisirken butce buyumuyor", "else if (ara < TICK_IYI) butce = Math.min(BUTCE_EN_COK, butce + 1);", ""],
  ["oyun geri kalinca butce kisilmiyor", "if (ara > TICK_KOTU) butce = Math.max(BUTCE_EN_AZ, butce / 2);\n      else if", "if"],
  ["cagri kuculmuyor", "if (sure > 2 * CAGRI_MS) blokHedef = Math.max(BLOK_EN_AZ, blokHedef / 2);\n  else if", "if"],
  ["cagri buyumuyor", "else if (sure * 2 < CAGRI_MS && n * 2 >= blokHedef) blokHedef = Math.min(BLOK_EN_COK, blokHedef * 2);", ""],
  ["en kucuk cagridan baslanmiyor", "let blokHedef = BLOK_EN_AZ;", "let blokHedef = BLOK_EN_COK;"],
  ["birkac blok silen hizli cagri da buyutuyor", "sure * 2 < CAGRI_MS && n * 2 >= blokHedef", "sure * 2 < CAGRI_MS"],
  ["bos bolumde tur basina gecis yapiliyor", "let kalan = dim.getBlocks(hacim(y0, y1), { includeTypes: tipler.flatMap(kimlikler) }).getCapacity();", "let kalan = Infinity;"],
  ["bolumde olmayan tur icin kat kat geziliyor", "if (tipler.length > 1) {         // bu turden kac tane var", "if (false) {         // bu turden kac tane var"],
  ["sayim tamamlaninca durulmuyor", "    if (kalan <= 0) break;\n", ""],
  ["en cok rastlanan tur once degil", "\n      .sort((a, b) => b[1].toplam - a[1].toplam)", ""],
  // kimin oldugu
  ["depoya yazilmiyor", "  d[t.esya] = (d[t.esya] ?? 0) + n;\n", ""],
  ["esyasi olmayan blok depoya yaziliyor", "  if (!t.esya) return;               // esyasi olmayan blok (ates): yalniz yok olur\n", ""],
  ["kiran degil bulan aliyor", "const kime = oyuncular.has(sahip) ? sahip : bulan;", "const kime = bulan;"],
  ["kiran oyunda degilken de ona yaziliyor", "const kime = oyuncular.has(sahip) ? sahip : bulan;", "const kime = sahip ?? bulan;"],
  // ele verme
  ["bir yigin ele gelmiyor", "      borc.get(p.id).add(t.esya);\n", ""],
  ["ele verilen depodan dusulmuyor", "    d[esya] -= verilen;\n", ""],
  ["bulunan her sey ele veriliyor", "  return elde >= boy;\n", "  return false;\n"],
  ["envanter doluyken borc siliniyor", "  return elde >= boy;\n", "  return true;\n"],
  ["borc depo bosken kapaniyor", "if (!depo(p.id)[esya]) return false;", "if (!depo(p.id)[esya]) return true;"],
  ["yigin boyu hep 64", "o = { boy: yigin.maxAmount, ad: yigin.localizationKey };", "o = { boy: 64, ad: yigin.localizationKey };"],
  ["envanter doluyken depodan eksiliyor", "const verilen = adet - (artan?.amount ?? 0);", "const verilen = adet;"],
  // sandik
  ["sandigin ici dokulmuyor", "if (e) dim.spawnItem(e, { x: yer.x + 0.5, y: yer.y + 0.5, z: yer.z + 0.5 });", ""],
  ["sandik hizli yoldan siliniyor", "kapli: !!ilk?.getComponent(\"minecraft:inventory\")", "kapli: false"],
  ["dokulen esya sandikta da kaliyor", "  ic.clearAll();\n", ""],
  // iki hucreli bloklar
  ["iki hucreli blok iki esya sayiliyor", "if (!y.ikili || !ikinciYari(blok)) adet++;", "adet++;"],
  ["iki hucreli blok taninmiyor", "ikili: !!ilk && ikiliMi(ilk)", "ikili: false"],
  ["ust yari sayiliyor", "const ikinciYari = (blok) => blok.permutation.getState(\"upper_block_bit\") === true", "const ikinciYari = (blok) => false"],
  ["yatagin basi sayiliyor", "  || blok.permutation.getState(\"head_piece_bit\") === true\n", ""],
  ["uzun deniz otu iki sayiliyor", "  || blok.permutation.getState(\"sea_grass_type\") === \"double_top\";", ";"],
  ["iki hucreli blok dunyada kaliyor", "  if (!y.kapli) doldur();\n", ""],
  // yanan ve sonuk kizil tas cevheri
  ["yanan cevher ayri tur", "const asilTur = (kimlik) => YANAN[kimlik] ?? kimlik;", "const asilTur = (kimlik) => kimlik;"],
  ["silme yanan cevheri atliyor", "const suz = { includeTypes: kimlikler(tur) };", "const suz = { includeTypes: [tur] };"],
  ["bolum sayimi yanan cevheri atliyor", "{ includeTypes: tipler.flatMap(kimlikler) }).getCapacity();", "{ includeTypes: tipler }).getCapacity();"],
  ["yanan cevher kendi esyasiyla geliyor", "const esya = YANAN[kimlik] ? tur : ", "const esya = "],
  ["eski yanan cevher kaydi cevrilmiyor", "const kimlik = ad.slice(2), tur = asilTur(kimlik);", "const kimlik = ad.slice(2), tur = kimlik;"],
  // depo defteri
  ["defter verilmiyor", "    ic.addItem(defter);\n", ""],
  ["her dogusta defter veriliyor", "    for (let i = 0; i < ic.size; i++) if (ic.getItem(i)?.typeId === DEFTER) return;\n", ""],
  ["tanitim her dogusta", "if (ev.initialSpawn) {", "if (true) {"],
  ["her esya depoyu aciyor", "if (ev.itemStack.typeId === DEFTER) depoyuAc(ev.source);", "depoyuAc(ev.source);"],
  ["depo sirasiz listeleniyor", ".sort((a, b) => d[b] - d[a])", ""],
  ["biten tur listede kaliyor", "filter((e) => d[e] > 0 && ornek(e))", "filter((e) => ornek(e))"],
  ["artik olmayan esya formu dusuruyor", "} catch { o = null; }", "} catch (e) { throw e; }"],
  ["form verdikten sonra yeniden acilmiyor", "    depoyuAc(p, verilen\n", "    (() => {})(p, verilen\n"],
  ["binlik ayrac yok", "const binlik = (n) => String(n).replace(/\\B(?=(\\d{3})+(?!\\d))/g, \".\");", "const binlik = (n) => String(n);"],
  // gosterge
  ["eylem cubugu yazilmiyor", "p.onScreenDisplay.setActionBar(", "(() => {})("],
  ["esyasi olmayan blokta da 'senin oldu' yaziyor", "const son = (g.esya ? ", "const son = (true ? "],
  ["parcanin bosaltilmasi hata diye duyuruluyor", "if (e instanceof UnloadedChunksError) {", "if (false) {"],
  ["dalga surerken eylem cubugu soylemiyor", "(suruyor ? \" §7(sürüyor…)\" : ", "(false ? \" §7(sürüyor…)\" : "],
  ["olcum formda yok", "{ text: \"\\n\\n\" + olcumMetni(p) }", "{ text: \"\" }"],
  ["olcum yeni kirmada sifirlanmiyor", "    for (const ad of Object.keys(olcum)) olcum[ad] = 0;\n", ""],
  ["hata sohbete yazilmiyor", "world.sendMessage(\"§c[Hepsi Benim] hata: \" + (e?.message ?? e));", ""],
  ["hata her tick duyuruluyor", "if (system.currentTick - sonUyari < UYARI_ARASI) return;", ""],
  ["olmayan API cagrisi", "dim.isChunkLoaded(", "dim.parcaYukluMu("],
];

const gecici = mkdtempSync(join(tmpdir(), "hepsi-benim-mut-"));
const dosya = join(gecici, "main.js");
let kacan = 0;

// Once kontrol: bozulmamis betikle sim yesil olmali, yoksa asagidaki
// "dustu"lerin hicbiri bir sey kanitlamaz.
writeFileSync(dosya, js);
if (spawnSync("node", [join(HERE, "sim.mjs"), dosya]).status !== 0) {
  console.log("  bozulmamis betikle sim zaten dusuyor; once onu duzelt");
  process.exit(1);
}

let idx = 0;
const workers = Math.max(1, Math.min(cpus().length || 4, 8));
const sonuclar = new Array(MUTASYONLAR.length);
const simPath = join(HERE, "sim.mjs");

async function calistir(i) {
  const [ad, aranan, yerine] = MUTASYONLAR[i];
  if (js.split(aranan).length !== 2) {
    sonuclar[i] = `  BAYAT: "${ad}" — aranan metin betikte tam bir kez gecmiyor`;
    return;
  }
  const f = join(gecici, `m_${i}.js`);
  writeFileSync(f, js.replace(aranan, yerine));
  const code = await new Promise((res) => {
    const p = spawn("node", [simPath, f, "--ilk-hatada-dur"], { stdio: "ignore" });
    p.on("close", (c) => res(c));
  });
  if (code === 0) sonuclar[i] = `  KACTI: "${ad}" — sim bozuk betigi fark etmedi`;
}

await Promise.all(Array.from({ length: workers }, async () => {
  while (true) {
    const i = idx++;
    if (i >= MUTASYONLAR.length) break;
    await calistir(i);
  }
}));
for (const s of sonuclar) {
  if (s) { console.log(s); kacan++; }
}
rmSync(gecici, { recursive: true });
console.log(`mutasyon: ${MUTASYONLAR.length - kacan}/${MUTASYONLAR.length} yakalandi`);
process.exit(kacan ? 1 : 0);
