# Tabletlere Kablosuz Deploy

Add-On'u tabletlere kablo takmadan, aynı wifi üzerinden göndermek için kurulan
düzen. Kurulum 2026-09-04'te iki Galaxy Tab S10 FE (`SM-X520`, Android 16 /
API 36) üzerinde yapıldı ve çalışır halde bırakıldı.

Kablolu ilk kurulum (Family Link, Auto Blocker, USB hata ayıklama) ayrı bir
belgede: `family-link-usb-debug-setup.md`. Bu belge onun **üstüne** gelir —
kablosuz çalışmanın ön koşulu, tabletin bir kez kabloyla yetkilendirilmiş
olmasıdır.

## Günlük kullanım

```bash
./ctl deploy tnt android           # derle + iki tablete birden gönder
./ctl deploy tnt android zeynep    # yalnız Zeynep'in tableti
./ctl deploy tnt android omer      # yalnız Ömer'in tableti
```

**Tek giriş noktası `./ctl`.** Kablosuz bağlantıyı kendisi kuruyor; ayrı bir
komut çalıştırmana gerek yok. Kablo takılı olsun ya da olmasın aynı komut
çalışır. `VERSION` artırmayı unutma — Minecraft aynı sürümü güncelleme değil
kopya sayar.

Kablosuz keşif her gönderimde yapılır, başka bir cihaz kabloyla takılı olsa da.
Tablet adı verilmezse `~/.config/tablet-adlari`'ndaki her tablet beklenir: biri
bulunamazsa diğerlerine gönderilir, eksik tabletin adı yazılır ve komut sıfır
olmayan kodla (75) biter.

Gönderdikten sonrası elle: tablette **Dosyalarım > İndirilenler >
SuperTNT.mcaddon**'a uzun bas, "Sununla aç" > **Minecraft**. Sonra Dünya
Ayarları'nda Davranış + Kaynak paketlerinin ikisini de etkinleştir.

Yardımcı komutlar:

```bash
./ctl status           # ne bağlı: kod adı — transport — kablosuz mu USB mi
./ctl setup wifi       # sadece bağlan, deploy etme
./ctl setup wifi kur   # YENİ tablet — bir kereliğine KABLO ister
```

## Çocuk adları

`~/.config/tablet-adlari` (repo dışında: seri numarası kişisel donanım
bilgisi). Biçim `<kod-adı> <seri-no> <model>`:

```
omer   R5GYC4BGJJZ  SM-X520
zeynep R5GYC4BGAQW  SM-X520
```

**Aynı dosyayı bilgebaykuş projesi de okuyor**, böylece adlar iki projede
ayrışmıyor. Ad donanım seri numarasına bağlı; o numara kabloda da kablosuzda
da aynı ve oturumlar arası değişmiyor, yani "zeynep" hep aynı fiziksel
tablet.

## Nasıl çalışıyor

Android 11+ "Kablosuz hata ayıklama" (wireless debugging) kullanılıyor:
TLS'li, cihaz başına yetkilendirilmiş, ve ayarı yeniden başlatmaya dayanacak
şekilde `settings` veritabanında saklı.

```
settings put global adb_wifi_enabled 1     # tablette, bir kereliğine
```

Tablet bunu açınca ağda bir Bonjour (mDNS) kaydı yayınlar:

```
adb-R5GYC4BGAQW-ffM6cn._adb-tls-connect._tcp   ->  Android-2.local:46341
adb-R5GYC4BGJJZ-LhvfAg._adb-tls-connect._tcp   ->  Android.local:34933
```

`./ctl` her çalıştırmada bu kaydı yeniden keşfedip `adb connect` yapıyor.
Hiçbir adres dosyada saklanmıyor.

## Ölçülen dört tuzak

Bunlar kurulum sırasında karşılaşıldı; çözümleri script'in içinde.

### 1. `adb mdns services` yanlış IP veriyor

adb'nin kendi mDNS istemcisi iki tableti de **aynı** adresle listeliyordu:

```
adb-R5GYC4BGJJZ-LhvfAg  _adb-tls-connect._tcp  192.168.68.151:34933   <- yanlış
adb-R5GYC4BGAQW-ffM6cn  _adb-tls-connect._tcp  192.168.68.151:46341
```

`.151` aslında AQW'nin adresi; JJZ `.107`'de. O adrese bağlanmak
`Connection refused` veriyor.

**Çözüm:** keşif macOS'un kendi Bonjour aracına (`dns-sd`) yaptırılıyor. O
doğru veriyor ve üstelik IP yerine `.local` adını döndürüyor.

### 2. Port her açılışta değişiyor

Kablosuz hata ayıklama rastgele port seçiyor. Ölçülen: 44853 → 46341 (aynı
oturumda servis oturunca), sonra sabit kaldı. Yeniden başlatınca başka olur.

**Çözüm:** port hiçbir yerde saklanmıyor, her çalıştırmada mDNS'ten yeniden
okunuyor.

### 3. Transport'un USB mi kablosuz mu olduğu ADINDAN anlaşılmaz

Kablosuz transport **iki** biçimde gelebilir:

```
Android-2.local:46341                            <- iki nokta VAR
adb-R5GYC4BGAQW-ffM6cn._adb-tls-connect._tcp     <- iki nokta YOK
```

"İçinde `:PORT` varsa kablosuzdur" kuralı ikincisini **USB sanır**. Zararı
teorik değil: USB'ye özel bir komut (`adb tcpip` gibi) kablosuz bir cihaza
çekilirse `adbd` yeniden başlar ve bağlantı düşer. Aynı hata Bilgebaykuş
projesindeki `ctl` sürücüsünde de çıktı ve orada da düzeltildi.

**Çözüm:** ada bakma. `adb devices -l` USB transport'lara ` usb:<yol>` alanı
koyuyor; tek güvenilir işaret bu.

```bash
adb devices -l | awk 'NR>1 && $2=="device" && $0 ~ / usb:/ {print $1}'   # USB
```

(`emulator-*` girdilerinin de `usb:` alanı yoktur, ayrıca elenir.)

### 4. `adb shell` stdin'i yutuyor

```bash
for T in $(adb devices ...); do
  adb -s "$T" shell getprop ro.serialno     # <- döngünün geri kalanını yer
done
```

Bu döngü ilk cihazdan sonra sessizce duruyor — hata yok, sadece eksik çıktı.
Kurulum sırasında "bağlantılar kopuyor" sanıldı; kopmuyordu, döngü okunacak
satırları `adb shell`'e kaptırmıştı.

**Çözüm:** her `adb shell` çağrısına `</dev/null`.

## Aynı tablete iki kez gönderme sorunu

Kablo takılıyken kablosuz da bağlıysa aynı fiziksel tablet `adb devices`
içinde **iki transport** olarak görünür:

```
R5GYC4BGAQW              device    <- USB
Android-2.local:46341    device    <- kablosuz, AYNI tablet
```

`./ctl` transport'ları `ro.serialno` ile gruplayıp her tablet için tek
transport seçiyor — varsa kablosuz olanı, çünkü asıl yol o.

## Bakım

| Durum | Ne yapmalı |
|---|---|
| Yeni tablet eklendi | Bir kereliğine kabloyla: `./ctl setup wifi kur` |
| Tablet bulunamıyor | Ekranı aç, aynı wifi'da mı bak. Misafir ağı çalışmaz (cihaz yalıtımı) |
| Fabrika ayarı / OS güncellemesi | `family-link-usb-debug-setup.md` adımlarını gözden geçir, sonra `./ctl setup wifi kur` |
| Tablet yeniden başladı | Tabletin kilidini bir kez aç. Sonra `./ctl deploy tnt android` çalışır |
| Router değişti / IP değişti | Bir şey yapma. Bağlantı IP ile değil `.local` adıyla kuruluyor |

## Yeniden başlatma: adb, tablet açılana kadar kapalı

**Ölçüldü (2026-09-04).** İki tablet yeniden başlatıldı. Açıldıktan sonra adb
**tamamen** kayboldu — kablosuz da, USB de. Tabletler ağdaydı (`.local` adı
ping'e cevap veriyordu) ama `adb devices` boştu ve mDNS kaydı yayında değildi.

Sebep yapılandırma değil: adb anahtarları ve kablosuz hata ayıklama durumu
**kimlik-şifreli depoda** duruyor ve cihaz bir kez açılana (unlock) kadar
okunamıyor. Kapatılabilir bir ayar yok.

**Pratikte sorun değil:** çocuk tableti açtığı an geri gelir. Yani "reboot oldu
→ kablo lazım" değil, "reboot sonrası tablet bir kez açılmış olsun" yeterli.

Açıldıktan sonra kablosuzun kabloya gerek kalmadan geri geldiği **henüz
doğrulanmadı** — tabletler o sırada kilitliydi. İlk fırsatta `./ctl status`
ile bak: kablosuz satırlar görünüyorsa tamam.

**Port 5555 bilerek açık, dokunma.** İki tablette de
`service.adb.tcp.port=5555` ayarlı. Bu bir kaza değil: tabletleri kablosuza
ilk açan **Bilgebaykuş** projesindeki `ctl` sürücüsü iki katmanı birden
kurdu — `adb tcpip 5555` (hemen çalışır, yeniden başlatmada gider) ve
`adb_wifi_enabled` (kalıcı olması beklenen asıl yol). 5555 kasıtlı bir yedek
katman; bu repodaki düzen onu kullanmıyor ama kapatılması da istenmedi.

## Tablet yayında ama `No route to host`: eskimiş adb sunucusu

**Ölçüldü (2026-11-21, macOS 15.8.1).** Ömer'in tableti kabloyla bağlıydı,
kablosuz hata ayıklama açıktı ve Bonjour kaydı yayındaydı
(`dns-sd -B _adb-tls-connect._tcp` kaydı gösteriyordu, `Android.local` ping'e
cevap veriyordu). Yine de `./ctl setup wifi kur` "yayın görünmedi" dedi.

Asıl hata `adb connect`'teydi: `failed to connect to 'Android.local:39467': No
route to host`. Aynı kabuktan `nc -vz 192.168.68.104 39467` aynı porta
bağlanabiliyordu; bağlanamayan, 12 gündür açık duran adb sunucusuydu
(`adb -L tcp:5037 fork-server`). `adb kill-server` + `adb start-server`
sonrası ilk denemede bağlandı.

**Sunucunun yaşı değil (aynı gün, ikinci ölçüm).** Yeniden başlatılan sunucu
3,5 saat sonra aynı hatayı verdi: `adb connect 192.168.68.104:39467` →
`No route to host`, aynı anda `nc` aynı adrese `Connection refused` alıyordu
(port gerçekten kapalıydı). Sunucu bir kez daha yeniden başlatılınca `adb` de
`Connection refused` dedi. Yani sunucu bir süre sonra yerel ağa çıkamaz oluyor
ve o zaman her hatayı "No route to host" diye bildiriyor. İki ölçümde de
sunucuyu başlatan oturum kapanmış, sunucu sahipsiz kalmıştı (`ppid 1`).

Neden **doğrulanmadı**. macOS'un "Yerel Ağ" izni süreci başlatan uygulamaya
göre verilir; başlatan oturum kapanınca sunucu o izni yitiriyor olabilir. Bu
bir tahmin.

`ctl` artık iki şeyi kendi yapıyor: bağlantı `No route to host` ile dönerse adb
sunucusunu bir kez yeniden başlatıp yeniden dener; yine bağlanamazsa "tablet
yok" demek yerine adb'nin kendi hata satırını gösterir. Otomatik yeniden
başlatma yolu yazıldıktan sonra **bir daha tetiklenmedi** (sunucu zaten
tazeydi); elle yapılan aynı adımlar çalıştı.

## Kablosuz hata ayıklama birkaç saatte kapandı

**Ölçüldü (2026-11-21).** Ömer'in tabletinde 13:50'de kablosuz bağlantı
kuruldu (kabloyla `./ctl setup wifi kur`, sonra kablosuz gönderim doğrulandı).
17:06'da ve 19:00 sularında tablet ağdaydı (`ping 192.168.68.104` cevap
veriyordu) ama Bonjour kaydı yoktu ve 13:50'deki port (`39467`) bağlantıyı
reddediyordu: kablosuz hata ayıklama kapanmıştı.

Neden kapandığı **bilinmiyor**: tablete erişim olmadığı için yeniden başlatılıp
başlatılmadığına ya da wifi'ın kopup kopmadığına bakılamadı. Tablet bir daha
kabloya takıldığında bakılacaklar: `adb shell uptime` (yeniden başladı mı),
`adb shell settings get global adb_wifi_enabled` (ayar duruyor mu),
`adb logcat -d | grep -i adbwifi`.

O zamana kadar geri getirmenin iki yolu var: tablette Ayarlar > Geliştirici
Seçenekleri > Kablosuz hata ayıklama'yı açmak, ya da kabloyu takıp
`./ctl setup wifi kur`.

## Aynı tabletleri iki repo yönetiyor

| Repo | Komut | Ne gönderir |
|---|---|---|
| Bilgebaykuş | `./ctl deploy android all` | kendi içeriği |
| Bu repo | `./ctl deploy tnt android` | `SuperTNT.mcaddon` |

İkisi de aynı iki tablete, aynı kablosuz altyapı üzerinden bağlanıyor. Tablet
kod adları Bilgebaykuş tarafında: `zeynep` = `R5GYC4BGAQW`, `omer` =
`R5GYC4BGJJZ`. Kablosuz kurulum ortak; biri kurunca öteki de kullanır.
