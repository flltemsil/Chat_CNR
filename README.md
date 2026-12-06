# CNR

Bu proje, **Doruk Ali Arslan** tarafından geliştirilmiş, yüksek doğruluklu ve çok fonksiyonlu bir yapay zeka bilgi merkezidir. Modern web teknolojileri ile inşa edilmiş olup, hem web hem de yerel uygulama (Desktop/Mobile) olarak çalışmaya uygundur.

## 🛡️ Güvenlik ve Bütünlük (Full Protection Mode)
Bu uygulama, izinsiz kod değişikliklerine ve telif hakkı ihlallerine karşı **Tam Koruma Modu** ile korunmaktadır. 
- **Checksum Kontrolü:** Kritik dosyalardaki değişiklikler algılandığında sistem kendini kilitler.
- **Sahip Doğrulaması:** Sadece yetkili e-posta adresi (``) üzerinden tam erişim sağlanır.
- **Master Key:** Olası kilitlenmelerde `CNR_2026_SECURE` anahtarı ile sistem tekrar aktif edilebilir.

## 🚀 Özellikler
- **Yüksek Performanslı AI Altyapısı:** En güncel ve stabil yapay zeka modeli ile akıllı yanıtlar.
- **Sesli Yanıt (TTS):** Yapay zeka cevaplarını sesli olarak dinleyebilme.
- **Görsel Analiz:** Fotoğraf yükleyerek yapay zekaya analiz ettirme.
- **Karanlık/Aydınlık Tema:** Göz dostu arayüz seçenekleri.

## 🛠️ Kurulum (Geliştiriciler İçin)

1. Projeyi klonlayın:
   ```bash
   git clone https://github.com/kullanici-adiniz/chat-cnr.git
   ```
2. Bağımlılıkları yükleyin:
   ```bash
   npm install
   ```
3. `.env` dosyasını oluşturun ve API anahtarlarınızı ekleyin:
   ```env
   CHAT_CNR_API_KEY=your_standard_api_key_1,your_standard_api_key_2
   CNR_APEX_API_KEY=your_billing_enabled_apex_key
   ```
4. Uygulamayı başlatın:
   ```bash
   npm run dev
   ```

---
**Geliştirici:** Doruk Ali Arslan  
**Sürüm:** 3.1.0 (2026-12-06)
