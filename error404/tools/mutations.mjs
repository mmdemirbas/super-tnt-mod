// sim.mjs gercekten bir sey yakaliyor mu? Betigi bilerek bozar, sim'in
// DUSMESINI bekler. Bozuk betikle yesil kalan bir sim, o kurali denetlemiyor
// demektir.
//
//     node error404/tools/mutations.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { cpus, tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, "..", "error_404_BP", "scripts", "main.js");
const js = readFileSync(SRC, "utf8");

// [ad, aranan, yerine]
const MUTASYONLAR = [
  // 1. kirma sayaci
  ["her 3 blokta olay", "const KIRMA_ESIGI = 4;", "const KIRMA_ESIGI = 3;"],
  ["sayac olaydan sonra sifirlanmiyor", "kirilan.set(p.id, n >= KIRMA_ESIGI ? 0 : n);", "kirilan.set(p.id, n);"],
  ["hicbir sey olmayan 4. blok", "if (!OLAYLAR[i](p)) OLAYLAR[0](p);", "OLAYLAR[i](p);"],
  ["kisa korluk 1 saniye", "const KISA_KORLUK = 60;", "const KISA_KORLUK = 20;"],
  ["gast sesi yerine olmayan ses", '"mob.ghast.scream"', '"mob.ghast.scream2"'],
  ["fisilti mesaji yok", '    p.sendMessage("§c<Error_404> Kazmayı bırak...");\n', ""],
  ["yildirim 5 blok uzaga", "const SIMSEK_UZAKLIK = 10;", "const SIMSEK_UZAKLIK = 5;"],
  ["yildirim yuklenmemis yere", "  if (!p.dimension.isChunkLoaded(yer)) return false;\n", ""],
  ["mor bolge 5x5", "const MOR_YARICAP = 3;", "const MOR_YARICAP = 2;"],
  ["mor bolge ayak hizasindan baslar", "for (let dy = 1; dy <= MOR_DERINLIK; dy++) {", "for (let dy = 0; dy <= MOR_DERINLIK; dy++) {"],
  ["her blok mora doner", "if (b?.typeId !== TAS) continue;", "if (!b) continue;"],
  ["dunyanin dibinde sinir denetimi yok", "    if (y < dim.heightRange.min) break;\n", ""],
  ["oyuncudan cikinca sayac kalir", "  kirilan.delete(ev.playerId);\n", ""],
  // 2. derin bolge
  ["bolge y=14'te baslar", "Math.floor(p.location.y) <= DERIN_Y", "Math.floor(p.location.y) < DERIN_Y"],
  ["yalniz duz derin tas sayilir", 'b.typeId.includes("deepslate")', 'b.typeId === "minecraft:deepslate"'],
  ["disari payi yok", "if (++d.disari >= DISARI_PAYI) d.sure = 0;", "d.sure = 0;"],
  ["saldiridan sonra ara yok", "d.sure = -SALDIRIDAN_SONRA_ARA;", "d.sure = 0;"],
  ["saldiri 6 saniyede", "const UYARIDAN_SALDIRIYA = 140;", "const UYARIDAN_SALDIRIYA = 120;"],
  ["uzun korluk 7 saniye", "const UZUN_KORLUK = 160;", "const UZUN_KORLUK = 140;"],
  ["tarifteki yanlis ses adi", '"mob.endermen.stare"', '"mob.enderman.stare"'],
  ["izleyici de bolgede", "\n    && p.getGameMode() !== GameMode.Spectator", ""],
  ["Nether de bolge", 'p.dimension.id === "minecraft:overworld" && ', ""],
  ["virus mesaji sohbete gitmiyor", '  p.sendMessage("§4[SYSTEM] §cVirüs oyunu ele geçirdi!");\n', ""],
  ["boslukta dusen oyuncu hata atar", "  if (y < dim.heightRange.min) return false;   // boslukta dusuyor\n", ""],
  ["yuklenmemis chunk hata atar", "return !!b && b.typeId", "return b.typeId"],
  // 3. Glitch boss
  ["ejderha hemen kaldiriliyor", "  if (yer) glitchDogur(dim, yer);", "  if (yer) { glitchDogur(dim, yer); for (const e of ejderhalar) e.remove(); }"],
  ["ejderha hic kaldirilmiyor", "    for (const e of ejderhalar) e.remove();\n", ""],
  ["Glitch'e ad verilmiyor", "  w.nameTag = GLITCH_ADI;\n", ""],
  ["Glitch etiketlenmiyor", "  w.addTag(GLITCH_ETIKETI);\n", ""],
  ["barisci zorluk denetlenmiyor", "if (world.getDifficulty() !== Difficulty.Peaceful) {", "if (true) {"],
  ["obsidyen sutun ayirt edilmiyor", "if (alt && !SUTUN.has(alt.typeId))", "if (alt)"],
  ["End'de yer yoksa Glitch dogmuyor", "  if (dim.id !== END) return undefined;\n", "  return undefined;\n"],
  ["direnc verilmiyor", '    w.addEffect("resistance", ETKI_SURESI, { showParticles: false });\n', ""],
  ["hiz verilmiyor", '    w.addEffect("speed", ETKI_SURESI, { showParticles: false });\n', ""],
  ["etki yenilenmeden bitiyor", "const ETKI_SURESI = 40;", "const ETKI_SURESI = 10;"],
  ["kiziltas parcacigi yok", '    dim.spawnParticle("minecraft:redstone_ore_dust_particle",\n', '    (() => {})("minecraft:redstone_ore_dust_particle",\n'],
  ["yanlis parcacik adi", '"minecraft:basic_portal_particle"', '"minecraft:portal_particle"'],
  ["End tasi kana donmuyor", '  if (tas) alt.setType("minecraft:red_concrete");\n', ""],
  ["kan izi yok", '  if (ayak?.isAir) ayak.setType("minecraft:redstone_wire");\n', ""],
  ["her bloga kan dokuluyor", '  if (!tas && alt.typeId !== "minecraft:red_concrete") return;\n', ""],
  ["her 5 tick'te kukreme", "if (glitchTuru % (KUKREME_ARASI / 5) === 0)", "if (true)"],
  ["gomulen Glitch yenilenmiyor", "    glitchDogur(dim, yer, can);\n  } catch", "  } catch"],
  ["gomulen Glitch'in cani yenilenir", "  if (can !== undefined) w.getComponent(\"minecraft:health\")?.setCurrentValue(can);\n", ""],
  ["gomulen Glitch kaldirilmiyor", "    w.remove();\n    glitchDogur", "    glitchDogur"],
  ["olumde gecersiz varligin etiketine bakiliyor", "const boyut = glitchler.get(id);", "const boyut = ev.deadEntity.hasTag(GLITCH_ETIKETI) ? END : undefined;"],
  ["kayittan yuklenen Glitch tanilmiyor", "      glitchler.set(w.id, dim.id);\n      glitchIsle", "      glitchIsle"],
  ["ust dunyadaki olum de portal istiyor", "    if (boyut !== END) return;\n", ""],
  ["portal istegi saklanmiyor", "    world.setDynamicProperty(PORTAL_BEKLIYOR, true);\n", ""],
  ["portal istegi silinmiyor", "if (portalAc(end)) world.setDynamicProperty(PORTAL_BEKLIYOR, undefined);", "portalAc(end);"],
  ["acik portal cesme sayilmiyor", 'if ((yan?.isAir || yan?.typeId === "minecraft:end_portal")', "if ((yan?.isAir)"],
  ["oyuncunun koydugu sey portal olur", "if (b?.isAir && dim.getBlock", "if (b && dim.getBlock"],
  ["End'deki oyuncuya haber verilmiyor", '      p.sendMessage("§a[SYSTEM] §fGlitch silindi. Çıkış portalı açıldı.");\n', ""],
  ["her oyuncuya haber veriliyor", "      if (p.dimension.id !== END) continue;\n", ""],
  ["olmayan API cagrisi", "dim.getBlockBelow(bas,", "dim.getBlockUnder(bas,"],
];

const gecici = mkdtempSync(join(tmpdir(), "error404-mut-"));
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
