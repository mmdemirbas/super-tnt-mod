# Error 404

Minecraft Bedrock için bir korku ve "glitch" paketi. Tasarım çocuklardan
birinin. İlk tarifi bir komut (mcfunction) paketi olarak yazılmıştı, ama hiç
oynanabilir hale gelmedi. Bu klasör aynı oyunu betik API'siyle kuruyor.

Dünyaya eklendiği anda kendiliğinden çalışır: komut yazmak ya da deneysel
ayar açmak gerekmez. Yalnız davranış paketidir; yeni blok ya da doku eklemez,
oyunun kendi seslerini, parçacıklarını ve bloklarını kullanır. Super TNT'den ve
öteki paketlerden bağımsızdır.

```bash
bash error404/tools/test.sh            # derle + sim + mutasyonlar
./ctl deploy error404 android-emu      # önce emülatöre
./ctl deploy error404 android <tablet> # sonra tablete
```

Dünyanın ayarlarında **Davranış Paketleri** altında "Error 404"ü etkinleştir.

## Ne yapar

### 1. Her 4 blokta bir şey bozulur

Oyuncu 4 blok kırınca sayaç sıfırlanır ve şu beş olaydan biri rastgele olur:

| # | Olay | Ses |
|---|---|---|
| 1 | Ekranda büyük kırmızı **ERROR 404** | `ambient.cave` |
| 2 | 3 saniye körlük | `mob.ghast.scream` |
| 3 | Sohbette `<Error_404> Kazmayı bırak...` (yalnız kırana) | `step.stone` |
| 4 | 10 blok ötede, oyuncunun hizasında bir şimşek | (şimşeğin kendi sesi) |
| 5 | Ayağın altındaki 7×7×3 alandaki taş (`minecraft:stone`) mor betona döner | — |

4 ya da 5 bir şey değiştiremezse (şimşeğin yeri yüklü değil, ayağın altında
taş yok) yerine 1 olur: her 4. blokta mutlaka bir şey olur. Sayaç her oyuncu
için ayrıdır; yaratıcı kipte de çalışır.

**Bilinmesi gereken:** şimşek, yere düştüğü yerde yangın çıkarabilir. Açık
havada, ahşap bir yapının 10 blok yakınında blok kıran oyuncu evini
yakabilir.

### 2. Derinde, Derin Taş'ın üstünde oyalanma

Üst dünyada ayak hizası y ≤ 15 iken Derin Taş ailesinden bir bloğun
(Derin Taş, Kırık Derin Taş, derin taş cevherleri...) üstünde duran oyuncu:

1. ilk anda **You shouldn't be here** yazısını ve Enderman bakışı sesini alır;
2. bölgede 7 saniye kalırsa 8 saniye kör olur, mağara sesi gelir, ekranda
   **VİRÜS OYUNU ELE GEÇİRDİ**, sohbette `[SYSTEM] Virüs oyunu ele geçirdi!`
   yazar;
3. sonra 30 saniye hiçbir şey olmaz, ardından döngü 1'den başlar.

Bölgeden 5 saniyeden kısa çıkmak (zıplamak, bir tüf ya da cevher bloğunun
üstünden geçmek) sayacı sıfırlamaz; dışarıda geçen süre sayılmaz. İzleyici
kipinde hiçbir şey olmaz.

### 3. Ejderha yok, GLITCH_ENTITY_404 var

Ender Ejderhası nerede görünürse görünsün (End, ya da komutla çağrıldığı
başka bir boyut), altındaki yerde `GLITCH_ENTITY_404` adlı bir **Bekçi**
(Warden) doğar; Bekçi'nin dünyada durduğu görülünce ejderha kaldırılır.
Ejderha bir obsidyen sütunun ya da boşluğun üstündeyse Bekçi End'in çıkış
çeşmesinin hemen yanında (x=0, z=6) doğar.

- Sürekli **direnç** ve **hız** etkisi alır; çevresinde portal ve kızıltaş
  parçacıkları uçuşur; 10 saniyede bir kükrer.
- Bastığı End Taşı **Kırmızı Beton**a (kan) döner, üstüne **Redstone Tozu**
  (kan izi) dökülür. Başka bloklara dokunmaz.
- Bekçi 60 saniye bir şey duymazsa toprağa gömülüp kaybolur. Glitch
  gömülmeye başladığı anda aynı yerde, aynı canla yenisiyle değişir: boss
  kaybolmaz.
- **End'de ölünce çıkış portalı açılır.** Çeşme o an yüklü değilse oyuncu
  yaklaşınca açılır; istek dünyada saklanır, oyundan çıkıp girmek onu silmez.
- Barışçıl zorlukta Bekçi var olamadığı için ejderhaya dokunulmaz.

## Tariften farklar

Tarif bir komut paketi içindi; aynı oyunu betikle kurarken bazı yerlerde
ayrıldık. Her satırda neden var.

| Tarif | Burada | Neden |
|---|---|---|
| Kaynak paketi + davranış paketi, `tick.json` ile her tick çalışan bir fonksiyon | Yalnız davranış paketi, betik | Paket doku ya da model eklemiyor; boş bir kaynak paketi yalnız kurulumu uzatırdı. Betik de dünyaya girilince kendiliğinden çalışır. |
| Kırılan bloğu, oyuncunun 5 blok yakınına düşen eşyaları sayarak bul | Oyunun "oyuncu blok kırdı" olayı | Yaratıcı kipte blok eşya düşürmez; cam gibi bloklar da düşürmez. Yakına başka bir eşya düşerse (bir moba vurmak, sandıktan atmak) yanlış sayılırdı. |
| `mob.enderman.stare` sesi | `mob.endermen.stare` | Bedrock'ta ilk ad yok (Mojang'ın örnek paketindeki ses listesinde ikincisi var); oyun bilinmeyen sesi hata vermeden çalmaz. |
| "Ayağının altında `minecraft:deepslate`" | Derin Taş ailesi, 5 saniyelik çıkış payı | Mağarada her zıplayışta ya da bir cevherin üstünden geçerken uyarı yeniden çıkardı. |
| Derin bölgede saldırıdan sonra sayaç hemen sıfırlanır | 30 saniye ara | 8 saniyelik körlük 7 saniyede bir yenilenip hiç bitmezdi; "VİRÜS" yazısı da bir sonraki tick'te gelen uyarı yazısının altında hemen kaybolurdu. |
| Ejderhayı `~ -500 ~`'a ışınla | Ejderhayı kaldır, Bekçi'yi yere koy | Işınlamanın amacı ejderhayı yok etmek; kaldırmak bunu doğrudan yapar. Bekçi havada doğsaydı ejderhanın yüksekliğinden düşerdi. |
| (Tarifte yok) | Bekçi ölünce çıkış portalı açılır | Ejderha ölmeden oyun End'den çıkış portalını açmaz: oyuncu ancak ölerek ve eşyalarını bırakarak eve dönebilirdi. |
| (Tarifte yok) | Gömülen Bekçi yenilenir | Bekçi 60 saniye sessizlikte kendiliğinden kaybolur; o zaman portal hiç açılmazdı. |
| Bekçi'nin kükremesi her tick | 10 saniyede bir | Saniyede 20 kükreme ses değil gürültü olurdu. |
| Mesajlarda Türkçe harf yok ("Kazmayi birak") | "Kazmayı bırak", "VİRÜS ... GEÇİRDİ" | Minecraft Türkçe harfleri gösteriyor. |

## Neler sınandı, neler sınanmadı

`tools/test.sh` paketi üretir, betiği Minecraft olmadan sahte bir sunucuda
çalıştırır (`tools/sim.mjs`, 70 senaryo) ve betiği bilerek bozup sim'in bunu
yakaladığını gösterir (`tools/mutations.mjs`). Sahte sunucu bilinmeyen ses,
parçacık ve etki adlarını reddeder; listesi Mojang'ın örnek paketinden
(`Mojang/bedrock-samples`) bakılarak yazıldı.

Sim'in göremediği, oyunda bakılması gerekenler:

- yazıların, seslerin ve parçacıkların gerçekten göründüğü ve duyulduğu;
- `setType("minecraft:end_portal")` ile doldurulan çeşmenin oyuncuyu eve
  gönderdiği;
- oyunun, kaldırılan ejderhanın yerine kendiliğinden yenisini doğurup
  doğurmadığı (doğurursa o da Glitch olur);
- Bekçi'nin gömülmeye başlarken gerçekten `on_digging_event` olayını
  tetiklediği (Mojang'ın örnek paketindeki `warden.json` bu adı veriyor).

## Geliştirme

- `src/main.js` — bütün kurallar. `error_404_BP/` ve `out/` üretilir; onları
  değil bu dosyayı düzenle.
- `build.py` — paketi ve simgesini üretir. Tablete giden her derlemede
  `VERSION`'ı artır; yoksa Minecraft içe aktarmayı "zaten var" diye geçer.
- Yeni bir `VERSION` `main`'e itilince CI onu GitHub'da `error-404-v<sürüm>`
  sürümü olarak yayınlar. Demirbaş Dükkânı tabletlere oradan dağıtır: tek tek
  tablete göndermek gerekmez.
- Yeni bir kural bir sim senaryosu ve bir mutasyonla gelir. Yeni bir ses ya
  da parçacık adı önce örnek paketteki listede aranır, sonra
  `tools/fake-server.mjs`'teki listeye eklenir.
