// sim.mjs gercekten bir sey yakaliyor mu? Betigi bilerek bozar, sim'in
// DUSMESINI bekler. Bozuk betikle yesil kalan bir sim, o kurali denetlemiyor
// demektir.
//
//     node hepsibenim/tools/mutations.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const js = readFileSync(join(HERE, "..", "hepsi_benim_BP", "scripts", "main.js"), "utf8");

// [ad, aranan, yerine]
const MUTASYONLAR = [
  // kural
  ["kirmak hicbir seyi silmiyor", "t.sira = ++sira;", "t.sira = sira;"],
  ["silme kirildigi an baslamiyor", "if (yenile || simdi % TARAMA === 0) kuyruguKur();", "if (simdi % TARAMA === 0) kuyruguKur();"],
  ["yuklenmemis parca kuyruga giriyor", "        if (!dim.isChunkLoaded({ x: px * 16, y: dim.heightRange.min, z: pz * 16 })) continue;\n", ""],
  ["temizlenen parca isaretlenmiyor", "  parcaSirasiYaz(dim.id, px, pz, hedef);\n", ""],
  ["is surerken gelen silme o parcada kaciyor", "parcaSirasiYaz(dim.id, px, pz, hedef);", "parcaSirasiYaz(dim.id, px, pz, sira);"],
  ["yarida kalan parca temiz sayiliyor", "if (kapli === false) return dim.fillBlocks(hacim, HAVA, { blockFilter: suz }).getCapacity();",
    "if (kapli === false) return dim.fillBlocks(hacim, HAVA, { blockFilter: suz, ignoreChunkBoundErrors: true }).getCapacity();"],
  ["kova adinda boyut yok", "`p:${boyut}:${Math.floor(px / KOVA)}", "`p:${Math.floor(px / KOVA)}"],
  // kalicilik
  ["parca siralari kalici degil", "  for (const ad of kirliKova) world.setDynamicProperty(ad, kovalar.get(ad).map((s) => s.toString(36)).join(\",\"));\n", ""],
  ["silinen turler kalici degil", "    world.setDynamicProperty(\"t:\" + tur, t.sira + \"|\" + (t.esya ?? \"\"));\n", ""],
  ["depo kalici degil", "    world.setDynamicProperty(\"d:\" + kimlik, JSON.stringify(d));\n", ""],
  ["dunya yuklenmeden calisiyor", "  if (!hazir) return;\n", ""],
  // hiz
  ["en yakin parca once degil", "kuyruk = [...bulunan.values()].sort((a, b) => a.uzak - b.uzak);", "kuyruk = [...bulunan.values()];"],
  ["butce yok: hepsi tek tick'te", "    if (Date.now() - t0 >= BUTCE_MS) break;\n", ""],
  ["butce on kat", "const BUTCE_MS = 20;", "const BUTCE_MS = 200;"],
  ["dilim kuculmuyor", "if (sure > BUTCE_MS) dilim = Math.max(DILIM_EN_AZ, dilim / 2);\n        else if", "if"],
  ["dilim buyumuyor", "else if (sure < BUTCE_MS / 4) dilim = Math.min(DILIM_EN_COK, dilim * 2);", ""],
  ["dilim 16'nin altina iniyor", "const DILIM_EN_AZ = 16;", "const DILIM_EN_AZ = 4;"],
  ["dilim 32768 blogu asiyor", "const DILIM_EN_COK = 128;", "const DILIM_EN_COK = 256;"],
  ["bos dilimde tur basina gecis yapiliyor", "if (bekleyen.length > 1) {", "if (false) {"],
  ["sayim tamamlaninca durulmuyor", "      if (kalan <= 0) break;\n", ""],
  ["en cok rastlanan tur once degil", "\n    .sort((a, b) => b[1].toplam - a[1].toplam)", ""],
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
  ["sandik hizli yoldan siliniyor", "kapli = !!dim.getBlock(ilk)?.getComponent(\"minecraft:inventory\");", "kapli = false;"],
  ["dokulen esya sandikta da kaliyor", "      ic.clearAll();\n", ""],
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
  ["esyasi olmayan blokta da 'senin oldu' yaziyor", "const son = g.esya ? ", "const son = true ? "],
  ["parcanin bosaltilmasi hata diye duyuruluyor", "if (!(e instanceof UnloadedChunksError)) uyar(e);", "uyar(e);"],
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

for (const [ad, aranan, yerine] of MUTASYONLAR) {
  if (js.split(aranan).length !== 2) {
    console.log(`  BAYAT: "${ad}" — aranan metin betikte tam bir kez gecmiyor`);
    kacan++;
    continue;
  }
  writeFileSync(dosya, js.replace(aranan, yerine));
  const r = spawnSync("node", [join(HERE, "sim.mjs"), dosya], { encoding: "utf8" });
  if (r.status === 0) {
    console.log(`  KACTI: "${ad}" — sim bozuk betigi fark etmedi`);
    kacan++;
  }
}
rmSync(gecici, { recursive: true });
console.log(`mutasyon: ${MUTASYONLAR.length - kacan}/${MUTASYONLAR.length} yakalandi`);
process.exit(kacan ? 1 : 0);
