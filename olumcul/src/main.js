// Olumcul <Renk> — o renkteki bir bloga ya da moba DEGEN oyuncu olur.
// Esyalarina dokunulmaz: oyun onlari her olumde oldugu gibi olunen yere dusurur.
//
// Tek betik, birden cok paket: build.py bu dosyayi her renk icin bir kez,
// __RENK__ yerine o rengin tablosunu koyarak uretir (Olumcul Yesil, Olumcul Gri).
//
// Kural tek cumle: oyuncunun govde kutusu o renkteki bir blogun ya da mobun
// kutusuna degiyorsa olur. Uzaktan kazmak, kazilan blogu yerden almak, o
// renkteki bir blogu elde ya da envanterde tasimak degmek DEGILDIR; bunlar icin
// ayrica kod yok, kural zaten yalniz dunyadaki bloklara ve moblara bakiyor.
//
// Betik API'si @minecraft/server 2.3.0: bataklik suyunu ayirt etmek icin
// dimension.getBiome gerekir, o da 2.3.0'da geldi.
import { world, system, GameMode, ItemStack } from "@minecraft/server";

// build.py doldurur (listeler orada, tek yerde):
//   ad      — paketin kisa adi (yesil, gri): kalici ozellik ve gunluk adlari
//   dokundu — duyurudaki soz ("yeşile dokundu")
//   vurgu   — duyuruda dokunulan seyin renk kodu
//   bloklar — blok kimligi -> sekil
//   moblar  — mob kimligi -> [en, boy] (govde kutusu, blok cinsinden)
//   yun     — bu renkten sayilan koyun yunu renkleri (minecraft:color degerleri)
//   su      — bataklik suyu da bu renkten mi sayilir
const RENK = __RENK__;
const BLOKLAR = RENK.bloklar;
const MOBLAR = RENK.moblar;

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
// Renk GORUNENE gore sayilir, blogun adina gore degil:
//   - Ustune kar yagmis cim blogu ustten de yandan da beyaz gorunur: yesil degil.
//   - Tek kat kar ortusunun carpismasi yoktur; oyuncu alttaki bloga basar ama
//     gordugu ve bastigi yuz kardir. O yuzden ustu kar ortulu HER blogun ust
//     yuzu dokunulmaz sayilir; yan yuzleri kendi renginde kalir.
const KAR = new Set(["minecraft:snow_layer", "minecraft:snow", "minecraft:powder_snow"]);
const KARLANINCA_BEYAZ = new Set(["minecraft:grass_block"]);
const EN_BUYUK_PAY = 0.02;
const YARI_EN = 0.3;                 // oyuncu 0.6 blok genisliginde
const KORUMA = 60;                   // dogunca 3 saniye (20 tick = 1 sn)
const UYARI_ARASI = 200;             // gunluge en cok 10 saniyede bir hata
// Dogustan sonra durusun kaydedilmesine kadar gecen sure. Oyun, oyuncuyu
// playerSpawn'dan SONRA dogma noktasina tasiyabiliyor; durus hemen kaydedilirse
// o tasima "hareket" sayilir ve sayac kendiliginden baslar.
const YERLESME = 20;
const YENIDEN_DENE = 10;             // yuklenmemis kalan bolge kac tick'te bir yeniden denenir
// Dogulan yer: ayagin altinda turuncu bir daire, ustunde olumcul renkten arinmis bosluk.
const ZEMIN = "minecraft:orange_concrete";
const ZEMIN_YARICAP = 5;
const ZEMIN_BOSLUK = 4;              // dairenin ustunde temizlenen yukseklik (ziplama payiyla)
const YUVA = "olumcul_" + RENK.ad + ":yuva";   // oyuncunun bu dunyada ILK dogdugu yer; her olumden sonra oraya doner

// oyuncu kimligi -> { koruma: bitis tick'i, oldu: yeniden dogmayi bekliyor,
//                    durus: hareket bekleniyorsa dogdugu yer ve bakis; henuz
//                           kaydedilmediyse kaydedilecegi tick; beklenmiyorsa null,
//                    zemin: turuncu bolge kurulacak/onarilacak mi,
//                    dene: bolge tamamlanamadiysa yeniden denenecegi tick,
//                    bosalt: koruma suruyor, bolgedeki olumcul moblar uzaklastirilir }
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

// Oyuncunun degdigi ilk olumcul blok; yoksa undefined.
function degdigiBlok(p) {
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
        let ad = BLOKLAR[blok.typeId];
        if (!ad && RENK.su && SU.has(blok.typeId)) ad = "su";
        if (!ad) continue;
        const s = SEKIL[ad];
        const degiyor =
          x - YARI_EN < bx + 1 - s.ic + s.pay && x + YARI_EN > bx + s.ic - s.pay &&
          z - YARI_EN < bz + 1 - s.ic + s.pay && z + YARI_EN > bz + s.ic - s.pay &&
          y < by + s.boy + s.pay && ust > by - s.pay;
        if (!degiyor) continue;
        if (ad === "su" && !bataklikMi(dim, yer)) continue;
        if (by + 1 < sinir.max) {
          const ustu = dim.getBlock({ x: bx, y: by + 1, z: bz });
          if (ustu && KAR.has(ustu.typeId)) {
            if (KARLANINCA_BEYAZ.has(blok.typeId)) continue;
            // Yalniz ustten degiyorsa (ayaklar blogun ust yuzunde): karin ustunde.
            if (ustu.typeId === "minecraft:snow_layer" && y >= by + s.boy - s.pay) continue;
          }
        }
        return blok;
      }
    }
  }
  return undefined;
}

// Mob olumcul renkteyse govde olcusu [en, boy]; degilse undefined. Betik API'si
// 2.3.0'da varligin govde kutusunu vermiyor (getAABB 2.5.0), olculer tablodan
// gelir; yavrular ve kucuk balciklar yetiskin olcusuyle sayilir.
const KOYUN = [0.9, 1.3];
function mobOlcusu(mob) {
  const olcu = MOBLAR[mob.typeId];
  if (olcu) return olcu;
  // Koyunun rengi yunundedir: yalniz yunu bu renkteyse ve kirkilmamissa.
  if (mob.typeId === "minecraft:sheep" && !mob.getComponent("minecraft:is_sheared") &&
      RENK.yun.includes(mob.getComponent("minecraft:color")?.value)) return KOYUN;
  return undefined;
}

// Oyuncunun degdigi ilk olumcul mob; yoksa undefined.
const MOB_MENZIL = 5;                // en iri mobun yari eni + oyuncu boyu, payiyla
function degdigiMob(p) {
  const { x, y, z } = p.location;
  const ust = y + oyuncuBoyu(p);
  for (const mob of p.dimension.getEntities({ location: p.location, maxDistance: MOB_MENZIL })) {
    const olcu = mobOlcusu(mob);
    if (!olcu) continue;
    const m = mob.location, r = olcu[0] / 2;
    if (x - YARI_EN < m.x + r + EN_BUYUK_PAY && x + YARI_EN > m.x - r - EN_BUYUK_PAY &&
        z - YARI_EN < m.z + r + EN_BUYUK_PAY && z + YARI_EN > m.z - r - EN_BUYUK_PAY &&
        y < m.y + olcu[1] + EN_BUYUK_PAY && ust > m.y - EN_BUYUK_PAY) return mob;
  }
  return undefined;
}

// Cocugun hayvani dunyadan silinmez: evcil olan, isim verilen ve koyun (boyali
// koyunu dogada gri dogandan ayirt etmenin yolu yok, o yuzden her koyun).
function korunur(mob) {
  return mob.typeId === "minecraft:sheep" || !!mob.nameTag || !!mob.getComponent("minecraft:is_tamed");
}

// Bolgenin disinda, [en, boy] olculu bir mobun durabilecegi yer: altinda zemin,
// govdesinin kaplayacagi hucreler hava. Bulunamazsa undefined.
const TASIMA_YARICAPLARI = [9, 11, 13];   // hepsi korunan bolgenin disinda
const TEHLIKELI_TABAN = new Set(["minecraft:magma", "minecraft:cactus", "minecraft:campfire",
  "minecraft:soul_campfire", "minecraft:fire", "minecraft:soul_fire", "minecraft:sweet_berry_bush"]);
function guvenliYer(dim, merkez, [en, boy]) {
  const sinir = dim.heightRange, yan = Math.ceil((en - 1) / 2), kat = Math.ceil(boy);
  const bosMu = (x, y, z) => {
    for (let dx = -yan; dx <= yan; dx++) {
      for (let dz = -yan; dz <= yan; dz++) {
        for (let dy = 0; dy < kat; dy++) if (!dim.getBlock({ x: x + dx, y: y + dy, z: z + dz })?.isAir) return false;
      }
    }
    return true;
  };
  for (const r of TASIMA_YARICAPLARI) {
    for (let k = 0; k < 8; k++) {
      const x = Math.floor(merkez.x + r * Math.cos(k * Math.PI / 4));
      const z = Math.floor(merkez.z + r * Math.sin(k * Math.PI / 4));
      for (let y = Math.floor(merkez.y) + 4; y >= Math.floor(merkez.y) - 4; y--) {
        if (y - 1 < sinir.min || y + kat > sinir.max) continue;
        const taban = dim.getBlock({ x, y: y - 1, z });
        if (taban && !taban.isAir && !taban.isLiquid && !TEHLIKELI_TABAN.has(taban.typeId) && bosMu(x, y, z)) {
          return { x: x + 0.5, y, z: z + 0.5 };
        }
      }
    }
  }
  return undefined;
}

// Turuncu bolgedeki olumcul moblari uzaklastirir: dogan oyuncu, orada bekleyen
// bir zombi yuzunden dogar dogmaz olmesin. Sahipsiz mob dunyadan kaldirilir;
// korunan hayvan bolgenin disina tasinir, yer yoksa oldugu yerde kalir. Yalniz
// koruma surerken cagrilir; koruma bitince bolgeye giren mob yerinde kalir.
const BOLGE_YUKSEKLIK = 6;
function bolgeyiBosalt(dim, merkez) {
  const menzil = ZEMIN_YARICAP + 1.5;          // dairenin kenarindaki mobun govdesi de sayilsin
  for (const mob of dim.getEntities({ location: merkez, maxDistance: menzil + BOLGE_YUKSEKLIK })) {
    if (!mobOlcusu(mob)) continue;
    const m = mob.location;
    if (Math.hypot(m.x - merkez.x, m.z - merkez.z) > menzil || Math.abs(m.y - merkez.y) > BOLGE_YUKSEKLIK) continue;
    if (!korunur(mob)) { mob.remove(); continue; }
    const yer = guvenliYer(dim, merkez, mobOlcusu(mob));
    if (yer) mob.teleport(yer);
  }
}

// Envanterli blogun (ocak, huni, firlatici, sandik, kutu) icindekileri `yer`e
// doker; yoksa blok degisirken cocugun esyalari da yok olurdu. Yuva yuva
// bosaltilir: yarida kesilirse yeniden denemede ayni esya iki kez dokulmez.
function icindekileriDok(dim, blok, yer) {
  const ic = blok.getComponent("minecraft:inventory")?.container;
  if (!ic) return;
  for (let i = 0; i < ic.size; i++) {
    const esya = ic.getItem(i);
    if (!esya) continue;
    dim.spawnItem(esya, yer);
    ic.setItem(i, undefined);
  }
}

// Oyuncunun ayak hizasinin bir altina ZEMIN_YARICAP yaricapli turuncu daire
// doser, dairenin ustundeki olumcul bloklari kaldirir. Baska engellere
// (toprak yamac, agac govdesi) dokunmaz. Degisen envanterli blogun icindekiler
// zeminin ustune dokulur. Iki kez calismasi ayni sonucu verir. Bolgenin her
// blogu okunabildiyse true doner; yuklenmemis parca kaldiysa false.
function turuncuZemin(dim, yer) {
  const ox = Math.floor(yer.x), oz = Math.floor(yer.z);
  const oy = Math.floor(yer.y + 0.01);
  const sinir = dim.heightRange;
  const r2 = (ZEMIN_YARICAP + 0.5) ** 2;       // yarim blok pay: daire koseli degil yuvarlak cikar
  let tam = true;
  for (let dx = -ZEMIN_YARICAP; dx <= ZEMIN_YARICAP; dx++) {
    for (let dz = -ZEMIN_YARICAP; dz <= ZEMIN_YARICAP; dz++) {
      if (dx * dx + dz * dz > r2) continue;
      for (let dy = -1; dy < ZEMIN_BOSLUK; dy++) {
        const y = oy + dy;
        if (y < sinir.min || y >= sinir.max) continue;
        const blok = dim.getBlock({ x: ox + dx, y, z: oz + dz });
        if (!blok) { tam = false; continue; }  // yuklenmemis chunk
        const degistir = (yeni) => {
          icindekileriDok(dim, blok, { x: ox + dx + 0.5, y: Math.max(y, oy) + 0.5, z: oz + dz + 0.5 });
          blok.setType(yeni);
        };
        if (dy === -1) { if (blok.typeId !== ZEMIN) degistir(ZEMIN); }
        else if (BLOKLAR[blok.typeId]) degistir("minecraft:air");
      }
    }
  }
  return tam;
}

// Oyuncu turuncu bolgesinin icinde mi?
function bolgede(p) {
  const yuva = p.getDynamicProperty(YUVA);
  if (!yuva || p.dimension.id !== "minecraft:overworld") return false;
  const yer = p.location;
  return Math.hypot(yer.x - yuva.x, yer.z - yuva.z) <= ZEMIN_YARICAP + 1 && Math.abs(yer.y - yuva.y) <= BOLGE_YUKSEKLIK;
}

// neye: dokunulan blok ya da mob (ikisinin de typeId ve localizationKey'i var).
function oldur(p, neye, d, simdi) {
  const adi = SU.has(neye.typeId) ? { text: "bataklık suyu" } : { translate: neye.localizationKey };
  world.sendMessage({ rawtext: [
    { text: "§2☠ §f" + p.name + " §7" + RENK.dokundu + " (" + RENK.vurgu }, adi, { text: "§7)." },
  ] });
  if (p.kill()) d.oldu = true;
  else d.koruma = simdi + KORUMA;                  // olmediyse her tick yeniden deneme
}

// Baslangic esyalari: dunyada ILK dogusta bir kez verilir (olunce yenisi yok).
const BASLANGIC = [["minecraft:wooden_shovel", 1], ["minecraft:oak_planks", 5]];
function baslangicEsyalari(p) {
  const kap = p.getComponent("minecraft:inventory").container;
  // Iki renk paketi ayni dunyada aciksa ikisi de buraya gelir; kurek zaten
  // varsa oteki paket vermistir.
  for (let i = 0; i < kap.size; i++) if (kap.getItem(i)?.typeId === BASLANGIC[0][0]) return;
  for (const [kimlik, adet] of BASLANGIC) kap.addItem(new ItemStack(kimlik, adet));
}

// Dogustan sonra turuncu bolgeyi kurar ya da onarir. Doner: bolge tamamsa true;
// yuklenmemis parca kaldiysa false (yeniden denenmeli); ilk dogusta oyuncu
// henuz yere basmadiysa undefined.
// Her dogusta ve dunyaya her giriste (d.zemin'i playerSpawn koyar), tamamlanana
// kadar; saglam bolgede hicbir blok yazilmaz.
function zeminiKur(p) {
  const yuva = p.getDynamicProperty(YUVA);
  // Onarim KAYITLI yere yapilir, oyuncunun o anki yerine degil: ziplarken
  // onarilirsa zemin bir blok yukari dosenir (tablette oldu, 2026-11-20).
  if (yuva) return turuncuZemin(world.getDimension("overworld"), yuva);
  // Yuva ust dunyada aranir: Nether'de ya da End'de gorulen oyuncunun yeri
  // kaydedilmez, ust dunyada ilk dogusu beklenir.
  if (p.dimension.id !== "minecraft:overworld") return true;
  // Ilk dogus: ayaklar yere basar basmaz, DOGULAN yere dosenir. Beklenirse kosan
  // oyuncu ilerlemis olur ve bolge dogulan yerden kayar (tablette oldu,
  // 2026-11-20). Havadayken (dusme, ziplama) olculen yukseklik de zemini havaya
  // doser, o yuzden yere basmasi beklenir. Suda dogan icin yer suyun dibi degil
  // oldugu yerdir.
  if (!p.isOnGround && !p.isInWater) return undefined;
  const yer = p.location;
  const tam = turuncuZemin(p.dimension, yer);
  p.setDynamicProperty(YUVA, { x: yer.x, y: yer.y, z: yer.z });
  baslangicEsyalari(p);
  return tam;
}

// Dogdugu yerde, dogdugu yone bakarak mi duruyor? Dusmek (y) hareket sayilmaz.
function kipirdamadi(p, d, simdi) {
  const yer = p.location, bakis = p.getRotation();
  if (typeof d.durus === "number") {
    if (simdi < d.durus) return true;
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
  if (d.zemin && simdi >= (d.dene ?? 0)) {
    const tam = zeminiKur(p);
    if (tam === undefined) { d.koruma = simdi + KORUMA; return; }   // henuz yere basmadi
    if (tam) d.zemin = false; else d.dene = simdi + YENIDEN_DENE;
    d.bosalt ??= true;
  }
  // Bolge tamamlanmadi ve oyuncu orada: ayaginin altinda hala olumcul blok
  // olabilir. Uzaktaki oyuncuya koruma verilmez; onarim yine de beklenir.
  if (d.zemin && bolgede(p)) d.koruma = simdi + KORUMA;
  // Koruma surerken turuncu bolgede olumcul mob birakilmaz.
  if (d.bosalt && simdi % 10 === 0) {
    const yuva = p.getDynamicProperty(YUVA);
    if (yuva) bolgeyiBosalt(world.getDimension("overworld"), yuva);
  }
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
    d.bosalt = false;
    // Bu tick'te baska bir nedenle olen oyuncu: entityDie olayi tick'in sonunda
    // gelir, o yuzden cana da bakilir. Yoksa bogularak olen icin de "dokundu"
    // duyurusu cikar (emulatorde oldu, 2026-11-20).
    if (p.getComponent("minecraft:health").currentValue <= 0) return;
    // Binekteyken (tekne, at, vagon) yerdeki bloga degen oyuncu degil binektir:
    // arada baska bir sey var; inince kural yeniden isler. Moblar icin boyle bir
    // ara yok: teknedeki oyuncuya zombi degerse degmistir, bindigi at olumcul
    // renkteyse ona degiyordur.
    const binekte = !!p.getComponent("minecraft:riding")?.entityRidingOn;
    const neye = degdigiMob(p) ?? (binekte ? undefined : degdigiBlok(p));
    if (neye) oldur(p, neye, d, simdi);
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
        console.warn("[olumcul-" + RENK.ad + "] " + (e && e.stack ? e.stack : e));
      }
    }
  }
}, 1);
