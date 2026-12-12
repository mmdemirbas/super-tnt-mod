// sim.mjs gercekten bir sey yakaliyor mu? Betigi bilerek bozar, sim'in
// DUSMESINI bekler. Bozuk betikle yesil kalan bir sim, o kurali denetlemiyor
// demektir.
//
//     node olumcul-yesil/tools/mutations.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { cpus, tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, "..", "olumcul_yesil_BP", "scripts", "main.js");
const GRI = join(HERE, "..", "olumcul_gri_BP", "scripts", "main.js");
// Arguman: yesil (varsayilan) motoru bozar; gri yalniz tablonun baglantisini.
const RENK = process.argv[2] ?? "yesil";
const js = readFileSync(RENK === "gri" ? GRI : SRC, "utf8");

// [ad, aranan, yerine]
// Olu oyuncuyu iki katman korur (d.oldu isareti ve can denetimi); birini tek
// basina kaldirmak sim'de gorunmez, o yuzden burada yalniz can denetimi var.
// d.oldu oyunda goruldu (2026-11-19), can denetimi yalniz sim'de.
const GRI_MUTASYONLAR = [
  ["gri pakette bataklik suyu olduruyor", '"su": false', '"su": true'],
  ["gri paket 'yeşile dokundu' diyor", '"dokundu": "griye dokundu"', '"dokundu": "yeşile dokundu"'],
  ["gri paket yuvayi yesilin adiyla sakliyor", '"ad": "gri"', '"ad": "yesil"'],
  ["tas listede yok", '"minecraft:stone": "dolu"', '"minecraft:stone_yok": "dolu"'],
  ["gri: ustu karli tasin ust yuzu olduruyor", "if (ustu.typeId === \"minecraft:snow_layer\" && y >= by + s.boy - s.pay) continue;", ""],
  ["gri: koyun yunu yesilin renkleriyle", '"yun": [\n    7,\n    8\n  ]', '"yun": [5, 13]'],
  ["iskelet listede yok", '"minecraft:skeleton":', '"minecraft:skeleton_yok":'],
];
const YESIL_MUTASYONLAR = [
  ["olunce envanter siliniyor (esyalar yere dusmuyor)", "  if (p.kill()) d.oldu = true;", "  p.getComponent(\"minecraft:inventory\").container.clearAll();\n  if (p.kill()) d.oldu = true;"],
  ["duyuru hala esyalar silindi diyor", "{ text: \"§7).\" }", "{ text: \"§7). Eşyaları silindi.\" }"],
  ["degme payi yok: ustunde durmak degmek sayilmiyor", "dolu:  { ic: 0,   boy: 1,   pay: 0.02 }", "dolu:  { ic: 0,   boy: 1,   pay: 0 }"],
  ["bitkinin yanindan gecen oluyor", "bitki: { ic: 0.1, boy: 1,   pay: 0 }", "bitki: { ic: 0.1, boy: 1,   pay: 0.3 }"],
  ["nilufer tam blok sayiliyor", "yassi: { ic: 0,   boy: 0.1, pay: 0.02 }", "yassi: { ic: 0,   boy: 1, pay: 0.02 }"],
  ["her su olduruyor", "if (ad === \"su\" && !bataklikMi(dim, yer)) continue;", ""],
  ["hicbir su oldurmuyor", "if (!ad && RENK.su && SU.has(blok.typeId)) ad = \"su\";", ""],
  ["mangrov batakligi sayilmiyor", "id.includes(\"swamp\")", "id === \"minecraft:swampland\""],
  ["koruma yok", "const KORUMA = 60;", "const KORUMA = 0;"],
  ["koruma hala 10 saniye", "const KORUMA = 60;", "const KORUMA = 200;"],
  ["yaratici modda da olduruyor", "if (mod !== GameMode.Survival && mod !== GameMode.Adventure) return;", ""],
  ["macera modunda oldurmuyor", "mod !== GameMode.Survival && mod !== GameMode.Adventure", "mod !== GameMode.Survival"],
  ["yeniden dogunca hareket beklenmiyor", "oldu: false, durus: system.currentTick + YERLESME, zemin: true });", "oldu: false, durus: null, zemin: true });"],
  ["oyunun dogma noktasina tasimasi hareket sayiliyor", "const YERLESME = 20;", "const YERLESME = 0;"],
  ["sayac hareket beklemeden basliyor", "if (kipirdamadi(p, d, simdi)) {", "if (false) {"],
  ["yurumek sayaci baslatmiyor", "Math.abs(yer.x - s.x) < 0.05 && Math.abs(yer.z - s.z) < 0.05 && bakis", "bakis"],
  ["bakinmak sayaci baslatmiyor", " && bakis.x === s.bx && bakis.y === s.by", ""],
  ["turuncu zemin dosenmiyor", "const tam = turuncuZemin(p.dimension, yer);", "const tam = true;"],
  ["ilk dogusta yere inmesi beklenmiyor", "  if (!p.isOnGround && !p.isInWater) return undefined;\n", ""],
  ["suda dogan sonsuza dek bekliyor", "if (!p.isOnGround && !p.isInWater) return undefined;", "if (!p.isOnGround) return undefined;"],
  ["onarim oyuncunun o anki yerine yapiliyor", "turuncuZemin(world.getDimension(\"overworld\"), yuva);", "turuncuZemin(p.dimension, yer);"],
  ["binekteyken yerdeki blok da olduruyor", "(binekte ? undefined : degdigiBlok(p))", "degdigiBlok(p)"],
  ["olu oyuncunun canina bakilmiyor", "    if (p.getComponent(\"minecraft:health\").currentValue <= 0) return;\n", ""],
  ["moblara bakilmiyor", "const neye = degdigiMob(p) ?? (binekte ? undefined : degdigiBlok(p));", "const neye = binekte ? undefined : degdigiBlok(p);"],
  ["binekteyken mob da oldurmuyor", "const neye = degdigiMob(p) ?? (binekte ? undefined : degdigiBlok(p));", "const neye = binekte ? undefined : (degdigiMob(p) ?? degdigiBlok(p));"],
  ["her mob olduruyor", "    if (!olcu) continue;\n", "    if (!olcu) return mob;\n"],
  ["mobun eni sayilmiyor", "const m = mob.location, r = olcu[0] / 2;", "const m = mob.location, r = 0;"],
  ["mobun boyu sayilmiyor", "y < m.y + olcu[1] + EN_BUYUK_PAY", "y < m.y + 3 + EN_BUYUK_PAY"],
  ["karli cim hala olduruyor", "if (KARLANINCA_BEYAZ.has(blok.typeId)) continue;", ""],
  ["ustu karli blogun ust yuzu olduruyor", "if (ustu.typeId === \"minecraft:snow_layer\" && y >= by + s.boy - s.pay) continue;", ""],
  ["ustu karli blogun yani da oldurmuyor", "if (ustu.typeId === \"minecraft:snow_layer\" && y >= by + s.boy - s.pay) continue;", "if (ustu.typeId === \"minecraft:snow_layer\") continue;"],
  ["kar baska yerde olsa da ortuyor", "if (ustu && KAR.has(ustu.typeId)) {", "if (true) { if (!ustu) continue;"],
  ["koyunun yun rengine bakilmiyor", "RENK.yun.includes(mob.getComponent(\"minecraft:color\")?.value)) return KOYUN;", "true) return KOYUN;"],
  ["kirkilmis koyun da olduruyor", "!mob.getComponent(\"minecraft:is_sheared\") &&", ""],
  ["koyun hic oldurmuyor", "?.value)) return KOYUN;", "?.value)) return undefined;"],
  ["bolgedeki olumcul moblar kaldirilmiyor", "if (yuva) bolgeyiBosalt(world.getDimension(\"overworld\"), yuva);", ""],
  ["bolgedeki her mob kaldiriliyor", "    if (!mobOlcusu(mob)) continue;\n", ""],
  ["bolgenin disindaki moblar da kaldiriliyor", "if (Math.hypot(m.x - merkez.x, m.z - merkez.z) > menzil || Math.abs(m.y - merkez.y) > BOLGE_YUKSEKLIK) continue;", ""],
  ["evcil mob siliniyor", " || !!mob.getComponent(\"minecraft:is_tamed\");", ";"],
  ["isimli mob siliniyor", " || !!mob.nameTag", ""],
  ["boyali koyun siliniyor", "return mob.typeId === \"minecraft:sheep\" || ", "return "],
  ["korunan hayvan bolgeden tasinmiyor", "    if (yer) mob.teleport(yer);\n", ""],
  ["hayvan lavin ustune tasiniyor", " && !taban.isLiquid", ""],
  ["hayvan blogun icine tasiniyor", " && bosMu(x, y, z)", ""],
  ["koruma bitince de moblar kaldiriliyor", "    d.bosalt = false;\n", ""],
  ["zemin bir saniye sonra, kosulan yere doseniyor", "if (d.zemin && simdi >= (d.dene ?? 0)) {", "if (d.zemin && simdi >= (d.dene ?? 0) && simdi >= d.koruma - KORUMA + YERLESME) {"],
  ["baslangic esyalari verilmiyor", "  baslangicEsyalari(p);\n", ""],
  ["her dogusta esya veriliyor", "  if (yuva) return turuncuZemin", "  if (yuva) baslangicEsyalari(p);\n  if (yuva) return turuncuZemin"],
  ["kuregi olana da veriliyor", "if (kap.getItem(i)?.typeId === BASLANGIC[0][0]) return;", ""],
  ["dort kalas veriliyor", '["minecraft:oak_planks", 5]', '["minecraft:oak_planks", 4]'],
  ["zemin yaricapi 4", "const ZEMIN_YARICAP = 5;", "const ZEMIN_YARICAP = 4;"],
  ["zemin kare, daire degil", "if (dx * dx + dz * dz > r2) continue;", ""],
  ["zemin koseli: capraz bes blok disarida", "(ZEMIN_YARICAP + 0.5) ** 2", "(ZEMIN_YARICAP - 0.5) ** 2"],
  ["zemin ayak hizasinda, altinda degil", "for (let dy = -1; dy < ZEMIN_BOSLUK; dy++) {", "for (let dy = 0; dy < ZEMIN_BOSLUK; dy++) {"],
  ["zeminin ustundeki yesil kalkmiyor", "else if (BLOKLAR[blok.typeId]) degistir(\"minecraft:air\");", ""],
  ["zeminin ustundeki her sey kalkiyor", "else if (BLOKLAR[blok.typeId]) degistir", "else degistir"],
  ["basin ustu temizlenmiyor", "const ZEMIN_BOSLUK = 4;", "const ZEMIN_BOSLUK = 2;"],
  ["olumden sonra yuvaya isinlanmiyor", "if (!ev.initialSpawn && yuva) p.teleport", "if (false) p.teleport"],
  ["dunyaya girince de yuvaya isinlaniyor", "if (!ev.initialSpawn && yuva) p.teleport", "if (yuva) p.teleport"],
  ["baska boyuttaki konum yuva oluyor", "  if (p.dimension.id !== \"minecraft:overworld\") return true;\n", ""],
  ["yuva kaydedilmiyor", "  p.setDynamicProperty(YUVA, { x: yer.x, y: yer.y, z: yer.z });\n", ""],
  ["olumden sonra zemin onarilmiyor", "  if (yuva) return turuncuZemin(world.getDimension(\"overworld\"), yuva);\n", "  if (yuva) return true;\n"],
  ["yuklenmemis bolge tamam sayiliyor", "if (!blok) { tam = false; continue; }", "if (!blok) continue;"],
  ["eksik bolgede koruma surmuyor", "  if (d.zemin && bolgede(p)) d.koruma = simdi + KORUMA;\n", ""],
  ["eksik onarim uzaktaki oyuncuya da koruma veriyor", "if (d.zemin && bolgede(p))", "if (d.zemin)"],
  ["turuncu blok her seferinde yeniden yaziliyor", "if (blok.typeId !== ZEMIN) degistir(ZEMIN);", "degistir(ZEMIN);"],
  ["bolgedeki kabin ici yere dokulmuyor", "    dim.spawnItem(esya, yer);\n", ""],
  ["dokulen esya kapta da kaliyor", "    ic.setItem(i, undefined);\n", ""],
  ["yaraticidan gecince yeniden koruma veriliyor", "  if (mod !== GameMode.Survival && mod !== GameMode.Adventure) return;\n  if (d.oldu) return;", "  if (mod !== GameMode.Survival && mod !== GameMode.Adventure) { d.koruma = simdi + KORUMA; return; }\n  if (d.oldu) return;"],
  ["egilen oyuncunun boyu kisalmiyor", "if (p.isSneaking) return 1.5;", ""],
  ["yukseklik siniri kirpilmiyor", "Math.min(Math.floor(ust + EN_BUYUK_PAY), sinir.max - 1)", "Math.floor(ust + EN_BUYUK_PAY)"],
  ["yuklenmemis chunk hata atiyor", "const blok = dim.getBlock(yer);\n        if (!blok) continue;", "const blok = dim.getBlock(yer);"],
  ["zemin dosenirken yuklenmemis chunk hata atiyor", "if (!blok) { tam = false; continue; }  // yuklenmemis chunk", ""],
  ["olmayan API cagrisi", "p.kill()", "p.oldur()"],
  ["geri sayim gosterilmiyor", "p.onScreenDisplay.setActionBar(\"§aKoruma: §f\" + Math", "(()=>{})(\"§aKoruma: §f\" + Math"],
  ["beklerken yazi gosterilmiyor", "if (simdi % 20 === 0) p.onScreenDisplay.setActionBar(", "if (simdi % 20 === 0) (()=>{})("],
];

const MUTASYONLAR = RENK === "gri" ? GRI_MUTASYONLAR : YESIL_MUTASYONLAR;
const gecici = mkdtempSync(join(tmpdir(), "olumcul-yesil-mut-"));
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
    const p = spawn("node", [simPath, f], { stdio: "ignore" });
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
