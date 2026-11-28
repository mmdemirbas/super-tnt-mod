// Hepsi Benim — bir blogu kiran oyuncu, o turun dunyadaki BUTUN bloklarini alir.
//
// Kural: bir blok kirilinca o turun (typeId) yuklu butun parcalardaki (chunk)
// bloklari yok olur ve kiranin deposuna yazilir. O an yuklu olmayan parcalar,
// bir oyuncu yanlarina vardiginda ayni kurala ugrar: dunyanin neresine gidilirse
// gidilsin o tur orada da yok olur. Silme bir OLAYDIR, yasak degil: sonradan
// yere konan blok durur; ta ki biri o turden bir blogu yeniden kirana kadar.
//
// Hiz. Bir tablette oyuncunun cevresinde milyonlarca tas vardir; hepsini
// silmek dakikalar surebilir. O yuzden amac "hepsi bir anda" degil, su ucu:
//   1. Gorulen once. Is birimi 16x16x16'lik bolumdur ve bolumler oyuncuya
//      uzakliklarina gore siralanir (dikey uzaklik iki kat sayilir): once
//      cevredeki yuzey, sonra ufuk ve derinler. Dalga bir kure gibi buyur.
//   2. Oyun takilmaz. Bloklar oyunun kendi fillBlocks'u ile silinir; bir
//      cagrinin kac blok silecegi olculen sureye gore ayarlanir (en az bir kat,
//      256 blok). Tick basina harcanan sure de olculur: tick'ler 50 ms'yi
//      asmaya baslarsa (oyun geri kaliyor) butce yarilanir, yetisiyorsa buyur.
//   3. Ayni yer iki kez taranmaz. Her parcanin kalici bir "sirasi" vardir
//      (uygulanan son silmenin numarasi); parca yarim kaldiysa bolum bolum
//      saklanir.
//
// Betik API'si @minecraft/server 2.3.0 (fillBlocks'un blockFilter'li ve
// ListBlockVolume donduren bicimi, isChunkLoaded, worldLoad).
import { world, system, BlockVolume, ItemStack, UnloadedChunksError } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

const HAVA = "minecraft:air";
const DEFTER = "minecraft:book";     // kullanilinca depoyu acar
const MENZIL = 16;                   // oyuncunun cevresinde bakilan parca yaricapi
const TARAMA = 20;                   // is sirasi kac tick'te bir yeniden kurulur
const BOLUM = 16;                    // bolumun yuksekligi (16x16x16)
const DIKEY = 2;                     // siralamada dikey uzakligin agirligi: yuzey derinden once
// Tick basina butce (ms). Oyun yetisiyorsa her tick 1 ms buyur, geri kaliyorsa
// yarilanir. En az 1 ms: dalga hic durmaz, tick basina en az bir cagri yapilir.
const BUTCE_ILK = 6;
const BUTCE_EN_AZ = 1;
const BUTCE_EN_COK = 20;
const TICK_IYI = 55;                 // iki tick arasi bundan kisaysa oyun yetisiyor (olagan: 50 ms)
const TICK_KOTU = 65;                // bundan uzunsa geri kaliyor
// Bir silme cagrisinin hedef suresi ve blok sayisi. En kucuk birim bir kattir
// (16x16 = 256 blok); en buyugu bolumun tamami. En kucukten baslanir.
const CAGRI_MS = 4;
const BLOK_EN_AZ = 256;
const BLOK_EN_COK = 4096;
const BEKLETME = 100;                // "yuklu" denip erisilemeyen parca kac tick sonra yeniden denenir
const KOVA = 16;                     // parca siralari 16x16 parcalik kovalarda saklanir
const KAYIT = 20;                    // kalici kayit araligi (tick)
const EL = 5;                        // ele verme araligi (tick)
const GOSTER = 60;                   // sayac son degisimden sonra bu kadar tick gorunur
const UYARI_ARASI = 200;             // gunluge en cok 10 saniyede bir hata

// Kazilan kizil tas cevheri yanar: kirilan blok lit_redstone_ore olabilir.
// Yanan ve sonuk hali tek turdur; tas ile derin tas icindeki cevher, oteki
// cevherlerde oldugu gibi, ayri turdur.
const YANAN = {
  "minecraft:lit_redstone_ore": "minecraft:redstone_ore",
  "minecraft:lit_deepslate_redstone_ore": "minecraft:deepslate_redstone_ore",
};
const asilTur = (kimlik) => YANAN[kimlik] ?? kimlik;
// Bir turun dunyadaki butun blok kimlikleri.
const kimlikler = (tur) => [tur, ...Object.keys(YANAN).filter((y) => YANAN[y] === tur)];

// ---- durum ----------------------------------------------------------------
// Kalici olan her sey dunyanin dynamic property'lerinde:
//   t:<tur>            "<sira>|<esya>|<oyuncu>"  o turun SON silinme sirasi,
//                       esyasi ve onu son kiran
//   p:<boyut>:<kx>:<kz> kovadaki 256 parcanin sirasi (36'lik sayilar, virgullu);
//                       bolumleri farkli parca "sira*adet.sira*adet" (alttan uste)
//   d:<oyuncu>         depo: {esya: adet}
let hazir = false;                   // worldLoad'dan once dunyaya dokunulamaz
let sira = 0;                        // son silmenin numarasi; her kirma bir artirir
let yenile = false;                  // is sirasi bir sonraki tick'te yeniden kurulsun
let yigin = [];                      // bekleyen parcalarin imlecleri; en yakin bolumu olan tepede (min-heap)
let nesil = 0;                       // is sirasi her kuruldugunda artar
let is = null;                       // suren bolumun ureteci
let imlec = null;                    // o bolumun imleci
let butce = BUTCE_ILK;
let blokHedef = BLOK_EN_AZ;          // bir silme cagrisinin hedefledigi blok sayisi
let sonTick = 0;                     // onceki tick'in basladigi an (ms)
let tickArasi = 50;                  // iki tick arasi, yumusatilmis (ms)
let oyuncular = new Map();           // kimlik -> Player (her tick tazelenir)
let sonUyari = -UYARI_ARASI;
const turler = new Map();            // tur -> { sira, esya, kiran, toplam }
const bekleyenler = new Map();       // sira -> o siradan sonra silinmis turler (onbellek)
const kovalar = new Map();           // kova adi -> 256 sira
const bekletilen = new Map();        // parca anahtari -> yeniden denenecegi tick
const depolar = new Map();           // oyuncu kimligi -> { esya: adet }
const kirliKova = new Set();
const kirliDepo = new Set();
const borc = new Map();              // oyuncu kimligi -> eline bir yigin gelecek esyalar
const gosterge = new Map();          // oyuncu kimligi -> { tur, ad, esya, n, tick }
const yapi = new Map();              // tur -> { kapli: envanteri var (sandik), ikili: iki hucreli (kapi) }
const ornekler = new Map();          // esya -> { boy, ad } ya da null (gecersiz esya)
// Son kirmadan beri: depo formunun altinda gorunur, tablette hizi okumak icin.
const olcum = { blok: 0, cagri: 0, silmeMs: 0, enUzun: 0, tarama: 0, betikMs: 0, atlanan: 0 };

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
// Kayit bir sayidir; parcaya is basladiysa bolum bolum siralarin dizisidir ve
// yarim kalirsa oyle saklanir: biten bolum yeniden taranmaz, yoksa oraya geri
// konan bloklar silinirdi. Anahtar boyutu da tasir: Nether ile ust dunyanin
// ayni koordinatlari cakismaz.
const kovaAdi = (boyut, px, pz) => `p:${boyut}:${Math.floor(px / KOVA)}:${Math.floor(pz / KOVA)}`;
const kovadaki = (px, pz) => (px & (KOVA - 1)) * KOVA + (pz & (KOVA - 1));
const enEski = (kayit) => typeof kayit === "number" ? kayit : Math.min(...kayit);

function coz(metin) {
  if (!metin.includes("*")) return parseInt(metin, 36);
  return metin.split(".").flatMap((parca) => {
    const [s, adet] = parca.split("*");
    return new Array(Number(adet)).fill(parseInt(s, 36));
  });
}

// Bolumleri ayni olan parca tek sayi yazilir; farkli olan, esit komsu
// bolumler birlestirilerek.
function kodla(kayit) {
  if (typeof kayit === "number") return kayit.toString(36);
  const dilimler = [];
  for (let i = 0, j = 0; i < kayit.length; i = j) {
    while (j < kayit.length && kayit[j] === kayit[i]) j++;
    dilimler.push([kayit[i], j - i]);
  }
  return dilimler.length === 1 ? kayit[0].toString(36) : dilimler.map(([s, adet]) => s.toString(36) + "*" + adet).join(".");
}

function kova(ad) {
  let k = kovalar.get(ad);
  if (!k) {
    const ham = world.getDynamicProperty(ad);
    k = typeof ham === "string" ? ham.split(",").map(coz) : new Array(KOVA * KOVA).fill(0);
    kovalar.set(ad, k);
  }
  return k;
}

function kovaYaz(ad) {
  const k = kovalar.get(ad);
  let metin = k.map(kodla).join(",");
  // Dynamic property en cok 32767 karakter. Asilirsa (her parcanin her bolumu
  // ayri sirada olmali) en eski siraya yuvarlanir: bazi bolumler yeniden taranir.
  if (metin.length > 32767) metin = k.map((kayit) => enEski(kayit).toString(36)).join(",");
  world.setDynamicProperty(ad, metin);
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

// n esyalik blok yok oldu: turu kiran oyuncunun (oyunda degilse parcayi bulanin) deposuna.
function ver(tur, n, bulan) {
  const t = turler.get(tur);
  t.toplam += n;
  const sahip = t.kiran;
  const kime = oyuncular.has(sahip) ? sahip : bulan;
  const g = gosterge.get(kime);
  if (g?.tur === tur) { g.n += n; g.tick = system.currentTick; }
  if (!t.esya) return;               // esyasi olmayan blok (ates): yalniz yok olur
  const d = depo(kime);
  d[t.esya] = (d[t.esya] ?? 0) + n;
  kirliDepo.add(kime);
}

// ---- silme ------------------------------------------------------------------
// Kapi, yatak, uzun bitki: iki hucre, tek nesne. Iki hucreli olus bu blok
// durumlarindan anlasilir; ust yari ya da yatagin basi ayrica sayilmaz.
const IKILI_DURUMLAR = ["upper_block_bit", "head_piece_bit", "sea_grass_type"];
const ikiliMi = (blok) => IKILI_DURUMLAR.some((d) => blok.permutation.getState(d) !== undefined);
const ikinciYari = (blok) => blok.permutation.getState("upper_block_bit") === true
  || blok.permutation.getState("head_piece_bit") === true
  || blok.permutation.getState("sea_grass_type") === "double_top";

// Envanterli blogun icindekileri yere doker.
function icindekileriDok(dim, blok, yer) {
  const ic = blok.getComponent("minecraft:inventory")?.container;
  if (!ic) return;
  for (let i = 0; i < ic.size; i++) {
    const e = ic.getItem(i);
    if (e) dim.spawnItem(e, { x: yer.x + 0.5, y: yer.y + 0.5, z: yer.z + 0.5 });
  }
  ic.clearAll();
}

// Hacimdeki `tur` bloklarini siler. Doner: [silinen hucre, alinan esya].
// Envanterli bloklar (sandik, firin) tek tek ele alinir: icindekiler yere
// dokulur, yoksa cocugun esyalari sandikla birlikte yok olurdu. Iki hucreli
// bloklarda hucreler tek tek sayilir: yoksa her kapi iki esya ederdi ve
// koy-kir turu depoyu her seferinde ikiye katlardi. Bir turun ne oldugu ilk
// rastlanan blogundan ogrenilir.
function sil(dim, hacim, tur) {
  const suz = { includeTypes: kimlikler(tur) };
  const doldur = () => dim.fillBlocks(hacim, HAVA, { blockFilter: suz }).getCapacity();
  let y = yapi.get(tur);
  if (y && !y.kapli && !y.ikili) { const n = doldur(); return [n, n]; }
  const bulunan = dim.getBlocks(hacim, suz);
  const n = bulunan.getCapacity();
  if (!n) return [0, 0];
  if (!y) {
    const ilk = dim.getBlock(bulunan.getBlockLocationIterator().next().value);
    y = { kapli: !!ilk?.getComponent("minecraft:inventory"), ikili: !!ilk && ikiliMi(ilk) };
    yapi.set(tur, y);
    if (!y.kapli && !y.ikili) { const silinen = doldur(); return [silinen, silinen]; }
  }
  let adet = 0;
  for (const yer of bulunan.getBlockLocationIterator()) {
    const blok = dim.getBlock(yer);
    if (!y.ikili || !ikinciYari(blok)) adet++;
    if (y.kapli) {
      icindekileriDok(dim, blok, yer);
      blok.setType(HAVA);
    }
  }
  if (!y.kapli) doldur();
  return [n, adet];
}

// `s` sirasindan sonra silinmis turler; en cok rastlanan once (karisik bir
// bolumde sayim erken tamamlanir).
function bekleyen(s) {
  let liste = bekleyenler.get(s);
  if (!liste) {
    liste = [...turler].filter(([, t]) => t.sira > s)
      .sort((a, b) => b[1].toplam - a[1].toplam).map(([tur]) => tur);
    bekleyenler.set(s, liste);
  }
  return liste;
}

// Bir silme cagrisi olculdu: uzun surduyse cagri basina blok yarilanir, kisa
// surduyse iki katina cikar. Yalniz hedefe yakin buyuklukteki cagri buyutur:
// uc blok silen bir cagrinin hizli bitmesi bir sey soylemez.
function olc(n, sure) {
  olcum.blok += n; olcum.cagri++; olcum.silmeMs += sure;
  if (sure > olcum.enUzun) olcum.enUzun = sure;
  if (sure > 2 * CAGRI_MS) blokHedef = Math.max(BLOK_EN_AZ, blokHedef / 2);
  else if (sure * 2 < CAGRI_MS && n * 2 >= blokHedef) blokHedef = Math.min(BLOK_EN_COK, blokHedef * 2);
}

// Bir bolumu (16x16x16), sirasindan sonra silinmis butun turlerden arindirir.
// Her yerel cagridan sonra `yield`: surucu butce dolunca burada keser, sonraki
// tick'te kaldigi yerden surdurur. Bir cagri hata atarsa bolum isaretlenmez.
function* bolumuTemizle(im) {
  const { dim, px, pz } = im, i = im.i, hedef = sira;
  const tipler = bekleyen(im.b[i]);
  const y0 = im.taban + i * BOLUM, y1 = Math.min(y0 + BOLUM, dim.heightRange.max) - 1;
  const hacim = (alt, ust) => new BlockVolume({ x: px * 16, y: alt, z: pz * 16 }, { x: px * 16 + 15, y: ust, z: pz * 16 + 15 });
  // Once tek gecisle topunu say: bos bolumde (cogu bolum) baska cagri yapilmaz.
  let kalan = dim.getBlocks(hacim(y0, y1), { includeTypes: tipler.flatMap(kimlikler) }).getCapacity();
  olcum.tarama++;
  yield;
  for (const tur of tipler) {
    if (kalan <= 0) break;
    let adet = kalan;
    if (tipler.length > 1) {         // bu turden kac tane var: olmayan tur icin dilim dilim gezilmez
      adet = dim.getBlocks(hacim(y0, y1), { includeTypes: kimlikler(tur) }).getCapacity();
      olcum.tarama++;
      yield;
    }
    for (let y = y0; y <= y1 && adet > 0;) {
      // Kalan bloklar kalan katlara esit dagilmis sayilir; cagri basina blokHedef kadar.
      const katlar = y1 - y + 1;
      const kat = Math.max(1, Math.min(katlar, Math.floor(blokHedef * katlar / adet)));
      const t0 = Date.now();
      const [n, esyaAdedi] = sil(dim, hacim(y, y + kat - 1), tur);
      const sure = Date.now() - t0;
      if (n) {
        adet -= n; kalan -= n;
        ver(tur, esyaAdedi, im.bulan);
        olc(n, sure);
      }
      y += kat;
      yield;
    }
  }
  im.b[i] = hedef;
  kirliKova.add(kovaAdi(dim.id, px, pz));
}

// ---- is sirasi --------------------------------------------------------------
// Her bekleyen parcanin bir imleci vardir; imlec o parcanin bolumlerini
// oyuncunun yuksekliginden baslayip bir asagi bir yukari gezer. Imlecler,
// siradaki bolumlerinin oyuncuya uzakligina gore bir min-heap'te durur: en
// tepedeki, dunyada temizlenecek en yakin bolumdur.
function ilerlet(im) {
  const n = im.b.length;
  for (; im.k < 2 * n; im.k++) {
    const i = im.i0 + (im.k % 2 ? -(im.k + 1) / 2 : im.k / 2);
    if (i < 0 || i >= n || im.b[i] >= sira) continue;
    const dy = (im.taban + i * BOLUM + BOLUM / 2 - im.oy) * DIKEY;
    im.i = i;
    im.uzak = im.xz2 + dy * dy;
    return true;
  }
  return false;
}

function yiginaKoy(im) {
  let i = yigin.push(im) - 1;
  while (i > 0) {
    const ust = (i - 1) >> 1;
    if (yigin[ust].uzak <= im.uzak) break;
    yigin[i] = yigin[ust];
    i = ust;
  }
  yigin[i] = im;
}

function yigindanAl() {
  const tepe = yigin[0], son = yigin.pop(), n = yigin.length;
  if (n) {
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && yigin[c + 1].uzak < yigin[c].uzak) c++;
      if (yigin[c].uzak >= son.uzak) break;
      yigin[i] = yigin[c];
      i = c;
    }
    yigin[i] = son;
  }
  return tepe;
}

// Imleci bir sonraki bekleyen bolumune tasir; kalmadiysa parca bitmistir.
function surdur(im) {
  if (ilerlet(im)) yiginaKoy(im);
}

// Siradaki is: temizlenecek en yakin bolumun imleci.
function siradaki() {
  while (yigin.length) {
    const im = yigindanAl();
    if (im.b[im.i] < sira) return im;
    surdur(im);                      // bolum bu arada temizlenmis
  }
  return null;
}

// Oyuncularin cevresindeki, yuklu ve sirasi geride kalmis parcalarin imlecleri.
function isSirasiniKur() {
  yenile = false;
  nesil++;
  yigin = [];
  bekleyenler.clear();
  if (!sira) return;                 // hic blok kirilmadiysa bakilacak bir sey yok
  const simdi = system.currentTick, bulunan = new Map();
  for (const p of oyuncular.values()) {
    const dim = p.dimension, { min, max } = dim.heightRange, yer = p.location;
    const ox = Math.floor(yer.x / 16), oz = Math.floor(yer.z / 16);
    const n = Math.ceil((max - min) / BOLUM);
    const i0 = Math.max(0, Math.min(n - 1, Math.floor((yer.y - min) / BOLUM)));
    for (let dx = -MENZIL; dx <= MENZIL; dx++) {
      for (let dz = -MENZIL; dz <= MENZIL; dz++) {
        const px = ox + dx, pz = oz + dz;
        const ad = kovaAdi(dim.id, px, pz), yeri = kovadaki(px, pz);
        let b = kova(ad)[yeri];
        if (enEski(b) >= sira) continue;
        const anahtar = `${dim.id}:${px}:${pz}`;
        const xz2 = (px * 16 + 8 - yer.x) ** 2 + (pz * 16 + 8 - yer.z) ** 2;
        const onceki = bulunan.get(anahtar);
        if (onceki) {                // iki oyuncunun da menzilinde: yakin olana gore
          if (xz2 < onceki.xz2) Object.assign(onceki, { xz2, oy: yer.y, i0, bulan: p.id });
          continue;
        }
        if (bekletilen.get(anahtar) > simdi) continue;
        if (!dim.isChunkLoaded({ x: px * 16, y: min, z: pz * 16 })) continue;
        // Dizi kayitta durur: bu parcanin butun imlecleri ayni diziye yazar.
        if (typeof b === "number") kova(ad)[yeri] = b = new Array(n).fill(b);
        bulunan.set(anahtar, { dim, px, pz, anahtar, b, taban: min, xz2, oy: yer.y, i0, bulan: p.id, nesil, k: 0, i: 0, uzak: 0 });
      }
    }
  }
  const liste = [...bulunan.values()].filter(ilerlet);
  yigin = liste.sort((a, b) => a.uzak - b.uzak);   // sirali dizi gecerli bir min-heap'tir
}

function kaydet() {
  for (const ad of kirliKova) kovaYaz(ad);
  kirliKova.clear();
  for (const kimlik of kirliDepo) {
    const d = depolar.get(kimlik);
    for (const esya of Object.keys(d)) if (!d[esya]) delete d[esya];
    world.setDynamicProperty("d:" + kimlik, JSON.stringify(d));
  }
  kirliDepo.clear();
}

function gostergeleriYaz(simdi) {
  const suruyor = is || yigin.length;
  for (const [kimlik, g] of gosterge) {
    if (simdi - g.tick > GOSTER) { gosterge.delete(kimlik); continue; }
    const p = oyuncular.get(kimlik);
    if (!p || !g.n) continue;
    const son = (g.esya ? " senin oldu" : " yok oldu") + (suruyor ? " §7(sürüyor…)" : g.esya ? " §7(depo: kitabı kullan)" : "");
    p.onScreenDisplay.setActionBar({ rawtext: [{ text: "§e" }, g.ad, { text: "§f × " + binlik(g.n) + son }] });
  }
}

function adim() {
  const simdi = system.currentTick, t0 = Date.now();
  const calisiyor = is || yigin.length;
  // Oyun geri kaliyorsa (tick'ler 50 ms'den uzun) butce yarilanir; yetisiyorsa
  // buyur. Silinen bloklarin ardindan gelen is de (akan su, dusen kum) boyle
  // hesaba girer: betik oyunun kaldirabildigi kadar hizli gider.
  const ara = t0 - sonTick;
  sonTick = t0;
  if (ara < 1000) {                  // ilk tick ve duraklatilmis oyun sayilmaz
    tickArasi += (ara - tickArasi) / 8;
    if (calisiyor) {
      if (ara > TICK_KOTU) butce = Math.max(BUTCE_EN_AZ, butce / 2);
      else if (ara < TICK_IYI) butce = Math.min(BUTCE_EN_COK, butce + 1);
    }
  }
  oyuncular = new Map(world.getAllPlayers().map((p) => [p.id, p]));
  if (yenile || simdi % TARAMA === 0) isSirasiniKur();
  for (;;) {
    if (!is) {
      imlec = siradaki();
      if (!imlec) break;
      is = bolumuTemizle(imlec);
    }
    let bitti = false;
    try {
      bitti = is.next().done;
    } catch (e) {
      // Parcanin is surerken bosaltilmasi olagandir (oyuncu yuruyor): sessizce
      // birakilir, bir sure sonra yeniden denenir. Baska her hata duyurulur.
      if (e instanceof UnloadedChunksError) {
        bekletilen.set(imlec.anahtar, simdi + BEKLETME);
        olcum.atlanan++;
      } else uyar(e);
      is = null;                     // imlec birakilir; parca sonraki kurulumda yeniden gelir
    }
    if (bitti) {
      is = null;
      if (imlec.nesil === nesil) surdur(imlec);   // eski nesil: yeni sirada kendi imleci var
    }
    if (Date.now() - t0 >= butce) break;
  }
  if (calisiyor) olcum.betikMs += Date.now() - t0;
  if (simdi % EL === 0) borclariOde();
  if (simdi % 10 === 0) gostergeleriYaz(simdi);
  if (simdi % KAYIT === 0) kaydet();
}

// ---- depo defteri -----------------------------------------------------------
// Son kirmadan beri olculenler: tablette hizin nereye gittigini okumak icin.
function olcumMetni(p) {
  const say = (tur) => { try { return p.dimension.getEntities({ type: tur }).length; } catch { return "?"; } };
  return "§8Ölçüm: " + binlik(olcum.blok) + " blok, " + olcum.cagri + " çağrı, silme " + olcum.silmeMs + " ms (en uzun "
    + olcum.enUzun + "), tarama " + olcum.tarama + ", betik " + olcum.betikMs + " ms · çağrı " + blokHedef + " blok · bütçe "
    + Math.round(butce) + " ms · tick " + Math.round(tickArasi) + " ms · bekleyen parça " + yigin.length + " · atlanan "
    + olcum.atlanan + " · düşen blok " + say("minecraft:falling_block") + " · yerdeki eşya " + say("minecraft:item");
}

// En cok olan en ustte. Bir ture dokunmak bir yigin verir ve liste yeniden acilir.
function depoyuAc(p, not) {
  const d = depo(p.id);
  const liste = Object.keys(d).filter((e) => d[e] > 0 && ornek(e)).sort((a, b) => d[b] - d[a]);
  not ??= liste.length
    ? "Bir türe dokun: bir yığını eline gelir."
    : "Depo boş. Bir blok kır: o türün hepsi yok olur ve buraya gelir.";
  const form = new ActionFormData().title("Depo")
    .body({ rawtext: [typeof not === "string" ? { text: not } : not, { text: "\n\n" + olcumMetni(p) }] });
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
    const [s, esya, kiran] = String(world.getDynamicProperty(ad)).split("|");
    const kimlik = ad.slice(2), tur = asilTur(kimlik);
    sira = Math.max(sira, Number(s));
    if (turler.get(tur)?.sira > Number(s)) continue;   // onceki surumun ayri yanan kaydi
    turler.set(tur, { sira: Number(s), esya: kimlik === tur ? esya || null : tur, kiran: kiran || null, toplam: 0 });
  }
  hazir = true;
  yenile = true;
});

world.afterEvents.playerBreakBlock.subscribe((ev) => {
  try {
    const kimlik = ev.brokenBlockPermutation.type.id;
    if (kimlik === HAVA) return;
    const tur = asilTur(kimlik);
    const p = ev.player;
    let t = turler.get(tur);
    if (!t) {
      const esya = YANAN[kimlik] ? tur : ev.brokenBlockPermutation.getItemStack(1)?.typeId ?? null;
      t = { sira: 0, esya, toplam: 0 };
      turler.set(tur, t);
    }
    t.sira = ++sira;
    t.kiran = p.id;
    world.setDynamicProperty("t:" + tur, t.sira + "|" + (t.esya ?? "") + "|" + t.kiran);
    const o = t.esya ? ornek(t.esya) : null;
    if (o) {
      if (!borc.has(p.id)) borc.set(p.id, new Set());
      borc.get(p.id).add(t.esya);
    }
    gosterge.set(p.id, { tur, esya: t.esya, n: 0, tick: system.currentTick,
      ad: o ? { translate: o.ad } : { text: tur.replace("minecraft:", "") } });
    for (const ad of Object.keys(olcum)) olcum[ad] = 0;
    // Is sirasi bastan kurulur: yeni tur de en yakin bolumden baslar. Yarim
    // kalan is yitmez, bolum siralari bellekte durur.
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
