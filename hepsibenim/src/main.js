// Hepsi Benim — bir blogu kiran oyuncu, o turun dunyadaki BUTUN bloklarini alir.
//
// Kural: bir blok kirilinca o turun (typeId) yuklu butun parcalardaki (chunk)
// bloklari yok olur ve kiranin deposuna yazilir. O an yuklu olmayan parcalar,
// bir oyuncu yanlarina vardiginda ayni kurala ugrar: dunyanin neresine gidilirse
// gidilsin o tur orada da yok olur. Silme bir OLAYDIR, yasak degil: sonradan
// yere konan blok durur; ta ki biri o turden bir blogu yeniden kirana kadar.
//
// Hiz icin uc sey:
//   1. Bloklar tek tek degil, oyunun kendi fillBlocks'u ile dilim dilim silinir
//      (betik blok basina degil, 16x16xN'lik hacim basina bir cagri yapar).
//   2. Her parca yalniz kendisine henuz uygulanmamis turler icin taranir:
//      parcanin "sirasi" (uygulanan son silmenin numarasi) kalici saklanir.
//   3. Is tick'lere yayilir: tick basina BUTCE_MS, en yakin parca once. Dalga
//      oyuncudan disari dogru yayilir, oyun donmaz.
//
// Betik API'si @minecraft/server 2.3.0 (fillBlocks'un blockFilter'li ve
// ListBlockVolume donduren bicimi, isChunkLoaded, worldLoad).
import { world, system, BlockVolume, ItemStack, UnloadedChunksError } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

const HAVA = "minecraft:air";
const DEFTER = "minecraft:book";     // kullanilinca depoyu acar
const MENZIL = 16;                   // oyuncunun cevresinde bakilan parca yaricapi
const TARAMA = 20;                   // is kuyrugu kac tick'te bir yeniden kurulur
const BUTCE_MS = 20;                 // bir tick'te silmeye harcanan sure (tick 50 ms)
// Bir cagrida silinen dilimin yuksekligi. 16x16x128 = 32768 blok, /fill'in
// siniri; ustune cikilmaz. Dolu bir dilim (tas) butceyi asarsa yukseklik
// yarilanir, hizli bitiyorsa iki katina cikar: tek cagri oyunu takmaz.
const DILIM_EN_AZ = 16;
const DILIM_EN_COK = 128;
const KOVA = 16;                     // parca siralari 16x16 parcalik kovalarda saklanir
const KAYIT = 20;                    // kalici kayit araligi (tick)
const EL = 5;                        // ele verme araligi (tick)
const GOSTER = 60;                   // sayac son degisimden sonra bu kadar tick gorunur
const UYARI_ARASI = 200;             // gunluge en cok 10 saniyede bir hata

// ---- durum ----------------------------------------------------------------
// Kalici olan her sey dunyanin dynamic property'lerinde:
//   t:<tur>            "<sira>|<esya>"   o turun SON silinme sirasi ve esyasi
//   p:<boyut>:<kx>:<kz> kovadaki 256 parcanin sirasi (36'lik sayilar, virgullu)
//   d:<oyuncu>         depo: {esya: adet}
let hazir = false;                   // worldLoad'dan once dunyaya dokunulamaz
let sira = 0;                        // son silmenin numarasi; her kirma bir artirir
let dilim = 64;
let yenile = false;                  // kuyruk bir sonraki tick'te yeniden kurulsun
let kuyruk = [];                     // temizlenecek parcalar, en yakin once
let is = null;                       // suren parcanin ureteci
let isAnahtar = null;
let oyuncular = new Map();           // kimlik -> Player (her tick tazelenir)
let sonUyari = -UYARI_ARASI;
const turler = new Map();            // tur -> { sira, esya, toplam }
const kovalar = new Map();           // kova adi -> 256 sira
const depolar = new Map();           // oyuncu kimligi -> { esya: adet }
const kirliKova = new Set();
const kirliDepo = new Set();
const kiran = new Map();             // tur -> onu son kiran oyuncunun kimligi
const borc = new Map();              // oyuncu kimligi -> eline bir yigin gelecek esyalar
const gosterge = new Map();          // oyuncu kimligi -> { tur, ad, esya, n, tick }
const kap = new Map();               // tur -> blogun envanteri var mi (sandik, firin)
const ornekler = new Map();          // esya -> { boy, ad } ya da null (gecersiz esya)

function uyar(e) {
  if (system.currentTick - sonUyari < UYARI_ARASI) return;
  sonUyari = system.currentTick;
  console.warn("[hepsi] " + (e?.stack ?? e));
  // Tablette icerik gunlugu gorunmez: hata sohbete de yazilir ki oynarken fark edilsin.
  try { world.sendMessage("§c[Hepsi Benim] hata: " + (e?.message ?? e)); } catch { /* dunya henuz yuklenmedi */ }
}

const binlik = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

// Esyanin yigin boyu ve ad anahtari; esya artik yoksa (baska bir eklentinin
// blogu kaldirilmis) null.
function ornek(esya) {
  let o = ornekler.get(esya);
  if (o === undefined) {
    try {
      const yigin = new ItemStack(esya, 1);
      o = { boy: yigin.maxAmount, ad: yigin.localizationKey };
    } catch { o = null; }
    ornekler.set(esya, o);
  }
  return o;
}

// ---- parca siralari ---------------------------------------------------------
// Bir parcanin sirasi, ona uygulanmis son silmenin numarasidir. Hic gorulmemis
// parca 0'dir: simdiye kadar silinen butun turler orada bekliyor demektir.
// Anahtar boyutu da tasir: Nether ile ust dunyanin ayni koordinatlari cakismaz.
const kovaAdi = (boyut, px, pz) => `p:${boyut}:${Math.floor(px / KOVA)}:${Math.floor(pz / KOVA)}`;
const kovadaki = (px, pz) => (px & (KOVA - 1)) * KOVA + (pz & (KOVA - 1));

function kova(ad) {
  let k = kovalar.get(ad);
  if (!k) {
    const ham = world.getDynamicProperty(ad);
    k = typeof ham === "string" ? ham.split(",").map((s) => parseInt(s, 36)) : new Array(KOVA * KOVA).fill(0);
    kovalar.set(ad, k);
  }
  return k;
}
const parcaSirasi = (boyut, px, pz) => kova(kovaAdi(boyut, px, pz))[kovadaki(px, pz)];
function parcaSirasiYaz(boyut, px, pz, s) {
  const ad = kovaAdi(boyut, px, pz);
  kova(ad)[kovadaki(px, pz)] = s;
  kirliKova.add(ad);
}

// ---- depo -------------------------------------------------------------------
function depo(kimlik) {
  let d = depolar.get(kimlik);
  if (!d) {
    const ham = world.getDynamicProperty("d:" + kimlik);
    d = typeof ham === "string" ? JSON.parse(ham) : {};
    depolar.set(kimlik, d);
  }
  return d;
}

// Depodan envantere en cok `adet` tane. Envantere sigmayan depoda kalir.
// Doner: gercekten verilen adet.
function eleVer(p, esya, adet) {
  const d = depo(p.id);
  adet = Math.min(adet, d[esya] ?? 0, ornek(esya)?.boy ?? 0);
  if (adet <= 0) return 0;
  const artan = p.getComponent("minecraft:inventory").container.addItem(new ItemStack(esya, adet));
  const verilen = adet - (artan?.amount ?? 0);
  if (verilen) {
    d[esya] -= verilen;
    kirliDepo.add(p.id);
  }
  return verilen;
}

// Kirilan turden oyuncunun elinde bir yigin olsun. Doner: borc kapandi mi.
// Depo bossa (o turden henuz bir sey bulunmadi) ya da envanter doluysa borc
// surer: bulundukca, yer acildikca tamamlanir. Yigin bir kez tamamlaninca
// kapanir; sonradan bulunanlar yalniz depoya gider.
function borcuOde(p, esya) {
  const boy = ornek(esya)?.boy;
  if (!boy) return true;
  if (!depo(p.id)[esya]) return false;
  const ic = p.getComponent("minecraft:inventory").container;
  let elde = 0;
  for (let i = 0; i < ic.size; i++) {
    const e = ic.getItem(i);
    if (e?.typeId === esya) elde += e.amount;
  }
  if (elde < boy) elde += eleVer(p, esya, boy - elde);
  return elde >= boy;
}

function borclariOde() {
  for (const [kimlik, esyalar] of borc) {
    const p = oyuncular.get(kimlik);
    if (!p) { borc.delete(kimlik); continue; }
    for (const esya of esyalar) if (borcuOde(p, esya)) esyalar.delete(esya);
    if (!esyalar.size) borc.delete(kimlik);
  }
}

// n blok yok oldu: turu kiran oyuncunun (oyunda degilse parcayi bulanin) deposuna.
function ver(tur, n, bulan) {
  const t = turler.get(tur);
  t.toplam += n;
  const sahip = kiran.get(tur);
  const kime = oyuncular.has(sahip) ? sahip : bulan;
  const g = gosterge.get(kime);
  if (g?.tur === tur) { g.n += n; g.tick = system.currentTick; }
  if (!t.esya) return;               // esyasi olmayan blok (ates): yalniz yok olur
  const d = depo(kime);
  d[t.esya] = (d[t.esya] ?? 0) + n;
  kirliDepo.add(kime);
}

// ---- silme ------------------------------------------------------------------
// Hacimdeki `tur` bloklarini siler, kac tane sildigini doner.
// Envanterli bloklar (sandik, firin) tek tek ele alinir: icindekiler yere
// dokulur, yoksa cocugun esyalari sandikla birlikte yok olurdu. Bir turun
// envanterli olup olmadigi ilk rastlanan blogundan ogrenilir.
function sil(dim, hacim, tur) {
  const suz = { includeTypes: [tur] };
  let kapli = kap.get(tur);
  if (kapli === false) return dim.fillBlocks(hacim, HAVA, { blockFilter: suz }).getCapacity();
  const bulunan = dim.getBlocks(hacim, suz);
  const n = bulunan.getCapacity();
  if (!n) return 0;
  if (kapli === undefined) {
    const ilk = bulunan.getBlockLocationIterator().next().value;
    kapli = !!dim.getBlock(ilk)?.getComponent("minecraft:inventory");
    kap.set(tur, kapli);
    if (!kapli) return dim.fillBlocks(hacim, HAVA, { blockFilter: suz }).getCapacity();
  }
  for (const yer of bulunan.getBlockLocationIterator()) {
    const blok = dim.getBlock(yer);
    const ic = blok.getComponent("minecraft:inventory")?.container;
    if (ic) {
      for (let i = 0; i < ic.size; i++) {
        const e = ic.getItem(i);
        if (e) dim.spawnItem(e, { x: yer.x + 0.5, y: yer.y + 0.5, z: yer.z + 0.5 });
      }
      ic.clearAll();
    }
    blok.setType(HAVA);
  }
  return n;
}

// Bir parcayi, sirasindan sonra silinmis butun turlerden arindirir. Her yerel
// cagridan sonra `yield`: surucu butce dolunca burada keser, sonraki tick'te
// kaldigi yerden surdurur. Bir cagri hata atarsa parca isaretlenmeden birakilir
// ve sonra yeniden denenir. Parcanin is surerken bosaltilmasi olagandir (oyuncu
// yuruyor) ve sessiz gecilir; baska her hata duyurulur.
function* parcayiTemizle({ dim, px, pz, bulan }) {
  const hedef = sira;
  const eski = parcaSirasi(dim.id, px, pz);
  // En cok rastlanan tur once: karisik bir dilimde sayim erken tamamlanir.
  const bekleyen = [...turler].filter(([, t]) => t.sira > eski)
    .sort((a, b) => b[1].toplam - a[1].toplam).map(([tur]) => tur);
  const { min, max } = dim.heightRange;
  for (let y = min; y < max;) {
    const ust = Math.min(y + dilim, max);
    const hacim = new BlockVolume({ x: px * 16, y, z: pz * 16 }, { x: px * 16 + 15, y: ust - 1, z: pz * 16 + 15 });
    // Birden cok tur bekliyorsa once tek gecisle topunu say: dilim bossa
    // (cogu hava dilimi) tur basina gecis yapilmaz; doluysa sayim bitince durulur.
    let kalan = Infinity;
    if (bekleyen.length > 1) {
      kalan = dim.getBlocks(hacim, { includeTypes: bekleyen }).getCapacity();
      yield;
    }
    for (const tur of bekleyen) {
      if (kalan <= 0) break;
      const t0 = Date.now();
      const n = sil(dim, hacim, tur);
      const sure = Date.now() - t0;
      kalan -= n;
      if (n) {
        ver(tur, n, bulan);
        // Yalniz blok silen cagri olculur: bos dilimin hizi silme maliyetini soylemez.
        if (sure > BUTCE_MS) dilim = Math.max(DILIM_EN_AZ, dilim / 2);
        else if (sure < BUTCE_MS / 4) dilim = Math.min(DILIM_EN_COK, dilim * 2);
      }
      yield;
    }
    y = ust;
  }
  parcaSirasiYaz(dim.id, px, pz, hedef);
}

// Oyuncularin cevresindeki, yuklu ve sirasi geride kalmis parcalar; en yakin once.
function kuyruguKur() {
  yenile = false;
  kuyruk = [];
  if (!sira) return;                 // hic blok kirilmadiysa bakilacak bir sey yok
  const bulunan = new Map();
  for (const p of oyuncular.values()) {
    const dim = p.dimension;
    const ox = Math.floor(p.location.x / 16), oz = Math.floor(p.location.z / 16);
    for (let dx = -MENZIL; dx <= MENZIL; dx++) {
      for (let dz = -MENZIL; dz <= MENZIL; dz++) {
        const px = ox + dx, pz = oz + dz, uzak = dx * dx + dz * dz;
        if (parcaSirasi(dim.id, px, pz) >= sira) continue;
        const anahtar = `${dim.id}:${px}:${pz}`;
        if (anahtar === isAnahtar) continue;
        const onceki = bulunan.get(anahtar);
        if (onceki) {                // iki oyuncunun da menzilinde: yakin olanin sirasi
          if (uzak < onceki.uzak) { onceki.uzak = uzak; onceki.bulan = p.id; }
          continue;
        }
        if (!dim.isChunkLoaded({ x: px * 16, y: dim.heightRange.min, z: pz * 16 })) continue;
        bulunan.set(anahtar, { dim, px, pz, anahtar, uzak, bulan: p.id });
      }
    }
  }
  kuyruk = [...bulunan.values()].sort((a, b) => a.uzak - b.uzak);
}

function kaydet() {
  for (const ad of kirliKova) world.setDynamicProperty(ad, kovalar.get(ad).map((s) => s.toString(36)).join(","));
  kirliKova.clear();
  for (const kimlik of kirliDepo) {
    const d = depolar.get(kimlik);
    for (const esya of Object.keys(d)) if (!d[esya]) delete d[esya];
    world.setDynamicProperty("d:" + kimlik, JSON.stringify(d));
  }
  kirliDepo.clear();
}

function gostergeleriYaz(simdi) {
  for (const [kimlik, g] of gosterge) {
    if (simdi - g.tick > GOSTER) { gosterge.delete(kimlik); continue; }
    const p = oyuncular.get(kimlik);
    if (!p || !g.n) continue;
    const son = g.esya ? " senin oldu §7(depo: kitabı kullan)" : " yok oldu";
    p.onScreenDisplay.setActionBar({ rawtext: [{ text: "§e" }, g.ad, { text: "§f × " + binlik(g.n) + son }] });
  }
}

function adim() {
  const simdi = system.currentTick;
  oyuncular = new Map(world.getAllPlayers().map((p) => [p.id, p]));
  if (yenile || simdi % TARAMA === 0) kuyruguKur();
  const t0 = Date.now();
  while (is || kuyruk.length) {
    if (!is) {
      const siradaki = kuyruk.shift();
      is = parcayiTemizle(siradaki);
      isAnahtar = siradaki.anahtar;
    }
    let bitti = true;
    try { bitti = is.next().done; } catch (e) { if (!(e instanceof UnloadedChunksError)) uyar(e); }
    if (bitti) { is = null; isAnahtar = null; }
    if (Date.now() - t0 >= BUTCE_MS) break;
  }
  if (simdi % EL === 0) borclariOde();
  if (simdi % 10 === 0) gostergeleriYaz(simdi);
  if (simdi % KAYIT === 0) kaydet();
}

// ---- depo defteri -----------------------------------------------------------
// En cok olan en ustte. Bir ture dokunmak bir yigin verir ve liste yeniden acilir.
function depoyuAc(p, not) {
  const d = depo(p.id);
  const liste = Object.keys(d).filter((e) => d[e] > 0 && ornek(e)).sort((a, b) => d[b] - d[a]);
  const form = new ActionFormData().title("Depo").body(not ?? (liste.length
    ? "Bir türe dokun: bir yığını eline gelir."
    : "Depo boş. Bir blok kır: o türün hepsi yok olur ve buraya gelir."));
  for (const esya of liste) form.button({ rawtext: [{ translate: ornek(esya).ad }, { text: " × " + binlik(d[esya]) }] });
  form.button("Kapat");
  form.show(p).then((yanit) => {
    const esya = yanit.canceled ? undefined : liste[yanit.selection];
    if (!esya) return;
    const verilen = eleVer(p, esya, ornek(esya).boy);
    depoyuAc(p, verilen
      ? { rawtext: [{ translate: ornek(esya).ad }, { text: " × " + verilen + " eline geldi." }] }
      : "Envanterinde yer yok. Önce yer aç.");
  }).catch(uyar);
}

// ---- olaylar ----------------------------------------------------------------
world.afterEvents.worldLoad.subscribe(() => {
  for (const ad of world.getDynamicPropertyIds()) {
    if (!ad.startsWith("t:")) continue;
    const [s, esya] = String(world.getDynamicProperty(ad)).split("|");
    turler.set(ad.slice(2), { sira: Number(s), esya: esya || null, toplam: 0 });
    sira = Math.max(sira, Number(s));
  }
  hazir = true;
  yenile = true;
});

world.afterEvents.playerBreakBlock.subscribe((ev) => {
  try {
    const tur = ev.brokenBlockPermutation.type.id;
    if (tur === HAVA) return;
    const p = ev.player;
    let t = turler.get(tur);
    if (!t) {
      t = { sira: 0, esya: ev.brokenBlockPermutation.getItemStack(1)?.typeId ?? null, toplam: 0 };
      turler.set(tur, t);
    }
    t.sira = ++sira;
    world.setDynamicProperty("t:" + tur, t.sira + "|" + (t.esya ?? ""));
    kiran.set(tur, p.id);
    const o = t.esya ? ornek(t.esya) : null;
    if (o) {
      if (!borc.has(p.id)) borc.set(p.id, new Set());
      borc.get(p.id).add(t.esya);
    }
    gosterge.set(p.id, { tur, esya: t.esya, n: 0, tick: system.currentTick,
      ad: o ? { translate: o.ad } : { text: tur.replace("minecraft:", "") } });
    yenile = true;
  } catch (e) { uyar(e); }
});

world.afterEvents.playerSpawn.subscribe((ev) => {
  try {
    const p = ev.player;
    if (ev.initialSpawn) {
      p.sendMessage("§eHepsi Benim§f: bir bloğu kır, o türün hepsi yok olur ve senin olur. "
        + "Bir yığını eline gelir, gerisi depoda bekler. Depoyu açmak için kitabı kullan.");
    }
    const ic = p.getComponent("minecraft:inventory").container;
    for (let i = 0; i < ic.size; i++) if (ic.getItem(i)?.typeId === DEFTER) return;
    const defter = new ItemStack(DEFTER, 1);
    defter.nameTag = "§r§eDepo";
    ic.addItem(defter);
  } catch (e) { uyar(e); }
});

world.afterEvents.itemUse.subscribe((ev) => {
  try {
    if (ev.itemStack.typeId === DEFTER) depoyuAc(ev.source);
  } catch (e) { uyar(e); }
});

system.runInterval(() => {
  if (!hazir) return;
  try { adim(); } catch (e) { uyar(e); }
}, 1);
