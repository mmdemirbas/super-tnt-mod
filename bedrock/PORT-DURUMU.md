# Super TNT — Bedrock Port Durumu

Son sürüm: **v1.70.1** · Mobil sürüm ana odak; Super TNT tek başına yeterli
olacak şekilde geliştiriliyor (MorphX / mutant paketine bağımlılık yok).

## v1.70.1 — Lav ve Buz Küpü: açık hava dolmuyor, Buz Küpü'nün resmi

Sahibin isteği (2026-12-03, kuyruktan düşmüştü, yol haritası L6): "Lav ve buz
küpü TNT'lerinde de dandiklik varsa düzelt."

**Açık hava dolmuyor.** İki TNT de küpteki HER havayı dolduruyordu; sim'in
senaryosu bile küpü tamamen havada kuruyordu. Yamaca ya da uçurum kenarına atılan
Lav Küpü küpün yokuş tarafında havada asılı bir lav duvarı kuruyor, o lav aşağı
sel gibi akıyordu; Buz Küpü havada asılı bir kar tozu bloğu bırakıyordu; End
adasında adanın altına lav perdesi iniyordu. Artık her kolon yukarıdan aşağı
taranır: kolonun ilk dolu bloğundan önceki hava açık havadır ve hava kalır,
sonrası (mağara, bodrum, tünel) eskisi gibi dolar. Düz zeminde sonuç aynıdır.
Kalan: yamaçtaki kolonların yan yüzü açık havaya bakar, lav oradan dışarı akar
(gerçek bir lav gölü de öyle taşar); köprü gibi ince bir zeminin altı mağara
sayılır ve dolar.

**Amblemler.** `draw_glyph` amblemin içinde kalan boşluğu boyamıyordu; şablonun
"TNT" yazısı o delikten görünüyordu (Küp TNT'nin çerçevesinde bir "N", Buz
Küpü'nde kırık harf parçaları). İçeride kalan boşluk artık kontur rengini alır;
dokuz TNT'nin resmi temizlendi (Küp, Lav Küpü, Buz Küpü, Büyütme, Pırt, Mob
Dondurucu, Nether, Gülen Yüz, Üreyen). Buz Küpü'nün amblemi tek tek noktalardan
oluşuyordu ve 16 pikselde gürültüye dönüyordu; şimdi Lav Küpü'nün ikizi: aynı
kutu, dalgalı sıvı yerine üstü taneli kar tozu.

**Denetim:** sim senaryosu artık zemini TNT'nin hemen altında kurar; mağara
dolar, yamaç kolonunun üstteki 4 havası ve uçurum kolonu boş kalır. Yeni
mutasyon (açık havayı da doldur) bunu yakalar.

**Oyunda görülmedi:** emülatörde ya da tablette denenmedi.

## v1.70.0 — Dört mutant: Zombi, Creeper, İskelet, Enderman

Sahibin isteği (2026-12-13): "Mutant mob'lara da dönüşebilelim: Mutant Zombi, Creeper,
İskelet, Enderman; yumurtaları da olsun." Çocuklar bu mob'ları üçüncü taraf *Mutant
Creatures* paketinden tanıyor (bkz. `docs/morph-mutant-devir.md`).

**Neden kendi modelimiz.** Repo herkese açık; o paketin modeli, dokusu ve sesi lisanslı,
Super TNT de başka bir pakete bağlı olmamalı. Dört model `bedrock/tools/gen_mutants.py`
ile kutu kutu koddan çizilir (Lego Robot'un `gen_lego_robot.py` yolu); yalnız biçim
tarifi esinlendi: kambur, yere değen uzun kollu zombi; dört bacaklı, dev kafalı creeper;
kaburga kafesli, yaylı uzun iskelet; iki çift kollu, çok uzun enderman. Önizleme:
`python3 bedrock/tools/gen_mutants.py --preview tmp/mutantlar.png`.

**Tek tablo.** Mob (`MONSTERS`), yumurta (`ITEMS`), dönüşüm (`MORPHS`), yumurta
ipucundaki sayılar ve betikteki imza hareketi (`MUTANT_MOB`) hep `build.py`
`MUTANTS`'tan üretilir. Bir sayı değişince ipucu da değişir; `check_mutants` sayıları
tablodan yeniden okuyup ipucunda arar.

| | Mutant Zombi | Mutant Creeper | Mutant İskelet | Mutant Enderman |
|---|---|---|---|---|
| Can | 150 | 120 | 120 | 160 |
| Vuruş | 4,5 kalp (9) | 2,5 kalp (5) | 2,5 kalp (5) | 4 kalp (8) |
| Boy (model × ölçek) | 2,6 × 1,35 ≈ 3,5 blok | 3,2 × 1,1 ≈ 3,5 blok | 3,6 × 1,05 ≈ 3,7 blok | 3,6 × 1,15 ≈ 4,2 blok |
| İmza hareketi | yakınındakine (4,5 blok) yere vuruş: 5 blok içine 3 kalp + savurma | 3–12 bloktakinin üstüne sıçrar, inince patlar: 4 blok içine 4 kalp + savurma | görüş hattındakine (24 blok) 3 okluk yağmur, 9° aralıkla; ok başı 1,5 kalp | 10 bloktan uzaklaşanın 3–5 blok yanına ışınlanır; 16 bloktan end taşı fırlatır: 2,5 kalp |
| Bekleme | 5 sn | 7 sn | 4 sn | blok 3 sn, ışınlanma 8 sn |
| Dönüşüm numarası | 137 | 138 | 139 | 140 |
| Dönüşüm pasifi | güç II | zıplama III | hız I | hız II |
| Çömelince | yere vuruş: 5 blok, 4 kalp | ileri sıçra, inince patla: 5 blok, 5 kalp | 5 okluk yağmur, 7° aralık, ok başı 1,5 kalp | baktığın yere ışınlan (64 blok) |
| Ek | — | — | — | boş elle blok al, boşluğa tıkla fırlat (Lego Robot gibi) |

Dördünün de üstte can çubuğu (`minecraft:boss`) var; düşme hasarı almazlar (Creeper
sıçrar, Enderman ışınlanır). Tarifler: ortada yumurta, kenarda o canavarın maddesi
(çürük et + demir, barut + TNT, kemik + ok, ender incisi + obsidyen).

**Kim vurulur.** Takımsız mutantın darbesi kendisi dışındaki her canlıya işler, bir
patlama gibi (inek de yanında duruyorsa yer). Takım Asası ile takıma alınan mutant
Lego Robot gibi dost olur (1.69.0'ın kuralı): davranış dosyasındaki `stnt:dost` grubu
yumruğu canavarlara çevirir, imza hareketi de yalnız `robotHedefiMi`'ye uyana —
takımsız canavara — işler. Oyuncu, hayvan, köylü ve kendi takımı asla; takımdaki
İskelet'in oku yolundaki oyuncuya değmez. Dönüşmüş oyuncunun yeni yetenekleri
kendisine ve kendi takımındaki moblara işlemez. Yaratıcı ve izleyici kipindeki oyuncu
hiçbir mutantın hedefi değil (`oyunDisiKip`): vanilya canavarlar da onlara saldırmaz.
Emülatörde Enderman yaratıcı kipteki oyuncunun yanına ışınlandı; bu kural ondan sonra
eklendi.

**Tasarım kararları.**
- **Numaralar blok kılıklarından sonra (137–140).** `MORPHS_OWN`'a eklenseydi 48 blok
  kılığının numarası kayardı; 1.68.0 tam bunu yaptı. `morph_numaralari.json`'a sona
  yazıldı; mutasyon 83 araya sokmayı dener.
- **Yürüyüş tek animasyon.** `animation.stnt_<id>.move` `query.modified_distance_moved`
  ile sürülür; bu sorgu mob'da da dönüşmüş oyuncuda da var. Kemik adları bilerek
  `rightArm/leftArm/...` değil: oyuncunun kendi yürüyüşü o adları da oynatır ve
  salınım iki kat olurdu. Kafa kemiği `head`: oyuncunun bakış animasyonu onu çevirir.
- **Creeper'ın patlaması elle hesaplanır** (`createExplosion` değil): blok kırmaz, ateş
  yakmaz, mutant kendi patlamasından ölmez. Vanilla creeper gibi patlayıp yok olmaz.
- **İskelet'in okları betikte izlenen oklar.** Hasar sabit, duvarda durur, takım
  kuralına uyar. Gerçek ok varlığı denenmedi: hasarı hıza bağlı ve atanın takımını
  bilmez. Görünüşü kıvılcım izi (`basic_crit_particle`), ok modeli yok.
- **Enderman mob'u yerden blok sökmez.** Fırlattığı end taşı havada belirir, düşünce
  kaybolur (`blokUcur`, `yerles: false`); çocukların yapısı bozulmaz. Dönüşmüş oyuncu
  ise Lego Robot gibi gerçek bloğu alır ve indiği yere koyar. Uçuş kodu
  `robotThrowBlock`'tan `blokUcur`'a çıkarıldı; ikisi aynı 8 blok sınırını paylaşır.
- **Tutulan blok Enderman'da geri verilmez.** Oyuncu döngüsü robot değilken tutulan
  bloğu her 5 tick'te geri veriyordu; artık "blok tutabilen kılık" ayrı soruluyor
  (mutasyon: geri verme her turda olursa sim yakalar).

**Bilinen sınırlar.**
- Mob Creeper inişi `isOnGround` ile bekler; yoksa ya da hiç inmezse 30 tick sonra
  patlar. Dönüşmüş Creeper'da düşme hasarı, kalkıştaki can patlamadan 2 tick sonra
  geri konarak silinir; uçuş sırasında başka bir yerden alınan hasar da geri gelir.
- Mutantların kendi ortam sesleri yok; yalnız yeteneklerde vanilla sesler çalar.
- Mob'un kafası oyuncuya dönmez (yalnız dönüşmüş oyuncuda döner).

**Denetim.** `check_mutants`: can, vuruş, can çubuğu, canavar ailesi, takımdaki dost hal;
pakette model/doku/yürüyüş ve her uzvun yürürken oynaması; yumurtanın menüde olması,
bu mob'u çağırması, ikonu; dönüşüm numarası ve `anim_<id>` bağı; dil adı; ipucunun
her sayısı ve sözü. Sim senaryosu 57: her imza hareketi, takımdaki hal ve dört
dönüşümün gücü, yaratıcı/izleyici kipinin dışarıda kalması (53 test). 13 sim + 5 statik
mutasyon.

**Oyunda görülen (mc_tablet emülatörü, Minecraft 26.51, 2026-12-13).** İki taze dünya,
yalnız v1.70.0 BP+RP etkin. Açılışta 1.70.0 "Yenilikler" formu çıktı (betik yüklendi),
ilk şahıs sağ el görünüyordu.

| Denetim | Oyunda | Kare |
|---|---|---|
| Zombi yumurtadan, model, doku, can çubuğu | görüldü | `docs/kareler/mutant_zombi-f01.jpg` |
| Zombi yürüyüşü (mob) | görüldü: uzuvlar adım ortasında | — |
| Zombi yere vuruşu | görüldü: toz bulutu, el kızardı, geri savrulma | — |
| Zombi takıma alındı, 6 sn yakında saldırmadı | görüldü | — |
| Creeper yumurtadan, sıçrayış, inişte hasar, krater yok | görüldü | `docs/kareler/mutant_creeper-f01.jpg` |
| Creeper takıma alındı | mesaj görüldü | — |
| İskelet yumurtadan: kaburga, yay, kırmızı göz | görüldü | `docs/kareler/mutant_iskelet-f01.jpg` |
| İskelet ok yağmuru | üç kıvılcım izi yelpaze halinde görüldü; isabet görülmedi | — |
| İskelet takıma alma | denenemedi (dokunuş tutmadı) | — |
| Enderman yumurtadan: dört kol, mor göz, can çubuğu | görüldü | `docs/kareler/mutant_enderman-f01.jpg` |
| Enderman ışınlanması | görüldü: oyuncunun yanına geldi | — |
| Enderman blok atışı | uçan end taşı net görülmedi | — |
| Zombi kılığı, üçüncü şahıs | görüldü (serbest kamera) | — |
| Kılık yürüyüşü, çömelme yetenekleri, kılıkta blok alma/atma | görülmedi | — |
| Creeper, İskelet, Enderman kılıklarının görünüşü | görülmedi | — |

Görülmeyenlerin sebebi: Mac'in yükü 120–180'e çıktı, emülatöre giden yazı karıştı
(sohbet komutları bozuldu), oturum orada kesildi. Kılıkların yürüyüşü ve yetenekleri
yalnız sim'de sınandı.

Notlar:
- Hayatta kalma kipinde zırhsız oyuncuyu Enderman yaklaşık 3 saniyede öldürdü (yumruk
  8, atış 5, ışınlanınca hemen yanında). Çocuklar için sert olabilir; sayılar aynı
  bırakıldı, sahibin kararı.
- Enderman'ın etrafını iri gri kareler doldurdu: `minecraft:mob_portal` parçacığı
  (ışınlanma ve atış izi). Yazılımsal GPU'da gri çiziliyor olabilir; tablette rengi
  görülmedi.

## v1.69.2 — Minecraft 1.26.70 ile ilk şahıs eli

Paketin `RP/entity/player.json`'u vanilla `player.entity.json`'un **yerine geçer**; vanilla
render controller'ları ve animasyonları ise oyunun kendi sürümünden gelir. Taban
(`player_rp_base.json`) 1.26.50 vanilla'sından kopya. Mojang/bedrock-samples
`v1.26.70.3` (2026-12-08) ile karşılaştırıldı: animasyon ve render controller listeleri
aynı, `scripts` farklı. 1.26.70 ilk şahıs controller'ının sağ kolunu
`v.mainhand_map_or_photo`'ya, sol kolunu `v.two_handed_map` ve `v.offhand_map_or_photo`'ya
bağladı ve bunları kendi `pre_animation`'ında hesaplıyor; ilk şahıs animasyonları
`first_person_rotation_factor` yerine `first_person_item_rotation_factor` okuyor. Bizim
dosya bunları hesaplamıyordu. Dört değişken `pre_animation`'a eklendi, yalnız eski
sürümlerde de var olan sorgularla; 1.26.70'in mızrak bloğu (`kinetic_weapon_*`) eski
cihazlarda bilinmeyebilir, alınmadı. `check_pack` üç el değişkenini arıyor (mutasyon 78).

Ayrıca her morph için üçüncü şahısta görünürlük zinciri denetleniyor: kendi sayısına
kapılı controller, kemik gizlemeyen gövde geçişi, insanın o sayıda çizilmemesi
(mutasyon 79).

**Sahibin genişleyen bildirimi** — "Dönüşüm Asası ile dönüşünce mob'un görünüşü gelmiyor,
yalnız yetenekleri" — kodda bulunamadı: 1.67.0 ile 1.69.0'ın ürettiği RP ve BP oyuncu
dosyaları karşılaştırıldı, fark yalnız Lego Robot girdileri, `anim_lego_robot` ve blok
kılıklarının kayan numaraları; emülatörde (Minecraft 26.51) 1.68.0 BP ile warden
görünüşü çizildi. Görünüş yalnız RP'de, yetenek BP'de: ikisinin ayrışması cihazda RP'nin
eksik, eski ya da üstte başka bir sürüm olduğunu düşündürüyor (bkz. v1.69.1, robotun taş
çizilmesi), ya da tabletin Minecraft sürümü (bilinmiyor; 1.26.70'te vanilla oyuncu
dosyaları değişti) emülatördekinden yeni. İkisi de görülmedi.

## v1.69.1 — Dönüşünce el, yürüyüş ve Tutulan Blok

Sahibin bildirdiği dört hata (tablette, 1.68.x). Üçü kodda bulundu ve düzeltildi;
dördüncüsü (robota dönüşememe) cihazdaki paket sırasından çıkıyor.

- **"Birinci şahısta sağ elimiz görünmüyor."** Yalnız dönüşmüşken: emülatörde 1.68.0
  ile insanken el görünüyor, Lego Robot'ken boş elle ekranda hiçbir şey yok. Vanilla
  ilk şahıs controller'ı `st:morph == 0` ile kapılıydı; her morph'un ilk şahıs geçişi
  bütün kemikleri gizliyordu (`part_visibility "*": false`, `fp_bones` hiçbir morph'ta
  yok). Mob modellerinde ilk şahıs animasyonlarının oynattığı `rightArm` yok, o yüzden
  ilk şahısta oyuncunun kendi eli her kılıkta çiziliyor; boş ilk şahıs geçişleri
  kaldırıldı. `check_pack`: ilk şahıs eli `st:morph`'a bağlanamaz, morph controller'ı ilk
  şahısta çizilemez (mutasyon 74).
- **"Warden olunca yürürken kollar ve bacaklar oynamıyor."** Bir sınıf: dönüşmüş
  oyuncuyu oyuncunun client entity'si çizer, mob'un yürüyüş animasyonu ve onu besleyen
  değişkenler (warden'ın `variable.left_leg_x_rot`'u gibi) oyuncuda yoktur. Oyuncunun
  yürüyüşü yalnız `rightArm/leftArm/rightLeg/leftLeg` adlı kemikleri oynatır (ad
  büyük/küçük harf duyarsız). 88 mob morph'undan 18'i bu adları taşıyor ve kolu bacağı
  zaten oynuyordu (zombi, iskelet, piglin...), Lego Robot'un kendi animasyonu var; 47'sinin
  uzuvları (vindicator'ın bacakları dahil) (`leg0`, `right_arm`, `LegFL`...) kaskatı kalıyordu. Artık her biri için yürüyüş
  animasyonu kemik tablosundan üretiliyor (`morph_walk`): yan pivot x'ten, ön/arka pivot
  z'den; bir yandaki bacaklar sırayla ters fazda, iki yan birbirine ters (dört ayakta
  çapraz, altıda üçlü yürüyüş), kollar aynı yandaki ön bacağa ters, yana uzanan bacak
  (örümcek) y ekseninde. Sürücü oyuncunun `variable.tcos0`'ı: hıza göre büyür, dururken
  0. Vanilla kemik adları ve pivotları `bedrock/vanilla_bones.json`'da
  (`tools/fetch_vanilla_bones.py`, Mojang/bedrock-samples'tan), paketin kendi modelleri
  `custom/*.geo.json`'dan okunuyor. Leg/arm uzvu olmayan 23 morph (balıklar, mürekkep
  balığı, slime, blaze, ghast, wither, yarasa, phantom...) değişmedi: yüzgeç, dokunaç,
  kanat ve kuyruk oynatılmıyor; kardan adamın kolları gövdenin ortasında (pivot x 0) ve
  kural onu da dışarıda bırakıyor. `check_pack`: her mob morph'unun leg/arm uzvunu, o
  morph'a bağlı ve zamanla değişen bir animasyonun oynattığı aranıyor (mutasyon 75).
- **"Robotlar Tutulan Blok'u alıp kullanıyor, biz kullanamıyoruz."** Üç kusur: (1) eşya
  yaratıcı menüdeydi, menüden alınan Tutulan Blok fırlatacak bir blok taşımaz ve
  insanken kullanınca önce harcanıyor, sonra "önce Lego Robot ol" yazıyordu; (2) robot
  kılığından çıkınca eşya siliniyordu, yerden alınan blok dünyadan da gitmiş oluyordu;
  (3) insanken kullanılan kayıtlı Tutulan Blok da siliniyordu. Artık eşya menüde yok
  (`category: none`); kılıktan çıkınca ya da insanken kullanınca alınan bloğun kendisine
  dönüyor (`returnRobotCarry`). Fırlatmak robotun gücü olarak kaldı, ipucu iki dilde bunu
  söylüyor. Lego Robot mob'larının eşya alma bileşeni yok (`behavior.pickup_items`,
  `shareables` yok): yerdeki Tutulan Blok'u alamazlar; onların "kullanması" lazer ve
  yumruk. Simülasyon 54(d) ve 56, statik mutasyon 76, iki simülasyon mutasyonu.
- **"Robota dönüşemiyoruz."** Emülatörde 1.68.0'ın etkin olduğu dünyada (`My World (1)`)
  tekrarlandı: menüden Lego Robot seçilince betik çalışıyor (üst can çubuğu, "Lego Robot
  oldun!"), ama üçüncü şahısta oyuncu bir **taş blok** olarak çiziliyor; 136 numaralı
  kılık (1.68'in son blok kılığı) görünmez. Dünyada 1.68.0 BP ile birlikte 1.68 öncesi
  bir RP etkin ve üstte: o RP'de 88 Taş kılığıdır. 1.68.0 Lego Robot'u 88'e koyup 48 blok
  kılığını birer kaydırmıştı; `st:morph` oyuncunun üzerinde dünya kaydında durur ve RP
  morph'u bu sayıyla çizer. Numaralar artık `tools/morph_numaralari.json`'da donduruldu;
  `check_pack` her eski numaranın korunmasını, yeni morph'un sona eklenip listeye
  yazılmasını istiyor (mutasyon 77). Tablette aynı neden olduğu bir çıkarım, görülmedi.
  **Cihazda yapılacak:** dünyanın kaynak ve davranış paketlerinde yalnız en yeni Super
  TNT kalmalı (eskileri çıkar), ya da yeni bir dünya.

**Denetim (1.69.2 ile):** `test.sh` (`14.100` statik denetim, `424` simülasyon testi,
`79/79` statik + `77/77` simülasyon mutasyonu).

**Oyunda görülen (1.68.0, emülatör):** dört hatanın üçü — dönüşmüşken elin yokluğu,
robotun taş blok olarak çizilmesi, warden'ın yürürken kaskatı kolları. 1.68.0'da robotla
blok alma emülatörde tetiklenemedi (dokunuş blok kırma halkası açtı). **1.69.1'in
düzeltmeleri oyunda henüz görülmedi:** emülatör yük 87–144 iken üç kez çöktü.

## v1.69.0 — Takıma alınan Lego Robot tam dost

Sahibin kararı: Takım Asası ile takıma alınan (`stnt_team:<sahip>` etiketli) Lego
Robot hiçbir oyuncuya saldırmaz — ne sahibine ne kardeşine, ne lazerle ne yumrukla —
ve yalnız canavarlarla (`monster` ailesi) savaşır; hayvana, köylüye, evcil hayvana ve
kendi takımına dokunmaz. Takımsız robot eskisi gibi oyunculara saldırır.

- **Yumruk (davranış dosyası):** `lego_robot.json`'a `stnt:takimli` özelliği,
  `stnt:dost` bileşen grubu ve `stnt:dost_ol` olayı eklendi. Grubun
  `nearest_attackable_target`'ı temel bileşendeki oyuncu hedeflemesinin yerine geçer:
  hedef `is_family monster` ve `stnt_takimli` etiketi **olmayan**, 24 blok (lazerle
  aynı menzil). Betik robot döngüsünde (10 tick) takım etiketini görüp özellik `true`
  değilse olayı atar; 1.69.0 öncesi takıma alınmış robotlar da böylece bir kez geçer.
  Grup ve özellik dünya kaydında kalır, yeniden yüklemede geri dönmez. Olay
  `reset_target` ile eldeki hedefi de bırakır: tablette takıma almak bir vuruştur ve
  robot o an çoğu zaman o oyuncuya kilitlidir; hedefleme bileşeni değişse de eldeki
  hedef kalabilir (belge: Microsoft Learn, `eventactions/reset_target`).
- **Neden ortak etiket (`TAKIMLI_TAG = "stnt_takimli"`):** filtre "benim takımımdan mı"
  diye soramaz; takım etiketi sahibin kimliğini taşır, davranış dosyası sabittir.
  Takım Asası artık her mob'a takım etiketinin yanında bu etiketi de ekler; robot
  döngüsü 24 bloktaki eski takımlı canavarlara da ekler. Sonuç: takımdaki robotun
  yumruğu takıma alınmış **hiçbir** mob'a gitmez, başka oyuncunun takımındakine de.
  Lazer betikte tam kuralla çalışır: yalnız kendi takımını ayırır.
- **Lazer (betik):** hedef artık `getEntities({ families: ["monster"] })` ile seçiliyor
  ve `robotHedefiMi()` kuralına uyuyor (oyuncu değil, kendi takımından değil, canavar).
  Aynı kural lazerin yolundakilere de uygulanıyor: takımdaki robotun ışını önünden
  geçen oyuncuyu, ineği, takım arkadaşını yakmıyor. Önceki kural "takımı ve sahibi
  dışında can taşıyan her şey"di: kardeşi, ineği, köylüyü vuruyordu.
- **İpuçları (iki dilde):** Lego Robot Yumurtası "takımına al: hiçbir oyuncuya
  saldırmaz, yalnız canavarlarla savaşır" diyor. Takım Asası'nın "takımdakiler sana
  yine vurur" sözüne Lego Robot istisnası eklendi. `check_pack` ikisini ve robot
  JSON'unu (olay, özellik, grubun hedef aileleri) denetliyor.
- **Öbür mob'lar değişmedi:** Takım Asası onlara yalnız etiket verir; yapay zekâları
  oyunculara (sahibine de) saldırmayı sürdürür, sahibine ve takım arkadaşına verdikleri
  hasar geri iyileştirilir (öldüren vuruş hariç). Kardeşe verilen hasar geri gelmez.
- **Simülasyon:** sahte `@minecraft/server` artık aile (`families`, `matches`) biliyor;
  paketin varlıklarının aile, olay ve özelliklerini `BP/entities/*.json`'dan okuyor
  (`--script-only` kurulum da canavarları yazıyor). `getComponent("equippable")` gibi
  öneksiz adlar gerçek API'deki gibi kabul ediliyor; Takım Asası'nın vurma yolu
  (tablette tek yol) ilk kez sınanıyor.

**Denetim:** `test.sh` (`14.517` statik denetim, `420` simülasyon testi, `73/73` statik +
`75/75` simülasyon mutasyonu). Yeni senaryo 53d–f: takımsız robotun dost hali kapalı;
Takım Asası'yla vurulan robot iki etiketi alıp `stnt:dost`'a geçiyor; yalnız oyuncular
varken (sahibi ve kardeşi) hiç ateş etmiyor; inek ve köylüye atmıyor; zombiye 3 kalp
atıyor ve ışının yolundaki kardeşe ve ineğe değmiyor; kendi takımından zombiye atmıyor;
1.69.0 öncesi takımlı robot ve canavar da geçiyor. Sekiz simülasyon ve dört statik
mutasyon her kuralı tek tek bozuyor (grubun hedefi oyuncu, takım hariç filtresi yok,
ipucu 1.68 sözü dahil).

**Dayandığı motor kuralı (oyunda sınanmadı):** eklenen gruptaki
`nearest_attackable_target`, temel bileşenlerdeki aynı adlı bileşenin yerine geçer.
Microsoft Learn'ün `entityevents` sayfası bunu söylemiyor (okundu); paket aynı kurala
`player.json`'da zaten dayanıyor (temel `collision_box` + `st:size_*` gruplarındaki
`collision_box`) ve boyut değiştirme tablette oynandı — dolaylı kanıt. Robotta
görülmedi.

**Oyunda görülmedi:** v1.69.0'ın hiçbir parçası, v1.68.1'in de. Emülatör açılmadı:
2026-12-13 09:40–10:41 arasında Mac'in 1 dakikalık yük ortalaması 30 ile 149 arasında
kaldı (başka projelerin işleri), açılış eşiği 12. Bakılacaklar: takıma alınan robotun
sana ve kardeşe ne lazer ne yumruk atması, ineğe/köylüye dokunmaması, zombi ya da
husk'a saldırması; dünyayı kapatıp açınca da öyle kalması.

## v1.68.1 — Lego Robot: duvar kontrolü ve yumurta ipucu

- **Mor lazer ve fırlatılan blok duvarı yeniden görüyor (`katiBlok()`):** üç yer
  duvarı `Block.isSolid` ile arıyordu — lazerin duvarda durması, robotun görüş hattı
  denetimi, fırlatılan bloğun duvara çarpınca yere oturması. `isSolid` bir ön sürüm
  (beta) üyesi: MS Learn "pre-release" diyor, `@minecraft/server` 1.14.0, 2.0.0, 2.3.0
  ve 2.5.0'ın kararlı tiplerinde yok. Kararlı 1.14.0 modülünde `undefined` olması
  beklenir; o zaman lazer duvardan geçip arkadakini vurur, robot duvar arkasına ateş
  eder, blok 35 tick sonra kaybolur. Bu bir çıkarım: tipler ve belge okundu, oyunda
  denenmedi. Yerine `katiBlok()`: hava, sıvı ya da `gecilebilir()` (bitki, meşale)
  olmayan blok. Simülasyonun sahte `@minecraft/server`'ı `isSolid`'i artık sunmuyor;
  eski kod bu sahteyle 2 denetimde düşüyor.
- **Lego Robot Yumurtası ipucu (iki dilde):** robot sana saldırır (3 kalp lazer,
  5,5 kalp yumruk); Takım Asası ile takıma alınınca lazerini oyunculara değil öbür
  yaratıklara atar. Robotun hedefleme davranışı değişmedi. `check_pack` iki dilde
  ikisini de arıyor.

**Denetim:** `test.sh` tam kapı geçti (`14.499` statik denetim, `411` simülasyon testi,
`69/69` statik + `67/67` simülasyon mutasyonu). Yeni: duvar arkasındaki oyuncuya hiç
ateş etmeme (ses yok), fırlatılan bloğun duvarın önüne oturması; üç simülasyon
mutasyonu her yeri tek tek `isSolid`'e geri döndürüyor, bir statik mutasyon ipucundaki
uyarıyı siliyor.

**Oyunda görülmedi:** v1.68.1'in hiçbir parçası. Emülatör açılmadı: 2026-12-13
02:09–02:46 arasında Mac'in 1 dakikalık yük ortalaması 16 ile 134 arasında kaldı,
açılış eşiği 12. v1.68.0'ın "oyunda görülmedi" listesi aynen geçerli.

## v1.68.0 — Lego Robot: 3B boss mob'u ve dönüşüm

- **Model ve görünüm (`bedrock/tools/gen_lego_robot.py` → `bedrock/custom/lego_robot*`):**
  Gerçek bir Lego robottan modellenen 3B geometri, Lego çıkıntılı doku, sırt çantası ve
  öne çıkan, karanlıkta parlayan göz (`entity_emissive_alpha`). Kol/bacak yürüyüş
  animasyonu (`animation.stnt_lego_robot.move`) hem mob'da hem dönüşmüş oyuncuda çalışır.
  Lazer ve can yenileme için iki ses (`stnt.robot.laser`, `stnt.robot.heal`) ve mor lazer
  parçacığı (`stnt:purple_laser`).
- **Mob (`stnt:lego_robot`, Lego Robot Yumurtası ile çağrılır):** 200 can, 11 hasarlı
  (5,5 kalp) yumruk, gözünden 28 blok menzilli, 6 hasarlı (3 kalp) mor lazer. Canı yarıya
  inince 10 adımda, her adımda en büyük canın %4'ü kadar kendini yeniler (sonra 300 tick
bekleme).
  Üstte ejderha tarzı can çubuğu.
- **Dönüşüm (morph 88):** Dönüşüm Asası ile Lego Robot olunur. Pasif `jump_boost 3`
  (4,15 blok zıplama); çömelince göz lazeri; yarı canda aynı yenilenme. Dönüşmüş oyuncunun
  üstündeki can çubuğunu `stnt:lego_robot_hud` varlığı taşır.
- **Boş elle blok alma ve fırlatma:** Lego Robot kılığında boş elle dokunulan blok
  "Tutulan Blok" olarak ele gelir (`stnt:robot_blk`); boşluğa tıklayınca bakılan yöne
  fırlar. Ana kaya ve sandık gibi bloklar `ROBOT_NO_GRAB` ile alınmaz.
- **Test altyapısı:** Mutasyonlar artık sırayla kuyruğa alınıp 8 işçiyle paralel koşuyor.
  `build.py`'ye kopya dizine üretim (`--out-dir`, `--no-zip`, `--script-only`,
  `--reuse-tex`), `check_pack.py`'ye `--pack-root` eklendi. Ölümcül ve Hepsi Benim
  mutasyonları da aynı düzene geçti. `test.sh` hâlâ 5 dakikayı aşıyor; hızlandırma sürüyor.

**Denetim:** `test.sh` tam kapı geçti (`14.486` statik denetim, `408` simülasyon testi,
`68/68` statik + `64/64` simülasyon mutasyonu). Lazer hasarı, yarı canda yenilenme, üst can
çubuğu ve blok alma için simülasyon mutasyonları eklendi. Emülatörde (`mc_tablet`) görülen:
3B model, kol/bacak animasyonu, üst can çubuğu, gece parlayan göz. **Oyunda görülmedi:**
lazer, yarı canda yenilenme, dönüşüm, çömelme lazeri, blok alma/fırlatma, 4 blok zıplama —
emülatör 2026-12-12'de Mac'in yük ortalaması 150–230 iken çöktü; bunlar yalnız simülasyonla
sınandı.

**Bilinen davranış:** Takımsız Lego Robot yalnız oyunculara lazer atar (3,5–24,5 blok);
mob'lara ancak Takım Asası ile bir takıma alınınca (`stnt_team:` etiketi) ateş eder.

## v1.67.0 — Craft Baltası merdiven/yön koruma + Murat 131 tavan/cam hizası ve doğrudan tekerlek açısı (`st:wheel`)

- **Craft Baltası yönlü blok ve merdiven düzeltmesi (`bedrock/build.py`):**
  - Merdiven (`minecraft:ladder`) doldururken her konumun arkasındaki duvar desteğini kontrol eder (`pickLadderDir` / `LADDER_NO_SUPPORT`): duvar varsa uygun `facing_direction` ile yerleştirir, duvarsız boşlukları kırılıp yere eşya düşürmemesi için atlar ve kaç boşluğun atlandığını bildirir.
  - Merdiven dışındaki yönlü bloklarda (basamak, kütük vb.) seçilen örnek bloğun `BlockPermutation` yönünü korur; `boxJob` artık isteğe bağlı `perTick` bütçesi alır.
- **Murat 131 doğrudan tekerlek açısı (`st:wheel`) ve canlı tavan/cam hizası (`bedrock/tools/gen_sari_araba.py`, `169` küp):**
  - `query.delta_time` animasyon kısıtlarına takılmaması için tekerlek açısı betikten `st:wheel` (`client_sync: true`, `0..360°`) ile doğrudan her tick sürülür (`166.7°/blok`); ileri ve geri yönde pürüzsüz döner, durunca olduğu açıda kalır.
  - Emülatörde yan/arka karelerde yakalanan tavan–direk boşlukları kapatıldı: A-direği (`14.5px`) ve C-direği (`14.2px` ana + ön-üst `31°` dolgu şeridi) tavan rayının içine sıfır boşluk ve sıfır taşmayla oturtuldu; arka üst çıta tavan hizasına çekildi.
  - Arka kelebek camı (`glass_quarter`) C-direğinin gerçek ön kenarına (`z = 21.27 → 14.30`) göre yeniden hesaplanıp `0.55px` direk içine bindirildi; ön ve arka camlar (`glass_wind`, `34.0px`) `7°` direk daralmasına uyan yamuk alfa maskesi ve fitille alt köşe boşluksuz hale getirildi.

**Denetim:** `./ctl verify` tam kapı geçti (`14.322` statik denetim, `374` simülasyon testi, `64/64` statik + `60/60` simülasyon mutasyonu; ayrıca Ölümcül Yeşil, Ölümcül Gri ve Hepsi Benim tam kapıları yeşil). `v1.67.0` `mc_tablet` emülatöründe taze dünyada canlı açılıp 4 açıdan (sol yan, sağ yan, ön 3/4, arka 3/4) tavan/direk birleşimleri, kelebek camı ve yamuk ön/arka camlar doğrulandı.

## v1.66.0 — Murat 131: dış doku eşlemesi, dönen tekerlekler ve mob'a çarpma hasarı

- **Canlı emülatörde yakalanıp düzeltilen görsel hatalar (`bedrock/tools/gen_sari_araba.py`):**
  - Bedrock `.geo.json` yan yüz eşlemesi düzeltildi (`+X = west`, `-X = east`): kapı derzleri, krom cam altı çıtası ve siyah C-direği havalandırma üçgeni artık iç kabine değil dış yüzeye basılıyor.
  - Silecekler ön cama sıfır oturtuldu; tekerlek disklerinin 4 kenarı saydam UV'ye bağlanarak jant çevresindeki siyah kare çerçeve kaldırıldı; 5 parçalı çıkıntılı çamurluk kemeri yerine gövdeyle sıfır hizalı 7 parçalı pürüzsüz kavisli kemer yapıldı.
  - Koltuk yüksekliği `0.02` → `0.14`'e alınarak karakterin ayaklarının taban altından sarkması giderildi.
- **Hareket ederken dönen tekerlekler (`st:speed`):**
  `minecraft:input_ground_controlled` araçlarda `query.modified_distance_moved` sıfır kalabildiği için 2 tick'lik betik döngüsü gerçek yönlü hızı (`st:speed`, `client_sync: true`) istemciye aktarır; jantta sibop ve yanak işaretleriyle dönüş gözle net seçilir (`v1.67.0`'da açı doğrudan `st:wheel` ile sürülür).
- **Arabayla mob'a çarpma hasarı:** Sürüş hızında (`>= 0.08` blok/tick) önüne çıkan mob'lara hıza bağlı `5–16` hasar, ileri+yukarı savurma, darbe sesi ve kritik parçacığı uygular (diğer oyuncular ve yolcular etkilenmez).

**Denetim:** `check_pack` `st:speed` ve `st:wheel` senkronunu, `sim` ileri/geri tekerlek hızı/açısı ile mob'a çarpma hasarını doğrular; statik ve simülasyon mutasyonları eklendi.

## v1.65.0 — Murat 131 motor sesi, korna ve grafik cilası

- **Özel 4-silindir motor sesi ve çift ton korna (`RP/sounds/stnt/*.ogg` + `sound_definitions.json`):**
  `bedrock/tools/gen_araba_ses.py` ile 44.1 kHz mono OGG Vorbis (3B konumsal)
  4 ses üretildi: `stnt.car.start` (4 sıkıştırmalı mekanik marş + patlayıcı
  ateşleme ve gaz parlama), `stnt.car.idle` (860 RPM sıcak rölanti),
  `stnt.car.drive` (hıza göre perdesi 0.84–1.42 arasında yükselen sürüş
  kükremesi) ve `stnt.car.horn` (zıplama tuşuyla çalan klasik G4+B4 çift ton
  klakson). Araçtan inince motor durur, tekrar binince marş yeniden çalışır;
  çalıştırmada ve hızlanmada arka egzozdan duman parçacığı çıkar.
- **Grafik cilası (`bedrock/tools/gen_sari_araba.py`, 166 küp):** 4 tekerleğin
  tamamına kabartmalı 5 parçalı çamurluk kemeri, yan marşpiyel ve cam altlarına
  parlak krom çıtalar, arka tampon altına 3B krom egzoz borusu, kelebek camı
  C-direği hiza temizliği, yumuşak vernik yansımalı 1024×1024 metalik boyalar,
  kristal far/stop mercekleri, ayna krom jant kapakları, cilalanmış 64×64
  simgeler ve giderken doğal yol süspansiyonu animasyonu eklendi.

**Denetim:** `check_pack` 4 ses olayını ve `OggS` başlıklarını doğrular;
simülatör marş, rölanti, hıza bağlı perde artışı, korna, egzoz dumanı ve inince
durmayı sınar; 1 statik + 1 simülasyon mutasyonu eklendi.

## v1.64.0 — Murat 131: 8 renk seçeneği

- **8 renkli Murat 131 filosu (`CARS`):** `sari_araba` (Sarı), `kirmizi_araba`
  (Kırmızı), `mavi_araba` (Mavi), `beyaz_araba` (Beyaz), `siyah_araba` (Siyah),
  `yesil_araba` (Yeşil), `pembe_araba` (Pembe), `mor_araba` (Mor). Hepsi ortak
  142 parçalı 3B modeli ve tekerlek animasyonunu paylaşır; her rengin kendi
  1024×1024 pürüzsüz metalik dokusu ve 64×64 simgesi `bedrock/custom/araba/`
  altında üretilir.
- **Tarif, binme ve toplama:** Her renk kendi boyasıyla yapılır
  (`boya + 2 demir + 1 cam + 2 kömür bloğu`). Tüm renkler `riding_y_offset`
  listesinde ve çömelip vurarak toplama (`CAR_IDS`) betiğinde kayıtlıdır.

**Denetim:** `./ctl verify` tam kapı geçti (`14.251` statik denetim, `345` simülasyon testi, `61/61` statik ve `54/54` simülasyon mutasyonu; `check_pack` 8 rengin tamamı için varlık, binme/oturma hizası, hız, ganimet ve 1024×1024 doku denetimlerini koşar, simülatör hem sarı hem kırmızı arabanın kendi eşyasını düşürerek toplandığını doğrular). Emülatörde (`mc_tablet`) `SuperTNT-1.64.0.mcaddon` paketi içe aktarıldı, dünyaya hatasız yüklendi ve v1.64.0 yenilikler penceresi oyun içinde açıldı; ancak QEMU `swiftshader_indirect` altında ardı ardına `SIGSEGV (139)` ile çöktüğü için 8 rengin oyun içi görüntüsü ve karaktere oturma hizası canlı çekilemedi (4 açılı 3B önizleme ve 8 simge yaprağı görsel olarak incelendi).

## v1.63.0 — Sarı Araba cam eğimleri ve oturma hizası düzeltmesi

- **Cam, direk ve kaput eğimleri düzeltildi:** Bedrock `.geo.json` model
  uzayında X ve Z dönüş işaretleri (`+rx` öne `-Z`, `-rx` geriye `+Z`;
  `-rz*side` içe doğru) Mojang'ın `player.animation.json` ve `piglin.geo.json`
  referanslarıyla doğrulanarak düzeltildi. Ön cam, A-direkleri ve silecekler
  artık geriye tavana yaslanıyor; arka cam ve C-direkleri öne tavana yaslanıyor;
  kaput öne, bagaj arkaya hafif eğimli; tekerlekler ileri sürüşte doğru yöne
  dönüyor.
- **Maden arabası gibi oturma hizası:** Koltuk yüksekliği `0.52` → `0.02`
  seviyesine indirildi ve `RP/entity/player.json` içindeki
  `variable.riding_y_offset` (-3 piksel) ifadesine `'stnt:sari_araba'` eklendi.
  Karakter artık tavandan taşmadan doğrudan koltuğa oturuyor.

**Denetim:** `check_pack` cam eğimi işaretlerini (`on < -10`, `arka > 10`),
koltuk yüksekliği aralığını ve `riding_y_offset` kaydını doğrular; bir yeni
statik mutasyon eklendi. Tam mutasyon kapısı ve emülatörde canlı görsel
doğrulama 23:30 sonrasına planlandı.

## v1.62.0 — Sarı Araba (Murat 131) ve normal yürüyüş hızı

- **Yeni araç — Sarı Araba (`stnt:sari_araba`, tarif: 1 sarı boya + 2 demir +
  1 cam + 2 kömür bloğu):** Gerçek sarı Murat 131 model araba (`34 MRT 131`
  plakalı) fotoğraflarından modellenen 142 parçalı 3B model ve pürüzsüz
  1024×1024 yüksek çözünürlüklü doku (`bedrock/tools/gen_sari_araba.py`).
  12 kenarlı dönen yuvarlak lastikler (beyaz jant + 3B krom orta kapak),
  eğimli A/C direkleri, C-direği siyah havalandırma ve yuvarlak amblemi,
  5 çıtalı krom panjur, dikdörtgen farlar, silecekler, yan aynalar, kapı
  kolları, stoplar, `34 MRT 131` ön/arka plaka, `MURAT 131` arka yazı,
  yarı saydam camlar (`entity_alphablend`) ve iç kabin (solda 3B direksiyon,
  gösterge paneli, 4 koltuk).
- **Binme ve hızlı sürüş:** 4 koltuklu (`seat_count: 4`, sürücü sol önde
  direksiyon başında); binince karakter oturur ve `minecraft:movement = 0.42`
  hızıyla normal yürüyüşün 4 katından hızlı ilerler, `auto_step = 1.0625`
  ile 1 blokluk basamaklardan takılmadan çıkar. Boş arabaya çömelip vurunca
  `stnt:sari_araba` eşyası olarak geri toplanır.
- **Karakter hızı düzeltmesi:** `BP/entities/player.json` tabanında eksik olan
  `minecraft:movement: 0.1` ve `minecraft:type_family: ["player"]` (ayrıca
  `attack` ve `breathable`) eklendi — oyuncu artık normal Minecraft hızında
  yürüyor ve `family_types: ["player"]` isteyen bineklerle tam uyumlu.

**Denetim:** `check_pack` oyuncu hızını (`0.1`), `type_family`'yi, arabanın
binme/sürüş/hız/auto-step bileşenlerini, 12 kenarlı tekerlek kemiklerini ve
1024×1024 dokuyu doğrular; simülatörde çömelip toplama + yolcu varken koruma
sınandı; 3 statik + 1 simülasyon mutasyonu eklendi.

**Oyunda görülmedi:** 3B önizleme ile 4 açıdan model ve UV doğrulandı;
emülatörde ya da tablette henüz canlı açılmadı.

## v1.61.0 — Kopyalama Çubuğu

Yeni eşya: **Kopyalama Çubuğu** (`kopyalama_cubugu`, tarif: 1 çalışma masası +
2 çubuk). Craft Baltası gibi iki köşe seçerek bir alanı kopyalar ve başka bir
yere yapıştırır:

- **3 tıklık akış:** 1. köşeye sağ tık, 2. köşeye sağ tık → iki köşe arasındaki
  hava ve anakaya dışındaki tüm bloklar oyuncu panosuna alınır (kaynak bozulmaz,
  en fazla 20.000 blok). 3. tıklamada baktığın bloğun üstüne (`y+1`) yapıştırılır;
  aynı pano istenen kadar yere tekrar yapıştırılabilir.
- **Yeni seçim:** Çömelip (`sneak`) sağ tıklamak eski panoyu ve yarım kalmış
  seçimi temizler, tıklanan bloğu doğrudan yeni 1. köşe yapar.
- **Blok durumları ve performans:** `BlockPermutation` ile merdiven, kapı, blok
  yönü gibi durumlar korunur; hedefteki anakaya ezilmez. Hem kopyalama hem
  yapıştırma `CRAFT_AXE_PER_TICK` (700 konum/tick) bütçesiyle tick'lere bölünür
  ve işlem sürerken çift tıklama engellenir.

**Denetim:** Simülatörde 2 tık kopyala + 3. tık yapıştır, blok durumu/yönü
koruma, hedef ve kaynak anakaya koruması, kaynak havasıyla hedefi silmeme,
çakışan yapıştırma, çoklu yapıştırma, çömel+tık sıfırlama, 20.000 tavan reddi
ve tick bütçesi doğrulandı; iki yeni simülasyon mutasyonu eklendi.

**Oyunda görülmedi:** emülatörde ya da tablette henüz açılmadı.

## v1.60.0 — Portallar gerçek 2 blok yüksekliğinde (alt + üst blok)

Portallar (`stnt:portal_0..7`) tek blok hilesi yerine gerçek **2 blok
yüksekliğinde (32 piksel)** alt ve üst blok çifti olarak açılır:

- **İki yarı geometri (`stnt_portal_lower` + `stnt_portal_upper`):** `stnt:upper`
  blok durumu (`false`/`true`) ile alt blok (`y: 0..16`) ve üst blok (`y: 0..16`)
  ek yerinde sıfır boşlukla birleşip 18×32×6'lık kemer kapı oluşturur. İkisi
  aynı 32×32'lik 16 karelik flipbook girdabının alt ve üst yarısını eşzamanlı
  çizer; üst yarı kırılsa da ikinci blok düşürmez (`loot_tables/empty.json`).
- **2 blokluk yerleşim ve yıkım:** Hem Portal Silahı hem elle koyma hem `y`
  hem `y+1`'in hava olmasını ister (alçak tavanı ya da üstteki sandığı ezmez).
  Alt ya da üst yarı kırılınca/patlayınca öteki yarı ve eş portalın iki yarısı
  da temizlenir. Işınlanma oyuncuyu hedef kapının tam zeminine (`best.y`)
  bırakır. Eski sürümden kalan tek blokluk kayıtlar (`h` alanı olmayan) bozulmaz.

**Denetim:** `check_pack` iki yarının da geometrisini ve `stnt:upper` durumunu
doğrular; sim 2 blokluk yerleşimi, alçak tavan reddini, üst yarı kırılınca/patlayınca
tüm çiftin temizlenmesini kanıtlar; tek blok koyma mutasyonu eklendi.

**Oyunda görülmedi:** emülatörde ya da tablette henüz açılmadı.

## v1.59.0 — Portal Silahı: 3B ışıklı kemer kapı ve dönen girdap

Portal Silahı'nın yerleştirdiği portallar (`stnt:portal_0..7`) düz opak küp
olmaktan çıkarıldı:

- **3B kemer geometrisi (`geometry.stnt_portal`):** 18×28×6 piksel (oyuncu
  boyunda oval kapı + taban kaidesi). Koyu obsidyen-titanyum çerçeve üzerinde
  portal renginde parlak enerji hatları (`stnt_portal_<c>_frame`, opak).
- **Animasyonlu saydam enerji girdabı:** 32×32 boyutunda 16 karelik flipbook
  (`blend_frames: true`, `render_method: "blend"`, `face_dimming: false`).
  Oval dışında tam saydam, kenarda parlak neon halka, içinde üç kollu dönen
  girdap ve merkeze süzülen kıvılcımlar; çift yüzlü 2 piksel aralıklı enerji
  perdesiyle derinlik verir.
- **Oyuncuya dönük yerleşme:** `minecraft:placement_direction` + 4 yönlü
  `minecraft:transformation` permütasyonu; Portal Silahı da kapıyı
  `BlockPermutation` ile ateş eden oyuncuya döndürerek koyar. Işık kesmez
  (`light_dampening: 0`), çevreyi aydınlatır (`light_emission: 14`).
- **Ses ve canlı parçacıklar:** Yerleştirmede ve ışınlanmada `mob.endermen.portal`
  sesi; yakındaki aktif portalların çevresinde her 16 tick'te hafif `mob_portal`
  kıvılcımları (en çok 8 portal, 24 blok menzil).

**Denetim:** `check_pack` tüm portalların 3B geometriye, `blend` girdaba, 4 yön
permütasyonuna ve 16 karelik animasyona sahip olduğunu doğrular; iki yeni statik
mutasyon ve bir simülasyon mutasyonu eklendi.

**Oyunda görülmedi:** v1.59.0 BP+RP `mc_tablet` emülatörüne hatasız içe aktarıldı
ve yeni dünya ekranında etkinleştirildi; ancak Ore UI dokunma takılması nedeniyle
yeni dünya açılarak oyun içi 3B çizimi canlı görülmedi. Tablete göndermeden önce
oyun içinde bir kez bakılmalı.

## v1.58.0 — Buz Küpü TNT

**Buz Küpü TNT** (`buz_kup_tnt`, tarif: 8 kar bloğu + 1 TNT). Lav Küpü TNT ile
aynı aşağı doğru kazma döngüsünü kullanır (`down`, `cube`, 25×25×25, üst yüzü
TNT'nin bastığı zemin), tek farkla: kazılan yer (içindeki mağara ve boşluklar
dahil) lav yerine **kar tozuyla** (`minecraft:powder_snow`) dolar. Ana kaya
kalır, TNT hizasına ve yukarısına dokunmaz, sondaki patlama yoktur. Tick başına
bir x-dilimi (625 konum) işlenir.

**Denetim:** sim küpün tamamının kar tozuyla dolduğunu, boşluğun da dolduğunu,
bedrock'un kaldığını, yukarıya ve dışarıya dokunulmadığını ve tick bütçesini
sayıyor; mutasyon `powder_snow` yerine `snow` koyarak sim'in yakaladığını
doğruluyor.

**Oyunda görülmedi:** emülatörde ya da tablette denenmedi.

## v1.57.0 — İnceleme turu: kaybolan eşyalar, sonsuza kalan işler, ipuçları

Her bulgu önce sim ya da `check_pack` testiyle yeniden üretildi, sonra
düzeltildi.

**Geçici su ve buz.** Geri alma küredeki o türden her bloğu siliyordu (havuz,
göl). Artık konan her hücre dünyaya bit izi olarak yazılır (`stnt:tm:<kayıt>`)
ve yalnız onlar geri alınır. Yüklü olmayan parçadaki hücre izde kalır; tek geri
alma yolu 20 tick'lik süpürgedir. 1.56'dan kalan izsiz kayıt eskisi gibi
işlenir. Mob Dondurucu artık yalnız boşluğu doldurur (eskiden evi ve zemini
buza, sonra havaya çeviriyordu).

**Dünyaya yazılan bekleyen işler.** Yarıda kalınca kaybolan üç iş artık
kayıtlı: sahip kapısı (`stnt:kapilar`), End inişi (oyuncuda `stnt:end_inis`;
zemin gerçekten durana kadar havada tutulur, yavaş düşüş verilir), fitilli TNT
(sahipsiz `*_primed` varlık 2 sn fitille sahiplenilir; yüklü olmayan yerde
patlatılmaz, iki kez patlamaz).

**Portal.** Patlayan/lazerle silinen portal kayıtta kalıyordu. Tarama kayıtları
dünyayla eşitler; yok olan portalın eşi (aynı renkten en yakını, yani
ışınlanmanın gittiği) de kaldırılır. Hiç görülmemiş eski kayıt yalnız kendisini
sildirir. Portal Silahı yalnız havaya koyar.

**Yer denetimi.** Büyüme bir hücre kayıktı. İnci, enderman gücü ve blok kılığı
ortak `isinlanmaYeri`'ni kullanır: iki boş hücre, yoksa vurulan yüzün önü,
yoksa ışınlanma yok. Bitki ve meşale engel sayılmaz (`gecilebilir`).

**Mega Gübre** gövde yolunda blok varsa büyümez (y≥1, ~3500 hücre, tek tick) ve
yalnız havaya, yaprağa, bitkiye yazar. Zemin dolu olduğu için kökler artık
konmaz; yamaçta gövde tabanında basamak görünebilir.

**Diğer:** Şifreli Sandık boş şifreyi reddeder; Tükenmez eşya sol ele/zırha
taşınınca kopyalanmaz; Takım Asası dokunmada da çalışır (before-olayında
`addTag` yutuluyordu); Odun TNT tahta kapıyı bırakır; Craft Baltası kabul
ettiği kutunun tamamını doldurur.

**İpuçları** kalıcı yıkımı, sandık kaybını, eşya düşmemesini, sahiplik
bloklarının gerçekte ne yaptığını, yakındakine gelen zararı ve yaratıcı mod
gerektiren tarifleri söyler; `check_pack` bunu kural olarak denetler.

**Bilinen, bu turda dokunulmayan:** aynı anda ateşlenen çok sayıda TNT sınırsız
iş açar; Küp TNT merkezinin üstünü de siler; yapı TNT'leri sandıkları atlamaz
(ipucu artık söylüyor). Şifreli Sandık kırılıp yeniden konunca yine 5 elmas
verir.

**Oyunda görülmedi:** hiçbiri emülatörde ya da tablette denenmedi.

## v1.56.0 — Lav Küpü TNT

**Lav Küpü TNT** (`lav_kup_tnt`, tarif: 8 magma bloğu + 1 TNT). Küp TNT'nin
kazma döngüsünü kullanır, iki farkla:

- Küp TNT'nin çevresinde değil, **yalnız altındadır** (`down`): 25×25×25,
  üst yüzü TNT'nin bastığı zemin. TNT hizasına ve yukarısına dokunmaz.
- Kazılan yer havaya değil **lava** döner (`block`); küpün içindeki mağara ve
  boşluklar da dolar. Ana kaya kalır.

Sondaki patlama yok: gölün kenarını dağıtıp lavı çevreye taşırırdı. Tick
başına bir x-dilimi (625 konum) işlenir, Küp TNT'nin yarısı; her lav bloğu
ışık yaydığı için. Süper düz dünyada ana kaya yüzeyin 4 blok altında olduğu
için göl sığ kalır.

Küp TNT değişmedi: hâlâ merkezinin 12 blok üstünü de siliyor, ipucu ise
"yerin içine doğru" diyor.

**Denetim:** sim küpün tamamının lavla dolduğunu, boşluğun da dolduğunu,
bedrock'un kaldığını, yukarıya ve dışarıya dokunulmadığını sayıyor; iki
mutasyon (çevresine kazma, boşluk atlama). Rehber testi TNT sayısını artık
elle yazılı "70" yerine listeden okuyor.

**Rüzgâr Çapası kaldırıldı** (istek üzerine). Eşya, tarifi, ikonu, betiği,
sim senaryoları ve mutasyonları silindi. 1.55.0'da gelmişti; kodu `e7bb0cd`
commit'inde duruyor.

## v1.55.0 — Craft Baltası deliksiz dolduruyor

**Craft Baltası büyük kutularda delik bırakıyordu.** İş tick'lere bölünürken
üç iç içe döngü vardı; tick'in bütçesi (700 konum) bir x-diliminin ortasında
dolunca dilimin kalanı atlanıp sonraki dilime geçiliyordu. Dilim boyu 700'ü
tam bölmeyen her kutuda boşluk kalıyordu: 15×15×15'lik boş kutunun 3375
konumundan 600'ü hiç doldurulmuyordu (sim'de ölçüldü). Artık tek bir imleç
kutuyu sırayla geziyor; bütçe aynı.

İki tıklı seçim (`pickBox`) ve tick'e bölünen gezinti (`boxJob`) ayrı
yardımcılar oldu.

**Denetim:** sim kutunun tamamının dolduğunu sayıyor; mutasyon 31b eski dilim
atlamasını geri koyup bunun yakalandığını, 31 de bütçesiz döngünün hâlâ
yakalandığını doğruluyor.

## v1.54.0 — Eşyaların adı, elde tutunca ipucu, okunan düğmeler

Emülatörde v1.53.0'ı gözle denerken çıktı. Üçü de testlerden geçiyordu:
hiçbiri hata vermiyor, hepsi yalnızca ekranda görünüyor.

**54 eşyanın adı oyunda kod gibi görünüyordu.** Envanterde "Süper TNT Rehberi"
yerine `item.stnt:rehber` yazıyordu. Sebebi tek bir ek: dil dosyasında eşyanın
ad anahtarı `item.<id>`, **sonunda `.name` yok**; blokta ise `tile.<id>.name`
var. `format_version` 1.20.30 veri tabanlı eşyalar böyle arıyor, bulamayınca
ham anahtarı basıyor. 54 eşyanın hepsi aynı satırdan üretildiği için hepsi
birden yanlıştı; bloklar (70 TNT + 51 blok) doğruydu.

**Elde eşya tutunca ekranın altındaki satır da bozuktu.** Betik adı
`tile.<id>.name` ile çeviriyordu, yani eşyalarda aynı ham anahtar. Betiğe
`ITEM_IDS` geçiliyor artık; anahtar eşyada `item.<id>`, blokta
`tile.<id>.name` seçiliyor. Liste `ITEMS`'ten üretiliyor, ayrı bir yerde
tutulmuyor.

**Rehberin gezinme düğmeleri boş görünüyordu.** "« Listeye dön", "» Sonraki
sayfa", "« Rehbere dön" ve dönüşüm menüsündeki "◀ Geri" `§7` (gri) ile
yazılmıştı; form düğmesinin zemini de açık gri, yani yazı görünmüyordu. Çocuk
boş bir düğme görüyor. Renk kodları kaldırıldı; ok işaretleri kaldı.

**Denetim:** `check_pack` üç şey daha tutuyor — eşyanın ad satırı `.name`
eksiz mi, form düğmesinde `§7` var mı, `ITEM_IDS` betikte var ve kullanılıyor
mu. Üç mutasyon (53, 54, 55) üçünü de yakalıyor. Statik denetim 13055'ten
13124'e, mutasyon 52'den 55'e çıktı.

**Oyun içinde görülenler (emülatör, v1.53.0):** paket yükleniyor, yenilik
ekranı yalnız 1.53.0'ı gösteriyor, 70 TNT'nin amblemleri ayrı ayrı görünüyor,
Rehber açılıyor ve TNT'ler (70) / Eşyalar (54) / Bloklar (51) listeleniyor,
ayrıntı sayfası ipucunu ve tarif cümlesini yazıyor, çalışma masasında
8 elmas + 1 TNT gerçekten Elmas TNT veriyor. Görülmeyen: Ender Ateşi ile
Altın Ateş'in alevi.

## v1.53.0 — Tarifler: 92 yeni tarif, ipucunda yapılışı, 25 yapılamayan TNT

Planın ikinci turu (`docs/plan/magaza-kalitesi.md`). Ömer'in seçtiği 20 çizim
tablet oturumunu bekliyor; tarif işi beklemiyordu, o yüzden bu tur tarifler.

**92 yeni tarif — toplam 162.** Eşyaların ve blokların tamamı, 12 tanesi
dışında, artık çalışma masasında yapılabiliyor. Lego tuğlaları ve mini bloklar
kendi renginin yününden, bir seferde 4 tane çıkacak şekilde (`count` alanı bu
sürümde eklendi); yapı bloğunu teker teker yapmak çocuğu yıldırıyordu.

Dışarıda kalan 12 şey **bilerek** dışarıda ve artık `NO_RECIPE` tablosunda
gerekçesiyle yazılı: iki para (patlamadan düşüyor), sekiz portal (Portal
Silahı açıyor), iki ateş (çakmakla yakılıyor). Denetim `ITEMS + BLOCKS`'un
`RECIPES` ile `NO_RECIPE`'in birleşimine eşit olmasını tutuyor — yoksa yeni
bir eşyanın tarifsiz kalması hiçbir yerde görünmezdi.

Tarifler tek tabloda, `build.py` içindeki `RECIPES`'te duruyor; TNT'lerinki
`tnt_recipe()` ile tek düzenden üretiliyor.

**İpucu artık yapılışı da söylüyor — ve bu cümle elle yazılmıyor.**
`recipe_text()` cümleyi tarifin kendisinden üretiyor: "Yapılışı: kenarlara
8 obsidyen, ortaya 1 Nether yıldızı." Elle yazılan cümle bir tarif değişince
sessizce yanlış kalıyordu; eskiden yazılmış dört cümle de silinip buraya
bağlandı. Malzeme adları `VANILLA` tablosunda, iki dilde.

**25 TNT aslında hiç yapılamıyormuş.** Tarif çakışma denetimi eklenince çıktı:
70 TNT'nin 45'i ayrı malzeme kullanıyordu, kalan 25'i bir başkasıyla harfi
harfine aynı tarife düşüyordu. Bedrock aynı desen+anahtara iki sonuç
bağlayamaz; birini sessizce yutar. Yutulanlar arasında Zümrüt TNT, Altın TNT,
Redstone TNT, Su TNT, Gökkuşağı TNT ve bütün aile TNT'leri vardı. Hepsine
kendi malzemesi verildi (Anne TNT kurabiye, Bebek TNT yatak, Zebra TNT siyah
yün...), çakışma kalmadı.

**İki kimlik yanlıştı.** `minecraft:chain` ve `minecraft:magma_block` Bedrock'ta
yok; doğrusu `minecraft:iron_chain` ve `minecraft:magma`. Bedrock böyle bir
tarifi hata vermeden yok sayıyor, masada hiçbir şey çıkmıyor. Yakalayabilmek
için `vanilla_ids.json`'a eşya listesi eklendi (1623 eşya) —
`fetch_vanilla_ids.py` artık `mojang-items.json`'u da çekiyor.

**Denetim:** `check_recipes()` dört şey tutuyor — her malzeme gerçek bir vanilla
eşya/blok mu, her malzemenin `VANILLA`'da adı var mı, iki tarif aynı
desen+anahtara düşüyor mu, tarifi olan her şeyin ipucu üretilen cümleyi
taşıyor mu. Üç mutasyon (48, 49, 50) üçünün de yakaladığını gösteriyor.
Statik denetim 10307'den 12313'e çıktı; mutasyon sayısı 47'den 52'ye.

**Tarif kitabı: `unlock` alanı eksikti.** Planın risk tablosundaki "özel tarif
tarif kitabında görünmüyor" maddesi doğruydu. Mojang'ın kendi paketinde
(bedrock-samples, aynı format 1.20.10) `tnt.json`, `diamond_sword.json`,
`chest.json` — hepsi bir `unlock` taşıyor; bizim tariflerimizin hiçbirinde
yoktu. `unlock` olmayan tarif survival'da tarif kitabında hiç açılmaz, yani
çocuk tarifin varlığından haberdar olmaz. Vanilya kuralı kuruldu: en çok
kullanılan malzeme (Zümrüt TNT zümrütle açılır, Sahte Elmas Kılıç tahta
kılıçla). Denetim ve 51 numaralı mutasyon tutuyor. **Oyunda doğrulanmadı** —
kaynağı Mojang'ın kendi tarif dosyaları, çalıştırılmış bir ölçüm değil.

### Rehber: cepte bir kitap

Ömer'in "bizimkinde her şey yok" duygusunun somut karşılığı şuydu: paketteki
174 şeyin ne yaptığını okuyabileceği bir yer yoktu. Bedrock'ta özel eşyanın
tooltip'i yok; eylem çubuğundaki açıklama da yalnızca **eldeki** şeyi anlatıyor,
üstelik yalnızca TNT'leri anlatıyordu.

**Süper TNT Rehberi** (kitap + TNT ile yapılır) sağ tıkla açılıyor: üç kategori
(TNT'ler 70, Eşyalar 54, Bloklar 51), her biri 24'erli sayfalar, bir kayda
dokununca adı ve açıklaması — açıklamanın sonunda yapılışı da yazıyor, çünkü
aynı `tooltip()` metninden geliyor.

Sayfalama şart: tek formda 174 düğme Minecraft'ı zorluyor (kılık menüsü 135
kayıtla zaten sınırda). Mutasyon 24'ü 999 yapıyor, sim yakalıyor.

**Yan fayda:** `NAMES`/`TIPS` artık eşyaları ve blokları da taşıyor. Eskiden
çocuk elinde bir eşya ya da blok tuttuğunda eylem çubuğunda **hiçbir şey**
görmüyordu; o şeylerin açıklaması oyunda hiç okunamıyordu.

**Denetim:** `check_guide()` rehberin her kaydı bir kez içerdiğini ve her
kaydın adı ile açıklaması olduğunu tutuyor; üç sim senaryosu (29-31) ve iki sim
mutasyonu ekranları sürüyor. Statik denetim 13052.

### Yoldan çıkan iki şey

**PNG yazıcıları klasörünü açmıyordu.** Rehber listenin başına eklenince build
`FileNotFoundError` ile durdu: ilk eşyanın dokusu, klasörü açan başka bir
yazıcıdan önce yazılıyordu. Yani çıktının sırası gizli bir bağımlılıktı.
İki yazıcı da artık `os.makedirs` çağırıyor.

**Bir sim mutasyonu aslında hiçbir şey kanıtlamıyormuş.** "Geçici blok süresi
tick sayacına bağlansın" mutasyonu, "150 tick sonra su hâlâ duruyor mu"
ölçümüyle dolaylı yakalanıyordu; o ölçüm süpürge aralığına ve o ana kadar
birikmiş tick sayısına bağlıydı. Pakete **bir eşya eklemek** onu sessizce
yakalamaz hale getirdi. Ölçüm artık doğrudan: kayıttaki sürenin dünya saatinin
ilerisinde olduğuna bakılıyor. Aynı mutasyon yine yakalanıyor, ama bu kez
sebebi belli.

**Sim senaryosu yok, bilerek:** tarifler veri, betik değil — `main.js` onlara
hiç dokunmuyor. Bu katmanın kapısı `check_pack` + mutasyonlar.

**Oyunda görülmedi.** Emülatör hâlâ paketi içe alamıyor (aşağıdaki tablo).
Tarifler tablette elle denenmeli: masayı aç, 51 tarifin birkaçını çevir.

## v1.52.0 — Görünüş turu: amblemler, yanan ateş, yenilikler ekranı

Ömer "bizimki mağazadakiler kadar iyi olmaz" diyordu. Paket çocuğun gözüyle
ölçüldüğünde şikâyetin nereden geldiği sayılabilir çıktı (plan:
`docs/plan/magaza-kalitesi.md`). Bu sürüm o listenin görünüş kalemlerini
kapatıyor.

**Pillow yokmuş — dokular hiç üretilmiyormuş.** `tnt_face` şablonu Pillow ile
boyuyor, "PIL yoksa düz renge düşer" diyordu. Pillow kurulu değil, yani yedek
dal **her zaman** çalışıyordu: 70 TNT'nin hepsi bantlı boş kareydi; şablondaki
TNT yazısı ve fitil hiçbir zaman görünmedi. Hata vermediği için denetimler de
temiz diyordu. Artık saf Python bir PNG okuyucu (1/2/4/8/16 bit, palet) ve
`colorsys` kullanılıyor — ikisi de standart kütüphane. Uçan TNT varlığının
64x32 atlası da aynı yoldan geçiyordu, o da düzeldi.

Parlaklık hedefe **gama** ile taşınıyor, çarpanla değil. Gri tonların tonu
tanımsızdır; yalnız ton taşınınca Görünmez TNT (gri) ile Zebra TNT (siyah)
aynı dokuyu üretiyordu. Gamada 0 ve 1 sabit kalır, yazı ve fitil kontrastı
korunur.

**Her TNT'nin kendi amblemi.** Şablon yeniden renklendirilince bütün TNT'ler
aynı desende kalıyor, yalnız rengi değişiyordu; beş pembe aile TNT'si, üç mavi
su TNT'si ve iki gri taş TNT'si elde ayırt edilemiyordu. Artık her TNT'nin yan
yüzüne 8x8 bir siluet basılıyor. Yalnız dolgu yazılıyor, konturu `draw_glyph`
türetiyor; dolgu ile kontur hedef bölgenin ortalama parlaklığına göre ters
çevriliyor, böylece amblem hem beyaz Temizleyici TNT'de hem siyah Zebra
TNT'de okunuyor.

Gizli TNT'ye **bilerek** Cam TNT'nin amblemi veriliyor: o bir kılık, ayrı bir
amblem tuzağı envanterde ele veriyordu. Bunu mutasyon 19 yakaladı —
`DISGUISES` boşaltılınca düşmesi gereken denetim düşmüyordu.

Yeni ölçülebilir kural: iki yan yüz arasındaki piksel başına ortalama RGB
farkı en az 10 olmalı. Eşik ölçümden geliyor — amblemli en yakın çift 22,3;
amblemsiz 1,9 (Buz / Dondurucu) ve altı çift 4'ün altında. Bayt eşitliği bunu
göremezdi: dosyalar farklı, görüntü aynıydı.

**Ateş yanıyor.** Ender Ateşi ve Altın Ateş elle çizilmiş saydam alevi Java
ağacından kopyalıyordu, yani sabit duruyorlardı. Aynı çizim artık kaynak
olarak okunuyor ve ondan sekiz kare türetiliyor: her sütun kareyle birlikte
kayan bir dalga kadar oynuyor, parlaklık hafif nabız atıyor. Kareler alt alta
tek PNG'de (16x128) ve `flipbook_textures.json` üretiliyor.

**Yenilikler ekranı.** Güncelleme sessizdi; paket yeniden yüklendikten sonra
çocuk ne değiştiğini hiçbir yerden öğrenemiyordu — yapılan iş görünmüyordu.
Dünyaya ilk girişte bir kez "bunlar geldi" ekranı açılıyor; görülen sürüm
oyuncunun dinamik özelliğinde durduğu için bir daha açılmıyor. Notlar
`build.py`'deki `CHANGES` tablosunda, `VERSION`'ın hemen yanında ve
`check_pack` notsuz sürüm üretilmesine izin vermiyor.

**Paket simgesi** artık 128x128 çiziliyor; yan yüz dokusunun kendisi değil.

### Emülatör çözüldü: içe alma ve arayüzü sürme

2026-09-28'de emülatörde paket **içe alındı ve oyunda çalıştığı görüldü**.
Önceki bölümdeki "içe alınamıyor" tablosu artık geçerli değil; sebebi de belli.

**İçe almanın tek koşulu: Minecraft KAPALI olmalı.** Açıkken gelen intent'i
işlemiyor, hiçbir hata da vermiyor. Çalışan yol:

```bash
adb shell am force-stop com.mojang.minecraftpe
adb shell am start -a android.intent.action.VIEW_DOWNLOADS
# Files uygulamasında .mcaddon satırına dokun
```

Minecraft öne gelip **"Successfully imported 'Super TNT Mod v1.53.0 [RP]'"**
yazıyor. `READ_EXTERNAL_STORAGE` izni de verilmiş olmalı
(`adb shell pm grant com.mojang.minecraftpe android.permission.READ_EXTERNAL_STORAGE`).

**Arayüzü dokunuşla sürmenin iki koşulu var; ikisi birden sağlanmazsa hiçbir
dokunuş işlemiyor ve bu sessizce olur — düğme yanıp sönüyor ama açılmıyor.**

| Koşul | Yanlışı | Doğrusu |
|---|---|---|
| Kare hızı | 2560x1600'de oyun 3-4 kare/sn; dokunuşlar düşüyor | `adb shell wm size 1280x720` → ~15 kare/sn |
| Dokunuşun şekli | `input tap` (süresi sıfır) yalnız "üzerine gelme" yapıyor | `input swipe X Y X Y 250` |

Ayrıca: `wm size` oyun AÇIKKEN değişirse dokunma eşlemesi eskide kalıyor,
Minecraft yeniden başlatılmalı. Pencere uzadıkça kare hızı düşüyor, yani
menüyü uzatarak daha çok satır göstermek dokunuşları bozuyor. Dokunuşlar
yine de **kararsız**: aynı yere 2-3 kez dokunmak gerekebiliyor.

### Eski sürüm yeni sürümü eziyor

Oyunda görülen ilk şey şuydu: TNT'ler envanterde **düz renkli küpler**
görünüyordu, amblemler ve TNT dokusu yoktu. Sebep pakette değil, dünyadaydı.

Dünyanın Kaynak Paketleri listesinde **üç sürüm birden etkindi** — v1.51.0,
v1.52.0 ve v1.53.0 — ve Minecraft'ın kendi notu şunu diyor: *"If multiple packs
make changes to the same asset, the changes from the highest ranked pack will be
applied."* En üstteki v1.51.0'dı; yani Pillow hatası yüzünden düz renk çıkan
**v1.51.0 dokuları kazanıyordu**.

Yani yeni sürümü içe almak eskisinin yerine GEÇMİYOR: hepsi birikiyor, dünyaya
hepsi etkin olarak ekleniyor ve en eskisi üste çıkabiliyor. Eski sürümler
"başka bir paketin bağımlılığı" diye silinemiyor da.

**Çocukların tabletinde de aynısı olur.** Bir sürüm gönderip "değişmemiş"
denmesinin sebebi bu olabilir. Yeni sürümü dünyaya eklerken eskilerinin
listede olmadığından emin olmak gerekiyor; en temizi yeni bir dünya kurup
yalnız son sürümü etkinleştirmek.

### Bilinen sınır: emülatörde paket içe alınamıyor

`mc_tablet` emülatöründe `.mcaddon` **içe alınamadı**, yani bu sürüm oyunda
görülmedi. 2026-09-28'de ölçülen yollar:

| Yol | Sonuç |
|---|---|
| `am start -a VIEW -d file:///sdcard/Download/SuperTNT.mcaddon` | Minecraft açıkken "intent delivered", hiçbir şey olmuyor |
| Aynısı, önce `am force-stop` ile | Minecraft açılıyor, paket görünmüyor |
| `am start -a VIEW -d content://media/external/file/<id> --grant-read-uri-permission` | Aynı: intent gidiyor, içe alma olmuyor |
| SAF adresi `content://com.android.externalstorage.documents/document/primary%3ADownload%2F...` | `am` kabuktan `SecurityException` atıyor; izin veremiyor |
| `games/com.mojang/behavior_packs` altına doğrudan yazmak | `Permission denied`; kabuğa `MANAGE_EXTERNAL_STORAGE` verilse de değişmiyor |
| `am start -a VIEW_DOWNLOADS` + dosyaya dokunmak | Dosya yöneticisi açılıyor, dokununca Minecraft öne geliyor — **ama paket yine gelmiyor** |

İki şeyi düzeltmek gerekiyor:

**1. Dosya sistemine bakarak "içe alındı mı" sorusu yanıtlanamaz.**
`/sdcard/Android/data/com.mojang.minecraftpe/files/games/com.mojang` altında
`logs`, `minecraftpe` ve `world_templates` var ama **hepsi boş** — `options.txt`
bile yok. Buna karşın oyunun içinde 09/23/26 tarihli, Creative bir "My World"
dünyası duruyor. Yani bu Minecraft sürümü (v26.51) verisini root olmadan
görülemeyen iç depolamada tutuyor. Önceki not "dünya yok" diyordu; yanlış
yere bakıyordu.

**2. Minecraft'ın izni yoktu.** `READ_EXTERNAL_STORAGE` **granted=false**
durumundaydı ve içe alma denemesi sırasında `MANAGE_EXTERNAL_STORAGE` reddedildi.
İzin artık verildi:

```bash
adb shell pm grant com.mojang.minecraftpe android.permission.READ_EXTERNAL_STORAGE
```

`MANAGE_EXTERNAL_STORAGE` verilemiyor — "not a changeable permission type".
İzinden sonra da içe alma olmadı, ama bu izin her koşulda gerekli.

**Menüyü dokunuşla sürmek de yarıda kalıyor.** Ana menüde dokunuşlar işliyor
(Settings ve Play açıldı), ama Play ekranında hiçbir dokunuş ya da tuş olayı
işlemiyor: "Create new world", dünya satırı, kalem simgesi ve BACK — 100 ms
ile 1500 ms arası basılı tutmalarla denendi, hiçbiri yanıt vermiyor. Yani içe
alma çözülse bile dünya kurulumu buradan sürülemiyor.

Geriye kalan yol elle: emülatör penceresinde fareyle `.mcaddon`'u açmak, sonra
Creative + Cheats + Flat bir dünya kurup davranış paketini seçmek. Bir kez
yapılınca `shots.sh` gerisini sürüyor — dokunuşlar dünya içinde çalışıyor.

## v1.51.0 — Patlayıcı Kum zinciri, çıkıntılı Lego

**Zincirleme patlama.** Patlama olayı (F3, `beforeEvents.explosion`) zaten
vurduğu Super TNT bloğunu yok etmek yerine ateşliyordu; aynı dal artık
Patlayıcı Kum'u da tanıyor. Vurulan kum silinmez, kuyruğa girer ve sırası
gelince yerinde patlar; onun patlaması bir sonraki halkayı kuyruğa alır. Böylece
kum → kum, kum → Super TNT (fitil yanar), Super TNT → kum ve vanilla TNT → kum
yönlerinin hepsi çalışır; vanilla TNT'yi patlama zaten kendisi ateşler.

| Sorun | Çözüm |
|---|---|
| 20×20 kum tarlası tek tick'te 400 patlama üretir, tablet donar | Tur başına (2 tick) en çok `KUM_PER_TICK = 6` kum; tur başında sayılır, o turun eklediği kumlar sonraki tura kalır (dalga) |
| Aynı kum iki patlamanın alanına giriyor | Konum anahtarlı `Set`; kuyruğa bir kez girer |
| Kuyruktaki kum bu arada kazıldı ya da başka yolla gitti | Sırası gelince tip denetimi; kum değilse boş geçer |

Kazan oyuncu yine ayrılmaz. Kum bekleme sırasındayken yerinde durur — fitil
yanıyor gibi; sürede özel bir şey yok, sadece sıra.

**Sim taklidi:** `Dimension.createExplosion` artık `breaksBlocks` ise
`beforeEvents.explosion`'ı ateşliyor (etki listesi: açıkça konmuş, güç kadar
yarıçap içindeki hava dışı bloklar). Yıkım **taklit edilmez**: 15. senaryonun
"blok değişti" ölçümü TNT'nin kendi işini ölçer; krater de sayılsaydı boş bir
kazma döngüsü bedavaya geçerdi — ilk denemede sim mutasyonu 30 tam da böyle
kaçtı ve geri alındı.

**Çıkıntılı Lego.** 16 renk Lego tuğlasının çıkıntıları dokuda çizili
dairelerdi (yan yüzlerde de görünüyordu). Şimdi geometri: tam 16'lık gövde +
üstünde 4 tane 4×2×4 çıkıntı, 8 piksel aralıkla (`geometry.stnt_lego`).
Çıkıntılar hücrenin **üstüne** taşar (y 16–18): blok tam küp kaldığı için
komşu yüz gizleme (`opaque`) doğru çalışır ve üst üste konunca çıkıntılar
üstteki tuğlanın içinde kalır, gerçek Lego gibi ek yeri görünmez. Çıkıntı
yüzleri gövde dokusunun iç bölgesini örnekler; üç boyut hissini oyunun yüz
gölgelemesi verir. Doku düz gövde oldu. Çarpışma kutusu tam blok; çıkıntılar
yalnız görsel.

Dayanak: blok modeli sınırı 30×30×30 piksel ve hücre içinde en az 1 piksel
(wiki.bedrock.dev/blocks/block-components#geometry, doğrudan okundu). Blok
biçimi 1.20.20'de taşan geometrinin kabul edildiği **emülatörde görüldü**
(2026-09-22, v1.51.0): Lego TNT'nin döşediği tuğlalarda dört çıkıntı da
çiziliyor, üst üste konanlarda ek yeri görünmüyor — `docs/kareler/lego_high-f10.jpg`.
Yedek plan (gövde 14, çıkıntılar hücre içinde) gerekmedi.

**Oyunda görüldü** (emülatör, 2026-09-23, v1.51.0): kum dokusu vanilla kumla
aynı; 3 aralıklı 6 kumun yanına atılan vanilla TNT sırayı bir dalgada patlattı
ve uçtaki Elmas TNT'nin fitilini yaktı (`docs/kareler/patlayici_kum-f05.jpg`,
`-f06.jpg`); tek bir kum elle kazılınca (uzun basış) patlayıp duvarda krater
açtı. Görülmeyen: tur tavanının (6 kum) büyük bir tarlada yavaşlattığı —
6 kum tek turda bitti.

**Sim/denetim:** 13 test (31: kum → kum dalga, kum → Elmas TNT fitili, tur
tavanı, tarla temizleniyor), 2 sim mutasyonu (40: F3 kumu zincire almasın,
41: tavan kalksın), 2 denetim mutasyonu (42: ipucu zinciri söylemesin, 43:
Lego geometrisiz kalsın).

## v1.50.0 — Patlayıcı Kum

Çocuk isteği: normal kum gibi görünen, kazılınca patlayan tuzak bloğu. Tarif
çocukların dediği gibi: ortaya barut, kenarlara 8 kum → 1 blok.

**Görünüm.** Kendi PNG'miz yok; atlas girdisi (`stnt_patlayici_kum`) doğrudan
vanilla kaynak paketinin `textures/blocks/sand` dosyasına bakar (`vtex`). Blok
kılıkları aynı yolu entity dokusu olarak kullanıyor ve tablette çalışıyor; bu
yüzden yaklaşık bir kum rengi çizmek yerine gerçek kum dokusu seçildi. Elle
kazma süresi vanilla kumla aynı (0.75 sn).

**Patlama.** `playerBreakBlock` sonrası, bloğun ortasında `KUM_POWER = 4`
(vanilla TNT gücü), blok kırar, ateş yakmaz. Kazan oyuncu ayrılmaz; tuzağın
amacı bu. Kırılınca eşya düşürmez (boş loot): patlayan blok geri kazanılmaz,
düşürse kazan çocuk tuzağı ödül olarak alırdı.

Bilinen sınırlar: (1) Özel blok yerçekimine uymaz, altı boşalınca düşmez —
dikkatli bir çocuk bundan anlayabilir. (2) Kürek hızlandırmaz: blok etiketi
(`tag:minecraft:is_shovel_item_destructible`) bu pakette hiç denenmedi, yanlış
bir bileşen bloğun hiç yüklenmemesine yol açabileceği için konmadı; tablette
doğrulanınca eklenebilir. (3) ~~Yanındaki bir patlama onu sadece siler~~ —
v1.51.0'da zincirleme eklendi.

**Sim/denetim:** 7 test (30), 1 sim mutasyonu (39: patlama blok kırmasın),
1 denetim mutasyonu (41: güç 2'ye insin). check_pack: güç 4, ipucu "TNT gibi"
ve "Blokları yıkar", boş loot.

## v1.49.0 — Ender Çakmağı, Altın Flint, Tükenmezlik Örsü

Üç çocuk isteği. Üçü de önce yanlışlıkla Java moduna yazılmıştı (2026-09-09);
çocuklar tablette bulamayınca buraya taşındı. Java tarafı artık bakım dışı.

**Ender Çakmağı → Ender Ateşi.** Bakılan bloğun üstüne mavi ateş. İçine giren
oyuncu ışınlanır. Çocukların "%90 / %50 / %1" tarifi yüzde olarak 141 ettiği
için **ağırlık** olarak uygulandı (`ENDER_FIRE`): her seçenek bir kez çekilir,
ilk tutan hedef kullanılır; sıra ~%64 başka bir ender ateşi, ~%35 Nether ruh
ateşi, ~%0,7 Nether turuncu ateşi. Hiçbiri tutmazsa oyuncu yerinde kalır ve
eylem çubuğunda görür.

| Sorun | Çözüm |
|---|---|
| Ateş konumları yeniden başlatmada kaybolur | `stnt:enderfires` dünya özelliği (portal kaydıyla aynı desen), tavan 128 |
| Nether'da oyuncu yokken chunk yüklü değil, `getBlock` `undefined` | Geçici `tickingarea` (tek ad, tek seferde bir tarama); chunk gelene kadar en çok 100 tick beklenir, sonra alan kaldırılır |
| 17×17×61 = 17 637 konumluk tarama tek tick'te tableti dondurur | Tick başına 1500 konum (Craft Baltası deseni); sim tavanı 3000 |
| Varışta hedef ateş yeniden tetikler | Varış kaydı: üzerinden çekilene kadar ışınlanmaz + 40 tick bekleme |
| Ateşin içinde duran oyuncu her turda tarama açar | Bekleme süresi aramadan **önce** yazılır |

Yalnız **oyuncular** ışınlanır; moblar değil. Ateş sönmez, su silmez
(`collision_box` yok ama replaceable değil), yumrukla kırılır.

**Altın Flint → Altın Ateş.** Tarif çocukların dediği gibi: sol altın külçe,
orta demir külçe, sağ ham altın (`["AIH"]`, ızgarada her satırda tutar). Bakılan
blok altın bloğuna döner, üstüne ateş konur. Dönüşüm çakmakta, ateş bloğunda
değil — "hangi bloğun üzerine yakıldıysa" bilgisi yalnız orada var. Bedrock,
bariyer, sıvı, kendi ateşlerimiz, portallar ve içerik taşıyan bloklar dönmez.
Ateş içindeki oyuncuyu 10 tick'te 1 hasar + 8 sn alevle yakar; ateş direnci
olan yanmaz. Moblar yanmaz (ipucu "oyuncu" der). Dayanıklılık 64 +
`enchantable(flintsteel)`: örste Tamir ve Kırılmazlık basılır.

**Tükenmezlik Örsü.** Bedrock'ta özel büyü yok ve vanilla örs genişletilemez;
"örste her eşyaya basılan büyü" bu yüzden kendi bloğumuz. Elinde eşyayla dokun →
eşyanın lore'una `✦ Tükenmez` yazılır (görünür, kalıcı, eşyayla taşınır). Döngü
(10 tick) işaretli yığını dolu ve aleti onarılmış tutar; giyilen zırh ve sol el
dahil. Tek adetli işaretli eşya (totem) tükenince aynı yuvaya geri konur;
envanterde başka yerdeyse **konmaz** (taşıma ≠ tükenme).

Bilinen sınır: tek adetli işaretli bir eşyayı sandığa koyar ya da yere atarsan
envanterde bir tane daha belirir — eşya zaten sınırsız olduğu için kabul edildi,
ama bir kopyalama yoludur. Yalnız değişen yuva geri yazılır; her turda her
yuvayı yazmak yay germeyi keserdi.

**Sim:** taklit `ItemStack`'e lore/dayanıklılık/`maxAmount`, `Entity.setOnFire`,
`Dimension.runCommand`, `equippable.setEquipment` eklendi. 39 yeni test
(26–29), 3 sim mutasyonu (36–38), 2 denetim mutasyonu (39–40).

## v1.48.0 — Sahte Elmas Aletler (Bedrock'a özel, Java'da yok)

Beş alet: **Sahte Elmas Kılıç, Kazma, Balta, Kürek, Çapa**. Envanterde gerçek
elmas takımı gibi görünür, elmas kadar vurur ve elmas hızında kazar — ta ki
ilk kullanıma kadar. Bir canlıya (mob ya da oyuncu) vurunca **ya da** bir blok
kırınca elindeki alet aynı türden **tahta** alete dönüşür.

**Kılık gerçekten kılık olmalı.** Üç yerde tam elmas taklidi yapılıyor, çünkü
üçünden biri açık verirse tuzak hiç kurulmuyor:

| Ne | Neden |
|---|---|
| `minecraft:digger`, hız 8 | Elmas kademesi. Yavaş kazan bir "elmas" kazmayı çocuk ilk blokta anlar. |
| `max_durability` 1561 | Elmasın dayanıklılığı; eşyaya bakan dolu bir çubuk görür. |
| Elle çizilen saydam ikon | Elmas mavisi + ahşap sap, vanilla aletlerin sol-alttan sağ-üste duruşu. Görselde hiçbir ipucu yok. |

**Kazma hızı iki etiket kümesinden geliyor.** Her alet önce kendi
`minecraft:is_<tür>_item_destructible` etiketini alıyor — bu, o alet türünün
kırması *gereken* tam blok kümesi — sonra üstüne malzeme etiketleri (`stone`,
`wood`, `sand`...) biniyor. İkinci küme tek başına bırakılsaydı, adı yanlış
yazılmış bir etiket sessizce "hız yok" demek olurdu: Molang `query.any_tag`
tanımadığı etikete hata vermez, `false` döner. İki küme birbirini yedekliyor.
Kılıç da dahil beş aletin hepsinde `digger` var; vanilla kılıç da ağ ve bambu
kırar.

**Değiştirme bir tick ertelenir.** `entityHitEntity` ve `playerBreakBlock`
after-event; oyun vuruş/kırma sonrası eldeki eşyaya dayanıklılık hasarını
yazıyor, aynı tick'te slotu değiştirirsek o yazma bizim koyduğumuz tahta aleti
ezebiliyor. Ertelemenin bedeli oyuncunun arada slot değiştirmiş olabilmesi —
o yüzden ikinci tick'te slot yeniden okunur, hâlâ sahte bir alet değilse
dokunulmaz.

**Tooltip'ler tek şablondan üretiliyor.** Beş aletin de tetikleyicisi aynı;
elle yazılsalar biri "ilk blokta", öteki "ilk vuruşta" der ve tooltip koda
yalan söylemeye başlardı.

## v1.47.0 — Warden kılığında kollar hâlâ bacaklara yapışıyordu

v1.40.0'da düzeltilen **Mutant Warden**'dı: kendi modelimiz, düzeltme
geometrideki `rotation` alanına yazıldı. Menüde bir de **Warden** var ve o
vanilla `geometry.warden`'ı kullanıyor — oraya hiç dokunulmamıştı.

Ölçüldü: vanilla warden'ın kollarında hiçbir `rotation` yok, kollar uzun
(y 6..34) ve bacakların (y 0..13) x aralığına **tam değiyor** — sağ kol
x −17..−9, sağ bacak x −9..−3, örtüşme 0. Oyunda mob'un kolları sürekli
salındığı için bu göze çarpmıyor; oyuncu kılığı ise statik bind pozunda durur
(`animation_speed` hareketsizken 0) ve kollar bacaklara yapışık kalır.

Vanilla modeli değiştiremeyiz. Bunun yerine morph'lara **`pose`** alanı
eklendi: oyuncuya `st:morph` ile kapılı, tek kareli bir animasyon bağlanıyor.
Bedrock animasyon dönüşleri bind pozunun **üstüne eklendiği** için bu, vanilla
modele dokunmadan duruşu düzeltir. Açı, Mutant Warden'daki ile aynı 15°.

### Bütün vanilla kılıklar tarandı

Aynı hata başka nerede var diye 80 vanilla modelin geometrisi indirilip
ölçüldü. Kolu bacağa değen ya da binen altı model çıktı: frog, enderman,
warden, pillager, piglin, evoker. Bunlardan yalnızca warden düzeltildi —
diğerlerinde kol kısa ve gövdeye yapışık durmak vanilla görünümün kendisi
(Steve'in kolları da öyle). Warden'ı ayıran şey kolların **yere kadar uzun**
olması.

7174 statik denetim, 38 statik mutasyon.

## v1.46.0 — Geçici su ve buz, oyundan çıkınca da temizleniyor

Su TNT'nin bıraktığı su 10 saniye, Buz TNT'ninki 30 saniye sonra geri
alınıyordu. Geri alma bir `system.runTimeout` idi — yani **yalnızca
bellekte**. Çocuk o pencere içinde oyundan çıkarsa su sonsuza kadar
kalıyordu. Tablette oyundan çıkmak sıradan bir şey, o yüzden bu sık
yaşanacak bir durum.

Artık her yerleştirme için küçük bir kayıt dünyaya yazılıyor: merkez,
yarıçap, blok türü ve bitiş anı. Aynı seansta `runTimeout` işi vaktinde
yapıyor; dünya yeniden yüklenmişse süresi dolmuş kayıtları 5 saniyede bir
çalışan bir süpürge topluyor. Çevre yüklü değilse kayıt bırakılıyor ve çocuk
oraya döndüğünde temizleniyor.

Süre **dünya saatiyle** tutuluyor (`world.getAbsoluteTime`, mayınlardaki ile
aynı gerekçe): `system.currentTick` yeniden yüklemede sıfırlanır, dünya saati
sıfırlanmaz.

Sahte dünyaya `sertReload` eklendi — gerçek bir yeniden yükleme bekleyen
`runTimeout`'ları kaybeder, eski `reload()` bunu taklit etmiyordu ve bu soru
hiç sınanamıyordu. 129 çalışan test, 36 statik ve 35 sim mutasyonu.

## v1.45.0 — Sessizce ölen döngüler ve bedavaya geçen testler

İki tarama: biri kodun kendisine, biri **test takımının kendisine**.

### Test takımı 24 TNT'yi bedavaya geçiriyormuş

Karşıt denetim, per-TNT davranış testinin üç ayrı sızıntısı olduğunu buldu ve
beş mutasyonla kanıtladı: **24 TNT tamamen içi boş bırakıldı, bütün katmanlar
yeşil kaldı.**

| Sızıntı | Kimi kaçırıyordu |
|---|---|
| "Blok değişti" ölçümü TNT'nin kendi bloğunu sayıyordu — ölçüm blok konmadan alındığı için fark hep 1 çıkıyordu | 7 transform + 6 place TNT'si tek blok bile değiştirmeden geçiyordu |
| Bütün TNT'ler aynı merkezde patlıyordu; `reset()` çalışan işleri iptal etmiyor, önceki TNT'nin işi sonrakinin sayacını dolduruyordu | Bedrock, Cam, Kıyamet, Odun, Komut TNT hiçbir blok kırmadan geçiyordu |
| Sahte `createExplosion` her patlamada hasar veriyor; "etki" ve "hasar" bu hasarla doluyordu | Nükleer, Redstone, Pırt, Uyku TNT hiç efekt uygulamadan; Zeynep Redstone ve Elmas Zırh TNT kimseyi öldürmeden geçiyordu |

Artık: TNT'nin kendi konumu dışındaki gerçek değişiklik, kendi menzili içinde
sayılıyor; her TNT kendi merkezinde patlıyor; sahte `applyDamage` vuruşun
sebebini kaydediyor ve ölçüm patlama dışı vuruş arıyor.

### Sessizce ölen döngüler

Bedrock'ta `runInterval` geri çağırmasından kaçan bir istisna o döngüyü
durdurabiliyor — çocuk ne hata görür ne bir ipucu.

- **Mega Ağaç kalıcı kilitleniyordu.** Ağaç büyürken çıkan çocuğun kimliği
  `treeBusy`'de kalıyordu. Bedrock kimliği relog'da aynı kaldığı için eşya bir
  daha çalışmıyordu. Kimlik artık önceden yakalanıyor.
- **Craft Axe düz seçimde tableti takıyordu.** Bütçe yalnızca `while`
  başlığında bakılıyordu; 1×100×200 bir duvarda tek x-dilimi bütün seçim
  demek, yani tek tick'te 20 000 `getBlock`. Mevcut test 20×20×20 bir küp
  kullandığı için (bir dilim 400 konum, bütçe 700) bunu hiç görmüyordu.
- **Renkli portallar** oyuncu başına gövdeyi korumasız çalıştırıyordu; kardeş
  dönguler (tuzak blokları, boyut kamerası) hepsi koruyor.
- **Bütün sihirli eşyaların hatası tek bir boş `catch`'te yutuluyordu** —
  "çocuk eşyayı yanlış tutuyor" ile "eşya bozuk" ayırt edilemiyordu. Artık
  `console.warn` ve ekranda bir satır var.
- **`mines` ve `owners` hiçbir tavana bağlı değildi** ve kayıt yazımı
  başarısız olursa sessizce yutuluyordu: dünya yeniden yüklenince bütün
  sahiplik ve mayınlar izsiz kaybolabilirdi.
- Eşya ve blok kırma dinleyicileri artık boş olaya karşı korumalı.

### Doğru çıkmayan bir bulgu

Tarama, Ejderha Nefesi'nin sahibi oyundan çıkınca **altı kullanımdan sonra
kalıcı kilitlendiğini** bildirdi. Ölçüldü: doğru değil. Bitiş koşulu
`t >= total`, eşitlik değil — atışın olduğu tick'te gövde yarıda kesilse bile
bir sonraki atış-dışı tick bitişi çalıştırıyor ve sayaç düzeliyor. Yakalanan
oyuncu kimliği yine de düzeltildi (bulut atış başına 12 istisna atıyordu) ama
test, ölçülen şeyi sınıyor: döngü gövdesi istisna atmamalı.

Toplam: **127 çalışan test**, 36 statik ve **33 sim mutasyonu**.

## v1.44.0 — Yetmiş TNT'nin ipucu ile kodu tek tek karşılaştırıldı

Son tarama bütün TNT'lerin ipucunu kodunun yaptığı işle yan yana koydu ve
dokuz yerde ayrıldıklarını buldu. Hepsi aynı sınıftan: **ipucu bir şey söz
veriyor, kod başka bir şey yapıyor.** İpucu bu paketin sözleşmesi — çocuk ne
olacağını oradan okuyor.

### Söz verilip yapılmayanlar

| TNT | İpucu ne diyordu | Kod ne yapıyordu | Ne yapıldı |
|---|---|---|---|
| Su TNT | "Ateşleri söndürür" | `onlyAir` yüzünden ateş bloğuna hiç dokunmuyordu | `douses` bayrağı: ateş bloğu da suya çevriliyor |
| Gülen Yüz TNT | "Çıngırak sesiyle" | hiçbir ses çalmıyordu | `note.bell` çalınıyor |
| Çizgi TNT | "Her yeri el yazısı defterine çevirir" | tek bir blok bile değişmiyordu | ipucu yaptığı işi anlatıyor: kağıt/mürekkep/tüy saçar |
| Gizli TNT | "tüm canlıları öldürür" | patlatanı ayırıyordu | "patlatan hariç" yazıldı |
| Kalp TNT | TR "herkese", EN "players" | yalnızca oyunculara | TR de "oyunculara" |
| Buz TNT | "kar yağar" | Bedrock'ta Snow hava tipi yok, yağmur veriyordu | "yağış başlar (soğuk biyomda kar)" |

### Söylenmeyen zararlar

| TNT | Ne oluyordu | Ne yapıldı |
|---|---|---|
| Şimşek Yağmuru TNT | **20 dakika** gerçek fırtına — haritanın öbür ucundaki kardeşin de başına yıldırım iniyordu | süre 1 dakika, ipucunda yazıyor |
| Yağmur / Bulut TNT | aynı şekilde 20 dakika yağmur, süresi hiç yazmıyordu | 1 dakika, ipucunda yazıyor |
| Şimşek TNT | 20 yıldırım; yıldırımın yaktığı ipucunda yoktu | "Yıldırım yakar ve öldürebilir" |
| Güneş Kristal TNT | 15 End kristali; kristale vurulunca büyük patlar, uyarı yoktu | "DİKKAT: kristale vurursan büyük patlar!" |

### Bulgular tek TNT'ye değil, kurala çevrildi

Dokuz düzeltmenin dokuzu da tek satırlık bir yamayla kapatılabilirdi. Bunun
yerine her biri `check_pack.py` içinde **bütün TNT'lere bakan bir kural** oldu,
çünkü asıl mesele bu TNT'ler değil, aynı tuzağa düşecek bir sonraki TNT:

- "Söndürür" diyen her TNT ateş bloğunu gerçekten değiştirmeli.
- Dünya havasını değiştiren her TNT 2 dakikayı aşamaz ve süresini ipucunda
  yazmalı — hava olayı haritanın tamamını etkiliyor.
- Yıldırım çağıran her TNT yakma ve ölüm riskini iki dilde de yazmalı.
- End kristali yaratan her TNT kristalin patladığını yazmalı.
- Anında öldüren TNT'de "patlatan hariç" iddiası `exceptIgniter` ile aynı olmalı.
- "Çevirir / boyar / kaplar" diyen ipucu blok yazan bir etkiye bağlı olmalı.
- Ayrı bir ses vaat eden ipucun `sound` alanı olmalı.
- Hiçbir ipucu "kar yağar" diyemez — Bedrock'ta öyle bir hava tipi yok.
- Yalnızca oyunculara etki eden TNT "herkese" diyemez.

Toplam: 7069 → **7165 statik denetim**, 120 → **124 çalışan test**,
33 → **36 statik mutasyon**, 22 → **25 sim mutasyonu**.

Ayrıca `mutation_test.sh` yarıda kesilirse artık `build.py`'yi mutasyonlu
bırakmıyor — çıkışta kaynağı geri alıp paketi yeniden üretiyor.

## v1.43.0 — Hata taraması: ipucu sözleşmesi, sıkışma, tablet yükü

Dört ayrı taramanın bulguları. Hepsi kod okunarak doğrulandı, hiçbiri tablette
görülmedi — çoğunun ortak yanı şu: **kod çalışıyor, hata vermiyor, ama söz
verilen şey olmuyor.**

### İpucu ne diyorsa kod onu yapsın

| Ne | Neydi | Ne oldu |
|---|---|---|
| **Güneş TNT** | Zaman değiştirme koşulu Ay TNT'den kopyalanmıştı: `tod < 12300` yani **zaten gündüzse**. Güneş TNT'yi gece patlatınca hiçbir şey olmuyordu — tam da kullanılacağı anda. | Koşul yön değiştiriyorsa çalışır: Ay gündüzü geceye, Güneş geceyi gündüze. |
| **Mağara TNT** | "Mağara oyar" diyordu; patlaması `breaksBlocks: false` idi, tek bir blok bile kırılmıyordu. | Patlaması artık kırıyor (`digs`). Diğer `spawn` TNT'leri kırmıyor — çocuğun evini yıkmasın. |
| **Altın TNT** | "Merkez + 5 küçük dalga" diyordu; tek patlama vardı. | Merkezin çevresine gecikmeli beş küçük patlama. |
| **Şeker TNT** | "+ hız ve zıplama" diyordu; hiç efekt vermiyordu. | Yarıçaptaki oyunculara 30 sn hız + zıplama. |
| **Küp TNT** | Adı Küp, kazısı küreydi (`bx²+by²+bz²>r²`). | Gerçekten küp (`cube`). |
| **Uyku TNT** | İpucu dört efekt sayıyordu, kod beş uyguluyordu — kazma yorgunluğu yazılmamıştı. | İpucuda yazıyor. |
| **Lazer Kılıcı** | İpucu yalnızca "blok keser" diyordu; ışının içindeki canlıya 30 hasar (15 kalp) veriyordu. | İpucuda yazıyor. |
| **Enerji Kristali** | "Baktığın bedrock'u kırar" diyordu; baktığın **her** bloğu siliyordu. `setType` normal kırma yolunu atladığı için sandığa tıklayınca içindekiler de yok oluyordu. | Yalnızca bedrock; başka bloğa bakınca söylüyor. |
| **Kalp Baltası** | "Mob'u tek vuruşta öldürür, **oyunculara ağır hasar**" diyordu; oyuncuya taban 20 + betikten 25 = 45 hasar biniyordu, yani 20 canlı kardeş de tek vuruşta ölüyordu. | Taban 7, betikten ek hasar yok. Mob hâlâ tek vuruşta ölüyor. |
| **Ender Send Yumurtası** | "Işınlanır" diyordu; çağrılan boss'ta ışınlanma davranışı hiç yok. | İpucudan çıkarıldı. |
| **Yıldırım Büyüsü** | Türkçe ipucu "yakar ve öldürür" diyor, İngilizce demiyordu. | İkisi de diyor. |

### Sıkışma ve kaybolan durum

- **Blok kılığı dünya yeniden yüklenince ölüyordu.** Hangi kılıkta olduğun
  `st:morph`'ta kalıcı ama ayrıca bellekte bir `Map` tutuluyordu. Dünya kapanıp
  açılınca o Map boşalıyor, çocuk blok görünüyor ama ne yerleşebiliyor ne
  gökyüzüne bakıp insana dönebiliyordu — iki çıkış yolunun ikisi de sessizce
  hiçbir şey yapmıyordu. Map kaldırıldı; durum artık `st:morph`'tan
  **türetiliyor**. Tek doğru kaynak kuralı: aynı bilgi iki yerde durmasın.
- **Alçak tavanın altında büyümek reddediliyor.** Küçülüp bir bloklık boşluğa
  giren çocuk orada büyüyünce blokların içinde kalıyordu. Küçülmede kontrol yok
  — küçük kutu her zaman sığar.

### Tablet yükü

- **Craft Axe doldurması tick'e bölündü.** Paketteki tek bölünmemiş toplu blok
  işiydi; tavan yalnızca **konan** bloğu sayıyordu, **bakılan** konumu değil, o
  yüzden masif taşın içini doldurmaya çalışan çocuk hiçbir blok koymadan 20 000
  konum tarıyordu.
- **Kamera ötelemesi kademe başına tabloya çevrildi.** Yazdığım formül
  (`0.25 × ölçek + 0.10`) dört kademenin üçünde çarpışma kutusunun dışına
  taşıyordu, yani düzelttiğimi sandığım siyahlık üç kademede duruyordu. Hesapla
  görüldü, tabletle değil.

### Bakılıp temiz çıkanlar

İki kardeşin birbirine karışması (bütün bekleme süreleri oyuncu kimliğine
bağlı), boyut anahtarlı kayıtlarda boyut kimliği, TNT fitilinin yarış durumu,
`getEntities` çağrılarının yarıçapı, kalıcı listelerin (portal, izlenen TNT)
üst sınırı — hepsi doğrulandı, sorun yok. Sahip/mayın kayıtlarının üst sınırı
yok; iki oyunculu bir dünyada aylarca sorun çıkarmaz, açık bırakıldı.

## v1.42.0 — POV kamerası geri geldi, bu sefer doğru sürülüyor

**v1.41.0'daki teşhis yanlıştı.** "Küçülünce ilerleyemiyorum, geri gidemiyorum,
eğilemiyorum" şikâyetini `minecraft:free` kameranın oyuncuyu kilitlemesine
bağlamıştım ve kamerayı tamamen kaldırmıştım. Belge bunun tersini söylüyor:
hareketi kilitleyen şey `/inputpermission`, serbest kamera değil ([Free Camera
Preset Tutorial](https://learn.microsoft.com/en-us/minecraft/creator/documents/camerasystem/camerapresetfree)).
Yani oyuncu hareket edebiliyordu; sorun kameranın **yanlış sürülmesiydi** ve
kamerayı kaldırınca çocukların sevdiği "küçükken dünya kocaman" etkisi de gitti.

Kamera geri geldi. v1.40.0'daki hali üç şeyi birden yanlış yapıyordu:

| Belirti | Sebep | Düzeltme |
|---|---|---|
| Eğilince görüntü inmiyor | Konum `p.location` + **sabit** 1.62 × ölçek idi | `getHeadLocation()` — gerçek göz konumu, çömelme dahil |
| Kamera arkadan gelip yetişiyor | Her tick tek bir konuma **atlıyordu**; oyun 60 kare çizerken kamera 20 kez zıplıyor | Her set bir tick boyunca lineer `easeOptions` ile sürülüyor |
| Görüntüde siyahlık | Kamera oyuncunun **kendi kafasının içinde**; serbest kamerada kendi modelin de çizilir | Bakışın yatay bileşeninde kafanın dışına ötelendi (`camForward`) |

**Kalan sınır:** betik saniyede 20 kez çalışır, kamera en iyi ihtimalle bir tick
geride kalır. Easing bunu *akıcı* yapar, sıfırlamaz. Gerçekten oyuncuya bağlı
bir kamera için deneysel "Creator Cameras" üçüncü-şahıs ön-ayarları gerekir,
onlar da dünyada bayrak açmayı zorunlu kılar.

**Neden başka yolu yok.** Bedrock'ta ilk-şahıs göz yüksekliği sabittir;
`minecraft:scale` belgede "visual size multiplier" olarak tanımlı ve
[Geyser #5554](https://github.com/GeyserMC/Geyser/issues/5554) ölçeklenen
oyuncunun ilk-şahıs bakışının değişmediğini bildiriyor. Özel kamera ön-ayarları
da işe yaramıyor: *"A custom Camera Preset can inherit from other custom Camera
Presets, or from the `minecraft:free` preset. For now, the other built-in camera
perspectives can't be specified here."*

### Tek bloklık boşluğa girme

Kademe 1'in çarpışma yüksekliği tam **1.00** idi — bir bloklık boşluk için
sınırda kalıyor ve çocuk "küçüldüm ama giremiyorum" diyordu. **0.95** oldu, pay
bırakıyor. Görsel ölçek de hizalandı (0.95/1.8 → 0.53).

### Normal creeper'ın patlaması

Dev Creeper çömelince blok kırıyor, normal creeper ise yalnızca ses çıkarıyordu:
patlama oyuncunun ayağı dibinde oluşuyor, canı geri konuyor, `breaksBlocks`
false olduğu için ortada **hiçbir iz kalmıyordu**. Gerçek creeper da blok kırar;
artık bu da kırıyor (yarıçap 3, Dev Creeper 6 ile daha sert kalıyor). İpucu
kendiliğinden "(blok kırar!)" yazıyor.

### Bu sınıfı bir daha kaçırmamak için

En sinsi hata türü buydu: **kod çalışır, hata vermez, çocuk hiçbir şey görmez.**
Hiçbir kimlik/dosya denetimi bunu yakalayamaz. İki yeni tarama eklendi:

- `check_player_control()` — POV kamerası `getHeadLocation()` kullanmak,
  `easeOptions` ile sürülmek ve öne ötelenmek **zorunda**; `inputpermission`
  yasak; kademe 1 yüksekliği 1.0'ın altında olmak zorunda; `explode` yeteneği
  olan her dönüşüm blok kırmak zorunda.
- Sim'de **her eşya ve her dönüşüm yeteneği** için "görünür bir şey yaptı mı"
  taraması: parçacık, ses, patlama, düşen eşya, komut, eylem çubuğu yazısı,
  hasar, savurma, ışınlanma ya da blok değişikliğinden en az biri olmalı.
  Sağ tıkla değil başka yolla iş gören eşyalar (`bleed`, `heavy`, `worn_wool`,
  `held_fireproof`) açıkça listelenmiş durumda — sessizce muaf olan yok.

Bir denetim bir kez kendi **yorum satırına** takıldı: blokta "getHeadLocation()
ile" yazıyor, kod onu kullanmasa da kelime dosyada duruyordu ve denetim boş
geçiyordu. Denetimler artık koda bakmadan önce `//` yorumlarını atıyor.

## v1.41.0 — Oyunu kilitleyen hatalar, blok kılığının üst yüzü, ikonlar

Üç ayrı iş. Hepsi tablette görülen bir şikâyetten çıktı.

### 1. Küçültme/Büyütme oyuncuyu kilitliyordu

Boyut normalden farklıyken script her tick `player.camera.setCamera(
"minecraft:free", …)` sürüyordu ve çocuk "ilerleyemiyorum, geri gidemiyorum,
eğilemiyorum" diyordu. O sürümde kamerayı tamamen kaldırdım.

> **Bu teşhis yanlıştı — v1.42.0'da düzeltildi.** Serbest kamera hareketi
> kilitlemez; kilitleyen `/inputpermission`. Oyuncu hareket edebiliyordu,
> kamera yanlış sürüldüğü için görüntü takip etmiyordu. Kamerayı kaldırmak
> belirtiyi geçirdi ama çocukların sevdiği "küçükken dünya kocaman" etkisini
> de götürdü. Ayrıntı v1.42.0 bölümünde.

Aynı aileden iki hata daha bulundu ve düzeltildi:

| Ne | Neydi | Ne oldu |
|---|---|---|
| Buz TNT | Dünyadaki **her** oyuncuyu 30 sn slowness amp 6 ile felç ediyordu (amp ≥ 6 = hız sıfır). 300 blok ötedeki kardeş sebepsiz kilitleniyordu. | Yarıçapla (14 blok) sınırlandı; ipucu da öyle diyor. Java sürümünden bilerek ayrılan tek yer. |
| Ölüm | `st:size` / `st:morph` oyuncunun üzerinde kalıcı; minicik ya da blok kılığında ölen çocuk aynı halde uyanıyordu ve geri dönüş yolunu (Kalp TNT / asa) her zaman bulamıyor. | Yeniden doğuşta boyut ve kılık normale döner. Dünyaya ilk girişte dokunulmaz. |
| Among Us Rapor | İpucu "Tek kullanımlık" diyor ama eşya harcanmıyordu; 3 sn'de bir sınırsız öldürme. | Kullanınca envanterden düşüyor. |

`check_pack.py` → `check_player_control()` bunları kilitliyor: `setCamera`
yasak, slowness amp ≥ 6 en fazla iki yerde, Buz TNT'nin yarıçapı zorunlu.

### 2. Blok kılığının üst yüzü yan yüzün aynısıydı

Kılık tek bir 16×16×16 küptü ve bir çizim geçişi **tek** doku örnekler; o
yüzden çim bloğunun üstü de yandan görünüşüyle çiziliyordu. Üst ve alt yüz
artık ayrı geçişte, kübün 0,1 birim dışına konan düz levha olarak çiziliyor
(z-fighting olmasın diye). Ayrı dokusu olan 16 blok `BLOCK_FACES` tablosunda:
çim üstü `grass_carried`, altı `dirt`; kütük `log_oak_top`; TNT `tnt_top` /
`tnt_bottom`; tezgâh `crafting_table_top` / `planks_oak` … Bal bloğunun yan
dokusu da yanlıştı (`honey_top` yazıyordu), `honey_side` oldu.

### 3. İkonlar

`bedrock/tools/icon_sheet.py` eklendi: bütün ikonları tek bir PNG'de dama
tahtası zemin üzerinde gösterir, böylece "arkaplanı boyalı mı" bir bakışta
görünür. Bakarak bulunanlar:

- **Arkaplanlar kaldırıldı.** Elle çizilen ikonlar opak RGB yazılıyordu;
  envanterde eşyanın arkasında renkli bir kare duruyordu. Artık RGBA ve
  arkaplan saydam. **Ses Saldırısı ve Ejderha Nefesi hariç** — ikisi de bir
  dalga/ışık etkisi çizer ve saydam zeminde havada asılı duruyordu.
- **Dönüşüm Asası'nın ikonu yoktu** (düz mor kare), **TNT Frizbi** TNT
  bloğunun yan yüzünü gösteriyordu, **Among Us Rapor** ve **Şimşek Büyüsü**
  boyalı arkaplanla geliyordu — dördü de yeniden çizildi.
- **Kalp Baltası** lolipop gibi okunuyordu (gümüş ağız eklendi), **Gökkuşağı
  Çizme** üst üste renkli çubuklardı (çizme silueti oldu), **Takım Asası**
  tek piksel kalınlığındaydı, **Dondurucu**'nun beyaz kar tanesi açık renkli
  envanter kutusunda kayboluyordu (buz mavisi oldu).
- İki ikonda gövdenin dışında kalan yüzen piksel vardı (sağlık iksirinin
  parlaması, warden yumurtasının beneği) — içeri alındı.

`check_icons()` ikonun boş olmadığını ve kenar piksellerinin saydam olduğunu
denetliyor (boyalı arkaplan kenarın %100'ünü doldurur; gerçek ikonların en
yükseği %25).

## v1.40.0 — Mutant Warden'ın duruşu düzeltildi

Üçüncü taraf modelin özgün bind pozunda iki ön kol gövdenin orta çizgisinde,
bel altında birleşiyordu. Ekranda edepsiz duruyordu. Omuzlara **15° dışa** açı
verildi; ön kollar artık bacakların dışında duruyor.

Modelin bir animasyonu yok denecek kadar az iş yapıyor: duruyorken kol
salınımı `variable.animation_speed` ile çarpılıyor ve o değer hareketsizken 0,
üstelik 11 animasyonun hepsi kolları `[0,0,0]`'dan başlatıyor. Yani **duruş
pozu = bind pozu**; düzeltmenin doğru yeri geometrideki `right_arm` /
`left_arm` kemiklerinin `rotation` alanı. Bedrock animasyonları bind pozuna
**eklendiği** için animasyonlar bozulmuyor.

### Bunu görebilmek için: `bedrock/tools/pose_render.py`

Bir modelin "nasıl durduğu" hiçbir kimlik/dosya denetiminde görünmez; ancak
görülerek anlaşılır ve tablete gidip gelmek pahalı. Yeni betik bir
`.geo.json`'ı ön / yan / üst görünüm olarak PNG'ye çiziyor, her kemiği ayrı
renkte. `--rot right_arm=0,0,15` ile deneme açısı verilip sonuç anında
görülebiliyor.

**Dönüş konvansiyonu tahmin değil, ölçüldü.** İlk yazdığım matris yanlıştı ve
render sessizce yanlış bir şey çiziyordu — uzuvlar gövdeden kopuk havada
duruyordu, dolayısıyla ondan çıkardığım poz ölçümleri de geçersizdi. Doğrusu
şöyle bulundu: bir modelde her kutu ya kendi kemiğindeki başka bir kutuya ya
da gövdeye **değmek** zorundadır. 6 sıra × 8 işaret = 48 kombinasyon denendi;
yalnızca X ve Z'si ters çevrilmiş olanlar "toplam kopukluk 0.0" veriyor, düz
`Rz·Ry·Rx` ise 34.8 birim kopukluk. `pose_render.py` bu ölçümü kendi
docstring'inde taşıyor.

### Denetim

`check_pack.py` → `check_poses()`: kol kemiklerinin kutuları yeniden
hesaplanıp "bacak arası kutusu"na (x −6..6, y −4..20, z −16..6) giren var mı
diye bakılıyor. Değmek değil, **girmek** aranıyor — eşik her eksende 2 birim,
çünkü omuz kutusu köşeyi yarım birim sıyırıyor ve bu bir duruş hatası değil.
22. mutasyon açıyı geri alıp denetimin gerçekten yakaladığını doğruluyor.

## v1.39.0 — Sınırsız can, kırılmaz Kalp Baltası

**Can Artırıcı artık süresiz.** Eskiden 1000 can veriyor ve 30 dakika sonra
bitiyordu; çocuk oyunun ortasında normale dönüyordu. Şimdi:

- Can **1044** oluyor. Bu bir tercih değil, Bedrock'un tavanı: `health_boost`
  efektinin `amplifier` alanı en fazla 255, her kademe 4 can ekliyor, taban can
  20 → `20 + 4 × 256 = 1044`. 255'in üstüne çıkan bir değer verildiğinde efekt
  **hiç** uygulanmaz, yani "daha büyük sayı yaz" sessiz bir hataya dönerdi.
  `check_pack.py` bu tavanı denetliyor.
- **Süre yok.** Bedrock'ta sonsuz süreli efekt yoktur, en fazla uzun süreli
  vardır. Onun yerine oyuncuya kalıcı bir işaret (`stnt:hpforever` dinamik
  özelliği) konuyor; 2 saniyede bir çalışan bir döngü işareti görüp efekti 60
  saniyelik olarak tazeliyor ve canı tepeye çekiyor. Tazeleme aralığının
  süreden çok kısa olması bilerek: çocuk tam tazeleme anında oyundan çıkıp
  girse bile efekt üstünde kalıyor.
- İşaret kalıcı olduğu için **çıkıp girince de duruyor**.
- Vazgeçmek için **Temizleyici TNT** (ve Kalp TNT) işareti de siliyor. Silmese
  döngü bir sonraki turda efekti geri koyardı ve "tüm efektleri temizler" sözü
  yalan olurdu.

**Kalp Baltası artık eskimiyor** — hayatta kalma modunda bile. Bedrock'ta
"sonsuz dayanıklılık" diye bir değer yok; doğru yol `minecraft:durability`
bileşenini hiç koymamak. Bileşeni olmayan eşya hasar almaz.

## v1.38.0 — Blok Kılığı (saklambaç)

Elinde **Blok Kılığı** varken bir blok kır — o bloğa dönüşürsün. Üç hareket,
üçü de birbirinden ayrı:

| Hareket | Ne olur |
|---|---|
| Blok **kır** (eşya elde) | O bloğun kılığına girersin |
| Blokken bir yere **basılı tut** | Oraya blok gibi yerleşirsin (ızgaraya hizalı) |
| **Gökyüzüne** bakıp basılı tut | İnsana dönersin |

**48 blok kılığı**, 74 blok kimliği: taş, toprak, çim, kum, çakıl, tahta,
kütük, yaprak, cam, tuğla, obsidyen, altı maden bloğu, netherrack, buz, kar,
balkabağı, kabak feneri, karpuz, kitaplık, tezgah, fırın, TNT, saman, sünger,
kil, kuvars, sakız, bal, mercan, sculk, kaya katmanı, beş yün rengi — artı
paketin kendi dört TNT'si. Aynı kılığa birden fazla blok bağlı: meşe kütüğü de
koyu meşe kütüğü de aynı kılığa sokar.

**Neden mob dönüşümüyle aynı makine.** Kılık, `st:morph` özelliğine bağlı bir
render controller — mob morph'larıyla birebir aynı yol. Tek farkı geometry
(16×16×16 küp, her yüzü aynı 16×16 dokuyu örnekler) ve dokunun bir mob değil
**blok** dokusu olması. Vanilla blok dokuları da tıpkı mob dokuları gibi
**adıyla** referans alınır, pakete konmaz. Bunun getirisi: dönüşüm menüsüne
"Bloklar" sekmesi kendiliğinden geldi, isim gizleme ve ölçek zinciri de
kendiliğinden çalışıyor.

**Çıkış yolu bilerek "boşluğa bak".** Çömelme seçilmedi: çömelme morph
yeteneklerini tetikliyor. Kapalı bir odada bile tavana bakıp çıkılabilsin diye
"bakılan blok yok" koşulu seçildi. Mutasyon testi bu çıkış yolunun kapanmasını
ayrıca yakalıyor — çocuğun blok kılığında mahsur kalması, oyunu en çok bozacak
şey olurdu.

`vanilla_ids.json` artık **1227 blok dokusunu** da taşıyor; denetim her kılığın
dokusunu ve her blok kimliğini doğruluyor (5410 kontrol). Sim tarafında sekiz
yeni senaryo: eşya elde değilken kırmak dönüştürmemeli, farklı blok farklı
kılığa sokmalı, kılığı olmayan blok söylenmeli, yerleşme ızgaraya hizalanmalı,
gökyüzü çıkışı çalışmalı, mob kılığındayken yerleşme çalışmamalı.

## v1.37.0 — git-gel önleme turu

Tablete gidip gelmeyi gerektirecek her şeyi yerelde aramaya çalıştım. İki
gerçek hata, bir isim karışıklığı ve dokuz yeni denetim çıktı.

**Temizleyici TNT ipucunun ikinci yarısını yapmıyordu.** İpucu "Tüm efektleri
**ve boyut değişikliklerini** temizler" diyor; kod yalnızca efektleri
siliyordu. Küçültülmüş çocuk temizleyiciyi patlatıp küçük kalıyor ve eşyayı
bozuk sanıyordu. Kalp TNT bunu zaten yapıyordu — aynı satır eklendi.

**Envanterde iki "Pembe Lego Tuğla" vardı** (aynısı yeşilde de). Biri
konulabilen blok, diğeri hiçbir şey yapmayan ganimet. Çocuk ganimeti koymaya
çalışıp eşyayı bozuk sanıyor. Ganimet tarafı "Lego Parçası" oldu ve ipucu
farkı yazıyor.

**Bilerek aynı görünenler doğrulandı, değiştirilmedi.** Gizli TNT ile Cam TNT
her yüzden aynı — ipucu "Cam kılığında" diyor, kılık değiştirme bir özellik.
Doğru/Yanlış Altın Plaka aynı sebeple aynı. İkisi de denetimde adı geçen bir
istisna listesinde; listede olmayan bir tekrar artık hata.

**Yetmiş TNT'nin hepsi çalıştırıldı** — daha önce dördü denenmişti. Her TNT
türüne göre beklenen işi yapıyor mu diye bakılıyor: blok işleyen blok
değiştirmeli, saçan eşya bırakmalı, etki veren yakındaki cana etki işlemeli.
"Patladı ama hiçbir şey olmadı" sınıfı artık yakalanıyor. (Virüs TNT bilerek
hiçbir şey yapmaz; ipucu da öyle diyor, istisnası yazılı.)

**Yeni denetimler** (4359 kontrol, 20 + 7 mutasyon): envanter ikonlarının
benzersizliği, blok yan yüzlerinin çakışmaması, bütün PNG'lerin geçerliliği,
dil dosyalarında tekrar eden anahtar ve iki dil paritesi, aynı görünen ad,
manifest çapraz referansları (BP bağımlılığı RP'nin uuid'i mi, sürümler aynı
mı, uuid'ler benzersiz mi), tarif kimlikleri ve **yaratıcı menü grubu** —
grubu olmayan bir eşya menüde hiçbir yerde görünmez, çocuk "eklenmemiş" sanır.

## v1.36.0 — İsim Değiştirme, Can Artırıcı 1000

**Can Artırıcı artık 1000 can veriyor** (300'dü). Efekt amplifier'ı 244 —
Bedrock'un 255 tavanının altında. Denetime kural eklendi: tavanı aşan bir can
hedefi sessizce hiç uygulanmaz, yani eşya boşa tıklanırdı.

*Not: 1000 can 500 kalp demek. Bedrock'un can çubuğunun bu kadar kalbi nasıl
çizdiği tablette görülmeli — ekranı kaplarsa sayıyı düşürmek gerekebilir.*

**İsim Değiştirme.** Basılı tut, çıkan kutuya yeni ismini yaz, sekiz renkten
birini seç. Diğer oyuncular tepende o ismi görür. Kutuyu boş bırakıp
onaylarsan gerçek ismine dönersin. En fazla 20 harf; satır sonu ve fazla
boşluk temizleniyor.

Takma ad oyuncunun kendi kalıcı özelliğinde tutuluyor ve dönüşüm döngüsü her
turda oradan okuyor. Aksi hâlde döngü beş tick sonra gerçek ismi geri yazar ve
takma ad bir anda kaybolurdu — aynı döngü dönüşünce ismi gizleyen döngü.
Dönüşmüşken isim zaten gizli; insana dönünce yeni isim görünür.

*Sınır: `nameTag` yalnızca kafanın üstündeki yazıdır. Sohbetteki ad ve oyuncu
listesi değişmez — onları betik değiştiremez.*

Denetim 3223 kontrol, 15 mutasyon.

## v1.35.0 — tablet öncesi denetim: on bir hata

Bağımsız bir inceleme paketin tamamını taradı. Bulunanların hiçbiri yeni
eklemelerden değil; bir kısmı sürümlerdir duruyordu. Üç gruba ayrıldı.

### Oyun süresinden yiyenler

**Tick bütçesi yapılan işi değil sonucu sayıyordu.** Blok işleyen döngülerde
sayaç yalnızca `setType`'ın yanındaydı, yani *değiştirilen* bloğu sayıyordu.
Filtreye uyan blok yoksa sayaç sıfırda kalıyor, `while` koşulu hiçbir zaman
yanlışlanmıyor ve tüm hacim **tek tick'te** taranıyordu. Cam TNT (r=30) camsız
arazide 226 981 pozisyon (~113 000 `getBlock`), Kıyamet TNT (r=35) havada
patlarsa ~180 000. Bu takılma değil, saniyelerce donma. Mega ağaçta da aynısı:
yamaçta büyüyen ağacın tepe katmanları `onlyAir`'e takılıp geri dönüyor, bütçe
sıfırda kalıyor ve kalan ~58 katman tek tick'te iniyordu.

**Craft Axe'ın hacim tavanı yoktu** — köşe koyup 500 blok yürüyünce 25 milyon
pozisyon tek tick'te taranıyordu. Artık 20 000 (yaklaşık 27×27×27) üstü hiç
başlamıyor.

**Zincir işlerine tavan (8).** 30 TNT'lik bir yığın — çocukların normal
kullanımı — ~30 eş zamanlı iş, tick başına ~7000 `getBlock` demekti.

### Öldüren / tuzağa düşürenler

**"Patlatanı esirger" kuralı çoğu yolda uygulanmıyordu.** `igniterId` yalnızca
çakmak ve kumanda yollarından geliyordu; redstone, zincir ve başka bir
patlamanın tetiklemesi onu boş bırakıyor ve kural sessizce düşüyordu. Zeynep
Redstone TNT anlık ölüm / 30 blok ve ipucu "patlatan hariç" diyor — kola basan
çocuk her seferinde ölüyordu. Artık bloğu kimin koyduğu kayıttan bulunuyor
(kayıt zaten sahibi tutuyordu, sadece okunmuyordu).

**Dağ TNT oyuncuyu diri diri gömüyordu** — tek kalıcı `onlyAir` doldurma o.
Artık oyuncunun durduğu iki blok atlanıyor.

**End Gate sabit koordinata, zemin kontrolü olmadan ışınlıyordu.** (100, 70, 0)
serbest düşüş: platform y≈49'da, yani en iyi ihtimalle 9 kalp; (100, 0) ana
adanın kenarı olduğundan ıskalarsa boşluk ve tüm envanter. Artık zemin
aranıyor, yoksa obsidyen platform kuruluyor.

**Portal ping-pong.** İniş karesinin kendisi portal sayıldığı için oyuncu iki
saniyede bir geri çekiliyordu — yerinden kımıldamadıkça sonsuza kadar.

### Sessizce hiçbir şey yapmayanlar

**Zıplatan TNT oyuncuyu hiç fırlatmıyor, Mıknatıs TNT hiçbir şeyi
çekmiyordu.** `applyKnockback`'in nesne biçimi `@minecraft/server` 2.x'te
geldi; manifest 1.14.0'a bağlı, orada imza dört sayı. İki çağrı yalnızca nesne
biçimini kullanıyor, hata fırlatıp çevredeki `catch`'te kayboluyordu.

**Kara Delik diğer oyunculara hiçbir şey yapmıyordu.** `applyImpulse` oyuncuda
hata veriyor ve `try`'ın ilk satırıydı; körlük ve hasar hiç çalışmıyordu.

**Mayınlar dünya yeniden yüklenince kalıcı olarak etkisiz kalıyordu.**
`system.currentTick` diske yazılmıştı; sayaç her yüklemede sıfırlanıyor, kayıtlı
değer büyük kalıyor. Among Us raporu da aynı sebeple "hazırlanıyor" deyip
duruyordu. İkisi de kalıcı dünya saatine geçti.

**Dört TNT'nin ipucu koddan büyük yazıyordu** (30/50 yazan, 14/18/20/40 yapan).
Çocuk ipucuna göre konumlandığı için bu bir sayı hatası değil güven hatası.
Denetime kural eklendi: "N blok yarıçap" yazan her ipucu gerçek yarıçapı
yazmalı — 3211 kontrol, 13 mutasyon.

## v1.34.0 — tablete gitmeden önceki düzeltmeler

Üçü de "yeteneği kullananı cezalandıran" sınıfından; hiçbiri tablette
denenmeden bulundu.

**Creeper dönüşümü kendi patlamasında öldürüyordu.** Patlama oyuncunun ayağının
dibinde oluşuyor. Vanilla TNT gücü 4 ve sıfır mesafede zırhsız oyuncuyu
öldürür; buradaki güç creeper'da 3, Dev Creeper'da 6. Yani yeteneği her
kullanan ölüyordu — çocuk bir daha kullanmaz. İki katman kondu: patlamadan önce
Direnç V (sürümler arasında %80 mi %100 mü kestiğine güvenmiyoruz) ve iki tick
sonra patlama öncesi canın geri konması. Tek başına can geri koyma yetmez;
oyuncu o tick'te ölürse geri koyacak can kalmaz.

**Ender Send'in ışınlanması gökyüzüne bakınca sessizce hiçbir şey
yapmıyordu** — üstelik beklemeyi de yakıyordu, yani çocuk yeteneğin bozuk
olduğunu sanıyordu. Artık "Işınlanmak için bir yere bak" yazıyor ve bekleme
yanmıyor. Havaya ışınlamak çözüm değil: düşme hasarı verir.

**Ejderha Nefesi'ne eş zamanlı bulut tavanı (6).** Kişi başı 3 saniye bekleme
vardı ama bulut 12 saniye yaşıyor: tek çocuk 4, dört çocuk 16 bulut açabiliyordu.
Her bulut 5 tick'te 24 parçacık demek — 16 bulut tick başına ~77 parçacık,
tablette takılma. Tavan dolunca "Çok fazla bulut var, biraz bekle" yazıyor.

Denetim de genişledi: RP client entity'lerindeki ses ve parçacık kimlikleri de
kontrol ediliyor (3196 kontrol). Dışarıdan alınan Mutant Warden beş warden sesi
ve bir parçacık referansı taşıyor; biri yanlış yazılsa sessizce hiçbir şey
olmazdı.

## v1.33.0 — Mutant Warden'ın kendi modeli

Mutant Warden vanilla Warden'ın 2 kat büyütülmüşüydü: dev ama tanıdık. Artık
kendi modeli var — 11 kemik, 20 kutu, 11 animasyon (yürüme, saldırı, kükreme,
ses patlaması, toprağa gömülme, ürperme…) ve altı katmanlı doku: gövde,
biyolüminesan katman, iki leke katmanı, tendriller, kalp.

Model üçüncü tarafa ait (`ibu_craft:mutant_warden`); kaynağı ve yeniden dağıtım
koşulu `bedrock/custom/KAYNAKLAR.md` içinde yazılı.

**Kimlikler `stnt_` önekiyle yeniden adlandırıldı.** Özgün paket de aynı
tablette kuruluysa `geometry.mutant_warden` ve `animation.mutant_warden.*` iki
kez tanımlanır ve hangisinin kazandığı belirsiz olur. Vanilla adları
(`controller.render.warden*`, `controller.animation.warden.*`, materyaller)
değiştirilmedi — onları Minecraft kendi kaynağından verir.

**Ölçekler yeniden hesaplandı.** Yeni model 3,69 blok, vanilla Warden 2,9 —
yani 1,27 kat uzun. Boss ölçeği 2,0'dan **1,6**'ya indi (aynı görünen boy,
~5,9 blok; 2,0 kalsaydı 7,4 bloka çıkıp kapalı alanda tavana girerdi). Morph
ölçeği 1,5'ten **1,15**'e indi: 1,5'te oyuncu 5,2 blok oluyor ve üçüncü şahıs
kamerası modelin içinde kalıyordu. Dönüşünce artık boss ile aynı model
görünüyor, biyolüminesan katman da dahil.

**Denetim iki yerde sıkılaştı.** (1) `OWN_GEOS`/`OWN_TEXS` artık ad kalıbından
değil, RP'de gerçekten duran dosyalardan türetiliyor — eskiden
`geometry.<mob id>` kalıbına uyan her ad, dosya olmasa bile kabul ediliyordu.
(2) Yeni `check_client_entities()`: `RP/entity/*.json` içindeki her geometry /
doku / materyal / animasyon adının çözülmesi ve `scripts.animate` adımlarının
`animations` tablosunda tanımlı olması kontrol ediliyor. Dışarıdan varlık
alırken tek bir yerde yeniden adlandırmayı unutmak modeli sessizce görünmez
yapar; bu denetim tam onu yakalar. Toplam 3189 kontrol.

## v1.32.0 — Ejderha Nefesi, dönüşünce isim gizleme

**Ejderha Nefesi.** Sağ tıkla — baktığın yere ejderhanın mor nefesi saçılır.
5 blok yarıçapında bir bulut, 12 saniye kalıcı, içindeki her canlının saniyede
**1 tam kalbini** götürür. Bedrock'ta `applyDamage(1)` yarım kalp götürür, o
yüzden hasar 2 ve vuruş aralığı tam bir saniye; denetim hasarın çift sayı
olmasını ve ipucundaki kalp sayısıyla uyuşmasını kontrol ediyor. Bulut sahibini
de yakar — vanilla ejderha nefesi de öyle — ve ipucu bunu yazıyor. Eşya ve
tecrübe küreleri etkilenmez. Oyuncu başına 3 saniye bekleme var, yoksa çocuk
tabletin üzerine yirmi bulut yığar.

**Dönüşünce isim etiketi gizleniyor.** Creeper gibi görünüp tepende adın
yazarsa dönüşümün anlamı kalmıyordu. Dönüşünce etiket boşaltılıyor, insana
dönünce geri konuyor. Karşılaştırmalı yazılıyor (her turda `nameTag !== hedef`
ise yazılır), yani oyuncu dönüşmüşken çıkıp girse de kendini toparlıyor.

**Diğer oyuncuların dönüşümü görmesi zaten çalışıyor.** `st:morph` özelliği
`client_sync: true` ile tanımlı, yani değeri tüm istemcilere gidiyor; dönüşüm
render controller'ları da `!variable.is_first_person` koşuluyla, yani başka
birinin ekranında senin bedenini çizen dal. Kod tarafında eksik yok. *Bu
doğrudan gözlemle değil paket tanımından okundu; iki tablette karşılıklı
denenmedi.*

## v1.31.0 — paketin kendi boss'larına dönüşüm

Dönüşüm listesi 83 vanilla mob'u kapsıyordu ama paketin **kendi** mob'larını
kapsamıyordu: çocuk Dev Creeper'ı çağırıp asayı ona dokundurduğunda "Bu
yaratığa dönüşülemiyor" yazıyordu. Kendi çağırdığı boss'a dönüşememek, listenin
en çok denenecek dört girdisinin eksik olması demekti. Menüye beşinci bir sekme
geldi — **Süper TNT**: Dev Creeper, Dev Zombi, Mutant Warden, Ender Send.

**Boyutlar bilerek küçültüldü.** Çağrılan boss'ların kendi ölçekleri 2,0-3,2;
morph'ta 1,4-2,0 kullanıldı. Üçüncü şahıs kamerası oyuncuya sabit uzaklıkta
durur, ölçek büyüdükçe kamera modelin *içinde* kalır ve çocuk kendi karnına
bakar. Dev Creeper morph'u yine de vanilla creeper morph'unun iki katı.

**Güçler vanilla eşinden sert.** Yetenek tablosu artık mob başına parametre
taşıyor (`pow`); vanilla morph'lar bu alanı boş geçtiği için eski dengeleri
aynen korunuyor.

| Morph | Çömelince | Pasif |
|---|---|---|
| Dev Creeper | 6 yarıçapında patlama, **blok kırar** (vanilla creeper: 3, kırmaz) | — |
| Dev Zombi | yer sarsıntısı: 7 blokta 10 hasar + savurma | dayanıklılık II |
| Mutant Warden | ses saldırısı 34 blok / 22 hasar (vanilla warden: 24 / 14) | dayanıklılık II |
| Ender Send | 96 bloka ışınlanma (vanilla enderman: 48) | dayanıklılık II |

**Dönüşünce yetenek eylem çubuğunda yazıyor.** Önceden yalnız "Dönüştün!"
yazıyordu; 87 mob'un hangisinin ne yaptığını çocuğun denemeyle bulması
gerekiyordu. Artık "Mutant Warden oldun! çömel → ses saldırısı" gibi. Metin
yetenek tablosundan **üretiliyor**, elle yazılmıyor — yeni morph eklendiğinde
ipucu kendiliğinden doğru olur. Blok kıran güçler bunu ayrıca söylüyor
("blok kırar!"), çünkü çocuk kendi evini havaya uçurmadan önce bilmeli.

**Yan bulgu — on görsel efekt hiç görünmüyormuş.** Ayrı commit'te düzeltildi:
`minecraft:portal_particle` ve `minecraft:end_rod` diye parçacık yok (doğruları
`mob_portal` ve `endrod`), dolayısıyla Yerçekimi/Zaman TNT, Portal Tabancası,
Kara Delik, Yer Değiştirme, küçültme/büyütme ve dönüşüm efektleri sessizce boş
dönüyordu. Denetim bunları göremiyordu çünkü kimlikler `spray()` yardımcısına
parametre ve TNT tablosuna `particle=` alanı olarak gidiyor; ikisi de düz
`spawnParticle("...")` desenine uymuyor.

Denetim bu sürümle 2908 kontrole, mutasyon testi 11 mutasyona çıktı.

## v1.30.1 — gözden geçirme düzeltmeleri

Son üç sürümün (83 morph, Can Artırıcı/Ses Saldırısı, Mega Gübre) gözden
geçirilmesinde çıkan altı sorun. Hiçbiri tablette denenmeden bulundu; ikisi
oyunu doğrudan bozuyordu.

**Dev ağaç oyuncuyu diri diri gömüyordu.** Gövde taban yarıçapı 5, çocuk fidana
1-2 blok mesafeden tıklıyor — yani neredeyse her seferinde gövdenin içinde
kalıyordu ve ilk tick'te logların arasında boğuluyordu. Artık büyüme başlamadan
kenara çekiliyor (gövde + 3 blok, ayağının altında zemin olan en yakın
yükseklik); güvenli yer bulunamazsa ağaç hiç büyümüyor ve kaç blok geri
çekilmesi gerektiği yazılıyor. Gövdede delik bırakma seçeneği denenmedi: o da
oyuncuyu 1×1'lik bir cukura hapsediyordu. Yukarıda uçan oyuncu yerinden
edilmiyor — yaprak boğmaz, tehlike yalnız gövde yüksekliğinde.

**Fidan türü hep yok sayılıyordu.** `getBlockFromViewDirection` geçilebilir
blokları atlar; ışın fidanın içinden geçip altındaki toprağa çarpıyordu, bu
yüzden `TREE_WOOD` araması hiçbir zaman tutmuyor ve her ağaç meşe oluyordu.
Artık çarpılan blok zemin kabul edilip fidan bir üst katmanda, üstelik 3×3
içinde aranıyor — çocuk minik fidana tam nişan alamayabilir.

**Dönüşüm Asası boşa tıklıyordu.** Bir mob'a bakarken boşluğa sağ tık hiçbir şey
yapmıyordu; "dokunma olayı devralır" varsayılmıştı ama düşman mob'larda interact
olayı hiç tetiklenmez ve sağ tık bir vuruş da değildir. 15 mob'la nadir olan bu
durum 83 mob'la neredeyse her yerde oluyordu. Artık bakılan mob'a doğrudan
dönüşülüyor.

**Ses Saldırısı yerdeki eşyayı ve tecrübeyi savuruyordu** — çocuk kendi
ganimetini 20 blok öteye uçuruyordu. Artık atlanıyor.

**Ses Saldırısı'nda iki ses üst üste biniyordu.** `mob.warden.sonic_charge`
~1,4 saniyelik bir yükseliş; boom ile aynı tick'te çalınca patlamadan *sonra*
vınlamaya devam ediyordu. Yalnız boom kaldı. Ayrıca 10 tick'lik bekleme
eklendi: her atış 24 adım + 24 varlık taraması demek, hızlı tıklama tableti
yorardı.

**Ağaç blok çeşitleri tek `try` içindeydi.** Yaprak çözümlemesi hata verirse
gövde de düz `setType`'a düşüyordu — ve yaprak için düz `setType` demek
`persistent_bit` olmaması, yani tepenin çürümesi demek. Her biri ayrı `try`.

Ayrıca `bedrock/tools/check_pack.py` eklendi (~2500 denetim) ve
`mutation_test.sh` ile denetimin gerçekten yakaladığı doğrulandı — ayrıntı
`bedrock/README.md` → "Göndermeden önce".

## v1.30.0 — Mega Gübre (100 blokluk dev ağaç)

Bir fidana sağ tıkla: gövdesi **100 blok**, yapraklarıyla **113 blok**
yüksekliğinde, tepesi **45 blok geniş** bir ağaç büyüyor. Fidanın türü ağacın
türünü belirliyor (meşe, huş, ladin, jungle, akasya, kara meşe, kiraz, soluk
meşe, kavak, mangrov); düz toprağa tıklanırsa meşe.

**Neden blok blok kuruluyor.** Vanilla ağaç üretimi bu ölçeğe çıkmaz, o yüzden
ağaç betikten örülüyor: gövde konikleşen bir silindir, dört katta 4-5 dal,
tepesi sinüs profilli bir kabuk. Ölçülen toplam **20 732 blok** (gövde 3 924,
dal 373, yaprak 16 435) — sayılar `bedrock/tools/tree_check.py` çıktısından;
o betik aynı geometriyi kurup blok sayısını, en yoğun katmanı ve süreyi yazar.

**Tek tick'te konmuyor.** 20 bin blok tek karede konsa tablet donardı; iş
aşağıdan yukarı, katman katman, tick başına 400 blok bütçesiyle ilerliyor
(TNT'lerin `transform`/`place` işleriyle aynı desen) — yaklaşık **52 tick,
2,6 saniye**. Yan fayda: çocuk ağacın büyüdüğünü görüyor. Aynı oyuncu ikinci
kez tıklarsa yeni iş başlamıyor.

**Yapraklar kalıcı.** Betikten konan yaprak varsayılan olarak `persistent_bit`
yanlış gelir ve gövdeye 4 bloktan uzaksa **çürür**. Tepe yarıçapı 22 olduğu
için tepenin neredeyse tamamı kaybolurdu; bu yüzden yaprak `setType` ile değil,
`persistent_bit=true` permutation'ı ile konuyor. Gövde blokları da `pillar_axis`
ile yönlendiriliyor — dallar yatay duruyor.

**Tepe havayı eziyor, gövde araziyi.** Yaprak yalnız havanın (ve yaprağın)
yerine konuyor, yani ağacın tepesi araziyi yemiyor; gövde ve dallar ise kaya
dışında her şeyi eziyor, yoksa yamaçta büyüyen ağaç delik deşik kalırdı.

**Tavan kontrolü.** 113 blok boş yer yoksa ağaç **büyümüyor** ve kaç blok
aşağıda denemesi gerektiği yazılıyor. Budayıp yarım ağaç dikmek tooltip'teki
sözü tutmazdı; Nether'de (tavan 127) çoğu yerde zaten sığmaz.

Blok id'leri (fidan → gövde/yaprak) Mojang/bedrock-samples'ın
`metadata/vanilladata_modules/mojang-blocks.json` dosyasından doğrulandı.
Kavağın düz `poplar_leaves`'i yok, `yellow_poplar_leaves` kullanılıyor.

## v1.29.0 — 83 mob'a dönüşüm, Can Artırıcı, Ses Saldırısı

### Her mob'a dönüşülebiliyor (15 → 83)

Dönüşüm Asası artık vanilla Bedrock'un **83 mob'unun** hepsini kapsıyor.
Önceki 15'lik liste elle yazılmıştı ve sadece "tek katmanda temiz render eden"
moblar alınmıştı; warden, koyun, köylü, axolotl gibi çok dokulu olanlar bilerek
dışarıda bırakılmıştı. Bu, oyunda "bu yaratığa dönüşülemiyor" olarak görünüyordu.

**Tablo artık elle yazılmıyor.** `bedrock/tools/gen_morphs.py`,
Mojang/bedrock-samples deposundaki `resource_pack/entity/*.entity.json`
dosyalarını okuyup `build.py`'deki `MORPHS` bloğunu üretiyor. Morph, oyuncuyu
vanilla `geometry`/`texture`/`material` **adlarına** bağlar (dosyalar pakete
konmaz, Minecraft kendi kaynağından verir); tek harf yanlışsa model görünmez
olur ve hata da vermez. Betik seçilen anahtar mob'un tanımında yoksa durur.

Aynı taramada iki eski hata çıktı: **ghast** dokusu `textures/entity/ghast`
yazılmıştı (doğrusu `textures/entity/ghast/ghast`), **domuz** materyali `pig`
yazılmıştı (doğrusu `pig_v3`).

**Çok katmanlı moblar.** Bir morph artık ek `layers` tanımlayabiliyor: her
katman ayrı bir render controller. Bataklık/Buz iskeletinin giysisi, Gıcırdak'ın
gözleri, Bakır Golem'in gözleri, köylünün meslek dokusu böyle geliyor. Blaze'in
kafası ve Kardan Adam'ın bal kabağı için de kemik başına materyal (`mat_parts`)
var. Vanilla animasyon değişkeni isteyen katmanlar (warden'ın nabız gibi yanıp
sönen lekeleri, bakır golemin çiçeği) **alınmadı** — o Molang değişkenlerini
oyuncu varlığı hesaplamaz, katman sabit takılırdı.

**Dönüşüm menüsü.** 83 mob'un hepsine dokunarak ulaşmak imkânsız (ender ejderha,
wither, deniz mobları). Asayı boşluğa sağ tıklayınca kategorili liste açılıyor:
Hayvanlar (32) · Su (12) · Canavarlar (35) · Devler (4). "İnsana dön" listenin
ilk maddesi. Form bazen "UserBusy" ile geri döner (parmak hâlâ basılı) —
o durumda kısa aralıklarla tekrar deneniyor.

**Yetenekler artık sayıya değil mob'a bağlı.** Eskiden `m === 15` gibi sabit
`st:morph` sayıları JS'e elle yazılmıştı; liste büyüyünce o sayılar kayar ve
yanlış mob yanlış gücü alırdı. Yetenek tablosu artık `MORPHS`'tan üretiliyor.
Su mobları su altında nefes alıyor, ateş mobları yanmıyor, uçanlar süzülüyor;
çömelince creeper patlıyor, enderman ışınlanıyor, ghast/blaze ateş topu atıyor,
warden **ses saldırısı** yapıyor.

Eski 15 mob'un `st:morph` sayıları **korundu** — güncellemeden sonra kayıtlı
oyuncu başka bir yaratığa dönüşmesin diye.

### Can Artırıcı — 300 can, 30 dakika

Sağlık İksiri'nin (200 can, 10 dk) büyüğü. Aynı `health_boost` mekaniği,
`heal_amp()` ile türetilen amplifier: (300 - 20) / 4 - 1 = 69.

### Ses Saldırısı — Warden'ın sonic boom'u

Sağ tıkla bakılan yöne ses dalgası: 24 blok, **bloklardan geçer** (vanilla
Warden'da da öyle), önüne çıkan her varlığa 14 hasar verir ve savurur. Her
varlık yalnız bir kez vurulur; yoksa dalganın 24 adımının her birinde tekrar
hasar alırdı. Parçacık `minecraft:sonic_explosion`, sesler
`mob.warden.sonic_charge` + `mob.warden.sonic_boom`. Hasar nedeni `sonicBoom`
bazı sürümlerde bulunmayabilir — o durumda düz hasara düşüyor.

Aynı saldırı, Warden'a dönüşünce çömelme ile de kullanılabiliyor.

## v1.28.0 — Sağlık İksiri (Bedrock'a özel, Java'da yok)

İçince canı 200'e çıkaran iksir. Dev boss'lar (Mutant Warden 500 can, Ender
Send 300 can) karşısında çocuğun elinde bir koz olsun diye eklendi.

**Nasıl çalışıyor.** Bedrock'ta oyuncunun taban azami canı 20'dir ve betikten
doğrudan değiştirilemez; tek yol `health_boost` etkisi. Bu etki seviye başına
+4 can ekler (seviye = amplifier + 1), yani 200 can için amplifier 44. Etki
yalnız azami canı büyütür, mevcut canı doldurmaz — ayrıca yeni azami değer
aynı tick'te okunamıyor. Bu yüzden betik etkiyi verip **bir tick sonra**
`resetToMaxValue()` ile canı tepeye çekiyor.

**Süre 10 dakika, sonra normale döner.** Kalıcı değil: süre bitince azami can
20'ye iner ve mevcut can oraya kırpılır (ölüm olmaz). Tooltip bunu iki dilde
de açıkça yazıyor.

Yeni `kind="drink"` item türü: yeme yerine **içme animasyonu**, doyum 0
(iksir yiyecek değil), yığın 16. Etki sağ tıkta değil `itemCompleteUse` ile
uygulanıyor — yoksa çocuk tıklayıp bırakıyor ve eşya harcanmadan can alıyor.

Simge elle çiziliyor (`symbol_texture`): mantar tıpalı şişe, kırmızı sıvı,
ortada beyaz kalp.

## v1.17 – v1.19.1 — mobil odak, kalite ve içerik

**Morph modülü (kendi, v1.19.0-1.19.1).** Dönüşüm Asası: bir mob'a dokun → o
mob olursun. O sürümde 15 mob vardı ve liste elle yazılmıştı; v1.29.0'da 83'e
çıkarıldı ve üretilir hâle geldi (yukarı bak). Küçülme (st:size) korundu.

**Canavar modelleri (v1.17-1.18).** Mutant Warden özgün custom model + kendi
animasyonu (artık hareket ediyor, donuk değil). Ender Send özgün **3 kafalı**
model. İkisi de kendi geo + doku + walk/idle animasyonu.

**Simgeler (v1.18).** 15 düz-renk item'a anlamlı sembol (spawn egg'ler yumurta
silueti + tür yüzü — Mutant Warden yumurtası artık bulunuyor), 6 bloğa gerçek
Java dokusu.

**Portal (v1.18.1).** 8 renkli çift; her çift ayrı renk (karışmaz); bir kapıyı
kırınca eşi de gider.

**UX düzeltmeleri (v1.18.2-1.19).** Kontrol Kumandası sadece kendi TNT'ni
patlatır; Among Us bekleme süresi; hedef-gerektiren item'lara boş-tık ipucu;
Sahip Kapısı kalıcı-kayıp fix; Şifreli Sandık şifresini sadece sahip koyar;
Craft Baltası boyut güvenliği; Gökkuşağı tooltip dürüstlüğü.

**Aktarım (deploy/).** `deploy/deploy.sh` USB + kablosuz WiFi + emülatör +
iPhone/iCloud; `./ctl wifi kur` kablosuz adb kurulumu.

### Bilinen sınırlar / sıradaki
- Kilitli/Şifreli Sandık'ta gerçek eşya envanteri yok (Bedrock script-API'de
  özel sandık UI'si — ChestFormData — yok; sahiplik/şifre mantığı çalışıyor).
- ? Blok / Sahte TNT / Herobrine survival'da kendini düşürür (creative'de sorun
  değil; empty loot table eklenebilir).

---

## v1.16.0 — kendi morph + canavar modülü (eski, artık genişletildi)

## v1.16.0 — kendi (3. partiden bağımsız) morph + canavar modülü

Çocukların ücretli/3. parti morph paketleri tableti dondurdu; onun yerine
Super TNT'ye kendi hafif modülümüz eklendi (tam kontrol, ücretsiz, çakışmasız).

- **Dönüşüm Asası** — sağ tıkla İnsan → Creeper → Demir Golem → İnsan dönüş.
  Oyuncu görüntü olarak vanilla mob'a dönüşür (MorphX'in kanıtlanmış render-
  controller + `st:morph` property pattern'i; vanilla geometry/texture MC'den).
  **Saf görsel:** çarpışma kutusu küçülme sisteminden gelir, çakışma yok.
  **Bilinçli sınır:** Ender Dragon eklenmedi — geometry tek başına animate
  etmediği için (kendi animasyonu kopyalanmadan) donmuş görünürdü; creeper/golem
  statik bile net okunuyor. Dragon ileride kendi animasyonuyla eklenebilir.
- **Canavarlar (dev boss):** Ender Send + **Dev Zombi** + **Dev Creeper**
  (yaklaşınca şişip patlar). Her biri spawn yumurtasıyla çağrılır. Custom
  entity + ölçekli vanilla görsel — Ender Send'de kanıtlanmış desen.
- **Item ikonları:** 23 item artık Java'nın gerçek çizilmiş dokusunu kullanıyor
  (düz-renk yerine); 4 TNT zırh parçası + spawn yumurtaları ayırt edilebilir.

Java modu 71 TNT + 17 blok + 43 item içeriyor. Aşağıda ne portlandı, ne
portlanamadı — sebepleriyle.

Java modu 71 TNT + 17 blok + 43 item içeriyor. Aşağıda ne portlandı, ne
portlanamadı — sebepleriyle.

## v1.15.0 — içerik denetimi sonrası kalan 6 özellik

Java ↔ Bedrock tam içerik diff'i yapıldı: imkansız/atlanan dışında gerçekten
eksik olan her şey portlandı.

- **Ender Send** — dev enderman-benzeri boss (300 can, 15 hasar, ışınlanır).
  Spawn yumurtasıyla çağrılır. Java 20 blok; Bedrock'ta ~9 blok (scale 3.5) —
  20 blok chunk/tavan sorunları çıkarır. Vanilla enderman görseli ölçeklenir.
- **TNT Zırhı** (kask/göğüslük/pantolon/bot) — giyen hasar alınca saldırgana
  TNT patlamasıyla karşılık verir (`entityHurt` → `createExplosion`).
- **Yakınlık Mayını** — kurulunca 2 sn arm gecikmesi, sonra yaklaşanı patlatır.
- **Sahte TNT** — pasta kılığı; kır/etkileş → sadece oyuncuya 7 kalp, blok
  hasarı yok (troll).
- **Zeynep Redstone TNT** — dev patlama, patlatan hariç yakındaki herkesi yener.
- **Çizgi TNT** — kağıt + mürekkep + tüy saçar (el yazısı teması).

`shrink/grow iksiri` eklenmedi: boyut topları (`kucultme_topu`/`buyutme_topu`)
zaten aynı işi yapıyor — gereksiz tekrar olurdu.

## v1.14.0 — `@minecraft/server-ui` + dünya durumu ile 6 özellik daha

Önceki "container/UI yok" değerlendirmesi yanlıştı: `@minecraft/server-ui`
(form/şifre girişi) ve dünya dinamik özelliği (konum-anahtarlı JSON harita)
birçok özelliği açtı. server-ui 1.3.0'ın cihazda çalıştığı doğrulandı
(MorphX aynı sürümü kullanıyor).

- **Portal Silahı + Portal Bloğu** — sağ tıkla iki portal koy, aralarında
  ışınlan. Konum çifti oyuncu başına dünya özelliğinde saklanır (yeniden
  yüklemede kalır). 2 sn ışınlama beklemesi ile ileri-geri titreme önlenir.
- **Eşya Çalmaca** — sağ tıkla, en yakın oyuncunun bir eşyasını çal
  (`Container.transferItem`).
- **Sahip Kapısı** — sadece koyan kişi açar (4 sn açılır); başkası geçemez.
- **Kilitli Sandık** — sadece koyan kişi "açar"; başkası engellenir.
- **Şifreli Sandık** — `ModalFormData` ile şifre. Sahip şifre belirler,
  doğru gireni ödüllendirir (tek sefer). *Şifre ekranda görünür — Bedrock'ta
  maskeli alan yok.*
- **Kontrol Kumandası** — sağ tıkla, yerleştirdiğin tüm TNT'leri uzaktan
  ateşle (Java'daki T-tuşu yerine sağ tık jesti).

Sahiplik/şifre bir dünya JSON haritasında (`stnt:owners`) tutulur; Bedrock'ta
blokların kendi dinamik özelliği yoktur.

## v1.13.0 — çocukların sevdiği 3 özellik eklendi

- **Küçültme / Büyütme (oyuncu)** — Küçültme TNT + Büyütme TNT + Küçültme
  Topu + Büyütme Topu + Normal Boyut Topu. Oyuncu 5 kademe arasında
  gerçekten küçülüp büyür (görsel + çarpışma kutusu). Kalp TNT boyutu
  normale döndürür. **Yöntem:** `player.json` override — Mojang'ın vanilla
  RP client_entity'sine kademeli render-Molang ölçeği + BP `st:size`
  özelliği + kademe başına `collision_box`. `minecraft:scale` oyuncuda
  çalışmadığı için (script'ten "event does not exist" hatası) MorphX'in
  kanıtlanmış render-Molang yöntemi kullanıldı.
  **İlk-şahıs kamerası:** Bedrock'ta göz yüksekliği sabittir; render-ölçek de,
  collision_box da, `minecraft:scale` de onu değiştirmez. POV'u oynatmanın tek
  yolu betikle sürülen `minecraft:free` kamera. v1.40.0'da eklendi, v1.41.0'da
  yanlış teşhisle kaldırıldı, **v1.42.0'da doğru sürülerek geri geldi**:
  `getHeadLocation()` (çömelme), bir ticklik lineer easing (zıplamasın), öne
  öteleme (kendi kafanın içinde kalıp siyah görmeyesin). `check_pack.py` →
  `check_player_control()` üçünü de kilitliyor ve `inputpermission`'ı
  yasaklıyor. Paket hiçbir deneysel bayrak (Beta APIs / Creator Cameras)
  istemez.
  **Bilinen kısıt:** `player.json` Bedrock'ta paketler arası birleşmez —
  bu özellik MorphX ile **aynı dünyada** kullanılamaz (üstteki paket
  kazanır). Ayrı dünyalarda ikisi de çalışır.
- **Mini blok (küçük blok koyma)** — 8 renkli mini blok (hücre tabanında
  8×8×8 küp). Çocuklar minik yapılar kurar. Bir hücreye tek mini konur
  (Bedrock hücre başına tek blok).
- **Tünel açma** — `Delici Aleti` item'ı zaten var: sağ tıkla, önündeki 12
  bloğu deler ve içinden geçilebilir tünel açar. Java'daki tünel
  mekaniğinin karşılığı. (Kalıcı *oyulmuş blok* — katı duvar + geçilebilir
  delik — Bedrock'ta imkansız: çarpışma tek kutu, VoxelShape yok.)

## Portlandı ✅

### TNT (66 / 71)
Patlama, saçma, efekt, hava, zaman, blok yıkma/koyma/dönüştürme, mıknatıs,
takas, anında öldürme, yerçekimi (levitation), lego dönüştürme, ağaç yıkma.
Aile TNT'leri, Komut, Dağ, Elmas Zırh, Üreyen, Yürüyen dahil.

### Blok (26)
16 renk Lego, hayalet bloklar (içinden geçilir), ayna, ışık bombası,
doğru/yanlış altın plaka, zehir toprağı, ? bloğu, Herobrine Çağırıcı, End Kapısı,
+ TNT'lerin fırlayan varlıkları.

### Item (23)
Acılı Cips, Hız Eşyası, Yıldırım Büyüsü, Kara Delik, Enerji Kristali,
Lazer Kılıcı, Kanca, Dondurucu, Koku Bombası, Among Us Rapor, Delici,
Lav Kristali, Kanlı Kılıç, Kalp Baltası, Gökkuşağı Botları, End/Nether İncisi, TNT Frizbi, Craft Baltası, + ganimet item'ları (Kuruş, 200 TL, Lego tuğlaları).

**Bedrock'a özel (Java'da karşılığı yok):** Sağlık İksiri, Can Artırıcı,
Ses Saldırısı, Mega Gübre, Sahte Elmas Aletler (kılıç/kazma/balta/kürek/çapa).

## Portlanmadı — teknik sebeple

### Bedrock'ta imkansız (Java-only mekanizma)
| İçerik | Neden |
|---|---|
| Çizim Eşyası (canvas) | Bedrock script arayüzü boyama tuvali sunmuyor — sadece buton/kaydırıcı/liste. `server-ui` buton ızgarası (tıkla-boya mozaik) mümkün ama küçük çocuk için hantal; Java-only bırakıldı |
| Günlük (Diary) | Eşya-başına kalıcı veri (NBT) API'si yok — sahip-kilidi + saklanan metin eşyada tutulamaz. Oyuncu-özelliği + sohbet yakalama ile taklit edilebilir ama "kişisel kitap" hissi kaybolur |

### Yaklaşık portlanabilir ama bilinçli eklenmedi
| İçerik | Durum |
|---|---|
| Ametist zırh (çıkarılamaz) | Yapılabilir (`setEquipment` ile her tick geri giydir) ama 1-tick kaçış penceresi var ve çocuk için sinir bozucu — istenirse eklenir |

### Yaklaşık portlandı (Java'daki tam mekanik yerine benzeri)
- **Komut TNT** — ayar arayüzü yerine sabit 20-blok yıkım.
- **Elmas Zırh TNT** — sunucu kapatma yerine 40-blok anında öldürme + dev patlama.
- **Üreyen / Yürüyen TNT** — özyineli çoğalma / AI yerine güçlü patlama.
- **Dağ TNT** — arazi algoritması yerine taş tepe.
- **End/Nether İncisi** — mermi yerine bakılan yere ışınlama.
- **TNT Frizbi** — dönen disk yerine bakılan yerde artı-yıkım.
- **End Kapısı** — üstüne basınca End'e ışınlar.

### Hâlâ portlanmadı
| İçerik | Neden |
|---|---|
| Tünel *Blok* (kalıcı oyulmuş) | Çarpışma tek AABB — katı duvar + geçilebilir delik imkansız (tünel *item* olarak Delici Aleti'nde var) |

**Çözülenler (eski "hâlâ portlanmadı" satırları):**
- Küçültme/Büyütme (v1.13.0) — vanilla `player.json` override + render-Molang
  (eski not "script'ten ölçek değiştirilemiyor" yanlıştı; oyuncuda
  `minecraft:scale` çalışmıyor ama render-Molang çalışıyor).
- Tünel Kazma (v1.13.0) — Delici Aleti item'ı ile (blokları deler).
- TNT Kapı, Kilitli/Şifreli Sandık (v1.14.0) — dünya JSON haritası +
  `ModalFormData` (eski not "container UI yok" yanlıştı; `server-ui` var).
- Portal Silahı + Portal Blok (v1.14.0) — dünya dinamik özelliğinde konum
  çifti + ışınlama.

## Bilinen sınırlar (portlanan içerikte)

- **Fitil davranışı** vanilla TNT gibi (fırlar, düşer, yanıp söner), tam sadık.
- **Item mekanikleri** sürüme duyarlı API'ler (raycast, knockback, equippable)
  — çevrimdışı doğrulandı ama oyunda ilk kez çalışacak, sürprizler olabilir.
- **Dokular** üretilmiş: TNT'ler gerçek TNT şablonundan renklendirildi,
  bloklar/item'lar renk-tabanlı. Elmas ve Zıplatan TNT kendi Java PNG'lerini
  kullanıyor.

## Yapı

`bedrock/build.py` tek kaynak. TNTS / BLOCKS / ITEMS listeleri + effect
türleri. `super_tnt_BP/` ve `super_tnt_RP/` üretilen çıktı (gitignore).
Kurulum: `./ctl deploy tablet` (MediaStore temizliği dahil).
