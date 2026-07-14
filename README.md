# Grid Trading Simülatör - Kullanım Kılavuzu

**Grid Trading Simülatör**, finansal piyasalardaki yatay hareketlerden ve zigzag fiyatlanmalardan kâr elde etmeyi amaçlayan "Grid Trading" stratejisinin ne kadar kâr veya zarar getireceğini geçmiş verilere (backtest) göre analiz etmenizi sağlayan web tabanlı modern bir araçtır.

Şu anki versiyon tamamen ücretsiz **Yahoo Finance API** altyapısını kullanarak **Gümüş Vadeli İşlemleri (SI=F)** üzerine yapılandırılmıştır.

## 🚀 Proje Mimarisi

Proje, herhangi bir framework (React/Vue) gerektirmeyen, hızlı ve modern bir Vanilla JS yaklaşımıyla inşa edilmiştir.

### 1. Backend (Python Proxy)
`server.py` dosyası, Yahoo Finance API'sine doğrudan tarayıcı üzerinden atılan isteklerin CORS veya kurumsal ağ SSL sertifika hatalarına takılmaması için bir "köprü" (Proxy) görevi görür.
- Python'un dahili `http.server` modülünü kullanır.
- Tarayıcıdan gelen JSON isteklerini (`/api/yahoo`) alır, Yahoo Finance'e iletir ve veriyi geri döndürür.

### 2. Veri Katmanı (DataService)
`js/dataService.js` Yahoo Finance'den gelen karmaşık (fiyatların ayrı diziler halinde geldiği) JSON formatını alır, filtreler ve grafik motorunun anlayacağı sabit nesne yapısına dönüştürür.

### 3. Simülasyon Motoru (GridSimulator)
`js/simulator.js` arka plandaki tüm strateji matematiğini yönetir:
- Belirlenen yüzdelik dilimlerle grid seviyeleri hesaplanır.
- Fiyat grafiğindeki her mum adım adım dolaşılır (Backtest).
- Fiyat yükseldiğinde kademeli satış, düştüğünde kademeli alış simüle edilir ve kâr/zarar oranı hesaplanır.

### 4. Arayüz ve Grafikler (UI & ChartManager)
- **UI:** CSS Grid ve Flexbox kullanılarak tasarlanmış Premium Dark Theme arayüz (`style.css`).
- **Grafik:** `Chart.js` kütüphanesi kullanılarak oluşturulmuş yüksek performanslı fiyat ve işlem grafiği (`chartManager.js`).

---

## 🛠️ Kurulum ve Çalıştırma

> [!NOTE]
> Proje, bağımlılık indirmesi gerektirmeyen (sadece Python) bir yapıya sahiptir.

1. **Sunucuyu Başlatın**
   Projeyi çalıştırmak için ana dizinde terminal açıp şu komutu çalıştırın:
   ```bash
   python server.py
   ```

2. **Arayüze Erişin**
   Tarayıcınızda `http://localhost:8080` adresine giderek uygulamaya erişebilirsiniz.

---

## 📈 Nasıl Kullanılır?

Sol paneldeki formu doldurarak geçmiş fiyat verileri üzerinde stratejinizi simüle edebilirsiniz:

1. **Tarih Aralığı:** Hangi tarihler arasındaki mumları çekmek istediğinizi seçin.
2. **Zaman Aralığı:** Verilerin çözünürlüğünü (Örn: 1 Saatlik Mumlar) belirleyin.
3. **Merkez (Başlangıç) Fiyatı:** Grid'in 0 noktasını, yani stratejiyi kurduğunuz orta fiyatı yazın.
4. **Başlangıç Lot:** Elinizdeki mevcut gümüş miktarını yazın (Satış yapabilmek için gereklidir).
5. **Adım Yüzdesi:** Grid seviyeleri arasındaki % fiyat farkını yazın. (Örn: %1 yazarsanız, fiyat her %1 arttığında satar, %1 düştüğünde alır).

**Simülasyonu Başlat (🚀)** tuşuna bastığınızda:
- Fiyat hareketlerini gösteren ana çizgi grafik oluşturulur.
- Otomatik alım/satım gerçekleştirilen noktalar grafik üzerine yeşil (Alış) ve kırmızı (Satış) üçgenlerle işaretlenir.
- Üstteki panelde ne kadar Nakit elde ettiğiniz, mevcut Lot sayınız ve Portföyünüzün toplam değeri gösterilir.
- Alt kısımdaki "İşlem Geçmişi" tablosunda tüm alım/satım detayları listelenir.

> [!TIP]
> **Adım Yüzdesi (%):** Grid aralığını çok küçük tutarsanız daha çok işlem yaparsınız ancak komisyon oranları yüksek olabilir. Aralığı çok geniş tutarsanız fiyat o seviyelere ulaşmadığı için işlem sayınız düşük kalır. En ideal aralığı bulmak için farklı yüzdelerle denemeler yapabilirsiniz.
