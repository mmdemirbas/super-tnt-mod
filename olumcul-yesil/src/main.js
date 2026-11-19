// Olumcul Yesil — yesil bir bloga DEGEN oyuncu olur. Esyalarina dokunulmaz:
// oyun onlari her olumde oldugu gibi oyuncunun oldugu yere dusurur.
//
// Kural tek cumle: oyuncunun govde kutusu yesil bir blogun kutusuna degiyorsa
// olur. Uzaktan kazmak, kazilan blogu yerden almak, yesil bir blogu elde ya da
// envanterde tasimak degmek DEGILDIR; bunlar icin ayrica kod yok, kural zaten
// yalniz dunyadaki bloklara bakiyor.
//
// Betik API'si @minecraft/server 2.3.0: bataklik suyunu ayirt etmek icin
// dimension.getBiome gerekir, o da 2.3.0'da geldi.
import { world, system, GameMode } from "@minecraft/server";

// blok kimligi -> sekil. build.py doldurur (liste orada, tek yerde).
const YESIL = __YESIL__;

// Sekil: blogun hucre icinde kapladigi kutu.
//   ic  — yatayda kenarlardan iceri cekilme
//   boy — yukseklik
//   pay — "degme" payi. Kati bloklarda oyuncu blogun ICINE giremez, ustunde
//         durur ya da yanina yaslanir; kutular yalniz yuzey yuzeye gelir. Pay
//         bu temasi yakalar. Icinden yurunen bitkilerde ve suda pay 0: gercek
//         ic ice gecme aranir, yoksa yanindan gecen de olurdu.
const SEKIL = {
  dolu:  { ic: 0,   boy: 1,   pay: 0.02 },
  yassi: { ic: 0,   boy: 0.1, pay: 0.02 },
  bitki: { ic: 0.1, boy: 1,   pay: 0 },
  su:    { ic: 0,   boy: 0.9, pay: 0 },
};
const SU = new Set(["minecraft:water", "minecraft:flowing_water"]);
const EN_BUYUK_PAY = 0.02;
const YARI_EN = 0.3;                 // oyuncu 0.6 blok genisliginde
const KORUMA = 60;                   // dogunca 3 saniye (20 tick = 1 sn)
const UYARI_ARASI = 200;             // gunluge en cok 10 saniyede bir hata
// Dogustan sonra durusun kaydedilmesine kadar gecen sure. Oyun, oyuncuyu
// playerSpawn'dan SONRA dogma noktasina tasiyabiliyor; durus hemen kaydedilirse
// o tasima "hareket" sayilir ve sayac kendiliginden baslar.
const YERLESME = 20;
// Dogulan yer: ayagin altinda turuncu bir daire, ustunde yesilden arinmis bosluk.
const ZEMIN = "minecraft:orange_concrete";
const ZEMIN_YARICAP = 5;
const ZEMIN_BOSLUK = 4;              // dairenin ustunde temizlenen yukseklik (ziplama payiyla)
const YUVA = "olumcul_yesil:yuva";   // oyuncunun bu dunyada ILK dogdugu yer; her olumden sonra oraya doner

// oyuncu kimligi -> { koruma: bitis tick'i, oldu: yeniden dogmayi bekliyor,
//                    durus: hareket bekleniyorsa dogdugu yer ve bakis; henuz
//                           kaydedilmediyse kaydedilecegi tick; beklenmiyorsa null }
const durum = new Map();

function oyuncuBoyu(p) {
  if (p.isSleeping) return 0.2;
  if (p.isSwimming || p.isGliding) return 0.6;
  if (p.isSneaking) return 1.5;
  return 1.8;
}

function bataklikMi(dim, yer) {
  // Bedrock'ta kimlikler: swampland, swampland_mutated, mangrove_swamp.
  return dim.getBiome(yer).id.includes("swamp");
}

// Oyuncunun degdigi ilk yesil blok; yoksa undefined.
function degdigiYesil(p) {
  const dim = p.dimension;
  const { x, y, z } = p.location;
  const ust = y + oyuncuBoyu(p);
  const sinir = dim.heightRange;
  const y0 = Math.max(Math.floor(y - EN_BUYUK_PAY), sinir.min);
  const y1 = Math.min(Math.floor(ust + EN_BUYUK_PAY), sinir.max - 1);
  for (let bx = Math.floor(x - YARI_EN - EN_BUYUK_PAY); bx <= Math.floor(x + YARI_EN + EN_BUYUK_PAY); bx++) {
    for (let bz = Math.floor(z - YARI_EN - EN_BUYUK_PAY); bz <= Math.floor(z + YARI_EN + EN_BUYUK_PAY); bz++) {
      for (let by = y0; by <= y1; by++) {
        const yer = { x: bx, y: by, z: bz };
        const blok = dim.getBlock(yer);
        if (!blok) continue;                       // yuklenmemis chunk
        let ad = YESIL[blok.typeId];
        if (!ad && SU.has(blok.typeId)) ad = "su";
        if (!ad) continue;
        const s = SEKIL[ad];
        const degiyor =
          x - YARI_EN < bx + 1 - s.ic + s.pay && x + YARI_EN > bx + s.ic - s.pay &&
          z - YARI_EN < bz + 1 - s.ic + s.pay && z + YARI_EN > bz + s.ic - s.pay &&
          y < by + s.boy + s.pay && ust > by - s.pay;
        if (!degiyor) continue;
        if (ad === "su" && !bataklikMi(dim, yer)) continue;
        return blok;
      }
    }
  }
  return undefined;
}

// Oyuncunun ayak hizasinin bir altina ZEMIN_YARICAP yaricapli turuncu daire
// doser, dairenin ustundeki yesil bloklari kaldirir. Yesil olmayan engellere
// (toprak yamac, agac govdesi) dokunmaz. Iki kez calismasi ayni sonucu verir.
function turuncuZemin(dim, yer) {
  const ox = Math.floor(yer.x), oz = Math.floor(yer.z);
  const oy = Math.floor(yer.y + 0.01);
  const sinir = dim.heightRange;
  const r2 = (ZEMIN_YARICAP + 0.5) ** 2;       // yarim blok pay: daire koseli degil yuvarlak cikar
  for (let dx = -ZEMIN_YARICAP; dx <= ZEMIN_YARICAP; dx++) {
    for (let dz = -ZEMIN_YARICAP; dz <= ZEMIN_YARICAP; dz++) {
      if (dx * dx + dz * dz > r2) continue;
      for (let dy = -1; dy < ZEMIN_BOSLUK; dy++) {
        const y = oy + dy;
        if (y < sinir.min || y >= sinir.max) continue;
        const blok = dim.getBlock({ x: ox + dx, y, z: oz + dz });
        if (!blok) continue;                   // yuklenmemis chunk
        if (dy === -1) { if (blok.typeId !== ZEMIN) blok.setType(ZEMIN); }
        else if (YESIL[blok.typeId]) blok.setType("minecraft:air");
      }
    }
  }
}

function oldur(p, blok, d, simdi) {
  const neye = SU.has(blok.typeId) ? { text: "bataklık suyu" } : { translate: blok.localizationKey };
  world.sendMessage({ rawtext: [
    { text: "§2☠ §f" + p.name + " §7yeşile dokundu (§a" }, neye, { text: "§7)." },
  ] });
  if (p.kill()) d.oldu = true;
  else d.koruma = simdi + KORUMA;                  // olmediyse her tick yeniden deneme
}

// Dogdugu yerde, dogdugu yone bakarak mi duruyor? Dusmek (y) hareket sayilmaz.
function kipirdamadi(p, d, simdi) {
  const yer = p.location, bakis = p.getRotation();
  if (typeof d.durus === "number") {
    if (simdi < d.durus) return true;
    // Zemin de simdi doseniyor: playerSpawn aninda oyuncunun yeri henuz kesin degil.
    // Her dogusta ve dunyaya her giriste bir kez (d.zemin'i playerSpawn koyar);
    // saglam bolgede hicbir blok yazilmaz.
    if (d.zemin) {
      const yuva = p.getDynamicProperty(YUVA);
      if (yuva) {
        // Onarim KAYITLI yere yapilir, oyuncunun o anki yerine degil: ziplarken
        // onarilirsa zemin bir blok yukari dosenir (tablette oldu, 2026-11-20).
        turuncuZemin(world.getDimension("overworld"), yuva);
      } else {
        // Ilk dogus: ayaklar yere basana kadar bekle. Havadayken (ziplama, dusme)
        // olculen yukseklik zemini havaya doser. Suda dogan icin yer suyun dibi
        // degil oldugu yerdir.
        if (!p.isOnGround && !p.isInWater) return true;
        turuncuZemin(p.dimension, yer);
        p.setDynamicProperty(YUVA, { x: yer.x, y: yer.y, z: yer.z });
      }
    }
    d.durus = { x: yer.x, z: yer.z, bx: bakis.x, by: bakis.y };
  }
  const s = d.durus;
  return Math.abs(yer.x - s.x) < 0.05 && Math.abs(yer.z - s.z) < 0.05 && bakis.x === s.bx && bakis.y === s.by;
}

function denetle(p, simdi) {
  const mod = p.getGameMode();
  let d = durum.get(p.id);
  // Ilk gorus (betik yeniden yuklendi): dogmus gibi koruma ver. Koruma YALNIZ
  // dogusta vardir; mod degistirmek ya da baska bir sey yeni koruma vermez.
  if (!d) {
    d = { koruma: simdi + KORUMA, oldu: false, durus: simdi + YERLESME };
    durum.set(p.id, d);
  }
  if (mod !== GameMode.Survival && mod !== GameMode.Adventure) return;
  if (d.oldu) return;
  // Sayac oyuncunun ilk hareketiyle baslar. playerSpawn, ekran daha yuklenirken
  // gelir; sayac o an baslasa yavas bir cihazda oyuncu dunyayi gormeden olur
  // (emulatorde oldu, 2026-11-19).
  if (d.durus) {
    if (kipirdamadi(p, d, simdi)) {
      d.koruma = simdi + KORUMA;
      if (simdi % 20 === 0) p.onScreenDisplay.setActionBar("§aKoruma: §fhareket edince " + KORUMA / 20 + " sn başlar");
      return;
    }
    d.durus = null;
  }
  const kalan = d.koruma - simdi;
  if (kalan <= 0) {
    // Binekteyken (tekne, at, vagon) yesile degen oyuncu degil binektir: arada
    // baska bir sey var. Inince kural yeniden isler.
    if (p.getComponent("minecraft:riding")?.entityRidingOn) return;
    // Bu tick'te baska bir nedenle olen oyuncu: entityDie olayi tick'in sonunda
    // gelir, o yuzden cana da bakilir. Yoksa bogularak olen icin de "yesile
    // dokundu" duyurusu cikar (emulatorde oldu, 2026-11-20).
    if (p.getComponent("minecraft:health").currentValue <= 0) return;
    const blok = degdigiYesil(p);
    if (blok) oldur(p, blok, d, simdi);
    return;
  }
  if (kalan % 10 === 0) {
    p.onScreenDisplay.setActionBar("§aKoruma: §f" + Math.ceil(kalan / 20) + " sn");
  }
}

world.afterEvents.playerSpawn.subscribe((ev) => {
  const p = ev.player;
  const yuva = p.getDynamicProperty(YUVA);
  // Olumden sonra oyuncu oldugu ya da yattigi yerde degil, bu dunyada ilk
  // dogdugu turuncu bolgede dogar. Ilk dogusun yeri hep ust dunyadadir.
  if (!ev.initialSpawn && yuva) p.teleport(yuva, { dimension: world.getDimension("overworld") });
  durum.set(p.id, { koruma: system.currentTick + KORUMA, oldu: false, durus: system.currentTick + YERLESME, zemin: true });
});

// Baska bir nedenle olen (iskelet, dusme) oyuncu da yeniden dogana kadar
// denetlenmez: yoksa cimde yatan olu icin ikinci bir duyuru cikar
// (emulatorde oldu, 2026-11-19).
world.afterEvents.entityDie.subscribe((ev) => {
  const d = durum.get(ev.deadEntity.id);
  if (d) d.oldu = true;
});

world.afterEvents.playerLeave.subscribe((ev) => { durum.delete(ev.playerId); });

let sonUyari = -UYARI_ARASI;
system.runInterval(() => {
  const simdi = system.currentTick;
  for (const p of world.getAllPlayers()) {
    try {
      denetle(p, simdi);
    } catch (e) {
      // Tek oyuncudaki hata digerlerinin denetimini durdurmasin; gunluge en
      // cok 10 saniyede bir dusur.
      if (simdi - sonUyari >= UYARI_ARASI) {
        sonUyari = simdi;
        console.warn("[olumcul-yesil] " + (e && e.stack ? e.stack : e));
      }
    }
  }
}, 1);
