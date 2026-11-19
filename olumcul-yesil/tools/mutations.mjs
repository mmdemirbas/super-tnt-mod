// sim.mjs gercekten bir sey yakaliyor mu? Betigi bilerek bozar, sim'in
// DUSMESINI bekler. Bozuk betikle yesil kalan bir sim, o kurali denetlemiyor
// demektir.
//
//     node olumcul-yesil/tools/mutations.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, "..", "olumcul_yesil_BP", "scripts", "main.js");
const js = readFileSync(SRC, "utf8");

// [ad, aranan, yerine]
const MUTASYONLAR = [
  ["envanter silinmiyor", "p.getComponent(\"minecraft:inventory\").container.clearAll();", ""],
  ["kusam silinmiyor", "for (const yuva of ZIRH) kusam.setEquipment(yuva, undefined);", ""],
  ["imlecteki esya silinmiyor", "p.getComponent(\"minecraft:cursor_inventory\").clear();", ""],
  ["once oldur sonra sil", "esyalariSil(p);\n  const neye", "const neye"],
  ["degme payi yok: ustunde durmak degmek sayilmiyor", "dolu:  { ic: 0,   boy: 1,   pay: 0.02 }", "dolu:  { ic: 0,   boy: 1,   pay: 0 }"],
  ["bitkinin yanindan gecen oluyor", "bitki: { ic: 0.1, boy: 1,   pay: 0 }", "bitki: { ic: 0.1, boy: 1,   pay: 0.3 }"],
  ["nilufer tam blok sayiliyor", "yassi: { ic: 0,   boy: 0.1, pay: 0.02 }", "yassi: { ic: 0,   boy: 1, pay: 0.02 }"],
  ["her su olduruyor", "if (ad === \"su\" && !bataklikMi(dim, yer)) continue;", ""],
  ["hicbir su oldurmuyor", "if (!ad && SU.has(blok.typeId)) ad = \"su\";", ""],
  ["mangrov batakligi sayilmiyor", "id.includes(\"swamp\")", "id === \"minecraft:swampland\""],
  ["koruma yok", "const KORUMA = 200;", "const KORUMA = 0;"],
  ["yaratici modda da olduruyor", "if (mod !== GameMode.Survival && mod !== GameMode.Adventure) return;", ""],
  ["macera modunda oldurmuyor", "mod !== GameMode.Survival && mod !== GameMode.Adventure", "mod !== GameMode.Survival"],
  ["olu oyuncu her tick yeniden olduruluyor", "if (d.oldu) return;", ""],
  ["yeniden dogunca hareket beklenmiyor", "durus: system.currentTick + YERLESME, zemin });", "durus: null, zemin });"],
  ["dogus kaydi modu bilmiyor: ilk denetimde silinip yeniden kuruluyor", "mod: ev.player.getGameMode(), durus: system", "mod: undefined, durus: system"],
  ["oyunun dogma noktasina tasimasi hareket sayiliyor", "const YERLESME = 20;", "const YERLESME = 0;"],
  ["sayac hareket beklemeden basliyor", "if (kipirdamadi(p, d, simdi)) {", "if (false) {"],
  ["yurumek sayaci baslatmiyor", "Math.abs(yer.x - s.x) < 0.05 && Math.abs(yer.z - s.z) < 0.05 && bakis", "bakis"],
  ["bakinmak sayaci baslatmiyor", " && bakis.x === s.bx && bakis.y === s.by", ""],
  ["turuncu zemin dosenmiyor", "      turuncuZemin(p);\n", ""],
  ["zemin yaricapi 4", "const ZEMIN_YARICAP = 5;", "const ZEMIN_YARICAP = 4;"],
  ["zemin kare, daire degil", "if (dx * dx + dz * dz > r2) continue;", ""],
  ["zemin koseli: capraz bes blok disarida", "(ZEMIN_YARICAP + 0.5) ** 2", "(ZEMIN_YARICAP - 0.5) ** 2"],
  ["zemin ayak hizasinda, altinda degil", "for (let dy = -1; dy < ZEMIN_BOSLUK; dy++) {", "for (let dy = 0; dy < ZEMIN_BOSLUK; dy++) {"],
  ["zeminin ustundeki yesil kalkmiyor", "else if (YESIL[blok.typeId]) blok.setType(\"minecraft:air\");", ""],
  ["zeminin ustundeki her sey kalkiyor", "else if (YESIL[blok.typeId]) blok.setType", "else blok.setType"],
  ["basin ustu temizlenmiyor", "const ZEMIN_BOSLUK = 4;", "const ZEMIN_BOSLUK = 2;"],
  ["dunyaya her giriste zemin doseniyor", "!ev.initialSpawn || !ev.player.getDynamicProperty(DOGDU)", "true"],
  ["olumden sonra zemin dosenmiyor", "!ev.initialSpawn || !ev.player.getDynamicProperty(DOGDU)", "ev.initialSpawn"],
  ["turuncu blok her seferinde yeniden yaziliyor", "if (blok.typeId !== ZEMIN) blok.setType(ZEMIN);", "blok.setType(ZEMIN);"],
  ["baska nedenle olen denetlenmeye devam ediyor", "if (d) d.oldu = true;", ""],
  ["mod degisince koruma yok", "if (!d || d.mod !== mod) {", "if (!d) {"],
  ["egilen oyuncunun boyu kisalmiyor", "if (p.isSneaking) return 1.5;", ""],
  ["yukseklik siniri kirpilmiyor", "Math.min(Math.floor(ust + EN_BUYUK_PAY), sinir.max - 1)", "Math.floor(ust + EN_BUYUK_PAY)"],
  ["yuklenmemis chunk hata atiyor", "const blok = dim.getBlock(yer);\n        if (!blok) continue;", "const blok = dim.getBlock(yer);"],
  ["zemin dosenirken yuklenmemis chunk hata atiyor", "if (!blok) continue;                   // yuklenmemis chunk", ""],
  ["olmayan API cagrisi", "p.kill()", "p.oldur()"],
  ["geri sayim gosterilmiyor", "p.onScreenDisplay.setActionBar(degdigiYesil(p)", "(()=>{})(degdigiYesil(p)"],
  ["beklerken yazi gosterilmiyor", "if (simdi % 20 === 0) p.onScreenDisplay.setActionBar(", "if (simdi % 20 === 0) (()=>{})("],
];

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
